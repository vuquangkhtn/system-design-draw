import { ensureLeftPanelOpen, ensureRightPanelOpen } from './helpers/panel'
import { expect, test } from '@playwright/test'

/**
 * Ticket #24 — autosave per scenario: edit → reload → the state is restored,
 * on every project. A reload (or Safari tab eviction / standalone relaunch)
 * must never lose work.
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.waitForTimeout(600)
})

test('a renamed scenario title survives a reload', async ({ page }) => {
  await ensureRightPanelOpen(page)
  await page.getByRole('button', { name: 'Edit title' }).click()
  const title = page.getByRole('textbox', { name: 'Scenario title' })
  await title.fill('Renamed scenario')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Renamed scenario' })).toBeVisible()

  await page.getByTestId('save-status').filter({ hasText: 'All changes saved' }).waitFor({ timeout: 5000 })
  await page.reload()
  await page.waitForTimeout(600)
  // Drawer mode starts panels closed after a reload — the title lives in the
  // right panel.
  await ensureRightPanelOpen(page)
  await expect(page.getByRole('heading', { name: 'Renamed scenario' })).toBeVisible()
})

test('a Component added from the palette survives a reload', async ({ page }) => {
  await ensureLeftPanelOpen(page)
  const before = await page.locator('.react-flow__node').count()
  await page.getByRole('button', { name: 'Add Load Balancer' }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(before + 1)

  await page.getByTestId('save-status').filter({ hasText: 'All changes saved' }).waitFor({ timeout: 5000 })
  await page.reload()
  await page.waitForTimeout(600)
  await expect(page.locator('.react-flow__node')).toHaveCount(before + 1)
  await expect(page.locator('.react-flow__node', { hasText: 'Load Balancer' }).first()).toBeVisible()
})

test('Reset brings the scenario back and autosave follows', async ({ page }) => {
  await ensureLeftPanelOpen(page)
  await page.getByRole('button', { name: 'Add Load Balancer' }).click()
  await expect(page.getByTestId('save-status')).toHaveText('All changes saved', { timeout: 5000 })

  // Adding selected the Component, so the Properties view is showing — go
  // back to the scenario view where Reset lives. #25's Reset asks for
  // confirmation; Playwright auto-dismisses dialogs, so accept it instead.
  await page.getByRole('button', { name: /close/i }).click()
  page.on('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: /reset/i }).click()
  await expect(page.getByRole('heading', { name: 'URL Shortener' })).toBeVisible()
  await expect(page.getByTestId('save-status')).toHaveText('All changes saved', { timeout: 5000 })

  await page.reload()
  await page.waitForTimeout(600)
  await ensureRightPanelOpen(page)
  await expect(page.getByRole('heading', { name: 'URL Shortener' })).toBeVisible()
})
