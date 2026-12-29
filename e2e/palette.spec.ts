import { ensureLeftPanelOpen } from './helpers/panel'
import { expect, test, type Page } from '@playwright/test'

/**
 * Ticket #10 — Palette placement for every pointer and the keyboard.
 *
 * Tap (click), keyboard activation and pointer drag all add a Component;
 * no HTML5 drag-and-drop anywhere.
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  // Let the initial fitView animation settle before counting nodes.
  await page.waitForTimeout(600)
})

const paletteButton = (page: Page, label: string) => page.getByRole('button', { name: `Add ${label}` })

const nodeCount = (page: Page) => page.locator('.react-flow__node').count()

/** A free canvas spot (not on a node, not the minimap) to drop onto. */
const freePaneSpot = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector('main')
    if (!main) return null
    const b = main.getBoundingClientRect()
    const xs = [0.3, 0.5, 0.7, 0.25, 0.75]
    const ys = [0.9, 0.85, 0.15, 0.2, 0.8, 0.25, 0.75]
    for (const fy of ys) {
      for (const fx of xs) {
        const x = Math.round(b.x + b.width * fx)
        const y = Math.round(b.y + b.height * fy)
        if (document.elementFromPoint(x, y)?.classList.contains('react-flow__pane')) return { x, y }
      }
    }
    return null
  })

test('clicking a palette item adds the Component and opens Properties', async ({ page }) => {
  await ensureLeftPanelOpen(page)
  const before = await nodeCount(page)
  await paletteButton(page, 'Load Balancer').click()
  await expect(page.locator('.react-flow__node')).toHaveCount(before + 1)
  await expect(page.getByText('Properties', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Label', { exact: true })).toHaveValue('Load Balancer')
})

test('keyboard activation (Enter) adds a Component', async ({ page }) => {
  await ensureLeftPanelOpen(page)
  const before = await nodeCount(page)
  await paletteButton(page, 'Service').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.react-flow__node')).toHaveCount(before + 1)
  await expect(page.getByText('Properties', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Label', { exact: true })).toHaveValue('Service')
})

test('dragging a palette item onto the canvas places it at the drop point', async ({ page }, testInfo) => {
  // Ticket matrix: mouse drag on the desktop projects; the iPad project
  // covers touch tap. A drop inside a Region is clamped by its parent extent,
  // which the tiny iPad canvas cannot avoid — so the geometric assertion
  // below stays desktop-only.
  test.skip(!!testInfo.project.use.hasTouch, 'mouse drag runs on chromium and webkit; touch tap covers webkit-ipad')
  await ensureLeftPanelOpen(page)
  const before = await nodeCount(page)
  const item = paletteButton(page, 'Queue')
  const box = await item.boundingBox()
  if (!box) throw new Error('palette item has no bounding box')
  const spot = await freePaneSpot(page)
  if (!spot) throw new Error('No free pane area found to drop on')

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(spot.x, spot.y, { steps: 8 })
  await page.mouse.up()

  await expect(page.locator('.react-flow__node')).toHaveCount(before + 1)
  await expect(page.getByText('Properties', { exact: true })).toBeVisible()
  // The placed Component must sit at the drop point in *flow* coordinates —
  // the post-add fitView re-frames the viewport, so screen boxes are not
  // comparable. Invert the viewport transform to compare flow positions.
  await page.waitForTimeout(700) // let the fitView animation settle
  const node = page.locator('.react-flow__node', { hasText: 'Queue' }).last()
  await expect(node).toBeVisible()
  const placed = await node.boundingBox()
  if (!placed) throw new Error('placed node has no bounding box')
  const { tx, ty, scale } = await page.evaluate(() => {
    const viewport = document.querySelector('.react-flow__viewport')
    const matrix = viewport ? getComputedStyle(viewport).transform : 'none'
    if (matrix === 'none') return { tx: 0, ty: 0, scale: 1 }
    const [a, , , , e, f] = matrix.match(/matrix\(([^)]+)\)/)![1].split(',').map(Number)
    return { tx: e, ty: f, scale: a }
  })
  const dropFlow = { x: (spot.x - tx) / scale, y: (spot.y - ty) / scale }
  const nodeFlow = { x: (placed.x - tx) / scale, y: (placed.y - ty) / scale }
  // The node's top-left corner is placed exactly at the drop point.
  expect(Math.hypot(nodeFlow.x - dropFlow.x, nodeFlow.y - dropFlow.y)).toBeLessThan(8)
})

test('touch tap on a palette item adds the Component', async ({ page }, testInfo) => {
  test.skip(!testInfo.project.use.hasTouch, 'touch tap needs the touch-enabled project (webkit-ipad)')
  await ensureLeftPanelOpen(page)
  const before = await nodeCount(page)
  await paletteButton(page, 'Cache').tap()
  await expect(page.locator('.react-flow__node')).toHaveCount(before + 1)
  // The tap-add re-opens the right drawer; Linux WebKit delivers the RF
  // selection events in a different order, so give the assertion room.
  await expect(page.getByText('Properties', { exact: true })).toBeVisible({ timeout: 10_000 })
})
