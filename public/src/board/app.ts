import { LitElement, html, css } from "lit";
import { customElement, state } from "lit/decorators.js";
import { getCurrentUser, redirectToLogin, getWsToken, type UserInfo } from "../shared/auth.ts";
import { WsClient } from "./ws-client.ts";
import { store, type BoardState, type BoardData, type Participant, type Card, type Column } from "./store.ts";
import "./components/participant-sidebar.ts";
import "./components/retro-column.ts";

@customElement("retro-board-app")
export class RetroBoardApp extends LitElement {
  createRenderRoot() { return this; }

  @state() user: UserInfo | null = null;
  @state() boardState: BoardState = store.getState();
  @state() loading = true;
  @state() error = "";

  private ws: WsClient | null = null;
  private unsubscribe: (() => void) | null = null;

  async connectedCallback() {
    super.connectedCallback();

    // Auth check
    this.user = await getCurrentUser();
    if (!this.user) {
      this.loading = false;
      return;
    }

    // Extract board ID from URL
    const boardId = window.location.pathname.split("/board/")[1];
    if (!boardId) {
      this.error = "Invalid board URL";
      this.loading = false;
      return;
    }

    // Subscribe to store
    this.unsubscribe = store.subscribe(() => {
      this.boardState = store.getState();
    });

    // Get WS token from server (cookie is httpOnly, can't read from JS)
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
      store.setBoardState(msg.board as unknown as BoardData);
      this.loading = false;
    });

    this.ws.on("participants:list", (msg) => {
      store.setParticipants(msg.participants as Participant[]);
    });

    this.ws.on("participant:joined", (msg) => {
      store.addParticipant(msg.participant as Participant);
    });

    this.ws.on("participant:left", (msg) => {
      store.removeParticipant(msg.participantId as string);
    });

    this.ws.on("card:added", (msg) => {
      store.addCard(msg.card as Card);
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
    if (this.loading) {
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

    const { board, participants, connectionStatus } = this.boardState;
    if (!board) return html`<div class="loading">Loading board...</div>`;

    return html`
      <div class="board-layout">
        <retro-participant-sidebar
          .boardName=${board.name}
          .participants=${participants}
          .currentUserSub=${this.user?.sub || ""}
          .connectionStatus=${connectionStatus}
        ></retro-participant-sidebar>

        <div class="board-main">
          ${board.columns.map(
            (col) => html`
              <retro-column
                .column=${col}
                .currentUserSub=${this.user?.sub || ""}
                @send-message=${(e: CustomEvent) => this._sendMessage(e.detail)}
              ></retro-column>
            `
          )}

          ${board.columns.length < 5
            ? html`
                <button
                  class="add-column-btn"
                  @click=${() => {
                    const name = prompt("Column name:");
                    if (name?.trim()) {
                      this._sendMessage({ type: "column:add", name: name.trim() });
                    }
                  }}
                >
                  + Add column
                </button>
              `
            : null}
        </div>
      </div>
    `;
  }
}
