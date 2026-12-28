import { graphlib, layout } from '@dagrejs/dagre'
import { isRegionType, type Component, type EdgeDef } from '../types'

// Fixed card size; SystemNode renders to match (see .sys-node width in index.css).
export const NODE_WIDTH = 220
export const NODE_HEIGHT = 64

// Padding around children inside region nodes (extra top space for the label).
const REGION_PAD = {
  container: { top: 38, right: 26, bottom: 26, left: 26 },
  'main-group': { top: 56, right: 30, bottom: 30, left: 30 },
} as const

// Minimum region size when all children are hidden.
const EMPTY_REGION = { width: 240, height: 90 }

export type XY = { x: number; y: number }
export interface LayoutResult {
  /** Absolute (canvas) position per node id — children are parent.origin + relative. */
  positions: Map<string, XY>
  /** Computed size for region nodes; regular nodes are NODE_WIDTH x NODE_HEIGHT. */
  sizes: Map<string, { width: number; height: number }>
}

interface DagreItem {
  id: string
  width: number
  height: number
}

function runDagre(items: DagreItem[], edges: { source: string; target: string }[]): Map<string, XY> {
  const g = new graphlib.Graph()
  g.setGraph({ rankdir: 'TB', nodesep: 44, ranksep: 68, marginx: 8, marginy: 8 })
  g.setDefaultEdgeLabel(() => ({}))
  for (const item of items) g.setNode(item.id, { width: item.width, height: item.height })
  for (const edge of edges) g.setEdge(edge.source, edge.target)
  layout(g)

  const positions = new Map<string, XY>()
  for (const item of items) {
    const pos = g.node(item.id) as { x: number; y: number }
    positions.set(item.id, { x: pos.x - item.width / 2, y: pos.y - item.height / 2 })
  }
  return positions
}

function bbox(
  positions: Map<string, XY>,
  sizes: Map<string, { width: number; height: number }>,
): { width: number; height: number } {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [id, pos] of positions) {
    const size = sizes.get(id) ?? { width: NODE_WIDTH, height: NODE_HEIGHT }
    minX = Math.min(minX, pos.x)
    minY = Math.min(minY, pos.y)
    maxX = Math.max(maxX, pos.x + size.width)
    maxY = Math.max(maxY, pos.y + size.height)
  }
  if (minX === Infinity) return { ...EMPTY_REGION }
  return { width: maxX - minX, height: maxY - minY }
}

interface EdgeInfo {
  edge: EdgeDef
  sourceChain: string[]
  targetChain: string[]
}

/**
 * Cluster-aware layout for the subflow model.
 *
 * 1. containers: sub-dagre their direct children -> region size from the bbox
 * 2. groups: sub-dagre children (regular nodes + sized containers) -> size
 * 3. top level: dagre over roots + top-level regions (as sized proxies)
 *
 * An edge belongs to the layout of the lowest common region ancestor (LCA):
 * endpoints deeper inside map to their direct-child-of-LCA proxy. Edges with
 * no common region run in the top layout, endpoints mapped to their topmost
 * region ancestor (or self). Self-loops produced by proxying are dropped.
 */
export function computeLayout(nodes: Component[], edges: EdgeDef[]): LayoutResult {
  const sizes = new Map<string, { width: number; height: number }>()
  const positions = new Map<string, XY>()

  const byId = new Map(nodes.map((n) => [n.id, n]))
  const parentOf = new Map(nodes.map((n) => [n.id, n.parentId]))
  const chainOf = (id: string): string[] => {
    const chain = [id]
    let current = parentOf.get(id)
    while (current) {
      chain.push(current)
      current = parentOf.get(current)
    }
    return chain
  }

  const edgeInfos: EdgeInfo[] = edges.map((edge) => ({
    edge,
    sourceChain: chainOf(edge.source),
    targetChain: chainOf(edge.target),
  }))

  const lcaOf = (info: EdgeInfo): string | undefined => {
    const targetSet = new Set(info.targetChain)
    for (const id of info.sourceChain) {
      if (targetSet.has(id)) return id
    }
    return undefined
  }

  // Inner edges per region: both endpoints live inside that region.
  const innerEdges = new Map<string, EdgeInfo[]>()
  const outerEdges: EdgeInfo[] = []
  for (const info of edgeInfos) {
    const lca = lcaOf(info)
    if (lca && byId.get(lca) && isRegionType(byId.get(lca)!.type)) {
      const list = innerEdges.get(lca) ?? []
      list.push(info)
      innerEdges.set(lca, list)
    } else {
      outerEdges.push(info)
    }
  }

  // Maps an endpoint to its direct child of the given region (or itself).
  const directChildUnder = (chain: string[], regionId: string): string => {
    const index = chain.indexOf(regionId)
    return index > 0 ? chain[index - 1] : chain[0]
  }

  const sizeOf = (id: string): { width: number; height: number } =>
    sizes.get(id) ?? { width: NODE_WIDTH, height: NODE_HEIGHT }

  const emptyDagreEdges: { source: string; target: string }[] = []

  // 1. containers (never nested in containers) — children are regular nodes
  const containers = nodes.filter((n) => n.type === 'container')
  const containerRel = new Map<string, Map<string, XY>>() // containerId -> childId -> rel pos
  for (const container of containers) {
    const children = nodes.filter((n) => n.parentId === container.id && !isRegionType(n.type))
    const items: DagreItem[] = children.map((c) => ({ id: c.id, ...sizeOf(c.id) }))
    const childEdges = (innerEdges.get(container.id) ?? []).map((info) => ({
      source: info.edge.source,
      target: info.edge.target,
    }))
    const rel = runDagre(items, childEdges.length > 0 ? childEdges : emptyDagreEdges)
    const box = bbox(rel, sizes)
    const pad = REGION_PAD.container
    sizes.set(container.id, {
      width: box.width + pad.left + pad.right,
      height: box.height + pad.top + pad.bottom,
    })
    for (const [childId, pos] of rel) {
      rel.set(childId, { x: pos.x + pad.left, y: pos.y + pad.top })
    }
    containerRel.set(container.id, rel)
  }

  // 2. groups — children are regular nodes + sized containers
  const groupRel = new Map<string, Map<string, XY>>()
  for (const group of nodes.filter((n) => n.type === 'main-group')) {
    const children = nodes.filter((n) => n.parentId === group.id)
    const items: DagreItem[] = children.map((c) => ({ id: c.id, ...sizeOf(c.id) }))
    const childEdges = (innerEdges.get(group.id) ?? []).map((info) => ({
      source: directChildUnder(info.sourceChain, group.id),
      target: directChildUnder(info.targetChain, group.id),
    })).filter((e) => e.source !== e.target)
    const rel = runDagre(items, childEdges.length > 0 ? childEdges : emptyDagreEdges)
    const box = bbox(rel, sizes)
    const pad = REGION_PAD['main-group']
    sizes.set(group.id, {
      width: box.width + pad.left + pad.right,
      height: box.height + pad.top + pad.bottom,
    })
    for (const [childId, pos] of rel) {
      rel.set(childId, { x: pos.x + pad.left, y: pos.y + pad.top })
    }
    groupRel.set(group.id, rel)
  }

  // 3. top level — roots + top-level regions as sized proxies
  const topLevel = nodes.filter((n) => !n.parentId)
  const topItems: DagreItem[] = topLevel.map((n) => ({ id: n.id, ...sizeOf(n.id) }))
  // endpoint -> topmost ancestor region, or itself for root regular nodes
  const topProxy = (chain: string[]): string => {
    const top = chain[chain.length - 1]
    const topNode = byId.get(top)
    return topNode && isRegionType(topNode.type) ? top : chain[0]
  }
  const topEdges = outerEdges
    .map((info) => ({
      source: topProxy(info.sourceChain),
      target: topProxy(info.targetChain),
    }))
    .filter((e) => e.source !== e.target)
  const topPositions = runDagre(topItems, topEdges)

  // 4. resolve absolute positions — depth order: top level -> group children
  //    (incl. nested containers) -> container children
  for (const node of topLevel) {
    positions.set(node.id, topPositions.get(node.id) ?? { x: 0, y: 0 })
  }
  for (const [groupId, rel] of groupRel) {
    const groupPos = positions.get(groupId)
    if (!groupPos) continue
    for (const [childId, childPos] of rel) {
      positions.set(childId, { x: groupPos.x + childPos.x, y: groupPos.y + childPos.y })
    }
  }
  for (const [containerId, rel] of containerRel) {
    const containerPos = positions.get(containerId)
    if (!containerPos) continue
    for (const [childId, childPos] of rel) {
      positions.set(childId, { x: containerPos.x + childPos.x, y: containerPos.y + childPos.y })
    }
  }

  return { positions, sizes }
}
