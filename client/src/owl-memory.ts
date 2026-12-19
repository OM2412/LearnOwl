import { coach } from './owl-agent'

type Language = 'english' | 'hinglish'
type Attempt = { equation: string; reason: string }
type Stage = 'start' | 'divide' | 'done'
type Memory = { stage: Stage; tries: number; lastError: string; repeats: number }
export const initial: Memory = { stage: 'start', tries: 0, lastError: '', repeats: 0 }
export type Session = { before: Memory; attempt: Attempt }

// Require a full statement before crediting an explanation.
function operation(raw: string) {
  const s = raw.trim().toLowerCase().replace(/[.!।]$/, '').replace(/\s+/g, ' ')
    .replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x966))
    .replace(/\btwo\b|दो(?= |$)/g,'2').replace(/\bthree\b|तीन/g,'3')
  if (/^(?:i |we )?(?:halved (?:both sides|each side)|split both sides into (?:2|two) equal groups|multiplied both sides by (?:one half|1\/2)|divided both sides by 2 because 2x means twice x)$/.test(s)) return 'divide'
  const english = /^(?:i |we )?(subtract(?:ed)?|remove(?:d)?|add(?:ed)?) (\d+) (?:from|to|on) (?:both sides|each side)$/.exec(s)
  const division = /^(?:i |we )?(divided?|multipl(?:y|ied)) (?:both sides|each side) by (\d+)$/.exec(s)
  const local = /^(?:maine |मैंने )?(?:dono (?:taraf|side|sides)|दोनों (?:तरफ|ओर)) (?:ko |se |par |pe |से |को )?(\d+) (?:se |से )?(ghataya|ghataye|ghata diya|hata diya|minus kiya|joda|jod diya|add kiya|plus kiya|घटाया|घटाए|हटाया|जोड़ा|divide kiya|bhaag diya|bhag diya|भाग दिया|guna kiya|गुणा किया)$/.exec(s)
  const op = division?.[1] ?? local?.[2] ?? english?.[1]
  const amount = division?.[2] ?? local?.[1] ?? english?.[2]
  if (!op) return 'unknown'
  if (/^(subtract|remove|ghat|hata|minus|घटा|हटा)/.test(op) && amount === '3') return 'subtract'
  if (/^(divid|bhaag|bhag|भाग)/.test(op) && amount === '2') return 'divide'
  return 'other'
}

export function review(before: Memory, attempt: Attempt, lang: Language) {
  const en = lang === 'english'
  const say = (a: string, b: string) => en ? a : b
  const result = coach(attempt.equation, attempt.reason, lang)
  const op = operation(attempt.reason)
  const stage = before.stage
  const base = stage === 'start' ? '2x + 3 = 11' : '2x = 8'
  function reply(action: string, message: string, next: Stage = stage) {
    const key = action === 'retry' ? result.title : action
    const repeats = key === before.lastError ? before.repeats + 1 : 1
    const memory = { stage: next, tries: before.tries + 1, lastError: key, repeats }
    if (repeats >= 2 && ['retry','conflict','explain','balance'].includes(action)) {
      message = stage === 'start'
        ? say('Try writing 2x + 3 − 3 on the left. What must you write on the right to keep the balance?', 'Left par 2x + 3 − 3 likho. Balance rakhne ke liye right par kya likhoge?')
        : say('Picture 8 counters shared equally between two boxes. Write the division on both sides.', '8 counters ko do barabar boxes mein baanto. Dono sides par division likho.')
    }
    return { ...result, action, message, memory, base }
  }
  if (result.outcome === 'unsupported' || result.outcome === 'unreadable') return reply('rewrite',result.message)
  if (result.outcome === 'incorrect') {
    return reply('retry', stage === 'start' ? result.message : say('Return to 2x = 8. If two boxes total 8, how much is in one?', '2x = 8 par wapas aao. Do boxes mein total 8 hain, ek mein kitne?'))
  }
  if (result.action === 'balance' || /^(?:i )?(?:divided|subtracted|added|multiplied) (?:only )?(?:the )?(?:left|right) side\b/i.test(attempt.reason)) {
    return reply('balance',say('What did you do on the other side to keep equality?', 'Equality rakhne ke liye doosri taraf kya kiya?'))
  }
  if (result.outcome === 'subtracted') {
    if (op === 'subtract') return reply('advance',say('Both sides lost 3. Now 2x = 8. How can you find one x?', 'Dono taraf se 3 ghate. Ab 2x = 8 hai. Ek x kaise nikaloge?'),'divide')
    if (op !== 'unknown') return reply('conflict',say('That operation alone does not turn 11 into 8. What does?', 'Is operation se 11 se 8 nahi banta. Kaunsa operation lagega?'))
    if (stage !== 'start') return reply('repeat',say('You already reached 2x = 8. How do you undo multiplication by 2?', '2x = 8 aa chuka hai. 2 se multiplication kaise hataoge?'))
    return reply('explain',say('The equation works. What did you subtract from both sides?', 'Equation sahi hai. Dono taraf se kya ghataya?'))
  }
  if (result.outcome === 'solved') {
    if (stage === 'start') return reply('bridge',say('The value works. Show the equation after removing +3 and explain that step.', 'Value sahi hai. +3 hatane ke baad wali equation aur uska reason likho.'))
    if (op === 'divide') return reply('complete',say('You divided both sides by 2. Check your answer with 2 × 4 + 3 = 11. Why did division keep the sides equal?', 'Dono taraf 2 se divide kiya. Check karo 2 × 4 + 3 = 11. Division ke baad equality kyun bani rahi?'),'done')
    if (op !== 'unknown') return reply('conflict',say('From 2x = 8, that operation alone does not isolate x. Which operation undoes ×2?', '2x = 8 se is operation se x akela nahi hota. ×2 ko kaise hataoge?'))
    return reply('explain',say('What operation took both sides from 2x = 8 to x = 4? Include the number.', '2x = 8 se x = 4 tak dono taraf kya kiya? Number bhi batao.'))
  }
  return reply('alternative',say('This preserves the solution. To check this method, show the step that removes +3 from the original equation.', 'Solution same hai. Original equation se +3 hatane wala step dikhao.'))
}

export function remember(previous: Session | null, attempt: Attempt): Session {
  const before = previous ? review(previous.before, previous.attempt, 'english').memory : initial
  return { before, attempt }
}
