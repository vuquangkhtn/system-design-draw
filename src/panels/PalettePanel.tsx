import { NODE_META, NODE_TYPE_LIST } from '../nodes/SystemNode'
import type { NodeType } from '../types'
import { CollapsibleSection } from './CollapsibleSection'
import { usePlacementGesture, type AddPoint } from './usePlacementGesture'

interface Props {
  /** `point === null`: add at the centre of the current view (tap/keyboard);
   *  otherwise: place at this screen point (drag). */
  onAdd: (type: NodeType, point: AddPoint) => void
}

/** Pointer-based palette placement (ticket #10): a tap or keyboard activation
 *  adds at the centre of the current view, pressing and dragging places the
 *  Component at the drop point. Replaces HTML5 drag-and-drop, which iPadOS
 *  Safari never fires. The gesture lives in usePlacementGesture; App owns the
 *  placement rules. */
export function PalettePanel({ onAdd }: Props) {
  const { dragging, start, handleClick } = usePlacementGesture(onAdd)
  return (
    <CollapsibleSection title="Components">
      <p className="mb-1.5 text-10 leading-relaxed text-ink-faint">
        Tap or press Enter to add at the centre, drag onto the canvas to place it — drop inside a container/group to nest it there.
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {NODE_TYPE_LIST.map((type) => {
          const meta = NODE_META[type]
          const Icon = meta.icon
          return (
            <button
              key={type}
              type="button"
              aria-label={`Add ${meta.label}`}
              onPointerDown={(event) => start(type, event)}
              onClick={(event) => handleClick(type, event)}
              className={`flex cursor-grab items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1.5 text-11 text-ink-muted transition-colors hover:border-line-hover hover:bg-surface-chip active:cursor-grabbing touch-none ${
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
      className="pointer-events-none fixed z-50 flex -translate-y-1/2 items-center gap-1.5 rounded-md border border-line-hover bg-surface px-2 py-1.5 text-11 text-ink-muted shadow-lg"
      style={{ left: point.x, top: point.y }}
    >
      <Icon size={13} aria-hidden style={{ color: meta.accent }} />
      <span className="truncate">{meta.label}</span>
    </div>
  )
}
