import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { usePalmRejection } from './usePalmRejection'

// jsdom has no PointerEvent constructor; a MouseEvent with the pointerType
// patched on is indistinguishable for these listeners.
function pointerEvent(type: string, pointerType: string, pointerId = 1, relatedTarget?: EventTarget | null): Event {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true })
  Object.defineProperties(event, {
    pointerType: { value: pointerType },
    pointerId: { value: pointerId },
    relatedTarget: { value: relatedTarget ?? null },
  })
  return event
}

function Canvas() {
  usePalmRejection()
  return (
    <div className="react-flow">
      <div data-testid="pane" />
    </div>
  )
}

const setup = () => {
  const { getByTestId, unmount } = render(<Canvas />)
  const pane = getByTestId('pane')
  const events: string[] = []
  pane.addEventListener('pointerdown', () => events.push('pane:down'))
  pane.addEventListener('pointercancel', () => events.push('pane:cancel'))
  return { pane, events, unmount }
}

describe('usePalmRejection', () => {
  it('lets touch pointers through while no pen is present', () => {
    const { pane, events } = setup()
    pane.dispatchEvent(pointerEvent('pointerdown', 'touch'))
    expect(events).toEqual(['pane:down'])
  })

  it('swallows touch pointers in the capture phase while the pen is present', () => {
    const { pane, events } = setup()
    // The pen dispatch itself passes through (pen input is honoured); the
    // stray touch behind it is swallowed before the pane sees anything.
    pane.dispatchEvent(pointerEvent('pointerdown', 'pen'))
    pane.dispatchEvent(pointerEvent('pointerdown', 'touch'))
    expect(events).toEqual(['pane:down'])
  })

  it('cancels the in-progress touch gesture when the pen lands', () => {
    const { pane, events } = setup()
    pane.dispatchEvent(pointerEvent('pointerdown', 'touch', 7))
    expect(events).toEqual(['pane:down'])
    // The pen landing cancels the tracked gesture and the pen's own event
    // still passes through.
    pane.dispatchEvent(pointerEvent('pointerdown', 'pen'))
    expect(events).toEqual(['pane:down', 'pane:cancel', 'pane:down'])
  })

  it('resumes touch input after the pen lifts and leaves the canvas', () => {
    // jsdom reports no hover-capable pointer; on hardware that does (the
    // iPadOS case), the leave event itself ends the rejection. The grace
    // period path for non-hover hardware is covered by the policy tests.
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
    )
    try {
      const { pane, events } = setup()
      pane.dispatchEvent(pointerEvent('pointerdown', 'pen'))
      pane.dispatchEvent(pointerEvent('pointerup', 'pen'))
      // Pen glides off the canvas: pointerout towards an element outside it.
      pane.dispatchEvent(pointerEvent('pointerout', 'pen', 1, document.body))
      pane.dispatchEvent(pointerEvent('pointerdown', 'touch'))
      expect(events).toEqual(['pane:down', 'pane:down'])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('keeps rejecting touch while the hovering pen stays over the canvas', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
    )
    try {
      const { pane, events } = setup()
      pane.dispatchEvent(pointerEvent('pointerdown', 'pen'))
      pane.dispatchEvent(pointerEvent('pointerup', 'pen'))
      // Pointerout into a sibling inside the canvas: the pen still hovers.
      pane.dispatchEvent(pointerEvent('pointerout', 'pen', 1, pane))
      pane.dispatchEvent(pointerEvent('pointerdown', 'touch'))
      expect(events).toEqual(['pane:down'])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('never interferes with mouse pointers', () => {
    const { pane, events } = setup()
    pane.dispatchEvent(pointerEvent('pointerdown', 'mouse'))
    pane.dispatchEvent(pointerEvent('pointerdown', 'pen'))
    pane.dispatchEvent(pointerEvent('pointerdown', 'mouse'))
    expect(events).toEqual(['pane:down', 'pane:down', 'pane:down'])
  })
})
