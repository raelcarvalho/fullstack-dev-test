import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../src/config/env.js";

describe("loadConfig", () => {
  it("defaults to a safe local demo configuration", () => {
    expect(loadConfig({})).toEqual({
      host: "127.0.0.1",
      port: 3333,
      frontendOrigin: "http://localhost:3000",
      llm: { mode: "demo" },
      cache: { enabled: true, ttlSeconds: 300, sqlitePath: "./data/suggestions.sqlite" },
      rateLimit: { max: 10, windowMs: 60000 },
    });
  });

  it("treats empty values as unset", () => {
    expect(loadConfig({ PORT: "", OPENAI_API_KEY: "" }).port).toBe(3333);
  });

  it("parses openai mode", () => {
    const config = loadConfig({ LLM_MODE: "openai", OPENAI_API_KEY: "key", OPENAI_MODEL: "m", LLM_TIMEOUT_MS: "5000", CACHE_ENABLED: "false" });
    expect(config.llm).toEqual({ mode: "openai", apiKey: "key", model: "m", timeoutMs: 5000 });
    expect(config.cache.enabled).toBe(false);
  });

  it("requires a key in openai mode", () => {
    expect(() => loadConfig({ LLM_MODE: "openai" })).toThrow(ConfigError);
  });

  it.each([
    { LLM_MODE: "mock" },
    { PORT: "abc" },
    { CACHE_ENABLED: "yes" },
    { FRONTEND_ORIGIN: "not a url" },
  ])("rejects invalid values %o without echoing secrets", (env) => {
    expect(() => loadConfig({ ...env, OPENAI_API_KEY: "sk-hidden" })).toThrow(ConfigError);
    try {
      loadConfig({ ...env, OPENAI_API_KEY: "sk-hidden" });
    } catch (error) {
      expect(String(error)).not.toContain("sk-hidden");
    }
  });
});
