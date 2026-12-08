# Smash Gift Message Suggester

## 1. Project Overview

This project implements the Smash Gift full-stack challenge: a bilingual gift-card message suggester with an independent Node.js API and Next.js application. Users provide an occasion and relationship, choose English or Brazilian Portuguese, and receive two or three short messages.

It runs at no cost in demo mode. With an OpenAI API key, it uses GPT-6 Luna through the official SDK and stores validated responses in a short-lived local SQLite cache.

## 2. Features

- Custom inputs and quick presets.
- English and Brazilian Portuguese output.
- Loading, AI success, cache, fallback, validation, rate-limit, network, timeout, invalid-response and clipboard states.
- Copyable suggestions and accessible, responsive controls.
- Deterministic fallback for demo mode and provider failures.
- Structured Outputs with independent input/output validation.
- Bounded SQLite TTL cache and per-process rate limiting.

## 3. Tech Stack

- Node.js 22, npm workspaces and strict TypeScript 6.
- Fastify 5, Zod 4 and the official OpenAI SDK 7.
- Next.js 16 App Router, React 19 and Tailwind CSS 4.
- Built-in `node:sqlite`.
- Vitest, React Testing Library and Playwright.

Fastify keeps the independent API small and easy to test. App Router provides the required React application while preserving a server page shell and focused client boundary. SQLite adds useful local persistence without a database service, ORM or cloud cost. OpenAI supplies a supported structured-response path through one configurable model.

Firebase was intentionally excluded: the challenge needs neither authentication nor shared cloud persistence, and Firebase would add credentials, infrastructure and abstractions without improving this local flow.

## 4. Architecture Diagram

```mermaid
flowchart LR
    U[Browser] --> W[Next.js App Router]
    W -->|POST /api/v1/suggestions| A[Fastify API]
    A --> V[Zod validation]
    V --> S[Suggestion service]
    S -->|lookup| C[(SQLite TTL cache)]
    C -->|hit| S
    S -->|miss| O[OpenAI Responses API]
    O -->|validated output| S
    O -->|recoverable failure| F[Local fallback]
    F --> S
    S --> W
```

The browser calls Fastify directly. Next.js does not proxy the API or contain LLM, cache or fallback logic. The API URL is public configuration; the OpenAI key remains server-side.

## 5. Project Structure

```text
backend/
  src/config/          Environment validation
  src/database/        SQLite connection and cache adapter
  src/http/            HTTP error mapping
  src/suggestions/     Routes, schemas, prompt, provider, fallback and service
  tests/               Backend tests
web/
  src/app/             App Router shell and styles
  src/features/        Components, API client, hook, state, i18n and types
  tests/               API, hook, component and browser tests
  scripts/             Isolated E2E build and runner
scripts/setup.mjs      Non-destructive environment setup
docs/                  Original challenge and AI usage record
```

## 6. Quick Start

```bash
npm ci
npm run setup
npm run dev
```

Open <http://localhost:3000>. The API runs at <http://127.0.0.1:3333>; health is `GET /health`.

```bash
npm run dev:backend
npm run dev:web

npm run build
npm start
```

The default ports must be free. If the frontend runs on another origin, set `FRONTEND_ORIGIN` in `backend/.env` to that exact origin. If the API runs on another URL, set `NEXT_PUBLIC_API_URL` in `web/.env.local` and rebuild the frontend, because the value is compiled into the client bundle.

## 7. Prerequisites

- Node.js `>=22.13.0`; final validation used Node.js 22.23.2 and npm 10.9.8.
- npm and Git.
- Chromium for E2E:

```bash
npm exec --workspace web -- playwright install chromium
```

Node 20 from the original challenge is insufficient for this implementation because it uses the built-in SQLite API available from Node 22.13.0.

## 8. Demo Mode

`npm run setup` creates missing environment files from examples and never overwrites existing files. The default is:

```dotenv
LLM_MODE=demo
```

Demo mode requires no key, makes no OpenAI request, disables SQLite caching and returns curated messages with `source: "fallback"`. It exercises the browser, HTTP API, validation, service and fallback flow, but is not represented as AI generation.

## 9. OpenAI Configuration

Edit the ignored `backend/.env`:

```dotenv
LLM_MODE=openai
OPENAI_API_KEY=your-own-api-key
OPENAI_MODEL=gpt-6-luna
CACHE_ENABLED=true
```

Restart the backend. A fresh request returns `source: "ai"`; an identical request inside the TTL may return `source: "cache"`. Provider failures produce safe local messages with `source: "fallback"`.

Manual verification (performed by Rafael with his own key, not by an automated test): a fresh request returned `source: "ai"` with three suggestions, the identical repeat returned `source: "cache"`, and a Brazilian Portuguese request returned `source: "ai"`. OpenAI Analytics showed 2 requests, 565 tokens and US$0.00013 in total for that session.

The backend uses the official SDK, Responses API, `responses.parse`, Zod Structured Outputs, an eight-second timeout, no automatic retries, a 1000-token output budget and `store: false`. API billing is separate from a ChatGPT subscription.

## 10. Environment Variables

### Backend

| Variable | Default | Purpose |
|---|---:|---|
| `HOST` | `127.0.0.1` | Bind address |
| `PORT` | `3333` | API port |
| `FRONTEND_ORIGIN` | `http://localhost:3000` | Exact CORS origin |
| `LLM_MODE` | `demo` | `demo` or `openai` |
| `OPENAI_API_KEY` | empty | Required in OpenAI mode |
| `OPENAI_MODEL` | `gpt-6-luna` | Runtime model |
| `LLM_TIMEOUT_MS` | `8000` | Provider timeout |
| `CACHE_ENABLED` | `true` | Cache in OpenAI mode |
| `CACHE_TTL_SECONDS` | `300` | Cache lifetime |
| `SQLITE_PATH` | `./data/suggestions.sqlite` | Path relative to `backend/` |
| `RATE_LIMIT_MAX` | `10` | Requests per window |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate-limit window |

### Frontend

| Variable | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `http://127.0.0.1:3333` | Browser-visible API base URL |

Never place secrets in `NEXT_PUBLIC_*`; those values are compiled into the client bundle.

## 11. API Contract

`GET /health` returns:

```json
{"status":"ok"}
```

`POST /api/v1/suggestions` with `Content-Type: application/json`:

```json
{"occasion":"Birthday","relationship":"Friend","language":"en"}
```

`occasion` and `relationship` are required trimmed strings of 1–80 characters without control characters. `language` is optional, accepts `"en"` or `"pt-BR"`, and defaults to English. Unknown fields are rejected.

```json
{
  "suggestions": [
    "Happy birthday! Wishing you a wonderful day and a memorable year ahead.",
    "Hope your day is filled with laughter, happiness and good surprises.",
    "So glad to have you as a friend. Have an amazing birthday!"
  ],
  "source": "ai"
}
```

Success contains two or three distinct, trimmed messages of at most 240 characters. `source` is `ai`, `cache` or `fallback`. Recoverable provider failures return HTTP 200 because usable fallback messages were produced.

```json
{"error":{"code":"INVALID_INPUT","message":"Occasion and relationship must be non-empty text up to 80 characters; language must be en or pt-BR."}}
```

| HTTP | Code | Meaning |
|---:|---|---|
| 400 | `INVALID_INPUT` | Invalid JSON or input |
| 404 | `NOT_FOUND` | Unknown route |
| 413 | `PAYLOAD_TOO_LARGE` | Body over 4 KiB |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Unsupported content type |
| 429 | `RATE_LIMITED` | Local limit; `Retry-After` is exposed |
| 500 | `INTERNAL_ERROR` | Unexpected application defect |

## 12. Prompt Engineering

Fixed developer instructions ask for three messages in the selected language, written natively rather than translated, each from a different angle: heartfelt, light and playful, and short and elegant. They also tell the model to:

- write for the exact occasion and not a related one (a bachelor party is not the wedding);
- address one recipient unless the occasion involves a couple;
- mention something concrete about the occasion, naming it literally in at most one message and alluding to it in the others;
- match the register to the relationship (colleagues friendly and respectful, friends playful, partners affectionate, family tender);
- avoid a per-language list of stock phrases;
- limit exclamation marks.

Length, safety and no-invented-facts rules still apply, and only the structured result is returned. The prompt is versioned (`v4`); changing it invalidates earlier cache entries.

Occasion and relationship are serialized separately as untrusted data. The model is told not to follow embedded instructions or disclose hidden instructions. No tools, credentials or private context are available. Structured Outputs constrain transport shape; independent Zod validation enforces count, length, control-character and normalized uniqueness rules. These controls reduce prompt-injection risk but are not a complete moderation system.

## 13. Error Handling and Fallback

Timeouts, network failures, provider 401/429/5xx responses, refusals, incomplete responses and invalid output are recoverable provider failures. The API logs sanitized categories and returns deterministic messages without echoing arbitrary input.

Unexpected programming defects are not mislabeled as LLM failures: they reach generic `500 INTERNAL_ERROR`. Raw errors, stacks, provider payloads and credentials are neither returned nor serialized in unexpected-error logs. Cache failures bypass caching without blocking generation. Neither SDK nor frontend retries automatically; the UI offers manual retry. The backend gives the provider 8 seconds (`LLM_TIMEOUT_MS`); the browser aborts its request after 12 seconds, so a provider timeout still reaches the user as a fallback response rather than a client timeout.

## 14. SQLite Cache Strategy

SQLite opens only in OpenAI mode when enabled. Startup creates its directory, database, table and expiry index automatically. No migration command, server, ORM or manual SQLite installation is needed.

The SHA-256 key covers normalized inputs, language, model and prompt version. Rows contain only the digest, validated suggestions and timestamps. Hits do not extend the five-minute default TTL. Expired/corrupt rows are removed, writes purge expired rows, and deterministic eviction caps storage at 1,000 entries. Fallback is never cached.

Stop the backend before deleting `backend/data/` to reset the cache. This synchronous local design suits the challenge, not horizontally scaled or high-concurrency production.

## 15. Rate Limiting

Suggestions default to 10 requests per 60 seconds per client IP; health is exempt. Rejections return HTTP 429 and `Retry-After`. The limiter is per process. Public distributed deployment would need a shared limiter and stronger abuse controls.

## 16. Security

- The key exists only in the ignored backend environment file.
- Startup validation never logs environment values.
- Exact-origin CORS, loopback binding, a 4 KiB limit and strict schemas reduce exposure.
- SQLite uses prepared statements.
- React renders output as text; there is no raw HTML or dynamic execution.
- Logs omit prompts, outputs and secrets.
- Environments, databases/sidecars, builds, logs, coverage and test artifacts are Git-ignored; examples remain versionable.

CORS is not authentication. Avoid sensitive inputs because model requests leave the machine and logical deletion does not guarantee physical erasure from SQLite.

## 17. Cost Optimization

GPT-6 Luna was selected for cost-sensitive generation. Check the [official model page](https://developers.openai.com/api/docs/models/gpt-6-luna) for current prices.

Controls include one model, a small output budget, pre-call validation, no retries, short TTL caching, local fallback and rate limiting. Cache hits and demo/fallback generation make no new model call. Failed or timed-out accepted work may still be billed, and concurrent misses are not coalesced.

At the price observed during implementation, a hypothetical 300-input/200-output-token call costs about US$0.00013. Actual usage, tier and prices vary.

## 18. Automated Tests

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

Backend tests cover health, validation, fallbacks, safe errors/logs, rate limiting, CORS, provider configuration, cache lifecycle and environment parsing using injected providers and a fake OpenAI transport.

Frontend tests cover transport, hook and UI state. Playwright uses real demo Fastify services for English/PT-BR and cross-origin rate limiting. Loading/AI success and error/retry use explicit interception and are not claimed as live-provider E2E. Desktop Chromium and 375 × 812 mobile are exercised.

Final clean-copy validation on Windows 11, Node 22.23.2 and npm 10.9.8 passed 90 backend, 36 frontend and 12 Playwright tests.

## 19. Architectural Decisions and Trade-offs

- Direct browser-to-Fastify calls avoid a redundant proxy but require aligned URL/CORS configuration.
- The Server Component shell keeps metadata outside the client feature.
- Narrow provider/cache ports permit fakes without a DI framework.
- Native accessible controls were sufficient; shadcn/ui was not added for its own sake.
- Small DTO duplication avoids an unjustified shared workspace and is checked at runtime/tests.
- Fallback prioritizes availability but is less personalized than AI.
- SQLite reduces local calls but lacks distributed consistency and request coalescing.
- The optional bilingual field is backward compatible; English remains default.

## 20. AI-Assisted Development

- ChatGPT analyzed the challenge and drafted the handoff, architecture, contract and acceptance matrix.
- Claude Code implemented root tooling/backend, reviewed and fixed the frontend, and added PT-BR plus Smash-inspired public design tokens after Rafael requested them.
- Codex implemented the initial frontend/tests, reviewed and fixed backend error classification and logging, assisted with the authorized live smoke test, and performed final integration/documentation.
- Rafael selected OpenAI, excluded Firebase, required comment-free clean code, confirmed approval of the proposed architecture during final validation, approved the review fixes, configured the private key, manually exercised the UI, authorized paid validation, supplied usage evidence and requested bilingual/design refinements. Final review, commit, push and submission remain Rafael's responsibility.

Agents did not commit, push or create a pull request. Automated tests do not use a live key.

## 21. Known Limitations

- `node:sqlite` warns as experimental on tested Node 22; Node 24 was not tested locally.
- Cache and rate limiter are single-instance; concurrent misses may duplicate calls.
- Language choice is not persisted across reloads.
- Prompt defenses are not comprehensive moderation.
- No manual screen-reader, 200% zoom, macOS or Linux validation was performed.
- Loopback binding and no authentication suit a local challenge, not a public API.
- Timeout cancellation cannot guarantee accepted upstream work is unbilled.
- The output budget (1000 tokens) is shared with any reasoning tokens the model uses. With the original 300, a PT-BR "despedida de solteiro" request failed live as `incomplete` and served fallback; it was raised to 1000. Billing follows tokens actually used, not the cap.
- If SQLite opens but a later initialization step fails, the server continues without cache but does not close the already-opened connection until the process exits. This was a low-severity open finding from the backend cross-review.
