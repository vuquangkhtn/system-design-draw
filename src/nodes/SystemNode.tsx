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
import { isRegionType, type Component, type NodeType } from '../types'

export type SystemNodeModel = Node<
  Component & { onAddChild?: (parentId: string) => void },
  'system'
>

interface NodeMeta {
  label: string
  icon: LucideIcon
  accent: string
  tag?: string
}

export const NODE_META: Record<NodeType, NodeMeta> = {
  client: { label: 'Client', icon: Globe, accent: '#94a3b8' },
  cdn: { label: 'CDN', icon: Cloud, accent: '#22d3ee' },
  lb: { label: 'Load Balancer', icon: Shuffle, accent: '#38bdf8' },
  gateway: { label: 'API Gateway', icon: DoorOpen, accent: '#a78bfa' },
  service: { label: 'Service', icon: Box, accent: '#60a5fa' },
  cache: { label: 'Cache', icon: Zap, accent: '#fb7185', tag: 'Redis' },
  sql: { label: 'SQL DB', icon: Database, accent: '#34d399', tag: 'PostgreSQL' },
  nosql: { label: 'NoSQL DB', icon: Database, accent: '#fbbf24', tag: 'MongoDB' },
  queue: { label: 'Queue', icon: MessageSquare, accent: '#c084fc', tag: 'Kafka' },
  storage: { label: 'Object Storage', icon: HardDrive, accent: '#2dd4bf', tag: 'S3' },
  search: { label: 'Search', icon: Search, accent: '#fb923c', tag: 'Elasticsearch' },
  auth: { label: 'Auth', icon: ShieldCheck, accent: '#4ade80' },
  'rate-limit': { label: 'Rate Limiter', icon: Gauge, accent: '#e879f9' },
  container: { label: 'Container', icon: Boxes, accent: '#a1a1aa' },
  'main-group': { label: 'Main Group', icon: Network, accent: '#818cf8' },
}

export const NODE_TYPE_LIST = Object.keys(NODE_META) as NodeType[]

export function SystemNodeView({ data, selected }: NodeProps<SystemNodeModel>) {
  const meta = NODE_META[data.type]
  const Icon = meta.icon

  // Region nodes (container / main-group): sized by the layout, children render inside.
  if (isRegionType(data.type)) {
    const label = (
      <>
        <Icon size={12} />
        <span className="truncate">{data.label}</span>
        {data.sublabel && <span className="truncate text-zinc-500">· {data.sublabel}</span>}
      </>
    )

    if (data.type === 'main-group') {
      return (
        <div
          className={`sys-region sys-region--main-group${selected ? ' selected' : ''}`}
          style={{ ['--accent' as string]: meta.accent }}
        >
          <Handle type="target" position={Position.Top} className="sys-handle" isConnectable />
          <div className="sys-region-header" style={{ color: meta.accent }}>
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
        style={{ ['--accent' as string]: meta.accent }}
      >
        <Handle type="target" position={Position.Top} className="sys-handle" isConnectable />
        <div className="sys-region-legend" style={{ color: meta.accent }}>
          {label}
        </div>
        <Handle type="source" position={Position.Bottom} className="sys-handle" isConnectable />
      </div>
    )
  }

  const tag = data.tag ?? meta.tag
  return (
    <div className={`sys-node${selected ? ' selected' : ''}`} style={{ ['--accent' as string]: meta.accent }}>
      <Handle type="target" position={Position.Top} className="sys-handle" isConnectable />
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md"
          style={{ background: `${meta.accent}1f`, color: meta.accent }}
        >
          <Icon size={16} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-medium text-zinc-100">{data.label}</span>
            {data.count != null && data.count > 1 && (
              <span className="shrink-0 rounded bg-zinc-800 px-1 py-0.5 text-[10px] leading-none text-zinc-400">
                ×{data.count}
              </span>
            )}
          </div>
          {data.sublabel && <div className="truncate text-[11px] leading-tight text-zinc-500">{data.sublabel}</div>}
        </div>
        {tag && (
          <span
            className="shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-medium leading-none"
            style={{ borderColor: `${meta.accent}44`, color: meta.accent, background: `${meta.accent}0d` }}
          >
            {tag}
          </span>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} className="sys-handle" isConnectable />
    </div>
  )
}
