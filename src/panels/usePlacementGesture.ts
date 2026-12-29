import { useRef, useState } from 'react'
import type { NodeType } from '../types'

/** `null` means "add at the centre of the current view"; otherwise the drop
 *  point in screen coordinates. */
export type AddPoint = { x: number; y: number } | null

// Movement beyond this many pixels turns a press into a placement drag.
const DRAG_THRESHOLD = 6

export interface PlacementGesture {
  /** Non-null while a press is active; `moved` says whether it became a drag. */
  dragging: { type: NodeType; point: { x: number; y: number }; moved: boolean } | null
  /** Bind to the palette item's onPointerDown. */
  start: (type: NodeType, event: React.PointerEvent<HTMLButtonElement>) => void
  /** Bind to the palette item's onClick (swallows the click a pointer
   *  interaction already handled; Enter/Space still activate). */
  handleClick: (type: NodeType, event: React.MouseEvent<HTMLButtonElement>) => void
}

/** Pointer gesture behind palette placement (ticket #10): a tap or keyboard
 *  activation reports `point: null` (add at the view centre); a press-drag
 *  reports the drop point as it moves. The browser fires a click after every
 *  pointer interaction with a button, so the click from pointer input is
 *  swallowed once; the timeout covers engines where the click never arrives. */
export function usePlacementGesture(onAdd: (type: NodeType, point: AddPoint) => void): PlacementGesture {
  const [dragging, setDragging] = useState<PlacementGesture['dragging']>(null)
  // Read during pointerup without re-binding listeners on every move.
  const draggingRef = useRef(dragging)
  draggingRef.current = dragging
  const gestureRef = useRef<{ type: NodeType; startX: number; startY: number } | null>(null)
  const suppressClickRef = useRef(false)

  const onWindowMove = (event: PointerEvent) => {
    const gesture = gestureRef.current
    if (!gesture) return
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY
    setDragging((current) => {
      if (!current) return null
      const moved = current.moved || Math.hypot(dx, dy) > DRAG_THRESHOLD
      return moved ? { type: current.type, point: { x: event.clientX, y: event.clientY }, moved } : current
    })
  }

  const onWindowUp = (event: PointerEvent) => {
    const gesture = gestureRef.current
    if (!gesture) return
    suppressClickRef.current = true
    setTimeout(() => (suppressClickRef.current = false), 0)
    const drag = draggingRef.current
    onAdd(gesture.type, drag?.moved ? { x: event.clientX, y: event.clientY } : null)
    endGesture()
  }

  const onWindowCancel = () => endGesture()

  function endGesture() {
    gestureRef.current = null
    setDragging(null)
    window.removeEventListener('pointermove', onWindowMove)
    window.removeEventListener('pointerup', onWindowUp)
    window.removeEventListener('pointercancel', onWindowCancel)
  }

  const start = (type: NodeType, event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    gestureRef.current = { type, startX: event.clientX, startY: event.clientY }
    setDragging({ type, point: { x: event.clientX, y: event.clientY }, moved: false })
    window.addEventListener('pointermove', onWindowMove)
    window.addEventListener('pointerup', onWindowUp)
    window.addEventListener('pointercancel', onWindowCancel)
  }

  const handleClick = (type: NodeType, event: React.MouseEvent<HTMLButtonElement>) => {
    if (suppressClickRef.current) return
    event.preventDefault()
    onAdd(type, null)
  }

  return { dragging, start, handleClick }
}
