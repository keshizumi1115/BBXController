const path = require('node:path');
const { writeFileSync } = require('node:fs');
const { app, BrowserWindow, ipcMain, session, shell, systemPreferences } = require('electron');

function isAppPage(url) {
  return url.startsWith('file://');
}

function configureMediaPermissions() {
  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    const appOrigin = isAppPage(requestingOrigin) || isAppPage(webContents?.getURL() ?? '');
    return permission === 'media' && details?.mediaType === 'audio' && appOrigin;
  });

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const isAudioOnly = details?.mediaTypes?.includes('audio') && !details.mediaTypes.includes('video');
    callback(permission === 'media' && isAudioOnly && isAppPage(webContents.getURL()));
  });
}

function registerPermissionIpc() {
  ipcMain.handle('microphone:status', () => {
    if (process.platform === 'darwin' || process.platform === 'win32') {
      return systemPreferences.getMediaAccessStatus('microphone');
    }
    return 'unknown';
  });

  ipcMain.handle('microphone:request', async () => {
    if (process.platform === 'darwin') {
      return systemPreferences.askForMediaAccess('microphone');
    }
    return systemPreferences.getMediaAccessStatus('microphone') !== 'denied';
  });

  ipcMain.handle('microphone:open-settings', async () => {
    if (process.platform === 'darwin') {
      await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone');
    } else if (process.platform === 'win32') {
      await shell.openExternal('ms-settings:privacy-microphone');
    }
  });
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1220,
    height: 900,
    minWidth: 760,
    minHeight: 680,
    backgroundColor: '#080b11',
    title: 'BBX Controller',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.removeMenu();
  window.loadFile(path.join(__dirname, '..', 'index.html'));
  window.once('ready-to-show', () => window.show());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (!isAppPage(url)) event.preventDefault();
  });
}

app.whenReady().then(() => {
  if (process.env.BBX_DIAGNOSE_MICROPHONE === '1') {
    const status = process.platform === 'darwin' || process.platform === 'win32'
      ? systemPreferences.getMediaAccessStatus('microphone')
      : 'unknown';
    const diagnostic = JSON.stringify({ platform: process.platform, microphone: status });
    if (process.env.BBX_DIAGNOSE_OUTPUT) writeFileSync(process.env.BBX_DIAGNOSE_OUTPUT, diagnostic);
    else console.log(diagnostic);
    app.quit();
    return;
  }
  configureMediaPermissions();
  registerPermissionIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
