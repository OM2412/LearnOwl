# LearnOwl Server (Production-Ready Unified Backend)

Unified Node.js backend using **Node.js built-in modules only** (no Express, SDKs, or external dependencies). Serves both `/api/*` endpoints and (in production) the built Vite frontend from `client/dist/` on a single origin.

## Why Frontend and Backend Share One Origin

- The frontend uses relative `/api/*` URLs (`/api/ready`, `/api/coach`, `/api/read-image`).
- Sharing one origin avoids cross-origin CORS friction while keeping strict origin validation enabled.
- All provider API keys (`GEMINI_API_KEY`) stay strictly server-side — never bundled into Vite `VITE_*` variables.
- Local development uses Vite's dev proxy (`client/vite.config.ts`) so local behavior mirrors production.

## Local Development Setup

Copy [`.env.example`](../.env.example) to `.env` in the repository root only if you want optional Gemini features locally:

```powershell
Copy-Item .env.example .env
```

- Never commit `.env` (it is ignored by `.gitignore`).
- On CLI startup (`node server/server.mjs`), Node 24's built-in `process.loadEnvFile()` loads the root `.env` if present. Importing server modules never mutates `process.env` or starts the server.

Start the backend (binds `127.0.0.1:4317` by default; works even without `client/dist/` or API keys):

```powershell
node server/server.mjs
```

In a second terminal, start the Vite dev server (proxies `/api` to `http://127.0.0.1:4317`):

```powershell
npm run dev --prefix client
```

## Local Production Preview

Build the frontend, then run the server in production mode (serves `client/dist/` and `/api/*` together on `0.0.0.0:<PORT>`):

```powershell
npm ci --prefix client
npm run build --prefix client
$env:NODE_ENV = 'production'; $env:PORT = '4317'; node server/server.mjs
```

The server fails fast with a clear startup error if `client/dist/index.html` is missing when `NODE_ENV=production`.

## Vercel Hobby Deployment (Single Shared Function)

No live Vercel deployment has been verified yet. When deploying to Vercel Hobby:

- **Architecture:** One shared Node.js 24 Function ([`api/index.mjs`](../api/index.mjs)) reuses `createRequestHandler()` with `serveStatic: false`. Vercel's CDN serves `client/dist/`.
- **Routing ([`vercel.json`](../vercel.json)):**
  - `/api` and `/api/*` rewrite to `/api/index?__route=$1` (before SPA fallback), preserving method, headers, body, and original query params.
  - Unknown `/api/*` routes return sanitized `404 JSON`, never `index.html`.
  - Extensionless non-API routes fall back to `/index.html`; missing `/assets/*` and paths with file extensions stay `404`.
  - Function settings: `maxDuration: 300`, `regions: ["bom1"]`. *(Note: verify on your first Preview deploy whether `bom1` is permitted on your Vercel Hobby account; remove or change `regions` if Vercel restricts it.)*
- **Vercel Project Settings:**
  - **Root Directory:** `.` (repository root — required so `api/index.mjs` is detected).
  - **Node.js Version:** `24.x` (set in Project Settings; do not add an unsupported `nodeVersion` key to `vercel.json`).
  - **Fluid Compute:** Enabled (default on Hobby, needed for `maxDuration: 300`).
  - **Install / Build / Output:** Configured in `vercel.json` (`npm ci --prefix client`, `npm run build --prefix client`, `client/dist`).
- **Environment Variables (Vercel Dashboard):**
  - **Production & Preview:** `GEMINI_API_KEY` (encrypted secret), `GEMINI_MODEL=<model-enabled-on-your-key>` (must be set explicitly to a model available on your deployed API key; fallback default in `server/config.mjs` is `gemini-3.8-flash`), `GEMINI_TIMEOUT_MS=30000`, `GEMINI_VISION_TIMEOUT_MS=45000`, `COACH_RATE_LIMIT_MAX=12`, `VISION_RATE_LIMIT_MAX=5`.
  - **Production ONLY:** `APP_ORIGIN=https://<your-production-domain>` (comma-separated if multiple, no trailing slashes). Do **not** apply Production `APP_ORIGIN` to Preview deployments.
- **Origin Handling:**
  - **Production (`VERCEL_ENV=production`):** Strictly pinned to `APP_ORIGIN` when set; rejects unrelated origins and ignores `X-Forwarded-Host` / `X-Forwarded-Proto`.
  - **Preview (`VERCEL_ENV=preview`):** Strictly pinned to exact HTTPS origins derived from `VERCEL_URL` and (when valid) `VERCEL_BRANCH_URL` — no `*.vercel.app` wildcard.
- **Body & Rate-Limit Behavior on Vercel:**
  - `readJsonBody()` supports both unread Node streams and pre-parsed `req.body` (only inspected when `req.readableEnded === true`), re-enforcing the same `2 KB` / `2.5 MB` byte limits and all magic-byte / schema checks.
  - Rate limiters remain **in-memory per warm function instance** (not globally distributed across instances or cold starts). On Vercel (`VERCEL=1`), the rate limiter reads Vercel's edge-set `x-vercel-forwarded-for` header only after strict IP validation (`node:net` `isIP`), ignoring arbitrary `x-forwarded-for`.

## Render Blueprint Deployment

No live Render deployment has been created yet. When ready to deploy:

1. Push the approved repository state to GitHub (never commit `.env`).
2. In Render Dashboard, choose **New → Blueprint** and select the repository (Render reads [`render.yaml`](../render.yaml) and [`.node-version`](../.node-version) = `24.14.0`).
3. Render creates one Web Service (`learnowl`, region `singapore`, plan `free`):
   - **Build command:** `npm ci --prefix client && npm run build --prefix client`
   - **Start command:** `node server/server.mjs`
   - **Health check path:** `/api/ready`
4. Configure secrets in Render Dashboard (**Environment** tab):
   - `GEMINI_API_KEY` — your Gemini API key (configured as `sync: false` in `render.yaml`; never commit it).
   - `GEMINI_MODEL` — set explicitly to a Gemini model available on your `GEMINI_API_KEY` (`render.yaml` and `server/config.mjs` use `gemini-3.8-flash` only as a fallback default; do not assume it is enabled on every key).
   - `GEMINI_TIMEOUT_MS` — `30000` (max `60000`).
   - `GEMINI_VISION_TIMEOUT_MS` — `45000` (max `60000`).
   - `COACH_RATE_LIMIT_MAX` — `12` requests/min per IP.
   - `VISION_RATE_LIMIT_MAX` — `5` requests/min per IP.
   - Do **not** set `PORT` manually; Render supplies `process.env.PORT`.
5. **After Render assigns the service URL**, add:
   - `APP_ORIGIN=https://<your-service>.onrender.com`
   (comma-separated with no trailing slashes if you also attach a custom domain).  
   In production without `APP_ORIGIN`, the server allows only same-origin `https://<Host>` requests (plus loopback `http://` for local testing) and rejects arbitrary cross-origin and forwarded-header spoofing attempts. Setting `APP_ORIGIN` pins allowed origins strictly to that list.

## Run Tests

From the repository root:

```powershell
node --test server/tests/*.test.mjs
```

## Currently Implemented Endpoints

- `GET /api/ready` — Returns configured capability booleans (`{ coach, plan, exercise, vision, voice }`). `coach` and `vision` turn `true` when `GEMINI_API_KEY` is configured; `plan`, `exercise`, and `voice` remain `false`. Flags indicate configured capability, **not** live provider availability.
- `OPTIONS /api/ready` — CORS preflight for allowed origins.
- `POST /api/coach` — Classifies student intent into a structured `{ topic, style }` suggestion using Gemini REST `generateContent`. Never solves equations or returns free-form explanations.
  - Request (max `2 KB`, `Content-Type: application/json`): `{ "text": string (1–320 chars), "previous"?: PreviousTopic }`.
  - Protected by server-side privacy/prompt-injection checks, dedicated per-IP rate limiting, strict schema validation, and configurable timeout (default `30s`, max `60s`) with no retries.
- `POST /api/read-image` — Transcribes visible mathematical equations from a cropped notebook image using Gemini multimodal REST `generateContent`. Never grades, solves, or persists uploaded images to disk.
  - Request (max `2.5 MB` JSON body, `Content-Type: application/json`): `{ "mime": "image/jpeg" | "image/png" | "image/webp", "image": "data:<mime>;base64,..." }`.
  - Validates matching data URL MIME, canonical base64, real image magic bytes, and decoded image size limit (`~1.8 MB`).
  - Protected by dedicated per-IP rate limiting (default `5/min`), strict schema validation, metadata-only error logging, and configurable timeout (default `45s`, max `60s`) with no retries.
- Unknown `/api/*` routes return `404 JSON`; unsupported methods return `405 JSON`.
- Non-API `GET`/`HEAD` requests in production serve `client/dist/` (hashed assets cached `immutable`, `index.html` `no-cache`, clean SPA routes fall back to `index.html`, missing assets/dotfiles/traversal return `400`/`404`).

## Current Limitations

- `/api/plan`, `/api/exercise`, and `/api/voice` (and any Sarvam calls) are **not** implemented yet.
- No database: student profiles, practice progress, and notebook state remain browser-local.
- Rate limiters are in-memory and reset on restarts or Render free-tier cold starts.
- Because `trustProxy` defaults to `false`, requests behind Render's reverse proxy share the proxy socket address for per-IP rate limiting unless trusted proxy configuration is intentionally enabled later.
- Render's free tier may spin down after inactivity, causing cold-start latency on the first request.

## Browser-Local Features (Work Without Backend)

- Exact `BigInt` linear equation engine (`algebra.ts`)
- Local bilingual tutor intent classification and step checking (`owl-core.ts`, `owl-claims.ts`, `owl-dialogue.ts`, `owl-intents.ts`)
- Visual walkthrough board (`VisualBoard.tsx`, `visual-plan.ts`)
- Notebook manual equation entry and deterministic step review (`Notebook.tsx`, `notebook-core.ts`)
- Practice quizzes and session progress (`owl-quiz.ts`, `owl-progress.ts`)
- Browser speech synthesis and speech recognition (`OwlVoice.tsx`, `india.ts`)
