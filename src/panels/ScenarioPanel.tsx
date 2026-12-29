import { useState } from 'react'
import { Pencil, Plus, RotateCcw, X } from 'lucide-react'
import type { Condition, DiagramDefinition, Note, StateVar } from '../types'
import { evaluateCondition, type StateValues } from '../lib/evaluate'
import { CollapsibleSection } from './CollapsibleSection'
import { ConditionBuilder, inputClass } from './ConditionBuilder'
import { ControlsPanel } from './ControlsPanel'
import { PanelCollapseButton, type PanelCollapse } from './PanelCollapseButton'

interface Props {
  definition: DiagramDefinition
  state: StateValues
  states: StateVar[]
  values: StateValues
  refCounts: Record<string, number>
  onChange: (id: string, value: number | boolean | string) => void
  onAddState: (stateVar: StateVar) => void
  onDeleteState: (id: string, refCount: number) => void
  onUpdateDefinition: (patch: { title?: string; description?: string }) => void
  onAddNote: (draft: { text: string; condition?: Condition }) => void
  onUpdateNote: (id: string, patch: Partial<Note>) => void
  onDeleteNote: (id: string) => void
  onReset: () => void
  /** A text session ended (blur): closes the undo coalescing group (ticket #19). */
  onEditSessionEnd?: () => void
  /** Collapse the whole right panel (ticket #8); the control renders only when provided. */
  collapse?: PanelCollapse
}

interface NoteDraft {
  text: string
  condition?: Condition
}

// Inline editor for a note's text + visibility condition (also used to add).
function NoteEditor({
  initial,
  states,
  confirmLabel,
  onCancel,
  onConfirm,
  onEditSessionEnd,
}: {
  initial: NoteDraft
  states: StateVar[]
  confirmLabel: string
  onCancel: () => void
  onConfirm: (draft: NoteDraft) => void
  onEditSessionEnd?: () => void
}) {
  const [text, setText] = useState(initial.text)
  const [condition, setCondition] = useState<Condition | undefined>(initial.condition)
  const confirm = () => {
    if (!text.trim()) return
    onConfirm({ text: text.trim(), condition })
  }
  return (
    <div className="space-y-2 rounded-md border border-line-strong bg-surface p-2">
      <textarea
        value={text}
        rows={3}
        autoFocus
        placeholder="Explain why the architecture changes at this state…"
        onChange={(e) => setText(e.target.value)}
        onBlur={onEditSessionEnd}
        className={`${inputClass} resize-none leading-relaxed`}
      />
      <ConditionBuilder condition={condition} states={states} onChange={setCondition} />
      <div className="flex justify-end gap-1.5">
        <button type="button" onClick={onCancel} className="tap-target rounded-md px-2 py-1 text-11 text-ink-muted hover:text-ink-hover">
          Cancel
        </button>
        <button
          type="button"
          onClick={confirm}
          className={`rounded-md px-2.5 py-1 text-11 font-medium ${text.trim() ? 'bg-primary hover:bg-primary-hover' : 'cursor-not-allowed bg-surface-disabled'} text-ink-inverse`}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  )
}

export function ScenarioPanel({
  definition,
  state,
  states,
  values,
  refCounts,
  onChange,
  onAddState,
  onDeleteState,
  onUpdateDefinition,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onReset,
  onEditSessionEnd,
  collapse,
}: Props) {
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const [editingDesc, setEditingDesc] = useState(false)
  const [descDraft, setDescDraft] = useState('')
  const [addingNote, setAddingNote] = useState(false)
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)

  const passedIndexes = definition.notes
    .map((note, i) => (evaluateCondition(note.condition, state) ? i : -1))
    .filter((i) => i >= 0)
  const next = definition.notes.find((note) => !evaluateCondition(note.condition, state))
  const lastPassedIndex = passedIndexes.length > 0 ? passedIndexes[passedIndexes.length - 1] : -1

  const saveTitle = () => {
    const trimmed = titleDraft.trim()
    if (trimmed && trimmed !== definition.title) onUpdateDefinition({ title: trimmed })
    setEditingTitle(false)
  }
  const saveDescription = () => {
    if (descDraft.trim() !== definition.description) onUpdateDefinition({ description: descDraft.trim() })
    setEditingDesc(false)
  }

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Panel header: title (editable) + reset */}
      <header>
        <div className="flex items-center justify-between gap-2">
          <div className="group flex min-w-0 flex-1 items-center gap-1">
            {editingTitle ? (
              <>
                <input
                  value={titleDraft}
                  autoFocus
                  aria-label="Scenario title"
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={onEditSessionEnd}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveTitle()
                    if (e.key === 'Escape') setEditingTitle(false)
                  }}
                  className="min-w-0 flex-1 rounded-md border border-line-strong bg-canvas px-2 py-1 text-sm font-semibold text-ink-strong outline-none focus:border-line-focus"
                />
                <button
                  type="button"
                  onClick={saveTitle}
                  className="tap-target shrink-0 rounded-md bg-primary px-2 py-1 text-11 font-medium text-ink-inverse hover:bg-primary-hover"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTitle(false)}
                  aria-label="Cancel editing title"
                  className="tap-target hit-44 shrink-0 rounded-md p-1 text-ink-subtle hover:text-ink-hover"
                >
                  <X size={12} aria-hidden />
                </button>
              </>
            ) : (
              <>
                <h1 className="truncate text-lg font-semibold text-ink-strong">{definition.title}</h1>
                <button
                  type="button"
                  title="Edit title"
                  aria-label="Edit title"
                  onClick={() => {
                    setTitleDraft(definition.title)
                    setEditingTitle(true)
                  }}
                  className="hover-action tap-target hit-44 shrink-0 rounded-md p-1 text-ink-faint hover:text-ink-hover"
                >
                  <Pencil size={11} aria-hidden />
                </button>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onReset}
            title="Reset all edits and state values back to the scenario"
            className="tap-target flex shrink-0 items-center gap-1 rounded-md border border-line-strong px-2 py-1 text-11 text-ink-muted transition-colors hover:border-danger-strong hover:text-danger-soft"
          >
            <RotateCcw size={12} /> Reset
          </button>
          {collapse && <PanelCollapseButton collapse={collapse} />}
        </div>
        <div className="text-10 font-semibold uppercase tracking-widest text-accent">System Design Flow</div>
      </header>

      {/* Scenario description */}
      <CollapsibleSection title="Scenario">
        {editingDesc ? (
          <div className="space-y-2">
            <textarea
              value={descDraft}
              rows={5}
              autoFocus
              onChange={(e) => setDescDraft(e.target.value)}
              onBlur={onEditSessionEnd}
              className={`${inputClass} resize-none leading-relaxed`}
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setEditingDesc(false)}
                className="tap-target rounded-md px-2 py-1 text-11 text-ink-muted hover:text-ink-hover"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveDescription}
                className="tap-target rounded-md bg-primary px-2.5 py-1 text-11 font-medium text-ink-inverse hover:bg-primary-hover"
              >
                Save
              </button>
            </div>
          </div>
        ) : (
          <div className="group relative">
            <p className="text-11 leading-relaxed text-ink-muted">{definition.description}</p>
            <button
              type="button"
              title="Edit description"
              aria-label="Edit description"
              onClick={() => {
                setDescDraft(definition.description)
                setEditingDesc(true)
              }}
              className="hover-action tap-target hit-44 absolute right-0 top-0 rounded-md p-1 text-ink-faint hover:text-ink-hover"
            >
              <Pencil size={11} aria-hidden />
            </button>
          </div>
        )}
      </CollapsibleSection>

      {/* State controls live in the scenario panel, under the description */}
      <ControlsPanel
        states={states}
        values={values}
        refCounts={refCounts}
        onChange={onChange}
        onAdd={onAddState}
        onDelete={onDeleteState}
        onEditSessionEnd={onEditSessionEnd}
      />

      {/* Learning notes with full CRUD — fills the remaining panel height;
          collapsing other sections hands their space over to this list */}
      <CollapsibleSection
        title="Notes"
        fill
        actions={
          <button
            type="button"
            onClick={() => setAddingNote(true)}
            className="tap-target flex items-center gap-1 rounded-md border border-line-strong px-1.5 py-0.5 text-10 text-ink-muted transition-colors hover:border-line-focus hover:text-ink"
          >
            <Plus size={11} /> Add note
          </button>
        }
      >
        <div className="sys-scroll min-h-[140px] flex-1 overflow-y-auto pr-0.5">
          <div className="space-y-1.5">
            {addingNote && (
              <NoteEditor
                initial={{ text: '' }}
                states={states}
                confirmLabel="Create note"
                onEditSessionEnd={onEditSessionEnd}
                onCancel={() => setAddingNote(false)}
                onConfirm={(draft) => {
                  onAddNote(draft)
                  setAddingNote(false)
                }}
              />
            )}

            {definition.notes.map((note, i) => {
              const isPassed = passedIndexes.includes(i)
              const isLatest = i === lastPassedIndex
              // Note state as text (ticket #18): the glyph alone is decorative;
              // a visually hidden label names the state for screen readers.
              const stateGlyph = isLatest ? '💡' : isPassed ? '✓' : '·'
              const stateName = isLatest ? 'Latest note' : isPassed ? 'Passed note' : 'Upcoming note'
              if (editingNoteId === note.id) {
                return (
                  <NoteEditor
                    key={note.id}
                    initial={{ text: note.text, condition: note.condition }}
                    states={states}
                    confirmLabel="Save note"
                    onEditSessionEnd={onEditSessionEnd}
                    onCancel={() => setEditingNoteId(null)}
                    onConfirm={(draft) => {
                      onUpdateNote(note.id, draft)
                      setEditingNoteId(null)
                    }}
                  />
                )
              }
              return (
                <div
                  key={note.id}
                  className={`group/note relative rounded-md border px-2 py-1.5 text-11 leading-relaxed ${
                    isLatest
                      ? 'border-primary-shade bg-primary-deep/50 text-accent-soft'
                      : isPassed
                        ? 'border-line bg-surface/60 text-ink-subtle'
                        : 'border-line/60 bg-transparent text-ink-faint'
                  }`}
                >
                  <span aria-hidden="true" className="mr-1">
                    {stateGlyph}
                  </span>
                  <span className="sr-only">{stateName}. </span>
                  {note.text}
                  <span className="hover-action absolute right-1 top-1 flex items-center gap-0.5">
                    <button
                      type="button"
                      title="Edit note"
                      aria-label="Edit note"
                      onClick={() => setEditingNoteId(note.id)}
                      className="tap-target hit-44 rounded-md p-1 text-ink-subtle hover:text-ink-hover"
                    >
                      <Pencil size={10} aria-hidden />
                    </button>
                    <button
                      type="button"
                      title="Delete note"
                      aria-label="Delete note"
                      onClick={() => onDeleteNote(note.id)}
                      className="tap-target hit-44 rounded-md p-1 text-ink-subtle hover:text-danger"
                    >
                      <X size={10} aria-hidden />
                    </button>
                  </span>
                </div>
              )
            })}

            {definition.notes.length === 0 && !addingNote && (
              <p className="text-11 text-ink-faint">No notes yet. Add one to explain a state change.</p>
            )}
          </div>
        </div>

        {next && !addingNote && (
          <div className="mt-2 text-10 italic leading-relaxed text-ink-faint">Next: {next.text}</div>
        )}
      </CollapsibleSection>
    </div>
  )
}
