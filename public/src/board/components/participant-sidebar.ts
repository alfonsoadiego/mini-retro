import { LitElement, html, css } from "lit";
import { customElement, property } from "lit/decorators.js";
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

@customElement("retro-participant-sidebar")
export class RetroParticipantSidebar extends LitElement {
  createRenderRoot() { return this; }

  @property() boardName = "";
  @property({ type: Array }) participants: Participant[] = [];
  @property() currentUserSub = "";
  @property() connectionStatus: "connected" | "connecting" | "disconnected" = "disconnected";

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
                <div
                  class="participant-avatar"
                  style="background: ${getAvatarColor(p.name)}"
                >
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
