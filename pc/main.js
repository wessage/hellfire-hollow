// Hellfire Hollow for Windows: opens the game in its own window (no browser needed).
// F11 = full screen on/off. Alt+F4 = quit.
// Saves are stored in %APPDATA%\Hellfire Hollow\saves.json (outside the .exe),
// so installing a new version or replacing the .exe keeps all progress.
const { app, BrowserWindow, Menu, ipcMain, shell, net } = require('electron');
const path = require('path');
const fs = require('fs');

app.setName('Hellfire Hollow');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const saveFile = () => path.join(app.getPath('userData'), 'saves.json');
function readSaves() {
  for (const f of [saveFile(), saveFile() + '.bak']) {
    try { const d = JSON.parse(fs.readFileSync(f, 'utf8')); if (d && typeof d === 'object') return d; } catch (e) { }
  }
  return {};
}
let saves = null, timer = null;
function flush() {
  timer = null;
  try {
    fs.mkdirSync(path.dirname(saveFile()), { recursive: true });
    const tmp = saveFile() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(saves));
    if (fs.existsSync(saveFile())) fs.copyFileSync(saveFile(), saveFile() + '.bak');
    fs.renameSync(tmp, saveFile());
  } catch (e) { }
}
function later() { if (!timer) timer = setTimeout(flush, 400); }
ipcMain.on('hh-load', (e) => { if (!saves) saves = readSaves(); e.returnValue = saves; });
ipcMain.on('hh-save', (e, k, v) => { if (!saves) saves = readSaves(); if (typeof k === 'string' && typeof v === 'string') { saves[k] = v; later(); } });
ipcMain.on('hh-del', (e, k) => { if (!saves) saves = readSaves(); delete saves[k]; later(); });

// Draw the game with the graphics card even on PCs where Chrome is unsure about the driver.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
// laptops with two graphics chips: run the game on the strong one (the one DMC5 uses), not the power-saving one
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('enable-accelerated-2d-canvas');
let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 640, minHeight: 360,
    backgroundColor: '#000000', title: 'Hellfire Hollow',
    icon: path.join(__dirname, 'icon.ico'), autoHideMenuBar: true, show: false,
    webPreferences: { backgroundThrottling: false, contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js') }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'game', 'index.html'));
  win.once('ready-to-show', () => { win.show(); win.setFullScreen(true); });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (timer) { clearTimeout(timer); flush(); } app.quit(); });
app.on('before-quit', () => { if (timer) { clearTimeout(timer); flush(); } });

// ---------- in-app updates ----------
// The newest build lives on GitHub Releases. version.json holds its build number; the installed
// game (Setup version) downloads and installs it with electron-updater, keeping the saves file.
// The no-install .exe can't replace itself, so it opens the download page instead.
const REL = 'https://github.com/wessage/hellfire-hollow/releases/latest/download/';
const portable = !!process.env.PORTABLE_EXECUTABLE_FILE;
const myBuild = () => { const m = /(\d+)$/.exec(app.getVersion()); return m ? +m[1] : 0; };
function send(d) { try { if (win && !win.isDestroyed()) win.webContents.send('hh-upd', d); } catch (e) { } }
let upd = null;
function updater() {
  if (upd) return upd;
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('download-progress', (p) => send({ stage: 'dl', p: (p.percent || 0) / 100 }));
  autoUpdater.on('update-downloaded', () => { send({ stage: 'ready', p: 1 }); setTimeout(() => { try { if (timer) { clearTimeout(timer); flush(); } autoUpdater.quitAndInstall(true, true); } catch (e) { send({ stage: 'err', msg: 'Could not restart to update.' }); } }, 1500); });
  autoUpdater.on('error', (e) => send({ stage: 'err', msg: 'Update failed: ' + ((e && e.message) || e).toString().slice(0, 80) }));
  return upd = autoUpdater;
}
ipcMain.on('hh-upd-check', async () => {
  const mine = myBuild();
  if (!app.isPackaged) { send({ avail: 0, cur: mine }); return; }
  try {
    const r = await net.fetch(REL + 'version.json?t=' + Date.now(), { cache: 'no-store' });
    const j = await r.json();
    const nb = +j.build || 0;
    send({ avail: nb > mine ? 1 : 0, build: nb, cur: mine, notes: String(j.notes || '') });
  } catch (e) { send({ avail: 0, cur: mine, checkErr: 1 }); }
});
ipcMain.on('hh-upd-install', async () => {
  if (portable) { shell.openExternal('https://github.com/wessage/hellfire-hollow/releases/latest'); send({ stage: 'page' }); return; }
  try { send({ stage: 'dl', p: 0 }); const u = updater(); const r = await u.checkForUpdates(); if (!r || !r.updateInfo) throw new Error('no update info'); await u.downloadUpdate(); }
  catch (e) { send({ stage: 'err', msg: 'Update failed: ' + ((e && e.message) || e).toString().slice(0, 80) }); }
});
