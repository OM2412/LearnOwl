import { finished, parse, show, solution } from './algebra'
import {
  classifyAttempt,
  detectEquationPattern,
  isMisconceptionClass,
  recordAssistedReveal,
  recordExperience,
  summarizeExperience,
  type EquationPattern,
  type ExperienceState,
  type MisconceptionErrorClass,
  type StrategyId,
} from './owl-experience'
import { solveRows, type Row } from './owl-dialogue'
import { transfer } from './owl-transfer'
import type { Topic } from './owl-intents'

export type TransferOutcome =
  | 'independent_first_attempt'
  | 'independent_multi_attempt'
  | 'assisted_success'
  | 'revealed_solution'
  | 'incorrect_final'
  | 'incomplete_abandoned'

export type TransferStatus = 'active' | 'completed' | 'abandoned'

export type TransferChallenge = Readonly<{
  id: string
  topic: Topic
  pattern: EquationPattern
  equation: string
  canonicalEquation: string
  task: string
  clue: string
  expectedAnswer: string
  currentEquation: string
  attempts: number
  wrongAttempts: number
  hintsLocked: boolean
  hintUsed: boolean
  revealed: boolean
  status: TransferStatus
  outcome: TransferOutcome | null
  feedback: string
  revealedRows: readonly Row[]
  startedAt: number
}>

export type TransferRecord = Readonly<{
  id: string
  topic: Topic
  pattern: EquationPattern
  equation: string
  canonicalEquation: string
  attempts: number
  wrongAttempts: number
  hintUsed: boolean
  revealed: boolean
  outcome: TransferOutcome
  completedAt: number
}>

export type TransferGenerationResult =
  | Readonly<{ ok: true; challenge: TransferChallenge }>
  | Readonly<{ ok: false; reason: string }>

export type TransferStepResult = Readonly<{
  challenge: TransferChallenge
  experience: ExperienceState
  record: TransferRecord | null
}>

export type SessionSummaryView = Readonly<{
  hasActivity: boolean
  conceptsPractised: readonly string[]
  mistakesEncountered: readonly Readonly<{ label: string; count: number }>[]
  strategiesShown: readonly string[]
  strategiesHelped: readonly string[]
  assistedPractice: Readonly<{
    verifiedSteps: number
    assistedSteps: number
    resolvedAfterHelp: number
    revealsCount: number
  }>
  independentTransfer: Readonly<{
    totalRecorded: number
    independentFirstAttempt: number
    independentMultiAttempt: number
    assistedSuccess: number
    revealedSolution: number
    incorrectFinal: number
    incompleteAbandoned: number
    items: readonly Readonly<{
      equation: string
      concept: string
      outcome: TransferOutcome
      outcomeLabel: string
      attempts: number
    }>[]
  }>
  unresolvedConcepts: readonly string[]
  nextRecommendation: string
  sessionNotice: string
}>

export type TransferGeneratorOptions = {
  seed?: number
  excludeEquations?: readonly string[]
  candidates?: readonly string[]
  ts?: number
  id?: string
}

const DEFAULT_CANDIDATE_PARAMS: readonly string[] = Object.freeze(
  (() => {
    const list: string[] = []
    const aVals = [3, 5, 4, 7, 6, 8, 9, 2]
    const bVals = [2, 4, 5, 3, 7, 6, 8, 9, 1]
    const xVals = [5, 3, 6, 4, 7, 2, 8, 9]
    for (let i = 0; i < 48; i++) {
      const a = aVals[i % aVals.length]
      const b = bVals[(i * 3 + Math.floor(i / aVals.length)) % bVals.length]
      const x = xVals[(i * 5 + Math.floor(i / 4)) % xVals.length]
      const sign = i % 2 === 0 ? '+' : '-'
      list.push(`${a} ${b} ${x} ${sign}`)
    }
    return list
  })(),
)

export function mapPatternToTransferTopic(
  pattern: EquationPattern | null,
  fallbackTopic: Topic = 'balance',
): Topic {
  switch (pattern) {
    case 'ax_plus_b_eq_c':
    case 'ax_minus_b_eq_c':
      return 'balance'
    case 'ax_eq_c':
      return 'divide'
    case 'brackets':
      return 'brackets'
    case 'fraction':
      return 'fraction'
    case 'var_both_sides':
      return 'next'
    default:
      if (fallbackTopic === 'zero' || fallbackTopic === 'cancel') {
        return 'balance'
      }
      return fallbackTopic
  }
}

export function inferTargetTransferSkill(
  state: ExperienceState,
  currentEquation: string,
  fallbackTopic: Topic = 'balance',
): { topic: Topic; pattern: EquationPattern } {
  // Prefer the most recently encountered misconception pattern so transfer tests the exact practised skill.
  for (let i = state.episodes.length - 1; i >= 0; i--) {
    const ep = state.episodes[i]
    if (isMisconceptionClass(ep.errorClass) && ep.pattern !== 'special_cancel') {
      return {
        topic: mapPatternToTransferTopic(ep.pattern, fallbackTopic),
        pattern: ep.pattern,
      }
    }
  }

  // Otherwise match the current equation's structural pattern.
  try {
    const pattern = detectEquationPattern(currentEquation)
    return {
      topic: mapPatternToTransferTopic(pattern, fallbackTopic),
      pattern,
    }
  } catch {
    return {
      topic: mapPatternToTransferTopic(null, fallbackTopic),
      pattern: 'ax_plus_b_eq_c',
    }
  }
}

function collectSeenEquations(
  state: ExperienceState,
  extra: readonly string[] = [],
): Set<string> {
  const seen = new Set<string>()
  for (const ep of state.episodes) {
    seen.add(ep.canonicalEquation)
  }
  for (const eq of extra) {
    try {
      seen.add(show(parse(eq)))
    } catch {
      const trimmed = eq.trim()
      if (trimmed) seen.add(trimmed)
    }
  }
  return seen
}

export function createTransferChallenge(
  state: ExperienceState,
  currentEquation: string,
  en: boolean,
  fallbackTopic: Topic = 'balance',
  options: TransferGeneratorOptions = {},
): TransferGenerationResult {
  const say = (a: string, b: string) => (en ? a : b)
  const { topic, pattern } = inferTargetTransferSkill(
    state,
    currentEquation,
    fallbackTopic,
  )
  const seen = collectSeenEquations(state, [
    currentEquation,
    ...(options.excludeEquations ?? []),
  ])

  const pool = options.candidates ?? DEFAULT_CANDIDATE_PARAMS
  if (pool.length === 0) {
    return Object.freeze({
      ok: false,
      reason: say(
        'No unseen transfer question could be generated right now. Try practising another equation first.',
        'Abhi naya unseen sawaal tayyar nahi ho saka. Pehle ek aur equation practice karo.',
      ),
    })
  }

  const startOffset =
    typeof options.seed === 'number' && Number.isFinite(options.seed)
      ? Math.abs(Math.trunc(options.seed)) % pool.length
      : 0

  const preferredSign =
    pattern === 'ax_minus_b_eq_c'
      ? '-'
      : pattern === 'ax_plus_b_eq_c'
        ? '+'
        : null

  const orderedIndices: number[] = []
  for (let i = 0; i < pool.length; i++) {
    orderedIndices.push((startOffset + i) % pool.length)
  }

  // Prefer matching sign first (e.g. ax - b = c stays subtraction), then allow any unseen valid candidate.
  const passes: Array<(p: string) => boolean> = preferredSign
    ? [(p) => p.endsWith(preferredSign), () => true]
    : [() => true]

  for (const predicate of passes) {
    for (const idx of orderedIndices) {
      const params = pool[idx]
      if (!predicate(params)) continue
      try {
        const generated = transfer(topic, params, en)
        const eqText = generated.task.split('   →   ')[0].trim()
        const parsed = parse(eqText)
        const canonicalEquation = show(parsed)
        if (seen.has(canonicalEquation)) continue
        if (solution(parsed) !== generated.answer) continue

        const challengePattern = detectEquationPattern(eqText, parsed)
        const ts = options.ts ?? Date.now()
        return Object.freeze({
          ok: true,
          challenge: Object.freeze({
            id: options.id ?? `tr-${ts}-${idx}`,
            topic,
            pattern: challengePattern,
            equation: eqText,
            canonicalEquation,
            task: generated.task,
            clue: generated.clue,
            expectedAnswer: generated.answer,
            currentEquation: eqText,
            attempts: 0,
            wrongAttempts: 0,
            hintsLocked: true,
            hintUsed: false,
            revealed: false,
            status: 'active',
            outcome: null,
            feedback: '',
            revealedRows: Object.freeze([]),
            startedAt: ts,
          }),
        })
      } catch {
        // Skip invalid candidate params safely.
      }
    }
  }

  return Object.freeze({
    ok: false,
    reason: say(
      'All available transfer questions for this skill were already practised in this session. Reset the lesson or try another topic.',
      'Is skill ke sab available transfer sawaal is session mein ho chuke hain. Lesson reset karo ya doosra topic try karo.',
    ),
  })
}

const PLAIN_NUMBER_PATTERN =
  /^[+−–-]?(?:[0-9०-९]+(?:\.[0-9०-९]+)?|\.[0-9०-९]+)(?:\s*\/\s*[0-9०-९]+)?$/

function isPlainNumericAnswer(raw: string): boolean {
  return PLAIN_NUMBER_PATTERN.test(raw.trim())
}

function makeRecord(
  challenge: TransferChallenge,
  outcome: TransferOutcome,
  ts: number,
): TransferRecord {
  return Object.freeze({
    id: challenge.id,
    topic: challenge.topic,
    pattern: challenge.pattern,
    equation: challenge.equation,
    canonicalEquation: challenge.canonicalEquation,
    attempts: challenge.attempts,
    wrongAttempts: challenge.wrongAttempts,
    hintUsed: challenge.hintUsed,
    revealed: challenge.revealed,
    outcome,
    completedAt: ts,
  })
}

function classifySolvedOutcome(
  hintUsed: boolean,
  revealed: boolean,
  wrongAttempts: number,
): TransferOutcome {
  // Never count a revealed solution or hint-assisted solve as independent!
  if (revealed) return 'revealed_solution'
  if (hintUsed) return 'assisted_success'
  return wrongAttempts === 0
    ? 'independent_first_attempt'
    : 'independent_multi_attempt'
}

export function submitTransferAttempt(
  challenge: TransferChallenge,
  state: ExperienceState,
  rawInput: string,
  en: boolean,
  options: { attemptId?: string; ts?: number } = {},
): TransferStepResult {
  const say = (a: string, b: string) => (en ? a : b)
  const ts = options.ts ?? Date.now()
  if (challenge.status !== 'active') {
    return Object.freeze({ challenge, experience: state, record: null })
  }

  const trimmed = rawInput.trim()
  if (!trimmed) {
    return Object.freeze({
      challenge: Object.freeze({
        ...challenge,
        feedback: say(
          'Enter a step equation (like 3x = 15) or the final value of x.',
          'Agla step (jaise 3x = 15) ya x ki final value likho.',
        ),
      }),
      experience: state,
      record: null,
    })
  }

  const assistedSoFar = challenge.hintUsed || challenge.revealed
  const isNumeric = isPlainNumericAnswer(trimmed)
  const normalizedAttempt = isNumeric ? `x = ${trimmed}` : trimmed

  // Verify deterministically via algebra.ts and record in ExperienceState with phase: 'transfer'.
  const recorded = recordExperience(
    state,
    challenge.currentEquation,
    normalizedAttempt,
    {
      phase: 'transfer',
      assisted: assistedSoFar,
      attemptId: options.attemptId,
      ts,
    },
  )

  const nextAttempts = challenge.attempts + 1

  // Check if student reached the verified final solution via algebra.ts!
  let solvedFinal = false
  let advancedEquation: string | null = null
  const cls = classifyAttempt(challenge.currentEquation, normalizedAttempt)

  if (isNumeric) {
    try {
      const parsedAnswer = parse(`x = ${trimmed}`)
      solvedFinal =
        show(parsedAnswer).startsWith('x = ') &&
        solution(parsedAnswer) === challenge.expectedAnswer
    } catch {
      solvedFinal = false
    }
  } else if (
    cls.verdict === 'ok' &&
    cls.solutionPreserved === true &&
    (cls.errorClass === 'none' || cls.errorClass === 'incomplete_bridge')
  ) {
    // Check whether the submitted equation itself is already finished (e.g. x = 5) or an intermediate step (e.g. 3x = 15).
    const candidateEq = cls.nextEquation
    if (candidateEq) {
      const parsedNext = parse(candidateEq)
      if (finished(parsedNext) && solution(parsedNext) === challenge.expectedAnswer) {
        solvedFinal = true
      } else {
        advancedEquation = candidateEq
      }
    } else if (cls.errorClass === 'incomplete_bridge') {
      // Student wrote x = 5 directly on a two-step unseen transfer problem — verify via algebra.ts!
      try {
        const directParsed = parse(normalizedAttempt)
        if (
          finished(directParsed) &&
          solution(directParsed) === challenge.expectedAnswer
        ) {
          solvedFinal = true
        }
      } catch {
        solvedFinal = false
      }
    }
  }

  if (solvedFinal) {
    const outcome = classifySolvedOutcome(
      challenge.hintUsed,
      challenge.revealed,
      challenge.wrongAttempts,
    )
    const feedback =
      outcome === 'independent_first_attempt'
        ? say(
            `Correct! You solved ${challenge.equation} independently on your first try (x = ${challenge.expectedAnswer}).`,
            `Sahi! Tumne ${challenge.equation} ko bina hint ke pehli koshish mein solve kiya (x = ${challenge.expectedAnswer}).`,
          )
        : outcome === 'independent_multi_attempt'
          ? say(
              `Correct! You solved ${challenge.equation} without hints after retrying (x = ${challenge.expectedAnswer}).`,
              `Sahi! Tumne bina hint ke dobara koshish karke ${challenge.equation} solve kiya (x = ${challenge.expectedAnswer}).`,
            )
          : outcome === 'assisted_success'
            ? say(
                `Correct (with a hint): x = ${challenge.expectedAnswer}. Try another unseen question without hints next.`,
                `Sahi (hint ke saath): x = ${challenge.expectedAnswer}. Ab ek aur naya sawaal bina hint ke try karo.`,
              )
            : say(
                `Recorded as worked-solution reveal (x = ${challenge.expectedAnswer}). Try a fresh unseen question yourself next.`,
                `Yeh worked-solution reveal ke roop mein record hua (x = ${challenge.expectedAnswer}). Ab ek naya sawaal khud try karo.`,
              )

    const updated: TransferChallenge = Object.freeze({
      ...challenge,
      currentEquation: `x = ${challenge.expectedAnswer}`,
      attempts: nextAttempts,
      hintsLocked: false,
      status: 'completed',
      outcome,
      feedback,
    })
    return Object.freeze({
      challenge: updated,
      experience: recorded.state,
      record: makeRecord(updated, outcome, ts),
    })
  }

  if (advancedEquation) {
    const updated: TransferChallenge = Object.freeze({
      ...challenge,
      currentEquation: advancedEquation,
      attempts: nextAttempts,
      hintsLocked: false,
      feedback: say(
        `Valid step! Now continue from ${advancedEquation} to find x.`,
        `Sahi step! Ab ${advancedEquation} se aage badh kar x nikalo.`,
      ),
    })
    return Object.freeze({
      challenge: updated,
      experience: recorded.state,
      record: null,
    })
  }

  // Incorrect or unreadable attempt: unlock hints after initial try so stuck students are never trapped.
  const nextWrong = challenge.wrongAttempts + 1
  const errorMsg =
    cls.errorClass === 'one_sided_op'
      ? say(
          'That changed only one side of the equation. Check both sides and try again.',
          'Isse sirf ek side badli. Dono sides check karke phir try karo.',
        )
      : cls.errorClass === 'notation_issue' || cls.errorClass === 'unclear_input'
        ? say(
            'Enter a plain number for x or one clear equation step (like 3x = 15).',
            'x ke liye number likho ya ek clear equation step likho (jaise 3x = 15).',
          )
        : say(
            'Not quite yet. Recheck your operation on both sides and try again.',
            'Abhi sahi nahi hai. Dono sides par apna operation dobara check karo.',
          )

  const updated: TransferChallenge = Object.freeze({
    ...challenge,
    attempts: nextAttempts,
    wrongAttempts: nextWrong,
    hintsLocked: false,
    feedback: errorMsg,
  })
  return Object.freeze({
    challenge: updated,
    experience: recorded.state,
    record: null,
  })
}

export function requestTransferHint(
  challenge: TransferChallenge,
  en: boolean,
): TransferChallenge {
  const say = (a: string, b: string) => (en ? a : b)
  if (challenge.status !== 'active') return challenge
  if (challenge.hintsLocked) {
    return Object.freeze({
      ...challenge,
      feedback: say(
        'Hints are locked until you submit your first attempt.',
        'Pehli koshish bhejne tak hints locked hain.',
      ),
    })
  }
  return Object.freeze({
    ...challenge,
    hintUsed: true,
    feedback: `${say('Hint (marks this check as assisted): ', 'Hint (yeh check assisted mark hoga): ')}${challenge.clue}`,
  })
}

export function revealTransferSolution(
  challenge: TransferChallenge,
  state: ExperienceState,
  en: boolean,
  options: { attemptId?: string; ts?: number } = {},
): TransferStepResult {
  const say = (a: string, b: string) => (en ? a : b)
  const ts = options.ts ?? Date.now()
  if (challenge.status !== 'active') {
    return Object.freeze({ challenge, experience: state, record: null })
  }
  if (challenge.hintsLocked) {
    return Object.freeze({
      challenge: Object.freeze({
        ...challenge,
        feedback: say(
          'Try submitting your first attempt before revealing the worked steps.',
          'Poore steps dekhne se pehle apni pehli koshish bhejo.',
        ),
      }),
      experience: state,
      record: null,
    })
  }

  const rev = recordAssistedReveal(state, challenge.equation, {
    attemptId: options.attemptId,
    ts,
  })
  let rows: Row[]
  try {
    rows = solveRows(challenge.equation, en)
  } catch {
    rows = []
  }

  const updated: TransferChallenge = Object.freeze({
    ...challenge,
    revealed: true,
    hintUsed: true,
    status: 'completed',
    outcome: 'revealed_solution',
    revealedRows: Object.freeze(rows),
    feedback: say(
      'Worked steps shown (recorded as revealed, not independent). Try a fresh unseen question next.',
      'Poore steps dikhaye gaye (yeh independent nahi maana jayega). Agla naya sawaal khud try karo.',
    ),
  })
  return Object.freeze({
    challenge: updated,
    experience: rev.state,
    record: makeRecord(updated, 'revealed_solution', ts),
  })
}

export function finishTransferIncorrect(
  challenge: TransferChallenge,
  state: ExperienceState,
  en: boolean,
  ts: number = Date.now(),
): TransferStepResult {
  const say = (a: string, b: string) => (en ? a : b)
  if (challenge.status !== 'active') {
    return Object.freeze({ challenge, experience: state, record: null })
  }
  const outcome: TransferOutcome =
    challenge.attempts === 0 ? 'incomplete_abandoned' : 'incorrect_final'
  const updated: TransferChallenge = Object.freeze({
    ...challenge,
    status: outcome === 'incorrect_final' ? 'completed' : 'abandoned',
    outcome,
    feedback:
      outcome === 'incorrect_final'
        ? say(
            'Assessment ended without a verified solution. Review this concept and try another unseen question.',
            'Yeh check sahi solution ke bina khatam hua. Concept revise karke ek naya sawaal try karo.',
          )
        : say(
            'Transfer check exited before submitting an attempt.',
            'Transfer check bina koshish ke band kar diya gaya.',
          ),
  })
  return Object.freeze({
    challenge: updated,
    experience: state,
    record: makeRecord(updated, outcome, ts),
  })
}

export function abandonTransfer(
  challenge: TransferChallenge,
  state: ExperienceState,
  en: boolean,
  ts: number = Date.now(),
): TransferStepResult {
  const say = (a: string, b: string) => (en ? a : b)
  if (challenge.status !== 'active') {
    return Object.freeze({ challenge, experience: state, record: null })
  }
  const updated: TransferChallenge = Object.freeze({
    ...challenge,
    status: 'abandoned',
    outcome: 'incomplete_abandoned',
    feedback: say(
      'Transfer check left unfinished. You can start a fresh unseen question anytime.',
      'Transfer check adhoora chhoda gaya. Tum kabhi bhi naya sawaal shuru kar sakte ho.',
    ),
  })
  return Object.freeze({
    challenge: updated,
    experience: state,
    record: makeRecord(updated, 'incomplete_abandoned', ts),
  })
}

function labelPattern(pattern: EquationPattern, en: boolean): string {
  const map: Record<EquationPattern, [string, string]> = {
    ax_plus_b_eq_c: ['Two-step addition equations', 'Do-step addition equations'],
    ax_minus_b_eq_c: ['Two-step subtraction equations', 'Do-step subtraction equations'],
    ax_eq_c: ['Dividing by the coefficient of x', 'x ke coefficient se divide karna'],
    brackets: ['Equations with brackets', 'Brackets wali equations'],
    fraction: ['Equations with fractions', 'Fractions wali equations'],
    var_both_sides: ['Equations with x on both sides', 'Dono taraf x wali equations'],
    special_cancel: ['Special cases when x cancels', 'Special cases jab x cancel ho'],
    other: ['Linear equations in one variable', 'Ek variable ki linear equations'],
  }
  return map[pattern][en ? 0 : 1]
}

function labelMistake(errorClass: MisconceptionErrorClass, en: boolean): string {
  const map: Record<MisconceptionErrorClass, [string, string]> = {
    one_sided_op: ['Changing only one side', 'Sirf ek side badalna'],
    arithmetic_slip: ['Calculation slip', 'Calculation ki chhoti galti'],
    sign_error: ['Plus/minus sign flip', 'Plus/minus sign ki galti'],
    wrong_operation: ['Operation did not match the step', 'Operation aur step match nahi hue'],
    unchanged: ['Equation stayed unchanged', 'Equation wahi rahi'],
    incomplete_bridge: ['Skipped intermediate step', 'Beech ka step chhoot gaya'],
  }
  return map[errorClass][en ? 0 : 1]
}

function labelStrategy(strategy: StrategyId, en: boolean): string | null {
  const map: Partial<Record<StrategyId, [string, string]>> = {
    guide_question: ['Guiding question', 'Sochne wala sawaal'],
    balance_unbalanced: ['Balance scale visual', 'Balance scale visual'],
    balance_analogy: ['Equal-sharing marble analogy', 'Barabar baatne ki misaal'],
    worked_micro_step: ['Step-by-step setup hint', 'Chhota step setup hint'],
    division_grouping: ['Equal-groups visual', 'Barabar groups visual'],
    substitution_check: ['Operation check', 'Operation check'],
    simpler_example: ['Simpler warm-up example', 'Aasan warm-up example'],
  }
  const pair = map[strategy]
  return pair ? pair[en ? 0 : 1] : null
}

export function labelTransferOutcome(
  outcome: TransferOutcome,
  en: boolean,
): string {
  const map: Record<TransferOutcome, [string, string]> = {
    independent_first_attempt: [
      'Independent · first try',
      'Bina madad · pehli koshish',
    ],
    independent_multi_attempt: [
      'Independent · after retry',
      'Bina madad · dobara koshish mein',
    ],
    assisted_success: ['Solved with hint', 'Hint ke saath solve kiya'],
    revealed_solution: ['Worked steps revealed', 'Poore steps dekhe'],
    incorrect_final: ['Not solved yet', 'Abhi solve nahi hua'],
    incomplete_abandoned: ['Left unfinished', 'Adhoora chhoda'],
  }
  return map[outcome][en ? 0 : 1]
}

export function buildSessionSummary(
  experience: ExperienceState,
  transfers: readonly TransferRecord[],
  en: boolean,
): SessionSummaryView {
  const say = (a: string, b: string) => (en ? a : b)
  const raw = summarizeExperience(experience)

  const conceptsSet = new Set<string>()
  for (const ep of experience.episodes) {
    conceptsSet.add(labelPattern(ep.pattern, en))
  }
  for (const tr of transfers) {
    conceptsSet.add(labelPattern(tr.pattern, en))
  }

  const mistakesEncountered = Object.values(raw.misconceptions).map((m) =>
    Object.freeze({
      label: labelMistake(m.errorClass, en),
      count: m.observations,
    }),
  )

  const shownSet = new Set<string>()
  for (const ep of experience.episodes) {
    const label = labelStrategy(ep.strategyShown, en)
    if (label) shownSet.add(label)
  }

  const helpedSet = new Set<string>()
  for (const ev of experience.outcomes) {
    if (ev.outcome === 'resolved') {
      const label = labelStrategy(ev.strategyId, en)
      if (label) helpedSet.add(label)
    }
  }

  const unresolvedSet = new Set<string>()
  for (const m of Object.values(raw.misconceptions)) {
    if (m.confidence !== 'resolved') {
      unresolvedSet.add(labelMistake(m.errorClass, en))
    }
  }
  for (const tr of transfers) {
    if (
      tr.outcome === 'incorrect_final' ||
      tr.outcome === 'revealed_solution' ||
      tr.outcome === 'incomplete_abandoned'
    ) {
      unresolvedSet.add(labelPattern(tr.pattern, en))
    }
  }

  const transferCounts = {
    independentFirstAttempt: 0,
    independentMultiAttempt: 0,
    assistedSuccess: 0,
    revealedSolution: 0,
    incorrectFinal: 0,
    incompleteAbandoned: 0,
  }
  for (const tr of transfers) {
    if (tr.outcome === 'independent_first_attempt') {
      transferCounts.independentFirstAttempt++
    } else if (tr.outcome === 'independent_multi_attempt') {
      transferCounts.independentMultiAttempt++
    } else if (tr.outcome === 'assisted_success') {
      transferCounts.assistedSuccess++
    } else if (tr.outcome === 'revealed_solution') {
      transferCounts.revealedSolution++
    } else if (tr.outcome === 'incorrect_final') {
      transferCounts.incorrectFinal++
    } else {
      transferCounts.incompleteAbandoned++
    }
  }

  const items = transfers.map((tr) =>
    Object.freeze({
      equation: tr.equation,
      concept: labelPattern(tr.pattern, en),
      outcome: tr.outcome,
      outcomeLabel: labelTransferOutcome(tr.outcome, en),
      attempts: tr.attempts,
    }),
  )

  const totalIndependent =
    transferCounts.independentFirstAttempt +
    transferCounts.independentMultiAttempt

  let nextRecommendation: string
  if (experience.episodes.length === 0 && transfers.length === 0) {
    nextRecommendation = say(
      'Start by trying a step in Learn, then test yourself on a fresh equation in Practice.',
      'Pehle Samjho mein ek step try karo, phir Practice mein naya sawaal bina hint ke solve karo.',
    )
  } else if (unresolvedSet.size > 0) {
    const firstUnresolved = [...unresolvedSet][0]
    nextRecommendation = say(
      `Practise "${firstUnresolved}" once more with a fresh equation before moving on.`,
      `Aage badhne se pehle "${firstUnresolved}" par ek aur naya sawaal practice karo.`,
    )
  } else if (totalIndependent === 0) {
    nextRecommendation = say(
      'You have practised with guidance. Try a fresh unseen Transfer Check without hints next.',
      'Tumne madad ke saath practice ki hai. Ab bina hint ke ek naya Transfer Check try karo.',
    )
  } else if (totalIndependent === 1) {
    nextRecommendation = say(
      'Nice independent solve on one unseen equation! Try one more unseen question to build steady confidence.',
      'Ek naya sawaal bina madad ke solve ho gaya! Pakki samajh ke liye ek aur naya sawaal try karo.',
    )
  } else {
    nextRecommendation = say(
      'You solved multiple unseen equations without hints in this session. Try brackets or fractions next in My equation.',
      'Tumne is session mein kai naye sawaal bina hint ke solve kiye. Ab My equation mein brackets ya fractions try karo.',
    )
  }

  return Object.freeze({
    hasActivity: experience.episodes.length > 0 || transfers.length > 0,
    conceptsPractised: Object.freeze([...conceptsSet]),
    mistakesEncountered: Object.freeze(mistakesEncountered),
    strategiesShown: Object.freeze([...shownSet]),
    strategiesHelped: Object.freeze([...helpedSet]),
    assistedPractice: Object.freeze({
      verifiedSteps: raw.verifiedSteps,
      assistedSteps: raw.assistedSteps,
      resolvedAfterHelp: raw.outcomeTotals.resolved,
      revealsCount: raw.outcomeTotals.revealed,
    }),
    independentTransfer: Object.freeze({
      totalRecorded: transfers.length,
      ...transferCounts,
      items: Object.freeze(items),
    }),
    unresolvedConcepts: Object.freeze([...unresolvedSet]),
    nextRecommendation,
    sessionNotice: say(
      'Kept in memory for this session only. Clicking Reset lesson or refreshing the page clears this summary.',
      'Yeh summary sirf is session ki memory mein hai. Reset lesson ya page refresh karne par yeh clear ho jayegi.',
    ),
  })
}
