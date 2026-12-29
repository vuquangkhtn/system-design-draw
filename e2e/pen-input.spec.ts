import { expect, test, type Page } from '@playwright/test'

/**
 * Ticket #22 — pen-first input. React Flow's own gesture engine needs
 * trusted (active) pointers, so these tests drive the palm-rejection layer
 * with synthetic pointer events and assert which events React Flow's pane
 * actually sees: a pen on the canvas swallows touch pointers, cancels the
 * gesture in progress, and touch resumes when the pen leaves. Mouse and pen
 * input always passes through.
 */

type PaneEvent = { type: string; pointerType: string; pointerId: number }

const paneSeen = async (page: Page): Promise<PaneEvent[]> =>
  await page.evaluate(() => (window as unknown as { __paneSeen: PaneEvent[] }).__paneSeen)

const installPaneSpy = (page: Page) =>
  page.evaluate(() => {
    const seen: PaneEvent[] = []
    ;(window as unknown as { __paneSeen: PaneEvent[] }).__paneSeen = seen
    document.querySelector('.react-flow__pane')!.addEventListener('pointerdown', record)
    document.querySelector('.react-flow__pane')!.addEventListener('pointermove', record)
    document.querySelector('.react-flow__pane')!.addEventListener('pointercancel', record)
    function record(event: Event) {
      const { pointerType, pointerId } = event as PointerEvent
      seen.push({ type: event.type, pointerType, pointerId })
    }
  })

/** Dispatch a synthetic PointerEvent on the React Flow pane. */
const fire = (
  page: Page,
  type: string,
  pointerType: 'pen' | 'touch' | 'mouse',
  id: number,
  x = 600,
  y = 300,
  relatedTargetSel?: string,
) =>
  page.evaluate(
    ([type, pointerType, id, x, y, relatedTargetSel]) => {
      const pane = document.querySelector('.react-flow__pane')!
      const related = relatedTargetSel ? document.querySelector(relatedTargetSel) : null
      pane.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerType,
          pointerId: id,
          isPrimary: true,
          clientX: x,
          clientY: y,
          relatedTarget: related,
        }),
      )
    },
    [type, pointerType, id, x, y, relatedTargetSel] as const,
  )

async function gotoSettled(page: Page) {
  await page.goto('/')
  await installPaneSpy(page)
}

test.describe('pen-first input (ticket #22)', () => {
  test('a touch pointer reaches the canvas when no pen is present', async ({ page }) => {
    await gotoSettled(page)
    await fire(page, 'pointerdown', 'touch', 10)
    expect(await paneSeen(page)).toEqual([{ type: 'pointerdown', pointerType: 'touch', pointerId: 10 }])
  })

  test('a resting palm never reaches the canvas while the pen is present', async ({ page }) => {
    await gotoSettled(page)
    await fire(page, 'pointerdown', 'pen', 20)
    await fire(page, 'pointerdown', 'touch', 10)
    await fire(page, 'pointermove', 'touch', 10)
    await fire(page, 'pointerup', 'touch', 10)
    // Only the pen's own event passed through — the finger behind it is dead.
    expect(await paneSeen(page)).toEqual([{ type: 'pointerdown', pointerType: 'pen', pointerId: 20 }])
  })

  test('a pen landing cancels the touch gesture in progress', async ({ page }) => {
    await gotoSettled(page)
    await fire(page, 'pointerdown', 'touch', 10)
    await fire(page, 'pointerdown', 'pen', 20)
    const seen = await paneSeen(page)
    expect(seen).toContainEqual({ type: 'pointercancel', pointerType: 'touch', pointerId: 10 })
    // Everything the palm does afterwards is dead input too.
    await fire(page, 'pointermove', 'touch', 10)
    await fire(page, 'pointerup', 'touch', 10)
    expect(await paneSeen(page)).toEqual([
      { type: 'pointerdown', pointerType: 'touch', pointerId: 10 },
      { type: 'pointercancel', pointerType: 'touch', pointerId: 10 },
      { type: 'pointerdown', pointerType: 'pen', pointerId: 20 },
    ])
  })

  test('touch resumes after the pen lifts and leaves the canvas', async ({ page }) => {
    await gotoSettled(page)
    await fire(page, 'pointerdown', 'pen', 20)
    await fire(page, 'pointerup', 'pen', 20)
    await fire(page, 'pointerout', 'pen', 20, 600, 300, '#root')
    // Hardware that reports no hover (the iPad profile) keeps rejecting for
    // the grace period after pen contact; hover-capable ones resume at the
    // leave event. Waiting past the grace covers both determinately.
    await page.waitForTimeout(400)
    await fire(page, 'pointerdown', 'touch', 10)
    expect(await paneSeen(page)).toEqual([
      { type: 'pointerdown', pointerType: 'pen', pointerId: 20 },
      { type: 'pointerdown', pointerType: 'touch', pointerId: 10 },
    ])
  })

  test('touch stays rejected while the hovering pen remains over the canvas', async ({ page }) => {
    await gotoSettled(page)
    await fire(page, 'pointerdown', 'pen', 20)
    await fire(page, 'pointerup', 'pen', 20)
    // Pointerout into a sibling inside the canvas: the pen still hovers.
    await fire(page, 'pointerout', 'pen', 20, 600, 300, '.react-flow__pane')
    await fire(page, 'pointerdown', 'touch', 10)
    expect(await paneSeen(page)).toEqual([{ type: 'pointerdown', pointerType: 'pen', pointerId: 20 }])
  })

  test('mouse input is never suppressed', async ({ page }) => {
    await gotoSettled(page)
    await fire(page, 'pointerdown', 'pen', 20)
    await fire(page, 'pointerdown', 'mouse', 30)
    expect(await paneSeen(page)).toEqual([
      { type: 'pointerdown', pointerType: 'pen', pointerId: 20 },
      { type: 'pointerdown', pointerType: 'mouse', pointerId: 30 },
    ])
  })
})
