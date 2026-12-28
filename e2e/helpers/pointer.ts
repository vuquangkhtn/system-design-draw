import type { Page } from '@playwright/test'

/**
 * Synthetic pointer convention (ticket #6)
 * ========================================
 *
 * Why this exists: Playwright's input emulation can only produce a
 * left-button *mouse* pointer (`pointerType: "mouse"`) or single-finger
 * taps. It cannot emulate an Apple Pencil / stylus (`pointerType: "pen"`
 * with pressure/tilt) and cannot drive two pointers *simultaneously*
 * (pinch-zoom, two-finger gestures). The canvas is pen-first, so the e2e
 * suite drives those input paths its own way.
 *
 * The convention: **dispatch synthetic `PointerEvent`s in page context**
 * (via `page.evaluate`), hit-testing against real viewport coordinates
 * with `document.elementFromPoint`. This works in every engine (Chromium
 * and WebKit both construct PointerEvents) and delivers exactly the DOM
 * events the app would receive from iPadOS Safari — no Playwright input
 * emulation involved.
 *
 * Rules every helper here follows:
 * - Events bubble (`bubbles: true`, `composed: true`) so React's root
 *   listeners see them.
 * - `pointerId` stays stable for the lifetime of one pointer gesture;
 *   touch fingers get 1..2, the pen gets 10.
 * - Only the first touch finger is `isPrimary: true`.
 * - `Element.setPointerCapture`/`releasePointerCapture` are temporarily
 *   stubbed to no-ops: capturing a synthetic pointerId throws in some
 *   engines and React Flow's drag handling relies on it.
 * - Targets are resolved from caller-provided viewport coordinates
 *   (e.g. `locator.boundingBox()`), never from selectors, so the dispatch
 *   goes through a real hit-test.
 * - Each `pointerup` is followed by the compatibility `click` `MouseEvent`
 *   the browser would derive from trusted pointer input (Pointer Events
 *   spec §11). `dispatchEvent` never derives them automatically, and
 *   libraries like React Flow select nodes on `click` — without this, a
 *   synthetic tap goes unselected.
 *
 * Usage:
 *   const box = await page.locator('.react-flow__node', { hasText: 'Client' }).first().boundingBox()
 *   await dispatchStylusTap(page, centerOf(box))
 */

export interface PointerPoint {
  x: number
  y: number
}

/** Centre of a Playwright bounding box — the usual argument to the helpers. */
export function centerOf(box: { x: number; y: number; width: number; height: number }): PointerPoint {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** One step of a synthetic gesture: a pointer event at a point. */
export interface PointerStep {
  type: 'pointerdown' | 'pointermove' | 'pointerup'
  point: PointerPoint
  pointerId: number
  pointerType: 'pen' | 'touch'
  isPrimary: boolean
  pressure: number
}

/**
 * Runs a gesture in page context: stubs pointer capture, then dispatches
 * each step's PointerEvent on the element under its coordinates, deriving
 * the compatibility `click` event after each `pointerup`.
 */
async function dispatchGesture(page: Page, steps: PointerStep[]): Promise<void> {
  await page.evaluate((gestureSteps) => {
    const dispatch = (step: (typeof gestureSteps)[number]) => {
      const target = document.elementFromPoint(step.point.x, step.point.y)
      if (!target) throw new Error(`No element at (${step.point.x}, ${step.point.y})`)
      target.dispatchEvent(
        new PointerEvent(step.type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerId: step.pointerId,
          pointerType: step.pointerType,
          isPrimary: step.isPrimary,
          clientX: step.point.x,
          clientY: step.point.y,
          screenX: step.point.x,
          screenY: step.point.y,
          button: step.type === 'pointermove' ? -1 : 0,
          buttons: step.type === 'pointerup' ? 0 : 1,
          pressure: step.type === 'pointerup' ? 0 : step.pressure,
          tiltX: step.pointerType === 'pen' ? 15 : 0,
          tiltY: step.pointerType === 'pen' ? -10 : 0,
        }),
      )
      if (step.type === 'pointerup') {
        // Compatibility mouse event derived from trusted pointer input
        // (Pointer Events spec §11) — dispatchEvent does not derive it.
        target.dispatchEvent(
          new MouseEvent('click', {
            bubbles: true,
            cancelable: true,
            composed: true,
            clientX: step.point.x,
            clientY: step.point.y,
            button: 0,
            buttons: 0,
            detail: 1,
          }),
        )
      }
    }

    const originalCapture = Element.prototype.setPointerCapture
    const originalRelease = Element.prototype.releasePointerCapture
    try {
      Element.prototype.setPointerCapture = () => {}
      Element.prototype.releasePointerCapture = () => {}
      for (const step of gestureSteps) dispatch(step)
    } finally {
      Element.prototype.setPointerCapture = originalCapture
      Element.prototype.releasePointerCapture = originalRelease
    }
  }, steps)
}

const pen = (pointerId: number): Omit<PointerStep, 'type' | 'point'> => ({
  pointerId,
  pointerType: 'pen',
  isPrimary: true,
  pressure: 0.7,
})

const finger = (pointerId: number, isPrimary: boolean): Omit<PointerStep, 'type' | 'point'> => ({
  pointerId,
  pointerType: 'touch',
  isPrimary,
  pressure: 0,
})

/** One pen contact: pointerdown + pointerup at the same point (Apple Pencil tap). */
export function dispatchStylusTap(page: Page, point: PointerPoint): Promise<void> {
  return dispatchGesture(page, [
    { type: 'pointerdown', point, ...pen(10) },
    { type: 'pointerup', point, ...pen(10) },
  ])
}

/**
 * Pen stroke: pointerdown at `from`, interpolated pointermove steps to
 * `to`, pointerup at `to` — the path a pencil drag takes to connect nodes.
 */
export function dispatchStylusDrag(page: Page, from: PointerPoint, to: PointerPoint, moveSteps = 8): Promise<void> {
  const steps: PointerStep[] = [{ type: 'pointerdown', point: from, ...pen(10) }]
  for (let i = 1; i <= moveSteps; i++) {
    const t = i / moveSteps
    steps.push({
      type: 'pointermove',
      point: { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t },
      ...pen(10),
    })
  }
  steps.push({ type: 'pointerup', point: to, ...pen(10) })
  return dispatchGesture(page, steps)
}

/**
 * Two simultaneous touch contacts: both fingers go down before either goes
 * up — what Playwright's single-finger `tap()` cannot express. For a
 * pinch-zoom, combine with `dispatchMultiTouchDrag` moving the fingers apart.
 */
export function dispatchMultiTouchTap(page: Page, first: PointerPoint, second: PointerPoint): Promise<void> {
  return dispatchGesture(page, [
    { type: 'pointerdown', point: first, ...finger(1, true) },
    { type: 'pointerdown', point: second, ...finger(2, false) },
    { type: 'pointerup', point: first, ...finger(1, true) },
    { type: 'pointerup', point: second, ...finger(2, false) },
  ])
}

/**
 * Two-finger simultaneous drag: both fingers move in parallel from their
 * start points to their end points, then lift. Used to verify pinch-zoom
 * and two-finger panning on the canvas.
 */
export function dispatchMultiTouchDrag(
  page: Page,
  from: [PointerPoint, PointerPoint],
  to: [PointerPoint, PointerPoint],
  moveSteps = 8,
): Promise<void> {
  const steps: PointerStep[] = [
    { type: 'pointerdown', point: from[0], ...finger(1, true) },
    { type: 'pointerdown', point: from[1], ...finger(2, false) },
  ]
  for (let i = 1; i <= moveSteps; i++) {
    const t = i / moveSteps
    steps.push(
      { type: 'pointermove', point: { x: from[0].x + (to[0].x - from[0].x) * t, y: from[0].y + (to[0].y - from[0].y) * t }, ...finger(1, true) },
      { type: 'pointermove', point: { x: from[1].x + (to[1].x - from[1].x) * t, y: from[1].y + (to[1].y - from[1].y) * t }, ...finger(2, false) },
    )
  }
  steps.push(
    { type: 'pointerup', point: to[0], ...finger(1, true) },
    { type: 'pointerup', point: to[1], ...finger(2, false) },
  )
  return dispatchGesture(page, steps)
}
