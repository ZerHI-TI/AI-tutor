// Smoke-тест: запускает настоящее окно Electron, проверяет рендеринг и отсутствие ошибок
const { app, BrowserWindow } = require('electron');
const path = require('path');

const errors = [];

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1280, height: 840, show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });

  win.webContents.on('console-message', (e, level, message) => {
    if (level >= 2) errors.push(message); // warning+ / error
  });

  await win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  await new Promise(r => setTimeout(r, 1000));

  const check = await win.webContents.executeJavaScript(`(() => {
    const r = {};
    r.title = document.title;
    r.sidebarButtons = document.querySelectorAll('#sidebar .nav-btn').length;
    r.dashboardActive = document.getElementById('view-dashboard').classList.contains('active');
    r.dashboardHasGreeting = /Доброе|Добрый|Доброй/.test(document.getElementById('view-dashboard').textContent);
    r.statCards = document.querySelectorAll('.stat-card').length;
    r.iconsHydrated = document.querySelectorAll('svg').length;
    r.emptyStateShown = !!document.querySelector('.empty-state');
    r.apiStatus = document.getElementById('api-status').textContent;
    // создаём дисциплину программно и проверяем навигацию
    localStorage.setItem('disciplines', JSON.stringify([{
      id: 'smoke1', name: 'Smoke-дисциплина', createdAt: Date.now(),
      settings: { requireMaterial: true, requireTasks: true, requireCards: true, taskCount: 5, testQuestions: 5, passRatio: 67 },
      plan: null, exam: null, chat: [], journal: []
    }]));
    return r;
  })()`);

  // перезагружаем с «существующей» дисциплиной и кликаем по дереву
  await win.webContents.executeJavaScript('location.reload()');
  await new Promise(r => setTimeout(r, 1000));
  const check2 = await win.webContents.executeJavaScript(`(() => {
    const r = {};
    const head = document.querySelector('.tree-head');
    r.treeHasDiscipline = !!head && head.textContent.includes('Smoke');
    if (head) head.click();
    r.treeExpanded = !!document.querySelector('.tree-discipline.open');
    const subs = document.querySelectorAll('.tree-sub');
    r.treeSubsections = subs.length;
    if (subs[0]) subs[0].click();
    r.planFormShown = !!document.getElementById('plan-goal');
    // вкладка чата
    const subs2 = document.querySelectorAll('.tree-sub');
    if (subs2[1]) subs2[1].click();
    r.chatShown = !!document.getElementById('chat-input');
    r.chatGreeting = document.querySelector('.msg.ai') ? document.querySelector('.msg.ai').textContent.slice(0, 20) : null;
    // вкладка экзамена (должна быть заблокирована — нет плана)
    const subs3 = document.querySelectorAll('.tree-sub');
    if (subs3[2]) subs3[2].click();
    r.examLocked = !!document.querySelector('.exam-locked');
    // настройки дисциплины
    const subs4 = document.querySelectorAll('.tree-sub');
    if (subs4[3]) subs4[3].click();
    r.discSettingsShown = !!document.getElementById('s-save');
    return r;
  })()`);

  console.log('=== SMOKE RESULT ===');
  console.log(JSON.stringify({ ...check, ...check2, consoleErrors: errors }, null, 2));
  app.exit(0);
});
