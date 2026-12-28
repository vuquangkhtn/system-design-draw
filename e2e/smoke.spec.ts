import { expect, test } from '@playwright/test'
import { centerOf, dispatchMultiTouchDrag, dispatchStylusDrag, dispatchStylusTap } from './helpers/pointer'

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

test('synthetic stylus drag moves a Component on the canvas (pointer-event convention)', async ({ page }) => {
  // Let the initial fitView animation (350ms, rAF-driven) settle before
  // measuring geometry — boundingBox() does not wait for stability.
  await page.waitForTimeout(600)
  const node = page.locator('.react-flow__node', { hasText: 'Client' }).first()
  await expect(node).toBeVisible()
  const before = await node.boundingBox()
  if (!before) throw new Error('Client node has no bounding box')
  const to = { x: before.x + before.width / 2 + 120, y: before.y + before.height / 2 + 80 }
  await dispatchStylusDrag(page, centerOf(before), to)
  const after = await node.boundingBox()
  if (!after) throw new Error('Client node has no bounding box')
  expect(Math.abs(after.x - before.x)).toBeGreaterThan(60)
  expect(Math.abs(after.y - before.y)).toBeGreaterThan(40)
})

test('synthetic two-finger pinch zooms the canvas (pointer-event convention)', async ({ page }, testInfo) => {
  // d3-zoom binds its touch listeners only when the page has touch enabled
  // at mount — on desktop projects the gesture is a no-op, mirroring real
  // desktop browsers that never receive two-finger input.
  test.skip(!testInfo.project.use.hasTouch, 'multi-touch reactions require a touch-enabled project (webkit-ipad)')
  await page.waitForTimeout(600)
  // Pinch must start on empty pane, not a node — probe for a pane spot.
  const spot = await page.evaluate(() => {
    for (const [fx, fy] of [[0.3, 0.25], [0.7, 0.25], [0.3, 0.75], [0.7, 0.75], [0.5, 0.85], [0.15, 0.5], [0.85, 0.5]]) {
      const x = Math.round(innerWidth * fx)
      const y = Math.round(innerHeight * fy)
      if (document.elementFromPoint(x, y)?.classList.contains('react-flow__pane')) return { x, y }
    }
    return null
  })
  if (!spot) throw new Error('No free pane area found to pinch on')
  const viewport = page.locator('.react-flow__viewport')
  const scaleOf = () =>
    viewport.evaluate((el) => {
      const m = getComputedStyle(el).transform
      return m === 'none' ? 1 : Number(m.slice('matrix('.length, m.indexOf(',')))
    })
  const before = await scaleOf()
  // Two fingers spread apart → zoom in (d3-zoom touch path).
  await dispatchMultiTouchDrag(
    page,
    [{ x: spot.x - 60, y: spot.y }, { x: spot.x + 60, y: spot.y }],
    [{ x: spot.x - 140, y: spot.y }, { x: spot.x + 140, y: spot.y }],
  )
  const after = await scaleOf()
  expect(Math.abs(after - before)).toBeGreaterThan(0.02)
})
