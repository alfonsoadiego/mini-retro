import { getDb } from "../db/connection.ts";

export interface Board {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
  expires_at: string | null;
  is_active: number;
  reveal_cards: number;
  hidden_by: string | null;
  hidden_by_name: string | null;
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
  cards: CardWithReactions[];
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

export interface Reaction {
  id: string;
  card_id: string;
  user_id: string;
  user_name: string;
  emoji: string;
}

export interface CardWithReactions extends Card {
  reactions: Reaction[];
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
    .query<Board, [string]>("SELECT * FROM boards WHERE id = ?")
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

  const reactions = db
    .query<Reaction, [string]>(
      "SELECT r.* FROM reactions r JOIN cards c ON r.card_id = c.id WHERE c.board_id = ?"
    )
    .all(id);

  const reactionsByCard = new Map<string, Reaction[]>();
  for (const r of reactions) {
    const list = reactionsByCard.get(r.card_id) || [];
    list.push(r);
    reactionsByCard.set(r.card_id, list);
  }

  const cardsByColumn = new Map<string, CardWithReactions[]>();
  for (const card of cards) {
    const list = cardsByColumn.get(card.column_id) || [];
    list.push({ ...card, reactions: reactionsByCard.get(card.id) || [] });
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

/**
 * Cards may only be revealed by whoever hid them. Boards hidden before this
 * rule existed carry no owner, so any admin can still reveal them.
 */
export function canRevealCards(
  board: Pick<Board, "hidden_by">,
  userSub: string
): boolean {
  return !board.hidden_by || board.hidden_by === userSub;
}

export function updateBoard(
  id: string,
  updates: {
    name?: string;
    is_active?: number;
    reveal_cards?: number;
    hidden_by?: string | null;
    hidden_by_name?: string | null;
  }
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
  if (updates.reveal_cards !== undefined) {
    fields.push("reveal_cards = ?");
    values.push(updates.reveal_cards);
  }
  if (updates.hidden_by !== undefined) {
    fields.push("hidden_by = ?");
    values.push(updates.hidden_by);
  }
  if (updates.hidden_by_name !== undefined) {
    fields.push("hidden_by_name = ?");
    values.push(updates.hidden_by_name);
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
