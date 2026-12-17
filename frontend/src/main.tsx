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
