import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@xyflow/react/dist/style.css'
import './index.css'
import { initTheme } from './theme/theme'
import App from './App'

// Resolve and apply the theme before the React root renders so the first
// paint already carries the right theme (no wrong-theme flash).
initTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
