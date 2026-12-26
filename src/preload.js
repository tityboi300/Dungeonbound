const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dungeonbound', {
  save: (game) => ipcRenderer.invoke('save:write', game),
  load: () => ipcRenderer.invoke('save:read'),
  deleteSave: () => ipcRenderer.invoke('save:delete'),
  onShutdownRequest: (callback) => ipcRenderer.on('app:shutdown-request', callback),
  confirmShutdown: () => ipcRenderer.send('app:shutdown-ready'),
  shutdownFailed: () => ipcRenderer.send('app:shutdown-failed')
});
