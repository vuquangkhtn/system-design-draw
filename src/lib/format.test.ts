import { describe, expect, it } from 'vitest'
import { formatNumber } from './format'

describe('formatNumber', () => {
  it('uses compact notation for large numbers', () => {
    expect(formatNumber(1000)).toBe('1K')
    expect(formatNumber(10000)).toBe('10K')
    expect(formatNumber(1000000)).toBe('1M')
  })

  it('leaves small numbers alone', () => {
    expect(formatNumber(0)).toBe('0')
    expect(formatNumber(100)).toBe('100')
  })
})
