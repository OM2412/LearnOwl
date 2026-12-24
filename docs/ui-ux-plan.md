# LearnOwl — UI and UX Plan

## 1. Visual direction

Theme:
A calm cosmic learning space.

Landing page:
Deep navy background, subtle stars, a softly lit moon
and a friendly owl mascot.

Lesson screen:
Quiet background, clear equation board and readable controls.

Accent colours:
- Background: #0B1020
- Surface: #151D33
- Primary accent: #67E8F9
- Secondary accent: #C4B5FD
- Main text: #F8FAFC

These are proposed colours.
Check text and control contrast before finalising them.

## 2. Landing page

### Navigation
- LearnOwl wordmark.
- How it works.
- Try a lesson.

Avoid navigation to features that do not exist.

### Hero copy
Heading:
“Stuck on a step? Let’s understand it.”

Supporting text:
“Practise linear equations with Hindi/Hinglish or
English explanations, visual hints and a friendly AI tutor.”

Primary button:
“Try a lesson”

Secondary button:
“See how it works”

Scope label:
“Prototype • Class 8 Maths • Linear equations”

### Hero illustration
A friendly owl sitting on a crescent moon.

Use:
- Layered illustration.
- Gentle floating motion.
- Soft moon glow.
- Sparse decorative stars.

Keep text and buttons outside the illustration.
Provide a static version when reduced motion is enabled.

### How it works
1. Show your attempted step.
2. Explore a hint and visual explanation.
3. Try a fresh question independently.

### Preview
Show a clearly labelled example of the actual lesson screen.

Do not show invented usage numbers, testimonials,
learning gains or school partnerships.

### Footer
- Prototype scope.
- AI explanation notice.
- Brief data-use information.

Do not imply affiliation with LearningPanda.

## 3. Landing-page implementation

Default:
Use a compressed illustration with CSS transforms
for a lightweight 2.5D appearance.

Optional enhancement:
Add an interactive 3D moon and owl only after the
learning flow works and performance has been measured.

Requirements:
- The page works without decorative animation.
- Main content loads before optional effects.
- No autoplay narration.
- No flashing stars or constant camera movement.
- Decorative elements do not capture keyboard focus.

## 4. Lesson screen — desktop

### Header
- LearnOwl.
- Lesson title.
- Language selector.
- End session.

### Main learning area
Largest section of the screen:
- Current question.
- Current valid equation.
- Interactive visual board.

### Tutor panel
Beside the board:
- Small tutor avatar.
- Short explanation and captions.
- Replay and stop controls.

### Attempt area
Below the board:
- “Your next step” input.
- Optional “Explain your thinking” input.
- Submit button.
- Hint button.

Keep the latest submitted attempt visible.

## 5. Lesson screen — mobile

Order:
1. Current question.
2. Visual board.
3. Short tutor message.
4. Attempt input and submit control.
5. Optional explanation and audio controls.

Use a small avatar beside the tutor message.
Avoid a large portrait above the question.

Check that the on-screen keyboard does not hide
the input or submission controls.

## 6. Learning interaction

- Show one main question at a time.
- Use short tutor messages.
- Highlight the operation currently being explained.
- Let students replay the current explanation.
- Keep captions usable without audio.
- Do not communicate correctness through colour alone.
- Do not use stars or celebrations to imply mastery.

## 7. Required interface states

Design these explicitly:
- Ready for an attempt.
- Checking mathematics.
- Preparing a hint.
- Playing an explanation.
- Needs clarification.
- Unsupported input.
- Service unavailable.
- Fresh-question assessment.
- Session summary.

During a delay, show a simple status message.
Never describe a network failure as a student mistake.

## 8. Session summary

Show:
- Questions attempted.
- Valid steps.
- Hints used.
- Fresh-question result.
- Whether assistance was used.
- Unresolved difficulty.

Avoid an invented mastery percentage.

## 9. Accessibility

- Readable text and visible keyboard focus.
- Labels for all inputs and icon buttons.
- Captions for spoken explanations.
- Reduced-motion support.
- Sufficient contrast.
- Text descriptions for important visual changes.
- No essential information available only through animation.

## 10. Build priority

Priority 1:
Functional lesson screen and maths checking.

Priority 2:
Hints, visuals and fresh-question assessment.

Priority 3:
Simple landing page and responsive layout.

Priority 4:
Voice, avatar expressions and cosmetic motion.

Optional:
Full interactive 3D landing-page illustration.