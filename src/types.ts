// All shapes are `type` aliases (not interfaces) so they satisfy React Flow's
// Record<string, unknown> data constraint without extra casting.

export type NodeType =
  | 'client'
  | 'cdn'
  | 'lb'
  | 'gateway'
  | 'service'
  | 'cache'
  | 'sql'
  | 'nosql'
  | 'queue'
  | 'storage'
  | 'search'
  | 'auth'
  | 'rate-limit'

export type EdgeKind = 'sync' | 'async'
export type EdgeDomain = 'traffic' | 'auth' | 'data' | 'events'
export type CompareOp = '>=' | '>' | '<=' | '<' | '==' | '!='

export type Condition =
  | { var: string; op: CompareOp; value: number | string | boolean }
  | { all: Condition[] }

export type StateValues = Record<string, number | boolean | string>

export type StateVar =
  | {
      id: string
      type: 'number'
      label: string
      min: number
      max: number
      step: number
      default: number
      scale?: 'log'
      thresholds?: { value: number; label: string }[]
    }
  | { id: string; type: 'boolean'; label: string; default: boolean }
  | { id: string; type: 'enum'; label: string; options: string[]; default: string }

export type Component = {
  id: string
  type: NodeType
  label: string
  sublabel?: string
  tag?: string
  count?: number
  showIf?: Condition
  manual?: boolean
}

export type EdgeDef = {
  id: string
  source: string
  target: string
  kind: EdgeKind
  domain: EdgeDomain
  label?: string
  showIf?: Condition
  manual?: boolean
}

export type Note = { id: string; text: string; condition: Condition }

export type DiagramDefinition = {
  id: string
  title: string
  description: string
  states: StateVar[]
  components: Component[]
  edges: EdgeDef[]
  notes: Note[]
}

// User edits live in a separate layer and are merged on top of the definition.
// The graph is always derived: buildGraph(definition, overlay, state).
export type Overlay = {
  addedStates: StateVar[]
  addedComponents: Component[]
  addedEdges: EdgeDef[]
  updates: Record<string, Partial<Component> & Partial<EdgeDef>>
  deletions: string[]
}

export const EMPTY_OVERLAY: Overlay = {
  addedStates: [],
  addedComponents: [],
  addedEdges: [],
  updates: {},
  deletions: [],
}
