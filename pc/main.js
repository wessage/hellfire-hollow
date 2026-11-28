// Hellfire Hollow for Windows: opens the game in its own window (no browser needed).
// F11 = full screen on/off. Alt+F4 = quit.
// Saves are stored in %APPDATA%\Hellfire Hollow\saves.json (outside the .exe),
// so installing a new version or replacing the .exe keeps all progress.
const { app, BrowserWindow, Menu, ipcMain } = require('electron');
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

function createWindow() {
  const win = new BrowserWindow({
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
