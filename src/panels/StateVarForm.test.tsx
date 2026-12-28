import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { liveRegion } from '../lib/announce'
import { StateVarForm } from './StateVarForm'

function renderForm(props: Partial<Parameters<typeof StateVarForm>[0]> = {}) {
  const base = { existingIds: [], onCreate: vi.fn(), onClose: vi.fn(), ...props }
  render(<StateVarForm {...base} />)
  return base
}

describe('StateVarForm', () => {
  afterEach(() => liveRegion().remove())

  it('exposes which type option is pressed', async () => {
    const user = userEvent.setup()
    renderForm()
    const number = screen.getByRole('button', { name: 'Number' })
    const boolean = screen.getByRole('button', { name: 'Boolean' })
    expect(number).toHaveAttribute('aria-pressed', 'true')
    expect(boolean).toHaveAttribute('aria-pressed', 'false')
    await user.click(boolean)
    expect(boolean).toHaveAttribute('aria-pressed', 'true')
    expect(number).toHaveAttribute('aria-pressed', 'false')
  })

  it('announces validation errors and associates them with the name field', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('button', { name: /create variable/i }))

    const message = 'Name is required'
    expect(liveRegion()).toHaveTextContent(message)
    const name = screen.getByRole('textbox', { name: /name/i })
    expect(name).toBeInvalid()
    expect(name).toHaveAccessibleDescription(message)
  })

  it('clears a stale validation announcement once submission succeeds', async () => {
    const user = userEvent.setup()
    renderForm({ existingIds: ['users'] })
    await user.type(screen.getByRole('textbox', { name: /name/i }), 'users')
    await user.click(screen.getByRole('button', { name: /create variable/i }))
    expect(liveRegion()).toHaveTextContent('A variable named "users" already exists')

    await user.clear(screen.getByRole('textbox', { name: /name/i }))
    await user.type(screen.getByRole('textbox', { name: /name/i }), 'servers')
    await user.click(screen.getByRole('button', { name: /create variable/i }))
    expect(liveRegion()).toHaveTextContent('')
  })

  it('names the close control', () => {
    renderForm()
    expect(screen.getByRole('button', { name: /close/i })).toBeInTheDocument()
  })
})
