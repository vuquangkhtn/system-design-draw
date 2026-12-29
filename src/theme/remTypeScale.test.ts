import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Rem type scale (ticket #11): UI text uses the rem-based scale defined in
 * the theme (text-9/10/11/13 + Tailwind's rem defaults) — no hard-coded
 * pixel font sizes anywhere, so browser text-size settings and zoom work.
 */

const THIS_FILE = fileURLToPath(import.meta.url)
const SRC_ROOT = dirname(dirname(THIS_FILE))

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

const PX_FONT_SIZE = /text-\[\d+px\]|fontSize:\s*['"`]?\d+(?:px)?\b|font-size:\s*\d+px/g

describe('rem type scale', () => {
  it('has no hard-coded pixel font sizes', () => {
    const violations: string[] = []
    for (const file of walk(SRC_ROOT)) {
      if (file === THIS_FILE) continue
      const source = readFileSync(file, 'utf8')
      for (const match of source.matchAll(PX_FONT_SIZE)) {
        violations.push(`${file.replace(SRC_ROOT + '/', '')}: "${match[0]}"`)
      }
    }
    expect(violations).toEqual([])
  })
})
