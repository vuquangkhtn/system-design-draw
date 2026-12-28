import { useState } from 'react'
import { X } from 'lucide-react'
import type { StateVar } from '../types'
import { formatNumber } from '../lib/format'

interface Props {
  existingIds: string[]
  onCreate: (stateVar: StateVar) => void
  onClose: () => void
}

function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function autoThresholds(min: number, max: number): { value: number; label: string }[] {
  const powers = [1e3, 1e4, 1e5, 1e6, 1e7, 1e8]
  return powers
    .filter((v) => v > min && v <= max)
    .map((v) => ({ value: v, label: formatNumber(v).toLowerCase() }))
}

type VarType = 'number' | 'boolean' | 'enum'

export function StateVarForm({ existingIds, onCreate, onClose }: Props) {
  const [label, setLabel] = useState('')
  const [type, setType] = useState<VarType>('number')
  const [min, setMin] = useState(100)
  const [max, setMax] = useState(1_000_000)
  const [logScale, setLogScale] = useState(true)
  const [optionsText, setOptionsText] = useState('single, multi, geo')
  const [error, setError] = useState<string | null>(null)

  const submit = () => {
    const id = slugify(label)
    if (!id) return setError('Name is required')
    if (existingIds.includes(id)) return setError(`A variable named "${id}" already exists`)
    if (type === 'number' && min >= max) return setError('Min must be less than Max')

    const stateVar =
      type === 'number'
        ? {
            id,
            type: 'number' as const,
            label: label.trim(),
            min,
            max,
            step: 1,
            default: min,
            ...(logScale ? { scale: 'log' as const } : {}),
            thresholds: logScale ? autoThresholds(min, max) : undefined,
          }
        : type === 'boolean'
          ? { id, type: 'boolean' as const, label: label.trim(), default: false }
          : (() => {
              const options = optionsText
                .split(',')
                .map((o) => o.trim())
                .filter(Boolean)
              if (options.length < 2) {
                setError('Select needs at least 2 options')
                return null
              }
              return { id, type: 'enum' as const, label: label.trim(), options, default: options[0] } satisfies StateVar
            })()

    if (!stateVar) return
    onCreate(stateVar)
    onClose()
  }

  return (
    <div className="rounded-lg border border-line-strong bg-surface p-3 text-xs">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-medium text-ink">New state variable</span>
        <button type="button" onClick={onClose} className="text-ink-subtle hover:text-ink-hover" title="Close">
          <X size={13} />
        </button>
      </div>

      <label className="mb-2 block">
        <span className="text-ink-subtle">Name</span>
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="e.g. Users, Custom Alias, Region"
          className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-2 py-1.5 text-ink outline-none focus:border-line-focus"
        />
      </label>

      <div className="mb-2">
        <span className="text-ink-subtle">Type</span>
        <div className="mt-1 flex gap-1">
          {(
            [
              ['number', 'Number'],
              ['boolean', 'Boolean'],
              ['enum', 'Select'],
            ] as [VarType, string][]
          ).map(([value, text]) => (
            <button
              key={value}
              type="button"
              onClick={() => setType(value)}
              className={`flex-1 rounded-md border px-2 py-1 transition-colors ${
                type === value
                  ? 'border-primary bg-primary-deep text-accent-bright'
                  : 'border-line-strong bg-canvas text-ink-muted hover:border-line-focus'
              }`}
            >
              {text}
            </button>
          ))}
        </div>
      </div>

      {type === 'number' && (
        <div className="mb-2 space-y-1.5">
          <div className="flex gap-2">
            <label className="flex-1">
              <span className="text-ink-subtle">Min</span>
              <input
                type="number"
                value={min}
                onChange={(e) => setMin(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-2 py-1.5 text-ink outline-none focus:border-line-focus"
              />
            </label>
            <label className="flex-1">
              <span className="text-ink-subtle">Max</span>
              <input
                type="number"
                value={max}
                onChange={(e) => setMax(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-2 py-1.5 text-ink outline-none focus:border-line-focus"
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-ink-muted">
            <input type="checkbox" checked={logScale} onChange={(e) => setLogScale(e.target.checked)} />
            Log scale (for growth metrics like users/rps)
          </label>
        </div>
      )}

      {type === 'enum' && (
        <label className="mb-2 block">
          <span className="text-ink-subtle">Options (comma separated)</span>
          <input
            value={optionsText}
            onChange={(e) => setOptionsText(e.target.value)}
            className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-2 py-1.5 text-ink outline-none focus:border-line-focus"
          />
        </label>
      )}

      {error && <div className="mb-2 rounded-md border border-danger-border bg-danger-bg/60 px-2 py-1.5 text-danger-soft">{error}</div>}

      <button
        type="button"
        onClick={submit}
        className="w-full rounded-md bg-primary px-2 py-1.5 font-medium text-ink-inverse transition-colors hover:bg-primary-hover"
      >
        Create variable
      </button>
    </div>
  )
}
