import { getFallbackSuggestions } from "./fallback.js";
import { LlmFailure, type LlmProvider } from "./llm-provider.js";
import { PROMPT_VERSION } from "./prompt.js";
import { createCacheKey, type SuggestionCache } from "./suggestion-cache.js";
import { suggestionListSchema } from "./suggestion.schema.js";
import type { SuggestionInput, SuggestionResult } from "./suggestion.types.js";

export type ServiceLogger = {
  info(details: Record<string, unknown>, message: string): void;
  warn(details: Record<string, unknown>, message: string): void;
};

export type SuggestionServiceOptions =
  | { mode: "demo" }
  | {
      mode: "openai";
      provider: LlmProvider;
      model: string;
      cache: SuggestionCache | null;
      cacheTtlMs: number;
      now: () => number;
    };

export interface SuggestionService {
  generate(input: SuggestionInput, logger: ServiceLogger): Promise<SuggestionResult>;
}

function fallbackResult(input: SuggestionInput): SuggestionResult {
  return { suggestions: getFallbackSuggestions(input), source: "fallback" };
}

export function createSuggestionService(options: SuggestionServiceOptions): SuggestionService {
  if (options.mode === "demo") {
    return {
      generate(input, logger) {
        logger.info({ source: "fallback", mode: "demo" }, "suggestions served");
        return Promise.resolve(fallbackResult(input));
      },
    };
  }

  const { provider, model, cache, cacheTtlMs, now } = options;

  function readCache(key: string, logger: ServiceLogger): string[] | null {
    if (!cache) return null;
    try {
      return cache.get(key);
    } catch {
      logger.warn({ cacheFailure: "read" }, "cache read failed");
      return null;
    }
  }

  function writeCache(key: string, suggestions: string[], logger: ServiceLogger): void {
    if (!cache) return;
    try {
      cache.set(key, suggestions, now() + cacheTtlMs);
    } catch {
      logger.warn({ cacheFailure: "write" }, "cache write failed");
    }
  }

  async function requestSuggestions(input: SuggestionInput): Promise<string[] | LlmFailure> {
    try {
      const candidates = await provider.generate(input);
      const validated = suggestionListSchema.safeParse(candidates);
      return validated.success ? validated.data : new LlmFailure("invalid_output");
    } catch (error) {
      if (error instanceof LlmFailure) return error;
      throw error;
    }
  }

  return {
    async generate(input, logger) {
      const startedAt = now();
      const key = createCacheKey(input, { model, promptVersion: PROMPT_VERSION });

      const cached = readCache(key, logger);
      if (cached) {
        logger.info({ source: "cache", cache: "hit" }, "suggestions served");
        return { suggestions: cached, source: "cache" };
      }

      const outcome = await requestSuggestions(input);
      const durationMs = now() - startedAt;
      const cacheStatus = cache ? "miss" : "disabled";

      if (outcome instanceof LlmFailure) {
        logger.warn({ source: "fallback", cache: cacheStatus, failure: outcome.reason, durationMs }, "llm failed, serving fallback");
        return fallbackResult(input);
      }

      writeCache(key, outcome, logger);
      logger.info({ source: "ai", cache: cacheStatus, durationMs }, "suggestions served");
      return { suggestions: outcome, source: "ai" };
    },
  };
}
