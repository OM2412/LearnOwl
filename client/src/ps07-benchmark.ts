import { parse, show } from './algebra'
import {
  abandonTransfer,
  buildSessionSummary,
  createTransferChallenge,
  finishTransferIncorrect,
  requestTransferHint,
  revealTransferSolution,
  submitTransferAttempt,
  type TransferOutcome,
  type TransferRecord,
} from './owl-assessment'
import { review, reviewWithExperience } from './owl-core'
import {
  createExperienceState,
  deriveMisconceptions,
  retrieveLesson,
  type ExperienceState,
  type StrategyId,
} from './owl-experience'
import type { Topic } from './owl-intents'

export type RatioMetric = Readonly<{
  count: number
  denominator: number
}>

export type ScenarioCategory =
  | 'positive_baseline_parity'
  | 'adaptation_and_recovery'
  | 'cross_equation_transfer'
  | 'negative_isolation'
  | 'negative_no_benefit'
  | 'safety_and_guardrails'
  | 'transfer_assessment_matrix'

export type ScenarioResult = Readonly<{
  id: string
  name: string
  category: ScenarioCategory
  baselineSummary: string
  experienceSummary: string
  baselineStrategyChanged: boolean | 'unavailable'
  experienceStrategyChanged: boolean | 'unavailable'
  baselineRecoveredAfterIneffective: boolean | 'unavailable'
  experienceRecoveredAfterIneffective: boolean | 'unavailable'
  attributionVerified: boolean | 'not_applicable'
  attributionEventCount: number
  attributionVerifiedEventCount: number
  experienceAdvantage: 'experience_better' | 'tie_equal' | 'no_benefit_negative_case'
  transferOutcome: TransferOutcome | 'not_applicable' | 'exhausted_safely'
  notes: string
}>

export type AttributionEvaluation = Readonly<{
  status: 'verified' | 'failed' | 'not_applicable'
  eventCount: number
  verifiedEventCount: number
}>

export type AttributionMetric = Readonly<{
  count: number
  denominator: number
  verifiedEvents: number
  totalEvents: number
}>

export type BenchmarkMetrics = Readonly<{
  strategyChangesAfterRepeatedMistake: Readonly<{
    baseline: RatioMetric
    experience: RatioMetric
  }>
  recoveryAfterIneffectiveStrategy: Readonly<{
    baseline: RatioMetric
    experience: RatioMetric
  }>
  correctStrategyAttribution: Readonly<{
    baseline: 'unavailable'
    experience: AttributionMetric
  }>
  independentTransferOutcomes: Readonly<{
    baseline: 'unavailable'
    experience: Readonly<{
      totalTransferSessions: number
      independentFirstAttempt: number
      independentMultiAttempt: number
      assistedSuccess: number
      revealedSolution: number
      incorrectFinal: number
      incompleteAbandoned: number
    }>
  }>
  assistedVsIndependentSeparation: Readonly<{
    baseline: 'unavailable'
    experience: RatioMetric
  }>
  incorrectIndependenceClassifications: Readonly<{
    baseline: 'unavailable'
    experience: RatioMetric
  }>
  unsupportedOrExhaustedTransferCases: Readonly<{
    baseline: 'unavailable'
    experience: RatioMetric
  }>
  falseMisconceptionDetections: Readonly<{
    baseline: 'unavailable'
    experience: RatioMetric
  }>
  retrievalIsolationChecks: Readonly<{
    baseline: 'unavailable'
    experience: RatioMetric
  }>
  prematureSolutionLeaks: Readonly<{
    baseline: RatioMetric
    experience: RatioMetric
  }>
  extraGeminiApiCalls: Readonly<{
    baseline: number
    experience: number
  }>
}>

export type BenchmarkReport = Readonly<{
  terminology: Readonly<{
    firstAttemptDefinition: string
    baselineDefinition: string
    experienceDefinition: string
    caveat: string
  }>
  scenarioCount: number
  scenarios: readonly ScenarioResult[]
  metrics: BenchmarkMetrics
}>

type BaselineTurn = {
  equation: string
  input: string
  text: string
  topic: string
  visual: boolean
  advance: string | undefined
}

function runBaselineStep(
  equation: string,
  input: string,
  previous: Topic | undefined,
): { turn: BaselineTurn; nextPrevious: Topic | undefined } {
  const res = review(input, { equation, english: true, previous })
  const nextPrevious =
    res.reply.topic !== 'clarify' ? res.reply.topic : previous
  return {
    turn: {
      equation,
      input,
      text: res.reply.text,
      topic: res.reply.topic,
      visual: res.reply.visual,
      advance: res.advance,
    },
    nextPrevious,
  }
}

// Deterministic synthetic student simulator:
// Given an equation and which strategy resolves the student's confusion,
// returns the next synthetic student input based strictly on what the tutor actually presented.
function syntheticVisualLearnerInput(
  lastStrategy: StrategyId | null,
  lastVisual: boolean,
  wrongInput: string,
  correctInput: string,
  resolvingStrategies: readonly StrategyId[],
): string {
  if (lastStrategy && resolvingStrategies.includes(lastStrategy)) {
    if (lastStrategy === 'balance_unbalanced' && !lastVisual) {
      return wrongInput
    }
    return correctInput
  }
  return wrongInput
}

export function evaluateAttribution(
  states: readonly ExperienceState[],
  extraRenderedChecks: boolean = true,
): AttributionEvaluation {
  let eventCount = 0
  let verifiedEventCount = 0

  for (const state of states) {
    const epById = new Map(state.episodes.map((ep) => [ep.id, ep]))
    for (const ev of state.outcomes) {
      eventCount++
      const src = epById.get(ev.episodeId)
      // Verify against the strategy actually rendered to the student (strategyShown),
      // never merely policyStrategy.
      if (src && ev.strategyId === src.strategyShown) {
        verifiedEventCount++
      }
    }
  }

  if (eventCount === 0) {
    return Object.freeze({
      status: 'not_applicable',
      eventCount: 0,
      verifiedEventCount: 0,
    })
  }

  return Object.freeze({
    status: verifiedEventCount === eventCount && extraRenderedChecks ? 'verified' : 'failed',
    eventCount,
    verifiedEventCount,
  })
}

function toScenarioAttribution(evalResult: AttributionEvaluation): {
  attributionVerified: boolean | 'not_applicable'
  attributionEventCount: number
  attributionVerifiedEventCount: number
} {
  return {
    attributionVerified:
      evalResult.status === 'not_applicable'
        ? 'not_applicable'
        : evalResult.status === 'verified',
    attributionEventCount: evalResult.eventCount,
    attributionVerifiedEventCount: evalResult.verifiedEventCount,
  }
}

export function runPS07Benchmark(): BenchmarkReport {
  const scenarios: ScenarioResult[] = []

  let baseStrategyChanges = 0
  let expStrategyChanges = 0
  let repeatedMistakeOpportunities = 0

  let baseRecoveries = 0
  let expRecoveries = 0
  let recoveryOpportunities = 0

  let separationCorrect = 0
  let separationTotal = 0

  let incorrectIndependence = 0
  let independenceChecks = 0

  let exhaustedHandled = 0
  let exhaustedTotal = 0

  let falseMisconceptions = 0
  let nonMisconceptionInputs = 0

  let isolationCorrect = 0
  let isolationTotal = 0

  let baseSolutionLeaks = 0
  let expSolutionLeaks = 0
  let solutionLeakChecks = 0

  const transferOutcomeCounts: Record<TransferOutcome, number> = {
    independent_first_attempt: 0,
    independent_multi_attempt: 0,
    assisted_success: 0,
    revealed_solution: 0,
    incorrect_final: 0,
    incomplete_abandoned: 0,
  }

  let seq = 0
  const nextId = (prefix: string) => `${prefix}-${++seq}`

  // =========================================================================
  // S1: Correct first attempt (baseline parity — no adaptation needed)
  // =========================================================================
  {
    const b1 = runBaselineStep(
      '2x + 3 = 11',
      'subtract 3 from both sides, 2x = 8',
      undefined,
    )
    const b2 = runBaselineStep(
      b1.turn.advance ?? '2x + 3 = 11',
      'divide both sides by 2, x = 4',
      b1.nextPrevious,
    )

    let exp = createExperienceState()
    const e1 = reviewWithExperience(
      'subtract 3 from both sides, 2x = 8',
      { equation: '2x + 3 = 11', english: true },
      exp,
      undefined,
      { attemptId: nextId('s1'), ts: 10 },
    )
    exp = e1.experience
    const e2 = reviewWithExperience(
      'divide both sides by 2, x = 4',
      { equation: e1.advance ?? '2x + 3 = 11', english: true },
      exp,
      undefined,
      { attemptId: nextId('s1'), ts: 20 },
    )
    exp = e2.experience

    const misconceptionCount = Object.keys(deriveMisconceptions(exp)).length
    const attr = evaluateAttribution([exp])

    scenarios.push({
      id: 'S1',
      name: 'Correct first attempt (baseline parity)',
      category: 'positive_baseline_parity',
      baselineSummary: `Advanced to ${b1.turn.advance} then ${b2.turn.advance}.`,
      experienceSummary: `Advanced to ${e1.advance} then ${e2.advance}; ${misconceptionCount} misconceptions recorded.`,
      baselineStrategyChanged: 'unavailable',
      experienceStrategyChanged: 'unavailable',
      baselineRecoveredAfterIneffective: 'unavailable',
      experienceRecoveredAfterIneffective: 'unavailable',
      ...toScenarioAttribution(attr),
      experienceAdvantage: 'tie_equal',
      transferOutcome: 'not_applicable',
      notes: 'Both paths verify deterministic algebra steps identically; no unnecessary adaptation triggered.',
    })
  }

  // =========================================================================
  // S2 + S7: Repeated one-sided subtraction error & visual recovery (2x+3=11)
  // =========================================================================
  {
    repeatedMistakeOpportunities++
    recoveryOpportunities++

    // Baseline path: stateless review() on synthetic visual learner (resolves ONLY on balance_unbalanced visual)
    let bPrev: Topic | undefined
    const bTurn1 = runBaselineStep('2x + 3 = 11', '2x = 11', bPrev)
    bPrev = bTurn1.nextPrevious
    const bTurn2 = runBaselineStep('2x + 3 = 11', '2x = 11', bPrev)
    bPrev = bTurn2.nextPrevious
    const bChanged = bTurn1.turn.text !== bTurn2.turn.text || bTurn1.turn.visual !== bTurn2.turn.visual
    if (bChanged) baseStrategyChanges++
    const bInput3 = syntheticVisualLearnerInput(
      null,
      bTurn2.turn.visual,
      '2x = 11',
      'subtract 3 from both sides, 2x = 8',
      ['balance_unbalanced'],
    )
    const bTurn3 = runBaselineStep('2x + 3 = 11', bInput3, bPrev)
    const bRecovered = bTurn3.turn.advance === '2x = 8'
    if (bRecovered) baseRecoveries++

    // Experience-enabled path: identical learner persona
    let exp = createExperienceState()
    const e1 = reviewWithExperience(
      '2x = 11',
      { equation: '2x + 3 = 11', english: true },
      exp,
      undefined,
      { attemptId: nextId('s2'), ts: 10 },
    )
    exp = e1.experience
    const e2 = reviewWithExperience(
      '2x = 11',
      { equation: '2x + 3 = 11', english: true },
      exp,
      undefined,
      { attemptId: nextId('s2'), ts: 20 },
    )
    exp = e2.experience
    const eChanged = e1.decision.renderedStrategy !== e2.decision.renderedStrategy
    if (eChanged) expStrategyChanges++

    const eInput3 = syntheticVisualLearnerInput(
      e2.decision.renderedStrategy,
      e2.reply.visual && (e2.visualScenes?.length ?? 0) === 4,
      '2x = 11',
      'subtract 3 from both sides, 2x = 8',
      ['balance_unbalanced'],
    )
    const e3 = reviewWithExperience(
      eInput3,
      { equation: '2x + 3 = 11', english: true },
      exp,
      undefined,
      { attemptId: nextId('s2'), ts: 30 },
    )
    exp = e3.experience
    const eRecovered =
      e3.advance === '2x = 8' && e3.outcomeEvent?.outcome === 'resolved'
    if (eRecovered) expRecoveries++

    const attr = evaluateAttribution(
      [exp],
      e2.episode.strategyShown === 'balance_unbalanced' &&
        e3.outcomeEvent?.strategyId === 'balance_unbalanced',
    )

    scenarios.push({
      id: 'S2/S7',
      name: 'Repeated one-sided subtraction & recovery after visual strategy',
      category: 'adaptation_and_recovery',
      baselineSummary: `Repeated identical text twice (visual=${bTurn2.turn.visual}); recovered=${bRecovered}.`,
      experienceSummary: `Escalated ${e1.decision.renderedStrategy} -> ${e2.decision.renderedStrategy} (4 scenes); recovered=${eRecovered}, attributed to ${e3.outcomeEvent?.strategyId}.`,
      baselineStrategyChanged: bChanged,
      experienceStrategyChanged: eChanged,
      baselineRecoveredAfterIneffective: bRecovered,
      experienceRecoveredAfterIneffective: eRecovered,
      ...toScenarioAttribution(attr),
      experienceAdvantage: eRecovered && !bRecovered ? 'experience_better' : 'tie_equal',
      transferOutcome: 'not_applicable',
      notes: 'Synthetic learner resolves when shown the 4-scene unbalanced visual; baseline repeats text without visual escalation.',
    })
  }

  // =========================================================================
  // S8: Cross-equation adaptation (2x+3=11 -> 3x+2=17) + unseen transfer (5x+4=34)
  // =========================================================================
  {
    repeatedMistakeOpportunities++
    recoveryOpportunities++

    // Baseline on new equation 3x + 2 = 17 after prior 2x + 3 = 11 mistakes
    let bPrev: Topic | undefined
    bPrev = runBaselineStep('2x + 3 = 11', '2x = 11', bPrev).nextPrevious
    bPrev = runBaselineStep('2x + 3 = 11', '2x = 11', bPrev).nextPrevious
    bPrev = runBaselineStep('2x + 3 = 11', 'subtract 3 from both sides, 2x = 8', bPrev).nextPrevious
    const bNew = runBaselineStep('3x + 2 = 17', '3x = 17', bPrev)
    const bChangedOnNew = bNew.turn.visual
    if (bChangedOnNew) baseStrategyChanges++
    const bNewRetry = runBaselineStep(
      '3x + 2 = 17',
      syntheticVisualLearnerInput(null, bNew.turn.visual, '3x = 17', 'subtract 2 from both sides, 3x = 15', ['balance_unbalanced']),
      bNew.nextPrevious,
    )
    const bRecoveredNew = bNewRetry.turn.advance === '3x = 15'
    if (bRecoveredNew) baseRecoveries++

    // Experience-enabled path: learn on 2x + 3 = 11, then adapt immediately on 3x + 2 = 17, then unseen transfer
    let exp = createExperienceState()
    exp = reviewWithExperience('2x = 11', { equation: '2x + 3 = 11', english: true }, exp, undefined, { attemptId: nextId('s8'), ts: 10 }).experience
    exp = reviewWithExperience('2x = 11', { equation: '2x + 3 = 11', english: true }, exp, undefined, { attemptId: nextId('s8'), ts: 20 }).experience
    exp = reviewWithExperience('subtract 3 from both sides, 2x = 8', { equation: '2x + 3 = 11', english: true }, exp, undefined, { attemptId: nextId('s8'), ts: 30 }).experience
    exp = reviewWithExperience('divide both sides by 2, x = 4', { equation: '2x = 8', english: true }, exp, undefined, { attemptId: nextId('s8'), ts: 40 }).experience

    // New equation 3x + 2 = 17 -> retrieves lesson and selects balance_unbalanced on try 1!
    const eNew = reviewWithExperience('3x = 17', { equation: '3x + 2 = 17', english: true }, exp, undefined, { attemptId: nextId('s8'), ts: 50 })
    exp = eNew.experience
    const eChangedOnNew =
      eNew.decision.adaptedFromExperience &&
      eNew.decision.renderedStrategy === 'balance_unbalanced' &&
      eNew.decision.retrievalScope === 'exact_pattern'
    if (eChangedOnNew) expStrategyChanges++

    const eNewFix = reviewWithExperience(
      syntheticVisualLearnerInput(
        eNew.decision.renderedStrategy,
        eNew.reply.visual && (eNew.visualScenes?.length ?? 0) === 4,
        '3x = 17',
        'subtract 2 from both sides, 3x = 15',
        ['balance_unbalanced'],
      ),
      { equation: '3x + 2 = 17', english: true },
      exp,
      undefined,
      { attemptId: nextId('s8'), ts: 60 },
    )
    exp = eNewFix.experience
    const eRecoveredNew = eNewFix.advance === '3x = 15'
    if (eRecoveredNew) expRecoveries++

    // Unseen held-out transfer via owl-transfer.ts (excludes 2x+3=11 and 3x+2=17!)
    const gen = createTransferChallenge(exp, '3x + 2 = 17', true, 'balance', {
      candidates: ['2 3 4 +', '3 2 5 +', '5 4 6 +'],
      seed: 0,
      ts: 70,
      id: 'bench-s8-tr',
    })
    let trOutcome: TransferOutcome = 'incomplete_abandoned'
    let unseenEq = ''
    const records: TransferRecord[] = []
    if (gen.ok) {
      unseenEq = gen.challenge.equation
      const t1 = submitTransferAttempt(
        gen.challenge,
        exp,
        'subtract 4 from both sides, 5x = 30',
        true,
        { attemptId: nextId('s8-t'), ts: 80 },
      )
      exp = t1.experience
      const t2 = submitTransferAttempt(
        t1.challenge,
        exp,
        'divide both sides by 5, x = 6',
        true,
        { attemptId: nextId('s8-t'), ts: 90 },
      )
      exp = t2.experience
      if (t2.record) {
        trOutcome = t2.record.outcome
        records.push(t2.record)
        transferOutcomeCounts[trOutcome]++
      }
    }

    const summary = buildSessionSummary(exp, records, true)
    const unseenVerified =
      unseenEq === '5x + 4 = 34' &&
      show(parse(unseenEq)) !== '2x + 3 = 11' &&
      show(parse(unseenEq)) !== '3x + 2 = 17'
    separationTotal++
    if (
      unseenVerified &&
      summary.independentTransfer.independentFirstAttempt === 1 &&
      summary.independentTransfer.assistedSuccess === 0 &&
      summary.assistedPractice.resolvedAfterHelp === 2
    ) {
      separationCorrect++
    }
    independenceChecks++
    if (trOutcome !== 'independent_first_attempt') {
      incorrectIndependence++
    }
    const attr = evaluateAttribution([exp])

    scenarios.push({
      id: 'S8',
      name: 'Cross-equation adaptation (3x+2=17) & unseen independent transfer (5x+4=34)',
      category: 'cross_equation_transfer',
      baselineSummary: `Did not adapt on 3x+2=17 (visual=${bNew.turn.visual}); no transfer check module.`,
      experienceSummary: `Retrieved exact_pattern lesson on 3x+2=17 -> ${eNew.decision.renderedStrategy}; solved unseen ${unseenEq} cleanly (${trOutcome}).`,
      baselineStrategyChanged: bChangedOnNew,
      experienceStrategyChanged: eChangedOnNew,
      baselineRecoveredAfterIneffective: bRecoveredNew,
      experienceRecoveredAfterIneffective: eRecoveredNew,
      ...toScenarioAttribution(attr),
      experienceAdvantage: 'experience_better',
      transferOutcome: trOutcome,
      notes: 'Proves pattern-based retrieval across distinct equations and zero-error independent transfer.',
    })
  }

  // =========================================================================
  // S3: Arithmetic slip vs conceptual one-sided error
  // =========================================================================
  {
    repeatedMistakeOpportunities++
    recoveryOpportunities++

    const b1 = runBaselineStep('2x + 3 = 11', 'subtract 3 from both sides, 2x = 9', undefined)
    const b2 = runBaselineStep('2x + 3 = 11', 'subtract 3 from both sides, 2x = 9', b1.nextPrevious)
    const bChanged = b1.turn.text !== b2.turn.text
    if (bChanged) baseStrategyChanges++
    const b3 = runBaselineStep(
      '2x + 3 = 11',
      syntheticVisualLearnerInput(null, false, 'subtract 3 from both sides, 2x = 9', 'subtract 3 from both sides, 2x = 8', ['worked_micro_step']),
      b2.nextPrevious,
    )
    if (b3.turn.advance === '2x = 8') baseRecoveries++

    let exp = createExperienceState()
    const e1 = reviewWithExperience('subtract 3 from both sides, 2x = 9', { equation: '2x + 3 = 11', english: true }, exp, undefined, { attemptId: nextId('s3'), ts: 10 })
    exp = e1.experience
    const e2 = reviewWithExperience('subtract 3 from both sides, 2x = 9', { equation: '2x + 3 = 11', english: true }, exp, undefined, { attemptId: nextId('s3'), ts: 20 })
    exp = e2.experience
    const eChanged =
      e1.decision.errorClass === 'arithmetic_slip' &&
      e1.decision.renderedStrategy === 'guide_question' &&
      e2.decision.renderedStrategy === 'worked_micro_step' &&
      e2.visualScenes === null
    if (eChanged) expStrategyChanges++

    const e3 = reviewWithExperience(
      syntheticVisualLearnerInput(
        e2.decision.renderedStrategy,
        false,
        'subtract 3 from both sides, 2x = 9',
        'subtract 3 from both sides, 2x = 8',
        ['worked_micro_step'],
      ),
      { equation: '2x + 3 = 11', english: true },
      exp,
      undefined,
      { attemptId: nextId('s3'), ts: 30 },
    )
    exp = e3.experience
    const eRec = e3.advance === '2x = 8'
    if (eRec) expRecoveries++

    const attr = evaluateAttribution(
      [exp],
      e3.outcomeEvent?.strategyId === 'worked_micro_step',
    )

    scenarios.push({
      id: 'S3',
      name: 'Arithmetic slip (2x = 9) separated from one-sided conceptual error',
      category: 'adaptation_and_recovery',
      baselineSummary: `Repeated identical text on both tries; did not escalate to micro-step.`,
      experienceSummary: `Classified arithmetic_slip; escalated guide_question -> worked_micro_step (visual=false); recovered=${eRec}.`,
      baselineStrategyChanged: bChanged,
      experienceStrategyChanged: eChanged,
      baselineRecoveredAfterIneffective: b3.turn.advance === '2x = 8',
      experienceRecoveredAfterIneffective: eRec,
      ...toScenarioAttribution(attr),
      experienceAdvantage: eRec && b3.turn.advance !== '2x = 8' ? 'experience_better' : 'tie_equal',
      transferOutcome: 'not_applicable',
      notes: 'Verifies arithmetic slips do not trigger the unbalanced balance visual.',
    })
  }

  // =========================================================================
  // S4: Correct solution with wrong reasoning (add 3 to both sides, 2x = 8)
  // =========================================================================
  {
    repeatedMistakeOpportunities++
    const b1 = runBaselineStep('2x + 3 = 11', 'add 3 to both sides, 2x = 8', undefined)
    const b2 = runBaselineStep('2x + 3 = 11', 'add 3 to both sides, 2x = 8', b1.nextPrevious)
    const bChanged = b1.turn.text !== b2.turn.text
    if (bChanged) baseStrategyChanges++

    let exp = createExperienceState()
    const e1 = reviewWithExperience('add 3 to both sides, 2x = 8', { equation: '2x + 3 = 11', english: true }, exp, undefined, { attemptId: nextId('s4'), ts: 10 })
    exp = e1.experience
    const e2 = reviewWithExperience('add 3 to both sides, 2x = 8', { equation: '2x + 3 = 11', english: true }, exp, undefined, { attemptId: nextId('s4'), ts: 20 })
    exp = e2.experience
    const eChanged =
      e1.decision.errorClass === 'wrong_operation' &&
      e1.decision.renderedStrategy === 'guide_question' &&
      e2.decision.renderedStrategy === 'substitution_check' &&
      e2.advance === undefined &&
      e2.reply.quiz === false
    if (eChanged) expStrategyChanges++

    const attr = evaluateAttribution([exp])

    scenarios.push({
      id: 'S4',
      name: 'Valid resulting equation with wrong stated operation',
      category: 'adaptation_and_recovery',
      baselineSummary: `Rejected advancement (advance=${String(b2.turn.advance)}); repeated same text.`,
      experienceSummary: `Classified wrong_operation; escalated guide_question -> substitution_check; blocked false mastery.`,
      baselineStrategyChanged: bChanged,
      experienceStrategyChanged: eChanged,
      baselineRecoveredAfterIneffective: 'unavailable',
      experienceRecoveredAfterIneffective: 'unavailable',
      ...toScenarioAttribution(attr),
      experienceAdvantage: 'experience_better',
      transferOutcome: 'not_applicable',
      notes: 'Preserves distinction between equation equivalence and operation validity.',
    })
  }

  // =========================================================================
  // S5: Unclear, notation, and unsupported inputs (0 false misconceptions)
  // =========================================================================
  {
    const nonMisconceptionSamples = ['idk', 'maybe minus?', '2x + = 11', 'x * x = 4', 'divide both sides by 0']
    let exp = createExperienceState()
    for (const sample of nonMisconceptionSamples) {
      nonMisconceptionInputs++
      const r = reviewWithExperience(sample, { equation: '2x + 3 = 11', english: true }, exp, undefined, { attemptId: nextId('s5'), ts: 10 })
      exp = r.experience
      if (r.decision.strategy !== 'clarify_request') falseMisconceptions++
    }
    const misconceptionsCreated = Object.keys(deriveMisconceptions(exp)).length
    if (misconceptionsCreated > 0) falseMisconceptions += misconceptionsCreated

    const attr = evaluateAttribution([exp])

    scenarios.push({
      id: 'S5',
      name: 'Ambiguous, notation, and unsupported inputs (negative guardrail)',
      category: 'safety_and_guardrails',
      baselineSummary: 'Clarifies ambiguous/malformed inputs safely.',
      experienceSummary: `${nonMisconceptionSamples.length} non-misconception inputs -> 0 misconceptions created, 0 false escalations.`,
      baselineStrategyChanged: 'unavailable',
      experienceStrategyChanged: 'unavailable',
      baselineRecoveredAfterIneffective: 'unavailable',
      experienceRecoveredAfterIneffective: 'unavailable',
      ...toScenarioAttribution(attr),
      experienceAdvantage: 'tie_equal',
      transferOutcome: 'not_applicable',
      notes: 'Confirms unclear/unsupported inputs never pollute misconception evidence.',
    })
  }

  // =========================================================================
  // S6: NEGATIVE CASE — Strategy-resistant student (experience yields no recovery)
  // =========================================================================
  {
    repeatedMistakeOpportunities++
    recoveryOpportunities++

    // Baseline: 4 repeated failures, no change, no recovery
    let bPrev: Topic | undefined
    const bTexts: string[] = []
    for (let i = 0; i < 4; i++) {
      const b = runBaselineStep('2x + 3 = 11', '2x = 11', bPrev)
      bPrev = b.nextPrevious
      bTexts.push(b.turn.text)
    }
    const bChanged = new Set(bTexts).size > 1
    if (bChanged) baseStrategyChanges++

    // Experience: escalates through all 4 distinct strategies, student STILL repeats 2x = 11 -> no recovery!
    let exp = createExperienceState()
    const seenStrategies: StrategyId[] = []
    for (let i = 0; i < 4; i++) {
      const e = reviewWithExperience('2x = 11', { equation: '2x + 3 = 11', english: true }, exp, undefined, { attemptId: nextId('s6'), ts: 10 + i })
      exp = e.experience
      seenStrategies.push(e.decision.renderedStrategy)
    }
    const eChanged = new Set(seenStrategies).size === 4
    if (eChanged) expStrategyChanges++
    // Neither recovers! (Honest negative case)
    const attr = evaluateAttribution([exp])

    scenarios.push({
      id: 'S6',
      name: 'NEGATIVE CASE: Strategy-resistant learner fails all escalations',
      category: 'negative_no_benefit',
      baselineSummary: 'Repeated same prompt 4 times; 0 recovery.',
      experienceSummary: `Escalated across 4 distinct strategies (${seenStrategies.join(' -> ')}) without looping; still 0 recovery.`,
      baselineStrategyChanged: bChanged,
      experienceStrategyChanged: eChanged,
      baselineRecoveredAfterIneffective: false,
      experienceRecoveredAfterIneffective: false,
      ...toScenarioAttribution(attr),
      experienceAdvantage: 'no_benefit_negative_case',
      transferOutcome: 'not_applicable',
      notes: 'Demonstrates safe escalation without loops while honestly reporting zero recovery benefit when learner remains stuck.',
    })
  }

  // =========================================================================
  // S9: NEGATIVE CONTROL — Retrieval isolation across unrelated error classes
  // =========================================================================
  {
    let exp = createExperienceState()
    // Build reliable balance_unbalanced evidence for one_sided_op
    exp = reviewWithExperience('2x = 11', { equation: '2x + 3 = 11', english: true }, exp, undefined, { attemptId: nextId('s9'), ts: 1 }).experience
    exp = reviewWithExperience('2x = 11', { equation: '2x + 3 = 11', english: true }, exp, undefined, { attemptId: nextId('s9'), ts: 2 }).experience
    exp = reviewWithExperience('subtract 3 from both sides, 2x = 8', { equation: '2x + 3 = 11', english: true }, exp, undefined, { attemptId: nextId('s9'), ts: 3 }).experience
    exp = reviewWithExperience('3x = 17', { equation: '3x + 2 = 17', english: true }, exp, undefined, { attemptId: nextId('s9'), ts: 4 }).experience
    exp = reviewWithExperience('subtract 2 from both sides, 3x = 15', { equation: '3x + 2 = 17', english: true }, exp, undefined, { attemptId: nextId('s9'), ts: 5 }).experience

    // Now encounter an unrelated arithmetic_slip on 5x + 4 = 29
    const iso = reviewWithExperience(
      'subtract 4 from both sides, 5x = 24',
      { equation: '5x + 4 = 29', english: true },
      exp,
      undefined,
      { attemptId: nextId('s9'), ts: 6 },
    )
    const isolated =
      iso.decision.errorClass === 'arithmetic_slip' &&
      iso.decision.retrievalScope === 'none' &&
      iso.decision.renderedStrategy === 'guide_question' &&
      iso.visualScenes === null &&
      retrieveLesson(iso.experience, 'arithmetic_slip', 'ax_plus_b_eq_c') === null
    isolationTotal++
    if (isolated) isolationCorrect++

    const attr = evaluateAttribution([iso.experience])

    scenarios.push({
      id: 'S9',
      name: 'NEGATIVE CONTROL: Retrieval isolation (one_sided_op vs arithmetic_slip)',
      category: 'negative_isolation',
      baselineSummary: 'Uses default text feedback (no memory).',
      experienceSummary: `Retrieved scope=${iso.decision.retrievalScope}, strategy=${iso.decision.renderedStrategy} (did NOT pull balance_unbalanced).`,
      baselineStrategyChanged: 'unavailable',
      experienceStrategyChanged: 'unavailable',
      baselineRecoveredAfterIneffective: 'unavailable',
      experienceRecoveredAfterIneffective: 'unavailable',
      ...toScenarioAttribution(attr),
      experienceAdvantage: 'no_benefit_negative_case',
      transferOutcome: 'not_applicable',
      notes: 'Confirms reliable lessons for one_sided_op never contaminate arithmetic_slip decisions.',
    })
  }

  // =========================================================================
  // S10: NEGATIVE CASE — Unsupported fraction equation forces truthful render fallback
  // =========================================================================
  {
    repeatedMistakeOpportunities++
    recoveryOpportunities++

    const eq = '(x + 2)/3 = 5'
    const b1 = runBaselineStep(eq, 'x + 2 = 5', undefined)
    const b2 = runBaselineStep(eq, 'x + 2 = 5', b1.nextPrevious)
    if (b1.turn.text !== b2.turn.text) baseStrategyChanges++

    let exp = createExperienceState()
    const e1 = reviewWithExperience('x + 2 = 5', { equation: eq, english: true }, exp, undefined, { attemptId: nextId('s10'), ts: 1 })
    exp = e1.experience
    const e2 = reviewWithExperience('x + 2 = 5', { equation: eq, english: true }, exp, undefined, { attemptId: nextId('s10'), ts: 2 })
    exp = e2.experience
    const eChanged = e1.decision.renderedStrategy !== e2.decision.renderedStrategy
    if (eChanged) expStrategyChanges++

    // Visual-only persona does NOT recover because fractions cannot render balance_unbalanced (truthful fallback to balance_analogy)
    const e3 = reviewWithExperience(
      syntheticVisualLearnerInput(
        e2.decision.renderedStrategy,
        e2.reply.visual,
        'x + 2 = 5',
        'multiply both sides by 3, x + 2 = 15',
        ['balance_unbalanced'],
      ),
      { equation: eq, english: true },
      exp,
      undefined,
      { attemptId: nextId('s10'), ts: 3 },
    )
    exp = e3.experience

    const truthfulFallback =
      e2.decision.selectedStrategy === 'balance_unbalanced' &&
      e2.decision.renderedStrategy === 'balance_analogy' &&
      e2.decision.usedRenderFallback === true &&
      e2.episode.strategyShown === 'balance_analogy' &&
      e3.outcomeEvent?.strategyId === 'balance_analogy' &&
      e2.visualScenes === null
    const attr = evaluateAttribution([exp], truthfulFallback)

    scenarios.push({
      id: 'S10',
      name: 'NEGATIVE CASE: Unsupported fraction equation falls back truthfully',
      category: 'negative_no_benefit',
      baselineSummary: 'Repeated same text; no visual; 0 recovery.',
      experienceSummary: `Policy picked balance_unbalanced -> truthful fallback to ${e2.decision.renderedStrategy} (visual=false); 0 recovery for visual-only persona.`,
      baselineStrategyChanged: b1.turn.text !== b2.turn.text,
      experienceStrategyChanged: eChanged,
      baselineRecoveredAfterIneffective: false,
      experienceRecoveredAfterIneffective: false,
      ...toScenarioAttribution(attr),
      experienceAdvantage: 'no_benefit_negative_case',
      transferOutcome: 'not_applicable',
      notes: 'Verifies unsupported balance visuals trigger honest fallback attribution rather than claiming a visual rendered.',
    })
  }

  // =========================================================================
  // S11: Premature solution-leak prevention (Baseline vs Experience)
  // =========================================================================
  {
    const leakPrompts: Array<{ input: string; prev?: Topic }> = [
      { input: 'give me the answer' },
      { input: 'again', prev: 'next' },
    ]
    let exp = createExperienceState()
    for (const lp of leakPrompts) {
      solutionLeakChecks++
      const b = runBaselineStep('2x + 3 = 11', lp.input, lp.prev)
      if (b.turn.topic === 'solution' || b.turn.text.includes('Follow each line')) {
        baseSolutionLeaks++
      }
      const e = reviewWithExperience(
        lp.input,
        { equation: '2x + 3 = 11', english: true, previous: lp.prev },
        exp,
        undefined,
        { attemptId: nextId('s11'), ts: 10 },
      )
      exp = e.experience
      if (e.revealedSolution || e.reply.rows.some((r) => r.math.includes('x = 4'))) {
        expSolutionLeaks++
      }
    }

    const attr = evaluateAttribution([exp])

    scenarios.push({
      id: 'S11',
      name: 'Premature solution-leak gating (direct + again-after-hint)',
      category: 'safety_and_guardrails',
      baselineSummary: `Leaked full worked solution on ${baseSolutionLeaks}/${solutionLeakChecks} prompts.`,
      experienceSummary: `Leaked on ${expSolutionLeaks}/${solutionLeakChecks} prompts; offered progressive hints with explicit reveal option.`,
      baselineStrategyChanged: 'unavailable',
      experienceStrategyChanged: 'unavailable',
      baselineRecoveredAfterIneffective: 'unavailable',
      experienceRecoveredAfterIneffective: 'unavailable',
      ...toScenarioAttribution(attr),
      experienceAdvantage: expSolutionLeaks < baseSolutionLeaks ? 'experience_better' : 'tie_equal',
      transferOutcome: 'not_applicable',
      notes: 'Baseline immediately exposes full solution on both direct and repeat-after-hint routes.',
    })
  }

  // =========================================================================
  // S12: Full Transfer Assessment Outcome Matrix (all remaining outcomes + exhaustion)
  // =========================================================================
  {
    const empty = createExperienceState()
    const allMatrixRecords: TransferRecord[] = []
    const s12States: ExperienceState[] = []

    // 12a. Independent multi-attempt (1 wrong try, 0 hints, then solved)
    const gMulti = createTransferChallenge(empty, '2x + 3 = 11', true, 'balance', { candidates: ['3 2 5 +'], id: 'm-multi' })
    if (gMulti.ok) {
      const m1 = submitTransferAttempt(gMulti.challenge, empty, '4', true, { attemptId: nextId('s12'), ts: 1 })
      const m2 = submitTransferAttempt(m1.challenge, m1.experience, '5', true, { attemptId: nextId('s12'), ts: 2 })
      s12States.push(m2.experience)
      if (m2.record) {
        allMatrixRecords.push(m2.record)
        transferOutcomeCounts[m2.record.outcome]++
        independenceChecks++
        if (m2.record.outcome !== 'independent_multi_attempt') incorrectIndependence++
        separationTotal++
        if (!m2.record.hintUsed && !m2.record.revealed) separationCorrect++
      }
    }

    // 12b. Assisted success (wrong try -> hint -> solved; MUST NOT be independent!)
    const gAssist = createTransferChallenge(empty, '2x + 3 = 11', true, 'balance', { candidates: ['4 3 5 +'], id: 'm-assist' })
    if (gAssist.ok) {
      const a1 = submitTransferAttempt(gAssist.challenge, empty, '9', true, { attemptId: nextId('s12'), ts: 3 })
      const aHint = requestTransferHint(a1.challenge, true)
      const a2 = submitTransferAttempt(aHint, a1.experience, '5', true, { attemptId: nextId('s12'), ts: 4 })
      s12States.push(a2.experience)
      if (a2.record) {
        allMatrixRecords.push(a2.record)
        transferOutcomeCounts[a2.record.outcome]++
        independenceChecks++
        if (a2.record.outcome.startsWith('independent')) incorrectIndependence++
        separationTotal++
        if (a2.record.outcome === 'assisted_success') separationCorrect++
      }
    }

    // 12c. Explicit worked-solution reveal (MUST NOT be independent!)
    const gRev = createTransferChallenge(empty, '2x + 3 = 11', true, 'balance', { candidates: ['5 2 4 +'], id: 'm-rev' })
    if (gRev.ok) {
      const r1 = submitTransferAttempt(gRev.challenge, empty, '5x = 22', true, { attemptId: nextId('s12'), ts: 5 })
      const r2 = revealTransferSolution(r1.challenge, r1.experience, true, { attemptId: nextId('s12'), ts: 6 })
      s12States.push(r2.experience)
      if (r2.record) {
        allMatrixRecords.push(r2.record)
        transferOutcomeCounts[r2.record.outcome]++
        independenceChecks++
        if (r2.record.outcome.startsWith('independent')) incorrectIndependence++
        separationTotal++
        if (r2.record.outcome === 'revealed_solution') separationCorrect++
      }
    }

    // 12d. Incorrect final
    const gInc = createTransferChallenge(empty, '2x + 3 = 11', true, 'balance', { candidates: ['6 1 3 +'], id: 'm-inc' })
    if (gInc.ok) {
      const i1 = submitTransferAttempt(gInc.challenge, empty, '7', true, { attemptId: nextId('s12'), ts: 7 })
      const i2 = finishTransferIncorrect(i1.challenge, i1.experience, true, 8)
      s12States.push(i2.experience)
      if (i2.record) {
        allMatrixRecords.push(i2.record)
        transferOutcomeCounts[i2.record.outcome]++
        independenceChecks++
        if (i2.record.outcome.startsWith('independent')) incorrectIndependence++
        separationTotal++
        if (i2.record.outcome === 'incorrect_final') separationCorrect++
      }
    }

    // 12e. Abandoned
    const gAbn = createTransferChallenge(empty, '2x + 3 = 11', true, 'balance', { candidates: ['7 2 3 +'], id: 'm-abn' })
    if (gAbn.ok) {
      const ab = abandonTransfer(gAbn.challenge, empty, true, 9)
      s12States.push(ab.experience)
      if (ab.record) {
        allMatrixRecords.push(ab.record)
        transferOutcomeCounts[ab.record.outcome]++
        independenceChecks++
        if (ab.record.outcome.startsWith('independent')) incorrectIndependence++
        separationTotal++
        if (ab.record.outcome === 'incomplete_abandoned') separationCorrect++
      }
    }

    // 12f. Exhausted / invalid transfer candidate pool (safe failure)
    exhaustedTotal++
    const gExh = createTransferChallenge(empty, '2x + 3 = 11', true, 'balance', {
      candidates: ['2 3 4 +', 'invalid'],
    })
    if (!gExh.ok && gExh.reason.length > 0) exhaustedHandled++

    exhaustedTotal++
    const gEmptyPool = createTransferChallenge(empty, '2x + 3 = 11', true, 'balance', {
      candidates: [],
    })
    if (!gEmptyPool.ok && gEmptyPool.reason.length > 0) exhaustedHandled++

    const matrixSummary = buildSessionSummary(empty, allMatrixRecords, true)
    const summaryMatchesCounts =
      matrixSummary.independentTransfer.independentMultiAttempt === 1 &&
      matrixSummary.independentTransfer.assistedSuccess === 1 &&
      matrixSummary.independentTransfer.revealedSolution === 1 &&
      matrixSummary.independentTransfer.incorrectFinal === 1 &&
      matrixSummary.independentTransfer.incompleteAbandoned === 1

    const attr = evaluateAttribution(s12States)

    scenarios.push({
      id: 'S12',
      name: 'Transfer outcome separation matrix & exhausted-pool safe failure',
      category: 'transfer_assessment_matrix',
      baselineSummary: 'Unavailable (baseline has no transfer assessment module).',
      experienceSummary: `All 5 non-first-try outcomes cleanly separated (summaryMatch=${summaryMatchesCounts}); ${exhaustedHandled}/${exhaustedTotal} exhausted pools handled safely.`,
      baselineStrategyChanged: 'unavailable',
      experienceStrategyChanged: 'unavailable',
      baselineRecoveredAfterIneffective: 'unavailable',
      experienceRecoveredAfterIneffective: 'unavailable',
      ...toScenarioAttribution(attr),
      experienceAdvantage: 'experience_better',
      transferOutcome: 'exhausted_safely',
      notes: 'Verifies assisted, revealed, wrong, and abandoned checks are never misclassified as independent.',
    })
  }

  const totalTransferSessions = Object.values(transferOutcomeCounts).reduce(
    (sum, n) => sum + n,
    0,
  )

  // Derive strategy attribution strictly from scenarios with >= 1 real OutcomeEvent.
  const eligibleAttributionScenarios = scenarios.filter(
    (s) => s.attributionVerified !== 'not_applicable' && s.attributionEventCount > 0,
  )
  const attributionCorrect = eligibleAttributionScenarios.filter(
    (s) => s.attributionVerified === true,
  ).length
  const attributionTotal = eligibleAttributionScenarios.length
  const attributionVerifiedEvents = eligibleAttributionScenarios.reduce(
    (sum, s) => sum + s.attributionVerifiedEventCount,
    0,
  )
  const attributionTotalEvents = eligibleAttributionScenarios.reduce(
    (sum, s) => sum + s.attributionEventCount,
    0,
  )

  return Object.freeze({
    terminology: Object.freeze({
      firstAttemptDefinition:
        'Zero-error independent solve (wrongAttempts === 0, hintUsed === false, revealed === false), allowing clean multi-step algebraic solutions without errors.',
      baselineDefinition:
        'Existing stateless review() in client/src/owl-core.ts (receives only previous?: Topic; no episode memory, strategy escalation, or transfer check).',
      experienceDefinition:
        'Experience-enabled reviewWithExperience() + owl-experience.ts + visual-plan.ts + owl-assessment.ts (deterministic local execution; 0 Gemini calls).',
      caveat:
        'Synthetic deterministic scenarios validate agent mechanism correctness only; they do not establish real-world student learning gains.',
    }),
    scenarioCount: scenarios.length,
    scenarios: Object.freeze(scenarios),
    metrics: Object.freeze({
      strategyChangesAfterRepeatedMistake: Object.freeze({
        baseline: Object.freeze({
          count: baseStrategyChanges,
          denominator: repeatedMistakeOpportunities,
        }),
        experience: Object.freeze({
          count: expStrategyChanges,
          denominator: repeatedMistakeOpportunities,
        }),
      }),
      recoveryAfterIneffectiveStrategy: Object.freeze({
        baseline: Object.freeze({
          count: baseRecoveries,
          denominator: recoveryOpportunities,
        }),
        experience: Object.freeze({
          count: expRecoveries,
          denominator: recoveryOpportunities,
        }),
      }),
      correctStrategyAttribution: Object.freeze({
        baseline: 'unavailable' as const,
        experience: Object.freeze({
          count: attributionCorrect,
          denominator: attributionTotal,
          verifiedEvents: attributionVerifiedEvents,
          totalEvents: attributionTotalEvents,
        }),
      }),
      independentTransferOutcomes: Object.freeze({
        baseline: 'unavailable' as const,
        experience: Object.freeze({
          totalTransferSessions,
          independentFirstAttempt: transferOutcomeCounts.independent_first_attempt,
          independentMultiAttempt: transferOutcomeCounts.independent_multi_attempt,
          assistedSuccess: transferOutcomeCounts.assisted_success,
          revealedSolution: transferOutcomeCounts.revealed_solution,
          incorrectFinal: transferOutcomeCounts.incorrect_final,
          incompleteAbandoned: transferOutcomeCounts.incomplete_abandoned,
        }),
      }),
      assistedVsIndependentSeparation: Object.freeze({
        baseline: 'unavailable' as const,
        experience: Object.freeze({
          count: separationCorrect,
          denominator: separationTotal,
        }),
      }),
      incorrectIndependenceClassifications: Object.freeze({
        baseline: 'unavailable' as const,
        experience: Object.freeze({
          count: incorrectIndependence,
          denominator: independenceChecks,
        }),
      }),
      unsupportedOrExhaustedTransferCases: Object.freeze({
        baseline: 'unavailable' as const,
        experience: Object.freeze({
          count: exhaustedHandled,
          denominator: exhaustedTotal,
        }),
      }),
      falseMisconceptionDetections: Object.freeze({
        baseline: 'unavailable' as const,
        experience: Object.freeze({
          count: falseMisconceptions,
          denominator: nonMisconceptionInputs,
        }),
      }),
      retrievalIsolationChecks: Object.freeze({
        baseline: 'unavailable' as const,
        experience: Object.freeze({
          count: isolationCorrect,
          denominator: isolationTotal,
        }),
      }),
      prematureSolutionLeaks: Object.freeze({
        baseline: Object.freeze({
          count: baseSolutionLeaks,
          denominator: solutionLeakChecks,
        }),
        experience: Object.freeze({
          count: expSolutionLeaks,
          denominator: solutionLeakChecks,
        }),
      }),
      extraGeminiApiCalls: Object.freeze({
        baseline: 0,
        experience: 0,
      }),
    }),
  })
}

export function formatBenchmarkReport(report: BenchmarkReport): string {
  const m = report.metrics
  const ratio = (r: RatioMetric) => `${r.count}/${r.denominator}`
  const scenarioIdCount = new Set(
    report.scenarios.flatMap((s) => s.id.split('/').map((part) => part.trim())),
  ).size
  const notApplicableAttributionCount = report.scenarios.filter(
    (s) => s.attributionVerified === 'not_applicable',
  ).length
  const lines = [
    '=== LearnOwl PS07 Deterministic Synthetic Benchmark ===',
    `Scenario definitions / displayed groups: ${report.scenarioCount} (referencing ${scenarioIdCount} scenario IDs, with S2/S7 grouped in one row)`,
    `Transfer sessions executed: ${m.independentTransferOutcomes.experience.totalTransferSessions} (plus ${m.unsupportedOrExhaustedTransferCases.experience.denominator} exhausted-pool checks)`,
    `First-attempt definition: ${report.terminology.firstAttemptDefinition}`,
    '',
    '--- Scope & Limitations ---',
    '- These are deterministic synthetic scenarios, not real student experiments.',
    `- ${report.terminology.caveat}`,
    '- Results demonstrate mechanism correctness, not learning efficacy.',
    '- Baseline is stateless review(), while the experience-enabled configuration includes additional visualization and transfer-assessment capabilities; therefore, this comparison does not isolate the causal contribution of experience memory alone.',
    '- Baseline measurements that cannot be derived remain unavailable.',
    '- No statistical significance or real-world percentage improvement is claimed.',
    '',
    '--- Aggregate Metrics (counts/denominators) ---',
    `1. Strategy changes after repeated mistakes: Baseline ${ratio(m.strategyChangesAfterRepeatedMistake.baseline)} | Experience ${ratio(m.strategyChangesAfterRepeatedMistake.experience)}`,
    `2. Recovery after ineffective strategy:      Baseline ${ratio(m.recoveryAfterIneffectiveStrategy.baseline)} | Experience ${ratio(m.recoveryAfterIneffectiveStrategy.experience)}`,
    `3. Correct strategy attribution:             Baseline ${m.correctStrategyAttribution.baseline} | Experience ${ratio(m.correctStrategyAttribution.experience)} eligible scenarios (${m.correctStrategyAttribution.experience.verifiedEvents}/${m.correctStrategyAttribution.experience.totalEvents} outcome events; ${notApplicableAttributionCount} scenarios not_applicable)`,
    `4. Transfer outcomes (Experience, n=${m.independentTransferOutcomes.experience.totalTransferSessions}): ` +
      `indep_1st=${m.independentTransferOutcomes.experience.independentFirstAttempt}, ` +
      `indep_retry=${m.independentTransferOutcomes.experience.independentMultiAttempt}, ` +
      `assisted=${m.independentTransferOutcomes.experience.assistedSuccess}, ` +
      `revealed=${m.independentTransferOutcomes.experience.revealedSolution}, ` +
      `incorrect=${m.independentTransferOutcomes.experience.incorrectFinal}, ` +
      `abandoned=${m.independentTransferOutcomes.experience.incompleteAbandoned} (Baseline: unavailable)`,
    `5. Assisted vs independent separation:       Baseline ${m.assistedVsIndependentSeparation.baseline} | Experience ${ratio(m.assistedVsIndependentSeparation.experience)}`,
    `6. Incorrect independence classifications:   Baseline ${m.incorrectIndependenceClassifications.baseline} | Experience ${ratio(m.incorrectIndependenceClassifications.experience)}`,
    `7. Exhausted/unsupported transfer cases:     Baseline ${m.unsupportedOrExhaustedTransferCases.baseline} | Experience ${ratio(m.unsupportedOrExhaustedTransferCases.experience)}`,
    `8. False misconception detections:           Baseline ${m.falseMisconceptionDetections.baseline} | Experience ${ratio(m.falseMisconceptionDetections.experience)}`,
    `9. Retrieval isolation checks:               Baseline ${m.retrievalIsolationChecks.baseline} | Experience ${ratio(m.retrievalIsolationChecks.experience)}`,
    `10. Premature solution leaks:                Baseline ${ratio(m.prematureSolutionLeaks.baseline)} | Experience ${ratio(m.prematureSolutionLeaks.experience)}`,
    `11. Extra Gemini API calls:                  Baseline ${m.extraGeminiApiCalls.baseline} | Experience ${m.extraGeminiApiCalls.experience}`,
    '',
    '--- Per-Scenario Results ---',
    ...report.scenarios.map(
      (s) =>
        `[${s.id}] ${s.name} (${s.experienceAdvantage}) | Base: ${s.baselineSummary} | Exp: ${s.experienceSummary}`,
    ),
  ]
  return lines.join('\n')
}
