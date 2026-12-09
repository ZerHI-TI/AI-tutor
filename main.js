const { app, BrowserWindow, ipcMain } = require('electron');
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

ipcMain.handle('app:update', async () => {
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

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
