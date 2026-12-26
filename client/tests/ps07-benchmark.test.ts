import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  evaluateAttribution,
  formatBenchmarkReport,
  runPS07Benchmark,
} from '../src/ps07-benchmark.ts'
import { createExperienceState, type ExperienceState } from '../src/owl-experience.ts'

describe('PS07 Milestone 5: deterministic baseline vs experience-enabled benchmark', () => {
  it('is strictly deterministic and reproducible across repeated executions', () => {
    const first = runPS07Benchmark()
    const second = runPS07Benchmark()
    assert.deepEqual(first, second)
    assert.equal(first.scenarioCount, 11)
    assert.equal(first.scenarios.length, 11)
  })

  it('verifies all safety, attribution, isolation, separation, and zero-error invariants', () => {
    const report = runPS07Benchmark()
    const m = report.metrics

    // Experience changes strategies on repeated mistakes; stateless baseline does not.
    assert.equal(m.strategyChangesAfterRepeatedMistake.baseline.count, 0)
    assert.equal(
      m.strategyChangesAfterRepeatedMistake.experience.count,
      m.strategyChangesAfterRepeatedMistake.experience.denominator,
    )
    assert.ok(m.strategyChangesAfterRepeatedMistake.experience.denominator >= 5)

    // Recovery after ineffective strategy improves on resolvable personas,
    // while negative cases (S6 strategy-resistant, S10 fraction fallback) honestly stay unrecovered.
    assert.equal(m.recoveryAfterIneffectiveStrategy.baseline.count, 0)
    assert.equal(m.recoveryAfterIneffectiveStrategy.experience.count, 3)
    assert.equal(m.recoveryAfterIneffectiveStrategy.experience.denominator, 5)

    // Attribution is derived strictly from scenarios with >= 1 real OutcomeEvent (excludes S1, S5, S11).
    const attr = m.correctStrategyAttribution.experience
    assert.equal(attr.count, 8)
    assert.equal(attr.denominator, 8)
    assert.equal(attr.verifiedEvents, 19)
    assert.equal(attr.totalEvents, 19)

    const notApplicableIds = report.scenarios
      .filter((s) => s.attributionVerified === 'not_applicable')
      .map((s) => s.id)
    assert.deepEqual(notApplicableIds, ['S1', 'S5', 'S11'])
    for (const s of report.scenarios) {
      if (s.attributionVerified === 'not_applicable') {
        assert.equal(s.attributionEventCount, 0)
        assert.equal(s.attributionVerifiedEventCount, 0)
      } else {
        assert.equal(s.attributionVerified, true)
        assert.ok(s.attributionEventCount >= 1)
        assert.equal(s.attributionVerifiedEventCount, s.attributionEventCount)
      }
    }
    assert.equal(
      m.assistedVsIndependentSeparation.experience.count,
      m.assistedVsIndependentSeparation.experience.denominator,
    )
    assert.equal(m.incorrectIndependenceClassifications.experience.count, 0)
    assert.ok(m.incorrectIndependenceClassifications.experience.denominator >= 6)
    assert.equal(
      m.unsupportedOrExhaustedTransferCases.experience.count,
      m.unsupportedOrExhaustedTransferCases.experience.denominator,
    )
    assert.equal(m.falseMisconceptionDetections.experience.count, 0)
    assert.equal(
      m.retrievalIsolationChecks.experience.count,
      m.retrievalIsolationChecks.experience.denominator,
    )

    // Premature solution leaks eliminated compared to baseline
    assert.equal(m.prematureSolutionLeaks.baseline.count, 2)
    assert.equal(m.prematureSolutionLeaks.experience.count, 0)

    // Zero extra Gemini API calls
    assert.equal(m.extraGeminiApiCalls.baseline, 0)
    assert.equal(m.extraGeminiApiCalls.experience, 0)

    // All 6 transfer outcomes represented cleanly
    const tr = m.independentTransferOutcomes.experience
    assert.equal(tr.totalTransferSessions, 6)
    assert.equal(tr.independentFirstAttempt, 1)
    assert.equal(tr.independentMultiAttempt, 1)
    assert.equal(tr.assistedSuccess, 1)
    assert.equal(tr.revealedSolution, 1)
    assert.equal(tr.incorrectFinal, 1)
    assert.equal(tr.incompleteAbandoned, 1)
  })

  it('includes explicit negative cases where experience provides no advantage and formats a readable report', () => {
    const report = runPS07Benchmark()
    const negativeCases = report.scenarios.filter(
      (s) => s.experienceAdvantage === 'no_benefit_negative_case',
    )
    assert.ok(negativeCases.length >= 3, 'expected at least 3 explicit negative cases (S6, S9, S10)')

    const s6 = report.scenarios.find((s) => s.id === 'S6')
    assert.equal(s6?.experienceRecoveredAfterIneffective, false)
    assert.equal(s6?.baselineRecoveredAfterIneffective, false)

    const s10 = report.scenarios.find((s) => s.id === 'S10')
    assert.equal(s10?.attributionVerified, true)
    assert.equal(s10?.experienceRecoveredAfterIneffective, false)

    const formatted = formatBenchmarkReport(report)
    assert.match(formatted, /Scenario definitions \/ displayed groups: 11 \(referencing 12 scenario IDs/)
    assert.match(formatted, /Transfer sessions executed: 6/)
    assert.match(formatted, /Strategy changes after repeated mistakes/)
    assert.match(
      formatted,
      /Correct strategy attribution:\s+Baseline unavailable \| Experience 8\/8 eligible scenarios \(19\/19 outcome events; 3 scenarios not_applicable\)/,
    )
    assert.match(formatted, /Baseline: unavailable/)
    assert.match(formatted, /not real student experiments/i)
    assert.match(formatted, /mechanism correctness, not learning efficacy/i)
    assert.match(formatted, /does not isolate the causal contribution of experience memory alone/i)
    assert.match(formatted, /Baseline measurements that cannot be derived remain unavailable/i)
    assert.match(formatted, /No statistical significance or real-world percentage improvement is claimed/i)
    assert.match(formatted, /do not establish real-world student learning gains/i)
  })

  it('rejects vacuous empty-event attribution and policy-only attribution mismatches', () => {
    const emptyResult = evaluateAttribution([createExperienceState()])
    assert.deepEqual(emptyResult, {
      status: 'not_applicable',
      eventCount: 0,
      verifiedEventCount: 0,
    })

    // Synthetic state where OutcomeEvent erroneously credits policyStrategy instead of strategyShown
    const mismatchedState: ExperienceState = {
      nextId: 3,
      episodes: [
        {
          id: 'ep-1',
          attemptId: 'a-1',
          ts: 1,
          equation: '(x + 2)/3 = 5',
          canonicalEquation: '(x + 2) / 3 = 5',
          pattern: 'fraction',
          attempt: 'x + 2 = 5',
          opClaimed: null,
          amountClaimed: null,
          verdict: 'incorrect',
          errorClass: 'one_sided_op',
          lhsMatched: true,
          rhsMatched: false,
          solutionPreserved: false,
          policyStrategy: 'balance_unbalanced',
          strategyShown: 'balance_analogy',
          phase: 'practice',
          assisted: true,
        },
      ],
      outcomes: [
        {
          id: 'out-2',
          ts: 2,
          episodeId: 'ep-1',
          nextEpisodeId: null,
          equation: '(x + 2)/3 = 5',
          errorClass: 'one_sided_op',
          pattern: 'fraction',
          strategyId: 'balance_unbalanced',
          outcome: 'repeated_same',
        },
      ],
    }

    const mismatchResult = evaluateAttribution([mismatchedState])
    assert.deepEqual(mismatchResult, {
      status: 'failed',
      eventCount: 1,
      verifiedEventCount: 0,
    })
  })
})
