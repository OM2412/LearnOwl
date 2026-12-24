# LearnOwl — Validation Plan

## 1. What we need to establish

- The maths checker accepts valid supported steps.
- Incorrect steps do not receive positive feedback.
- Unclear input triggers clarification.
- Hints match the student's current difficulty.
- Visuals and narration describe the same operation.
- Independent performance is recorded separately from assisted work.

## 2. Maths checker examples

Starting equation: 2x + 3 = 11.

| Student attempt | Expected result |
|---|---|
| 2x = 8 | Valid |
| x = 4 | Valid; ask for reasoning if needed |
| 2x = 11 | Invalid |
| 2x = 14 | Invalid |
| x = 8 | Invalid |
| 11 = 2x + 3 | Valid equivalent equation |
| Empty input | Ask for input |
| Unreadable expression | Ask for clarification |
| Quadratic equation | Explain supported scope |

Reasoning check:
If a student writes 2x = 8 but says “I added 3 to both sides,”
acknowledge that the equation is correct and ask them to
clarify the operation.

Do not mark the whole response conceptually correct.

## 3. Checker acceptance criteria

Before the demo:
- All reviewed examples pass.
- Generated in-scope cases agree with an independent
  reference calculation using exact arithmetic.
- No incorrect acceptance remains in the checked set.
- Unsupported formats fail clearly without crashing.

Include different valid solution paths.
Record the number and types of cases checked.

Passing a finite test set does not prove universal correctness.

## 4. Tutor behaviour checks

Test these situations:
- Correct step with correct reasoning.
- Correct step with unclear reasoning.
- Incorrect step with an identifiable mistake.
- Ambiguous explanation.
- Repeated difficulty.
- Student asks directly for the answer.
- Student switches between Hindi/Hinglish and English.
- Student enters instructions unrelated to the lesson.

Expected behaviour:
- Use the checker result as the mathematical authority.
- Ask when the cause of a mistake is uncertain.
- Give one useful hint at a time.
- Stay within the supported lesson.
- Do not claim understanding from fluent language alone.

## 5. Visual accuracy

For every animation:
- Object counts match the equation.
- An operation applies to both sides.
- Labels remain readable.
- Captions describe the displayed operation.
- Replay starts from the correct state.
- A new attempt stops outdated animation.

Use reviewed templates rather than arbitrary generated visuals.

## 6. Reliability and usability

Check:
- Slow or failed AI request.
- Failed speech playback.
- Rapid repeated submissions.
- Stop during narration.
- New attempt during animation.
- Mobile layout.
- Keyboard-only interaction.
- Muted audio.

The student must retain access to the question, attempt,
captions and usable controls.

Measure checker time and full tutor-response time separately.
Record typical and slow responses without inventing a target
before measuring the working prototype.

## 7. Small student pilot

Aim for 5–8 students from the target class, if available.

For school students, arrange appropriate parent/guardian
permission and school permission where applicable.
Participation is voluntary.

Session:
1. Give a short unaided baseline question.
2. Let the student practise with LearnOwl.
3. Give a different, comparable unaided question.
4. Ask what helped and what confused them.

Do not collect names or recordings unless needed and agreed.

If only college students test the app, report it as a
usability test, not validation with Class 8 students.

## 8. What to record

- Baseline correctness and working.
- Practice mistakes.
- Hints used.
- Fresh-question correctness and working.
- Whether help was used on the fresh question.
- Technical failures.
- Student comments.

Ask:
- Which explanation helped you?
- Where did you feel confused?
- Was the language understandable?
- Did the avatar help or distract you?

## 9. Interpreting results

A small pilot can reveal usability problems and promising
learning signals.

It cannot establish broad learning effectiveness,
teacher replacement or cost savings.

Report participant count, test conditions, observed results
and limitations.

## 10. Demo readiness

The prototype is ready when:
- The supported learning flow works end to end.
- Reviewed maths checks pass.
- Known serious errors are fixed.
- Failed services have usable fallbacks.
- Assisted and unaided outcomes are clearly separated.
- Claims match the evidence collected.