import { describe, expect, it, vi } from 'vitest'
import { dispatchShortcut, keysForDisplay, matchesKeys, type ShortcutDef } from './shortcuts'

const keyEvent = (init: Partial<KeyboardEvent> & { key: string }): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', {
    key: init.key,
    bubbles: true,
    cancelable: true,
    metaKey: init.metaKey ?? false,
    ctrlKey: init.ctrlKey ?? false,
    shiftKey: init.shiftKey ?? false,
    altKey: init.altKey ?? false,
  })
  Object.defineProperty(event, 'target', { value: init.target ?? document.body })
  return event
}

type Ctx = { fit: () => void; zoom: () => void; toggleLeft: () => void }

const registry: ShortcutDef<Ctx>[] = [
  { id: 'view.fit', keys: 'Shift+!', scope: 'canvas', label: 'Fit view', run: (c) => c.fit() },
  { id: 'view.zoom-selection', keys: 'Shift+@', scope: 'canvas', label: 'Zoom to selection', run: (c) => c.zoom() },
  { id: 'panel.left', keys: 'Alt+1', scope: 'global', label: 'Toggle left panel', run: (c) => c.toggleLeft() },
]

describe('matchesKeys', () => {
  it('matches Shift+1 by shifted key glyph or code', () => {
    expect(matchesKeys(keyEvent({ key: '!', shiftKey: true }), 'Shift+!')).toBe(true)
    expect(matchesKeys(keyEvent({ key: '1', shiftKey: true }), 'Shift+!')).toBe(false)
  })

  it('requires the exact modifiers', () => {
    expect(matchesKeys(keyEvent({ key: '1', altKey: true }), 'Alt+1')).toBe(true)
    expect(matchesKeys(keyEvent({ key: '1' }), 'Alt+1')).toBe(false)
    expect(matchesKeys(keyEvent({ key: '1', altKey: true, shiftKey: true }), 'Alt+1')).toBe(false)
  })

  it('treats Mod as Meta or Ctrl', () => {
    expect(matchesKeys(keyEvent({ key: 'z', metaKey: true }), 'Mod+Z')).toBe(true)
    expect(matchesKeys(keyEvent({ key: 'z', ctrlKey: true }), 'Mod+Z')).toBe(true)
    expect(matchesKeys(keyEvent({ key: 'z' }), 'Mod+Z')).toBe(false)
  })
})

describe('dispatchShortcut', () => {
  const ctx: Ctx = { fit: vi.fn(), zoom: vi.fn(), toggleLeft: vi.fn() }

  it('runs canvas-scoped shortcuts only when focus is inside the canvas', () => {
    const inCanvas = keyEvent({ key: '!', shiftKey: true, target: (() => {
      const el = document.createElement('div')
      el.className = 'react-flow'
      return el
    })() })
    expect(dispatchShortcut(registry, ctx, inCanvas)).toBe('view.fit')
    expect(ctx.fit).toHaveBeenCalledTimes(1)

    const outside = keyEvent({ key: '!', shiftKey: true })
    expect(dispatchShortcut(registry, ctx, outside)).toBeNull()
    expect(ctx.fit).toHaveBeenCalledTimes(1)
  })

  it('never intercepts text fields', () => {
    const input = document.createElement('input')
    const event = keyEvent({ key: '1', altKey: true, target: input })
    expect(dispatchShortcut(registry, ctx, event)).toBeNull()
    expect(ctx.toggleLeft).not.toHaveBeenCalled()
  })

  it('runs global shortcuts anywhere outside a text field', () => {
    const event = keyEvent({ key: '1', altKey: true })
    expect(dispatchShortcut(registry, ctx, event)).toBe('panel.left')
    expect(ctx.toggleLeft).toHaveBeenCalledTimes(1)
    expect(event.defaultPrevented).toBe(true)
  })
})

describe('keysForDisplay', () => {
  it('renders per platform', () => {
    expect(keysForDisplay('Mod+Shift+Z', 'apple')).toBe('⌘⇧Z')
    expect(keysForDisplay('Mod+Shift+Z', 'other')).toBe('Ctrl+Shift+Z')
    expect(keysForDisplay('Shift+!', 'apple')).toBe('⇧!')
    expect(keysForDisplay('Alt+1', 'other')).toBe('Alt+1')
  })
})
