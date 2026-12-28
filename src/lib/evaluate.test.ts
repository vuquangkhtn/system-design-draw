import { describe, expect, it } from 'vitest'
import { evaluateCondition, type StateValues } from './evaluate'

describe('evaluateCondition', () => {
  const state: StateValues = { users: 5000, customAlias: true, tier: 'pro' }

  it('returns true when there is no condition', () => {
    expect(evaluateCondition(undefined, state)).toBe(true)
  })

  it.each([
    [{ var: 'users', op: '>=', value: 5000 }, true],
    [{ var: 'users', op: '>=', value: 5001 }, false],
    [{ var: 'users', op: '>', value: 4999 }, true],
    [{ var: 'users', op: '<=', value: 5000 }, true],
    [{ var: 'users', op: '<', value: 5000 }, false],
    [{ var: 'customAlias', op: '==', value: true }, true],
    [{ var: 'customAlias', op: '==', value: false }, false],
    [{ var: 'customAlias', op: '!=', value: true }, false],
    [{ var: 'tier', op: '==', value: 'pro' }, true],
    [{ var: 'tier', op: '!=', value: 'free' }, true],
  ] as const)('%o -> %s', (cond, expected) => {
    expect(evaluateCondition(cond, state)).toBe(expected)
  })

  it('evaluates every sub-condition in an "all" group', () => {
    expect(
      evaluateCondition({ all: [{ var: 'users', op: '>=', value: 1000 }, { var: 'customAlias', op: '==', value: true }] }, state),
    ).toBe(true)
    expect(
      evaluateCondition({ all: [{ var: 'users', op: '>=', value: 1000 }, { var: 'customAlias', op: '==', value: false }] }, state),
    ).toBe(false)
  })

  it('nests "all" groups recursively', () => {
    expect(
      evaluateCondition(
        { all: [{ var: 'users', op: '>=', value: 100 }, { all: [{ var: 'tier', op: '==', value: 'pro' }] }] },
        state,
      ),
    ).toBe(true)
  })

  it('is false when the referenced state var is unknown (cannot be satisfied)', () => {
    expect(evaluateCondition({ var: 'ghost', op: '>=', value: 1 }, state)).toBe(false)
    expect(evaluateCondition({ all: [{ var: 'ghost', op: '>=', value: 1 }] }, state)).toBe(false)
  })
})
