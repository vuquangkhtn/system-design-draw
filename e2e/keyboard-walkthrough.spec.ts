import { expect, test, type Page } from '@playwright/test'
import { ensureLeftPanelOpen } from './helpers/panel'

/**
 * Ticket #14 — every canvas task from the keyboard alone: add → move →
 * connect → edit → delete. No pointer is used anywhere in this walkthrough.
 *
 * Focus is placed with element.focus() rather than long Tab chains: Safari
 * (WebKit) ships with reduced keyboard navigation that never tabs to
 * buttons, so the chains are engine-hostile, not app-hostile. Every
 * interaction itself — Enter, arrows, Delete, typing — is a real key press.
 */

const nodeCount = (page: Page) => page.locator('.react-flow__node').count()
const edgeCount = (page: Page) => page.locator('.react-flow__edge').count()

const nodeTransform = (page: Page, dataId: string) =>
  page.evaluate((id) => document.querySelector(`.react-flow__node[data-id="${id}"]`)?.getAttribute('style') ?? '', dataId)

const focusNode = (page: Page, dataId: string) =>
  page.locator(`.react-flow__node[data-id="${dataId}"]`).focus()

async function ensurePanelsOpen(page: Page) {
  // Only the left drawer is opened up front: selecting a Component opens the
  // right one by itself (and drawer mode allows just one at a time).
  await ensureLeftPanelOpen(page)
}

test.describe('keyboard operability walkthrough (ticket #14)', () => {
  test('add → move → connect → edit → delete, keyboard only', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(600)
    await ensurePanelsOpen(page)

    // --- add (palette Enter) ---------------------------------------------
    await page.getByRole('button', { name: 'Add Cache' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByText('Properties', { exact: true })).toBeVisible()
    const nodesBefore = await nodeCount(page)
    expect(nodesBefore).toBeGreaterThan(1)
    // The new Component is selected right away; find its node id.
    const newNodeId = await page.evaluate(() => {
      const selected = document.querySelector('.react-flow__node.selected')
      return selected?.getAttribute('data-id') ?? null
    })
    expect(newNodeId).toBeTruthy()

    // --- move (arrows nudge, one undoable step) -------------------------
    const before = await nodeTransform(page, newNodeId!)
    await focusNode(page, newNodeId!)
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Shift+ArrowDown')
    const after = await nodeTransform(page, newNodeId!)
    expect(after).not.toBe(before)
    await page.keyboard.press('Control+z')
    expect(await nodeTransform(page, newNodeId!)).toBe(before)

    // --- connect (no dragging) -------------------------------------------
    const edgesBeforeConnect = await edgeCount(page)
    await page.keyboard.press('Control+y')
    await page.getByLabel('Connect to component').selectOption({ label: 'App Server' })
    await page.getByRole('button', { name: 'Connect', exact: true }).focus()
    await page.keyboard.press('Enter')
    const edgesAfterConnect = await edgeCount(page)
    expect(edgesAfterConnect).toBe(edgesBeforeConnect + 1)

    // The connect did not change the selection: the Properties panel still
    // shows the Component the walkthrough added.
    // --- edit -------------------------------------------------------------
    const label = page.getByLabel('Label', { exact: true })
    await label.focus()
    await page.keyboard.press('Control+a')
    await page.keyboard.type('Hot Cache')
    await expect(page.locator('.react-flow__node', { hasText: 'Hot Cache' })).toBeVisible()

    // --- delete (keyboard) ------------------------------------------------
    await focusNode(page, newNodeId!)
    await page.keyboard.press('Delete')
    expect(await nodeCount(page)).toBe(nodesBefore - 1)
    expect(await edgeCount(page)).toBeLessThan(edgesAfterConnect)
    // Focus is never lost after a structural change — it must stay inside
    // the app, not drop to <body>.
    const focusInside = await page.evaluate(
      () => document.activeElement !== document.body && document.activeElement !== document.documentElement,
    )
    expect(focusInside, 'keyboard focus survives the delete').toBe(true)
  })

  test('Enter selects and opens Properties, Escape clears the selection', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(600)
    await ensurePanelsOpen(page)
    const firstNode = page.locator('.react-flow__node').first()
    const firstNodeId = await firstNode.getAttribute('data-id')
    await page.locator(`.react-flow__node[data-id="${firstNodeId}"]`).focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('.react-flow__node.selected')).toHaveCount(1)
    await expect(page.getByText('Properties', { exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.react-flow__node.selected')).toHaveCount(0)
  })
})
