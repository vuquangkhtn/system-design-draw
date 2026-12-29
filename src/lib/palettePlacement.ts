// Palette placement (ticket #10): shared nesting rules for every input path
// (tap at view centre, drag to a drop point, keyboard add). Pure logic so the
// rules are identical everywhere and unit-testable.
import { isRegionType, type NodeType } from '../types'

/** The node shape findRegionForType needs — React Flow nodes satisfy it. */
export interface PlacementNode {
  id: string
  type: NodeType
  parentId?: string
  /** Relative to the parent region (React Flow semantics). */
  position: { x: number; y: number }
  measured?: { width?: number; height?: number }
}

/** Absolute canvas coordinates of a node, walking the parent chain (the
 *  React Flow node objects carry parent-relative positions). */
export function absoluteNodePosition(
  node: PlacementNode,
  byId: Map<string, PlacementNode>,
): { x: number; y: number } {
  let { x, y } = node.position
  const seen = new Set<string>([node.id])
  let parent = node.parentId ? byId.get(node.parentId) : undefined
  while (parent && !seen.has(parent.id)) {
    seen.add(parent.id)
    x += parent.position.x
    y += parent.position.y
    parent = parent.parentId ? byId.get(parent.parentId) : undefined
  }
  return { x, y }
}

/**
 * The innermost Region (container or main group) containing `point`, under the
 * nesting rules: Main Groups are top-level; Containers sit only inside Main
 * Groups; other Components nest into the smallest region that contains them.
 */
export function findRegionForType(
  nodes: PlacementNode[],
  point: { x: number; y: number },
  type: NodeType,
): string | undefined {
  if (type === 'main-group') return undefined

  const byId = new Map(nodes.map((n) => [n.id, n]))
  let best: { id: string; area: number } | undefined
  for (const region of nodes) {
    if (!isRegionType(region.type)) continue
    // Containers cannot hold other containers — the only valid container
    // parent is a main-group.
    if (type === 'container' && region.type !== 'main-group') continue
    const width = region.measured?.width ?? 0
    const height = region.measured?.height ?? 0
    if (width === 0 || height === 0) continue
    const origin = absoluteNodePosition(region, byId)
    const within =
      point.x >= origin.x &&
      point.x <= origin.x + width &&
      point.y >= origin.y &&
      point.y <= origin.y + height
    if (!within) continue
    const area = width * height
    if (!best || area < best.area) best = { id: region.id, area }
  }
  return best?.id
}

/** Adapt React Flow nodes (parent-relative positions, data-wrapped) to the
 *  placement shape. */
export function toPlacementNodes(
  nodes: { id: string; data: { type: NodeType; parentId?: string }; position: { x: number; y: number }; measured?: { width?: number; height?: number } }[],
): PlacementNode[] {
  return nodes.map((n) => ({
    id: n.id,
    type: n.data.type,
    parentId: n.data.parentId,
    position: n.position,
    measured: n.measured,
  }))
}

/** Absolute origin of the region `parentId` names, or the canvas origin. */
export function parentOriginFor(nodes: PlacementNode[], parentId: string | undefined): { x: number; y: number } {
  if (!parentId) return { x: 0, y: 0 }
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const parent = byId.get(parentId)
  return parent ? absoluteNodePosition(parent, byId) : { x: 0, y: 0 }
}
