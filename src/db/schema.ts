import { getDb } from "./connection.ts";

export function initSchema() {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS boards (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      created_by  TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at  TEXT,
      is_active   INTEGER NOT NULL DEFAULT 1,
      reveal_cards INTEGER NOT NULL DEFAULT 1,
      hidden_by   TEXT,
      hidden_by_name TEXT
    )
  `);

  // Migration: add reveal_cards column if missing (existing DBs)
  try {
    db.exec("ALTER TABLE boards ADD COLUMN reveal_cards INTEGER NOT NULL DEFAULT 1");
  } catch {
    // Column already exists
  }

  // Migration: track who hid the cards, so only they can reveal them again
  try {
    db.exec("ALTER TABLE boards ADD COLUMN hidden_by TEXT");
  } catch {
    // Column already exists
  }
  try {
    db.exec("ALTER TABLE boards ADD COLUMN hidden_by_name TEXT");
  } catch {
    // Column already exists
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS columns (
      id          TEXT PRIMARY KEY,
      board_id    TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      name        TEXT NOT NULL,
      color       TEXT NOT NULL DEFAULT '#60a5fa',
      position    INTEGER NOT NULL,
      UNIQUE(board_id, position)
    )
  `);

  // Migration: add color column if missing (existing DBs)
  try {
    db.exec("ALTER TABLE columns ADD COLUMN color TEXT NOT NULL DEFAULT '#60a5fa'");
  } catch {
    // Column already exists
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS cards (
      id          TEXT PRIMARY KEY,
      column_id   TEXT NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
      board_id    TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      author_id   TEXT NOT NULL,
      author_name TEXT NOT NULL,
      content     TEXT NOT NULL,
      position    INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS reactions (
      id        TEXT PRIMARY KEY,
      card_id   TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
      user_id   TEXT NOT NULL,
      user_name TEXT NOT NULL,
      emoji     TEXT NOT NULL,
      UNIQUE(card_id, user_id, emoji)
    )
  `);

  db.exec("CREATE INDEX IF NOT EXISTS idx_cards_column ON cards(column_id)");
  db.exec("CREATE INDEX IF NOT EXISTS idx_columns_board ON columns(board_id)");
  db.exec("CREATE INDEX IF NOT EXISTS idx_cards_board ON cards(board_id)");
  db.exec("CREATE INDEX IF NOT EXISTS idx_reactions_card ON reactions(card_id)");
}
