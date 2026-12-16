/**
 * Headless smoke test for the desktop shell.
 *
 * Boots the real Electron main process with the built renderer, waits for the window to finish
 * loading, checks that the app mounted (a title and a root node with children) and exits with a
 * non-zero code if anything failed. Run with: xvfb-run -a npx electron electron/smoke.cjs
 */
const { app, BrowserWindow } = require('electron')
const path = require('node:path')

const TIMEOUT_MS = 45_000
let finished = false

function finish(code, message) {
  if (finished) return
  finished = true
  console.log(message)
  app.exit(code)
}

app.whenReady().then(async () => {
  const window = new BrowserWindow({
    width: 1280,
    height: 820,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  const timer = setTimeout(() => finish(1, 'SMOKE FAIL: renderer did not load within 45s'), TIMEOUT_MS)

  window.webContents.on('did-fail-load', (_event, code, description) => {
    clearTimeout(timer)
    finish(1, `SMOKE FAIL: did-fail-load ${code} ${description}`)
  })

  window.webContents.once('did-finish-load', async () => {
    try {
      // did-finish-load fires before React paints, so poll until the app has actually rendered.
      const deadline = Date.now() + 20_000
      let state = null
      while (Date.now() < deadline) {
        state = await window.webContents.executeJavaScript(
          `(() => ({
            title: document.title,
            rootChildren: (document.getElementById('root') || {}).childElementCount || 0,
            text: (document.body.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 120),
            hasShell: !!document.querySelector('[role="status"], .hero-band, .page-head, form, aside, nav'),
            width: window.innerWidth
          }))()`
        )
        if (state.hasShell && state.text.length > 0) break
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      clearTimeout(timer)
      if (!state || !state.rootChildren || !state.hasShell || !state.text) {
        finish(1, `SMOKE FAIL: renderer never painted ${JSON.stringify(state)}`)
        return
      }
      finish(0, `SMOKE OK: title="${state.title}" rootChildren=${state.rootChildren} width=${state.width} text="${state.text}"`)
    } catch (error) {
      clearTimeout(timer)
      finish(1, `SMOKE FAIL: ${error && error.message ? error.message : error}`)
    }
  })

  await window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
})

app.on('window-all-closed', () => {})
