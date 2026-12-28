import { isRegionType, type Component, type DiagramDefinition, type EdgeDef, type Overlay, type StateVar } from '../types'
import { evaluateCondition, type StateValues } from './evaluate'

export interface BuiltGraph {
  nodes: Component[]
  edges: EdgeDef[]
  states: StateVar[]
}

function mergeUpdate<T extends { id: string }>(item: T, updates: Overlay['updates']): T {
  const update = updates[item.id]
  return update ? { ...item, ...update } : item
}

// Hierarchy rules: regular node -> container/group/none; container -> group/none;
// group -> none. Invalid parentId falls back to root (defensive).
function effectiveParentId(node: Component, byId: Map<string, Component>): string | undefined {
  const pid = node.parentId
  if (!pid) return undefined
  const parent = byId.get(pid)
  if (!parent || parent.id === node.id) return undefined
  if (isRegionType(node.type)) return parent.type === 'main-group' ? pid : undefined
  return isRegionType(parent.type) ? pid : undefined
}

// Pure derivation: definition + overlay + state -> visible graph.
// - a node is visible when its showIf passes AND every region ancestor is visible
// - an edge survives only when both endpoints are visible (no dangling edges)
export function buildGraph(
  definition: DiagramDefinition,
  overlay: Overlay,
  state: StateValues,
): BuiltGraph {
  const states = [...definition.states, ...overlay.addedStates]
  const deleted = new Set(overlay.deletions)

  const all = [...definition.components, ...overlay.addedComponents]
    .map((c) => mergeUpdate(c, overlay.updates))
    .filter((c) => !deleted.has(c.id))
  const byId = new Map(all.map((c) => [c.id, c]))

  const parentOf = new Map<string, string | undefined>()
  for (const c of all) parentOf.set(c.id, effectiveParentId(c, byId))

  const visibleCache = new Map<string, boolean>()
  const isVisible = (id: string): boolean => {
    const cached = visibleCache.get(id)
    if (cached !== undefined) return cached
    const node = byId.get(id)
    if (!node) return false
    let visible = evaluateCondition(node.showIf, state)
    const pid = parentOf.get(id)
    if (visible && pid) visible = isVisible(pid)
    visibleCache.set(id, visible)
    return visible
  }

  const nodes = all
    .filter((c) => isVisible(c.id))
    .map((c) => ({ ...c, parentId: parentOf.get(c.id) }))

  const visibleIds = new Set(nodes.map((c) => c.id))

  const edges = [...definition.edges, ...overlay.addedEdges]
    .map((e) => mergeUpdate(e, overlay.updates))
    .filter(
      (e) =>
        !deleted.has(e.id) &&
        evaluateCondition(e.showIf, state) &&
        visibleIds.has(e.source) &&
        visibleIds.has(e.target),
    )

  return { nodes, edges, states }
}

export function defaultStateValues(states: StateVar[]): StateValues {
  return Object.fromEntries(states.map((s) => [s.id, s.default]))
}
