import {
  apply,
  check,
  finished,
  hint,
  parse,
  show,
  solution,
  type Op,
  type Pair,
} from './algebra'
import { readClaim, readOneSidedClaim } from './owl-claims'

export type ErrorClass =
  | 'none'
  | 'one_sided_op'
  | 'sign_error'
  | 'arithmetic_slip'
  | 'wrong_operation'
  | 'unchanged'
  | 'incomplete_bridge'
  | 'unclear_input'
  | 'notation_issue'
  | 'unsupported_input'

export type MisconceptionErrorClass =
  | 'one_sided_op'
  | 'sign_error'
  | 'arithmetic_slip'
  | 'wrong_operation'
  | 'unchanged'
  | 'incomplete_bridge'

export type EquationPattern =
  | 'ax_plus_b_eq_c'
  | 'ax_minus_b_eq_c'
  | 'ax_eq_c'
  | 'brackets'
  | 'fraction'
  | 'var_both_sides'
  | 'special_cancel'
  | 'other'

export type StrategyId =
  | 'acknowledge'
  | 'clarify_request'
  | 'guide_question'
  | 'balance_unbalanced'
  | 'balance_analogy'
  | 'worked_micro_step'
  | 'division_grouping'
  | 'substitution_check'
  | 'simpler_example'

export type Verdict =
  | 'ok'
  | 'incorrect'
  | 'unreadable'
  | 'unsupported'
  | 'ambiguous'

export type OutcomeKind =
  | 'resolved'
  | 'repeated_same'
  | 'different_error'
  | 'revealed'
  | 'abandoned'

export type MisconceptionConfidence =
  | 'insufficient'
  | 'suspected'
  | 'confirmed'
  | 'resolved'

export type StrategyReliability =
  | 'insufficient'
  | 'provisional'
  | 'reliable'
  | 'ineffective'

export type AttemptClassification = Readonly<{
  equation: string
  canonicalEquation: string
  pattern: EquationPattern
  attempt: string
  opClaimed: Op | null
  amountClaimed: string | null
  verdict: Verdict
  errorClass: ErrorClass
  lhsMatched: boolean | null
  rhsMatched: boolean | null
  solutionPreserved: boolean | null
  nextEquation: string | null
}>

export type Episode = Readonly<{
  id: string
  attemptId: string | null
  ts: number
  equation: string
  canonicalEquation: string
  pattern: EquationPattern
  attempt: string
  opClaimed: Op | null
  amountClaimed: string | null
  verdict: Verdict
  errorClass: ErrorClass
  lhsMatched: boolean | null
  rhsMatched: boolean | null
  solutionPreserved: boolean | null
  policyStrategy: StrategyId
  strategyShown: StrategyId
  phase: 'practice' | 'transfer'
  assisted: boolean
}>

export type OutcomeEvent = Readonly<{
  id: string
  ts: number
  episodeId: string
  nextEpisodeId: string | null
  equation: string
  errorClass: MisconceptionErrorClass
  pattern: EquationPattern
  strategyId: StrategyId
  outcome: OutcomeKind
}>

export type ExperienceState = Readonly<{
  episodes: readonly Episode[]
  outcomes: readonly OutcomeEvent[]
  nextId: number
}>

export type MisconceptionEvidence = Readonly<{
  errorClass: MisconceptionErrorClass
  observations: number
  distinctEquations: readonly string[]
  resolvedCount: number
  consecutiveCleanEquations: number
  lastSeenAt: number
  confidence: MisconceptionConfidence
}>

export type StrategyStats = Readonly<{
  strategyId: StrategyId
  tried: number
  resolved: number
  repeated: number
  differentError: number
  revealed: number
  distinctEquationsResolved: number
  reliability: StrategyReliability
}>

export type LessonKey = `${MisconceptionErrorClass}::${EquationPattern}`

export type LessonEntry = Readonly<{
  key: LessonKey
  errorClass: MisconceptionErrorClass
  pattern: EquationPattern
  strategyStats: Readonly<Record<string, StrategyStats>>
  lastUpdatedAt: number
}>

export type RetrievedLesson = Readonly<{
  matchScope: 'exact_pattern' | 'cross_pattern'
  errorClass: MisconceptionErrorClass
  pattern: EquationPattern
  strategyStats: Readonly<Record<string, StrategyStats>>
  totalEvidence: number
}>

export type TeachingDecision = Readonly<{
  strategy: StrategyId
  selectedStrategy: StrategyId
  renderedStrategy: StrategyId
  usedRenderFallback: boolean
  errorClass: ErrorClass
  pattern: EquationPattern
  misconceptionConfidence: MisconceptionConfidence
  strategyReliability: StrategyReliability
  retrievalScope: 'exact_pattern' | 'cross_pattern' | 'none'
  adaptedFromExperience: boolean
  skippedStrategies: readonly StrategyId[]
  rationale: string
}>

export type ExperienceSummary = Readonly<{
  totalEpisodes: number
  verifiedSteps: number
  assistedSteps: number
  misconceptionCount: number
  nonMisconceptionCount: number
  misconceptions: Readonly<Record<string, MisconceptionEvidence>>
  lessons: readonly LessonEntry[]
  outcomeTotals: Readonly<Record<OutcomeKind, number>>
}>

// Strategies with an actual student-facing renderer.
// Note: 'balance_unbalanced' is only enabled per-attempt when visual-plan verifies a supported scene.
export const SUPPORTED_RENDER_STRATEGIES: readonly StrategyId[] = Object.freeze([
  'acknowledge',
  'clarify_request',
  'guide_question',
  'balance_unbalanced',
  'balance_analogy',
  'worked_micro_step',
  'division_grouping',
  'substitution_check',
  'simpler_example',
] as const)

const MISCONCEPTION_CLASSES = new Set<ErrorClass>([
  'one_sided_op',
  'sign_error',
  'arithmetic_slip',
  'wrong_operation',
  'unchanged',
  'incomplete_bridge',
])

export function isMisconceptionClass(
  errorClass: ErrorClass,
): errorClass is MisconceptionErrorClass {
  return MISCONCEPTION_CLASSES.has(errorClass)
}

export const STRATEGY_LADDERS: Readonly<
  Record<MisconceptionErrorClass, readonly StrategyId[]>
> = Object.freeze({
  one_sided_op: Object.freeze([
    'guide_question',
    'balance_unbalanced',
    'balance_analogy',
    'simpler_example',
  ] as const),
  arithmetic_slip: Object.freeze([
    'guide_question',
    'worked_micro_step',
    'simpler_example',
  ] as const),
  sign_error: Object.freeze([
    'guide_question',
    'balance_analogy',
    'worked_micro_step',
    'simpler_example',
  ] as const),
  wrong_operation: Object.freeze([
    'guide_question',
    'substitution_check',
    'worked_micro_step',
  ] as const),
  incomplete_bridge: Object.freeze([
    'guide_question',
    'substitution_check',
  ] as const),
  unchanged: Object.freeze([
    'guide_question',
    'worked_micro_step',
  ] as const),
})

type LinearSide = Pair['left']

function sameSide(a: LinearSide, b: LinearSide): boolean {
  return (
    a.x === b.x &&
    a.constant === b.constant &&
    a.denominator === b.denominator
  )
}

export function createExperienceState(): ExperienceState {
  return Object.freeze({
    episodes: Object.freeze([]),
    outcomes: Object.freeze([]),
    nextId: 1,
  })
}

export function detectEquationPattern(
  rawEquation: string,
  parsed?: Pair,
): EquationPattern {
  const pair = parsed ?? parse(rawEquation)
  const sol = solution(pair)
  if (sol === 'all' || sol === 'none') return 'special_cancel'
  if (
    pair.left.denominator > 1n ||
    pair.right.denominator > 1n ||
    rawEquation.includes('/')
  ) {
    return 'fraction'
  }
  if (rawEquation.includes('(')) return 'brackets'
  if (pair.left.x !== 0n && pair.right.x !== 0n) return 'var_both_sides'
  if (pair.left.x !== 0n && pair.right.x === 0n) {
    if (pair.left.constant > 0n) return 'ax_plus_b_eq_c'
    if (pair.left.constant < 0n) return 'ax_minus_b_eq_c'
    return 'ax_eq_c'
  }
  if (pair.right.x !== 0n && pair.left.x === 0n) {
    if (pair.right.constant > 0n) return 'ax_plus_b_eq_c'
    if (pair.right.constant < 0n) return 'ax_minus_b_eq_c'
    return 'ax_eq_c'
  }
  return 'other'
}

function classifyParseError(raw: string, error: unknown): 'unsupported_input' | 'notation_issue' {
  if (error instanceof Error && error.message === 'unsupported') {
    return 'unsupported_input'
  }
  if (/[\^²³]|\/\s*0(?![.\d])/.test(raw)) {
    return 'unsupported_input'
  }
  if (/[a-wyz]/i.test(raw)) {
    return 'unsupported_input'
  }
  return 'notation_issue'
}

export function classifyAttempt(
  equation: string,
  rawInput: string,
): AttemptClassification {
  const basePair = parse(equation)
  const canonicalEquation = show(basePair)
  const pattern = detectEquationPattern(equation, basePair)
  const attempt = rawInput.trim()

  const build = (
    fields: Omit<
      AttemptClassification,
      'equation' | 'canonicalEquation' | 'pattern' | 'attempt'
    >,
  ): AttemptClassification =>
    Object.freeze({
      equation,
      canonicalEquation,
      pattern,
      attempt,
      ...fields,
    })

  if (!attempt) {
    return build({
      opClaimed: null,
      amountClaimed: null,
      verdict: 'ambiguous',
      errorClass: 'unclear_input',
      lhsMatched: null,
      rhsMatched: null,
      solutionPreserved: null,
      nextEquation: null,
    })
  }

  const normalized = attempt
    .replace(/[−–]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 2406))

  const parts = normalized.split(/\s*(?:,|→|->|=>|\bgot\b|\bmila\b)\s*/i)

  const oneSided = readOneSidedClaim(parts[0])
  if (oneSided) {
    let lhsMatched: boolean | null = null
    let rhsMatched: boolean | null = null
    let solutionPreserved: boolean | null = null
    if (parts.length === 2 && parts[1]) {
      try {
        const nextPair = parse(parts[1])
        solutionPreserved = solution(basePair) === solution(nextPair)
        const expected = apply(basePair, oneSided.op, oneSided.amount)
        lhsMatched = sameSide(expected.left, nextPair.left)
        rhsMatched = sameSide(expected.right, nextPair.right)
      } catch {
        // Keep nulls if accompanying equation could not be parsed.
      }
    }
    return build({
      opClaimed: oneSided.op,
      amountClaimed: oneSided.amount,
      verdict: 'incorrect',
      errorClass: 'one_sided_op',
      lhsMatched,
      rhsMatched,
      solutionPreserved,
      nextEquation: null,
    })
  }

  const claim = readClaim(parts[0])
  if (claim) {
    if (parts.length > 2 || (parts.length === 2 && !parts[1])) {
      return build({
        opClaimed: claim.op,
        amountClaimed: claim.amount,
        verdict: 'unreadable',
        errorClass: 'notation_issue',
        lhsMatched: null,
        rhsMatched: null,
        solutionPreserved: null,
        nextEquation: null,
      })
    }

    let expected: Pair
    try {
      expected = apply(basePair, claim.op, claim.amount)
    } catch (error) {
      const errClass = classifyParseError(claim.amount, error)
      return build({
        opClaimed: claim.op,
        amountClaimed: claim.amount,
        verdict: errClass === 'unsupported_input' ? 'unsupported' : 'unreadable',
        errorClass: errClass,
        lhsMatched: null,
        rhsMatched: null,
        solutionPreserved: null,
        nextEquation: null,
      })
    }

    if (parts.length === 1) {
      // Operation-only claim has no resulting equation yet — do not diagnose a misconception.
      return build({
        opClaimed: claim.op,
        amountClaimed: claim.amount,
        verdict: 'ambiguous',
        errorClass: 'unclear_input',
        lhsMatched: null,
        rhsMatched: null,
        solutionPreserved: null,
        nextEquation: null,
      })
    }

    if (/[\^²³]/.test(parts[1])) {
      return build({
        opClaimed: claim.op,
        amountClaimed: claim.amount,
        verdict: 'unsupported',
        errorClass: 'unsupported_input',
        lhsMatched: null,
        rhsMatched: null,
        solutionPreserved: null,
        nextEquation: null,
      })
    }

    let nextPair: Pair
    try {
      nextPair = parse(parts[1])
    } catch (error) {
      const errClass = classifyParseError(parts[1], error)
      return build({
        opClaimed: claim.op,
        amountClaimed: claim.amount,
        verdict: errClass === 'unsupported_input' ? 'unsupported' : 'unreadable',
        errorClass: errClass,
        lhsMatched: null,
        rhsMatched: null,
        solutionPreserved: null,
        nextEquation: null,
      })
    }

    const status = check(basePair, claim.op, claim.amount, nextPair)
    const lhsMatched = sameSide(expected.left, nextPair.left)
    const rhsMatched = sameSide(expected.right, nextPair.right)
    const solutionPreserved = solution(basePair) === solution(nextPair)

    if (status === 'ok') {
      return build({
        opClaimed: claim.op,
        amountClaimed: claim.amount,
        verdict: 'ok',
        errorClass: 'none',
        lhsMatched: true,
        rhsMatched: true,
        solutionPreserved: true,
        nextEquation: show(expected),
      })
    }
    if (status === 'unchanged') {
      return build({
        opClaimed: claim.op,
        amountClaimed: claim.amount,
        verdict: 'incorrect',
        errorClass: 'unchanged',
        lhsMatched,
        rhsMatched,
        solutionPreserved,
        nextEquation: null,
      })
    }
    if (status === 'different') {
      return build({
        opClaimed: claim.op,
        amountClaimed: claim.amount,
        verdict: 'incorrect',
        errorClass: 'wrong_operation',
        lhsMatched,
        rhsMatched,
        solutionPreserved,
        nextEquation: null,
      })
    }

    // Distinguish conceptual one-sided op vs sign error vs arithmetic slip deterministically.
    const leftUntouched = sameSide(basePair.left, nextPair.left)
    const rightUntouched = sameSide(basePair.right, nextPair.right)
    if ((lhsMatched && rightUntouched) || (rhsMatched && leftUntouched)) {
      return build({
        opClaimed: claim.op,
        amountClaimed: claim.amount,
        verdict: 'incorrect',
        errorClass: 'one_sided_op',
        lhsMatched,
        rhsMatched,
        solutionPreserved,
        nextEquation: null,
      })
    }

    if (claim.op === 'add' || claim.op === 'subtract') {
      const inverseOp: Op = claim.op === 'subtract' ? 'add' : 'subtract'
      const inverse = apply(basePair, inverseOp, claim.amount)
      if (
        (lhsMatched && sameSide(inverse.right, nextPair.right)) ||
        (rhsMatched && sameSide(inverse.left, nextPair.left))
      ) {
        return build({
          opClaimed: claim.op,
          amountClaimed: claim.amount,
          verdict: 'incorrect',
          errorClass: 'sign_error',
          lhsMatched,
          rhsMatched,
          solutionPreserved,
          nextEquation: null,
        })
      }
    }

    return build({
      opClaimed: claim.op,
      amountClaimed: claim.amount,
      verdict: 'incorrect',
      errorClass: 'arithmetic_slip',
      lhsMatched,
      rhsMatched,
      solutionPreserved,
      nextEquation: null,
    })
  }

  // Bare equation attempt (no explicit operation claim)
  if (normalized.includes('=')) {
    const cleaned = normalized
      .replace(/^(?:is |kya |check |my step is )/i, '')
      .replace(/(?: correct| sahi hai)?[?？]$/i, '')
      .trim()

    if (/[\^²³]/.test(cleaned)) {
      return build({
        opClaimed: null,
        amountClaimed: null,
        verdict: 'unsupported',
        errorClass: 'unsupported_input',
        lhsMatched: null,
        rhsMatched: null,
        solutionPreserved: null,
        nextEquation: null,
      })
    }

    let nextPair: Pair
    try {
      nextPair = parse(cleaned)
    } catch (error) {
      const errClass = classifyParseError(cleaned, error)
      return build({
        opClaimed: null,
        amountClaimed: null,
        verdict: errClass === 'unsupported_input' ? 'unsupported' : 'unreadable',
        errorClass: errClass,
        lhsMatched: null,
        rhsMatched: null,
        solutionPreserved: null,
        nextEquation: null,
      })
    }

    const leftUntouched = sameSide(basePair.left, nextPair.left)
    const rightUntouched = sameSide(basePair.right, nextPair.right)
    const solutionPreserved = solution(basePair) === solution(nextPair)

    if (leftUntouched && rightUntouched) {
      return build({
        opClaimed: null,
        amountClaimed: null,
        verdict: 'incorrect',
        errorClass: 'unchanged',
        lhsMatched: false,
        rhsMatched: false,
        solutionPreserved: true,
        nextEquation: null,
      })
    }

    const nextMove = hint(basePair)
    if (solutionPreserved) {
      if (
        finished(nextPair) &&
        !finished(basePair) &&
        nextMove &&
        !finished(apply(basePair, nextMove[0], nextMove[1]))
      ) {
        return build({
          opClaimed: null,
          amountClaimed: null,
          verdict: 'ok',
          errorClass: 'incomplete_bridge',
          lhsMatched: null,
          rhsMatched: null,
          solutionPreserved: true,
          nextEquation: null,
        })
      }
      return build({
        opClaimed: null,
        amountClaimed: null,
        verdict: 'ok',
        errorClass: 'none',
        lhsMatched: true,
        rhsMatched: true,
        solutionPreserved: true,
        nextEquation: show(nextPair),
      })
    }

    // Incorrect bare equation: classify deterministically against basePair and nextMove.
    if (leftUntouched !== rightUntouched) {
      return build({
        opClaimed: null,
        amountClaimed: null,
        verdict: 'incorrect',
        errorClass: 'one_sided_op',
        lhsMatched: !leftUntouched,
        rhsMatched: !rightUntouched,
        solutionPreserved: false,
        nextEquation: null,
      })
    }

    if (nextMove && (nextMove[0] === 'add' || nextMove[0] === 'subtract')) {
      const expected = apply(basePair, nextMove[0], nextMove[1])
      const inverseOp: Op = nextMove[0] === 'subtract' ? 'add' : 'subtract'
      const inverse = apply(basePair, inverseOp, nextMove[1])
      const lhsMatched = sameSide(expected.left, nextPair.left)
      const rhsMatched = sameSide(expected.right, nextPair.right)
      if (
        (lhsMatched && sameSide(inverse.right, nextPair.right)) ||
        (rhsMatched && sameSide(inverse.left, nextPair.left))
      ) {
        return build({
          opClaimed: null,
          amountClaimed: null,
          verdict: 'incorrect',
          errorClass: 'sign_error',
          lhsMatched,
          rhsMatched,
          solutionPreserved: false,
          nextEquation: null,
        })
      }
      return build({
        opClaimed: null,
        amountClaimed: null,
        verdict: 'incorrect',
        errorClass: 'arithmetic_slip',
        lhsMatched,
        rhsMatched,
        solutionPreserved: false,
        nextEquation: null,
      })
    }

    return build({
      opClaimed: null,
      amountClaimed: null,
      verdict: 'incorrect',
      errorClass: 'arithmetic_slip',
      lhsMatched: false,
      rhsMatched: false,
      solutionPreserved: false,
      nextEquation: null,
    })
  }

  // Non-equation text: distinguish clearly unsupported math requests from unclear/ambiguous text.
  if (
    /[\^²³]|\/\s*0(?![.\d])|\b(?:quadratic|calculus|derivative|integral|matrix|trigonometry)\b/i.test(
      normalized,
    )
  ) {
    return build({
      opClaimed: null,
      amountClaimed: null,
      verdict: 'unsupported',
      errorClass: 'unsupported_input',
      lhsMatched: null,
      rhsMatched: null,
      solutionPreserved: null,
      nextEquation: null,
    })
  }

  return build({
    opClaimed: null,
    amountClaimed: null,
    verdict: 'ambiguous',
    errorClass: 'unclear_input',
    lhsMatched: null,
    rhsMatched: null,
    solutionPreserved: null,
    nextEquation: null,
  })
}

function classifyReliability(
  tried: number,
  resolved: number,
  repeated: number,
  distinctEquationsResolved: number,
): StrategyReliability {
  if (tried === 0) return 'insufficient'
  if ((resolved === 0 && repeated >= 1) || (tried >= 2 && resolved / tried < 0.34)) {
    return 'ineffective'
  }
  if (resolved >= 2 && distinctEquationsResolved >= 2 && resolved / tried >= 0.67) {
    return 'reliable'
  }
  if (resolved >= 1) {
    return 'provisional'
  }
  return 'insufficient'
}

export function deriveMisconceptions(
  state: ExperienceState,
): Readonly<Record<string, MisconceptionEvidence>> {
  const byClass = new Map<
    MisconceptionErrorClass,
    {
      observations: number
      equations: Set<string>
      resolvedCount: number
      lastIndex: number
      lastSeenAt: number
    }
  >()

  state.episodes.forEach((ep, index) => {
    if (!isMisconceptionClass(ep.errorClass)) return
    const existing = byClass.get(ep.errorClass) ?? {
      observations: 0,
      equations: new Set<string>(),
      resolvedCount: 0,
      lastIndex: -1,
      lastSeenAt: 0,
    }
    existing.observations++
    existing.equations.add(ep.canonicalEquation)
    existing.lastIndex = index
    existing.lastSeenAt = ep.ts
    byClass.set(ep.errorClass, existing)
  })

  for (const ev of state.outcomes) {
    if (ev.outcome !== 'resolved') continue
    const existing = byClass.get(ev.errorClass)
    if (existing) existing.resolvedCount++
  }

  const output: Record<string, MisconceptionEvidence> = {}
  for (const [errorClass, rec] of byClass.entries()) {
    const cleanAfter = new Set<string>()
    for (let i = rec.lastIndex + 1; i < state.episodes.length; i++) {
      const ep = state.episodes[i]
      if (ep.verdict === 'ok' && ep.errorClass === 'none') {
        cleanAfter.add(ep.canonicalEquation)
      }
    }
    const consecutiveCleanEquations = cleanAfter.size
    let confidence: MisconceptionConfidence
    if (consecutiveCleanEquations >= 2) {
      confidence = 'resolved'
    } else if (rec.observations >= 2) {
      confidence = 'confirmed'
    } else if (rec.observations === 1) {
      confidence = 'suspected'
    } else {
      confidence = 'insufficient'
    }

    output[errorClass] = Object.freeze({
      errorClass,
      observations: rec.observations,
      distinctEquations: Object.freeze([...rec.equations]),
      resolvedCount: rec.resolvedCount,
      consecutiveCleanEquations,
      lastSeenAt: rec.lastSeenAt,
      confidence,
    })
  }
  return Object.freeze(output)
}

function buildStrategyStatsMap(
  events: readonly OutcomeEvent[],
): Readonly<Record<string, StrategyStats>> {
  const acc = new Map<
    StrategyId,
    {
      tried: number
      resolved: number
      repeated: number
      differentError: number
      revealed: number
      resolvedEquations: Set<string>
    }
  >()

  for (const ev of events) {
    if (ev.outcome === 'abandoned') continue
    const row = acc.get(ev.strategyId) ?? {
      tried: 0,
      resolved: 0,
      repeated: 0,
      differentError: 0,
      revealed: 0,
      resolvedEquations: new Set<string>(),
    }
    row.tried++
    if (ev.outcome === 'resolved') {
      row.resolved++
      row.resolvedEquations.add(ev.equation)
    } else if (ev.outcome === 'repeated_same') {
      row.repeated++
    } else if (ev.outcome === 'different_error') {
      row.differentError++
    } else if (ev.outcome === 'revealed') {
      row.revealed++
    }
    acc.set(ev.strategyId, row)
  }

  const result: Record<string, StrategyStats> = {}
  for (const [strategyId, row] of acc.entries()) {
    const distinctEquationsResolved = row.resolvedEquations.size
    result[strategyId] = Object.freeze({
      strategyId,
      tried: row.tried,
      resolved: row.resolved,
      repeated: row.repeated,
      differentError: row.differentError,
      revealed: row.revealed,
      distinctEquationsResolved,
      reliability: classifyReliability(
        row.tried,
        row.resolved,
        row.repeated,
        distinctEquationsResolved,
      ),
    })
  }
  return Object.freeze(result)
}

export function deriveLessons(state: ExperienceState): readonly LessonEntry[] {
  const grouped = new Map<
    LessonKey,
    {
      errorClass: MisconceptionErrorClass
      pattern: EquationPattern
      events: OutcomeEvent[]
      lastUpdatedAt: number
    }
  >()

  for (const ev of state.outcomes) {
    if (ev.outcome === 'abandoned') continue
    const key: LessonKey = `${ev.errorClass}::${ev.pattern}`
    const bucket = grouped.get(key) ?? {
      errorClass: ev.errorClass,
      pattern: ev.pattern,
      events: [],
      lastUpdatedAt: 0,
    }
    bucket.events.push(ev)
    if (ev.ts > bucket.lastUpdatedAt) bucket.lastUpdatedAt = ev.ts
    grouped.set(key, bucket)
  }

  const entries: LessonEntry[] = []
  for (const [key, bucket] of grouped.entries()) {
    entries.push(
      Object.freeze({
        key,
        errorClass: bucket.errorClass,
        pattern: bucket.pattern,
        strategyStats: buildStrategyStatsMap(bucket.events),
        lastUpdatedAt: bucket.lastUpdatedAt,
      }),
    )
  }
  return Object.freeze(entries)
}

export function retrieveLesson(
  state: ExperienceState,
  errorClass: MisconceptionErrorClass,
  pattern: EquationPattern,
): RetrievedLesson | null {
  // Strict isolation: only ever inspect outcomes matching the exact errorClass.
  const exactEvents = state.outcomes.filter(
    (ev) =>
      ev.outcome !== 'abandoned' &&
      ev.errorClass === errorClass &&
      ev.pattern === pattern,
  )
  if (exactEvents.length > 0) {
    return Object.freeze({
      matchScope: 'exact_pattern',
      errorClass,
      pattern,
      strategyStats: buildStrategyStatsMap(exactEvents),
      totalEvidence: exactEvents.length,
    })
  }

  const crossPatternEvents = state.outcomes.filter(
    (ev) => ev.outcome !== 'abandoned' && ev.errorClass === errorClass,
  )
  if (crossPatternEvents.length > 0) {
    return Object.freeze({
      matchScope: 'cross_pattern',
      errorClass,
      pattern,
      strategyStats: buildStrategyStatsMap(crossPatternEvents),
      totalEvidence: crossPatternEvents.length,
    })
  }

  return null
}

function getActiveStreakFailedStrategies(
  state: ExperienceState,
  canonicalEquation: string,
  errorClass: MisconceptionErrorClass,
): Set<StrategyId> {
  const failed = new Set<StrategyId>()
  const outcomeByEpisode = new Map<string, OutcomeEvent>()
  for (const ev of state.outcomes) {
    outcomeByEpisode.set(ev.episodeId, ev)
  }

  for (let i = state.episodes.length - 1; i >= 0; i--) {
    const ep = state.episodes[i]
    if (ep.canonicalEquation !== canonicalEquation) break
    if (ep.verdict === 'ok' && ep.errorClass === 'none') break
    if (!isMisconceptionClass(ep.errorClass)) continue
    if (ep.errorClass !== errorClass) break
    const linked = outcomeByEpisode.get(ep.id)
    if (
      linked &&
      (linked.outcome === 'repeated_same' ||
        linked.outcome === 'different_error' ||
        linked.outcome === 'revealed')
    ) {
      failed.add(ep.strategyShown)
    }
  }
  return failed
}

export type DecideOptions = {
  supportedStrategies?: readonly StrategyId[]
}

function resolveRenderedStrategy(
  selectedStrategy: StrategyId,
  ladder: readonly StrategyId[],
  blocked: ReadonlySet<StrategyId>,
  supportedStrategies?: readonly StrategyId[],
): { renderedStrategy: StrategyId; usedRenderFallback: boolean } {
  if (!supportedStrategies) {
    return { renderedStrategy: selectedStrategy, usedRenderFallback: false }
  }
  const supported = new Set<StrategyId>(supportedStrategies)
  if (supported.has(selectedStrategy)) {
    return { renderedStrategy: selectedStrategy, usedRenderFallback: false }
  }
  const eligibleSupported = ladder.filter(
    (candidate) => supported.has(candidate) && !blocked.has(candidate),
  )
  if (eligibleSupported.length > 0) {
    return { renderedStrategy: eligibleSupported[0], usedRenderFallback: true }
  }
  const anySupported = ladder.filter((candidate) => supported.has(candidate))
  if (anySupported.length > 0) {
    return {
      renderedStrategy: anySupported[anySupported.length - 1],
      usedRenderFallback: true,
    }
  }
  return { renderedStrategy: 'guide_question', usedRenderFallback: true }
}

export function decideTeachingAction(
  state: ExperienceState,
  classification: AttemptClassification,
  options: DecideOptions = {},
): TeachingDecision {
  if (classification.errorClass === 'none') {
    return Object.freeze({
      strategy: 'acknowledge',
      selectedStrategy: 'acknowledge',
      renderedStrategy: 'acknowledge',
      usedRenderFallback: false,
      errorClass: 'none',
      pattern: classification.pattern,
      misconceptionConfidence: 'insufficient',
      strategyReliability: 'insufficient',
      retrievalScope: 'none',
      adaptedFromExperience: false,
      skippedStrategies: Object.freeze([]),
      rationale: 'Verified mathematical step.',
    })
  }

  if (!isMisconceptionClass(classification.errorClass)) {
    return Object.freeze({
      strategy: 'clarify_request',
      selectedStrategy: 'clarify_request',
      renderedStrategy: 'clarify_request',
      usedRenderFallback: false,
      errorClass: classification.errorClass,
      pattern: classification.pattern,
      misconceptionConfidence: 'insufficient',
      strategyReliability: 'insufficient',
      retrievalScope: 'none',
      adaptedFromExperience: false,
      skippedStrategies: Object.freeze([]),
      rationale:
        'Non-misconception input (unclear, notation, or unsupported); clarify without diagnosing a misconception.',
    })
  }

  const errorClass = classification.errorClass
  const pattern = classification.pattern
  const ladder = STRATEGY_LADDERS[errorClass]
  const misconceptions = deriveMisconceptions(state)
  const priorMisconception = misconceptions[errorClass]
  const projectedObservations = (priorMisconception?.observations ?? 0) + 1
  const misconceptionConfidence: MisconceptionConfidence =
    projectedObservations >= 2 ? 'confirmed' : 'suspected'

  const retrieved = retrieveLesson(state, errorClass, pattern)
  const streakFailed = getActiveStreakFailedStrategies(
    state,
    classification.canonicalEquation,
    errorClass,
  )

  const skipped: StrategyId[] = []
  const eligible: StrategyId[] = []
  const blockedSet = new Set<StrategyId>()

  for (const candidate of ladder) {
    const stats = retrieved?.strategyStats[candidate]
    const blockedByStreak = streakFailed.has(candidate)
    const markedIneffective = stats?.reliability === 'ineffective'
    if (blockedByStreak || markedIneffective) {
      skipped.push(candidate)
      blockedSet.add(candidate)
    } else {
      eligible.push(candidate)
    }
  }

  const finalize = (
    selectedStrategy: StrategyId,
    adaptedFromExperience: boolean,
    rationale: string,
  ): TeachingDecision => {
    const { renderedStrategy, usedRenderFallback } = resolveRenderedStrategy(
      selectedStrategy,
      ladder,
      blockedSet,
      options.supportedStrategies,
    )
    const stats = retrieved?.strategyStats[renderedStrategy]
    return Object.freeze({
      strategy: renderedStrategy,
      selectedStrategy,
      renderedStrategy,
      usedRenderFallback,
      errorClass,
      pattern,
      misconceptionConfidence,
      strategyReliability: stats?.reliability ?? 'insufficient',
      retrievalScope: retrieved?.matchScope ?? 'none',
      adaptedFromExperience:
        adaptedFromExperience || renderedStrategy !== ladder[0],
      skippedStrategies: Object.freeze(skipped),
      rationale: usedRenderFallback
        ? `${rationale} (Rendered with supported fallback ${renderedStrategy}.)`
        : rationale,
    })
  }

  // If every strategy in the ladder has failed, fall back safely to the final scaffold without looping.
  if (eligible.length === 0) {
    const fallback = ladder[ladder.length - 1]
    return finalize(
      fallback,
      skipped.length > 0,
      'All earlier strategies were ineffective; falling back safely to the simplest scaffold.',
    )
  }

  const defaultStrategy = ladder[0]
  const defaultSkipped = !eligible.includes(defaultStrategy)

  // 1. Prefer a strategy with 'reliable' evidence (proven across >=2 distinct equations).
  const reliableChoice = eligible.find(
    (s) => retrieved?.strategyStats[s]?.reliability === 'reliable',
  )
  if (reliableChoice) {
    return finalize(
      reliableChoice,
      reliableChoice !== defaultStrategy || skipped.length > 0,
      `Selected ${reliableChoice} based on reliable resolution evidence across distinct equations.`,
    )
  }

  // 2. If the default strategy failed (ineffective or failed in active streak),
  //    prefer a strategy with provisional positive evidence before trying an untested one.
  if (defaultSkipped) {
    const provisionalChoice = eligible.find(
      (s) => retrieved?.strategyStats[s]?.reliability === 'provisional',
    )
    const chosen = provisionalChoice ?? eligible[0]
    return finalize(
      chosen,
      true,
      provisionalChoice
        ? `Skipped ineffective strategy (${skipped.join(', ')}) and chose provisionally effective ${chosen}.`
        : `Skipped ineffective strategy (${skipped.join(', ')}) and escalated to ${chosen}.`,
    )
  }

  // 3. Insufficient evidence to override the default safe strategy: use normal fallback.
  return finalize(
    defaultStrategy,
    false,
    'Insufficient prior evidence to override the default strategy; using safe guiding question.',
  )
}

function findLatestOpenMisconceptionEpisode(
  state: ExperienceState,
): Episode | null {
  const closedIds = new Set(state.outcomes.map((ev) => ev.episodeId))
  for (let i = state.episodes.length - 1; i >= 0; i--) {
    const ep = state.episodes[i]
    if (!isMisconceptionClass(ep.errorClass)) continue
    if (!closedIds.has(ep.id)) return ep
    return null
  }
  return null
}

export type RecordOptions = {
  phase?: 'practice' | 'transfer'
  assisted?: boolean
  ts?: number
  attemptId?: string
  supportedStrategies?: readonly StrategyId[]
}

export type RecordResult = Readonly<{
  state: ExperienceState
  classification: AttemptClassification
  decision: TeachingDecision
  episode: Episode
  outcomeEvent: OutcomeEvent | null
  duplicate: boolean
}>

export function recordExperience(
  state: ExperienceState,
  equation: string,
  rawInput: string,
  options: RecordOptions = {},
): RecordResult {
  const ts = options.ts ?? Date.now()
  const phase = options.phase ?? 'practice'
  const assisted = options.assisted ?? false
  const attemptId = options.attemptId ?? null
  const classification = classifyAttempt(equation, rawInput)

  // Strict idempotency guard: never record duplicate episodes for the same attemptId.
  if (attemptId !== null) {
    const existing = state.episodes.find((ep) => ep.attemptId === attemptId)
    if (existing) {
      const existingOutcome =
        state.outcomes.find((ev) => ev.nextEpisodeId === existing.id) ?? null
      const priorDecision = decideTeachingAction(state, classification, {
        supportedStrategies: options.supportedStrategies,
      })
      return Object.freeze({
        state,
        classification,
        decision: Object.freeze({
          ...priorDecision,
          strategy: existing.strategyShown,
          selectedStrategy: existing.policyStrategy,
          renderedStrategy: existing.strategyShown,
          usedRenderFallback: existing.policyStrategy !== existing.strategyShown,
        }),
        episode: existing,
        outcomeEvent: existingOutcome,
        duplicate: true,
      })
    }
  }

  let nextId = state.nextId
  const episodeId = `ep-${nextId++}`

  // Step 1: Close any open misconception episode via a new append-only OutcomeEvent (never mutate Episode!).
  let outcomeEvent: OutcomeEvent | null = null
  const openEpisode = findLatestOpenMisconceptionEpisode(state)
  if (openEpisode && isMisconceptionClass(openEpisode.errorClass)) {
    const sameEquation =
      openEpisode.canonicalEquation === classification.canonicalEquation
    let outcomeKind: OutcomeKind | null = null

    if (!sameEquation) {
      outcomeKind = 'abandoned'
    } else if (
      classification.verdict === 'ok' &&
      (classification.errorClass === 'none' ||
        classification.errorClass === 'incomplete_bridge')
    ) {
      outcomeKind = 'resolved'
    } else if (isMisconceptionClass(classification.errorClass)) {
      outcomeKind =
        classification.errorClass === openEpisode.errorClass
          ? 'repeated_same'
          : 'different_error'
    }
    // Note: unclear_input / notation_issue / unsupported_input on the same equation
    // deliberately leave openEpisode open without corrupting outcome history.

    if (outcomeKind) {
      outcomeEvent = Object.freeze({
        id: `out-${nextId++}`,
        ts,
        episodeId: openEpisode.id,
        nextEpisodeId: episodeId,
        equation: openEpisode.canonicalEquation,
        errorClass: openEpisode.errorClass,
        pattern: openEpisode.pattern,
        strategyId: openEpisode.strategyShown,
        outcome: outcomeKind,
      })
    }
  }

  const intermediateState: ExperienceState = outcomeEvent
    ? Object.freeze({
        episodes: state.episodes,
        outcomes: Object.freeze([...state.outcomes, outcomeEvent]),
        nextId,
      })
    : state

  // Step 2: Decide the teaching strategy using updated append-only evidence.
  const decision = decideTeachingAction(intermediateState, classification, {
    supportedStrategies: options.supportedStrategies,
  })

  // Step 3: Append the new immutable Episode, attributing strategyShown strictly to what is rendered.
  const episode: Episode = Object.freeze({
    id: episodeId,
    attemptId,
    ts,
    equation: classification.equation,
    canonicalEquation: classification.canonicalEquation,
    pattern: classification.pattern,
    attempt: classification.attempt,
    opClaimed: classification.opClaimed,
    amountClaimed: classification.amountClaimed,
    verdict: classification.verdict,
    errorClass: classification.errorClass,
    lhsMatched: classification.lhsMatched,
    rhsMatched: classification.rhsMatched,
    solutionPreserved: classification.solutionPreserved,
    policyStrategy: decision.selectedStrategy,
    strategyShown: decision.renderedStrategy,
    phase,
    assisted,
  })

  const nextState: ExperienceState = Object.freeze({
    episodes: Object.freeze([...intermediateState.episodes, episode]),
    outcomes: intermediateState.outcomes,
    nextId,
  })

  return Object.freeze({
    state: nextState,
    classification,
    decision,
    episode,
    outcomeEvent,
    duplicate: false,
  })
}

export function recordAssistedReveal(
  state: ExperienceState,
  equation: string,
  options: { attemptId?: string; ts?: number } = {},
): Readonly<{
  state: ExperienceState
  episode: Episode
  outcomeEvent: OutcomeEvent | null
  duplicate: boolean
}> {
  const ts = options.ts ?? Date.now()
  const attemptId = options.attemptId ?? null
  if (attemptId !== null) {
    const existing = state.episodes.find((ep) => ep.attemptId === attemptId)
    if (existing) {
      const existingOutcome =
        state.outcomes.find((ev) => ev.nextEpisodeId === existing.id) ?? null
      return Object.freeze({
        state,
        episode: existing,
        outcomeEvent: existingOutcome,
        duplicate: true,
      })
    }
  }

  const basePair = parse(equation)
  const canonicalEquation = show(basePair)
  const pattern = detectEquationPattern(equation, basePair)
  let nextId = state.nextId
  const episodeId = `ep-${nextId++}`

  let outcomeEvent: OutcomeEvent | null = null
  const openEpisode = findLatestOpenMisconceptionEpisode(state)
  if (openEpisode && isMisconceptionClass(openEpisode.errorClass)) {
    outcomeEvent = Object.freeze({
      id: `out-${nextId++}`,
      ts,
      episodeId: openEpisode.id,
      nextEpisodeId: episodeId,
      equation: openEpisode.canonicalEquation,
      errorClass: openEpisode.errorClass,
      pattern: openEpisode.pattern,
      strategyId: openEpisode.strategyShown,
      outcome: 'revealed',
    })
  }

  const episode: Episode = Object.freeze({
    id: episodeId,
    attemptId,
    ts,
    equation,
    canonicalEquation,
    pattern,
    attempt: '[worked_solution_revealed]',
    opClaimed: null,
    amountClaimed: null,
    verdict: 'ok',
    errorClass: 'none',
    lhsMatched: null,
    rhsMatched: null,
    solutionPreserved: true,
    policyStrategy: 'worked_micro_step',
    strategyShown: 'worked_micro_step',
    phase: 'practice',
    assisted: true,
  })

  const nextState: ExperienceState = Object.freeze({
    episodes: Object.freeze([...state.episodes, episode]),
    outcomes: outcomeEvent
      ? Object.freeze([...state.outcomes, outcomeEvent])
      : state.outcomes,
    nextId,
  })

  return Object.freeze({
    state: nextState,
    episode,
    outcomeEvent,
    duplicate: false,
  })
}

export function hasEquationReveal(
  state: ExperienceState,
  equation: string,
): boolean {
  let canonical = equation
  try {
    canonical = show(parse(equation))
  } catch {
    canonical = equation.trim()
  }
  return (
    state.episodes.some(
      (ep) =>
        ep.canonicalEquation === canonical &&
        ep.assisted &&
        ep.attempt === '[worked_solution_revealed]',
    ) ||
    state.outcomes.some(
      (ev) => ev.equation === canonical && ev.outcome === 'revealed',
    )
  )
}

export function countHintRequests(
  state: ExperienceState,
  equation: string,
): number {
  let canonical = equation
  try {
    canonical = show(parse(equation))
  } catch {
    canonical = equation.trim()
  }
  return state.episodes.filter(
    (ep) =>
      ep.canonicalEquation === canonical &&
      ep.assisted &&
      ep.attempt !== '[worked_solution_revealed]',
  ).length
}

export function recordReveal(
  state: ExperienceState,
  ts: number = Date.now(),
): Readonly<{ state: ExperienceState; outcomeEvent: OutcomeEvent | null }> {
  const openEpisode = findLatestOpenMisconceptionEpisode(state)
  if (!openEpisode || !isMisconceptionClass(openEpisode.errorClass)) {
    return Object.freeze({ state, outcomeEvent: null })
  }
  const nextId = state.nextId
  const outcomeEvent: OutcomeEvent = Object.freeze({
    id: `out-${nextId}`,
    ts,
    episodeId: openEpisode.id,
    nextEpisodeId: null,
    equation: openEpisode.canonicalEquation,
    errorClass: openEpisode.errorClass,
    pattern: openEpisode.pattern,
    strategyId: openEpisode.strategyShown,
    outcome: 'revealed',
  })
  const nextState: ExperienceState = Object.freeze({
    episodes: state.episodes,
    outcomes: Object.freeze([...state.outcomes, outcomeEvent]),
    nextId: nextId + 1,
  })
  return Object.freeze({ state: nextState, outcomeEvent })
}

export function summarizeExperience(state: ExperienceState): ExperienceSummary {
  let verifiedSteps = 0
  let assistedSteps = 0
  let misconceptionCount = 0
  let nonMisconceptionCount = 0

  for (const ep of state.episodes) {
    if (ep.verdict === 'ok' && ep.errorClass === 'none') {
      if (ep.assisted) assistedSteps++
      else verifiedSteps++
    } else if (isMisconceptionClass(ep.errorClass)) {
      misconceptionCount++
    } else {
      nonMisconceptionCount++
    }
  }

  const outcomeTotals: Record<OutcomeKind, number> = {
    resolved: 0,
    repeated_same: 0,
    different_error: 0,
    revealed: 0,
    abandoned: 0,
  }
  for (const ev of state.outcomes) {
    outcomeTotals[ev.outcome]++
  }

  return Object.freeze({
    totalEpisodes: state.episodes.length,
    verifiedSteps,
    assistedSteps,
    misconceptionCount,
    nonMisconceptionCount,
    misconceptions: deriveMisconceptions(state),
    lessons: deriveLessons(state),
    outcomeTotals: Object.freeze(outcomeTotals),
  })
}

export function formatStudentRationale(
  decision: TeachingDecision,
  outcomeEvent: OutcomeEvent | null,
  english: boolean,
): string | null {
  const say = (enText: string, hiText: string) => (english ? enText : hiText)

  if (decision.strategy === 'acknowledge' && outcomeEvent?.outcome === 'resolved') {
    return say(
      "You worked through that part. Now let's try the next step yourself.",
      'Tumne yeh hissa samajh liya. Ab agla step khud try karo.',
    )
  }

  if (!decision.adaptedFromExperience) {
    return null
  }

  switch (decision.renderedStrategy) {
    case 'balance_analogy':
      return say(
        "Let's try a different way to understand both sides.",
        'Chalo dono sides ko ek alag tareeke se samajhte hain.',
      )
    case 'balance_unbalanced':
    case 'division_grouping':
      return say(
        "This step is still causing trouble, so let's look at it visually.",
        'Is step mein dikkat aa rahi hai, chalo ise visual tareeke se dekhte hain.',
      )
    case 'worked_micro_step':
      return say(
        "Let's break this step down one piece at a time.",
        'Chalo is step ko ek-ek chhote hisse mein dekhte hain.',
      )
    case 'substitution_check':
      return say(
        "Let's check whether this operation actually gives your new equation.",
        'Chalo check karte hain kya is operation se sach mein tumhari nayi equation banti hai.',
      )
    case 'simpler_example':
      return say(
        "This step is still tricky, so let's warm up with a simpler example first.",
        'Yeh step abhi mushkil lag raha hai, chalo pehle ek aasan example dekhte hain.',
      )
    default:
      return null
  }
}

export function formatStrategyPrompt(
  decision: TeachingDecision,
  equation: string,
  english: boolean,
): string {
  const say = (enText: string, hiText: string) => (english ? enText : hiText)
  switch (decision.strategy) {
    case 'acknowledge':
      return say(
        'Verified step. Both sides remain balanced.',
        'Sahi step. Dono sides barabar hain.',
      )
    case 'clarify_request':
      return say(
        'Could you write one linear equation step or tell me which operation you applied to both sides?',
        'Ek linear equation step likho ya batao dono sides par kaunsa operation lagaya?',
      )
    case 'balance_unbalanced':
      return say(
        `Look at ${equation} on a balance scale: changing only one side tilts the scale. Apply the exact same operation to the other side to keep both pans level.`,
        `${equation} ko tarazu par dekho: sirf ek side badalne se palda jhuk jaata hai. Barabari rakhne ke liye doosri taraf bhi wahi operation lagao.`,
      )
    case 'balance_analogy':
      return say(
        'Think of two equal bags of marbles: removing from one bag alone makes them unequal. Remove the same amount from both.',
        'Do barabar marble bags socho: sirf ek bag se nikaloge toh count alag ho jayega. Dono se barabar hatao.',
      )
    case 'worked_micro_step':
      return say(
        `Write the operation explicitly on both sides of ${equation} first, then simplify one number at a time.`,
        `${equation} ke dono sides par pehle operation saaf likho, phir ek-ek number simplify karo.`,
      )
    case 'division_grouping':
      return say(
        'Split the constant side into equal groups matching the number of x boxes.',
        'Constant wali side ko utne barabar groups mein baanto jitne x boxes hain.',
      )
    case 'substitution_check':
      return say(
        `Check your step by testing whether the stated operation actually transforms ${equation} into your new equation.`,
        `Check karo kya bataya hua operation sach mein ${equation} ko tumhari nayi equation mein badalta hai.`,
      )
    case 'simpler_example':
      return say(
        'Try a smaller warm-up first (like x + 2 = 5: subtract 2 from both sides to get x = 3), then return to this equation.',
        'Pehle ek chhota example try karo (jaise x + 2 = 5: dono taraf se 2 ghata kar x = 3), phir is equation par aao.',
      )
    case 'guide_question':
    default:
      if (decision.errorClass === 'arithmetic_slip') {
        return say(
          `Your operation direction makes sense, but recheck the arithmetic on each side of ${equation}.`,
          `Operation ka idea sahi hai, par ${equation} ki dono sides ka calculation phir check karo.`,
        )
      }
      if (decision.errorClass === 'sign_error') {
        return say(
          `Check the sign on ${equation}: which opposite operation cancels the constant term on both sides?`,
          `${equation} mein sign check karo: constant hatane ke liye kaunsa opposite operation dono taraf lagega?`,
        )
      }
      return say(
        `You changed one part of ${equation}. What must you do to the other side to keep both sides equal?`,
        `Tumne ${equation} ka ek hissa badla. Dono sides barabar rakhne ke liye doosri taraf kya karna hoga?`,
      )
  }
}
