import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { applyTheme, storeTheme, type Theme } from './theme'

/**
 * The floating theme toggle (ticket #17): instant switch, persisted per
 * device, rendered on the canvas so it is reachable even with both panels
 * collapsed. The accessible name names the action (what pressing does), and
 * the icon mirrors the theme you would switch to.
 */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
  )
  const next: Theme = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      onClick={() => {
        storeTheme(next)
        applyTheme(next)
        setTheme(next)
      }}
      title={`Switch to the ${next} theme`}
      aria-label={`Switch to the ${next} theme`}
      className="tap-target hit-44 flex h-7 w-7 items-center justify-center rounded-md border border-line-strong bg-surface text-ink-muted shadow-lg transition-colors hover:border-line-focus hover:text-ink"
    >
      {next === 'light' ? <Sun size={13} aria-hidden /> : <Moon size={13} aria-hidden />}
    </button>
  )
}
