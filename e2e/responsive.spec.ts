import { expect, test, type Page } from '@playwright/test'

/**
 * Ticket #9 — responsive layout. Below ~1280 CSS px both panels are overlay
 * drawers over a full-bleed canvas (at most one open); the checks run on the
 * iPad project at its two orientations plus a 320px-wide viewport.
 */

test.skip(({ browserName }) => browserName !== 'webkit', 'drawer layout checks run on the WebKit projects')

const useIpadDrawer = (page: Page, width: number, height: number) => async () => {
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await page.waitForTimeout(600)
}

const horizontalScrollAmount = (page: Page) =>
  page.evaluate(() => document.scrollingElement!.scrollWidth - window.innerWidth)

const canvasWidth = async (page: Page) => (await page.locator('main').boundingBox())?.width

test.describe('iPad landscape 1024×768', () => {
  test('canvas spans the viewport with no horizontal scrolling and drawers closed', async ({ page }) => {
    await useIpadDrawer(page, 1024, 768)()
    expect(await horizontalScrollAmount(page)).toBe(0)
    expect(await canvasWidth(page)).toBe(1024)
    await expect(page.getByRole('button', { name: 'Expand panel' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Open right panel' })).toBeVisible()
  })

  test('opening one drawer closes the other and focus moves into the drawer', async ({ page }) => {
    await useIpadDrawer(page, 1024, 768)()
    await page.getByRole('button', { name: 'Open right panel' }).click()
    await expect(page.getByRole('button', { name: 'Collapse right panel' })).toBeFocused()

    await page.getByRole('button', { name: 'Expand panel' }).click()
    await expect(page.getByRole('button', { name: 'Collapse panel' })).toBeFocused()
    await expect(page.getByRole('button', { name: 'Open right panel' })).toBeVisible()
  })

  test('Escape closes the drawer and returns focus to its toggle', async ({ page }) => {
    await useIpadDrawer(page, 1024, 768)()
    await page.getByRole('button', { name: 'Expand panel' }).click()
    await expect(page.getByRole('button', { name: 'Collapse panel' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Expand panel' })).toBeFocused()
    await expect(page.getByRole('button', { name: 'Collapse panel' })).toBeHidden()
  })

  test('selecting a Component opens the right drawer; tapping the canvas closes it', async ({ page }, testInfo) => {
    await useIpadDrawer(page, 1024, 768)()
    // Mouse input only: headless WebKit throttles requestAnimationFrame at
    // resized viewports, which hangs tap's two-frame stability check. Touch
    // selection is exercised by smoke.spec at the project's own viewport.
    void testInfo
    const node = page.locator('.react-flow__node', { hasText: 'Client' }).first()
    await node.click()
    await expect(page.getByText('Properties', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Expand panel' })).toBeVisible() // left drawer closed

    const spot = await page.evaluate(() => {
      const main = document.querySelector('main')!
      const b = main.getBoundingClientRect()
      for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.3], [0.7, 0.7], [0.5, 0.2], [0.5, 0.8]]) {
        const x = Math.round(b.x + b.width * fx)
        const y = Math.round(b.y + b.height * fy)
        if (document.elementFromPoint(x, y)?.classList.contains('react-flow__pane')) return { x, y }
      }
      return null
    })
    if (!spot) throw new Error('No free pane spot found')
    await page.mouse.click(spot.x, spot.y)
    await expect(page.getByRole('button', { name: 'Open right panel' })).toBeVisible()
    await expect(page.getByText('Properties', { exact: true })).toBeHidden()
  })
})

test.describe('iPad portrait 768×1024', () => {
  test('canvas spans the viewport with no horizontal scrolling', async ({ page }) => {
    await useIpadDrawer(page, 768, 1024)()
    expect(await horizontalScrollAmount(page)).toBe(0)
    expect(await canvasWidth(page)).toBe(768)
  })
})

test.describe('320 CSS px width', () => {
  test('canvas spans the viewport with no horizontal scrolling', async ({ page }) => {
    await useIpadDrawer(page, 320, 700)()
    expect(await horizontalScrollAmount(page)).toBe(0)
    expect(await canvasWidth(page)).toBe(320)
  })
})
