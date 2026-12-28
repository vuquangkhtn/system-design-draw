import type { CompareOp, Condition, Component, EdgeDef, StateVar } from '../types'
import { NODE_META, NODE_TYPE_LIST } from '../nodes/SystemNode'
import { DOMAIN_COLORS } from '../nodes/edges'

interface Props {
  selection: { kind: 'node' | 'edge'; id: string } | null
  editable: (Component | EdgeDef) | null
  states: StateVar[]
  onSave: (id: string, patch: Partial<Component> & Partial<EdgeDef>) => void
}

type Clause = { var: string; op: CompareOp; value: number | string | boolean }

function clausesOf(condition?: Condition): Clause[] {
  if (!condition) return []
  return 'all' in condition ? (condition.all as Clause[]) : [condition]
}

function toCondition(clauses: Clause[]): Condition | undefined {
  if (clauses.length === 0) return undefined
  if (clauses.length === 1) return clauses[0]
  return { all: clauses }
}

const NUMBER_OPS: CompareOp[] = ['>=', '>', '<=', '<', '==', '!=']
const EQUALITY_OPS: CompareOp[] = ['==', '!=']

const inputClass =
  'w-full rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200 outline-none focus:border-zinc-500'
const labelClass = 'text-[10px] uppercase tracking-wide text-zinc-500'

function ConditionBuilder({
  condition,
  states,
  onChange,
}: {
  condition?: Condition
  states: StateVar[]
  onChange: (condition: Condition | undefined) => void
}) {
  const clauses = clausesOf(condition)
  const findVar = (id: string) => states.find((s) => s.id === id)
  const opsFor = (id: string): CompareOp[] => (findVar(id)?.type === 'number' ? NUMBER_OPS : EQUALITY_OPS)

  const commit = (next: Clause[]) => onChange(toCondition(next))

  const patchClause = (index: number, patch: Partial<Clause>) => {
    commit(clauses.map((c, i) => (i === index ? { ...c, ...patch } : c)))
  }

  const defaultClause = (): Clause => {
    const first = states[0]
    if (!first) return { var: '', op: '>=', value: 0 }
    if (first.type === 'number') return { var: first.id, op: '>=', value: first.type === 'number' ? first.min : 0 }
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
    <div className="rounded-md border border-zinc-800 bg-zinc-950/60 p-2">
      <div className="mb-1.5 flex items-center justify-between">
        <span className={labelClass}>Visibility</span>
        {clauses.length > 0 && (
          <button type="button" onClick={() => commit([])} className="text-[10px] text-zinc-500 hover:text-zinc-300">
            Always show
          </button>
        )}
      </div>

      {clauses.length === 0 && <p className="mb-1.5 text-[11px] text-zinc-600">Always visible</p>}

      <div className="space-y-1.5">
        {clauses.map((clause, index) => {
          const stateVar = findVar(clause.var)
          return (
            <div key={index} className="flex items-center gap-1">
              {index > 0 && <span className="shrink-0 text-[9px] uppercase text-zinc-600">and</span>}
              <select
                value={clause.var}
                onChange={(e) => varChanged(index, e.target.value)}
                className={`${inputClass} flex-1 min-w-0`}
                title="State variable"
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
                title="Operator"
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
                className="shrink-0 px-0.5 text-zinc-600 hover:text-rose-400"
                title="Remove condition"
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
          className="mt-1.5 text-[10px] text-sky-400 hover:text-sky-300"
        >
          + AND condition
        </button>
      )}
      {states.length === 0 && (
        <p className="mt-1.5 text-[10px] text-zinc-600">Create a state variable first to attach conditions.</p>
      )}
    </div>
  )
}

export function PropertiesPanel({ selection, editable, states, onSave }: Props) {
  if (!selection || !editable) {
    return (
      <section>
        <h2 className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">Properties</h2>
        <p className="text-[11px] text-zinc-600">
          Select a node or edge to edit it — or click the “+” on an edge to insert a component mid-flow.
        </p>
      </section>
    )
  }

  const isNode = 'type' in editable

  return (
    <section>
      <h2 className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
        Properties · {isNode ? 'Node' : 'Edge'}
      </h2>
      <div className="space-y-2.5 rounded-lg border border-zinc-800 bg-zinc-900/60 p-2.5">
        <label className="block">
          <span className={labelClass}>Label</span>
          <input
            value={editable.label ?? ''}
            onChange={(e) => onSave(editable.id, { label: e.target.value })}
            className={`mt-1 ${inputClass}`}
          />
        </label>

        {isNode ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className={labelClass}>Type</span>
                <select
                  value={editable.type}
                  onChange={(e) => onSave(editable.id, { type: e.target.value as Component['type'] })}
                  className={`mt-1 ${inputClass}`}
                >
                  {NODE_TYPE_LIST.map((type) => (
                    <option key={type} value={type}>
                      {NODE_META[type].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className={labelClass}>Count</span>
                <input
                  type="number"
                  min={1}
                  value={editable.count ?? ''}
                  placeholder="—"
                  onChange={(e) => {
                    const raw = e.target.value
                    const count = raw === '' ? undefined : Math.max(1, Number(raw) || 1)
                    onSave(editable.id, { count })
                  }}
                  className={`mt-1 ${inputClass}`}
                />
              </label>
            </div>
            <label className="block">
              <span className={labelClass}>Sublabel</span>
              <input
                value={editable.sublabel ?? ''}
                placeholder="e.g. hot reads"
                onChange={(e) => onSave(editable.id, { sublabel: e.target.value || undefined })}
                className={`mt-1 ${inputClass}`}
              />
            </label>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className={labelClass}>Kind</span>
              <select
                value={editable.kind}
                onChange={(e) => onSave(editable.id, { kind: e.target.value as EdgeDef['kind'] })}
                className={`mt-1 ${inputClass}`}
              >
                <option value="sync">sync (solid)</option>
                <option value="async">async (dashed)</option>
              </select>
            </label>
            <label className="block">
              <span className={labelClass}>Domain</span>
              <select
                value={editable.domain}
                onChange={(e) => onSave(editable.id, { domain: e.target.value as EdgeDef['domain'] })}
                className={`mt-1 ${inputClass}`}
              >
                {(Object.keys(DOMAIN_COLORS) as EdgeDef['domain'][]).map((domain) => (
                  <option key={domain} value={domain}>
                    {domain}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <ConditionBuilder
          key={`${selection.kind}:${selection.id}`}
          condition={editable.showIf}
          states={states}
          onChange={(condition) => onSave(editable.id, { showIf: condition })}
        />

        <p className="text-[10px] text-zinc-600">Press Delete/Backspace to remove the selection.</p>
      </div>
    </section>
  )
}
