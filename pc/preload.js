// Gives the game a tiny, safe bridge to save files on disk (nothing else).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('hhNative', {
  load: () => ipcRenderer.sendSync('hh-load'),
  save: (k, v) => ipcRenderer.send('hh-save', k, v),
  del: (k) => ipcRenderer.send('hh-del', k),
  // in-app updates: check for a newer build, install it, and hear back how it is going
  upd: {
    check: () => ipcRenderer.send('hh-upd-check'),
    install: () => ipcRenderer.send('hh-upd-install'),
    on: (cb) => { ipcRenderer.removeAllListeners('hh-upd'); ipcRenderer.on('hh-upd', (e, d) => { try { cb(d); } catch (x) { } }); }
  }
});
