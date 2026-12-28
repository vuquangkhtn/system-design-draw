import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import type { StateVar, StateValues } from '../types'
import { formatNumber } from '../lib/format'
import { StateVarForm } from './StateVarForm'

interface Props {
  states: StateVar[]
  values: StateValues
  refCounts: Record<string, number>
  onChange: (id: string, value: number | boolean | string) => void
  onAdd: (stateVar: StateVar) => void
  onDelete: (id: string, refCount: number) => void
}

const LOG_SLIDER_STEPS = 1000

function toLogPosition(value: number, min: number, max: number): number {
  return Math.round((Math.log(value / min) / Math.log(max / min)) * LOG_SLIDER_STEPS)
}

function fromLogPosition(position: number, min: number, max: number): number {
  return Math.round(min * Math.pow(max / min, position / LOG_SLIDER_STEPS))
}

function NumberControl({ stateVar, value, onChange }: { stateVar: StateVar; value: number; onChange: (v: number) => void }) {
  if (stateVar.type !== 'number') return null
  const isLog = stateVar.scale === 'log'
  const sliderValue = isLog
    ? toLogPosition(value, stateVar.min, stateVar.max)
    : value
  const sliderProps = isLog
    ? { min: 0, max: LOG_SLIDER_STEPS, step: 1 }
    : { min: stateVar.min, max: stateVar.max, step: stateVar.step }

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-[11px] text-zinc-400">{stateVar.label}</span>
        <span className="font-mono text-xs text-sky-300">{formatNumber(value)}</span>
      </div>
      <input
        type="range"
        className="sys-slider w-full"
        {...sliderProps}
        value={sliderValue}
        onChange={(e) =>
          onChange(
            isLog ? fromLogPosition(Number(e.target.value), stateVar.min, stateVar.max) : Number(e.target.value),
          )
        }
      />
      {stateVar.thresholds && stateVar.thresholds.length > 0 && (
        <div className="relative mt-0.5 h-3.5">
          {stateVar.thresholds.map((t) => {
            const left = isLog
              ? (toLogPosition(t.value, stateVar.min, stateVar.max) / LOG_SLIDER_STEPS) * 100
              : ((t.value - stateVar.min) / (stateVar.max - stateVar.min)) * 100
            if (left < 0 || left > 100) return null
            return (
              <span
                key={t.value}
                className="absolute -translate-x-1/2 text-[9px] leading-none text-zinc-600"
                style={{ left: `${left}%` }}
              >
                {t.label}
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function ControlsPanel({ states, values, refCounts, onChange, onAdd, onDelete }: Props) {
  const [showForm, setShowForm] = useState(false)

  const handleDelete = (stateVar: StateVar) => {
    const refs = refCounts[stateVar.id] ?? 0
    if (refs > 0) {
      const confirmed = window.confirm(
        `"${stateVar.label}" is referenced by ${refs} condition(s). Deleting it makes those conditions unsatisfiable (they evaluate to false). Continue?`,
      )
      if (!confirmed) return
    }
    onDelete(stateVar.id, refs)
  }

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">State controls</h2>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="flex items-center gap-1 rounded-md border border-zinc-700 px-1.5 py-0.5 text-[10px] text-zinc-400 transition-colors hover:border-zinc-500 hover:text-zinc-200"
        >
          <Plus size={11} /> Add variable
        </button>
      </div>

      {showForm && <div className="mb-2"><StateVarForm existingIds={states.map((s) => s.id)} onCreate={onAdd} onClose={() => setShowForm(false)} /></div>}

      {states.length === 0 && !showForm && (
        <p className="text-[11px] text-zinc-600">No state variables yet. Add one to make the chart dynamic.</p>
      )}

      <div className="space-y-3">
        {states.map((stateVar) => (
          <div key={stateVar.id} className="group rounded-lg border border-zinc-800 bg-zinc-900/60 px-2.5 py-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                {stateVar.type === 'number' && (
                  <NumberControl stateVar={stateVar} value={Number(values[stateVar.id] ?? stateVar.default)} onChange={(v) => onChange(stateVar.id, v)} />
                )}
                {stateVar.type === 'boolean' && (
                  <label className="flex cursor-pointer items-center gap-2 py-0.5">
                    <input
                      type="checkbox"
                      checked={values[stateVar.id] === true}
                      onChange={(e) => onChange(stateVar.id, e.target.checked)}
                      className="accent-sky-500"
                    />
                    <span className="text-[11px] text-zinc-400">{stateVar.label}</span>
                  </label>
                )}
                {stateVar.type === 'enum' && (
                  <label className="block">
                    <span className="text-[11px] text-zinc-400">{stateVar.label}</span>
                    <select
                      value={String(values[stateVar.id] ?? stateVar.default)}
                      onChange={(e) => onChange(stateVar.id, e.target.value)}
                      className="mt-1 w-full rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200 outline-none focus:border-zinc-500"
                    >
                      {stateVar.options.map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <button
                type="button"
                title={refCounts[stateVar.id] ? `Referenced by ${refCounts[stateVar.id]} condition(s)` : 'Delete variable'}
                onClick={() => handleDelete(stateVar)}
                className="mt-0.5 text-zinc-700 opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100"
              >
                <X size={12} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
