import { BaseEdge, EdgeLabelRenderer, getBezierPath, type Edge, type EdgeProps } from '@xyflow/react'
import { Plus } from 'lucide-react'
import type { EdgeDef, EdgeDomain } from '../types'

export type SystemEdgeModel = Edge<EdgeDef & { onInsert?: (edgeId: string) => void }, 'system'>

// Edge conventions (VisualFlow-style): solid animated = sync call, dashed = async event,
// color-coded by domain.
export const DOMAIN_COLORS: Record<EdgeDomain, string> = {
  traffic: '#38bdf8',
  auth: '#34d399',
  data: '#a78bfa',
  events: '#fbbf24',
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
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
        >
          {def.label && (
            <span
              className="rounded-full px-1.5 py-0.5 text-[10px] leading-none"
              style={{ color, background: '#18181bd9', border: `1px solid ${color}44` }}
            >
              {def.label}
            </span>
          )}
          <button
            type="button"
            title="Insert a component into this flow"
            onClick={(event) => {
              event.stopPropagation()
              def.onInsert?.(id)
            }}
            className={`sys-edge-plus${selected ? ' is-active' : ''}`}
            style={{ color, borderColor: `${color}55`, background: '#18181bd9' }}
          >
            <Plus size={10} />
          </button>
        </div>
      </EdgeLabelRenderer>
    </>
  )
}
