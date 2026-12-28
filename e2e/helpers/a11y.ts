import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

type AxeResults = Awaited<ReturnType<AxeBuilder['analyze']>>

/** One axe violation: rule id, impact, and the matched element targets. */
export type AxeViolation = AxeResults['violations'][number]

/** Shape of a single committed baseline entry: rule id + every known element target. */
export interface BaselineEntry {
  id: string
  impact: string
  nodes: string[]
}

/** How to put the page into each scanned view. */
export const VIEW_SETUPS = {
  initial: async () => {},
  'component-selected': async (page: Page) => {
    await page.locator('.react-flow__node', { hasText: 'Client' }).first().click()
    await expect(page.getByText('Properties', { exact: true })).toBeVisible()
  },
  'note-editor': async (page: Page) => {
    await page.getByRole('button', { name: /add note/i }).click()
    await expect(page.getByPlaceholder(/explain why the architecture changes/i)).toBeVisible()
  },
}

export type ViewName = keyof typeof VIEW_SETUPS
export const VIEW_NAMES = Object.keys(VIEW_SETUPS) as ViewName[]

interface Baseline {
  views: Record<ViewName, BaselineEntry[]>
}

/**
 * Accessibility baseline (ticket #6)
 * ==================================
 * axe-core scans the main views with the WCAG 2.0/2.1/2.2 A+AA rule tags and
 * compares results against `e2e/a11y-baseline.json` (committed). A violation
 * is *known* only when both its rule id and every element target appear in
 * the baseline — so a new element failing a known rule still fails the run.
 * The baseline records known debt; accessibility tickets shrink it, #30
 * empties it.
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

export async function scanForViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations
}

/**
 * Assert that every violation is already in the committed baseline for the
 * view: matched by rule id AND element targets (impact is recorded for
 * reporting only). Fails with a per-violation report naming the rule, its
 * impact and the offending elements.
 */
export function assertNoNewViolations(view: ViewName, violations: AxeViolation[]): void {
  const entries = readBaseline().views[view]
  const knownIds = new Set(entries.map((entry) => entry.id))
  const knownTargetsById = new Map(entries.map((entry) => [entry.id, new Set(entry.nodes)]))

  const newRules = violations.filter((v) => !knownIds.has(v.id))
  const newElements = violations
    .filter((v) => knownIds.has(v.id))
    .flatMap((v) => {
      const knownTargets = knownTargetsById.get(v.id) ?? new Set()
      return v.nodes
        .map((n) => String(n.target.join(' ')))
        .filter((target) => !knownTargets.has(target))
        .map((target) => `[impact: ${v.impact ?? 'unknown'}] ${v.id} — ${v.help} — new element: ${target}`)
    })

  if (newRules.length === 0 && newElements.length === 0) return

  const report = [
    ...newRules.map(
      (v) =>
        `  - [impact: ${v.impact ?? 'unknown'}] ${v.id} — ${v.help} (${v.nodes.length} element(s), e.g. ${v.nodes
          .slice(0, 3)
          .map((n) => String(n.target.join(' ')))
          .join(' | ')})`,
    ),
    ...newElements.map((line) => `  - ${line}`),
  ].join('\n')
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
