import type { DatabaseSync } from "node:sqlite";
import { buildApp } from "./app.js";
import { type AppConfig, loadConfig } from "./config/env.js";
import { openSqliteDatabase, resolveDatabasePath } from "./database/sqlite.js";
import { createSqliteSuggestionCache, type SqliteSuggestionCache } from "./database/sqlite-suggestion-cache.js";
import { createOpenAiClient, createOpenAiProvider } from "./suggestions/openai-provider.js";
import { createSuggestionService, type SuggestionService } from "./suggestions/suggestion.service.js";

type CacheSetup = { database: DatabaseSync | null; cache: SqliteSuggestionCache | null; failed: boolean };

function openCache(config: AppConfig): CacheSetup {
  if (!config.cache.enabled || config.llm.mode === "demo") return { database: null, cache: null, failed: false };
  try {
    const database = openSqliteDatabase(resolveDatabasePath(config.cache.sqlitePath, process.cwd()));
    const cache = createSqliteSuggestionCache(database, { now: Date.now });
    cache.purgeExpired();
    return { database, cache, failed: false };
  } catch {
    return { database: null, cache: null, failed: true };
  }
}

function createService(config: AppConfig, cache: SqliteSuggestionCache | null): SuggestionService {
  if (config.llm.mode === "demo") return createSuggestionService({ mode: "demo" });
  return createSuggestionService({
    mode: "openai",
    provider: createOpenAiProvider({
      client: createOpenAiClient(config.llm.apiKey, config.llm.timeoutMs),
      model: config.llm.model,
    }),
    model: config.llm.model,
    cache,
    cacheTtlMs: config.cache.ttlSeconds * 1000,
    now: Date.now,
  });
}

async function start(): Promise<void> {
  const config = loadConfig(process.env);
  const { database, cache, failed } = openCache(config);

  const app = await buildApp({
    service: createService(config, cache),
    frontendOrigin: config.frontendOrigin,
    rateLimit: config.rateLimit,
    logger: { level: "info" },
  });

  if (failed) app.log.warn({ cacheFailure: "init" }, "cache unavailable, continuing without cache");
  app.log.info({ llmMode: config.llm.mode, cache: cache ? "enabled" : "disabled" }, "configuration loaded");

  app.addHook("onClose", () => {
    database?.close();
  });

  const shutdown = (): void => {
    app.close().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  await app.listen({ host: config.host, port: config.port });
}

start().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Failed to start server";
  console.error(message);
  process.exit(1);
});
