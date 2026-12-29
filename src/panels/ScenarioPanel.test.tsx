import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DiagramDefinition } from '../types'
import { ScenarioPanel } from './ScenarioPanel'

const definition: DiagramDefinition = {
  id: 'test',
  title: 'Test Scenario',
  description: 'A short description.',
  states: [
    { id: 'users', type: 'number', label: 'Users', min: 0, max: 100, step: 1, default: 0 },
    { id: 'customAlias', type: 'boolean', label: 'Custom Alias', default: false },
  ],
  components: [],
  edges: [],
  notes: [{ id: 'n-1', text: 'Existing note' }],
}

function renderPanel(props: Partial<Parameters<typeof ScenarioPanel>[0]> = {}) {
  const base = {
    definition,
    state: { users: 0, customAlias: false },
    states: definition.states,
    values: { users: 0, customAlias: false },
    refCounts: {},
    onChange: vi.fn(),
    onAddState: vi.fn(),
    onDeleteState: vi.fn(),
    onUpdateDefinition: vi.fn(),
    onAddNote: vi.fn(),
    onUpdateNote: vi.fn(),
    onDeleteNote: vi.fn(),
    onReset: vi.fn(),
  }
  render(<ScenarioPanel {...base} {...props} />)
  return base
}

describe('ScenarioPanel', () => {
  it('shows the scenario title and description', () => {
    renderPanel()
    expect(screen.getByRole('heading', { name: 'Test Scenario' })).toBeInTheDocument()
    expect(screen.getByText('A short description.')).toBeInTheDocument()
  })

  it('adds a note through the inline editor', async () => {
    const user = userEvent.setup()
    const { onAddNote } = renderPanel()
    await user.click(screen.getByRole('button', { name: /add note/i }))
    const editor = screen.getByPlaceholderText(/explain why the architecture changes/i)
    await user.type(editor, '  Why caching helps  ')
    await user.click(screen.getByRole('button', { name: /create note/i }))
    expect(onAddNote).toHaveBeenCalledWith({ text: 'Why caching helps', condition: undefined })
  })

  it('refuses to create an empty note', async () => {
    const user = userEvent.setup()
    const { onAddNote } = renderPanel()
    await user.click(screen.getByRole('button', { name: /add note/i }))
    await user.click(screen.getByRole('button', { name: /create note/i }))
    expect(onAddNote).not.toHaveBeenCalled()
  })

  it('edits an existing note', async () => {
    const user = userEvent.setup()
    const { onUpdateNote } = renderPanel()
    await user.click(screen.getByTitle('Edit note'))
    const editor = screen.getByPlaceholderText(/explain why the architecture changes/i)
    await user.clear(editor)
    await user.type(editor, 'Updated text')
    await user.click(screen.getByRole('button', { name: /save note/i }))
    expect(onUpdateNote).toHaveBeenCalledWith('n-1', { text: 'Updated text', condition: undefined })
  })

  it('resets via the Reset button', async () => {
    const user = userEvent.setup()
    const { onReset } = renderPanel()
    await user.click(screen.getByRole('button', { name: /reset/i }))
    expect(onReset).toHaveBeenCalledTimes(1)
  })

  it('names the icon-only hover actions so they work without hover', () => {
    renderPanel()
    expect(screen.getByRole('button', { name: 'Edit title' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit description' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit note' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete note' })).toBeInTheDocument()
  })

  it('keeps the hover-only actions reachable by keyboard', async () => {
    const user = userEvent.setup()
    renderPanel()
    // First Tab from <body> lands on the panel's first control: the edit
    // title action, which is invisible until hovered or focused.
    await user.tab()
    expect(screen.getByRole('button', { name: 'Edit title' })).toHaveFocus()
  })

  // Ticket #18: note state is never conveyed by the colour/glyph alone —
  // each note exposes its state as accessible text.
  it('names each note state for assistive technology', () => {
    const withStates: DiagramDefinition = {
      ...definition,
      notes: [
        { id: 'n-earlier', text: 'Passed earlier', condition: { var: 'users', op: '>=', value: 0 } },
        { id: 'n-latest', text: 'Passed most recently', condition: { var: 'users', op: '>=', value: 5 } },
        { id: 'n-upcoming', text: 'Not yet true', condition: { var: 'users', op: '>=', value: 50 } },
      ],
    }
    renderPanel({ definition: withStates, state: { users: 10, customAlias: false } })
    expect(screen.getByText('Passed note.')).toBeInTheDocument()
    // The latest of the passed notes is named as such.
    expect(screen.getByText('Latest note.')).toBeInTheDocument()
    expect(screen.getByText('Upcoming note.')).toBeInTheDocument()
  })
})
