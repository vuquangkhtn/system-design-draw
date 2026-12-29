import { expect, test, type Page } from '@playwright/test'
import { ensureRightPanelOpen } from './helpers/panel'

/**
 * Ticket #23 — installable iPad app and Safari canvas hygiene. The manifest,
 * meta tags and computed-style assertions run on every project; the WebKit
 * projects are the closest proxies for iPadOS Safari.
 */

test.describe('web app manifest and iOS meta tags', () => {
  test('serves a standalone manifest with relative paths under the sub-path', async ({ page }) => {
    const response = await page.request.get('./manifest.webmanifest')
    expect(response.status()).toBe(200)
    const manifest = (await response.json()) as {
      name: string
      display: string
      start_url: string
      scope: string
      icons: { src: string; sizes: string; type: string; purpose?: string }[]
    }
    expect(manifest.name).toBe('System Design Flow')
    expect(manifest.display).toBe('standalone')
    // Relative only: the site deploys under /system-design-draw/.
    expect(manifest.start_url).toBe('./')
    expect(manifest.scope).toBe('./')
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2)
    for (const icon of manifest.icons) {
      expect(icon.src.startsWith('/'), `icon src must be relative: ${icon.src}`).toBe(false)
      // Icon paths resolve against the manifest's directory (the app root).
      const iconResponse = await page.request.get(icon.src)
      expect(iconResponse.status(), `icon fetchable: ${icon.src}`).toBe(200)
    }
  })

  test('declares the iOS meta tags and a theme colour', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', /manifest\.webmanifest$/)
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', /apple-touch-icon\.png$/)
    await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes')
    await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Design Flow')
    await expect(page.locator('meta[name="theme-color"]')).toBeAttached()
  })
})

test.describe('Safari canvas hygiene', () => {
  const canvasStyle = (page: Page, name: string) =>
    page.evaluate((prop) => getComputedStyle(document.querySelector('.react-flow')!).getPropertyValue(prop), name)

  test('the canvas suppresses double-tap zoom, page zoom, selection and callouts', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(300)
    expect(await canvasStyle(page, 'touch-action')).toBe('none')
    expect(await canvasStyle(page, 'user-select')).toBe('none')
    // The callout (-webkit-touch-callout) is suppressed by the same rule, but
    // the bundled WebKit does not expose it to getComputedStyle — that one is
    // verified on-device in the manual checklist (ticket #31).
  })

  test('no rubber-band bounce moves the app layout', async ({ page }) => {
    await page.goto('/')
    expect(await page.evaluate(() => getComputedStyle(document.body).overscrollBehavior)).toBe('none')
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehavior)).toBe('none')
  })

  test('double-clicking the canvas does not zoom (ticket #23)', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(600)
    // React Flow expresses zoom as the scale() in the viewport's transform.
    const viewportTransform = () =>
      page.evaluate(() => getComputedStyle(document.querySelector('.react-flow__viewport')!).transform)
    // The initial fitView animation runs on rAF, which throttles on CI
    // runners — wait until the scale stops changing before comparing.
    const settledTransform = async (): Promise<string> => {
      let previous = await viewportTransform()
      for (let i = 0; i < 50; i++) {
        await page.waitForTimeout(200)
        const current = await viewportTransform()
        if (current === previous) return current
        previous = current
      }
      return previous
    }
    const before = await settledTransform()
    await page.locator('.react-flow__pane').dblclick()
    await page.waitForTimeout(300)
    expect(await viewportTransform(), `double-click must not change the zoom (${before})`).toBe(before)
  })

  test('text fields keep their default touch and selection behaviour', async ({ page }) => {
    await page.goto('/')
    // Open the right panel (a drawer on narrow viewports) and the note
    // editor: a real textarea inside a panel.
    await ensureRightPanelOpen(page)
    await page.getByRole('button', { name: /add note/i }).click()
    const editor = page.getByPlaceholder(/explain why the architecture changes/i)
    await expect(editor).toBeVisible()
    const style = await page.evaluate((el) => {
      const cs = getComputedStyle(el)
      return { touchAction: cs.touchAction, userSelect: cs.userSelect }
    }, await editor.elementHandle())
    expect(style.touchAction, 'Scribble needs default touch handling').not.toBe('none')
    expect(style.userSelect).not.toBe('none')
  })
})
