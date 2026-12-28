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
 * - A *single-contact* gesture derives the compatibility events the browser
 *   would generate from trusted pointer input (Pointer Events spec §11):
 *   pen input yields `mousedown`/`mousemove`/`mouseup` + `click`, touch
 *   input yields `touchstart`/`touchmove`/`touchend` (+ `click` at the
 *   end). `dispatchEvent` never derives them, and React Flow's drag/zoom
 *   engines (d3-drag, d3-zoom) listen to those legacy events — without
 *   them a synthetic tap selects but a synthetic drag never drags.
 *   Multi-contact gestures derive no mouse compatibility events (browsers
 *   only emit them for the primary pointer).
 *
 * Engine notes for the touch path (verified in smoke tests):
 * - Touch *construction* differs per engine: Chromium exposes `new Touch()`,
 *   WebKit only the legacy `document.createTouch`/`document.createTouchList`
 *   (its TouchEvent constructor rejects plain arrays — it wants a TouchList).
 * - Touch *reactions* bind at mount: d3-zoom registers touchstart/touchmove
 *   listeners only when the page has touch enabled
 *   (`navigator.maxTouchPoints || "ontouchstart"` at mount). On desktop
 *   contexts it never binds — mirroring reality, where desktop browsers
 *   receive no two-finger input — so run multi-touch gestures on a
 *   touch-enabled project (webkit-ipad).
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
 * Runs a gesture in page context: stubs pointer capture, dispatches each
 * step's PointerEvent on the element under its coordinates, and derives the
 * compatibility events browsers generate from trusted pointer input (mouse
 * sequence for pen, touch sequence for touch, click for single contact).
 */
async function dispatchGesture(page: Page, steps: PointerStep[]): Promise<void> {
  const singleContact = new Set(steps.map((step) => step.pointerId)).size === 1
  await page.evaluate(({ gestureSteps, singleContact }) => {
    const dispatchMouse = (type: string, x: number, y: number, button: number, buttons: number) => {
      const target = document.elementFromPoint(x, y)
      target?.dispatchEvent(
        new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          // d3-drag/d3-zoom bind their follow-up handlers on `select(event.view)`;
          // a null view (MouseEventInit default) silently drops them.
          view: window,
          clientX: x,
          clientY: y,
          screenX: x,
          screenY: y,
          button,
          buttons,
          detail: type === 'click' ? 1 : 0,
        }),
      )
    }

    const dispatchPointer = (step: (typeof gestureSteps)[number]) => {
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
      return target
    }

    // Pen compatibility input behaves like a mouse; d3-drag (React Flow's
    // drag engine) listens to the legacy mouse events, not PointerEvents.
    const dispatchPenStep = (step: (typeof gestureSteps)[number]) => {
      const { x, y } = step.point
      if (step.type === 'pointerdown') dispatchMouse('mousedown', x, y, 0, 1)
      else if (step.type === 'pointermove') dispatchMouse('mousemove', x, y, 0, 1)
      else if (step.type === 'pointerup') {
        dispatchMouse('mouseup', x, y, 0, 0)
        if (singleContact) dispatchMouse('click', x, y, 0, 0)
      }
    }

    // Touch compatibility input is a TouchEvent stream with all still-down
    // fingers in `touches`; d3-zoom's pinch-zoom listens to touchstart/touchmove.
    // Touch construction is engine-specific: Chromium exposes `new Touch()`,
    // WebKit only the legacy document.createTouch/createTouchList, and its
    // TouchEvent constructor rejects plain arrays (needs a real TouchList).
    const makeTouch = (finger: { x: number; y: number }, id: number, target: Element) => {
      const Ctor = (window as unknown as { Touch?: typeof Touch }).Touch
      if (typeof Ctor === 'function') {
        try {
          return new Ctor({ identifier: id, target, clientX: finger.x, clientY: finger.y })
        } catch {
          /* fall through to the legacy API */
        }
      }
      const doc = document as Document & { createTouch?: (...args: unknown[]) => Touch; createTouchList?: (...args: unknown[]) => TouchList }
      if (doc.createTouch && doc.createTouchList) {
        return doc.createTouch(window, target, id, finger.x, finger.y, finger.x, finger.y)
      }
      throw new Error('This engine cannot construct synthetic Touch objects — see the convention notes in e2e/helpers/pointer.ts')
    }
    const makeTouchList = (list: Touch[]) => {
      const doc = document as Document & { createTouchList?: (...args: unknown[]) => TouchList }
      return doc.createTouchList ? doc.createTouchList(...list) : list
    }
    const activeFingers = new Map<number, { x: number; y: number }>()
    const dispatchTouchStep = (step: (typeof gestureSteps)[number], target: Element) => {
      const { x, y } = step.point
      if (step.type !== 'pointerup') activeFingers.set(step.pointerId, { x, y })
      const touchOf = (id: number, finger: { x: number; y: number }) => makeTouch(finger, id, target)
      // touchend's `touches` excludes the finger that just lifted.
      const stillDown = [...activeFingers].filter(([id]) => !(step.type === 'pointerup' && id === step.pointerId))
      const touches = makeTouchList(stillDown.map(([id, finger]) => touchOf(id, finger)))
      const type = step.type === 'pointerdown' ? 'touchstart' : step.type === 'pointermove' ? 'touchmove' : 'touchend'
      target.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          view: window,
          // TS's DOM lib types these as Touch[], but WebKit's runtime wants
          // a real TouchList — hence the double cast.
          touches: (touches as unknown as Touch[]),
          targetTouches: (touches as unknown as Touch[]),
          changedTouches: (makeTouchList([touchOf(step.pointerId, { x, y })]) as unknown as Touch[]),
        }),
      )
      if (step.type === 'pointerup') {
        activeFingers.delete(step.pointerId)
        if (singleContact) dispatchMouse('click', x, y, 0, 0)
      }
    }

    const originalCapture = Element.prototype.setPointerCapture
    const originalRelease = Element.prototype.releasePointerCapture
    try {
      Element.prototype.setPointerCapture = () => {}
      Element.prototype.releasePointerCapture = () => {}
      for (const step of gestureSteps) {
        const target = dispatchPointer(step)
        if (step.pointerType === 'pen') dispatchPenStep(step)
        else dispatchTouchStep(step, target)
      }
    } finally {
      Element.prototype.setPointerCapture = originalCapture
      Element.prototype.releasePointerCapture = originalRelease
    }
  }, { gestureSteps: steps, singleContact })
}

/** Interpolated pointermove steps from `from` to `to` (inclusive of `to`). */
function lerpMoves(from: PointerPoint, to: PointerPoint, moveSteps: number, base: Omit<PointerStep, 'type' | 'point'>): PointerStep[] {
  const moves: PointerStep[] = []
  for (let i = 1; i <= moveSteps; i++) {
    const t = i / moveSteps
    moves.push({ type: 'pointermove', point: { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }, ...base })
  }
  return moves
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
 * `to`, pointerup at `to` — the path a pencil drag takes to connect nodes
 * or move a Component.
 */
export function dispatchStylusDrag(page: Page, from: PointerPoint, to: PointerPoint, moveSteps = 8): Promise<void> {
  const penBase = pen(10)
  return dispatchGesture(page, [
    { type: 'pointerdown', point: from, ...penBase },
    ...lerpMoves(from, to, moveSteps, penBase),
    { type: 'pointerup', point: to, ...penBase },
  ])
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
  const finger1 = finger(1, true)
  const finger2 = finger(2, false)
  return dispatchGesture(page, [
    { type: 'pointerdown', point: from[0], ...finger1 },
    { type: 'pointerdown', point: from[1], ...finger2 },
    ...lerpMoves(from[0], to[0], moveSteps, finger1),
    ...lerpMoves(from[1], to[1], moveSteps, finger2),
    { type: 'pointerup', point: to[0], ...finger1 },
    { type: 'pointerup', point: to[1], ...finger2 },
  ])
}
