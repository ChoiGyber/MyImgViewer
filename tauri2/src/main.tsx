import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './globals.css'
import App from './App'
import { getLanguage, subscribeLanguage } from '@/lib/i18n'
import { setBackendLanguage } from '@/lib/api'

function applyLanguage(): void {
  document.documentElement.lang = getLanguage()
  setBackendLanguage(getLanguage()).catch(() => {})
}

applyLanguage()
subscribeLanguage(applyLanguage)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
