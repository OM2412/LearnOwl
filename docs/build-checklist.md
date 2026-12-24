# LearnOwl — Build Checklist

## Before implementation

- [ ] Team registration complete.
- [ ] At least two members have accepted their invitations.
- [ ] Scope and lesson content reviewed.
- [ ] Landing-page and classroom mockups saved.
- [ ] Gemini API access and available quota checked.
- [ ] Team responsibilities assigned.
- [ ] Application coding starts within the official build window.

## Stage 1 — Project setup

Tasks:
- Create the GitHub repository.
- Scaffold React, TypeScript and Vite.
- Create the Node.js backend.
- Configure environment variables.
- Ignore secrets and generated files in Git.
- Document local startup commands.

Complete when:
Frontend and backend run locally.
No API key is exposed in browser code or Git.

Suggested commit:
chore: initialise frontend and backend

## Stage 2 — Typed learning interface

Tasks:
- Display the practice equation.
- Add next-step and optional explanation inputs.
- Add submit and hint controls.
- Display the latest attempt.
- Add loading and error states.
- Check mobile layout.

Complete when:
A student can submit an attempt and receive a clearly
labelled temporary response without losing their input.

Suggested commit:
feat: add typed lesson interface

## Stage 3 — Maths checker

Tasks:
- Define supported input syntax.
- Parse equations.
- Validate supported transformations.
- Return structured checker results.
- Test valid, invalid, unclear and unsupported inputs.

Complete when:
Reviewed cases pass and unsupported inputs fail clearly.
The interface uses actual checker results.

Suggested commit:
feat: validate supported equation steps

## Stage 4 — Reviewed hints and visuals

Tasks:
- Add progressive lesson hints.
- Build the balance visual.
- Animate subtraction from both sides.
- Animate division into equal groups.
- Add replay, stop and reduced-motion behaviour.

Complete when:
Counts, labels and operations match the mathematics.
Old animations cannot overwrite the current board.

Suggested commit:
feat: add guided hints and balance visuals

## Stage 5 — AI agent

Tasks:
- Connect the model through the backend.
- Provide checker results and reviewed lesson context.
- Restrict teaching actions.
- Validate response structure and visual parameters.
- Add reviewed fallback hints.
- Ignore outdated responses.

Complete when:
The agent selects a useful next teaching action.
It cannot override the maths checker or run arbitrary code.

Suggested commit:
feat: integrate guarded tutor agent

## Stage 6 — Independent assessment

Tasks:
- Add fresh questions.
- Track hint usage.
- Distinguish assisted and unaided attempts.
- Create an evidence-based session summary.

Complete when:
The summary reflects actual session events.

Suggested commit:
feat: add transfer questions and session summary

## Stage 7 — Voice and presentation

Tasks:
- Add speech playback with captions.
- Add the tutor avatar.
- Synchronise explanation and visual events.
- Add the cosmic landing page.
- Keep text usable when speech fails.

Complete when:
Core learning works with audio muted.
Voice and visual callbacks stop when the explanation changes.

Suggested commits:
feat: add narrated tutor explanations
feat: add cosmic landing page

## Stage 8 — Validation and submission

Tasks:
- Run the validation plan.
- Fix blocking issues.
- Test the deployed application.
- Document limitations and setup.
- Credit reused libraries and assets.
- Declare AI coding tools in README.
- Record a 2–3 minute demonstration.
- Verify public repository and demo links.
- Submit before the deadline.

Complete when:
A reviewer can open the app, reproduce the supported
learning flow and understand what was actually tested.

## Commit practice

- Commit after a coherent working change.
- Use messages that describe the actual change.
- Preserve genuine development history.
- Keep secrets, recordings and personal student data out of Git.
- Do not split completed work into artificial daily commits.