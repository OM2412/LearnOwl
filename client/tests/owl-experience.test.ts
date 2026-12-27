import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readClaim, readOneSidedClaim } from '../src/owl-claims.ts'
import { reviewWithExperience } from '../src/owl-core.ts'
import {
  classifyAttempt,
  createExperienceState,
  decideTeachingAction,
  deriveLessons,
  deriveMisconceptions,
  detectEquationPattern,
  formatStrategyPrompt,
  recordExperience,
  recordReveal,
  retrieveLesson,
  summarizeExperience,
} from '../src/owl-experience.ts'

describe('owl-claims: readOneSidedClaim helper (preserving readClaim)', () => {
  it('detects English, Hinglish, and Hindi one-sided claims while keeping readClaim null', () => {
    const cases: Array<[string, 'left' | 'right' | 'one', string, string]> = [
      ['subtract 3 from left side', 'left', 'subtract', '3'],
      ['I subtracted 3 from only the left side', 'left', 'subtract', '3'],
      ['divide right side by 2', 'right', 'divide', '2'],
      ['sirf left side se 3 ghataya', 'left', 'subtract', '3'],
      ['ek taraf se 3 ghataya', 'one', 'subtract', '3'],
      ['सिर्फ बाएं तरफ से 3 घटाया', 'left', 'subtract', '3'],
    ]
    for (const [text, side, op, amount] of cases) {
      assert.equal(readClaim(text), null, `readClaim must stay null for "${text}"`)
      assert.deepEqual(readOneSidedClaim(text), { side, op, amount })
    }

    assert.equal(readOneSidedClaim('subtract 3 from both sides'), null)
    assert.equal(readOneSidedClaim('dono taraf se 3 ghataya'), null)
  })
})

describe('owl-experience: deterministic mistake & pattern classification', () => {
  it('classifies equation patterns structurally without memorizing exact equations', () => {
    assert.equal(detectEquationPattern('2x + 3 = 11'), 'ax_plus_b_eq_c')
    assert.equal(detectEquationPattern('3x + 2 = 17'), 'ax_plus_b_eq_c')
    assert.equal(detectEquationPattern('5x + 4 = 29'), 'ax_plus_b_eq_c')
    assert.equal(detectEquationPattern('4x - 5 = 11'), 'ax_minus_b_eq_c')
    assert.equal(detectEquationPattern('2x = 8'), 'ax_eq_c')
    assert.equal(detectEquationPattern('3(x + 2) = 15'), 'brackets')
    assert.equal(detectEquationPattern('(x + 2)/3 = 5'), 'fraction')
    assert.equal(detectEquationPattern('3x + 2 = x + 14'), 'var_both_sides')
    assert.equal(detectEquationPattern('x + 2 = x + 3'), 'special_cancel')
  })

  it('distinguishes one_sided_op, arithmetic_slip, sign_error, wrong_operation, unchanged, and incomplete_bridge', () => {
    const oneSidedBare = classifyAttempt('2x + 3 = 11', '2x = 11')
    assert.equal(oneSidedBare.verdict, 'incorrect')
    assert.equal(oneSidedBare.errorClass, 'one_sided_op')
    assert.equal(oneSidedBare.solutionPreserved, false)

    const oneSidedClaimedBoth = classifyAttempt(
      '2x + 3 = 11',
      'subtract 3 from both sides, 2x = 11',
    )
    assert.equal(oneSidedClaimedBoth.errorClass, 'one_sided_op')
    assert.equal(oneSidedClaimedBoth.lhsMatched, true)
    assert.equal(oneSidedClaimedBoth.rhsMatched, false)

    const oneSidedExplicit = classifyAttempt(
      '2x + 3 = 11',
      'subtract 3 from left side, 2x = 11',
    )
    assert.equal(oneSidedExplicit.errorClass, 'one_sided_op')

    // Arithmetic slip: both sides touched, wrong constant arithmetic (11 - 3 = 9)
    const arithClaimed = classifyAttempt(
      '2x + 3 = 11',
      'subtract 3 from both sides, 2x = 9',
    )
    assert.equal(arithClaimed.verdict, 'incorrect')
    assert.equal(arithClaimed.errorClass, 'arithmetic_slip')
    assert.equal(arithClaimed.lhsMatched, true)
    assert.equal(arithClaimed.rhsMatched, false)

    const arithBare = classifyAttempt('2x + 3 = 11', '2x = 9')
    assert.equal(arithBare.errorClass, 'arithmetic_slip')

    // Sign error: added 3 to RHS instead of subtracting (11 + 3 = 14)
    assert.equal(classifyAttempt('2x + 3 = 11', '2x = 14').errorClass, 'sign_error')
    assert.equal(
      classifyAttempt('2x + 3 = 11', 'subtract 3 from both sides, 2x = 14').errorClass,
      'sign_error',
    )

    // Wrong operation with valid solution (S4: correct equation, inconsistent operation)
    const wrongOp = classifyAttempt('2x + 3 = 11', 'add 3 to both sides, 2x = 8')
    assert.equal(wrongOp.verdict, 'incorrect')
    assert.equal(wrongOp.errorClass, 'wrong_operation')
    assert.equal(wrongOp.solutionPreserved, true)

    // Unchanged
    assert.equal(
      classifyAttempt('2x + 3 = 11', 'add 0 to both sides, 2x + 3 = 11').errorClass,
      'unchanged',
    )
    assert.equal(classifyAttempt('2x + 3 = 11', '2x + 3 = 11').errorClass, 'unchanged')

    // Incomplete bridge (jumped straight to x = 4 without intermediate step)
    const bridge = classifyAttempt('2x + 3 = 11', 'x = 4')
    assert.equal(bridge.verdict, 'ok')
    assert.equal(bridge.errorClass, 'incomplete_bridge')
    assert.equal(bridge.solutionPreserved, true)

    // Verified valid step (S1)
    const valid = classifyAttempt('2x + 3 = 11', 'subtract 3 from both sides, 2x = 8')
    assert.equal(valid.verdict, 'ok')
    assert.equal(valid.errorClass, 'none')
    assert.equal(valid.nextEquation, '2x = 8')
  })

  it('classifies unclear_input, notation_issue, and unsupported_input without marking misconceptions', () => {
    for (const unclear of ['', '   ', 'idk', 'maybe minus?', 'subtract 3 from both sides']) {
      const c = classifyAttempt('2x + 3 = 11', unclear)
      assert.equal(c.verdict, 'ambiguous', `expected ambiguous for "${unclear}"`)
      assert.equal(c.errorClass, 'unclear_input')
    }

    for (const notation of ['2x + = 11', '2x = 8 = 4', 'subtract 3 from both sides,']) {
      const c = classifyAttempt('2x + 3 = 11', notation)
      assert.equal(c.verdict, 'unreadable', `expected unreadable for "${notation}"`)
      assert.equal(c.errorClass, 'notation_issue')
    }

    for (const unsupported of [
      'x * x = 4',
      '1/x = 2',
      'x^2 = 4',
      '2y + 3 = 11',
      'divide both sides by 0',
      'divide both sides by x',
    ]) {
      const c = classifyAttempt('2x + 3 = 11', unsupported)
      assert.equal(c.verdict, 'unsupported', `expected unsupported for "${unsupported}"`)
      assert.equal(c.errorClass, 'unsupported_input')
    }
  })
})

describe('owl-experience: append-only immutability and misconception confidence', () => {
  it('keeps Episode and OutcomeEvent histories strictly immutable and append-only', () => {
    const s0 = createExperienceState()
    const r1 = recordExperience(s0, '2x + 3 = 11', '2x = 11', { ts: 1000 })
    const firstEpisodeSnapshot = { ...r1.episode }
    assert.equal(Object.isFrozen(r1.episode), true)
    assert.equal(Object.isFrozen(r1.state.episodes), true)
    assert.equal(r1.outcomeEvent, null)

    const r2 = recordExperience(r1.state, '2x + 3 = 11', '2x = 11', { ts: 2000 })
    // Earlier episode was NOT rewritten; outcome was appended as a linked OutcomeEvent.
    assert.deepEqual(r2.state.episodes[0], firstEpisodeSnapshot)
    assert.equal(r2.state.episodes.length, 2)
    assert.equal(r2.state.outcomes.length, 1)
    assert.equal(Object.isFrozen(r2.outcomeEvent), true)
    assert.equal(r2.outcomeEvent?.episodeId, r1.episode.id)
    assert.equal(r2.outcomeEvent?.nextEpisodeId, r2.episode.id)
    assert.equal(r2.outcomeEvent?.outcome, 'repeated_same')
    // Original state s0 and r1.state remain completely untouched.
    assert.equal(s0.episodes.length, 0)
    assert.equal(r1.state.episodes.length, 1)
    assert.equal(r1.state.outcomes.length, 0)
  })

  it('produces zero misconception increments for unclear, notation, and unsupported inputs (S5)', () => {
    let state = createExperienceState()
    for (const input of ['idk', 'maybe minus?', '2x + = 11', 'x * x = 4', 'divide both sides by 0']) {
      const r = recordExperience(state, '2x + 3 = 11', input)
      state = r.state
      assert.equal(r.decision.strategy, 'clarify_request')
      assert.equal(r.decision.misconceptionConfidence, 'insufficient')
    }
    assert.deepEqual(deriveMisconceptions(state), {})
    assert.equal(deriveLessons(state).length, 0)
    assert.equal(summarizeExperience(state).misconceptionCount, 0)
    assert.equal(summarizeExperience(state).nonMisconceptionCount, 5)
  })

  it('updates misconception confidence from suspected -> confirmed -> resolved across distinct clean equations', () => {
    let state = createExperienceState()
    state = recordExperience(state, '2x + 3 = 11', '2x = 11', { ts: 1 }).state
    assert.equal(deriveMisconceptions(state).one_sided_op.confidence, 'suspected')
    assert.equal(deriveMisconceptions(state).one_sided_op.observations, 1)

    state = recordExperience(state, '2x + 3 = 11', '2x = 11', { ts: 2 }).state
    assert.equal(deriveMisconceptions(state).one_sided_op.confidence, 'confirmed')
    assert.equal(deriveMisconceptions(state).one_sided_op.observations, 2)

    // Clean verified step on equation 1 (not yet resolved until 2 distinct equations clean)
    state = recordExperience(state, '2x + 3 = 11', 'subtract 3 from both sides, 2x = 8', { ts: 3 }).state
    assert.equal(deriveMisconceptions(state).one_sided_op.confidence, 'confirmed')
    assert.equal(deriveMisconceptions(state).one_sided_op.consecutiveCleanEquations, 1)

    // Clean verified step on equation 2 -> confidence decays to 'resolved'
    state = recordExperience(state, '3x + 2 = 17', 'subtract 2 from both sides, 3x = 15', { ts: 4 }).state
    assert.equal(deriveMisconceptions(state).one_sided_op.confidence, 'resolved')
    assert.equal(deriveMisconceptions(state).one_sided_op.consecutiveCleanEquations, 2)
  })
})

describe('owl-experience: KEY ACCEPTANCE TEST — learning, transfer across equations, and retrieval isolation', () => {
  it('learns balance_unbalanced on 2x+3=11, transfers it to 3x+2=17, upgrades reliability, and isolates arithmetic_slip on 5x+4=29', () => {
    let state = createExperienceState()

    // 1. Initial equation 2x + 3 = 11, first incorrect attempt 2x = 11 -> guiding question (safe fallback)
    const t1 = recordExperience(state, '2x + 3 = 11', '2x = 11', { ts: 10 })
    state = t1.state
    assert.equal(t1.classification.errorClass, 'one_sided_op')
    assert.equal(t1.decision.strategy, 'guide_question')
    assert.equal(t1.decision.strategyReliability, 'insufficient')
    assert.equal(t1.decision.retrievalScope, 'none')
    assert.equal(t1.decision.adaptedFromExperience, false)

    // 2. Repeated incorrect attempt 2x = 11 -> detects repeat, skips guide_question, switches to balance_unbalanced
    const t2 = recordExperience(state, '2x + 3 = 11', '2x = 11', { ts: 20 })
    state = t2.state
    assert.equal(t2.outcomeEvent?.outcome, 'repeated_same')
    assert.equal(t2.decision.strategy, 'balance_unbalanced')
    assert.equal(t2.decision.adaptedFromExperience, true)
    assert.deepEqual(t2.decision.skippedStrategies, ['guide_question'])
    assert.equal(t2.decision.misconceptionConfidence, 'confirmed')

    // 3. Student corrects: 2x = 8, then x = 4 -> balance_unbalanced becomes 'provisional' (NOT yet 'reliable' from 1 success!)
    const t3 = recordExperience(state, '2x + 3 = 11', 'subtract 3 from both sides, 2x = 8', { ts: 30 })
    state = t3.state
    assert.equal(t3.outcomeEvent?.outcome, 'resolved')
    assert.equal(t3.outcomeEvent?.strategyId, 'balance_unbalanced')
    assert.equal(t3.decision.strategy, 'acknowledge')

    const t4 = recordExperience(state, '2x = 8', 'divide both sides by 2, x = 4', { ts: 40 })
    state = t4.state
    assert.equal(t4.classification.verdict, 'ok')

    const lessonAfterFirst = retrieveLesson(state, 'one_sided_op', 'ax_plus_b_eq_c')
    assert.ok(lessonAfterFirst)
    assert.equal(lessonAfterFirst.matchScope, 'exact_pattern')
    assert.equal(lessonAfterFirst.strategyStats.guide_question.reliability, 'ineffective')
    assert.equal(lessonAfterFirst.strategyStats.balance_unbalanced.reliability, 'provisional')
    assert.equal(lessonAfterFirst.strategyStats.balance_unbalanced.distinctEquationsResolved, 1)

    // 4. DIFFERENT equation with same pattern: 3x + 2 = 17, attempt 3x = 17
    //    Must retrieve one_sided_op::ax_plus_b_eq_c and immediately prefer balance_unbalanced over failed guide_question!
    const t5 = recordExperience(state, '3x + 2 = 17', '3x = 17', { ts: 50 })
    state = t5.state
    assert.equal(t5.classification.pattern, 'ax_plus_b_eq_c')
    assert.equal(t5.classification.errorClass, 'one_sided_op')
    assert.equal(t5.decision.strategy, 'balance_unbalanced')
    assert.equal(t5.decision.retrievalScope, 'exact_pattern')
    assert.equal(t5.decision.strategyReliability, 'provisional')
    assert.equal(t5.decision.adaptedFromExperience, true)
    assert.deepEqual(t5.decision.skippedStrategies, ['guide_question'])

    // 5. Student fixes 3x + 2 = 17 -> balance_unbalanced now proven across 2 distinct equations -> 'reliable'!
    const t6 = recordExperience(state, '3x + 2 = 17', 'subtract 2 from both sides, 3x = 15', { ts: 60 })
    state = t6.state
    assert.equal(t6.outcomeEvent?.outcome, 'resolved')

    const lessonAfterSecond = retrieveLesson(state, 'one_sided_op', 'ax_plus_b_eq_c')
    assert.equal(lessonAfterSecond?.strategyStats.balance_unbalanced.resolved, 2)
    assert.equal(lessonAfterSecond?.strategyStats.balance_unbalanced.distinctEquationsResolved, 2)
    assert.equal(lessonAfterSecond?.strategyStats.balance_unbalanced.reliability, 'reliable')

    // 6. NEGATIVE CONTROL / RETRIEVAL ISOLATION (S9):
    //    Unrelated misconception (arithmetic_slip) on 5x + 4 = 29 must NOT retrieve balance_unbalanced!
    const t7 = recordExperience(state, '5x + 4 = 29', 'subtract 4 from both sides, 5x = 24', { ts: 70 })
    state = t7.state
    assert.equal(t7.classification.errorClass, 'arithmetic_slip')
    assert.equal(retrieveLesson(state, 'arithmetic_slip', 'ax_plus_b_eq_c'), null)
    assert.equal(t7.decision.strategy, 'guide_question')
    assert.equal(t7.decision.retrievalScope, 'none')
    assert.equal(t7.decision.adaptedFromExperience, false)
  })
})

describe('owl-experience: escalation, exhaustion, cross-pattern retrieval, reveal, and abandonment', () => {
  it('avoids repeating ineffective strategies across the full ladder and exits safely (S6)', () => {
    let state = createExperienceState()
    const seen: string[] = []
    for (let i = 0; i < 5; i++) {
      const r = recordExperience(state, '2x + 3 = 11', '2x = 11', { ts: 100 + i })
      state = r.state
      seen.push(r.decision.strategy)
    }
    assert.deepEqual(seen, [
      'guide_question',
      'balance_unbalanced',
      'balance_analogy',
      'simpler_example',
      'simpler_example', // safe final scaffold when all strategies exhausted
    ])
  })

  it('falls back to cross_pattern retrieval for the same errorClass on a new structure, while staying isolated from other errorClasses', () => {
    let state = createExperienceState()
    // Build reliable evidence for balance_unbalanced on ax_plus_b_eq_c
    state = recordExperience(state, '2x + 3 = 11', '2x = 11', { ts: 1 }).state
    state = recordExperience(state, '2x + 3 = 11', '2x = 11', { ts: 2 }).state
    state = recordExperience(state, '2x + 3 = 11', '2x = 8', { ts: 3 }).state
    state = recordExperience(state, '3x + 2 = 17', '3x = 17', { ts: 4 }).state
    state = recordExperience(state, '3x + 2 = 17', '3x = 15', { ts: 5 }).state

    // Now encounter one_sided_op on ax_minus_b_eq_c (4x - 5 = 11 -> 4x = 11)
    const cross = recordExperience(state, '4x - 5 = 11', '4x = 11', { ts: 6 })
    assert.equal(cross.classification.pattern, 'ax_minus_b_eq_c')
    assert.equal(cross.decision.retrievalScope, 'cross_pattern')
    assert.equal(cross.decision.strategy, 'balance_unbalanced')
    assert.equal(cross.decision.strategyReliability, 'reliable')

    // Unrelated sign_error on ax_minus_b_eq_c stays completely isolated
    const signClassification = classifyAttempt('4x - 5 = 11', '4x = 6')
    assert.equal(signClassification.errorClass, 'sign_error')
    const signDecision = decideTeachingAction(cross.state, signClassification)
    assert.equal(signDecision.retrievalScope, 'none')
    assert.equal(signDecision.strategy, 'guide_question')
  })

  it('records abandoned outcomes when switching equations and revealed outcomes via recordReveal', () => {
    let state = createExperienceState()
    state = recordExperience(state, '2x + 3 = 11', '2x = 11', { ts: 1 }).state
    // Switch equation without resolving -> abandoned (must not poison lesson stats!)
    const switched = recordExperience(state, '4x - 5 = 11', '4x = 16', { ts: 2 })
    assert.equal(switched.outcomeEvent?.outcome, 'abandoned')
    assert.equal(deriveLessons(switched.state).length, 0)

    // Record reveal on an open error
    state = recordExperience(switched.state, '3x + 2 = 17', '3x = 17', { ts: 3 }).state
    const rev = recordReveal(state, 4)
    assert.equal(rev.outcomeEvent?.outcome, 'revealed')
    const summary = summarizeExperience(rev.state)
    assert.equal(summary.outcomeTotals.abandoned, 1)
    assert.equal(summary.outcomeTotals.revealed, 1)
  })

  it('keeps unclear input mid-streak from closing or corrupting an open misconception episode', () => {
    let state = createExperienceState()
    const r1 = recordExperience(state, '2x + 3 = 11', '2x = 11', { ts: 1 })
    state = r1.state
    const unclear = recordExperience(state, '2x + 3 = 11', 'idk', { ts: 2 })
    assert.equal(unclear.outcomeEvent, null)
    state = unclear.state
    const r2 = recordExperience(state, '2x + 3 = 11', '2x = 11', { ts: 3 })
    assert.equal(r2.outcomeEvent?.episodeId, r1.episode.id)
    assert.equal(r2.outcomeEvent?.outcome, 'repeated_same')
    assert.equal(r2.decision.strategy, 'balance_unbalanced')
  })
})

describe('owl-core: reviewWithExperience non-invasive integration', () => {
  it('adapts reply framing on repeated error while keeping algebra verdicts authoritative', () => {
    let exp = createExperienceState()
    const ctx = { equation: '2x + 3 = 11', english: true }

    const first = reviewWithExperience('2x = 11', ctx, exp, undefined, { ts: 1 })
    exp = first.experience
    assert.equal(first.advance, undefined)
    assert.equal(first.cloud, false)
    assert.equal(first.decision.strategy, 'guide_question')
    assert.equal(first.reply.visual, false)

    const second = reviewWithExperience('2x = 11', ctx, exp, undefined, { ts: 2 })
    exp = second.experience
    assert.equal(second.advance, undefined)
    assert.equal(second.cloud, false)
    // Milestone 3 renders the real validated 4-scene balance_unbalanced visual for 2x + 3 = 11 -> 2x = 11.
    assert.equal(second.decision.selectedStrategy, 'balance_unbalanced')
    assert.equal(second.decision.renderedStrategy, 'balance_unbalanced')
    assert.equal(second.decision.usedRenderFallback, false)
    assert.equal(second.episode.policyStrategy, 'balance_unbalanced')
    assert.equal(second.episode.strategyShown, 'balance_unbalanced')
    assert.equal(second.reply.visual, true)
    assert.equal(second.visualScenes?.length, 4)
    assert.match(second.reply.text, /balance scale/i)
    assert.ok(second.rationale && /visually/i.test(second.rationale))

    // Bilingual prompt check
    const hiPrompt = formatStrategyPrompt(second.decision, '2x + 3 = 11', false)
    assert.match(hiPrompt, /tarazu/i)

    // Valid step advances via deterministic algebra.ts, clears unbalanced scenes, and attributes resolution to balance_unbalanced
    const fixed = reviewWithExperience(
      'subtract 3 from both sides, 2x = 8',
      ctx,
      exp,
      undefined,
      { ts: 3 },
    )
    assert.equal(fixed.advance, '2x = 8')
    assert.equal(fixed.visualScenes, null)
    assert.equal(fixed.outcomeEvent?.outcome, 'resolved')
    assert.equal(fixed.outcomeEvent?.strategyId, 'balance_unbalanced')
  })
})
