const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('ayatElectron', {
  isElectron: true,
  platform: process.platform,
  apiBase: process.env.AYAT_API_BASE || 'http://127.0.0.1:8000',
  minimize: () => ipcRenderer.send('ayat:window', 'minimize'),
  maximize: () => ipcRenderer.send('ayat:window', 'maximize'),
  close: () => ipcRenderer.send('ayat:window', 'close')
})
