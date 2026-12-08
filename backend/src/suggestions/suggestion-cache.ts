import { createHash } from "node:crypto";
import { normalizeText } from "./normalize.js";
import type { SuggestionInput } from "./suggestion.types.js";

export interface SuggestionCache {
  get(key: string): string[] | null;
  set(key: string, suggestions: string[], expiresAt: number): void;
}

export type CacheKeyContext = {
  model: string;
  promptVersion: string;
};

export function createCacheKey(input: SuggestionInput, context: CacheKeyContext): string {
  const canonical = JSON.stringify([
    normalizeText(input.occasion),
    normalizeText(input.relationship),
    input.language,
    context.model,
    context.promptVersion,
  ]);
  return createHash("sha256").update(canonical).digest("hex");
}
