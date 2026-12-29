import { useState } from 'react'
import type { CompareOp, Condition, StateVar } from '../types'

export type Clause = { var: string; op: CompareOp; value: number | string | boolean }

export function clausesOf(condition?: Condition): Clause[] {
  if (!condition) return []
  return 'all' in condition ? (condition.all as Clause[]) : [condition]
}

export function toCondition(clauses: Clause[]): Condition | undefined {
  if (clauses.length === 0) return undefined
  if (clauses.length === 1) return clauses[0]
  return { all: clauses }
}

const NUMBER_OPS: CompareOp[] = ['>=', '>', '<=', '<', '==', '!=']
const EQUALITY_OPS: CompareOp[] = ['==', '!=']

export const inputClass =
  'w-full rounded-md border border-line-strong bg-canvas px-2 py-1 text-xs text-ink outline-none focus:border-line-focus'
export const labelClass = 'text-10 uppercase tracking-wide text-ink-subtle'

export function ConditionBuilder({
  condition,
  states,
  onChange,
}: {
  condition?: Condition
  states: StateVar[]
  onChange: (condition: Condition | undefined) => void
}) {
  const [clauses] = useState<Clause[]>(clausesOf(condition))
  const findVar = (id: string) => states.find((s) => s.id === id)
  const opsFor = (id: string): CompareOp[] => (findVar(id)?.type === 'number' ? NUMBER_OPS : EQUALITY_OPS)

  const commit = (next: Clause[]) => onChange(toCondition(next))

  const patchClause = (index: number, patch: Partial<Clause>) => {
    commit(clauses.map((c, i) => (i === index ? { ...c, ...patch } : c)))
  }

  const defaultClause = (): Clause => {
    const first = states[0]
    if (!first) return { var: '', op: '>=', value: 0 }
    if (first.type === 'number') return { var: first.id, op: '>=', value: first.min }
    if (first.type === 'boolean') return { var: first.id, op: '==', value: true }
    return { var: first.id, op: '==', value: first.default }
  }

  const varChanged = (index: number, varId: string) => {
    const stateVar = findVar(varId)
    let op: CompareOp = '=='
    let value: number | string | boolean = 0
    if (stateVar?.type === 'number') {
      op = '>='
      value = stateVar.min
    } else if (stateVar?.type === 'boolean') {
      value = true
    } else if (stateVar?.type === 'enum') {
      value = stateVar.default
    }
    patchClause(index, { var: varId, op, value })
  }

  return (
    <div className="rounded-md border border-line bg-canvas/60 p-2">
      <div className="mb-1.5 flex items-center justify-between">
        <span className={labelClass}>Visibility</span>
        {clauses.length > 0 && (
          <button type="button" onClick={() => commit([])} className="tap-target rounded-md px-1 text-10 text-ink-subtle hover:text-ink-hover">
            Always show
          </button>
        )}
      </div>

      {clauses.length === 0 && <p className="mb-1.5 text-11 text-ink-faint">Always visible</p>}

      <div className="space-y-1.5">
        {clauses.map((clause, index) => {
          const stateVar = findVar(clause.var)
          return (
            <div key={index} className="flex items-center gap-1">
              {index > 0 && <span className="shrink-0 text-9 uppercase text-ink-faint">and</span>}
              <select
                value={clause.var}
                onChange={(e) => varChanged(index, e.target.value)}
                className={`${inputClass} flex-1 min-w-0`}
                aria-label="State variable"
              >
                <option value="" disabled>
                  variable…
                </option>
                {states.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <select
                value={clause.op}
                onChange={(e) => patchClause(index, { op: e.target.value as CompareOp })}
                className={`${inputClass} w-14 shrink-0`}
                aria-label="Operator"
              >
                {(stateVar ? opsFor(clause.var) : EQUALITY_OPS).map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
              {(!stateVar || stateVar.type === 'number') && (
                <input
                  type="number"
                  value={Number(clause.value)}
                  onChange={(e) => patchClause(index, { value: Number(e.target.value) })}
                  className={`${inputClass} w-20 shrink-0`}
                />
              )}
              {stateVar?.type === 'boolean' && (
                <select
                  value={String(clause.value)}
                  onChange={(e) => patchClause(index, { value: e.target.value === 'true' })}
                  className={`${inputClass} w-20 shrink-0`}
                >
                  <option value="true">true</option>
                  <option value="false">false</option>
                </select>
              )}
              {stateVar?.type === 'enum' && (
                <select
                  value={String(clause.value)}
                  onChange={(e) => patchClause(index, { value: e.target.value })}
                  className={`${inputClass} w-20 shrink-0`}
                >
                  {stateVar.options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => commit(clauses.filter((_, i) => i !== index))}
                className="tap-target hit-44 shrink-0 rounded-md px-1 text-ink-faint hover:text-danger"
                title="Remove condition"
                aria-label="Remove condition"
              >
                ×
              </button>
            </div>
          )
        })}
      </div>

      {states.length > 0 && (
        <button
          type="button"
          onClick={() => commit([...clauses, defaultClause()])}
          className="tap-target mt-1.5 rounded-md px-1 text-10 text-accent hover:text-accent-bright"
        >
          + AND condition
        </button>
      )}
      {states.length === 0 && (
        <p className="mt-1.5 text-10 text-ink-faint">Create a state variable first to attach conditions.</p>
      )}
    </div>
  )
}
