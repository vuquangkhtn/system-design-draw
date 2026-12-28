import type { Condition } from '../types'

export type StateValues = Record<string, number | boolean | string>

// Conditions are structured objects — never eval'd strings.
// A condition referencing an unknown state var evaluates to false (can't be satisfied).
export function evaluateCondition(cond: Condition | undefined, state: StateValues): boolean {
  if (!cond) return true
  if ('all' in cond) return cond.all.every((c) => evaluateCondition(c, state))
  const current = state[cond.var]
  if (current === undefined) return false
  switch (cond.op) {
    case '>=':
      return Number(current) >= Number(cond.value)
    case '>':
      return Number(current) > Number(cond.value)
    case '<=':
      return Number(current) <= Number(cond.value)
    case '<':
      return Number(current) < Number(cond.value)
    case '==':
      return String(current) === String(cond.value)
    case '!=':
      return String(current) !== String(cond.value)
  }
}
