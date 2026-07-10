import { LitElement, html } from "lit";
import type { Participant } from "../store.ts";

const AVATAR_COLORS = [
  "#6366f1", "#8b5cf6", "#a78bfa", "#60a5fa",
  "#34d399", "#fbbf24", "#f87171", "#fb923c",
];

function getAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]!;
}

const LOCK_ICON = html`
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
`;

const EYE_OFF_ICON = html`
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M10.6 6.2A9.9 9.9 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-2.7 3.4M6.6 6.6A17 17 0 0 0 2 12s3.6 6 10 6a9.7 9.7 0 0 0 3.5-.6" />
    <path d="m2 2 20 20" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </svg>
`;

export class RetroParticipantSidebar extends LitElement {
  static properties = {
    boardName: { type: String },
    participants: { type: Array },
    currentUserSub: { type: String },
    connectionStatus: { type: String },
    locked: { type: Boolean },
    revealed: { type: Boolean },
    hiddenByName: { type: String },
    authorFilter: { type: Array },
  };

  declare boardName: string;
  declare participants: Participant[];
  declare currentUserSub: string;
  declare connectionStatus: "connected" | "connecting" | "disconnected";
  declare locked: boolean;
  declare revealed: boolean;
  declare hiddenByName: string;
  declare authorFilter: string[];

  createRenderRoot() { return this; }

  private _toggleAuthor(sub: string) {
    this.dispatchEvent(
      new CustomEvent("toggle-author", { detail: { sub }, bubbles: true, composed: true })
    );
  }

  private _clearFilter() {
    this.dispatchEvent(new CustomEvent("clear-author-filter", { bubbles: true, composed: true }));
  }

  render() {
    const filter = this.authorFilter || [];
    const filtering = filter.length > 0;

    return html`
      <aside class="sidebar">
        <a href="/" class="sidebar-back btn btn-ghost" title="Back to boards">
          <span style="font-size:1.1rem">&#8592;</span>
          <span class="sidebar-back-label">Boards</span>
        </a>
        <div class="board-title">${this.boardName || ""}</div>
        <div class="connection-status">
          <span class="connection-dot ${this.connectionStatus || "disconnected"}"></span>
          ${this.connectionStatus === "connected"
            ? "Connected"
            : this.connectionStatus === "connecting"
              ? "Connecting..."
              : "Disconnected"}
        </div>
        ${this.locked || !this.revealed
          ? html`
            <div class="board-status">
              ${this.locked
                ? html`<span class="status-chip locked" title="Board is read only">
                    ${LOCK_ICON}<span>Locked</span>
                  </span>`
                : null}
              ${!this.revealed
                ? html`<span class="status-chip blind"
                    title=${this.hiddenByName
                      ? `Only ${this.hiddenByName} can reveal the cards`
                      : "Cards are hidden until revealed"}>
                    ${EYE_OFF_ICON}<span>Hidden${this.hiddenByName ? ` · ${this.hiddenByName}` : ""}</span>
                  </span>`
                : null}
            </div>
          `
          : null}

        <div>
          <div class="sidebar-header">
            <h2>Participants</h2>
            <span class="participant-count">${(this.participants || []).length}</span>
          </div>
          <p class="participant-hint">Click to show only their cards</p>
        </div>
        <div class="participant-list">
          ${(this.participants || []).map((p) => {
            const active = filter.includes(p.sub);
            return html`
              <button
                class="participant-badge ${filtering ? (active ? "filter-active" : "filter-muted") : ""}"
                aria-pressed=${active ? "true" : "false"}
                title=${active ? `Stop filtering by ${p.name}` : `Show only ${p.name}'s cards`}
                @click=${() => this._toggleAuthor(p.sub)}
              >
                <div class="participant-avatar" style="background: ${getAvatarColor(p.name)}">
                  ${p.name.charAt(0).toUpperCase()}
                </div>
                <span class="participant-name">${p.name}</span>
                ${p.sub === this.currentUserSub
                  ? html`<span class="participant-you">you</span>`
                  : null}
              </button>
            `;
          })}
        </div>
        ${filtering
          ? html`<button class="clear-filter-btn" @click=${this._clearFilter}>
              Show all cards (${filter.length} filtered)
            </button>`
          : null}
      </aside>
    `;
  }
}
customElements.define("retro-participant-sidebar", RetroParticipantSidebar);
