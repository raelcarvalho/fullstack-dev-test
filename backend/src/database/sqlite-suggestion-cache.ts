import type { DatabaseSync } from "node:sqlite";
import type { SuggestionCache } from "../suggestions/suggestion-cache.js";
import { suggestionListSchema } from "../suggestions/suggestion.schema.js";

export const DEFAULT_MAX_CACHE_ENTRIES = 1000;

export type SqliteSuggestionCacheOptions = {
  now: () => number;
  maxEntries?: number;
};

export type SqliteSuggestionCache = SuggestionCache & {
  purgeExpired(): void;
};

function parseSuggestions(json: string): string[] | null {
  try {
    const parsed = suggestionListSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function createSqliteSuggestionCache(
  database: DatabaseSync,
  { now, maxEntries = DEFAULT_MAX_CACHE_ENTRIES }: SqliteSuggestionCacheOptions,
): SqliteSuggestionCache {
  const selectEntry = database.prepare(
    "SELECT suggestions_json, expires_at FROM suggestion_cache WHERE cache_key = ?",
  );
  const deleteEntry = database.prepare("DELETE FROM suggestion_cache WHERE cache_key = ?");
  const upsertEntry = database.prepare(
    `INSERT INTO suggestion_cache (cache_key, suggestions_json, created_at, expires_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(cache_key) DO UPDATE SET
       suggestions_json = excluded.suggestions_json,
       created_at = excluded.created_at,
       expires_at = excluded.expires_at`,
  );
  const deleteExpired = database.prepare("DELETE FROM suggestion_cache WHERE expires_at <= ?");
  const evictOverflow = database.prepare(
    `DELETE FROM suggestion_cache WHERE cache_key IN (
       SELECT cache_key FROM suggestion_cache
       ORDER BY created_at DESC, cache_key ASC
       LIMIT -1 OFFSET ?
     )`,
  );

  function purgeExpired(): void {
    deleteExpired.run(now());
  }

  return {
    purgeExpired,

    get(key) {
      const row = selectEntry.get(key);
      if (!row) return null;

      const { suggestions_json: json, expires_at: expiresAt } = row;
      const suggestions =
        typeof json === "string" && typeof expiresAt === "number" && expiresAt > now()
          ? parseSuggestions(json)
          : null;

      if (!suggestions) deleteEntry.run(key);
      return suggestions;
    },

    set(key, suggestions, expiresAt) {
      upsertEntry.run(key, JSON.stringify(suggestions), now(), expiresAt);
      purgeExpired();
      evictOverflow.run(maxEntries);
    },
  };
}
