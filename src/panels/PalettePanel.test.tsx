import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { NodeType } from '../types'
import { PalettePanel } from './PalettePanel'

describe('PalettePanel', () => {
  const onAdd = vi.fn<(type: NodeType, screenPoint: { x: number; y: number } | null) => void>()

  it('renders items as buttons with "Add …" accessible names', () => {
    render(<PalettePanel onAdd={onAdd} />)
    expect(screen.getByRole('button', { name: 'Add Load Balancer' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add Client' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add Main Group' })).toBeInTheDocument()
  })

  it('adds at the view centre on click (tap)', async () => {
    const user = userEvent.setup()
    render(<PalettePanel onAdd={onAdd} />)
    await user.click(screen.getByRole('button', { name: 'Add Service' }))
    expect(onAdd).toHaveBeenCalledWith('service', null)
  })

  it('adds at the view centre from the keyboard (Enter / Space)', async () => {
    const user = userEvent.setup()
    render(<PalettePanel onAdd={onAdd} />)
    const button = screen.getByRole('button', { name: 'Add Cache' })
    button.focus()
    await user.keyboard('{Enter}')
    expect(onAdd).toHaveBeenCalledWith('cache', null)
    onAdd.mockClear()
    await user.keyboard(' ')
    expect(onAdd).toHaveBeenCalledWith('cache', null)
  })

  it('places at the drop point when dragged, without double-adding on click', async () => {
    const user = userEvent.setup()
    render(<PalettePanel onAdd={onAdd} />)
    const button = screen.getByRole('button', { name: 'Add Queue' })
    await user.pointer([
      { keys: '[MouseLeft>]', target: button },
      { coords: { x: 400, y: 300 } },
      { keys: '[/MouseLeft]' },
    ])
    expect(onAdd).toHaveBeenCalledTimes(1)
    expect(onAdd).toHaveBeenCalledWith('queue', { x: 400, y: 300 })
  })
})
