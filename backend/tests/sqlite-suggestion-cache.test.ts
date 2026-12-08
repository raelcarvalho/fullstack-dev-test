import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createSqliteSuggestionCache } from "../src/database/sqlite-suggestion-cache.js";
import { IN_MEMORY_DATABASE, openSqliteDatabase, resolveDatabasePath } from "../src/database/sqlite.js";
import { AI_SUGGESTIONS } from "./helpers.js";

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function temporaryDatabasePath(): string {
  const directory = mkdtempSync(join(tmpdir(), "suggestion-cache-"));
  temporaryDirectories.push(directory);
  return join(directory, "nested", "cache.sqlite");
}

function countRows(database: ReturnType<typeof openSqliteDatabase>): number {
  const row = database.prepare("SELECT COUNT(*) AS total FROM suggestion_cache").get();
  return Number(row?.total);
}

describe("SQLite suggestion cache", () => {
  it("persists valid entries across reopen", () => {
    const path = temporaryDatabasePath();
    const now = () => 1000;

    const first = openSqliteDatabase(path);
    createSqliteSuggestionCache(first, { now }).set("key", AI_SUGGESTIONS, 5000);
    first.close();

    const reopened = openSqliteDatabase(path);
    expect(createSqliteSuggestionCache(reopened, { now }).get("key")).toEqual(AI_SUGGESTIONS);
    reopened.close();
  });

  it("treats expired entries as misses and removes them", () => {
    const clock = { time: 1000 };
    const database = openSqliteDatabase(IN_MEMORY_DATABASE);
    const cache = createSqliteSuggestionCache(database, { now: () => clock.time });
    cache.set("key", AI_SUGGESTIONS, 2000);
    clock.time = 2000;
    expect(cache.get("key")).toBeNull();
    expect(countRows(database)).toBe(0);
    database.close();
  });

  it("treats corrupt or invalid rows as misses and removes them", () => {
    const database = openSqliteDatabase(IN_MEMORY_DATABASE);
    const cache = createSqliteSuggestionCache(database, { now: () => 1000 });
    const insert = database.prepare("INSERT INTO suggestion_cache VALUES (?, ?, ?, ?)");
    insert.run("corrupt", "{not json", 1000, 9000);
    insert.run("invalid", JSON.stringify(["only one"]), 1000, 9000);
    expect(cache.get("corrupt")).toBeNull();
    expect(cache.get("invalid")).toBeNull();
    expect(countRows(database)).toBe(0);
    database.close();
  });

  it("purges expired rows and evicts the oldest entries beyond the cap", () => {
    const clock = { time: 1000 };
    const database = openSqliteDatabase(IN_MEMORY_DATABASE);
    const cache = createSqliteSuggestionCache(database, { now: () => clock.time, maxEntries: 2 });

    cache.set("expiring", AI_SUGGESTIONS, 1500);
    clock.time = 2000;
    cache.set("oldest", AI_SUGGESTIONS, 99999);
    clock.time = 3000;
    cache.set("middle", AI_SUGGESTIONS, 99999);
    clock.time = 4000;
    cache.set("newest", AI_SUGGESTIONS, 99999);

    expect(countRows(database)).toBe(2);
    expect(cache.get("oldest")).toBeNull();
    expect(cache.get("middle")).toEqual(AI_SUGGESTIONS);
    expect(cache.get("newest")).toEqual(AI_SUGGESTIONS);
    database.close();
  });

  it("stores only the digest, suggestions and timestamps", () => {
    const database = openSqliteDatabase(IN_MEMORY_DATABASE);
    const columns = database.prepare("PRAGMA table_info(suggestion_cache)").all().map((column) => column.name);
    expect(columns).toEqual(["cache_key", "suggestions_json", "created_at", "expires_at"]);
    database.close();
  });

  it("resolves relative paths from the given base directory", () => {
    const base = resolve("app-root");
    const absolute = resolve("elsewhere", "cache.sqlite");
    expect(resolveDatabasePath("./data/x.sqlite", base)).toBe(join(base, "data", "x.sqlite"));
    expect(resolveDatabasePath(absolute, base)).toBe(absolute);
    expect(resolveDatabasePath(IN_MEMORY_DATABASE, base)).toBe(IN_MEMORY_DATABASE);
  });
});
