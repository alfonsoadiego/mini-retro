import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { setupTestDb, resetDb } from "../helpers/db.ts";
import { createBoard, getBoardFull, updateBoard } from "../../src/models/board.ts";
import { addColumn, getColumns } from "../../src/models/column.ts";
import { addCard, updateCard, getCard } from "../../src/models/card.ts";

beforeEach(() => {
  setupTestDb();
});

afterEach(() => {
  resetDb();
});

describe("Card content boundary tests", () => {
  let boardId: string;
  let colId: string;

  beforeEach(() => {
    const board = createBoard("Test", "u1");
    boardId = board.id;
    colId = getColumns(boardId)[0]!.id;
  });

  it("should accept 1 character content", () => {
    const card = addCard(boardId, colId, "u1", "A", "x");
    expect(card).not.toBeNull();
    expect(card!.content).toBe("x");
  });

  it("should accept 999 character content", () => {
    const card = addCard(boardId, colId, "u1", "A", "x".repeat(999));
    expect(card).not.toBeNull();
    expect(card!.content.length).toBe(999);
  });

  it("should accept exactly 1000 character content", () => {
    const card = addCard(boardId, colId, "u1", "A", "x".repeat(1000));
    expect(card).not.toBeNull();
    expect(card!.content.length).toBe(1000);
  });

  it("should reject 1001 character content", () => {
    const card = addCard(boardId, colId, "u1", "A", "x".repeat(1001));
    expect(card).toBeNull();
  });

  it("should reject 5000 character content", () => {
    const card = addCard(boardId, colId, "u1", "A", "x".repeat(5000));
    expect(card).toBeNull();
  });

  it("should accept update with 1000 chars", () => {
    const card = addCard(boardId, colId, "u1", "A", "original");
    const updated = updateCard(card!.id, "x".repeat(1000));
    expect(updated).not.toBeNull();
    expect(updated!.content.length).toBe(1000);
  });

  it("should reject update with 1001 chars", () => {
    const card = addCard(boardId, colId, "u1", "A", "original");
    const updated = updateCard(card!.id, "x".repeat(1001));
    expect(updated).toBeNull();
    // Verify original content is preserved
    const original = getCard(card!.id);
    expect(original!.content).toBe("original");
  });
});

describe("Column max limit boundary tests", () => {
  let boardId: string;

  beforeEach(() => {
    const board = createBoard("Test", "u1");
    boardId = board.id;
  });

  it("should start with 3 default columns", () => {
    expect(getColumns(boardId).length).toBe(3);
  });

  it("should allow 4th column", () => {
    const col = addColumn(boardId, "Fourth");
    expect(col).not.toBeNull();
    expect(getColumns(boardId).length).toBe(4);
  });

  it("should allow 5th column", () => {
    addColumn(boardId, "Fourth");
    const col = addColumn(boardId, "Fifth");
    expect(col).not.toBeNull();
    expect(getColumns(boardId).length).toBe(5);
  });

  it("should reject 6th column", () => {
    addColumn(boardId, "Fourth");
    addColumn(boardId, "Fifth");
    const col = addColumn(boardId, "Sixth");
    expect(col).toBeNull();
    expect(getColumns(boardId).length).toBe(5);
  });
});

describe("Card position auto-increment", () => {
  let boardId: string;
  let colId: string;

  beforeEach(() => {
    const board = createBoard("Test", "u1");
    boardId = board.id;
    colId = getColumns(boardId)[0]!.id;
  });

  it("should assign position 0 to first card", () => {
    const card = addCard(boardId, colId, "u1", "A", "First");
    expect(card!.position).toBe(0);
  });

  it("should increment positions sequentially", () => {
    const c1 = addCard(boardId, colId, "u1", "A", "First");
    const c2 = addCard(boardId, colId, "u1", "A", "Second");
    const c3 = addCard(boardId, colId, "u1", "A", "Third");

    expect(c1!.position).toBe(0);
    expect(c2!.position).toBe(1);
    expect(c3!.position).toBe(2);
  });

  it("should maintain positions in different columns independently", () => {
    const cols = getColumns(boardId);
    const col2Id = cols[1]!.id;

    const c1 = addCard(boardId, colId, "u1", "A", "Col1-Card1");
    const c2 = addCard(boardId, col2Id, "u1", "A", "Col2-Card1");
    const c3 = addCard(boardId, colId, "u1", "A", "Col1-Card2");
    const c4 = addCard(boardId, col2Id, "u1", "A", "Col2-Card2");

    expect(c1!.position).toBe(0);
    expect(c2!.position).toBe(0);
    expect(c3!.position).toBe(1);
    expect(c4!.position).toBe(1);
  });
});

describe("Board UUID uniqueness", () => {
  it("should generate unique board IDs", () => {
    const ids = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const board = createBoard(`Board ${i}`, "u1");
      expect(ids.has(board.id)).toBe(false);
      ids.add(board.id);
    }
    expect(ids.size).toBe(50);
  });

  it("should generate valid UUID v4 format for board IDs", () => {
    const board = createBoard("UUID Test", "u1");
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    expect(uuidRegex.test(board.id)).toBe(true);
  });

  it("should generate valid UUID v4 format for column IDs", () => {
    const board = createBoard("UUID Test", "u1");
    const cols = getColumns(board.id);
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    for (const col of cols) {
      expect(uuidRegex.test(col.id)).toBe(true);
    }
  });

  it("should generate valid UUID v4 format for card IDs", () => {
    const board = createBoard("UUID Test", "u1");
    const cols = getColumns(board.id);
    const card = addCard(board.id, cols[0]!.id, "u1", "A", "Test");
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    expect(uuidRegex.test(card!.id)).toBe(true);
  });
});
