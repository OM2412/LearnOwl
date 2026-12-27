import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { coach, review, reviewNotebookDoubt, reviewWithExperience } from '../src/owl-core.ts'
import {
  SUPPORTED_RENDER_STRATEGIES,
  createExperienceState,
  deriveMisconceptions,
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

describe('Phase D-Fix: Notebook doubt handoff integrated with ExperienceState', () => {
  it('records experience episode on unknown-operation Notebook handoff, escalates to visual on repeat, and attributes outcome to strategyShown', () => {
    let session = createExperienceState()

    // 1. First one-sided mistake handed off from Notebook with operation='unknown'
    //    (Notebook builds claim='check 2x = 11', submitted='2x = 11').
    const nb1 = reviewNotebookDoubt(
      {
        base: '2x + 3 = 11',
        claim: 'check 2x = 11',
        submitted: '2x = 11',
        operation: 'unknown',
        amount: '',
        english: true,
      },
      session,
      { attemptId: 'nb-1', ts: 10 },
    )
    session = nb1.experience
    assert.equal(nb1.attemptInput, '2x = 11')
    assert.equal(nb1.usedNotebookFeedback, false)
    assert.equal(nb1.duplicate, false)
    assert.equal(nb1.episode.errorClass, 'one_sided_op')
    assert.equal(nb1.episode.strategyShown, 'guide_question')
    assert.equal(nb1.visualScenes, null)
    assert.equal(session.episodes.length, 1)

    // 2. Repeated same one-sided error handed off from Notebook -> escalates to real 4-scene balance_unbalanced!
    const nb2 = reviewNotebookDoubt(
      {
        base: '2x + 3 = 11',
        claim: 'check 2x = 11',
        submitted: '2x = 11',
        operation: 'unknown',
        amount: '',
        english: true,
      },
      session,
      { attemptId: 'nb-2', ts: 20 },
    )
    session = nb2.experience
    assert.equal(nb2.decision.renderedStrategy, 'balance_unbalanced')
    assert.equal(nb2.episode.strategyShown, 'balance_unbalanced')
    assert.equal(nb2.reply.visual, true)
    assert.equal(nb2.visualScenes?.length, 4)
    assert.equal(nb2.outcomeEvent?.outcome, 'repeated_same')
    assert.equal(nb2.outcomeEvent?.strategyId, 'guide_question')
    assert.ok(nb2.rationale && /visually/i.test(nb2.rationale))

    // 3. Subsequent correct step in chat attributes resolution strictly to balance_unbalanced.
    const fix = reviewWithExperience(
      'subtract 3 from both sides, 2x = 8',
      { equation: '2x + 3 = 11', english: true },
      session,
      undefined,
      { attemptId: 'chat-fix-1', ts: 30 },
    )
    assert.equal(fix.advance, '2x = 8')
    assert.equal(fix.outcomeEvent?.outcome, 'resolved')
    assert.equal(fix.outcomeEvent?.strategyId, 'balance_unbalanced')
  })

  it('preserves existing Notebook feedback, attributes non-visually, and never counts assisted feedback as independent success', () => {
    let session = createExperienceState()

    // Known operation with arithmetic slip: notebookFeedback returns worked comparison (2x = 8).
    const nb = reviewNotebookDoubt(
      {
        base: '2x + 3 = 11',
        claim: 'subtract 3 from both sides, 2x = 9',
        submitted: '2x = 9',
        operation: 'subtract',
        amount: '3',
        english: true,
      },
      session,
      { attemptId: 'nb-arith-1', ts: 10 },
    )
    session = nb.experience
    assert.equal(nb.usedNotebookFeedback, true)
    assert.equal(nb.attemptInput, 'subtract 3 from both sides, 2x = 9')
    assert.equal(nb.assisted, true)
    assert.equal(nb.reply.quiz, false)
    assert.equal(nb.reply.visual, false)
    assert.equal(nb.visualScenes, null)
    assert.match(nb.reply.text, /corrected equation below/i)
    assert.equal(nb.reply.rows.some((r) => r.math === '2x = 8'), true)
    assert.equal(nb.episode.errorClass, 'arithmetic_slip')
    assert.equal(nb.episode.assisted, true)
    assert.equal(nb.episode.strategyShown, 'worked_micro_step')

    // Subsequent resolution attributes strictly to the non-visual strategy actually shown.
    const fix = reviewWithExperience(
      'subtract 3 from both sides, 2x = 8',
      { equation: '2x + 3 = 11', english: true },
      session,
      undefined,
      { attemptId: 'nb-arith-fix', ts: 20 },
    )
    assert.equal(fix.outcomeEvent?.outcome, 'resolved')
    assert.equal(fix.outcomeEvent?.strategyId, 'worked_micro_step')
  })

  it('prevents duplicate experience episodes when the same Notebook attemptId is replayed', () => {
    const start = createExperienceState()
    const first = reviewNotebookDoubt(
      {
        base: '2x + 3 = 11',
        claim: 'check 2x = 11',
        submitted: '2x = 11',
        operation: 'unknown',
        amount: '',
        english: true,
      },
      start,
      { attemptId: 'nb-dup-1', ts: 100 },
    )
    const replay = reviewNotebookDoubt(
      {
        base: '2x + 3 = 11',
        claim: 'check 2x = 11',
        submitted: '2x = 11',
        operation: 'unknown',
        amount: '',
        english: true,
      },
      first.experience,
      { attemptId: 'nb-dup-1', ts: 101 },
    )

    assert.equal(first.duplicate, false)
    assert.equal(replay.duplicate, true)
    assert.equal(replay.experience.episodes.length, 1)
    assert.equal(replay.experience.outcomes.length, 0)
    assert.strictEqual(replay.experience, first.experience)
    assert.equal(replay.episode.id, first.episode.id)
  })

  it('handles starting-line handoff (Line 1, base === submitted, operation=unknown) as guidance without false unchanged misconception', () => {
    const start = createExperienceState()
    const res = reviewNotebookDoubt(
      {
        base: '2x + 3 = 11',
        claim: 'check 2x + 3 = 11',
        submitted: '2x + 3 = 11',
        operation: 'unknown',
        amount: '',
        english: true,
      },
      start,
      { attemptId: 'nb-line1-1', ts: 10 },
    )

    assert.equal(res.attemptInput, '2x + 3 = 11')
    assert.equal(res.usedNotebookFeedback, false)
    assert.equal(res.reply.topic, 'next')
    assert.equal(res.reply.quiz, false)
    assert.equal(res.advance, undefined)
    assert.equal(res.assisted, true)
    assert.equal(res.visualScenes, null)
    assert.notEqual(res.episode.errorClass, 'unchanged')
    assert.notEqual(res.episode.verdict, 'incorrect')
    assert.equal(res.episode.attempt.includes('='), false)
    assert.equal(res.outcomeEvent, null)
    assert.equal(res.experience.outcomes.length, 0)
    assert.deepEqual(deriveMisconceptions(res.experience), {})
    assert.equal(summarizeExperience(res.experience).verifiedSteps, 0)

    // Subsequent Step 2+ genuine mistake still classifies and escalates normally.
    const step2 = reviewNotebookDoubt(
      {
        base: '2x + 3 = 11',
        claim: 'check 2x = 11',
        submitted: '2x = 11',
        operation: 'unknown',
        amount: '',
        english: true,
      },
      res.experience,
      { attemptId: 'nb-line2-1', ts: 20 },
    )
    assert.equal(step2.episode.errorClass, 'one_sided_op')
    assert.equal(step2.episode.verdict, 'incorrect')
    assert.equal(step2.outcomeEvent, null)
  })

  it('uses raw submitted equation without synthetic check prefix for simplify and swap operations', () => {
    const start = createExperienceState()

    const simp = reviewNotebookDoubt(
      {
        base: '3(x + 2) = x + 14',
        claim: 'check 3x + 2 = x + 14',
        submitted: '3x + 2 = x + 14',
        operation: 'simplify',
        amount: '',
        english: true,
      },
      start,
      { attemptId: 'nb-simp-1', ts: 10 },
    )
    assert.equal(simp.attemptInput, '3x + 2 = x + 14')
    assert.equal(simp.attemptInput.startsWith('check '), false)
    assert.equal(simp.episode.attempt, '3x + 2 = x + 14')
    assert.equal(simp.usedNotebookFeedback, true)
    assert.equal(simp.reply.quiz, false)
    assert.equal(simp.assisted, true)
    assert.equal(simp.reply.rows.some((r) => r.math === '3x + 6 = x + 14'), true)

    const swp = reviewNotebookDoubt(
      {
        base: '11 = 2x + 3',
        claim: 'check 2x - 3 = 11',
        submitted: '2x - 3 = 11',
        operation: 'swap',
        amount: '',
        english: true,
      },
      start,
      { attemptId: 'nb-swap-1', ts: 20 },
    )
    assert.equal(swp.attemptInput, '2x - 3 = 11')
    assert.equal(swp.attemptInput.startsWith('check '), false)
    assert.equal(swp.episode.attempt, '2x - 3 = 11')
    assert.equal(swp.usedNotebookFeedback, true)
    assert.equal(swp.reply.quiz, false)
    assert.equal(swp.assisted, true)
    assert.equal(swp.reply.rows.some((r) => r.math === '2x + 3 = 11'), true)
  })

  it('handles valid syntactic simplify handoff without false unchanged misconception or independent credit, while keeping genuine unchanged and Hinglish support intact', () => {
    const start = createExperienceState()

    // 1. Valid bracket expansion handed off as simplify (English)
    const validEn = reviewNotebookDoubt(
      {
        base: '3(x + 2) = x + 14',
        claim: 'check 3x + 6 = x + 14',
        submitted: '3x + 6 = x + 14',
        operation: 'simplify',
        amount: '',
        english: true,
      },
      start,
      { attemptId: 'nb-vsimp-en', ts: 10 },
    )
    assert.equal(validEn.attemptInput, '3x + 6 = x + 14')
    assert.equal(validEn.usedNotebookFeedback, false)
    assert.equal(validEn.reply.topic, 'next')
    assert.equal(validEn.reply.quiz, false)
    assert.equal(validEn.assisted, true)
    assert.equal(validEn.advance, undefined)
    assert.notEqual(validEn.episode.errorClass, 'unchanged')
    assert.notEqual(validEn.episode.verdict, 'incorrect')
    assert.equal(validEn.outcomeEvent, null)
    assert.deepEqual(deriveMisconceptions(validEn.experience), {})
    assert.equal(summarizeExperience(validEn.experience).verifiedSteps, 0)

    // 2. Valid bracket expansion handed off as simplify in Hinglish (english: false)
    const validHi = reviewNotebookDoubt(
      {
        base: '3(x + 2) = x + 14',
        claim: 'check 3x + 6 = x + 14',
        submitted: '3x + 6 = x + 14',
        operation: 'simplify',
        amount: '',
        english: false,
      },
      start,
      { attemptId: 'nb-vsimp-hi', ts: 15 },
    )
    assert.equal(validHi.reply.topic, 'next')
    assert.equal(validHi.reply.quiz, false)
    assert.equal(validHi.assisted, true)
    assert.notEqual(validHi.episode.errorClass, 'unchanged')
    assert.notEqual(validHi.episode.verdict, 'incorrect')
    assert.equal(summarizeExperience(validHi.experience).verifiedSteps, 0)

    // 3. Incorrect simplify -> valid simplify handoff -> next verified step preserves strategy attribution
    const wrongSimp = reviewNotebookDoubt(
      {
        base: '3(x + 2) = x + 14',
        claim: 'check 3x + 2 = x + 14',
        submitted: '3x + 2 = x + 14',
        operation: 'simplify',
        amount: '',
        english: true,
      },
      start,
      { attemptId: 'nb-wsimp-1', ts: 20 },
    )
    assert.equal(wrongSimp.usedNotebookFeedback, true)
    assert.equal(wrongSimp.episode.verdict, 'incorrect')
    const shownAfterWrong = wrongSimp.episode.strategyShown

    const afterValidSimp = reviewNotebookDoubt(
      {
        base: '3(x + 2) = x + 14',
        claim: 'check 3x + 6 = x + 14',
        submitted: '3x + 6 = x + 14',
        operation: 'simplify',
        amount: '',
        english: true,
      },
      wrongSimp.experience,
      { attemptId: 'nb-vsimp-2', ts: 30 },
    )
    assert.equal(afterValidSimp.outcomeEvent, null)
    assert.equal(summarizeExperience(afterValidSimp.experience).verifiedSteps, 0)

    const resolvedNext = reviewWithExperience(
      'subtract x from both sides, 2x + 6 = 14',
      { equation: '3x + 6 = x + 14', english: true },
      afterValidSimp.experience,
      undefined,
      { attemptId: 'chat-after-simp', ts: 40 },
    )
    assert.equal(resolvedNext.advance, '2x + 6 = 14')
    assert.equal(resolvedNext.outcomeEvent?.outcome, 'resolved')
    assert.equal(resolvedNext.outcomeEvent?.strategyId, shownAfterWrong)

    // 4. Genuine unchanged submissions with operation='simplify' remain classified as unchanged
    for (const [idx, eq] of ['2x + 3 = 11', '3(x + 2) = x + 14'].entries()) {
      const unch = reviewNotebookDoubt(
        {
          base: eq,
          claim: `check ${eq}`,
          submitted: eq,
          operation: 'simplify',
          amount: '',
          english: true,
        },
        start,
        { attemptId: `nb-unch-${idx}`, ts: 50 + idx },
      )
      assert.equal(unch.episode.errorClass, 'unchanged')
      assert.equal(unch.episode.verdict, 'incorrect')
      assert.equal(unch.usedNotebookFeedback, false)
    }
  })
})
