import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@/index.css'
import { App } from '@/app/App'
import { registerServiceWorker } from '@/lib/push'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Elemento #root não encontrado.')
}

registerServiceWorker()

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
