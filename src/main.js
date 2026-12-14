const { app, BrowserWindow, clipboard, dialog, ipcMain, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { GotorBackend } = require('./gotorBackend');
const {
  normalizeCrawlRequest,
  normalizeTorStatusRequest,
  resultURL,
} = require('./ipcValidation');

let mainWindow = null;
const backend = new GotorBackend({
  appRoot: path.resolve(__dirname, '..'),
  resourcesPath: process.resourcesPath,
});

function registerIPC() {
  ipcMain.handle('backend:status', () => backend.status());
  ipcMain.handle('tor:status', (_event, input) => {
    const { host, port } = normalizeTorStatusRequest(input);
    return backend.torStatus(host, port);
  });
  ipcMain.handle('crawl:start', (_event, input) => {
    return backend.runCrawl(normalizeCrawlRequest(input));
  });
  ipcMain.handle('crawl:cancel', () => backend.cancelActive());
  ipcMain.handle('external:copy', (_event, rawURL) => {
    clipboard.writeText(resultURL(rawURL).href);
  });
  ipcMain.handle('external:open', async (_event, rawURL) => {
    const destination = resultURL(rawURL);
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      message: `Open ${destination.host} in your system browser?`,
      detail: `Your browser uses its own network settings and may connect directly, revealing your IP address.\n\n${destination.href}`,
      buttons: ['Cancel', 'Open in system browser'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (response === 1) await shell.openExternal(destination.href);
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 940,
    minHeight: 680,
    backgroundColor: '#0b0d12',
    title: 'TorBot',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetURL) => {
    if (!targetURL.startsWith('file:')) {
      event.preventDefault();
    }
  });
  if (process.env.TORBOT_SCREENSHOT_PATH) {
    mainWindow.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        const image = await mainWindow.webContents.capturePage();
        fs.writeFileSync(process.env.TORBOT_SCREENSHOT_PATH, image.toPNG());
        app.quit();
      }, 2500);
    });
  }
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  registerIPC();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  backend.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
