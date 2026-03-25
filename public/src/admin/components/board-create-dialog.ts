import { LitElement, html, css } from "lit";
import { customElement, state } from "lit/decorators.js";
import { createBoard } from "../api.ts";

@customElement("retro-board-create-dialog")
export class RetroBoardCreateDialog extends LitElement {
  createRenderRoot() { return this; }

  @state() name = "";
  @state() columns = ["What went well", "What didn't go well", "What can we improve"];
  @state() submitting = false;
  @state() error = "";

  private _close() {
    this.dispatchEvent(new CustomEvent("close"));
  }

  private _updateColumn(index: number, value: string) {
    this.columns = this.columns.map((c, i) => (i === index ? value : c));
  }

  private _addColumn() {
    if (this.columns.length >= 5) return;
    this.columns = [...this.columns, ""];
  }

  private _removeColumn(index: number) {
    if (this.columns.length <= 1) return;
    this.columns = this.columns.filter((_, i) => i !== index);
  }

  private async _submit() {
    if (!this.name.trim()) {
      this.error = "Board name is required";
      return;
    }

    const validColumns = this.columns.filter((c) => c.trim());
    if (validColumns.length === 0) {
      this.error = "At least one column is required";
      return;
    }

    this.submitting = true;
    this.error = "";

    try {
      await createBoard(this.name.trim(), validColumns);
      this.dispatchEvent(new CustomEvent("created"));
    } catch (e: any) {
      this.error = e.message || "Failed to create board";
    }
    this.submitting = false;
  }

  render() {
    return html`
      <div class="modal-overlay" @click=${(e: Event) => {
        if (e.target === e.currentTarget) this._close();
      }}>
        <div class="modal glass">
          <h2>Create Board</h2>

          <div class="form-group">
            <label>Board name</label>
            <input
              class="input"
              type="text"
              placeholder="Sprint 42 Retro"
              .value=${this.name}
              @input=${(e: InputEvent) => (this.name = (e.target as HTMLInputElement).value)}
              @keydown=${(e: KeyboardEvent) => e.key === "Enter" && this._submit()}
              autofocus
            />
          </div>

          <div class="form-group">
            <label>Columns</label>
            ${this.columns.map(
              (col, i) => html`
                <div style="display:flex;gap:8px;margin-bottom:8px">
                  <input
                    class="input"
                    type="text"
                    .value=${col}
                    @input=${(e: InputEvent) =>
                      this._updateColumn(i, (e.target as HTMLInputElement).value)}
                    placeholder="Column name"
                  />
                  ${this.columns.length > 1
                    ? html`<button
                        class="btn btn-danger"
                        style="padding:8px;flex-shrink:0"
                        @click=${() => this._removeColumn(i)}
                      >
                        &times;
                      </button>`
                    : null}
                </div>
              `
            )}
            ${this.columns.length < 5
              ? html`<button
                  class="btn btn-ghost"
                  style="width:100%;margin-top:4px"
                  @click=${this._addColumn}
                >
                  + Add column
                </button>`
              : null}
          </div>

          ${this.error
            ? html`<p style="color:var(--accent-red);font-size:0.8rem;margin-bottom:12px">${this.error}</p>`
            : null}

          <div class="form-actions">
            <button class="btn btn-ghost" @click=${this._close}>Cancel</button>
            <button
              class="btn btn-primary"
              ?disabled=${this.submitting}
              @click=${this._submit}
            >
              ${this.submitting ? "Creating..." : "Create Board"}
            </button>
          </div>
        </div>
      </div>
    `;
  }
}
