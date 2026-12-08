import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { ZodError } from "zod";
import { LlmFailure, type LlmFailureReason, type LlmProvider } from "./llm-provider.js";
import { buildSuggestionInstructions, serializeSuggestionInput } from "./prompt.js";
import { modelOutputSchema } from "./suggestion.schema.js";
import type { SuggestionInput } from "./suggestion.types.js";

export const MAX_OUTPUT_TOKENS = 1000;
const RESPONSE_FORMAT_NAME = "gift_card_suggestions";

export type OpenAiProviderOptions = {
  client: OpenAI;
  model: string;
};

export function createOpenAiClient(apiKey: string, timeoutMs: number): OpenAI {
  return new OpenAI({ apiKey, timeout: timeoutMs, maxRetries: 0 });
}

function classifyStatus(status: number | undefined): LlmFailureReason {
  if (status === 429) return "rate_limited";
  if (status === 401 || status === 403) return "auth";
  if (status !== undefined && status >= 500) return "server_error";
  if (status !== undefined && status >= 400) return "bad_request";
  return "unknown";
}

function toLlmFailure(error: unknown): LlmFailure {
  if (error instanceof OpenAI.APIConnectionTimeoutError) return new LlmFailure("timeout");
  if (error instanceof OpenAI.APIUserAbortError) return new LlmFailure("timeout");
  if (error instanceof OpenAI.APIConnectionError) return new LlmFailure("network");
  if (error instanceof OpenAI.APIError) {
    const status: unknown = error.status;
    return new LlmFailure(classifyStatus(typeof status === "number" ? status : undefined));
  }
  if (error instanceof SyntaxError || error instanceof ZodError) return new LlmFailure("invalid_output");
  throw error;
}

type ParsedResponse = Awaited<ReturnType<OpenAI["responses"]["parse"]>>;

function hasRefusal(response: ParsedResponse): boolean {
  return response.output.some(
    (item) => item.type === "message" && item.content.some((part) => part.type === "refusal"),
  );
}

export function createOpenAiProvider({ client, model }: OpenAiProviderOptions): LlmProvider {
  return {
    async generate(input: SuggestionInput): Promise<string[]> {
      let response;
      try {
        response = await client.responses.parse({
          model,
          instructions: buildSuggestionInstructions(input.language),
          input: [{ role: "user", content: serializeSuggestionInput(input) }],
          text: { format: zodTextFormat(modelOutputSchema, RESPONSE_FORMAT_NAME) },
          max_output_tokens: MAX_OUTPUT_TOKENS,
          store: false,
        });
      } catch (error) {
        throw toLlmFailure(error);
      }

      if (response.status === "incomplete") throw new LlmFailure("incomplete");
      if (hasRefusal(response)) throw new LlmFailure("refusal");
      if (!response.output_parsed) throw new LlmFailure("invalid_output");

      return response.output_parsed.suggestions;
    },
  };
}
