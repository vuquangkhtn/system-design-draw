import { test } from '@playwright/test'
import { recordOrAssert, scanForViolations, VIEW_NAMES, VIEW_SETUPS } from './helpers/a11y'

// The baseline runs on the chromium desktop project: the rules are engine-
// independent, and a single baseline keeps WebKit runs from tripping on
// engine-specific DOM quirks. Extend per-project later if a need appears.
test.skip(({ browserName }) => browserName !== 'chromium', 'a11y baseline runs on the chromium desktop project only')

for (const name of VIEW_NAMES) {
  const setup = VIEW_SETUPS[name]
  test(`axe-core: ${name} view has no new violations`, async ({ page }) => {
    await page.goto('/')
    await setup(page)
    const violations = await scanForViolations(page)
    recordOrAssert(name, violations)
  })
}
