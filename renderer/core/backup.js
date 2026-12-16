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
    version: 1,
    exportedAt: new Date().toISOString(),
    disciplines: store.disciplines,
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
    calendarSettings: getCalendarSettings(),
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
  store.disciplines = data.disciplines;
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
  if (typeof applyPomodoroImport === 'function') applyPomodoroImport(data);
  if (isPlainObject(data.calendarSettings) && typeof setCalendarSettings === 'function') {
    setCalendarSettings(data.calendarSettings);
  }
  if (typeof Undo !== 'undefined') {
    Undo.clear();
    Undo.purgePendingTexts();
  }
}
