/// <reference types="node" />
// This test scans the repository from the Node side of vitest (jsdom serves
// the rest of the suite), hence the node types reference above.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Repository colour check (ticket #7)
 * ===================================
 * Every colour in the app must come from the semantic token layer in
 * `src/index.css` (the `@theme` block + `:root` variable definitions — the
 * only file allowed to hold raw palette values). This test fails when a raw
 * colour — a hex literal, an rgb()/rgba() call, or a Tailwind palette
 * utility — appears anywhere else under src/, so new markup cannot quietly
 * reintroduce hard-coded colours.
 */

const THIS_FILE = fileURLToPath(import.meta.url)
const SRC_ROOT = dirname(dirname(THIS_FILE))

// The token layer: raw palette values live here and nowhere else.
const TOKEN_FILES = new Set([join(SRC_ROOT, 'index.css'), THIS_FILE])
// theme.ts mirrors the --canvas token values for the browser-UI colour meta
// (ticket #17) — the one sanctioned bridge from the token layer to the
// document head; applyTheme's tests keep both in sync.
const ALLOWED_FILES = new Set([join(SRC_ROOT, 'theme', 'theme.ts')])

const PALETTE_HUES =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'
// Prefixed palette utilities with a hue (optionally a shade and an opacity
// modifier) plus the bare black/white forms — e.g. `<prefix>-<hue>-<shade>`.
const PALETTE_UTILITY = new RegExp(
  `(?:bg|text|border|ring|ring-offset|fill|stroke|from|to|via|accent|caret|shadow|outline|divide|decoration|placeholder|inset)-` +
    `(?:${PALETTE_HUES}|black|white)(?:-\\d{2,3})?(?:\\/\\d{1,3})?\\b`,
  'g',
)
const HEX_COLOR = /#[0-9a-fA-F]{3,8}\b/g
const RGB_FUNCTION = /\brgba?\(/g

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      yield* walk(full)
    } else if (/\.(ts|tsx|css)$/.test(entry)) {
      yield full
    }
  }
}

function findRawColors(source: string): string[] {
  const hits: string[] = []
  const addMatches = (label: string, re: RegExp) => {
    for (const match of source.matchAll(re)) hits.push(`${label} "${match[0]}"`)
  }
  addMatches('hex', HEX_COLOR)
  addMatches('rgb()', RGB_FUNCTION)
  addMatches('palette utility', PALETTE_UTILITY)
  return hits
}

describe('no raw colours outside the token layer', () => {
  it('src/ uses only token-based colours', () => {
    const violations: string[] = []
    for (const file of walk(SRC_ROOT)) {
      if (TOKEN_FILES.has(file) || ALLOWED_FILES.has(file)) continue
      const hits = findRawColors(readFileSync(file, 'utf8'))
      if (hits.length > 0) {
        violations.push(`${file.replace(SRC_ROOT + '/', '')}: ${[...new Set(hits)].join(', ')}`)
      }
    }
    expect(violations).toEqual([])
  })
})
