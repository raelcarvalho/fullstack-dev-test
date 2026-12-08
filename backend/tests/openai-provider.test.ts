import OpenAI from "openai";
import { describe, expect, it, vi } from "vitest";
import { LlmFailure } from "../src/suggestions/llm-provider.js";
import { MAX_OUTPUT_TOKENS, createOpenAiProvider } from "../src/suggestions/openai-provider.js";
import { buildSuggestionInstructions } from "../src/suggestions/prompt.js";
import { AI_SUGGESTIONS, VALID_INPUT } from "./helpers.js";

type FakeFetch = (url: string, init: RequestInit) => Promise<Response>;

function responseBody(content: object[], status = "completed") {
  return {
    id: "resp_test",
    object: "response",
    created_at: 0,
    model: "test-model",
    status,
    incomplete_details: status === "incomplete" ? { reason: "max_output_tokens" } : null,
    output: [{ id: "msg_test", type: "message", role: "assistant", status: "completed", content }],
    parallel_tool_calls: false,
    tool_choice: "auto",
    tools: [],
  };
}

function outputText(text: string) {
  return { type: "output_text", text, annotations: [] };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function providerWith(fetch: FakeFetch, timeout = 1000) {
  const client = new OpenAI({ apiKey: "test-key", maxRetries: 0, timeout, fetch: fetch as typeof globalThis.fetch });
  return createOpenAiProvider({ client, model: "test-model" });
}

async function failureReason(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof LlmFailure) return error.reason;
    throw error;
  }
  throw new Error("expected failure");
}

describe("OpenAI provider", () => {
  it("sends one structured Responses API request with input kept separate from instructions", async () => {
    const fetch = vi.fn<FakeFetch>(() =>
      Promise.resolve(jsonResponse(responseBody([outputText(JSON.stringify({ suggestions: AI_SUGGESTIONS }))]))),
    );

    const suggestions = await providerWith(fetch).generate(VALID_INPUT);

    expect(suggestions).toEqual(AI_SUGGESTIONS);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(String(url)).toMatch(/\/responses$/);
    const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as Record<string, unknown>;
    expect(body).toMatchObject({
      model: "test-model",
      instructions: buildSuggestionInstructions("en"),
      input: [{ role: "user", content: JSON.stringify({ occasion: "Birthday", relationship: "Friend" }) }],
      max_output_tokens: MAX_OUTPUT_TOKENS,
      store: false,
      text: { format: { type: "json_schema", name: "gift_card_suggestions", strict: true } },
    });
    expect(JSON.stringify(body.text)).toContain("\"additionalProperties\":false");
    expect(String(body.instructions)).not.toContain("Birthday");
  });

  it("asks for Brazilian Portuguese when requested", async () => {
    const fetch = vi.fn<FakeFetch>(() =>
      Promise.resolve(jsonResponse(responseBody([outputText(JSON.stringify({ suggestions: AI_SUGGESTIONS }))]))),
    );
    await providerWith(fetch).generate({ ...VALID_INPUT, language: "pt-BR" });
    const [, init] = fetch.mock.calls[0] ?? [];
    const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as { instructions?: string; input?: unknown };
    expect(body.instructions).toContain("Brazilian Portuguese");
    expect(JSON.stringify(body.input)).not.toContain("pt-BR");
  });

  it.each([
    [429, "rate_limited"],
    [500, "server_error"],
    [503, "server_error"],
    [401, "auth"],
    [400, "bad_request"],
  ])("maps HTTP %i to %s", async (status, reason) => {
    const fetch: FakeFetch = () => Promise.resolve(jsonResponse({ error: { message: "provider detail", type: "error" } }, status));
    expect(await failureReason(providerWith(fetch).generate(VALID_INPUT))).toBe(reason);
  });

  it("maps network errors", async () => {
    const fetch: FakeFetch = () => Promise.reject(new TypeError("fetch failed"));
    expect(await failureReason(providerWith(fetch).generate(VALID_INPUT))).toBe("network");
  });

  it("maps timeouts and aborts the underlying request", async () => {
    let aborted = false;
    const fetch: FakeFetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => {
          aborted = true;
          reject(new DOMException("aborted", "AbortError"));
        });
      });
    expect(await failureReason(providerWith(fetch, 20).generate(VALID_INPUT))).toBe("timeout");
    expect(aborted).toBe(true);
  });

  it("maps refusals", async () => {
    const fetch: FakeFetch = () =>
      Promise.resolve(jsonResponse(responseBody([{ type: "refusal", refusal: "I can't help with that." }])));
    expect(await failureReason(providerWith(fetch).generate(VALID_INPUT))).toBe("refusal");
  });

  it("maps incomplete responses", async () => {
    const fetch: FakeFetch = () =>
      Promise.resolve(jsonResponse(responseBody([outputText("{\"suggestions\":[\"Happy")], "incomplete")));
    expect(await failureReason(providerWith(fetch).generate(VALID_INPUT))).toBe("incomplete");
  });

  it.each([
    ["invalid JSON", "not json"],
    ["schema mismatch", JSON.stringify({ messages: AI_SUGGESTIONS })],
  ])("maps %s to invalid_output", async (_label, text) => {
    const fetch: FakeFetch = () => Promise.resolve(jsonResponse(responseBody([outputText(text)])));
    expect(await failureReason(providerWith(fetch).generate(VALID_INPUT))).toBe("invalid_output");
  });

  it("rethrows unexpected programming errors", async () => {
    const client = new OpenAI({ apiKey: "test-key", maxRetries: 0 });
    const defect = new Error("programming defect");
    vi.spyOn(client.responses, "parse").mockRejectedValue(defect);

    await expect(createOpenAiProvider({ client, model: "test-model" }).generate(VALID_INPUT)).rejects.toBe(defect);
  });
});
