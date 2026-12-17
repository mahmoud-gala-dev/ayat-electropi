const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('ayatElectron', {
  isElectron: true,
  platform: process.platform,
  apiBase: process.env.AYAT_API_BASE || 'https://ayat-electropi-production.up.railway.app',
  minimize: () => ipcRenderer.send('ayat:window', 'minimize'),
  maximize: () => ipcRenderer.send('ayat:window', 'maximize'),
  close: () => ipcRenderer.send('ayat:window', 'close')
})
