import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { StateVar } from '../types'
import { ControlsPanel } from './ControlsPanel'

const states: StateVar[] = [
  { id: 'users', type: 'number', label: 'Users', min: 0, max: 100, step: 1, default: 0 },
  { id: 'cacheEnabled', type: 'boolean', label: 'Cache enabled', default: false },
  { id: 'region', type: 'enum', label: 'Region', options: ['eu', 'us'], default: 'eu' },
]

function renderPanel(props: Partial<Parameters<typeof ControlsPanel>[0]> = {}) {
  const base = {
    states,
    values: { users: 10, cacheEnabled: false, region: 'eu' },
    refCounts: {},
    onChange: vi.fn(),
    onAdd: vi.fn(),
    onDelete: vi.fn(),
    ...props,
  }
  render(<ControlsPanel {...base} />)
  return base
}

describe('ControlsPanel', () => {
  it('names the range slider after its state variable', () => {
    renderPanel()
    expect(screen.getByRole('slider', { name: 'Users' })).toBeInTheDocument()
  })

  it('names the boolean checkbox after its state variable', () => {
    renderPanel()
    expect(screen.getByRole('checkbox', { name: 'Cache enabled' })).toBeInTheDocument()
  })

  it('names the enum select after its state variable', () => {
    renderPanel()
    expect(screen.getByRole('combobox', { name: 'Region' })).toBeInTheDocument()
  })

  it('names the delete control of every state variable', () => {
    renderPanel({ refCounts: { users: 2 } })
    for (const stateVar of states) {
      expect(screen.getByRole('button', { name: `Delete ${stateVar.label}` })).toBeInTheDocument()
    }
  })
})
