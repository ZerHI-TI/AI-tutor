'use strict';

/* ================= Командная палитра (Ctrl+K) ================= */
const CMDK_GROUPS = ['Переход', 'Дисциплины', 'Книги', 'Проекты', 'Действия'];
const CMDK_RECENT_KEY = 'cmdk_recent';
const CMDK_RECENT_LIMIT = 5;
const CMDK_DISC_TABS = [
  { id: 'plan', label: 'План и уроки', icon: 'calendar', keywords: 'план уроки этапы' },
  { id: 'chat', label: 'Чат', icon: 'chat', keywords: 'чат тьютор общение вопросы' },
  { id: 'exam', label: 'Экзамен', icon: 'award', keywords: 'экзамен итоговый тест сертификат' },
  { id: 'settings', label: 'Настройки', icon: 'settings', keywords: 'настройки дисциплины параметры' }
];

const cmdkState = {
  open: false,
  query: '',
  commands: [],
  items: [],
  sections: [],
  selected: 0,
  prevFocus: null,
  input: null,
  swallowKeypress: false,
  expandedBooks: new Set()
};

function cmdkNorm(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е');
}

function cmdkMatchCommand(cmd, tokens) {
  const hay = cmdkNorm([cmd.title, cmd.group, cmd.hint || '', cmd.keywords || ''].join(' '));
  return tokens.every(t => hay.includes(t));
}

function cmdkGetDisciplines() {
  try { return Array.isArray(store.disciplines) ? store.disciplines : []; } catch { return []; }
}

function cmdkGetBooks() {
  try { return typeof store_books !== 'undefined' && Array.isArray(store_books.list) ? store_books.list : []; } catch { return []; }
}

function cmdkGetProjects() {
  try { return typeof store_projects !== 'undefined' && Array.isArray(store_projects.list) ? store_projects.list : []; } catch { return []; }
}

function cmdkFindBook(id) {
  return cmdkGetBooks().find(b => b.id === id);
}

function cmdkBookTitle(raw) {
  if (typeof cleanBookTitle === 'function') return cleanBookTitle(raw);
  return String(raw == null ? '' : raw).trim();
}

function cmdkFindProject(id) {
  return cmdkGetProjects().find(p => p.id === id);
}

function cmdkNavigate(...args) {
  if (typeof navigate === 'function') navigate(...args);
}

function cmdkOpenSettings(tab) {
  if (typeof openSettingsTab === 'function') openSettingsTab(tab);
  else cmdkNavigate('settings', null, tab);
}

function cmdkSetTheme(theme) {
  try { localStorage.setItem('ui_theme', theme); } catch { /* хранилище недоступно */ }
  if (typeof applyAppearance === 'function') applyAppearance();
  if (typeof renderAppearanceControls === 'function') renderAppearanceControls();
}

function buildCommands() {
  const commands = [];
  const add = (group, cmd) => {
    commands.push({
      id: cmd.id,
      group,
      title: cmd.title,
      hint: cmd.hint || '',
      icon: cmd.icon || '',
      keywords: cmd.keywords || '',
      parentId: cmd.parentId || '',
      subgroup: cmd.subgroup || '',
      childrenCount: cmd.childrenCount || 0,
      run: cmd.run
    });
  };

  add('Переход', {
    id: 'nav:dashboard', title: 'Дашборд', hint: 'Раздел → Дашборд', icon: 'home',
    keywords: 'сегодня главная старт dashboard',
    run: () => cmdkNavigate('dashboard')
  });
  add('Переход', {
    id: 'nav:calendar', title: 'Календарь', hint: 'Раздел → Календарь', icon: 'calendar',
    keywords: 'календарь неделя месяц сроки этапы планировщик',
    run: () => cmdkNavigate('calendar')
  });
  add('Переход', {
    id: 'nav:profile', title: 'Профиль', hint: 'Раздел → Профиль', icon: 'user',
    keywords: 'достижения ачивки профиль',
    run: () => cmdkNavigate('profile')
  });
  add('Переход', {
    id: 'nav:practice', title: 'Практика', hint: 'Раздел → Практика', icon: 'pencil',
    keywords: 'практика задания тренировка',
    run: () => cmdkNavigate('practice')
  });
  add('Переход', {
    id: 'nav:mistakes', title: 'Ошибки (SRS)', hint: 'Раздел → Ошибки', icon: 'target',
    keywords: 'ошибки srs повторение работа над ошибками',
    run: () => cmdkNavigate('mistakes')
  });
  add('Переход', {
    id: 'nav:projects', title: 'Проекты', hint: 'Раздел → Проекты', icon: 'layers',
    keywords: 'проекты список',
    run: () => cmdkNavigate('projects')
  });
  add('Переход', {
    id: 'nav:books', title: 'Книги', hint: 'Раздел → Книги', icon: 'library',
    keywords: 'книги разбор книги библиотека',
    run: () => cmdkNavigate('books')
  });
  add('Переход', {
    id: 'nav:settings', title: 'Настройки', hint: 'Раздел → Настройки', icon: 'settings',
    keywords: 'настройки параметры конфигурация',
    run: () => cmdkNavigate('settings')
  });

  for (const d of cmdkGetDisciplines()) {
    for (const tab of CMDK_DISC_TABS) {
      add('Дисциплины', {
        id: `disc:${d.id}:${tab.id}`,
        title: `${d.name} · ${tab.label}`,
        hint: `Дисциплина → ${tab.label}`,
        icon: tab.icon,
        keywords: `дисциплина ${d.name} ${tab.label} ${tab.keywords}`,
        run: () => {
          const target = cmdkGetDisciplines().find(x => x.id === d.id);
          if (!target) return;
          if (tab.id === 'chat' && typeof setChatUiScope === 'function') setChatUiScope({ type: 'general' });
          cmdkNavigate('discipline', target.id, tab.id);
        }
      });
    }
    add('Дисциплины', {
      id: `disc:${d.id}:chat:general`,
      title: `${d.name} · Открыть общий чат дисциплины`,
      hint: 'Дисциплина → Общий чат',
      icon: 'chat',
      keywords: `общий чат дисциплина тьютор ${d.name}`,
      run: () => {
        if (typeof openGeneralChat === 'function') openGeneralChat(d.id);
        else cmdkNavigate('discipline', d.id, 'chat');
      }
    });
    const stageItems = d.plan && Array.isArray(d.plan.items) ? d.plan.items : [];
    stageItems.forEach(it => {
      if (!it || !it.id) return;
      add('Дисциплины', {
        id: `disc:${d.id}:chat:stage:${it.id}`,
        title: `${d.name} · Открыть чат этапа «${it.title || 'Этап'}»`,
        hint: 'Дисциплина → Чат этапа',
        icon: 'chat',
        keywords: `чат этапа тьютор ${d.name} ${it.title || ''}`,
        run: () => {
          if (typeof openStageChat === 'function') openStageChat(d.id, it.id);
          else cmdkNavigate('discipline', d.id, 'chat');
        }
      });
    });
  }

  for (const b of cmdkGetBooks()) {
    const rawTitle = b.title || '';
    const bookTitle = cmdkBookTitle(rawTitle) || 'Без названия';
    const bookCmdId = `book:${b.id}`;
    const chapters = Array.isArray(b.chapters) ? b.chapters : [];
    add('Книги', {
      id: bookCmdId,
      title: bookTitle,
      hint: 'Книга → Открыть',
      icon: 'book',
      keywords: `книга ${bookTitle} ${rawTitle} читать главы тесты чат чат по книге разбор`,
      childrenCount: chapters.length,
      run: () => {
        const target = cmdkFindBook(b.id);
        if (!target) return;
        cmdkNavigate('book', null, null, target.id);
      }
    });
    if (b.lang) {
      add('Книги', {
        id: `book:${b.id}:lang`,
        title: `${bookTitle} · Языковой инструктор`,
        hint: 'Книга → Языковой инструктор',
        icon: 'sparkles',
        keywords: `книга ${bookTitle} ${rawTitle} языковой инструктор язык перевод словарь ${b.lang}`,
        run: () => {
          const target = cmdkFindBook(b.id);
          if (!target || !target.lang) return;
          cmdkNavigate('book', null, 'lang', target.id);
        }
      });
    }
    chapters.forEach((ch, idx) => {
      const chapterTitle = String(ch.title || '').trim() || `Глава ${idx + 1}`;
      add('Книги', {
        id: `book:${b.id}:chapter:${ch.id}`,
        title: chapterTitle,
        hint: 'Книга → Глава',
        icon: 'book',
        keywords: `книга ${bookTitle} ${rawTitle} глава ${chapterTitle} читать тест чат чат по книге`,
        parentId: bookCmdId,
        subgroup: `${bookTitle} → Главы`,
        run: () => {
          const target = cmdkFindBook(b.id);
          const chapter = target && (target.chapters || []).find(c => c.id === ch.id);
          if (!chapter) return;
          cmdkNavigate('book', null, null, target.id, chapter.id);
        }
      });
    });
  }

  for (const p of cmdkGetProjects()) {
    add('Проекты', {
      id: `project:${p.id}`,
      title: p.name,
      hint: `Проект → ${p.name}`,
      icon: 'layers',
      keywords: `проект ${p.name} ${p.desc || ''}`,
      run: () => {
        const target = cmdkFindProject(p.id);
        if (!target) return;
        cmdkNavigate('project', null, null, null, null, target.id);
      }
    });
  }

  if (typeof Undo !== 'undefined') {
    const lastUndo = Undo.last();
    if (lastUndo) {
      add('Действия', {
        id: 'action:undo-last',
        title: `Отменить: ${lastUndo.label}`,
        hint: 'Правка → Отменить',
        icon: 'refresh',
        keywords: 'отменить удаление undo вернуть восстановить',
        run: () => { Undo.pop(); }
      });
    }
  }
  add('Действия', {
    id: 'action:practice-new', title: 'Новая сессия практики', hint: 'Практика → Новая сессия', icon: 'plus',
    keywords: 'новая сессия практики задания создать начать',
    run: () => {
      cmdkNavigate('practice');
      const input = document.getElementById('pr-custom');
      if (input && typeof input.focus === 'function') input.focus();
    }
  });
  add('Действия', {
    id: 'action:open-general-chat', title: 'Открыть общий чат дисциплины', hint: 'Чат → Общий чат', icon: 'chat',
    keywords: 'открыть общий чат дисциплины тьютор',
    run: () => {
      const discId = (typeof current !== 'undefined' && current && current.discId) || (cmdkGetDisciplines()[0] && cmdkGetDisciplines()[0].id);
      if (!discId) { if (typeof showToast === 'function') showToast('Сначала выберите дисциплину'); return; }
      if (typeof openGeneralChat === 'function') openGeneralChat(discId);
      else cmdkNavigate('discipline', discId, 'chat');
    }
  });
  add('Действия', {
    id: 'action:open-stage-chat', title: 'Открыть чат этапа', hint: 'Чат → Чат этапа', icon: 'chat',
    keywords: 'открыть чат этапа тьютор этап',
    run: () => {
      const discId = typeof current !== 'undefined' && current ? current.discId : null;
      const d = discId && typeof getDiscipline === 'function' ? getDiscipline(discId) : (cmdkGetDisciplines()[0] || null);
      if (!d || !d.plan || !Array.isArray(d.plan.items) || !d.plan.items.length) {
        if (typeof showToast === 'function') showToast('Сначала создайте план с этапами');
        return;
      }
      const stage = (pendingChatContext && pendingChatContext.discId === d.id && d.plan.items.find(it => it.id === pendingChatContext.itemId)) || d.plan.items[0];
      if (typeof openStageChat === 'function') openStageChat(d.id, stage.id);
      else { if (typeof setChatUiScope === 'function') setChatUiScope({ type: 'stage', stageId: stage.id }); cmdkNavigate('discipline', d.id, 'chat'); }
    }
  });
  add('Действия', {
    id: 'action:settings-api', title: 'Открыть настройки API', hint: 'Настройки → API', icon: 'settings',
    keywords: 'настройки api ключ модель base url открыть',
    run: () => cmdkOpenSettings('api')
  });
  add('Действия', {
    id: 'action:settings-appearance', title: 'Внешний вид', hint: 'Настройки → Внешний вид', icon: 'sparkles',
    keywords: 'внешний вид тема шрифт акцент настройки',
    run: () => cmdkOpenSettings('appearance')
  });
  add('Действия', {
    id: 'action:chat-summarize', title: 'Сжать историю активного чата', hint: 'Чат → Сжать историю', icon: 'refresh',
    keywords: 'сжать сжать историю суммаризация сводка чат контекст',
    run: () => {
      const target = typeof getActiveSummaryTarget === 'function' ? getActiveSummaryTarget() : null;
      if (!target) {
        if (typeof showToast === 'function') showToast('Откройте чат, историю которого нужно сжать');
        return;
      }
      if (typeof showConfirmModal !== 'function') return;
      showConfirmModal('Сжать историю?', 'Старые сообщения в ' + target.label + ' будут заменены краткой сводкой. Последние сообщения останутся как есть.', async () => {
        const res = await chatMemorySummarizeNow(target.chat);
        if (res && res.changed) {
          if (typeof showToast === 'function') showToast('История свёрнута');
          if (target.rerender) target.rerender();
        } else if (res && res.noop) {
          if (typeof showToast === 'function') showToast('Сжимать пока нечего');
        }
      });
    }
  });
  add('Действия', {
    id: 'action:backup-export', title: 'Экспортировать бэкап', hint: 'Действие → Бэкап', icon: 'download',
    keywords: 'экспортировать бэкап резервная копия скачать json',
    run: () => { if (typeof exportBackup === 'function') exportBackup(); }
  });
  add('Действия', {
    id: 'action:quests-today', title: 'Квесты дня', hint: 'Дашборд → Квесты', icon: 'target',
    keywords: 'квесты задания дня цели',
    run: () => {
      if (typeof requestDashboardFocus === 'function') requestDashboardFocus('#dash-quests');
      cmdkNavigate('dashboard');
    }
  });
  add('Действия', {
    id: 'action:past-you-week', title: 'Прошлый ты: неделя', hint: 'Дашборд → Прошлый ты', icon: 'refresh',
    keywords: 'прошлый ты неделя сравнение прогресс',
    run: () => {
      if (typeof setPastYouRange === 'function') setPastYouRange('week');
      if (typeof requestDashboardFocus === 'function') requestDashboardFocus('#dash-past-you');
      cmdkNavigate('dashboard');
    }
  });
  add('Действия', {
    id: 'action:past-you-month', title: 'Прошлый ты: месяц', hint: 'Дашборд → Прошлый ты', icon: 'refresh',
    keywords: 'прошлый ты месяц сравнение прогресс',
    run: () => {
      if (typeof setPastYouRange === 'function') setPastYouRange('month');
      if (typeof requestDashboardFocus === 'function') requestDashboardFocus('#dash-past-you');
      cmdkNavigate('dashboard');
    }
  });
  add('Действия', {
    id: 'action:mistakes-review', title: 'Повторить ошибки (SRS)', hint: 'Действие → SRS', icon: 'refresh',
    keywords: 'повторить ошибки srs повторение',
    run: () => cmdkNavigate('mistakes')
  });
  add('Действия', {
    id: 'action:calendar-prev', title: 'Календарь: предыдущая неделя', hint: 'Календарь → Назад', icon: 'calendar',
    keywords: 'календарь предыдущая неделя назад сроки этапы',
    run: () => { if (typeof calendarShiftPeriod === 'function') calendarShiftPeriod(-1); }
  });
  add('Действия', {
    id: 'action:calendar-next', title: 'Календарь: следующая неделя', hint: 'Календарь → Вперёд', icon: 'calendar',
    keywords: 'календарь следующая неделя вперёд сроки этапы',
    run: () => { if (typeof calendarShiftPeriod === 'function') calendarShiftPeriod(1); }
  });
  for (const d of cmdkGetDisciplines()) {
    if (!d.plan || !Array.isArray(d.plan.items) || !d.plan.items.length) continue;
    add('Действия', {
      id: `action:auto-distribute:${d.id}`,
      title: `Авто-распределить план: ${d.name}`,
      hint: 'Календарь → Авто-распределение',
      icon: 'calendar',
      keywords: `календарь авто распределить план сроки этапы ${d.name}`,
      run: () => { if (typeof openAutoDistributeModal === 'function') openAutoDistributeModal(d.id); }
    });
  }
  if (typeof current !== 'undefined' && current && current.type === 'book' && current.bookId && current.chapterId) {
    add('Действия', {
      id: 'action:mindmap-chapter', title: 'Карта понятий: текущая глава', hint: 'Книга → Глава → Карта понятий', icon: 'mindmap',
      keywords: 'карта понятий mindmap глава книга схема конспект',
      run: () => { if (typeof openMindmap === 'function') openMindmap('chapter', { bookId: current.bookId, chapterId: current.chapterId }); }
    });
  }
  if (typeof current !== 'undefined' && current && current.type === 'discipline' && current.tab === 'plan') {
    const mapCtx = typeof getMindmapContext === 'function' ? getMindmapContext() : null;
    if (mapCtx && mapCtx.kind === 'stage') {
      add('Действия', {
        id: 'action:mindmap-stage', title: 'Карта понятий: этап', hint: 'Дисциплина → Этап → Карта понятий', icon: 'mindmap',
        keywords: 'карта понятий mindmap этап план схема конспект',
        run: () => { if (typeof openMindmap === 'function') openMindmap('stage', mapCtx); }
      });
    }
  }
  add('Действия', {
    id: 'action:theme-light', title: 'Светлая тема', hint: 'Тема → Светлая', icon: 'sparkles',
    keywords: 'тема светлая внешний вид appearance theme',
    run: () => cmdkSetTheme('light')
  });
  add('Действия', {
    id: 'action:theme-dark', title: 'Тёмная тема', hint: 'Тема → Тёмная', icon: 'sparkles',
    keywords: 'тема темная тёмная внешний вид appearance theme',
    run: () => cmdkSetTheme('dark')
  });
  add('Действия', {
    id: 'action:theme-system', title: 'Системная тема', hint: 'Тема → Системная', icon: 'sparkles',
    keywords: 'тема системная авто внешний вид appearance theme',
    run: () => cmdkSetTheme('system')
  });

  return commands;
}

function filterCommands(query, commands) {
  const all = Array.isArray(commands) ? commands : buildCommands();
  const q = cmdkNorm(query).trim();
  if (!q) return all.slice();
  const tokens = q.split(/\s+/).filter(Boolean);
  return all.filter(cmd => cmdkMatchCommand(cmd, tokens));
}

function cmdkReadRecent() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CMDK_RECENT_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter(x => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function cmdkWriteRecent(ids) {
  try { localStorage.setItem(CMDK_RECENT_KEY, JSON.stringify(ids.slice(0, CMDK_RECENT_LIMIT))); } catch { /* игнорируем */ }
}

function cmdkPushRecent(id) {
  if (!id) return;
  const ids = cmdkReadRecent().filter(x => x !== id);
  ids.unshift(id);
  cmdkWriteRecent(ids);
}

function cmdkBuildView() {
  const query = cmdkState.query.trim();
  const groups = [];
  if (!query) {
    const recentIds = cmdkReadRecent();
    const recentItems = [];
    for (const id of recentIds) {
      const cmd = cmdkState.commands.find(c => c.id === id);
      if (cmd && !recentItems.includes(cmd)) recentItems.push(cmd);
    }
    if (recentItems.length) groups.push({ name: 'Недавние', items: recentItems });
    const recentSet = new Set(recentItems.map(c => c.id));
    const isCollapsedChapter = c => !!(c.parentId && !cmdkState.expandedBooks.has(c.parentId));
    for (const group of CMDK_GROUPS) {
      const items = cmdkState.commands.filter(c => c.group === group && !recentSet.has(c.id) && !isCollapsedChapter(c));
      if (items.length) groups.push({ name: group, items });
    }
  } else {
    const matched = filterCommands(query, cmdkState.commands);
    for (const group of CMDK_GROUPS) {
      const items = matched.filter(c => c.group === group);
      if (items.length) groups.push({ name: group, items });
    }
  }
  const items = groups.flatMap(g => g.items);
  return { groups, items };
}

function cmdkUpdateSelection() {
  const overlay = document.getElementById('cmdk');
  if (!overlay) return;
  const rows = overlay.querySelectorAll('.cmdk-row');
  rows.forEach(row => {
    const selected = +row.dataset.index === cmdkState.selected;
    row.setAttribute('aria-selected', selected ? 'true' : 'false');
  });
  const input = overlay.querySelector('.cmdk-input');
  if (input) {
    if (cmdkState.selected >= 0) input.setAttribute('aria-activedescendant', `cmdk-opt-${cmdkState.selected}`);
    else input.removeAttribute('aria-activedescendant');
  }
  const active = overlay.querySelector(`.cmdk-row[data-index="${cmdkState.selected}"]`);
  if (active && typeof active.scrollIntoView === 'function') {
    try { active.scrollIntoView({ block: 'nearest' }); } catch { /* не критично */ }
  }
}

function renderCommandPalette() {
  if (!cmdkState.open) return null;
  const view = cmdkBuildView();
  cmdkState.items = view.items;
  cmdkState.sections = view.groups;
  if (!view.items.length) cmdkState.selected = -1;
  else if (cmdkState.selected < 0 || cmdkState.selected >= view.items.length) cmdkState.selected = 0;

  let overlay = document.getElementById('cmdk');
  if (!overlay) {
    overlay = el(`<div id="cmdk" class="cmdk-overlay" role="dialog" aria-modal="true" aria-label="Командная палитра">
      <div class="cmdk-panel">
        <input id="cmdk-input" class="cmdk-input" type="text" placeholder="Поиск команд…" autocomplete="off" spellcheck="false" aria-label="Поиск команд" aria-controls="cmdk-list">
        <div id="cmdk-list" class="cmdk-list" role="listbox" aria-label="Команды"></div>
        <div class="cmdk-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> выбор</span>
          <span><kbd>←</kbd><kbd>→</kbd> главы</span>
          <span><kbd>Enter</kbd> выполнить</span>
          <span><kbd>Tab</kbd> секция</span>
          <span><kbd>Esc</kbd> закрыть</span>
        </div>
      </div>
    </div>`);
    document.body.appendChild(overlay);
    overlay.addEventListener('mousedown', e => {
      if (e.target === overlay) closeCommandPalette();
    });
    const input = overlay.querySelector('.cmdk-input');
    input.value = cmdkState.query;
    input.addEventListener('input', () => {
      cmdkState.query = input.value;
      cmdkState.selected = 0;
      renderCommandPalette();
    });
    cmdkState.input = input;
  }

  const list = overlay.querySelector('#cmdk-list');
  list.innerHTML = '';
  if (!view.items.length) {
    list.appendChild(el('<div class="cmdk-empty">Ничего не найдено</div>'));
    cmdkUpdateSelection();
    return overlay;
  }

  const queryMode = !!cmdkState.query.trim();
  let index = 0;
  for (const section of view.groups) {
    const groupEl = el(`<div class="cmdk-group"><div class="cmdk-group-title">${escapeHtml(section.name)}</div></div>`);
    let lastSubgroup = '';
    for (const cmd of section.items) {
      const subgroup = cmd.subgroup || '';
      if (subgroup && subgroup !== lastSubgroup) {
        groupEl.appendChild(el(`<div class="cmdk-subgroup-title">${escapeHtml(subgroup)}</div>`));
      }
      lastSubgroup = subgroup;
      const i = index++;
      const expanded = cmdkState.expandedBooks.has(cmd.id);
      const toggleLabel = expanded ? 'Свернуть главы' : 'Развернуть главы';
      const toggle = !queryMode && cmd.childrenCount
        ? `<button type="button" class="cmdk-book-toggle${expanded ? ' expanded' : ''}" tabindex="-1" aria-expanded="${expanded ? 'true' : 'false'}" aria-label="${toggleLabel}" title="${toggleLabel}">${icon('chevron')}</button>`
        : '';
      const row = el(`<div class="cmdk-row${cmd.parentId ? ' cmdk-row-child' : ''}" role="option" id="cmdk-opt-${i}" data-index="${i}" aria-selected="${i === cmdkState.selected ? 'true' : 'false'}" title="${escapeHtml(cmd.title)}">
        ${toggle}
        <span class="icon cmdk-row-icon">${cmd.icon ? icon(cmd.icon) : ''}</span>
        <span class="cmdk-row-title">${escapeHtml(cmd.title)}</span>
        ${cmd.hint ? `<span class="cmdk-row-hint">${escapeHtml(cmd.hint)}</span>` : ''}
      </div>`);
      const toggleEl = row.querySelector('.cmdk-book-toggle');
      if (toggleEl) {
        toggleEl.addEventListener('mousedown', e => e.preventDefault());
        toggleEl.addEventListener('click', e => {
          e.stopPropagation();
          cmdkToggleBook(cmd.id);
        });
      }
      row.addEventListener('mousemove', () => {
        if (cmdkState.selected === i) return;
        cmdkState.selected = i;
        cmdkUpdateSelection();
      });
      row.addEventListener('click', () => cmdkExecute(cmd));
      groupEl.appendChild(row);
    }
    list.appendChild(groupEl);
  }
  cmdkUpdateSelection();
  return overlay;
}

function cmdkExecute(cmd) {
  if (!cmd) return;
  cmdkPushRecent(cmd.id);
  closeCommandPalette();
  cmd.run();
}

function cmdkMoveSelection(delta) {
  const len = cmdkState.items.length;
  if (!len) return;
  cmdkState.selected = (cmdkState.selected + delta + len) % len;
  cmdkUpdateSelection();
}

function cmdkJumpSection(dir) {
  const items = cmdkState.items;
  if (!items.length) return;
  const starts = [];
  let pos = 0;
  for (const section of cmdkState.sections) {
    starts.push(pos);
    pos += section.items.length;
  }
  if (!starts.length) return;
  let currentSection = 0;
  for (let i = 0; i < starts.length; i++) {
    if (starts[i] <= cmdkState.selected) currentSection = i;
  }
  const next = dir > 0
    ? (starts[currentSection + 1] != null ? currentSection + 1 : 0)
    : (currentSection > 0 ? currentSection - 1 : starts.length - 1);
  cmdkState.selected = starts[next];
  cmdkUpdateSelection();
}

function cmdkRenderKeepingSelection(targetId) {
  renderCommandPalette();
  const idx = cmdkState.items.findIndex(c => c.id === targetId);
  if (idx >= 0) {
    cmdkState.selected = idx;
    cmdkUpdateSelection();
  }
}

function cmdkToggleBook(bookId) {
  if (!bookId) return;
  if (cmdkState.expandedBooks.has(bookId)) cmdkState.expandedBooks.delete(bookId);
  else cmdkState.expandedBooks.add(bookId);
  cmdkRenderKeepingSelection(bookId);
}

function cmdkHandleExpandKey(dir) {
  if (cmdkState.query.trim()) return false;
  const cmd = cmdkState.items[cmdkState.selected];
  if (!cmd) return false;
  if (dir > 0) {
    if (!cmd.childrenCount) return false;
    if (!cmdkState.expandedBooks.has(cmd.id)) {
      cmdkToggleBook(cmd.id);
      return true;
    }
    const childIdx = cmdkState.items.findIndex(c => c.parentId === cmd.id);
    if (childIdx >= 0) {
      cmdkState.selected = childIdx;
      cmdkUpdateSelection();
    }
    return true;
  }
  if (cmd.parentId) {
    const parentId = cmd.parentId;
    cmdkState.expandedBooks.delete(parentId);
    cmdkRenderKeepingSelection(parentId);
    return true;
  }
  if (cmd.childrenCount && cmdkState.expandedBooks.has(cmd.id)) {
    cmdkToggleBook(cmd.id);
    return true;
  }
  return false;
}

function openCommandPalette() {
  if (cmdkState.open) return;
  cmdkState.open = true;
  const active = document.activeElement;
  cmdkState.prevFocus = active && active !== document.body ? active : null;
  cmdkState.query = '';
  cmdkState.commands = buildCommands();
  cmdkState.expandedBooks = new Set();
  cmdkState.selected = 0;
  const overlay = renderCommandPalette();
  const input = overlay && overlay.querySelector('.cmdk-input');
  if (input) {
    input.value = '';
    input.focus();
  }
}

function closeCommandPalette() {
  if (!cmdkState.open) return;
  const overlay = document.getElementById('cmdk');
  if (overlay) overlay.remove();
  cmdkState.open = false;
  cmdkState.input = null;
  cmdkState.items = [];
  cmdkState.sections = [];
  cmdkState.query = '';
  cmdkState.expandedBooks = new Set();
  const prev = cmdkState.prevFocus;
  cmdkState.prevFocus = null;
  if (prev && document.contains(prev) && typeof prev.focus === 'function') {
    try { prev.focus(); } catch { /* элемент недоступен */ }
  }
}

function toggleCommandPalette() {
  if (cmdkState.open) closeCommandPalette();
  else openCommandPalette();
}

function cmdkIsToggleKey(e) {
  return !!(e && (e.ctrlKey || e.metaKey) && !e.altKey &&
    ((typeof e.key === 'string' && e.key.toLowerCase() === 'k') || e.code === 'KeyK'));
}

document.addEventListener('keydown', function(e) {
  if (document.getElementById('hotkey-record-modal')) return;
  if (cmdkIsToggleKey(e)) {
    e.preventDefault();
    e.stopPropagation();
    cmdkState.swallowKeypress = true;
    toggleCommandPalette();
    return;
  }
  cmdkState.swallowKeypress = false;
  if (!cmdkState.open) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeCommandPalette();
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    e.stopPropagation();
    cmdkMoveSelection(1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    e.stopPropagation();
    cmdkMoveSelection(-1);
  } else if (e.key === 'ArrowRight') {
    if (cmdkHandleExpandKey(1)) {
      e.preventDefault();
      e.stopPropagation();
    }
  } else if (e.key === 'ArrowLeft') {
    if (cmdkHandleExpandKey(-1)) {
      e.preventDefault();
      e.stopPropagation();
    }
  } else if (e.key === 'Enter') {
    e.preventDefault();
    e.stopPropagation();
    cmdkExecute(cmdkState.items[cmdkState.selected]);
  } else if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    e.stopPropagation();
    cmdkJumpSection(e.shiftKey ? -1 : 1);
  }
}, true);

document.addEventListener('keypress', function(e) {
  if (cmdkIsToggleKey(e) || (cmdkState.swallowKeypress && (e.ctrlKey || e.metaKey))) {
    e.preventDefault();
    e.stopPropagation();
  }
  cmdkState.swallowKeypress = false;
}, true);
