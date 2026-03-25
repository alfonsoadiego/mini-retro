import { Database } from "bun:sqlite";
import { setDb, resetDb } from "../../src/db/connection.ts";
import { initSchema } from "../../src/db/schema.ts";

/** Create a fresh in-memory SQLite DB, initialize schema, and inject it */
export function setupTestDb(): Database {
  const db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  setDb(db);
  initSchema();
  return db;
}

export { resetDb };
