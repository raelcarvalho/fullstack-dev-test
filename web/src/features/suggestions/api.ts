import type { SuggestionErrorCode, SuggestionInput, SuggestionResult, SuggestionSource } from "./types";

type RequestOptions = {
  fetcher?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
  baseUrl?: string;
};

export type ApiErrorCode = SuggestionErrorCode;

export class ApiError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    public readonly retryAfterSeconds?: number,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

export const DEFAULT_API_URL = "http://127.0.0.1:3333";
export const REQUEST_TIMEOUT_MS = 12000;

const sources: readonly SuggestionSource[] = ["ai", "cache", "fallback"];

export function resolveApiUrl(baseUrl = process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_API_URL): string {
  return `${baseUrl.replace(/\/+$/u, "")}/api/v1/suggestions`;
}

function normalize(message: string): string {
  return message.normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("en");
}

function isValidMessage(message: unknown): message is string {
  return typeof message === "string" && message.trim() === message && message.length >= 1 && message.length <= 240;
}

function isSuggestionResult(value: unknown): value is SuggestionResult {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (!sources.includes(record.source as SuggestionSource) || !Array.isArray(record.suggestions)) return false;
  const messages: unknown[] = record.suggestions;
  if (messages.length < 2 || messages.length > 3 || !messages.every(isValidMessage)) return false;
  return new Set(messages.map(normalize)).size === messages.length;
}

function readRetryAfter(response: Response): number | undefined {
  const seconds = Number(response.headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined;
}

function errorForStatus(response: Response): ApiError {
  if (response.status === 429) return new ApiError("RATE_LIMITED", readRetryAfter(response));
  if (response.status === 400) return new ApiError("INVALID_INPUT");
  return new ApiError("REQUEST_FAILED");
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new ApiError("INVALID_RESPONSE");
  }
}

export async function requestSuggestions(input: SuggestionInput, options: RequestOptions = {}): Promise<SuggestionResult> {
  options.signal?.throwIfAborted();

  const controller = new AbortController();
  const timeout = setTimeout(() => { controller.abort("timeout"); }, options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  const abort = () => { controller.abort(options.signal?.reason); };
  options.signal?.addEventListener("abort", abort, { once: true });

  try {
    const response = await (options.fetcher ?? fetch)(resolveApiUrl(options.baseUrl), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw errorForStatus(response);
    const body = await readJson(response);
    if (!isSuggestionResult(body)) throw new ApiError("INVALID_RESPONSE");
    return body;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (options.signal?.aborted) throw error;
    if (controller.signal.aborted) throw new ApiError("TIMEOUT");
    throw new ApiError("NETWORK_ERROR");
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abort);
  }
}
