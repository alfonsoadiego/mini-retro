import type { Context } from "hono";
import type { ServerWebSocket } from "bun";
import { verifySession } from "../auth/session.ts";
import { getBoard, getBoardFull, updateBoard, canRevealCards } from "../models/board.ts";
import { addCard, updateCard, deleteCard, moveCard, getCard, toggleReaction } from "../models/card.ts";
import { addColumn, renameColumn, recolorColumn, deleteColumn } from "../models/column.ts";
import { parseClientMessage } from "./messages.ts";
import {
  joinRoom,
  leaveRoom,
  broadcastToAll,
  broadcastToRoom,
  type WsData,
} from "./rooms.ts";
import { config } from "../config.ts";

export function handleWsUpgrade(c: Context) {
  const boardId = c.req.param("boardId");
  const token = c.req.query("token");

  if (!boardId || !token) {
    return c.json({ error: "Missing boardId or token" }, 400);
  }

  // We need to upgrade synchronously, so we verify the token after upgrade
  // Store the token in data for verification in the open handler
  const server = (c.env as Record<string, unknown>)?.server as
    | { upgrade: (req: Request, opts: unknown) => boolean }
    | undefined;

  if (!server) {
    return c.json({ error: "WebSocket not available" }, 500);
  }

  const upgraded = server.upgrade(c.req.raw, {
    data: {
      boardId,
      pendingToken: token,
      participantId: crypto.randomUUID(),
    },
  });

  if (!upgraded) {
    return c.json({ error: "WebSocket upgrade failed" }, 500);
  }

  return new Response(null, { status: 101 });
}

export const wsHandler = {
  async open(ws: ServerWebSocket<WsData & { pendingToken?: string }>) {
    const token = ws.data.pendingToken;
    if (!token) {
      ws.close(4001, "Missing token");
      return;
    }

    const session = await verifySession(token);
    if (!session) {
      ws.close(4001, "Invalid session");
      return;
    }

    const board = getBoard(ws.data.boardId);
    if (!board) {
      ws.close(4004, "Board not found");
      return;
    }

    // Attach user info
    ws.data.user = session;
    delete ws.data.pendingToken;

    // Join room
    joinRoom(ws);

    // Send full board state
    const fullBoard = getBoardFull(ws.data.boardId);
    ws.send(JSON.stringify({ type: "board:state", board: fullBoard }));
  },

  message(ws: ServerWebSocket<WsData>, raw: string | Buffer) {
    const msgStr = typeof raw === "string" ? raw : raw.toString();
    const msg = parseClientMessage(msgStr);

    if (!msg) {
      ws.send(JSON.stringify({ type: "error", message: "Invalid message" }));
      return;
    }

    const { boardId, user } = ws.data;

    // Block mutations on locked boards (allow cursor:move and board:lock/unlock)
    if (msg.type !== "cursor:move" && msg.type !== "board:lock" && msg.type !== "board:reveal") {
      const board = getBoard(boardId);
      if (board && !board.is_active) {
        ws.send(JSON.stringify({ type: "error", message: "Board is locked" }));
        return;
      }
    }

    switch (msg.type) {
      case "card:add": {
        const card = addCard(
          boardId,
          msg.columnId,
          user.sub,
          user.name,
          msg.content
        );
        if (card) {
          broadcastToAll(boardId, JSON.stringify({ type: "card:added", card }));
        } else {
          ws.send(JSON.stringify({ type: "error", message: "Failed to add card" }));
        }
        break;
      }

      case "card:update": {
        const existing = getCard(msg.cardId);
        if (!existing) {
          ws.send(JSON.stringify({ type: "error", message: "Card not found" }));
          break;
        }
        // Only author or admin can update
        if (existing.author_id !== user.sub && !user.roles.includes(config.adminRole)) {
          ws.send(JSON.stringify({ type: "error", message: "Not authorized" }));
          break;
        }
        const card = updateCard(msg.cardId, msg.content);
        if (card) {
          broadcastToAll(boardId, JSON.stringify({ type: "card:updated", card }));
        }
        break;
      }

      case "card:delete": {
        const existing = getCard(msg.cardId);
        if (!existing) {
          ws.send(JSON.stringify({ type: "error", message: "Card not found" }));
          break;
        }
        if (existing.author_id !== user.sub && !user.roles.includes(config.adminRole)) {
          ws.send(JSON.stringify({ type: "error", message: "Not authorized" }));
          break;
        }
        if (deleteCard(msg.cardId)) {
          broadcastToAll(
            boardId,
            JSON.stringify({ type: "card:deleted", cardId: msg.cardId })
          );
        }
        break;
      }

      case "card:move": {
        const card = moveCard(msg.cardId, msg.toColumnId, msg.position);
        if (card) {
          broadcastToAll(boardId, JSON.stringify({ type: "card:moved", card }));
        }
        break;
      }

      case "column:rename": {
        const col = renameColumn(msg.columnId, msg.name);
        if (col) {
          broadcastToAll(
            boardId,
            JSON.stringify({ type: "column:renamed", column: col })
          );
        }
        break;
      }

      case "column:add": {
        const col = addColumn(boardId, msg.name);
        if (col) {
          broadcastToAll(
            boardId,
            JSON.stringify({ type: "column:added", column: col })
          );
        } else {
          ws.send(
            JSON.stringify({ type: "error", message: "Max columns reached (5)" })
          );
        }
        break;
      }

      case "column:recolor": {
        const col = recolorColumn(msg.columnId, msg.color);
        if (col) {
          broadcastToAll(
            boardId,
            JSON.stringify({ type: "column:recolored", column: col })
          );
        }
        break;
      }

      case "column:delete": {
        if (deleteColumn(msg.columnId)) {
          broadcastToAll(
            boardId,
            JSON.stringify({ type: "column:deleted", columnId: msg.columnId })
          );
        }
        break;
      }

      case "board:lock": {
        if (!user.roles.includes(config.adminRole)) {
          ws.send(JSON.stringify({ type: "error", message: "Admin required" }));
          break;
        }
        const updated = updateBoard(boardId, { is_active: msg.locked ? 0 : 1 });
        if (updated) {
          broadcastToAll(
            boardId,
            JSON.stringify({ type: "board:locked", locked: msg.locked })
          );
        }
        break;
      }

      case "board:reveal": {
        if (!user.roles.includes(config.adminRole)) {
          ws.send(JSON.stringify({ type: "error", message: "Admin required" }));
          break;
        }

        const current = getBoard(boardId);
        if (!current) break;

        if (msg.revealed && !canRevealCards(current, user.sub)) {
          ws.send(
            JSON.stringify({
              type: "error",
              message: `Only ${current.hidden_by_name ?? "the person who hid them"} can reveal the cards`,
            })
          );
          break;
        }

        const updated = msg.revealed
          ? updateBoard(boardId, { reveal_cards: 1, hidden_by: null, hidden_by_name: null })
          : updateBoard(boardId, {
              reveal_cards: 0,
              hidden_by: user.sub,
              hidden_by_name: user.name,
            });

        if (updated) {
          broadcastToAll(
            boardId,
            JSON.stringify({
              type: "board:revealed",
              revealed: msg.revealed,
              hiddenBy: updated.hidden_by,
              hiddenByName: updated.hidden_by_name,
            })
          );
        }
        break;
      }

      case "card:react": {
        const reactions = toggleReaction(msg.cardId, user.sub, user.name, msg.emoji);
        if (reactions) {
          broadcastToAll(
            boardId,
            JSON.stringify({ type: "card:reacted", cardId: msg.cardId, reactions })
          );
        } else {
          ws.send(JSON.stringify({ type: "error", message: "Invalid emoji" }));
        }
        break;
      }

      case "cursor:move": {
        broadcastToRoom(
          boardId,
          JSON.stringify({
            type: "cursor:moved",
            participantId: ws.data.participantId,
            name: user.name,
            x: msg.x,
            y: msg.y,
          }),
          ws.data.participantId
        );
        break;
      }
    }
  },

  close(ws: ServerWebSocket<WsData>) {
    leaveRoom(ws);
  },
};
