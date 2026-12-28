import { useRef, useState } from 'react'
import { NODE_META, NODE_TYPE_LIST } from '../nodes/SystemNode'
import type { NodeType } from '../types'
import { CollapsibleSection } from './CollapsibleSection'

export type AddPoint = { x: number; y: number } | null

interface Props {
  /** `point === null`: add at the centre of the current view (tap/keyboard);
   *  otherwise: place at this screen point (drag). */
  onAdd: (type: NodeType, point: AddPoint) => void
}

// Movement beyond this many pixels turns a press into a placement drag.
const DRAG_THRESHOLD = 6

/** Pointer-based palette placement (ticket #10): a tap or keyboard activation
 *  adds at the centre of the current view, pressing and dragging places the
 *  Component at the drop point. Replaces HTML5 drag-and-drop, which iPadOS
 *  Safari never fires. The gesture lives here; App owns the placement rules. */
export function PalettePanel({ onAdd }: Props) {
  const [dragging, setDragging] = useState<{ type: NodeType; point: { x: number; y: number }; moved: boolean } | null>(null)
  // Read during pointerup without re-binding listeners on every move.
  const draggingRef = useRef(dragging)
  draggingRef.current = dragging
  // The browser fires a click after every pointer interaction with a button
  // (mouse, pen, touch compatibility events). The pointerup handler below
  // already activated, so the click is swallowed once; the timeout covers
  // engines where the click never arrives.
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

  const gestureRef = useRef<{ type: NodeType; startX: number; startY: number } | null>(null)

  const startDrag = (type: NodeType, event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    gestureRef.current = { type, startX: event.clientX, startY: event.clientY }
    setDragging({ type, point: { x: event.clientX, y: event.clientY }, moved: false })
    window.addEventListener('pointermove', onWindowMove)
    window.addEventListener('pointerup', onWindowUp)
    window.addEventListener('pointercancel', onWindowCancel)
  }

  const onClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    // Pointer interaction already handled the activation (tap or drag); a
    // click that still arrives is the keyboard path (Enter / Space).
    if (suppressClickRef.current) return
    event.preventDefault()
    onAdd(event.currentTarget.dataset.type as NodeType, null)
  }

  return (
    <CollapsibleSection title="Components">
      <p className="mb-1.5 text-[10px] leading-relaxed text-ink-faint">
        Tap to add at the centre, drag onto the canvas to place it — drop inside a container/group to nest it there.
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {NODE_TYPE_LIST.map((type) => {
          const meta = NODE_META[type]
          const Icon = meta.icon
          return (
            <button
              key={type}
              type="button"
              data-type={type}
              aria-label={`Add ${meta.label}`}
              onPointerDown={(event) => startDrag(type, event)}
              onClick={onClick}
              className={`flex cursor-grab items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1.5 text-[11px] text-ink-muted transition-colors hover:border-line-hover hover:bg-surface-chip active:cursor-grabbing touch-none ${
                dragging?.type === type ? 'border-line-hover bg-surface-chip' : ''
              }`}
            >
              <Icon size={13} aria-hidden style={{ color: meta.accent }} />
              <span className="truncate">{meta.label}</span>
            </button>
          )
        })}
      </div>
      {dragging?.moved && <DragGhost type={dragging.type} point={dragging.point} />}
    </CollapsibleSection>
  )
}

/** The pressed item following the pointer while a placement drag is active. */
function DragGhost({ type, point }: { type: NodeType; point: { x: number; y: number } }) {
  const meta = NODE_META[type]
  const Icon = meta.icon
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed z-50 flex -translate-y-1/2 items-center gap-1.5 rounded-md border border-line-hover bg-surface px-2 py-1.5 text-[11px] text-ink-muted shadow-lg"
      style={{ left: point.x, top: point.y }}
    >
      <Icon size={13} aria-hidden style={{ color: meta.accent }} />
      <span className="truncate">{meta.label}</span>
    </div>
  )
}
