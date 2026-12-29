import { expect, test, type Page } from '@playwright/test'

/**
 * Ticket #8 — Collapsible right panel
 *
 * The seam is the user-visible panel behaviour: the header collapse control
 * (in both the Scenario and Properties views), the floating "Open panel"
 * button on the canvas, selection-while-collapsed re-opening the panel, and
 * the desktop layout staying unchanged when both panels are open.
 */

test.beforeEach(async ({ page }) => {
  // The collapsible three-column behaviour (ticket #8) lives at desktop
  // widths; below 1280px the panels are drawers (ticket #9) with their own
  // spec (responsive.spec.ts).
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.waitForTimeout(600)
})

const rightPanel = (page: Page) => page.locator('aside').last()

test('collapsing the right panel hides it and moves focus to the floating button', async ({ page }) => {
  await expect(rightPanel(page)).toBeVisible()
  await page.getByRole('button', { name: 'Collapse right panel' }).click()
  await expect(rightPanel(page)).not.toBeVisible()
  const open = page.getByRole('button', { name: 'Open right panel' })
  await expect(open).toBeVisible()
  await expect(open).toBeFocused()
})

test('the floating button re-opens the panel and moves focus back into it', async ({ page }) => {
  await page.getByRole('button', { name: 'Collapse right panel' }).click()
  await page.getByRole('button', { name: 'Open right panel' }).click()
  await expect(rightPanel(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Collapse right panel' })).toBeFocused()
})

test('selecting a Component while collapsed re-opens the panel with Properties', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: 'Collapse right panel' }).click()
  await expect(rightPanel(page)).not.toBeVisible()
  const node = page.locator('.react-flow__node', { hasText: 'Client' }).first()
  await expect(node).toBeVisible()
  // The iPad project has hasTouch: true — exercise the touch path there;
  // desktop projects use the mouse path (same convention as smoke.spec.ts).
  if (testInfo.project.name === 'webkit-ipad') {
    await node.tap()
  } else {
    await node.click()
  }
  await expect(rightPanel(page)).toBeVisible()
  await expect(page.getByText('Properties', { exact: true })).toBeVisible()
  // The collapse control must also exist in the Properties view.
  await page.getByRole('button', { name: 'Collapse right panel' }).click()
  await expect(rightPanel(page)).not.toBeVisible()
  await expect(page.getByRole('button', { name: 'Open right panel' })).toBeVisible()
})

test('Close still clears the selection and returns to the scenario view', async ({ page }) => {
  const node = page.locator('.react-flow__node', { hasText: 'Client' }).first()
  await expect(node).toBeVisible()
  await node.click()
  await expect(page.getByText('Properties', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /close/i }).click()
  await expect(page.getByRole('heading', { name: 'URL Shortener' })).toBeVisible()
})

test('with both panels collapsed the canvas spans the full width', async ({ page }) => {
  const viewportWidth = page.viewportSize()?.width
  if (!viewportWidth) throw new Error('viewport width unknown')
  await page.getByTitle('Collapse panel', { exact: true }).click() // left panel
  await page.getByRole('button', { name: 'Collapse right panel' }).click()
  const main = page.locator('main')
  await expect(main).toBeVisible()
  await expect.poll(async () => (await main.boundingBox())?.width, { timeout: 2000 }).toBe(viewportWidth)
})

test('desktop layout at 1440px is unchanged with both panels open', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const left = await page.locator('aside').first().boundingBox()
  const main = await page.locator('main').boundingBox()
  const right = await rightPanel(page).boundingBox()
  expect(left?.width).toBe(320)
  expect(main?.x).toBe(320)
  expect(main?.width).toBe(800)
  expect(right?.x).toBe(1120)
  expect(right?.width).toBe(320)
})
