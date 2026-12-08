import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@/features/suggestions/api";
import type { SuggestionRequest } from "@/features/suggestions/hooks/use-suggestions";
import { SuggestionExperience } from "@/features/suggestions/components/suggestion-experience";

const success = { suggestions: ["Message one", "Message two", "Message three"], source: "ai" as const };

describe("SuggestionExperience", () => {
  it("renders accessible empty form and validates both fields locally", async () => {
    const request = vi.fn();
    const user = userEvent.setup();
    render(<SuggestionExperience request={request} />);

    expect(screen.getByRole("textbox", { name: "Occasion" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Relationship" })).toBeVisible();
    expect(screen.getByText("Your messages will appear here.")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Generate messages" }));

    expect(await screen.findAllByText("This field is required.")).toHaveLength(2);
    expect(screen.getByRole("textbox", { name: "Occasion" })).toHaveFocus();
    expect(screen.getByRole("textbox", { name: "Occasion" })).toHaveAccessibleDescription("This field is required.");
    expect(request).not.toHaveBeenCalled();
  });

  it("shows loading, blocks duplicate submission and renders AI results", async () => {
    let resolveRequest: (value: typeof success) => void = () => undefined;
    const request = vi.fn(() => new Promise<typeof success>((resolve) => { resolveRequest = resolve; }));
    const user = userEvent.setup();
    render(<SuggestionExperience request={request} />);

    await user.type(screen.getByRole("textbox", { name: "Occasion" }), "Birthday");
    await user.type(screen.getByRole("textbox", { name: "Relationship" }), "Friend");
    await user.click(screen.getByRole("button", { name: "Generate messages" }));

    expect(screen.getByRole("button", { name: "Generating messages" })).toBeDisabled();
    expect(request).toHaveBeenCalledTimes(1);
    resolveRequest(success);

    expect(await screen.findByText("Message one")).toBeVisible();
    expect(screen.getByText("Created for Birthday and Friend")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Your messages" })).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("3 messages ready.");
  });

  it.each([
    ["cache", "These messages were served from cache."],
    ["fallback", "AI is unavailable or demo mode is active. Here are alternative messages."],
  ] as const)("shows %s source feedback", async (source, notice) => {
    const user = userEvent.setup();
    render(<SuggestionExperience request={vi.fn().mockResolvedValue({ ...success, source })} />);
    await user.click(screen.getByRole("button", { name: "Birthday preset" }));
    await user.click(screen.getByRole("button", { name: "Friend preset" }));
    await user.click(screen.getByRole("button", { name: "Generate messages" }));
    expect(await screen.findByText(notice)).toBeVisible();
  });

  it("keeps values and retries after a rate limit error", async () => {
    const request = vi.fn().mockRejectedValueOnce(new ApiError("RATE_LIMITED", 8)).mockResolvedValueOnce(success);
    const user = userEvent.setup();
    render(<SuggestionExperience request={request} />);
    await user.click(screen.getByRole("button", { name: "Birthday preset" }));
    await user.click(screen.getByRole("button", { name: "Friend preset" }));
    await user.click(screen.getByRole("button", { name: "Generate messages" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Too many requests. Please wait 8 seconds, then try again.");
    expect(screen.getByRole("textbox", { name: "Occasion" })).toHaveValue("Birthday");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Message two")).toBeVisible();
  });

  it("retries the last submitted values even after the form was edited", async () => {
    const request = vi.fn().mockRejectedValueOnce(new ApiError("REQUEST_FAILED")).mockResolvedValueOnce(success);
    const user = userEvent.setup();
    render(<SuggestionExperience request={request} />);
    await user.click(screen.getByRole("button", { name: "Birthday preset" }));
    await user.click(screen.getByRole("button", { name: "Friend preset" }));
    await user.click(screen.getByRole("button", { name: "Generate messages" }));
    await screen.findByRole("alert");

    await user.clear(screen.getByRole("textbox", { name: "Occasion" }));
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Created for Birthday and Friend")).toBeVisible();
    expect(request).toHaveBeenLastCalledWith({ occasion: "Birthday", relationship: "Friend", language: "en" }, expect.anything());
  });

  it.each([
    [new ApiError("TIMEOUT"), "The request took too long."],
    [new ApiError("NETWORK_ERROR"), "Check your connection"],
    [new ApiError("REQUEST_FAILED"), "Please try again in a moment."],
    [new ApiError("INVALID_RESPONSE"), "unexpected response"],
    [new Error("boom"), "Please try again in a moment."],
  ])("shows a specific message for %o", async (error, text) => {
    const user = userEvent.setup();
    render(<SuggestionExperience request={vi.fn().mockRejectedValue(error)} />);
    await user.click(screen.getByRole("button", { name: "Birthday preset" }));
    await user.click(screen.getByRole("button", { name: "Friend preset" }));
    await user.click(screen.getByRole("button", { name: "Generate messages" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
  });

  it("marks the selected preset as pressed", async () => {
    const user = userEvent.setup();
    render(<SuggestionExperience request={vi.fn()} />);
    const birthday = screen.getByRole("button", { name: "Birthday preset" });
    expect(birthday).toHaveAttribute("aria-pressed", "false");
    await user.click(birthday);
    expect(birthday).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("group", { name: "Occasion suggestions" })).toContainElement(birthday);
  });

  it("announces loading in a persistent status region and marks results busy", async () => {
    const request = vi.fn(() => new Promise<typeof success>(() => undefined));
    const user = userEvent.setup();
    render(<SuggestionExperience request={request} />);
    const statusRegion = screen.getByRole("status");
    await user.click(screen.getByRole("button", { name: "Birthday preset" }));
    await user.click(screen.getByRole("button", { name: "Friend preset" }));
    await user.click(screen.getByRole("button", { name: "Generate messages" }));
    expect(screen.getByRole("status")).toBe(statusRegion);
    expect(statusRegion).toHaveTextContent("Creating thoughtful messages");
    expect(statusRegion.parentElement).toHaveAttribute("aria-busy", "true");
  });

  it("reports copy success and failure", async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("denied"));
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<SuggestionExperience request={vi.fn().mockResolvedValue(success)} />);
    await user.click(screen.getByRole("button", { name: "Birthday preset" }));
    await user.click(screen.getByRole("button", { name: "Friend preset" }));
    await user.click(screen.getByRole("button", { name: "Generate messages" }));
    const copyButtons = await screen.findAllByRole("button", { name: "Copy message" });
    await user.click(copyButtons[0]);
    expect(await screen.findByText("Copied")).toBeVisible();
    await user.click(copyButtons[1]);
    await waitFor(() => expect(screen.getByText("Could not copy")).toBeVisible());
  });

  it("aborts the active request when unmounted", async () => {
    let signal: AbortSignal | undefined;
    const request = vi.fn<SuggestionRequest>((_input, options) => {
      signal = options.signal;
      return new Promise<typeof success>(() => undefined);
    });
    const user = userEvent.setup();
    const view = render(<SuggestionExperience request={request} />);
    await user.click(screen.getByRole("button", { name: "Birthday preset" }));
    await user.click(screen.getByRole("button", { name: "Friend preset" }));
    await user.click(screen.getByRole("button", { name: "Generate messages" }));

    view.unmount();

    expect(signal?.aborted).toBe(true);
  });

  it("switches the interface and the request to Brazilian Portuguese", async () => {
    const request = vi.fn<SuggestionRequest>().mockResolvedValue({ ...success, source: "fallback" });
    const user = userEvent.setup();
    render(<SuggestionExperience request={request} />);

    await user.click(screen.getByRole("button", { name: "Português (Brasil)" }));

    expect(screen.getByRole("heading", { level: 1, name: "Encontre as palavras certas" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Português (Brasil)" })).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.lang).toBe("pt-BR");

    await user.click(screen.getByRole("button", { name: "Gerar mensagens" }));
    expect(screen.getAllByText("Este campo é obrigatório.")).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "Sugestão Aniversário" }));
    await user.click(screen.getByRole("button", { name: "Sugestão Amigo" }));
    await user.click(screen.getByRole("button", { name: "Gerar mensagens" }));

    expect(request).toHaveBeenCalledWith({ occasion: "Aniversário", relationship: "Amigo", language: "pt-BR" }, expect.anything());
    expect(await screen.findByText("A IA está indisponível ou o modo demonstração está ativo. Aqui estão mensagens alternativas.")).toBeVisible();
    expect(screen.getByText("Criadas para Aniversário e Amigo")).toBeVisible();
    expect(screen.getAllByRole("button", { name: "Copiar mensagem" })).toHaveLength(3);
  });

  it("translates error messages", async () => {
    const user = userEvent.setup();
    render(<SuggestionExperience request={vi.fn().mockRejectedValue(new ApiError("RATE_LIMITED", 5))} initialLanguage="pt-BR" />);
    await user.click(screen.getByRole("button", { name: "Sugestão Aniversário" }));
    await user.click(screen.getByRole("button", { name: "Sugestão Amigo" }));
    await user.click(screen.getByRole("button", { name: "Gerar mensagens" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Muitas solicitações. Aguarde 5 segundos e tente novamente.");
    expect(screen.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
  });
});
