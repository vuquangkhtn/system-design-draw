import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@xyflow/react/dist/style.css'
import './index.css'
import { initTheme } from './theme/theme'
import { usePalmRejection } from './lib/usePalmRejection'
import App from './App'

// Resolve and apply the theme before the React root renders so the first
// paint already carries the right theme (no wrong-theme flash).
initTheme()

// Palm rejection (ticket #22) is app-level wiring: document-scoped capture
// listeners that only act on events inside the canvas.
function AppWithPalmRejection() {
  usePalmRejection()
  return <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppWithPalmRejection />
  </StrictMode>,
)
