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

export class RetroParticipantSidebar extends LitElement {
  static properties = {
    boardName: { type: String },
    participants: { type: Array },
    currentUserSub: { type: String },
    connectionStatus: { type: String },
  };

  declare boardName: string;
  declare participants: Participant[];
  declare currentUserSub: string;
  declare connectionStatus: "connected" | "connecting" | "disconnected";

  createRenderRoot() { return this; }

  constructor() {
    super();
    this.boardName = "";
    this.participants = [];
    this.currentUserSub = "";
    this.connectionStatus = "disconnected";
  }

  render() {
    return html`
      <aside class="sidebar">
        <a href="/" class="sidebar-back btn btn-ghost" title="Back to boards">
          <span style="font-size:1.1rem">&#8592;</span>
          <span class="sidebar-back-label">Boards</span>
        </a>
        <div class="board-title">${this.boardName}</div>
        <div class="connection-status">
          <span class="connection-dot ${this.connectionStatus}"></span>
          ${this.connectionStatus === "connected"
            ? "Connected"
            : this.connectionStatus === "connecting"
              ? "Connecting..."
              : "Disconnected"}
        </div>
        <div>
          <div class="sidebar-header">
            <h2>Participants</h2>
            <span class="participant-count">${this.participants.length}</span>
          </div>
        </div>
        <div class="participant-list">
          ${this.participants.map(
            (p) => html`
              <div class="participant-badge">
                <div class="participant-avatar" style="background: ${getAvatarColor(p.name)}">
                  ${p.name.charAt(0).toUpperCase()}
                </div>
                <span class="participant-name">${p.name}</span>
                ${p.sub === this.currentUserSub
                  ? html`<span class="participant-you">you</span>`
                  : null}
              </div>
            `
          )}
        </div>
      </aside>
    `;
  }
}
customElements.define("retro-participant-sidebar", RetroParticipantSidebar);
