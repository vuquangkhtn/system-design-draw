// Theme state (ticket #7). The visible toggle ships with the light theme
// (#17); until then this module carries the machinery: initial theme follows
// prefers-color-scheme, a manual override persists to localStorage, and the
// resolved theme lands on <html data-theme="…"> before the first paint.

export type Theme = 'dark' | 'light'

export const THEME_STORAGE_KEY = 'system-design-flow:theme'

const isTheme = (value: string | null): value is Theme => value === 'dark' || value === 'light'

/** Read the persisted manual override; anything else counts as "no override". */
export function readStoredTheme(): Theme | null {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    return isTheme(stored) ? stored : null
  } catch {
    return null
  }
}

/** Persist the manual override (null clears it, falling back to the system). */
export function storeTheme(theme: Theme | null): void {
  try {
    if (theme === null) localStorage.removeItem(THEME_STORAGE_KEY)
    else localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Private mode / quota: the override is best-effort, never fatal.
  }
}

/** The stored override wins; otherwise the system preference decides. */
export function resolveTheme(prefersDark: boolean, stored?: Theme | null): Theme {
  if (stored) return stored
  return prefersDark ? 'dark' : 'light'
}

/** The browser-UI colour per theme (ticket #17): the meta tag from the
 *  installable-app ticket (#23) follows the active theme. */
export const THEME_COLORS: Record<Theme, string> = { dark: '#09090b', light: '#fafafa' }

/** Reflect the resolved theme onto the document: the CSS reacts via
 *  [data-theme] and the browser UI colour follows the meta tag. */
export function applyTheme(theme: Theme, doc: Document = document): void {
  doc.documentElement.dataset.theme = theme
  let meta = doc.querySelector('meta[name="theme-color"]')
  if (!meta) {
    meta = doc.createElement('meta')
    meta.setAttribute('name', 'theme-color')
    doc.head.appendChild(meta)
  }
  meta.setAttribute('content', THEME_COLORS[theme])
}

/**
 * Apply the initial theme synchronously — called before the React root
 * renders so the first paint already carries the right theme (no flash).
 * Without matchMedia (some test/embedded environments) the app's own dark
 * default wins.
 */
export function initTheme(): Theme {
  const stored = readStoredTheme()
  const prefersDark =
    typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)').matches : true
  const theme = resolveTheme(prefersDark, stored)
  applyTheme(theme)
  return theme
}
