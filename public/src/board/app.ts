import { LitElement, html, svg } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { getCurrentUser, redirectToLogin, getWsToken, type UserInfo } from "../shared/auth.ts";
import { WsClient } from "./ws-client.ts";
import { store, type BoardState, type BoardData, type Participant, type Card, type Column, type Reaction } from "./store.ts";
import "./components/participant-sidebar.ts";
import "./components/retro-column.ts";
import "./components/cursor-overlay.ts";
import { playCardAdded, playReaction, playJoined, playLeft } from "./sounds.ts";

// `svg` (not `html`) for the inner shapes: interpolating them as HTML would
// create HTMLUnknownElements that never paint.
const icon = (shapes: unknown) => html`
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    ${shapes}
  </svg>
`;

const EYE_ICON = icon(svg`
  <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" />
`);
const EYE_OFF_ICON = icon(svg`
  <path d="M10.6 6.2A9.9 9.9 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-2.7 3.4M6.6 6.6A17 17 0 0 0 2 12s3.6 6 10 6a9.7 9.7 0 0 0 3.5-.6" />
  <path d="m2 2 20 20" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
`);
const LOCK_ICON = icon(svg`
  <rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
`);
const UNLOCK_ICON = icon(svg`
  <rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.5-2" />
`);
const EXPORT_ICON = icon(svg`
  <path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M4 20h16" />
`);
const MENU_ICON = icon(svg`
  <circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" />
`);

const TOAST_LIFETIME_MS = 3500;
const TOAST_EXIT_MS = 260;

const ALERT_ICON = icon(svg`
  <circle cx="12" cy="12" r="9" /><path d="M12 8v5" /><path d="M12 16h.01" />
`);

type ToastTone = "info" | "warn" | "error" | "blind";

interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
  icon: unknown;
  leaving: boolean;
}

export class RetroBoardApp extends LitElement {
  static properties = {
    user: { state: true },
    boardState: { state: true },
    loading: { state: true },
    error: { state: true },
    menuOpen: { state: true },
    toasts: { state: true },
  };

  declare user: UserInfo | null;
  declare boardState: BoardState;
  declare loading: boolean;
  declare error: string;
  declare menuOpen: boolean;
  declare toasts: Toast[];

  createRenderRoot() { return this; }

  private ws: WsClient | null = null;
  private unsubscribe: (() => void) | null = null;
  private lastCursorSend = 0;
  private lastCursorX = -1;
  private lastCursorY = -1;
  private nextToastId = 0;
  private toastTimers = new Set<number>();

  private _handleDocumentClick = (e: MouseEvent) => {
    if (!this.menuOpen) return;
    const menu = this.querySelector(".board-menu");
    if (menu && !menu.contains(e.target as Node)) this.menuOpen = false;
  };

  /** Shows a notification that fades itself out. */
  private _showToast(text: string, tone: ToastTone = "info", toastIcon: unknown = ALERT_ICON) {
    const id = ++this.nextToastId;
    this.toasts = [...(this.toasts || []), { id, text, tone, icon: toastIcon, leaving: false }];

    const fade = window.setTimeout(() => {
      this.toasts = this.toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t));
      const drop = window.setTimeout(() => {
        this.toasts = this.toasts.filter((t) => t.id !== id);
        this.toastTimers.delete(drop);
      }, TOAST_EXIT_MS);
      this.toastTimers.add(drop);
      this.toastTimers.delete(fade);
    }, TOAST_LIFETIME_MS);
    this.toastTimers.add(fade);
  }

  private _handleMouseMove = (e: MouseEvent) => {
    const now = Date.now();
    if (now - this.lastCursorSend < 50) return;

    const target = (e.currentTarget as HTMLElement);
    const rect = target.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    if (Math.abs(x - this.lastCursorX) < 0.5 && Math.abs(y - this.lastCursorY) < 0.5) return;

    this.lastCursorX = x;
    this.lastCursorY = y;
    this.lastCursorSend = now;
    this.ws?.send({ type: "cursor:move", x, y });
  };

  private _handleMouseLeave = () => {
    this.ws?.send({ type: "cursor:move", x: -1, y: -1 });
    this.lastCursorX = -1;
    this.lastCursorY = -1;
  };

  async connectedCallback() {
    super.connectedCallback();

    this.user = await getCurrentUser();
    if (!this.user) {
      this.loading = false;
      return;
    }

    const boardId = window.location.pathname.split("/board/")[1];
    if (!boardId) {
      this.error = "Invalid board URL";
      this.loading = false;
      return;
    }

    this.unsubscribe = store.subscribe(() => {
      this.boardState = store.getState();
    });

    const token = await getWsToken();
    if (!token) {
      this.error = "Failed to get WebSocket token";
      this.loading = false;
      return;
    }

    this.ws = new WsClient(boardId, token);

    this.ws.onStatusChange = (status) => {
      store.setConnectionStatus(status);
    };

    this.ws.on("board:state", (msg) => {
      const board = msg.board as any;
      store.setBoardState(board as BoardData);
      store.setLocked(board.is_active === 0);
      store.setRevealed(board.reveal_cards !== 0, board.hidden_by ?? null, board.hidden_by_name ?? null);
      this.loading = false;
    });

    this.ws.on("board:locked", (msg) => {
      const locked = msg.locked as boolean;
      store.setLocked(locked);
      locked
        ? this._showToast("Board locked — read only", "warn", LOCK_ICON)
        : this._showToast("Board unlocked", "info", UNLOCK_ICON);
    });

    this.ws.on("board:revealed", (msg) => {
      const revealed = msg.revealed as boolean;
      const hiddenByName = (msg.hiddenByName as string | null) ?? null;
      store.setRevealed(revealed, (msg.hiddenBy as string | null) ?? null, hiddenByName);
      revealed
        ? this._showToast("Cards revealed", "info", EYE_ICON)
        : this._showToast(`Cards hidden by ${hiddenByName ?? "an admin"}`, "blind", EYE_OFF_ICON);
    });

    this.ws.on("participants:list", (msg) => {
      store.setParticipants(msg.participants as Participant[]);
    });

    this.ws.on("participant:joined", (msg) => {
      store.addParticipant(msg.participant as Participant);
      playJoined();
    });

    this.ws.on("participant:left", (msg) => {
      const pid = msg.participantId as string;
      store.removeParticipant(pid);
      store.removeCursor(pid);
      playLeft();
    });

    this.ws.on("cursor:moved", (msg) => {
      store.updateCursor(
        msg.participantId as string,
        msg.name as string,
        msg.x as number,
        msg.y as number
      );
    });

    this.ws.on("card:added", (msg) => {
      store.addCard(msg.card as Card);
      playCardAdded();
    });

    this.ws.on("card:updated", (msg) => {
      store.updateCard(msg.card as Card);
    });

    this.ws.on("card:deleted", (msg) => {
      store.deleteCard(msg.cardId as string);
    });

    this.ws.on("card:moved", (msg) => {
      store.moveCard(msg.card as Card);
    });

    this.ws.on("card:reacted", (msg) => {
      store.updateReactions(msg.cardId as string, msg.reactions as Reaction[]);
      playReaction();
    });

    this.ws.on("column:renamed", (msg) => {
      const col = msg.column as Column;
      store.renameColumn(col.id, col.name);
    });

    this.ws.on("column:added", (msg) => {
      store.addColumn(msg.column as Column);
    });

    this.ws.on("column:recolored", (msg) => {
      const col = msg.column as Column;
      store.recolorColumn(col.id, col.color);
    });

    this.ws.on("column:deleted", (msg) => {
      store.deleteColumn(msg.columnId as string);
    });

    this.ws.on("error", (msg) => {
      console.error("Server error:", msg.message);
      this._showToast(msg.message as string, "error", ALERT_ICON);
    });

    this.ws.connect();
    document.addEventListener("click", this._handleDocumentClick);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.ws?.disconnect();
    this.unsubscribe?.();
    document.removeEventListener("click", this._handleDocumentClick);
    for (const timer of this.toastTimers) clearTimeout(timer);
    this.toastTimers.clear();
  }

  private _sendMessage(msg: Record<string, unknown>) {
    this.ws?.send(msg);
  }

  render() {
    if (this.loading !== false) {
      return html`<div class="loading">Connecting to board...</div>`;
    }

    if (!this.user) {
      return html`
        <div class="login-screen">
          <div class="login-card glass">
            <h1 class="login-title">Mini Retro</h1>
            <p class="login-subtitle">Sign in to join this board</p>
            <button class="btn btn-primary login-btn" @click=${() => redirectToLogin()}>
              Sign in with Keycloak
            </button>
          </div>
        </div>
      `;
    }

    if (this.error) {
      return html`
        <div class="error">
          <h2>Error</h2>
          <p>${this.error}</p>
          <a href="/">Back to admin</a>
        </div>
      `;
    }

    const { board, participants, cursors, locked, revealed, hiddenBy, hiddenByName, authorFilter, connectionStatus } =
      this.boardState || {};
    if (!board) return html`<div class="loading">Loading board...</div>`;

    const isAdmin = this.user?.roles?.includes("retro-admin") || false;
    const boardId = window.location.pathname.split("/board/")[1];

    // Cards can only be revealed by whoever hid them (legacy boards have no owner).
    const isHider = !hiddenBy || hiddenBy === this.user?.sub;
    const canToggleReveal = revealed || isHider;

    return html`
      <div class="board-layout ${locked ? "board-locked" : ""}">
        <div class="toast-stack" role="status" aria-live="polite">
          ${repeat(
            this.toasts || [],
            (t) => t.id,
            (t) => html`
              <div class="toast ${t.tone} ${t.leaving ? "leaving" : ""}">
                ${t.icon}<span>${t.text}</span>
              </div>
            `
          )}
        </div>

        <retro-participant-sidebar
          .boardName=${board.name}
          .participants=${participants}
          .currentUserSub=${this.user?.sub || ""}
          .connectionStatus=${connectionStatus}
          .locked=${locked || false}
          .revealed=${revealed !== false}
          .hiddenByName=${hiddenByName || ""}
          .authorFilter=${authorFilter || []}
          @toggle-author=${(e: CustomEvent) => store.toggleAuthorFilter(e.detail.sub)}
          @clear-author-filter=${() => store.clearAuthorFilter()}
        ></retro-participant-sidebar>

        <div class="board-main"
          @mousemove=${this._handleMouseMove}
          @mouseleave=${this._handleMouseLeave}
        >

          <div class="board-menu ${this.menuOpen ? "open" : ""}">
            ${this.menuOpen
              ? html`
                <div class="board-menu-panel glass" role="menu">
                  ${isAdmin ? html`
                    <button class="board-menu-item" role="menuitem"
                      ?disabled=${!canToggleReveal}
                      title=${!canToggleReveal
                        ? `Only ${hiddenByName ?? "the person who hid them"} can reveal the cards`
                        : revealed
                          ? "Hide cards from other users (blind writing)"
                          : "Reveal all cards"}
                      @click=${() => {
                        this._sendMessage({ type: "board:reveal", revealed: !revealed });
                        this.menuOpen = false;
                      }}>
                      ${revealed ? EYE_OFF_ICON : EYE_ICON}
                      <span>${revealed ? "Hide cards" : "Reveal cards"}</span>
                      ${!canToggleReveal
                        ? html`<small class="board-menu-hint">${hiddenByName}</small>`
                        : null}
                    </button>
                    <button class="board-menu-item" role="menuitem"
                      @click=${() => {
                        this._sendMessage({ type: "board:lock", locked: !locked });
                        this.menuOpen = false;
                      }}>
                      ${locked ? UNLOCK_ICON : LOCK_ICON}
                      <span>${locked ? "Unlock board" : "Lock board"}</span>
                    </button>
                  ` : null}
                  <a class="board-menu-item" role="menuitem"
                    href="/api/boards/${boardId}/export" target="_blank"
                    @click=${() => { this.menuOpen = false; }}>
                    ${EXPORT_ICON}
                    <span>Export .md</span>
                  </a>
                </div>
              `
              : null}
            <button class="board-menu-toggle"
              aria-label="Board actions"
              aria-expanded=${this.menuOpen ? "true" : "false"}
              @click=${() => { this.menuOpen = !this.menuOpen; }}>
              ${MENU_ICON}
            </button>
          </div>

          <retro-cursor-overlay .cursors=${cursors}></retro-cursor-overlay>
          ${board.columns.map(
            (col) => html`
              <retro-column
                .column=${col}
                .currentUserSub=${this.user?.sub || ""}
                .locked=${locked || false}
                .revealed=${revealed !== false}
                .authorFilter=${authorFilter || []}
                @send-message=${(e: CustomEvent) => this._sendMessage(e.detail)}
              ></retro-column>
            `
          )}
          ${!locked && board.columns.length < 5
            ? html`<button class="add-column-btn" @click=${() => {
                const name = prompt("Column name:");
                if (name?.trim()) this._sendMessage({ type: "column:add", name: name.trim() });
              }}>+ Add column</button>`
            : null}
        </div>
      </div>
    `;
  }
}
customElements.define("retro-board-app", RetroBoardApp);
