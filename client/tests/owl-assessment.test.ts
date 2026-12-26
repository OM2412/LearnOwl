import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parse, show, solution } from '../src/algebra.ts'
import { reviewWithExperience } from '../src/owl-core.ts'
import {
  abandonTransfer,
  buildSessionSummary,
  createTransferChallenge,
  finishTransferIncorrect,
  requestTransferHint,
  revealTransferSolution,
  submitTransferAttempt,
  type TransferRecord,
} from '../src/owl-assessment.ts'
import { createExperienceState } from '../src/owl-experience.ts'

describe('owl-assessment: unseen transfer generation & skill matching', () => {
  it('excludes previously practised equations, matches practised skill, and fails safely when exhausted', () => {
    let state = createExperienceState()
    state = reviewWithExperience(
      '2x = 11',
      { equation: '2x + 3 = 11', english: true },
      state,
      undefined,
      { attemptId: 'p1', ts: 1 },
    ).experience

    // Force candidate list starting with the already-practised 2x + 3 = 11 (params "2 3 4 +")
    const gen = createTransferChallenge(state, '2x + 3 = 11', true, 'balance', {
      candidates: ['2 3 4 +', '3 2 5 +'],
      seed: 0,
      ts: 10,
      id: 'tr-1',
    })
    assert.equal(gen.ok, true)
    if (!gen.ok) return
    assert.equal(gen.challenge.equation, '3x + 2 = 17')
    assert.notEqual(gen.challenge.canonicalEquation, '2x + 3 = 11')
    assert.equal(gen.challenge.pattern, 'ax_plus_b_eq_c')
    assert.equal(gen.challenge.hintsLocked, true)
    assert.equal(solution(parse(gen.challenge.equation)), gen.challenge.expectedAnswer)

    // Matching different skills: brackets, fraction, divide, var_both_sides
    const bracketsGen = createTransferChallenge(
      createExperienceState(),
      '2(x + 1) = 8',
      true,
      'balance',
      { seed: 0 },
    )
    assert.equal(bracketsGen.ok, true)
    if (bracketsGen.ok) {
      assert.equal(bracketsGen.challenge.topic, 'brackets')
      assert.equal(bracketsGen.challenge.pattern, 'brackets')
    }

    const fracGen = createTransferChallenge(
      createExperienceState(),
      '(x + 1)/2 = 3',
      true,
      'balance',
      { seed: 0 },
    )
    assert.equal(fracGen.ok, true)
    if (fracGen.ok) {
      assert.equal(fracGen.challenge.topic, 'fraction')
      assert.equal(fracGen.challenge.pattern, 'fraction')
    }

    const divGen = createTransferChallenge(
      createExperienceState(),
      '2x = 8',
      true,
      'balance',
      { seed: 0 },
    )
    assert.equal(divGen.ok, true)
    if (divGen.ok) {
      assert.equal(divGen.challenge.topic, 'divide')
      assert.equal(divGen.challenge.pattern, 'ax_eq_c')
    }

    // Safe failure when all candidates are excluded or invalid
    const exhausted = createTransferChallenge(
      state,
      '2x + 3 = 11',
      true,
      'balance',
      { candidates: ['2 3 4 +', 'bad params'] },
    )
    assert.equal(exhausted.ok, false)
    if (!exhausted.ok) {
      assert.match(exhausted.reason, /already practised/i)
    }
  })
})

describe('owl-assessment: hint locking & strict 6-way outcome separation', () => {
  it('locks hints and reveals before the initial submission, then unlocks on retry', () => {
    const state = createExperienceState()
    const gen = createTransferChallenge(state, '2x + 3 = 11', true, 'balance', {
      candidates: ['3 2 5 +'],
      id: 'tr-lock',
    })
    assert.equal(gen.ok, true)
    if (!gen.ok) return

    // Before attempt 1: hint & reveal must stay locked!
    const lockedHint = requestTransferHint(gen.challenge, true)
    assert.equal(lockedHint.hintUsed, false)
    assert.equal(lockedHint.hintsLocked, true)
    assert.match(lockedHint.feedback, /locked/i)

    const lockedRev = revealTransferSolution(gen.challenge, state, true, {
      attemptId: 'rev-locked',
    })
    assert.equal(lockedRev.challenge.revealed, false)
    assert.equal(lockedRev.record, null)
    assert.equal(lockedRev.experience.episodes.length, 0)

    // Submit wrong first attempt -> hints unlock
    const wrong = submitTransferAttempt(gen.challenge, state, '3x = 17', true, {
      attemptId: 'try-1',
      ts: 100,
    })
    assert.equal(wrong.record, null)
    assert.equal(wrong.challenge.hintsLocked, false)
    assert.equal(wrong.challenge.wrongAttempts, 1)
    assert.equal(wrong.experience.episodes[0].phase, 'transfer')
    assert.equal(wrong.experience.episodes[0].assisted, false)

    // Now hint works and marks assisted!
    const hinted = requestTransferHint(wrong.challenge, true)
    assert.equal(hinted.hintUsed, true)
    assert.match(hinted.feedback, /assisted/i)

    // Solving after using hint -> 'assisted_success' (NEVER independent!)
    const solvedAssisted = submitTransferAttempt(
      hinted,
      wrong.experience,
      '5',
      true,
      { attemptId: 'try-2', ts: 110 },
    )
    assert.equal(solvedAssisted.challenge.status, 'completed')
    assert.equal(solvedAssisted.record?.outcome, 'assisted_success')
    assert.equal(solvedAssisted.record?.hintUsed, true)
    assert.equal(solvedAssisted.experience.episodes.at(-1)?.assisted, true)
  })

  it('distinguishes independent_first_attempt, independent_multi_attempt, revealed_solution, incorrect_final, and incomplete_abandoned', () => {
    const empty = createExperienceState()

    // 1. Independent multi-step first try (3x = 15 -> x = 5, 0 wrong tries, 0 hints)
    const g1 = createTransferChallenge(empty, '2x + 3 = 11', true, 'balance', {
      candidates: ['3 2 5 +'],
      id: 't-first',
    })
    assert.equal(g1.ok, true)
    if (!g1.ok) return
    const step1 = submitTransferAttempt(g1.challenge, empty, '3x = 15', true, {
      attemptId: 'f1',
      ts: 1,
    })
    assert.equal(step1.record, null)
    assert.equal(step1.challenge.currentEquation, '3x = 15')
    const step2 = submitTransferAttempt(
      step1.challenge,
      step1.experience,
      'x = 5',
      true,
      { attemptId: 'f2', ts: 2 },
    )
    assert.equal(step2.record?.outcome, 'independent_first_attempt')
    assert.equal(step2.record?.hintUsed, false)
    assert.equal(step2.record?.revealed, false)

    // 2. Independent multi-attempt (1 wrong try, 0 hints, then solved via Devanagari digit ५)
    const g2 = createTransferChallenge(empty, '2x + 3 = 11', true, 'balance', {
      candidates: ['3 2 5 +'],
      id: 't-multi',
    })
    assert.equal(g2.ok, true)
    if (!g2.ok) return
    const bad = submitTransferAttempt(g2.challenge, empty, '4', true, {
      attemptId: 'm1',
      ts: 1,
    })
    const okRetry = submitTransferAttempt(
      bad.challenge,
      bad.experience,
      '५',
      true,
      { attemptId: 'm2', ts: 2 },
    )
    assert.equal(okRetry.record?.outcome, 'independent_multi_attempt')
    assert.equal(okRetry.record?.wrongAttempts, 1)

    // 3. Explicit worked-solution reveal -> revealed_solution (excluded from independent!)
    const g3 = createTransferChallenge(empty, '2x + 3 = 11', true, 'balance', {
      candidates: ['3 2 5 +'],
      id: 't-rev',
    })
    assert.equal(g3.ok, true)
    if (!g3.ok) return
    const miss = submitTransferAttempt(g3.challenge, empty, '3x = 17', true, {
      attemptId: 'r1',
      ts: 1,
    })
    const rev = revealTransferSolution(miss.challenge, miss.experience, true, {
      attemptId: 'r2',
      ts: 2,
    })
    assert.equal(rev.record?.outcome, 'revealed_solution')
    assert.equal(rev.record?.revealed, true)
    assert.ok(rev.challenge.revealedRows.length >= 3)

    // 4. Incorrect final result (attempted, ended unsolved)
    const g4 = createTransferChallenge(empty, '2x + 3 = 11', true, 'balance', {
      candidates: ['3 2 5 +'],
      id: 't-inc',
    })
    assert.equal(g4.ok, true)
    if (!g4.ok) return
    const miss4 = submitTransferAttempt(g4.challenge, empty, '9', true, {
      attemptId: 'i1',
      ts: 1,
    })
    const endedWrong = finishTransferIncorrect(
      miss4.challenge,
      miss4.experience,
      true,
      2,
    )
    assert.equal(endedWrong.record?.outcome, 'incorrect_final')

    // 5. Abandoned before completion
    const g5 = createTransferChallenge(empty, '2x + 3 = 11', true, 'balance', {
      candidates: ['3 2 5 +'],
      id: 't-abn',
    })
    assert.equal(g5.ok, true)
    if (!g5.ok) return
    const abn = abandonTransfer(g5.challenge, empty, true, 1)
    assert.equal(abn.challenge.status, 'abandoned')
    assert.equal(abn.record?.outcome, 'incomplete_abandoned')
  })
})

describe('owl-assessment: ACCEPTANCE TEST & Evidence-Based Session Summary', () => {
  it('separates assisted practice from independent transfer on an unseen equation and renders clean EN/HI summary', () => {
    let experience = createExperienceState()
    const transfers: TransferRecord[] = []

    // Phase 1 — Practise 2x + 3 = 11 with repeated error -> adaptive balance visual -> resolved
    const p1 = reviewWithExperience(
      '2x = 11',
      { equation: '2x + 3 = 11', english: true },
      experience,
      undefined,
      { attemptId: 'acc-1', ts: 10 },
    )
    experience = p1.experience

    const p2 = reviewWithExperience(
      '2x = 11',
      { equation: '2x + 3 = 11', english: true },
      experience,
      undefined,
      { attemptId: 'acc-2', ts: 20 },
    )
    experience = p2.experience
    assert.equal(p2.decision.renderedStrategy, 'balance_unbalanced')

    const p3 = reviewWithExperience(
      'subtract 3 from both sides, 2x = 8',
      { equation: '2x + 3 = 11', english: true },
      experience,
      undefined,
      { attemptId: 'acc-3', ts: 30 },
    )
    experience = p3.experience

    const p4 = reviewWithExperience(
      'divide both sides by 2, x = 4',
      { equation: '2x = 8', english: true },
      experience,
      undefined,
      { attemptId: 'acc-4', ts: 40 },
    )
    experience = p4.experience

    // Phase 2 — Generate genuinely unseen transfer equation testing the same skill (ax_plus_b_eq_c)
    const gen = createTransferChallenge(experience, '2x + 3 = 11', true, 'balance', {
      candidates: ['2 3 4 +', '5 4 6 +'],
      seed: 0,
      ts: 50,
      id: 'acc-tr',
    })
    assert.equal(gen.ok, true)
    if (!gen.ok) return
    assert.equal(gen.challenge.equation, '5x + 4 = 34')
    assert.notEqual(show(parse(gen.challenge.equation)), '2x + 3 = 11')

    // Phase 3 — Solve unseen equation independently (no hints, clean two steps)
    const t1 = submitTransferAttempt(
      gen.challenge,
      experience,
      'subtract 4 from both sides, 5x = 30',
      true,
      { attemptId: 'acc-t1', ts: 60 },
    )
    experience = t1.experience
    assert.equal(t1.record, null)

    const t2 = submitTransferAttempt(
      t1.challenge,
      experience,
      'divide both sides by 5, x = 6',
      true,
      { attemptId: 'acc-t2', ts: 70 },
    )
    experience = t2.experience
    assert.ok(t2.record)
    assert.equal(t2.record.outcome, 'independent_first_attempt')
    transfers.push(t2.record)

    // Phase 4 — Evidence-Based Session Summary (English & Hinglish)
    const summaryEn = buildSessionSummary(experience, transfers, true)
    assert.equal(summaryEn.hasActivity, true)
    assert.equal(summaryEn.assistedPractice.resolvedAfterHelp, 1)
    assert.equal(summaryEn.independentTransfer.independentFirstAttempt, 1)
    assert.equal(summaryEn.independentTransfer.assistedSuccess, 0)
    assert.equal(summaryEn.independentTransfer.revealedSolution, 0)
    assert.ok(summaryEn.strategiesHelped.includes('Balance scale visual'))
    assert.ok(summaryEn.mistakesEncountered.some((m) => m.label === 'Changing only one side' && m.count === 2))
    assert.equal(summaryEn.unresolvedConcepts.length, 0)
    // Must not claim full mastery from 1 question, and must not leak internal identifiers!
    const serializedEn = JSON.stringify(summaryEn)
    assert.equal(/mastery|mastered/i.test(serializedEn), false)
    assert.equal(/one_sided_op|ax_plus_b_eq_c|balance_unbalanced|provisional|reliable|ep-\d/i.test(serializedEn), false)
    assert.match(summaryEn.sessionNotice, /this session only/i)

    const summaryHi = buildSessionSummary(experience, transfers, false)
    assert.ok(summaryHi.mistakesEncountered.some((m) => m.label === 'Sirf ek side badalna'))
    assert.match(summaryHi.independentTransfer.items[0].outcomeLabel, /Bina madad/i)
    assert.match(summaryHi.sessionNotice, /session/i)

    // Reset produces clean empty summary
    const resetSummary = buildSessionSummary(createExperienceState(), [], true)
    assert.equal(resetSummary.hasActivity, false)
    assert.equal(resetSummary.independentTransfer.totalRecorded, 0)
    assert.equal(resetSummary.assistedPractice.verifiedSteps, 0)
  })
})
