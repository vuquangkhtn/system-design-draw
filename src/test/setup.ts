import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// RTL's automatic cleanup hooks into globalThis.afterEach, which only exists
// with vitest globals: true — clean up explicitly instead.
afterEach(() => {
  cleanup()
})
