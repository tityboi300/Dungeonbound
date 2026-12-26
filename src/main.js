const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const SAVE_VERSION = 1;
const savePath = () => path.join(app.getPath('userData'), 'savegame.json');

function createWindow() {
  const win = new BrowserWindow({
    width: 1180,
    height: 850,
    minWidth: 760,
    minHeight: 650,
    backgroundColor: '#111713',
    title: 'Dungeonbound',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  let allowClose = false;
  let shutdownRequested = false;

  const handleShutdownReady = (event) => {
    if (event.sender !== win.webContents) return;
    allowClose = true;
    win.close();
  };

  ipcMain.on('app:shutdown-ready', handleShutdownReady);

  const handleShutdownFailed = (event) => {
    if (event.sender !== win.webContents) return;
    shutdownRequested = false;
  };

  ipcMain.on('app:shutdown-failed', handleShutdownFailed);

  win.on('close', (event) => {
    if (allowClose) return;
    event.preventDefault();

    if (!shutdownRequested) {
      shutdownRequested = true;
      win.webContents.send('app:shutdown-request');
    }
  });

  win.on('closed', () => {
    ipcMain.removeListener('app:shutdown-ready', handleShutdownReady);
    ipcMain.removeListener('app:shutdown-failed', handleShutdownFailed);
  });

  win.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(() => {
  ipcMain.handle('save:write', async (_event, data) => {
    if (!data || typeof data !== 'object') throw new Error('Invalid save data');
    const target = savePath();
    const temp = target + '.tmp';
    const payload = { schemaVersion: SAVE_VERSION, savedAt: new Date().toISOString(), game: data };
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.writeFile(temp, JSON.stringify(payload, null, 2), 'utf8');
    await fs.promises.rename(temp, target);
    return { ok: true, savedAt: payload.savedAt };
  });

  ipcMain.handle('save:read', async () => {
    try {
      const raw = await fs.promises.readFile(savePath(), 'utf8');
      const payload = JSON.parse(raw);
      if (!payload || !payload.game || typeof payload.game !== 'object') {
        throw new Error('Save file is invalid');
      }
      // Future save migrations belong here. Never overwrite an unreadable save automatically.
      if ((payload.schemaVersion || 1) > SAVE_VERSION) {
        throw new Error('This save was created by a newer version of Dungeonbound.');
      }
      return { exists: true, schemaVersion: payload.schemaVersion || 1, game: payload.game };
    } catch (error) {
      if (error.code === 'ENOENT') return { exists: false };
      throw error;
    }
  });

  ipcMain.handle('save:delete', async () => {
    try { await fs.promises.unlink(savePath()); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    return { ok: true };
  });

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
