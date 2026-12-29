import { ensureRightPanelOpen } from './helpers/panel'
import { expect, test } from '@playwright/test'

/**
 * Ticket #11 — hover-independent actions and touch-sized controls, exercised
 * on the iPad project (the closest automation to iPadOS Safari).
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  // Let the initial fitView animation settle before measuring/tapping.
  await page.waitForTimeout(600)
})

test('an edge "+" can be tapped to insert a Component', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'webkit-ipad', 'iPad-project touch test')
  const before = await page.locator('.react-flow__node').count()
  const plus = page.locator('.sys-edge-plus').first()
  await expect(plus).toBeVisible()
  await plus.tap()
  await expect(page.locator('.react-flow__node')).toHaveCount(before + 1)
  await expect(page.locator('.react-flow__node', { hasText: 'New Service' }).first()).toBeVisible()
})

test('a Note can be edited via its always-visible edit button', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'webkit-ipad', 'iPad-project touch test')
  await ensureRightPanelOpen(page)
  const edit = page.getByRole('button', { name: 'Edit note' }).first()
  await expect(edit).toBeVisible()
  await edit.tap()
  const editor = page.getByPlaceholder(/explain why the architecture changes/i)
  await expect(editor).toBeVisible()
})
