# LearnOwl Server (Milestone 1 Foundation)

Unified Node.js backend foundation using **Node.js built-in modules only** (no Express, SDKs, or external dependencies).

## Start the Backend

From the repository root:

```powershell
node server/server.mjs
```

Default local address: `http://127.0.0.1:4317`.  
The server starts cleanly even when **no** provider API keys are configured.

## Environment Variables

See [`.env.example`](../.env.example) for placeholders (do **not** commit a real `.env` file, and never expose provider keys via `VITE_*` variables):

- `PORT` — Production port (takes precedence over `API_PORT`; defaults host binding to `0.0.0.0`).
- `API_PORT` — Development backend port (default `4317`; also read by Vite's `/api` dev proxy).
- `APP_ORIGIN` — Comma-separated allowed browser origins (defaults to `http://localhost:5173,http://127.0.0.1:5173`).
- `GEMINI_API_KEY` — Enables `coach`, `plan`, `exercise`, and `vision` flags in `/api/ready`.
- `GEMINI_MODEL` — Reserved for future Gemini provider adapter (not called in Milestone 1).
- `SARVAM_API_KEY` — Enables the `voice` flag in `/api/ready` (not called in Milestone 1).

## Run Backend Tests

From the repository root:

```powershell
node --test server/tests/*.test.mjs
```

## Vite Development Proxy

`client/vite.config.ts` proxies `/api` requests to `http://127.0.0.1:<API_PORT>` (default `4317`). Frontend code has **not** yet been migrated to `/api`.

## Currently Implemented Endpoints

- `GET /api/ready` — Returns configured capability booleans (`{ coach, plan, exercise, vision, voice }`). These indicate configuration presence only, **not** live provider availability.
- `OPTIONS /api/ready` — CORS preflight for allowed origins.

All other routes return `404 JSON`; unsupported methods on `/api/ready` return `405 JSON`.

## Not Yet Implemented

`/api/coach`, `/api/plan`, `/api/exercise`, `/api/read-image`, and `/api/voice` (and any Gemini/Sarvam network calls) are **not** implemented in Milestone 1.

## Browser-Local Features (Work Without Backend)

- Exact `BigInt` linear equation engine (`algebra.ts`)
- Local bilingual tutor intent classification and step checking (`owl-core.ts`, `owl-claims.ts`, `owl-dialogue.ts`, `owl-intents.ts`)
- Visual walkthrough board (`VisualBoard.tsx`, `visual-plan.ts`)
- Notebook manual equation entry and deterministic step review (`Notebook.tsx`, `notebook-core.ts`)
- Practice quizzes and session progress (`owl-quiz.ts`, `owl-progress.ts`)
- Browser speech synthesis and speech recognition (`OwlVoice.tsx`, `india.ts`)
