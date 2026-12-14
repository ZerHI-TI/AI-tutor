const { app, BrowserWindow, ipcMain, Notification } = require('electron');
const path = require('path');
const { execFile } = require('child_process');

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
  const updated = !/Already up to date/i.test(output)
    && /files? changed|\d+ insertions|Updating/i.test(output);
  if (updated) {
    setTimeout(() => { app.relaunch(); app.exit(0); }, 1500);
  }
  return { ok: true, updated, output };
});

/* ================= Система уведомлений (main) ================= */
let notifyConfig = {
  enabled: true,
  quietFrom: '22:00',
  quietTo: '08:00',
  quietWeekend: false,
  triggers: {},
  cooldownMinutes: 60
};
const notifyDedup = new Map();
let digestTimer = null;
const digestQueue = [];

function parseTime(hhmm) {
  const [h = 0, m = 0] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
}

function isQuietNow(now) {
  if (!notifyConfig.enabled) return false;
  if (notifyConfig.quietWeekend) {
    const day = now.getDay();
    if (day === 0 || day === 6) return true;
  }
  const cur = now.getHours() * 60 + now.getMinutes();
  const start = parseTime(notifyConfig.quietFrom);
  const end = parseTime(notifyConfig.quietTo);
  if (start < end) return cur >= start && cur < end;
  return cur >= start || cur < end;
}

function nextQuietEnd(now) {
  const [h = 0, m = 0] = String(notifyConfig.quietTo).split(':').map(Number);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
  if (end <= now) end.setDate(end.getDate() + 1);
  return end;
}

function canShowDedup(tag) {
  const last = notifyDedup.get(tag);
  if (!last) return true;
  const cooldown = (notifyConfig.cooldownMinutes || 60) * 60 * 1000;
  return Date.now() - last >= cooldown;
}

function showNativeNotification({ title, body, silent = false }) {
  const n = new Notification({ title: String(title || ''), body: String(body || ''), silent: !!silent });
  n.show();
}

function flushDigest() {
  if (!digestQueue.length) return;
  const titles = new Set();
  const bodies = [];
  for (const item of digestQueue) {
    if (!titles.has(item.title)) {
      titles.add(item.title);
      bodies.push(item.body);
    }
  }
  showNativeNotification({
    title: `Уведомления AI-тьютора (${digestQueue.length})`,
    body: bodies.join('; ').slice(0, 160) || 'Есть новые напоминания',
    silent: true
  });
  digestQueue.length = 0;
  digestTimer = null;
}

function scheduleDigestFlush() {
  if (digestTimer) clearTimeout(digestTimer);
  if (!digestQueue.length) return;
  const delay = nextQuietEnd(new Date()) - Date.now();
  digestTimer = setTimeout(flushDigest, Math.max(0, delay));
}

function showNotif(opts) {
  if (!notifyConfig.enabled) return;
  const { tag, urgent } = opts || {};
  if (!tag || !canShowDedup(tag)) return;
  const quiet = isQuietNow(new Date());
  if (quiet && !urgent) {
    digestQueue.push({ title: opts.title, body: opts.body });
    scheduleDigestFlush();
    notifyDedup.set(tag, Date.now());
    return;
  }
  showNativeNotification(opts);
  notifyDedup.set(tag, Date.now());
}

ipcMain.handle('notify:setConfig', (_e, cfg) => {
  if (cfg && typeof cfg === 'object') {
    notifyConfig = { ...notifyConfig, ...cfg };
  }
});

ipcMain.handle('notify:show', (_e, opts) => {
  showNotif(opts);
});

ipcMain.handle('notify:cancelAll', () => {
  if (digestTimer) clearTimeout(digestTimer);
  digestTimer = null;
  digestQueue.length = 0;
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
