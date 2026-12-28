import { useState, type ReactNode } from 'react'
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

export function CollapsibleSection({ title, defaultOpen = true, actions, fill = false, children }: Props) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className={fill ? 'flex min-h-0 flex-1 flex-col' : undefined}>
      <div className="mb-2 flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-widest text-ink-subtle transition-colors hover:text-ink-hover"
          title={open ? 'Collapse section' : 'Expand section'}
        >
          <ChevronDown size={11} className={`transition-transform ${open ? '' : '-rotate-90'}`} />
          {title}
        </button>
        {actions && (
          <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
            {actions}
          </div>
        )}
      </div>
      {open && children}
    </section>
  )
}
