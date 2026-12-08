import { z } from "zod";

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const integer = (min: number, max: number) =>
  z.string().trim().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max));

const booleanFlag = z.enum(["true", "false"]).transform((value) => value === "true");

const optional = <T extends z.ZodType>(schema: T) => z.preprocess(emptyToUndefined, schema.optional());

const envSchema = z.object({
  HOST: optional(z.string().trim()),
  PORT: optional(integer(1, 65535)),
  FRONTEND_ORIGIN: optional(z.url()),
  LLM_MODE: optional(z.enum(["demo", "openai"])),
  OPENAI_API_KEY: optional(z.string().trim()),
  OPENAI_MODEL: optional(z.string().trim()),
  LLM_TIMEOUT_MS: optional(integer(1000, 60000)),
  CACHE_ENABLED: optional(booleanFlag),
  CACHE_TTL_SECONDS: optional(integer(1, 86400)),
  SQLITE_PATH: optional(z.string().trim()),
  RATE_LIMIT_MAX: optional(integer(1, 10000)),
  RATE_LIMIT_WINDOW_MS: optional(integer(1000, 3600000)),
});

export type LlmConfig =
  | { mode: "demo" }
  | { mode: "openai"; apiKey: string; model: string; timeoutMs: number };

export type AppConfig = {
  host: string;
  port: number;
  frontendOrigin: string;
  llm: LlmConfig;
  cache: { enabled: boolean; ttlSeconds: number; sqlitePath: string };
  rateLimit: { max: number; windowMs: number };
};

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

const DEFAULT_MODEL = "gpt-6-luna";
const DEFAULT_TIMEOUT_MS = 8000;

function buildLlmConfig(env: z.infer<typeof envSchema>): LlmConfig {
  if ((env.LLM_MODE ?? "demo") === "demo") return { mode: "demo" };
  if (!env.OPENAI_API_KEY) {
    throw new ConfigError("OPENAI_API_KEY is required when LLM_MODE=openai");
  }
  return {
    mode: "openai",
    apiKey: env.OPENAI_API_KEY,
    model: env.OPENAI_MODEL ?? DEFAULT_MODEL,
    timeoutMs: env.LLM_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS,
  };
}

export function loadConfig(source: NodeJS.ProcessEnv): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new ConfigError(`Invalid environment variables: ${fields}`);
  }
  const env = parsed.data;

  return {
    host: env.HOST ?? "127.0.0.1",
    port: env.PORT ?? 3333,
    frontendOrigin: env.FRONTEND_ORIGIN ?? "http://localhost:3000",
    llm: buildLlmConfig(env),
    cache: {
      enabled: env.CACHE_ENABLED ?? true,
      ttlSeconds: env.CACHE_TTL_SECONDS ?? 300,
      sqlitePath: env.SQLITE_PATH ?? "./data/suggestions.sqlite",
    },
    rateLimit: {
      max: env.RATE_LIMIT_MAX ?? 10,
      windowMs: env.RATE_LIMIT_WINDOW_MS ?? 60000,
    },
  };
}
