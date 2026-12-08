export const SUGGESTION_LANGUAGES = ["en", "pt-BR"] as const;

export type SuggestionLanguage = (typeof SUGGESTION_LANGUAGES)[number];

export type SuggestionInput = {
  occasion: string;
  relationship: string;
  language: SuggestionLanguage;
};

export type SuggestionSource = "ai" | "cache" | "fallback";

export type SuggestionResult = {
  suggestions: string[];
  source: SuggestionSource;
};
