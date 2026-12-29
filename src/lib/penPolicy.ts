// Pen-first input policy (ticket #22): a pure function of (pointer type,
// active pointers, pen proximity) deciding which input the canvas honours.
// With an Apple Pencil on the canvas, a resting hand must never pan, zoom,
// select or drag — every touch pointer is ignored while the pen is present,
// and a touch gesture already in progress is cancelled when the pen lands.
// Mouse and trackpad input is never suppressed.

export type PointerType = 'pen' | 'touch' | 'mouse'

/** Observed pointer state on the canvas, maintained by usePalmRejection. */
export interface PenPolicyState {
  /** A pen is touching the canvas or hovering over it (proximity not left). */
  penProximity: boolean
  /** Touch pointers currently down on the canvas (the in-progress gesture). */
  activeTouches: number
  /** Clock of the last pen contact — drives the grace period on hardware
   *  that cannot report pen hover. */
  lastPenSeenAt: number | null
}

/** Hardware that reports pen hover events (Safari/iPadOS 16.1+), detected
 *  with media queries — never user-agent sniffing. */
export function penHoverCapable(): boolean {
  return (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(any-hover: hover)').matches
  )
}

/**
 * On hardware without hover reporting the pen's lift is invisible — the pen
 * simply disappears between pointerup and the next touch. Keep ignoring
 * touches for this long after the last pen contact so a palm resting near
 * the pen stays rejected.
 */
export const PEN_GRACE_MS = 300

/**
 * Should a pointer event of `pointerType` be honoured right now?
 * - mouse: always (regression guard for desktop input).
 * - pen: always — the pen is the precise instrument.
 * - touch: only when no pen is in proximity; on hardware without hover
 *   reporting, also not within the grace period after pen contact.
 */
export function honoursPointer(
  pointerType: PointerType,
  state: PenPolicyState,
  options: { hoverCapable: boolean; now: number; graceMs?: number },
): boolean {
  if (pointerType === 'mouse' || pointerType === 'pen') return true
  if (state.penProximity) return false
  if (!options.hoverCapable && state.lastPenSeenAt !== null) {
    const within = options.now - state.lastPenSeenAt < (options.graceMs ?? PEN_GRACE_MS)
    if (within) return false
  }
  return true
}

/** A pen landing while a touch gesture is in progress cancels that gesture. */
export function shouldCancelActiveTouches(state: PenPolicyState): boolean {
  return state.penProximity && state.activeTouches > 0
}
