import { Database } from "bun:sqlite";
import { config } from "../config.ts";

let db: Database | null = null;

export function getDb(): Database {
  if (!db) {
    db = new Database(config.dbPath, { create: true });
    db.exec("PRAGMA journal_mode = WAL");
    db.exec("PRAGMA foreign_keys = ON");
  }
  return db;
}

/** Override the DB instance (for tests with :memory:) */
export function setDb(override: Database) {
  db = override;
}

/** Reset the DB instance (for test teardown) */
export function resetDb() {
  if (db) {
    db.close();
    db = null;
  }
}
