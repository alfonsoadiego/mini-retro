import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { setupTestDb, resetDb } from "../helpers/db.ts";
import {
  createBoard,
  listBoards,
  getBoard,
  getBoardFull,
  updateBoard,
  deleteBoard,
  type Board,
  type BoardWithColumns,
} from "../../src/models/board.ts";
import { addColumn, renameColumn, deleteColumn, getColumns } from "../../src/models/column.ts";
import { addCard, updateCard, deleteCard, moveCard, getCard, toggleReaction, getReactions } from "../../src/models/card.ts";

beforeEach(() => {
  setupTestDb();
});

afterEach(() => {
  resetDb();
});

describe("Board model integration", () => {
  it("should create a board with 3 default columns", () => {
    const board = createBoard("Sprint 42 Retro", "user-abc");

    expect(board.id).toBeTruthy();
    expect(board.name).toBe("Sprint 42 Retro");
    expect(board.created_by).toBe("user-abc");
    expect(board.is_active).toBe(1);

    const full = getBoardFull(board.id);
    expect(full).not.toBeNull();
    expect(full!.columns.length).toBe(3);
    expect(full!.columns[0]!.name).toBe("What went well");
    expect(full!.columns[1]!.name).toBe("What didn't go well");
    expect(full!.columns[2]!.name).toBe("What can we improve");
  });

  it("should create a board with custom columns", () => {
    const board = createBoard("Custom", "user-1", ["Keep", "Stop", "Start", "Try"]);
    const full = getBoardFull(board.id);
    expect(full!.columns.length).toBe(4);
    expect(full!.columns[0]!.name).toBe("Keep");
    expect(full!.columns[3]!.name).toBe("Try");
  });

  it("should use default columns when empty array is passed", () => {
    const board = createBoard("Defaults", "user-1", []);
    const full = getBoardFull(board.id);
    expect(full!.columns.length).toBe(3);
  });

  it("should list all created boards", () => {
    createBoard("First", "user-1");
    createBoard("Second", "user-1");
    createBoard("Third", "user-1");

    const boards = listBoards();
    expect(boards.length).toBe(3);
    const names = boards.map((b) => b.name).sort();
    expect(names).toEqual(["First", "Second", "Third"]);
  });

  it("should get board by id even when locked", () => {
    const board = createBoard("Active", "user-1");
    expect(getBoard(board.id)).not.toBeNull();

    updateBoard(board.id, { is_active: 0 });
    const locked = getBoard(board.id);
    expect(locked).not.toBeNull();
    expect(locked!.is_active).toBe(0);
  });

  it("should return null for non-existent board", () => {
    expect(getBoard("non-existent-id")).toBeNull();
    expect(getBoardFull("non-existent-id")).toBeNull();
  });

  it("should update board name", () => {
    const board = createBoard("Old", "user-1");
    const updated = updateBoard(board.id, { name: "New" });
    expect(updated!.name).toBe("New");
  });

  it("should update board active status", () => {
    const board = createBoard("Test", "user-1");
    const updated = updateBoard(board.id, { is_active: 0 });
    expect(updated!.is_active).toBe(0);
  });

  it("should default reveal_cards to 1 (revealed) on create", () => {
    const board = createBoard("Default reveal", "user-1");
    expect(board.reveal_cards).toBe(1);
  });

  it("should toggle reveal_cards via updateBoard", () => {
    const board = createBoard("Blind", "user-1");
    let updated = updateBoard(board.id, { reveal_cards: 0 });
    expect(updated!.reveal_cards).toBe(0);
    expect(updated!.is_active).toBe(1);

    updated = updateBoard(board.id, { reveal_cards: 1 });
    expect(updated!.reveal_cards).toBe(1);
  });

  it("should return board unchanged when no updates provided", () => {
    const board = createBoard("NoChange", "user-1");
    const result = updateBoard(board.id, {});
    expect(result!.name).toBe("NoChange");
  });

  it("should return null when updating non-existent board", () => {
    const result = updateBoard("ghost", { name: "x" });
    expect(result).toBeNull();
  });

  it("should delete a board and cascade to columns and cards", () => {
    const board = createBoard("ToDelete", "user-1");
    const full = getBoardFull(board.id)!;
    addCard(board.id, full.columns[0]!.id, "user-1", "Alice", "A card");

    expect(deleteBoard(board.id)).toBe(true);
    expect(getBoard(board.id)).toBeNull();
    expect(getColumns(board.id).length).toBe(0);
  });

  it("should return false when deleting non-existent board", () => {
    expect(deleteBoard("ghost")).toBe(false);
  });

  it("should include cards in getBoardFull", () => {
    const board = createBoard("WithCards", "user-1");
    const full = getBoardFull(board.id)!;
    const colId = full.columns[0]!.id;

    addCard(board.id, colId, "user-1", "Alice", "Card 1");
    addCard(board.id, colId, "user-1", "Bob", "Card 2");
    addCard(board.id, full.columns[1]!.id, "user-2", "Charlie", "Card 3");

    const result = getBoardFull(board.id)!;
    expect(result.columns[0]!.cards.length).toBe(2);
    expect(result.columns[1]!.cards.length).toBe(1);
    expect(result.columns[2]!.cards.length).toBe(0);
  });
});

describe("Column model integration", () => {
  let boardId: string;

  beforeEach(() => {
    const board = createBoard("Test", "user-1");
    boardId = board.id;
  });

  it("should list columns in position order", () => {
    const cols = getColumns(boardId);
    expect(cols.length).toBe(3);
    expect(cols[0]!.position).toBe(0);
    expect(cols[1]!.position).toBe(1);
    expect(cols[2]!.position).toBe(2);
  });

  it("should add a column at next position", () => {
    const col = addColumn(boardId, "Action Items");
    expect(col).not.toBeNull();
    expect(col!.name).toBe("Action Items");
    expect(col!.position).toBe(3);
    expect(getColumns(boardId).length).toBe(4);
  });

  it("should enforce max 5 columns", () => {
    addColumn(boardId, "Col 4");
    addColumn(boardId, "Col 5");
    const sixth = addColumn(boardId, "Col 6");
    expect(sixth).toBeNull();
    expect(getColumns(boardId).length).toBe(5);
  });

  it("should rename a column", () => {
    const cols = getColumns(boardId);
    const renamed = renameColumn(cols[0]!.id, "Renamed!");
    expect(renamed).not.toBeNull();
    expect(renamed!.name).toBe("Renamed!");
  });

  it("should return null renaming non-existent column", () => {
    const result = renameColumn("ghost", "Nope");
    expect(result).toBeNull();
  });

  it("should delete a column", () => {
    const cols = getColumns(boardId);
    expect(deleteColumn(cols[0]!.id)).toBe(true);
    expect(getColumns(boardId).length).toBe(2);
  });

  it("should return false deleting non-existent column", () => {
    expect(deleteColumn("ghost")).toBe(false);
  });

  it("should cascade delete cards when column is deleted", () => {
    const cols = getColumns(boardId);
    addCard(boardId, cols[0]!.id, "u1", "Alice", "Card in col");
    addCard(boardId, cols[0]!.id, "u1", "Alice", "Another card");

    deleteColumn(cols[0]!.id);

    // Cards should be gone - verify via getBoardFull
    const full = getBoardFull(boardId)!;
    const totalCards = full.columns.reduce((sum, c) => sum + c.cards.length, 0);
    expect(totalCards).toBe(0);
  });
});

describe("Card model integration", () => {
  let boardId: string;
  let colId1: string;
  let colId2: string;

  beforeEach(() => {
    const board = createBoard("Test", "user-1");
    boardId = board.id;
    const cols = getColumns(boardId);
    colId1 = cols[0]!.id;
    colId2 = cols[1]!.id;
  });

  it("should add a card with auto-incrementing position", () => {
    const card1 = addCard(boardId, colId1, "u1", "Alice", "First");
    const card2 = addCard(boardId, colId1, "u1", "Alice", "Second");

    expect(card1!.position).toBe(0);
    expect(card2!.position).toBe(1);
  });

  it("should store author info correctly", () => {
    const card = addCard(boardId, colId1, "user-sub-123", "Alice Smith", "Test");
    expect(card!.author_id).toBe("user-sub-123");
    expect(card!.author_name).toBe("Alice Smith");
  });

  it("should reject content over 1000 chars", () => {
    const card = addCard(boardId, colId1, "u1", "Alice", "x".repeat(1001));
    expect(card).toBeNull();
  });

  it("should accept content at exactly 1000 chars", () => {
    const card = addCard(boardId, colId1, "u1", "Alice", "x".repeat(1000));
    expect(card).not.toBeNull();
  });

  it("should update card content", () => {
    const card = addCard(boardId, colId1, "u1", "Alice", "Original");
    const updated = updateCard(card!.id, "Updated content");
    expect(updated!.content).toBe("Updated content");
  });

  it("should reject update with content over 1000 chars", () => {
    const card = addCard(boardId, colId1, "u1", "Alice", "Original");
    const updated = updateCard(card!.id, "x".repeat(1001));
    expect(updated).toBeNull();
  });

  it("should get card by id", () => {
    const card = addCard(boardId, colId1, "u1", "Alice", "Test");
    const retrieved = getCard(card!.id);
    expect(retrieved).not.toBeNull();
    expect(retrieved!.content).toBe("Test");
  });

  it("should return null for non-existent card", () => {
    expect(getCard("ghost")).toBeNull();
  });

  it("should delete a card", () => {
    const card = addCard(boardId, colId1, "u1", "Alice", "ToDelete");
    expect(deleteCard(card!.id)).toBe(true);
    expect(getCard(card!.id)).toBeNull();
  });

  it("should return false deleting non-existent card", () => {
    expect(deleteCard("ghost")).toBe(false);
  });

  it("should move a card to a different column", () => {
    const card = addCard(boardId, colId1, "u1", "Alice", "Move me");
    const moved = moveCard(card!.id, colId2, 0);

    expect(moved!.column_id).toBe(colId2);
    expect(moved!.position).toBe(0);
  });

  it("should move a card and update position", () => {
    addCard(boardId, colId2, "u1", "Alice", "Existing");
    const card = addCard(boardId, colId1, "u1", "Alice", "Move me");

    const moved = moveCard(card!.id, colId2, 5);
    expect(moved!.column_id).toBe(colId2);
    expect(moved!.position).toBe(5);
  });

  it("should preserve card data after move", () => {
    const card = addCard(boardId, colId1, "user-sub", "Bob", "Important");
    moveCard(card!.id, colId2, 0);

    const retrieved = getCard(card!.id);
    expect(retrieved!.author_id).toBe("user-sub");
    expect(retrieved!.author_name).toBe("Bob");
    expect(retrieved!.content).toBe("Important");
    expect(retrieved!.board_id).toBe(boardId);
  });

  it("should handle multiple cards across columns in getBoardFull", () => {
    addCard(boardId, colId1, "u1", "A", "Card A1");
    addCard(boardId, colId1, "u2", "B", "Card A2");
    addCard(boardId, colId2, "u1", "A", "Card B1");

    const full = getBoardFull(boardId)!;
    expect(full.columns[0]!.cards.length).toBe(2);
    expect(full.columns[1]!.cards.length).toBe(1);
    expect(full.columns[0]!.cards[0]!.author_name).toBe("A");
    expect(full.columns[0]!.cards[1]!.author_name).toBe("B");
  });
});

describe("Reactions integration", () => {
  let boardId: string;
  let colId: string;
  let cardId: string;

  beforeEach(() => {
    const board = createBoard("Test", "user-1");
    boardId = board.id;
    colId = getColumns(boardId)[0]!.id;
    const card = addCard(boardId, colId, "u1", "Alice", "React to me");
    cardId = card!.id;
  });

  it("should add a reaction", () => {
    const reactions = toggleReaction(cardId, "u1", "Alice", "👍");
    expect(reactions).not.toBeNull();
    expect(reactions!.length).toBe(1);
    expect(reactions![0]!.emoji).toBe("👍");
    expect(reactions![0]!.user_name).toBe("Alice");
  });

  it("should toggle off a reaction (remove on second click)", () => {
    toggleReaction(cardId, "u1", "Alice", "👍");
    const reactions = toggleReaction(cardId, "u1", "Alice", "👍");
    expect(reactions!.length).toBe(0);
  });

  it("should allow multiple emojis from same user", () => {
    toggleReaction(cardId, "u1", "Alice", "👍");
    toggleReaction(cardId, "u1", "Alice", "🔥");
    const reactions = getReactions(cardId);
    expect(reactions.length).toBe(2);
  });

  it("should allow same emoji from different users", () => {
    toggleReaction(cardId, "u1", "Alice", "👍");
    toggleReaction(cardId, "u2", "Bob", "👍");
    const reactions = getReactions(cardId);
    expect(reactions.length).toBe(2);
    expect(reactions.filter((r) => r.emoji === "👍").length).toBe(2);
  });

  it("should reject invalid emoji", () => {
    const result = toggleReaction(cardId, "u1", "Alice", "💀");
    expect(result).toBeNull();
  });

  it("should include reactions in getBoardFull", () => {
    toggleReaction(cardId, "u1", "Alice", "👍");
    toggleReaction(cardId, "u2", "Bob", "❤️");

    const full = getBoardFull(boardId)!;
    const card = full.columns[0]!.cards[0]!;
    expect(card.reactions.length).toBe(2);
  });

  it("should cascade delete reactions when card is deleted", () => {
    toggleReaction(cardId, "u1", "Alice", "👍");
    toggleReaction(cardId, "u2", "Bob", "🔥");
    expect(getReactions(cardId).length).toBe(2);

    deleteCard(cardId);
    expect(getReactions(cardId).length).toBe(0);
  });
});
