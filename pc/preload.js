// Gives the game a tiny, safe bridge to save files on disk (nothing else).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('hhNative', {
  load: () => ipcRenderer.sendSync('hh-load'),
  save: (k, v) => ipcRenderer.send('hh-save', k, v),
  del: (k) => ipcRenderer.send('hh-del', k)
});
