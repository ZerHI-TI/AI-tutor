const { app, BrowserWindow, ipcMain, Notification } = require('electron');
const path = require('path');
const { execFile } = require('child_process');
const { createNotificationEngine, gitPullUpdated } = require('./main-core');

// Одна копия приложения: повторный запуск просто показывает уже открытое окно.
// Без этого вторая копия не может получить доступ к кешу/профилю и стартует
// с пустым профилем — кажется, что данные пропали.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0f1117',
    title: 'AI-тьютор',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

function runGit(args) {
  return new Promise((resolve, reject) => {
    execFile('git', args, { cwd: __dirname, timeout: 60000 }, (err, stdout, stderr) => {
      if (err) reject(new Error((stderr || err.message).trim().slice(0, 500)));
      else resolve((stdout || '').trim());
    });
  });
}

ipcMain.handle('app:info', async () => {
  const pkg = require('./package.json');
  let commit = '';
  try { commit = (await runGit(['rev-parse', '--short', 'HEAD'])).slice(0, 10); } catch { /* git недоступен */ }
  return { version: pkg.version, commit };
});

// В установленном приложении обновление идёт через GitHub Releases (electron-updater);
// при запуске из исходников — через git pull.
let autoUpdater = null;
if (app.isPackaged) {
  try {
    autoUpdater = require('electron-updater').autoUpdater;
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
  } catch { /* electron-updater недоступен */ }
}

function sendUpdateStatus(text) {
  const win = BrowserWindow.getAllWindows()[0];
  if (win) win.webContents.send('update:status', text);
}

if (autoUpdater) {
  autoUpdater.on('download-progress', (p) => {
    sendUpdateStatus(`Скачиваю обновление... ${Math.round(p.percent)}%`);
  });
  autoUpdater.on('error', (e) => {
    sendUpdateStatus('Ошибка обновления: ' + (e.message || e), 'err');
  });
}

ipcMain.handle('app:update', async () => {
  if (autoUpdater) {
    try {
      const check = await autoUpdater.checkForUpdates();
      if (!check || !check.updateInfo) return { ok: true, updated: false };
      sendUpdateStatus('Скачиваю обновление...');
      await autoUpdater.downloadUpdate();
      sendUpdateStatus('Устанавливаю обновление...');
      setTimeout(() => autoUpdater.quitAndInstall(), 500);
      return { ok: true, updated: true };
    } catch (e) {
      return { ok: false, error: (e.message || String(e)).slice(0, 500) };
    }
  }
  // безопасно: только fast-forward, без merge-коммитов и перезаписи локальных изменений
  let output = '';
  try { output = await runGit(['pull', '--ff-only']); }
  catch (e) { return { ok: false, error: e.message, output }; }
  const updated = gitPullUpdated(output);
  if (updated) {
    setTimeout(() => { app.relaunch(); app.exit(0); }, 1500);
  }
  return { ok: true, updated, output };
});

/* ================= Система уведомлений (main) ================= */
function showNativeNotification({ title, body, silent = false }) {
  const n = new Notification({ title: String(title || ''), body: String(body || ''), silent: !!silent });
  n.show();
}

const notificationEngine = createNotificationEngine({
  showNotification: showNativeNotification
});

ipcMain.handle('notify:setConfig', (_e, cfg) => {
  notificationEngine.setConfig(cfg);
});

ipcMain.handle('notify:show', (_e, opts) => {
  notificationEngine.showNotif(opts);
});

ipcMain.handle('notify:cancelAll', () => {
  notificationEngine.cancelAll();
});

ipcMain.handle('notify:permission', async () => {
  if (Notification.permission === 'default') {
    return await Notification.requestPermission();
  }
  return Notification.permission;
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
