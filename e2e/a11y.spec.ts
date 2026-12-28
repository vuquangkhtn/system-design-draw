import { expect, test } from '@playwright/test'
import { recordOrAssert, scanForViolations, VIEW_NAMES, type ViewName } from './helpers/a11y'

// The baseline runs on the chromium desktop project: the rules are engine-
// independent, and a single baseline keeps WebKit runs from tripping on
// engine-specific DOM quirks. Extend per-project later if a need appears.
test.beforeEach(async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'a11y baseline runs on the chromium desktop project only')
})

const views: { name: ViewName; setup: (page: import('@playwright/test').Page) => Promise<void> }[] = [
  { name: 'initial', setup: async () => {} },
  {
    name: 'component-selected',
    setup: async (page) => {
      await page.locator('.react-flow__node', { hasText: 'Client' }).first().click()
      await expect(page.getByText('Properties', { exact: true })).toBeVisible()
    },
  },
  {
    name: 'note-editor',
    setup: async (page) => {
      await page.getByRole('button', { name: /add note/i }).click()
      await expect(page.getByPlaceholder(/explain why the architecture changes/i)).toBeVisible()
    },
  },
]

for (const name of VIEW_NAMES) {
  const view = views.find((v) => v.name === name)!
  test(`axe-core: ${name} view has no new violations`, async ({ page }) => {
    await page.goto('/')
    await view.setup(page)
    const violations = await scanForViolations(page)
    recordOrAssert(view.name, violations)
  })
}
