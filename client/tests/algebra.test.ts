import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  apply,
  check,
  finished,
  generate,
  hint,
  parse,
  proof,
  show,
  solution,
} from '../src/algebra.ts'

function assertEquationError(
  fn: () => unknown,
  expectedOutcome: 'unreadable' | 'unsupported',
) {
  assert.throws(
    fn,
    (error: unknown) =>
      error instanceof Error && error.message === expectedOutcome,
  )
}

describe('algebra: parsing and solving', () => {
  it('solves basic linear equations', () => {
    assert.equal(solution(parse('2x + 3 = 11')), '4')
    assert.equal(solution(parse('0.5x + 1.5 = 4')), '5')
    assert.equal(solution(parse('3(x + 2) = x + 14')), '4')
  })

  it('solves equations with negative coefficients and constants', () => {
    assert.equal(solution(parse('-3x - 5 = 10')), '-5')
    assert.equal(solution(parse('-2(x - 4) = -6')), '7')
  })

  it('handles fractions and exact rational arithmetic', () => {
    assert.equal(solution(parse('(x + 1)/3 = 2/5')), '1/5')
    assert.equal(solution(parse('(2x - 1)/4 = (x + 2)/6')), '7/4')
    assert.equal(solution(parse('(2x - 4)/-2 = 1')), '1')
  })
})

describe('algebra: special equations', () => {
  it('identifies identities as having all real solutions', () => {
    const eq = parse('x + 2 = x + 2')
    assert.equal(solution(eq), 'all')
    assert.equal(proof(eq), '0 = 0')
    assert.equal(finished(eq), false)
    assert.deepEqual(hint(eq), ['subtract', 'x'])
    assert.equal(hint(parse('0 = 0')), null)
  })

  it('identifies contradictions as having no solution', () => {
    const eq = parse('x + 2 = x + 3')
    assert.equal(solution(eq), 'none')
    assert.equal(proof(eq), '0 ≠ 1')
    assert.equal(finished(eq), false)
    assert.deepEqual(hint(eq), ['subtract', 'x'])
    assert.equal(hint(parse('0 = 1')), null)
  })

  it('solves equations whose solution is zero', () => {
    const eq = parse('2x = 0')
    assert.equal(solution(eq), '0')
    assert.match(proof(eq), /x = 0/)
    assert.match(proof(eq), /0 = 0/)
  })
})

describe('algebra: input normalization', () => {
  it('normalizes uppercase X', () => {
    assert.equal(solution(parse('2X + 3 = 11')), '4')
  })

  it('normalizes Unicode minus, multiplication, and division symbols', () => {
    assert.equal(solution(parse('4 × x − 2 = 10')), '3')
    assert.equal(solution(parse('2·x – 4 = 6')), '5')
    assert.equal(solution(parse('(x + 4) ÷ 2 = 5')), '6')
  })

  it('normalizes Devanagari digits', () => {
    assert.equal(solution(parse('२x + ३ = ११')), '4')
    assert.equal(solution(parse('१०x − ५ = १५')), '2')
  })
})

describe('algebra: invalid and unsupported equations', () => {
  it('rejects nonlinear products as unsupported', () => {
    assertEquationError(() => parse('x * x = 4'), 'unsupported')
    assertEquationError(() => parse('x(x + 1) = 6'), 'unsupported')
  })

  it('rejects division by a variable or by zero as unsupported', () => {
    assertEquationError(() => parse('1/x = 2'), 'unsupported')
    assertEquationError(() => parse('6/(x + 1) = 3'), 'unsupported')
    assertEquationError(() => parse('x/0 = 1'), 'unsupported')
    assertEquationError(() => parse('2x + 3/0 = 5'), 'unsupported')
  })

  it('rejects ambiguous implicit multiplication after division as unreadable', () => {
    assertEquationError(() => parse('1/2x = 3'), 'unreadable')
  })

  it('rejects unsupported variables and exponents as unreadable', () => {
    assertEquationError(() => parse('2y + 3 = 11'), 'unreadable')
    assertEquationError(() => parse('x^2 = 4'), 'unreadable')
  })

  it('rejects missing or multiple equality signs as unreadable', () => {
    assertEquationError(() => parse('2x + 3'), 'unreadable')
    assertEquationError(() => parse('x = 1 = 2'), 'unreadable')
  })

  it('rejects empty input and input exceeding the 160-character limit', () => {
    assertEquationError(() => parse(''), 'unreadable')
    assertEquationError(() => parse('   '), 'unreadable')
    const tooLong = 'x + ' + '1+'.repeat(80) + '1 = 0'
    assert.ok(tooLong.length > 160)
    assertEquationError(() => parse(tooLong), 'unreadable')
  })
})

describe('algebra: step verification (apply and check)', () => {
  it('accepts valid symmetric operations and preserves the solution', () => {
    const start = parse('2x + 3 = 11')
    const originalSolution = solution(start)

    const subtracted = apply(start, 'subtract', '3')
    assert.equal(check(start, 'subtract', '3', subtracted), 'ok')
    assert.equal(solution(subtracted), originalSolution)

    const added = apply(start, 'add', '5')
    assert.equal(check(start, 'add', '5', added), 'ok')
    assert.equal(solution(added), originalSolution)

    const multiplied = apply(start, 'multiply', '2')
    assert.equal(check(start, 'multiply', '2', multiplied), 'ok')
    assert.equal(solution(multiplied), originalSolution)

    const divided = apply(subtracted, 'divide', '2')
    assert.equal(check(subtracted, 'divide', '2', divided), 'ok')
    assert.equal(solution(divided), originalSolution)

    const swapped = apply(start, 'swap', '')
    assert.equal(check(start, 'swap', '', swapped), 'ok')
    assert.equal(solution(swapped), originalSolution)

    const simplified = apply(parse('3(x + 2) = x + 14'), 'simplify', '')
    assert.equal(check(parse('3(x + 2) = x + 14'), 'simplify', '', simplified), 'ok')
  })

  it('reports mismatches when operation does not match both sides', () => {
    const start = parse('2x + 3 = 11')
    assert.equal(check(start, 'subtract', '3', parse('3x = 14')), 'both')
    assertEquationError(() => apply(start, 'divide', '0'), 'unsupported')
    assertEquationError(() => apply(start, 'multiply', '0'), 'unsupported')
    assertEquationError(() => apply(start, 'divide', 'x'), 'unsupported')
    assertEquationError(() => apply(start, 'multiply', 'x'), 'unsupported')
  })

  it('detects unchanged equations for non-simplify operations', () => {
    const start = parse('2x + 3 = 11')
    assert.equal(check(start, 'add', '0', start), 'unchanged')
    assert.equal(check(start, 'multiply', '1', start), 'unchanged')
  })

  it('identifies the mismatched side for one-sided transformations', () => {
    const start = parse('2x + 3 = 11')
    // Left side subtracted 3, right side stayed 11 -> right side mismatches.
    assert.equal(check(start, 'subtract', '3', parse('2x = 11')), 'right')
    // Right side subtracted 3, left side stayed 2x + 3 -> left side mismatches.
    assert.equal(check(start, 'subtract', '3', parse('2x + 3 = 8')), 'left')
  })

  it('handles mathematically equivalent forms per the API contract', () => {
    const start = parse('2x + 3 = 11')
    assert.equal(check(start, 'subtract', '3', parse('x = 4')), 'different')
    assert.equal(check(start, 'subtract', '3', parse('4x + 6 = 22')), 'different')
    assert.equal(
      check(start, 'subtract', '3', parse('2x + 3 - 3 = 11 - 3')),
      'ok',
    )
    assert.equal(
      check(parse('3(x + 2) = x + 14'), 'simplify', '', parse('3x + 6 = x + 14')),
      'ok',
    )
  })
})

describe('algebra: generation, finished, hint, and proof', () => {
  it('generates parseable equations with unique solutions solvable via hint()', () => {
    for (let index = 0; index < 12; index++) {
      const eq = parse(generate(index))
      const expected = solution(eq)
      assert.notEqual(expected, 'none')
      assert.notEqual(expected, 'all')

      let current = eq
      for (let step = 0; step < 8 && !finished(current); step++) {
        const move = hint(current)
        assert.ok(move !== null, `expected a hint for index ${index}, step ${step}`)
        current = apply(current, move[0], move[1])
        assert.equal(solution(current), expected)
        assert.doesNotThrow(() => parse(show(current)))
      }
      assert.equal(finished(current), true, `expected index ${index} to finish`)
    }
  })

  it('reports finished() accurately for solved and unsolved equations', () => {
    assert.equal(finished(parse('x = 4')), true)
    assert.equal(finished(parse('4 = x')), true)
    assert.equal(finished(parse('x = -3/2')), true)

    assert.equal(finished(parse('2x = 8')), false)
    assert.equal(finished(parse('-x = 4')), false)
    assert.equal(finished(parse('2x + 3 = 11')), false)
    assert.equal(finished(parse('x = x')), false)
  })

  it('suggests the expected next hint and returns null when solved', () => {
    assert.deepEqual(hint(parse('11 = 2x + 3')), ['swap', ''])
    assert.deepEqual(hint(parse('3x + 2 = x + 10')), ['subtract', 'x'])
    assert.deepEqual(hint(parse('2x + 3 = 11')), ['subtract', '3'])
    assert.deepEqual(hint(parse('2x - 5 = 9')), ['add', '5'])
    assert.deepEqual(hint(parse('2x = 8')), ['divide', '2'])
    assert.equal(hint(parse('x = 4')), null)
  })

  it('formats proof() for a solved linear equation', () => {
    assert.equal(proof(parse('2x + 3 = 11')), 'x = 4   →   11 = 11')
  })
})
