import type { Component, DiagramDefinition, EdgeDef, Overlay, StateVar } from '../types'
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

// Pure derivation: definition + overlay + state -> visible graph.
// Edges only survive when both endpoints are visible (no dangling edges).
export function buildGraph(
  definition: DiagramDefinition,
  overlay: Overlay,
  state: StateValues,
): BuiltGraph {
  const states = [...definition.states, ...overlay.addedStates]
  const deleted = new Set(overlay.deletions)

  const nodes = [...definition.components, ...overlay.addedComponents]
    .map((c) => mergeUpdate(c, overlay.updates))
    .filter((c) => !deleted.has(c.id) && evaluateCondition(c.showIf, state))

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
