import { getDb } from "../db/connection.ts";

export interface Board {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
  expires_at: string | null;
  is_active: number;
}

export interface BoardWithColumns extends Board {
  columns: ColumnWithCards[];
}

export interface Column {
  id: string;
  board_id: string;
  name: string;
  color: string;
  position: number;
}

export interface ColumnWithCards extends Column {
  cards: Card[];
}

export interface Card {
  id: string;
  column_id: string;
  board_id: string;
  author_id: string;
  author_name: string;
  content: string;
  position: number;
  created_at: string;
}

const DEFAULT_COLUMNS = [
  "What went well",
  "What didn't go well",
  "What can we improve",
];

const COLUMN_COLORS = [
  "#4ade80", // green
  "#f87171", // red
  "#60a5fa", // blue
  "#a78bfa", // purple
  "#fbbf24", // amber
];

export function createBoard(
  name: string,
  createdBy: string,
  columnNames?: string[]
): Board {
  const db = getDb();
  const id = crypto.randomUUID();
  const cols = columnNames?.length ? columnNames : DEFAULT_COLUMNS;

  db.run(
    "INSERT INTO boards (id, name, created_by) VALUES (?, ?, ?)",
    [id, name, createdBy]
  );

  for (let i = 0; i < cols.length; i++) {
    db.run(
      "INSERT INTO columns (id, board_id, name, color, position) VALUES (?, ?, ?, ?, ?)",
      [crypto.randomUUID(), id, cols[i]!, COLUMN_COLORS[i % COLUMN_COLORS.length]!, i]
    );
  }

  return db.query<Board, [string]>(
    "SELECT * FROM boards WHERE id = ?"
  ).get(id)!;
}

export function listBoards(): Board[] {
  return getDb()
    .query<Board, []>("SELECT * FROM boards ORDER BY created_at DESC")
    .all();
}

export function getBoard(id: string): Board | null {
  return getDb()
    .query<Board, [string]>("SELECT * FROM boards WHERE id = ? AND is_active = 1")
    .get(id);
}

export function getBoardFull(id: string): BoardWithColumns | null {
  const db = getDb();
  const board = getBoard(id);
  if (!board) return null;

  const columns = db
    .query<Column, [string]>(
      "SELECT * FROM columns WHERE board_id = ? ORDER BY position"
    )
    .all(id);

  const cards = db
    .query<Card, [string]>(
      "SELECT * FROM cards WHERE board_id = ? ORDER BY position, created_at"
    )
    .all(id);

  const cardsByColumn = new Map<string, Card[]>();
  for (const card of cards) {
    const list = cardsByColumn.get(card.column_id) || [];
    list.push(card);
    cardsByColumn.set(card.column_id, list);
  }

  return {
    ...board,
    columns: columns.map((col) => ({
      ...col,
      cards: cardsByColumn.get(col.id) || [],
    })),
  };
}

export function updateBoard(
  id: string,
  updates: { name?: string; is_active?: number }
): Board | null {
  const db = getDb();
  const fields: string[] = [];
  const values: unknown[] = [];

  if (updates.name !== undefined) {
    fields.push("name = ?");
    values.push(updates.name);
  }
  if (updates.is_active !== undefined) {
    fields.push("is_active = ?");
    values.push(updates.is_active);
  }

  if (fields.length === 0) return getBoard(id);

  values.push(id);
  db.run(`UPDATE boards SET ${fields.join(", ")} WHERE id = ?`, values);

  return db
    .query<Board, [string]>("SELECT * FROM boards WHERE id = ?")
    .get(id);
}

export function deleteBoard(id: string): boolean {
  const result = getDb().run("DELETE FROM boards WHERE id = ?", [id]);
  return result.changes > 0;
}
