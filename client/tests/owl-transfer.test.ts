import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parse, solution } from '../src/algebra.ts'
import type { Topic } from '../src/owl-intents.ts'
import { transfer } from '../src/owl-transfer.ts'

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

function extractEquation(task: string): string {
  const suffix = '   →   x = ?'
  assert.ok(task.endsWith(suffix), `expected task "${task}" to end with "${suffix}"`)
  return task.slice(0, -suffix.length)
}

function assertInvalidChallenge(params: string, topic: Topic = 'balance') {
  assert.throws(
    () => transfer(topic, params, true),
    (error: unknown) => error instanceof Error && error.message === 'Invalid challenge',
    `expected Invalid challenge for "${params}"`,
  )
}

describe('owl-transfer: input validation', () => {
  it('accepts valid four-token parameter strings including regex boundaries', () => {
    const valid = [
      '2 1 2 +',
      '2 1 2 -',
      '9 9 9 +',
      '9 9 9 -',
      '3 5 7 +',
      '8 9 2 -',
    ]
    for (const params of valid) {
      const result = transfer('balance', params, true)
      const expectedX = params.split(' ')[2]
      assert.equal(result.answer, expectedX)
    }
  })

  it('rejects empty strings and invalid token counts', () => {
    for (const params of ['', '   ', '3 2 5', '3 2 5 + 1', '3']) {
      assertInvalidChallenge(params)
    }
  })

  it('rejects invalid operators including Unicode minus', () => {
    for (const params of ['3 2 5 *', '3 2 5 /', '3 2 5 =', '3 2 5 −', '3 2 5 ++']) {
      assertInvalidChallenge(params)
    }
  })

  it('rejects out-of-range numbers', () => {
    const outOfRange = [
      '1 2 5 +',
      '0 2 5 +',
      '10 2 5 +',
      '3 0 5 +',
      '3 10 5 +',
      '3 2 1 +',
      '3 2 0 +',
      '3 2 10 +',
      '-3 2 5 +',
    ]
    for (const params of outOfRange) {
      assertInvalidChallenge(params)
    }
  })

  it('rejects malformed whitespace and non-ASCII or non-digit tokens', () => {
    const malformed = [
      ' 3 2 5 +',
      '3 2 5 + ',
      '3  2 5 +',
      '3\t2 5 +',
      '3 2 5 +\n',
      'a 2 5 +',
      '3 2.5 5 +',
      '३ 2 5 +',
    ]
    for (const params of malformed) {
      assertInvalidChallenge(params)
    }
  })
})

describe('owl-transfer: topic coverage and return shape', () => {
  it('returns the expected object shape and localized clues for every topic', () => {
    for (const topic of TOPICS) {
      const en = transfer(topic, '3 2 5 +', true)
      const hi = transfer(topic, '3 2 5 +', false)

      assert.deepEqual(Object.keys(en).sort(), ['answer', 'choices', 'clue', 'task'])
      assert.deepEqual(en.choices, [])
      assert.equal(en.answer, '5')
      assert.equal(hi.answer, '5')
      assert.equal(en.task, hi.task)
      assert.ok(en.clue.length > 0)
      assert.ok(hi.clue.length > 0)
      assert.notEqual(en.clue, hi.clue, `expected localized clue for topic "${topic}"`)
    }
  })

  it('formats divide and variable templates identically', () => {
    for (const topic of ['divide', 'variable'] as const) {
      assert.equal(extractEquation(transfer(topic, '3 2 5 +', true).task), '3x = 15')
      assert.equal(extractEquation(transfer(topic, '3 2 5 -', true).task), '3x = 15')
    }
  })

  it('formats brackets template for positive and negative signs', () => {
    assert.equal(extractEquation(transfer('brackets', '3 2 5 +', true).task), '3(x + 2) = 21')
    assert.equal(extractEquation(transfer('brackets', '3 2 5 -', true).task), '3(x - 2) = 9')
  })

  it('formats fraction template for positive and negative signs', () => {
    assert.equal(
      extractEquation(transfer('fraction', '3 2 5 +', true).task),
      '(x + 2)/3 = 7/3',
    )
    assert.equal(
      extractEquation(transfer('fraction', '3 2 5 -', true).task),
      '(x - 2)/3 = 3/3',
    )
  })

  it('formats next, verify, and solution templates with x on both sides', () => {
    for (const topic of ['next', 'verify', 'solution'] as const) {
      assert.equal(
        extractEquation(transfer(topic, '3 2 5 +', true).task),
        '3x + 2 = x + (12)',
      )
      assert.equal(
        extractEquation(transfer(topic, '3 2 5 -', true).task),
        '3x - 2 = x + (8)',
      )
    }
  })

  it('uses the default linear template for balance, sign, and fallback topics', () => {
    for (const topic of ['balance', 'sign', 'zero', 'cancel'] as const) {
      assert.equal(extractEquation(transfer(topic, '3 2 5 +', true).task), '3x + 2 = 17')
      assert.equal(extractEquation(transfer(topic, '3 2 5 -', true).task), '3x - 2 = 13')
    }
  })
})

describe('owl-transfer: mathematical consistency with algebra', () => {
  it('generates uniquely solvable equations matching x across all topics and signs', () => {
    const tuples = ['2 1 2', '2 9 2', '9 9 9', '5 4 6', '7 8 3']
    for (const topic of TOPICS) {
      for (const tuple of tuples) {
        const expectedX = tuple.split(' ')[2]
        for (const sign of ['+', '-']) {
          const result = transfer(topic, `${tuple} ${sign}`, true)
          const equation = extractEquation(result.task)
          const solved = solution(parse(equation))
          assert.notEqual(solved, 'none', `${topic} "${equation}" must have a solution`)
          assert.notEqual(solved, 'all', `${topic} "${equation}" must have a unique solution`)
          assert.equal(solved, result.answer, `${topic} "${equation}"`)
          assert.equal(solved, expectedX, `${topic} "${equation}"`)
        }
      }
    }
  })
})

describe('owl-transfer: robustness and determinism', () => {
  it('returns identical results for repeated calls with the same inputs', () => {
    for (const topic of TOPICS) {
      for (const en of [true, false]) {
        const first = transfer(topic, '4 3 6 -', en)
        const second = transfer(topic, '4 3 6 -', en)
        assert.deepEqual(first, second)
      }
    }
  })

  it('rejects injection-like or multi-line parameter strings safely', () => {
    assertInvalidChallenge('3 2 5 +; x=0')
    assertInvalidChallenge('2 1 2 +\n2 1 2 +')
  })

  it('ignores b and sign in divide and variable while preserving unique solution x', () => {
    for (const topic of ['divide', 'variable'] as const) {
      const plus = transfer(topic, '4 1 6 +', true)
      const minus = transfer(topic, '4 9 6 -', true)
      assert.equal(plus.task, minus.task)
      assert.equal(solution(parse(extractEquation(plus.task))), '6')
    }
  })
})
