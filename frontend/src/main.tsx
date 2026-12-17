import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import './index.css'
import { I18nProvider } from './i18n'
import { ThemeProvider } from './theme'
import { clearStoredApiBase } from './api/client'

// A server address typed into the old sign-in field must not follow a browser build around.
clearStoredApiBase()


// A tab left open keeps the bundle it loaded. This watches for a new build, and when the new worker
// takes control the page reloads once so he always sees the deployed version, not a stale screen.
if ('serviceWorker' in navigator) {
  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return
    reloading = true
    window.location.reload()
  })
  const checkForNewBuild = () => {
    navigator.serviceWorker.getRegistration().then((registration) => registration?.update()).catch(() => undefined)
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForNewBuild()
  })
  window.setInterval(checkForNewBuild, 5 * 60 * 1000)
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ThemeProvider>
      <I18nProvider>
        <HashRouter>
          <App />
        </HashRouter>
      </I18nProvider>
    </ThemeProvider>
  </React.StrictMode>
)
