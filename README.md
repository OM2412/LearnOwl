<p align="center">
  <img src="https://raw.githubusercontent.com/OM2412/LearnOwl/deploy/vercel-functions/client/public/learnowl-logo.webp" width="96" height="96" alt="LearnOwl cosmic owl emblem">
</p>

<h1 align="center">LearnOwl</h1>

<p align="center"><strong>An Adaptive Mathematics Learning Companion</strong></p>

<p align="center">
  A bilingual English and Hindi/Hinglish learning experience for Class 8 linear equations that verifies student steps deterministically, learns from repeated mistakes within the session, adapts its teaching strategy visually, and checks independent understanding.
</p>

<p align="center">
  <a href="https://react.dev/"><img alt="React 19" src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white"></a>
  <a href="https://www.typescriptlang.org/"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6.x-3178C6?logo=typescript&logoColor=white"></a>
  <a href="https://vite.dev/"><img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white"></a>
  <a href="https://nodejs.org/"><img alt="Node.js 24" src="https://img.shields.io/badge/Node.js-24.x-339933?logo=node.js&logoColor=white"></a>
  <a href="https://github.com/OM2412/LearnOwl/tree/deploy/vercel-functions"><img alt="Verified Tests: 240 Passing" src="https://img.shields.io/badge/Tests-240%20Passing%20(179%20FE%20%7C%2061%20BE)-0EA5E9"></a>
  <a href="https://ai.google.dev/"><img alt="Optional Gemini API" src="https://img.shields.io/badge/Gemini%20API-Optional%20Opt--In-8B5CF6?logo=googlegemini&logoColor=white"></a>
</p>

<p align="center">
  Built for Problem Statement 07 (PS07): <em>AI Agents That Learn From Experience and Mistakes</em> · LearningPanda National AI Agents Hackathon 2026<br>
  <strong>ASK. EXPLORE. UNDERSTAND.</strong>
</p>

---

## Product Demo & Walkthrough

> **Demo Media & Live Preview Status:** A full 2–3 minute product walkthrough video is currently in local pre-production and will be linked here once publicly hosted. The live Vercel Preview deployment (`deploy/vercel-functions`) is protected by **Vercel SSO Authentication** and is therefore not listed as a publicly accessible demo URL.

LearnOwl runs **100% locally with zero API keys required** — see [Local Setup & Verification](#local-setup--verification) to launch the complete bilingual tutor, adaptive balance visualizations, Notebook checker, and Transfer Check in under a minute.

| Interactive Journey | What You Can Try Locally Today | Verified Status |
| --- | --- | --- |
| **Guided Tutor (`English` & `Hindi / Hinglish`)** | Solve `2x + 3 = 11` step by step (`subtract 3 from both sides, 2x = 8` or `dono taraf se 3 ghataya, 2x = 8`) with deterministic proof checking. | **Verified** (local tests + live Preview) |
| **Adaptive Misconception Escalation** | Submit the one-sided mistake `2x = 11` twice — watch LearnOwl detect the repeat and escalate to the 4-scene **Balance Check** (`2x ≠ 11` → `2x = 8`) without leaking `x = 4`. | **Verified** (local tests + live Preview) |
| **Notebook Review & Clean Tutor Handoff** | Enter `3(x + 2) = x + 14` → `3x + 6 = x + 14` (`simplify`), confirm lines, verify deterministically, and hand off any line to the Tutor without false misconceptions. | **Verified** (local tests + live Preview) |
| **Independent Transfer Check & Session Summary** | Switch to `Practice` for a genuinely unseen equation with hints locked until your first try, then review separated Assisted vs. Independent outcomes in `Summary`. | **Verified** (automated tests + code) |

---

## Quick Links

| Resource | Link |
| --- | --- |
| **Primary Implementation Branch (PS07)** | [`deploy/vercel-functions`](https://github.com/OM2412/LearnOwl/tree/deploy/vercel-functions) — merged PS07 codebase (`PR #2`) |
| **Merged PS07 Pull Request** | [Pull Request #2](https://github.com/OM2412/LearnOwl/pull/2) — experience-learning core, transfer assessment, benchmark, Notebook handoff & WebP optimization |
| **Architecture & Design Notes** | [`docs/architecture.md`](docs/architecture.md) · [`docs/learning-flow.md`](docs/learning-flow.md) · [`docs/project-scope.md`](docs/project-scope.md) |
| **Backend & Deployment Guide** | [`server/README.md`](server/README.md) — zero-dependency Node HTTP server, security model, Vercel & Render setup |
| **Environment Template** | [`.env.example`](.env.example) — optional server-side variables (placeholders only) |
| **Repository** | [github.com/OM2412/LearnOwl](https://github.com/OM2412/LearnOwl) |

> **Branch Note:** `main` publishes this root `README.md` for repository homepage visibility; the complete merged PS07 implementation, Vercel function entrypoint (`api/index.mjs`), and optimized WebP assets are maintained on [`deploy/vercel-functions`](https://github.com/OM2412/LearnOwl/tree/deploy/vercel-functions).

---

## Why LearnOwl?

When Class 8 students solve linear equations like `2x + 3 = 11`, most automated tools either hand over the final answer immediately or repeat the same generic hint even after a student makes the exact same mistake twice.

LearnOwl addresses four recurring classroom friction points:

- **One-sided operations** — removing `3` from the left side only (`2x = 11`) and losing equality.
- **Arithmetic slips** — choosing the right operation on both sides, but computing `11 - 3 = 9`.
- **Mismatched reasoning** — stating the wrong operation even when the resulting line happens to preserve the solution.
- **Illusion of mastery** — finishing worked examples with hints without proving independent transfer on a fresh equation.

To keep mathematical feedback trustworthy, LearnOwl strictly separates **deterministic local algebra verification** from **optional AI assistance**, so core tutoring, adaptation, visualizations, and assessments work even with zero cloud keys.

---

## Core Product Experience

### Bilingual Guided Tutor & Custom Equation Lab
Students can practice inside **Guided lesson** (`2x + 3 = 11`) or enter any supported Class 8 linear equation in one variable (`x`) inside **My equation** ([`EquationLab.tsx`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/EquationLab.tsx)). Powered by exact `BigInt` rational arithmetic ([`algebra.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/algebra.ts)), the tutor accepts integers, decimals, fractions, brackets, negative values, Devanagari digits (`०-९`), and Unicode math symbols across both **English** and **Hindi/Hinglish**, with progressive hint gating that prevents premature answer leaks.

### Adaptive 4-Scene Balance Check Visualization
When a text explanation (`guide_question`) does not resolve a repeated one-sided mistake, LearnOwl records the ineffective strategy and escalates to a 4-scene visual sequence ([`visual-plan.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/visual-plan.ts), [`VisualBoard.tsx`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/VisualBoard.tsx)):
1. **Original balance** (`2x + 3 = 11` — level pans).
2. **One-sided step** (`2x ≠ 11` — left side changed alone).
3. **Tilted mismatch cue** (`Unbalanced · Not equal` — highlights the unchanged opposite side).
4. **Equality restored** (`Subtract 3 from both sides` → `2x = 8` — levels the beam **without** revealing `x = 4`).

If an equation form (such as a fraction equation) cannot render the unbalanced visual, LearnOwl falls back truthfully to `balance_analogy` and attributes outcomes to the strategy actually rendered.

### Notebook Verification & Clean Tutor Handoff
In **Notebook** mode ([`Notebook.tsx`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/Notebook.tsx), [`notebook-core.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/notebook-core.ts)), students enter working steps, explicitly confirm their lines, and run deterministic cascade-stop checking. Any line can be handed off directly into the experience-aware Tutor via `reviewNotebookDoubt()` — preserving starting-line guidance and valid syntactic simplifications (e.g., `3(x + 2) = x + 14` → `3x + 6 = x + 14`) without creating false misconceptions or fake independent credit. Client-side image cropping and an unchecked explicit consent gate guard optional `/api/read-image` OCR requests.

### Independent Transfer Check & Evidence-Based Session Summary
Under **Practice** and **Summary** ([`owl-assessment.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/owl-assessment.ts), [`owl-transfer.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/owl-transfer.ts)), LearnOwl generates genuinely unseen equations testing the same skill, locks hints until the student's first attempt, and separates six transfer outcomes (`independent_first_attempt`, `independent_multi_attempt`, `assisted_success`, `revealed_solution`, `incorrect_final`, `incomplete_abandoned`) from assisted practice counters, alongside local **Quick check** quizzes ([`owl-quiz.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/owl-quiz.ts)) and **Worksheet** guided practice cards.

### Browser Voice & Optional Opt-In Gemini Assistance
LearnOwl supports browser-native `SpeechSynthesis` and `SpeechRecognition` (`en-IN` / `hi-IN`) with editable transcripts and live captions ([`OwlVoice.tsx`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/OwlVoice.tsx)). When `GEMINI_API_KEY` is configured server-side, students can optionally trigger **Ask Gemini Coach** (`POST /api/coach`, sending only `{ text, previous }` for strict `{ topic, style }` classification) or consent-gated **Read image** (`POST /api/read-image`).

---

## Experience-Learning Workflow

```mermaid
flowchart LR
  A["Student Attempt (Chat or Notebook)"] --> B["Deterministic Verify (BigInt Algebra)"]
  B --> C["Classify Mistake or Valid Step"]
  C --> D["Immutable Session Ledger (Episodes + attemptId)"]
  D --> E["Derive & Retrieve Pattern Lesson (errorClass, pattern)"]
  E --> F["Adapt Strategy & Render (Truthful Fallback)"]
  F --> G["Record OutcomeEvent (Attributed to strategyShown)"]
  G -. "feeds future turns in session" .-> D
  G --> H["Unseen Transfer Check (Hints Locked on Try 1)"]
  H --> I["Evidence-Based Session Summary (Assisted vs. Independent)"]
```

- **Noise Isolation:** Unclear, notation, and unsupported inputs (`unclear_input`, `notation_issue`, `unsupported_input`) never pollute misconception evidence.
- **Truthful Attribution:** Every `OutcomeEvent` is attributed to **`strategyShown`** (what the student actually saw), never merely the policy-selected strategy.
- **Session Privacy:** Experience state and transfer records remain strictly **in memory** for the active session and clear on page refresh or **Reset lesson**.

---

## PS07 Implementation & Verification Evidence Matrix

| PS07 Capability / Check | Repository Evidence (`deploy/vercel-functions`) | Verification Proof | Status |
| --- | --- | --- | --- |
| **Exact Deterministic Linear Algebra** | [`client/src/algebra.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/algebra.ts), [`client/tests/algebra.test.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/tests/algebra.test.ts) | Exact `BigInt` rational engine covering integers, decimals, fractions, brackets, Devanagari digits, identities, and contradictions. | **VERIFIED** |
| **Session Experience Core & Adaptation** | [`client/src/owl-experience.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/owl-experience.ts), [`client/src/owl-core.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/owl-core.ts), [`client/tests/owl-experience.test.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/tests/owl-experience.test.ts) | Immutable episodes (`attemptId` deduplication), pattern-based retrieval, cross-error isolation, and `strategyShown` outcome attribution. | **VERIFIED** |
| **Adaptive 4-Scene Balance Visualization** | [`client/src/visual-plan.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/visual-plan.ts), [`client/src/VisualBoard.tsx`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/VisualBoard.tsx), [`client/tests/visual-plan.test.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/tests/visual-plan.test.ts) | Escalation on repeated `2x = 11` → `Balance check` (`2x ≠ 11` → `2x = 8`, no `x = 4` leak) verified in unit tests and live Vercel Preview browser QA. | **VERIFIED** |
| **Notebook Verification & Experience Handoff** | [`client/src/Notebook.tsx`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/Notebook.tsx), [`client/src/owl-core.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/owl-core.ts), [`client/tests/owl-tutor-integration.test.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/tests/owl-tutor-integration.test.ts) | Manual confirmation gate, cascade-stop checking, Line 1 guard, and valid `simplify` handoff verified in tests and live Preview. Post-upload crop/consent live browser injection timed out on local script prompt. | **VERIFIED** *(post-upload crop live check partial)* |
| **Independent Transfer Check & Summary** | [`client/src/owl-assessment.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/owl-assessment.ts), [`client/src/owl-transfer.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/owl-transfer.ts), [`client/tests/owl-assessment.test.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/tests/owl-assessment.test.ts) | Unseen equation generation, first-try hint lock, and strict separation of 6 transfer outcomes from assisted steps verified in automated tests. | **VERIFIED** |
| **Automated Test Suite, Lint & Build** | [`client/tests/`](https://github.com/OM2412/LearnOwl/tree/deploy/vercel-functions/client/tests), [`server/tests/`](https://github.com/OM2412/LearnOwl/tree/deploy/vercel-functions/server/tests) | Fresh run on `deploy/vercel-functions` (`a3cd366`): **61/61 backend tests**, **179/179 frontend tests**, ESLint `0` errors, `tsc -b client` pass, `vite build` pass. | **VERIFIED** |
| **Offline Synthetic Benchmark** | [`client/src/ps07-benchmark.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/src/ps07-benchmark.ts), [`client/tests/ps07-benchmark.test.ts`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/tests/ps07-benchmark.test.ts) | Compares stateless `review()` vs. experience-enabled pipeline across 11 scenario groups (IDs `S1`–`S12`, `S2/S7` grouped) and 6 transfer sessions (metrics below). | **MECHANISM VALIDATION ONLY** |
| **Vercel Preview API, Routing & Security** | [`api/index.mjs`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/api/index.mjs), [`vercel.json`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/vercel.json), [`server/security.mjs`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/server/security.mjs) | Live Preview (`b6bc01b`, `bom1`, `READY`): `/api/ready` (`200`), unknown `/api/*` (`404 JSON`), missing assets (`404 text/plain`), origin enforcement (`200`/`204` same-origin, `403` untrusted), mobile `390×844` visual layout, `0` app console errors. Protected by Vercel SSO. | **VERIFIED** *(SSO-protected)* |
| **Live Gemini Coach & Handwritten OCR** | [`server/providers/gemini.mjs`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/server/providers/gemini.mjs), [`server/providers/gemini-vision.mjs`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/server/providers/gemini-vision.mjs) | Thoroughly verified with mocked provider & security tests; live upstream Gemini Coach calls and real student handwriting OCR accuracy have **not** been fully verified on Preview (`GEMINI_MODEL` unset on Preview, fallback `gemini-3.8-flash`). | **UNTESTED LIVE** |
| **Future Endpoints (`/api/plan`, `/api/exercise`, `/api/voice`)** | [`server/app.mjs`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/server/app.mjs) | Intentionally report `false` in `GET /api/ready` and return `404 JSON`. | **NOT IMPLEMENTED** |

<details>
<summary><strong>Deterministic Synthetic Benchmark Metrics (Mechanism Validation — Click to Expand)</strong></summary>

| Metric (11 Scenario Groups / IDs `S1`–`S12` · 6 Transfer Sessions) | Baseline (`review()`) | Experience-Enabled |
| --- | --- | --- |
| Strategy changes after repeated mistakes | `0/6` | `6/6` |
| Recovery after an ineffective strategy *(includes 2 explicit non-recovery negative cases)* | `0/5` | `3/5` |
| Correct strategy attribution *(non-empty outcome chains only; 3 zero-event scenarios marked `not_applicable`)* | `unavailable` | `8/8` (`19/19` events) |
| Assisted vs. independent separation (`0/6` incorrect independence classifications) | `unavailable` | `6/6` |
| Exhausted / unsupported transfer pools handled safely | `unavailable` | `2/2` |
| False misconception detections on unclear / notation / unsupported inputs | `unavailable` | `0/5` |
| Retrieval isolation across unrelated error classes | `unavailable` | `1/1` |
| Premature solution leaks | `2/2` | `0/2` |
| Extra Gemini API calls required | `0` | `0` |

> **Important Benchmark Caveat:** These are offline, deterministic synthetic scenarios — **not** real student experiments. They validate mechanism correctness only and do **not** establish real-world learning efficacy, statistical significance, or real-world percentage gains. Because the experience-enabled configuration also adds visualization (`visual-plan.ts`) and transfer assessment (`owl-assessment.ts`) relative to stateless `review()`, the comparison does not isolate the causal contribution of experience memory alone.

</details>

---

## Architecture & Technology Stack

```mermaid
flowchart LR
  subgraph Client["Frontend · React 19 + TypeScript + Vite (client/)"]
    UI["OwlTutor · EquationLab · VisualBoard · Notebook · Voice"]
    Core["Deterministic Local Core: algebra.ts · owl-claims.ts · owl-experience.ts · visual-plan.ts · owl-assessment.ts · notebook-core.ts"]
    UI --> Core
  end

  subgraph Backend["Unified Zero-Dependency Node.js Backend (server/ & api/index.mjs)"]
    Router["HTTP Handler & Security: Origin allowlist · Rate limits · Magic-byte checks · Body caps · Privacy/injection filters"]
    Adapters["Sanitized Gemini REST Adapters: Coach intent + Vision OCR"]
    Router --> Adapters
  end

  UI -. "Relative /api/* (opt-in only)" .-> Router
  Adapters -. "HTTPS generateContent" .-> Gemini["Google Gemini REST API"]
```

| Layer | Technology / Path | Role |
| --- | --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8 (`client/`) | Bilingual classroom UI, deterministic algebra/experience/assessment engines, visual balance board, notebook review, browser voice, and 179 Node tests. |
| **Backend** | Native Node.js HTTP — zero external npm dependencies (`server/`) | `GET /api/ready`, `POST /api/coach`, `POST /api/read-image`, static serving for local prod preview, security utilities, and 61 Node tests. |
| **Serverless Entry** | Shared Vercel Function ([`api/index.mjs`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/api/index.mjs), [`vercel.json`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/vercel.json)) | Routes all `/api/*` requests through `server/app.mjs` with `serveStatic: false` (`bom1`, `maxDuration: 300`); [`render.yaml`](render.yaml) also included. |
| **Testing** | Node.js built-in `node:test` + `node:assert/strict` | Zero test-framework dependencies; custom ESM `.ts` resolver ([`client/tests/ts-resolve.mjs`](https://github.com/OM2412/LearnOwl/blob/deploy/vercel-functions/client/tests/ts-resolve.mjs)). |
| **Documentation** | [`docs/`](docs/) · [`research/`](research/) · [`server/README.md`](server/README.md) | Product scope, learning flow, architecture notes, backend setup, and references. |

---

## Local Setup & Verification

### Prerequisites

- **Node.js `24.14.0`** (or `24.x`, pinned for local development in [`.node-version`](.node-version))
- **npm** (tested with npm `11.9.0`)
- Switch to `deploy/vercel-functions` to run the full merged PS07 implementation:
  ```powershell
  git checkout deploy/vercel-functions
  ```

### Install & Run Locally

The backend uses Node.js built-in modules only and requires no `npm install`.

```powershell
# Install frontend dependencies
npm ci --prefix client
```

1. **Optional:** Copy [`.env.example`](.env.example) to `.env` in the repository root and set `GEMINI_API_KEY` (and `GEMINI_MODEL` to a model enabled on your key) if you want optional `/api/coach` and `/api/read-image` features locally. Never commit `.env` (git-ignored). LearnOwl runs fully without any API keys.
2. **Terminal 1 — Unified backend (`127.0.0.1:4317`):**
   ```powershell
   node server/server.mjs
   ```
3. **Terminal 2 — Vite dev server (`http://localhost:5173`, proxies `/api` to `127.0.0.1:4317`):**
   ```powershell
   npm run dev --prefix client
   ```
4. **Local production preview (single Node server serving `client/dist/` + `/api/*`):**
   ```powershell
   npm run build --prefix client
   $env:NODE_ENV = 'production'; $env:PORT = '4317'; node server/server.mjs
   ```

### Verification Commands (Tests, Lint, TypeScript, Build & Benchmark)

Run from the repository root on `deploy/vercel-functions` (PowerShell):

```powershell
# Backend unit & integration tests (61 tests)
node --test server/tests/*.test.mjs

# Frontend unit, integration, assessment & benchmark tests (179 tests)
npm test --prefix client

# ESLint
npm run lint --prefix client

# TypeScript project check
npx --prefix client tsc -b client

# Production Vite build
npm run build --prefix client
```

Run the PS07 synthetic benchmark standalone (from `client/`):

```powershell
node --import ./tests/ts-resolve.mjs --test tests/ps07-benchmark.test.ts
node --import ./tests/ts-resolve.mjs -e "import { runPS07Benchmark, formatBenchmarkReport } from './src/ps07-benchmark.ts'; console.log(formatBenchmarkReport(runPS07Benchmark()))"
```

### Environment Variables

All provider credentials remain strictly server-side (never exposed via `VITE_*` variables or client bundles). See [`.env.example`](.env.example).

| Variable | Required? | Default | Purpose |
| --- | --- | --- | --- |
| `PORT` | No (set by host in prod) | `4317` | HTTP listen port in production (overrides `API_PORT`). |
| `API_PORT` | No | `4317` | Local dev backend port (also read by Vite `/api` proxy). |
| `APP_ORIGIN` | Recommended in prod | `http://localhost:5173`, `http://127.0.0.1:5173` (dev) | Comma-separated exact allowed origins (no trailing slashes) for origin/CORS enforcement. |
| `GEMINI_API_KEY` | Optional | *(unset)* | Enables `POST /api/coach` and `POST /api/read-image` (`coach: true, vision: true` in `/api/ready`). |
| `GEMINI_MODEL` | Recommended with `GEMINI_API_KEY` | `gemini-3.8-flash` *(fallback only)* | Set explicitly to a Gemini model ID enabled on your deployed `GEMINI_API_KEY`. |
| `GEMINI_TIMEOUT_MS` | Optional | `30000` (max `60000`) | Upstream timeout (ms) for `/api/coach`. |
| `GEMINI_VISION_TIMEOUT_MS` | Optional | `45000` (max `60000`) | Upstream timeout (ms) for `/api/read-image`. |
| `COACH_RATE_LIMIT_MAX` | Optional | `12` | Per-IP requests/min limit for `/api/coach`. |
| `VISION_RATE_LIMIT_MAX` | Optional | `5` | Per-IP requests/min limit for `/api/read-image`. |
| `SARVAM_API_KEY` | Reserved (unused) | *(unset)* | Reserved for future `/api/voice`; `voice` currently remains `false`. |

---

## Privacy, Limitations & Deployment Caveats

### Privacy Guarantees
- **Session-Scoped Learning Memory:** `ExperienceState` and `TransferRecord[]` live strictly **in memory** during the active React session; refreshing the page or clicking **Reset lesson** clears them completely (no database or `localStorage` persistence of mistakes).
- **Minimal Browser-Local Preferences:** Optional guest profile (`StudentProfile`: nickname, Class 8, preferred language) uses `localStorage` with one-click removal; per-topic quick-quiz counters use `sessionStorage`.
- **Explicit Consent for Notebook Images:** Image selection and cropping occur locally in the browser; nothing is transmitted unless the student ticks the unchecked consent checkbox and clicks **Read image**. Images are never written to disk or logged.
- **Minimal Opt-In Coach Payloads:** **Ask Gemini Coach** transmits only the current question (≤320 chars) and optional previous topic — never full chat logs, student profiles, or session memory — and blocks emails, phone-like digit sequences, URLs, secret/key wording, and prompt-injection patterns before leaving the browser/server.

### Known Limitations & Deployment Notes
- **No Real-World Efficacy Claim:** Automated evaluation covers deterministic unit/integration tests (240 tests) and synthetic mechanism scenarios only — no classroom study or real-world student learning gain is claimed.
- **Preview Runtime & Access Caveats:** Local development targets Node.js `24.14.0` (`.node-version`), while the Vercel Preview project currently runs **Node.js `26.x`** (verified error-free on `/api/ready` and `/api/*`). The Vercel Preview is **SSO-protected** (not public), `GEMINI_MODEL` and `APP_ORIGIN` are unset on Preview, and live Gemini Coach / handwritten OCR accuracy remain unverified.
- **In-Memory Rate Limiting:** Per-IP server rate limits reset on cold starts or restarts.
- **Browser Speech Variability:** `SpeechRecognition` is unavailable in some browsers (such as Firefox), and Hindi/Hinglish TTS voices vary by OS; typed input and captions always remain available.
- **Curriculum Scope & Legacy Cards:** Scoped strictly to Class 8 linear equations in one variable (`x`). The legacy `2x + 3 = 11` guided cards below `OwlTutor` (`App.tsx` `lesson-grid`, `owl-memory.ts`, `owl-agent.ts`, `owl-model.json`) remain retained for now.

---

## Future Roadmap (Planned — Not Yet Implemented)

- Implement `/api/plan`, `/api/exercise`, and `/api/voice` (Sarvam cloud regional voice).
- Run live end-to-end verification of `POST /api/coach` and benchmark real Class 8 handwritten notebook photo OCR accuracy and latency on `/api/read-image`.
- Add opt-in multi-device accounts, cross-session learner memory persistence, and teacher progress views.
- Expand curriculum support beyond Class 8 linear equations in one variable.
- Conduct controlled real-world classroom efficacy evaluations.
- Retire the legacy static `2x + 3 = 11` guided cards beneath `OwlTutor`.

---

## Credits & AI-Assisted Development

- **Maintainer:** [Om Singh Jadon (`OM2412`)](https://github.com/OM2412)
- **Open-Source Stack:** React, React DOM, TypeScript, Vite, ESLint, and Node.js.
- **AI-Assisted Development Disclosure:** AI coding assistants were used during architecture review, implementation, refactoring, and automated test authoring; all mathematical verification rules, security validators, and automated tests were reviewed and verified locally against the repository.
- **Disclaimer:** LearnOwl is an independent project and is not affiliated with LearningPanda.
