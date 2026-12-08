import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const IN_MEMORY_DATABASE = ":memory:";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS suggestion_cache (
    cache_key TEXT PRIMARY KEY,
    suggestions_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_suggestion_cache_expires_at
ON suggestion_cache(expires_at);
`;

export function resolveDatabasePath(path: string, baseDirectory: string): string {
  return path === IN_MEMORY_DATABASE ? path : resolve(baseDirectory, path);
}

export function openSqliteDatabase(path: string): DatabaseSync {
  if (path !== IN_MEMORY_DATABASE) {
    mkdirSync(dirname(path), { recursive: true });
  }
  const database = new DatabaseSync(path);
  database.exec(SCHEMA);
  return database;
}
