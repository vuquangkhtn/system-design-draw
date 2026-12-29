import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Component } from '../types'
import { PropertiesPanel } from './PropertiesPanel'

const node: Component = { id: 'c-1', type: 'service', label: 'Auth' }

const makeProps = () => ({
  selection: { kind: 'node' as const, id: 'c-1' },
  editable: node,
  states: [],
  parentCandidates: [],
  connectCandidates: [
    { id: 'c-2', label: 'Cache' },
    { id: 'c-3', label: 'SQL DB' },
  ],
  onConnectTo: vi.fn(),
  onSave: vi.fn(),
  onDeselect: vi.fn(),
})

describe('PropertiesPanel "Connect to…" (ticket #14)', () => {
  it('creates an edge from the selected Component to the chosen target', async () => {
    const user = userEvent.setup()
    const props = makeProps()
    render(<PropertiesPanel {...props} />)
    await user.selectOptions(screen.getByLabelText('Connect to component'), 'c-2')
    await user.click(screen.getByRole('button', { name: 'Connect' }))
    expect(props.onConnectTo).toHaveBeenCalledWith('c-2')
  })

  it('stays disabled until a target is chosen', async () => {
    const user = userEvent.setup()
    const props = makeProps()
    render(<PropertiesPanel {...props} />)
    const button = screen.getByRole('button', { name: 'Connect' })
    expect(button).toBeDisabled()
    await user.click(button)
    expect(props.onConnectTo).not.toHaveBeenCalled()
  })

  it('offers no connect control when the Component is alone', () => {
    const props = makeProps()
    render(<PropertiesPanel {...props} connectCandidates={[]} />)
    expect(screen.queryByLabelText('Connect to component')).not.toBeInTheDocument()
  })
})
