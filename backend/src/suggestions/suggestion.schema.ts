import { z } from "zod";
import { normalizeText } from "./normalize.js";
import { SUGGESTION_LANGUAGES } from "./suggestion.types.js";

export const MAX_INPUT_LENGTH = 80;
export const MAX_SUGGESTION_LENGTH = 240;
export const MIN_SUGGESTIONS = 2;
export const MAX_SUGGESTIONS = 3;

const CONTROL_CHARACTERS = /\p{Cc}/u;

const inputField = z
  .string()
  .trim()
  .min(1)
  .max(MAX_INPUT_LENGTH)
  .refine((value) => !CONTROL_CHARACTERS.test(value));

export const suggestionInputSchema = z.strictObject({
  occasion: inputField,
  relationship: inputField,
  language: z.enum(SUGGESTION_LANGUAGES).default("en"),
});

const suggestionText = z
  .string()
  .trim()
  .min(1)
  .max(MAX_SUGGESTION_LENGTH)
  .refine((value) => !CONTROL_CHARACTERS.test(value));

function hasDistinctValues(values: string[]): boolean {
  return new Set(values.map(normalizeText)).size === values.length;
}

export const suggestionListSchema = z
  .array(suggestionText)
  .min(MIN_SUGGESTIONS)
  .max(MAX_SUGGESTIONS)
  .refine(hasDistinctValues);

export const modelOutputSchema = z.object({
  suggestions: z.array(z.string()),
});
