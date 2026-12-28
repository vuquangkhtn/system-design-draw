import { describe, expect, it } from 'vitest'
import { buildGraph, defaultStateValues, type BuiltGraph } from './buildGraph'
import { EMPTY_OVERLAY, type DiagramDefinition, type Overlay } from '../types'

const definition: DiagramDefinition = {
  id: 'test',
  title: 'Test',
  description: '',
  states: [
    { id: 'users', type: 'number', label: 'Users', min: 0, max: 100, step: 1, default: 0 },
    { id: 'cacheOn', type: 'boolean', label: 'Cache', default: false },
  ],
  components: [
    { id: 'group', type: 'main-group', label: 'Group' },
    { id: 'db', type: 'sql', label: 'DB', parentId: 'group', showIf: { var: 'users', op: '>=', value: 10 } },
    { id: 'cache', type: 'cache', label: 'Cache', parentId: 'db', showIf: { var: 'cacheOn', op: '==', value: true } },
    { id: 'client', type: 'client', label: 'Client' },
  ],
  edges: [
    { id: 'e1', source: 'client', target: 'db', kind: 'sync', domain: 'traffic' },
    { id: 'e2', source: 'client', target: 'cache', kind: 'sync', domain: 'data' },
  ],
  notes: [],
}

const stateAt = (users: number, cacheOn = false) => ({ users, cacheOn })

describe('defaultStateValues', () => {
  it('seeds every state var with its default', () => {
    expect(defaultStateValues(definition.states)).toEqual({ users: 0, cacheOn: false })
  })
})

describe('buildGraph', () => {
  it('hides nodes whose showIf fails', () => {
    const { nodes } = buildGraph(definition, EMPTY_OVERLAY, stateAt(0))
    expect(nodes.map((n) => n.id)).toEqual(['group', 'client'])
  })

  it('shows a node when showIf passes', () => {
    const { nodes } = buildGraph(definition, EMPTY_OVERLAY, stateAt(10))
    expect(nodes.map((n) => n.id)).toEqual(['group', 'db', 'client'])
  })

  it('hides a child when any region ancestor is invisible (cascades)', () => {
    // db passes users>=10 but its parent group is a region; cache needs db visible AND cacheOn.
    const { nodes } = buildGraph(definition, EMPTY_OVERLAY, stateAt(10, false))
    expect(nodes.find((n) => n.id === 'cache')).toBeUndefined()
    const full = buildGraph(definition, EMPTY_OVERLAY, stateAt(10, true))
    expect(full.nodes.map((n) => n.id)).toEqual(['group', 'db', 'cache', 'client'])
  })

  it('drops edges whose endpoints are not visible (no dangling edges)', () => {
    const hidden: BuiltGraph = buildGraph(definition, EMPTY_OVERLAY, stateAt(0))
    expect(hidden.edges.map((e) => e.id)).toEqual([])
    const shown: BuiltGraph = buildGraph(definition, EMPTY_OVERLAY, stateAt(10, true))
    expect(shown.edges.map((e) => e.id)).toEqual(['e1', 'e2'])
  })

  it('applies overlay updates and deletions on top of the definition', () => {
    const overlay: Overlay = {
      ...EMPTY_OVERLAY,
      updates: { client: { label: 'Browser' } },
      deletions: ['cache'],
      addedComponents: [{ id: 'extra', type: 'service', label: 'Extra', manual: true }],
      addedEdges: [{ id: 'e3', source: 'client', target: 'extra', kind: 'async', domain: 'events', manual: true }],
    }
    const { nodes, edges } = buildGraph(definition, overlay, stateAt(10, true))
    expect(nodes.find((n) => n.id === 'client')?.label).toBe('Browser')
    expect(nodes.find((n) => n.id === 'cache')).toBeUndefined()
    expect(nodes.find((n) => n.id === 'extra')).toBeDefined()
    expect(edges.map((e) => e.id)).toEqual(['e1', 'e3'])
  })

  it('includes added states from the overlay', () => {
    const overlay: Overlay = {
      ...EMPTY_OVERLAY,
      addedStates: [{ id: 'region', type: 'enum', label: 'Region', options: ['us', 'eu'], default: 'us' }],
    }
    const { states } = buildGraph(definition, overlay, stateAt(0))
    expect(states.map((s) => s.id)).toEqual(['users', 'cacheOn', 'region'])
  })

  it('falls back to root when parentId points at a non-region or missing node', () => {
    const weird: DiagramDefinition = {
      ...definition,
      components: [
        { id: 'service', type: 'service', label: 'Service' },
        { id: 'orphan', type: 'client', label: 'Orphan', parentId: 'missing' },
        { id: 'child', type: 'client', label: 'Child', parentId: 'service' },
      ],
      edges: [],
    }
    const { nodes } = buildGraph(weird, EMPTY_OVERLAY, stateAt(0))
    expect(nodes.find((n) => n.id === 'orphan')?.parentId).toBeUndefined()
    expect(nodes.find((n) => n.id === 'child')?.parentId).toBeUndefined()
  })
})
