import { useEffect } from 'react'
import { honoursPointer, penHoverCapable, shouldCancelActiveTouches, type PenPolicyState, type PointerType } from './penPolicy'

/**
 * Palm rejection for the canvas (ticket #22). While an Apple Pencil is in
 * contact or hovering over the canvas, touch pointers are stopped in the
 * capture phase — before React Flow or any browser gesture sees them — and
 * a touch gesture already in progress is cancelled when the pen lands.
 * Touch input resumes once the pen has lifted and left proximity, or (on
 * hardware that cannot report hover) after a short grace period.
 *
 * The decision itself lives in penPolicy.ts as a pure, unit-tested function;
 * this hook only maintains the observed state and applies the decision.
 *
 * Listeners sit on `document` in the capture phase, scoped to events that
 * originate inside `.react-flow`, so the canvas needs no wiring at its use
 * site and panels keep their default pointer behaviour.
 */
export function usePalmRejection(): void {
  useEffect(() => {
    const hoverCapable = penHoverCapable()
    const state: PenPolicyState = { penProximity: false, activeTouches: 0, lastPenSeenAt: null }

    // Touch pointer ids we have let through, so a landing pen can cancel
    // exactly the gesture in progress (mirrors what iPadOS itself does when
    // the pencil touches the screen).
    const activeIds = new Map<number, EventTarget | null>()
    // The cancels we synthesize below — they bubble back through this
    // listener and must pass through untouched.
    const ownCancels = new WeakSet<Event>()

    const inCanvas = (event: Event): boolean =>
      event.target instanceof Element && event.target.closest('.react-flow') !== null

    const policyType = (event: Event): PointerType | null => {
      const pointerType = (event as PointerEvent).pointerType
      return pointerType === 'pen' || pointerType === 'touch' || pointerType === 'mouse' ? pointerType : null
    }

    const cancelActiveTouches = () => {
      for (const [id, cancelTarget] of activeIds) {
        // PointerEvent is universal in browsers; the Event fallback only
        // matters under jsdom.
        const cancel =
          typeof PointerEvent === 'function'
            ? new PointerEvent('pointercancel', { pointerId: id, pointerType: 'touch', bubbles: true })
            : new Event('pointercancel', { bubbles: true })
        ownCancels.add(cancel)
        cancelTarget?.dispatchEvent(cancel)
      }
      activeIds.clear()
      state.activeTouches = 0
    }

    const onPointerDown = (event: Event) => {
      if (!inCanvas(event)) return
      const pointerType = policyType(event)
      if (!pointerType) return
      const now = performance.now()
      if (pointerType === 'pen') {
        state.penProximity = true
        state.lastPenSeenAt = now
        if (shouldCancelActiveTouches(state)) cancelActiveTouches()
        return
      }
      if (pointerType === 'touch') {
        if (!honoursPointer(pointerType, state, { hoverCapable, now })) {
          // Resting palm or stray finger: swallow the event before anything
          // on the canvas reacts to it.
          event.preventDefault()
          event.stopPropagation()
          return
        }
        activeIds.set((event as PointerEvent).pointerId, event.target)
        state.activeTouches = activeIds.size
      }
    }

    const onPointerUp = (event: Event) => {
      if (ownCancels.has(event)) return
      const pointerType = policyType(event)
      if (!pointerType) return
      if (pointerType === 'pen') {
        state.lastPenSeenAt = performance.now()
        // With hover reporting, proximity persists until the pen leaves the
        // canvas; on hardware without it, the grace period covers the
        // invisible lift.
        if (!hoverCapable) state.penProximity = false
        return
      }
      if (pointerType === 'touch') {
        // The lift of a rejected pointer is dead input as well.
        if (!honoursPointer('touch', state, { hoverCapable, now: performance.now() })) {
          event.preventDefault()
          event.stopPropagation()
          return
        }
        activeIds.delete((event as PointerEvent).pointerId)
        state.activeTouches = activeIds.size
      }
    }

    const onPointerMove = (event: Event) => {
      if (!inCanvas(event)) return
      const pointerType = policyType(event)
      if (pointerType === 'touch') {
        // Moves of a rejected pointer are dead input too — nothing on the
        // canvas may react to a palm gliding alongside the pen.
        if (!honoursPointer('touch', state, { hoverCapable, now: performance.now() })) {
          event.preventDefault()
          event.stopPropagation()
        }
        return
      }
      // A hovering pen emits pointermove without pointerdown — keep the
      // proximity window alive while it glides over the canvas.
      if (pointerType === 'pen') {
        state.penProximity = true
        state.lastPenSeenAt = performance.now()
      }
    }

    const onPenOut = (event: Event) => {
      if (policyType(event) !== 'pen' || !inCanvas(event)) return
      const leavingTo = (event as PointerEvent).relatedTarget
      const stillInside = leavingTo instanceof Element && leavingTo.closest('.react-flow') !== null
      if (!stillInside) {
        // Pen left the canvas (hover end): touch input resumes immediately
        // on hover-capable hardware; elsewhere the grace period decides.
        state.penProximity = false
      }
    }

    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('pointerup', onPointerUp, true)
    document.addEventListener('pointercancel', onPointerUp, true)
    document.addEventListener('pointermove', onPointerMove, true)
    document.addEventListener('pointerout', onPenOut, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('pointerup', onPointerUp, true)
      document.removeEventListener('pointercancel', onPointerUp, true)
      document.removeEventListener('pointermove', onPointerMove, true)
      document.removeEventListener('pointerout', onPenOut, true)
    }
  }, [])
}
