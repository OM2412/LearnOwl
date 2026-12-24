import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parse, solution } from '../src/algebra.ts'
import { inspect, type NoteLine } from '../src/notebook-core.ts'

const line = (equation: string, op = 'unknown', amount = ''): NoteLine => ({
  equation,
  op,
  amount,
})

describe('notebook-core: initial line', () => {
  it('returns an empty list for no lines', () => {
    assert.deepEqual(inspect([], true), [])
  })

  it('marks a valid starting equation as start with normalized base', () => {
    const enResult = inspect([line('2x + 3 = 11')], true)
    assert.deepEqual(enResult, [
      {
        status: 'start',
        message: 'Starting equation',
        base: '2x + 3 = 11',
      },
    ])

    const hiResult = inspect([line('2x + 3 = 11')], false)
    assert.equal(hiResult[0].status, 'start')
    assert.equal(hiResult[0].message, 'Shuru ki equation')
    assert.equal(hiResult[0].base, '2x + 3 = 11')
  })

  it('marks empty, unreadable, or unsupported starting equations as unclear', () => {
    for (const invalid of ['', '   ', 'not an equation', 'x * x = 4']) {
      const result = inspect([line(invalid)], true)
      assert.equal(result.length, 1)
      assert.equal(result[0].status, 'unclear')
      assert.equal(result[0].base, undefined)
      assert.match(result[0].message, /Unreadable or unsupported/i)
    }
  })

  it('prevents subsequent valid lines from bypassing an invalid first line', () => {
    for (const invalidFirst of ['', '2x + 3']) {
      const result = inspect(
        [line(invalidFirst), line('2x + 3 = 11'), line('2x = 8', 'subtract', '3')],
        true,
      )
      assert.equal(result[0].status, 'unclear')
      assert.equal(result[1].status, 'unclear')
      assert.equal(result[1].message, 'Resolve the earlier line first.')
      assert.equal(result[1].base, undefined)
      assert.equal(result[2].status, 'unclear')
      assert.equal(result[2].message, 'Resolve the earlier line first.')
      assert.equal(result[2].base, undefined)
    }
  })
})

describe('notebook-core: valid transformations', () => {
  it('verifies add, subtract, multiply, divide, swap, and simplify operations', () => {
    const cases: Array<{ start: string; next: NoteLine }> = [
      { start: '2x + 3 = 11', next: line('2x = 8', 'subtract', '3') },
      { start: 'x - 5 = 3', next: line('x = 8', 'add', '5') },
      { start: 'x/3 = 4', next: line('x = 12', 'multiply', '3') },
      { start: '2x = 8', next: line('x = 4', 'divide', '2') },
      { start: '11 = 2x + 3', next: line('2x + 3 = 11', 'swap', '') },
      { start: '3(x + 2) = 18', next: line('3x + 6 = 18', 'simplify', '') },
    ]
    for (const { start, next } of cases) {
      const result = inspect([line(start), next], true)
      assert.equal(result[0].status, 'start')
      assert.equal(result[1].status, 'verified', `expected verified for ${start} -> ${next.equation}`)
      assert.equal(result[1].base, result[0].base)
      assert.match(result[1].message, /Operation and both sides verified/i)
    }
  })

  it('classifies an equivalent equation with unknown operation as same', () => {
    const result = inspect([line('2x + 3 = 11'), line('2x = 8')], true)
    assert.equal(result[1].status, 'same')
    assert.equal(result[1].base, '2x + 3 = 11')
    assert.match(result[1].message, /Same solution set/i)
  })

  it('returns localized Hinglish messages when en is false', () => {
    const valid = inspect([line('2x + 3 = 11'), line('2x = 8', 'subtract', '3')], false)
    assert.match(valid[0].message, /Shuru ki equation/i)
    assert.match(valid[1].message, /verified/i)

    const same = inspect([line('2x + 3 = 11'), line('2x = 8')], false)
    assert.match(same[1].message, /Solution same hai/i)

    const wrong = inspect([line('2x + 3 = 11'), line('2x = 11')], false)
    assert.match(wrong[1].message, /solution badal raha hai/i)

    const unclear = inspect([line('bad')], false)
    assert.match(unclear[0].message, /clear nahi hai/i)
  })
})

describe('notebook-core: incorrect transformations', () => {
  it('flags a wrong resulting equation for a stated operation', () => {
    const result = inspect(
      [line('2x + 3 = 11'), line('3x = 14', 'subtract', '3')],
      true,
    )
    assert.equal(result[1].status, 'wrong')
    assert.equal(result[1].base, '2x + 3 = 11')
    assert.equal(result[1].message, 'Recalculate the stated operation on both sides.')
  })

  it('flags a wrong operation claim even when the solution stays the same', () => {
    const skipped = inspect(
      [line('2x + 3 = 11'), line('x = 4', 'subtract', '3')],
      true,
    )
    assert.equal(skipped[1].status, 'wrong')
    assert.equal(
      skipped[1].message,
      'Same solution, but the stated operation produces a different equation.',
    )

    const wrongOp = inspect(
      [line('2x + 3 = 11'), line('2x = 8', 'add', '1')],
      true,
    )
    assert.equal(wrongOp[1].status, 'wrong')
    assert.equal(
      wrongOp[1].message,
      'Same solution, but the stated operation produces a different equation.',
    )
  })

  it('flags one-sided operations as wrong', () => {
    const leftOnly = inspect(
      [line('2x + 3 = 11'), line('2x = 11', 'subtract', '3')],
      true,
    )
    assert.equal(leftOnly[1].status, 'wrong')
    assert.equal(leftOnly[1].message, 'Recalculate the stated operation on both sides.')

    const rightOnly = inspect(
      [line('2x + 3 = 11'), line('2x + 3 = 8', 'subtract', '3')],
      true,
    )
    assert.equal(rightOnly[1].status, 'wrong')
    assert.equal(rightOnly[1].message, 'Recalculate the stated operation on both sides.')
  })

  it('flags unchanged equations when a non-simplify operation is claimed', () => {
    const addZero = inspect(
      [line('2x + 3 = 11'), line('2x + 3 = 11', 'add', '0')],
      true,
    )
    assert.equal(addZero[1].status, 'wrong')
    assert.equal(addZero[1].message, 'This operation makes no progress.')

    const mulOne = inspect(
      [line('2x + 3 = 11'), line('2x + 3 = 11', 'multiply', '1')],
      true,
    )
    assert.equal(mulOne[1].status, 'wrong')
    assert.equal(mulOne[1].message, 'This operation makes no progress.')
  })

  it('flags mathematically different equations with unknown operation as wrong', () => {
    for (const bad of ['2x = 11', '2x = 14']) {
      const result = inspect([line('2x + 3 = 11'), line(bad)], true)
      assert.equal(result[1].status, 'wrong')
      assert.equal(
        result[1].message,
        'The solution set changes here. Check the arithmetic or missing operation.',
      )
    }
  })
})

describe('notebook-core: cascade-stop behaviour', () => {
  it('stops verification after the first wrong step and marks later lines unclear', () => {
    const result = inspect(
      [
        line('2x + 3 = 11'),
        line('2x = 11', 'subtract', '3'),
        line('x = 4', 'divide', '2'),
        line('x = 4'),
      ],
      true,
    )
    assert.equal(result[0].status, 'start')
    assert.equal(result[0].base, '2x + 3 = 11')
    assert.equal(result[1].status, 'wrong')
    assert.equal(result[1].base, '2x + 3 = 11')
    assert.equal(result[2].status, 'unclear')
    assert.equal(result[2].message, 'Resolve the earlier line first.')
    assert.equal(result[2].base, undefined)
    assert.equal(result[3].status, 'unclear')
    assert.equal(result[3].message, 'Resolve the earlier line first.')
    assert.equal(result[3].base, undefined)
  })

  it('stops verification after a mid-sequence unclear line', () => {
    const result = inspect(
      [
        line('2x + 3 = 11'),
        line('2x = 8', 'transpose', '3'),
        line('2x = 8', 'subtract', '3'),
      ],
      true,
    )
    assert.equal(result[0].status, 'start')
    assert.equal(result[1].status, 'unclear')
    assert.match(result[1].message, /Unreadable or unsupported/i)
    assert.equal(result[2].status, 'unclear')
    assert.equal(result[2].message, 'Resolve the earlier line first.')
  })
})

describe('notebook-core: invalid input', () => {
  it('marks invalid operation names as unclear', () => {
    for (const op of ['transpose', 'power', '']) {
      const result = inspect([line('2x + 3 = 11'), line('2x = 8', op, '3')], true)
      assert.equal(result[1].status, 'unclear')
    }
  })

  it('marks missing operation amounts as unclear', () => {
    const sub = inspect([line('2x + 3 = 11'), line('2x = 8', 'subtract', '')], true)
    assert.equal(sub[1].status, 'unclear')

    const div = inspect([line('2x = 8'), line('x = 4', 'divide', '')], true)
    assert.equal(div[1].status, 'unclear')
  })

  it('marks division or multiplication by zero or by variable x as unclear', () => {
    const cases: NoteLine[] = [
      line('0 = 0', 'divide', '0'),
      line('0 = 0', 'multiply', '0'),
      line('2x = 8', 'divide', 'x'),
      line('2x = 8', 'multiply', 'x'),
    ]
    for (const next of cases) {
      const result = inspect([line('2x + 3 = 11'), next], true)
      assert.equal(result[1].status, 'unclear')
    }
  })

  it('marks empty, malformed, or unsupported subsequent equations as unclear', () => {
    for (const bad of ['', '2x + 3', 'x * x = 4', '1/x = 2']) {
      const result = inspect([line('2x + 3 = 11'), line(bad)], true)
      assert.equal(result[1].status, 'unclear')
      assert.match(result[1].message, /Unreadable or unsupported/i)
    }
  })
})

describe('notebook-core: integration with algebra', () => {
  it('verifies a full multi-step solution with parentheses', () => {
    const lines: NoteLine[] = [
      line('3(x + 2) = x + 14'),
      line('3x + 6 = x + 14', 'simplify'),
      line('2x + 6 = 14', 'subtract', 'x'),
      line('2x = 8', 'subtract', '6'),
      line('x = 4', 'divide', '2'),
    ]
    const result = inspect(lines, true)
    assert.equal(result[0].status, 'start')
    for (let i = 1; i < result.length; i++) {
      assert.equal(result[i].status, 'verified', `expected step ${i} verified`)
    }
    assert.equal(
      solution(parse(lines[lines.length - 1].equation)),
      solution(parse(lines[0].equation)),
    )
    assert.equal(solution(parse(lines[0].equation)), '4')
  })

  it('verifies a full multi-step solution with exact rational fractions', () => {
    const lines: NoteLine[] = [
      line('(x + 1)/3 = 2/5'),
      line('x + 1 = 6/5', 'multiply', '3'),
      line('x = 1/5', 'subtract', '1'),
    ]
    const result = inspect(lines, true)
    assert.equal(result[0].status, 'start')
    assert.equal(result[1].status, 'verified')
    assert.equal(result[2].status, 'verified')
    assert.equal(
      solution(parse(lines[lines.length - 1].equation)),
      solution(parse(lines[0].equation)),
    )
    assert.equal(solution(parse(lines[0].equation)), '1/5')
  })

  it('never overrides algebra when a step alters the exact solution', () => {
    const withOp = inspect(
      [line('(x + 1)/3 = 2/5'), line('x + 1 = 2/5', 'multiply', '3')],
      true,
    )
    assert.equal(withOp[1].status, 'wrong')

    const withUnknown = inspect(
      [line('(x + 1)/3 = 2/5'), line('x + 1 = 2/5')],
      true,
    )
    assert.equal(withUnknown[1].status, 'wrong')
    assert.notEqual(
      solution(parse('x + 1 = 2/5')),
      solution(parse('(x + 1)/3 = 2/5')),
    )
  })
})
