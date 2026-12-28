import { type Ref } from 'react'
import { PanelRightClose, X } from 'lucide-react'
import type { Component, EdgeDef } from '../types'
import { NODE_META, NODE_TYPE_LIST } from '../nodes/SystemNode'
import { DOMAIN_COLORS } from '../nodes/edges'
import { ConditionBuilder, inputClass, labelClass } from './ConditionBuilder'

interface Props {
  selection: { kind: 'node' | 'edge'; id: string } | null
  editable: (Component | EdgeDef) | null
  states: import('../types').StateVar[]
  /** Valid region candidates for the "Parent" dropdown of the selected node. */
  parentCandidates: { id: string; label: string }[]
  onSave: (id: string, patch: Partial<Component> & Partial<EdgeDef>) => void
  onDeselect: () => void
  /** Collapse the whole right panel (ticket #8); the control renders only when provided. */
  onCollapse?: () => void
  /** Focus target for the toggle choreography: focus returns here when the panel re-opens. */
  collapseButtonRef?: Ref<HTMLButtonElement>
}

export function PropertiesPanel({
  selection,
  editable,
  states,
  parentCandidates,
  onSave,
  onDeselect,
  onCollapse,
  collapseButtonRef,
}: Props) {
  return (
    <div className="flex h-full flex-col gap-4">
      <header className="flex items-center justify-between">
        <div className="text-[10px] font-semibold uppercase tracking-widest text-sky-400">Properties</div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onDeselect}
            title="Close — back to scenario"
            className="flex items-center gap-1 rounded-md border border-zinc-700 px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:border-zinc-500 hover:text-zinc-200"
          >
            <X size={12} /> Close
          </button>
          {onCollapse && (
            <button
              type="button"
              ref={collapseButtonRef}
              onClick={onCollapse}
              aria-label="Collapse right panel"
              title="Collapse right panel"
              className="relative shrink-0 p-1.5 text-zinc-500 transition-colors after:absolute after:-inset-2.5 after:content-[''] hover:text-zinc-300"
            >
              <PanelRightClose size={14} />
            </button>
          )}
        </div>
      </header>

      {!selection || !editable ? (
        <p className="text-[11px] text-zinc-600">Nothing selected.</p>
      ) : (
        <PanelBody editable={editable} states={states} parentCandidates={parentCandidates} onSave={onSave} />
      )}
    </div>
  )
}

function PanelBody({
  editable,
  states,
  parentCandidates,
  onSave,
}: {
  editable: Component | EdgeDef
  states: import('../types').StateVar[]
  parentCandidates: { id: string; label: string }[]
  onSave: (id: string, patch: Partial<Component> & Partial<EdgeDef>) => void
}) {
  const isNode = 'type' in editable
  const isMainGroup = isNode && editable.type === 'main-group'

  return (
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
          {!isMainGroup && (
            <label className="block">
              <span className={labelClass}>Parent</span>
              <select
                value={editable.parentId ?? ''}
                onChange={(e) => onSave(editable.id, { parentId: e.target.value || undefined })}
                className={`mt-1 ${inputClass}`}
              >
                <option value="">None (top level)</option>
                {parentCandidates.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.label}
                  </option>
                ))}
              </select>
            </label>
          )}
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
        key={`${editable.id}`}
        condition={editable.showIf}
        states={states}
        onChange={(condition) => onSave(editable.id, { showIf: condition })}
      />

      <p className="text-[10px] text-zinc-600">Press Delete/Backspace to remove the selection.</p>
    </div>
  )
}
