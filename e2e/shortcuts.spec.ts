import { expect, test, type Page } from '@playwright/test'
import { ensureLeftPanelOpen, ensureRightPanelOpen } from './helpers/panel'

/**
 * Ticket #21 — view & panel shortcuts, driven from one registry.
 * ⇧1 fits the view and ⇧2 zooms to the selection, but only while keyboard
 * focus is inside the canvas (WCAG 2.1.4); Alt+1 / Alt+2 toggle the panels
 * from anywhere outside a text field. Every shortcut has an equivalent
 * toolbar/panel button.
 */

const viewportTransform = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.querySelector('.react-flow__viewport')!).transform)

// The initial fitView animation runs on rAF, which CI runners throttle —
// wait until the transform stops changing before comparing snapshots.
const settledTransform = async (page: Page): Promise<string> => {
  let previous = await viewportTransform(page)
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(200)
    const current = await viewportTransform(page)
    if (current === previous) return current
    previous = current
  }
  return previous
}

const focusCanvas = async (page: Page) => {
  // A node holds keyboard focus stably (the pane does not), which is exactly
  // the "focus inside the canvas" state the ⇧-shortcuts require.
  await page.locator('.react-flow__node').first().focus()
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.closest('.react-flow') !== null))
    .toBe(true)
}

/** Zoom out so "fit" has real work to do. Zooming out (never in) keeps the
 *  test valid on narrow viewports, where the initial fit already clamps at
 *  maxZoom and a clamped fit is a fixed point — the app is correct there. */
const zoomOutABit = async (page: Page) => {
  const zoomOut = page.getByRole('button', { name: 'Zoom Out' })
  // The control disables itself at minZoom — click only while it is enabled,
  // otherwise the run hangs waiting for a disabled button.
  for (let i = 0; i < 3 && (await zoomOut.isEnabled()); i++) {
    await zoomOut.click()
    await page.waitForTimeout(80)
  }
  await page.waitForTimeout(300)
}

test.describe('view shortcuts (⇧1 / ⇧2, canvas-scoped)', () => {
  test('⇧1 fits the view reliably', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(600)
    await zoomOutABit(page)
    const zoomedIn = await viewportTransform(page)
    await focusCanvas(page)
    await page.keyboard.press('Shift+1')
    await page.waitForTimeout(500)
    expect(await viewportTransform(page)).not.toBe(zoomedIn)
  })

  test('the Fit view button does the same', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(600)
    await zoomOutABit(page)
    const before = await viewportTransform(page)
    await page.getByRole('button', { name: 'Fit view', exact: true }).click()
    await page.waitForTimeout(500)
    expect(await viewportTransform(page)).not.toBe(before)
  })

  test('⇧2 zooms to the selection', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(600)
    const overview = await viewportTransform(page)
    await page.locator('.react-flow__node', { hasText: 'Client' }).first().click()
    await page.waitForTimeout(300)
    await focusCanvas(page)
    await page.keyboard.press('Shift+2')
    await page.waitForTimeout(500)
    expect(await viewportTransform(page)).not.toBe(overview)
  })

  test('⇧1 does nothing while focus is outside the canvas', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(600)
    await ensureLeftPanelOpen(page)
    const before = await settledTransform(page)
    await page.getByRole('button', { name: /Add Cache/i }).focus()
    await page.keyboard.press('Shift+1')
    await page.waitForTimeout(400)
    expect(await viewportTransform(page)).toBe(before)
  })
})

test.describe('panel toggles (Alt+1 / Alt+2, global)', () => {
  test('Alt+1 and Alt+2 toggle the panels from the canvas', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(600)
    await ensureLeftPanelOpen(page)
    await focusCanvas(page)
    await page.keyboard.press('Alt+1')
    await expect(page.getByRole('button', { name: 'Expand panel' })).toBeVisible()
    await page.keyboard.press('Alt+1')
    await expect(page.getByRole('button', { name: 'Collapse panel' })).toBeVisible()
  })

  test('Alt+2 toggles the right panel', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(600)
    await ensureRightPanelOpen(page)
    await focusCanvas(page)
    await page.keyboard.press('Alt+2')
    await expect(page.getByRole('button', { name: 'Open right panel' })).toBeVisible()
    await page.keyboard.press('Alt+2')
    await expect(page.getByRole('button', { name: 'Collapse right panel' })).toBeVisible()
  })

  test('panel toggles never fire inside a text field', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(600)
    await ensureRightPanelOpen(page)
    // Type into the description editor: a real text field.
    await page.getByRole('button', { name: 'Edit description' }).click()
    const editor = page.locator('textarea').first()
    await expect(editor).toBeVisible()
    await editor.focus()
    await page.keyboard.press('Alt+2')
    await expect(editor).toBeVisible()
  })
})
