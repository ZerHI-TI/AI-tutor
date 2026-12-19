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
    r.chatScopeTabs = document.querySelectorAll('.chat-scope-tab').length;
    r.chatGreeting = document.querySelector('.msg.ai') ? document.querySelector('.msg.ai').textContent.slice(0, 20) : null;
    // вкладка экзамена (должна быть заблокирована — нет плана)
    const subs3 = document.querySelectorAll('.tree-sub');
    if (subs3[2]) subs3[2].click();
    r.examLocked = !!document.querySelector('.exam-locked');
    // настройки дисциплины
    const subs4 = document.querySelectorAll('.tree-sub');
    if (subs4[3]) subs4[3].click();
    r.discSettingsShown = !!document.getElementById('s-save');
    r.freezeControlShown = !!document.querySelector('.freeze-btn');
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
    // антиштраф: серия, заморозки в настройках и блок просрочек на дашборде
    try { r.pomoStreakState = getStreakState(); } catch (e) { r.pomoStreakStateError = String(e && e.message || e); }
    renderPomodoroSettings();
    r.pomoFreezesLine = (document.querySelector('#settings-focus .pomo-freezes-line') || {}).textContent || null;
    r.pomoFreezesSelect = !!document.querySelector('#settings-focus [data-pomo-setting="freezesPerMonth"]');
    navigate('dashboard');
    const dash = document.getElementById('view-dashboard');
    r.pomoCardRendered = !!dash.querySelector('.pomo-card');
    const overdueText = dash.querySelector('.dash-overdue-text');
    r.overdueSummaryOk = !overdueText || /Просрочено .* −\\d+ XP\\. Закрой один сегодня — вернёшь \\+15 XP/.test(overdueText.textContent);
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

  const check6 = await win.webContents.executeJavaScript(`(async () => {
    const r = {};
    const source = 'mindmap\\n  Smoke карта\\n    Понятие\\n      Деталь\\n    Второе\\n      Ещё';
    r.mindmapLoaded = !!(window.mermaid && typeof window.mermaid.render === 'function');
    r.mindmapVersion = (window.mermaid && window.mermaid.version) || null;
    try {
      await window.mermaid.parse(source);
      r.mindmapParse = true;
    } catch (e) { r.mindmapParse = false; r.mindmapParseError = String(e && e.message || e); }
    try {
      const discs = JSON.parse(localStorage.getItem('disciplines') || '[]');
      const smokeDisc = discs.find(d => d.id === 'smoke1');
      if (smokeDisc && !(smokeDisc.plan && Array.isArray(smokeDisc.plan.items) && smokeDisc.plan.items.some(it => it.id === 'item_0'))) {
        smokeDisc.plan = {
          goal: 'Smoke', deadline: '2099-01-01', hoursPerDay: '1', createdAt: Date.now(), summary: '',
          items: [{
            id: 'item_0', title: 'Smoke этап 1', description: 'smoke', dueDate: Date.now() + 86400000, unlockDate: null,
            status: 'pending', attempts: 0, score: null, completedAt: null,
            lesson: { material: false, tasks: false, cards: false }, materialText: null
          }]
        };
        localStorage.setItem('disciplines', JSON.stringify(discs));
      }
      localStorage.setItem('store_mindmaps', JSON.stringify({
        'disc:smoke1:item_0': {
          mermaid: source, notes: { 'Понятие': 'Ключевое понятие из материала', 'Деталь': 'Уточнение к понятию' },
          ts: Date.now(), model: 'smoke-model', source: 'stage', title: 'Smoke этап 1', truncated: false
        }
      }));
      navigate('discipline', 'smoke1', 'plan');
      await openMindmap('stage', { discId: 'smoke1', stageId: 'item_0' });
      await new Promise(done => setTimeout(done, 300));
      r.mindmapModal = !!document.getElementById('mindmap-modal');
      r.mindmapSvg = !!(document.querySelector('#mindmap-canvas svg'));
      r.mindmapNodes = document.querySelectorAll('#mindmap-canvas .mindmap-node').length;
      r.mindmapNoError = !document.querySelector('#mindmap-canvas .mindmap-error');
      r.mindmapFooter = (document.querySelector('.mindmap-footer') || {}).textContent || '';
      const stage = document.querySelector('#mindmap-canvas .mindmap-stage');
      const canvas = document.getElementById('mindmap-canvas');
      r.mindmapFitted = !!stage && /scale\\(/.test(stage.style.transform) && !/translate\\(0px, 0px\\)/.test(stage.style.transform);
      r.mindmapCanvasSize = canvas ? [canvas.clientWidth, canvas.clientHeight] : null;
      const tip = document.querySelector('#mindmap-canvas .mindmap-tooltip');
      for (const node of document.querySelectorAll('#mindmap-canvas .mindmap-node')) {
        node.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 40, clientY: 40 }));
        if (tip && !tip.classList.contains('hidden') && tip.textContent) {
          r.mindmapTooltip = tip.textContent;
          r.mindmapTooltipNode = (node.textContent || '').trim();
          break;
        }
      }
      const svgEl = document.querySelector('#mindmap-canvas svg');
      r.mindmapSvgPx = svgEl ? [svgEl.getAttribute('width'), svgEl.getAttribute('height')] : null;
      closeMindmap();
      r.mindmapClosed = !document.getElementById('mindmap-modal');
    } catch (e) { r.mindmapRenderError = String(e && e.message || e); }
    return r;
  })()`);
  await new Promise(r => setTimeout(r, 300));

  const check7 = await win.webContents.executeJavaScript(`(async () => {
    const r = {};
    // реальные проблемные ответы: два корня + спецсимволы + слишком глубокая вложенность
    const tricky = [
      'Вот карта:',
      '\`\`\`mermaid',
      'mindmap',
      '  Тема A (основное)',
      '  Тема B',
      '    (деталь)',
      '      глубже',
      '        ещё глубже',
      '          совсем',
      '            слишком',
      '\`\`\`'
    ].join('\\n');
    const res = await validateMindmap(tricky, { rootLabel: 'Общая тема' });
    r.trickyOk = res.ok;
    r.trickyError = res.error || null;
    r.trickySource = res.source;
    if (res.ok) {
      const lines = res.source.split('\\n').slice(1).filter(l => l.trim() && !l.trim().startsWith('%%'));
      r.trickyRoots = lines.filter(l => /^\\s{2}\\S/.test(l)).length;
      r.trickyMaxIndent = Math.max(...lines.map(l => l.match(/^(\\s*)/)[1].length));
      try {
        const out = await window.mermaid.render('smoke-tricky', res.source);
        r.trickyRendered = !!(out && out.svg && out.svg.indexOf('<svg') === 0);
      } catch (e) { r.trickyRendered = false; r.trickyRenderError = String(e && e.message || e); }
    }
    // одно «плоское» дерево на 60 узлов должно сохраниться до 40 без ошибки
    const many = ['mindmap', '  Корень', ...Array.from({ length: 60 }, (_, i) => '    Узел ' + i)].join('\\n');
    const manyRes = await validateMindmap(many);
    r.manyOk = manyRes.ok;
    r.manyNodes = manyRes.ok ? manyRes.source.split('\\n').slice(1).filter(l => l.trim()).length : 0;
    return r;
  })()`);
  await new Promise(r => setTimeout(r, 200));

  const check8 = await win.webContents.executeJavaScript(`(async () => {
    const r = {};
    // старая карта из прежней версии: два корня и скобки в подписи — должна открыться и починиться
    localStorage.setItem('store_mindmaps', JSON.stringify({
      'disc:smoke1:item_0': {
        mermaid: 'mindmap\\n  Тема A\\n  Тема B (уточнение)\\n    Деталь',
        ts: Date.now(), model: 'old-model', source: 'stage', title: 'Smoke этап 1', truncated: false
      }
    }));
    await openMindmap('stage', { discId: 'smoke1', stageId: 'item_0' });
    await new Promise(done => setTimeout(done, 300));
    r.oldCardRendered = !!document.querySelector('#mindmap-canvas svg');
    r.oldCardNoError = !document.querySelector('#mindmap-canvas .mindmap-error');
    const healed = JSON.parse(localStorage.getItem('store_mindmaps'))['disc:smoke1:item_0'].mermaid;
    r.oldCardRoot = healed.split('\\n')[1].trim();
    r.oldCardRoots = healed.split('\\n').slice(1).filter(l => /^\\s{2}\\S/.test(l)).length;
    closeMindmap();
    r.oldCardClosed = !document.getElementById('mindmap-modal');
    return r;
  })()`);
  await new Promise(r => setTimeout(r, 200));

  const check9 = await win.webContents.executeJavaScript(`(async () => {
    const r = {};
    // круглый корень: подпись должна быть по центру, белой и не выходить за круг
    localStorage.setItem('store_mindmaps', JSON.stringify({
      'disc:smoke1:item_0': {
        mermaid: 'mindmap\\n  root((Центральный узел))\\n    Понятие\\n      Деталь',
        notes: {}, ts: Date.now(), model: 'smoke-model', source: 'stage', title: 'Smoke этап 1', truncated: false
      }
    }));
    await openMindmap('stage', { discId: 'smoke1', stageId: 'item_0' });
    await new Promise(done => setTimeout(done, 300));
    const root = document.querySelector('#mindmap-canvas .mindmap-node.section-root');
    const circle = root && root.querySelector('circle');
    const text = root && root.querySelector('.label text');
    if (circle && text) {
      const cb = circle.getBoundingClientRect();
      const tb = text.getBoundingClientRect();
      const cx = cb.left + cb.width / 2;
      const cy = cb.top + cb.height / 2;
      const tx = tb.left + tb.width / 2;
      const ty = tb.top + tb.height / 2;
      r.mindmapRootLabel = (text.textContent || '').trim();
      r.mindmapRootOffset = [Math.round((tx - cx) * 10) / 10, Math.round((ty - cy) * 10) / 10];
      r.mindmapRootCentered = Math.abs(tx - cx) <= 1.5 && Math.abs(ty - cy) <= 1.5;
      r.mindmapRootTextFill = getComputedStyle(text).fill;
      r.mindmapRootWhite = r.mindmapRootTextFill === 'rgb(255, 255, 255)';
      const rr = cb.width / 2;
      const corners = [[tb.left, tb.top], [tb.right, tb.top], [tb.left, tb.bottom], [tb.right, tb.bottom]];
      r.mindmapRootInside = corners.every(([x, y]) => Math.hypot(x - cx, y - cy) <= rr + 1);
      r.mindmapRootRadius = Math.round(rr);
      r.mindmapRootTextBox = [Math.round(tb.width), Math.round(tb.height)];
    } else {
      r.mindmapRootCentered = false;
      r.mindmapRootWhite = false;
      r.mindmapRootInside = false;
    }
    closeMindmap();
    return r;
  })()`);
  await new Promise(r => setTimeout(r, 200));

  console.log('=== SMOKE RESULT ===');
  console.log(JSON.stringify({ ...check, ...check2, ...checkCalendar, ...check3, ...check4, ...check5, ...check6, ...check7, ...check8, ...check9, consoleErrors: errors }, null, 2));
  app.exit(0);
});
