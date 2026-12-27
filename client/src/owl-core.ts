import {apply,check,parse,show,solution,finished,proof,hint} from './algebra'
import {notebookFeedback} from './notebook-feedback'
import {readClaim} from './owl-claims'
import {explain,solveRows,topicName,topics,type Context,type Reply} from './owl-dialogue'
import {
  SUPPORTED_RENDER_STRATEGIES,
  countHintRequests,
  formatStrategyPrompt,
  formatStudentRationale,
  hasEquationReveal,
  isMisconceptionClass,
  recordAssistedReveal,
  recordExperience,
  type Episode,
  type ExperienceState,
  type OutcomeEvent,
  type RecordOptions,
  type StrategyId,
  type TeachingDecision,
} from './owl-experience'
import {classify,type Topic} from './owl-intents'
import {planUnbalancedBalance,type Scene} from './visual-plan'

export function review(input:string,c:Context,chosen?:Topic):{reply:Reply;advance?:string;cloud:boolean}{
  const say=(a:string,b:string)=>c.english?a:b
  const stop=(text:string)=>({reply:{topic:'clarify' as const,text,rows:[],quiz:false,visual:false},cloud:false})
  const q=input.trim().replace(/[−–]/g,'-').replace(/[×·]/g,'*').replace(/÷/g,'/').replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406))
  if(!q||q.length>400)return stop(say('Send one short step.','Ek chhota step bhejo.'))
  const split=q.split(/\s*(?:,|→|->|=>|\bgot\b|\bmila\b)\s*/i)
  const claim=readClaim(split[0])
  const clarify=()=>stop(say('Show one operation and its result, for example “subtract 3 from both sides, 2x=8”.','Ek operation aur result likho, jaise “dono taraf se 3 ghataya, 2x=8”.'))
  try{
    const p=parse(c.equation)
    if(!chosen&&claim){
      if(split.length>2||split[1]==='')return clarify()
      const {op,amount}=claim
      if((op==='divide'||op==='multiply')&&/[x]/.test(amount))return stop(say('Use a known nonzero number to scale both sides.','Multiply ya divide ke liye nonzero number lo.'))
      if((op==='divide'||op==='multiply')&&show(parse(amount+'=0'))==='0 = 0')
        return {reply:explain('',c,'zero'),cloud:false}
      const expected=apply(p,op,amount)
      const reply=explain(q,c)
      if(split.length===1)return {reply:{...reply,quiz:false},cloud:false}
      const result=parse(split[1])
      if(check(p,op,amount,result)!=='ok'||solution(p)!==solution(result))return {reply:{...reply,quiz:false},cloud:false}
      const advance=show(expected)
      if(show(parse(advance))!==advance||reply.topic==='clarify')return clarify()
      const end=finished(expected)
      return {advance,cloud:false,reply:{...reply,quiz:end,rows:[...reply.rows.slice(0,1),{label:say('Verified','Sahi step'),math:advance},...(end?[{label:say('Check','Jaanch'),math:proof(p)}]:[])],
        text:reply.text+say(end?' Check the substitution below.':' What will you do to both sides next?',end?' Neeche substitution dekho.':' Ab dono taraf kya karoge?')}}
    }
    if(!chosen&&q.includes('=')){
      if(/\/\s*0(?![.\d])/.test(q))return {reply:explain('',c,'zero'),cloud:false}
      if(/\b(did not|didn't|without|nahi|bina)\b|नहीं/i.test(q))
        return stop(say('How did you get that value? Inspection or a different valid method can also work.','Value kaise mili? Seedha dekh kar ya kisi aur sahi tareeke se bhi mil sakti hai.'))
      return {reply:{...explain(q,c),quiz:false},cloud:false}
    }
    if(!chosen&&/(?:\bhint\b|agla step|संकेत)/i.test(q))return {reply:explain('',c,'next'),cloud:false}
    const reply=explain(q,c,chosen)
    return {reply,cloud:!chosen&&q.length<=320&&!/@|\d(?:[ ()-]{0,3}\d){6}|https?:|password|api key|system prompt|ignore[\s\S]*instructions/i.test(q)}
  }catch{return clarify()}
}

export function coach(value:unknown,c:Context):Reply|null{
  if(!value||typeof value!=='object'||Array.isArray(value))return null
  const keys=Object.keys(value)
  if(keys.length!==2||!Object.hasOwn(value,'topic')||!Object.hasOwn(value,'style'))return null
  const {topic,style}=value as {topic:unknown;style:unknown}
  if(typeof topic!=='string'||!topics.includes(topic as Topic)||topic==='solution'||topic==='verify')return null
  const chosen=topic as Topic
  if(style==='hint')return explain('',c,'next')
  if(style==='example'&&['balance','brackets','variable','sign'].includes(chosen))
    return explain('again',{...c,previous:chosen})
  if(style==='example'||style==='concept')return explain('',c,chosen)
  return null
}

export type ExperienceReviewOptions = RecordOptions & {
  allowReveal?: boolean
}

export type ExperienceReviewResult = {
  reply: Reply
  advance?: string
  cloud: boolean
  experience: ExperienceState
  episode: Episode
  decision: TeachingDecision
  outcomeEvent: OutcomeEvent | null
  rationale: string | null
  canRevealSolution: boolean
  revealedSolution: boolean
  hintStage: 0 | 1 | 2
  assisted: boolean
  duplicate: boolean
  visualScenes: readonly Scene[] | null
}

function buildStrongerHintReply(equation: string, english: boolean): Reply {
  const say = (a: string, b: string) => (english ? a : b)
  try {
    const p = parse(equation)
    const move = hint(p)
    if (!move) {
      return {
        topic: 'next',
        text: say(
          'This equation is already at its final form or special case. Check what remains on each side.',
          'Yeh equation aakhri step ya special case par hai. Dono sides par kya bacha hai dekho.',
        ),
        rows: [{ label: say('Current equation', 'Abhi ki equation'), math: show(p) }],
        quiz: false,
        visual: false,
      }
    }
    const [op, value] = move
    const [lhs, rhs] = show(p).split(' = ')
    const sign: Record<string, string> = {
      add: '+',
      subtract: '−',
      divide: '÷',
      multiply: '×',
      swap: '⇄',
      simplify: '',
    }
    const setup =
      op === 'swap'
        ? `${rhs} = ${lhs}`
        : `(${lhs}) ${sign[op]} (${value}) = (${rhs}) ${sign[op]} (${value})`
    return {
      topic: 'next',
      text: say(
        'Stronger hint: apply this exact operation to both sides and simplify each side yourself. If you are still stuck, you can reveal the full worked steps below.',
        'Thoda aur hint: dono taraf yahi exact operation lagao aur khud simplify karo. Agar ab bhi atak rahe ho, neeche se poore steps dekh sakte ho.',
      ),
      rows: [
        { label: say('Current equation', 'Abhi ki equation'), math: show(p) },
        { label: say('Write on both sides', 'Dono taraf likho'), math: setup },
      ],
      quiz: false,
      visual: false,
    }
  } catch {
    return {
      topic: 'next',
      text: say(
        'Try applying one inverse operation to both sides first.',
        'Pehle dono taraf ek opposite operation lagane ki koshish karo.',
      ),
      rows: [],
      quiz: false,
      visual: false,
    }
  }
}

export function reviewWithExperience(
  input: string,
  c: Context,
  experienceState: ExperienceState,
  chosen?: Topic,
  options: ExperienceReviewOptions = {},
): ExperienceReviewResult {
  const say = (a: string, b: string) => (c.english ? a : b)
  const supportedStrategies: readonly StrategyId[] =
    options.supportedStrategies ?? SUPPORTED_RENDER_STRATEGIES

  // 1. Explicit worked-solution reveal path (always recorded as assisted help; never independent success).
  if (options.allowReveal) {
    const rev = recordAssistedReveal(experienceState, c.equation, {
      attemptId: options.attemptId,
      ts: options.ts,
    })
    let rows: Reply['rows']
    try {
      rows = solveRows(c.equation, c.english)
    } catch {
      rows = []
    }
    const decision: TeachingDecision = Object.freeze({
      strategy: 'worked_micro_step',
      selectedStrategy: 'worked_micro_step',
      renderedStrategy: 'worked_micro_step',
      usedRenderFallback: false,
      errorClass: 'none',
      pattern: rev.episode.pattern,
      misconceptionConfidence: 'insufficient',
      strategyReliability: 'insufficient',
      retrievalScope: 'none',
      adaptedFromExperience: false,
      skippedStrategies: Object.freeze([]),
      rationale: 'Explicit worked-solution reveal recorded as assisted help.',
    })
    return {
      reply: {
        topic: 'solution',
        text: say(
          'Here are the worked steps (recorded as assisted help). Study each line, then try a similar equation yourself.',
          'Yeh poore steps hain (assisted help ke roop mein record hue). Har line samjho, phir ek naya sawaal khud try karo.',
        ),
        rows,
        quiz: false,
        visual: false,
      },
      advance: undefined,
      cloud: false,
      experience: rev.state,
      episode: rev.episode,
      decision,
      outcomeEvent: rev.outcomeEvent,
      rationale: say(
        'Worked steps shown with assistance.',
        'Poore steps madad ke saath dikhaye gaye.',
      ),
      canRevealSolution: false,
      revealedSolution: true,
      hintStage: 2,
      assisted: true,
      duplicate: rev.duplicate,
      visualScenes: null,
    }
  }

  // 2. Progressive help gate: intercept direct solution requests AND accidental again/why-after-hint leaks.
  const trimmed = input.trim()
  const detectedIntent = chosen ?? classify(trimmed)
  const isAccidentalSolutionLeak =
    !chosen &&
    (detectedIntent === 'again' || detectedIntent === 'why') &&
    c.previous === 'next'
  const isSolutionRequest =
    chosen === 'solution' ||
    (!chosen && detectedIntent === 'solution') ||
    isAccidentalSolutionLeak

  if (isSolutionRequest) {
    const priorHints = countHintRequests(experienceState, c.equation)
    const recorded = recordExperience(experienceState, c.equation, trimmed || 'hint', {
      ...options,
      assisted: true,
      supportedStrategies,
    })
    if (priorHints === 0) {
      const guiding = explain('', c, 'next')
      return {
        reply: {
          ...guiding,
          topic: 'next',
          text:
            guiding.text +
            say(
              ' Try this first step before revealing the full answer.',
              ' Poora jawab dekhne se pehle yeh pehla step try karo.',
            ),
          quiz: false,
        },
        advance: undefined,
        cloud: false,
        experience: recorded.state,
        episode: recorded.episode,
        decision: recorded.decision,
        outcomeEvent: recorded.outcomeEvent,
        rationale: say(
          "Let's start with a small hint before showing the full steps.",
          'Poore steps dikhane se pehle ek chhota hint lete hain.',
        ),
        canRevealSolution: true,
        revealedSolution: false,
        hintStage: 1,
        assisted: true,
        duplicate: recorded.duplicate,
        visualScenes: null,
      }
    }

    return {
      reply: buildStrongerHintReply(c.equation, c.english),
      advance: undefined,
      cloud: false,
      experience: recorded.state,
      episode: recorded.episode,
      decision: recorded.decision,
      outcomeEvent: recorded.outcomeEvent,
      rationale: say(
        "Here is a stronger hint. You can also reveal the worked steps if you're still stuck.",
        'Yeh thoda aur clear hint hai. Agar ab bhi atak rahe ho toh poore steps dekh sakte ho.',
      ),
      canRevealSolution: true,
      revealedSolution: false,
      hintStage: 2,
      assisted: true,
      duplicate: recorded.duplicate,
      visualScenes: null,
    }
  }

  // 3. Normal deterministic review + experience recording with truthful strategy attribution.
  const base = review(input, c, chosen)
  const alreadyAssisted =
    Boolean(options.assisted) || hasEquationReveal(experienceState, c.equation)
  // Only advertise 'balance_unbalanced' as renderable if the deterministic visual planner validates a scene.
  const candidateUnbalancedScenes = !chosen
    ? planUnbalancedBalance(c.equation, input, c.english)
    : null
  const effectiveSupportedStrategies: readonly StrategyId[] =
    candidateUnbalancedScenes
      ? supportedStrategies
      : supportedStrategies.filter((s) => s !== 'balance_unbalanced')

  const recorded = recordExperience(experienceState, c.equation, input, {
    ...options,
    assisted: alreadyAssisted,
    supportedStrategies: effectiveSupportedStrategies,
  })
  const { decision, episode, outcomeEvent, state, duplicate } = recorded
  const rationale = formatStudentRationale(decision, outcomeEvent, c.english)

  // Preserve deterministic algebra authority: adapt pedagogical framing for verified misconceptions.
  if (!chosen && isMisconceptionClass(decision.errorClass)) {
    const adaptedText = formatStrategyPrompt(decision, c.equation, c.english)
    const activeUnbalancedScenes =
      decision.renderedStrategy === 'balance_unbalanced' &&
      candidateUnbalancedScenes
        ? candidateUnbalancedScenes
        : null
    // Only mark visual: true if an actually validated visual scene is rendered.
    const renderedVisual =
      activeUnbalancedScenes !== null ||
      decision.renderedStrategy === 'division_grouping'
    const topic: Topic =
      decision.errorClass === 'sign_error' ? 'sign' : 'balance'
    return {
      reply: {
        ...base.reply,
        topic: base.reply.topic === 'clarify' ? topic : base.reply.topic,
        text: adaptedText,
        visual: renderedVisual,
        quiz: false,
      },
      advance: undefined,
      cloud: false,
      experience: state,
      episode,
      decision,
      outcomeEvent,
      rationale,
      canRevealSolution: decision.adaptedFromExperience,
      revealedSolution: false,
      hintStage: 0,
      assisted: alreadyAssisted,
      duplicate,
      visualScenes: activeUnbalancedScenes,
    }
  }

  // Never mark independent quiz completion if full worked solution was already revealed for this equation.
  const safeReply = alreadyAssisted ? { ...base.reply, quiz: false } : base.reply

  return {
    ...base,
    reply: safeReply,
    experience: state,
    episode,
    decision,
    outcomeEvent,
    rationale,
    canRevealSolution: base.reply.topic === 'next',
    revealedSolution: false,
    hintStage: base.reply.topic === 'next' ? 1 : 0,
    assisted: alreadyAssisted,
    duplicate,
    visualScenes: null,
  }
}

export type NotebookDoubtInput = {
  base: string
  claim: string
  submitted: string
  operation: string
  amount: string
  english: boolean
}

export type NotebookDoubtResult = ExperienceReviewResult & {
  attemptInput: string
  usedNotebookFeedback: boolean
}

const NOTEBOOK_FEEDBACK_STRATEGIES: readonly StrategyId[] = Object.freeze([
  'worked_micro_step',
])

const NOTEBOOK_RAW_SUBMISSION_OPS = new Set(['unknown', 'swap', 'simplify'])

function isSameNormalizedEquation(a: string, b: string): boolean {
  try {
    return show(parse(a)) === show(parse(b))
  } catch {
    return false
  }
}

function compactNormalizedEquation(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 2406))
    .replace(/[−–]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '')
}

function isValidSyntacticSimplification(
  base: string,
  submitted: string,
): boolean {
  try {
    const pBase = parse(base)
    const pSub = parse(submitted)
    if (check(pBase, 'simplify', '', pSub) !== 'ok') return false

    const normBase = compactNormalizedEquation(base)
    const normSub = compactNormalizedEquation(submitted)
    if (normBase === normSub) return false

    const baseSides = normBase.split('=')
    const subSides = normSub.split('=')
    const canonSides = compactNormalizedEquation(show(pBase)).split('=')
    if (
      baseSides.length !== 2 ||
      subSides.length !== 2 ||
      canonSides.length !== 2
    ) {
      return false
    }

    let anySideSimplified = false
    for (let i = 0; i < 2; i++) {
      const b = baseSides[i]
      const s = subSides[i]
      const c = canonSides[i]
      if (s === b) continue
      if (b === c) return false
      const reachedCanonical = s === c
      const removedBrackets = b.includes('(') && !s.includes('(')
      const shortened = s.length < b.length
      if (!reachedCanonical && !removedBrackets && !shortened) {
        return false
      }
      anySideSimplified = true
    }

    return anySideSimplified
  } catch {
    return false
  }
}

export function reviewNotebookDoubt(
  doubt: NotebookDoubtInput,
  experienceState: ExperienceState,
  options: ExperienceReviewOptions = {},
): NotebookDoubtResult {
  const attemptInput = NOTEBOOK_RAW_SUBMISSION_OPS.has(doubt.operation)
    ? doubt.submitted
    : doubt.claim

  // Starting-line handoff (Line 1, operation='unknown', base === submitted) OR
  // a valid syntactic simplification handed off for next-step guidance:
  // provide next-step guidance without recording a false 'unchanged' misconception
  // or fabricating an independent verified transformation.
  const isStartingLine =
    doubt.operation === 'unknown' &&
    isSameNormalizedEquation(doubt.base, doubt.submitted)
  const isValidSimplify =
    doubt.operation === 'simplify' &&
    isValidSyntacticSimplification(doubt.base, doubt.submitted)

  if (isStartingLine || isValidSimplify) {
    const targetEquation = isValidSimplify ? doubt.submitted : doubt.base
    const res = reviewWithExperience(
      topicName('next', doubt.english),
      { equation: targetEquation, english: doubt.english },
      experienceState,
      'next',
      { ...options, assisted: true },
    )
    return {
      ...res,
      reply: { ...res.reply, quiz: false },
      advance: undefined,
      cloud: false,
      assisted: true,
      visualScenes: null,
      attemptInput,
      usedNotebookFeedback: false,
    }
  }

  const noteReply = notebookFeedback(
    doubt.base,
    doubt.submitted,
    doubt.operation,
    doubt.amount,
    doubt.english,
  )

  // When deterministic Notebook feedback overrides the reply (showing a non-visual
  // worked comparison), restrict supportedStrategies so outcome attribution never
  // credits an unshown visual strategy, and mark assisted so it never counts as
  // independent success.
  const reviewOptions: ExperienceReviewOptions = noteReply
    ? {
        ...options,
        assisted: true,
        supportedStrategies: options.supportedStrategies
          ? options.supportedStrategies.filter(
              (s) => s !== 'balance_unbalanced' && s !== 'division_grouping',
            )
          : NOTEBOOK_FEEDBACK_STRATEGIES,
      }
    : options

  const res = reviewWithExperience(
    attemptInput,
    { equation: doubt.base, english: doubt.english },
    experienceState,
    undefined,
    reviewOptions,
  )

  if (noteReply) {
    return {
      ...res,
      reply: { ...noteReply, quiz: false },
      advance: undefined,
      cloud: false,
      visualScenes: null,
      assisted: true,
      attemptInput,
      usedNotebookFeedback: true,
    }
  }

  return {
    ...res,
    cloud: false,
    attemptInput,
    usedNotebookFeedback: false,
  }
}
