import { expect, test } from '@playwright/test'
import { centerOf, dispatchStylusTap } from './helpers/pointer'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('app renders the scenario title', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'URL Shortener' })).toBeVisible()
})

test('selecting a Component shows the Properties panel', async ({ page }, testInfo) => {
  const node = page.locator('.react-flow__node', { hasText: 'Client' }).first()
  await expect(node).toBeVisible()
  // The iPad project has hasTouch: true — exercise the touch path there;
  // desktop projects use the mouse path.
  if (testInfo.project.name === 'webkit-ipad') {
    await node.tap()
  } else {
    await node.click()
  }
  await expect(page.getByText('Properties', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Label', { exact: true })).toHaveValue('Client')
})

test('synthetic stylus tap selects a Component (pointer-event convention)', async ({ page }) => {
  const node = page.locator('.react-flow__node', { hasText: 'Client' }).first()
  await expect(node).toBeVisible()
  const box = await node.boundingBox()
  if (!box) throw new Error('Client node has no bounding box')
  await dispatchStylusTap(page, centerOf(box))
  await expect(page.getByText('Properties', { exact: true })).toBeVisible()
})
