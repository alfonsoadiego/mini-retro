import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { setupTestDb, resetDb } from "../helpers/db.ts";
import { createBoard, getBoardFull, updateBoard, canRevealCards } from "../../src/models/board.ts";
import { getColumns } from "../../src/models/column.ts";
import { getCard } from "../../src/models/card.ts";
import {
  joinRoom,
  leaveRoom,
  getParticipants,
  broadcastToAll,
  broadcastToRoom,
  type WsData,
} from "../../src/ws/rooms.ts";

// Mock WebSocket
class MockWebSocket {
  data: WsData;
  sentMessages: string[] = [];
  closed = false;
  closeCode?: number;

  constructor(data: WsData) {
    this.data = data;
  }

  send(msg: string) {
    this.sentMessages.push(msg);
  }

  close(code?: number, reason?: string) {
    this.closed = true;
    this.closeCode = code;
  }
}

function createMockWs(boardId: string, userName: string, userSub: string): MockWebSocket {
  return new MockWebSocket({
    boardId,
    participantId: crypto.randomUUID(),
    user: {
      sub: userSub,
      name: userName,
      email: `${userName.toLowerCase()}@test.com`,
      roles: [],
      exp: Math.floor(Date.now() / 1000) + 3600,
    },
  });
}

beforeEach(() => {
  setupTestDb();
});

afterEach(() => {
  resetDb();
});

describe("WebSocket Rooms integration", () => {
  it("should add a participant on join", () => {
    const board = createBoard("Test", "admin");
    const ws = createMockWs(board.id, "Alice", "user-1");

    joinRoom(ws as any);

    const participants = getParticipants(board.id);
    expect(participants.length).toBe(1);
    expect(participants[0]!.name).toBe("Alice");
    expect(participants[0]!.sub).toBe("user-1");
  });

  it("should send participants list to joiner", () => {
    const board = createBoard("Test", "admin");
    const ws1 = createMockWs(board.id, "Alice", "user-1");
    const ws2 = createMockWs(board.id, "Bob", "user-2");

    joinRoom(ws1 as any);
    joinRoom(ws2 as any);

    // ws2 should receive the participant list
    const listMsg = ws2.sentMessages.find((m) =>
      m.includes('"type":"participants:list"')
    );
    expect(listMsg).toBeTruthy();
    const parsed = JSON.parse(listMsg!);
    expect(parsed.participants.length).toBe(2);
  });

  it("should notify others when someone joins", () => {
    const board = createBoard("Test", "admin");
    const ws1 = createMockWs(board.id, "Alice", "user-1");
    const ws2 = createMockWs(board.id, "Bob", "user-2");

    joinRoom(ws1 as any);
    joinRoom(ws2 as any);

    // ws1 should have received a "participant:joined" for Bob
    const joinMsg = ws1.sentMessages.find((m) =>
      m.includes('"type":"participant:joined"')
    );
    expect(joinMsg).toBeTruthy();
    const parsed = JSON.parse(joinMsg!);
    expect(parsed.participant.name).toBe("Bob");
  });

  it("should remove participant on leave", () => {
    const board = createBoard("Test", "admin");
    const ws = createMockWs(board.id, "Alice", "user-1");

    joinRoom(ws as any);
    expect(getParticipants(board.id).length).toBe(1);

    leaveRoom(ws as any);
    expect(getParticipants(board.id).length).toBe(0);
  });

  it("should notify others when someone leaves", () => {
    const board = createBoard("Test", "admin");
    const ws1 = createMockWs(board.id, "Alice", "user-1");
    const ws2 = createMockWs(board.id, "Bob", "user-2");

    joinRoom(ws1 as any);
    joinRoom(ws2 as any);
    ws1.sentMessages = []; // clear

    leaveRoom(ws2 as any);

    const leaveMsg = ws1.sentMessages.find((m) =>
      m.includes('"type":"participant:left"')
    );
    expect(leaveMsg).toBeTruthy();
  });

  it("should clean up room when last participant leaves", () => {
    const board = createBoard("Test", "admin");
    const ws = createMockWs(board.id, "Alice", "user-1");

    joinRoom(ws as any);
    leaveRoom(ws as any);

    expect(getParticipants(board.id).length).toBe(0);
  });

  it("should broadcast to all participants", () => {
    const board = createBoard("Test", "admin");
    const ws1 = createMockWs(board.id, "Alice", "user-1");
    const ws2 = createMockWs(board.id, "Bob", "user-2");
    const ws3 = createMockWs(board.id, "Charlie", "user-3");

    joinRoom(ws1 as any);
    joinRoom(ws2 as any);
    joinRoom(ws3 as any);

    // Clear prior messages
    ws1.sentMessages = [];
    ws2.sentMessages = [];
    ws3.sentMessages = [];

    broadcastToAll(board.id, JSON.stringify({ type: "test" }));

    expect(ws1.sentMessages.length).toBe(1);
    expect(ws2.sentMessages.length).toBe(1);
    expect(ws3.sentMessages.length).toBe(1);
  });

  it("should broadcast to room excluding a participant", () => {
    const board = createBoard("Test", "admin");
    const ws1 = createMockWs(board.id, "Alice", "user-1");
    const ws2 = createMockWs(board.id, "Bob", "user-2");

    joinRoom(ws1 as any);
    joinRoom(ws2 as any);

    ws1.sentMessages = [];
    ws2.sentMessages = [];

    broadcastToRoom(board.id, JSON.stringify({ type: "test" }), ws1.data.participantId);

    expect(ws1.sentMessages.length).toBe(0);
    expect(ws2.sentMessages.length).toBe(1);
  });

  it("should handle multiple boards independently", () => {
    const board1 = createBoard("Board 1", "admin");
    const board2 = createBoard("Board 2", "admin");

    const ws1 = createMockWs(board1.id, "Alice", "user-1");
    const ws2 = createMockWs(board2.id, "Bob", "user-2");

    joinRoom(ws1 as any);
    joinRoom(ws2 as any);

    expect(getParticipants(board1.id).length).toBe(1);
    expect(getParticipants(board2.id).length).toBe(1);

    ws1.sentMessages = [];
    ws2.sentMessages = [];

    broadcastToAll(board1.id, JSON.stringify({ type: "board1-only" }));

    expect(ws1.sentMessages.length).toBe(1);
    expect(ws2.sentMessages.length).toBe(0);
  });

  it("should handle leave for non-existent room gracefully", () => {
    const ws = createMockWs("non-existent", "Alice", "user-1");
    leaveRoom(ws as any); // Should not throw
  });

  it("should handle broadcast to non-existent room gracefully", () => {
    broadcastToAll("non-existent", "test"); // Should not throw
    broadcastToRoom("non-existent", "test"); // Should not throw
  });
});

describe("Board operations via models (simulating WS handler flow)", () => {
  it("should simulate full board lifecycle: create -> add cards -> rename column -> move card -> delete card", () => {
    const board = createBoard("Sprint Retro", "admin");
    const full = getBoardFull(board.id)!;
    const col1Id = full.columns[0]!.id;
    const col2Id = full.columns[1]!.id;

    // Add cards
    const { addCard } = require("../../src/models/card.ts");
    const card1 = addCard(board.id, col1Id, "user-1", "Alice", "Great teamwork");
    const card2 = addCard(board.id, col1Id, "user-2", "Bob", "Fast deploys");
    const card3 = addCard(board.id, col2Id, "user-1", "Alice", "Too many meetings");

    expect(card1).not.toBeNull();
    expect(card2).not.toBeNull();
    expect(card3).not.toBeNull();

    // Verify board state
    let state = getBoardFull(board.id)!;
    expect(state.columns[0]!.cards.length).toBe(2);
    expect(state.columns[1]!.cards.length).toBe(1);

    // Rename column
    const { renameColumn } = require("../../src/models/column.ts");
    renameColumn(col1Id, "Wins");
    state = getBoardFull(board.id)!;
    expect(state.columns[0]!.name).toBe("Wins");

    // Move card from col1 to col2
    const { moveCard } = require("../../src/models/card.ts");
    moveCard(card2!.id, col2Id, 1);
    state = getBoardFull(board.id)!;
    expect(state.columns[0]!.cards.length).toBe(1);
    expect(state.columns[1]!.cards.length).toBe(2);

    // Delete a card
    const { deleteCard } = require("../../src/models/card.ts");
    deleteCard(card3!.id);
    state = getBoardFull(board.id)!;
    expect(state.columns[1]!.cards.length).toBe(1);

    // Add a column
    const { addColumn } = require("../../src/models/column.ts");
    const newCol = addColumn(board.id, "Action Items");
    expect(newCol).not.toBeNull();
    state = getBoardFull(board.id)!;
    expect(state.columns.length).toBe(4);
    expect(state.columns[3]!.name).toBe("Action Items");
  });

  it("should simulate blind-writing flow: hide cards, write cards, reveal", () => {
    const board = createBoard("Blind Retro", "admin");
    expect(board.reveal_cards).toBe(1);

    // Admin hides cards before writing starts
    const hidden = updateBoard(board.id, { reveal_cards: 0 });
    expect(hidden!.reveal_cards).toBe(0);

    const full = getBoardFull(board.id)!;
    const colId = full.columns[0]!.id;

    // Multiple users write cards while hidden — write still works
    const { addCard } = require("../../src/models/card.ts");
    const c1 = addCard(board.id, colId, "user-1", "Alice", "secret 1");
    const c2 = addCard(board.id, colId, "user-2", "Bob", "secret 2");
    expect(c1).not.toBeNull();
    expect(c2).not.toBeNull();

    // Reveal-state remains 0 until explicitly toggled
    expect(getBoardFull(board.id)!.reveal_cards).toBe(0);

    // Admin reveals
    const revealed = updateBoard(board.id, { reveal_cards: 1 });
    expect(revealed!.reveal_cards).toBe(1);
    // Cards are intact and visible in board state
    const finalState = getBoardFull(board.id)!;
    expect(finalState.columns[0]!.cards.length).toBe(2);
    expect(finalState.columns[0]!.cards.map((c) => c.content).sort()).toEqual([
      "secret 1",
      "secret 2",
    ]);
  });

  it("should only let the hider reveal the cards again", () => {
    const board = createBoard("Consent Retro", "admin-1");

    // Alice hides the cards — she becomes the owner of the reveal
    updateBoard(board.id, { reveal_cards: 0, hidden_by: "admin-1", hidden_by_name: "Alice" });
    const hidden = getBoardFull(board.id)!;
    expect(hidden.reveal_cards).toBe(0);
    expect(canRevealCards(hidden, "admin-1")).toBe(true);

    // Bob, also an admin, cannot reveal them
    expect(canRevealCards(hidden, "admin-2")).toBe(false);

    // Alice reveals: ownership is released
    const revealed = updateBoard(board.id, {
      reveal_cards: 1,
      hidden_by: null,
      hidden_by_name: null,
    });
    expect(revealed!.reveal_cards).toBe(1);
    expect(revealed!.hidden_by).toBeNull();

    // With the cards revealed, any admin may hide them next time
    expect(canRevealCards(revealed!, "admin-2")).toBe(true);
  });

  it("should keep reveal_cards independent of is_active", () => {
    const board = createBoard("Indep", "admin");
    updateBoard(board.id, { is_active: 0 });
    expect(getBoardFull(board.id)!.reveal_cards).toBe(1);

    updateBoard(board.id, { reveal_cards: 0 });
    const state = getBoardFull(board.id)!;
    expect(state.is_active).toBe(0);
    expect(state.reveal_cards).toBe(0);
  });
});
