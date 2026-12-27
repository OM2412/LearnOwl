# LearnOwl

**LearnOwl** is an interactive, bilingual (English and Hindi/Hinglish) mathematics learning companion for **Class 8 linear equations in one variable**, built for **Problem Statement 07 (PS07): AI Agents That Learn From Experience and Mistakes**.

Instead of handing out answers or repeating the same hint when a student gets stuck, LearnOwl verifies each algebraic step deterministically, classifies specific mistakes, records which teaching strategies helped or failed within the active learning session, adapts its teaching approach when a mistake repeats or recurs, and checks whether the student can independently solve a genuinely unseen equation.

---

## 1. The Student Problem

When Class 8 students solve equations such as `2x + 3 = 11`, common obstacles include:

- **One-sided operations** (e.g., removing `3` from the left side only to get `2x = 11`).
- **Arithmetic slips** (choosing the right operation on both sides, but miscalculating `11 - 3` as `9`).
- **Mismatched reasoning** (stating an incorrect operation even when the resulting equation happens to share the same solution).
- **Over-reliance on worked answers** (copying full solutions without testing independent transfer on a fresh equation).

LearnOwl separates **deterministic mathematical verification** from **optional AI language/vision assistance**, so core algebra checking, adaptive strategy selection, visualizations, and transfer assessments run locally even when external AI services are unavailable.

---

## 2. PS07 Experience-Learning Architecture

LearnOwl implements a deterministic, session-scoped experience-learning loop (`client/src/owl-experience.ts` and `client/src/owl-core.ts`):

1. **Deterministic Verification & Mistake Classification:** `client/src/algebra.ts` (exact `BigInt` rational arithmetic) and `client/src/owl-claims.ts` classify attempts into distinct categories (`one_sided_op`, `arithmetic_slip`, `sign_error`, `wrong_operation`, `unchanged`, `incomplete_bridge`) while keeping ambiguous, notation, and unsupported inputs (`unclear_input`, `notation_issue`, `unsupported_input`) out of misconception evidence.
2. **Immutable Session Experience Ledger:** Each verified submission appends an immutable `Episode` (deduplicated via `attemptId` for React StrictMode/retry safety) and records `OutcomeEvent` entries attributed strictly to the **`strategyShown`** actually rendered to the student — never merely the policy-selected strategy.
3. **Pattern-Based Lesson Derivation & Retrieval:** Misconception evidence and reusable `LessonEntry` records are derived deterministically by `(errorClass, equationPattern)` rather than memorizing exact equation strings, with strict isolation across unrelated error classes.
4. **Adaptive Strategy Escalation & Truthful Fallback:** When a strategy fails (e.g., a text `guide_question` followed by repeated `2x = 11`), the policy escalates along a strategy ladder (for example to the 4-scene `balance_unbalanced` visual in `client/src/visual-plan.ts`). If an equation form (such as a fraction equation) cannot render `balance_unbalanced`, LearnOwl falls back truthfully to `balance_analogy` and attributes the outcome to `balance_analogy`.
5. **Independent Transfer Check & Evidence-Based Session Summary:** `client/src/owl-assessment.ts` generates genuinely unseen equations via `client/src/owl-transfer.ts` (excluding previously seen equations), locks hints until the first submission, and tracks 6 distinct outcomes (`independent_first_attempt`, `independent_multi_attempt`, `assisted_success`, `revealed_solution`, `incorrect_final`, `incomplete_abandoned`) separately from assisted practice.

### Deterministic Synthetic Benchmark (Mechanism Validation)

LearnOwl includes an offline, deterministic synthetic benchmark (`client/src/ps07-benchmark.ts`) comparing stateless `review()` against the experience-enabled pipeline across **11 scenario definitions / displayed groups** referencing **12 scenario IDs (`S1`–`S12`, with `S2/S7` grouped)** and **6 transfer sessions**:

- Strategy changes after repeated mistakes: Baseline `0/6` | Experience `6/6`
- Recovery after an ineffective strategy: Baseline `0/5` | Experience `3/5` (includes 2 explicit negative cases that do not recover)
- Correct strategy attribution (non-empty outcome chains only): Baseline `unavailable` | Experience `8/8` eligible scenarios (`19/19` real `OutcomeEvent`s; `3` scenarios with 0 events marked `not_applicable`)
- Assisted vs. independent separation: Baseline `unavailable` | Experience `6/6` (`0/6` incorrect independence classifications)
- Exhausted/unsupported transfer pools handled safely: Baseline `unavailable` | Experience `2/2`
- False misconception detections on unclear/notation/unsupported inputs: Baseline `unavailable` | Experience `0/5`
- Retrieval isolation across unrelated error classes: Baseline `unavailable` | Experience `1/1`
- Premature solution leaks: Baseline `2/2` | Experience `0/2`
- Extra Gemini API calls: Baseline `0` | Experience `0`

> **Benchmark Scope & Caveat:** These are deterministic synthetic scenarios, not real student experiments. They validate mechanism correctness only and do not establish real-world learning efficacy, statistical significance, or real-world percentage gains. Because the experience-enabled configuration also adds visualization (`visual-plan.ts`) and transfer assessment (`owl-assessment.ts`) relative to stateless `review()`, the comparison does not isolate the causal contribution of experience memory alone.

---

## 3. Implemented Features vs. Future Roadmap

### Implemented and Verified Today

- **Exact `BigInt` Linear Equation Engine** (`client/src/algebra.ts`): Supports integer, decimal, fraction, negative, and bracketed linear equations in `x`, Devanagari digits (`०-९`), Unicode math operators, identities, and contradictions.
- **Bilingual Guided Tutor & Custom Equation Lab** (`client/src/OwlTutor.tsx`, `EquationLab.tsx`, `owl-core.ts`, `owl-experience.ts`, `owl-dialogue.ts`): Step-by-step English and Hindi/Hinglish tutoring (`Guided lesson` and `My equation`) with progressive hint gating (prevents premature solution leaks while offering explicit assisted reveals) and session-scoped adaptive strategy selection.
- **Adaptive Misconception & Step Visualization** (`client/src/VisualBoard.tsx`, `visual-plan.ts`): Dynamic step walkthroughs plus a 4-scene `balance_unbalanced` sequence (original balance → one-sided move → tilted `2x ≠ 11` mismatch cue → restoring equality at `2x = 8` without disclosing `x = 4`), with `prefers-reduced-motion` support.
- **Independent Transfer Check, Quick Check & Evidence-Based Session Summary** (`client/src/owl-assessment.ts`, `owl-transfer.ts`, `owl-quiz.ts`): Unseen structurally matched equations with hints locked until first submission, local topic quizzes, guided practice cards (`Worksheet` view), and a session summary that separates assisted practice from independent transfer outcomes.
- **Notebook Manual Verification, Tutor Handoff & Optional Gemini Vision OCR Architecture** (`client/src/Notebook.tsx`, `notebook-core.ts`, `owl-core.ts`, `server/providers/gemini-vision.mjs`): Manual step entry with mandatory student confirmation, deterministic cascade-stop verification, clean selected-line doubt handoff into the shared experience-aware Tutor (`reviewNotebookDoubt()`, including starting-line and valid syntactic simplification handling), plus client-side image upload/crop and an unchecked explicit consent gate before optional `/api/read-image` calls.
- **Optional Gemini Coach Intent Classifier** (`server/providers/gemini.mjs`, `POST /api/coach`): Opt-in button sending only `{ text, previous }` to classify learning intent into `{ topic, style }`, independently validated server-side and client-side and rendered using deterministic local explanations.
- **Browser Voice & Animated Tutor Portrait** (`client/src/OwlVoice.tsx`, `TutorPortrait.tsx`, `india.ts`): Browser-native `SpeechSynthesis` and `SpeechRecognition` (`en-IN` / `hi-IN`) with live captions, editable transcripts, and reduced-motion fallbacks.
- **Unified Zero-Dependency Node.js Backend & Vercel Shared Function** (`server/`, `api/index.mjs`): Native Node HTTP server with `GET /api/ready`, `POST /api/coach`, `POST /api/read-image`, origin allowlisting, rate limiting, magic-byte validation, body limits, timeouts, and sanitized metadata-only error logs.

### Future Roadmap (Planned — Not Yet Implemented)

- `/api/plan`, `/api/exercise`, and `/api/voice` (Sarvam cloud voice) — currently unimplemented and report `false` in `GET /api/ready`.
- Live end-to-end verification of `POST /api/coach` and live handwritten `POST /api/read-image` accuracy/latency benchmarking on real Class 8 student notebook photos.
- Opt-in multi-device accounts, persistent learner memory across devices, and teacher analytics dashboards.
- Broader mathematics curriculum coverage beyond Class 8 linear equations in one variable.
- Controlled real-world classroom efficacy studies (no real-world learning gains are currently claimed).
- Retirement of the legacy `2x + 3 = 11` guided practice cards (`App.tsx` `lesson-grid`, `owl-memory.ts`, `owl-agent.ts`, `owl-model.json`, `linear-equations.ts`) located below `OwlTutor`.

---

## 4. Architecture & Repository Structure

```mermaid
flowchart LR
  UI["React + TypeScript + Vite (client/)"] --> Local["Local Deterministic Core: algebra.ts, owl-claims.ts, owl-experience.ts, visual-plan.ts, owl-assessment.ts, notebook-core.ts"]
  UI -->|"Relative /api/* (opt-in only)"| API["Unified Node.js Backend (server/app.mjs & api/index.mjs)"]
  API --> Val["Security & Validators: origin allowlist, rate limits, privacy/injection filters, magic bytes, strict schemas"]
  Val --> Gemini["Google Gemini REST API (generateContent: Coach intent + Vision OCR)"]
```

| Path | Purpose |
| --- | --- |
| `client/` | React 19 + TypeScript + Vite frontend, deterministic algebra/experience/assessment engines, visual board, notebook UI, and frontend Node tests (`client/tests/`). |
| `server/` | Dependency-free Node.js HTTP server (`server.mjs`, `app.mjs`, `config.mjs`, `security.mjs`, `static.mjs`), validators, Gemini REST adapters, and backend tests (`server/tests/`). |
| `api/index.mjs` | Single shared Vercel Node.js Function entrypoint delegating `/api/*` to `server/app.mjs` with `serveStatic: false`. |
| `vercel.json` / `render.yaml` | Deployment configurations for Vercel Hobby (`bom1`, `maxDuration: 300`) and Render Blueprint. |
| `.env.example` / `.node-version` | Environment variable template (placeholders only) and pinned local Node.js version (`24.14.0`). |
| `docs/` & `research/` | Design notes, scope, build checklist, and references. |

---

## 5. Local Setup & Running Locally

### Prerequisites

- **Node.js `24.14.0`** (or `24.x`, pinned for local development in `.node-version`)
- **npm** (tested with npm `11.9.0`)

### Install Frontend Dependencies

The backend uses Node.js built-in modules only and requires no `npm install`.

```powershell
npm ci --prefix client
```

### Run in Development Mode

1. **Optional:** Copy `.env.example` to `.env` in the repository root and set `GEMINI_API_KEY` (and `GEMINI_MODEL` to a model enabled on your key) if you want optional `/api/coach` and `/api/read-image` features locally. Never commit `.env` (it is git-ignored). LearnOwl runs fully without any API keys.
2. **Terminal 1 — Start the unified backend** (`127.0.0.1:4317`):
   ```powershell
   node server/server.mjs
   ```
3. **Terminal 2 — Start the Vite dev server** (`http://localhost:5173`, proxies `/api` to `127.0.0.1:4317`):
   ```powershell
   npm run dev --prefix client
   ```

### Run Local Production Preview

Build the Vite bundle and serve both `client/dist/` and `/api/*` from the Node server:

```powershell
npm run build --prefix client
$env:NODE_ENV = 'production'; $env:PORT = '4317'; node server/server.mjs
```

---

## 6. Testing & Verification Commands

Run from the repository root (PowerShell):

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

Run the PS07 synthetic benchmark standalone and print its formatted report (from `client/`):

```powershell
node --import ./tests/ts-resolve.mjs --test tests/ps07-benchmark.test.ts
node --import ./tests/ts-resolve.mjs -e "import { runPS07Benchmark, formatBenchmarkReport } from './src/ps07-benchmark.ts'; console.log(formatBenchmarkReport(runPS07Benchmark()))"
```

---

## 7. Environment Variables

All provider credentials remain strictly server-side (never exposed via `VITE_*` variables or frontend bundles). See [`.env.example`](.env.example).

| Variable | Required? | Default | Purpose |
| --- | --- | --- | --- |
| `PORT` | No (set by host in prod) | `4317` | HTTP listen port in production (overrides `API_PORT`). |
| `API_PORT` | No | `4317` | Local dev backend port (also read by Vite `/api` proxy). |
| `APP_ORIGIN` | Recommended in prod | `http://localhost:5173`, `http://127.0.0.1:5173` (dev) | Comma-separated exact allowed origins (no trailing slashes) for CORS/origin enforcement. |
| `GEMINI_API_KEY` | Optional | *(unset)* | Enables `POST /api/coach` and `POST /api/read-image` (`coach: true, vision: true` in `/api/ready`). |
| `GEMINI_MODEL` | Recommended when `GEMINI_API_KEY` is set | `gemini-3.8-flash` *(fallback only)* | Set explicitly to a Gemini model ID available on your deployed `GEMINI_API_KEY` for structured intent classification and OCR. |
| `GEMINI_TIMEOUT_MS` | Optional | `30000` (max `60000`) | Upstream timeout (ms) for `/api/coach`. |
| `GEMINI_VISION_TIMEOUT_MS` | Optional | `45000` (max `60000`) | Upstream timeout (ms) for `/api/read-image`. |
| `COACH_RATE_LIMIT_MAX` | Optional | `12` | Per-IP requests/min limit for `/api/coach`. |
| `VISION_RATE_LIMIT_MAX` | Optional | `5` | Per-IP requests/min limit for `/api/read-image`. |
| `SARVAM_API_KEY` | Reserved (unused) | *(unset)* | Reserved for future `/api/voice` support; `voice` currently remains `false`. |

---

## 8. Privacy & Session-Memory Behaviour

- **Session-Scoped Learning Memory:** Adaptive experience state (`ExperienceState`) and transfer assessment records (`TransferRecord[]`) are stored strictly **in memory** for the active React session. Refreshing the page or clicking **Reset lesson** clears them completely; they are not persisted to `localStorage` or any cloud database.
- **Optional Browser-Local Preferences:** Optional guest profile (`StudentProfile`: nickname, Class 8, preferred language) is saved only in `localStorage` with one-click removal. Per-topic quick-quiz counters (`owl-progress.ts`) use `sessionStorage`.
- **Explicit Consent for Notebook Images:** Uploading and cropping a notebook image happens locally in the browser. Nothing is transmitted until the student explicitly ticks the unchecked consent checkbox (acknowledging Google Gemini API transmission and confirming personal/school details are cropped out) and clicks **Read image**. Images are never written to disk or logged.
- **Minimal Opt-In Coach Payloads:** Clicking **Ask Gemini Coach** sends only the current student question (≤320 chars) and optional previous topic — never full chat history, student profile, or session records. Inputs containing emails, phone-like digit sequences, URLs, secret/key wording, or prompt-injection phrases are blocked before reaching Gemini.
- **Browser Voice Notice:** Browser speech recognition (`SpeechRecognition`) is handled by the user's browser/OS; students review transcripts before sending.

---

## 9. Deployment & Preview Verification Status

LearnOwl includes deployment configurations for Vercel Hobby (`vercel.json` + `api/index.mjs`) and Render Blueprint (`render.yaml`). See [`server/README.md`](server/README.md) for detailed host setup.

### Verified on Live Vercel Preview (Commit `b6bc01b`, Region `bom1`, Status `READY`)

- **API & Routing:** `GET /api/ready` (`200`, `{"coach":true,"plan":false,"exercise":false,"vision":true,"voice":false}`, `Cache-Control: no-store`), unknown `/api/*` (`404 JSON`), SPA fallback (`/practice` → `200 HTML`), and missing static assets (`/assets/does-not-exist.js` → `404 text/plain`).
- **Origin Enforcement:** Same-origin `GET`/`OPTIONS` return `200`/`204` with matching `Access-Control-Allow-Origin` and `Vary: Origin`; untrusted origins receive `403 {"error":"Origin not allowed"}`.
- **Interactive Browser Flows:** Landing and optimized WebP assets (`0` broken images), English & Hindi/Hinglish tutoring (`2x + 3 = 11`), repeated one-sided mistake escalation into the 4-scene `Balance check` visualization (`2x ≠ 11` → `2x = 8` without leaking `x = 4`), Notebook manual confirmation gate + `simplify` doubt handoff + Session Summary accounting, mobile `390 × 844` visual layout, and `0` app console/network errors.
- **Runtime Parity Note:** Local development is pinned to Node.js `24.14.0` (`.node-version`), while the Vercel Preview project currently runs on **Node.js `26.x`** with zero observed runtime errors.

### Remaining Deployment Caveats (Not Yet Verified / Restricted)

- **Preview Access Restriction:** The Vercel Preview deployment is protected by **Vercel SSO Authentication** and is **not** a publicly accessible demo link unless public access or an unprotected production deployment is configured.
- **Live Gemini Providers Untested:** Live `POST /api/coach` and live handwritten `POST /api/read-image` calls were intentionally not executed during read-only Preview QA. On the Preview project, `GEMINI_API_KEY` is configured while `GEMINI_MODEL` is unset (falling back to `gemini-3.8-flash`) and `APP_ORIGIN` is unset (Preview auto-derives Preview origins; configure `APP_ORIGIN` explicitly for Production).
- **Partial Live Notebook Upload Observation:** Client-side cropping and the unchecked OCR consent toggle are implemented and unit-reviewed, while live browser synthetic-image upload timed out on a local script-approval prompt during Preview QA and remains partially observed live.

---

## 10. Known Limitations

- **No live real-student efficacy study:** All automated evaluation uses deterministic unit tests (`61` backend + `179` frontend = `240` tests) and offline synthetic scenarios.
- **Unverified live handwritten OCR & Gemini model availability:** `/api/read-image` and `/api/coach` have strict validation and mocked-provider tests, but real-world handwritten Class 8 photo accuracy and deployed Gemini model availability still require live validation.
- **In-memory rate limiting:** Server rate limits live per process/warm serverless instance and reset on cold starts or restarts.
- **Browser speech variability:** `SpeechRecognition` is unavailable in some browsers (such as Firefox), and Hindi/Hinglish TTS voice quality depends on OS voices; captions and typed input always remain available.
- **Scope:** Linear equations in one variable (`x`) only; nonlinear equations, systems of equations, and other Class 8 chapters are out of scope.
- **Legacy guided cards retained:** The older `2x + 3 = 11` guided cards (`App.tsx` `lesson-grid`, `owl-memory.ts`, `owl-agent.ts`, `owl-model.json`) remain below `OwlTutor` and are scheduled for future cleanup.

---

## 11. Credits & AI-Tool Disclosure

- **Open-source libraries & runtimes:** React, React DOM, TypeScript, Vite, ESLint, and Node.js.
- **AI-assisted development disclosure:** AI coding assistants were used during architecture review, implementation, refactoring, and automated test authoring; all mathematical verification rules, security validators, and automated tests were reviewed and verified locally against the repository.
- **Disclaimer:** LearnOwl is an independent project and is not affiliated with LearningPanda.
