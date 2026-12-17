const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron')
const path = require('node:path')

// The desktop app talks to the hosted API out of the box; AYAT_API_BASE overrides it for a
// local backend. The installer ships the front end only, so a localhost default would mean a
// fresh install has nothing to talk to.
const API_BASE = process.env.AYAT_API_BASE || 'https://ayat-electropi-production.up.railway.app'
const DEV_SERVER = process.env.AYAT_DEV_SERVER || ''
let mainWindow = null

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280, height: 820, minWidth: 900, minHeight: 600, show: false,
    backgroundColor: '#070a1c', title: 'Ayat ElectroPi',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, nodeIntegration: false, sandbox: false
    }
  })
  if (DEV_SERVER) mainWindow.loadURL(DEV_SERVER)
  else mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  mainWindow.once('ready-to-show', () => mainWindow.show())
  // The renderer ships its own context menus; suppress Electron's default menu.
  mainWindow.webContents.on('context-menu', (event) => event.preventDefault())
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) shell.openExternal(url)
    return { action: 'deny' }
  })
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })

ipcMain.handle('ayat:apiBase', () => API_BASE)
ipcMain.on('ayat:window', (event, action) => {
  const window = BrowserWindow.fromWebContents(event.sender)
  if (!window) return
  if (action === 'minimize') window.minimize()
  if (action === 'maximize') window.isMaximized() ? window.unmaximize() : window.maximize()
  if (action === 'close') window.close()
})
