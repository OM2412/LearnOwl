import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { coach, review, reviewWithExperience } from '../src/owl-core.ts'
import {
  SUPPORTED_RENDER_STRATEGIES,
  createExperienceState,
  hasEquationReveal,
  retrieveLesson,
  summarizeExperience,
} from '../src/owl-experience.ts'

describe('Milestone 3 integration: real balance_unbalanced visual, fallback attribution & cross-equation adaptation', () => {
  it('passes acceptance test: repeated 2x = 11 renders real unbalanced scene, transfers to 3x + 2 = 17, and isolates arithmetic slips', () => {
    let session = createExperienceState()

    // 1. First one-sided error on 2x + 3 = 11 -> guiding question (no unbalanced scene yet)
    const s1 = reviewWithExperience(
      '2x = 11',
      { equation: '2x + 3 = 11', english: true },
      session,
      undefined,
      { attemptId: 'att-1', ts: 10 },
    )
    session = s1.experience
    assert.equal(s1.decision.selectedStrategy, 'guide_question')
    assert.equal(s1.decision.renderedStrategy, 'guide_question')
    assert.equal(s1.decision.usedRenderFallback, false)
    assert.equal(s1.episode.strategyShown, 'guide_question')
    assert.equal(s1.visualScenes, null)
    assert.equal(s1.rationale, null)

    // 2. Repeated one-sided error on 2x + 3 = 11 -> displays real 4-scene balance_unbalanced visual!
    const s2 = reviewWithExperience(
      '2x = 11',
      { equation: '2x + 3 = 11', english: true },
      session,
      undefined,
      { attemptId: 'att-2', ts: 20 },
    )
    session = s2.experience
    assert.equal(s2.outcomeEvent?.outcome, 'repeated_same')
    assert.equal(s2.outcomeEvent?.strategyId, 'guide_question')
    assert.equal(s2.decision.selectedStrategy, 'balance_unbalanced')
    assert.equal(s2.decision.renderedStrategy, 'balance_unbalanced')
    assert.equal(s2.decision.usedRenderFallback, false)
    assert.equal(s2.episode.policyStrategy, 'balance_unbalanced')
    assert.equal(s2.episode.strategyShown, 'balance_unbalanced')
    assert.equal(s2.reply.visual, true)
    assert.equal(s2.visualScenes?.length, 4)
    assert.equal(s2.visualScenes?.[2].highlightSide, 'right')
    assert.equal(s2.visualScenes?.[3].line, '2x = 8')
    assert.ok(s2.rationale && /visually/i.test(s2.rationale))
    assert.equal(/provisional|reliable|confidence|episode|one_sided_op/i.test(s2.rationale ?? ''), false)

    // 3. Student corrects 2x = 8 -> outcome attributed strictly to balance_unbalanced and old scene cleared
    const s3 = reviewWithExperience(
      'subtract 3 from both sides, 2x = 8',
      { equation: '2x + 3 = 11', english: true },
      session,
      undefined,
      { attemptId: 'att-3', ts: 30 },
    )
    session = s3.experience
    assert.equal(s3.advance, '2x = 8')
    assert.equal(s3.visualScenes, null)
    assert.equal(s3.outcomeEvent?.outcome, 'resolved')
    assert.equal(s3.outcomeEvent?.strategyId, 'balance_unbalanced')
    assert.ok(s3.rationale && /worked through that part/i.test(s3.rationale))

    const lesson = retrieveLesson(session, 'one_sided_op', 'ax_plus_b_eq_c')
    assert.equal(lesson?.strategyStats.balance_unbalanced.resolved, 1)
    assert.equal(lesson?.strategyStats.guide_question.reliability, 'ineffective')

    // 4. Different equation in same session (3x + 2 = 17 -> 3x = 17)
    //    retrieves learned lesson and renders real balance_unbalanced scene for 3x + 2 = 17!
    const s4 = reviewWithExperience(
      '3x = 17',
      { equation: '3x + 2 = 17', english: true },
      session,
      undefined,
      { attemptId: 'att-4', ts: 40 },
    )
    session = s4.experience
    assert.equal(s4.decision.selectedStrategy, 'balance_unbalanced')
    assert.equal(s4.decision.renderedStrategy, 'balance_unbalanced')
    assert.equal(s4.decision.usedRenderFallback, false)
    assert.equal(s4.decision.adaptedFromExperience, true)
    assert.equal(s4.visualScenes?.length, 4)
    assert.equal(s4.visualScenes?.[3].line, '3x = 15')

    // 5. Unrelated error class (arithmetic_slip) remains strictly isolated and never shows unbalanced visual
    const s5 = reviewWithExperience(
      'subtract 4 from both sides, 5x = 24',
      { equation: '5x + 4 = 29', english: true },
      session,
      undefined,
      { attemptId: 'att-5', ts: 50 },
    )
    assert.equal(s5.decision.errorClass, 'arithmetic_slip')
    assert.equal(s5.decision.renderedStrategy, 'guide_question')
    assert.equal(s5.decision.retrievalScope, 'none')
    assert.equal(s5.visualScenes, null)
  })

  it('truthfully falls back to balance_analogy when balance_unbalanced cannot render an unsupported fraction equation', () => {
    let session = createExperienceState()
    const eq = '(x + 2)/3 = 5'
    // Two repeated one-sided errors on a fraction equation
    const f1 = reviewWithExperience(
      'x + 2 = 5',
      { equation: eq, english: true },
      session,
      undefined,
      { attemptId: 'frac-1', ts: 1 },
    )
    session = f1.experience
    assert.equal(f1.decision.errorClass, 'one_sided_op')
    assert.equal(f1.decision.renderedStrategy, 'guide_question')

    const f2 = reviewWithExperience(
      'x + 2 = 5',
      { equation: eq, english: true },
      session,
      undefined,
      { attemptId: 'frac-2', ts: 2 },
    )
    // Policy selects balance_unbalanced, but visual planner returns null for fractions -> truthful fallback!
    assert.equal(f2.decision.selectedStrategy, 'balance_unbalanced')
    assert.equal(f2.decision.renderedStrategy, 'balance_analogy')
    assert.equal(f2.decision.usedRenderFallback, true)
    assert.equal(f2.episode.strategyShown, 'balance_analogy')
    assert.equal(f2.visualScenes, null)
    assert.equal(f2.reply.visual, false)
  })

  it('guarantees one submission produces one episode even under StrictMode / retry replays', () => {
    const start = createExperienceState()
    const first = reviewWithExperience(
      '2x = 11',
      { equation: '2x + 3 = 11', english: true },
      start,
      undefined,
      { attemptId: 'same-submit-1', ts: 100 },
    )
    const replay = reviewWithExperience(
      '2x = 11',
      { equation: '2x + 3 = 11', english: true },
      first.experience,
      undefined,
      { attemptId: 'same-submit-1', ts: 101 },
    )

    assert.equal(first.duplicate, false)
    assert.equal(replay.duplicate, true)
    assert.equal(replay.experience.episodes.length, 1)
    assert.equal(replay.experience.outcomes.length, 0)
    assert.equal(replay.episode.id, first.episode.id)
    assert.strictEqual(replay.experience, first.experience)
  })

  it('starts a clean session on explicit reset while retaining history across remount-style shared state', () => {
    let sharedOwnerState = createExperienceState()

    // Mount 1 (Guided lesson): 2x = 11 twice
    sharedOwnerState = reviewWithExperience(
      '2x = 11',
      { equation: '2x + 3 = 11', english: true },
      sharedOwnerState,
      undefined,
      { attemptId: 'm1-1', ts: 1 },
    ).experience
    sharedOwnerState = reviewWithExperience(
      '2x = 11',
      { equation: '2x + 3 = 11', english: true },
      sharedOwnerState,
      undefined,
      { attemptId: 'm1-2', ts: 2 },
    ).experience
    sharedOwnerState = reviewWithExperience(
      'subtract 3 from both sides, 2x = 8',
      { equation: '2x + 3 = 11', english: true },
      sharedOwnerState,
      undefined,
      { attemptId: 'm1-3', ts: 3 },
    ).experience

    // Simulate OwlTutor remount receiving the same App-owned ExperienceState: history intact!
    const afterRemount = reviewWithExperience(
      '3x = 17',
      { equation: '3x + 2 = 17', english: true },
      sharedOwnerState,
      undefined,
      { attemptId: 'm2-1', ts: 4 },
    )
    assert.equal(afterRemount.decision.adaptedFromExperience, true)
    assert.equal(afterRemount.experience.episodes.length, 4)

    // Explicit Reset lesson clears session ExperienceState cleanly
    const fresh = createExperienceState()
    const afterReset = reviewWithExperience(
      '3x = 17',
      { equation: '3x + 2 = 17', english: true },
      fresh,
      undefined,
      { attemptId: 'fresh-1', ts: 5 },
    )
    assert.equal(afterReset.decision.adaptedFromExperience, false)
    assert.equal(afterReset.decision.renderedStrategy, 'guide_question')
    assert.equal(afterReset.experience.episodes.length, 1)
  })
})

describe('Milestone 2A integration: progressive solution help & leak prevention', () => {
  it('blocks premature solution leaks across direct, chosen, and again-after-hint routes, then supports explicit assisted reveal', () => {
    let state = createExperienceState()
    const eq = '2x + 3 = 11'

    // 1. Direct "give me the answer" -> guiding hint first (stage 1), does NOT leak x = 4!
    const h1 = reviewWithExperience(
      'give me the answer',
      { equation: eq, english: true },
      state,
      undefined,
      { attemptId: 'sol-1', ts: 10 },
    )
    state = h1.experience
    assert.equal(h1.revealedSolution, false)
    assert.equal(h1.canRevealSolution, true)
    assert.equal(h1.hintStage, 1)
    assert.equal(h1.assisted, true)
    assert.equal(h1.reply.topic, 'next')
    assert.equal(h1.reply.rows.some((r) => r.math.includes('x = 4')), false)
    assert.equal(hasEquationReveal(state, eq), false)

    // 2. Accidental leak route: "again" after previous='next' -> stronger hint (stage 2), STILL does NOT leak x = 4!
    const h2 = reviewWithExperience(
      'again',
      { equation: eq, english: true, previous: 'next' },
      state,
      undefined,
      { attemptId: 'sol-2', ts: 20 },
    )
    state = h2.experience
    assert.equal(h2.revealedSolution, false)
    assert.equal(h2.canRevealSolution, true)
    assert.equal(h2.hintStage, 2)
    assert.equal(h2.reply.rows.some((r) => r.math.includes('x = 4')), false)

    // 3. Chosen topic 'solution' without allowReveal -> stays gated at stronger hint (no leak)
    const h3 = reviewWithExperience(
      'Show all steps',
      { equation: eq, english: true },
      state,
      'solution',
      { attemptId: 'sol-3', ts: 30 },
    )
    state = h3.experience
    assert.equal(h3.revealedSolution, false)
    assert.equal(h3.reply.rows.some((r) => r.math.includes('x = 4')), false)

    // 4. Explicit reveal (allowReveal: true) -> shows verified worked steps and records as assisted!
    const rev = reviewWithExperience(
      'Show all steps',
      { equation: eq, english: true },
      state,
      'solution',
      { allowReveal: true, attemptId: 'sol-rev', ts: 40 },
    )
    state = rev.experience
    assert.equal(rev.revealedSolution, true)
    assert.equal(rev.assisted, true)
    assert.equal(rev.reply.topic, 'solution')
    assert.equal(rev.reply.quiz, false)
    assert.equal(rev.reply.rows.some((r) => r.math === 'x = 4'), true)
    assert.equal(hasEquationReveal(state, eq), true)

    // Idempotent reveal replay does not duplicate
    const revReplay = reviewWithExperience(
      'Show all steps',
      { equation: eq, english: true },
      state,
      'solution',
      { allowReveal: true, attemptId: 'sol-rev', ts: 41 },
    )
    assert.equal(revReplay.duplicate, true)
    assert.strictEqual(revReplay.experience, state)

    // 5. Subsequent solve on same revealed equation is NOT counted as independent verified step!
    const afterRev = reviewWithExperience(
      'subtract 3 from both sides, 2x = 8',
      { equation: eq, english: true },
      state,
      undefined,
      { attemptId: 'sol-after', ts: 50 },
    )
    assert.equal(afterRev.assisted, true)
    assert.equal(afterRev.reply.quiz, false)
    const summary = summarizeExperience(afterRev.experience)
    assert.equal(summary.verifiedSteps, 0)
    assert.ok(summary.assistedSteps >= 1)
  })

  it('produces age-appropriate Hinglish rationales and preserves backward-compatible review() and coach()', () => {
    let state = createExperienceState()
    const r1 = reviewWithExperience(
      '2x = 11',
      { equation: '2x + 3 = 11', english: false },
      state,
      undefined,
      { attemptId: 'hi-1', ts: 1 },
    )
    state = r1.experience
    const r2 = reviewWithExperience(
      '2x = 11',
      { equation: '2x + 3 = 11', english: false },
      state,
      undefined,
      { attemptId: 'hi-2', ts: 2 },
    )
    assert.ok(r2.rationale && /visual tareeke/i.test(r2.rationale))
    assert.match(r2.reply.text, /tarazu/i)
    assert.equal(SUPPORTED_RENDER_STRATEGIES.includes('balance_unbalanced'), true)
    assert.equal(r2.visualScenes?.length, 4)

    // Backward compatibility of existing review() and coach()
    const legacyStep = review('subtract 3 from both sides, 2x = 8', {
      equation: '2x + 3 = 11',
      english: true,
    })
    assert.equal(legacyStep.advance, '2x = 8')
    const coachReply = coach(
      { topic: 'balance', style: 'concept' },
      { equation: '2x + 3 = 11', english: true },
    )
    assert.equal(coachReply?.topic, 'balance')
  })
})
