import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  THEME_COLORS,
  THEME_STORAGE_KEY,
  applyTheme,
  initTheme,
  readStoredTheme,
  resolveTheme,
  storeTheme,
} from './theme'

describe('resolveTheme', () => {
  it('prefers a stored theme over the system preference', () => {
    expect(resolveTheme(true, 'light')).toBe('light')
    expect(resolveTheme(false, 'dark')).toBe('dark')
  })

  it('follows prefers-color-scheme when nothing is stored', () => {
    expect(resolveTheme(true, null)).toBe('dark')
    expect(resolveTheme(false, null)).toBe('light')
  })
})

describe('stored theme (localStorage)', () => {
  afterEach(() => localStorage.clear())

  it('round-trips a stored theme', () => {
    expect(readStoredTheme()).toBeNull()
    storeTheme('light')
    expect(readStoredTheme()).toBe('light')
    storeTheme('dark')
    expect(readStoredTheme()).toBe('dark')
    localStorage.removeItem(THEME_STORAGE_KEY)
    expect(readStoredTheme()).toBeNull()
  })

  it('ignores values that are not a theme', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'sepia')
    expect(readStoredTheme()).toBeNull()
  })
})

describe('applyTheme', () => {
  afterEach(() => document.querySelector('meta[name="theme-color"]')?.remove())

  it('sets the theme attribute on the document element', () => {
    applyTheme('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    applyTheme('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  // The browser-UI colour follows the active theme (ticket #17); the tag
  // itself ships with the installable-app ticket (#23).
  it('keeps the theme-color meta in sync, creating it if missing', () => {
    applyTheme('dark')
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(THEME_COLORS.dark)
    applyTheme('light')
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(THEME_COLORS.light)
    document.querySelector('meta[name="theme-color"]')?.remove()
    applyTheme('dark')
    expect(document.querySelector('meta[name="theme-color"]')).not.toBeNull()
  })
})

describe('initTheme', () => {
  afterEach(() => {
    localStorage.clear()
    vi.unstubAllGlobals()
    document.documentElement.removeAttribute('data-theme')
  })

  it('applies the stored override before first paint', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    expect(initTheme()).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('follows prefers-color-scheme when no override is stored', () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }))
    expect(initTheme()).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    expect(initTheme()).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('falls back to dark when matchMedia is unavailable', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(initTheme()).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})
