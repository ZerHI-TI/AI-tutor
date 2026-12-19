'use strict';

/* ================= Бэкап и восстановление ================= */
async function exportBackup() {
  let roles = {};
  try { roles = JSON.parse(localStorage.getItem('api_roles') || '{}'); } catch { /* пусто */ }
  // тексты книг лежат в IndexedDB — подтягиваем для полного бэкапа
  const bookTexts = {};
  for (const b of store_books.list) {
    try {
      const t = await bookTextStore.get('book_' + b.id);
      if (t) bookTexts[b.id] = t;
    } catch { /* пропускаем */ }
  }
  const data = {
    version: 2,
    exportedAt: new Date().toISOString(),
    disciplines: store.disciplines.map(d => (typeof normalizeDiscipline === 'function' ? normalizeDiscipline(d) : d)),
    chats: typeof exportChatScopes === 'function' ? exportChatScopes() : {},
    activity: store.activity,
    profile: getProfile(),
    achievements: getAch(),
    books: store_books.list,
    bookTexts,
    langDict: getLangDict(),
    practiceSessions: store_practice.sessions,
    projects: store_projects.list,
    topicMastery: store_mastery.topics,
    mistakeJournal: store_mistakes.entries,
    hotkeys: getHotkeyOverrides(),
    pomodoroSessions: getPomodoroSessions(),
    pomodoroSettings: getPomodoroSettings(),
    pomodoroState: pomodoroGetState(),
    pomodoro_streak: getPomodoroStreak(),
    calendarSettings: getCalendarSettings(),
    quests: typeof getQuests === 'function' ? getQuests() : null,
    mindmaps: getMindmaps(),
    usageLog: typeof getUsageLog === 'function' ? getUsageLog() : [],
    usageBudget: typeof getUsageBudget === 'function' ? getUsageBudget() : null,
    usagePrices: typeof getUsagePrices === 'function' ? getUsagePrices() : {},
    reviewLog: typeof getDailyLog === 'function' ? getDailyLog('review') : {},
    cardsLog: typeof getDailyLog === 'function' ? getDailyLog('card') : {},
    chapterLog: typeof getDailyLog === 'function' ? getDailyLog('chapter') : {},
    langLog: typeof getDailyLog === 'function' ? getDailyLog('lang') : {},
    dashboardEveningSummary: typeof getEveningSummaryDate === 'function' ? getEveningSummaryDate() : '',
    api: { baseUrl: settings.baseUrl, model: settings.model, roles } // ключ API не экспортируется
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'ai-tutor-backup-' + todayKey() + '.json';
  a.click();
  URL.revokeObjectURL(a.href);
}

async function importBackup(data) {
  if (!data || !Array.isArray(data.disciplines)) {
    throw new Error('Файл не похож на бэкап AI-тьютора (нет массива disciplines).');
  }
  const isPlainObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const legacyChats = {};
  const normalizedDisciplines = data.disciplines.map(raw => {
    let copy;
    try { copy = JSON.parse(JSON.stringify(raw)); } catch { copy = raw; }
    if (!isPlainObject(copy)) return copy;
    if (isPlainObject(copy) && (Object.prototype.hasOwnProperty.call(copy, 'chat') || Object.prototype.hasOwnProperty.call(copy, 'chatSummary'))) {
      const oldChat = Array.isArray(copy.chat) ? copy.chat : [];
      const oldSummary = isPlainObject(copy.chatSummary) ? copy.chatSummary : null;
      if (oldChat.length || oldSummary) {
        legacyChats['chat:' + copy.id + ':general'] = { messages: oldChat, chatSummary: oldSummary, draft: '', updatedAt: 0 };
      }
      try { delete copy.chat; } catch { /* пусто */ }
      try { delete copy.chatSummary; } catch { /* пусто */ }
    }
    return typeof normalizeDiscipline === 'function' ? normalizeDiscipline(copy) : copy;
  }).filter(d => isPlainObject(d));
  store.disciplines = normalizedDisciplines;
  if (typeof replaceAllChatScopes === 'function') {
    if (isPlainObject(data.chats)) {
      const mergedChats = { ...data.chats };
      for (const [key, value] of Object.entries(legacyChats)) {
        if (!mergedChats[key]) mergedChats[key] = value;
      }
      replaceAllChatScopes(mergedChats);
    } else if (Object.keys(legacyChats).length) {
      for (const [key, value] of Object.entries(legacyChats)) {
        const imported = typeof normalizeImportedChatKey === 'function' ? normalizeImportedChatKey(key, value) : null;
        if (imported) saveChatScope(imported.discId, imported.scope, imported.data);
      }
    }
  }
  if (isPlainObject(data.activity)) store.activity = data.activity;
  if (isPlainObject(data.profile)) saveProfile(data.profile);
  if (isPlainObject(data.achievements)) saveAch(data.achievements);
  if (Array.isArray(data.books)) {
    store_books.list = data.books;
    if (isPlainObject(data.bookTexts)) {
      for (const [id, t] of Object.entries(data.bookTexts)) {
        try { await bookTextStore.set('book_' + id, t); } catch { /* пропускаем */ }
      }
    }
  }
  if (Array.isArray(data.practiceSessions)) store_practice.sessions = data.practiceSessions;
  if (Array.isArray(data.projects)) store_projects.list = data.projects;
  if (Array.isArray(data.langDict)) store_lang.entries = data.langDict;
  if (isPlainObject(data.topicMastery)) store_mastery.topics = data.topicMastery;
  if (Array.isArray(data.mistakeJournal)) store_mistakes.entries = data.mistakeJournal;
  if (isPlainObject(data.hotkeys)) {
    try { safeSet('hotkeys', JSON.stringify(data.hotkeys)); } catch { /* пропускаем */ }
    if (typeof applyHotkeyTitles === 'function') applyHotkeyTitles();
  }
  if (isPlainObject(data.api)) {
    if (data.api.baseUrl) localStorage.setItem('api_baseurl', String(data.api.baseUrl));
    if (data.api.model) localStorage.setItem('api_model', String(data.api.model));
    if (isPlainObject(data.api.roles)) {
      localStorage.setItem('api_roles', JSON.stringify(data.api.roles));
    }
  }
  if (typeof saveDailyLog === 'function') {
    saveDailyLog('review', isPlainObject(data.reviewLog) ? data.reviewLog : {});
    saveDailyLog('card', isPlainObject(data.cardsLog) ? data.cardsLog : {});
    saveDailyLog('chapter', isPlainObject(data.chapterLog) ? data.chapterLog : {});
    saveDailyLog('lang', isPlainObject(data.langLog) ? data.langLog : {});
  }
  if (typeof safeSet === 'function') {
    const evening = typeof data.dashboardEveningSummary === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.dashboardEveningSummary)
      ? data.dashboardEveningSummary
      : '';
    safeSet(DASHBOARD_EVENING_KEY, evening);
  }
  if (typeof applyPomodoroImport === 'function') applyPomodoroImport(data);
  if (typeof applyUsageImport === 'function') applyUsageImport(data);
  if (typeof importQuests === 'function') importQuests(data.quests);
  if (isPlainObject(data.calendarSettings) && typeof setCalendarSettings === 'function') {
    setCalendarSettings(data.calendarSettings);
  }
  if (typeof store_mindmaps !== 'undefined') {
    const imported = {};
    const limit = typeof MINDMAPS_LIMIT === 'number' ? MINDMAPS_LIMIT : 200;
    if (isPlainObject(data.mindmaps)) {
      const entries = Object.entries(data.mindmaps)
        .filter(([key, entry]) => !!key && isPlainObject(entry))
        .sort((a, b) => (Number(b[1].ts) || 0) - (Number(a[1].ts) || 0))
        .slice(0, limit);
      for (const [key, entry] of entries) {
        const copy = { ...entry };
        copy.ts = Number.isFinite(+copy.ts) ? +copy.ts : 0;
        copy.title = typeof copy.title === 'string' ? copy.title : '';
        copy.source = copy.source === 'chapter' || copy.source === 'stage' ? copy.source : '';
        copy.truncated = !!copy.truncated;
        copy.notes = isPlainObject(copy.notes) ? copy.notes : {};
        const raw = typeof copy.mermaid === 'string' ? copy.mermaid : '';
        if (!raw.trim()) {
          copy.mermaid = '';
          copy.broken = true;
          imported[key] = copy;
          continue;
        }
        let validation = null;
        if (typeof validateMindmap === 'function' && typeof getMermaid === 'function' && getMermaid()) {
          try { validation = await validateMindmap(raw, { rootLabel: copy.title }); } catch { validation = { ok: false }; }
        }
        if (validation) {
          if (validation.ok) {
            copy.mermaid = typeof mindmapStripNotes === 'function' ? mindmapStripNotes(validation.source) : validation.source;
            const notes = typeof extractMindmapNotes === 'function' ? extractMindmapNotes(validation.source) : {};
            if (Object.keys(notes).length) copy.notes = notes;
            delete copy.broken;
          } else {
            copy.mermaid = raw;
            copy.broken = true;
          }
        } else {
          copy.mermaid = typeof mindmapStripNotes === 'function' ? mindmapStripNotes(raw) : raw;
          if (!Object.keys(copy.notes).length && typeof extractMindmapNotes === 'function') {
            copy.notes = extractMindmapNotes(raw);
          }
        }
        imported[key] = copy;
      }
    }
    if (!store_mindmaps.replace(imported)) {
      throw new Error('Не удалось сохранить карты понятий: локальное хранилище переполнено.');
    }
  }
  if (typeof Undo !== 'undefined') {
    Undo.clear();
    Undo.purgePendingTexts();
  }
}
