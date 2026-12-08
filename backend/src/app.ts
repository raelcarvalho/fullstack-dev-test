import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import { errorBody, mapError } from "./http/errors.js";
import { registerSuggestionRoutes } from "./suggestions/suggestion.routes.js";
import type { SuggestionService } from "./suggestions/suggestion.service.js";

export const BODY_LIMIT_BYTES = 4096;

export type AppOptions = {
  service: SuggestionService;
  frontendOrigin: string;
  rateLimit: { max: number; windowMs: number };
  logger?: FastifyServerOptions["logger"];
};

class RateLimitError extends Error {
  readonly statusCode = 429;
}

export async function buildApp({ service, frontendOrigin, rateLimit: limits, logger = false }: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger, bodyLimit: BODY_LIMIT_BYTES });

  app.removeContentTypeParser("text/plain");

  await app.register(cors, { origin: frontendOrigin, methods: ["GET", "POST"], exposedHeaders: ["retry-after"] });
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: () => new RateLimitError("Rate limit exceeded"),
  });

  app.setErrorHandler((error, request, reply) => {
    const { statusCode, body } = mapError(error);
    if (statusCode >= 500) {
      request.log.error({ failure: "unexpected" }, "unexpected error");
    }
    return reply.code(statusCode).send(body);
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send(errorBody("NOT_FOUND", "Route not found.")),
  );

  app.get("/health", () => ({ status: "ok" }));

  registerSuggestionRoutes(app, { service, rateLimit: limits });

  return app;
}
