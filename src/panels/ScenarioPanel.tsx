import { useState, type Ref } from 'react'
import { PanelRightClose, Pencil, Plus, RotateCcw, X } from 'lucide-react'
import type { Condition, DiagramDefinition, Note, StateVar } from '../types'
import { evaluateCondition, type StateValues } from '../lib/evaluate'
import { CollapsibleSection } from './CollapsibleSection'
import { ConditionBuilder, inputClass } from './ConditionBuilder'
import { ControlsPanel } from './ControlsPanel'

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
  /** Collapse the whole right panel (ticket #8); the control renders only when provided. */
  onCollapse?: () => void
  /** Focus target for the toggle choreography: focus returns here when the panel re-opens. */
  collapseButtonRef?: Ref<HTMLButtonElement>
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
}: {
  initial: NoteDraft
  states: StateVar[]
  confirmLabel: string
  onCancel: () => void
  onConfirm: (draft: NoteDraft) => void
}) {
  const [text, setText] = useState(initial.text)
  const [condition, setCondition] = useState<Condition | undefined>(initial.condition)
  const confirm = () => {
    if (!text.trim()) return
    onConfirm({ text: text.trim(), condition })
  }
  return (
    <div className="space-y-2 rounded-md border border-zinc-700 bg-zinc-900 p-2">
      <textarea
        value={text}
        rows={3}
        autoFocus
        placeholder="Explain why the architecture changes at this state…"
        onChange={(e) => setText(e.target.value)}
        className={`${inputClass} resize-none leading-relaxed`}
      />
      <ConditionBuilder condition={condition} states={states} onChange={setCondition} />
      <div className="flex justify-end gap-1.5">
        <button type="button" onClick={onCancel} className="rounded-md px-2 py-1 text-[11px] text-zinc-400 hover:text-zinc-200">
          Cancel
        </button>
        <button
          type="button"
          onClick={confirm}
          className={`rounded-md px-2.5 py-1 text-[11px] font-medium text-white ${text.trim() ? 'bg-sky-600 hover:bg-sky-500' : 'cursor-not-allowed bg-zinc-700'}`}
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
  onCollapse,
  collapseButtonRef,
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
        <div className="flex items-center justify-between gap-1.5">
          <div className="group flex min-w-0 flex-1 items-center gap-1">
            {editingTitle ? (
              <>
                <input
                  value={titleDraft}
                  autoFocus
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveTitle()
                    if (e.key === 'Escape') setEditingTitle(false)
                  }}
                  className="min-w-0 flex-1 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-sm font-semibold text-zinc-100 outline-none focus:border-zinc-500"
                />
                <button
                  type="button"
                  onClick={saveTitle}
                  className="shrink-0 rounded-md bg-sky-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-sky-500"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTitle(false)}
                  className="shrink-0 px-1 text-zinc-500 hover:text-zinc-300"
                >
                  <X size={12} />
                </button>
              </>
            ) : (
              <>
                <h1 className="truncate text-lg font-semibold text-zinc-100">{definition.title}</h1>
                <button
                  type="button"
                  title="Edit title"
                  onClick={() => {
                    setTitleDraft(definition.title)
                    setEditingTitle(true)
                  }}
                  className="shrink-0 text-zinc-600 opacity-0 transition-opacity hover:text-zinc-300 group-hover:opacity-100"
                >
                  <Pencil size={11} />
                </button>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onReset}
            title="Reset all edits and state values back to the scenario"
            className="flex shrink-0 items-center gap-1 rounded-md border border-zinc-700 px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:border-rose-700 hover:text-rose-300"
          >
            <RotateCcw size={12} /> Reset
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
        <div className="text-[10px] font-semibold uppercase tracking-widest text-sky-400">System Design Flow</div>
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
              className={`${inputClass} resize-none leading-relaxed`}
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setEditingDesc(false)}
                className="rounded-md px-2 py-1 text-[11px] text-zinc-400 hover:text-zinc-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveDescription}
                className="rounded-md bg-sky-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-sky-500"
              >
                Save
              </button>
            </div>
          </div>
        ) : (
          <div className="group relative">
            <p className="text-[11px] leading-relaxed text-zinc-400">{definition.description}</p>
            <button
              type="button"
              title="Edit description"
              onClick={() => {
                setDescDraft(definition.description)
                setEditingDesc(true)
              }}
              className="absolute right-0 top-0 text-zinc-600 opacity-0 transition-opacity hover:text-zinc-300 group-hover:opacity-100"
            >
              <Pencil size={11} />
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
            className="flex items-center gap-1 rounded-md border border-zinc-700 px-1.5 py-0.5 text-[10px] text-zinc-400 transition-colors hover:border-zinc-500 hover:text-zinc-200"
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
              if (editingNoteId === note.id) {
                return (
                  <NoteEditor
                    key={note.id}
                    initial={{ text: note.text, condition: note.condition }}
                    states={states}
                    confirmLabel="Save note"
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
                  className={`group/note relative rounded-md border px-2 py-1.5 text-[11px] leading-relaxed ${
                    isLatest
                      ? 'border-sky-900 bg-sky-950/50 text-sky-200'
                      : isPassed
                        ? 'border-zinc-800 bg-zinc-900/60 text-zinc-500'
                        : 'border-zinc-800/60 bg-transparent text-zinc-700'
                  }`}
                >
                  <span className="mr-1">{isLatest ? '💡' : isPassed ? '✓' : '·'}</span>
                  {note.text}
                  <span className="absolute right-1 top-1 flex items-center gap-0.5 opacity-0 transition-opacity group-hover/note:opacity-100">
                    <button
                      type="button"
                      title="Edit note"
                      onClick={() => setEditingNoteId(note.id)}
                      className="p-0.5 text-zinc-500 hover:text-zinc-200"
                    >
                      <Pencil size={10} />
                    </button>
                    <button
                      type="button"
                      title="Delete note"
                      onClick={() => onDeleteNote(note.id)}
                      className="p-0.5 text-zinc-500 hover:text-rose-400"
                    >
                      <X size={10} />
                    </button>
                  </span>
                </div>
              )
            })}

            {definition.notes.length === 0 && !addingNote && (
              <p className="text-[11px] text-zinc-600">No notes yet. Add one to explain a state change.</p>
            )}
          </div>
        </div>

        {next && !addingNote && (
          <div className="mt-2 text-[10px] italic leading-relaxed text-zinc-600">Next: {next.text}</div>
        )}
      </CollapsibleSection>
    </div>
  )
}
