import { describe, expect, it } from 'vitest'
import { absoluteNodePosition, findRegionForType, type PlacementNode } from './palettePlacement'
import type { NodeType } from '../types'

const node = (id: string, type: NodeType, position: { x: number; y: number }, parentId?: string, size = 200): PlacementNode => ({
  id,
  type,
  position,
  parentId,
  measured: { width: size, height: size },
})

describe('absoluteNodePosition', () => {
  it('walks the parent chain to absolute coordinates', () => {
    const nodes = [
      node('group', 'main-group', { x: 100, y: 100 }),
      node('box', 'container', { x: 10, y: 20 }, 'group'),
      node('svc', 'service', { x: 1, y: 2 }, 'box'),
    ]
    const byId = new Map(nodes.map((n) => [n.id, n]))
    expect(absoluteNodePosition(nodes[2], byId)).toEqual({ x: 111, y: 122 })
  })
})

describe('findRegionForType', () => {
  it('picks the innermost region containing the point', () => {
    const nodes = [
      node('group-a', 'main-group', { x: 0, y: 0 }),
      node('group-b', 'main-group', { x: 50, y: 50 }, undefined, 100),
    ]
    // Inside both: the smaller group b wins.
    expect(findRegionForType(nodes, { x: 60, y: 60 }, 'service')).toBe('group-b')
    // Inside only group a.
    expect(findRegionForType(nodes, { x: 20, y: 20 }, 'service')).toBe('group-a')
  })

  it('nests a new Container only into a Main Group', () => {
    const nodes = [
      node('group', 'main-group', { x: 0, y: 0 }, undefined, 200),
      node('box', 'container', { x: 10, y: 10 }, 'group', 120),
    ]
    // A point inside the nested container still resolves to the group:
    // containers may not hold other containers.
    expect(findRegionForType(nodes, { x: 30, y: 30 }, 'container')).toBe('group')
    // …but a plain Component nests into the innermost container.
    expect(findRegionForType(nodes, { x: 30, y: 30 }, 'service')).toBe('box')
  })

  it('never nests a Main Group', () => {
    const nodes = [node('group', 'main-group', { x: 0, y: 0 })]
    expect(findRegionForType(nodes, { x: 50, y: 50 }, 'main-group')).toBeUndefined()
  })

  it('skips regions without a measured size', () => {
    const nodes = [{ ...node('group', 'main-group', { x: 0, y: 0 }), measured: undefined }]
    expect(findRegionForType(nodes, { x: 50, y: 50 }, 'service')).toBeUndefined()
  })

  it('returns undefined outside every region', () => {
    const nodes = [node('group', 'main-group', { x: 0, y: 0 })]
    expect(findRegionForType(nodes, { x: 999, y: 999 }, 'service')).toBeUndefined()
  })
})
