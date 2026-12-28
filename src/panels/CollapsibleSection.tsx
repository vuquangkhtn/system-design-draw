import { useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

interface Props {
  title: string
  defaultOpen?: boolean
  /** Small buttons rendered in the header (still clickable when collapsed). */
  actions?: ReactNode
  /** Stretch to fill remaining panel height (for sections with internal scroll). */
  fill?: boolean
  children: ReactNode
}

/** Disclosure pattern (ticket #12): the title is a heading wrapping the
 *  toggle button; the button exposes its expanded state and names the region
 *  it controls. */
export function CollapsibleSection({ title, defaultOpen = true, actions, fill = false, children }: Props) {
  const [open, setOpen] = useState(defaultOpen)
  const toggleId = useId()
  const regionId = useId()
  return (
    <section className={fill ? 'flex min-h-0 flex-1 flex-col' : undefined}>
      <div className="mb-2 flex items-center justify-between gap-1">
        <h2 className="flex min-w-0 items-center gap-1 text-10 font-semibold uppercase tracking-widest">
          <button
            type="button"
            id={toggleId}
            aria-expanded={open}
            aria-controls={regionId}
            onClick={() => setOpen((o) => !o)}
            className="tap-target flex items-center gap-1 rounded-md px-1 text-ink-subtle transition-colors hover:text-ink-hover"
            title={open ? 'Collapse section' : 'Expand section'}
          >
            <ChevronDown size={11} aria-hidden className={`transition-transform ${open ? '' : '-rotate-90'}`} />
            {title}
          </button>
        </h2>
        {actions && (
          <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
            {actions}
          </div>
        )}
      </div>
      {open && (
        <div id={regionId} role="region" aria-labelledby={toggleId} className={fill ? 'flex min-h-0 flex-1 flex-col' : undefined}>
          {children}
        </div>
      )}
    </section>
  )
}
