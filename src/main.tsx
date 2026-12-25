import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css'
import './styles.css'
import { boot, onControlled } from './app.ts'
import { App } from './ui/App.tsx'

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js')
  // The first visit needs one reload to switch on isolation. Never interrupt a talk or a download for it.
  navigator.serviceWorker.addEventListener('controllerchange', onControlled)
  // Everything needed offline is saved after that, so the reload never has to wait for it.
  addEventListener('load', () => setTimeout(() => navigator.serviceWorker.controller?.postMessage('keep'), 1000))
}
void boot()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
