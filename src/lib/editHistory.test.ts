import { describe, expect, it } from 'vitest'
import { EMPTY_OVERLAY } from '../types'
import {
  COALESCE_WINDOW_MS,
  HISTORY_DEPTH,
  createEditHistory,
  endCoalesce,
  redo,
  recordChange,
  undo,
  type EditHistory,
  type EditSnapshot,
} from './editHistory'

const snapshot = (marker = 'a'): EditSnapshot => ({
  overlay: { ...EMPTY_OVERLAY, definitionUpdates: { title: marker } },
  stateValues: {},
  manualPositions: {},
})

/** Record a change with a fresh snapshot each time (like the workspace). */
const change = (history: EditHistory, label: string, opts: { key?: string; at?: number } = {}) => {
  recordChange(history, snapshot(label), label, opts.key, opts.at ?? 0)
}

describe('recordChange / undo / redo', () => {
  it('undoes and redoes in order, moving the current state across', () => {
    const history = createEditHistory()
    change(history, 'add Load Balancer')
    change(history, 'edit Label')

    const first = undo(history, snapshot('current-2'))
    expect(first?.label).toBe('edit Label')
    expect(first?.snapshot.overlay.definitionUpdates.title).toBe('edit Label')

    const second = undo(history, snapshot('current-1'))
    expect(second?.label).toBe('add Load Balancer')

    expect(undo(history, snapshot('current-0'))).toBeNull()

    const redone = redo(history, snapshot('after-undo-2'))
    expect(redone?.label).toBe('add Load Balancer')
    // The redone entry carries the state as it was when the undo happened.
    expect(redone?.snapshot.overlay.definitionUpdates.title).toBe('current-1')
    const redoneAgain = redo(history, snapshot('after-undo-1'))
    expect(redoneAgain?.label).toBe('edit Label')
    expect(redoneAgain?.snapshot.overlay.definitionUpdates.title).toBe('current-2')
    expect(redo(history, snapshot('x'))).toBeNull()
  })

  it('clears the redo stack when a new change is recorded', () => {
    const history = createEditHistory()
    change(history, 'one')
    change(history, 'two')
    undo(history, snapshot('c'))
    change(history, 'three')
    expect(redo(history, snapshot('c'))).toBeNull()
    expect(undo(history, snapshot('c'))?.label).toBe('three')
  })
})

describe('coalescing', () => {
  it('merges changes with the same key inside the coalescing window', () => {
    const history = createEditHistory()
    change(history, 'edit Label', { key: 'edit:c1:label', at: 0 })
    change(history, 'edit Label', { key: 'edit:c1:label', at: 200 })
    change(history, 'edit Label', { key: 'edit:c1:label', at: 700 })
    // One typing session = one step.
    expect(undo(history, snapshot('c'))?.label).toBe('edit Label')
    expect(undo(history, snapshot('c'))).toBeNull()
  })

  it('starts a new step after the coalescing window', () => {
    const history = createEditHistory()
    change(history, 'edit Label', { key: 'edit:c1:label', at: 0 })
    change(history, 'edit Label', { key: 'edit:c1:label', at: COALESCE_WINDOW_MS + 1 })
    expect(undo(history, snapshot('c'))?.label).toBe('edit Label')
    expect(undo(history, snapshot('c'))?.label).toBe('edit Label')
  })

  it('keys differ per field and per element', () => {
    const history = createEditHistory()
    change(history, 'edit Label', { key: 'edit:c1:label', at: 0 })
    change(history, 'edit Sublabel', { key: 'edit:c1:sublabel', at: 100 })
    change(history, 'edit Label', { key: 'edit:c2:label', at: 200 })
    expect(undo(history, snapshot('c'))?.label).toBe('edit Label')
    expect(undo(history, snapshot('c'))?.label).toBe('edit Sublabel')
    expect(undo(history, snapshot('c'))?.label).toBe('edit Label')
  })

  it('unkeyed changes never coalesce', () => {
    const history = createEditHistory()
    change(history, 'add Service')
    change(history, 'add Service')
    expect(undo(history, snapshot('c'))?.label).toBe('add Service')
    expect(undo(history, snapshot('c'))?.label).toBe('add Service')
  })

  it('a blur ends the typing session even inside the window', () => {
    const history = createEditHistory()
    change(history, 'edit Label', { key: 'edit:c1:label', at: 0 })
    endCoalesce(history)
    change(history, 'edit Label', { key: 'edit:c1:label', at: 100 })
    expect(undo(history, snapshot('c'))?.label).toBe('edit Label')
    expect(undo(history, snapshot('c'))?.label).toBe('edit Label')
  })

  it('undo and redo end an in-flight coalescing group', () => {
    const history = createEditHistory()
    change(history, 'edit Label', { key: 'edit:c1:label', at: 0 })
    undo(history, snapshot('c'))
    change(history, 'edit Label', { key: 'edit:c1:label', at: 1 })
    // After undo the group must restart: this change is a new step.
    expect(undo(history, snapshot('c'))?.label).toBe('edit Label')
    expect(undo(history, snapshot('c'))).toBeNull()
  })
})

describe('depth', () => {
  it('keeps at most HISTORY_DEPTH steps', () => {
    const history = createEditHistory()
    for (let i = 0; i < HISTORY_DEPTH + 10; i++) {
      change(history, `change ${i}`)
    }
    // The oldest entries fell off the front.
    expect(history.past[0]?.label).toBe(`change ${10}`)
    let count = 0
    while (undo(history, snapshot('c'))) count++
    expect(count).toBe(HISTORY_DEPTH)
  })
})
