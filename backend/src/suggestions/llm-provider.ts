import type { SuggestionInput } from "./suggestion.types.js";

export type LlmFailureReason =
  | "timeout"
  | "network"
  | "rate_limited"
  | "auth"
  | "server_error"
  | "bad_request"
  | "refusal"
  | "incomplete"
  | "invalid_output"
  | "unknown";

export class LlmFailure extends Error {
  readonly reason: LlmFailureReason;

  constructor(reason: LlmFailureReason) {
    super(`LLM request failed: ${reason}`);
    this.name = "LlmFailure";
    this.reason = reason;
  }
}

export interface LlmProvider {
  generate(input: SuggestionInput): Promise<string[]>;
}
