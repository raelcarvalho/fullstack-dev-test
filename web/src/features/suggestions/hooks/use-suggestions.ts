"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, requestSuggestions } from "../api";
import type { SuggestionInput, SuggestionResult, SuggestionStatus } from "../types";

export type SuggestionRequest = (input: SuggestionInput, options: { signal: AbortSignal }) => Promise<SuggestionResult>;

function toErrorStatus(error: unknown): SuggestionStatus {
  if (!(error instanceof ApiError)) return { name: "error", code: "REQUEST_FAILED" };
  return error.retryAfterSeconds === undefined
    ? { name: "error", code: error.code }
    : { name: "error", code: error.code, retryAfterSeconds: error.retryAfterSeconds };
}

export function useSuggestions(request: SuggestionRequest = requestSuggestions) {
  const [status, setStatus] = useState<SuggestionStatus>({ name: "idle" });
  const activeController = useRef<AbortController | null>(null);
  const lastInput = useRef<SuggestionInput | null>(null);
  const requestId = useRef(0);

  const submit = useCallback(async (input: SuggestionInput) => {
    if (activeController.current) return;
    const controller = new AbortController();
    const id = ++requestId.current;
    const submittedInput = { ...input };
    activeController.current = controller;
    lastInput.current = submittedInput;
    setStatus({ name: "loading" });
    try {
      const result = await request(submittedInput, { signal: controller.signal });
      if (id === requestId.current) setStatus({ name: "success", result, submittedInput });
    } catch (error) {
      if (id === requestId.current) setStatus(toErrorStatus(error));
    } finally {
      if (id === requestId.current) activeController.current = null;
    }
  }, [request]);

  const retry = useCallback(() => {
    if (lastInput.current) void submit(lastInput.current);
  }, [submit]);

  useEffect(() => () => {
    requestId.current += 1;
    activeController.current?.abort();
    activeController.current = null;
  }, []);

  return { status, submit, retry };
}
