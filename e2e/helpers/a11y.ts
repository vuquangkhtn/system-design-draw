import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

type AxeResults = Awaited<ReturnType<AxeBuilder['analyze']>>

/** One axe violation: rule id, impact, and the matched element targets. */
export type AxeViolation = AxeResults['violations'][number]

/** Shape of a single committed baseline entry, keyed by axe rule id. */
export interface BaselineEntry {
  id: string
  impact: string
  nodes: string[]
}

export const VIEW_NAMES = ['initial', 'component-selected', 'note-editor'] as const
export type ViewName = (typeof VIEW_NAMES)[number]

interface Baseline {
  views: Record<ViewName, BaselineEntry[]>
}

/**
 * Accessibility baseline (ticket #6)
 * ==================================
 * axe-core scans the main views with the WCAG 2.0/2.1/2.2 A+AA rule tags and
 * compares results against `e2e/a11y-baseline.json` (committed). Only
 * violations *not* in the baseline fail the run — the baseline records known
 * debt, and accessibility tickets shrink it; #30 empties it.
 *
 * To regenerate after an intentional UI change:
 *
 *   cd e2e && A11Y_RECORD=1 pnpm exec playwright test a11y.spec.ts --project=chromium
 */

/** WCAG 2.0/2.1/2.2 level A and AA tags supported by the installed axe version. */
export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa']

const BASELINE_PATH = fileURLToPath(new URL('../a11y-baseline.json', import.meta.url))

// Read at runtime instead of a JSON import: import attributes for JSON vary
// across Node versions and transpilers; fs works everywhere.
const readBaseline = (): Baseline => JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as Baseline

export async function scanForViolations(page: Page, options?: { disableRules?: string[] }) {
  let builder = new AxeBuilder({ page }).withTags(AXE_TAGS)
  if (options?.disableRules) builder = builder.disableRules(options.disableRules)
  const results = await builder.analyze()
  return results.violations
}

/**
 * Assert that every violation is already in the committed baseline for the
 * view (matched by axe rule id — impact is recorded for reporting only).
 * Fails with a per-violation report naming the rule, its impact and the
 * affected element count.
 */
export function assertNoNewViolations(view: ViewName, violations: AxeViolation[]): void {
  const known = new Set(readBaseline().views[view].map((entry) => entry.id))
  const fresh = violations.filter((v) => !known.has(v.id))
  if (fresh.length === 0) return

  const report = fresh
    .map(
      (v) =>
        `  - [impact: ${v.impact ?? 'unknown'}] ${v.id} — ${v.help} (${v.nodes.length} element(s), e.g. ${v.nodes
          .slice(0, 3)
          .map((n) => String(n.target.join(' ')))
          .join(' | ')})`,
    )
    .join('\n')
  throw new Error(
    `New axe violations on the "${view}" view (not in e2e/a11y-baseline.json):\n${report}\n` +
      `Fix them, or if they are known accepted debt, re-record the baseline:\n` +
      `  cd e2e && A11Y_RECORD=1 pnpm exec playwright test a11y.spec.ts --project=chromium`,
  )
}

/** A11Y_RECORD=1: overwrite the baseline for `view` instead of asserting. */
export function recordOrAssert(view: ViewName, violations: AxeViolation[]): void {
  if (process.env.A11Y_RECORD === '1') {
    const entries: BaselineEntry[] = violations.map((v) => ({
      id: v.id,
      impact: v.impact ?? 'unknown',
      nodes: v.nodes.map((n) => String(n.target.join(' '))),
    }))
    const next: Baseline = { views: { ...readBaseline().views, [view]: entries } }
    writeFileSync(BASELINE_PATH, `${JSON.stringify(next, null, 2)}\n`)
    return
  }
  assertNoNewViolations(view, violations)
}
