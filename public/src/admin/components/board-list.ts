import { LitElement, html, css } from "lit";
import { customElement, state } from "lit/decorators.js";
import { listBoards, deleteBoard, type Board } from "../api.ts";

@customElement("retro-board-list")
export class RetroBoardList extends LitElement {
  createRenderRoot() { return this; }

  @state() boards: Board[] = [];
  @state() loading = true;
  @state() copiedId: string | null = null;

  async connectedCallback() {
    super.connectedCallback();
    await this.refresh();
  }

  async refresh() {
    this.loading = true;
    try {
      this.boards = await listBoards();
    } catch (e) {
      console.error("Failed to load boards:", e);
    }
    this.loading = false;
  }

  private async _delete(id: string, name: string) {
    if (!confirm(`Delete board "${name}"?`)) return;
    try {
      await deleteBoard(id);
      await this.refresh();
    } catch (e) {
      console.error("Failed to delete board:", e);
    }
  }

  private async _copyLink(id: string) {
    const url = `${window.location.origin}/board/${id}`;
    await navigator.clipboard.writeText(url);
    this.copiedId = id;
    setTimeout(() => { this.copiedId = null; }, 2000);
  }

  private _formatDate(dateStr: string): string {
    const d = new Date(dateStr + "Z");
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  render() {
    if (this.loading) {
      return html`<div class="empty-state" style="animation: pulse 1.5s ease infinite">Loading boards...</div>`;
    }

    return html`
      <div class="board-grid">
        ${this.boards.map(
          (board) => html`
            <div class="board-card glass">
              <h3>${board.name}</h3>
              <div class="board-meta">
                <span class="badge ${board.is_active ? "badge-active" : "badge-inactive"}">
                  ${board.is_active ? "Active" : "Inactive"}
                </span>
                <span>${this._formatDate(board.created_at)}</span>
              </div>
              <div class="board-actions">
                <button
                  class="btn btn-primary"
                  @click=${() => window.open(`/board/${board.id}`, "_blank")}
                >
                  Open
                </button>
                <button
                  class="btn ${this.copiedId === board.id ? "btn-copied" : "btn-ghost"}"
                  @click=${() => this._copyLink(board.id)}
                >
                  ${this.copiedId === board.id ? "Copied!" : "Copy link"}
                </button>
                <button
                  class="btn btn-danger"
                  @click=${() => this._delete(board.id, board.name)}
                >
                  Delete
                </button>
              </div>
            </div>
          `
        )}

        <button
          class="create-board-btn"
          @click=${() => this.dispatchEvent(new CustomEvent("create-board"))}
        >
          <span style="font-size: 1.5rem">+</span>
          New Board
        </button>
      </div>

      ${this.boards.length === 0 && !this.loading
        ? html`<div class="empty-state">
            <h3>No boards yet</h3>
            <p>Create your first retrospective board to get started.</p>
          </div>`
        : null}
    `;
  }
}
