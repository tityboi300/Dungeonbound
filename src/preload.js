const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dungeonbound', {
  save: (game) => ipcRenderer.invoke('save:write', game),
  load: () => ipcRenderer.invoke('save:read'),
  deleteSave: () => ipcRenderer.invoke('save:delete')
});
