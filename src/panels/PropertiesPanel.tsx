import { useState } from 'react'
import { X } from 'lucide-react'
import type { Component, EdgeDef } from '../types'
import { NODE_META, NODE_TYPE_LIST } from '../nodes/SystemNode'
import { DOMAIN_COLORS } from '../nodes/edges'
import { ConditionBuilder, inputClass, labelClass } from './ConditionBuilder'
import { PanelCollapseButton, type PanelCollapse } from './PanelCollapseButton'

interface Props {
  selection: { kind: 'node' | 'edge'; id: string } | null
  editable: (Component | EdgeDef) | null
  states: import('../types').StateVar[]
  /** Valid region candidates for the "Parent" dropdown of the selected node. */
  parentCandidates: { id: string; label: string }[]
  /** Keyboard connect (ticket #14): nodes an edge can be created to. */
  connectCandidates: { id: string; label: string }[]
  onConnectTo: (targetId: string) => void
  onSave: (id: string, patch: Partial<Component> & Partial<EdgeDef>) => void
  onDeselect: () => void
  /** Collapse the whole right panel (ticket #8); the control renders only when provided. */
  collapse?: PanelCollapse
}

export function PropertiesPanel({
  selection,
  editable,
  states,
  parentCandidates,
  connectCandidates,
  onConnectTo,
  onSave,
  onDeselect,
  collapse,
}: Props) {
  return (
    <div className="flex h-full flex-col gap-4">
      <header className="flex items-center justify-between">
        <h2 className="text-10 font-semibold uppercase tracking-widest text-accent">Properties</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onDeselect}
            title="Close — back to scenario"
            className="tap-target flex items-center gap-1 rounded-md border border-line-strong px-2 py-1 text-11 text-ink-muted transition-colors hover:border-line-focus hover:text-ink"
          >
            <X size={12} /> Close
          </button>
          {collapse && <PanelCollapseButton collapse={collapse} />}
        </div>
      </header>

      {!selection || !editable ? (
        <p className="text-11 text-ink-faint">Nothing selected.</p>
      ) : (
        <PanelBody
          editable={editable}
          states={states}
          parentCandidates={parentCandidates}
          connectCandidates={connectCandidates}
          onConnectTo={onConnectTo}
          onSave={onSave}
        />
      )}
    </div>
  )
}

function PanelBody({
  editable,
  states,
  parentCandidates,
  connectCandidates,
  onConnectTo,
  onSave,
}: {
  editable: Component | EdgeDef
  states: import('../types').StateVar[]
  parentCandidates: { id: string; label: string }[]
  connectCandidates: { id: string; label: string }[]
  onConnectTo: (targetId: string) => void
  onSave: (id: string, patch: Partial<Component> & Partial<EdgeDef>) => void
}) {
  const isNode = 'type' in editable
  const isMainGroup = isNode && editable.type === 'main-group'

  return (
    <div className="space-y-2.5 rounded-lg border border-line bg-surface/60 p-2.5">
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

      {/* Connect without dragging (ticket #14): creates an edge from the
          selected Component to the chosen target — the keyboard twin of the
          handle-to-handle drag. */}
      {isNode && connectCandidates.length > 0 && <ConnectTo targets={connectCandidates} onConnectTo={onConnectTo} />}

      <p className="text-10 text-ink-faint">Press Delete/Backspace to remove the selection.</p>
    </div>
  )
}

function ConnectTo({ targets, onConnectTo }: { targets: { id: string; label: string }[]; onConnectTo: (targetId: string) => void }) {
  const [targetId, setTargetId] = useState('')
  return (
    <div className="flex items-end gap-1.5">
      <label className="min-w-0 flex-1">
        <span className={labelClass}>Connect to…</span>
        <select
          value={targetId}
          onChange={(e) => setTargetId(e.target.value)}
          className={`mt-1 ${inputClass}`}
          aria-label="Connect to component"
        >
          <option value="">choose a target…</option>
          {targets.map((target) => (
            <option key={target.id} value={target.id}>
              {target.label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={!targetId}
        onClick={() => {
          if (!targetId) return
          onConnectTo(targetId)
          setTargetId('')
        }}
        className={`tap-target shrink-0 rounded-md px-2.5 py-1.5 text-11 font-medium ${
          targetId ? 'bg-primary hover:bg-primary-hover' : 'cursor-not-allowed bg-surface-disabled'
        } text-ink-inverse`}
      >
        Connect
      </button>
    </div>
  )
}
