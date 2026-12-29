import { expect, test, type Page } from '@playwright/test'
import { ensureLeftPanelOpen, ensureRightPanelOpen } from './helpers/panel'

/**
 * Ticket #19 — undo/redo for every user change: toolbar buttons, Mod-key
 * shortcuts, live-region announcements, and typing coalescing.
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForTimeout(600)
})

const nodeCount = (page: Page) => page.locator('.react-flow__node').count()

test('toolbar buttons undo and redo a palette add, with naming tooltips', async ({ page }) => {
  await ensureLeftPanelOpen(page)
  await expect(page.getByRole('button', { name: 'Nothing to undo' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Nothing to redo' })).toBeVisible()
  const undoButton = page.getByRole('button', { name: /^Undo/ })
  const redoButton = page.getByRole('button', { name: /^Redo/ })

  await page.getByRole('button', { name: 'Add Load Balancer' }).click()
  const after = await nodeCount(page)
  await expect(undoButton).toBeEnabled()
  await expect(undoButton).toHaveAccessibleName('Undo: add Load Balancer')

  await undoButton.click()
  await expect(page.locator('.react-flow__node')).toHaveCount(after - 1)
  await expect(redoButton).toBeEnabled()
  await expect(redoButton).toHaveAccessibleName('Redo: add Load Balancer')

  await redoButton.click()
  await expect(page.locator('.react-flow__node')).toHaveCount(after)
})

test('Meta+Z and Meta+Shift+Z undo and redo, announced to the live region', async ({ page }) => {
  await ensureLeftPanelOpen(page)
  await page.getByRole('button', { name: 'Add Service' }).click()
  const after = await nodeCount(page)

  await page.keyboard.press('Meta+z')
  await expect(page.locator('.react-flow__node')).toHaveCount(after - 1)
  await expect(page.locator('#app-live-region')).toHaveText('Undid: add Service')

  await page.keyboard.press('Meta+Shift+z')
  await expect(page.locator('.react-flow__node')).toHaveCount(after)
  await expect(page.locator('#app-live-region')).toHaveText('Redid: add Service')
})

test('typing in one field is one undo step, and text fields keep native undo', async ({ page }) => {
  await ensureRightPanelOpen(page)
  await page.locator('.react-flow__node', { hasText: 'Client' }).first().click()
  const label = page.getByLabel('Label', { exact: true })
  await label.fill('Client Pro')
  await label.pressSequentially(' Plus', { delay: 120 })

  // Clicking empty panel space ends the typing session (blur) without
  // touching the canvas — the pane may be fully covered by nodes.
  const panelSpot = await page.evaluate(() => {
    const panel = document.querySelector('aside[aria-label="Scenario and properties"]')!
    const b = panel.getBoundingClientRect()
    return { x: Math.round(b.x + b.width - 8), y: Math.round(b.y + b.height - 8) }
  })
  await page.mouse.click(panelSpot.x, panelSpot.y)
  const undoButton = page.getByRole('button', { name: /^Undo/ })
  await expect(undoButton).toHaveAccessibleName('Undo: edit label', { timeout: 10_000 })

  // While focus is in the text field the shortcut must not be intercepted.
  await label.focus()
  await page.keyboard.press('Meta+z')
  await expect(undoButton).toHaveAccessibleName('Undo: edit label')
  // Nothing announced: the app's history was not touched (the live region is
  // created lazily on the first announcement and may not exist yet).
  const liveText = page.locator('#app-live-region')
  expect(await liveText.count()).toBe(0)

  // From the canvas, one undo reverts the whole typing session.
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Meta+z')
  await expect(label).toHaveValue('Client')
  await expect(page.locator('#app-live-region')).toHaveText('Undid: edit label')
})
