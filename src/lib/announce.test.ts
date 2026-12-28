import { afterEach, describe, expect, it } from 'vitest'
import { announce, LIVE_REGION_ID, liveRegion } from './announce'

describe('announce', () => {
  afterEach(() => liveRegion().remove())

  it('exposes one polite app-wide live region', () => {
    announce('Saved')
    const region = document.getElementById(LIVE_REGION_ID)
    expect(region).not.toBeNull()
    expect(region).toHaveAttribute('aria-live', 'polite')
    expect(region).toHaveTextContent('Saved')
  })

  it('reuses the same region across calls', () => {
    announce('First')
    announce('Second')
    expect(document.querySelectorAll(`#${LIVE_REGION_ID}`)).toHaveLength(1)
    expect(liveRegion()).toHaveTextContent('Second')
  })

  it('clears a repeated message first so it re-announces', () => {
    announce('Saved')
    announce('Saved')
    expect(liveRegion()).toHaveTextContent('Saved')
  })
})
