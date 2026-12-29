import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import {
  Box,
  Boxes,
  Cloud,
  Database,
  DoorOpen,
  Gauge,
  Globe,
  HardDrive,
  MessageSquare,
  Network,
  Plus,
  Search,
  ShieldCheck,
  Shuffle,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { componentDescription } from '../lib/diagramAria'
import { isRegionType, type Component, type NodeType } from '../types'

export type SystemNodeModel = Node<
  Component & { onAddChild?: (parentId: string) => void; parentLabel?: string },
  'system'
>

interface NodeMeta {
  label: string
  icon: LucideIcon
  accent: string
  tag?: string
}

// Accents are colour tokens (src/index.css); the var() reference travels into
// inline styles/SVG styles and into --node-accent for the stylesheet.
export const NODE_META: Record<NodeType, NodeMeta> = {
  client: { label: 'Client', icon: Globe, accent: 'var(--color-node-client)' },
  cdn: { label: 'CDN', icon: Cloud, accent: 'var(--color-node-cdn)' },
  lb: { label: 'Load Balancer', icon: Shuffle, accent: 'var(--color-node-lb)' },
  gateway: { label: 'API Gateway', icon: DoorOpen, accent: 'var(--color-node-gateway)' },
  service: { label: 'Service', icon: Box, accent: 'var(--color-node-service)' },
  cache: { label: 'Cache', icon: Zap, accent: 'var(--color-node-cache)', tag: 'Redis' },
  sql: { label: 'SQL DB', icon: Database, accent: 'var(--color-node-sql)', tag: 'PostgreSQL' },
  nosql: { label: 'NoSQL DB', icon: Database, accent: 'var(--color-node-nosql)', tag: 'MongoDB' },
  queue: { label: 'Queue', icon: MessageSquare, accent: 'var(--color-node-queue)', tag: 'Kafka' },
  storage: { label: 'Object Storage', icon: HardDrive, accent: 'var(--color-node-storage)', tag: 'S3' },
  search: { label: 'Search', icon: Search, accent: 'var(--color-node-search)', tag: 'Elasticsearch' },
  auth: { label: 'Auth', icon: ShieldCheck, accent: 'var(--color-node-auth)' },
  'rate-limit': { label: 'Rate Limiter', icon: Gauge, accent: 'var(--color-node-rate-limit)' },
  container: { label: 'Container', icon: Boxes, accent: 'var(--color-node-container)' },
  'main-group': { label: 'Main Group', icon: Network, accent: 'var(--color-node-main-group)' },
}

export const NODE_TYPE_LIST = Object.keys(NODE_META) as NodeType[]

export function SystemNodeView({ data, selected }: NodeProps<SystemNodeModel>) {
  const meta = NODE_META[data.type]
  const Icon = meta.icon
  // Screen-reader description (ticket #13): what the Component is and where
  // it sits, plus the current selection state.
  const description = [
    componentDescription(data, data.parentLabel),
    ...(selected ? ['Selected'] : []),
  ].join('; ')

  // Region nodes (container / main-group): sized by the layout, children render inside.
  if (isRegionType(data.type)) {
    const label = (
      <>
        <Icon size={12} aria-hidden />
        <span className="truncate">{data.label}</span>
        {data.sublabel && <span className="truncate text-ink-subtle">· {data.sublabel}</span>}
      </>
    )

    if (data.type === 'main-group') {
      return (
        <div
          className={`sys-region sys-region--main-group${selected ? ' selected' : ''}`}
          style={{ ['--node-accent' as string]: meta.accent }}
        >
          <Handle type="target" position={Position.Top} className="sys-handle" isConnectable />
          <p className="sr-only">{description}</p>
          <div className="sys-region-header">
            {label}
            <button
              type="button"
              className="sys-region-add nodrag"
              title={`Add a service inside ${data.label}`}
              onClick={(event) => {
                event.stopPropagation()
                data.onAddChild?.(data.id)
              }}
            >
              <Plus size={11} />
            </button>
          </div>
          <Handle type="source" position={Position.Bottom} className="sys-handle" isConnectable />
        </div>
      )
    }

    return (
      <div
        className={`sys-region sys-region--container${selected ? ' selected' : ''}`}
        style={{ ['--node-accent' as string]: meta.accent }}
      >
        <Handle type="target" position={Position.Top} className="sys-handle" isConnectable />
        <p className="sr-only">{description}</p>
        <div className="sys-region-legend">{label}</div>
        <Handle type="source" position={Position.Bottom} className="sys-handle" isConnectable />
      </div>
    )
  }

  const tag = data.tag ?? meta.tag
  return (
    <div
      className={`sys-node${selected ? ' selected' : ''}`}
      style={{ ['--node-accent' as string]: meta.accent }}
    >
      <Handle type="target" position={Position.Top} className="sys-handle" isConnectable />
      <p className="sr-only">{description}</p>
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <div className="sys-node-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-md">
          <Icon size={16} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-13 font-medium text-ink-strong">{data.label}</span>
            {data.count != null && data.count > 1 && (
              <span className="shrink-0 rounded bg-surface-chip px-1 py-0.5 text-10 leading-none text-ink-muted">
                ×{data.count}
              </span>
            )}
          </div>
          {data.sublabel && <div className="truncate text-11 leading-tight text-ink-subtle">{data.sublabel}</div>}
        </div>
        {tag && (
          <span className="sys-node-tag shrink-0 rounded-full border px-1.5 py-0.5 text-9 font-medium leading-none">
            {tag}
          </span>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} className="sys-handle" isConnectable />
    </div>
  )
}
