import { act, renderHook } from "@testing-library/react";
import { useSuggestions, type SuggestionRequest } from "@/features/suggestions/hooks/use-suggestions";
import type { SuggestionInput, SuggestionResult } from "@/features/suggestions/types";

const input: SuggestionInput = { occasion: "Birthday", relationship: "Friend", language: "en" };
const result: SuggestionResult = { suggestions: ["One", "Two"], source: "ai" };

describe("useSuggestions", () => {
  it("ignores duplicate submissions while a request is active", async () => {
    let resolveRequest: (value: SuggestionResult) => void = () => undefined;
    const request = vi.fn<SuggestionRequest>(() => new Promise((resolve) => { resolveRequest = resolve; }));
    const { result: hook } = renderHook(() => useSuggestions(request));

    await act(async () => {
      void hook.current.submit(input);
      void hook.current.submit(input);
      await Promise.resolve();
    });
    expect(request).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveRequest(result);
      await Promise.resolve();
    });
    expect(hook.current.status).toEqual({ name: "success", result, submittedInput: input });
  });

  it("does not update state from a response that resolves after unmount", async () => {
    let resolveRequest: (value: SuggestionResult) => void = () => undefined;
    let signal: AbortSignal | undefined;
    const request = vi.fn<SuggestionRequest>((_input, options) => {
      signal = options.signal;
      return new Promise((resolve) => { resolveRequest = resolve; });
    });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { result: hook, unmount } = renderHook(() => useSuggestions(request));

    act(() => { void hook.current.submit(input); });
    unmount();
    await act(async () => {
      resolveRequest(result);
      await Promise.resolve();
    });

    expect(signal?.aborted).toBe(true);
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("snapshots the submitted input", async () => {
    const request = vi.fn<SuggestionRequest>().mockResolvedValue(result);
    const { result: hook } = renderHook(() => useSuggestions(request));
    const mutable = { ...input };

    await act(async () => {
      await hook.current.submit(mutable);
    });
    mutable.occasion = "Changed";

    expect(hook.current.status).toEqual({ name: "success", result, submittedInput: input });
  });
});
