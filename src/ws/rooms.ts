import type { ServerWebSocket } from "bun";
import type { SessionPayload } from "../auth/session.ts";

export interface WsData {
  boardId: string;
  user: SessionPayload;
  participantId: string;
}

export interface Participant {
  id: string;
  name: string;
  sub: string;
}

// boardId -> Map<participantId, { ws, participant }>
const rooms = new Map<
  string,
  Map<string, { ws: ServerWebSocket<WsData>; participant: Participant }>
>();

export function joinRoom(ws: ServerWebSocket<WsData>) {
  const { boardId, user, participantId } = ws.data;

  if (!rooms.has(boardId)) {
    rooms.set(boardId, new Map());
  }

  const room = rooms.get(boardId)!;
  const participant: Participant = {
    id: participantId,
    name: user.name,
    sub: user.sub,
  };

  room.set(participantId, { ws, participant });

  // Notify others
  broadcastToRoom(boardId, JSON.stringify({
    type: "participant:joined",
    participant,
  }), participantId);

  // Send participant list to the new joiner
  ws.send(JSON.stringify({
    type: "participants:list",
    participants: getParticipants(boardId),
  }));
}

export function leaveRoom(ws: ServerWebSocket<WsData>) {
  const { boardId, participantId } = ws.data;
  const room = rooms.get(boardId);
  if (!room) return;

  room.delete(participantId);

  if (room.size === 0) {
    rooms.delete(boardId);
  } else {
    broadcastToRoom(boardId, JSON.stringify({
      type: "participant:left",
      participantId,
    }));
  }
}

export function broadcastToRoom(
  boardId: string,
  message: string,
  excludeId?: string
) {
  const room = rooms.get(boardId);
  if (!room) return;

  for (const [id, { ws }] of room) {
    if (id !== excludeId) {
      ws.send(message);
    }
  }
}

export function broadcastToAll(boardId: string, message: string) {
  const room = rooms.get(boardId);
  if (!room) return;
  for (const [, { ws }] of room) {
    ws.send(message);
  }
}

export function getParticipants(boardId: string): Participant[] {
  const room = rooms.get(boardId);
  if (!room) return [];
  return Array.from(room.values()).map((e) => e.participant);
}
