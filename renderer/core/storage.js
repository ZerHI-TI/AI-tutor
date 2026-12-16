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
  } catch (e) {
    appLog('storage_error', `${key}: ${e.message}`);
    notifyError('Не удалось сохранить данные: локальное хранилище переполнено. Сделайте бэкап в настройках и удалите лишнее.');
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
  const i = list.findIndex(d => d.id === disc.id);
  if (i >= 0) list[i] = disc; else list.push(disc);
  store.disciplines = list;
}
function getDiscipline(id) { return store.disciplines.find(d => d.id === id); }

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
