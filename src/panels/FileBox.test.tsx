import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FileBox } from './FileBox'

const makeProps = (overrides: Partial<Parameters<typeof FileBox>[0]> = {}) => ({
  checkpointExists: true,
  status: 'idle' as const,
  onSave: vi.fn(),
  onLoad: vi.fn(),
  onReset: vi.fn(),
  onClear: vi.fn(),
  ...overrides,
})

describe('FileBox (ticket #25)', () => {
  it('presents the four data actions with accessible names', () => {
    render(<FileBox {...makeProps()} />)
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Load' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument()
  })

  it('disables Load when no checkpoint exists', async () => {
    const user = userEvent.setup()
    const props = makeProps({ checkpointExists: false })
    render(<FileBox {...props} />)
    const load = screen.getByRole('button', { name: 'Load' })
    expect(load).toBeDisabled()
    await user.click(load)
    expect(props.onLoad).not.toHaveBeenCalled()
  })

  it('fires each action', async () => {
    const user = userEvent.setup()
    const props = makeProps()
    render(<FileBox {...props} />)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await user.click(screen.getByRole('button', { name: 'Load' }))
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(props.onSave).toHaveBeenCalledTimes(1)
    expect(props.onLoad).toHaveBeenCalledTimes(1)
    expect(props.onReset).toHaveBeenCalledTimes(1)
    expect(props.onClear).toHaveBeenCalledTimes(1)
  })

  it('shows the visible Save outcome', () => {
    const { rerender } = render(<FileBox {...makeProps({ status: 'saved' })} />)
    expect(screen.getByTestId('checkpoint-status')).toHaveTextContent('Saved')
    rerender(<FileBox {...makeProps({ status: 'error' })} />)
    expect(screen.getByTestId('checkpoint-status')).toHaveTextContent('Save failed')
    rerender(<FileBox {...makeProps({ status: 'idle' })} />)
    expect(screen.getByTestId('checkpoint-status')).toHaveTextContent('')
  })
})
