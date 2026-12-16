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

  // Календарь: неделя, месяц, «Без срока», бейдж просрочки, модалка авто-распределения
  const checkCalendar = await win.webContents.executeJavaScript(`(() => {
    const r = {};
    const dayEnd = n => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(23, 59, 59, 999); return d.getTime(); };
    const stage = (id, title, due) => ({
      id, title, description: 'smoke', dueDate: due, unlockDate: null, status: 'pending',
      attempts: 0, score: null, completedAt: null,
      lesson: { material: false, tasks: false, cards: false }, materialText: null
    });
    const list = JSON.parse(localStorage.getItem('disciplines') || '[]');
    const disc = list[0];
    disc.plan = {
      goal: 'Smoke-план', deadline: '2099-01-01', hoursPerDay: '1', createdAt: Date.now(), summary: '',
      items: [
        stage('item_0', 'Smoke этап 1', dayEnd(1)),
        stage('item_1', 'Smoke этап 2', dayEnd(3)),
        stage('item_2', 'Smoke без срока', null),
        stage('item_3', 'Smoke просрочен', dayEnd(-1))
      ]
    };
    localStorage.setItem('disciplines', JSON.stringify(list));
    navigate('calendar');
    r.calendarActive = document.getElementById('view-calendar').classList.contains('active');
    r.calendarDays = document.querySelectorAll('.cal-grid--week .cal-day').length;
    r.calendarChips = document.querySelectorAll('.cal-stage-chip').length;
    r.calendarUndated = !!document.querySelector('.cal-undated');
    r.calendarOverdue = !!document.querySelector('.cal-stage-chip--overdue');
    const badge = document.getElementById('calendar-badge');
    r.calendarBadge = !!badge && !badge.classList.contains('hidden') && badge.textContent === '1';
    document.querySelector('.cal-mode [data-mode="month"]').click();
    r.calendarMonth = !!document.querySelector('.cal-grid--month');
    r.calendarMonthDays = document.querySelectorAll('.cal-grid--month .cal-day').length;
    document.querySelector('.cal-mode [data-mode="week"]').click();
    openAutoDistributeModal('smoke1');
    r.calendarAutoModal = !!document.querySelector('.cal-modal');
    r.calendarAutoPreview = !!document.querySelector('.cal-auto-table');
    document.querySelector('.cal-modal .modal-cancel').click();
    r.calendarAutoClosed = !document.querySelector('.cal-modal');

    // Настоящий Chromium: dragover не отдаёт данные через getData — проверяем перенос.
    // Отдельный план из одного этапа, чтобы drop не уходил в каскадное подтверждение.
    disc.plan.items = [stage('item_dnd', 'DnD-этап', null)];
    localStorage.setItem('disciplines', JSON.stringify(list));
    navigate('calendar');
    calendarShiftPeriod(1);
    const chip = document.querySelector('.cal-undated .cal-stage-chip[data-stage="item_dnd"]');
    const cells = document.querySelectorAll('.cal-grid--week .cal-day');
    const cell = cells[cells.length - 1];
    const dt = new DataTransfer();
    const mk = type => new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt });
    chip.dispatchEvent(mk('dragstart'));
    const over = mk('dragover');
    cell.dispatchEvent(over);
    r.calendarDragOver = over.defaultPrevented && cell.classList.contains('cal-day--drop');
    cell.dispatchEvent(mk('drop'));
    const dndItems = getDiscipline('smoke1').plan.items;
    r.calendarDragDropped = dndItems[0] && stageDueKey(dndItems[0]) === cell.dataset.day;
    return r;
  })()`);

  const check3 = await win.webContents.executeJavaScript(`(async () => {
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px';
    document.body.appendChild(box);
    box.innerHTML = md('Формула $\\\\frac{a_1}{b^2}$ и $$x^2$$');
    const katexEl = box.querySelector('.katex');
    const r = {
      mathRendered: !!katexEl,
      mathDisplay: !!box.querySelector('.katex-display'),
      mathNoError: !box.querySelector('.katex-error'),
      mathCssLoaded: !!katexEl && /KaTeX_Main/.test(getComputedStyle(katexEl).fontFamily),
      mathCssOverride: (() => {
        const d = box.querySelector('.katex-display');
        return !!d && getComputedStyle(d).overflowX === 'auto';
      })(),
      mathKatexVersion: (window.katex && window.katex.version) || null
    };
    await document.fonts.ready;
    r.mathFontsLoaded = document.fonts.check('16px KaTeX_Main');
    const quiz = document.createElement('div');
    renderQuiz(quiz, [{ q: 'Чему равно $x^2$?', options: ['$4$', '$5$'], correct: 0, explanation: '$2^2=4$' }], null);
    r.mathQuiz = quiz.querySelectorAll('.katex').length >= 3;
    const cards = document.createElement('div');
    renderFlashcards(cards, [{ front: '$x$', back: '$$y^2$$' }]);
    r.mathCards = !!cards.querySelector('.flash-back .katex-display');
    const tasks = document.createElement('div');
    renderTasks(tasks, [{ question: 'Найдите $f(x)$', answer: 'x', xp: 1 }]);
    r.mathTasks = !!tasks.querySelector('.task-q .katex');
    box.remove();
    return r;
  })()`);
  await new Promise(r => setTimeout(r, 500));

  const check4 = await win.webContents.executeJavaScript(`(async () => {
    const r = {};
    const prevSettings = getPomodoroSettings();
    savePomodoroSettings({ sound: false, notify: false });
    r.pomoWidget = !!document.getElementById('sidebar-timer');
    r.pomoSettings = !!document.getElementById('settings-focus');
    pomodoroStart({ label: 'smoke' });
    await new Promise(done => setTimeout(done, 300));
    r.pomoRunning = pomodoroGetState().status === 'running';
    r.pomoTitle = /^⏱ \\d{2}:\\d{2} — AI-тьютор$/.test(document.title);
    r.pomoWidgetTime = (document.querySelector('#sidebar-timer .st-time') || {}).textContent || null;
    openPomodoroOverlay();
    r.pomoOverlay = !!document.getElementById('focus-overlay');
    r.pomoOverlayTime = (document.querySelector('#focus-overlay .focus-time') || {}).textContent || null;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    r.pomoOverlayClosed = !document.getElementById('focus-overlay');
    r.pomoKeepsRunning = pomodoroGetState().status === 'running';
    pomodoroStop({ confirm: false });
    r.pomoIdle = pomodoroGetState().status === 'idle';
    r.pomoTitleRestored = document.title === 'AI-тьютор';
    document.querySelector('#sidebar-timer .st-toggle').click();
    r.pomoWidgetButton = pomodoroGetState().status === 'running';
    document.querySelector('#sidebar-timer .st-focus').click();
    r.pomoWidgetFocusBtn = !!document.getElementById('focus-overlay');
    togglePomodoroFocus();
    r.pomoOverlayToggle = !document.getElementById('focus-overlay');
    pomodoroStop({ confirm: false });
    savePomodoroSettings(prevSettings);
    return r;
  })()`);

  const check5 = await win.webContents.executeJavaScript(`(async () => {
    const r = {};
    const b = {
      id: 'smoke_undo_book', title: 'Smoke Undo', format: 'txt', createdAt: Date.now(),
      chapters: [{ id: 'ch0', title: 'Глава', status: 'unread', quiz: null, sections: [] }],
      finalExam: null, chat: [], doneAt: null
    };
    saveBook(b);
    await bookTextStore.set('book_' + b.id, { chapters: [{ text: 'Читаемый текст smoke', sections: [] }] });
    await deleteBookSoft(b.id);
    r.undoBookDeleted = !getBook(b.id);
    const marked = await bookTextStore.get('book_' + b.id);
    r.undoBookMarked = !!(marked && marked.deletedAt);
    r.undoEntryKind = Undo.last() && Undo.last().kind;
    r.undoRestored = await Undo.pop();
    r.undoBookBack = !!getBook(b.id);
    const restored = await bookTextStore.get('book_' + b.id);
    r.undoTextReadable = !!(restored && !restored.deletedAt && restored.chapters && /Читаемый текст/.test(restored.chapters[0].text));
    r.undoToastAction = !!document.querySelector('.toast-action');
    return r;
  })()`);

  console.log('=== SMOKE RESULT ===');
  console.log(JSON.stringify({ ...check, ...check2, ...checkCalendar, ...check3, ...check4, ...check5, consoleErrors: errors }, null, 2));
  app.exit(0);
});
