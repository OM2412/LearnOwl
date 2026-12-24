import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parse, solution } from '../src/algebra.ts'
import { topics } from '../src/owl-dialogue.ts'
import type { Topic } from '../src/owl-intents.ts'
import { challenge, correct } from '../src/owl-quiz.ts'

type Question = ReturnType<typeof challenge>

const TOPICS: Topic[] = [
  'sign',
  'balance',
  'divide',
  'zero',
  'fraction',
  'brackets',
  'variable',
  'cancel',
  'verify',
  'next',
  'solution',
]
const CHOICE_TOPICS: Topic[] = ['zero', 'cancel']
const NUMERIC_TOPICS = TOPICS.filter((t) => !CHOICE_TOPICS.includes(t))
// n = round % 7 + 2, x = round % 5 + 3, parity = round % 2 -> full cycle of 70.
const CYCLE = 70

const numericQuestion = (answer: string): Question => ({
  task: '',
  answer,
  clue: '',
  choices: [],
})

/**
 * Verifies a numeric question using the real algebra engine:
 * - "A  →  B = ?": substituting the answer into B must keep A's solution.
 * - "A = B + ?" (no arrow): substituting the answer must give an identity.
 */
function assertNumericQuestionIsConsistent(q: Question, label: string) {
  const parts = q.task.split('→').map((p) => p.trim())
  if (parts.length === 2) {
    const before = solution(parse(parts[0]))
    const after = solution(parse(parts[1].replace('?', q.answer)))
    assert.equal(after, before, `${label}: answer must preserve the solution`)
    assert.notEqual(before, 'none', label)
    assert.notEqual(before, 'all', label)
  } else {
    assert.equal(parts.length, 1, label)
    assert.equal(
      solution(parse(parts[0].replace('?', q.answer))),
      'all',
      `${label}: answer must make both sides identical`,
    )
  }
}

describe('owl-quiz: question generation', () => {
  it('covers exactly the 11 tutor topics', () => {
    assert.equal(TOPICS.length, 11)
    assert.deepEqual([...topics].sort(), [...TOPICS].sort())
  })

  it('returns the documented structure for every topic and language', () => {
    for (const topic of TOPICS) {
      for (const en of [true, false]) {
        const q = challenge(topic, 0, en)
        assert.deepEqual(Object.keys(q).sort(), ['answer', 'choices', 'clue', 'task'])
        assert.equal(typeof q.task, 'string')
        assert.ok(q.task.length > 0)
        assert.equal(typeof q.answer, 'string')
        assert.ok(q.answer.length > 0)
        assert.equal(typeof q.clue, 'string')
        assert.ok(q.clue.length > 0)
        assert.ok(Array.isArray(q.choices))
        assert.equal(q.choices.length, CHOICE_TOPICS.includes(topic) ? 3 : 0)
      }
    }
  })

  it('localizes the clue for every topic in English and Hinglish', () => {
    for (const topic of TOPICS) {
      assert.notEqual(
        challenge(topic, 3, true).clue,
        challenge(topic, 3, false).clue,
        `${topic} clue should differ by language`,
      )
    }
  })

  it('keeps numeric tasks and answers language-independent', () => {
    for (const topic of NUMERIC_TOPICS) {
      const en = challenge(topic, 4, true)
      const hi = challenge(topic, 4, false)
      assert.equal(en.task, hi.task)
      assert.equal(en.answer, hi.answer)
    }
  })

  it('produces algebraically consistent numeric questions across a full round cycle', () => {
    for (const topic of NUMERIC_TOPICS) {
      for (let round = 0; round < CYCLE; round++) {
        const q = challenge(topic, round, true)
        assertNumericQuestionIsConsistent(q, `${topic} round ${round}`)
        assert.equal(correct(q, q.answer), true, `${topic} round ${round}`)
      }
    }
  })

  it('matches representative generated equations and answers', () => {
    // round 1 -> n = 3, x = 4
    assert.equal(challenge('divide', 1, true).task, '3x = 12  →  x = ?')
    assert.equal(challenge('divide', 1, true).answer, '4')
    assert.equal(challenge('fraction', 1, true).answer, '12')
    assert.equal(challenge('brackets', 1, true).answer, '12')
    assert.equal(challenge('variable', 1, true).answer, '13')
    assert.equal(challenge('balance', 1, true).answer, '12')
    // odd rounds give the subtraction-sign variant; even rounds fall back to the default task.
    assert.equal(challenge('sign', 1, true).answer, '7')
    assert.equal(challenge('sign', 2, true).task, challenge('balance', 2, true).task)
  })
})

describe('owl-quiz: multiple-choice questions', () => {
  it('verifies cancel questions against the real algebra engine', () => {
    const labels = {
      true: { all: 'Every real number', none: 'No solution' },
      false: { all: 'Har real number', none: 'Koi solution nahi' },
    } as const
    for (let round = 0; round < CYCLE; round++) {
      for (const en of [true, false]) {
        const q = challenge('cancel', round, en)
        const expected = solution(parse(q.task))
        // odd rounds give an identity, even rounds give a contradiction
        assert.equal(expected, round % 2 === 1 ? 'all' : 'none')
        if (expected !== 'all' && expected !== 'none') continue
        assert.equal(q.answer, labels[`${en}`][expected])
        assert.ok(q.choices.includes(q.answer))
      }
    }
  })

  it('always answers "every real number" for the multiply-by-zero question', () => {
    // Multiplying x = 7 by zero leaves 0 = 0, which algebra reports as an identity.
    assert.equal(solution(parse('0x = 0')), 'all')
    for (let round = 0; round < 10; round++) {
      assert.equal(challenge('zero', round, true).answer, 'Every real number')
      assert.equal(challenge('zero', round, false).answer, 'Har real number')
    }
  })

  it('accepts only the exact correct choice', () => {
    for (const topic of CHOICE_TOPICS) {
      for (const round of [0, 1]) {
        const q = challenge(topic, round, true)
        assert.equal(correct(q, q.answer), true)
        for (const wrong of q.choices.filter((c) => c !== q.answer)) {
          assert.equal(correct(q, wrong), false)
        }
        assert.equal(correct(q, q.answer.toLowerCase()), false)
        assert.equal(correct(q, ` ${q.answer}`), false)
        assert.equal(correct(q, '4'), false)
        assert.equal(correct(q, ''), false)
      }
    }
  })

  it('rejects an answer given in the other language', () => {
    const en = challenge('zero', 0, true)
    const hi = challenge('zero', 0, false)
    assert.equal(correct(en, hi.answer), false)
    assert.equal(correct(hi, en.answer), false)
  })

  it('provides three distinct choices and reverses their order when n is even', () => {
    for (const en of [true, false]) {
      const evenN = challenge('cancel', 0, en) // n = 2
      const oddN = challenge('cancel', 1, en) // n = 3
      assert.equal(new Set(evenN.choices).size, 3)
      assert.deepEqual(evenN.choices, [...oddN.choices].reverse())
    }
  })
})

describe('owl-quiz: numeric answer validation', () => {
  const four = challenge('divide', 1, true) // answer '4'

  it('accepts integer and equivalent decimal or fraction forms', () => {
    for (const raw of ['4', '+4', '04', '4.0', '4.00', '8/2', '8 / 2', '12/3', ' 4 ']) {
      assert.equal(correct(four, raw), true, `expected "${raw}" to be accepted`)
    }
  })

  it('accepts Devanagari digits', () => {
    assert.equal(correct(four, '४'), true)
    assert.equal(correct(four, '४.०'), true)
    assert.equal(correct(four, '८/२'), true)
  })

  it('accepts negative values with ASCII, Unicode minus, and en dash', () => {
    const q = numericQuestion('-3')
    for (const raw of ['-3', '−3', '–3', '-6/2', '-3.0']) {
      assert.equal(correct(q, raw), true, `expected "${raw}" to be accepted`)
    }
    assert.equal(correct(q, '3'), false)
  })

  it('compares rational answers exactly', () => {
    const half = numericQuestion('1/2')
    assert.equal(correct(half, '0.5'), true)
    assert.equal(correct(half, '.5'), true)
    assert.equal(correct(half, '2/4'), true)
    assert.equal(correct(half, '0.51'), false)
  })
})

describe('owl-quiz: invalid answers', () => {
  const four = challenge('divide', 1, true)

  it('rejects empty and whitespace-only input', () => {
    assert.equal(correct(four, ''), false)
    assert.equal(correct(four, '   '), false)
  })

  it('rejects wrong numeric values', () => {
    for (const raw of ['5', '3.9', '-4', '9/2', '0']) {
      assert.equal(correct(four, raw), false, `expected "${raw}" to be rejected`)
    }
  })

  it('rejects expressions instead of plain numbers', () => {
    for (const raw of ['2+2', '4x', 'x=4', 'x = 4', '2*2', '(4)', '16^0.5']) {
      assert.equal(correct(four, raw), false, `expected "${raw}" to be rejected`)
    }
  })

  it('rejects division by zero', () => {
    assert.equal(correct(four, '4/0'), false)
    assert.equal(correct(four, '0/0'), false)
  })

  it('rejects malformed fractions and unsupported formats', () => {
    for (const raw of ['1/2/3', '4/', '/4', '4.', '1,000', '1e3', '--4', '+-4', 'four', '٤', '4 4']) {
      assert.equal(correct(four, raw), false, `expected "${raw}" to be rejected`)
    }
  })
})

describe('owl-quiz: boundaries and determinism', () => {
  it('is deterministic for the same topic, round, and language', () => {
    for (const topic of TOPICS) {
      for (const round of [0, 6, 7, 34, 69]) {
        assert.deepEqual(challenge(topic, round, true), challenge(topic, round, true))
        assert.deepEqual(challenge(topic, round, false), challenge(topic, round, false))
      }
    }
  })

  it('repeats with a period of 70 rounds', () => {
    for (const topic of TOPICS) {
      for (const round of [0, 1, 4, 5, 6, 7, 13, 69]) {
        assert.deepEqual(challenge(topic, round, true), challenge(topic, round + CYCLE, true))
      }
    }
  })

  it('changes the question at the n (mod 7) and x (mod 5) boundaries', () => {
    assert.notEqual(challenge('divide', 6, true).task, challenge('divide', 7, true).task)
    assert.notEqual(challenge('divide', 4, true).task, challenge('divide', 5, true).task)
    // round 0 and round 5 share x (= 3) but differ in n (2 vs 7)
    assert.notEqual(challenge('fraction', 0, true).task, challenge('fraction', 5, true).task)
    // round 35 is a multiple of both 7 and 5, so parity-independent topics repeat round 0
    assert.deepEqual(challenge('fraction', 35, true), challenge('fraction', 0, true))
  })

  it('stays consistent for a large non-negative round value', () => {
    for (const topic of NUMERIC_TOPICS) {
      const q = challenge(topic, 1_000_003, true)
      assertNumericQuestionIsConsistent(q, `${topic} large round`)
      assert.equal(correct(q, q.answer), true)
    }
  })
})
