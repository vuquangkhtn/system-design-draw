import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { EdgeProps } from '@xyflow/react'
import type { EdgeDef } from '../types'
import { SystemEdgeView, type SystemEdgeModel } from './edges'

// Capture the BaseEdge style so tests can assert the solid/dashed kind
// distinction without a real React Flow canvas.
const { baseEdgeStyles } = vi.hoisted(() => ({ baseEdgeStyles: [] as (CSSStyleDeclaration | Record<string, unknown>)[] }))

vi.mock('@xyflow/react', () => ({
  BaseEdge: (props: { style?: Record<string, unknown> }) => {
    baseEdgeStyles.push(props.style ?? {})
    return <path data-testid="base-edge" />
  },
  EdgeLabelRenderer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  getBezierPath: () => ['M0,0 L10,10', 5, 5],
}))

const baseDef: EdgeDef = { id: 'e-1', source: 'a', target: 'b', kind: 'sync', domain: 'traffic' }

const renderEdge = (def: Partial<EdgeDef>) => {
  const props = {
    id: def.id ?? 'e-1',
    sourceX: 0,
    sourceY: 0,
    targetX: 100,
    targetY: 100,
    sourcePosition: 'bottom',
    targetPosition: 'top',
    data: { ...baseDef, ...def },
    selected: false,
  } as unknown as EdgeProps<SystemEdgeModel>
  return render(<SystemEdgeView {...props} />)
}

describe('SystemEdgeView', () => {
  it('carries the domain as text, never colour alone (ticket #18)', () => {
    renderEdge({ domain: 'auth' })
    expect(screen.getByText('auth')).toBeInTheDocument()
  })

  it('renders the domain chip even when the edge has no label', () => {
    renderEdge({})
    expect(screen.getByText('traffic')).toBeInTheDocument()
    expect(screen.queryByText('shortlinks')).not.toBeInTheDocument()
  })

  it('shows the optional label beside the domain', () => {
    renderEdge({ label: 'shortlinks', domain: 'events' })
    expect(screen.getByText('shortlinks')).toBeInTheDocument()
    expect(screen.getByText('events')).toBeInTheDocument()
  })

  it('keeps the solid/dashed kind distinction on the line itself', () => {
    baseEdgeStyles.length = 0
    renderEdge({ kind: 'sync' })
    expect(baseEdgeStyles[0]).toHaveProperty('strokeDasharray', undefined)

    baseEdgeStyles.length = 0
    renderEdge({ kind: 'async' })
    expect(baseEdgeStyles[0]).toHaveProperty('strokeDasharray', '6 4')
  })
})
