import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/700.css'
import './index.css'
import App from './App'
import { StoreProvider } from './hooks/use-store'
import { Toaster } from './components/ui/sonner'
import { TooltipProvider } from './components/ui/tooltip'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <TooltipProvider delayDuration={300}>
        <App />
        <Toaster position="top-center" richColors closeButton />
      </TooltipProvider>
    </StoreProvider>
  </StrictMode>,
)
