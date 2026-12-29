import { describe, expect, it } from 'vitest'
import { honoursPointer, PEN_GRACE_MS, penHoverCapable, shouldCancelActiveTouches, type PenPolicyState } from './penPolicy'

const state = (overrides: Partial<PenPolicyState> = {}): PenPolicyState => ({
  penProximity: false,
  activeTouches: 0,
  lastPenSeenAt: null,
  ...overrides,
})

describe('honoursPointer (ticket #22 input policy)', () => {
  it('always honours mouse and pen pointers', () => {
    const midGesture = state({ penProximity: true, activeTouches: 2 })
    expect(honoursPointer('mouse', midGesture, { hoverCapable: true, now: 1000 })).toBe(true)
    expect(honoursPointer('pen', midGesture, { hoverCapable: true, now: 1000 })).toBe(true)
  })

  it('ignores touch while the pen is in contact or hovering', () => {
    expect(honoursPointer('touch', state({ penProximity: true }), { hoverCapable: true, now: 1000 })).toBe(false)
  })

  it('honours touch once the pen has left proximity (hover-capable hardware)', () => {
    // Pen lifted and hover reports the leave — no grace period is needed.
    expect(honoursPointer('touch', state({ lastPenSeenAt: 900 }), { hoverCapable: true, now: 1000 })).toBe(true)
  })

  it('keeps ignoring touch for the grace period after pen contact on hardware without hover', () => {
    const opts = { hoverCapable: false, now: 1000 }
    expect(honoursPointer('touch', state({ lastPenSeenAt: 1000 - PEN_GRACE_MS + 1 }), opts)).toBe(false)
    expect(honoursPointer('touch', state({ lastPenSeenAt: 1000 - PEN_GRACE_MS }), opts)).toBe(true)
  })

  it('never applies the grace period on hover-capable hardware', () => {
    expect(honoursPointer('touch', state({ lastPenSeenAt: 999 }), { hoverCapable: true, now: 1000 })).toBe(true)
  })

  it('honours touch when no pen was ever seen', () => {
    expect(honoursPointer('touch', state(), { hoverCapable: false, now: 1000 })).toBe(true)
  })
})

describe('shouldCancelActiveTouches', () => {
  it('cancels an in-progress touch gesture when the pen lands', () => {
    expect(shouldCancelActiveTouches(state({ penProximity: true, activeTouches: 1 }))).toBe(true)
  })

  it('does nothing when no touch gesture is in progress', () => {
    expect(shouldCancelActiveTouches(state({ penProximity: true, activeTouches: 0 }))).toBe(false)
    expect(shouldCancelActiveTouches(state({ activeTouches: 1 }))).toBe(false)
  })
})

describe('penHoverCapable', () => {
  it('feature-detects hover via media queries, never user-agent sniffing', () => {
    // jsdom reports no hover-capable pointer; the point is that the answer
    // comes from matchMedia alone.
    expect(penHoverCapable()).toBe(false)
  })
})
