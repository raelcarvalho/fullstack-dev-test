import { vi } from "vitest";
import { buildApp } from "../src/app.js";
import { LlmFailure, type LlmFailureReason, type LlmProvider } from "../src/suggestions/llm-provider.js";
import type { SuggestionCache } from "../src/suggestions/suggestion-cache.js";
import type { SuggestionInput } from "../src/suggestions/suggestion.types.js";
import { createSuggestionService, type ServiceLogger } from "../src/suggestions/suggestion.service.js";

export const AI_SUGGESTIONS = [
  "Happy birthday! May your year be as bright as your smile.",
  "Cheers to another trip around the sun, my friend.",
  "Wishing you cake, laughter and everything you love today.",
];

export const FRONTEND_ORIGIN = "http://localhost:3000";

export function fakeProvider(result: string[] | LlmFailureReason | Error = AI_SUGGESTIONS) {
  const generate = vi.fn<LlmProvider["generate"]>(() => {
    if (Array.isArray(result)) return Promise.resolve([...result]);
    if (result instanceof Error) return Promise.reject(result);
    return Promise.reject(new LlmFailure(result));
  });
  return { generate };
}

export function memoryCache(): SuggestionCache & { entries: Map<string, string[]> } {
  const entries = new Map<string, string[]>();
  return {
    entries,
    get: (key) => entries.get(key) ?? null,
    set: (key, suggestions) => {
      entries.set(key, suggestions);
    },
  };
}

export function silentLogger() {
  return { info: vi.fn<ServiceLogger["info"]>(), warn: vi.fn<ServiceLogger["warn"]>() };
}

export type ApiBody = {
  suggestions?: string[];
  source?: string;
  error?: { code: string; message: string };
};

type TestAppOptions = {
  provider?: LlmProvider;
  cache?: SuggestionCache | null;
  mode?: "demo" | "openai";
  rateLimitMax?: number;
};

export function buildTestApp({ provider = fakeProvider(), cache = null, mode = "openai", rateLimitMax = 100 }: TestAppOptions = {}) {
  const service =
    mode === "demo"
      ? createSuggestionService({ mode: "demo" })
      : createSuggestionService({ mode: "openai", provider, model: "test-model", cache, cacheTtlMs: 60000, now: Date.now });
  return buildApp({ service, frontendOrigin: FRONTEND_ORIGIN, rateLimit: { max: rateLimitMax, windowMs: 60000 } });
}

export const VALID_INPUT: SuggestionInput = { occasion: "Birthday", relationship: "Friend", language: "en" };
