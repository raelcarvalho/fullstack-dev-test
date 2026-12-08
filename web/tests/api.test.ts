import type { SuggestionInput } from "@/features/suggestions/types";
import { ApiError, requestSuggestions, resolveApiUrl } from "@/features/suggestions/api";

const input: SuggestionInput = { occasion: "Birthday", relationship: "Friend", language: "en" };

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" }, ...init });
}

async function errorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) return error.code;
    throw error;
  }
  throw new Error("expected an ApiError");
}

describe("resolveApiUrl", () => {
  it("uses the default local backend", () => {
    expect(resolveApiUrl()).toBe("http://127.0.0.1:3333/api/v1/suggestions");
  });

  it("removes trailing slashes from the configured base URL", () => {
    expect(resolveApiUrl("https://api.example.com//")).toBe("https://api.example.com/api/v1/suggestions");
  });
});

describe("requestSuggestions", () => {
  it("returns a validated success response", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ suggestions: ["One", "Two"], source: "cache" }));

    await expect(requestSuggestions(input, { fetcher })).resolves.toEqual({ suggestions: ["One", "Two"], source: "cache" });
    expect(fetcher).toHaveBeenCalledWith(
      "http://127.0.0.1:3333/api/v1/suggestions",
      expect.objectContaining({ method: "POST", cache: "no-store", body: JSON.stringify(input) }),
    );
  });

  it("maps rate limits to a safe typed error with Retry-After", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({ error: { code: "RATE_LIMITED", message: "Slow down" } }, { status: 429, headers: { "retry-after": "12" } }),
    );

    await expect(requestSuggestions(input, { fetcher })).rejects.toEqual(
      expect.objectContaining({ code: "RATE_LIMITED", retryAfterSeconds: 12 }),
    );
  });

  it.each([
    [400, "INVALID_INPUT"],
    [500, "REQUEST_FAILED"],
    [503, "REQUEST_FAILED"],
  ])("maps HTTP %i to %s", async (status, code) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ error: { code: "X", message: "raw" } }, { status }));
    expect(await errorCode(requestSuggestions(input, { fetcher }))).toBe(code);
  });

  it("maps non-JSON error pages by status, not as invalid responses", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("<html>Bad gateway</html>", { status: 502 }));
    expect(await errorCode(requestSuggestions(input, { fetcher }))).toBe("REQUEST_FAILED");
  });

  it.each([
    ["one suggestion", { suggestions: ["Only one"], source: "ai" }],
    ["duplicates after normalization", { suggestions: ["A warm wish", "a  warm wish"], source: "ai" }],
    ["unknown source", { suggestions: ["One", "Two"], source: "mock" }],
    ["overlong message", { suggestions: ["x".repeat(241), "Two"], source: "ai" }],
  ])("rejects malformed success payloads: %s", async (_label, body) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(body));
    expect(await errorCode(requestSuggestions(input, { fetcher }))).toBe("INVALID_RESPONSE");
  });

  it("rejects success responses that are not JSON", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("not json", { status: 200 }));
    expect(await errorCode(requestSuggestions(input, { fetcher }))).toBe("INVALID_RESPONSE");
  });

  it("maps network failures", async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await errorCode(requestSuggestions(input, { fetcher }))).toBe("NETWORK_ERROR");
  });

  it("times out and aborts the underlying request", async () => {
    let requestSignal: AbortSignal | undefined;
    const fetcher = vi.fn<typeof fetch>((_url, init) => {
      requestSignal = init?.signal ?? undefined;
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => { reject(new DOMException("aborted", "AbortError")); });
      });
    });

    expect(await errorCode(requestSuggestions(input, { fetcher, timeoutMs: 10 }))).toBe("TIMEOUT");
    expect(requestSignal?.aborted).toBe(true);
  });

  it("does not call the backend when the caller signal is already aborted", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const controller = new AbortController();
    controller.abort();

    await expect(requestSuggestions(input, { fetcher, signal: controller.signal })).rejects.toBeDefined();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
