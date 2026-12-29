import { BaseEdge, EdgeLabelRenderer, getBezierPath, type Edge, type EdgeProps } from '@xyflow/react'
import { Plus } from 'lucide-react'
import type { EdgeDef, EdgeDomain } from '../types'

export type SystemEdgeModel = Edge<EdgeDef & { onInsert?: (edgeId: string) => void }, 'system'>

// Edge conventions (VisualFlow-style): solid animated = sync call, dashed = async event,
// color-coded by domain. Colours are tokens (src/index.css); var() references
// resolve in inline styles and in the SVG style attributes React Flow uses.
export const DOMAIN_COLORS: Record<EdgeDomain, string> = {
  traffic: 'var(--color-domain-traffic)',
  auth: 'var(--color-domain-auth)',
  data: 'var(--color-domain-data)',
  events: 'var(--color-domain-events)',
}

export function SystemEdgeView({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
  markerEnd,
}: EdgeProps<SystemEdgeModel>) {
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })
  const def = data as EdgeDef & { onInsert?: (edgeId: string) => void }
  const color = DOMAIN_COLORS[def.domain]
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={{
          stroke: color,
          strokeWidth: selected ? 2.5 : 1.5,
          strokeDasharray: def.kind === 'async' ? '6 4' : undefined,
        }}
      />
      <EdgeLabelRenderer>
        <div
          className="nodrag nopan absolute flex items-center gap-1"
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`, ['--edge-color' as string]: color }}
        >
          {/* Domain as text (ticket #18): the domain is never conveyed by
              colour alone — every edge carries its domain word, kind keeps
              the solid/dashed distinction on the line itself. */}
          <span className="sys-edge-label rounded-full px-1.5 py-0.5 text-9 leading-none">{def.domain}</span>
          {def.label && <span className="sys-edge-label rounded-full px-1.5 py-0.5 text-10 leading-none">{def.label}</span>}
          <button
            type="button"
            title="Insert a component into this flow"
            aria-label="Insert a component into this flow"
            onClick={(event) => {
              event.stopPropagation()
              def.onInsert?.(id)
            }}
            className={`sys-edge-plus${selected ? ' is-active' : ''}`}
          >
            <Plus size={10} />
          </button>
        </div>
      </EdgeLabelRenderer>
    </>
  )
}
