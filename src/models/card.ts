import { getDb } from "../db/connection.ts";
import type { Card } from "./board.ts";

const MAX_CONTENT_LENGTH = 1000;

export function addCard(
  boardId: string,
  columnId: string,
  authorId: string,
  authorName: string,
  content: string
): Card | null {
  if (content.length > MAX_CONTENT_LENGTH) return null;

  const db = getDb();
  const id = crypto.randomUUID();

  const maxPos = db
    .query<{ max_pos: number | null }, [string]>(
      "SELECT MAX(position) as max_pos FROM cards WHERE column_id = ?"
    )
    .get(columnId);

  const position = (maxPos?.max_pos ?? -1) + 1;

  db.run(
    "INSERT INTO cards (id, column_id, board_id, author_id, author_name, content, position) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [id, columnId, boardId, authorId, authorName, content, position]
  );

  return db.query<Card, [string]>("SELECT * FROM cards WHERE id = ?").get(id)!;
}

export function updateCard(id: string, content: string): Card | null {
  if (content.length > MAX_CONTENT_LENGTH) return null;
  const db = getDb();
  db.run("UPDATE cards SET content = ? WHERE id = ?", [content, id]);
  return db.query<Card, [string]>("SELECT * FROM cards WHERE id = ?").get(id);
}

export function deleteCard(id: string): boolean {
  const result = getDb().run("DELETE FROM cards WHERE id = ?", [id]);
  return result.changes > 0;
}

export function moveCard(
  id: string,
  toColumnId: string,
  position: number
): Card | null {
  const db = getDb();
  db.run("UPDATE cards SET column_id = ?, position = ? WHERE id = ?", [
    toColumnId,
    position,
    id,
  ]);
  return db.query<Card, [string]>("SELECT * FROM cards WHERE id = ?").get(id);
}

export function getCard(id: string): Card | null {
  return getDb()
    .query<Card, [string]>("SELECT * FROM cards WHERE id = ?")
    .get(id);
}
