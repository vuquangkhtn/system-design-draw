// The shortcut registry (ticket #21): every keyboard shortcut in the app is
// registered here, and one handler drives them all. The registry is the
// single source of truth — the help overlay (#26) renders from it, later
// tickets register into it, and nothing outside it may intercept keys.

export type ShortcutScope = 'global' | 'canvas'

export interface ShortcutDef<TContext> {
  /** Stable id ("view.fit") — the registry key, used by tests and the help overlay. */
  id: string
  /** Display keys, e.g. "⇧1", "Mod+Z" — rendered per platform by keysFor(). */
  keys: string
  /** global: anywhere outside a text field; canvas: only while keyboard
   *  focus is inside the canvas (WCAG 2.1.4 "active only on focus"). */
  scope: ShortcutScope
  /** Human label for tooltips and the help overlay. */
  label: string
  run: (context: TContext) => void
}

/** Which keyboard event a definition matches. */
export function matchesKeys(event: KeyboardEvent, keys: string): boolean {
  const parts = keys.split('+').map((part) => part.trim())
  const key = parts[parts.length - 1]
  const wantCtrl = parts.includes('Mod') ? event.metaKey || event.ctrlKey : !(event.metaKey || event.ctrlKey)
  const wantShift = parts.includes('Shift') ? event.shiftKey : !event.shiftKey
  const wantAlt = parts.includes('Alt') ? event.altKey : !event.altKey
  if (!wantCtrl || !wantShift || !wantAlt) return false
  if (event.key.toLowerCase() === key.toLowerCase() || event.code === key) return true
  // Digits are layout-dependent as key glyphs (Shift+1 is "!" on US layouts
  // but "1" elsewhere) — match their physical code as well.
  return /^[0-9]$/.test(key) && event.code === `Digit${key}`
}

/**
 * The single keydown dispatch: text fields keep their native behaviour
 * (typing, browser undo) and are never intercepted; canvas-scoped shortcuts
 * only fire while focus is inside the canvas. Returns the matched id, if any.
 */
export function dispatchShortcut<TContext>(
  registry: ShortcutDef<TContext>[],
  context: TContext,
  event: KeyboardEvent,
): string | null {
  const target = event.target as HTMLElement | null
  const inText =
    !!target &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
  if (inText) return null
  const inCanvas = !!target?.closest('.react-flow')
  for (const def of registry) {
    if (def.scope === 'canvas' && !inCanvas) continue
    if (!matchesKeys(event, def.keys)) continue
    event.preventDefault()
    def.run(context)
    return def.id
  }
  return null
}

/** Display rendering per platform: "Mod+Shift+Z" → "⌘⇧Z" on Apple, else "Ctrl+Shift+Z". */
export function keysForDisplay(keys: string, platform: 'apple' | 'other'): string {
  const isApple = platform === 'apple'
  const tokens = keys.split('+').map((part) => {
    const token = part.trim()
    if (token === 'Mod') return isApple ? '⌘' : 'Ctrl'
    if (token === 'Shift') return isApple ? '⇧' : 'Shift'
    if (token === 'Alt') return isApple ? '⌥' : 'Alt'
    return token
  })
  return tokens.join(isApple ? '' : '+')
}
