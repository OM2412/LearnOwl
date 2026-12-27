import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { show } from '../src/algebra.ts'
import {
  canPlanUnbalancedBalance,
  plan,
  planUnbalancedBalance,
} from '../src/visual-plan.ts'

describe('visual-plan: planUnbalancedBalance 4-scene teaching sequence', () => {
  it('generates Scenes A-D for 2x + 3 = 11 with one-sided attempt 2x = 11 without revealing x = 4', () => {
    const scenes = planUnbalancedBalance('2x + 3 = 11', '2x = 11', true)
    assert.ok(scenes !== null)
    assert.equal(scenes.length, 4)

    const [sceneA, sceneB, sceneC, sceneD] = scenes

    // Scene A — Original balance
    assert.equal(sceneA.balanceState, 'equal')
    assert.equal(sceneA.line, '2x + 3 = 11')
    assert.equal(show(sceneA.pair), '2x + 3 = 11')
    assert.ok(sceneA.ariaDescription && sceneA.ariaDescription.includes('2x + 3 = 11'))

    // Scene B — Student's attempted one-sided operation
    assert.equal(sceneB.balanceState, 'unbalanced-left')
    assert.deepEqual(sceneB.move, ['subtract', '3'])
    assert.equal(sceneB.moveSide, 'left')
    assert.equal(sceneB.line, '2x ≠ 11')
    assert.match(sceneB.narration, /left side/i)
    assert.match(sceneB.narration, /no longer preserved/i)

    // Scene C — Misconception explanation (tilted + unchanged right side highlighted + guiding question)
    assert.equal(sceneC.balanceState, 'unbalanced-left')
    assert.equal(sceneC.highlightSide, 'right')
    assert.equal(sceneC.pause, true)
    assert.equal(show(sceneC.pair), '2x = 11')
    assert.equal(sceneC.line, '2x ≠ 11')
    assert.match(sceneC.prompt ?? '', /other side.*equal/i)

    // Scene D — Progressive correction restores 2x = 8 without disclosing x = 4
    assert.equal(sceneD.balanceState, 'restored')
    assert.equal(sceneD.line, '2x = 8')
    assert.equal(show(sceneD.pair), '2x = 8')
    assert.equal(sceneD.pause, true)
    assert.match(sceneD.actionBadge ?? '', /Subtract 3 from both sides/i)
    assert.match(sceneD.prompt ?? '', /one x/i)

    // No scene may prematurely reveal the final solved answer x = 4
    for (const s of scenes) {
      const combined = [s.title, s.line, s.narration, s.prompt ?? '', s.ariaDescription ?? ''].join(' ')
      assert.equal(/\bx\s*=\s*4\b/.test(combined), false, `premature reveal in "${s.title}"`)
    }
  })

  it('supports right-side-only changes, addition, variable terms, other equations, and Hinglish', () => {
    const rightOnly = planUnbalancedBalance('2x + 3 = 11', '2x + 3 = 8', true)
    assert.ok(rightOnly)
    assert.equal(rightOnly[1].moveSide, 'right')
    assert.equal(rightOnly[1].balanceState, 'unbalanced-right')
    assert.equal(rightOnly[2].highlightSide, 'left')
    assert.equal(rightOnly[3].line, '2x = 8')

    const another = planUnbalancedBalance('3x + 2 = 17', '3x = 17', true)
    assert.ok(another)
    assert.equal(another[3].line, '3x = 15')
    assert.equal(another.some((s) => s.line.includes('x = 5')), false)

    const minusEq = planUnbalancedBalance('4x - 5 = 11', '4x = 11', true)
    assert.ok(minusEq)
    assert.deepEqual(minusEq[1].move, ['add', '5'])
    assert.equal(minusEq[3].line, '4x = 16')

    const varBoth = planUnbalancedBalance('3x + 2 = x + 14', '2x + 2 = x + 14', true)
    assert.ok(varBoth)
    assert.deepEqual(varBoth[1].move, ['subtract', 'x'])
    assert.equal(varBoth[3].line, '2x + 2 = 14')

    const claimed = planUnbalancedBalance(
      '2x + 3 = 11',
      'subtract 3 from both sides, 2x = 11',
      false,
    )
    assert.ok(claimed)
    assert.match(claimed[0].title, /balance/i)
    assert.match(claimed[2].prompt ?? '', /doosri taraf/i)
    assert.equal(claimed[3].line, '2x = 8')

    const explicitOneSided = planUnbalancedBalance(
      '2x + 3 = 11',
      'subtract 3 from left side',
      true,
    )
    assert.ok(explicitOneSided)
    assert.equal(explicitOneSided[1].moveSide, 'left')
    assert.equal(explicitOneSided[3].line, '2x = 8')
  })

  it('never reveals x = 4 even for a one-step equation like 2x = 8 -> x = 8', () => {
    const scenes = planUnbalancedBalance('2x = 8', 'x = 8', true)
    assert.ok(scenes)
    assert.equal(scenes.length, 4)
    assert.equal(scenes[3].balanceState, 'restored')
    assert.match(scenes[3].line, /÷ 2/)
    assert.equal(scenes.some((s) => /\bx\s*=\s*4\b/.test(s.line + ' ' + s.narration)), false)
  })

  it('returns null for arithmetic slips, sign errors, fractions, identities, contradictions, and invalid inputs', () => {
    const unsupportedCases: Array<[string, string]> = [
      // Arithmetic slip (both sides changed, wrong constant)
      ['2x + 3 = 11', '2x = 9'],
      ['2x + 3 = 11', 'subtract 3 from both sides, 2x = 9'],
      // Sign error (added 3 to RHS)
      ['2x + 3 = 11', '2x = 14'],
      // Valid step (equality preserved)
      ['2x + 3 = 11', '2x = 8'],
      // Fractions (unsupported for unit-block balance)
      ['(x + 2)/3 = 5', 'x + 2 = 5'],
      ['x/2 + 1 = 4', 'x/2 = 4'],
      // Special equations (no unique solution)
      ['x + 2 = x + 2', 'x = x + 2'],
      ['x + 2 = x + 3', 'x = x + 3'],
      // Unclear / malformed / unsupported
      ['2x + 3 = 11', 'idk'],
      ['2x + 3 = 11', '2x + = 11'],
      ['2x + 3 = 11', 'x * x = 4'],
      ['2x + 3 = 11', ''],
      ['not an equation', '2x = 11'],
    ]

    for (const [eq, attempt] of unsupportedCases) {
      assert.equal(
        planUnbalancedBalance(eq, attempt, true),
        null,
        `expected null for (${eq}, ${attempt})`,
      )
      assert.equal(canPlanUnbalancedBalance(eq, attempt), false)
    }
  })

  it('preserves standard plan() walkthrough and reduced-motion CSS fallback', () => {
    const standard = plan('2x + 3 = 11', true, true)
    assert.ok(standard.length >= 2)
    assert.equal(standard.some((s) => s.line === 'x = 4'), false)

    const cssPath = fileURLToPath(new URL('../src/visual-board.css', import.meta.url))
    const css = readFileSync(cssPath, 'utf8')
    assert.match(css, /@media\(prefers-reduced-motion:reduce\)/)
    assert.match(css, /\.vb-status\[data-balance\^="unbalanced"\]/)
  })
})
