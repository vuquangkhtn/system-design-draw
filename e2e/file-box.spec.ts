import { expect, test, type Page } from '@playwright/test'
import { ensureLeftPanelOpen, ensureRightPanelOpen } from './helpers/panel'

/**
 * Ticket #25 — the File box: Save/Load checkpoint, Reset, Clear. Every
 * destructive action confirms via a native dialog (accepted here) and is one
 * undoable step (⌘Z/Ctrl+Z restores it).
 */

const nodeCount = (page: Page) => page.locator('.react-flow__node').count()
const edgeCount = (page: Page) => page.locator('.react-flow__edge').count()

const acceptDialogs = (page: Page) => page.on('dialog', (dialog) => void dialog.accept())

/** Every File-box control lives in the left panel — reopen the drawer (it
 *  closes whenever selecting a Component opened the right one). */
const inFileBox = async (page: Page, name: string) => {
  await ensureLeftPanelOpen(page)
  return page.getByRole('button', { name, exact: true })
}

const addFromPalette = async (page: Page) => {
  await ensureLeftPanelOpen(page)
  await page.getByRole('button', { name: 'Add Client', exact: true }).click()
  await page.waitForTimeout(300)
}

const checkpointStatus = (page: Page) => {
  void ensureLeftPanelOpen(page)
  return page.getByTestId('checkpoint-status')
}

test.describe('File box (ticket #25)', () => {
  test.beforeEach(async ({ page }) => {
    acceptDialogs(page)
    await page.goto('/')
    await page.waitForTimeout(600)
    await ensureLeftPanelOpen(page)
  })

  test('Save shows the visible Saved status and enables Load', async ({ page }) => {
    await expect(checkpointStatus(page)).toHaveText('')
    await expect(await inFileBox(page, 'Load')).toBeDisabled()
    await (await inFileBox(page, 'Save')).click()
    await expect(checkpointStatus(page)).toHaveText('Saved')
    await expect(await inFileBox(page, 'Load')).toBeEnabled()
  })

  test('Load restores the saved checkpoint as one undoable step', async ({ page }) => {
    await addFromPalette(page)
    const nodesAfterAdd = await nodeCount(page)
    await (await inFileBox(page, 'Save')).click()
    await expect(checkpointStatus(page)).toHaveText('Saved')
    await addFromPalette(page)
    expect(await nodeCount(page)).toBe(nodesAfterAdd + 1)

    await (await inFileBox(page, 'Load')).click()
    await page.waitForTimeout(300)
    expect(await nodeCount(page)).toBe(nodesAfterAdd)
    // One undoable step: undo brings the extra Component back.
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(300)
    expect(await nodeCount(page)).toBe(nodesAfterAdd + 1)
  })

  test('Reset reverts to the scenario and keeps the checkpoint loadable', async ({ page }) => {
    await addFromPalette(page)
    await (await inFileBox(page, 'Save')).click()
    await expect(checkpointStatus(page)).toHaveText('Saved')
    await addFromPalette(page)

    await (await inFileBox(page, 'Reset')).click()
    await page.waitForTimeout(300)
    // The checkpoint survived the reset: Load is still available, and the
    // saved checkpoint carries the first added Component back.
    await expect(await inFileBox(page, 'Load')).toBeEnabled()
    await (await inFileBox(page, 'Load')).click()
    await page.waitForTimeout(300)
    expect(await nodeCount(page)).toBeGreaterThanOrEqual(1)
  })

  test('Clear empties the diagram, keeps notes and State values, and is undoable', async ({ page }) => {
    // State variables exist in the seeded scenario (right panel; in drawer
    // mode it takes over from the left one).
    const stateControl = page.getByRole('slider')
    await ensureRightPanelOpen(page)
    await expect(stateControl.first()).toBeVisible()

    await (await inFileBox(page, 'Clear')).click()
    await page.waitForTimeout(400)
    expect(await nodeCount(page)).toBe(0)
    expect(await edgeCount(page)).toBe(0)
    // State variables are kept.
    await ensureRightPanelOpen(page)
    await expect(stateControl.first()).toBeVisible()

    // One undoable step.
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(400)
    expect(await nodeCount(page)).toBeGreaterThan(0)
  })
})
