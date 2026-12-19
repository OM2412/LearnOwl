import model from './owl-model.json' with { type: 'json' }
import { checkLinearStep, type StepFeedback } from './linear-equations'

const vocabulary = new Map(model.grams.map((g, i) => [g, i]))
export function predict(text: string) {
  const input = text.slice(0, 600).toLowerCase().replace(/\s+/g, ' ')
  const counts = new Map<number, number>()
  for (let n = 2; n <= 4; n++) {
    for (let i = 0; i + n <= input.length; i++) {
      const id = vocabulary.get(input.slice(i, i + n))
      if (id !== undefined) counts.set(id, (counts.get(id) ?? 0) + 1)
    }
  }
  let layer = Array<number>(vocabulary.size).fill(0)
  for (const [id, count] of counts) layer[id] = (1 + Math.log(count)) * model.idf[id]
  const norm = Math.hypot(...layer) || 1
  layer = layer.map(value => value / norm)
  model.weights.forEach((matrix, index) => {
    const output = [...model.bias[index]]
    layer.forEach((value, i) => {
      if (value) matrix[i].forEach((w, j) => { output[j] += w * value })
    })
    layer = index === 2 ? output : output.map(value => Math.max(0, value))
  })
  const peak = Math.max(...layer)
  const score = 1 / layer.reduce((sum, x) => sum + Math.exp(x - peak), 0)
  return { label: model.labels[layer.indexOf(peak)], score, features: counts.size }
}

const messages = {
  explain: ['What did you change on each side? Include the number.', 'Dono sides par kya badla? Number bhi likho.'],
  clarify: ['Describe just one operation and its number. Which sides changed?', 'Ek operation aur uska number batao. Kis taraf change kiya?'],
  balance: ['Changing just one side can break equality. What must happen on the other side?', 'Sirf ek side badalne se balance bigad sakta hai. Doosri taraf kya karoge?'],
  match: ['Subtracting 3 on both sides explains this step. Why does the equality hold?', 'Dono taraf se 3 ghatana is step se match karta hai. Balance kyun bana raha?'],
  conflict: ['Your equation works, but that operation alone does not produce it. Compare 11 with 8. What changed?', 'Equation sahi hai, par sirf is operation se yeh step nahi aata. 11 se 8 kaise hua?'],
  arithmetic: ['Check the arithmetic. Write 11 − 3 on the right and simplify again.', 'Calculation check karo. Right par 11 − 3 likh kar phir simplify karo.'],
  missing: ['The answer checks out. That single operation does not explain the full solution. Show the missing steps.', 'Answer sahi hai. Sirf is operation se poora solution nahi milta. Beech ke steps dikhao.'],
  bridge: ['Show the intermediate equation before isolating x. What did you do first?', 'x ko akela karne se pehle wali equation dikhao. Pehla operation kya tha?'],
  help: ['Think of a balance. What undoes +3 while keeping both pans equal?', 'Tarazu socho. +3 ko kaise hataoge taaki dono palde barabar rahein?'],
  div: ['What number are you dividing both sides by? Show how it affects every term.', 'Dono sides ko kis number se divide kar rahe ho? Har term par asar dikhao.'],
  mul: ['Which factor are you multiplying by? Apply it to every term.', 'Kis number se multiply kar rahe ho? Har term par lagao.'],
  add: ['If you add a number, how does the right side change?', 'Agar number jodoge toh right side kaise badlegi?'],
  sub: ['Which number did you subtract from each side?', 'Dono taraf se kaunsa number ghataya?'],
} as const

type Action = keyof typeof messages
function choose(step: StepFeedback, raw: string): Action {
  const s = raw.toLowerCase().trim().replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x966))
    .replace(/[.!।]$/, '').replace(/\s+/g, ' ').replace(/\bthree\b|तीन/g, '3')
  if (!s) return 'explain'
  if (s.length > 180 || /\b(not|never|didn.t|nahi|nhi|mat|ignore|instead|except|but|then|and|aur|phir)\b|नहीं|नही|फिर|और|\?/.test(s)) return 'clarify'
  if (/(only|sirf|bas|सिर्फ|केवल) (from the |the |on |on the )?(left|right|one|lhs|rhs|ek|एक|बाएं|दाएं)/.test(s)) return 'balance'
  const prediction = predict(s)
  // Only a complete, narrowly matched statement may earn positive feedback.
  const english = /^(?:i |we )?(subtract(?:ed)?|remove(?:d)?|add(?:ed)?|divide(?:d)?|multipl(?:y|ied)) (?:by )?(\d+) (?:from|on|to) (?:both sides|each side)$/.exec(s)
  const local = /^(?:maine |मैंने )?(?:dono (?:taraf|side|sides)|दोनों (?:तरफ|ओर)) (?:se |par |pe |से )?(\d+) (ghataya|ghataye|ghata diya|hata diya|minus kiya|joda|jod diya|add kiya|plus kiya|घटाया|घटाए|हटाया|जोड़ा)$/.exec(s)
  if (english || local) {
    const op = english?.[1] ?? local?.[2] ?? ''
    const amount = english?.[2] ?? local?.[1]
    const subtract = /^(subtract|remove|ghat|hata|minus|घटा|हटा)/.test(op)
    const aligns = subtract && amount === '3'
    if (step.outcome === 'subtracted') return aligns ? 'match' : 'conflict'
    if (step.outcome === 'incorrect' && aligns) return 'arithmetic'
    if (step.outcome === 'solved') return aligns ? 'bridge' : 'missing'
    return 'clarify'
  }
  if (step.outcome === 'solved') return 'bridge'
  if (prediction.score < .85 || prediction.features < 5) return 'clarify'
  const cues = {
    sub: /subtract|minus|ghata|remove|घटा|हटा/,
    add: /\badd|plus|jod|जोड़/,
    div: /divid|bhaag|bhag|भाग/,
    mul: /multipl|guna|गुणा/,
    help: /help|stuck|confus|hint|kaise|मदद|कैसे/,
  }
  const hits = (Object.keys(cues) as (keyof typeof cues)[]).filter(k => cues[k].test(s))
  return hits.length === 1 && hits[0] === prediction.label ? hits[0] : 'clarify'
}

export function coach(equation: string, reason: string, language: 'english' | 'hinglish') {
  const step = checkLinearStep(equation, language)
  if (step.outcome === 'unsupported' || step.outcome === 'unreadable') return { ...step, action: 'rewrite' }
  const action = choose(step, reason)
  const hint = messages[action][language === 'english' ? 0 : 1]
  const keep = step.outcome === 'incorrect' || action === 'match' || step.outcome === 'solved'
  return { ...step, action, message: keep ? step.message + ' ' + hint : hint }
}
