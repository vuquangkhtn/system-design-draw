import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import type { StateVar, StateValues } from '../types'
import { formatNumber } from '../lib/format'
import { StateVarForm } from './StateVarForm'
import { CollapsibleSection } from './CollapsibleSection'

interface Props {
  states: StateVar[]
  values: StateValues
  refCounts: Record<string, number>
  onChange: (id: string, value: number | boolean | string) => void
  onAdd: (stateVar: StateVar) => void
  onDelete: (id: string, refCount: number) => void
  /** A drag session ended (pointer/key release): closes the undo coalescing group (ticket #19). */
  onEditSessionEnd?: () => void
}

const LOG_SLIDER_STEPS = 1000

function toLogPosition(value: number, min: number, max: number): number {
  return Math.round((Math.log(value / min) / Math.log(max / min)) * LOG_SLIDER_STEPS)
}

function fromLogPosition(position: number, min: number, max: number): number {
  return Math.round(min * Math.pow(max / min, position / LOG_SLIDER_STEPS))
}

function NumberControl({
  stateVar,
  value,
  onChange,
  onEditSessionEnd,
}: {
  stateVar: StateVar
  value: number
  onChange: (v: number) => void
  onEditSessionEnd?: () => void
}) {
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
        <span className="text-11 text-ink-muted">{stateVar.label}</span>
        <span className="font-mono text-xs text-accent-bright">{formatNumber(value)}</span>
      </div>
      <input
        type="range"
        className="sys-slider w-full"
        aria-label={stateVar.label}
        {...sliderProps}
        value={sliderValue}
        onPointerUp={onEditSessionEnd}
        onKeyUp={onEditSessionEnd}
        onBlur={onEditSessionEnd}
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
                className="absolute -translate-x-1/2 text-9 leading-none text-ink-faint"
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

export function ControlsPanel({ states, values, refCounts, onChange, onAdd, onDelete, onEditSessionEnd }: Props) {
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
    <CollapsibleSection
      title="State controls"
      actions={
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="tap-target flex items-center gap-1 rounded-md border border-line-strong px-1.5 py-0.5 text-10 text-ink-muted transition-colors hover:border-line-focus hover:text-ink"
        >
          <Plus size={11} /> Add variable
        </button>
      }
    >
      {showForm && <div className="mb-2"><StateVarForm existingIds={states.map((s) => s.id)} onCreate={onAdd} onClose={() => setShowForm(false)} /></div>}

      {states.length === 0 && !showForm && (
        <p className="text-11 text-ink-faint">No state variables yet. Add one to make the chart dynamic.</p>
      )}

      <div className="space-y-3">
        {states.map((stateVar) => (
          <div key={stateVar.id} className="group rounded-lg border border-line bg-surface/60 px-2.5 py-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                {stateVar.type === 'number' && (
                  <NumberControl
                    stateVar={stateVar}
                    value={Number(values[stateVar.id] ?? stateVar.default)}
                    onChange={(v) => onChange(stateVar.id, v)}
                    onEditSessionEnd={onEditSessionEnd}
                  />
                )}
                {stateVar.type === 'boolean' && (
                  <label className="flex cursor-pointer items-center gap-2 py-0.5">
                    <input
                      type="checkbox"
                      checked={values[stateVar.id] === true}
                      onChange={(e) => onChange(stateVar.id, e.target.checked)}
                      className="tap-target size-6 accent-primary-hover"
                    />
                    <span className="text-11 text-ink-muted">{stateVar.label}</span>
                  </label>
                )}
                {stateVar.type === 'enum' && (
                  <label className="block">
                    <span className="text-11 text-ink-muted">{stateVar.label}</span>
                    <select
                      value={String(values[stateVar.id] ?? stateVar.default)}
                      onChange={(e) => onChange(stateVar.id, e.target.value)}
                      className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-2 py-1 text-xs text-ink outline-none focus:border-line-focus"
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
                aria-label={`Delete ${stateVar.label}`}
                title={refCounts[stateVar.id] ? `Referenced by ${refCounts[stateVar.id]} condition(s)` : 'Delete variable'}
                onClick={() => handleDelete(stateVar)}
                className="hover-action tap-target hit-44 mt-0.5 rounded-md p-1 text-ink-faint hover:text-danger"
              >
                <X size={12} aria-hidden />
              </button>
            </div>
          </div>
        ))}
      </div>
    </CollapsibleSection>
  )
}
