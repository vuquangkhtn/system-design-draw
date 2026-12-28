import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useNodesState,
  useEdgesState,
  type Connection,
  type EdgeTypes,
  type NodeTypes,
} from '@xyflow/react'
import { RotateCcw } from 'lucide-react'
import { buildGraph, defaultStateValues } from './lib/buildGraph'
import { computeLayout } from './lib/layout'
import { NODE_META, SystemNodeView, type SystemNodeModel } from './nodes/SystemNode'
import { DOMAIN_COLORS, SystemEdgeView, type SystemEdgeModel } from './nodes/edges'
import { PalettePanel, DRAG_TYPE } from './panels/PalettePanel'
import { ControlsPanel } from './panels/ControlsPanel'
import { PropertiesPanel } from './panels/PropertiesPanel'
import { ScenarioPanel } from './panels/ScenarioPanel'
import { urlShortener } from './scenarios/url-shortener'
import {
  EMPTY_OVERLAY,
  type Component,
  type Condition,
  type DiagramDefinition,
  type EdgeDef,
  type NodeType,
  type Overlay,
  type StateVar,
  type StateValues,
} from './types'

const nodeTypes: NodeTypes = { system: SystemNodeView }
const edgeTypes: EdgeTypes = { system: SystemEdgeView }

const uid = () => crypto.randomUUID().slice(0, 8)

type Selection = { kind: 'node' | 'edge'; id: string } | null

function Workspace({ definition }: { definition: DiagramDefinition }) {
  const [state, setState] = useState<StateValues>(() => defaultStateValues(definition.states))
  const [overlay, setOverlay] = useState<Overlay>(EMPTY_OVERLAY)
  const [selection, setSelection] = useState<Selection>(null)
  const [manualPositions, setManualPositions] = useState<Record<string, { x: number; y: number }>>({})

  const built = useMemo(() => buildGraph(definition, overlay, state), [definition, overlay, state])

  const [nodes, setNodes, onNodesChange] = useNodesState<SystemNodeModel>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<SystemEdgeModel>([])
  const nodesRef = useRef<SystemNodeModel[]>([])
  const edgesRef = useRef<SystemEdgeModel[]>([])
  nodesRef.current = nodes
  edgesRef.current = edges

  const { screenToFlowPosition, fitView } = useReactFlow()
  const builtRef = useRef(built)
  builtRef.current = built

  // "+" on an edge: insert a manual component mid-flow, rewire as two manual edges.
  const handleInsertEdge = useCallback((edgeId: string) => {
    const original = builtRef.current.edges.find((e) => e.id === edgeId)
    if (!original) return
    const newId = `c-${uid()}`
    setOverlay((current) => ({
      ...current,
      deletions: [...current.deletions, edgeId],
      addedComponents: [
        ...current.addedComponents,
        { id: newId, type: 'service', label: 'New Service', manual: true },
      ],
      addedEdges: [
        ...current.addedEdges,
        { id: `e-${uid()}`, source: original.source, target: newId, kind: original.kind, domain: original.domain, manual: true },
        { id: `e-${uid()}`, source: newId, target: original.target, kind: original.kind, domain: original.domain, manual: true },
      ],
    }))
  }, [])

  // Sync derived graph into React Flow. Relayout (dagre) when the visible node set
  // changes; otherwise keep positions/selection and just refresh data.
  useEffect(() => {
    const structureKey = built.nodes.map((n) => n.id).sort().join('|')
    const currentIds = nodesRef.current.map((n) => n.id).sort().join('|')
    const structureChanged = structureKey !== currentIds
    let nextNodes: SystemNodeModel[]
    if (structureChanged) {
      const layoutPositions = computeLayout(built.nodes, built.edges)
      nextNodes = built.nodes.map((c) => ({
        id: c.id,
        type: 'system' as const,
        data: c,
        position: manualPositions[c.id] ?? layoutPositions.get(c.id) ?? { x: 0, y: 0 },
      }))
      requestAnimationFrame(() => requestAnimationFrame(() => fitView({ padding: 0.18, duration: 350 })))
    } else {
      nextNodes = built.nodes.map((c) => {
        const current = nodesRef.current.find((n) => n.id === c.id)
        return current ? { ...current, data: c } : { id: c.id, type: 'system' as const, data: c, position: { x: 0, y: 0 } }
      })
    }
    setNodes(nextNodes)
    setEdges(
      built.edges.map((e) => {
        const current = edgesRef.current.find((x) => x.id === e.id)
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          type: 'system' as const,
          data: { ...e, onInsert: handleInsertEdge },
          animated: e.kind === 'sync',
          selected: current?.selected ?? false,
          markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: DOMAIN_COLORS[e.domain] },
        }
      }),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built, manualPositions, handleInsertEdge, fitView, setNodes, setEdges])

  const savePatch = useCallback((id: string, patch: Partial<Component> & Partial<EdgeDef>) => {
    setOverlay((current) => ({
      ...current,
      updates: { ...current.updates, [id]: { ...current.updates[id], ...patch } },
    }))
  }, [])

  const addStateVar = useCallback((stateVar: StateVar) => {
    setOverlay((current) => ({ ...current, addedStates: [...current.addedStates, stateVar] }))
    setState((current) => ({ ...current, [stateVar.id]: stateVar.default }))
  }, [])

  const deleteStateVar = useCallback((id: string) => {
    setOverlay((current) => ({ ...current, addedStates: current.addedStates.filter((s) => s.id !== id) }))
    setState((current) => {
      const { [id]: _removed, ...rest } = current
      return rest
    })
  }, [])

  const addComponent = useCallback((type: NodeType, position: { x: number; y: number }) => {
    const id = `c-${uid()}`
    setOverlay((current) => ({
      ...current,
      addedComponents: [...current.addedComponents, { id, type, label: NODE_META[type].label, manual: true }],
    }))
    setManualPositions((current) => ({ ...current, [id]: position }))
  }, [])

  const onConnect = useCallback((connection: Connection) => {
    if (!connection.source || !connection.target || connection.source === connection.target) return
    setOverlay((current) => ({
      ...current,
      addedEdges: [
        ...current.addedEdges,
        { id: `e-${uid()}`, source: connection.source!, target: connection.target!, kind: 'sync', domain: 'traffic', manual: true },
      ],
    }))
  }, [])

  const onNodesDelete = useCallback((deleted: SystemNodeModel[]) => {
    setOverlay((current) => ({ ...current, deletions: [...current.deletions, ...deleted.map((n) => n.id)] }))
  }, [])

  const onEdgesDelete = useCallback((deleted: SystemEdgeModel[]) => {
    setOverlay((current) => ({ ...current, deletions: [...current.deletions, ...deleted.map((e) => e.id)] }))
  }, [])

  const onSelectionChange = useCallback(({ nodes: sn, edges: se }: { nodes: SystemNodeModel[]; edges: SystemEdgeModel[] }) => {
    setSelection(se.length > 0 ? { kind: 'edge', id: se[0].id } : sn.length > 0 ? { kind: 'node', id: sn[0].id } : null)
  }, [])

  const onDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
  }, [])

  const onDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault()
      const type = event.dataTransfer.getData(DRAG_TYPE) as NodeType
      if (!(type in NODE_META)) return
      const position = screenToFlowPosition({ x: event.clientX, y: event.clientY })
      addComponent(type, position)
    },
    [screenToFlowPosition, addComponent],
  )

  const resetAll = useCallback(() => {
    setOverlay(EMPTY_OVERLAY)
    setManualPositions({})
    setState(defaultStateValues(definition.states))
  }, [definition])

  // How many conditions reference each state var (for safe-delete warnings).
  const refCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    const visit = (condition?: Condition) => {
      if (!condition) return
      if ('all' in condition) {
        condition.all.forEach(visit)
        return
      }
      counts[condition.var] = (counts[condition.var] ?? 0) + 1
    }
    const deleted = new Set(overlay.deletions)
    const merged = [
      ...[...definition.components, ...overlay.addedComponents],
      ...[...definition.edges, ...overlay.addedEdges],
    ]
      .filter((item) => !deleted.has(item.id))
      .map((item) => (overlay.updates[item.id] ? { ...item, ...overlay.updates[item.id] } : item))
    merged.forEach((item) => visit(item.showIf))
    return counts
  }, [definition, overlay])

  const editable = useMemo((): (Component | EdgeDef) | null => {
    if (!selection) return null
    if (overlay.deletions.includes(selection.id)) return null
    const pool: (Component | EdgeDef)[] =
      selection.kind === 'node'
        ? [...definition.components, ...overlay.addedComponents]
        : [...definition.edges, ...overlay.addedEdges]
    const raw = pool.find((item) => item.id === selection.id)
    if (!raw) return null
    const update = overlay.updates[selection.id]
    return update ? { ...raw, ...update } : raw
  }, [selection, definition, overlay])

  return (
    <div className="flex h-full">
      <aside className="flex w-80 shrink-0 flex-col gap-4 overflow-y-auto border-r border-zinc-800 bg-zinc-900/40 p-4">
        <header>
          <div className="text-[10px] font-semibold uppercase tracking-widest text-sky-400">System Design Flow</div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <h1 className="truncate text-lg font-semibold text-zinc-100">{definition.title}</h1>
            <button
              type="button"
              onClick={resetAll}
              title="Reset all edits and state values back to the scenario"
              className="flex shrink-0 items-center gap-1 rounded-md border border-zinc-700 px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:border-rose-700 hover:text-rose-300"
            >
              <RotateCcw size={12} /> Reset
            </button>
          </div>
        </header>

        <ScenarioPanel definition={definition} state={state} />

        <ControlsPanel
          states={built.states}
          values={state}
          refCounts={refCounts}
          onChange={(id, value) => setState((current) => ({ ...current, [id]: value }))}
          onAdd={addStateVar}
          onDelete={deleteStateVar}
        />

        <section>
          <h2 className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
            Components <span className="normal-case tracking-normal text-zinc-600">· drag onto canvas</span>
          </h2>
          <PalettePanel />
        </section>

        <PropertiesPanel selection={selection} editable={editable} states={built.states} onSave={savePatch} />
      </aside>

      <main className="relative min-w-0 flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodesDelete={onNodesDelete}
          onEdgesDelete={onEdgesDelete}
          onConnect={onConnect}
          onSelectionChange={onSelectionChange}
          onDrop={onDrop}
          onDragOver={onDragOver}
          deleteKeyCode={['Backspace', 'Delete']}
          minZoom={0.2}
          fitView
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} color="#3f3f46" />
          <Controls showInteractive={false} />
          <MiniMap
            pannable
            zoomable
            bgColor="#0c0c0e"
            maskColor="rgba(9,9,11,0.75)"
            nodeColor={(node) => NODE_META[(node.data as Component)?.type]?.accent ?? '#52525b'}
          />
        </ReactFlow>
      </main>
    </div>
  )
}

export default function App() {
  return (
    <ReactFlowProvider>
      <Workspace definition={urlShortener} />
    </ReactFlowProvider>
  )
}
