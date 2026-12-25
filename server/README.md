# LearnOwl Server (Milestone 3: Coach & Vision API)

Unified Node.js backend using **Node.js built-in modules only** (no Express, SDKs, or external dependencies).

## Local Environment Setup

Copy [`.env.example`](../.env.example) to `.env` in the repository root only when you want to enable optional server-side AI features:

```powershell
Copy-Item .env.example .env
```

- Never commit `.env` (it is ignored by `.gitignore`).
- Never place provider keys in `VITE_*` variables or paste real keys into chat.
- On CLI startup (`node server/server.mjs`), Node 24's built-in `process.loadEnvFile()` loads the root `.env` if present. Importing server modules never mutates `process.env` or starts the server.

## Start the Backend

From the repository root:

```powershell
node server/server.mjs
```

Default local address: `http://127.0.0.1:4317`.  
The server starts cleanly even when **no** provider API keys are configured.

## Environment Variables

See [`.env.example`](../.env.example) for placeholders:

- `PORT` — Production port (takes precedence over `API_PORT`; defaults host binding to `0.0.0.0`).
- `API_PORT` — Development backend port (default `4317`; also read by Vite's `/api` dev proxy).
- `APP_ORIGIN` — Comma-separated allowed browser origins (defaults to `http://localhost:5173,http://127.0.0.1:5173`).
- `COACH_RATE_LIMIT_MAX` — Per-IP requests per minute allowed on `POST /api/coach` (default `12`).
- `VISION_RATE_LIMIT_MAX` — Per-IP requests per minute allowed on `POST /api/read-image` (default `5`).
- `GEMINI_API_KEY` — Enables `coach` and `vision` in `/api/ready` and authenticates Gemini REST requests via `x-goog-api-key`.
- `GEMINI_MODEL` — Configurable Gemini model ID (default `gemini-3.8-flash`). Verify access/quota in your own Gemini project.
- `GEMINI_TIMEOUT_MS` — Configurable coach upstream timeout in ms (default `30000`, max `60000`).
- `GEMINI_VISION_TIMEOUT_MS` — Configurable vision upstream timeout in ms (default `45000`, max `60000`).
- `SARVAM_API_KEY` — Reserved for future voice endpoint (`voice` remains `false` in Milestone 3).

## Run Backend Tests

From the repository root:

```powershell
node --test server/tests/*.test.mjs
```

## Vite Development Proxy

`client/vite.config.ts` proxies `/api` requests to `http://127.0.0.1:<API_PORT>` (default `4317`). The frontend calls `/api/ready`, `/api/coach`, and `/api/read-image` via `client/src/api.ts`.

## Currently Implemented Endpoints

- `GET /api/ready` — Returns configured capability booleans (`{ coach, plan, exercise, vision, voice }`). In Milestone 3, `coach` and `vision` turn `true` when `GEMINI_API_KEY` is configured; `plan`, `exercise`, and `voice` remain `false`. Flags indicate configured capability, **not** live provider availability.
- `OPTIONS /api/ready` — CORS preflight for allowed origins.
- `POST /api/coach` — Classifies student intent into a structured `{ topic, style }` suggestion using Gemini REST `generateContent`. Never solves equations or returns free-form explanations.
  - Request (max `2 KB`, `Content-Type: application/json`): `{ "text": string (1–320 chars), "previous"?: PreviousTopic }`.
  - Allowed `previous` topics (11): `balance`, `sign`, `divide`, `zero`, `brackets`, `fraction`, `cancel`, `variable`, `next`, `verify`, `solution`.
  - Allowed response `topic` (9): `balance`, `sign`, `divide`, `zero`, `brackets`, `fraction`, `cancel`, `variable`, `next`.
  - Allowed response `style` (3): `concept`, `example`, `hint`.
  - Protected by server-side privacy/prompt-injection checks, dedicated per-IP rate limiting, strict response schema validation, and a configurable timeout (default `30s`, max `60s`) with no retries.
- `OPTIONS /api/coach` — CORS preflight for allowed origins.
- `POST /api/read-image` — Transcribes visible mathematical equations from a cropped notebook image using Gemini multimodal REST `generateContent`. Never grades, solves, or persists uploaded images to disk.
  - Request (max `2.5 MB` JSON body, `Content-Type: application/json`): `{ "mime": "image/jpeg" | "image/png" | "image/webp", "image": "data:<mime>;base64,..." }`.
  - Validates matching data URL MIME, canonical base64, real image magic bytes, and decoded image size limit (`~1.8 MB`).
  - Response: `{ "status": "ok" | "unclear", "note": string, "lines": Array<{ "equation": string (1–160 chars), "uncertain": boolean }> (max 12 lines) }`.
  - Protected by dedicated per-IP rate limiting (default `5/min`), strict response schema validation, metadata-only error logging, and a configurable timeout (default `45s`, max `60s`) with no retries.
- `OPTIONS /api/read-image` — CORS preflight for allowed origins.

All other routes return `404 JSON`; unsupported methods return `405 JSON`.

## Not Yet Implemented

`/api/plan`, `/api/exercise`, and `/api/voice` (and any Sarvam calls) are **not** implemented in Milestone 3.

## Browser-Local Features (Work Without Backend)

- Exact `BigInt` linear equation engine (`algebra.ts`)
- Local bilingual tutor intent classification and step checking (`owl-core.ts`, `owl-claims.ts`, `owl-dialogue.ts`, `owl-intents.ts`)
- Visual walkthrough board (`VisualBoard.tsx`, `visual-plan.ts`)
- Notebook manual equation entry and deterministic step review (`Notebook.tsx`, `notebook-core.ts`)
- Practice quizzes and session progress (`owl-quiz.ts`, `owl-progress.ts`)
- Browser speech synthesis and speech recognition (`OwlVoice.tsx`, `india.ts`)
