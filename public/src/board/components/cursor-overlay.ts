import { LitElement, html } from "lit";
import type { CursorInfo } from "../store.ts";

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

const CURSOR_SVG = `<svg width="16" height="20" viewBox="0 0 16 20" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M1 1L6 18L8.5 11L15 8.5L1 1Z" fill="currentColor" stroke="rgba(0,0,0,0.3)" stroke-width="1.5" stroke-linejoin="round"/>
</svg>`;

interface HighFive {
  x: number;
  y: number;
  id: number;
}

let highFiveCounter = 0;

export class RetroCursorOverlay extends LitElement {
  static properties = {
    cursors: { type: Object },
    myX: { type: Number },
    myY: { type: Number },
    highFives: { state: true },
  };

  declare cursors: Map<string, CursorInfo>;
  declare myX: number;
  declare myY: number;
  declare highFives: HighFive[];

  private _lastHighFiveTime = 0;
  private _highFivedWith = new Set<string>();

  createRenderRoot() { return this; }

  updated() {
    this._checkHighFives();
  }

  private _checkHighFives() {
    if (!this.cursors || this.myX == null || this.myY == null || this.myX < 0) return;

    const now = Date.now();
    if (now - this._lastHighFiveTime < 2000) return; // 2s cooldown

    const entries = Array.from(this.cursors.values());
    for (const c of entries) {
      if (now - c.lastUpdate > 3000) continue;
      if (c.x < 0 || c.y < 0) continue;

      const dx = this.myX - c.x;
      const dy = this.myY - c.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < 3) {
        // Close enough for high five!
        if (this._highFivedWith.has(c.participantId)) continue;

        this._lastHighFiveTime = now;
        this._highFivedWith.add(c.participantId);
        const midX = (this.myX + c.x) / 2;
        const midY = (this.myY + c.y) / 2;
        const id = ++highFiveCounter;

        this.highFives = [...(this.highFives || []), { x: midX, y: midY, id }];

        // Remove after animation
        setTimeout(() => {
          this.highFives = (this.highFives || []).filter((h) => h.id !== id);
        }, 1500);

        // Reset cooldown for this participant after 5s
        setTimeout(() => {
          this._highFivedWith.delete(c.participantId);
        }, 5000);

        break; // One high five at a time
      }
    }
  }

  render() {
    const entries = this.cursors ? Array.from(this.cursors.values()) : [];
    const now = Date.now();

    return html`
      <div class="cursor-overlay">
        ${entries
          .filter((c) => now - c.lastUpdate < 3000)
          .map((c) => {
            const color = getAvatarColor(c.name);
            return html`
              <div
                class="remote-cursor"
                style="left: ${c.x}%; top: ${c.y}%; color: ${color};"
              >
                <span class="cursor-icon" style="color:${color}" .innerHTML=${CURSOR_SVG}></span>
                <span class="cursor-label" style="background: ${color};">${c.name}</span>
              </div>
            `;
          })}
        ${(this.highFives || []).map((hf) => html`
          <div class="high-five-burst" style="left: ${hf.x}%; top: ${hf.y}%;">
            <span class="high-five-emoji">🙏</span>
          </div>
        `)}
      </div>
    `;
  }
}
customElements.define("retro-cursor-overlay", RetroCursorOverlay);
