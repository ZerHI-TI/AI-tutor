'use strict';

/* ================= Хранилище ================= */
function notifyError(text) {
  let b = document.getElementById('app-banner');
  if (!b) {
    b = document.createElement('div');
    b.id = 'app-banner';
    b.className = 'app-banner';
    document.body.appendChild(b);
  }
  b.textContent = text;
  b.classList.remove('hidden');
  clearTimeout(notifyError._t);
  notifyError._t = setTimeout(() => b.classList.add('hidden'), 10000);
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (e) {
    appLog('storage_error', `${key}: ${e.message}`);
    notifyError('Не удалось сохранить данные: локальное хранилище переполнено. Сделайте бэкап в настройках и удалите лишнее.');
    return false;
  }
}

const store = {
  get disciplines() { try { return JSON.parse(localStorage.getItem('disciplines')) || []; } catch { return []; } },
  set disciplines(v) { safeSet('disciplines', JSON.stringify(v)); },
  get activity() { try { return JSON.parse(localStorage.getItem('activity')) || {}; } catch { return {}; } },
  set activity(v) { safeSet('activity', JSON.stringify(v)); }
};

const settings = {
  get baseUrl() { return (localStorage.getItem('api_baseurl') || 'https://api.openai.com/v1').replace(/\/+$/, ''); },
  get apiKey() { return localStorage.getItem('api_key') || ''; },
  get model() { return localStorage.getItem('api_model') || 'gpt-4o-mini'; }
};

/* Роли генераций: каждой можно назначить свою модель и лимит выходных токенов.
   Пустая модель = основная из настроек. */
const ROLES = {
  material: { label: 'Материалы (длинные тексты)', defaultMax: 8192 },
  tasks:    { label: 'Задания и карточки',          defaultMax: 4096 },
  quiz:     { label: 'Тесты, экзамены, планы',      defaultMax: 4096 },
  chat:     { label: 'Чат с тьютором',              defaultMax: 4096 },
  language: { label: 'Языковой инструктор (перевод, разбор, словарь)', defaultMax: 4096 },
  mindmap:  { label: 'Карты понятий (Mermaid)', defaultMax: 4096 },
  image:    { label: 'Картинки достижений (модель должна уметь генерировать изображения)', defaultMax: 4096, endpoint: 'Адрес генерации (необязательно), например https://plusvibeapi.ru/api/media/generate' }
};

function getRoleConfig(role) {
  const r = ROLES[role] || { defaultMax: 4096 };
  let cfg = {};
  try { cfg = (JSON.parse(localStorage.getItem('api_roles') || '{}'))[role] || {}; } catch { /* пусто */ }
  return {
    model: (cfg.model && cfg.model.trim()) || settings.model,
    maxTokens: +cfg.maxTokens > 0 ? +cfg.maxTokens : r.defaultMax,
    endpoint: (cfg.endpoint && cfg.endpoint.trim()) || ''
  };
}

const DEFAULT_DISC_SETTINGS = {
  requireMaterial: true,
  requireTasks: true,
  requireCards: true,
  lockStages: true,
  taskCount: 5,
  testQuestions: 5,
  passRatio: 67
};

function saveDiscipline(disc) {
  const list = store.disciplines;
  if (typeof normalizeDiscipline === 'function') normalizeDiscipline(disc);
  const i = list.findIndex(d => d.id === disc.id);
  if (i >= 0) list[i] = disc; else list.push(disc);
  store.disciplines = list;
}
function getDiscipline(id) {
  const found = store.disciplines.find(d => d.id === id);
  return found && typeof normalizeDiscipline === 'function' ? normalizeDiscipline(found) : found;
}

function todayKey() { return new Date().toISOString().slice(0, 10); }

/* Дневная активность хранит либо число действий, либо { count, focusSec } —
   формат объекта появляется после первой фокус-сессии дня. */
function activityDayValue(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return { count: Math.max(0, Number(value.count) || 0), focusSec: Math.max(0, Number(value.focusSec) || 0) };
  }
  return { count: Math.max(0, Number(value) || 0), focusSec: 0 };
}

function recordActivity() {
  const a = store.activity;
  const key = todayKey();
  const day = activityDayValue(a[key]);
  a[key] = day.focusSec ? { count: day.count + 1, focusSec: day.focusSec } : day.count + 1;
  store.activity = a;
  checkActivityAchievements();
}

/* Секунды фокуса за день дописываются в дневную запись активности */
function recordFocusActivity(dateKey, sec) {
  const add = Math.max(0, Math.round(Number(sec) || 0));
  if (!dateKey || !add) return 0;
  const a = store.activity;
  const day = activityDayValue(a[dateKey]);
  a[dateKey] = { count: day.count, focusSec: day.focusSec + add };
  store.activity = a;
  return add;
}

/* Дневные счётчики для дашборда: { "YYYY-MM-DD": count }, храним последние 60 дней */
const DAILY_LOG_KEYS = { review: 'review_log', card: 'cards_log', chapter: 'chapter_log', lang: 'lang_log' };
const DAILY_LOG_DAYS = 60;
const DASHBOARD_EVENING_KEY = 'dashboard_evening_summary';

function localDayKey(ts) {
  const value = ts == null ? Date.now() : ts;
  if (typeof dayKey === 'function') return dayKey(value);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function sanitizeDailyLog(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
    const n = Math.floor(Number(value));
    if (Number.isFinite(n) && n > 0) out[key] = n;
  }
  const keys = Object.keys(out).sort();
  if (keys.length > DAILY_LOG_DAYS) {
    for (const key of keys.slice(0, keys.length - DAILY_LOG_DAYS)) delete out[key];
  }
  return out;
}

function getDailyLog(kind) {
  const storageKey = DAILY_LOG_KEYS[kind];
  if (!storageKey) return {};
  try { return sanitizeDailyLog(JSON.parse(localStorage.getItem(storageKey) || '{}')); } catch { return {}; }
}

function saveDailyLog(kind, raw) {
  const storageKey = DAILY_LOG_KEYS[kind];
  if (!storageKey) return false;
  return safeSet(storageKey, JSON.stringify(sanitizeDailyLog(raw)));
}

function recordDailyCount(kind, n = 1) {
  const add = Math.max(0, Math.floor(Number(n) || 0));
  if (!add) return 0;
  const key = localDayKey(typeof calendarToday === 'function' ? calendarToday() : Date.now());
  if (!key) return 0;
  const log = getDailyLog(kind);
  log[key] = (log[key] || 0) + add;
  saveDailyLog(kind, log);
  return log[key];
}

function getDailyCount(kind, key) {
  const day = key || localDayKey(typeof calendarToday === 'function' ? calendarToday() : Date.now());
  const log = getDailyLog(kind);
  return log[day] || 0;
}

function getReviewsToday() { return getDailyCount('review'); }
function getCardsToday() { return getDailyCount('card'); }
function getEveningSummaryDate() { return localStorage.getItem(DASHBOARD_EVENING_KEY) || ''; }
function markEveningSummaryShown(key) { return safeSet(DASHBOARD_EVENING_KEY, key || localDayKey(typeof calendarToday === 'function' ? calendarToday() : Date.now())); }

/* Карты понятий: ключи "book:<bookId>:<chapterId>" и "disc:<discId>:<stageId>" */
const MINDMAPS_KEY = 'store_mindmaps';
const MINDMAPS_LIMIT = 200;

const store_mindmaps = {
  get all() {
    try {
      const raw = JSON.parse(localStorage.getItem(MINDMAPS_KEY) || '{}');
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    } catch { return {}; }
  },
  set all(v) { safeSet(MINDMAPS_KEY, JSON.stringify(v && typeof v === 'object' && !Array.isArray(v) ? v : {})); },
  replace(v) {
    return safeSet(MINDMAPS_KEY, JSON.stringify(v && typeof v === 'object' && !Array.isArray(v) ? v : {}));
  }
};

function getMindmaps() {
  const out = {};
  for (const [key, entry] of Object.entries(store_mindmaps.all)) {
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) out[key] = entry;
  }
  return out;
}

/* Запись хранит заметки отдельно: %% notes вырезаем из mermaid, чтобы не дублировать
   одни и те же данные в localStorage. */
function mindmapPrepareEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const copy = { ...entry };
  if (typeof copy.mermaid !== 'string' || !copy.mermaid.trim()) return null;
  let notes = copy.notes;
  if (!notes || typeof notes !== 'object' || Array.isArray(notes)) {
    const extracted = typeof extractMindmapNotes === 'function' ? extractMindmapNotes(copy.mermaid) : {};
    notes = Object.keys(extracted).length ? extracted : null;
  }
  if (notes) copy.notes = notes;
  else delete copy.notes;
  if (typeof mindmapStripNotes === 'function') copy.mermaid = mindmapStripNotes(copy.mermaid);
  return copy;
}

function mindmapCapEntries(all) {
  const keys = Object.keys(all);
  if (keys.length <= MINDMAPS_LIMIT) return 0;
  keys.sort((a, b) => (Number(all[a] && all[a].ts) || 0) - (Number(all[b] && all[b].ts) || 0));
  const drop = keys.slice(0, keys.length - MINDMAPS_LIMIT);
  for (const key of drop) delete all[key];
  return drop.length;
}

function saveMindmap(key, entry) {
  if (!key || !entry || typeof entry !== 'object') return false;
  const prepared = mindmapPrepareEntry(entry);
  if (!prepared) return false;
  const all = getMindmaps();
  const isNew = !Object.prototype.hasOwnProperty.call(all, key);
  all[key] = prepared;
  mindmapCapEntries(all);
  if (!store_mindmaps.replace(all)) return false;
  if (isNew) {
    if (typeof bumpCounter === 'function') bumpCounter('mindmapsBuilt');
    if (typeof unlockAchievement === 'function') unlockAchievement('mindmapper');
    if (typeof questEvent === 'function') questEvent('mindmap_saved');
  }
  return true;
}

function deleteMindmap(key) {
  const all = getMindmaps();
  if (!Object.prototype.hasOwnProperty.call(all, key)) return false;
  delete all[key];
  return store_mindmaps.replace(all);
}

/* Удаление/восстановление карт при удалении плана, этапа, дисциплины или книги. */
function mindmapTakeForPrefix(prefix) {
  const all = getMindmaps();
  const taken = {};
  let changed = false;
  for (const key of Object.keys(all)) {
    if (!prefix || !key.startsWith(prefix)) continue;
    taken[key] = all[key];
    delete all[key];
    changed = true;
  }
  if (changed) store_mindmaps.replace(all);
  return taken;
}

function mindmapDeleteForPrefix(prefix) {
  return Object.keys(mindmapTakeForPrefix(prefix)).length;
}

function mindmapTakeKeys(keys) {
  const all = getMindmaps();
  const taken = {};
  let changed = false;
  for (const key of (Array.isArray(keys) ? keys : [])) {
    if (!key || !Object.prototype.hasOwnProperty.call(all, key)) continue;
    taken[key] = all[key];
    delete all[key];
    changed = true;
  }
  if (changed) store_mindmaps.replace(all);
  return taken;
}

function mindmapRestore(entries) {
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return 0;
  const all = getMindmaps();
  let restored = 0;
  for (const [key, entry] of Object.entries(entries)) {
    if (!key || !entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    all[key] = entry;
    restored++;
  }
  if (restored) {
    mindmapCapEntries(all);
    store_mindmaps.replace(all);
  }
  return restored;
}

/* Чистим карты, чьи главы/этапы больше не существуют. Защищаемся от повреждённого
   localStorage: если данные дисциплин или книг не парсятся, ничего не удаляем. */
function mindmapPruneOrphans() {
  const all = getMindmaps();
  const keys = Object.keys(all);
  if (!keys.length) return 0;
  const readable = key => {
    let raw = null;
    try { raw = localStorage.getItem(key); } catch { return false; }
    if (!raw) return true;
    try { return Array.isArray(JSON.parse(raw)); } catch { return false; }
  };
  if (!readable('disciplines') || !readable('books')) return 0;
  const disciplines = store.disciplines;
  const books = (() => { try { return store_books.list; } catch { return []; } })();
  if (!disciplines.length && !books.length) return 0;
  const discById = new Map(disciplines.map(d => [d && d.id, d]));
  const bookById = new Map(books.map(b => [b && b.id, b]));
  let changed = 0;
  for (const key of keys) {
    const parts = key.split(':');
    if (parts.length < 3) continue;
    let alive = true;
    if (parts[0] === 'disc') {
      const d = discById.get(parts[1]);
      const stageId = parts.slice(2).join(':');
      alive = !!(d && d.plan && Array.isArray(d.plan.items) && d.plan.items.some(it => it && it.id === stageId));
    } else if (parts[0] === 'book') {
      const b = bookById.get(parts[1]);
      const chapterId = parts.slice(2).join(':');
      alive = !!(b && Array.isArray(b.chapters) && b.chapters.some(c => c && c.id === chapterId));
    }
    if (!alive) { delete all[key]; changed++; }
  }
  if (changed) store_mindmaps.replace(all);
  return changed;
}

function calcStreak() {
  const a = store.activity;
  let streak = 0;
  const d = new Date();
  // сегодня может быть ещё пустым — тогда считаем со вчера
  if (!a[d.toISOString().slice(0, 10)]) d.setDate(d.getDate() - 1);
  while (a[d.toISOString().slice(0, 10)]) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}
