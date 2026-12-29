// Edit history seam (ticket #19): every user change records the snapshot
// taken BEFORE it, so one undo always reverses "the last thing I did".
// Snapshot-based: undo/redo simply swap the working session (edit overlay,
// State values, manual positions) — selection, panel/drawer state and
// pan/zoom never enter a snapshot, and history stays in memory only.

import type { StoredSession } from './scenarioStorage'

/** The working session a history step swaps in whole — the same shape
 *  autosave persists, minus the schema version. */
export type EditSnapshot = Omit<StoredSession, 'version'>

export interface HistoryEntry {
  label: string
  snapshot: EditSnapshot
}

export interface EditHistory {
  past: HistoryEntry[]
  future: HistoryEntry[]
  /** Coalescing key of the change currently being grouped. */
  activeKey: string | null
  /** Clock of the last recorded change, for the coalescing window. */
  lastChangeAt: number
}

export const HISTORY_DEPTH = 100

/** Changes sharing a key inside this window are one step (a slider drag, a
 *  typing session, one element drag); after the window they split again. */
export const COALESCE_WINDOW_MS = 800

export function createEditHistory(): EditHistory {
  return { past: [], future: [], activeKey: null, lastChangeAt: 0 }
}

/** Record a change: `snapshotBefore` is the working session as it was right
 *  before the change, `label` names the change for tooltips and
 *  announcements ("delete Service 'Auth'"). */
export function recordChange(
  history: EditHistory,
  snapshotBefore: EditSnapshot,
  label: string,
  coalesceKey?: string,
  now = Date.now(),
): void {
  if (coalesceKey && history.activeKey === coalesceKey && now - history.lastChangeAt < COALESCE_WINDOW_MS) {
    history.lastChangeAt = now
    return
  }
  history.past.push({ label, snapshot: snapshotBefore })
  if (history.past.length > HISTORY_DEPTH) history.past.shift()
  history.future = []
  history.activeKey = coalesceKey ?? null
  history.lastChangeAt = now
}

/** End the in-flight coalescing group (input blur, gesture end): the next
 *  change with the same key starts a fresh step instead of merging. */
export function endCoalesce(history: EditHistory): void {
  history.activeKey = null
}

export function undo(history: EditHistory, current: EditSnapshot): HistoryEntry | null {
  const entry = history.past.pop()
  if (!entry) return null
  history.future.push({ label: entry.label, snapshot: current })
  history.activeKey = null
  return entry
}

export function redo(history: EditHistory, current: EditSnapshot): HistoryEntry | null {
  const entry = history.future.pop()
  if (!entry) return null
  history.past.push({ label: entry.label, snapshot: current })
  history.activeKey = null
  return entry
}
