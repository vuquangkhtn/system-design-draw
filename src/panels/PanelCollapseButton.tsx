import { type Ref } from 'react'
import { PanelRightClose } from 'lucide-react'

/** Collapse props shared by the right-panel views (ticket #8): the callback
 *  and the focus target always travel together, so the panel renders the
 *  control only when both are provided. */
export interface PanelCollapse {
  onCollapse: () => void
  /** Focus returns here when the panel re-opens. */
  buttonRef: Ref<HTMLButtonElement>
}

/** The right-panel collapse control, shared by the Scenario and Properties
 *  views so label, hit area and styling live in one place.
 *
 *  Hit area: the button box is 26px, and the pseudo-element widens it to
 *  44×46. The left edge extends 8px only — matching the surrounding `gap-2` —
 *  so it never overlaps the neighbouring control's clicks. */
export function PanelCollapseButton({ collapse }: { collapse: PanelCollapse }) {
  return (
    <button
      type="button"
      ref={collapse.buttonRef}
      onClick={collapse.onCollapse}
      aria-label="Collapse right panel"
      title="Collapse right panel"
      className="relative shrink-0 p-1.5 text-ink-subtle transition-colors after:absolute after:-inset-y-2.5 after:-left-2 after:-right-2.5 after:content-[''] hover:text-ink-hover"
    >
      <PanelRightClose size={14} />
    </button>
  )
}
