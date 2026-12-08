import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { BODY_LIMIT_BYTES, buildApp } from "../src/app.js";
import { AI_SUGGESTIONS, type ApiBody, FRONTEND_ORIGIN, VALID_INPUT, buildTestApp, fakeProvider } from "./helpers.js";

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function start(options: Parameters<typeof buildTestApp>[0] = {}): Promise<FastifyInstance> {
  app = await buildTestApp(options);
  return app;
}

function postSuggestions(instance: FastifyInstance, payload: unknown) {
  return instance.inject({ method: "POST", url: "/api/v1/suggestions", payload: payload as object });
}

describe("GET /health", () => {
  it("returns ok without calling the provider", async () => {
    const provider = fakeProvider();
    const response = await (await start({ provider })).inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json<ApiBody>()).toEqual({ status: "ok" });
    expect(provider.generate).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/suggestions", () => {
  it("returns AI suggestions for a valid request", async () => {
    const provider = fakeProvider();
    const response = await postSuggestions(await start({ provider }), VALID_INPUT);
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.json<ApiBody>()).toEqual({ suggestions: AI_SUGGESTIONS, source: "ai" });
    expect(provider.generate).toHaveBeenCalledWith(VALID_INPUT);
  });

  it("defaults to English when no language is sent", async () => {
    const provider = fakeProvider();
    await postSuggestions(await start({ provider }), { occasion: "Birthday", relationship: "Friend" });
    expect(provider.generate).toHaveBeenCalledWith({ occasion: "Birthday", relationship: "Friend", language: "en" });
  });

  it("passes Brazilian Portuguese to the provider", async () => {
    const provider = fakeProvider();
    const payload = { occasion: "Aniversário", relationship: "Amigo", language: "pt-BR" };
    const response = await postSuggestions(await start({ provider }), payload);
    expect(response.statusCode).toBe(200);
    expect(provider.generate).toHaveBeenCalledWith(payload);
  });

  it("returns Portuguese alternatives in demo mode", async () => {
    const response = await postSuggestions(await start({ mode: "demo" }), { occasion: "Aniversário", relationship: "Amigo", language: "pt-BR" });
    expect(response.json<ApiBody>().suggestions?.[0]).toContain("Feliz aniversário");
  });

  it("accepts two suggestions", async () => {
    const two = AI_SUGGESTIONS.slice(0, 2);
    const response = await postSuggestions(await start({ provider: fakeProvider(two) }), VALID_INPUT);
    expect(response.json<ApiBody>()).toEqual({ suggestions: two, source: "ai" });
  });

  it("trims input before calling the provider", async () => {
    const provider = fakeProvider();
    await postSuggestions(await start({ provider }), { occasion: "  Birthday ", relationship: " Friend" });
    expect(provider.generate).toHaveBeenCalledWith(VALID_INPUT);
  });

  it.each([
    ["missing field", { occasion: "Birthday" }],
    ["blank field", { occasion: "   ", relationship: "Friend" }],
    ["non-string field", { occasion: 42, relationship: "Friend" }],
    ["overlong field", { occasion: "a".repeat(81), relationship: "Friend" }],
    ["unknown field", { ...VALID_INPUT, tone: "funny" }],
    ["control characters", { occasion: "Birth\u0000day", relationship: "Friend" }],
    ["array body", [VALID_INPUT]],
    ["unsupported language", { ...VALID_INPUT, language: "fr" }],
  ])("rejects %s with 400 and no provider call", async (_label, payload) => {
    const provider = fakeProvider();
    const response = await postSuggestions(await start({ provider }), payload);
    expect(response.statusCode).toBe(400);
    expect(response.json<ApiBody>().error?.code).toBe("INVALID_INPUT");
    expect(provider.generate).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON safely", async () => {
    const provider = fakeProvider();
    const response = await (await start({ provider })).inject({
      method: "POST",
      url: "/api/v1/suggestions",
      headers: { "content-type": "application/json" },
      payload: "{\"occasion\":",
    });
    expect(response.statusCode).toBe(400);
    expect(response.json<ApiBody>().error?.code).toBe("INVALID_INPUT");
    expect(response.body).not.toMatch(/Unexpected|SyntaxError|at /);
    expect(provider.generate).not.toHaveBeenCalled();
  });

  it("rejects oversized payloads with 413", async () => {
    const provider = fakeProvider();
    const response = await postSuggestions(await start({ provider }), {
      occasion: "x".repeat(BODY_LIMIT_BYTES),
      relationship: "Friend",
    });
    expect(response.statusCode).toBe(413);
    expect(response.json<ApiBody>().error?.code).toBe("PAYLOAD_TOO_LARGE");
    expect(provider.generate).not.toHaveBeenCalled();
  });

  it("rejects unsupported content types with 415", async () => {
    const response = await (await start()).inject({
      method: "POST",
      url: "/api/v1/suggestions",
      headers: { "content-type": "text/plain" },
      payload: "Birthday Friend",
    });
    expect(response.statusCode).toBe(415);
    expect(response.json<ApiBody>().error?.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  it.each(["timeout", "network", "rate_limited", "server_error", "auth", "refusal", "incomplete", "invalid_output"] as const)(
    "falls back when the provider fails with %s",
    async (reason) => {
      const response = await postSuggestions(await start({ provider: fakeProvider(reason) }), VALID_INPUT);
      expect(response.statusCode).toBe(200);
      const body = response.json<ApiBody>();
      expect(body.source).toBe("fallback");
      expect(body.suggestions).toHaveLength(3);
      expect(response.body).not.toContain(reason);
    },
  );

  it.each([
    ["one suggestion", [AI_SUGGESTIONS[0]]],
    ["four suggestions", [...AI_SUGGESTIONS, "One more message for you."]],
    ["empty suggestion", ["", ...AI_SUGGESTIONS.slice(0, 2)]],
    ["duplicate suggestions", [AI_SUGGESTIONS[0], ` ${AI_SUGGESTIONS[0]?.toUpperCase() ?? ""} `, AI_SUGGESTIONS[1]]],
    ["overlong suggestion", ["x".repeat(241), ...AI_SUGGESTIONS.slice(0, 2)]],
  ])("falls back when the model returns %s", async (_label, suggestions) => {
    const response = await postSuggestions(await start({ provider: fakeProvider(suggestions as string[]) }), VALID_INPUT);
    expect(response.statusCode).toBe(200);
    expect(response.json<ApiBody>().source).toBe("fallback");
  });

  it("returns local alternatives in demo mode without calling the provider", async () => {
    const provider = fakeProvider();
    const response = await postSuggestions(await start({ provider, mode: "demo" }), VALID_INPUT);
    expect(response.statusCode).toBe(200);
    expect(response.json<ApiBody>().source).toBe("fallback");
    expect(provider.generate).not.toHaveBeenCalled();
  });

  it("returns a generic 500 for unexpected defects", async () => {
    const provider = fakeProvider(new Error("sk-secret-key leaked in stack"));
    const response = await postSuggestions(await start({ provider }), VALID_INPUT);
    expect(response.statusCode).toBe(500);
    expect(response.json<ApiBody>().error?.code).toBe("INTERNAL_ERROR");
    expect(response.body).not.toContain("sk-secret");
    expect(response.body).not.toContain("stack");
  });

  it("does not write unexpected error details to logs", async () => {
    let logs = "";
    const sensitiveMarker = "review-sensitive-marker";
    app = await buildApp({
      service: { generate: () => Promise.reject(new Error(sensitiveMarker)) },
      frontendOrigin: FRONTEND_ORIGIN,
      rateLimit: { max: 100, windowMs: 60000 },
      logger: { level: "error", stream: { write: (chunk) => { logs += chunk; } } },
    });

    const response = await postSuggestions(app, VALID_INPUT);

    expect(response.statusCode).toBe(500);
    expect(response.json<ApiBody>()).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." },
    });
    expect(logs).not.toContain(sensitiveMarker);
  });
});

describe("rate limiting", () => {
  it("rejects requests above the limit with 429 and Retry-After", async () => {
    const provider = fakeProvider();
    const instance = await start({ provider, rateLimitMax: 10 });
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect((await postSuggestions(instance, VALID_INPUT)).statusCode).toBe(200);
    }
    const limited = await postSuggestions(instance, VALID_INPUT);
    expect(limited.statusCode).toBe(429);
    expect(limited.json<ApiBody>().error?.code).toBe("RATE_LIMITED");
    expect(limited.headers["retry-after"]).toBeDefined();
    expect(provider.generate).toHaveBeenCalledTimes(10);
  });

  it("exposes Retry-After to the cross-origin frontend", async () => {
    const instance = await start({ rateLimitMax: 1 });
    await postSuggestions(instance, VALID_INPUT);
    const limited = await instance.inject({
      method: "POST",
      url: "/api/v1/suggestions",
      headers: { origin: FRONTEND_ORIGIN },
      payload: VALID_INPUT,
    });
    expect(limited.statusCode).toBe(429);
    expect(limited.headers["access-control-allow-origin"]).toBe(FRONTEND_ORIGIN);
    expect(String(limited.headers["access-control-expose-headers"])).toMatch(/retry-after/i);
  });

  it("does not limit the health route", async () => {
    const instance = await start({ rateLimitMax: 1 });
    for (let attempt = 0; attempt < 3; attempt += 1) {
      expect((await instance.inject({ method: "GET", url: "/health" })).statusCode).toBe(200);
    }
  });
});

describe("CORS and routing", () => {
  it("allows the configured frontend origin, including preflight", async () => {
    const instance = await start();
    const preflight = await instance.inject({
      method: "OPTIONS",
      url: "/api/v1/suggestions",
      headers: { origin: FRONTEND_ORIGIN, "access-control-request-method": "POST", "access-control-request-headers": "content-type" },
    });
    expect(preflight.statusCode).toBe(204);
    expect(preflight.headers["access-control-allow-origin"]).toBe(FRONTEND_ORIGIN);

    const response = await instance.inject({
      method: "POST",
      url: "/api/v1/suggestions",
      headers: { origin: FRONTEND_ORIGIN },
      payload: VALID_INPUT,
    });
    expect(response.headers["access-control-allow-origin"]).toBe(FRONTEND_ORIGIN);
  });

  it("does not authorize other origins", async () => {
    const response = await (await start()).inject({
      method: "POST",
      url: "/api/v1/suggestions",
      headers: { origin: "http://evil.example" },
      payload: VALID_INPUT,
    });
    expect(response.headers["access-control-allow-origin"]).not.toBe("http://evil.example");
  });

  it("returns 404 for unknown routes", async () => {
    const response = await (await start()).inject({ method: "GET", url: "/nope" });
    expect(response.statusCode).toBe(404);
    expect(response.json<ApiBody>().error?.code).toBe("NOT_FOUND");
  });
});
