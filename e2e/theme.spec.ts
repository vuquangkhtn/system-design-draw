import { expect, test, type Page } from '@playwright/test'
import { scanForViolations, VIEW_SETUPS, VIEW_NAMES } from './helpers/a11y'
import { ensureLeftPanelOpen } from './helpers/panel'

/**
 * Ticket #17 — light theme and the floating toggle: switching is instant,
 * persisted per device, the first visit follows the system preference, the
 * browser-UI colour follows along, and switching never disturbs the working
 * session.
 */

const dataTheme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme)
const themeColor = (page: Page) =>
  page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.getAttribute('content'))

const toggle = (page: Page) => page.getByRole('button', { name: /^Switch to the (light|dark) theme$/ })

test.describe('theme toggle', () => {
  test('switches instantly and persists across reload', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(400)
    const initial = (await dataTheme(page)) === 'light' ? 'dark' : 'light'
    await toggle(page).click()
    expect(await dataTheme(page)).toBe(initial)
    await page.reload()
    await page.waitForTimeout(400)
    // The choice survives a reload.
    expect(await dataTheme(page)).toBe(initial)
    // And back again.
    await toggle(page).click()
    expect(await dataTheme(page)).not.toBe(initial)
  })

  test('the browser-UI colour follows the theme', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(400)
    const dark = (await dataTheme(page)) === 'dark'
    expect(await themeColor(page)).toBe(dark ? '#09090b' : '#fafafa')
    await toggle(page).click()
    expect(await themeColor(page)).toBe(dark ? '#fafafa' : '#09090b')
  })

  test('the first visit follows the system preference', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'light' })
    const page = await context.newPage()
    await page.goto('/')
    await page.waitForTimeout(300)
    expect(await dataTheme(page)).toBe('light')
    await context.close()

    const darkContext = await browser.newContext({ colorScheme: 'dark' })
    const darkPage = await darkContext.newPage()
    await darkPage.goto('/')
    await darkPage.waitForTimeout(300)
    expect(await dataTheme(darkPage)).toBe('dark')
    await darkContext.close()
  })

  test('switching does not disturb the working session, selection or undo', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(600)
    // Make a change and select the new Component (opens Properties).
    await ensureLeftPanelOpen(page)
    await page.getByRole('button', { name: 'Add Client', exact: true }).click()
    await page.waitForTimeout(300)
    await expect(page.locator('.react-flow__node.selected')).toHaveCount(1)
    const nodesBefore = await page.locator('.react-flow__node').count()

    await toggle(page).click()
    expect(await page.locator('.react-flow__node').count()).toBe(nodesBefore)
    expect(await page.locator('.react-flow__node.selected')).toHaveCount(1)
    // The undo history survives: the add is still undoable.
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(300)
    expect(await page.locator('.react-flow__node').count()).toBe(nodesBefore - 1)
  })

  test('the toggle is reachable with both panels collapsed', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(600)
    await ensureLeftPanelOpen(page)
    await page.getByRole('button', { name: 'Collapse panel', exact: true }).click()
    // Drawer mode starts with the right drawer closed — open it to collapse it.
    if (await page.getByRole('button', { name: 'Open right panel' }).isVisible()) {
      await page.getByRole('button', { name: 'Open right panel' }).click()
    }
    await page.getByRole('button', { name: 'Collapse right panel' }).click()
    await expect(toggle(page)).toBeVisible()
    await toggle(page).click()
    expect(await dataTheme(page)).toMatch(/light|dark/)
  })
})

// axe runs chromium-only (see a11y.spec): both themes must be clean — the
// light palette's 700-level accents carry the 4.5:1 text duty. The theme is
// pinned via the persisted override (theme.ts storage key) so the test does
// not depend on the headless browser's own preference.
test.describe('contrast in both themes', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'axe runs on chromium only')

  test('every scanned view is clean in both themes', async ({ page }) => {
    for (const theme of ['dark', 'light'] as const) {
      await page.addInitScript((t) => window.localStorage.setItem('system-design-flow:theme', t ?? theme), theme)
      await page.goto('/')
      await page.waitForTimeout(600)
      expect(await dataTheme(page)).toBe(theme)
      for (const view of VIEW_NAMES) {
        await page.goto('/')
        await page.waitForTimeout(600)
        await VIEW_SETUPS[view](page)
        const violations = await scanForViolations(page)
        expect(violations, `${theme} / ${view}: zero axe violations`).toEqual([])
      }
    }
  })
})
