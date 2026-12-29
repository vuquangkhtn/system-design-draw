import { expect, type Page } from '@playwright/test'

/**
 * Drawer mode (below 1280 CSS px, ticket #9) starts with both panels closed.
 * Specs that need a panel's controls open it first; on wide viewports the
 * panels are already open and the toggles are hidden, so these are no-ops.
 */

export async function ensureLeftPanelOpen(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: 'Expand panel' })
  if (await toggle.isVisible()) {
    await toggle.click()
    await expect(page.getByRole('button', { name: 'Collapse panel' })).toBeVisible()
  }
}

export async function ensureRightPanelOpen(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: 'Open right panel' })
  if (await toggle.isVisible()) {
    await toggle.click()
    await expect(page.getByRole('button', { name: 'Collapse right panel' })).toBeVisible()
  }
}
