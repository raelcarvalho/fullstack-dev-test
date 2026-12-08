import { describe, expect, it } from "vitest";
import { createSqliteSuggestionCache } from "../src/database/sqlite-suggestion-cache.js";
import { IN_MEMORY_DATABASE, openSqliteDatabase } from "../src/database/sqlite.js";
import type { LlmProvider } from "../src/suggestions/llm-provider.js";
import type { SuggestionCache } from "../src/suggestions/suggestion-cache.js";
import { createSuggestionService } from "../src/suggestions/suggestion.service.js";
import { AI_SUGGESTIONS, VALID_INPUT, fakeProvider, memoryCache, silentLogger } from "./helpers.js";

const TTL_MS = 300000;

function buildService(provider: LlmProvider, cache: SuggestionCache | null, clock = { time: 1000 }, model = "model-a") {
  return createSuggestionService({ mode: "openai", provider, model, cache, cacheTtlMs: TTL_MS, now: () => clock.time });
}

describe("suggestion service cache flow", () => {
  it("serves a normalized repeat from cache without a second provider call", async () => {
    const provider = fakeProvider();
    const service = buildService(provider, memoryCache());
    const first = await service.generate(VALID_INPUT, silentLogger());
    const second = await service.generate({ occasion: " BIRTHDAY", relationship: "friend  ", language: "en" }, silentLogger());
    expect(first).toEqual({ suggestions: AI_SUGGESTIONS, source: "ai" });
    expect(second).toEqual({ suggestions: AI_SUGGESTIONS, source: "cache" });
    expect(provider.generate).toHaveBeenCalledTimes(1);
  });

  it("misses after expiry using the real SQLite cache", async () => {
    const clock = { time: 1000 };
    const database = openSqliteDatabase(IN_MEMORY_DATABASE);
    const cache = createSqliteSuggestionCache(database, { now: () => clock.time });
    const provider = fakeProvider();
    const service = buildService(provider, cache, clock);

    await service.generate(VALID_INPUT, silentLogger());
    clock.time += TTL_MS;
    const afterExpiry = await service.generate(VALID_INPUT, silentLogger());

    expect(afterExpiry.source).toBe("ai");
    expect(provider.generate).toHaveBeenCalledTimes(2);
    database.close();
  });

  it("caches each language separately", async () => {
    const provider = fakeProvider();
    const service = buildService(provider, memoryCache());
    await service.generate(VALID_INPUT, silentLogger());
    const portuguese = await service.generate({ ...VALID_INPUT, language: "pt-BR" }, silentLogger());
    expect(portuguese.source).toBe("ai");
    expect(provider.generate).toHaveBeenCalledTimes(2);
  });

  it("misses when the model changes", async () => {
    const cache = memoryCache();
    const provider = fakeProvider();
    await buildService(provider, cache, { time: 1 }, "model-a").generate(VALID_INPUT, silentLogger());
    const result = await buildService(provider, cache, { time: 1 }, "model-b").generate(VALID_INPUT, silentLogger());
    expect(result.source).toBe("ai");
    expect(provider.generate).toHaveBeenCalledTimes(2);
  });

  it("never caches fallback results, so a recovered provider is used next", async () => {
    const cache = memoryCache();
    const failing = await buildService(fakeProvider("server_error"), cache).generate(VALID_INPUT, silentLogger());
    expect(failing.source).toBe("fallback");
    expect(cache.entries.size).toBe(0);

    const recovered = await buildService(fakeProvider(), cache).generate(VALID_INPUT, silentLogger());
    expect(recovered.source).toBe("ai");
  });

  it("generates normally when the cache is disabled", async () => {
    const provider = fakeProvider();
    const service = buildService(provider, null);
    expect((await service.generate(VALID_INPUT, silentLogger())).source).toBe("ai");
    expect((await service.generate(VALID_INPUT, silentLogger())).source).toBe("ai");
    expect(provider.generate).toHaveBeenCalledTimes(2);
  });

  it("generates normally when the cache throws", async () => {
    const brokenCache: SuggestionCache = {
      get: () => {
        throw new Error("disk I/O error");
      },
      set: () => {
        throw new Error("disk I/O error");
      },
    };
    const logger = silentLogger();
    const result = await buildService(fakeProvider(), brokenCache).generate(VALID_INPUT, logger);
    expect(result.source).toBe("ai");
    expect(logger.warn).toHaveBeenCalledWith({ cacheFailure: "read" }, expect.any(String));
    expect(logger.warn).toHaveBeenCalledWith({ cacheFailure: "write" }, expect.any(String));
  });

  it("logs a safe failure category without user text", async () => {
    const logger = silentLogger();
    await buildService(fakeProvider("rate_limited"), null).generate(VALID_INPUT, logger);
    const logged = JSON.stringify(logger.warn.mock.calls);
    expect(logged).toContain("rate_limited");
    expect(logged).not.toContain("Birthday");
  });
});
