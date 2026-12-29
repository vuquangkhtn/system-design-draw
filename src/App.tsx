import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useNodesState,
  useEdgesState,
  type Connection,
  type EdgeTypes,
  type NodeChangeset,
  type NodeTypes,
} from '@xyflow/react'
import { Focus, Maximize, PanelLeftClose, PanelLeftOpen, PanelRightOpen, Redo2, Undo2 } from 'lucide-react'
import { announce } from './lib/announce'
import { applyDefinitionOverlay } from './lib/applyOverlay'
import { buildGraph, defaultStateValues } from './lib/buildGraph'
import { computeLayout } from './lib/layout'
import { NODE_META, SystemNodeView, type SystemNodeModel } from './nodes/SystemNode'
import { DOMAIN_COLORS, SystemEdgeView, type SystemEdgeModel } from './nodes/edges'
import { createEditHistory, endCoalesce, redo, recordChange, undo, type EditSnapshot } from './lib/editHistory'
import { edgeName } from './lib/diagramAria'
import { findRegionForType, parentOriginFor, toPlacementNodes } from './lib/palettePlacement'
import { SCHEMA_VERSION, clearSession, hasCheckpoint, loadCheckpoint, loadSession, sanitizeSession, saveCheckpoint, type StoredSession } from './lib/scenarioStorage'
import { dispatchShortcut, type ShortcutDef } from './lib/shortcuts'
import { useAutosave } from './lib/useAutosave'
import { ThemeToggle } from './theme/ThemeToggle'
import { useMediaQuery } from './lib/useMediaQuery'
import { FileBox, type CheckpointStatus } from './panels/FileBox'
import { PalettePanel } from './panels/PalettePanel'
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

// Actions the shortcut registry can trigger (ticket #21); the context ref in
// the Workspace keeps the registry bound once while reading current callbacks.
interface ShortcutContext {
  fit: () => void
  zoom: () => void
  toggleLeft: () => void
  toggleRight: () => void
  clear: () => void
}

const floatButtonClass =
  'flex h-7 w-7 items-center justify-center rounded-md border border-line-strong bg-surface text-ink-muted shadow-lg transition-colors hover:border-line-focus hover:text-ink'

function Workspace({ definition }: { definition: DiagramDefinition }) {
  // Autosave (ticket #24): the stored working session seeds the initial state
  // so a reload or tab eviction reopens exactly where the user left off.
  const restored = useMemo(() => {
    const raw = loadSession(definition.id)
    return raw ? sanitizeSession(raw, definition) : null
  }, [definition])
  const [state, setState] = useState<StateValues>(() => restored?.stateValues ?? defaultStateValues(definition.states))
  const [overlay, setOverlay] = useState<Overlay>(() => restored?.overlay ?? EMPTY_OVERLAY)
  const [selection, setSelection] = useState<{ kind: 'node' | 'edge'; id: string } | null>(null)
  const [manualPositions, setManualPositions] = useState<Record<string, { x: number; y: number }>>(
    () => restored?.manualPositions ?? {},
  )
  // Panel layout (ticket #9): below ~1280 CSS px the panels are overlay
  // drawers over a full-bleed canvas (at most one open); at 1280+ the
  // three-column layout is kept. View state only — never persisted, never
  // part of the edit overlay or undo history.
  const isDrawer = !useMediaQuery('(min-width: 1280px)')
  const [leftOpen, setLeftOpen] = useState(() => !isDrawer)
  const [rightOpen, setRightOpen] = useState(() => !isDrawer)
  const rightCollapseRef = useRef<HTMLButtonElement>(null)
  const rightOpenRef = useRef<HTMLButtonElement>(null)
  const leftCollapseRef = useRef<HTMLButtonElement>(null)
  const leftOpenRef = useRef<HTMLButtonElement>(null)

  // Crossing the breakpoint resets panel state: drawers start closed (canvas
  // full-bleed, at most one open), the three-column layout starts with both
  // panels open. Within a mode the user keeps control.
  useEffect(() => {
    setLeftOpen(!isDrawer)
    setRightOpen(!isDrawer)
  }, [isDrawer])

  const effectiveDefinition = useMemo(() => applyDefinitionOverlay(definition, overlay), [definition, overlay])
  const built = useMemo(() => buildGraph(effectiveDefinition, overlay, state), [effectiveDefinition, overlay, state])

  const [nodes, setNodes, onNodesChange] = useNodesState<SystemNodeModel>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<SystemEdgeModel>([])
  const nodesRef = useRef<SystemNodeModel[]>([])
  const edgesRef = useRef<SystemEdgeModel[]>([])
  nodesRef.current = nodes
  edgesRef.current = edges

  const { screenToFlowPosition, fitView } = useReactFlow()
  const builtRef = useRef(built)
  builtRef.current = built

  // Visible label of an element by id (undo labels, edge names).
  const labelOf = useCallback(
    (id: string): string => builtRef.current.nodes.find((n) => n.id === id)?.label ?? id,
    [],
  )
  // Field summary shared by the undo label and the coalescing key of a
  // field-edit change, so the two can never drift apart.
  const fieldChange = (prefix: string, keyPrefix: string, patch: object): { label: string; key: string } => {
    const fields = Object.keys(patch).sort().join(' + ')
    return { label: `${prefix} ${fields}`, key: `${keyPrefix}:${fields}` }
  }

  // Undo/redo (ticket #19): every mutation records the working session as it
  // was BEFORE the change; undo/redo swap whole snapshots. History lives in
  // memory only — it never enters autosave and never records selection,
  // panel/drawer state or pan/zoom. historyVersion only drives re-renders
  // for the toolbar's disabled states and tooltips.
  const historyRef = useRef(createEditHistory())
  const [, bumpHistory] = useReducer((version: number) => version + 1, 0)

  const snapshotNow = useCallback(
    (): EditSnapshot => ({ overlay, stateValues: state, manualPositions }),
    [overlay, state, manualPositions],
  )
  const commitBefore = useCallback(
    (label: string, coalesceKey?: string) => {
      recordChange(historyRef.current, snapshotNow(), label, coalesceKey)
      bumpHistory()
    },
    [snapshotNow],
  )

  const handleStateValueChange = useCallback(
    (id: string, value: number | boolean | string) => {
      const label = builtRef.current.states.find((s) => s.id === id)?.label ?? id
      commitBefore(`set ${label}`, `state:${id}`)
      setState((current) => ({ ...current, [id]: value }))
    },
    [commitBefore],
  )

  // A blur ends the current typing session, so returning to the same field
  // later starts a fresh undo step (ticket #19 coalescing rules).
  const endEditSession = useCallback(() => {
    endCoalesce(historyRef.current)
    bumpHistory()
  }, [])

  const applySnapshot = useCallback((snapshot: EditSnapshot) => {
    setOverlay(snapshot.overlay)
    setState(snapshot.stateValues)
    setManualPositions(snapshot.manualPositions)
    // A restored snapshot can move elements back (undoing a drag or a
    // keyboard nudge). The sync effect only re-derives positions on a
    // structural change, so live node positions are applied here.
    setNodes((current) =>
      current.map((n) => {
        const position = snapshot.manualPositions[n.id]
        return position ? { ...n, position } : n
      }),
    )
  }, [])

  const undoLast = useCallback(() => {
    const entry = undo(historyRef.current, snapshotNow())
    if (!entry) return
    applySnapshot(entry.snapshot)
    bumpHistory()
    announce(`Undid: ${entry.label}`)
  }, [snapshotNow, applySnapshot])

  const redoLast = useCallback(() => {
    const entry = redo(historyRef.current, snapshotNow())
    if (!entry) return
    applySnapshot(entry.snapshot)
    bumpHistory()
    announce(`Redid: ${entry.label}`)
  }, [snapshotNow, applySnapshot])

  // Mod+Z undoes, Mod+Shift+Z (and Ctrl+Y) redoes. Text fields keep the
  // browser's native undo — shortcuts are never intercepted there.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return
      const key = event.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      ) {
        return
      }
      event.preventDefault()
      if (key === 'y' || event.shiftKey) redoLast()
      else undoLast()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [undoLast, redoLast])

  // ---- Shortcut registry (ticket #21) ------------------------------------
  // One registry drives every shortcut; the help overlay (#26) renders from
  // it and later tickets register into it. Shift+1/Shift+2 are canvas-scoped
  // (WCAG 2.1.4 "active only on focus"); the panel toggles are global with
  // the Alt modifier, avoiding browser-reserved combinations.
  const shortcutContextRef = useRef<ShortcutContext>({
    fit: () => {},
    zoom: () => {},
    toggleLeft: () => {},
    toggleRight: () => {},
    clear: () => {},
  })

  const fitToContent = useCallback(() => {
    // Only once the nodes are measured — the known Fit View quirk is that a
    // bare fitView can run before Region sizes exist and move nothing.
    requestAnimationFrame(() => requestAnimationFrame(() => fitView({ padding: 0.18, duration: 350 })))
  }, [fitView])

  const zoomToSelection = useCallback(() => {
    if (!selection || selection.kind !== 'node') return
    fitView({ nodes: [{ id: selection.id }], padding: 0.3, duration: 350 })
  }, [fitView, selection])

  useEffect(() => {
    const shortcuts: ShortcutDef<ShortcutContext>[] = [
      { id: 'view.fit', keys: 'Shift+1', scope: 'canvas', label: 'Fit the view', run: (c) => c.fit() },
      { id: 'view.zoom-selection', keys: 'Shift+2', scope: 'canvas', label: 'Zoom to the selection', run: (c) => c.zoom() },
      {
        id: 'panel.left',
        keys: 'Alt+1',
        scope: 'global',
        label: 'Toggle the Components palette',
        run: (c) => c.toggleLeft(),
      },
      {
        id: 'panel.right',
        keys: 'Alt+2',
        scope: 'global',
        label: 'Toggle the Scenario panel',
        run: (c) => c.toggleRight(),
      },
      { id: 'view.escape', keys: 'Escape', scope: 'canvas', label: 'Clear the selection', run: (c) => c.clear() },
    ]
    const onKeyDown = (event: KeyboardEvent) => {
      dispatchShortcut(shortcuts, shortcutContextRef.current, event)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Node drags must survive a reload: record each finished move as a manual
  // position so autosave stores it (and relayouts keep it).
  const handleNodesChange = useCallback(
    (changes: NodeChangeset<SystemNodeModel>) => {
      onNodesChange(changes)
      const settled = changes
        .getByType('position')
        .flatMap((change) => (change.position && !change.dragging ? [{ id: change.id, position: change.position }] : []))
      if (settled.length > 0) {
        for (const move of settled) {
          const label = builtRef.current.nodes.find((n) => n.id === move.id)?.label ?? move.id
          commitBefore(`move ${label}`, `move:${move.id}`)
        }
        setManualPositions((current) => {
          const next = { ...current }
          for (const change of settled) next[change.id] = change.position
          return next
        })
      }
    },
    [onNodesChange, commitBefore],
  )

  // "+" on an edge: insert a manual component mid-flow, rewire as two manual edges.
  const handleInsertEdge = useCallback(
    (edgeId: string) => {
    const original = builtRef.current.edges.find((e) => e.id === edgeId)
    if (!original) return
    commitBefore('insert a Service into the flow')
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
    },
    [commitBefore],
  )

  // position === null: let dagre place the node (e.g. "+" inside a group).
  // Returns the new id so callers can select the Component right away.
  const addComponent = useCallback(
    (type: NodeType, position: { x: number; y: number } | null, parentId?: string) => {
      commitBefore(`add ${NODE_META[type].label}`)
      const id = `c-${uid()}`
      setOverlay((current) => ({
        ...current,
        addedComponents: [
          ...current.addedComponents,
          { id, type, label: NODE_META[type].label, parentId, manual: true },
        ],
      }))
      if (position) setManualPositions((current) => ({ ...current, [id]: position }))
      return id
    },
    [commitBefore],
  )

  const handleAddChild = useCallback(
    (parentId: string) => addComponent('service', null, parentId),
    [addComponent],
  )

  // Debounced autosave of every user change (ticket #24). Storage failures
  // are surfaced on the status chip and announced — never silent. The session
  // is memoized: a fresh object every render would re-arm the debounce timer
  // indefinitely (the canvas re-renders during RF animations).
  const autosaveSession = useMemo<StoredSession>(
    () => ({ version: SCHEMA_VERSION, overlay, stateValues: state, manualPositions }),
    [overlay, state, manualPositions],
  )
  const saveStatus = useAutosave(definition.id, autosaveSession)


  // Component added from the palette and awaiting its selection highlight
  // (the RF node it names only exists after the sync below ran once). The TTL
  // guards against RF's spurious empty-selection events, which fire at
  // engine-dependent moments during the graph sync (Linux WebKit delivers
  // them after the sync; macOS before it).
  const pendingSelectRef = useRef<{ id: string; until: number } | null>(null)

  // Sync derived graph into React Flow. Relayout (dagre, cluster-aware) when the
  // visible node set or nesting changes; otherwise keep positions and refresh data.
  useEffect(() => {
    const structureKey = built.nodes.map((n) => `${n.id}:${n.parentId ?? ''}`).sort().join('|')
    const currentKey = nodesRef.current.map((n) => `${n.id}:${(n.data as Component).parentId ?? ''}`).sort().join('|')
    const structureChanged = structureKey !== currentKey
    const pending = pendingSelectRef.current?.id ?? null
    let nextNodes: SystemNodeModel[]
    // Accessible names (ticket #13): nodes are named by their label, edges by
    // "label — Source → Target (kind, domain)"; edge labels need the visible
    // node labels.
    const labelById = new Map(built.nodes.map((n) => [n.id, n.label]))
    // Flat DOM, hierarchical tree (ticket #13): regions aria-own their
    // children; each node wrapper carries the stable id being referenced.
    const childrenOf = new Map<string, string[]>()
    for (const node of built.nodes) {
      if (!node.parentId) continue
      childrenOf.set(node.parentId, [...(childrenOf.get(node.parentId) ?? []), `system-node-${node.id}`])
    }
    const nodeDomAttributes = (node: Component) =>
      ({
        id: `system-node-${node.id}`,
        ...(childrenOf.has(node.id) ? { 'aria-owns': childrenOf.get(node.id)!.join(' ') } : {}),
      } satisfies { id: string; 'aria-owns'?: string })
    if (structureChanged) {
      const { positions, sizes } = computeLayout(built.nodes, built.edges)
      nextNodes = built.nodes.map((c) => {
        const size = sizes.get(c.id)
        // Layout returns absolute coords; React Flow expects child positions
        // relative to their region parent.
        const abs = positions.get(c.id) ?? { x: 0, y: 0 }
        const parentAbs = c.parentId ? positions.get(c.parentId) : undefined
        const relative = parentAbs ? { x: abs.x - parentAbs.x, y: abs.y - parentAbs.y } : abs
        return {
          id: c.id,
          type: 'system' as const,
          data: { ...c, onAddChild: handleAddChild, parentLabel: c.parentId ? labelById.get(c.parentId) : undefined },
          position: manualPositions[c.id] ?? relative,
          parentId: c.parentId,
          extent: c.parentId ? ('parent' as const) : undefined,
          selected: c.id === pending,
          ariaLabel: c.label,
          domAttributes: nodeDomAttributes(c),
          ...(size ? { style: { width: size.width, height: size.height } } : {}),
        }
      })
      requestAnimationFrame(() => requestAnimationFrame(() => fitView({ padding: 0.18, duration: 350 })))
    } else {
      nextNodes = built.nodes.map((c) => {
        const current = nodesRef.current.find((n) => n.id === c.id)
        const parentLabel = c.parentId ? labelById.get(c.parentId) : undefined
        return current
          ? { ...current, data: { ...c, onAddChild: handleAddChild, parentLabel }, selected: c.id === pending || current.selected, ariaLabel: c.label, domAttributes: nodeDomAttributes(c) }
          : { id: c.id, type: 'system' as const, data: { ...c, onAddChild: handleAddChild, parentLabel }, position: { x: 0, y: 0 }, selected: c.id === pending, ariaLabel: c.label, domAttributes: nodeDomAttributes(c) }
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
          ariaLabel:
            edgeName(e, labelById.get(e.source) ?? e.source, labelById.get(e.target) ?? e.target) +
            (current?.selected ? ' (selected)' : ''),
          focusable: true,
          markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: DOMAIN_COLORS[e.domain] },
        }
      }),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // `selection` keeps the edges' "(selected)" name suffix fresh.
  }, [built, manualPositions, selection, handleInsertEdge, handleAddChild, fitView, setNodes, setEdges])

  const savePatch = useCallback((id: string, patch: Partial<Component> & Partial<EdgeDef>) => {
    const { label, key } = fieldChange('edit', `edit:${id}`, patch)
    commitBefore(label, key)
    setOverlay((current) => ({
      ...current,
      updates: { ...current.updates, [id]: { ...current.updates[id], ...patch } },
    }))
  }, [commitBefore, fieldChange])

  const addStateVar = useCallback((stateVar: StateVar) => {
    commitBefore(`add State variable '${stateVar.label}'`)
    setOverlay((current) => ({ ...current, addedStates: [...current.addedStates, stateVar] }))
    setState((current) => ({ ...current, [stateVar.id]: stateVar.default }))
  }, [])

  const deleteStateVar = useCallback((id: string) => {
    const label = builtRef.current.states.find((s) => s.id === id)?.label ?? id
    commitBefore(`delete State variable '${label}'`)
    setOverlay((current) => ({ ...current, addedStates: current.addedStates.filter((s) => s.id !== id) }))
    setState((current) => {
      const { [id]: _removed, ...rest } = current
      return rest
    })
  }, [])

  const onConnect = useCallback((connection: Connection) => {
    if (!connection.source || !connection.target || connection.source === connection.target) return
    commitBefore(`connect ${labelOf(connection.source)} → ${labelOf(connection.target)}`)
    setOverlay((current) => ({
      ...current,
      addedEdges: [
        ...current.addedEdges,
        { id: `e-${uid()}`, source: connection.source!, target: connection.target!, kind: 'sync', domain: 'traffic', manual: true },
      ],
    }))
  }, [commitBefore, labelOf])

  // Connect without dragging (ticket #14): the keyboard twin of the
  // handle-to-handle drag, driven from the Properties panel.
  const connectFromSelection = useCallback(
    (targetId: string) => {
      if (!selection || selection.kind !== 'node' || selection.id === targetId) return
      const labelOf = (id: string) => builtRef.current.nodes.find((n) => n.id === id)?.label ?? id
      commitBefore(`connect ${labelOf(selection.id)} → ${labelOf(targetId)}`)
      setOverlay((current) => ({
        ...current,
        addedEdges: [
          ...current.addedEdges,
          { id: `e-${uid()}`, source: selection.id, target: targetId, kind: 'sync', domain: 'traffic', manual: true },
        ],
      }))
      announce(`Connected ${labelOf(selection.id)} to ${labelOf(targetId)}`)
    },
    [selection, commitBefore],
  )

  // Arrow keys nudge the selected Component (ticket #14) — the non-drag way
  // to move. Shift takes the larger step; the move is one undoable step and
  // lands in manualPositions so it survives relayouts, exactly like a drag.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.key.startsWith('Arrow') || !selection || selection.kind !== 'node') return
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return
      }
      // Only when the keyboard focus is inside the canvas.
      if (!target || !target.closest('.react-flow')) return
      const node = nodesRef.current.find((n) => n.id === selection.id)
      if (!node) return
      event.preventDefault()
      const step = event.shiftKey ? 50 : 10
      const dx = event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0
      const dy = event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0
      const label = builtRef.current.nodes.find((n) => n.id === selection.id)?.label ?? selection.id
      commitBefore(`move ${label}`, `move:${selection.id}`)
      const position = { x: node.position.x + dx, y: node.position.y + dy }
      setNodes((current) => current.map((n) => (n.id === selection.id ? { ...n, position } : n)))
      setManualPositions((current) => ({ ...current, [selection.id]: position }))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selection, commitBefore, setNodes])

  // Focus is never lost after a structural change (ticket #14): when the
  // removed element held focus, RF drops it to <body> — hand it to a
  // surviving neighbour (the first remaining node) or the canvas itself.
  const keepFocusInCanvas = useCallback(() => {
    requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body && document.activeElement !== document.documentElement) {
        return
      }
      const target = document.querySelector<HTMLElement>('.react-flow__node') ?? document.querySelector<HTMLElement>('.react-flow')
      target?.focus()
    })
  }, [])

  // Deleting a container/group cascades to its descendants.
  const onNodesDelete = useCallback((deleted: SystemNodeModel[]) => {
    const ids = new Set(deleted.map((n) => n.id))
    let changed = true
    while (changed) {
      changed = false
      for (const c of builtRef.current.nodes) {
        if (c.parentId && ids.has(c.parentId) && !ids.has(c.id)) {
          ids.add(c.id)
          changed = true
        }
      }
    }
    const labels = builtRef.current.nodes
      .filter((n) => ids.has(n.id))
      .map((n) => `${NODE_META[n.type].label} '${n.label}'`)
      .join(', ')
    commitBefore(labels ? `delete ${labels}` : 'delete')
    setOverlay((current) => ({ ...current, deletions: [...current.deletions, ...ids] }))
    keepFocusInCanvas()
  }, [commitBefore])

  const onEdgesDelete = useCallback((deleted: SystemEdgeModel[]) => {
    const labels = deleted
      .map((e) => (e.data ? edgeName(e.data, labelOf(e.source), labelOf(e.target)) : 'connection'))
      .join(', ')
    commitBefore(labels ? `delete connection ${labels}` : 'delete connection')
    setOverlay((current) => ({ ...current, deletions: [...current.deletions, ...deleted.map((e) => e.id)] }))
    keepFocusInCanvas()
  }, [commitBefore, labelOf])

  // Right panel toggle (ticket #8): collapsing hands keyboard focus to the
  // floating open button on the canvas; opening hands it back into the panel.
  // Drawer mode (ticket #9) enforces one drawer at a time and hands focus
  // through the same controls.
  const collapseRightPanel = useCallback(() => {
    setRightOpen(false)
    requestAnimationFrame(() => requestAnimationFrame(() => rightOpenRef.current?.focus()))
  }, [])

  const openRightPanel = useCallback(() => {
    setRightOpen(true)
    if (isDrawer) setLeftOpen(false)
    requestAnimationFrame(() => requestAnimationFrame(() => rightCollapseRef.current?.focus()))
  }, [isDrawer])

  const collapseLeftPanel = useCallback(() => {
    setLeftOpen(false)
    if (isDrawer) {
      requestAnimationFrame(() => requestAnimationFrame(() => leftOpenRef.current?.focus()))
    }
  }, [isDrawer])

  const openLeftPanel = useCallback(() => {
    setLeftOpen(true)
    if (isDrawer) setRightOpen(false)
    requestAnimationFrame(() => requestAnimationFrame(() => leftCollapseRef.current?.focus()))
  }, [isDrawer])

  // Escape closes the open drawer and returns focus to its toggle (ticket
  // #9). Text fields keep their own Escape semantics (cancel editing).
  useEffect(() => {
    if (!isDrawer) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || (!leftOpen && !rightOpen)) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      ) {
        return
      }
      const closingLeft = leftOpen
      setLeftOpen(false)
      setRightOpen(false)
      requestAnimationFrame(() => {
        const toggle = closingLeft ? leftOpenRef.current : rightOpenRef.current
        toggle?.focus()
      })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isDrawer, leftOpen, rightOpen])

  // Tapping or clicking the canvas outside a drawer closes it.
  const onPaneClick = useCallback(() => {
    if (isDrawer) {
      setLeftOpen(false)
      setRightOpen(false)
    }
  }, [isDrawer])

  const onSelectionChange = useCallback(({ nodes: sn, edges: se }: { nodes: SystemNodeModel[]; edges: SystemEdgeModel[] }) => {
    const next: { kind: 'node' | 'edge'; id: string } | null =
      se.length > 0 ? { kind: 'edge', id: se[0].id } : sn.length > 0 ? { kind: 'node', id: sn[0].id } : null
    // An empty RF selection within the add window is spurious — it fires mid
    // graph-sync after a programmatic selection, at engine-dependent moments.
    if (!next) {
      const pending = pendingSelectRef.current
      if (pending && pending.id === selection?.id && Date.now() < pending.until) return
    }
    setSelection(next)
    // Selecting a diagram element while the panel is collapsed brings it back
    // showing the Properties view (ticket #8). If focus sits on the floating
    // open button — i.e. the collapse was button-driven — that button is about
    // to unmount, so hand focus to the panel's collapse control instead of
    // letting it drop to <body>.
    if (next) {
      const focusWasOnFloatingButton = document.activeElement === rightOpenRef.current
      setRightOpen(true)
      if (isDrawer) setLeftOpen(false)
      if (focusWasOnFloatingButton) {
        requestAnimationFrame(() => requestAnimationFrame(() => rightCollapseRef.current?.focus()))
      }
    }
  }, [isDrawer])

  // Close button on the properties panel: clear RF selection so the scenario
  // panel slides back in.
  const clearSelection = useCallback(() => {
    setNodes((current) => current.map((n) => (n.selected ? { ...n, selected: false } : n)))
    setEdges((current) => current.map((e) => (e.selected ? { ...e, selected: false } : e)))
    setSelection(null)
  }, [setNodes, setEdges])

  // Palette placement (ticket #10): one entry point for every input path.
  // point === null adds at the centre of the current view; otherwise the
  // Component lands at the drop point — same nesting rules for both.
  const canvasRef = useRef<HTMLDivElement>(null)
  const handlePaletteAdd = useCallback(
    (type: NodeType, point: { x: number; y: number } | null) => {
      const bounds = canvasRef.current?.getBoundingClientRect()
      const screen = point ?? (bounds ? { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 } : null)
      if (!screen) return
      const flowPos = screenToFlowPosition(screen)
      const placementNodes = toPlacementNodes(nodesRef.current)
      const parentId = findRegionForType(placementNodes, flowPos, type)
      const parentOrigin = parentOriginFor(placementNodes, parentId)
      const position = parentId
        ? { x: flowPos.x - parentOrigin.x, y: flowPos.y - parentOrigin.y }
        : flowPos

      const id = addComponent(type, position, parentId)
      // Select the new Component and show the Properties panel (the RF node
      // only exists after the graph sync, which applies pendingSelectRef).
      pendingSelectRef.current = { id, until: Date.now() + 1500 }
      setSelection({ kind: 'node', id })
      setRightOpen(true)
      if (isDrawer) setLeftOpen(false)
    },
    [screenToFlowPosition, addComponent, isDrawer],
  )

  // ---- File box (ticket #25) ----------------------------------------------
  // Save/Load manage the explicit checkpoint; Reset reverts the working
  // session (checkpoint kept); Clear blanks the diagram. Every destructive
  // action confirms first and lands as one undoable step, announced.
  const [checkpointExists, setCheckpointExists] = useState(() => hasCheckpoint(definition.id))
  const [checkpointStatus, setCheckpointStatus] = useState<CheckpointStatus>('idle')

  const saveCheckpointNow = useCallback(() => {
    if (!saveCheckpoint(definition.id, { ...snapshotNow(), version: SCHEMA_VERSION })) {
      setCheckpointStatus('error')
      announce('Save failed — changes are not being stored (private mode or full storage?)')
      return
    }
    setCheckpointExists(true)
    setCheckpointStatus('saved')
    announce('Saved')
  }, [definition, snapshotNow])

  const loadCheckpointNow = useCallback(() => {
    const checkpoint = loadCheckpoint(definition.id)
    if (!checkpoint) return
    const confirmed = window.confirm('Replace the current work with the saved checkpoint?')
    if (!confirmed) return
    commitBefore('load checkpoint')
    applySnapshot(sanitizeSession(checkpoint, definition))
    announce('Loaded the saved checkpoint')
  }, [definition, commitBefore, applySnapshot])

  const resetAll = useCallback(() => {
    const confirmed = window.confirm('Reset all edits and state values back to the scenario?')
    if (!confirmed) return
    commitBefore('reset')
    clearSession(definition.id)
    setOverlay(EMPTY_OVERLAY)
    setManualPositions({})
    setState(defaultStateValues(definition.states))
    announce('Reset to the scenario')
    // Reset keeps the checkpoint (ticket #25): it stays loadable.
    setCheckpointExists(hasCheckpoint(definition.id))
  }, [definition, commitBefore])

  const clearDiagram = useCallback(() => {
    const confirmed = window.confirm('Remove every Region, Component and connection? Notes and state variables are kept.')
    if (!confirmed) return
    commitBefore('clear the diagram')
    setOverlay((current) => ({
      ...current,
      deletions: [...current.deletions, ...builtRef.current.nodes.map((n) => n.id), ...builtRef.current.edges.map((e) => e.id)],
      addedComponents: [],
      addedEdges: [],
    }))
    announce('Cleared the diagram')
  }, [commitBefore])

  // Scenario CRUD callbacks (right panel) — all go through the overlay.
  const updateDefinition = useCallback((patch: { title?: string; description?: string }) => {
    const { label, key } = fieldChange('edit', 'scenario', patch)
    commitBefore(label, key)
    setOverlay((current) => ({ ...current, definitionUpdates: { ...current.definitionUpdates, ...patch } }))
  }, [commitBefore, fieldChange])

  const addNote = useCallback((draft: { text: string; condition?: Condition }) => {
    commitBefore('add note')
    setOverlay((current) => ({
      ...current,
      addedNotes: [...current.addedNotes, { id: `n-${uid()}`, text: draft.text, condition: draft.condition }],
    }))
  }, [commitBefore])

  const updateNote = useCallback((id: string, patch: Partial<Component> & { text?: string; condition?: Condition }) => {
    const { label, key } = fieldChange('edit note', `note:${id}`, patch)
    commitBefore(label, key)
    setOverlay((current) => ({
      ...current,
      noteUpdates: { ...current.noteUpdates, [id]: { ...current.noteUpdates[id], ...patch } },
    }))
  }, [commitBefore, fieldChange])

  const deleteNote = useCallback((id: string) => {
    commitBefore('delete note')
    setOverlay((current) => ({ ...current, noteDeletions: [...current.noteDeletions, id] }))
  }, [commitBefore])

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

  const parentCandidates = useMemo((): { id: string; label: string }[] => {
    if (!editable || !('type' in editable) || editable.type === 'main-group') return []
    const wanted = editable.type === 'container' ? ['main-group'] : ['container', 'main-group']
    return built.nodes
      .filter((n) => wanted.includes(n.type) && n.id !== editable.id)
      .map((n) => ({ id: n.id, label: n.label }))
  }, [editable, built.nodes])

  // Connect-to candidates (ticket #14): every other Component — the keyboard
  // path can reach any node a handle drag could.
  const connectCandidates = useMemo((): { id: string; label: string }[] => {
    if (!selection || selection.kind !== 'node') return []
    return built.nodes.filter((n) => n.id !== selection.id).map((n) => ({ id: n.id, label: n.label }))
  }, [selection, built.nodes])

  // The context is refreshed each render so the once-bound registry always
  // runs the current callbacks.
  shortcutContextRef.current = {
    fit: fitToContent,
    zoom: zoomToSelection,
    toggleLeft: leftOpen ? collapseLeftPanel : openLeftPanel,
    toggleRight: rightOpen ? collapseRightPanel : openRightPanel,
    clear: clearSelection,
  }

  return (
    <div className="relative flex h-full">
      {/* Left panel: controls / palette / properties. Drawer mode (below
          1280px, ticket #9): an overlay sliding over the full-bleed canvas. */}
      <aside
        aria-label="Components palette"
        className={
          isDrawer
            ? `absolute inset-y-0 left-0 z-20 w-80 border-r border-line bg-surface/40 shadow-lg ${leftOpen ? '' : 'hidden'}`
            : `h-full shrink-0 overflow-hidden bg-surface/40 transition-all duration-300 ${leftOpen ? 'w-80 border-r border-line' : 'w-0'}`
        }
      >
        <div className="flex h-full w-80 flex-col gap-4 overflow-y-auto p-4">
          <header className="flex items-center justify-between">
            <div className="text-10 font-semibold uppercase tracking-widest text-accent">System Design Flow</div>
            <button
              type="button"
              ref={leftCollapseRef}
              onClick={collapseLeftPanel}
              title="Collapse panel"
              aria-label="Collapse panel"
              className="tap-target hit-44 rounded-md p-1 text-ink-subtle hover:text-ink-hover"
            >
              <PanelLeftClose size={13} />
            </button>
          </header>

          <PalettePanel onAdd={handlePaletteAdd} />

          {/* File box (ticket #25): the data actions, directly below the
              Components box — inside the left drawer on narrow screens. */}
          <FileBox
            checkpointExists={checkpointExists}
            status={checkpointStatus}
            onSave={saveCheckpointNow}
            onLoad={loadCheckpointNow}
            onReset={resetAll}
            onClear={clearDiagram}
          />
        </div>
      </aside>

      {/* Canvas */}
      <main ref={canvasRef} aria-label="Diagram canvas" className="relative min-w-0 flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={handleNodesChange}
          onEdgesChange={onEdgesChange}
          onNodesDelete={onNodesDelete}
          onEdgesDelete={onEdgesDelete}
          onConnect={onConnect}
          onSelectionChange={onSelectionChange}
          onPaneClick={onPaneClick}
          // React Flow's own double-click zoom reads as an accidental zoom on
          // iPad (ticket #23); pinch on the pane is the zoom gesture.
          zoomOnDoubleClick={false}
          ariaLabelConfig={{
            'node.a11yDescription.default':
              'Press Enter to select. Arrow keys move the Component. Press Delete to remove it; Escape cancels.',
            'edge.a11yDescription.default':
              'Press Enter to select the connection. Press Delete to remove it; Escape cancels.',
          }}
          deleteKeyCode={['Backspace', 'Delete']}
          minZoom={0.1}
          fitView
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} color="var(--color-canvas-dot)" />
          <Controls showInteractive={false} />
          <MiniMap
            pannable
            zoomable
            ariaLabel="Diagram overview minimap"
            bgColor="var(--color-minimap)"
            maskColor="var(--color-minimap-mask)"
            nodeColor={(node) => NODE_META[(node.data as Component)?.type]?.accent ?? 'var(--color-line-hover)'}
          />
          <Panel position="top-left">
            {/* Theme toggle (ticket #17) sits beside the panel toggle and is
                always visible — even with both panels collapsed. */}
            <div className="flex gap-1">
              <ThemeToggle />
              {!leftOpen && (
                <button
                  type="button"
                  ref={leftOpenRef}
                  onClick={openLeftPanel}
                  title="Expand panel"
                  aria-label="Expand panel"
                  className={`${floatButtonClass} hit-44`}
                >
                  <PanelLeftOpen size={13} />
                </button>
              )}
            </div>
          </Panel>
          <Panel position="bottom-left">
            <p
              data-testid="save-status"
              className="pointer-events-none ml-1 rounded-md bg-surface/85 px-1.5 py-0.5 text-10 text-ink-subtle"
            >
              {saveStatus === 'error' ? 'Saving failed' : saveStatus === 'saving' ? 'Saving…' : 'All changes saved'}
            </p>
          </Panel>
          <Panel position="top-center">
            <div className="flex gap-1">
              <UndoRedoButton
                kind="Undo"
                name={historyRef.current.past.at(-1)?.label}
                onClick={undoLast}
                disabled={historyRef.current.past.length === 0}
              />
              <UndoRedoButton
                kind="Redo"
                name={historyRef.current.future.at(-1)?.label}
                onClick={redoLast}
                disabled={historyRef.current.future.length === 0}
              />
              {/* View actions (ticket #21): every shortcut has an equivalent
                  button. The keyboard versions are ⇧1 and ⇧2, canvas-scoped. */}
              <button
                type="button"
                onClick={fitToContent}
                title="Fit view (Shift+1)"
                aria-label="Fit view"
                className={`${floatButtonClass} hit-44`}
              >
                <Maximize size={13} />
              </button>
              <button
                type="button"
                onClick={zoomToSelection}
                title="Zoom to selection (Shift+2)"
                aria-label="Zoom to selection"
                disabled={!selection || selection.kind !== 'node'}
                className={`${floatButtonClass} hit-44 disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <Focus size={13} />
              </button>
            </div>
          </Panel>
          <Panel position="top-right">
            {!rightOpen && (
              <button
                type="button"
                ref={rightOpenRef}
                onClick={openRightPanel}
                aria-label="Open right panel"
                title="Open right panel"
                className={`${floatButtonClass} hit-44`}
              >
                <PanelRightOpen size={13} />
              </button>
            )}
          </Panel>
        </ReactFlow>
      </main>

      {/* Right panel: properties while a node/edge is selected, scenario otherwise.
          Collapse mirrors the left panel (zero width, 300ms); `invisible` keeps the
          hidden controls out of the keyboard tab order. That stays correct only
          because `transition-all` also transitions `visibility` (flips at the end
          when hiding, immediately when showing) — do not narrow to transition-[width]. */}
      <aside
        aria-label="Scenario and properties"
        className={
          isDrawer
            ? `absolute inset-y-0 right-0 z-20 w-80 border-l border-line bg-surface/40 shadow-lg ${rightOpen ? '' : 'hidden'}`
            : `h-full shrink-0 overflow-hidden bg-surface/40 transition-all duration-300 ${
                rightOpen ? 'w-80 border-l border-line' : 'invisible w-0'
              }`
        }
      >
        <div className="flex h-full w-80 flex-col gap-4 overflow-y-auto p-4">
          {selection !== null ? (
            <PropertiesPanel
              selection={selection}
              editable={editable}
              states={built.states}
              parentCandidates={parentCandidates}
              connectCandidates={connectCandidates}
              onConnectTo={connectFromSelection}
              onSave={savePatch}
              onDeselect={clearSelection}
              collapse={{ onCollapse: collapseRightPanel, buttonRef: rightCollapseRef }}
            />
          ) : (
            <ScenarioPanel
              definition={effectiveDefinition}
              state={state}
              states={built.states}
              values={state}
              refCounts={refCounts}
              onChange={handleStateValueChange}
              onAddState={addStateVar}
              onDeleteState={deleteStateVar}
              onEditSessionEnd={endEditSession}
              onUpdateDefinition={updateDefinition}
              onAddNote={addNote}
              onUpdateNote={updateNote}
              onDeleteNote={deleteNote}
              collapse={{ onCollapse: collapseRightPanel, buttonRef: rightCollapseRef }}
            />
          )}
        </div>
      </aside>
    </div>
  )
}

/** Toolbar undo/redo control: name (and tooltip) announce the action when
 *  the stack is non-empty, and disabled buttons stop intercepting pointer
 *  events so their hit-area halo never blocks the canvas underneath. */
function UndoRedoButton({
  kind,
  name,
  onClick,
  disabled,
}: {
  kind: 'Undo' | 'Redo'
  /** The change the button would reverse, or null when the stack is empty. */
  name?: string
  onClick: () => void
  disabled: boolean
}) {
  const accessibleName = name ? `${kind}: ${name}` : `Nothing to ${kind.toLowerCase()}`
  const Icon = kind === 'Undo' ? Undo2 : Redo2
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={accessibleName}
      aria-label={accessibleName}
      className={`${floatButtonClass} hit-44 disabled:pointer-events-none disabled:opacity-40`}
    >
      <Icon size={13} />
    </button>
  )
}

export default function App() {
  return (
    <ReactFlowProvider>
      <Workspace definition={urlShortener} />
    </ReactFlowProvider>
  )
}
