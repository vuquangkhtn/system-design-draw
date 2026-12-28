/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    // Unit/component tests live under src/ — e2e/*.spec.ts belongs to Playwright.
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
})
