import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { CollapsibleSection } from './CollapsibleSection'

describe('CollapsibleSection', () => {
  it('renders children when open by default', () => {
    render(
      <CollapsibleSection title="Notes">
        <p>content</p>
      </CollapsibleSection>,
    )
    expect(screen.getByText('content')).toBeInTheDocument()
  })

  it('starts collapsed when defaultOpen is false', () => {
    render(
      <CollapsibleSection title="Notes" defaultOpen={false}>
        <p>content</p>
      </CollapsibleSection>,
    )
    expect(screen.queryByText('content')).not.toBeInTheDocument()
  })

  it('toggles via click on the header button', async () => {
    const user = userEvent.setup()
    render(
      <CollapsibleSection title="Notes" defaultOpen={false}>
        <p>content</p>
      </CollapsibleSection>,
    )
    // The header's accessible name comes from its content ("Notes"), not the title tooltip.
    await user.click(screen.getByRole('button', { name: 'Notes' }))
    expect(screen.getByText('content')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Notes' }))
    expect(screen.queryByText('content')).not.toBeInTheDocument()
  })

  it('toggles via keyboard (Enter / Space)', async () => {
    const user = userEvent.setup()
    render(
      <CollapsibleSection title="Notes" defaultOpen={false}>
        <p>content</p>
      </CollapsibleSection>,
    )
    const header = screen.getByRole('button', { name: 'Notes' })
    header.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByText('content')).toBeInTheDocument()
    await user.keyboard(' ')
    expect(screen.queryByText('content')).not.toBeInTheDocument()
  })

  it('keeps header actions clickable without toggling the section', async () => {
    const user = userEvent.setup()
    const clicked: string[] = []
    render(
      <CollapsibleSection
        title="Notes"
        defaultOpen={false}
        actions={
          <button type="button" onClick={() => clicked.push('action')}>
            Add note
          </button>
        }
      >
        <p>content</p>
      </CollapsibleSection>,
    )
    await user.click(screen.getByRole('button', { name: /add note/i }))
    expect(clicked).toEqual(['action'])
    // The wrapper stops propagation, so the section must stay collapsed.
    expect(screen.queryByText('content')).not.toBeInTheDocument()
  })

  it('exposes the expanded state and names the region it controls', async () => {
    const user = userEvent.setup()
    render(
      <CollapsibleSection title="Notes">
        <p>content</p>
      </CollapsibleSection>,
    )
    const toggle = screen.getByRole('button', { name: 'Notes' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const region = document.getElementById(toggle.getAttribute('aria-controls') ?? '')
    expect(region).not.toBeNull()
    expect(region).toHaveAccessibleName('Notes')

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  it('renders the section title as a heading', () => {
    render(
      <CollapsibleSection title="Notes">
        <p>content</p>
      </CollapsibleSection>,
    )
    expect(screen.getByRole('heading', { name: 'Notes' })).toBeInTheDocument()
  })
})
