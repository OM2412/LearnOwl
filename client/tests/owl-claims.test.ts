import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parse } from '../src/algebra.ts'
import { auditClaim, readClaim } from '../src/owl-claims.ts'

describe('owl-claims: readClaim valid multilingual claims', () => {
  it('parses English subtraction and division claims', () => {
    assert.deepEqual(readClaim('subtract 3 from both sides'), {
      op: 'subtract',
      amount: '3',
    })
    assert.deepEqual(readClaim('I subtracted 3 from both sides.'), {
      op: 'subtract',
      amount: '3',
    })
    assert.deepEqual(readClaim('we removed 3 from each side!'), {
      op: 'subtract',
      amount: '3',
    })
    assert.deepEqual(readClaim('divide both sides by 2'), {
      op: 'divide',
      amount: '2',
    })
    assert.deepEqual(readClaim('I divided each side by 2?'), {
      op: 'divide',
      amount: '2',
    })
  })

  it('parses English addition and multiplication claims', () => {
    assert.deepEqual(readClaim('add 5 to both sides'), {
      op: 'add',
      amount: '5',
    })
    assert.deepEqual(readClaim('we added 2x on each side'), {
      op: 'add',
      amount: '2x',
    })
    assert.deepEqual(readClaim('multiply both sides by 3'), {
      op: 'multiply',
      amount: '3',
    })
    assert.deepEqual(readClaim('I multiplied each side by 1/2'), {
      op: 'multiply',
      amount: '1/2',
    })
  })

  it('parses Hinglish claims', () => {
    assert.deepEqual(readClaim('maine dono taraf se 3 ghataya'), {
      op: 'subtract',
      amount: '3',
    })
    assert.deepEqual(readClaim('dono side par 5 joda'), {
      op: 'add',
      amount: '5',
    })
    assert.deepEqual(readClaim('dono sides ko 2 se bhaag diya'), {
      op: 'divide',
      amount: '2',
    })
    assert.deepEqual(readClaim('dono taraf 3 se guna kiya'), {
      op: 'multiply',
      amount: '3',
    })
  })

  it('parses Hindi / Devanagari claims including digits and danda punctuation', () => {
    assert.deepEqual(readClaim('मैंने दोनों तरफ से तीन घटाया।'), {
      op: 'subtract',
      amount: '3',
    })
    assert.deepEqual(readClaim('दोनों ओर ४ जोड़ा'), {
      op: 'add',
      amount: '4',
    })
    assert.deepEqual(readClaim('दोनों तरफ को २ से भाग दिया'), {
      op: 'divide',
      amount: '2',
    })
    assert.deepEqual(readClaim('दोनों तरफ ३ से गुणा किया'), {
      op: 'multiply',
      amount: '3',
    })
    assert.deepEqual(readClaim('दोनों तरफ से एक्स घटाया'), {
      op: 'subtract',
      amount: 'x',
    })
  })

  it('normalizes number words, Unicode minus, fractions, and trailing punctuation', () => {
    const englishWords = [
      ['zero', '0'],
      ['one', '1'],
      ['two', '2'],
      ['three', '3'],
      ['four', '4'],
      ['five', '5'],
      ['six', '6'],
      ['seven', '7'],
      ['eight', '8'],
      ['nine', '9'],
      ['ten', '10'],
    ] as const
    for (const [word, digit] of englishWords) {
      assert.deepEqual(readClaim(`add ${word} to both sides`), {
        op: 'add',
        amount: digit,
      })
    }

    const hinglishWords = [
      ['ek', '1'],
      ['do', '2'],
      ['teen', '3'],
      ['chaar', '4'],
      ['paanch', '5'],
    ] as const
    for (const [word, digit] of hinglishWords) {
      assert.deepEqual(readClaim(`dono taraf se ${word} ghataya`), {
        op: 'subtract',
        amount: digit,
      })
    }

    const hindiWords = [
      ['एक', '1'],
      ['दो', '2'],
      ['तीन', '3'],
      ['चार', '4'],
      ['पांच', '5'],
    ] as const
    for (const [word, digit] of hindiWords) {
      assert.deepEqual(readClaim(`दोनों तरफ से ${word} घटाया`), {
        op: 'subtract',
        amount: digit,
      })
    }

    assert.deepEqual(readClaim('add −3 to both sides'), {
      op: 'add',
      amount: '-3',
    })
    assert.deepEqual(readClaim('divide both sides by 3/2'), {
      op: 'divide',
      amount: '3/2',
    })
    assert.deepEqual(readClaim('subtract 3 from both sides...?!'), {
      op: 'subtract',
      amount: '3',
    })
  })
})

describe('owl-claims: readClaim rejected and unsupported inputs', () => {
  it('returns null when the amount is missing', () => {
    assert.equal(readClaim('subtract from both sides'), null)
    assert.equal(readClaim('divide both sides by'), null)
    assert.equal(readClaim('dono taraf se ghataya'), null)
  })

  it('returns null for one-sided operation claims', () => {
    assert.equal(readClaim('subtract 3 from left side'), null)
    assert.equal(readClaim('divide right side by 2'), null)
    assert.equal(readClaim('sirf left side se 3 ghataya'), null)
  })

  it('returns null for multi-step or ambiguous claims', () => {
    assert.equal(readClaim('subtract 3 from both sides and divide by 2'), null)
    assert.equal(readClaim('divide both sides by 2 and add 1'), null)
    assert.equal(readClaim('move 3 to the other side'), null)
    assert.equal(readClaim('solve for x'), null)
  })

  it('returns null for invalid characters or overly long amounts', () => {
    assert.equal(readClaim('subtract y from both sides'), null)
    assert.equal(readClaim('add $5 to both sides'), null)
    assert.equal(readClaim('divide both sides by 2^3'), null)
    assert.equal(readClaim(`add ${'1'.repeat(81)} to both sides`), null)
  })

  it('returns null for unsupported word orders, verbs, and unmapped words', () => {
    assert.equal(readClaim('divide by 2 on both sides'), null)
    assert.equal(readClaim('minus 3 from both sides'), null)
    assert.equal(readClaim('dono taraf se chhe ghataya'), null)
  })
})

describe('owl-claims: auditClaim step verification and feedback', () => {
  it('verifies matching operations across separators and languages', () => {
    const start = parse('2x + 3 = 11')
    const inputs = [
      'subtract 3 from both sides, 2x = 8',
      'subtract 3 from both sides → 2x = 8',
      'subtract 3 from both sides -> 2x = 8',
      'subtract 3 from both sides => 2x = 8',
      'subtract 3 from both sides got 2x = 8',
      'maine dono taraf se 3 ghataya mila 2x = 8',
    ]
    for (const input of inputs) {
      const result = auditClaim(input, start, true)
      assert.ok(result !== null, `expected audit result for "${input}"`)
      assert.equal(result.topic, 'balance')
      assert.equal(result.visual, false)
      assert.equal(result.quiz, true)
      assert.equal(result.rows[0].math, '2x + 3 = 11')
      assert.equal(result.rows[1].math, '2x = 8')
      assert.match(result.text, /matches both sides/i)
    }

    const hinglish = auditClaim('dono taraf se 3 ghataya, 2x = 8', start, false)
    assert.ok(hinglish !== null)
    assert.equal(hinglish.quiz, true)
    assert.match(hinglish.text, /dono sides se match/i)

    const divided = auditClaim('divide both sides by 2, x = 4', parse('2x = 8'), true)
    assert.ok(divided !== null)
    assert.equal(divided.topic, 'divide')
    assert.equal(divided.quiz, true)
    assert.equal(divided.rows[1].math, 'x = 4')
  })

  it('gives targeted feedback for wrong result on both sides', () => {
    const result = auditClaim(
      'subtract 3 from both sides, 3x = 14',
      parse('2x + 3 = 11'),
      true,
    )
    assert.ok(result !== null)
    assert.equal(result.quiz, false)
    assert.equal(result.rows[1].math, '2x = 8')
    assert.match(result.text, /each side/i)
  })

  it('flags wrong operation when solution stays the same', () => {
    const start = parse('2x + 3 = 11')
    const skipped = auditClaim('subtract 3 from both sides, x = 4', start, true)
    assert.ok(skipped !== null)
    assert.equal(skipped.quiz, false)
    assert.match(skipped.text, /different equation/i)

    const wrongOp = auditClaim('add 1 to both sides, 2x = 8', start, true)
    assert.ok(wrongOp !== null)
    assert.equal(wrongOp.quiz, false)
    assert.match(wrongOp.text, /different equation/i)
  })

  it('gives side-specific feedback for one-sided transformations', () => {
    const start = parse('2x + 3 = 11')
    const leftOnly = auditClaim('subtract 3 from both sides, 2x = 11', start, true)
    assert.ok(leftOnly !== null)
    assert.equal(leftOnly.quiz, false)
    assert.match(leftOnly.text, /left side matches/i)
    assert.match(leftOnly.text, /right side/i)

    const rightOnly = auditClaim(
      'subtract 3 from both sides, 2x + 3 = 8',
      start,
      true,
    )
    assert.ok(rightOnly !== null)
    assert.equal(rightOnly.quiz, false)
    assert.match(rightOnly.text, /right side matches/i)
    assert.match(rightOnly.text, /left side/i)
  })

  it('detects unchanged equations', () => {
    const start = parse('2x + 3 = 11')
    const addZero = auditClaim('add 0 to both sides, 2x + 3 = 11', start, true)
    assert.ok(addZero !== null)
    assert.equal(addZero.quiz, false)
    assert.match(addZero.text, /unchanged/i)

    const mulOne = auditClaim('multiply both sides by 1, 2x + 3 = 11', start, true)
    assert.ok(mulOne !== null)
    assert.equal(mulOne.quiz, false)
    assert.match(mulOne.text, /unchanged/i)
  })

  it('handles operation-only claims', () => {
    const sub = auditClaim('subtract 3 from both sides', parse('2x + 3 = 11'), true)
    assert.ok(sub !== null)
    assert.equal(sub.topic, 'balance')
    assert.equal(sub.quiz, true)
    assert.equal(sub.rows[0].math, '2x + 3 = 11')
    assert.equal(sub.rows[1].math, '2x = 8')

    const div = auditClaim('divide both sides by 2', parse('2x = 8'), true)
    assert.ok(div !== null)
    assert.equal(div.topic, 'divide')
    assert.equal(div.quiz, true)
    assert.equal(div.rows[1].math, 'x = 4')
  })

  it('rejects scaling by zero or by the variable x safely', () => {
    const start = parse('2x + 3 = 11')
    const invalidInputs = [
      'divide both sides by 0',
      'multiply both sides by 0, 0 = 0',
      'divide both sides by x',
      'multiply both sides by x, 2x = 8',
    ]
    for (const input of invalidInputs) {
      const result = auditClaim(input, start, true)
      assert.ok(result !== null, `expected error reply for "${input}"`)
      assert.equal(result.topic, 'divide')
      assert.deepEqual(result.rows, [])
      assert.equal(result.quiz, false)
      assert.match(result.text, /nonzero constant/i)
    }
  })

  it('returns null for multi-step, trailing-separator, or unrecognized inputs', () => {
    const start = parse('2x + 3 = 11')
    assert.equal(
      auditClaim('subtract 3 from both sides, 2x = 8, x = 4', start, true),
      null,
    )
    assert.equal(auditClaim('subtract 3 from both sides,', start, true), null)
    assert.equal(auditClaim('move 3 to the other side, 2x = 8', start, true), null)
  })

  it('handles an unparseable resulting equation gracefully', () => {
    const result = auditClaim(
      'subtract 3 from both sides, ???',
      parse('2x + 3 = 11'),
      true,
    )
    assert.ok(result !== null)
    assert.deepEqual(result.rows, [])
    assert.equal(result.quiz, false)
  })

  it('enforces the quiz boolean contract across all outcomes', () => {
    const start = parse('2x + 3 = 11')
    assert.equal(auditClaim('subtract 3 from both sides, 2x = 8', start, true)?.quiz, true)
    assert.equal(auditClaim('subtract 3 from both sides', start, true)?.quiz, true)

    assert.equal(auditClaim('subtract 3 from both sides, 2x = 11', start, true)?.quiz, false)
    assert.equal(auditClaim('subtract 3 from both sides, 2x + 3 = 8', start, true)?.quiz, false)
    assert.equal(auditClaim('subtract 3 from both sides, 3x = 14', start, true)?.quiz, false)
    assert.equal(auditClaim('add 0 to both sides, 2x + 3 = 11', start, true)?.quiz, false)
    assert.equal(auditClaim('subtract 3 from both sides, x = 4', start, true)?.quiz, false)
    assert.equal(auditClaim('divide both sides by 0', start, true)?.quiz, false)
    assert.equal(auditClaim('divide both sides by x', start, true)?.quiz, false)
  })
})
