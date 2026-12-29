import { describe, expect, it } from 'vitest'
import type { Component, EdgeDef } from '../types'
import { componentDescription, edgeName } from './diagramAria'

  const component = (overrides: Partial<Component> = {}): Component => ({
  id: 'c-1',
  type: 'service',
  label: 'Auth Service',
  ...overrides,
})

describe('componentDescription', () => {
  it('describes the type alone for a bare component', () => {
    expect(componentDescription(component({}))).toBe('Service')
  })

  it('includes count, sublabel and parent region', () => {
    const text = componentDescription(
      component({ type: 'cache', label: 'Cache', tag: 'Redis', count: 3, sublabel: 'hot reads', parentId: 'box-1' }),
      'Session Box',
    )
    expect(text).toBe('Cache ×3, hot reads, inside Session Box')
  })

  it('omits parts that are not present', () => {
    expect(componentDescription(component({ sublabel: 'edge API' }))).toBe('Service, edge API')
    expect(componentDescription(component({ count: 1 }))).toBe('Service')
  })

  it('names regions by their own kind', () => {
    expect(componentDescription(component({ type: 'main-group', label: 'Edge' }))).toBe('Main Group')
    expect(componentDescription(component({ type: 'container', label: 'Edge' }))).toBe('Container')
  })
})

describe('edgeName', () => {
  const edge = (overrides: Partial<EdgeDef> = {}): EdgeDef => ({
    id: 'e-1',
    source: 'a',
    target: 'b',
    kind: 'sync',
    domain: 'traffic',
    ...overrides,
  })

  it('reads "Source → Target (kind, domain)" without a label', () => {
    expect(edgeName(edge(), 'Client', 'API Gateway')).toBe('Client → API Gateway (sync, traffic)')
  })

  it('prefixes the label when present', () => {
    expect(edgeName(edge({ label: 'shortlinks', kind: 'async', domain: 'events' }), 'API', 'DB')).toBe(
      'shortlinks — API → DB (async, events)',
    )
  })
})
