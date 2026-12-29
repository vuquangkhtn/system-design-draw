import { defineConfig, devices } from '@playwright/test'

const PORT = 4173
const baseURL = `http://127.0.0.1:${PORT}`

// Three engine profiles, per ticket #6:
// - chromium / webkit: desktop 1280x720
// - webkit-ipad: iPad viewport + touch — the closest automation to iPadOS Safari
//   (Playwright cannot run real iPadOS; WebKit with touch is the proxy).
export default defineConfig({
  testDir: '.',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    {
      name: 'webkit-ipad',
      use: {
        ...devices['Desktop Safari'],
        // iPad Air (portrait): iPad-shaped viewport, 2x scale, touch events on.
        viewport: { width: 820, height: 1180 },
        deviceScaleFactor: 2,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    // Serves the built dist/ — run `pnpm test:e2e` (which builds first) or
    // build once before invoking playwright directly. Host pinned to
    // 127.0.0.1 and a generous timeout: cold CI runners resolve pnpm/vite
    // slowly, and a 30s budget once failed the whole e2e job.
    command: 'pnpm exec vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
