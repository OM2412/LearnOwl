# LearnOwl — System Architecture

## 1. Overall structure

Student interface → Backend → Maths checker and AI tutor
                          → Validated teaching response
                          → Visual board, captions and voice

The backend checks the response before the interface displays it.

## 2. Proposed technology

| Part | Proposed tool | Purpose |
|---|---|---|
| Frontend | React + TypeScript + Vite | Student interface |
| Visual board | SVG + CSS animations | Interactive balance and equation objects |
| Backend | Node.js + TypeScript | Session handling and orchestration |
| Input validation | Zod | Validate requests and AI response structure |
| Maths checker | Compute Engine + restricted operation rules | Verify supported equation steps |
| Tutor reasoning | Gemini API | Interpret explanations and choose teaching actions |
| Speech | Separate speech adapter | Add voice after the typed flow works |
| Storage | In-memory sessions initially | Keep prototype setup small |

Keep API keys on the backend.
A Gemini subscription does not establish API access or quota;
verify these separately before implementation.

## 3. Student interface

Contains:
- Language selector.
- Current question.
- Attempt input and optional explanation.
- Visual learning board.
- Tutor avatar.
- Captions.
- Replay and stop controls.
- End-of-session summary.

Start with typed input.
Add microphone input after the core flow is reliable.

## 4. Maths checker

Accept only the supported equation format initially.

Responsibilities:
- Parse the student's equation.
- Reject unsupported or ambiguous input.
- Check whether the attempted step preserves the solution.
- Check the stated operation when one is provided.
- Return a structured result.

Possible results:
- VALID_STEP
- INVALID_STEP
- NEEDS_CLARIFICATION
- UNSUPPORTED_INPUT

Matching solutions alone does not prove that the student's
stated reasoning is correct.

The AI must not override the maths checker's result.

## 5. AI tutor

Receives:
- Original question.
- Current equation.
- Student attempt and explanation.
- Maths checker result.
- Recent attempts and hints used.
- Reviewed lesson content.

Chooses one permitted teaching action:
- ASK_CLARIFICATION
- ASK_REASONING
- GIVE_HINT
- SHOW_VISUAL
- ACKNOWLEDGE_STEP
- OFFER_TRANSFER_QUESTION

Misconception labels are hypotheses until there is enough
evidence. Ask a short question when the cause is uncertain.

## 6. Visual system

Use reviewed animation templates:
- Show the starting balance.
- Remove equal quantities from both sides.
- Split both sides into equal groups.
- Substitute a proposed answer to check equality.

Each template accepts validated numbers and operation IDs.

The AI selects a template and its parameters.
It does not generate executable JavaScript or arbitrary SVG.

## 7. Avatar and speech

First version:
- Static avatar.
- Visible captions.
- Optional speaking indicator.

Later:
- Voice playback.
- Simple expressions.
- Lip-sync only if time and compatibility allow.

Treat a generated portrait as an image, not a rigged 3D model.

## 8. Session state

Track:
- Session ID.
- Preferred language.
- Question ID.
- Current valid equation.
- Attempts and checker results.
- Hints used.
- Current explanation version.
- Assisted or unassisted transfer result.

Session phases:
PRACTICE → TRANSFER → SUMMARY

Give a different transfer question if help was used.

## 9. Response contract

Every teaching response contains:
- Action.
- Short explanation.
- Optional follow-up question.
- Optional visual template and parameters.
- Checker result.
- Explanation version.

Validate the structure and mathematical parameters before display.
A valid JSON structure alone does not establish factual accuracy.

## 10. Reliability

- New attempts cancel older pending responses.
- Ignore audio and animation callbacks from old explanation versions.
- Use reviewed fallback hints if the AI request fails.
- Keep captions available if speech fails.
- Preserve the student's attempt when an error occurs.
- Never label a timeout as a wrong answer.

## 11. Student data

For the prototype:
- Do not require names, school details or accounts.
- Keep sessions temporary.
- Do not retain raw microphone recordings by default.
- Explain what is sent to external AI or speech services.
- Use synthetic examples for public demos.

## 12. Build order

1. Typed question and attempt interface.
2. Deterministic maths checking.
3. Reviewed hints and visual templates.
4. AI teaching-action selection.
5. Fresh-question evaluation and summary.
6. Voice and avatar polish.