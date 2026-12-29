// Accessible names and descriptions for the diagram itself (ticket #13).
// React Flow carries the name (node/edge `ariaLabel`); the description text
// for a Component is rendered inside the node by SystemNodeView.
import { NODE_META } from '../nodes/SystemNode'
import type { Component, EdgeDef } from '../types'

/** "Cache ×3, hot reads, inside Session Box" — what the Component is and
 *  where it sits. Only present parts are listed. */
export function componentDescription(component: Component, parentLabel?: string): string {
  const typeLabel = NODE_META[component.type].label
  const count = component.count != null && component.count > 1 ? ` ×${component.count}` : ''
  const parts: string[] = [typeLabel + count]
  if (component.sublabel) parts.push(component.sublabel)
  if (parentLabel) parts.push(`inside ${parentLabel}`)
  return parts.join(', ')
}

/** "shortlinks — API → DB (async, events)" — the edge name format from the
 *  accessibility spec. */
export function edgeName(edge: EdgeDef, sourceLabel: string, targetLabel: string): string {
  const label = edge.label ? `${edge.label} — ` : ''
  return `${label}${sourceLabel} → ${targetLabel} (${edge.kind}, ${edge.domain})`
}
