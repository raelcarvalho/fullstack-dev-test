import type { FastifyInstance } from "fastify";
import { errorBody } from "../http/errors.js";
import { suggestionInputSchema } from "./suggestion.schema.js";
import type { SuggestionService } from "./suggestion.service.js";

export type SuggestionRoutesOptions = {
  service: SuggestionService;
  rateLimit: { max: number; windowMs: number };
};

export function registerSuggestionRoutes(app: FastifyInstance, { service, rateLimit }: SuggestionRoutesOptions): void {
  app.post(
    "/api/v1/suggestions",
    { config: { rateLimit: { max: rateLimit.max, timeWindow: rateLimit.windowMs } } },
    async (request, reply) => {
      void reply.header("Cache-Control", "no-store");

      const parsed = suggestionInputSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply
          .code(400)
          .send(errorBody("INVALID_INPUT", "Occasion and relationship must be non-empty text up to 80 characters; language must be en or pt-BR."));
      }

      return service.generate(parsed.data, request.log);
    },
  );
}
