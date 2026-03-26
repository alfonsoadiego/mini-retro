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

export class RetroCursorOverlay extends LitElement {
  static properties = {
    cursors: { type: Object },
  };

  declare cursors: Map<string, CursorInfo>;

  createRenderRoot() { return this; }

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
                <span class="cursor-icon">${this._svgTemplate(color)}</span>
                <span class="cursor-label" style="background: ${color};">${c.name}</span>
              </div>
            `;
          })}
      </div>
    `;
  }

  private _svgTemplate(color: string) {
    const div = document.createElement("div");
    div.innerHTML = CURSOR_SVG;
    div.style.color = color;
    return html`<span style="color:${color}" .innerHTML=${CURSOR_SVG}></span>`;
  }
}
customElements.define("retro-cursor-overlay", RetroCursorOverlay);
