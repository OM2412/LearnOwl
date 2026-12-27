import LandingOwl from "./LandingOwl";
import CloudFlow from "./CloudFlow";
import StudentProfile from "./StudentProfile";
import {preferredLanguage} from "./student-profile";
import OwlTutor from "./OwlTutor";
import EquationLab from "./EquationLab";
import type { TransferRecord } from "./owl-assessment";
import { createExperienceState, type ExperienceState } from "./owl-experience";
import { remember, review, type Session } from "./owl-memory";
import { useEffect, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { cosmicAssets } from "./cosmic-assets";
import { useState } from "react";
import type { FormEvent } from "react";
import "./App.css";

type Language = "hinglish" | "english";
type View = "start" | "subtract" | "group";

const hints = {
  hinglish: [
    "x wale boxes ko akela karna hai. Extra 3 hatane ke liye kya kar sakte ho?",
    "Left se 3 subtract karo, toh right se bhi 3 subtract karna hoga.",
    "Ab 2 equal boxes ki total value 8 hai. Ek box ki value kaise nikaloge?",
  ],
  english: [
    "We want to leave the x boxes on their own. What could remove the extra 3?",
    "Subtract 3 from the left, and subtract 3 from the right too.",
    "Two equal boxes now have a total value of 8. How could you find one box’s value?",
  ],
};

function Balance({ view }: { view: View }) {
  const units = view === "start" ? 11 : 8;

  return (
    <svg
      className="balance"
      viewBox="0 0 720 310"
      role="img"
      aria-labelledby="balance-title balance-desc"
    >
      <title id="balance-title">Equality balance</title>

      <desc id="balance-desc">
        {view === "start"
          ? "Left: two unknown x boxes and three unit blocks. Right: eleven unit blocks."
          : view === "subtract"
            ? "Three units removed from both sides. Two x boxes equal eight units."
            : "Eight units split into two groups of four. Each group corresponds to one x box."}
      </desc>

      <defs>
        <linearGradient id="box" x2="1" y2="1">
          <stop stopColor="#c4b5fd" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>

      <path d="M333 282h54l-27-70z" fill="#94a3b8" />

      <rect
        x="301"
        y="280"
        width="118"
        height="12"
        rx="6"
        fill="#475569"
      />

      <path
        d="M112 220h496"
        stroke="#64748b"
        strokeWidth="12"
        strokeLinecap="round"
      />

      <circle
        cx="360"
        cy="220"
        r="15"
        fill="#cbd5e1"
        stroke="#475569"
        strokeWidth="4"
      />

      <path
        d="M175 192v28m370-28v28"
        stroke="#64748b"
        strokeWidth="6"
      />

      <path
        d="M58 192h234M428 192h234"
        stroke="#a16207"
        strokeWidth="9"
        strokeLinecap="round"
      />

      {[0, 1].map((i) => (
        <g
          key={i}
          className="x-box"
          transform={`translate(${83 + i * 63}, 130)`}
        >
          <rect
            width="51"
            height="55"
            rx="8"
            fill="url(#box)"
            stroke="#6d28d9"
            strokeWidth="2"
          />

          <text
            x="25"
            y="36"
            textAnchor="middle"
            fill="#24104f"
            fontSize="27"
            fontWeight="700"
          >
            x
          </text>
        </g>
      ))}

      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          className={`unit removable ${view !== "start" ? "removed" : ""}`}
          x={213 + i * 24}
          y="162"
          width="19"
          height="22"
          rx="4"
        />
      ))}

      {Array.from({ length: 11 }, (_, i) => (
        <rect
          key={i}
          className={`unit ${i >= units ? "removed" : ""}`}
          x={448 + (i % 6) * 32}
          y={i < 6 ? 131 : 162}
          width="25"
          height="23"
          rx="4"
        />
      ))}

      {view === "group" && (
        <g
          fill="none"
          stroke="#7c3aed"
          strokeWidth="2"
          strokeDasharray="5 4"
        >
          <rect
            x="442"
            y="123"
            width="132"
            height="34"
            rx="8"
          />
          <rect
            x="474"
            y="158"
            width="100"
            height="33"
            rx="8"
          />
        </g>
      )}

      <text
        x="175"
        y="78"
        textAnchor="middle"
        className="pan-label"
      >
        {view === "start" ? "2x + 3" : "2x"}
      </text>

      <text
        x="545"
        y="78"
        textAnchor="middle"
        className="pan-label"
      >
        {units}
      </text>
    </svg>
  );
}

function subscribeToScreen(onChange: () => void) {
  window.addEventListener("hashchange", onChange);

  return () => {
    window.removeEventListener("hashchange", onChange);
  };
}

function getScreenSnapshot() {
  return window.location.hash === "#lesson";
}

function getServerScreen() {
  return false;
}

export default function App() {
  const isClassroom = useSyncExternalStore(
    subscribeToScreen,
    getScreenSnapshot,
    getServerScreen,
  );

  useEffect(() => {
    document.title = isClassroom
      ? "Linear equations | LearnOwl"
      : "LearnOwl | Understand your next step";

    const heading = document.getElementById(
      isClassroom ? "question-heading" : "welcome-title",
    );

    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }

    window.scrollTo({ top: 0, behavior: "instant" });
  }, [isClassroom]);
  const [language, setLanguage] = useState<Language>(preferredLanguage);
  const [attempt, setAttempt] = useState("");
  const [reason, setReason] = useState("");

  const [session, setSession] = useState<Session | null>(null);
  const submitted = session?.attempt;

  const [hintCount, setHintCount] = useState(0);
  const [view, setView] = useState<View>("start");
  const [error, setError] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const [experience, setExperience] = useState<ExperienceState>(createExperienceState);
  const [transfers, setTransfers] = useState<readonly TransferRecord[]>([]);

  const [ownEquation, setOwnEquation] = useState(false);
  const isEnglish = language === "english";
  const checked = session ? review(session.before, session.attempt, language) : null;

  const tutorMessage = checked && !hintCount ? checked.message : hintCount ? hints[language][hintCount - 1]
    : isEnglish
      ? "What would you do first? Write your next equation, and tell me your thinking if you like."
      : "Pehle kya karoge? Apna next step likho. Chaaho toh apni thinking bhi batao.";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!attempt.trim()) {
      setError("Write your next equation before submitting.");
      return;
    }

    setError("");

    setSession(previous => remember(previous, { equation: attempt.trim(), reason: reason.trim() }));
  }

  function reset() { setOwnEquation(false);
    setAttempt("");
    setReason("");
    setSession(null);
    setHintCount(0);
    setView("start");
    setError("");
    setExperience(createExperienceState());
    setTransfers([]);
    setResetKey((k) => k + 1);
  }

  return (
    <div className="app-shell cosmic-shell"
data-screen={isClassroom ? "classroom" : "landing"}
style={{
  "--landing-image": `url("${cosmicAssets.landing}")`,
  "--classroom-image": `url("${cosmicAssets.classroom}")`,
  "--mobile-image": `url("${cosmicAssets.mobile}")`,
  "--fog-image": `url("${cosmicAssets.fog}")`,
} as CSSProperties}>
      <a className="skip-link" href="#lesson">
        Skip to lesson
      </a>

      <div className="cosmic-atmosphere" aria-hidden="true">
<CloudFlow/>
  <div className="cosmic-background" />
  <div className="cosmic-stars" />
  <div className="cosmic-fog cosmic-fog-back" />
  <div className="cosmic-fog cosmic-fog-front" />
</div>
<header className="topbar">
        <a
          className="brand"
          href="#/"
          aria-label="LearnOwl home"
        >
          <img
  src="/learnowl-logo.webp"
  alt=""
  width={48}
  height={48}
  decoding="async"
  style={{ objectFit: "contain", flexShrink: 0 }}
/>{" "}
          LearnOwl
          <span className="beta">LAB</span>
        </a>

        {isClassroom && (
<div className="header-controls">
          <label className="language-label" htmlFor="language">
            Language
          </label>

          <select
            id="language"
            value={language}
            onChange={(event) =>
              setLanguage(event.target.value as Language)
            }
          >
            <option value="hinglish">Hindi / Hinglish</option>
            <option value="english">English</option>
          </select>

          <button className="quiet-button" onClick={reset}>
            Reset lesson
          </button>
        </div>
)}
      <StudentProfile onLanguageChange={setLanguage}/></header>

{!isClassroom && (
<section
  id="learnowl-welcome" className="landing-hero"
  aria-labelledby="welcome-title"
>
  <div className="hero-copy">
    <p
    >
      LEARNOWL / VISUAL MATHS COMPANION
    </p>

    <h1
      id="welcome-title"
    >
      Stuck on a step?
      <br />
      <span>
        Let's understand it.
      </span>
    </h1>

    <p
    >
      Explore equations with visual hints in Hindi,
      Hinglish or English. Start with Class 8 linear
      equations, one step at a time.
    </p>

    <a
      href="#lesson" className="hero-cta"
    >
      Explore the lesson
    </a>

    <p
    >
      Class 8 linear equations · local maths verification · browser voice &amp; captions · optional Gemini help
    </p>
  </div>

  <LandingOwl/>
</section>
)}

      {isClassroom && (
<main id="lesson" className="workspace">
<nav className="owl-modes" aria-label="Practice mode"><button aria-pressed={!ownEquation} onClick={()=>setOwnEquation(false)}>Guided lesson</button><button aria-pressed={ownEquation} onClick={()=>setOwnEquation(true)}>My equation</button></nav>
{ownEquation ? <EquationLab english={isEnglish} experience={experience} onExperienceChange={setExperience} transfers={transfers} onTransfersChange={setTransfers}/> : <>
        <section className="intro">
          <div>
            <p className="eyebrow">
              CLASS 8 · MATHS · GUIDED PRACTICE
            </p>

            <h1>Make both sides make sense.</h1>

            <p className="intro-copy">
              Explore one step at a time. Understand the change,
              then try it yourself.
            </p>
          </div>

          <span className="scope-pill">
            <span aria-hidden="true">✦</span> Linear equations
          </span>
        </section>

        <div className="prototype-notice" role="note">
          <strong>Guided workspace</strong>
          <span>
            Deterministic step checking, adaptive visual hints, unseen transfer checks, and session summaries run locally in this session.
          </span>
        </div>

        <OwlTutor key={resetKey} english={isEnglish} equation={checked?.memory.stage === "done" ? "x = 4" : checked?.memory.stage === "divide" ? "2x = 8" : "2x + 3 = 11"} feedback={checked?.message} experience={experience} onExperienceChange={setExperience} transfers={transfers} onTransfersChange={setTransfers} />
      <div className="lesson-grid">
          <section
            className="board-card"
            aria-labelledby="question-heading"
          >
            <div className="card-top">
              <span className="eyebrow">YOUR QUESTION</span>
              <span className="topic-tag">
                Equal on both sides
              </span>
            </div>

            <h2 id="question-heading" className="equation">
              2x + 3 = 11
            </h2>

            <p className="board-subtitle">
              Each purple box has the same unknown value.
              Each blue block is one unit.
            </p>

            <div className="board-surface" key={resetKey}>
              <Balance view={view} />
            </div>

            <div className="visual-caption" aria-live="polite">
              {view === "start"
                ? "Two unknown boxes + three units balance eleven units."
                : view === "subtract"
                  ? "Remove three units from each side: 2x = 8."
                  : "Next, divide both sides by two. One box corresponds to four units."}
            </div>

            <div className="board-footer">
              <span>
                <i className="legend-box" /> Unknown value
              </span>

              <span>
                <i className="legend-unit" /> One unit
              </span>

              <button
                className="text-button"
                onClick={() => setView("start")}
              >
                Restore starting board
              </button>
            </div>
          </section>

          <aside
            className="tutor-card"
            aria-labelledby="tutor-heading"
          >
            <div className="tutor-top">
              <span className="eyebrow">
                YOUR LEARNING COMPANION
              </span>
              <span className="status-dot" aria-hidden="true" />
            </div>

            <div className="avatar-orbit">
              <div
                className="owl-face"
                role="img"
                aria-label="LearnOwl mascot illustration"
              >
                <span className="owl-eye" />
                <span className="owl-eye" />
                <span className="owl-beak" />
              </div>

              <span className="orbit-star" aria-hidden="true">
                ✦
              </span>
            </div>

            <h2 id="tutor-heading">
              A little hint. A clearer step.
            </h2>

            <p className="avatar-note">
              Guided practice companion · animated tutor Om is active above
            </p>

            <div className="tutor-message" aria-live="polite">
              {tutorMessage}
            </div>

            <div className="hint-progress">
              <span>Reviewed hints</span>
              <strong>{hintCount} / 3 used</strong>
            </div>

            <button
              className="hint-button"
              disabled={hintCount === 3}
              onClick={() =>
                setHintCount((count) => Math.min(3, count + 1))
              }
            >
              {hintCount === 3
                ? "All hints explored"
                : hintCount
                  ? "Show next hint"
                  : "Get a hint"}

              <span aria-hidden="true">↗</span>
            </button>

            {hintCount >= 2 && (
              <button
                className="secondary-button"
                onClick={() => setView("subtract")}
              >
                Show subtracting 3
              </button>
            )}

            <p className="voice-note">
              Browser voice &amp; captions available in the tutor board above
            </p>
          </aside>

          <section
            className="attempt-card"
            aria-labelledby="attempt-heading"
          >
            <div className="attempt-heading">
              <div>
                <p className="eyebrow">YOUR TURN</p>
                <h2 id="attempt-heading">What happens next?</h2>
              </div>

              <span className="practice-pill">
                Practice · hints allowed
              </span>
            </div>

            <form onSubmit={submit} noValidate>
              <label htmlFor="attempt">Your next equation</label>

              <input
                id="attempt"
                value={attempt}
                onChange={(event) => {
                  setAttempt(event.target.value);
                  setError("");
                }}
                maxLength={160}
                placeholder="e.g. write your next equation"
                aria-invalid={!!error}
                aria-describedby={
                  error ? "attempt-error" : "input-help"
                }
                autoComplete="off"
                spellCheck={false}
              />

              <p id="input-help" className="field-help">
                Use x, numbers and an equals sign.
                Enter one equation at a time.
              </p>

              {error && (
                <p
                  id="attempt-error"
                  className="error"
                  role="alert"
                >
                  {error}
                </p>
              )}

              <label htmlFor="reason">
                Explain your thinking{" "}
                <span className="optional">(optional)</span>
              </label>

              <textarea
                id="reason"
                value={reason}
                onChange={(event) =>
                  setReason(event.target.value)
                }
                maxLength={600}
                placeholder={
                  isEnglish
                    ? "What operation did you choose, and why?"
                    : "Kaunsa operation kiya, aur kyun?"
                }
                rows={2}
              />

              <div className="submit-row">
                <span>
                  Write in Hindi, Hinglish or English.
                </span>

                <button
                  className="primary-button"
                  type="submit"
                >
                  Check step
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </form>

            {submitted && (
              <div className="attempt-receipt" role="status">
                <strong>
                  Your step:
                  {" "}{submitted.equation}
                </strong>

                {submitted.reason && (
                  <p>{submitted.reason}</p>
                )}

                <p><strong>{checked?.title}</strong></p>
                <p>{checked?.message}</p>
                {checked && <small>{isEnglish ? "Attempt" : "Koshish"} {checked.memory.tries} · {isEnglish ? "Verified steps" : "Sahi steps"} {checked.memory.stage === "done" ? 2 : checked.memory.stage === "divide" ? 1 : 0}/2</small>}
              </div>
            )}
          </section>

          <aside className="session-card">
            <p className="eyebrow">THIS SESSION</p>
            <h2>Understanding before speed.</h2>

            <ul>
              <li>Try a mathematical step.</li>
              <li>Explore a visual hint if needed.</li>
              <li>
                Try a fresh unseen equation independently in the Practice tab.
              </li>
            </ul>

            <p>No timer. No pressure to sound perfect.</p>
          </aside>
        </div>

        <footer className="workspace-footer">
          <span>LearnOwl · Ask. Explore. Understand.</span>
          <span>Session-only learning memory · resets on refresh or Reset lesson</span>
        </footer>
      </>}
</main>
)}
    </div>
  );
}
