import { describe, expect, it } from 'vitest'
import type { DiagramDefinition, Overlay } from '../types'
import { EMPTY_OVERLAY } from '../types'
import {
  SCHEMA_VERSION,
  clearCheckpoint,
  clearSession,
  hasCheckpoint,
  loadCheckpoint,
  loadSession,
  saveCheckpoint,
  saveSession,
  sanitizeSession,
  storageKey,
  type StoredSession,
} from './scenarioStorage'

const definition: DiagramDefinition = {
  id: 'url-shortener',
  title: 'URL Shortener',
  description: '',
  states: [{ id: 'users', type: 'number', label: 'Users', min: 0, max: 100, step: 1, default: 0 }],
  components: [{ id: 'client', type: 'client', label: 'Client' }],
  edges: [{ id: 'e-1', source: 'client', target: 'client', kind: 'sync', domain: 'traffic' }],
  notes: [{ id: 'n-1', text: 'Original note' }],
}

const session = (overlay: Partial<Overlay> = {}, extra: Partial<StoredSession> = {}): StoredSession => ({
  version: SCHEMA_VERSION,
  overlay: { ...EMPTY_OVERLAY, ...overlay },
  stateValues: { users: 42 },
  manualPositions: { client: { x: 10, y: 20 } },
  ...extra,
})

/** A localStorage stand-in that behaves like the real one (plus failure modes). */
function fakeStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  }
}

describe('storageKey', () => {
  it('derives one key per scenario id', () => {
    expect(storageKey('url-shortener')).toBe('system-design-flow:scenario:url-shortener')
  })
})

describe('save/load round-trip', () => {
  it('restores what was saved', () => {
    const storage = fakeStorage()
    const original = session({ addedComponents: [{ id: 'c-1', type: 'service', label: 'Service', manual: true }] })
    expect(saveSession('url-shortener', original, storage)).toBe(true)
    expect(loadSession('url-shortener', storage)).toEqual(original)
  })

  it('returns null when nothing is stored', () => {
    expect(loadSession('url-shortener', fakeStorage())).toBeNull()
  })

  it('returns null for corrupt JSON', () => {
    const storage = fakeStorage()
    storage.setItem(storageKey('url-shortener'), '{not json')
    expect(loadSession('url-shortener', storage)).toBeNull()
  })

  it('discards sessions stored by another schema version', () => {
    const storage = fakeStorage()
    saveSession('url-shortener', session({}, { version: SCHEMA_VERSION + 1 }), storage)
    expect(loadSession('url-shortener', storage)).toBeNull()
  })

  it('discards sessions that are not a well-formed session', () => {
    const storage = fakeStorage()
    storage.setItem(storageKey('url-shortener'), JSON.stringify({ version: SCHEMA_VERSION, hello: 'world' }))
    expect(loadSession('url-shortener', storage)).toBeNull()
  })
})

describe('save failures are reported, never silent', () => {
  it('returns false when the storage refuses the write', () => {
    const refusing = { ...fakeStorage(), setItem: () => { throw new Error('quota') } }
    expect(saveSession('url-shortener', session(), refusing)).toBe(false)
  })
})

describe('clearSession', () => {
  it('removes the stored session', () => {
    const storage = fakeStorage()
    saveSession('url-shortener', session(), storage)
    clearSession('url-shortener', storage)
    expect(loadSession('url-shortener', storage)).toBeNull()
  })
})

describe('sanitizeSession drops references to elements that no longer exist', () => {
  it('keeps a valid session intact', () => {
    const raw = session({
      updates: { client: { label: 'Renamed' } },
      deletions: ['e-1'],
    })
    expect(sanitizeSession(raw, definition)).toEqual(raw)
  })

  it('drops updates, deletions, positions and state values for unknown ids', () => {
    const raw = session({
      updates: { ghost: { label: '?' }, client: { label: 'Renamed' } },
      deletions: ['ghost', 'client'],
      noteUpdates: { ghost: { text: '?' } },
    }, { manualPositions: { ghost: { x: 1, y: 1 }, client: { x: 10, y: 20 } }, stateValues: { ghost: 1, users: 42 } })
    expect(sanitizeSession(raw, definition)).toEqual(session({
      updates: { client: { label: 'Renamed' } },
      deletions: ['client'],
    }, { manualPositions: { client: { x: 10, y: 20 } }, stateValues: { users: 42 } }))
  })

  it('drops added edges whose endpoints vanished and clears unknown parents', () => {
    const raw = session({
      addedComponents: [
        { id: 'c-1', type: 'service', label: 'Service', manual: true, parentId: 'ghost-box' },
        { id: 'c-2', type: 'service', label: 'Kept', manual: true },
      ],
      addedEdges: [
        { id: 'e-x', source: 'c-2', target: 'ghost', kind: 'sync', domain: 'traffic', manual: true },
        { id: 'e-y', source: 'c-2', target: 'client', kind: 'sync', domain: 'traffic', manual: true },
      ],
    })
    const clean = sanitizeSession(raw, definition)
    expect(clean.overlay.addedComponents[0].parentId).toBeUndefined()
    expect(clean.overlay.addedEdges).toHaveLength(1)
    expect(clean.overlay.addedEdges[0].id).toBe('e-y')
  })

  it('drops state values that no state variable defines', () => {
    const raw = session({}, { stateValues: { users: 7 } })
    expect(sanitizeSession(raw, definition).stateValues).toEqual({ users: 7 })
  })
})

describe('checkpoints (ticket #25)', () => {
  it('saves, has and loads a checkpoint beside the working session', () => {
    const storage = fakeStorage()
    saveSession('url-shortener', session(), storage)
    saveCheckpoint('url-shortener', session({}, { stateValues: { users: 1 } }), storage)
    // The working session is untouched by the checkpoint write.
    expect(loadSession('url-shortener', storage)?.stateValues).toEqual({ users: 42 })
    expect(hasCheckpoint('url-shortener', storage)).toBe(true)
    expect(loadCheckpoint('url-shortener', storage)?.stateValues).toEqual({ users: 1 })
  })

  it('reports no checkpoint before the first save and after clearing', () => {
    const storage = fakeStorage()
    expect(hasCheckpoint('url-shortener', storage)).toBe(false)
    expect(loadCheckpoint('url-shortener', storage)).toBeNull()
    saveCheckpoint('url-shortener', session(), storage)
    clearCheckpoint('url-shortener', storage)
    expect(hasCheckpoint('url-shortener', storage)).toBe(false)
    expect(loadCheckpoint('url-shortener', storage)).toBeNull()
  })

  it('discards corrupt or foreign-version checkpoints', () => {
    const storage = fakeStorage()
    storage.setItem(storageKey('url-shortener') + ':checkpoint', 'not json')
    expect(loadCheckpoint('url-shortener', storage)).toBeNull()
    storage.setItem(storageKey('url-shortener') + ':checkpoint', JSON.stringify({ ...session(), version: 99 }))
    expect(loadCheckpoint('url-shortener', storage)).toBeNull()
  })
})
