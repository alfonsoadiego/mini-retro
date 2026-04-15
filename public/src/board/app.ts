import { LitElement, html } from "lit";
import { getCurrentUser, redirectToLogin, getWsToken, type UserInfo } from "../shared/auth.ts";
import { WsClient } from "./ws-client.ts";
import { store, type BoardState, type BoardData, type Participant, type Card, type Column, type Reaction } from "./store.ts";
import "./components/participant-sidebar.ts";
import "./components/retro-column.ts";
import "./components/cursor-overlay.ts";
import { playCardAdded, playReaction, playJoined, playLeft } from "./sounds.ts";

export class RetroBoardApp extends LitElement {
  static properties = {
    user: { state: true },
    boardState: { state: true },
    loading: { state: true },
    error: { state: true },
  };

  declare user: UserInfo | null;
  declare boardState: BoardState;
  declare loading: boolean;
  declare error: string;

  createRenderRoot() { return this; }

  private ws: WsClient | null = null;
  private unsubscribe: (() => void) | null = null;
  private lastCursorSend = 0;
  private lastCursorX = -1;
  private lastCursorY = -1;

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
      store.setRevealed(board.reveal_cards !== 0);
      this.loading = false;
    });

    this.ws.on("board:locked", (msg) => {
      store.setLocked(msg.locked as boolean);
    });

    this.ws.on("board:revealed", (msg) => {
      store.setRevealed(msg.revealed as boolean);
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
    });

    this.ws.connect();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.ws?.disconnect();
    this.unsubscribe?.();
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

    const { board, participants, cursors, locked, revealed, connectionStatus } = this.boardState || {};
    if (!board) return html`<div class="loading">Loading board...</div>`;

    const isAdmin = this.user?.roles?.includes("retro-admin") || false;
    const boardId = window.location.pathname.split("/board/")[1];

    return html`
      <div class="board-layout ${locked ? "board-locked" : ""}">
        <retro-participant-sidebar
          .boardName=${board.name}
          .participants=${participants}
          .currentUserSub=${this.user?.sub || ""}
          .connectionStatus=${connectionStatus}
        ></retro-participant-sidebar>

        <div class="board-main"
          @mousemove=${this._handleMouseMove}
          @mouseleave=${this._handleMouseLeave}
        >
          ${locked ? html`<div class="locked-banner">Board locked — read only</div>` : null}

          <div class="board-toolbar">
            ${isAdmin ? html`
              <button class="btn ${revealed ? "btn-ghost" : "btn-primary"}" style="font-size:0.75rem;padding:6px 12px"
                @click=${() => this._sendMessage({ type: "board:reveal", revealed: !revealed })}
                title=${revealed ? "Hide cards from other users (blind writing)" : "Reveal all cards"}>
                ${revealed ? "Hide cards" : "Reveal cards"}
              </button>
              <button class="btn ${locked ? "btn-primary" : "btn-ghost"}" style="font-size:0.75rem;padding:6px 12px"
                @click=${() => this._sendMessage({ type: "board:lock", locked: !locked })}>
                ${locked ? "Unlock" : "Lock board"}
              </button>
            ` : null}
            <a class="btn btn-ghost" style="font-size:0.75rem;padding:6px 12px;text-decoration:none"
              href="/api/boards/${boardId}/export" target="_blank">
              Export .md
            </a>
          </div>

          <retro-cursor-overlay .cursors=${cursors}></retro-cursor-overlay>
          ${board.columns.map(
            (col) => html`
              <retro-column
                .column=${col}
                .currentUserSub=${this.user?.sub || ""}
                .locked=${locked || false}
                .revealed=${revealed !== false}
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
