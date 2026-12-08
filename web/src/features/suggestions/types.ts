export const LANGUAGES = ["en", "pt-BR"] as const;

export type Language = (typeof LANGUAGES)[number];

export type SuggestionInput = {
  occasion: string;
  relationship: string;
  language: Language;
};

export type SuggestionSource = "ai" | "cache" | "fallback";

export type SuggestionResult = {
  suggestions: string[];
  source: SuggestionSource;
};

export type SuggestionErrorCode =
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "INVALID_INPUT"
  | "INVALID_RESPONSE"
  | "REQUEST_FAILED";

export type SuggestionStatus =
  | { name: "idle" }
  | { name: "loading" }
  | { name: "success"; result: SuggestionResult; submittedInput: SuggestionInput }
  | { name: "error"; code: SuggestionErrorCode; retryAfterSeconds?: number };

export type FieldErrorCode = "required" | "controlCharacters";

export type FieldName = "occasion" | "relationship";

export type FieldErrors = Partial<Record<FieldName, FieldErrorCode>>;
