import { graphlib, layout } from '@dagrejs/dagre'

// Fixed card size; SystemNode renders to match (see .sys-node width in index.css).
export const NODE_WIDTH = 220
export const NODE_HEIGHT = 64

export type XY = { x: number; y: number }

// dagre anchors nodes at center — React Flow anchors at top-left,
// so shift by half the node size (pattern from reactflow.dev dagre example).
export function computeLayout(
  nodes: readonly { id: string }[],
  edges: readonly { source: string; target: string }[],
): Map<string, XY> {
  const g = new graphlib.Graph()
  g.setGraph({ rankdir: 'TB', nodesep: 48, ranksep: 72, marginx: 24, marginy: 24 })
  g.setDefaultEdgeLabel(() => ({}))
  for (const node of nodes) g.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT })
  for (const edge of edges) g.setEdge(edge.source, edge.target)
  layout(g)

  const positions = new Map<string, XY>()
  for (const node of nodes) {
    const pos = g.node(node.id) as { x: number; y: number }
    positions.set(node.id, { x: pos.x - NODE_WIDTH / 2, y: pos.y - NODE_HEIGHT / 2 })
  }
  return positions
}
