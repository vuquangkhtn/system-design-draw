// Scenario autosave storage (ticket #24) — the one seam for localStorage.
// Each scenario's working session (edit overlay, state values, manual
// positions) is stored under its own key derived from the scenario id, so the
// planned scenario list CRUD can reuse load/save/delete per scenario without
// touching this module. Undo history deliberately never enters a session.
import type { DiagramDefinition, Overlay, StateValues } from '../types'
import { isRegionType } from '../types'

export const SCHEMA_VERSION = 1

export interface StoredSession {
  version: number
  overlay: Overlay
  stateValues: StateValues
  manualPositions: Record<string, { x: number; y: number }>
}

const KEY_PREFIX = 'system-design-flow:scenario:'

export const storageKey = (scenarioId: string): string => `${KEY_PREFIX}${scenarioId}`

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** Persist a working session. Returns false when the storage refuses the
 *  write (private mode, quota) so the caller can surface the failure. */
export function saveSession(scenarioId: string, session: StoredSession, storage: StorageLike = localStorage): boolean {
  try {
    storage.setItem(storageKey(scenarioId), JSON.stringify(session))
    return true
  } catch {
    return false
  }
}

export function clearSession(scenarioId: string, storage: StorageLike = localStorage): void {
  try {
    storage.removeItem(storageKey(scenarioId))
  } catch {
    // Nothing to surface: an unremovable key is harmless.
  }
}

// ---- Explicit checkpoints (ticket #25) ------------------------------------
// The user's named "return to this" moment, stored beside (never instead of)
// the working session. Reset keeps the checkpoint; only a new Save overwrites
// it. Same schema and guards as the working session.

export const checkpointKey = (scenarioId: string): string => `${storageKey(scenarioId)}:checkpoint`

export function saveCheckpoint(scenarioId: string, session: StoredSession, storage: StorageLike = localStorage): boolean {
  try {
    storage.setItem(checkpointKey(scenarioId), JSON.stringify(session))
    return true
  } catch {
    return false
  }
}

export function clearCheckpoint(scenarioId: string, storage: StorageLike = localStorage): void {
  try {
    storage.removeItem(checkpointKey(scenarioId))
  } catch {
    // Nothing to surface: an unremovable key is harmless.
  }
}

/** Read a checkpoint; null when absent, corrupt, or another schema version. */
export function loadCheckpoint(scenarioId: string, storage: StorageLike = localStorage): StoredSession | null {
  try {
    const raw = storage.getItem(checkpointKey(scenarioId))
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isStoredSession(parsed) || parsed.version !== SCHEMA_VERSION) return null
    return parsed
  } catch {
    return null
  }
}

export function hasCheckpoint(scenarioId: string, storage: StorageLike = localStorage): boolean {
  try {
    return storage.getItem(checkpointKey(scenarioId)) !== null
  } catch {
    return false
  }
}

/** Read a stored session; null when absent, corrupt, or written by another
 *  schema version (discarded gracefully — there is no v1 migration). */
export function loadSession(scenarioId: string, storage: StorageLike = localStorage): StoredSession | null {
  try {
    const raw = storage.getItem(storageKey(scenarioId))
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isStoredSession(parsed) || parsed.version !== SCHEMA_VERSION) return null
    return parsed
  } catch {
    return null
  }
}

function isStoredSession(value: unknown): value is StoredSession {
  if (typeof value !== 'object' || value === null) return false
  const session = value as Record<string, unknown>
  return (
    typeof session.version === 'number' &&
    typeof session.overlay === 'object' &&
    session.overlay !== null &&
    typeof session.stateValues === 'object' &&
    session.stateValues !== null &&
    typeof session.manualPositions === 'object' &&
    session.manualPositions !== null
  )
}

/**
 * Drop every reference to an element the definition no longer contains, so a
 * stale session can never break a load: updates/deletions for unknown ids,
 * edges with vanished endpoints, parents that are not regions in scope,
 * positions and state values for unknown elements. The session's own added
 * elements count as existing (they may reference each other).
 */
export function sanitizeSession(raw: StoredSession, definition: DiagramDefinition): StoredSession {
  const overlay = raw.overlay
  const componentIds = new Set([...definition.components, ...overlay.addedComponents].map((c) => c.id))
  const edgeIds = new Set([...definition.edges, ...overlay.addedEdges].map((e) => e.id))
  const regionIds = new Set(
    [...definition.components, ...overlay.addedComponents].filter((c) => isRegionType(c.type)).map((c) => c.id),
  )
  const noteIds = new Set([...definition.notes, ...overlay.addedNotes].map((n) => n.id))
  const stateIds = new Set([...definition.states, ...overlay.addedStates].map((s) => s.id))

  const keep = <T>(item: T, ids: Set<string>): boolean => ids.has(String((item as { id: unknown }).id))

  return {
    version: raw.version,
    overlay: {
      ...overlay,
      updates: Object.fromEntries(Object.entries(overlay.updates).filter(([id]) => componentIds.has(id) || edgeIds.has(id))),
      deletions: overlay.deletions.filter((id) => componentIds.has(id) || edgeIds.has(id)),
      addedComponents: overlay.addedComponents.map((c) =>
        c.parentId && regionIds.has(c.parentId) && c.parentId !== c.id ? c : { ...c, parentId: undefined },
      ),
      addedEdges: overlay.addedEdges.filter((e) => componentIds.has(e.source) && componentIds.has(e.target)),
      noteUpdates: Object.fromEntries(Object.entries(overlay.noteUpdates).filter(([id]) => noteIds.has(id))),
      noteDeletions: overlay.noteDeletions.filter((id) => noteIds.has(id)),
      addedNotes: overlay.addedNotes.filter((n) => keep(n, noteIds)),
      addedStates: overlay.addedStates.filter((s) => keep(s, stateIds)),
    },
    stateValues: Object.fromEntries(Object.entries(raw.stateValues).filter(([id]) => stateIds.has(id))),
    manualPositions: Object.fromEntries(Object.entries(raw.manualPositions).filter(([id]) => componentIds.has(id))),
  }
}
