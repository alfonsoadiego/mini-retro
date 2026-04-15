import { getDb } from "../db/connection.ts";
import type { Column } from "./board.ts";

const MAX_COLUMNS = 5;

export function getColumns(boardId: string): Column[] {
  return getDb()
    .query<Column, [string]>(
      "SELECT * FROM columns WHERE board_id = ? ORDER BY position"
    )
    .all(boardId);
}

const COLUMN_COLORS = ["#4ade80", "#f87171", "#60a5fa", "#a78bfa", "#fbbf24"];

export function addColumn(boardId: string, name: string): Column | null {
  const db = getDb();
  const existing = db
    .query<{ count: number }, [string]>(
      "SELECT COUNT(*) as count FROM columns WHERE board_id = ?"
    )
    .get(boardId);

  if (existing && existing.count >= MAX_COLUMNS) return null;

  const maxPos = db
    .query<{ max_pos: number | null }, [string]>(
      "SELECT MAX(position) as max_pos FROM columns WHERE board_id = ?"
    )
    .get(boardId);
  const position = (maxPos?.max_pos ?? -1) + 1;
  const id = crypto.randomUUID();
  const color = COLUMN_COLORS[position % COLUMN_COLORS.length]!;

  db.run(
    "INSERT INTO columns (id, board_id, name, color, position) VALUES (?, ?, ?, ?, ?)",
    [id, boardId, name, color, position]
  );

  return db.query<Column, [string]>("SELECT * FROM columns WHERE id = ?").get(id)!;
}

export function renameColumn(id: string, name: string): Column | null {
  const db = getDb();
  db.run("UPDATE columns SET name = ? WHERE id = ?", [name, id]);
  return db.query<Column, [string]>("SELECT * FROM columns WHERE id = ?").get(id);
}

export function recolorColumn(id: string, color: string): Column | null {
  const db = getDb();
  db.run("UPDATE columns SET color = ? WHERE id = ?", [color, id]);
  return db.query<Column, [string]>("SELECT * FROM columns WHERE id = ?").get(id);
}

export function deleteColumn(id: string): boolean {
  const result = getDb().run("DELETE FROM columns WHERE id = ?", [id]);
  return result.changes > 0;
}
