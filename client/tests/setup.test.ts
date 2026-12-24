import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { apply, parse, show, solution } from '../src/algebra.ts'

describe('test setup smoke check', () => {
  it('solves 2x + 3 = 11 using the algebra engine', () => {
    const equation = parse('2x + 3 = 11')
    assert.equal(solution(equation), '4')
    assert.equal(show(apply(equation, 'subtract', '3')), '2x = 8')
  })
})
