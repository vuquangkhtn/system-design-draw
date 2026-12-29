import { CollapsibleSection } from './CollapsibleSection'

export type CheckpointStatus = 'idle' | 'saved' | 'error'

interface Props {
  /** A saved checkpoint exists, so Load is available. */
  checkpointExists: boolean
  /** Outcome of the latest Save, shown until the next action. */
  status: CheckpointStatus
  onSave: () => void
  onLoad: () => void
  onReset: () => void
  onClear: () => void
}

const buttonClass =
  'tap-target rounded-md border border-line-strong px-2 py-1.5 text-11 font-medium text-ink-muted transition-colors hover:border-line-focus hover:text-ink disabled:cursor-not-allowed disabled:border-line disabled:text-ink-disabled'

/**
 * The File box (ticket #25): the actions that control the diagram's data,
 * directly below the Components box. Save/Load manage the explicit
 * checkpoint in browser storage (through the autosave storage seam); Reset
 * reverts the working session and Clear blanks the diagram — each is one
 * undoable step and asks before destroying work. Confirmations live with the
 * handlers; this component only presents the actions and the Save outcome.
 */
export function FileBox({ checkpointExists, status, onSave, onLoad, onReset, onClear }: Props) {
  return (
    <CollapsibleSection title="File">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onSave} className={buttonClass}>
          Save
        </button>
        <button type="button" onClick={onLoad} disabled={!checkpointExists} className={buttonClass}>
          Load
        </button>
        <button type="button" onClick={onReset} className={buttonClass}>
          Reset
        </button>
        <button type="button" onClick={onClear} className={buttonClass}>
          Clear
        </button>
      </div>
      {/* The visible Save outcome (also announced via the live region). */}
      <p aria-live="off" data-testid="checkpoint-status" className="mt-1.5 min-h-[1em] text-10 text-ink-subtle">
        {status === 'saved' ? 'Saved' : status === 'error' ? 'Save failed' : ''}
      </p>
    </CollapsibleSection>
  )
}
