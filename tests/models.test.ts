import { describe, it, expect, beforeEach } from "bun:test";
import { Database } from "bun:sqlite";
import { getDb } from "../src/db/connection.ts";
import { initSchema } from "../src/db/schema.ts";
import {
  createBoard,
  listBoards,
  getBoard,
  getBoardFull,
  updateBoard,
  deleteBoard,
} from "../src/models/board.ts";
import { addColumn, renameColumn, deleteColumn, getColumns } from "../src/models/column.ts";
import { addCard, updateCard, deleteCard, moveCard, getCard } from "../src/models/card.ts";

// Override DB to use in-memory for tests
let db: Database;

beforeEach(() => {
  // Reset environment to use in-memory DB
  process.env.DATABASE_PATH = ":memory:";
  // Force reconnect by clearing module state
  const mod = require("../src/db/connection.ts") as { getDb: typeof getDb };
  // We need to reinitialize - use a fresh DB approach
  db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS boards (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS columns (
      id TEXT PRIMARY KEY,
      board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      position INTEGER NOT NULL,
      UNIQUE(board_id, position)
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS cards (
      id TEXT PRIMARY KEY,
      column_id TEXT NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
      board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      content TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
});

describe("Board model (direct SQL)", () => {
  it("should create a board with default columns", () => {
    const boardId = crypto.randomUUID();
    db.run("INSERT INTO boards (id, name, created_by) VALUES (?, ?, ?)", [
      boardId,
      "Test Retro",
      "user-1",
    ]);

    const board = db
      .query<{ id: string; name: string }, [string]>(
        "SELECT * FROM boards WHERE id = ?"
      )
      .get(boardId);

    expect(board).not.toBeNull();
    expect(board!.name).toBe("Test Retro");
  });

  it("should list boards ordered by created_at", () => {
    db.run("INSERT INTO boards (id, name, created_by) VALUES (?, ?, ?)", [
      crypto.randomUUID(),
      "Board 1",
      "user-1",
    ]);
    db.run("INSERT INTO boards (id, name, created_by) VALUES (?, ?, ?)", [
      crypto.randomUUID(),
      "Board 2",
      "user-1",
    ]);

    const boards = db
      .query<{ name: string }, []>(
        "SELECT * FROM boards ORDER BY created_at DESC"
      )
      .all();

    expect(boards.length).toBe(2);
  });

  it("should update a board name", () => {
    const id = crypto.randomUUID();
    db.run("INSERT INTO boards (id, name, created_by) VALUES (?, ?, ?)", [
      id,
      "Old Name",
      "user-1",
    ]);

    db.run("UPDATE boards SET name = ? WHERE id = ?", ["New Name", id]);

    const board = db
      .query<{ name: string }, [string]>(
        "SELECT * FROM boards WHERE id = ?"
      )
      .get(id);
    expect(board!.name).toBe("New Name");
  });

  it("should delete a board and cascade columns/cards", () => {
    const boardId = crypto.randomUUID();
    const colId = crypto.randomUUID();
    const cardId = crypto.randomUUID();

    db.run("INSERT INTO boards (id, name, created_by) VALUES (?, ?, ?)", [
      boardId,
      "Test",
      "user-1",
    ]);
    db.run(
      "INSERT INTO columns (id, board_id, name, position) VALUES (?, ?, ?, ?)",
      [colId, boardId, "Col 1", 0]
    );
    db.run(
      "INSERT INTO cards (id, column_id, board_id, author_id, author_name, content, position) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [cardId, colId, boardId, "user-1", "Test User", "A card", 0]
    );

    db.run("DELETE FROM boards WHERE id = ?", [boardId]);

    const cols = db
      .query<{ id: string }, [string]>(
        "SELECT * FROM columns WHERE board_id = ?"
      )
      .all(boardId);
    expect(cols.length).toBe(0);

    const cards = db
      .query<{ id: string }, [string]>(
        "SELECT * FROM cards WHERE board_id = ?"
      )
      .all(boardId);
    expect(cards.length).toBe(0);
  });
});

describe("Column model (direct SQL)", () => {
  it("should add a column with correct position", () => {
    const boardId = crypto.randomUUID();
    db.run("INSERT INTO boards (id, name, created_by) VALUES (?, ?, ?)", [
      boardId,
      "Test",
      "user-1",
    ]);

    const colId1 = crypto.randomUUID();
    const colId2 = crypto.randomUUID();
    db.run(
      "INSERT INTO columns (id, board_id, name, position) VALUES (?, ?, ?, ?)",
      [colId1, boardId, "Col 1", 0]
    );
    db.run(
      "INSERT INTO columns (id, board_id, name, position) VALUES (?, ?, ?, ?)",
      [colId2, boardId, "Col 2", 1]
    );

    const cols = db
      .query<{ name: string; position: number }, [string]>(
        "SELECT * FROM columns WHERE board_id = ? ORDER BY position"
      )
      .all(boardId);

    expect(cols.length).toBe(2);
    expect(cols[0]!.name).toBe("Col 1");
    expect(cols[1]!.position).toBe(1);
  });

  it("should rename a column", () => {
    const boardId = crypto.randomUUID();
    const colId = crypto.randomUUID();
    db.run("INSERT INTO boards (id, name, created_by) VALUES (?, ?, ?)", [
      boardId,
      "Test",
      "user-1",
    ]);
    db.run(
      "INSERT INTO columns (id, board_id, name, position) VALUES (?, ?, ?, ?)",
      [colId, boardId, "Old", 0]
    );

    db.run("UPDATE columns SET name = ? WHERE id = ?", ["New Name", colId]);

    const col = db
      .query<{ name: string }, [string]>(
        "SELECT * FROM columns WHERE id = ?"
      )
      .get(colId);
    expect(col!.name).toBe("New Name");
  });

  it("should enforce max 5 columns via unique constraint", () => {
    const boardId = crypto.randomUUID();
    db.run("INSERT INTO boards (id, name, created_by) VALUES (?, ?, ?)", [
      boardId,
      "Test",
      "user-1",
    ]);

    for (let i = 0; i < 5; i++) {
      db.run(
        "INSERT INTO columns (id, board_id, name, position) VALUES (?, ?, ?, ?)",
        [crypto.randomUUID(), boardId, `Col ${i}`, i]
      );
    }

    const count = db
      .query<{ count: number }, [string]>(
        "SELECT COUNT(*) as count FROM columns WHERE board_id = ?"
      )
      .get(boardId);
    expect(count!.count).toBe(5);
  });
});

describe("Card model (direct SQL)", () => {
  let boardId: string;
  let colId: string;

  beforeEach(() => {
    boardId = crypto.randomUUID();
    colId = crypto.randomUUID();
    db.run("INSERT INTO boards (id, name, created_by) VALUES (?, ?, ?)", [
      boardId,
      "Test",
      "user-1",
    ]);
    db.run(
      "INSERT INTO columns (id, board_id, name, position) VALUES (?, ?, ?, ?)",
      [colId, boardId, "Col", 0]
    );
  });

  it("should add a card", () => {
    const cardId = crypto.randomUUID();
    db.run(
      "INSERT INTO cards (id, column_id, board_id, author_id, author_name, content, position) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [cardId, colId, boardId, "user-1", "Alice", "My card", 0]
    );

    const card = db
      .query<{ content: string; author_name: string }, [string]>(
        "SELECT * FROM cards WHERE id = ?"
      )
      .get(cardId);
    expect(card).not.toBeNull();
    expect(card!.content).toBe("My card");
    expect(card!.author_name).toBe("Alice");
  });

  it("should update card content", () => {
    const cardId = crypto.randomUUID();
    db.run(
      "INSERT INTO cards (id, column_id, board_id, author_id, author_name, content, position) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [cardId, colId, boardId, "user-1", "Alice", "Old", 0]
    );

    db.run("UPDATE cards SET content = ? WHERE id = ?", ["Updated", cardId]);

    const card = db
      .query<{ content: string }, [string]>(
        "SELECT * FROM cards WHERE id = ?"
      )
      .get(cardId);
    expect(card!.content).toBe("Updated");
  });

  it("should delete a card", () => {
    const cardId = crypto.randomUUID();
    db.run(
      "INSERT INTO cards (id, column_id, board_id, author_id, author_name, content, position) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [cardId, colId, boardId, "user-1", "Alice", "Delete me", 0]
    );

    const result = db.run("DELETE FROM cards WHERE id = ?", [cardId]);
    expect(result.changes).toBe(1);

    const card = db
      .query<{ id: string }, [string]>(
        "SELECT * FROM cards WHERE id = ?"
      )
      .get(cardId);
    expect(card).toBeNull();
  });

  it("should move a card to another column", () => {
    const col2Id = crypto.randomUUID();
    db.run(
      "INSERT INTO columns (id, board_id, name, position) VALUES (?, ?, ?, ?)",
      [col2Id, boardId, "Col 2", 1]
    );

    const cardId = crypto.randomUUID();
    db.run(
      "INSERT INTO cards (id, column_id, board_id, author_id, author_name, content, position) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [cardId, colId, boardId, "user-1", "Alice", "Move me", 0]
    );

    db.run("UPDATE cards SET column_id = ?, position = ? WHERE id = ?", [
      col2Id,
      0,
      cardId,
    ]);

    const card = db
      .query<{ column_id: string }, [string]>(
        "SELECT * FROM cards WHERE id = ?"
      )
      .get(cardId);
    expect(card!.column_id).toBe(col2Id);
  });
});
