'use strict';

/* ================= SVG-иконки (Lucide-стиль) ================= */
const ICONS = {
  graduation: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/><path d="M22 10v6"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-6h6v6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  layers: '<path d="m12 2 10 5.5-10 5.5L2 7.5 12 2z"/><path d="m2 12.5 10 5.5 10-5.5"/><path d="m2 17.5 10 5.5 10-5.5"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.5 13 17 22l-5-3-5 3 1.5-9"/>',
  user: '<circle cx="12" cy="8" r="4.5"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  flame: '<path d="M12 22c4.4 0 7-2.8 7-6.5 0-3.2-2.1-5.4-3.5-7C14 6.8 13 5 13 2c-3 2-4.5 4.5-4.5 7 0 0-1.5-1-2-3-1 1.5-1.5 3.5-1.5 5.5C5 15.2 7.6 22 12 22z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  journal: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  send: '<path d="m22 2-7 20-4-9-9-4 20-7z"/>',
  library: '<path d="M3 3h4v18H3z"/><path d="M9 3h4v18H9z"/><path d="m14.5 4 5.5 1.5-4.5 17L10 21z"/>',
  sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/><path d="M5 16l.7 1.8L7.5 18.5l-1.8.7L5 21l-.7-1.8L2.5 18.5l1.8-.7L5 16z"/>'
};

function icon(name) {
  return `<svg viewBox="0 0 24 24">${ICONS[name] || ''}</svg>`;
}
function hydrateIcons(root) {
  (root || document).querySelectorAll('[data-icon]').forEach(el => {
    if (!el.dataset.done) { el.innerHTML = icon(el.dataset.icon); el.dataset.done = '1'; }
  });
}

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
function recordActivity() {
  const a = store.activity;
  a[todayKey()] = (a[todayKey()] || 0) + 1;
  store.activity = a;
  checkActivityAchievements();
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

/* ================= Ачивки и профиль ================= */
/* Пороги XP тематической ачивки: [нет ранга, новичок, средний, профессионал] */
const THEME_LEVEL_XP = [0, 100, 300, 600];
const LEVEL_NAMES = ['—', 'Новичок', 'Средний', 'Профессионал'];
const RANKS = [
  { min: 0, name: 'Новичок' },
  { min: 500, name: 'Знаток' },
  { min: 1500, name: 'Мастер' },
  { min: 3000, name: 'Гуру' }
];

/* Каталог обычных (разовых) ачивок. secret — скрытые, показываются как «???» до получения */
const GENERIC_ACHIEVEMENTS = [
  { id: 'first_disc', icon: 'book', name: 'Первый шаг', desc: 'Создать первую дисциплину' },
  { id: 'first_plan', icon: 'calendar', name: 'Маршрут построен', desc: 'Составить план обучения' },
  { id: 'first_stage', icon: 'check', name: 'Первый этап', desc: 'Закрыть первый этап плана' },
  { id: 'first_exam', icon: 'award', name: 'Дипломированный', desc: 'Сдать итоговый экзамен по дисциплине' },
  { id: 'exams_3', icon: 'award', name: 'Коллекционер дипломов', desc: 'Сдать итоговые экзамены по 3 дисциплинам' },
  { id: 'perfect_stage', icon: 'target', name: 'Перфекционист', desc: 'Закрыть этап на 100% с первой попытки' },
  { id: 'plan_half', icon: 'activity', name: 'Экватор', desc: 'Закрыть половину этапов одной дисциплины' },
  { id: 'stages_10', icon: 'check', name: 'Десятка', desc: 'Закрыть 10 этапов суммарно' },
  { id: 'stages_25', icon: 'check', name: 'Марафонец', desc: 'Закрыть 25 этапов суммарно' },
  { id: 'discs_3', icon: 'layers', name: 'Многопрофильный', desc: 'Создать 3 дисциплины' },
  { id: 'materials_10', icon: 'book', name: 'Библиотекарь', desc: 'Изучить 10 сгенерированных конспектов' },
  { id: 'cards_100', icon: 'layers', name: 'Карточный маг', desc: 'Повторить 100 флешкарт' },
  { id: 'streak_3', icon: 'flame', name: 'Разгон', desc: 'Заниматься 3 дня подряд' },
  { id: 'streak_7', icon: 'flame', name: 'Неделя огня', desc: 'Заниматься 7 дней подряд' },
  { id: 'streak_30', icon: 'flame', name: 'Месяц дисциплины', desc: 'Заниматься 30 дней подряд' },
  { id: 'msgs_50', icon: 'chat', name: 'Диалог с наставником', desc: 'Отправить тьютору 50 сообщений' },
  { id: 'msgs_200', icon: 'chat', name: 'Приятель тьютора', desc: 'Отправить тьютору 200 сообщений' },
  { id: 'tasks_25', icon: 'pencil', name: 'Решала', desc: 'Получить 25 принятых ИИ ответов на задания' },
  { id: 'tasks_100', icon: 'pencil', name: 'Гроссмейстер практики', desc: 'Получить 100 принятых ИИ ответов на задания' },
  { id: 'first_book', icon: 'library', name: 'Читальный зал', desc: 'Добавить первую книгу в разбор' },
  { id: 'book_done', icon: 'award', name: 'Книголюб', desc: 'Полностью разобрать книгу: все главы и итоговый тест' },
  { id: 'books_3', icon: 'library', name: 'Книжный червь', desc: 'Полностью разобрать 3 книги' },
  { id: 'lang_first_word', icon: 'journal', name: 'Первое слово', desc: 'Добавить первое слово в языковой словарь' },
  { id: 'lang_words_50', icon: 'layers', name: 'Собирататель', desc: 'Накопить 50 слов и оборотов в языковом словаре' },
  { id: 'lang_words_200', icon: 'library', name: 'Лексикон', desc: 'Накопить 200 слов и оборотов в языковом словаре' },
  { id: 'lang_review_100', icon: 'graduation', name: 'Полиглот', desc: 'Повторить 100 языковых карточек' },
  { id: 'night_owl', icon: 'clock', name: 'Ночной студент', desc: 'Заниматься с полуночи до 5 утра', secret: true },
  { id: 'early_bird', icon: 'flame', name: 'Ранняя пташка', desc: 'Заниматься с 5 до 7 утра', secret: true },
  { id: 'weekend', icon: 'calendar', name: 'Выходной? Не слышал', desc: 'Заниматься и в субботу, и в воскресенье одной недели', secret: true },
  { id: 'clicker', icon: 'target', name: 'Щёлкунчик', desc: 'Кликнуть по логотипу 100 раз', secret: true },
  { id: 'comeback', icon: 'refresh', name: 'Возвращение', desc: 'Вернуться к занятиям после перерыва от 7 дней', secret: true }
];

function defaultAchState() {
  return {
    thematic: {},   // { [discId]: { themes: [{id, title, desc, itemIdxs, xp, sources, locked}], bonus: [{id, title, desc, afterStages, unlocked}], reserve, createdAt } }
    unlocked: {},   // { [achId]: timestamp }
    projectAch: [], // ачивки за завершённые проекты: [{id, name, desc, icon, ts}]
    counters: { messages: 0, tasksAccepted: 0, stagesCompleted: 0, materials: 0, cardsReviewed: 0, examsPassed: 0, satWeek: null, sunWeek: null },
    events: [],     // лента: [{date, text, kind}]
    lastActive: null,
    xpPenalty: 0    // суммарный штраф XP за просроченные этапы (вычитается из общего XP)
  };
}
function getAch() {
  try {
    const s = JSON.parse(localStorage.getItem('achievements'));
    if (s && typeof s === 'object') {
      const base = defaultAchState();
      const merged = { ...base, ...s, counters: { ...base.counters, ...(s.counters || {}) } };
      merged.projectAch = Array.isArray(merged.projectAch) ? merged.projectAch : [];
      merged.xpPenalty = Math.max(0, Number(merged.xpPenalty) || 0);
      for (const t of Object.values(merged.thematic)) {
        if (!t || typeof t !== 'object') continue;
        t.reserve = Number(t.reserve) || 0;
        t.bonus = Array.isArray(t.bonus) ? t.bonus : [];
        for (const th of (t.themes || [])) th.locked = !!th.locked;
      }
      return merged;
    }
  } catch { /* пусто */ }
  return defaultAchState();
}
function saveAch(s) { safeSet('achievements', JSON.stringify(s)); }

function getProfile() {
  try {
    return { name: 'Студент', avatarImage: null, ...JSON.parse(localStorage.getItem('profile') || '{}') };
  } catch { return { name: 'Студент', avatarImage: null }; }
}
function saveProfile(p) { safeSet('profile', JSON.stringify(p)); }

/* Аватар: своя картинка (dataURL) или стандартная иконка */
function avatarHTML(p) {
  return p.avatarImage
    ? `<img src="${p.avatarImage}" alt="аватар">`
    : `<span class="icon">${icon('user')}</span>`;
}

/* Загрузка картинки: ужимаем до 128×128, чтобы не раздувать localStorage */
function pickAvatarImage(onDone) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.addEventListener('change', () => {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const SIZE = 128;
        const canvas = document.createElement('canvas');
        canvas.width = SIZE; canvas.height = SIZE;
        const ctx = canvas.getContext('2d');
        const side = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
        onDone(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => notifyError('Не удалось прочитать картинку. Попробуйте другой файл.');
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
  input.click();
}

function themeLevel(xp) {
  if (xp >= THEME_LEVEL_XP[3]) return 3;
  if (xp >= THEME_LEVEL_XP[2]) return 2;
  if (xp >= THEME_LEVEL_XP[1]) return 1;
  return 0;
}

function pushAchEvent(s, text, kind) {
  s.events.unshift({ date: new Date().toLocaleString('ru-RU'), text, kind });
  s.events = s.events.slice(0, 100);
}

function unlockAchievement(id) {
  const s = getAch();
  if (s.unlocked[id]) return false;
  const def = GENERIC_ACHIEVEMENTS.find(a => a.id === id);
  if (!def) return false;
  s.unlocked[id] = Date.now();
  pushAchEvent(s, `Получена ачивка «${def.name}»`, 'unlock');
  saveAch(s);
  showAchToast('Ачивка получена!', def.name, def.icon);
  return true;
}

/* Начисление XP тематическим ачивкам дисциплины.
   match: 'all' — всем темам, либо индекс этапа плана. source: 'course' | 'quest' | 'practice' | 'project'
   Если тема ещё закрыта (locked, центральная ачивка открывается после экзамена),
   XP не начисляется, а копится в резерве дисциплины. */
function addThemeXP(discId, match, amount, source) {
  const s = getAch();
  const t = s.thematic[discId];
  if (!t || !t.themes) return;
  const promoted = [];
  let toReserve = 0;
  for (const th of t.themes) {
    if (match !== 'all' && !(th.itemIdxs || []).includes(match)) continue;
    th.sources = th.sources || { course: 0, quest: 0, practice: 0 };
    th.sources[source] = (th.sources[source] || 0) + amount;
    if (th.locked) { toReserve += amount; continue; }
    const before = themeLevel(th.xp);
    th.xp += amount;
    const after = themeLevel(th.xp);
    if (after > before) {
      pushAchEvent(s, `«${th.title}»: ранг повышен до «${LEVEL_NAMES[after]}»`, 'rank');
      promoted.push({ title: th.title, level: after });
    } else {
      pushAchEvent(s, `«${th.title}»: +${amount} XP`, 'xp');
    }
  }
  if (toReserve > 0) {
    t.reserve = (Number(t.reserve) || 0) + toReserve;
    pushAchEvent(s, `«${t.themes[0] ? t.themes[0].title : discId}»: +${toReserve} XP в резерв (до экзамена)`, 'xp');
  }
  saveAch(s);
  promoted.forEach(p => showAchToast('Ранг повышен!', `${p.title} — ${LEVEL_NAMES[p.level]}`, 'award'));
}

/* Списание XP из общего опыта за просроченный этап плана (не ниже нуля).
   Возвращает фактически списанную сумму. */
const OVERDUE_XP_PENALTY = 15;
function removeTotalXP(amount) {
  const s = getAch();
  const deducted = Math.min(amount, totalXP());
  if (deducted > 0) {
    s.xpPenalty = (Number(s.xpPenalty) || 0) + deducted;
    pushAchEvent(s, `−${deducted} XP из общего опыта (просрочен этап)`, 'xp');
    saveAch(s);
  }
  return deducted;
}

/* Штрафуем каждый этап, срок которого прошёл, один раз (флаг overduePenalized).
   Вызывается при старте и при открытии дашборда, чтобы просрочка не оставалась незамеченной. */
function checkOverduePenalties() {
  const now = Date.now();
  let penalized = 0, totalDeducted = 0;
  for (const d of store.disciplines) {
    if (!d.plan) continue;
    let changed = false;
    d.plan.items.forEach((item, idx) => {
      if (item.status === 'done' || item.overduePenalized || now <= item.dueDate) return;
      item.overduePenalized = true;
      changed = true;
      penalized++;
      const deducted = removeTotalXP(OVERDUE_XP_PENALTY);
      totalDeducted += deducted;
      addJournal(d, `Просрочен этап <strong>${escapeHtml(item.title)}</strong> — штраф −${deducted} XP`, 'fail');
    });
    if (changed) saveDiscipline(d);
  }
  if (penalized) showAchToast('Штраф за просрочку', `−${totalDeducted} XP за ${penalized} просроченный этап`, 'alert');
  return penalized;
}

/* Проверяем, что URL реально отдаёт картинку (data:, http(s):). Через fetch —
   так же, как идут остальные запросы приложения. */
async function verifyImageUrl(url, timeoutMs = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct && !ct.startsWith('image/')) throw new Error('content-type: ' + ct);
    return url;
  } catch (e) {
    throw new Error('Ссылка на картинку недоступна: ' + (controller.signal.aborted ? 'не ответила за 30 секунд' : e.message));
  } finally {
    clearTimeout(timer);
  }
}

/* Генерация через эндпоинт генерации изображений. Поддержаны два формата ответа:
   — OpenAI-стиль /images/generations: {data:[{url} | {b64_json}]} — результат сразу;
   — асинхронный медиа-API plusvibe (https://plusvibeapi.ru/docs/media-generation):
     POST возвращает {jobId}, результат опрашиваем до status:"success". */
async function generateAchImageMediaApi(endpoint, model, prompt) {
  const headers = {
    'Content-Type': 'application/json',
    ...(settings.apiKey ? { 'Authorization': 'Bearer ' + settings.apiKey } : {})
  };
  // Тело зависит от типа endpoint'а:
  // — OpenAI-стиль /v1/images/generations принимает СТРОГО model/prompt/n/size/quality/response_format,
  //   любое другое поле (например opts) отклоняется с 400;
  // — асинхронный медиа-API /api/media/generate принимает model/prompt/opts.
  const isOpenAIImages = /images\/generations/i.test(endpoint);
  const body = isOpenAIImages
    ? { model, prompt, n: 1, size: '1024x1024', response_format: 'url' }
    : { model, prompt, opts: { aspect_ratio: '1:1' } };
  const res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  // при 504 (image_generation_timeout) id задачи приходит в заголовке — генерация продолжается
  const headerJobId = res.headers.get('x-pv-media-job-id');
  if (!res.ok && !headerJobId) {
    let msg = (data.error && (data.error.message || data.error)) || data.message || ('HTTP ' + res.status);
    // понятная расшифровка типовых отказов медиа-API
    if (/image_url|исходн(ый|ого) файл/i.test(String(msg))) {
      msg += '\n\nЭта модель работает в режиме «доработки картинки» (image-to-image) и не умеет рисовать с нуля. Выберите в роли «Картинки достижений» text-to-image модель (например nano-banana, gpt-image-2 или flux-2).';
    }
    throw new Error('Не удалось запустить генерацию картинки: ' + msg);
  }
  const fail = (msg) => { appLog('ach_image_fail', `${endpoint}: ${msg}`); throw new Error(msg); };
  // 1) OpenAI-стиль: {data:[{url} | {b64_json}]}
  const item = Array.isArray(data.data) && data.data[0];
  if (item && (item.url || item.b64_json)) {
    const url = item.url || ('data:image/png;base64,' + item.b64_json);
    try { await verifyImageUrl(url); } catch (e) { fail(`${e.message} (${url.slice(0, 160)})`); }
    return url;
  }
  // 2) Асинхронный медиа-API: {ok, jobId} или 504 с id в заголовке
  const jobId = data.jobId || headerJobId;
  if (!jobId) {
    fail('Неожиданный ответ генерации: ' + JSON.stringify(data).slice(0, 300));
  }
  // адрес опроса задачи: тот же origin, путь /api/media/jobs/{id}
  let origin = endpoint;
  try { origin = new URL(endpoint).origin; } catch { /* оставляем как есть */ }
  const jobsBase = origin === endpoint ? endpoint.replace(/\/generate\/?$/, '/jobs') : origin + '/api/media/jobs';
  const deadline = Date.now() + 240000; // до 4 минут на генерацию
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 3000));
    let j = null;
    try {
      const r2 = await fetch(`${jobsBase}/${jobId}`, { headers });
      j = await r2.json();
    } catch { /* сетевая ошибка — повторим опрос */ }
    if (!j) continue;
    if (j.status === 'success' && j.resultUrls && j.resultUrls.length) {
      const url = j.resultUrls[0];
      try { await verifyImageUrl(url); } catch (e) { fail(`${e.message} (${url.slice(0, 160)})`); }
      return url;
    }
    if (j.status === 'fail' || j.status === 'failed') {
      fail('Генерация картинки не удалась: ' + (j.failMsg || j.error || 'ошибка провайдера'));
    }
  }
  fail('Генерация картинки заняла больше 4 минут. Попробуйте ещё раз.');
}

/* Скачиваем картинку по ссылке и ужимаем до dataURL (максимум maxSize px).
   Внешние ссылки (у plusvibe — 5 дней жизни, защита от хотлинка по Referer) в хранилище
   сохранять нельзя — через <img> с referer file:// они могут не открываться. */
async function imageUrlToDataUrl(url, maxSize = 256) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const blob = await res.blob();
  const bmp = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, maxSize / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
    return canvas.toDataURL('image/png');
  } finally {
    if (bmp.close) bmp.close();
  }
}

/* Генерация картинки достижения через модель из роли 'image'.
   Адрес медиа-API берём из поля «Адрес генерации»; если пусто — для plusvibe подставляем
   /api/media/generate автоматически, для остальных — markdown-ссылка из чат-ответа. */
async function generateAchImage(name, desc) {
  const rc = getRoleConfig('image');
  const prompt = `Иконка достижения для учебной платформы: «${name}» — ${desc || 'учебное достижение'}. Плоская векторная иллюстрация, тёмный фон, яркие акценты, без текста.`;
  // автоопределение: у plusvibe медиа-API живёт на корне сайта, а не под /v1
  const endpoint = rc.endpoint || (/plusvibeapi\.ru/i.test(settings.baseUrl)
    ? settings.baseUrl.replace(/\/v1\/?$/, '') + '/api/media/generate' : '');
  if (endpoint) {
    const url = await generateAchImageMediaApi(endpoint, rc.model, prompt);
    return imageUrlToDataUrl(url); // храним локальную копию, а не внешнюю ссылку
  }
  const raw = await callAI([
    { role: 'system', content: 'Ты генерируешь изображения для достижений учебной платформы. Отвечай ТОЛЬКО прямой ссылкой на изображение (URL, оканчивающийся на .png, .jpg, .webp) или data:image URL — без пояснений и текста.' },
    { role: 'user', content: `Нарисуй иконку достижения: «${name}» — ${desc || 'учебное достижение'}. Стиль: плоская векторная иллюстрация, тёмный фон, яркие акценты, без текста на картинке.` }
  ], { role: 'image', temperature: 0.8 });
  // нормализуем ответ: убираем markdown-ограждение, html-сущности, кавычки и хвосты
  let t = raw.trim()
    .replace(/^```[\w-]*\s*/, '').replace(/\s*```$/, '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
  const m = t.match(/\!\[[^\]]*\]\(\s*<?([^>\s)]+)>?\s*\)/i)
    || t.match(/\b(https?:\/\/[^\s'"<>]+?\.(?:png|jpe?g|webp|gif|avif)(?:\?[^\s'"<>]*)?)/i)
    || t.match(/\b(data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\r\n]+)/i);
  if (!m) {
    appLog('ach_image_fail', `модель вернула: ${raw.slice(0, 300)}`);
    throw new Error('Модель не вернула картинку. В настройках роли «Картинки достижений» должна быть выбрана модель, умеющая генерировать изображения.');
  }
  const url = m[1].replace(/[\s'"<>)]+$/, '');
  try {
    await verifyImageUrl(url);
    return await imageUrlToDataUrl(url); // храним локальную копию, а не внешнюю ссылку
  } catch (e) {
    appLog('ach_image_fail', `ссылка не грузится: ${url.slice(0, 200)}`);
    throw new Error(e.message + ' Модель вернула нерабочую ссылку — попробуйте сгенерировать ещё раз или смените модель для роли «Картинки достижений».');
  }
}

/* Открытие центральной тематической ачивки после сдачи экзамена:
   весь резерв XP сливается в прогресс темы. */
function openDiscTheme(d) {
  const s = getAch();
  const t = s.thematic[d.id];
  if (!t || !t.themes) return;
  let opened = false;
  for (const th of t.themes) {
    if (!th.locked) continue;
    th.locked = false;
    const reserve = Number(t.reserve) || 0;
    if (reserve > 0) {
      const before = themeLevel(th.xp);
      th.xp += reserve;
      const after = themeLevel(th.xp);
      pushAchEvent(s, `«${th.title}»: открыта после экзамена, из резерва начислено ${reserve} XP`, 'rank');
      if (after > before) showAchToast('Ранг повышен!', `${th.title} — ${LEVEL_NAMES[after]}`, 'award');
    } else {
      pushAchEvent(s, `«${th.title}»: открыта после экзамена`, 'rank');
    }
    opened = true;
  }
  t.reserve = 0;
  if (opened) {
    saveAch(s);
    const th = t.themes[0];
    showAchToast('Достижение открыто!', th ? th.title : d.name, 'award');
  }
}

/* Бонусные ачивки дисциплины (без прогресса): выдаются за закрытие N этапов. */
function checkBonusAchievements(d) {
  const s = getAch();
  const t = s.thematic[d.id];
  if (!t || !t.bonus || !d.plan) return;
  const done = d.plan.items.filter(i => i.status === 'done').length;
  let changed = false;
  for (const b of t.bonus) {
    if (!b.unlocked && done >= (b.afterStages || 1)) {
      b.unlocked = Date.now();
      pushAchEvent(s, `Получена ачивка «${b.title}» (${d.name})`, 'unlock');
      showAchToast('Ачивка получена!', b.title, 'award');
      changed = true;
    }
  }
  if (changed) saveAch(s);
}

/* Ачивка за завершённый проект + XP ближайшей тематической ачивке */
function onProjectCompleted(p) {
  const s = getAch();
  if (s.projectAch.some(a => a.id === p.id)) return;
  s.projectAch.push({ id: p.id, name: `Проект «${p.name}» завершён`, desc: `Все шаги проекта «${p.name}» отмечены выполненными`, icon: 'layers', ts: Date.now() });
  pushAchEvent(s, `Получена ачивка «Проект «${p.name}» завершён»`, 'unlock');
  saveAch(s);
  showAchToast('Ачивка получена!', `Проект «${p.name}» завершён`, 'layers');
}

/* ИИ выбирает тематическую ачивку, ближайшую к теме. Возвращает discId или null. */
async function pickClosestDisc(themeText) {
  const s = getAch();
  const entries = [];
  for (const [discId, t] of Object.entries(s.thematic)) {
    if (!getDiscipline(discId)) continue;
    for (const th of (t.themes || [])) entries.push({ discId, title: th.title });
  }
  if (!entries.length) return null;
  try {
    const data = await genJSON(
      'Ты — классификатор тем. Отвечай ТОЛЬКО валидным JSON: {"index":число} — индекс ближайшей темы из списка пользователя (с 0). Если ни одна тема не подходит, верни {"index":-1}.',
      `Запрос: «${themeText}». Темы: ${entries.map((e, i) => `${i}. ${e.title}`).join('; ')}.`,
      'quiz'
    );
    const i = Number(data && data.index);
    if (Number.isInteger(i) && i >= 0 && i < entries.length) return entries[i].discId;
  } catch { /* без ИИ — без XP */ }
  return null;
}

/* Генерация достижений дисциплины: одна центральная тематическая ачивка (с прогрессом,
   открывается после экзамена, до этого XP копится в резерве) и несколько бонусных
   разовых ачивок за этапы. При перегенерации накопленный XP и резерв сохраняются. */
async function generateDiscAchievements(d) {
  const s = getAch();
  const idxs = d.plan ? d.plan.items.map((_, i) => i) : [];
  const old = s.thematic[d.id];
  const fallback = () => {
    const st = getAch();
    st.thematic[d.id] = {
      themes: [{ id: 'th0', title: d.name, desc: 'Центральное достижение дисциплины', itemIdxs: idxs, xp: old && old.themes ? (old.themes[0].xp || 0) : 0, sources: { course: 0, quest: 0, practice: 0 }, locked: !(old && old.themes && !old.themes[0].locked) }],
      bonus: old && old.bonus ? old.bonus : [],
      reserve: old ? (Number(old.reserve) || 0) : 0,
      createdAt: old && old.createdAt ? old.createdAt : Date.now()
    };
    saveAch(st);
  };
  try {
    const stageHint = d.plan ? ` План из ${d.plan.items.length} этапов: ${d.plan.items.map(i => i.title).join('; ')}.` : '';
    const data = await genJSON(
      'Ты — гейм-дизайнер достижений для учебной платформы. Отвечай ТОЛЬКО валидным JSON: {"main":{"title":"короткое название центральной ачивки","desc":"одно предложение"},"bonus":[{"title":"...","desc":"...","afterStages":число}, ...]}. bonus — 3-5 разовых ачивок без прогресса, afterStages — после закрытия скольких этапов плана выдать (от 1 до числа этапов, по возрастанию). Пиши на русском, кратко.',
      `Дисциплина: «${d.name}». Цель: ${d.plan ? d.plan.goal : 'обучение'}.${stageHint}`,
      'quiz'
    );
    const main = data && data.main && asStr(data.main.title) ? { title: asStr(data.main.title).slice(0, 60), desc: asStr(data.main.desc).slice(0, 140) } : null;
    const bonusRaw = Array.isArray(data && data.bonus) ? data.bonus : [];
    const totalStages = d.plan ? d.plan.items.length : 1;
    const bonus = bonusRaw.map((b, i) => ({
      id: 'b' + i + '_' + Date.now(),
      title: asStr(b && b.title).slice(0, 60),
      desc: asStr(b && b.desc).slice(0, 140),
      afterStages: Math.min(totalStages, Math.max(1, Math.round(Number(b && b.afterStages) || 1))),
      unlocked: null
    })).filter(b => b.title);
    if (!main) throw new Error('Модель вернула достижения без центральной ачивки.');
    const st = getAch();
    const prev = st.thematic[d.id];
    const prevTheme = prev && prev.themes && prev.themes[0];
    const wasLocked = prevTheme ? !!prevTheme.locked : true;
    const keepBonus = prev && prev.bonus ? prev.bonus.filter(b => b.unlocked) : [];
    st.thematic[d.id] = {
      themes: [{
        id: 'th0', title: main.title, desc: main.desc, itemIdxs: idxs,
        xp: prevTheme ? (prevTheme.xp || 0) : 0,
        sources: prevTheme && prevTheme.sources ? prevTheme.sources : { course: 0, quest: 0, practice: 0 },
        locked: wasLocked
      }],
      bonus: [...keepBonus, ...bonus],
      reserve: prev ? (Number(prev.reserve) || 0) : 0,
      createdAt: prev && prev.createdAt ? prev.createdAt : Date.now()
    };
    saveAch(st);
    pushAchEvent(getAch(), `Сгенерированы достижения для «${d.name}»: «${main.title}» + ${bonus.length} бонусных`, 'system');
  } catch (e) {
    if (!old) fallback();
    throw e;
  }
}

/* ---------- События-триггеры ---------- */
function onStageCompleted(d, item) {
  unlockAchievement('first_stage');
  const [c, total] = String(item.score || '').split('/').map(Number);
  if (item.attempts === 1 && c === total) unlockAchievement('perfect_stage');
  const idx = d.plan ? d.plan.items.findIndex(i => i.id === item.id) : -1;
  if (idx >= 0) addThemeXP(d.id, idx, 20, 'course');
  if (d.plan) {
    const done = d.plan.items.filter(i => i.status === 'done').length;
    if (done >= Math.ceil(d.plan.items.length / 2)) unlockAchievement('plan_half');
  }
  checkBonusAchievements(d);
  bumpCounter('stagesCompleted');
  checkStreakAchievements();
}

function onCourseCompleted(d) {
  unlockAchievement('first_exam');
  openDiscTheme(d); // центральная ачивка открывается, резерв XP сливается в прогресс
  addThemeXP(d.id, 'all', 100, 'course'); // завершённый курс = ранг «Новичок» по всем темам
  checkBonusAchievements(d);
  bumpCounter('examsPassed');
}

function bumpCounter(name, n = 1) {
  const s = getAch();
  s.counters[name] = (s.counters[name] || 0) + n;
  saveAch(s);
  const c = s.counters;
  if (c.messages >= 50) unlockAchievement('msgs_50');
  if (c.messages >= 200) unlockAchievement('msgs_200');
  if (c.tasksAccepted >= 25) unlockAchievement('tasks_25');
  if (c.tasksAccepted >= 100) unlockAchievement('tasks_100');
  if (c.stagesCompleted >= 10) unlockAchievement('stages_10');
  if (c.stagesCompleted >= 25) unlockAchievement('stages_25');
  if (c.materials >= 10) unlockAchievement('materials_10');
  if (c.cardsReviewed >= 100) unlockAchievement('cards_100');
  if (c.langWords >= 1) unlockAchievement('lang_first_word');
  if (c.langWords >= 50) unlockAchievement('lang_words_50');
  if (c.langWords >= 200) unlockAchievement('lang_words_200');
  if (c.langReviewed >= 100) unlockAchievement('lang_review_100');
  if (c.examsPassed >= 3) unlockAchievement('exams_3');
  if (c.booksDone >= 3) unlockAchievement('books_3');
}

function checkStreakAchievements() {
  const st = calcStreak();
  if (st >= 3) unlockAchievement('streak_3');
  if (st >= 7) unlockAchievement('streak_7');
  if (st >= 30) unlockAchievement('streak_30');
}

function isoWeekKey(dt) {
  const d = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return d.getUTCFullYear() + '-W' + Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

function checkActivityAchievements() {
  const now = new Date();
  const h = now.getHours();
  if (h >= 0 && h < 5) unlockAchievement('night_owl');
  if (h >= 5 && h < 7) unlockAchievement('early_bird');
  const day = now.getDay();
  if (day === 6 || day === 0) {
    const s = getAch();
    const week = isoWeekKey(now);
    if (day === 6) s.counters.satWeek = week; else s.counters.sunWeek = week;
    saveAch(s);
    if (s.counters.satWeek === week && s.counters.sunWeek === week) unlockAchievement('weekend');
  }
  const s = getAch();
  const today = todayKey();
  if (s.lastActive && s.lastActive !== today) {
    const gap = Math.round((new Date(today) - new Date(s.lastActive)) / 86400000);
    if (gap >= 7) unlockAchievement('comeback');
  }
  if (s.lastActive !== today) {
    s.lastActive = today;
    saveAch(s);
  }
  checkStreakAchievements();
}

/* ---------- Общий ранг ---------- */
function totalXP() {
  const s = getAch();
  let xp = Object.keys(s.unlocked).length * 25;
  for (const d of Object.values(s.thematic)) {
    for (const th of (d.themes || [])) xp += th.xp || 0;
    for (const b of (d.bonus || [])) if (b.unlocked) xp += 25;
  }
  xp += (s.projectAch || []).length * 25;
  return Math.max(0, xp - (Number(s.xpPenalty) || 0));
}
function rankInfo(xp) {
  let cur = RANKS[0], next = null;
  for (let i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].min) cur = RANKS[i];
    else { next = RANKS[i]; break; }
  }
  const pct = next ? Math.min(100, Math.round((xp - cur.min) / (next.min - cur.min) * 100)) : 100;
  return { name: cur.name, cur, next, pct };
}

/* ---------- Тост + конфетти ---------- */
function showAchToast(title, subtitle, iconName) {
  let wrap = document.getElementById('ach-toasts');
  if (!wrap) {
    wrap = el('<div id="ach-toasts" class="ach-toasts"></div>');
    document.body.appendChild(wrap);
  }
  const t = el(`<div class="ach-toast">
    <span class="icon">${icon(iconName || 'award')}</span>
    <div><div class="ach-toast-title">${escapeHtml(title)}</div><div class="ach-toast-sub">${escapeHtml(subtitle)}</div></div>
  </div>`);
  wrap.appendChild(t);
  confettiBurst();
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 500);
  }, 4200);
}

function confettiBurst() {
  const colors = ['#6c8cff', '#9a6cff', '#ffd166', '#06d6a0', '#ef476f'];
  const c = el('<div class="confetti"></div>');
  for (let i = 0; i < 44; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = (Math.random() * 0.6) + 's';
    p.style.animationDuration = (1.6 + Math.random() * 1.6) + 's';
    if (Math.random() < 0.5) p.style.borderRadius = '50%';
    c.appendChild(p);
  }
  document.body.appendChild(c);
  setTimeout(() => c.remove(), 4000);
}

/* ================= Логи ================= */
function appLog(kind, detail) {
  try {
    const logs = JSON.parse(localStorage.getItem('app_logs') || '[]');
    logs.unshift({ date: new Date().toLocaleString('ru-RU'), kind, detail: String(detail).slice(0, 1000) });
    localStorage.setItem('app_logs', JSON.stringify(logs.slice(0, 300)));
  } catch { /* логи не критичны */ }
  console.warn('[ai-tutor]', kind, detail);
}
function getLogs() {
  try { return JSON.parse(localStorage.getItem('app_logs') || '[]'); } catch { return []; }
}

/* ================= API ================= */
const AI_TIMEOUT_MS = 300000; // 5 минут на ответ (длинные материалы)
let activeController = null;  // текущий запрос — для кнопки «Отмена» в лоадере

function cancelActiveAI() {
  if (activeController) activeController.abort();
}

async function callAI(messages, { json = false, temperature = 0.7, onChunk = null, role = null } = {}) {
  // Если лоадер на экране и колбэк не задан — показываем прогресс автоматически
  if (!onChunk && !loader.classList.contains('hidden')) onChunk = loaderChunk;

  const rc = getRoleConfig(role);
  // Явный лимит ответа: без него некоторые провайдеры режут ответ на ~1-2K токенов,
  // и длинный JSON обрывается посередине.
  const body = { model: rc.model, messages, temperature, max_tokens: rc.maxTokens };
  if (json) body.response_format = { type: 'json_object' };

  const headers = {
    'Content-Type': 'application/json',
    ...(settings.apiKey ? { 'Authorization': 'Bearer ' + settings.apiKey } : {})
  };

  const controller = new AbortController();
  activeController = controller;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, AI_TIMEOUT_MS);
  const abortError = () => new Error(timedOut
    ? 'Модель не ответила за 5 минут. Попробуйте ещё раз или смените модель.'
    : 'Генерация отменена.');

  try {
    // Потоковый запрос; если провайдер не поддерживает stream — откат на обычный
    let res = null;
    if (onChunk) {
      try {
        res = await fetch(settings.baseUrl + '/chat/completions', {
          method: 'POST', headers, signal: controller.signal,
          body: JSON.stringify({ ...body, stream: true })
        });
        if (!res.ok || !res.body || !res.body.getReader) res = null;
      } catch (e) {
        if (controller.signal.aborted) throw abortError();
        res = null;
      }
    }

    if (!res) {
      // Обычный (не потоковый) запрос
      try {
        res = await fetch(settings.baseUrl + '/chat/completions', {
          method: 'POST', headers, signal: controller.signal, body: JSON.stringify(body)
        });
      } catch (e) {
        if (controller.signal.aborted) throw abortError();
        appLog('api_network_error', e.message);
        throw new Error('Сетевая ошибка: ' + e.message + '\nПроверьте Base URL и доступность сервера.');
      }
      if (!res.ok) {
        const text = await res.text();
        appLog('api_http_error', `HTTP ${res.status}: ${text.slice(0, 500)}`);
        throw new Error('Ошибка API (' + res.status + '): ' + text.slice(0, 400));
      }
      const data = await res.json();
      const msg = data.choices?.[0]?.message || {};
      // у reasoning-моделей текст ответа идёт в reasoning_content — берём как фолбэк
      const content = msg.content || msg.reasoning_content || msg.reasoning;
      if (!content) throw new Error('Пустой ответ от модели.');
      recordActivity();
      return content;
    }

    // Читаем SSE-поток
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '', content = '', reasoning = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith('data:')) continue;
        const payload = t.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const j = JSON.parse(payload);
          const ch = j.choices?.[0] || {};
          const delta = ch.delta || ch.message || {};
          const d = delta.content || '';
          if (d) { content += d; onChunk(content); }
          reasoning += delta.reasoning_content || delta.reasoning || '';
        } catch { /* неполный JSON-чанк — пропускаем */ }
      }
    }
    if (!content && reasoning) content = reasoning;
    if (!content) throw new Error('Пустой ответ от модели.');
    recordActivity();
    return content;
  } catch (e) {
    if (controller.signal.aborted && !/отменена|не ответила/.test(e.message)) throw abortError();
    throw e;
  } finally {
    clearTimeout(timer);
    if (activeController === controller) activeController = null;
  }
}

// Вырезает первое сбалансированное {...} или [...] из строки (с учётом строк и экранирования)
function extractBalancedJSON(t) {
  if (t[0] !== '{' && t[0] !== '[') return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') {
      depth--;
      if (depth === 0) return t.slice(0, i + 1);
    }
  }
  return null;
}

// Пытается спасти обрезанный по лимиту токенов JSON вида {"key":[{...},{...обрыв
function repairTruncatedJSON(t) {
  if (t[0] !== '{' && t[0] !== '[') return null;
  const suffixes = [']}', '}]', '"}]}', '"}]'];
  // пробуем отрезать по каждой '}' с конца (обрыв почти всегда внутри последнего объекта)
  let tried = 0;
  for (let i = t.length - 1; i >= 0 && tried < 60; i--) {
    if (t[i] !== '}') continue;
    tried++;
    for (const suf of suffixes) {
      try { return JSON.parse(t.slice(0, i + 1) + suf); } catch { /* дальше */ }
    }
  }
  return null;
}

function parseJSON(text) {
  let t = text.trim();
  // снять кодовое ограждение любого языка (```json, ```haskell, ``` и т.п.)
  const fence = t.match(/```[\w-]*[ \t]*\n?([\s\S]*?)```/);
  if (fence) t = fence[1].trim();
  // незакрытое ограждение (обрыв потока)
  t = t.replace(/^```[\w-]*[ \t]*\n?/, '').trim();
  const start = t.search(/[\[{]/);
  if (start > 0) t = t.slice(start);
  try { return JSON.parse(t); } catch { /* пробуем дальше */ }
  // вырезать сбалансированный JSON, отбросив мусорный хвост
  const candidate = extractBalancedJSON(t);
  if (candidate) {
    try { return JSON.parse(candidate); } catch { /* не вышло */ }
  }
  // ответ обрезан по лимиту токенов — спасаем целые элементы массива
  const repaired = repairTruncatedJSON(t);
  if (repaired) return repaired;
  throw new Error('Модель вернула ответ не в формате JSON. Нажмите кнопку ещё раз — обычно помогает повторная генерация.');
}

/* ================= Валидация структур от модели ================= */
function asStr(v) { return (typeof v === 'string' ? v : v == null ? '' : String(v)).trim(); }

function validatePlanItems(data) {
  const items = Array.isArray(data && data.items) ? data.items : [];
  return items.map(it => ({
    title: asStr(it && it.title),
    description: asStr(it && it.description),
    days: Math.max(1, Math.round(+((it && it.days_from_start)) || 1))
  })).filter(it => it.title);
}

function validateQuestions(data) {
  const qs = Array.isArray(data && data.questions) ? data.questions : [];
  return qs.map(q => {
    const options = (Array.isArray(q && q.options) ? q.options : []).map(asStr).filter(Boolean);
    const correct = Math.trunc(+(q && q.correct));
    return { q: asStr(q && q.q), options, correct, explanation: asStr(q && q.explanation) };
  }).filter(q => q.q && q.options.length >= 2 && Number.isInteger(q.correct) && q.correct >= 0 && q.correct < q.options.length);
}

function validateCards(data) {
  const cs = Array.isArray(data && data.cards) ? data.cards : [];
  return cs.map(c => ({ front: asStr(c && c.front), back: asStr(c && c.back) }))
    .filter(c => c.front && c.back);
}

/* Валидатор языковых карточек из ответа модели (извлечение слов/оборотов из главы).
   type: word | phrase | idiom | collocation; confidence: verified | generated | check */
const LANG_TYPES = ['word', 'phrase', 'idiom', 'collocation'];
const LANG_CONFIDENCES = ['verified', 'generated', 'check'];
function validateLangEntries(data) {
  const es = Array.isArray(data && data.entries) ? data.entries : [];
  return es.map(e => ({
    term: asStr(e && e.term),
    translation: asStr(e && e.translation),
    type: LANG_TYPES.includes(e && e.type) ? e.type : 'word',
    note: asStr(e && e.note),
    confidence: LANG_CONFIDENCES.includes(e && e.confidence) ? e.confidence : 'check'
  })).filter(e => e.term && e.translation);
}

function validateTasks(data) {
  const ts = Array.isArray(data && data.tasks) ? data.tasks : [];
  return ts.map(t => ({ question: asStr(t && t.question), answer: asStr(t && t.answer) }))
    .filter(t => t.question && t.answer);
}

/* ================= Утилиты UI ================= */
const loader = document.getElementById('loader');
const loaderText = document.getElementById('loader-text');
const loaderDetail = document.getElementById('loader-detail');
const loaderPreview = document.getElementById('loader-preview');
let loaderStart = 0, loaderTimer = null, loaderBase = '';

function showLoader(text) {
  loaderBase = text || 'Генерация...';
  loaderStart = Date.now();
  loaderText.textContent = loaderBase;
  loaderDetail.textContent = 'Отправка запроса...';
  loaderPreview.classList.add('hidden');
  loaderPreview.textContent = '';
  loader.classList.remove('hidden');
  clearInterval(loaderTimer);
  loaderTimer = setInterval(() => {
    const s = Math.floor((Date.now() - loaderStart) / 1000);
    loaderText.textContent = loaderBase + (s > 0 ? ` (${s} с)` : '');
  }, 1000);
}

function hideLoader() {
  clearInterval(loaderTimer);
  loader.classList.add('hidden');
}

document.getElementById('loader-cancel').addEventListener('click', () => {
  loaderDetail.textContent = 'Отменяю...';
  cancelActiveAI();
  cancelBookParse();
});

// Вызывается на каждый потоковый чанк от модели
function loaderChunk(content) {
  loaderDetail.textContent = `Получено ${content.length} символов · модель пишет ответ`;
  loaderPreview.classList.remove('hidden');
  loaderPreview.textContent = content.slice(-800);
  loaderPreview.scrollTop = loaderPreview.scrollHeight;
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function showError(container, e) {
  const div = document.createElement('div');
  div.className = 'error-box';
  div.textContent = e.message;
  container.appendChild(div);
}
function fmtDate(d) { return new Date(d).toLocaleDateString('ru-RU'); }
function startOfDay(ts) { const dt = new Date(ts); dt.setHours(0, 0, 0, 0); return dt.getTime(); }
function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

// Простой markdown → HTML
function md(text) {
  let t = String(text).replace(/\r\n?/g, '\n');
  const blocks = [];
  const stash = html => { blocks.push(html); return '\u0000' + (blocks.length - 1) + '\u0000'; };
  t = escapeHtml(t);
  t = t.replace(/```(\w*)[ \t]*\n([\s\S]*?)(?:```|$)/g, (_, lang, code) => stash('<pre><code>' + code.replace(/\n$/, '') + '</code></pre>'));
  // картинки — только data:URL (картинки из PDF-книг); внешние URL не подставляем
  t = t.replace(/!\[([^\]]*)\]\((data:image\/[a-z0-9.+-]+;base64,[^)\s]+)\)/gi,
    (_, alt, src) => stash(`<img class="book-img" alt="${alt}" src="${src}">`));
  t = t.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  t = t.replace(/^#### (.*)$/gm, '<h4>$1</h4>');
  t = t.replace(/^### (.*)$/gm, '<h3>$1</h3>');
  t = t.replace(/^## (.*)$/gm, '<h2>$1</h2>');
  t = t.replace(/^# (.*)$/gm, '<h2>$1</h2>');
  t = t.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/^&gt; (.*)$/gm, '<blockquote>$1</blockquote>');
  // таблицы: блоки строк, начинающихся с |
  t = t.replace(/(?:^[ \t]*\|.*\|[ \t]*$\n?)+/gm, block => {
    const rows = block.trim().split('\n')
      .map(r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
    const isSep = r => r.every(c => /^:?-{2,}:?$/.test(c));
    let html = '<table>', bodyFrom = 0;
    if (rows.length > 1 && isSep(rows[1])) {
      html += '<thead><tr>' + rows[0].map(c => `<th>${c}</th>`).join('') + '</tr></thead>';
      bodyFrom = 2;
    }
    html += '<tbody>' + rows.slice(bodyFrom)
      .filter(r => !isSep(r))
      .map(r => '<tr>' + r.map(c => `<td>${c}</td>`).join('') + '</tr>').join('') +
      '</tbody></table>';
    return html;
  });
  const lines = t.split('\n');
  let html = '', inUl = false, inOl = false;
  for (const line of lines) {
    const ul = line.match(/^\s*[-*•] (.*)$/);
    const ol = line.match(/^\s*\d+[.)] (.*)$/);
    if (ul) {
      if (!inUl) { html += '<ul>'; inUl = true; }
      html += '<li>' + ul[1] + '</li>';
    } else if (ol) {
      if (!inOl) { html += '<ol>'; inOl = true; }
      html += '<li>' + ol[1] + '</li>';
    } else {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (inOl) { html += '</ol>'; inOl = false; }
      if (line.trim() && !/^<h\d|^<pre|^<blockquote|^<table|^\u0000/.test(line.trim())) html += '<p>' + line + '</p>';
      else html += line;
    }
  }
  if (inUl) html += '</ul>';
  if (inOl) html += '</ol>';
  return html.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[+i]);
}

/* ================= Интеграция с Anki ================= */
const ANKI_URL = 'http://localhost:8765';

function ankiTag(s) {
  return String(s).replace(/[^\p{L}\p{N}_]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 60);
}

// Общий вызов AnkiConnect (дополнение к Anki, порт 8765)
async function ankiInvoke(action, params = {}) {
  let res;
  try {
    res = await fetch(ANKI_URL, {
      method: 'POST',
      body: JSON.stringify({ action, version: 6, params })
    });
  } catch {
    throw new Error('Anki не отвечает. Установите Anki и дополнение AnkiConnect (код 2055492159), затем запустите Anki и повторите.');
  }
  const data = await res.json();
  if (data.error) {
    const msg = Array.isArray(data.error) ? data.error.join('; ') : data.error;
    throw new Error('Anki вернул ошибку: ' + msg);
  }
  return data.result;
}

const ANKI_MODEL_NAME = 'AI-Tutor Basic';

/* Имя стандартной модели зависит от локали Anki («Basic», «Базовый», «Basic-…»)
   и она могла быть удалена из профиля. Поэтому используем свою модель
   с известными полями Front/Back и создаём её один раз, если её ещё нет. */
let ankiModelPromise = null;
function ensureAnkiModel() {
  if (!ankiModelPromise) {
    ankiModelPromise = (async () => {
      const names = await ankiInvoke('modelNames');
      if (names.includes(ANKI_MODEL_NAME)) return ANKI_MODEL_NAME;
      await ankiInvoke('createModel', {
        modelName: ANKI_MODEL_NAME,
        inOrderFields: ['Front', 'Back'],
        css: '.card { font-family: Arial, sans-serif; font-size: 20px; text-align: center; }',
        cardTemplates: [{
          Name: 'Карточка',
          Front: '{{Front}}',
          Back: '{{FrontSide}}<hr id="answer"><div>{{Back}}</div>'
        }]
      });
      return ANKI_MODEL_NAME;
    })();
  }
  return ankiModelPromise;
}

/* В некоторых сборках AnkiConnect (в т.ч. форк Shige) колода из addNotes
   игнорируется, и карточки падают в «текущую» колоду окна добавления Anki.
   Принудительно переносим созданные карточки в нужную колоду. */
async function moveAnkiNotesToDeck(noteIds, deckName) {
  const ids = noteIds.filter(Boolean);
  if (!ids.length) return;
  const infos = await ankiInvoke('notesInfo', { notes: ids });
  const cardIds = infos.flatMap(i => i.cards || []);
  if (cardIds.length) await ankiInvoke('changeDeck', { cards: cardIds, deck: deckName });
}

// Отправка карточек через AnkiConnect
async function sendToAnki(d, item) {
  const [modelName] = await Promise.all([ensureAnkiModel(), ankiInvoke('createDeck', { deck: d.name })]);
  const notes = item.cardsData.map(c => ({
    deckName: d.name,
    modelName,
    fields: { Front: c.front, Back: c.back },
    options: { allowDuplicate: false },
    tags: ['ai-tutor', ankiTag(item.title)]
  }));
  const result = await ankiInvoke('addNotes', { notes }); // массив id заметок; null = дубликат, пропущен
  await moveAnkiNotesToDeck(result, d.name);
  return result;
}

// Экспорт в TSV-файл для импорта в Anki вручную
function exportCardsForAnki(d, item) {
  const clean = s => String(s).replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
  const text = item.cardsData.map(c => `${clean(c.front)}\t${clean(c.back)}`).join('\n');
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `anki-${ankiTag(d.name)}-${ankiTag(item.title)}.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ================= Навигация ================= */
let current = { type: 'dashboard', discId: null, tab: 'plan', bookId: null, chapterId: null };
let pendingChatContext = null; // {discId, itemId, itemTitle}
let pendingBookChatContext = null; // {bookId, chapterId, chapterTitle}

function navigate(type, discId = null, tab = 'plan', bookId = null, chapterId = null, projectId = null) {
  current = { type, discId, tab, bookId, chapterId, projectId };
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('nav-dashboard').classList.toggle('active', type === 'dashboard');
  document.getElementById('nav-profile').classList.toggle('active', type === 'profile');
  document.getElementById('nav-settings').classList.toggle('active', type === 'settings');
  document.getElementById('nav-books').classList.toggle('active', type === 'books' || type === 'book');
  document.getElementById('nav-practice').classList.toggle('active', type === 'practice');
  document.getElementById('nav-projects').classList.toggle('active', type === 'projects' || type === 'project');
  if (type === 'dashboard') {
    renderDashboard();
    document.getElementById('view-dashboard').classList.add('active');
  } else if (type === 'profile') {
    renderProfile();
    document.getElementById('view-profile').classList.add('active');
  } else if (type === 'settings') {
    renderAppearanceControls();
    document.getElementById('view-settings').classList.add('active');
  } else if (type === 'practice') {
    renderPractice();
    document.getElementById('view-practice').classList.add('active');
  } else if (type === 'projects') {
    renderProjects();
    document.getElementById('view-projects').classList.add('active');
  } else if (type === 'project') {
    renderProject();
    document.getElementById('view-project').classList.add('active');
  } else if (type === 'books') {
    renderBooks();
    document.getElementById('view-books').classList.add('active');
  } else if (type === 'book') {
    renderBook();
    document.getElementById('view-book').classList.add('active');
  } else {
    renderDiscipline();
    document.getElementById('view-discipline').classList.add('active');
  }
  renderSidebar();
  document.getElementById('main').scrollTop = 0;
}

document.getElementById('nav-dashboard').addEventListener('click', () => navigate('dashboard'));
document.getElementById('nav-profile').addEventListener('click', () => navigate('profile'));
document.getElementById('nav-practice').addEventListener('click', () => navigate('practice'));
document.getElementById('nav-projects').addEventListener('click', () => navigate('projects'));
document.getElementById('nav-books').addEventListener('click', () => navigate('books'));
document.getElementById('nav-settings').addEventListener('click', () => navigate('settings'));

/* Пасхалка: 100 кликов по логотипу → ачивка «Щёлкунчик» */
(function clickerEasterEgg() {
  let clicks = +(localStorage.getItem('logo_clicks') || 0);
  const logo = document.querySelector('.logo');
  if (!logo) return;
  logo.title = 'AI-тьютор';
  logo.addEventListener('click', () => {
    clicks++;
    localStorage.setItem('logo_clicks', clicks);
    if (clicks === 100) unlockAchievement('clicker');
  });
})();

/* ================= Сайдбар: дерево дисциплин ================= */
const DISC_TABS = [
  { id: 'plan', label: 'План и уроки', icon: 'calendar' },
  { id: 'chat', label: 'Чат с тьютором', icon: 'chat' },
  { id: 'exam', label: 'Итоговый экзамен', icon: 'award' },
  { id: 'settings', label: 'Настройки дисциплины', icon: 'settings' }
];
let expandedDiscs = new Set(JSON.parse(localStorage.getItem('expanded_discs') || '[]'));

function renderSidebar() {
  const tree = document.getElementById('discipline-tree');
  tree.innerHTML = '';
  const list = store.disciplines;
  if (!list.length) {
    tree.appendChild(el('<div style="color:var(--muted);font-size:13px;padding:6px 12px">Пока пусто. Нажмите «+», чтобы создать дисциплину.</div>'));
    return;
  }
  for (const d of list) {
    const isActive = current.type === 'discipline' && current.discId === d.id;
    const isOpen = expandedDiscs.has(d.id) || isActive;
    const box = el(`<div class="tree-discipline${isOpen ? ' open' : ''}"></div>`);
    const head = el(`<div class="tree-head${isActive ? ' active' : ''}">
      <span class="icon chev" data-icon="chevron"></span>
      <span class="icon" data-icon="book"></span>
      <span class="tree-name">${escapeHtml(d.name)}</span>
    </div>`);
    head.addEventListener('click', () => {
      if (expandedDiscs.has(d.id)) expandedDiscs.delete(d.id); else expandedDiscs.add(d.id);
      localStorage.setItem('expanded_discs', JSON.stringify([...expandedDiscs]));
      navigate('discipline', d.id, current.tab);
    });
    box.appendChild(head);
    const children = el('<div class="tree-children"></div>');
    for (const t of DISC_TABS) {
      const sub = el(`<div class="tree-sub${isActive && current.tab === t.id ? ' active' : ''}">
        <span class="icon" data-icon="${t.icon}"></span>${t.label}
      </div>`);
      sub.addEventListener('click', e => { e.stopPropagation(); navigate('discipline', d.id, t.id); });
      children.appendChild(sub);
    }
    box.appendChild(children);
    tree.appendChild(box);
  }
  hydrateIcons(tree);
}

/* Модальное окно подтверждения (нативный confirm() в Electron глушит фокус окна) */
function showConfirmModal(title, message, onConfirm) {
  const overlay = el(`<div class="modal-overlay">
    <div class="modal">
      <h3>${escapeHtml(title)}</h3>
      <p class="hint" style="margin-bottom:16px">${escapeHtml(message)}</p>
      <div class="modal-actions">
        <button class="btn modal-cancel">Отмена</button>
        <button class="btn danger modal-yes">Подтвердить</button>
      </div>
    </div>
  </div>`);
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.querySelector('.modal-cancel').addEventListener('click', close);
  overlay.querySelector('.modal-yes').addEventListener('click', () => { close(); onConfirm(); });
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', function esc(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); }
  });
}

/* Модальное окно с полем ввода (prompt() в Electron не поддерживается) */
function showInputModal(title, placeholder, onSubmit) {
  const overlay = el(`<div class="modal-overlay">
    <div class="modal">
      <h3>${escapeHtml(title)}</h3>
      <input type="text" placeholder="${escapeHtml(placeholder)}">
      <div class="modal-actions">
        <button class="btn modal-cancel">Отмена</button>
        <button class="btn primary modal-ok">Создать</button>
      </div>
    </div>
  </div>`);
  document.body.appendChild(overlay);
  const input = overlay.querySelector('input');
  input.focus();
  const close = () => overlay.remove();
  const submit = () => {
    const v = input.value.trim();
    if (!v) { input.style.borderColor = 'var(--bad)'; return; }
    close();
    onSubmit(v);
  };
  overlay.querySelector('.modal-cancel').addEventListener('click', close);
  overlay.querySelector('.modal-ok').addEventListener('click', submit);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') submit();
    if (e.key === 'Escape') close();
  });
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
}

document.getElementById('add-discipline').addEventListener('click', () => {
  showInputModal('Новая дисциплина', 'Например: Математика, Английский, Python', (name) => {
    const disc = {
      id: 'd' + Date.now(),
      name,
      createdAt: Date.now(),
      settings: { ...DEFAULT_DISC_SETTINGS },
      plan: null,
      exam: null,
      chat: [],
      journal: []
    };
    saveDiscipline(disc);
    unlockAchievement('first_disc');
    if (store.disciplines.length >= 3) unlockAchievement('discs_3');
    expandedDiscs.add(disc.id);
    localStorage.setItem('expanded_discs', JSON.stringify([...expandedDiscs]));
    addJournal(disc, `Создана дисциплина <strong>${escapeHtml(disc.name)}</strong>`, 'pass');
    navigate('discipline', disc.id, 'plan');
  });
});

function addJournal(disc, text, type) {
  disc.journal.unshift({ date: new Date().toLocaleString('ru-RU'), text, type });
  disc.journal = disc.journal.slice(0, 200);
  saveDiscipline(disc);
}

/* ================= API-статус ================= */
function updateApiStatus() {
  const elS = document.getElementById('api-status');
  if (settings.apiKey || settings.baseUrl.includes('localhost')) {
    elS.textContent = 'API настроен: ' + settings.model;
    elS.className = 'api-status ok';
  } else {
    elS.textContent = 'API не настроен';
    elS.className = 'api-status bad';
  }
}

/* ================= Общие рендереры контента ================= */
function renderQuiz(container, questions, onFinish) {
  let answered = 0, correctCount = 0;
  questions.forEach((q, qi) => {
    const box = el(`<div class="quiz-q"><div class="q-text">${qi + 1}. ${escapeHtml(q.q)}</div></div>`);
    q.options.forEach((opt, oi) => {
      const btn = el(`<button class="quiz-opt">${escapeHtml(opt)}</button>`);
      btn.addEventListener('click', () => {
        box.querySelectorAll('.quiz-opt').forEach((b, bi) => {
          b.disabled = true;
          if (bi === q.correct) b.classList.add('correct');
        });
        if (oi === q.correct) correctCount++;
        else btn.classList.add('wrong');
        if (q.explanation) box.appendChild(el(`<div class="quiz-expl">${escapeHtml(q.explanation)}</div>`));
        answered++;
        if (answered === questions.length) showResult();
      });
      box.appendChild(btn);
    });
    container.appendChild(box);
  });
  function showResult() {
    const pct = Math.round(correctCount / questions.length * 100);
    const div = el(`<div class="quiz-result"><div class="score">${correctCount} / ${questions.length}</div><p>${pct}%</p></div>`);
    container.prepend(div);
    if (onFinish) onFinish(correctCount, questions.length);
  }
}

function renderFlashcards(container, cards, onFlip) {
  const grid = el('<div class="cards-grid"></div>');
  cards.forEach((c, idx) => {
    const card = el(`<div class="flashcard">
      <div class="flashcard-inner">
        <div class="flash-face flash-front">${escapeHtml(c.front)}</div>
        <div class="flash-face flash-back">${escapeHtml(c.back)}</div>
      </div>
    </div>`);
    card.addEventListener('click', () => {
      card.classList.toggle('flipped');
      if (card.classList.contains('flipped') && onFlip) onFlip(idx);
    });
    grid.appendChild(card);
  });
  container.appendChild(grid);
}

function renderTasks(container, tasks, offset = 0, ctx = null) {
  tasks.forEach((t, i) => {
    const card = el(`<div class="task-card">
      <div class="task-num">Задание ${offset + i + 1}<span class="task-status"></span></div>
      <div class="task-q">${escapeHtml(t.question)}</div>
    </div>`);
    const status = card.querySelector('.task-status');
    const renderStatus = () => {
      status.textContent = t.accepted ? ' · принято ИИ' : '';
      status.className = 'task-status' + (t.accepted ? ' ok' : '');
    };
    renderStatus();
    if (ctx) {
      const ta = el('<textarea class="task-input" rows="3" placeholder="Ваш ответ..."></textarea>');
      ta.value = t.userAnswer || '';
      const btn = el('<button class="btn small primary task-submit">Отправить на проверку</button>');
      const fb = el('<div class="task-feedback"></div>');
      const renderFeedback = () => {
        fb.innerHTML = '';
        if (!t.feedback) return;
        fb.appendChild(el(`<div class="${t.accepted ? 'ok-note' : 'task-fb-bad'}">${t.accepted ? 'Ответ принят. ' : ''}${escapeHtml(t.feedback)}</div>`));
      };
      renderFeedback();
      btn.addEventListener('click', async () => {
        const ans = ta.value.trim();
        if (!ans) return;
        btn.disabled = true;
        btn.textContent = 'Проверяю...';
        fb.innerHTML = '';
        try {
          const res = await genJSON(
            'Ты — проверяющий преподаватель. Оцени ответ ученика по эталонному решению: принимай, если ответ верен по сути (допускай иные формулировки, порядок и способы решения), отклоняй при содержательных ошибках или неполном ответе. Отвечай ТОЛЬКО валидным JSON: {"accepted":true,"feedback":"..."} — в feedback кратко: что верно, что не так и что исправить. Пиши на русском.',
            `Задание: ${t.question}\nЭталонное решение: ${t.answer}\nОтвет ученика: ${ans}`,
            'tasks'
          );
          t.userAnswer = ans;
          t.accepted = !!res.accepted;
          t.feedback = String(res.feedback || '');
          if (t.accepted && !t._counted) { t._counted = true; bumpCounter('tasksAccepted'); }
          ctx.onChange();
          renderStatus();
          renderFeedback();
        } catch (e) {
          showError(fb, e);
        }
        btn.disabled = false;
        btn.textContent = 'Отправить на проверку';
      });
      const row = el('<div class="task-answer-row"></div>');
      row.appendChild(btn);
      card.appendChild(ta);
      card.appendChild(row);
      card.appendChild(fb);
    }
    container.appendChild(card);
  });
}

async function genJSON(systemPrompt, userPrompt, role = 'tasks') {
  // до двух попыток: модели иногда возвращают невалидный или обрезанный JSON
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const sys = attempt === 0
      ? systemPrompt
      : systemPrompt + ' ВАЖНО: будь максимально краток — короткие формулировки, решения в 2-3 предложения, без лишнего текста. Ответ обязан целиком поместиться в лимит токенов.';
    const raw = await callAI([
      { role: 'system', content: sys },
      { role: 'user', content: userPrompt }
    ], { json: true, role });
    try {
      return parseJSON(raw);
    } catch (e) {
      lastErr = e;
      appLog('json_parse_fail', `попытка ${attempt + 1}/2; длина ответа: ${raw.length} символов; фрагмент: ${raw.slice(0, 500)}`);
    }
  }
  throw lastErr;
}

/* ================= Профиль ================= */
function renderActivityHeatmap(container) {
  const a = store.activity;
  const grid = el('<div class="activity-grid"></div>');
  const start = new Date();
  start.setDate(start.getDate() - 83);
  start.setDate(start.getDate() - start.getDay() + 1); // к понедельнику
  for (let d = new Date(start); d <= new Date(); d.setDate(d.getDate() + 1)) {
    const n = a[d.toISOString().slice(0, 10)] || 0;
    const lvl = n === 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : 3;
    grid.appendChild(el(`<div class="activity-cell${lvl ? ' l' + lvl : ''}" title="${d.toLocaleDateString('ru-RU')}: ${n} действий"></div>`));
  }
  container.appendChild(grid);
  container.appendChild(el('<div class="activity-legend">меньше <div class="activity-cell"></div><div class="activity-cell l1"></div><div class="activity-cell l2"></div><div class="activity-cell l3"></div> больше</div>'));
}

function tierPips(level) {
  return `<span class="tier-pips">${[1, 2, 3].map(i =>
    `<i class="tier-pip t${i}${level >= i ? ' on' : ''}" title="${LEVEL_NAMES[i]}"></i>`).join('')}</span>`;
}

/* Кнопка «Сгенерировать картинку» на карточке достижения.
   get/set — чтение и сохранение URL картинки в хранилище достижений. */
function addAchImageBtn(card, get, set, name, desc) {
  const btn = el('<button class="ach-gen" title="Сгенерировать картинку достижения (ИИ)"><span class="icon" data-icon="sparkles"></span></button>');
  btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    btn.disabled = true;
    showLoader(`Рисую картинку для «${name}»...`);
    try {
      const url = await generateAchImage(name, desc);
      set(url);
      hideLoader();
      renderProfile();
    } catch (err) {
      hideLoader();
      notifyError(err.message);
      btn.disabled = false;
    }
  });
  card.appendChild(btn);
}

function renderProfile() {
  const root = document.getElementById('view-profile');
  root.innerHTML = '';
  const p = getProfile();
  const s = getAch();
  const xp = totalXP();
  const rank = rankInfo(xp);

  // Шапка: аватар, имя, титул
  const head = el(`<div class="profile-head">
    <button class="profile-avatar" title="Загрузить свою картинку">${avatarHTML(p)}</button>
    <div class="profile-id">
      <input id="profile-name" class="profile-name" type="text" value="${escapeHtml(p.name)}" maxlength="30" title="Имя профиля">
      <div class="profile-rank-name">Титул: <strong>${rank.name}</strong></div>
      <div class="progressbar profile-xpbar"><div style="width:${rank.pct}%"></div></div>
      <div class="profile-xp-meta">${xp} XP${rank.next ? ` · до ранга «${rank.next.name}»: ещё ${rank.next.min - xp} XP` : ' · максимальный ранг'}</div>
    </div>
  </div>`);
  const avatarBtn = head.querySelector('.profile-avatar');
  avatarBtn.addEventListener('click', () => {
    pickAvatarImage(dataUrl => {
      p.avatarImage = dataUrl;
      saveProfile(p);
      avatarBtn.innerHTML = avatarHTML(p);
      resetBtn.classList.remove('hidden');
    });
  });
  const resetBtn = el(`<button class="btn small${p.avatarImage ? '' : ' hidden'}">Сбросить аватар</button>`);
  resetBtn.addEventListener('click', () => {
    p.avatarImage = null;
    saveProfile(p);
    avatarBtn.innerHTML = avatarHTML(p);
    resetBtn.classList.add('hidden');
  });
  head.appendChild(resetBtn);
  head.querySelector('#profile-name').addEventListener('change', e => {
    p.name = e.target.value.trim() || 'Студент';
    e.target.value = p.name;
    saveProfile(p);
  });
  root.appendChild(head);

  // Статистика
  const unlockedCount = Object.keys(s.unlocked).length;
  let themesTotal = 0, themesLeveled = 0;
  for (const t of Object.values(s.thematic)) {
    for (const th of (t.themes || [])) { themesTotal++; if (themeLevel(th.xp) > 0) themesLeveled++; }
  }
  root.appendChild(el(`<div class="dash-grid">
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="award"></span>Ачивок</div><div class="stat-value accent">${unlockedCount} / ${GENERIC_ACHIEVEMENTS.length}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="layers"></span>Тем с рангом</div><div class="stat-value accent">${themesLeveled} / ${themesTotal}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="chat"></span>Сообщений тьютору</div><div class="stat-value accent">${s.counters.messages || 0}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="pencil"></span>Принято ответов</div><div class="stat-value accent">${s.counters.tasksAccepted || 0}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="flame"></span>Серия дней</div><div class="stat-value flame">${calcStreak()}</div></div>
  </div>`));

  // Тематические ачивки (прокачиваемые) — единая сетка без группировок
  const themBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="layers"></span>Тематические ачивки</div></div>');
  const allThemes = [];
  for (const [discId, t] of Object.entries(s.thematic)) {
    for (const th of (t.themes || [])) allThemes.push({ discId, th, t });
  }
  if (!allThemes.length) {
    themBlock.appendChild(el('<p class="hint">Тематические ачивки появятся после создания плана обучения. Центральная ачивка открывается после сдачи итогового экзамена — до этого XP из занятий и практики копится в резерве.</p>'));
  } else {
    const grid = el('<div class="theme-grid"></div>');
    for (const { discId, th, t } of allThemes) {
      const lvl = themeLevel(th.xp);
      const nextXp = lvl < 3 ? THEME_LEVEL_XP[lvl + 1] : null;
      const base = THEME_LEVEL_XP[lvl];
      const pct = nextXp ? Math.min(100, Math.round((th.xp - base) / (nextXp - base) * 100)) : 100;
      const reserve = Number(t.reserve) || 0;
      const lockedNote = th.locked
        ? `<div class="theme-xp" style="color:var(--muted)"><span class="icon" data-icon="lock" style="width:12px;height:12px"></span> Откроется после экзамена${reserve ? ` · в резерве: ${reserve} XP` : ''}</div>`
        : (reserve ? `<div class="theme-xp" style="color:var(--muted)">в резерве: ${reserve} XP</div>` : '');
      const card = el(`<div class="theme-card lvl${lvl}${th.locked ? ' locked' : ''}">
        <button class="ach-del" title="Удалить тематическую ачивку"><span class="icon" data-icon="trash"></span></button>
        ${th.image ? `<img class="ach-img" src="${th.image}" alt="" onerror="this.remove()">` : ''}
        <div class="theme-title">${escapeHtml(th.title)}</div>
        ${th.desc ? `<div class="theme-rank-name" style="margin-bottom:8px">${escapeHtml(th.desc)}</div>` : ''}
        <div class="theme-rank">${tierPips(lvl)}<span class="theme-rank-name">${th.locked ? 'закрыто' : LEVEL_NAMES[lvl]}</span></div>
        <div class="progressbar"><div style="width:${th.locked ? 0 : pct}%"></div></div>
        <div class="theme-xp">${th.xp} XP${!th.locked && nextXp ? ` · до «${LEVEL_NAMES[lvl + 1]}»: ${nextXp - th.xp}` : !th.locked ? ' · максимум' : ''}</div>
        ${lockedNote}
      </div>`);
      addAchImageBtn(card, () => th.image, (url) => {
        const st = getAch();
        const tt = st.thematic[discId];
        const th2 = tt && (tt.themes || []).find(x => x.id === th.id);
        if (th2) { th2.image = url; saveAch(st); }
      }, th.title, th.desc);
      card.querySelector('.ach-del').addEventListener('click', e => {
        e.stopPropagation();
        showConfirmModal('Удалить тематическую ачивку?', `«${th.title}» пропадёт из профиля вместе с накопленными ${th.xp} XP${reserve ? ` и резервом (${reserve} XP)` : ''}, а тема исчезнет из «Практики» (старые сессии заданий сохранятся, но XP больше начисляться не будет). Это действие необратимо.`, () => {
          const st = getAch();
          const t = st.thematic[discId];
          if (t) {
            t.themes = (t.themes || []).filter(x => x.id !== th.id || x.title !== th.title);
            if (!t.themes.length) delete st.thematic[discId];
          }
          pushAchEvent(st, `Удалена тематическая ачивка «${th.title}»`, 'system');
          saveAch(st);
          renderProfile();
        });
      });
      grid.appendChild(card);
    }
    themBlock.appendChild(grid);
  }
  root.appendChild(themBlock);

  // Обычные ачивки — полученные можно удалить (крестик в углу)
  const genBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="award"></span>Достижения</div></div>');
  const grid = el('<div class="ach-grid"></div>');
  for (const a of GENERIC_ACHIEVEMENTS) {
    const got = s.unlocked[a.id];
    const hidden = a.secret && !got;
    const img = (s.images || {})[a.id];
    const card = el(`<div class="ach-card${got ? ' unlocked' : ''}${hidden ? ' secret' : ''}" title="${got ? 'Получено ' + fmtDate(got) : hidden ? 'Секретная ачивка' : escapeHtml(a.desc)}">
      ${got ? '<button class="ach-del" title="Удалить достижение"><span class="icon" data-icon="trash"></span></button>' : ''}
      ${got && img ? `<img class="ach-img" src="${img}" alt="" onerror="this.remove()">` : `<span class="icon" data-icon="${got ? a.icon : 'lock'}"></span>`}
      <div class="ach-name">${hidden ? '???' : escapeHtml(a.name)}</div>
      <div class="ach-desc">${hidden ? 'Секретная ачивка' : escapeHtml(a.desc)}</div>
    </div>`);
    if (got) {
      addAchImageBtn(card, () => (getAch().images || {})[a.id], (url) => {
        const st = getAch();
        st.images = st.images || {};
        st.images[a.id] = url;
        saveAch(st);
      }, a.name, a.desc);
      card.querySelector('.ach-del').addEventListener('click', e => {
        e.stopPropagation();
        showConfirmModal('Удалить достижение?', `«${a.name}» пропадёт из профиля (XP за неё будет вычтен). Повторно ачивку можно заработать снова.`, () => {
          const st = getAch();
          delete st.unlocked[a.id];
          saveAch(st);
          renderProfile();
        });
      });
    }
    grid.appendChild(card);
  }
  // Бонусные ачивки дисциплин (ИИ, без прогресса): неполученные показаны приглушённо
  for (const [discId, t] of Object.entries(s.thematic)) {
    const disc = getDiscipline(discId);
    for (const b of (t.bonus || [])) {
      const got = b.unlocked || null;
      const card = el(`<div class="ach-card${got ? ' unlocked' : ''}" title="${got ? 'Получено ' + fmtDate(got) : 'Выдаётся за закрытие этапов плана'}">
        ${got && b.image ? `<img class="ach-img" src="${b.image}" alt="" onerror="this.remove()">` : `<span class="icon" data-icon="${got ? 'award' : 'lock'}"></span>`}
        <div class="ach-name">${escapeHtml(b.title)}</div>
        <div class="ach-desc">${disc ? escapeHtml(disc.name) + ' · ' : ''}${escapeHtml(b.desc || '')}</div>
      </div>`);
      addAchImageBtn(card, () => b.image, (url) => {
        const st = getAch();
        const tt = st.thematic[discId];
        const b2 = tt && (tt.bonus || []).find(x => x.id === b.id);
        if (b2) { b2.image = url; saveAch(st); }
      }, b.title, b.desc);
      grid.appendChild(card);
    }
  }
  // Ачивки за завершённые проекты
  for (const a of (s.projectAch || [])) {
    const card = el(`<div class="ach-card unlocked" title="Получено ${fmtDate(a.ts)}">
      ${a.image ? `<img class="ach-img" src="${a.image}" alt="" onerror="this.remove()">` : `<span class="icon" data-icon="${a.icon || 'layers'}"></span>`}
      <div class="ach-name">${escapeHtml(a.name)}</div>
      <div class="ach-desc">${escapeHtml(a.desc || '')}</div>
    </div>`);
    addAchImageBtn(card, () => a.image, (url) => {
      const st = getAch();
      const a2 = (st.projectAch || []).find(x => x.id === a.id);
      if (a2) { a2.image = url; saveAch(st); }
    }, a.name, a.desc);
    grid.appendChild(card);
  }
  genBlock.appendChild(grid);
  root.appendChild(genBlock);

  // Календарь активности
  const act = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="activity"></span>Активность за 12 недель</div></div>');
  renderActivityHeatmap(act);
  root.appendChild(act);

  // Лента событий
  if (s.events.length) {
    const feed = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="journal"></span>Лента событий</div></div>');
    for (const e of s.events.slice(0, 30)) {
      const label = e.kind === 'unlock' ? 'ach-unlock' : e.kind === 'rank' ? 'ach-rank' : '';
      feed.appendChild(el(`<div class="journal-entry ${label}"><strong>${e.date}</strong> — ${escapeHtml(e.text)}</div>`));
    }
    root.appendChild(feed);
  }
  hydrateIcons(root);
}

/* ================= Дашборд «Сегодня» ================= */
function renderDashboard() {
  checkOverduePenalties(); // списание XP за просроченные этапы
  const root = document.getElementById('view-dashboard');
  root.innerHTML = '';
  const list = store.disciplines;
  const today = Date.now();

  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'Доброй ночи' : hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер';
  root.appendChild(el(`<h1><span class="icon" data-icon="home"></span>${greeting}!</h1>`));

  // Статистика
  let totalItems = 0, doneItems = 0, overdue = [], dueToday = [];
  for (const d of list) {
    if (!d.plan) continue;
    for (const it of d.plan.items) {
      totalItems++;
      if (it.status === 'done') doneItems++;
      else if (today > it.dueDate) overdue.push({ d, it });
      else if (new Date(it.dueDate).toDateString() === new Date().toDateString()) dueToday.push({ d, it });
    }
  }
  const streak = calcStreak();
  root.appendChild(el(`<div class="dash-grid">
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="flame"></span>Серия дней</div><div class="stat-value flame">${streak}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="book"></span>Дисциплин</div><div class="stat-value accent">${list.length}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="check"></span>Этапов закрыто</div><div class="stat-value accent">${doneItems} / ${totalItems}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="alert"></span>Просрочено</div><div class="stat-value" style="color:${overdue.length ? 'var(--bad)' : 'var(--good)'}">${overdue.length}</div></div>
  </div>`));

  // Напоминания
  if (overdue.length || dueToday.length) {
    const block = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="clock"></span>Требуют внимания</div></div>');
    for (const { d, it } of overdue) {
      const r = el(`<div class="reminder overdue">
        <span class="icon" data-icon="alert"></span>
        <div class="rem-text"><strong>${escapeHtml(it.title)}</strong> — просрочено (срок был ${fmtDate(it.dueDate)})<div class="rem-sub">${escapeHtml(d.name)}</div></div>
      </div>`);
      r.querySelector('.rem-text').style.cursor = 'pointer';
      r.addEventListener('click', () => navigate('discipline', d.id, 'plan'));
      block.appendChild(r);
    }
    for (const { d, it } of dueToday) {
      const r = el(`<div class="reminder today">
        <span class="icon" data-icon="clock"></span>
        <div class="rem-text"><strong>${escapeHtml(it.title)}</strong> — срок сегодня<div class="rem-sub">${escapeHtml(d.name)}</div></div>
      </div>`);
      r.addEventListener('click', () => navigate('discipline', d.id, 'plan'));
      block.appendChild(r);
    }
    root.appendChild(block);
  }

  // График активности (12 недель)
  const act = el(`<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="activity"></span>Активность за 12 недель</div></div>`);
  renderActivityHeatmap(act);
  root.appendChild(act);

  // Виджет достижений
  const s = getAch();
  const xp = totalXP();
  const rank = rankInfo(xp);
  const recent = Object.entries(s.unlocked).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([id]) => GENERIC_ACHIEVEMENTS.find(x => x.id === id)).filter(Boolean);
  const wid = el(`<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="award"></span>Достижения</div></div>`);
  const widCard = el(`<div class="ach-widget">
    <div class="ach-widget-rank">
      <div class="ach-widget-title"><span class="ach-widget-avatar">${avatarHTML(getProfile())}</span> ${rank.name} · ${xp} XP</div>
      <div class="progressbar"><div style="width:${rank.pct}%"></div></div>
      <div class="disc-meta" style="margin-top:6px">${rank.next ? `до ранга «${rank.next.name}»: ещё ${rank.next.min - xp} XP` : 'максимальный ранг'}</div>
    </div>
    <div class="ach-widget-list"></div>
  </div>`);
  const widList = widCard.querySelector('.ach-widget-list');
  if (recent.length) {
    for (const a of recent) {
      widList.appendChild(el(`<div class="ach-widget-item"><span class="icon" data-icon="${a.icon}"></span>${escapeHtml(a.name)}</div>`));
    }
  } else {
    widList.appendChild(el('<div class="disc-meta">Ачивок пока нет — закройте первый этап плана!</div>'));
  }
  widCard.addEventListener('click', () => navigate('profile'));
  wid.appendChild(widCard);
  root.appendChild(wid);

  // Карточки дисциплин
  const dcards = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="book"></span>Мои дисциплины</div></div>');
  if (!list.length) {
    dcards.appendChild(el('<div class="empty-state"><span class="icon" data-icon="graduation"></span><div>Создайте первую дисциплину кнопкой «+» в панели слева</div></div>'));
  } else {
    const gridEl = el('<div class="disc-cards-grid"></div>');
    for (const d of list) {
      const total = d.plan ? d.plan.items.length : 0;
      const done = d.plan ? d.plan.items.filter(i => i.status === 'done').length : 0;
      const pct = total ? Math.round(done / total * 100) : 0;
      const card = el(`<div class="disc-card">
        <div class="disc-name"><span class="icon" data-icon="book"></span>${escapeHtml(d.name)}</div>
        <div class="disc-meta">${d.plan ? escapeHtml(d.plan.goal) : 'План ещё не создан'}</div>
        <div class="progressbar"><div style="width:${pct}%"></div></div>
        <div class="disc-meta" style="margin-top:8px;margin-bottom:0">${total ? `закрыто ${done} из ${total} · ${pct}%` : 'нажмите, чтобы начать'}</div>
      </div>`);
      card.addEventListener('click', () => navigate('discipline', d.id, 'plan'));
      gridEl.appendChild(card);
    }
    dcards.appendChild(gridEl);
  }
  root.appendChild(dcards);
  hydrateIcons(root);
}

/* ================= Дисциплина ================= */
function renderDiscipline() {
  const root = document.getElementById('view-discipline');
  root.innerHTML = '';
  const d = getDiscipline(current.discId);
  if (!d) { navigate('dashboard'); return; }

  root.appendChild(el(`<h1><span class="icon" data-icon="book"></span>${escapeHtml(d.name)}</h1>`));

  if (current.tab === 'plan') renderPlanTab(root, d);
  else if (current.tab === 'chat') renderChatTab(root, d);
  else if (current.tab === 'exam') renderExamTab(root, d);
  else if (current.tab === 'settings') renderDiscSettingsTab(root, d);
  hydrateIcons(root);
}

/* ---------- Вкладка «План и уроки» ---------- */
function renderPlanTab(root, d) {
  if (!d.plan) {
    const form = el(`<div class="settings-group">
      <h3>Создать программу обучения</h3>
      <p class="hint">Опишите цель — тьютор составит программу по этапам. Каждый этап проходится по шагам: материал, задания, карточки, проверка.</p>
      <div class="controls">
        <input id="plan-goal" type="text" placeholder="Цель, например: выучить Haskell с нуля">
        <input id="plan-deadline" type="date">
        <select id="plan-hours">
          <option value="0.5">~30 мин/день</option>
          <option value="1" selected>~1 час/день</option>
          <option value="2">~2 часа/день</option>
          <option value="4">~4 часа/день</option>
        </select>
        <button id="plan-gen" class="btn primary">Составить план</button>
      </div>
    </div>`);
    root.appendChild(form);
    form.querySelector('#plan-gen').addEventListener('click', () => generatePlan(d, form));
    renderJournalBlock(root, d);
    return;
  }

  const plan = d.plan;
  const done = plan.items.filter(i => i.status === 'done').length;
  const pct = Math.round(done / plan.items.length * 100);
  const head = el(`<div class="plan-header">
    <div class="plan-goal-text">Цель: ${escapeHtml(plan.goal)}</div>
    <div class="plan-meta">Дедлайн: ${fmtDate(plan.deadline)} · ~${plan.hoursPerDay} ч/день · закрыто ${done} из ${plan.items.length}</div>
    ${plan.summary ? `<div class="plan-meta" style="margin-top:6px">${escapeHtml(plan.summary)}</div>` : ''}
    <div class="progressbar"><div style="width:${pct}%"></div></div>
  </div>`);
  const btnRow = el('<div class="controls" style="margin-top:14px"></div>');
  const exportBtn = el(`<button class="btn small"><span class="icon" data-icon="download"></span>Экспорт в Markdown</button>`);
  exportBtn.addEventListener('click', () => exportDiscipline(d));
  const rebuildBtn = el(`<button class="btn small danger"><span class="icon" data-icon="trash"></span>Удалить план</button>`);
  rebuildBtn.addEventListener('click', () => {
    showConfirmModal('Удалить план?', 'План и прогресс по нему будут удалены. Журнал сохранится.', () => {
      d.plan = null;
      d.exam = null;
      saveDiscipline(d);
      renderDiscipline();
    });
  });
  btnRow.appendChild(exportBtn);
  btnRow.appendChild(rebuildBtn);
  head.appendChild(btnRow);
  root.appendChild(head);

  const today = Date.now();
  plan.items.forEach((item, idx) => root.appendChild(renderStage(d, item, idx, today)));
  renderJournalBlock(root, d);
}

function renderJournalBlock(root, d) {
  if (!d.journal.length) return;
  const block = el('<div class="dash-block" style="margin-top:26px"><div class="dash-block-title"><span class="icon" data-icon="journal"></span>Журнал прогресса</div></div>');
  for (const e of d.journal.slice(0, 30)) {
    block.appendChild(el(`<div class="journal-entry ${e.type || ''}"><strong>${e.date}</strong> — ${e.text}</div>`));
  }
  root.appendChild(block);
}

async function generatePlan(d, form) {
  const goal = form.querySelector('#plan-goal').value.trim();
  const deadline = form.querySelector('#plan-deadline').value;
  const hours = form.querySelector('#plan-hours').value;
  if (!goal) { form.querySelector('#plan-goal').focus(); return; }
  if (!deadline) { form.querySelector('#plan-deadline').style.borderColor = 'var(--bad)'; return; }
  const daysTotal = Math.max(1, Math.round((new Date(deadline) - new Date()) / 86400000));
  showLoader('Составляю программу обучения...');
  try {
    const data = await genJSON(
      'Ты — методист. Составляешь реалистичные планы обучения. Отвечай ТОЛЬКО валидным JSON: {"summary":"2-3 предложения о стратегии","items":[{"title":"тема/этап","description":"что изучить и что сделать","days_from_start":1}]}. days_from_start — к какому дню от старта этап должен быть закрыт. Пиши на русском.',
      `Цель: «${goal}». Срок: ${daysTotal} дней (до ${deadline}). Время: ~${hours} ч/день. Составь план из 5-15 этапов от простого к сложному, с равномерной нагрузкой.`,
      'quiz'
    );
    const rawItems = validatePlanItems(data);
    if (!rawItems.length) throw new Error('Модель вернула план без корректных этапов. Попробуйте ещё раз.');
    const now = Date.now();
    let prevDays = 0;
    const items = rawItems.map((it, i) => {
      const minDay = i === 0 ? 1 : prevDays + 1;
      const days = Math.min(Math.max(it.days, minDay), Math.max(minDay, daysTotal));
      prevDays = days;
      return {
        id: 'item_' + i,
        title: it.title,
        description: it.description,
        dueDate: now + days * 86400000,
        unlockDate: null,
        status: 'pending',
        attempts: 0,
        score: null,
        completedAt: null,
        lesson: { material: false, tasks: false, cards: false },
        materialText: null
      };
    });
    items.forEach((it, i) => {
      it.unlockDate = i === 0 ? 0 : stageUnlockDate({ plan: { items } }, it);
    });
    d.plan = {
      goal, deadline, hoursPerDay: hours, createdAt: now,
      summary: asStr(data.summary),
      items
    };
    saveDiscipline(d);
    addJournal(d, `Создан план: <strong>${escapeHtml(goal)}</strong>, дедлайн ${fmtDate(deadline)}`, 'pass');
    unlockAchievement('first_plan');
    try { await generateDiscAchievements(d); }
    catch (e) { appLog('ach_gen_fail', e && e.message); }
    renderDiscipline();
  } catch (e) {
    showError(document.getElementById('view-discipline'), e);
  }
  hideLoader();
}

/* ---------- Этап плана и шаги урока ---------- */
function lessonSteps(d) {
  const s = d.settings;
  const steps = [];
  if (s.requireMaterial) steps.push({ id: 'material', label: 'Материал', icon: 'book' });
  if (s.requireTasks) steps.push({ id: 'tasks', label: 'Задания', icon: 'pencil' });
  if (s.requireCards) steps.push({ id: 'cards', label: 'Карточки', icon: 'layers' });
  steps.push({ id: 'test', label: 'Проверка', icon: 'check' });
  return steps;
}

function stageUnlockDate(d, item) {
  if (Number.isFinite(item.unlockDate)) return item.unlockDate;
  const items = d && d.plan && Array.isArray(d.plan.items) ? d.plan.items : null;
  if (!items) return 0;
  const idx = items.findIndex(x => x === item || x.id === item.id);
  if (idx <= 0) return 0;
  const prevDue = +items[idx - 1].dueDate;
  if (!Number.isFinite(prevDue)) return 0;
  return Math.min(startOfDay(prevDue) + 86400000, +item.dueDate || Infinity);
}

function isStageLocked(d, item, now = Date.now()) {
  if (!item || item.status === 'done') return false;
  if (!d.settings || d.settings.lockStages === false) return false;
  return now < stageUnlockDate(d, item);
}

function stepUnlocked(d, item, stepId) {
  if (isStageLocked(d, item)) return false;
  // Проверка всегда доступна — не обязательно проходить все предыдущие шаги
  if (stepId === 'test') return true;
  const steps = lessonSteps(d);
  for (const st of steps) {
    if (st.id === stepId) return true;
    if (st.id === 'test') return true; // дальше по цепочке идти некуда
    if (!item.lesson[st.id]) return false;
  }
  return false;
}

function renderStage(d, item, idx, today) {
  const overdue = item.status !== 'done' && today > item.dueDate;
  const locked = isStageLocked(d, item, today);
  const unlockDate = stageUnlockDate(d, item);
  const stage = el(`<div class="stage${overdue ? ' overdue' : ''}${item.status === 'done' ? ' done' : ''}${locked ? ' locked' : ''}">
    <div class="stage-top">
      <div class="stage-num">${item.status === 'done' ? '✓' : idx + 1}</div>
      <div class="stage-body">
        <div class="stage-title">${escapeHtml(item.title)}</div>
        <div class="stage-desc">${escapeHtml(item.description)}</div>
        <div class="stage-due">${item.status === 'done'
          ? `Закрыто ${fmtDate(item.completedAt)} · тест: ${item.score} (попыток: ${item.attempts})`
          : `${overdue ? 'Просрочено! ' : ''}Срок: ${fmtDate(item.dueDate)}${locked ? ` · откроется ${fmtDate(unlockDate)}` : ''}${item.attempts ? ' · неудачных попыток: ' + item.attempts : ''}`}</div>
      </div>
    </div>
  </div>`);

  const top = stage.querySelector('.stage-top');
  const askBtn = el(`<button class="btn small" title="Спросить тьютора по этому этапу"><span class="icon" data-icon="chat"></span></button>`);
  askBtn.addEventListener('click', () => {
    pendingChatContext = { discId: d.id, itemId: item.id, itemTitle: item.title };
    navigate('discipline', d.id, 'chat');
  });
  top.appendChild(askBtn);

  if (locked) {
    stage.appendChild(el(`<div class="stage-lock"><span class="icon" data-icon="lock"></span>Этап откроется ${fmtDate(unlockDate)}. Следующий блок станет доступен по расписанию, чтобы материал успел усвоиться.</div>`));
  } else if (item.status !== 'done') {
    const stepsRow = el('<div class="lesson-steps"></div>');
    for (const st of lessonSteps(d)) {
      const doneStep = st.id === 'test' ? item.status === 'done' : item.lesson[st.id];
      const unlocked = stepUnlocked(d, item, st.id);
      const btn = el(`<button class="lesson-step${doneStep ? ' completed' : ''}" ${unlocked ? '' : 'disabled'}>
        <span class="icon" data-icon="${doneStep ? 'check' : unlocked ? st.icon : 'lock'}"></span>${st.label}
      </button>`);
      if (unlocked) btn.addEventListener('click', () => {
        // повторный клик по открытому шагу сворачивает рабочую область
        const ws = stage.querySelector('.lesson-workspace');
        if (stage._openStep === st.id && ws && !ws.classList.contains('hidden')) {
          ws.classList.add('hidden');
          stage._openStep = null;
          return;
        }
        openLessonStep(d, item, st.id, stage);
      });
      stepsRow.appendChild(btn);
    }
    stage.appendChild(stepsRow);
    stage.appendChild(el('<div class="lesson-workspace hidden"></div>'));
  }
  hydrateIcons(stage);
  return stage;
}

function workspaceOf(stage) {
  const ws = stage.querySelector('.lesson-workspace');
  ws.classList.remove('hidden');
  ws.innerHTML = '';
  return ws;
}

async function openLessonStep(d, item, stepId, stage) {
  if (isStageLocked(d, item)) return;
  const ws = workspaceOf(stage);
  stage._openStep = stepId;
  const s = d.settings;

  if (stepId === 'material') {
    ws.appendChild(el('<h3>Учебный материал</h3>'));
    const addRegenRow = () => {
      const row = el('<div class="tasks-done-row"></div>');
      const regenBtn = el('<button class="btn small">Сгенерировать заново</button>');
      regenBtn.addEventListener('click', () => {
        showConfirmModal('Новый материал?', 'Текущий конспект будет стёрт и сгенерирован заново.', () => {
          item.materialText = null;
          saveDiscipline(d);
          openLessonStep(d, item, 'material', stage);
        });
      });
      row.appendChild(regenBtn);
      ws.appendChild(row);
    };
    if (item.materialText) {
      ws.appendChild(el(`<div class="markdown">${md(item.materialText)}</div>`));
      addRegenRow();
      return;
    }
    showLoader('Готовлю учебный материал...');
    try {
      const text = await callAI([
        { role: 'system', content: 'Ты — опытный преподаватель. Пиши на русском, структурировано, в markdown: заголовки ##, списки, примеры, в конце — раздел «Ключевые выводы».' },
        { role: 'user', content: `Подготовь учебный конспект по теме «${item.title}» (дисциплина: ${d.name}; контекст этапа: ${item.description}). Объясняй понятно, с примерами.` }
      ], { role: 'material' });
      item.materialText = text;
      item.lesson.material = true;
      saveDiscipline(d);
      bumpCounter('materials');
      ws.appendChild(el(`<div class="markdown">${md(text)}</div>`));
      addRegenRow();
      refreshStageLater(d);
    } catch (e) { showError(ws, e); }
    hideLoader();
  }

  if (stepId === 'tasks') {
    ws.appendChild(el('<h3>Практические задания</h3>'));
    const progress = el('<p class="hint"></p>');
    const listBox = el('<div class="tasks-list"></div>');
    ws.appendChild(progress);
    ws.appendChild(listBox);

    const total = s.taskCount;
    const BATCH = 2;
    item.tasksData = item.tasksData || [];
    let made = item.tasksData.length;
    const asked = item.tasksData.map(t => String(t.question)); // против повторов
    const acceptedCount = () => item.tasksData.filter(t => t.accepted).length;
    const tasksCtx = { onChange: () => { saveDiscipline(d); updateProgress(); } };
    const updateProgress = () => {
      if (item.tasksData.length >= total) {
        progress.textContent = `Готово: ${item.tasksData.length} заданий, принято ИИ: ${acceptedCount()} из ${item.tasksData.length}.`;
      }
    };

    // уже сгенерированное — показываем сразу
    if (made > 0) renderTasks(listBox, item.tasksData, 0, tasksCtx);

    const finish = () => {
      updateProgress();
      const row = el('<div class="tasks-done-row"></div>');
      if (!item.lesson.tasks) {
        const doneBtn = el('<button class="btn primary small">Я решил(а) все задания</button>');
        doneBtn.addEventListener('click', () => {
          const complete = () => {
            item.lesson.tasks = true;
            saveDiscipline(d);
            addJournal(d, `Выполнены задания по теме «<strong>${escapeHtml(item.title)}</strong>»`, 'pass');
            refreshStageLater(d);
          };
          if (acceptedCount() < item.tasksData.length) {
            showConfirmModal('Не все ответы приняты', `ИИ принял ${acceptedCount()} из ${item.tasksData.length} ответов. Завершить задания всё равно?`, complete);
          } else {
            complete();
          }
        });
        row.appendChild(doneBtn);
      } else {
        row.appendChild(el('<span class="ok-note">Задания выполнены</span>'));
      }
      const regenBtn = el('<button class="btn small">Сгенерировать заново</button>');
      regenBtn.addEventListener('click', () => {
        showConfirmModal('Новые задания?', 'Текущие задания будут стёрты и сгенерированы заново.', () => {
          item.tasksData = [];
          saveDiscipline(d);
          openLessonStep(d, item, 'tasks', stage);
        });
      });
      row.appendChild(regenBtn);
      ws.appendChild(row);
    };

    const genNext = async () => {
      while (item.tasksData.length < total) {
        const n = Math.min(BATCH, total - item.tasksData.length);
        progress.textContent = `Генерация заданий: готово ${item.tasksData.length} из ${total}, создаю следующие ${n}...`;
        try {
          const data = await genJSON(
            'Ты — генератор учебных заданий. Отвечай ТОЛЬКО валидным JSON вида {"tasks":[{"question":"...","answer":"..."}]} без пояснений и лишнего текста. Пиши на русском.',
            `Составь ровно ${n} практических заданий по теме «${item.title}» (дисциплина: ${d.name}). Каждое задание — строго ОДИН вопрос или ОДНА задача, без составных вопросов из нескольких частей («а также», «и кроме того»). К каждому — краткое решение в поле answer (2-4 предложения, код только если необходим).` +
            (asked.length ? ` Не повторяй уже созданные задания: ${asked.map(q => '«' + q.slice(0, 80) + '»').join('; ')}.` : ''),
            'tasks'
          );
          const norm = q => String(q).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
          const raw = validateTasks(data);
          const unique = raw.filter(t => !asked.some(a => norm(a) === norm(t.question)));
          const dropped = raw.length - unique.length;
          if (dropped > 0) {
            appLog('duplicate_tasks', `отброшено дублей: ${dropped} из ${raw.length} (тема «${item.title}»); вопросы: ${raw.filter(t => asked.some(a => norm(a) === norm(t.question))).map(t => t.question.slice(0, 80)).join(' | ')}`);
          }
          const tasks = unique.slice(0, n);
          if (!tasks.length) throw new Error('Модель вернула только дубли уже созданных заданий.');
          renderTasks(listBox, tasks, item.tasksData.length, tasksCtx);
          tasks.forEach(t => asked.push(String(t.question)));
          item.tasksData.push(...tasks);
          made = item.tasksData.length;
          saveDiscipline(d); // сохраняем каждую порцию — ничего не потеряется
        } catch (e) {
          progress.textContent = item.tasksData.length > 0 ? `Сгенерировано ${item.tasksData.length} из ${total}.` : '';
          showError(ws, e);
          const cont = el('<button class="btn small primary" style="margin-top:10px">Продолжить генерацию</button>');
          cont.addEventListener('click', () => { cont.previousSibling?.classList?.contains('error-box') && cont.previousSibling.remove(); cont.remove(); genNext(); });
          ws.appendChild(cont);
          return;
        }
      }
      finish();
    };

    if (item.tasksData.length >= total) finish();
    else await genNext();
  }

  if (stepId === 'cards') {
    ws.appendChild(el('<h3>Флешкарты для повторения</h3>'));
    const status = el('<p class="hint"></p>');
    const box = el('<div></div>');
    ws.appendChild(status);
    ws.appendChild(box);

    const renderSet = () => {
      box.innerHTML = '';
      ws.querySelectorAll('.tasks-done-row, .error-box').forEach(x => x.remove());
      item.cardsReviewed = item.cardsReviewed || [];
      const reviewed = new Set(item.cardsReviewed);
      const updateStatus = () => {
        status.textContent = item.lesson.cards
          ? `Карточки повторены (${item.cardsData.length} из ${item.cardsData.length}). Можно возвращаться для повторения в любой момент.`
          : `Переворачивайте карточки для повторения — не обязательно все: просмотрено ${reviewed.size} из ${item.cardsData.length}.`;
      };
      renderFlashcards(box, item.cardsData, idx => {
        if (reviewed.has(idx)) return;
        reviewed.add(idx);
        item.cardsReviewed = [...reviewed];
        saveDiscipline(d);
        updateStatus();
        if (reviewed.size >= item.cardsData.length && !item.lesson.cards) {
          item.lesson.cards = true;
          saveDiscipline(d);
          bumpCounter('cardsReviewed', item.cardsData.length);
          addJournal(d, `Повторены флешкарты по теме «<strong>${escapeHtml(item.title)}</strong>» (${item.cardsData.length} шт.)`, 'pass');
          refreshStageLater(d);
        }
      });
      updateStatus();

      const row = el('<div class="tasks-done-row"></div>');
      if (!item.lesson.cards) {
        // повторение можно завершить в любой момент — прокликивать все карточки не обязательно
        const finishBtn = el('<button class="btn small primary">Завершить повторение</button>');
        finishBtn.addEventListener('click', () => {
          showConfirmModal('Завершить повторение?', 'Прогресс по карточкам сохранится, их можно будет пересмотреть в любой момент.', () => {
            item.lesson.cards = true;
            saveDiscipline(d);
            addJournal(d, `Повторение карточек по теме «<strong>${escapeHtml(item.title)}</strong>» завершено (${reviewed.size} из ${item.cardsData.length} просмотрено)`, 'pass');
            refreshStageLater(d);
          });
        });
        row.appendChild(finishBtn);
        const skipBtn = el('<button class="btn small">Перейти к тесту</button>');
        skipBtn.addEventListener('click', () => {
          showConfirmModal('Перейти к тесту?', 'Флешкарточки можно будет повторить в любой момент, прогресс по ним сохранится.', () => {
            item.lesson.cards = true;
            saveDiscipline(d);
            addJournal(d, `Повторение карточек по теме «<strong>${escapeHtml(item.title)}</strong>» пропущено — переход к проверке`, 'pass');
            refreshStageLater(d);
            openLessonStep(d, item, 'test', stage);
          });
        });
        row.appendChild(skipBtn);
      }
      const ankiBtn = el('<button class="btn small">Отправить в Anki</button>');
      const ankiNote = el('<span class="ok-note"></span>');
      ankiBtn.addEventListener('click', async () => {
        ankiBtn.disabled = true;
        ankiNote.textContent = 'Отправка...';
        ankiNote.style.color = 'var(--muted)';
        try {
          const result = await sendToAnki(d, item);
          const added = result.filter(x => x !== null).length;
          const dupes = result.length - added;
          ankiNote.textContent = `Добавлено в колоду «${d.name}»: ${added}` + (dupes ? ` (дубликатов пропущено: ${dupes})` : '');
          ankiNote.style.color = 'var(--good)';
          addJournal(d, `Карточки по теме «<strong>${escapeHtml(item.title)}</strong>» отправлены в Anki (${added} шт.)`, 'pass');
        } catch (e) {
          ankiNote.textContent = e.message;
          ankiNote.style.color = 'var(--bad)';
          appLog('anki_error', e.message);
        }
        ankiBtn.disabled = false;
      });
      const tsvBtn = el('<button class="btn small">Экспорт для Anki (.txt)</button>');
      tsvBtn.addEventListener('click', () => exportCardsForAnki(d, item));
      const regenBtn = el('<button class="btn small">Сгенерировать заново</button>');
      regenBtn.addEventListener('click', () => {
        showConfirmModal('Новые карточки?', 'Текущие карточки будут стёрты и сгенерированы заново.', () => {
          item.cardsData = null;
          item.cardsReviewed = [];
          if (item.lesson.cards) item.lesson.cards = false;
          saveDiscipline(d);
          openLessonStep(d, item, 'cards', stage);
        });
      });
      row.appendChild(ankiBtn);
      row.appendChild(tsvBtn);
      row.appendChild(regenBtn);
      row.appendChild(ankiNote);
      ws.appendChild(row);
    };

    if (item.cardsData && item.cardsData.length) {
      renderSet();
      return;
    }
    showLoader('Создаю флешкарты...');
    try {
      const data = await genJSON(
        'Ты — генератор флешкарт. Отвечай ТОЛЬКО валидным JSON: {"cards":[{"front":"вопрос/термин","back":"ответ/определение"}]}. Кратко и ёмко. Пиши на русском.',
        `Создай 10 флешкарт по теме «${item.title}» (дисциплина: ${d.name}).`,
        'tasks'
      );
      const cards = validateCards(data);
      if (!cards.length) throw new Error('Модель вернула пустой набор карточек. Попробуйте ещё раз.');
      item.cardsData = cards;
      item.cardsReviewed = [];
      saveDiscipline(d);
      hideLoader();
      renderSet();
    } catch (e) {
      hideLoader();
      showError(ws, e);
    }
  }

  if (stepId === 'test') {
    ws.appendChild(el(`<h3>Проверка: ${escapeHtml(item.title)}</h3>`));
    ws.appendChild(el(`<p class="hint">Чтобы закрыть этап, нужно ${s.passRatio}% правильных ответов.</p>`));

    const startQuiz = () => {
      renderQuiz(ws, item.testData, (correct, total) => {
        const pct = Math.round(correct / total * 100);
        item.attempts++;
        if (pct >= s.passRatio) {
          item.status = 'done';
          item.score = `${correct}/${total}`;
          item.completedAt = Date.now();
          addJournal(d, `Этап «<strong>${escapeHtml(item.title)}</strong>» закрыт: ${correct}/${total} (попытка №${item.attempts})`, 'pass');
          onStageCompleted(d, item);
        } else {
          addJournal(d, `Проверка по теме «<strong>${escapeHtml(item.title)}</strong>» не пройдена: ${correct}/${total}, нужно ${s.passRatio}% (попытка №${item.attempts})`, 'fail');
        }
        saveDiscipline(d);
        refreshStageLater(d);
      });
      const regenBtn = el('<button class="btn small" style="margin-top:10px">Новые вопросы</button>');
      regenBtn.addEventListener('click', () => {
        showConfirmModal('Новые вопросы?', 'Текущий тест будет заменён новой генерацией.', () => {
          item.testData = null;
          saveDiscipline(d);
          openLessonStep(d, item, 'test', stage);
        });
      });
      ws.appendChild(regenBtn);
    };

    if (item.testData && item.testData.length) {
      startQuiz();
      return;
    }
    showLoader('Генерирую проверочный тест...');
    try {
      const data = await genJSON(
        'Ты — строгий экзаменатор. Отвечай ТОЛЬКО валидным JSON: {"questions":[{"q":"вопрос","options":["а","б","в","г"],"correct":0,"explanation":"..."}]}. correct — индекс правильного варианта. Пиши на русском.',
        `Составь проверочный тест из ${s.testQuestions} вопросов по теме «${item.title}» (дисциплина: ${d.name}, цель: ${d.plan.goal}). Контекст этапа: ${item.description}. Вопросы должны проверять реальное понимание, а не угадывание.`,
        'quiz'
      );
      const questions = validateQuestions(data);
      if (!questions.length) throw new Error('Модель вернула тест без корректных вопросов. Попробуйте ещё раз.');
      item.testData = questions;
      saveDiscipline(d);
      hideLoader();
      startQuiz();
    } catch (e) { hideLoader(); showError(ws, e); }
  }
}

// Перерисовать план через паузу, чтобы пользователь увидел результат теста
function refreshStageLater(d) {
  setTimeout(() => { if (current.type === 'discipline' && current.tab === 'plan') renderDiscipline(); }, 1500);
}

/* ---------- Вкладка «Чат» ---------- */
function renderChatTab(root, d) {
  root.appendChild(el('<p class="hint">Тьютор знает ваш план и прогресс по этой дисциплине. История сохраняется.</p>'));

  if (pendingChatContext && pendingChatContext.discId === d.id) {
    root.appendChild(el(`<div class="chat-context-note"><span class="icon" data-icon="target"></span>Контекст: этап «${escapeHtml(pendingChatContext.itemTitle)}»</div>`));
  }

  const box = el('<div class="chat-messages"></div>');
  const addMsg = (text, who) => {
    const m = el(`<div class="msg ${who}${who === 'ai' ? ' markdown' : ''}"></div>`);
    if (who === 'ai') m.innerHTML = md(text);
    else m.textContent = text;
    box.appendChild(m);
    box.scrollTop = box.scrollHeight;
    return m;
  };
  for (const m of d.chat) addMsg(m.content, m.role === 'user' ? 'user' : 'ai');
  if (!d.chat.length) addMsg('Привет! Я ваш тьютор по дисциплине «' + d.name + '». Спрашивайте что угодно по теме.', 'ai');

  const row = el(`<div class="chat-input-row">
    <input id="chat-input" type="text" placeholder="Ваш вопрос...">
    <button id="chat-send" class="btn primary"><span class="icon" data-icon="send"></span>Отправить</button>
  </div>`);
  root.appendChild(box);
  root.appendChild(row);

  const input = row.querySelector('#chat-input');
  const ctx = (pendingChatContext && pendingChatContext.discId === d.id) ? pendingChatContext : null;
  if (ctx) input.placeholder = `Вопрос по этапу «${ctx.itemTitle}»...`;

  async function send() {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    addMsg(text, 'user');
    d.chat.push({ role: 'user', content: text });
    saveDiscipline(d);
    bumpCounter('messages');
    const thinking = addMsg('Думаю...', 'ai');
    try {
      let sys = `Ты — дружелюбный AI-тьютор по дисциплине «${d.name}». Объясняй понятно и по делу, на русском.`;
      if (d.plan) {
        const done = d.plan.items.filter(i => i.status === 'done');
        const overdue = d.plan.items.filter(i => i.status !== 'done' && Date.now() > i.dueDate);
        sys += `\nЦель ученика: «${d.plan.goal}», дедлайн ${fmtDate(d.plan.deadline)}. Закрыто ${done.length} из ${d.plan.items.length} этапов.`;
        if (overdue.length) sys += ` Просроченные темы: ${overdue.map(i => '«' + i.title + '»').join(', ')}. Мягко, но настойчиво напомни о них.`;
      }
      if (ctx) sys += `\nУченик спрашивает в контексте этапа «${ctx.itemTitle}».`;
      const reply = await callAI([
        { role: 'system', content: sys },
        ...d.chat.slice(-20)
      ], { role: 'chat', onChunk: partial => {
        thinking.innerHTML = md(partial);
        box.scrollTop = box.scrollHeight;
      } });
      thinking.innerHTML = md(reply);
      d.chat.push({ role: 'assistant', content: reply });
      d.chat = d.chat.slice(-60);
      saveDiscipline(d);
    } catch (e) {
      thinking.textContent = 'Ошибка: ' + e.message;
    }
    box.scrollTop = box.scrollHeight;
  }
  row.querySelector('#chat-send').addEventListener('click', send);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
  pendingChatContext = null;
}

/* ---------- Вкладка «Итоговый экзамен» ---------- */
function renderExamTab(root, d) {
  root.appendChild(el('<p class="hint">Итоговый экзамен покрывает все темы плана. После сдачи вы получите сертификат.</p>'));

  if (!d.plan) {
    root.appendChild(el(`<div class="exam-locked"><span class="icon" data-icon="lock"></span><div>Сначала создайте план обучения</div></div>`));
    hydrateIcons(root);
    return;
  }
  const allDone = d.plan.items.every(i => i.status === 'done');

  if (d.exam && d.exam.passed) {
    renderCertificate(root, d);
    return;
  }

  if (!allDone) {
    const left = d.plan.items.filter(i => i.status !== 'done').length;
    root.appendChild(el(`<div class="exam-locked"><span class="icon" data-icon="lock"></span><div>Экзамен откроется, когда будут закрыты все этапы плана.<br>Осталось: <strong>${left}</strong></div></div>`));
    hydrateIcons(root);
    return;
  }

  const s = d.settings;
  const btn = el(`<button class="btn primary"><span class="icon" data-icon="award"></span>Начать итоговый экзамен</button>`);
  root.appendChild(btn);
  const area = el('<div style="margin-top:18px"></div>');
  root.appendChild(area);

  btn.addEventListener('click', async () => {
    btn.remove();
    showLoader('Составляю экзаменационные вопросы...');
    try {
      const topics = d.plan.items.map(i => i.title).join('; ');
      const qCount = Math.max(8, s.testQuestions * 2);
      const data = await genJSON(
        'Ты — строгий экзаменатор. Отвечай ТОЛЬКО валидным JSON: {"questions":[{"q":"вопрос","options":["а","б","в","г"],"correct":0,"explanation":"..."}]}. correct — индекс правильного варианта. Пиши на русском.',
        `Составь итоговый экзамен из ${qCount} вопросов по дисциплине «${d.name}» (цель: ${d.plan.goal}). Темы: ${topics}. Вопросы — по всем темам равномерно, проверяют реальное понимание.`,
        'quiz'
      );
      const questions = validateQuestions(data);
      if (!questions.length) throw new Error('Модель вернула экзамен без корректных вопросов. Попробуйте ещё раз.');
      renderQuiz(area, questions, (correct, total) => {
        const pct = Math.round(correct / total * 100);
        const passed = pct >= s.passRatio;
        d.exam = { score: correct, total, pct, passed, date: Date.now() };
        saveDiscipline(d);
        if (passed) onCourseCompleted(d);
        addJournal(d, passed
          ? `Сдан итоговый экзамен по «<strong>${escapeHtml(d.name)}</strong>»: ${pct}%`
          : `Экзамен не сдан: ${pct}% (нужно ${s.passRatio}%)`, passed ? 'pass' : 'fail');
        setTimeout(() => renderDiscipline(), 1500);
      });
    } catch (e) { showError(area, e); }
    hideLoader();
  });
}

function renderCertificate(root, d) {
  const cert = el(`<div class="certificate">
    <span class="icon" data-icon="award"></span>
    <div class="cert-title">Сертификат о прохождении</div>
    <div class="cert-goal">${escapeHtml(d.plan.goal)}</div>
    <div class="disc-meta">Дисциплина: ${escapeHtml(d.name)}</div>
    <div class="cert-score">${d.exam.pct}%</div>
    <div class="cert-date">Выдан ${fmtDate(d.exam.date)} · верных ответов: ${d.exam.score} из ${d.exam.total}</div>
  </div>`);
  root.appendChild(cert);
  const row = el('<div class="controls"></div>');
  const printBtn = el('<button class="btn"><span class="icon" data-icon="printer"></span>Печать / сохранить в PDF</button>');
  printBtn.addEventListener('click', () => window.print());
  const retakeBtn = el('<button class="btn danger small"><span class="icon" data-icon="refresh"></span>Пересдать</button>');
  retakeBtn.addEventListener('click', () => {
    showConfirmModal('Пересдать экзамен?', 'Текущий результат будет сброшен.', () => {
      d.exam = null;
      saveDiscipline(d);
      renderDiscipline();
    });
  });
  row.appendChild(printBtn);
  row.appendChild(retakeBtn);
  root.appendChild(row);
}

/* Комбо-поле: выпадающий список пресетов + «своё значение» с ограничениями min/max */
function comboNumberField(anchor, { presets, value, min, max, label }) {
  const own = !presets.includes(value);
  anchor.appendChild(el(`<span class="combo-field">
    <select>
      ${presets.map(n => `<option value="${n}" ${n === value ? 'selected' : ''}>${n}</option>`).join('')}
      <option value="__own"${own ? ' selected' : ''}>Своё…</option>
    </select>
    <span class="combo-own${own ? '' : ' hidden'}">
      <input type="number" min="${min}" max="${max}" value="${own ? value : ''}" placeholder="${min}–${max}">
    </span>
    <span class="combo-limits">${label}: от ${min} до ${max}</span>
  </span>`));
  const sel = anchor.querySelector('select');
  const ownBox = anchor.querySelector('.combo-own');
  const input = anchor.querySelector('input');
  sel.addEventListener('change', () => ownBox.classList.toggle('hidden', sel.value !== '__own'));
  return () => {
    if (sel.value !== '__own') return Math.min(max, Math.max(min, +sel.value));
    let v = Math.round(+input.value);
    if (!Number.isFinite(v)) v = min;
    v = Math.min(max, Math.max(min, v));
    input.value = v;
    return v;
  };
}

/* ---------- Вкладка «Настройки дисциплины» ---------- */
function renderDiscSettingsTab(root, d) {
  const s = { ...DEFAULT_DISC_SETTINGS, ...d.settings };
  const g = el(`<div class="settings-group">
    <h3>Сценарий урока</h3>
    <p class="hint">Какие шаги обязательны перед проверкой. Проверка обязательна всегда.</p>
    <label class="check-row"><input type="checkbox" id="s-material" ${s.requireMaterial ? 'checked' : ''}> Материал</label>
    <label class="check-row"><input type="checkbox" id="s-tasks" ${s.requireTasks ? 'checked' : ''}> Задания</label>
    <label class="check-row"><input type="checkbox" id="s-cards" ${s.requireCards ? 'checked' : ''}> Флешкарты</label>
    <label class="check-row"><input type="checkbox" id="s-lock-stages" ${s.lockStages ? 'checked' : ''}> Блокировать следующие этапы до наступления срока</label>
    <p class="hint">Каждый следующий этап откроется на следующий день после срока предыдущего — чтобы не пройти весь курс за раз, а успеть усвоить материал.</p>
    <div class="row">
      <label>Количество заданий <span id="s-taskcount-combo"></span></label>
      <label>Вопросов в проверке <span id="s-testq-combo"></span></label>
      <label>Порог сдачи, % <span id="s-pass-combo"></span></label>
    </div>
  </div>`);
  root.appendChild(g);
  const getTaskCount = comboNumberField(g.querySelector('#s-taskcount-combo'), { presets: [3, 5, 8, 10], value: s.taskCount, min: 1, max: 20, label: 'заданий' });
  const getTestQ = comboNumberField(g.querySelector('#s-testq-combo'), { presets: [3, 5, 8, 10], value: s.testQuestions, min: 1, max: 20, label: 'вопросов' });
  const getPass = comboNumberField(g.querySelector('#s-pass-combo'), { presets: [50, 60, 67, 75, 80, 90, 100], value: s.passRatio, min: 30, max: 100, label: 'порог, %' });

  const g2 = el(`<div class="settings-group" style="margin-top:16px">
    <h3>Дисциплина</h3>
    <div class="row">
      <label>Название <input id="s-name" type="text" value="${escapeHtml(d.name)}"></label>
    </div>
    <div class="controls" style="margin-top:14px;margin-bottom:0">
      <button id="s-save" class="btn primary">Сохранить</button>
      <button id="s-ach" class="btn small" title="ИИ заново придумает центральную и бонусные достижения; накопленный XP и резерв сохранятся"><span class="icon" data-icon="award"></span>Перегенерировать достижения</button>
      <button id="s-delete" class="btn danger"><span class="icon" data-icon="trash"></span>Удалить дисциплину</button>
    </div>
  </div>`);
  root.appendChild(g2);

  g2.querySelector('#s-save').addEventListener('click', () => {
    d.settings.requireMaterial = g.querySelector('#s-material').checked;
    d.settings.requireTasks = g.querySelector('#s-tasks').checked;
    d.settings.requireCards = g.querySelector('#s-cards').checked;
    d.settings.lockStages = g.querySelector('#s-lock-stages').checked;
    d.settings.taskCount = getTaskCount();
    d.settings.testQuestions = getTestQ();
    d.settings.passRatio = getPass();
    const newName = g2.querySelector('#s-name').value.trim();
    if (newName) d.name = newName;
    saveDiscipline(d);
    renderSidebar();
    const msg = el('<div class="settings-msg ok" style="margin-top:10px">Настройки сохранены</div>');
    g2.appendChild(msg);
    setTimeout(() => msg.remove(), 2000);
  });

  g2.querySelector('#s-ach').addEventListener('click', async e => {
    if (!d.plan) { notifyError('Сначала создайте план обучения — достижения генерируются по этапам.'); return; }
    const btn = e.currentTarget;
    btn.disabled = true;
    showLoader('Генерирую достижения...');
    try {
      await generateDiscAchievements(d);
      const msg = el('<div class="settings-msg ok" style="margin-top:10px">Достижения обновлены</div>');
      g2.appendChild(msg);
      setTimeout(() => msg.remove(), 2000);
    } catch (err) {
      showError(g2, err);
    }
    hideLoader();
    btn.disabled = false;
  });

  g2.querySelector('#s-delete').addEventListener('click', () => {
    showConfirmModal('Удалить дисциплину?', `«${d.name}» будет удалена со всем прогрессом безвозвратно.`, () => {
      store.disciplines = store.disciplines.filter(x => x.id !== d.id);
      const st = getAch();
      delete st.thematic[d.id];
      saveAch(st);
      navigate('dashboard');
    });
  });
}

/* ---------- Экспорт в Markdown ---------- */
function exportDiscipline(d) {
  if (!d.plan) return;
  let out = `# ${d.name}\n\n**Цель:** ${d.plan.goal}\n**Дедлайн:** ${fmtDate(d.plan.deadline)}\n\n`;
  if (d.plan.summary) out += `${d.plan.summary}\n\n`;
  d.plan.items.forEach((it, i) => {
    out += `## ${i + 1}. ${it.title} ${it.status === 'done' ? '(закрыто)' : ''}\n\n${it.description}\n\nСрок: ${fmtDate(it.dueDate)}\n`;
    if (it.status === 'done') out += `Результат проверки: ${it.score}, закрыто ${fmtDate(it.completedAt)}\n`;
    if (it.materialText) out += `\n### Материал\n\n${it.materialText}\n`;
    if (it.tasksData && it.tasksData.length) {
      out += `\n### Задания\n\n`;
      it.tasksData.forEach((t, ti) => { out += `**${ti + 1}.** ${t.question}\n\nРешение: ${t.answer}\n\n`; });
    }
    if (it.cardsData && it.cardsData.length) {
      out += `\n### Флешкарты\n\n`;
      it.cardsData.forEach(c => { out += `- **${c.front}** — ${c.back}\n`; });
    }
    out += '\n';
  });
  if (d.exam && d.exam.passed) out += `## Итоговый экзамен\n\nСдан ${fmtDate(d.exam.date)} с результатом ${d.exam.pct}%\n`;
  out += `\n## Журнал\n\n`;
  d.journal.forEach(e => { out += `- ${e.date} — ${e.text.replace(/<[^>]+>/g, '')}\n`; });

  const blob = new Blob([out], { type: 'text/markdown;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = d.name.replace(/[^\wа-яёА-ЯЁ -]/gi, '') + '.md';
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ================= Разбор книги ================= */
const BOOK_PASS_RATIO = 67;    // порог сдачи теста, %
const BOOK_QUIZ_QUESTIONS = 5; // вопросов в тесте по главе/разделу
const BOOK_EXAM_QUESTIONS = 10;

function truncateText(s, n) {
  s = String(s || '');
  return s.length > n ? s.slice(0, n) + '…' : s;
}

// Текст для промптов: без dataURL картинок (это мегабайты base64)
function textForAI(s) {
  return String(s || '').replace(/!\[[^\]]*\]\(data:[^)]+\)/g, '[рисунок]');
}

const store_books = {
  get list() { try { return JSON.parse(localStorage.getItem('books')) || []; } catch { return []; } },
  set list(v) { safeSet('books', JSON.stringify(v)); }
};
function saveBook(b) {
  const list = store_books.list;
  const i = list.findIndex(x => x.id === b.id);
  if (i >= 0) list[i] = b; else list.push(b);
  store_books.list = list;
}
function getBook(id) { return store_books.list.find(b => b.id === id); }

/* Тексты книг — в IndexedDB (в localStorage целые книги не помещаются).
   В тестовом окружении без IndexedDB — фолбэк в память. */
const bookTextStore = {
  _mem: new Map(),
  _dbPromise: null,
  _open() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (!this._dbPromise) {
      this._dbPromise = new Promise((resolve) => {
        const req = indexedDB.open('ai-tutor-books', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('texts');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => { appLog('idb_error', String(req.error)); resolve(null); };
      });
    }
    return this._dbPromise;
  },
  async set(key, val) {
    const db = await this._open();
    if (!db) { this._mem.set(key, val); return; }
    return new Promise((res, rej) => {
      const tx = db.transaction('texts', 'readwrite');
      tx.objectStore('texts').put(val, key);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  },
  async get(key) {
    const db = await this._open();
    if (!db) { return this._mem.get(key); }
    return new Promise((res, rej) => {
      const req = db.transaction('texts', 'readonly').objectStore('texts').get(key);
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  },
  async del(key) {
    const db = await this._open();
    if (!db) { this._mem.delete(key); return; }
    return new Promise((res) => {
      const tx = db.transaction('texts', 'readwrite');
      tx.objectStore('texts').delete(key);
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
  }
};

function deleteBook(id) {
  store_books.list = store_books.list.filter(b => b.id !== id);
  bookTextStore.del('book_' + id);
  bookTextStore.del('pdf_' + id);
}

/* ================= Языковой инструктор =================
   Общий словарь пользователя (сквозь все книги): localStorage 'lang_dict'.
   Запись: { id, term, translation, type, note, confidence, quote,
             sources: [{bookId, bookTitle, chapterId, chapterTitle}], addedAt } */
const store_lang = {
  get entries() { try { return JSON.parse(localStorage.getItem('lang_dict')) || []; } catch { return []; } },
  set entries(v) { safeSet('lang_dict', JSON.stringify(v)); }
};

function getLangDict() { return store_lang.entries; }

/* Добавление записи: дедупликация по term (регистронезависимо) — перевод и заметка
   обновляются, источник (книга/глава/цитата) дописывается. Возвращает запись. */
function addLangEntry({ term, translation, type = 'word', note = '', confidence = 'generated', quote = '', bookId = null, bookTitle = '', chapterId = null, chapterTitle = '' }) {
  term = String(term || '').trim();
  if (!term) return null;
  const list = store_lang.entries;
  const key = term.toLowerCase();
  let e = list.find(x => x.term.toLowerCase() === key);
  if (!e) {
    e = { id: 'le' + Date.now() + Math.floor(Math.random() * 1e4), term, translation: '', type, note: '', confidence: 'generated', quote: '', sources: [], addedAt: Date.now() };
    list.push(e);
    bumpCounter('langWords');
  }
  if (translation) e.translation = translation;
  if (LANG_TYPES.includes(type)) e.type = type;
  if (note) e.note = note;
  if (LANG_CONFIDENCES.includes(confidence)) e.confidence = confidence;
  if (quote) e.quote = String(quote).slice(0, 300);
  if (bookId) {
    e.sources = e.sources || [];
    if (!e.sources.some(s => s.bookId === bookId && s.chapterId === chapterId)) {
      e.sources.push({ bookId, bookTitle, chapterId, chapterTitle });
    }
  }
  store_lang.entries = list;
  return e;
}

function removeLangEntry(id) {
  store_lang.entries = store_lang.entries.filter(e => e.id !== id);
}

/* Бейджи достоверности из ответов модели.
   Модель помечает утверждения токенами ⟦verified⟧ / ⟦generated⟧ / ⟦check⟧ —
   заменяем их на бейджи после рендера markdown. */
const CONF_BADGES = {
  verified:  '<span class="conf-badge verified">проверено по словарю</span>',
  generated: '<span class="conf-badge generated">сгенерировано</span>',
  check:     '<span class="conf-badge check">требует проверки</span>'
};
function renderConfidenceBadges(html) {
  return String(html).replace(/⟦(verified|generated|check)⟧/g, (_, k) => CONF_BADGES[k] || '');
}

/* Anki для языковых карточек: фронт — слово/оборот, бэк — перевод + контекст */
function langEntryToCard(e) {
  const back = [e.translation, e.note, e.quote ? `«${e.quote}»` : '']
    .filter(Boolean).join('<br><br>');
  return { front: e.term, back };
}

async function sendLangToAnki(entries, deckName) {
  const [modelName] = await Promise.all([ensureAnkiModel(), ankiInvoke('createDeck', { deck: deckName })]);
  const notes = entries.map(e => {
    const c = langEntryToCard(e);
    return {
      deckName,
      modelName,
      fields: { Front: c.front, Back: c.back },
      options: { allowDuplicate: false },
      tags: ['ai-tutor', 'language', ankiTag(e.term).slice(0, 40)]
    };
  });
  const result = await ankiInvoke('addNotes', { notes });
  await moveAnkiNotesToDeck(result, deckName);
  return result;
}

function exportLangCardsForAnki(entries, filename) {
  const clean = s => String(s).replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
  const text = entries.map(e => {
    const c = langEntryToCard(e);
    return `${clean(c.front)}\t${clean(c.back)}`;
  }).join('\n');
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ---------- Парсинг файлов ---------- */
function decodeTextFile(buf) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch { return new TextDecoder('windows-1251').decode(buf); }
}

// Заголовок главы: ключевое слово + ОБЯЗАТЕЛЬНЫЙ номер (цифра или римское число) + короткий хвост-название.
// Без номера ("Chapter Notes", "Part of the problem...") строка не считается заголовком.
const CHAPTER_HEAD_RE = /^(глава|chapter|часть|part|книга|book|act|акт)\s+(\d{1,4}|[ivxlcdm]{1,7})\b[.:)—\- ]{0,3}.{0,60}$/i;
const NUM_HEAD_RE = /^\d{1,3}[.)]\s+[A-ZА-ЯЁ«"'][^.?!,;(){}=]{2,60}$/;
const SECTION_HEAD_RE = /^((раздел|section|§)\s*[\d.]+|\d{1,3}\.\d{1,3}\.?)\s*.{0,80}$/i;

function splitIntoSections(title, text) {
  const lines = String(text).split('\n');
  const marks = [];
  lines.forEach((line, i) => {
    const t = line.trim();
    if (t && t.length <= 90 && SECTION_HEAD_RE.test(t)) marks.push({ i, title: t });
  });
  if (marks.length >= 2) {
    const sections = [];
    for (let k = 0; k < marks.length; k++) {
      const end = k + 1 < marks.length ? marks[k + 1].i : lines.length;
      sections.push({ title: marks[k].title, text: lines.slice(marks[k].i, end).join('\n').trim() });
    }
    return sections.filter(s => s.text);
  }
  // разделов нет — большую главу режем на равные куски по абзацам
  if (text.length > 20000) {
    const paras = text.split(/\n{2,}/);
    const target = Math.ceil(text.length / Math.ceil(text.length / 12000));
    const sections = [];
    let cur = '', n = 1;
    for (const p of paras) {
      cur += (cur ? '\n\n' : '') + p;
      if (cur.length >= target) { sections.push({ title: `Раздел ${n++}`, text: cur }); cur = ''; }
    }
    if (cur) sections.push({ title: `Раздел ${n}`, text: cur });
    return sections;
  }
  return [];
}

function detectStructure(text) {
  const clean = String(text).replace(/\r\n?/g, '\n');
  const lines = clean.split('\n');
  let marks = [];
  lines.forEach((line, i) => {
    const t = line.trim();
    // заголовок не заканчивается знаками конца предложения («Chapter 9.» с точкой после номера — можно)
    const probe = t.replace(/(\d)\.$/, '$1');
    if (t && t.length <= 80 && !/[,;?!.…]$/.test(probe) && CHAPTER_HEAD_RE.test(t)) marks.push({ i, title: t });
  });
  if (marks.length < 2) {
    // фолбэк: нумерованные заголовки вида «1. Название».
    // Шаги алгоритмов («1. if z = 0...») идут подряд — отсекаем кластеры: между главами ≥ 3000 знаков.
    marks = [];
    let off = 0, lastOff = -Infinity;
    lines.forEach((line, i) => {
      const t = line.trim();
      if (t && t.length <= 70 && NUM_HEAD_RE.test(t) && off - lastOff >= 3000) {
        marks.push({ i, title: t });
        lastOff = off;
      }
      off += line.length + 1;
    });
    // заголовки глав нумеруются подряд с 1 — одиночные «3.» из шагов алгоритмов отбрасываем
    const seq = [];
    let expect = 1;
    for (const m of marks) {
      const n = parseInt(m.title, 10);
      if (n === expect || (seq.length === 0 && n <= 2)) { seq.push(m); expect = n + 1; }
    }
    marks = seq;
  }
  const chapters = [];
  if (marks.length >= 2) {
    if (marks[0].i > 0) {
      const pre = lines.slice(0, marks[0].i).join('\n').trim();
      if (pre.length > 500) chapters.push({ title: 'Начало книги', text: pre });
    }
    for (let k = 0; k < marks.length; k++) {
      const end = k + 1 < marks.length ? marks[k + 1].i : lines.length;
      const t = lines.slice(marks[k].i, end).join('\n').trim();
      if (t) chapters.push({ title: marks[k].title, text: t });
    }
  } else {
    // глав не нашли — режем по размеру на границах абзацев
    const paras = clean.split(/\n{2,}/);
    const CHUNK = 30000;
    let cur = '', n = 1;
    for (const p of paras) {
      cur += (cur ? '\n\n' : '') + p;
      if (cur.length >= CHUNK) { chapters.push({ title: `Часть ${n++}`, text: cur }); cur = ''; }
    }
    if (cur.trim()) chapters.push({ title: `Часть ${n}`, text: cur });
  }
  return chapters.map(c => ({ ...c, sections: splitIntoSections(c.title, c.text) }));
}

function htmlToText(html) {
  const withBreaks = String(html)
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote|section|article|td)>/gi, '\n\n')
    .replace(/<br[^>]*>/gi, '\n');
  const doc = new DOMParser().parseFromString(withBreaks, 'text/html');
  return (doc.body ? doc.body.textContent : '').replace(/\n{3,}/g, '\n\n').trim();
}

/* ---------- Подготовка текста к чтению ---------- */
// Строка похожа на код: REPL-приглашения, комментарии, кодовые символы без прозаических слов
function looksLikeCode(t) {
  if (/^(>>>|\.\.\.($|\s)|#|\/\/|\/\*|\* )/.test(t) || /;\s*$/.test(t)) return true;
  const words = t.split(/\s+/).filter(w => /[\p{L}]{3,}/u.test(w)).length;
  return /[{}=<>()[\]\\]|->|::|==/.test(t) && words < 3;
}

/* Заголовки, свёрстанные с межбуквенным интервалом («I N T R O D U C T I O N»),
   склеиваем обратно. Только ЗАГЛАВНЫЕ/цифры, 4+ символа — «я и ты» не задевает. */
function collapseSpacedLetters(s) {
  return s.replace(/(?:\b[\p{Lu}\d]\s+){3,}[\p{Lu}\d]\b/gu, m => m.replace(/\s+/g, ''));
}

/* Пересборка «сырого» текста (из PDF/epub) в читаемый:
   строки склеиваются в абзацы, дефисные переносы убираются,
   кодовые фрагменты оборачиваются в ```-блоки. */
function reflowText(raw, title) {
  const lines = String(raw).replace(/\r/g, '').split('\n');
  const out = [];
  let par = '', code = [];
  const flushPar = () => { if (par.trim()) out.push(par.trim()); par = ''; };
  const flushCode = () => {
    if (code.length) { out.push('```\n' + code.join('\n').replace(/\s+$/, '') + '\n```'); code = []; }
  };
  const titleNorm = (title || '').trim();
  const isSectionHead = t => t.length <= 90 && /^\d+(\.\d+)+\.?\s+\S/.test(t) && !/[.,;:!?]$/.test(t.replace(/\d\.$/, '$1'));
  for (let line of lines) {
    line = collapseSpacedLetters(line);
    const t = line.trim();
    if (titleNorm && t === titleNorm) continue; // заголовок главы внутри текста не нужен
    if (!t) { flushPar(); flushCode(); continue; }
    // маркер картинки — отдельным абзацем, как есть
    if (/^!\[/.test(t)) { flushPar(); flushCode(); out.push(t); continue; }
    // нумерованный подзаголовок («8.17.3. Фильтрация...») — отдельным заголовком
    if (isSectionHead(t)) { flushPar(); flushCode(); out.push('#### ' + t); continue; }
    // маркированный пункт («♦», «•»...) — отдельной строкой списка
    if (/^[♦◆⬥⯈•●▪◦◊▸►]\s*/.test(t)) { flushPar(); flushCode(); out.push('- ' + t.replace(/^[♦◆⬥⯈•●▪◦◊▸►]\s*/, '')); continue; }
    // продолжение пункта списка: предыдущий блок — «- ...», строка без отступа-абзаца
    if (!code.length && out.length && out[out.length - 1].startsWith('- ') && !par && !/^\s{2,}/.test(line) && !looksLikeCode(t)) {
      out[out.length - 1] += ' ' + t;
      continue;
    }
    if (looksLikeCode(t)) {
      flushPar();
      code.push(line.replace(/\s+$/, ''));
      continue;
    }
    if (code.length) flushCode();
    if (!par) { par = t; continue; }
    // строка с отступом после непустого абзаца — начало нового абзаца
    if (/^\s{2,}/.test(line)) { flushPar(); par = t; continue; }
    // дефисный перенос: «пере-» + «менной» → «переменной»
    if (par.endsWith('-') && /^[\p{Ll}]/u.test(t)) { par = par.slice(0, -1) + t; continue; }
    par += ' ' + t;
  }
  flushCode(); flushPar();
  return out.join('\n\n');
}

/* Убирает колонтитулы и номера страниц. Колонтитул: строка в КРАЮ страницы
   (первая/последняя непустая), повторяющаяся на многих страницах.
   Строки, похожие на код, не трогаем — «import sys» может часто повторяться. */
function stripRunningLines(pages) {
  // нормализация: цифры выкидываются — «180 Часть I» и «Часть I 181» становятся одной строкой
  const norm = t => t.replace(/\d+/g, '').replace(/[\s—\-–]+/g, ' ').trim();
  const isPageNum = t => /^\d{1,4}$/.test(t) || /^[ivxlcdm]{1,6}$/i.test(t) || /^[—\-–\s]*\d{1,4}[—\-–\s]*$/.test(t);
  const isCodeStart = t => /^(import|from|def|class|return|print|if|else|elif|for|while|const|let|var|function|#include|using|public|private|static|void|int|>>>)/.test(t);
  const edgeFreq = new Map();
  for (const pg of pages) {
    const lines = pg.split('\n').map(l => l.trim()).filter(Boolean);
    const edges = new Set([lines[0], lines[lines.length - 1]]);
    for (const l of edges) {
      if (!l || l.length > 80) continue;
      const n = norm(l);
      edgeFreq.set(n, (edgeFreq.get(n) || 0) + 1);
    }
  }
  const threshold = Math.max(3, Math.ceil(pages.length * 0.03));
  const running = new Set();
  for (const [t, c] of edgeFreq) {
    if (c >= threshold && /[\p{L}]{2}/u.test(t) && !isCodeStart(t)) running.add(t);
  }
  return pages.map(pg => {
    const lines = pg.split('\n');
    const nonEmpty = lines.map((l, i) => ({ l, i })).filter(x => x.l.trim());
    const edgeIdx = new Set(nonEmpty.length ? [nonEmpty[0].i, nonEmpty[nonEmpty.length - 1].i] : []);
    return lines.filter((l, i) => {
      const t = l.trim();
      if (!t) return true;
      if (isPageNum(t)) return false;
      if (edgeIdx.has(i) && running.has(norm(t))) return false;
      return true;
    }).join('\n');
  });
}

async function parseEpub(arrayBuffer) {
  if (typeof JSZip === 'undefined') throw new Error('Библиотека JSZip не загружена.');
  const zip = await JSZip.loadAsync(arrayBuffer);
  const containerFile = zip.file('META-INF/container.xml');
  if (!containerFile) throw new Error('Некорректный epub: нет container.xml');
  const container = new DOMParser().parseFromString(await containerFile.async('text'), 'application/xml');
  const opfPath = container.querySelector('rootfile') && container.querySelector('rootfile').getAttribute('full-path');
  const opfEntry = opfPath && zip.file(opfPath);
  if (!opfEntry) throw new Error('Некорректный epub: не найден OPF-файл');
  const opf = new DOMParser().parseFromString(await opfEntry.async('text'), 'application/xml');
  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  const bookTitle = (opf.querySelector('metadata > title, metadata > dc\\:title') || {}).textContent || '';

  const manifest = {};
  opf.querySelectorAll('manifest > item').forEach(it => {
    manifest[it.getAttribute('id')] = it.getAttribute('href');
  });
  const chapters = [];
  for (const ref of opf.querySelectorAll('spine > itemref')) {
    const href = manifest[ref.getAttribute('idref')];
    if (!href) continue;
    const entry = zip.file(decodeURIComponent(opfDir + href)) || zip.file(opfDir + href);
    if (!entry) continue;
    const html = await entry.async('text');
    const text = htmlToText(html);
    if (text.length < 200) continue; // обложки, титульники и т.п.
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const h = doc.querySelector('h1, h2, h3');
    const title = (h && h.textContent.trim()) || `Глава ${chapters.length + 1}`;
    chapters.push({ title: title.slice(0, 120), text, sections: splitIntoSections(title, text) });
  }
  if (!chapters.length) throw new Error('В epub не найдено читаемых глав.');
  return { title: bookTitle.trim(), format: 'epub', chapters };
}

/* Картинки со страницы PDF: рисуем во canvas и вставляем dataURL-маркерами.
   Мелкие изображения (иконки, линии, буллеты) пропускаем. */
async function extractPageImages(page, maxImagesPerPage = 6) {
  const out = [];
  if (typeof document === 'undefined') return out;
  try {
    const ops = await page.getOperatorList();
    const seen = new Set();
    for (let i = 0; i < ops.fnArray.length && out.length < maxImagesPerPage; i++) {
      if (ops.fnArray[i] !== pdfjsLib.OPS.paintImageXObject) continue;
      const name = ops.argsArray[i][0];
      if (typeof name !== 'string' || seen.has(name)) continue;
      seen.add(name);
      const img = await new Promise(res => {
        let done = false;
        const finish = v => { if (!done) { done = true; res(v); } };
        try { page.objs.get(name, finish); } catch { finish(null); }
        setTimeout(() => finish(null), 700);
      });
      if (!img || !img.width || !img.height) continue;
      if (img.width < 80 || img.height < 60) continue;
      const scale = Math.min(1, 800 / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      try {
        if (img.bitmap) {
          ctx.drawImage(img.bitmap, 0, 0, canvas.width, canvas.height);
        } else if (img.data && img.data.length === img.width * img.height * 4) {
          const tmp = document.createElement('canvas');
          tmp.width = img.width; tmp.height = img.height;
          tmp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
          ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
        } else continue;
        out.push(canvas.toDataURL('image/jpeg', 0.75));
      } catch { /* не удалось отрисовать — пропускаем */ }
    }
  } catch { /* страница без картинок или ошибка парсинга */ }
  return out;
}

/* Диапазон страниц PDF для фрагмента: ищем первую и последнюю строки текста по страницам */
function findPageRange(text, pages) {
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const lines = String(text || '').split('\n').map(norm).filter(l => l.length >= 12);
  const first = (lines[0] || '').slice(0, 60);
  const last = (lines[lines.length - 1] || '').slice(-60);
  let start = null, end = null;
  if (first) {
    for (let i = 0; i < pages.length; i++) {
      if (norm(pages[i]).includes(first)) { start = i; break; }
    }
  }
  if (last && last !== first) {
    for (let i = pages.length - 1; i >= 0; i--) {
      if (norm(pages[i]).includes(last)) { end = i; break; }
    }
  }
  if (start == null && end == null) return {};
  if (start == null) start = end;
  if (end == null) end = start;
  return end >= start ? { pageStart: start, pageEnd: end } : {};
}

/* Пул параллельных задач: fn(i) для i в [0, n), не больше `size` одновременно.
   Проверяет флаг отмены разбора книги — прерывает всё дерево задач. */
let parseCancelled = false;
function cancelBookParse() { parseCancelled = true; }

async function pool(n, size, fn) {
  let next = 0;
  const workers = Array.from({ length: Math.min(size, n) }, async () => {
    while (next < n) {
      if (parseCancelled) throw new Error('__cancelled__');
      const i = next++;
      await fn(i);
    }
  });
  await Promise.all(workers);
}

async function parsePdf(arrayBuffer, onProgress) {
  if (typeof pdfjsLib === 'undefined') throw new Error('Библиотека pdf.js не загружена.');
  pdfjsLib.GlobalWorkerOptions.workerSrc = '../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.js';
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const numPages = pdf.numPages;
  const pages = new Array(numPages);
  let done = 0;
  // страницы обрабатываем параллельно пачками — в 4-8 раз быстрее, чем по одной
  await pool(numPages, 6, async (p) => {
    const page = await pdf.getPage(p + 1);
    const tc = await page.getTextContent();
    let text = '', lastY = null, line = '';
    for (const it of tc.items) {
      if (lastY !== null && Math.abs(it.transform[5] - lastY) > 2) { text += line + '\n'; line = ''; }
      line += it.str;
      lastY = it.transform[5];
    }
    text += line;
    const imgs = await extractPageImages(page);
    pages[p] = text + (imgs.length ? '\n' + imgs.map(d => `![рисунок](${d})`).join('\n') : '');
    done++;
    if (onProgress && done % 5 === 0) onProgress(done, numPages);
  });
  if (onProgress) onProgress(numPages, numPages);
  const cleaned = stripRunningLines(pages);
  const segments = await pdfOutlineSegments(pdf, cleaned);
  return { pages: cleaned, segments };
}

/* Сегменты книги из вложенного оглавления PDF.
   Слишком крупные пункты верхнего уровня («ЧАСТЬ I» на 600К) разворачиваются в детей,
   дети обычных глав становятся разделами. */
async function pdfOutlineSegments(pdf, pages) {
  let outline = null;
  try { outline = await pdf.getOutline(); } catch { return null; }
  if (!outline || !outline.length) return null;

  const pageOf = async (it) => {
    try {
      let d = it.dest;
      if (typeof d === 'string') d = await pdf.getDestination(d);
      if (Array.isArray(d) && d[0]) return await pdf.getPageIndex(d[0]);
    } catch { /* нет страницы */ }
    return null;
  };
  // пункты одного уровня → куски текста от страницы пункта до страницы следующего
  const build = async (items, endPage) => {
    const withPages = [];
    for (const it of items) {
      const p = await pageOf(it);
      if (p != null && (it.title || '').trim()) withPages.push({ it, page: p });
    }
    const out = [];
    for (let k = 0; k < withPages.length; k++) {
      const { it, page } = withPages[k];
      const end = k + 1 < withPages.length ? Math.max(withPages[k + 1].page, page + 1) : endPage;
      const text = pages.slice(page, end).join('\n\n').trim();
      if (text.length < 200) continue;
      out.push({ title: it.title.trim().slice(0, 120), text, kids: it.items || [], endPage: end, pageStart: page, pageEnd: end });
    }
    return out;
  };

  const top = await build(outline, pages.length);
  if (top.length < 2) return null;
  const segments = [];
  for (const s of top) {
    const kidSegs = s.kids.length ? await build(s.kids, s.endPage) : [];
    if (s.text.length > 300000 && kidSegs.length >= 2) {
      // это «часть» книги, а не глава — разворачиваем в детей
      for (const k of kidSegs) segments.push({ title: k.title, text: k.text, children: [] });
      continue;
    }
    segments.push({
      title: s.title,
      text: s.text,
      children: kidSegs.length >= 2 ? kidSegs.map(k => ({ title: k.title, text: k.text })) : []
    });
  }
  return segments.length >= 2 ? segments : null;
}

/* ---------- Сборка оглавления: сегменты → главы ---------- */
// Служебные разделы (фронт-материя): склеиваются в «Дополнительные материалы»
const AUX_TITLE_RE = /^(благодарност|об авторе|от издательства|от автора|предисловие|вступительное слово|приложени|литература|библиография|предметный указатель|указатель|содержание|оглавление|для кого|как построена|как пользоваться|условные обозначения|обозначения, используемые|исходный код|несколько слов|preface|foreword|acknowledg|about the (author|book)|bibliography|index|contents|table of contents)/i;

function segmentToChapter(seg) {
  return {
    title: seg.title,
    text: seg.text,
    pageStart: seg.pageStart,
    pageEnd: seg.pageEnd,
    sections: seg.children && seg.children.length >= 2
      ? seg.children.map(c => ({ title: c.title, text: c.text }))
      : splitIntoSections(seg.title, seg.text)
  };
}

// Эвристический фолбэк: сегменты = главы, мелкая фронт-материя склеивается
function mergeAuxChapters(chapters) {
  const aux = [], main = [];
  for (const c of chapters) {
    if (AUX_TITLE_RE.test(c.title.trim()) || c.text.length < 3000) aux.push(c);
    else main.push(c);
  }
  if (!aux.length) return chapters;
  if (!main.length) return [aux.length > 1
    ? { title: 'Дополнительные материалы', text: aux.map(c => c.title + '\n\n' + c.text).join('\n\n\n'), sections: aux.map(c => ({ title: c.title, text: c.text })) }
    : aux[0]];
  return [...main, {
    title: 'Дополнительные материалы',
    text: aux.map(c => c.title + '\n\n' + c.text).join('\n\n\n'),
    sections: aux.map(c => ({ title: c.title, text: c.text }))
  }];
}

// Превращает группы {title, first, last} от модели в главы из сегментов
function buildChaptersFromGroups(segments, data) {
  const groups = Array.isArray(data && data.chapters) ? data.chapters : [];
  const n = segments.length;
  const used = new Set();
  const chapters = [];
  for (const g of groups) {
    const first = Math.trunc(+(g && g.first)), last = Math.trunc(+(g && g.last));
    if (!Number.isInteger(first) || !Number.isInteger(last) || first < 0 || last >= n || first > last) continue;
    let ok = true;
    for (let i = first; i <= last; i++) if (used.has(i)) { ok = false; break; }
    if (!ok) continue;
    for (let i = first; i <= last; i++) used.add(i);
    const segs = segments.slice(first, last + 1);
    const text = segs.map(s => s.text).join('\n\n');
    const sections = segs.length > 1
      ? segs.map(s => ({ title: s.title, text: s.text }))
      : segmentToChapter(segs[0]).sections;
    chapters.push({
      title: asStr(g.title) || segs[0].title, text, sections,
      pageStart: segs[0].pageStart, pageEnd: segs[segs.length - 1].pageEnd
    });
  }
  // модель потеряла много фрагментов — не доверяем разбивке
  if (chapters.length < 2 || used.size < Math.ceil(n * 0.7)) return null;
  // немного потерянных — добавляем в конец, чтобы текст не пропал
  for (let i = 0; i < n; i++) {
    if (!used.has(i)) chapters.push(segmentToChapter(segments[i]));
  }
  return chapters;
}

// ИИ структурирует книгу: группирует сегменты в главы, выделяет доп. материалы
async function aiStructureBook(bookTitle, segments) {
  const listing = segments.map((s, i) => `${i}. «${s.title}» — ${Math.round(s.text.length / 1000)} тыс. знаков`).join('\n');
  const data = await genJSON(
    'Ты — библиотекарь, составляешь оглавление книги. Отвечай ТОЛЬКО валидным JSON: {"chapters":[{"title":"Название главы","first":0,"last":0}]}, где first и last — индексы фрагментов (включительно), из которых состоит глава. Пиши на русском.',
    `Фрагменты книги «${bookTitle}» по порядку:\n${listing}\n\nСгруппируй фрагменты в главы для изучения:\n- содержательные главы — отдельно: один фрагмент = одна глава (или склей несколько подряд, если это куски одной главы);\n- все служебные фрагменты (благодарности, об авторе, от издательства, предисловия, приложения, литература, указатели, содержание) объедини в ОДНУ главу с названием «Дополнительные материалы» и поставь её последней;\n- каждый индекс фрагмента должен войти ровно в одну главу, порядок глав — по порядку фрагментов;\n- названия глав делай краткими и понятными.`,
    'quiz'
  );
  return buildChaptersFromGroups(segments, data);
}

async function parseBookFile(file, onProgress) {
  parseCancelled = false; // новый разбор — сброс отмены
  const ext = ((file.name.match(/\.(\w+)$/) || [])[1] || '').toLowerCase();
  const buf = await file.arrayBuffer();
  const baseName = file.name.replace(/\.[^.]+$/, '');

  let title = baseName, segments = null, pdfPages = null, pdfData = null;
  if (ext === 'txt' || ext === 'md') {
    segments = detectStructure(decodeTextFile(buf)).map(c => ({ title: c.title, text: c.text, children: c.sections }));
  } else if (ext === 'epub') {
    const r = await parseEpub(buf);
    title = r.title || baseName;
    segments = r.chapters.map(c => ({ title: c.title, text: c.text, children: c.sections }));
  } else if (ext === 'pdf') {
    // копия до parsePdf: pdf.js отсоединяет (detach) переданный ArrayBuffer
    pdfData = buf.slice(0);
    const r = await parsePdf(buf, onProgress);
    pdfPages = r.pages;
    segments = r.segments || detectStructure(r.pages.join('\n\n')).map(c => ({ title: c.title, text: c.text, children: c.sections }));
    // эвристическая разбивка без оглавления — ищем диапазоны страниц по тексту
    if (!r.segments) for (const s of segments) Object.assign(s, findPageRange(s.text, r.pages));
  } else {
    throw new Error('Неподдерживаемый формат. Загрузите файл .txt, .pdf или .epub');
  }
  if (!segments || !segments.length) throw new Error('Не удалось извлечь текст из файла.');

  // пересборка сырого текста в читаемый (абзацы, переносы, блоки кода)
  segments = segments.map(s => ({
    title: s.title,
    text: reflowText(s.text, s.title),
    children: (s.children || []).map(c => ({ title: c.title, text: reflowText(c.text, c.title) }))
  }));
  if (!segments.some(s => s.text.length > 100)) throw new Error('Не удалось извлечь текст из файла.');

  // ИИ-структурирование — всегда; при недоступности API — эвристический фолбэк
  let chapters = null;
  try {
    if (typeof loaderDetail !== 'undefined') loaderDetail.textContent = 'ИИ составляет оглавление книги...';
    chapters = await aiStructureBook(title, segments);
    if (!chapters) appLog('book_ai_structure_fail', 'модель вернула непригодную разбивку, использована эвристика');
  } catch (e) {
    appLog('book_ai_structure_fail', e.message);
    notifyError('ИИ-структурирование не сработало (' + e.message + ') — использована автоматическая разбивка.');
  }
  if (!chapters) chapters = mergeAuxChapters(segments.map(segmentToChapter));
  return { title, format: ext, chapters, pdfData, pdfPageCount: pdfPages ? pdfPages.length : 0 };
}

/* ---------- Логика разбора ---------- */
function bookUnderstanding(book) {
  const parts = [];
  for (const ch of book.chapters) {
    if (ch.quiz && ch.quiz.best != null) parts.push(ch.quiz.best);
    for (const s of (ch.sections || [])) if (s.quiz && s.quiz.best != null) parts.push(s.quiz.best);
  }
  if (book.finalExam && book.finalExam.best != null) parts.push(book.finalExam.best);
  if (!parts.length) return null;
  return Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
}

function checkBookDone(book) {
  if (book.doneAt) return;
  const allCh = book.chapters.every(c => c.status === 'done');
  if (allCh && book.finalExam && book.finalExam.passed) {
    book.doneAt = Date.now();
    saveBook(book);
    unlockAchievement('book_done');
    bumpCounter('booksDone');
  }
}

async function genBookQuiz(book, scopeTitle, text, count) {
  const data = await genJSON(
    'Ты — строгий экзаменатор по прочитанной книге. Отвечай ТОЛЬКО валидным JSON: {"questions":[{"q":"вопрос","options":["а","б","в","г"],"correct":0,"explanation":"..."}]}. correct — индекс правильного варианта. Пиши на русском.',
    `Составь тест из ${count} вопросов по фрагменту книги «${book.title}» (${scopeTitle}). Вопросы — строго по содержанию фрагмента, проверяют понимание прочитанного, а не общие знания или угадывание.\n\nТекст фрагмента:\n${truncateText(textForAI(text), 12000)}`,
    'quiz'
  );
  const questions = validateQuestions(data);
  if (!questions.length) throw new Error('Модель вернула тест без корректных вопросов. Попробуйте ещё раз.');
  return questions;
}

/* ---------- UI: список книг и редактор структуры ---------- */
let pendingBook = null; // распарсенная книга на экране проверки структуры

const LANG_OPTIONS = ['английский', 'немецкий', 'французский', 'испанский', 'итальянский', 'португальский', 'польский', 'китайский', 'японский', 'корейский', 'турецкий'];

/* Комбо выбора языка книги: пресеты + «свой вариант» */
function langComboField(anchor, value) {
  const own = value && !LANG_OPTIONS.includes(value);
  anchor.appendChild(el(`<span class="combo-field">
    <select>
      ${LANG_OPTIONS.map(n => `<option value="${n}" ${n === value ? 'selected' : ''}>${n}</option>`).join('')}
      <option value="__own"${own ? ' selected' : ''}>Свой…</option>
    </select>
    <span class="combo-own${own ? '' : ' hidden'}"><input type="text" value="${own ? escapeHtml(value) : ''}" placeholder="язык книги"></span>
  </span>`));
  const sel = anchor.querySelector('select');
  const ownBox = anchor.querySelector('.combo-own');
  sel.addEventListener('change', () => ownBox.classList.toggle('hidden', sel.value !== '__own'));
  return () => sel.value === '__own' ? ownBox.querySelector('input').value.trim() : sel.value;
}

function renderBooks() {
  const root = document.getElementById('view-books');
  root.innerHTML = '';
  root.appendChild(el(`<h1><span class="icon" data-icon="library"></span>Разбор книги</h1>`));

  if (pendingBook) { renderStructureEditor(root); hydrateIcons(root); return; }

  root.appendChild(el('<p class="hint">Загрузите книгу (.txt, .pdf, .epub) — приложение разобьёт её на главы, а ИИ проверит понимание тестами и объяснит непонятные места.</p>'));

  const controls = el(`<div class="controls">
    <button id="book-upload" class="btn primary"><span class="icon" data-icon="plus"></span>Загрузить книгу</button>
    <input id="book-file" type="file" accept=".txt,.md,.pdf,.epub" class="hidden">
  </div>`);
  root.appendChild(controls);
  controls.querySelector('#book-upload').addEventListener('click', () => controls.querySelector('#book-file').click());
  controls.querySelector('#book-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    showLoader('Разбираю книгу «' + file.name + '»...');
    try {
      pendingBook = await parseBookFile(file, (p, total) => {
        loaderDetail.textContent = `Страница ${p} из ${total}`;
      });
      if (!pendingBook.chapters.length) throw new Error('Не удалось извлечь текст из файла.');
    } catch (err) {
      if (err.message === '__cancelled__') {
        hideLoader();
        return;
      }
      appLog('book_parse_fail', `${file.name}: ${err.message}`);
      notifyError('Не удалось разобрать книгу: ' + err.message);
    }
    hideLoader();
    renderBooks();
  });

  const list = store_books.list;
  if (!list.length) {
    root.appendChild(el('<div class="empty-state"><span class="icon" data-icon="library"></span><div>Пока нет ни одной книги. Загрузите первую!</div></div>'));
  } else {
    const grid = el('<div class="disc-cards-grid"></div>');
    for (const b of list) {
      const done = b.chapters.filter(c => c.status === 'done').length;
      const pct = b.chapters.length ? Math.round(done / b.chapters.length * 100) : 0;
      const u = bookUnderstanding(b);
      const card = el(`<div class="disc-card">
        <div class="disc-name"><span class="icon" data-icon="book"></span>${escapeHtml(b.title)}</div>
        <div class="disc-meta">${(b.format || '').toUpperCase()} · глав: ${b.chapters.length}${u != null ? ` · понимание: ${u}%` : ''}${b.doneAt ? ' · разобрана ✓' : ''}</div>
        <div class="progressbar"><div style="width:${pct}%"></div></div>
        <div class="disc-meta" style="margin-top:8px;margin-bottom:0">глав закрыто: ${done} из ${b.chapters.length}</div>
      </div>`);
      card.addEventListener('click', () => navigate('book', null, 'plan', b.id));
      grid.appendChild(card);
    }
    root.appendChild(grid);
  }
  hydrateIcons(root);
}

function renderStructureEditor(root) {
  const pb = pendingBook;
  root.appendChild(el(`<h2>Проверка структуры: «${escapeHtml(pb.title)}»</h2>`));
  root.appendChild(el('<p class="hint">Автоматически определены главы. Проверьте: можно переименовать главу, объединить её с предыдущей или удалить. Текст глав при объединении склеивается.</p>'));

  const langRow = el('<div class="controls" style="margin-bottom:14px"><span class="disc-meta" style="margin:0">Язык книги (для переводов и разбора):</span></div>');
  const getLang = langComboField(langRow, pb.lang || 'английский');
  pb.getLang = getLang;
  root.appendChild(langRow);

  const listBox = el('<div class="structure-list"></div>');
  const redraw = () => { root.innerHTML = ''; renderBooks(); };
  pb.chapters.forEach((ch, i) => {
    const row = el(`<div class="structure-row">
      <span class="structure-num">${i + 1}</span>
      <input type="text" class="structure-title" value="${escapeHtml(ch.title)}">
      <span class="structure-meta">${Math.round(ch.text.length / 1000)} тыс. зн.${ch.sections.length ? ' · разделов: ' + ch.sections.length : ''}</span>
      <button class="btn small structure-merge" title="Объединить с предыдущей главой" ${i === 0 ? 'disabled' : ''}>↑ объединить</button>
      <button class="btn small danger structure-del" title="Удалить главу"><span class="icon" data-icon="trash"></span></button>
    </div>`);
    row.querySelector('.structure-title').addEventListener('change', (e) => {
      ch.title = e.target.value.trim() || ch.title;
    });
    row.querySelector('.structure-merge').addEventListener('click', () => {
      const prev = pb.chapters[i - 1];
      prev.text += '\n\n' + ch.text;
      prev.sections = splitIntoSections(prev.title, prev.text);
      pb.chapters.splice(i, 1);
      redraw();
    });
    row.querySelector('.structure-del').addEventListener('click', () => {
      pb.chapters.splice(i, 1);
      redraw();
    });
    listBox.appendChild(row);
  });
  root.appendChild(listBox);

  const actions = el('<div class="controls" style="margin-top:16px"></div>');
  const startBtn = el(`<button class="btn primary"><span class="icon" data-icon="check"></span>Начать разбор (${pb.chapters.length} глав)</button>`);
  startBtn.addEventListener('click', async () => {
    if (!pb.chapters.length) { notifyError('В книге не осталось глав.'); return; }
    const book = {
      id: 'b' + Date.now(),
      title: pb.title,
      format: pb.format,
      createdAt: Date.now(),
      hasPdf: !!pb.pdfData,
      pdfPageCount: pb.pdfPageCount || 0,
      lang: (pb.getLang && pb.getLang()) || pb.lang || '',
      langMode: 'read',
      chapters: pb.chapters.map((c, i) => ({
        id: 'ch' + i,
        title: c.title,
        status: 'unread',
        pageStart: c.pageStart != null ? c.pageStart : null,
        pageEnd: c.pageEnd != null ? c.pageEnd : null,
        quiz: null,
        sections: (c.sections || []).map((s, j) => ({ id: 'ch' + i + 's' + j, title: s.title, quiz: null }))
      })),
      finalExam: null,
      chat: [],
      doneAt: null
    };
    try {
      await bookTextStore.set('book_' + book.id, {
        chapters: pb.chapters.map(c => ({ text: c.text, sections: (c.sections || []).map(s => ({ text: s.text })) }))
      });
      if (pb.pdfData) {
        if (pb.pdfData.byteLength > 0) await bookTextStore.set('pdf_' + book.id, pb.pdfData.slice(0));
        else appLog('pdf_save_skip', 'буфер PDF пуст после разбора — просмотр оригинала будет недоступен');
      }
    } catch (e) {
      appLog('idb_error', 'сохранение текста книги: ' + e.message);
      notifyError('Не удалось сохранить текст книги: ' + e.message);
      return;
    }
    saveBook(book);
    unlockAchievement('first_book');
    pendingBook = null;
    navigate('book', null, 'plan', book.id);
  });
  const cancelBtn = el('<button class="btn">Отмена</button>');
  cancelBtn.addEventListener('click', () => { pendingBook = null; renderBooks(); });
  actions.appendChild(startBtn);
  actions.appendChild(cancelBtn);
  root.appendChild(actions);
}

/* ---------- UI: книга (главы, итоговый тест) ---------- */
function renderBook() {
  const root = document.getElementById('view-book');
  root.innerHTML = '';
  const book = getBook(current.bookId);
  if (!book) { navigate('books'); return; }
  if (current.chapterId) { renderChapter(root, book); hydrateIcons(root); return; }

  const back = el('<button class="btn small"><span class="icon" data-icon="chevron" style="transform:rotate(180deg)"></span>К списку книг</button>');
  back.addEventListener('click', () => navigate('books'));
  root.appendChild(back);

  root.appendChild(el(`<h1><span class="icon" data-icon="book"></span>${escapeHtml(book.title)}</h1>`));

  const done = book.chapters.filter(c => c.status === 'done').length;
  const pct = book.chapters.length ? Math.round(done / book.chapters.length * 100) : 0;
  const u = bookUnderstanding(book);
  root.appendChild(el(`<div class="plan-header">
    <div class="plan-meta">${(book.format || '').toUpperCase()} · добавлена ${fmtDate(book.createdAt)} · закрыто глав: ${done} из ${book.chapters.length}${u != null ? ` · оценка понимания: <strong>${u}%</strong>` : ''}${book.doneAt ? ` · разобрана ${fmtDate(book.doneAt)}` : ''}</div>
    <div class="progressbar"><div style="width:${pct}%"></div></div>
  </div>`));

  // Языковой инструктор: язык можно включить/сменить в любой момент,
  // без него вкладка инструктора недоступна
  {
    const langRow = el(`<div class="controls lang-mode-row" style="align-items:center">
      <span class="disc-meta" style="margin:0">Язык книги (для переводов и разбора):</span>
    </div>`);
    const getLang = langComboField(langRow, book.lang || 'английский');
    const applyBtn = el(`<button class="btn small${book.lang ? '' : ' primary'}">${book.lang ? 'Сменить язык' : 'Включить языковой инструктор'}</button>`);
    langRow.appendChild(applyBtn);
    applyBtn.addEventListener('click', () => {
      const lang = getLang();
      if (!lang) { notifyError('Укажите язык книги.'); return; }
      book.lang = lang;
      saveBook(book);
      renderBook();
    });
    root.appendChild(langRow);
    if (book.lang) {
      const modeRow = el(`<div class="controls lang-mode-row">
        <span class="disc-meta" style="margin:0">Режим:</span>
        <button class="btn small mode-read${book.langMode !== 'study' ? ' primary' : ''}">Читаю</button>
        <button class="btn small mode-study${book.langMode === 'study' ? ' primary' : ''}">Учусь</button>
      </div>`);
      modeRow.querySelector('.mode-read').addEventListener('click', () => { book.langMode = 'read'; saveBook(book); renderBook(); });
      modeRow.querySelector('.mode-study').addEventListener('click', () => { book.langMode = 'study'; saveBook(book); renderBook(); });
      root.appendChild(modeRow);
      root.appendChild(el(`<p class="hint">${book.langMode === 'study'
        ? 'Режим «Учусь»: перевод фрагментов сопровождается разбором оборотов, можно разбирать слова и отправлять их в словарь.'
        : 'Режим «Читаю»: минимум вмешательства — выделите фрагмент и нажмите «Объяснить» или «Перевести». Полный разбор доступен в режиме «Учусь».'}</p>`));
    } else {
      root.appendChild(el('<p class="hint">Языковой инструктор выключен. Укажите язык книги выше — откроются перевод фрагментов, разбор слов и словарь.</p>'));
    }
  }

  const tabs = el(`<div class="tabs">
    <button class="tab-btn${current.tab !== 'lang' ? ' active' : ''}" data-tab="plan">Главы и тесты</button>
    <button class="tab-btn${current.tab === 'lang' ? ' active' : ''}" data-tab="lang" ${book.lang ? '' : 'disabled title="Укажите язык книги при загрузке, чтобы открыть языковой инструктор"'}>Языковой инструктор</button>
  </div>`);
  tabs.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => {
    if (b.disabled) return;
    navigate('book', null, b.dataset.tab, book.id);
  }));
  root.appendChild(tabs);

  if (current.tab === 'lang' && book.lang) { renderLangTab(root, book); hydrateIcons(root); return; }

  const chBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="journal"></span>Главы</div></div>');
  book.chapters.forEach((ch, i) => {
    const best = ch.quiz && ch.quiz.best != null ? ` · тест: ${ch.quiz.best}%` : '';
    const row = el(`<div class="chapter-row${ch.status === 'done' ? ' done' : ''}">
      <span class="chapter-num">${ch.status === 'done' ? '✓' : i + 1}</span>
      <div class="chapter-info">
        <div class="chapter-title">${escapeHtml(ch.title)}</div>
        <div class="disc-meta" style="margin:0">${ch.sections.length ? 'разделов: ' + ch.sections.length + ' · ' : ''}${ch.status === 'done' ? 'закрыта' : 'не закрыта'}${best}</div>
      </div>
      <button class="btn small primary chapter-open">Читать</button>
    </div>`);
    row.querySelector('.chapter-open').addEventListener('click', () => navigate('book', null, 'plan', book.id, ch.id));
    chBlock.appendChild(row);
  });
  root.appendChild(chBlock);

  // Итоговый тест по всей книге
  const examBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="award"></span>Итоговый тест по книге</div></div>');
  const allDone = book.chapters.every(c => c.status === 'done');
  if (!allDone) {
    const left = book.chapters.filter(c => c.status !== 'done').length;
    examBlock.appendChild(el(`<div class="exam-locked"><span class="icon" data-icon="lock"></span><div>Откроется, когда будут закрыты все главы.<br>Осталось: <strong>${left}</strong></div></div>`));
  } else {
    if (book.finalExam && book.finalExam.best != null) {
      examBlock.appendChild(el(`<p class="hint">Лучший результат: <strong>${book.finalExam.best}%</strong> (попыток: ${book.finalExam.attempts})${book.finalExam.passed ? ' — тест сдан ✓' : ` — нужно ${BOOK_PASS_RATIO}%`}</p>`));
    } else {
      examBlock.appendChild(el(`<p class="hint">Тест по всей книге целиком. Для сдачи нужно ${BOOK_PASS_RATIO}% правильных ответов.</p>`));
    }
    const area = el('<div></div>');
    const startBtn = el(`<button class="btn primary"><span class="icon" data-icon="award"></span>${book.finalExam && book.finalExam.best != null ? 'Пересдать итоговый тест' : 'Начать итоговый тест'}</button>`);
    startBtn.addEventListener('click', async () => {
      startBtn.remove();
      showLoader('Составляю итоговый тест по книге...');
      try {
        book.finalExam = book.finalExam || { questions: null, best: null, attempts: 0, passed: false };
        if (!book.finalExam.questions) {
          const texts = await bookTextStore.get('book_' + book.id);
          const perChapter = Math.max(600, Math.floor(14000 / book.chapters.length));
          const digest = book.chapters.map((c, i) =>
            `Глава «${c.title}»:\n${truncateText(textForAI(texts && texts.chapters[i] ? texts.chapters[i].text : ''), perChapter)}`
          ).join('\n\n');
          book.finalExam.questions = await genBookQuiz(book, 'итоговый тест по всей книге', digest, BOOK_EXAM_QUESTIONS);
          saveBook(book);
        }
        hideLoader();
        renderQuiz(area, book.finalExam.questions, (correct, total) => {
          const p = Math.round(correct / total * 100);
          book.finalExam.attempts++;
          book.finalExam.best = Math.max(book.finalExam.best || 0, p);
          if (p >= BOOK_PASS_RATIO) book.finalExam.passed = true;
          saveBook(book);
          checkBookDone(book);
          setTimeout(() => { if (current.type === 'book') renderBook(); }, 1500);
        });
      } catch (e) { hideLoader(); showError(area, e); }
    });
    examBlock.appendChild(startBtn);
    examBlock.appendChild(area);
  }
  root.appendChild(examBlock);

  const dangerRow = el('<div class="controls" style="margin-top:20px"></div>');
  const delBtn = el('<button class="btn danger small"><span class="icon" data-icon="trash"></span>Удалить книгу</button>');
  delBtn.addEventListener('click', () => {
    showConfirmModal('Удалить книгу?', `«${book.title}» будет удалена вместе с текстом и прогрессом безвозвратно.`, () => {
      deleteBook(book.id);
      navigate('books');
    });
  });
  dangerRow.appendChild(delBtn);
  root.appendChild(dangerRow);
  hydrateIcons(root);
}

/* ---------- Вкладка «Языковой инструктор» ---------- */
const LANG_TYPE_LABELS = { word: 'слово', phrase: 'оборот', idiom: 'идиома', collocation: 'коллокация' };
const LANG_CONF_LABELS = { verified: 'проверено по словарю', generated: 'сгенерировано', check: 'требует проверки' };

function langEntriesForBook(bookId) {
  return getLangDict().filter(e => (e.sources || []).some(s => s.bookId === bookId));
}

function renderLangTab(root, book) {
  const entries = langEntriesForBook(book.id);
  root.appendChild(el(`<h2><span class="icon" data-icon="graduation"></span>Языковой инструктор: ${escapeHtml(book.lang)}</h2>`));
  root.appendChild(el(`<p class="hint">Выделяйте фрагменты прямо в тексте главы — в режиме «Учусь» доступны перевод с разбором оборотов, анализ слов и добавление в словарь. Всего в словаре: <strong>${getLangDict().length}</strong>, из этой книги: <strong>${entries.length}</strong>.</p>`));

  // --- Извлечение слов из главы (предлагает ИИ, пользователь отмечает нужные) ---
  const extractBlock = el(`<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="sparkles"></span>Подобрать слова из главы</div></div>`);
  const chSel = el(`<select class="lang-ch-select">${book.chapters.map((c, i) => `<option value="${i}">${escapeHtml(truncateText(c.title, 60))}</option>`).join('')}</select>`);
  const extractBtn = el('<button class="btn small primary">Подобрать слова и обороты</button>');
  const extractWs = el('<div class="lang-extract-ws"></div>');
  const extractRow = el('<div class="controls"></div>');
  extractRow.appendChild(chSel);
  extractRow.appendChild(extractBtn);
  extractBlock.appendChild(extractRow);
  extractBlock.appendChild(extractWs);
  root.appendChild(extractBlock);

  extractBtn.addEventListener('click', async () => {
    const idx = +chSel.value;
    const ch = book.chapters[idx];
    extractWs.innerHTML = '';
    extractWs.appendChild(el('<p class="hint">Подбираю полезные слова, идиомы и коллокации...</p>'));
    extractBtn.disabled = true;
    try {
      const texts = await bookTextStore.get('book_' + book.id);
      const chText = texts && texts.chapters[idx] ? texts.chapters[idx].text : '';
      if (!chText) throw new Error('Текст главы не найден.');
      const data = await genJSON(
        `Ты — преподаватель ${book.lang} языка. Извлеки из фрагмента самые полезные для изучения единицы: частотные слова, идиомы, коллокации, устойчивые обороты. Имена собственные, артикли и редкие слова, встречающиеся один раз в сцене, НЕ включай или помечай "check". Отвечай ТОЛЬКО валидным JSON: {"entries":[{"term":"слово или оборот","translation":"перевод на русский","type":"word|phrase|idiom|collocation","note":"краткий комментарий: регистр, нюанс, типичная ошибка","confidence":"verified|generated|check"}]}. verified — только если уверен по словарю; иначе generated или check. Не воспроизводи длинные фрагменты текста. Пиши на русском.`,
        `Глава «${ch.title}» книги «${book.title}»:\n${truncateText(textForAI(chText), 10000)}`,
        'language'
      );
      const found = validateLangEntries(data).filter(e => !getLangDict().some(x => x.term.toLowerCase() === e.term.toLowerCase()));
      extractWs.innerHTML = '';
      if (!found.length) {
        extractWs.appendChild(el('<p class="hint">Новых полезных единиц не нашлось — возможно, они уже в словаре.</p>'));
        return;
      }
      extractWs.appendChild(el(`<p class="hint">Отметьте, что добавить в словарь (найдено: ${found.length}):</p>`));
      const list = el('<div class="lang-extract-list"></div>');
      found.forEach((e, i) => {
        const row = el(`<label class="lang-extract-row">
          <input type="checkbox" checked data-i="${i}">
          <span class="lang-term">${escapeHtml(e.term)}</span>
          <span class="lang-translation">${escapeHtml(e.translation)}</span>
          <span class="conf-badge ${e.confidence}">${LANG_CONF_LABELS[e.confidence]}</span>
        </label>`);
        list.appendChild(row);
      });
      extractWs.appendChild(list);
      const addBtn = el('<button class="btn small primary">Добавить отмеченные в словарь</button>');
      addBtn.addEventListener('click', () => {
        let added = 0;
        list.querySelectorAll('input[type=checkbox]:checked').forEach(cb => {
          const e = found[+cb.dataset.i];
          if (addLangEntry({ ...e, bookId: book.id, bookTitle: book.title, chapterId: ch.id, chapterTitle: ch.title })) added++;
        });
        showConfirmModal('Готово', `Добавлено в словарь: ${added}.`, () => { if (current.type === 'book') renderBook(); });
      });
      extractWs.appendChild(addBtn);
    } catch (e) {
      extractWs.innerHTML = '';
      showError(extractWs, e);
    }
    extractBtn.disabled = false;
  });

  // --- Словарь по книге ---
  const dictBlock = el(`<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="journal"></span>Словарь по книге (${entries.length})</div></div>`);
  if (!entries.length) {
    dictBlock.appendChild(el('<p class="hint">Пока пусто: выделяйте слова в тексте главы («Разобрать» → «В словарь») или подберите их кнопкой выше.</p>'));
  } else {
    const list = el('<div class="lang-dict-list"></div>');
    entries.sort((a, b) => a.term.localeCompare(b.term)).forEach(e => {
      const src = (e.sources || []).map(s => s.chapterTitle || s.bookTitle).filter(Boolean).join('; ');
      const row = el(`<div class="lang-dict-row">
        <div class="lang-dict-head">
          <span class="lang-term">${escapeHtml(e.term)}</span>
          <span class="conf-badge type">${LANG_TYPE_LABELS[e.type] || e.type}</span>
          <span class="conf-badge ${e.confidence}">${LANG_CONF_LABELS[e.confidence]}</span>
          <button class="btn small danger lang-del" title="Удалить из словаря"><span class="icon" data-icon="trash"></span></button>
        </div>
        <div class="lang-translation">${escapeHtml(e.translation)}</div>
        ${e.note ? `<div class="disc-meta" style="margin:4px 0 0">${escapeHtml(e.note)}</div>` : ''}
        ${e.quote ? `<div class="lang-quote">«${escapeHtml(truncateText(e.quote, 180))}»</div>` : ''}
        ${src ? `<div class="disc-meta" style="margin:2px 0 0">${escapeHtml(src)}</div>` : ''}
      </div>`);
      row.querySelector('.lang-del').addEventListener('click', () => {
        showConfirmModal('Удалить запись?', `«${e.term}» будет удалено из словаря.`, () => {
          removeLangEntry(e.id);
          renderBook();
        });
      });
      list.appendChild(row);
    });
    dictBlock.appendChild(list);
  }
  root.appendChild(dictBlock);

  // --- Добавить вручную ---
  const manualBlock = el(`<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="plus"></span>Добавить вручную</div></div>`);
  const mTerm = el('<input type="text" class="lang-manual-term" placeholder="Слово или оборот">');
  const mTrans = el('<input type="text" class="lang-manual-trans" placeholder="Перевод">');
  const mType = el(`<select class="lang-manual-type">${LANG_TYPES.map(t => `<option value="${t}">${LANG_TYPE_LABELS[t]}</option>`).join('')}</select>`);
  const mBtn = el('<button class="btn small primary">Добавить</button>');
  const mRow = el('<div class="controls lang-manual-row"></div>');
  mRow.appendChild(mTerm); mRow.appendChild(mTrans); mRow.appendChild(mType); mRow.appendChild(mBtn);
  manualBlock.appendChild(mRow);
  mBtn.addEventListener('click', () => {
    const e = addLangEntry({
      term: mTerm.value, translation: mTrans.value, type: mType.value, confidence: 'check',
      bookId: book.id, bookTitle: book.title
    });
    if (!e) { notifyError('Введите слово или оборот.'); return; }
    mTerm.value = ''; mTrans.value = '';
    renderBook();
  });
  root.appendChild(manualBlock);

  // --- Повторение и экспорт ---
  const revBlock = el(`<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="layers"></span>Повторение карточек</div></div>`);
  const scopeSel = el(`<select class="lang-scope">
    <option value="book">по этой книге (${entries.length})</option>
    <option value="all">весь словарь (${getLangDict().length})</option>
  </select>`);
  const scopeEntries = () => scopeSel.value === 'all' ? getLangDict() : langEntriesForBook(book.id);
  const startBtn = el('<button class="btn small primary">Начать повторение</button>');
  const ctl = el('<div class="controls"></div>');
  ctl.appendChild(scopeSel);
  ctl.appendChild(startBtn);
  revBlock.appendChild(ctl);
  const revWs = el('<div class="lang-review-ws"></div>');
  revBlock.appendChild(revWs);
  startBtn.addEventListener('click', () => {
    const es = scopeEntries();
    revWs.innerHTML = '';
    if (!es.length) { revWs.appendChild(el('<p class="hint">Нет карточек для повторения — сначала добавьте слова в словарь.</p>')); return; }
    revWs.appendChild(el(`<p class="hint">Переверните каждую карточку, чтобы проверить себя: ${es.length} шт.</p>`));
    renderFlashcards(revWs, es.map(langEntryToCard), () => bumpCounter('langReviewed'));
  });
  const ankiBtn = el('<button class="btn small">Отправить в Anki</button>');
  const ankiNote = el('<span class="ok-note"></span>');
  ankiBtn.addEventListener('click', async () => {
    const es = scopeEntries();
    ankiBtn.disabled = true;
    ankiNote.textContent = 'Отправка...';
    ankiNote.style.color = 'var(--muted)';
    try {
      const result = await sendLangToAnki(es, 'Языковой инструктор');
      const added = result.filter(x => x !== null).length;
      const dupes = result.length - added;
      ankiNote.textContent = `Добавлено в колоду «Языковой инструктор»: ${added}` + (dupes ? ` (дубликатов пропущено: ${dupes})` : '');
      ankiNote.style.color = 'var(--good)';
    } catch (e) {
      ankiNote.textContent = e.message;
      ankiNote.style.color = 'var(--bad)';
      appLog('anki_error', e.message);
    }
    ankiBtn.disabled = false;
  });
  const tsvBtn = el('<button class="btn small">Экспорт для Anki (.txt)</button>');
  tsvBtn.addEventListener('click', () => {
    exportLangCardsForAnki(scopeEntries(), `anki-lang-${ankiTag(book.title)}.txt`);
  });
  const ankiRow = el('<div class="controls" style="margin-top:10px"></div>');
  ankiRow.appendChild(ankiBtn);
  ankiRow.appendChild(tsvBtn);
  ankiRow.appendChild(ankiNote);
  revBlock.appendChild(ankiRow);
  root.appendChild(revBlock);
}

/* ---------- UI: глава (чтение, пояснения, тесты, чат) ---------- */
const readerPrefs = {
  get font() { return Math.min(24, Math.max(13, +localStorage.getItem('reader_font') || 17)); },
  set font(v) { localStorage.setItem('reader_font', String(v)); },
  get width() { return Math.min(110, Math.max(50, +localStorage.getItem('reader_width') || 72)); },
  set width(v) { localStorage.setItem('reader_width', String(v)); }
};

/* Просмотр оригинальных страниц PDF через pdf.js:
   страница рендерится на canvas, поверх — прозрачный выделяемый текстовый слой,
   чтобы работало «выделил → Объяснить». */
async function renderPdfPages(container, book, ch) {
  const buf = await bookTextStore.get('pdf_' + book.id);
  if (!buf) throw new Error('Файл PDF не найден в хранилище. Удалите книгу и загрузите её заново.');
  const data = buf.slice ? buf.slice(0) : buf; // pdf.js отсоединяет переданный буфер — передаём копию
  if (typeof pdfjsLib === 'undefined') throw new Error('Библиотека pdf.js не загружена.');
  pdfjsLib.GlobalWorkerOptions.workerSrc = '../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.js';
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  let from = ch.pageStart != null ? ch.pageStart : 0;
  let to = ch.pageEnd != null ? ch.pageEnd : pdf.numPages - 1;
  from = Math.max(0, Math.min(from, pdf.numPages - 1));
  to = Math.max(from, Math.min(to, pdf.numPages - 1));
  if (to - from > 60) to = from + 60; // не рендерим полкниги сразу
  container.innerHTML = '';
  for (let p = from; p <= to; p++) {
    const page = await pdf.getPage(p + 1);
    const scale = 1.5;
    const viewport = page.getViewport({ scale });
    const wrap = el('<div class="pdf-page"></div>');
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.className = 'pdf-canvas';
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    wrap.appendChild(canvas);
    // текстовый слой: реальный, но прозрачный текст — выделение работает
    const tc = await page.getTextContent();
    const layer = el('<div class="pdf-text-layer"></div>');
    layer.style.width = viewport.width + 'px';
    layer.style.height = viewport.height + 'px';
    for (const it of tc.items) {
      const tx = it.transform;
      const [vx, vy] = viewport.convertToViewportPoint(tx[4], tx[5]);
      const fontSize = Math.hypot(tx[2], tx[3]) || 10;
      const span = document.createElement('span');
      span.textContent = it.str;
      span.style.left = vx + 'px';
      span.style.top = vy + 'px';
      span.style.fontSize = (fontSize * scale * 1.05) + 'px';
      if (Math.abs(tx[1]) > 0.001) span.style.transform = `rotate(${Math.atan2(tx[1], tx[0])}rad)`;
      layer.appendChild(span);
    }
    wrap.appendChild(layer);
    wrap.appendChild(el(`<div class="pdf-pagenum">стр. ${p + 1} / ${pdf.numPages}</div>`));
    container.appendChild(wrap);
  }
}

function renderChapterText(container, text) {
  const prose = el('<div class="markdown book-prose"></div>');
  prose.innerHTML = md(text);
  prose.style.fontSize = readerPrefs.font + 'px';
  prose.style.maxWidth = readerPrefs.width + 'ch';
  container.appendChild(prose);
  return prose;
}

function renderReaderControls(bar, prose) {
  const apply = () => {
    prose.style.fontSize = readerPrefs.font + 'px';
    prose.style.maxWidth = readerPrefs.width + 'ch';
  };
  const mk = (label, title, fn) => {
    const b = el(`<button class="btn small" title="${title}">${label}</button>`);
    b.addEventListener('click', () => { fn(); apply(); });
    return b;
  };
  bar.appendChild(mk('A−', 'Меньше шрифт', () => { readerPrefs.font = readerPrefs.font - 1; }));
  bar.appendChild(mk('A+', 'Больше шрифт', () => { readerPrefs.font = readerPrefs.font + 1; }));
  bar.appendChild(mk('⇥⇤', 'Уже колонка', () => { readerPrefs.width = readerPrefs.width - 6; }));
  bar.appendChild(mk('⇤⇥', 'Шире колонка', () => { readerPrefs.width = readerPrefs.width + 6; }));
}

/* Панель «выделил → действие». Без langCtx — одна кнопка «Объяснить» (старое поведение).
   С langCtx = {book, chapter} — добавляются «Перевести» и «Разобрать слово»;
   в режиме «Учусь» перевод сопровождается разбором оборотов и заметкой о контексте,
   а внизу панели есть форма добавления слова в словарь. */
function attachExplainSelection(container, getSystemPrompt, langCtx = null) {
  const study = langCtx && langCtx.book.langMode === 'study';
  const bar = el('<div class="explain-btn hidden"></div>');
  bar.innerHTML = `
    <button class="btn small primary act-explain"><span class="icon" data-icon="chat"></span>Объяснить</button>
    ${langCtx ? '<button class="btn small act-translate">Перевести</button>' : ''}
    ${langCtx && study ? '<button class="btn small act-analyze">Разобрать слово</button>' : ''}`;
  container.appendChild(bar);
  hydrateIcons(bar);
  const btnExplain = bar.querySelector('.act-explain');
  const btnTranslate = bar.querySelector('.act-translate');
  const btnAnalyze = bar.querySelector('.act-analyze');
  let panel = null;
  let lastQuote = '';
  container.addEventListener('mouseup', () => {
    setTimeout(() => {
      const sel = window.getSelection();
      const text = sel ? String(sel).trim() : '';
      if (text.length > 15 && sel.rangeCount && container.contains(sel.anchorNode)) {
        const range = sel.getRangeAt(0).getBoundingClientRect();
        const cRect = container.getBoundingClientRect();
        bar.style.top = (range.bottom - cRect.top + container.scrollTop + 6) + 'px';
        bar.style.left = Math.max(0, range.left - cRect.left) + 'px';
        lastQuote = text.slice(0, 2000);
        bar.classList.remove('hidden');
      } else {
        bar.classList.add('hidden');
      }
    }, 0);
  });

  const confidenceNote = 'Если утверждаешь нюанс значения, этимологию, регистр или частотность — начни такое предложение токеном ⟦verified⟧ (проверено по словарю), ⟦generated⟧ (типично, но не проверено) или ⟦check⟧ (спорно, требует проверки). Пиши на русском, в markdown.';

  const openPanel = (title) => {
    if (panel) panel.remove();
    panel = el(`<div class="explain-panel">
      <div class="explain-quote">${escapeHtml(truncateText(lastQuote, 300))}</div>
      <div class="explain-answer markdown">${escapeHtml(title)}...</div>
      ${langCtx ? `<div class="explain-dict-row hidden">
        <input type="text" class="dict-term" placeholder="Слово или оборот">
        <select class="dict-type">${LANG_TYPES.map(t => `<option value="${t}">${LANG_TYPE_LABELS[t]}</option>`).join('')}</select>
        <button class="btn small primary dict-add">В словарь</button>
        <span class="ok-note dict-note"></span>
      </div>` : ''}
    </div>`);
    container.appendChild(panel);
    // панель добавляется в конец (потенциально длинного) контейнера —
    // без прокрутки она окажется за пределами видимой области и клик выглядит «мёртвым»
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    if (langCtx) {
      const row = panel.querySelector('.explain-dict-row');
      row.classList.remove('hidden');
      const termInput = row.querySelector('.dict-term');
      const typeSel = row.querySelector('.dict-type');
      const note = row.querySelector('.dict-note');
      row.querySelector('.dict-add').addEventListener('click', () => {
        const term = termInput.value.trim() || lastQuote.split(/\s+/).slice(0, 3).join(' ');
        const e = addLangEntry({
          term,
          translation: study ? lastQuote : '',
          type: typeSel.value, confidence: 'check',
          quote: lastQuote,
          bookId: langCtx.book.id, bookTitle: langCtx.book.title,
          chapterId: langCtx.chapter.id, chapterTitle: langCtx.chapter.title
        });
        if (e) {
          note.textContent = `«${e.term}» в словаре ✓`;
          note.style.color = 'var(--good)';
        }
      });
    }
    return panel.querySelector('.explain-answer');
  };

  const run = async (buildPrompts, prefillTerm) => {
    const quote = lastQuote;
    bar.classList.add('hidden');
    if (!quote) return;
    const ans = openPanel('Работаю');
    try {
      const reply = await callAI(buildPrompts(quote), {
        role: langCtx ? 'language' : 'chat',
        onChunk: p => { ans.innerHTML = renderConfidenceBadges(md(p)); }
      });
      ans.innerHTML = renderConfidenceBadges(md(reply));
      if (langCtx && prefillTerm) {
        const ti = panel.querySelector('.dict-term');
        if (ti && !ti.value) ti.value = prefillTerm(quote);
      }
    } catch (e) {
      ans.textContent = 'Ошибка: ' + e.message;
    }
  };

  btnExplain.addEventListener('click', () => run((quote) => [
    { role: 'system', content: getSystemPrompt() + ' Ученик выделил фрагмент книги и просит объяснить его простыми словами: разжуй, приведи примеры, свяжи с контекстом главы. Пиши на русском, в markdown.' },
    { role: 'user', content: 'Фрагмент из книги:\n' + quote }
  ]));

  if (btnTranslate) btnTranslate.addEventListener('click', () => run((quote) => [
    {
      role: 'system',
      content: `Ты — переводчик с ${langCtx.book.lang} языка на русский. Переведи фрагмент художественной книги «${langCtx.book.title}», сохрани тон и атмосферу сцены. ` +
        (study
          ? 'Затем отдельным разделом разбери речевые обороты (почему переведено именно так, какие обороты работают, регистр, культурные отсылки) и добавь короткую заметку о контексте сцены. Не воспроизводи большие куски оригинала — только нужное для разбора. '
          : 'Перевод и только перевод — без разбора, кратко. ') +
        confidenceNote
    },
    { role: 'user', content: 'Фрагмент:\n' + quote }
  ], q => q.split(/\s+/).slice(0, 5).join(' ')));

  if (btnAnalyze) btnAnalyze.addEventListener('click', () => run((quote) => [
    {
      role: 'system',
      content: `Ты — преподаватель ${langCtx.book.lang} языка. Ученик выделил слово или оборот — дай подробный разбор по шаблону: 1) значения; 2) коллокации и устойчивые сочетания; 3) регистр (разговорное/нейтральное/книжное); 4) частотность; 5) типичные ошибки русскоязычных с этим словом; 6) 2-3 примера употребления. ${confidenceNote}`
    },
    { role: 'user', content: 'Разбери: ' + quote }
  ], q => q.length <= 60 ? q : q.split(/\s+/)[0]));
}

function renderQuizHolder(ws, book, holder, scopeTitle, getText, onResult) {
  // тест не генерируем автоматически — только по нажатию кнопки (после прочтения)
  ws.innerHTML = '';
  const body = el('<div class="quiz-body"></div>');
  const startBtn = el(`<button class="btn small primary">${holder.questions && holder.questions.length ? 'Пройти тест' : 'Сгенерировать тест'}</button>`);
  ws.appendChild(startBtn);
  ws.appendChild(body);

  const startQuiz = () => {
    renderQuiz(body, holder.questions, (correct, total) => {
      const p = Math.round(correct / total * 100);
      holder.attempts = (holder.attempts || 0) + 1;
      holder.best = Math.max(holder.best || 0, p);
      saveBook(book);
      if (onResult) onResult(p);
    });
    const regenBtn = el('<button class="btn small" style="margin-top:10px">Новые вопросы</button>');
    regenBtn.addEventListener('click', () => {
      showConfirmModal('Новые вопросы?', 'Текущий тест будет заменён новой генерацией (лучший результат сохранится).', async () => {
        holder.questions = null;
        saveBook(book);
        body.innerHTML = '';
        startBtn.textContent = 'Сгенерировать тест';
        ws.prepend(startBtn);
        regenBtn.remove();
      });
    });
    body.appendChild(regenBtn);
  };

  startBtn.addEventListener('click', async () => {
    startBtn.remove();
    if (holder.questions && holder.questions.length) { startQuiz(); return; }
    showLoader('Генерирую тест...');
    try {
      holder.questions = await genBookQuiz(book, scopeTitle, await getText(), BOOK_QUIZ_QUESTIONS);
      saveBook(book);
      hideLoader();
      startQuiz();
    } catch (e) { hideLoader(); showError(body, e); ws.prepend(startBtn); }
  });
}

async function renderChapter(root, book) {
  const ch = book.chapters.find(c => c.id === current.chapterId);
  if (!ch) { navigate('book', null, 'plan', book.id); return; }
  let texts = null;
  try { texts = await bookTextStore.get('book_' + book.id); } catch (e) { appLog('idb_error', e.message); }
  const idx = book.chapters.indexOf(ch);
  const chText = texts && texts.chapters[idx] ? texts.chapters[idx].text : '';
  const getSys = () => `Ты — дружелюбный AI-тьютор, помогающий разобрать книгу «${book.title}». Сейчас ученик читает главу «${ch.title}». Отвечай по содержанию книги, понятно и по делу, на русском. Контекст главы:\n${truncateText(textForAI(chText), 3000)}`;

  const back = el('<button class="btn small"><span class="icon" data-icon="chevron" style="transform:rotate(180deg)"></span>К книге</button>');
  back.addEventListener('click', () => navigate('book', null, 'plan', book.id));
  root.appendChild(back);

  root.appendChild(el(`<h1>${escapeHtml(ch.title)}</h1>`));
  root.appendChild(el(`<p class="hint">${escapeHtml(book.title)} · чтобы закрыть главу, пройдите тест на ${BOOK_PASS_RATIO}%+. Выделите непонятный фрагмент текста и нажмите «Объяснить»${book.lang ? ' или «Перевести»' + (book.langMode === 'study' ? ', а одно слово можно «Разобрать» и отправить в словарь' : '') : ''} — или спросите в чате внизу.</p>`));

  // Разделы главы
  if (ch.sections.length) {
    const secBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="layers"></span>Разделы главы</div></div>');
    ch.sections.forEach((s, si) => {
      const best = s.quiz && s.quiz.best != null ? ` · лучший результат: ${s.quiz.best}%` : '';
      const row = el(`<div class="chapter-row">
        <div class="chapter-info">
          <div class="chapter-title">${escapeHtml(s.title)}</div>
          <div class="disc-meta" style="margin:0">${best || 'тест ещё не пройден'}</div>
        </div>
        <button class="btn small section-quiz-btn">Тест по разделу</button>
      </div>`);
      const ws = el('<div class="quiz-workspace hidden"></div>');
      const quizBtn = row.querySelector('.section-quiz-btn');
      quizBtn.addEventListener('click', () => {
        // повторный клик сворачивает блок теста
        if (!ws.classList.contains('hidden')) {
          ws.classList.add('hidden');
          quizBtn.textContent = 'Тест по разделу';
          return;
        }
        quizBtn.textContent = 'Свернуть тест';
        ws.classList.remove('hidden');
        if (!ws.dataset.built) {
          ws.dataset.built = '1';
          renderQuizHolder(ws, book, s, `раздел «${s.title}» главы «${ch.title}»`, async () => {
            const fresh = await bookTextStore.get('book_' + book.id);
            return fresh && fresh.chapters[idx] && fresh.chapters[idx].sections[si] ? fresh.chapters[idx].sections[si].text : chText;
          }, () => {
            setTimeout(() => { if (current.type === 'book') renderBook(); }, 1500);
          });
        }
      });
      secBlock.appendChild(row);
      secBlock.appendChild(ws);
    });
    root.appendChild(secBlock);
  }

  // Текст главы (или оригинальные страницы PDF)
  const readBlock = el('<div class="dash-block chapter-text-block"><div class="dash-block-title"><span class="icon" data-icon="book"></span>Текст главы</div></div>');
  const readArea = el('<div class="chapter-text"></div>');
  let prose = null;
  let pdfArea = null;
  if (book.hasPdf) {
    // переключатель: извлечённый текст / оригинал страниц
    const toggle = el(`<div class="controls" style="margin-bottom:10px">
      <button class="btn small mode-text primary">Текст</button>
      <button class="btn small mode-pdf">Оригинал страниц</button>
    </div>`);
    readBlock.appendChild(toggle);
    const bText = toggle.querySelector('.mode-text');
    const bPdf = toggle.querySelector('.mode-pdf');
    pdfArea = el('<div class="pdf-pages hidden"></div>');
    let pdfLoaded = false;
    const showText = () => {
      bText.classList.add('primary'); bPdf.classList.remove('primary');
      if (prose) prose.classList.remove('hidden');
      pdfArea.classList.add('hidden');
    };
    const showPdf = async () => {
      bPdf.classList.add('primary'); bText.classList.remove('primary');
      if (prose) prose.classList.add('hidden');
      pdfArea.classList.remove('hidden');
      if (pdfLoaded) return;
      pdfArea.appendChild(el('<p class="hint">Загружаю страницы...</p>'));
      try {
        await renderPdfPages(pdfArea, book, ch);
        pdfLoaded = true;
      } catch (e) {
        pdfArea.innerHTML = '';
        showError(pdfArea, e);
      }
    };
    bText.addEventListener('click', showText);
    bPdf.addEventListener('click', showPdf);
  }
  if (chText) prose = renderChapterText(readArea, chText);
  else readArea.appendChild(el('<p class="hint">Текст главы не найден (возможно, книга была импортирована без текста).</p>'));
  readBlock.appendChild(readArea);
  if (pdfArea) readBlock.appendChild(pdfArea);
  if (prose) {
    const bar = el('<div class="reader-controls"></div>');
    renderReaderControls(bar, prose);
    readBlock.appendChild(bar);
  }
  if (pdfArea) {
    // «Объяснить» должно работать и в оригинале страниц
    attachExplainSelection(pdfArea, getSys, book.lang ? { book, chapter: ch } : null);
  }
  attachExplainSelection(readArea, getSys, book.lang ? { book, chapter: ch } : null);
  root.appendChild(readBlock);

  // Тест по главе
  const quizBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="check"></span>Тест по главе</div></div>');
  if (ch.quiz && ch.quiz.best != null) {
    quizBlock.appendChild(el(`<p class="hint">Лучший результат: <strong>${ch.quiz.best}%</strong> (попыток: ${ch.quiz.attempts || 0})${ch.status === 'done' ? ' — глава закрыта ✓' : ` — для закрытия нужно ${BOOK_PASS_RATIO}%`}</p>`));
  }
  const quizWs = el('<div class="quiz-workspace"></div>');
  ch.quiz = ch.quiz || { questions: null, best: null, attempts: 0 };
  renderQuizHolder(quizWs, book, ch.quiz, `глава «${ch.title}»`, async () => chText, (p) => {
    if (p >= BOOK_PASS_RATIO && ch.status !== 'done') {
      ch.status = 'done';
      saveBook(book);
      checkBookDone(book);
    }
    setTimeout(() => { if (current.type === 'book') renderBook(); }, 1500);
  });
  quizBlock.appendChild(quizWs);
  root.appendChild(quizBlock);

  // Чат по книге
  const chatBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="chat"></span>Спросить о книге</div></div>');
  const box = el('<div class="chat-messages"></div>');
  const addMsg = (text, who) => {
    const m = el(`<div class="msg ${who}${who === 'ai' ? ' markdown' : ''}"></div>`);
    if (who === 'ai') m.innerHTML = md(text);
    else m.textContent = text;
    box.appendChild(m);
    box.scrollTop = box.scrollHeight;
    return m;
  };
  for (const m of book.chat) addMsg(m.content, m.role === 'user' ? 'user' : 'ai');
  if (!book.chat.length) addMsg(`Привет! Спрашивайте что угодно по книге «${book.title}» — поясню, разжую, приведу примеры.`, 'ai');
  const row = el(`<div class="chat-input-row">
    <input type="text" placeholder="Вопрос по главе «${escapeHtml(truncateText(ch.title, 40))}»...">
    <button class="btn primary chat-send-btn"><span class="icon" data-icon="send"></span>Отправить</button>
  </div>`);
  chatBlock.appendChild(box);
  chatBlock.appendChild(row);
  root.appendChild(chatBlock);

  const input = row.querySelector('input');
  async function send() {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    addMsg(text, 'user');
    book.chat.push({ role: 'user', content: text });
    saveBook(book);
    bumpCounter('messages');
    const thinking = addMsg('Думаю...', 'ai');
    try {
      const reply = await callAI([
        { role: 'system', content: getSys() },
        ...book.chat.slice(-20)
      ], { role: 'chat', onChunk: partial => {
        thinking.innerHTML = md(partial);
        box.scrollTop = box.scrollHeight;
      } });
      thinking.innerHTML = md(reply);
      book.chat.push({ role: 'assistant', content: reply });
      book.chat = book.chat.slice(-60);
      saveBook(book);
    } catch (e) {
      thinking.textContent = 'Ошибка: ' + e.message;
    }
    box.scrollTop = box.scrollHeight;
  }
  row.querySelector('.chat-send-btn').addEventListener('click', send);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
}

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
  store.disciplines = data.disciplines;
  if (data.activity && typeof data.activity === 'object') store.activity = data.activity;
  if (data.profile && typeof data.profile === 'object') saveProfile(data.profile);
  if (data.achievements && typeof data.achievements === 'object') saveAch(data.achievements);
  if (Array.isArray(data.books)) {
    store_books.list = data.books;
    if (data.bookTexts && typeof data.bookTexts === 'object') {
      for (const [id, t] of Object.entries(data.bookTexts)) {
        try { await bookTextStore.set('book_' + id, t); } catch { /* пропускаем */ }
      }
    }
  }
  if (data.practiceSessions) store_practice.sessions = data.practiceSessions;
  if (data.projects) store_projects.list = data.projects;
  if (Array.isArray(data.langDict)) store_lang.entries = data.langDict;
  if (data.api && typeof data.api === 'object') {
    if (data.api.baseUrl) localStorage.setItem('api_baseurl', String(data.api.baseUrl));
    if (data.api.model) localStorage.setItem('api_model', String(data.api.model));
    if (data.api.roles && typeof data.api.roles === 'object') {
      localStorage.setItem('api_roles', JSON.stringify(data.api.roles));
    }
  }
}

/* ================= Внешний вид (темы, акцент, шрифт) ================= */
const THEMES = [
  { id: 'dark', label: 'Тёмная', colors: ['#0f1117', '#171a23', '#6c8cff'] },
  { id: 'light', label: 'Светлая', colors: ['#f4f6fb', '#ffffff', '#4f6ef7'] }
];
const ACCENTS = ['#6c8cff', '#8b6cff', '#4ade80', '#f59e0b', '#ef476f', '#22d3ee'];

function applyAppearance() {
  const theme = localStorage.getItem('ui_theme') || 'dark';
  const accent = localStorage.getItem('ui_accent') || '';
  const font = localStorage.getItem('ui_font') || 'default';
  if (theme === 'light') document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
  if (font !== 'default') document.documentElement.dataset.font = font;
  else delete document.documentElement.dataset.font;
  document.documentElement.style.setProperty('--accent', accent || (theme === 'light' ? '#4f6ef7' : '#6c8cff'));
}

function renderAppearanceControls() {
  const presetBox = document.getElementById('theme-presets');
  if (!presetBox) return;
  const cur = localStorage.getItem('ui_theme') || 'dark';
  presetBox.innerHTML = '';
  for (const t of THEMES) {
    const b = el(`<button class="theme-swatch${cur === t.id ? ' active' : ''}">
      <span class="swatch-colors">${t.colors.map(c => `<i style="background:${c}"></i>`).join('')}</span>
      ${t.label}</button>`);
    b.addEventListener('click', () => { localStorage.setItem('ui_theme', t.id); applyAppearance(); renderAppearanceControls(); });
    presetBox.appendChild(b);
  }
  const accentRow = document.getElementById('accent-row');
  const curAccent = localStorage.getItem('ui_accent') || '';
  accentRow.querySelectorAll('.accent-dot, .accent-picker').forEach(x => x.remove());
  for (const c of ACCENTS) {
    const dot = el(`<button class="accent-dot${curAccent === c ? ' active' : ''}" title="${c}" style="background:${c}"></button>`);
    dot.addEventListener('click', () => { localStorage.setItem('ui_accent', c); applyAppearance(); renderAppearanceControls(); });
    accentRow.appendChild(dot);
  }
  const picker = el(`<input type="color" class="accent-picker" title="Свой цвет акцента" value="${curAccent || '#6c8cff'}">`);
  // только change: событие input пересоздаёт элемент во время выбора и рушит диалог выбора цвета
  picker.addEventListener('change', () => { localStorage.setItem('ui_accent', picker.value); applyAppearance(); renderAppearanceControls(); });
  accentRow.appendChild(picker);
  const fontSel = document.getElementById('ui-font');
  fontSel.value = localStorage.getItem('ui_font') || 'default';
  fontSel.onchange = () => { localStorage.setItem('ui_font', fontSel.value); applyAppearance(); };
}

/* ================= Настройки API (страница) ================= */
const setBase = document.getElementById('set-baseurl');
const setKey = document.getElementById('set-apikey');
const setModel = document.getElementById('set-model');
const setMsg = document.getElementById('settings-msg');
setBase.value = settings.baseUrl;
setKey.value = settings.apiKey;
setModel.value = settings.model;

document.getElementById('settings-save').addEventListener('click', () => {
  localStorage.setItem('api_baseurl', setBase.value.trim());
  localStorage.setItem('api_key', setKey.value.trim());
  localStorage.setItem('api_model', setModel.value.trim());
  // роли моделей
  const roles = {};
  for (const role of Object.keys(ROLES)) {
    const m = document.getElementById('role-model-' + role);
    const t = document.getElementById('role-max-' + role);
    const e = document.getElementById('role-endpoint-' + role);
    if (m && (m.value.trim() || (t && t.value.trim()) || (e && e.value.trim()))) {
      roles[role] = {};
      if (m.value.trim()) roles[role].model = m.value.trim();
      if (t && t.value.trim()) roles[role].maxTokens = +t.value.trim();
      if (e && e.value.trim()) roles[role].endpoint = e.value.trim();
    }
  }
  localStorage.setItem('api_roles', JSON.stringify(roles));
  updateApiStatus();
  setMsg.textContent = 'Настройки сохранены';
  setMsg.className = 'settings-msg ok';
});

/* ---------- Форма ролей моделей ---------- */
function renderRolesForm() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('api_roles') || '{}'); } catch { /* пусто */ }
  const box = document.getElementById('roles-form');
  box.innerHTML = '';
  for (const [role, r] of Object.entries(ROLES)) {
    const cfg = saved[role] || {};
    box.appendChild(el(`<div class="role-row">
      <div class="role-label">${r.label}</div>
      <div class="role-fields">
        <input id="role-model-${role}" type="text" placeholder="основная модель" value="${escapeHtml(cfg.model || '')}">
        <input id="role-max-${role}" type="number" min="256" step="256" placeholder="${r.defaultMax}" value="${cfg.maxTokens || ''}" title="Макс. токенов ответа">
        ${r.endpoint ? `<input id="role-endpoint-${role}" type="text" placeholder="${escapeHtml(r.endpoint)}" value="${escapeHtml(cfg.endpoint || '')}" style="flex-basis:100%" title="Полный адрес endpoint генерации. Пусто — определяется автоматически по Base URL.">` : ''}
      </div>
    </div>`));
  }
}
renderRolesForm();

document.getElementById('settings-test').addEventListener('click', async () => {
  setMsg.textContent = 'Проверяю соединение...';
  setMsg.className = 'settings-msg';
  try {
    const res = await fetch(setBase.value.trim().replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(setKey.value.trim() ? { 'Authorization': 'Bearer ' + setKey.value.trim() } : {})
      },
      body: JSON.stringify({
        model: setModel.value.trim(),
        messages: [{ role: 'user', content: 'Ответь одним словом: ok' }],
        max_tokens: 10
      })
    });
    if (!res.ok) throw new Error('HTTP ' + res.status + ': ' + (await res.text()).slice(0, 200));
    setMsg.textContent = 'Соединение работает!';
    setMsg.className = 'settings-msg ok';
  } catch (e) {
    setMsg.textContent = 'Ошибка: ' + e.message;
    setMsg.className = 'settings-msg err';
  }
});

document.querySelectorAll('.preset').forEach(btn => {
  btn.addEventListener('click', () => {
    setBase.value = btn.dataset.url;
    setModel.value = btn.dataset.model;
  });
});

/* ---------- Бэкап (страница настроек) ---------- */
document.getElementById('backup-export').addEventListener('click', exportBackup);
document.getElementById('backup-import').addEventListener('click', () => {
  document.getElementById('backup-file').click();
});
document.getElementById('backup-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    showConfirmModal('Ошибка импорта', 'Файл не читается как JSON.', () => {});
    return;
  }
  showConfirmModal('Импортировать бэкап?', 'Текущие дисциплины и прогресс будут заменены данными из файла.', () => {
    try {
      importBackup(data);
      location.reload();
    } catch (err) {
      notifyError('Ошибка импорта: ' + err.message);
    }
  });
});

/* ---------- Логи (страница настроек) ---------- */
const LOG_KIND_LABELS = {
  json_parse_fail: 'Невалидный JSON от модели',
  duplicate_tasks: 'Дубли заданий',
  api_http_error: 'Ошибка API',
  api_network_error: 'Сетевая ошибка'
};

function renderLogs() {
  const logs = getLogs();
  document.getElementById('logs-count').textContent = logs.length ? `записей: ${logs.length}` : 'пусто';
  const list = document.getElementById('logs-list');
  list.innerHTML = '';
  for (const e of logs.slice(0, 50)) {
    list.appendChild(el(`<div class="log-entry">
      <div class="log-head"><strong>${escapeHtml(LOG_KIND_LABELS[e.kind] || e.kind)}</strong> · ${e.date}</div>
      <div class="log-detail">${escapeHtml(e.detail)}</div>
    </div>`));
  }
}

document.getElementById('logs-refresh').addEventListener('click', renderLogs);
document.getElementById('logs-clear').addEventListener('click', () => {
  localStorage.removeItem('app_logs');
  renderLogs();
});
document.getElementById('logs-download').addEventListener('click', () => {
  const logs = getLogs();
  const text = logs.map(e => `[${e.date}] ${e.kind}\n${e.detail}\n`).join('\n');
  const blob = new Blob([text || 'Лог пуст'], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'ai-tutor-logs.log';
  a.click();
  URL.revokeObjectURL(a.href);
});
renderLogs();

/* ---------- Обновление приложения (страница настроек) ---------- */
const UPDATE_REPO_URL = 'https://raw.githubusercontent.com/ZerHI-TI/AI-tutor/main/package.json';

function parseVersion(v) {
  return (String(v || '').match(/\d+/g) || [0]).slice(0, 3).map(Number);
}
function compareVersions(a, b) {
  const pa = parseVersion(a), pb = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

(async () => {
  const verEl = document.getElementById('update-version');
  const msgEl = document.getElementById('update-msg');
  const checkBtn = document.getElementById('update-check');
  const runBtn = document.getElementById('update-run');
  const setMsg = (text, cls) => { msgEl.textContent = text; msgEl.className = 'settings-msg' + (cls ? ' ' + cls : ''); };

  if (!window.tutor) {
    verEl.textContent = 'Обновление доступно только в Electron-приложении.';
    checkBtn.classList.add('hidden');
    return;
  }

  let current = null;
  try {
    const info = await window.tutor.appInfo();
    current = info.version;
    verEl.textContent = `Текущая версия: ${info.version}` + (info.commit ? ` (${info.commit})` : '');
  } catch (e) {
    verEl.textContent = 'Не удалось определить версию.';
  }

  const fetchRemoteVersion = async () => {
    const res = await fetch(UPDATE_REPO_URL + '?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return (await res.json()).version;
  };

  const runUpdate = async (onStatus) => {
    onStatus('Скачиваю обновление... Приложение перезапустится автоматически.');
    try {
      const r = await window.tutor.updateApp();
      if (!r.ok) { onStatus('Ошибка обновления: ' + (r.error || ''), 'err'); return false; }
      if (!r.updated) { onStatus('Уже последняя версия.'); return false; }
      return true;
    } catch (e) {
      onStatus('Ошибка обновления: ' + e.message, 'err');
      return false;
    }
  };

  /* Всплывающее уведомление о новой версии с кнопкой обновления */
  function showUpdateToast(remoteVersion) {
    if (document.getElementById('update-toast')) return;
    let wrap = document.getElementById('ach-toasts');
    if (!wrap) {
      wrap = el('<div id="ach-toasts" class="ach-toasts"></div>');
      document.body.appendChild(wrap);
    }
    const t = el(`<div id="update-toast" class="ach-toast update-toast">
      <span class="icon">${icon('download')}</span>
      <div>
        <div class="ach-toast-title">Доступна новая версия: ${escapeHtml(remoteVersion)}</div>
        <div class="ach-toast-sub">Обновите приложение до последней версии</div>
      </div>
      <button class="btn small primary update-toast-btn">Обновить</button>
    </div>`);
    wrap.appendChild(t);
    const btn = t.querySelector('.update-toast-btn');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      const ok = await runUpdate((text) => { t.querySelector('.ach-toast-sub').textContent = text; });
      if (!ok) btn.disabled = false;
    });
  }

  let remote = null;
  checkBtn.addEventListener('click', async () => {
    setMsg('Проверяю наличие обновлений...');
    checkBtn.disabled = true;
    try {
      remote = await fetchRemoteVersion();
      if (current && remote && compareVersions(remote, current) > 0) {
        setMsg(`Доступна новая версия: ${remote}.`, 'ok');
        runBtn.classList.remove('hidden');
        showUpdateToast(remote);
      } else {
        setMsg('У вас последняя версия.');
        runBtn.classList.add('hidden');
      }
    } catch (e) {
      setMsg('Не удалось проверить обновления: ' + e.message, 'err');
    }
    checkBtn.disabled = false;
  });

  runBtn.addEventListener('click', async () => {
    runBtn.disabled = true;
    const ok = await runUpdate(setMsg);
    if (!ok) runBtn.disabled = false;
  });

  // Автопроверка обновления при запуске приложения — без навязчивых ошибок, если сети нет
  (async () => {
    try {
      const r = await fetchRemoteVersion();
      if (current && r && compareVersions(r, current) > 0) {
        setMsg(`Доступна новая версия: ${r}.`, 'ok');
        runBtn.classList.remove('hidden');
        showUpdateToast(r);
      }
    } catch { /* офлайн или репозиторий недоступен — молчим */ }
  })();
})();

/* ================= Практика =================
   Генерация заданий по темам из тематических ачивок + по свободному запросу. */
const store_practice = {
  get sessions() { try { return JSON.parse(localStorage.getItem('practice_sessions')) || []; } catch { return []; } },
  set sessions(v) { safeSet('practice_sessions', JSON.stringify(v)); }
};

function practiceTopics() {
  // темы из тематических ачивок всех дисциплин (включая закрытые — их XP идёт в резерв)
  const s = getAch();
  const topics = [];
  for (const [discId, t] of Object.entries(s.thematic)) {
    const disc = getDiscipline(discId);
    if (!disc) continue; // дисциплина удалена — тема не предлагается
    for (const th of (t.themes || [])) {
      topics.push({ discId, discName: disc.name, title: th.title, xp: th.xp, locked: !!th.locked, reserve: Number(t.reserve) || 0 });
    }
  }
  return topics;
}

function renderPractice() {
  const root = document.getElementById('view-practice');
  root.innerHTML = '';
  root.appendChild(el('<h1><span class="icon" data-icon="pencil"></span>Практика</h1>'));
  root.appendChild(el('<p class="hint">Задания по темам из ваших тематических ачивок или по любому своему запросу. Принятые ИИ ответы дают XP темам.</p>'));

  const topics = practiceTopics();
  const form = el(`<div class="settings-group">
    <h3>Новая практическая сессия</h3>
    <div class="practice-topics" id="pr-topics"></div>
    <div class="controls">
      <input id="pr-custom" type="text" placeholder="Или свой запрос: тема, технология, задача…" maxlength="200">
      <select id="pr-count">${[3, 5, 8].map(n => `<option value="${n}"${n === 5 ? ' selected' : ''}>${n} заданий</option>`).join('')}</select>
      <button id="pr-gen" class="btn primary">Сгенерировать</button>
    </div>
  </div>`);
  root.appendChild(form);

  let selected = null; // {discId, title} | null
  const chipsBox = form.querySelector('#pr-topics');
  if (!topics.length) {
    chipsBox.appendChild(el('<span class="hint" style="margin:0">Тематические ачивки появятся после создания плана обучения. Можно ввести свой запрос.</span>'));
  }
  for (const t of topics) {
    const chip = el(`<button class="topic-chip${t.locked ? ' locked' : ''}" title="${t.locked ? 'Центральная ачивка ещё закрыта — XP будет копиться в резерве до экзамена' : 'Тема ачивки'}"><span class="icon" data-icon="${t.locked ? 'lock' : 'layers'}"></span>${escapeHtml(t.discName)} · ${escapeHtml(t.title)}</button>`);
    chip.addEventListener('click', () => {
      chipsBox.querySelectorAll('.topic-chip').forEach(c => c.classList.remove('active'));
      if (selected && selected.title === t.title && selected.discId === t.discId) { selected = null; return; }
      chip.classList.add('active');
      selected = { discId: t.discId, title: t.title };
      form.querySelector('#pr-custom').value = '';
    });
    chipsBox.appendChild(chip);
  }

  const area = el('<div style="margin-top:20px"></div>');
  root.appendChild(area);

  form.querySelector('#pr-gen').addEventListener('click', async () => {
    const custom = form.querySelector('#pr-custom').value.trim();
    const count = +form.querySelector('#pr-count').value;
    const topic = selected ? selected.title : custom;
    if (!topic) { form.querySelector('#pr-custom').focus(); return; }
    area.innerHTML = '';
    const listBox = el('<div class="tasks-list"></div>');
    area.appendChild(el(`<h3>${escapeHtml(topic)}</h3>`));
    area.appendChild(listBox);
    showLoader('Генерирую задания для практики...');
    try {
      const data = await genJSON(
        'Ты — генератор учебных заданий. Отвечай ТОЛЬКО валидным JSON вида {"tasks":[{"question":"...","answer":"..."}]} без пояснений. Пиши на русском.',
        `Составь ровно ${count} практических заданий по теме «${topic}». Каждое задание — строго ОДИН вопрос или ОДНА задача. К каждому — краткое решение в поле answer (2-4 предложения, код только если необходим).`,
        'tasks'
      );
      const tasks = validateTasks(data);
      if (!tasks.length) throw new Error('Модель вернула пустой набор заданий. Попробуйте ещё раз.');
      // свободный запрос: ИИ определяет ближайшую тематическую ачивку, XP пойдёт в неё (или в её резерв)
      const discId = selected ? selected.discId : await pickClosestDisc(topic);
      const session = { id: 'ps' + Date.now(), topic, discId, tasks, date: Date.now() };
      const sessions = store_practice.sessions;
      sessions.unshift(session);
      store_practice.sessions = sessions.slice(0, 50);
      let countedAccepted = tasks.filter(t => t.accepted).length;
      const ctx = {
        onChange: () => {
          const ss = store_practice.sessions;
          const i = ss.findIndex(x => x.id === session.id);
          if (i >= 0) { ss[i] = session; store_practice.sessions = ss; }
          // XP за вновь принятые ИИ ответы
          const now = tasks.filter(t => t.accepted).length;
          if (session.discId && now > countedAccepted) {
            addThemeXP(session.discId, 'all', now - countedAccepted, 'practice');
            countedAccepted = now;
          }
        }
      };
      hideLoader();
      renderTasks(listBox, tasks, 0, ctx);
      bumpCounter('tasksAccepted', 0); // пересчёт порогов без инкремента
    } catch (e) { hideLoader(); showError(area, e); }
  });

  // Последняя сессия открывается сразу, чтобы работа не терялась;
  // ниже — все задания, сгруппированные по темам: накапливаются между сессиями.
  const sessions = store_practice.sessions;
  const withTasks = sessions.filter(s => s.tasks && s.tasks.length);
  if (withTasks.length) {
    const last = withTasks[0];
    area.appendChild(el(`<h3 style="margin-top:20px">${escapeHtml(last.topic)}</h3>`));
    const listBox = el('<div class="tasks-list"></div>');
    area.appendChild(listBox);
    let countedAccepted = last.tasks.filter(t => t.accepted).length;
    const ctx = {
      onChange: () => {
        const ss = store_practice.sessions;
        const i = ss.findIndex(x => x.id === last.id);
        if (i >= 0) { ss[i] = last; store_practice.sessions = ss; }
        const now = last.tasks.filter(t => t.accepted).length;
        if (last.discId && now > countedAccepted) {
          addThemeXP(last.discId, 'all', now - countedAccepted, 'practice');
          countedAccepted = now;
        }
      }
    };
    renderTasks(listBox, last.tasks, 0, ctx);

    // группировка по темам (без самой свежей сессии — она уже открыта выше)
    const groups = new Map();
    for (const s of withTasks.slice(1)) {
      const key = String(s.topic || '').trim().toLowerCase();
      if (!groups.has(key)) groups.set(key, { topic: s.topic, discId: s.discId, sessions: [] });
      groups.get(key).sessions.push(s);
    }
    if (groups.size) {
      const hist = el('<div class="dash-block" style="margin-top:24px"><div class="dash-block-title"><span class="icon" data-icon="journal"></span>Задания по темам</div></div>');
      for (const g of groups.values()) {
        const allTasks = g.sessions.flatMap(s => s.tasks);
        const accepted = allTasks.filter(t => t.accepted).length;
        const headRow = el(`<div class="practice-group-head">
          <h3>${escapeHtml(g.topic)}</h3>
          <span class="disc-meta" style="margin:0">принято ИИ: ${accepted} из ${allTasks.length}</span>
          <button class="btn small">Ещё 5 заданий</button>
        </div>`);
        hist.appendChild(headRow);
        const gList = el('<div class="tasks-list"></div>');
        hist.appendChild(gList);
        // XP: начисляем разницу принятых ответов по всем сессиям группы
        const counted = new Map(g.sessions.map(s => [s.id, s.tasks.filter(t => t.accepted).length]));
        const gCtx = {
          onChange: () => {
            const ss = store_practice.sessions;
            for (const s of g.sessions) {
              const i = ss.findIndex(x => x.id === s.id);
              if (i >= 0) ss[i] = s;
            }
            store_practice.sessions = ss;
            if (g.discId) {
              const nowTotal = g.sessions.reduce((a, s) => a + s.tasks.filter(t => t.accepted).length, 0);
              const countedTotal = [...counted.values()].reduce((a, b) => a + b, 0);
              if (nowTotal > countedTotal) {
                addThemeXP(g.discId, 'all', nowTotal - countedTotal, 'practice');
                for (const s of g.sessions) counted.set(s.id, s.tasks.filter(t => t.accepted).length);
              }
            }
          }
        };
        renderTasks(gList, allTasks, 0, gCtx);

        // догенерация: новые задания дописываются в группу и накапливаются
        const moreBtn = headRow.querySelector('button');
        moreBtn.addEventListener('click', async () => {
          moreBtn.disabled = true;
          moreBtn.textContent = 'Генерирую...';
          try {
            const asked = allTasks.map(t => String(t.question));
            const data = await genJSON(
              'Ты — генератор учебных заданий. Отвечай ТОЛЬКО валидным JSON вида {"tasks":[{"question":"...","answer":"..."}]} без пояснений. Пиши на русском.',
              `Составь ровно 5 новых практических заданий по теме «${g.topic}». Каждое задание — строго ОДИН вопрос или ОДНА задача. К каждому — краткое решение в поле answer (2-4 предложения, код только если необходим). Не повторяй уже созданные задания: ${asked.map(q => '«' + q.slice(0, 80) + '»').join('; ')}.`,
              'tasks'
            );
            const norm = q => String(q).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
            const fresh = validateTasks(data).filter(t => !asked.some(a => norm(a) === norm(t.question)));
            if (!fresh.length) throw new Error('Модель вернула только дубли уже созданных заданий. Попробуйте ещё раз.');
            const target = g.sessions[0];
            target.tasks.push(...fresh);
            const ss = store_practice.sessions;
            const i = ss.findIndex(x => x.id === target.id);
            if (i >= 0) { ss[i] = target; store_practice.sessions = ss; }
            renderPractice();
          } catch (e) {
            showError(hist, e);
            moreBtn.disabled = false;
            moreBtn.textContent = 'Ещё 5 заданий';
          }
        });
      }
      root.appendChild(hist);
    }
  }
  hydrateIcons(root);
}

/* ================= Проекты =================
   Помощник в создании проекта по запросу: ИИ составляет план шагов и ведёт
   по ним; есть переключатель «наставник» — без готового кода, только идеи. */
const store_projects = {
  get list() { try { return JSON.parse(localStorage.getItem('projects')) || []; } catch { return []; } },
  set list(v) { safeSet('projects', JSON.stringify(v)); }
};

function getProject(id) { return store_projects.list.find(p => p.id === id); }
function saveProject(p) {
  const list = store_projects.list;
  const i = list.findIndex(x => x.id === p.id);
  if (i >= 0) list[i] = p; else list.push(p);
  store_projects.list = list;
}

function renderProjects() {
  const root = document.getElementById('view-projects');
  root.innerHTML = '';
  root.appendChild(el('<h1><span class="icon" data-icon="layers"></span>Проекты</h1>'));
  root.appendChild(el('<p class="hint">Опишите проект — ИИ составит план шагов и будет вести вас. Включите режим «наставник», чтобы ИИ не писал код, а только направлял.</p>'));

  const form = el(`<div class="settings-group">
    <h3>Новый проект</h3>
    <div class="row" style="flex-direction:column;align-items:stretch;gap:10px">
      <input id="pj-name" type="text" placeholder="Название проекта" maxlength="80">
      <textarea id="pj-desc" class="disc-textarea" placeholder="Что хотите сделать? Например: телеграм-бот для заметок на Python" maxlength="600"></textarea>
      <div class="controls" style="margin-bottom:0">
        <button id="pj-create" class="btn primary">Создать проект</button>
      </div>
    </div>
  </div>`);
  root.appendChild(form);

  form.querySelector('#pj-create').addEventListener('click', () => {
    const name = form.querySelector('#pj-name').value.trim();
    const desc = form.querySelector('#pj-desc').value.trim();
    if (!name) { form.querySelector('#pj-name').focus(); return; }
    if (!desc) { form.querySelector('#pj-desc').focus(); return; }
    const p = {
      id: 'pj' + Date.now(), name, desc, createdAt: Date.now(),
      mentorMode: true, steps: [], chat: [], done: false
    };
    saveProject(p);
    navigate('project', null, 'plan', null, null, p.id);
  });

  const list = store_projects.list;
  const block = el('<div class="dash-block" style="margin-top:24px"><div class="dash-block-title"><span class="icon" data-icon="layers"></span>Мои проекты</div></div>');
  if (!list.length) {
    block.appendChild(el('<div class="empty-state"><span class="icon" data-icon="layers"></span><div>Проектов пока нет — создайте первый выше</div></div>'));
  } else {
    const grid = el('<div class="projects-grid"></div>');
    for (const p of list) {
      const doneSteps = p.steps.filter(s => s.done).length;
      const card = el(`<div class="project-card">
        <div class="disc-name"><span class="icon" data-icon="layers"></span>${escapeHtml(p.name)}</div>
        <div class="disc-meta">${escapeHtml(truncateText(p.desc, 90))}</div>
        <div class="disc-meta" style="margin-top:8px;margin-bottom:0">${p.done ? '✓ завершён' : p.steps.length ? `шаги: ${doneSteps}/${p.steps.length}` : 'план не создан'} · ${p.mentorMode ? 'наставник' : 'с кодом'}</div>
      </div>`);
      card.addEventListener('click', () => navigate('project', null, 'plan', null, null, p.id));
      grid.appendChild(card);
    }
    block.appendChild(grid);
  }
  root.appendChild(block);
  hydrateIcons(root);
}

function renderProject() {
  const root = document.getElementById('view-project');
  root.innerHTML = '';
  const p = getProject(current.projectId);
  if (!p) { navigate('projects'); return; }

  const head = el(`<div class="project-head">
    <button class="btn small project-back"><span class="icon" data-icon="chevron" style="transform:rotate(180deg)"></span>К списку проектов</button>
    <h1 class="project-title"><span class="icon" data-icon="layers"></span>${escapeHtml(p.name)}</h1>
  </div>`);
  head.querySelector('.project-back').addEventListener('click', () => navigate('projects'));
  root.appendChild(head);
  root.appendChild(el(`<p class="hint">${escapeHtml(p.desc)}</p>`));

  // Переключатель «режим наставника» — ИИ не пишет код, только направляет
  const switchRow = el(`<div class="switch-row">
    <label class="switch"><input type="checkbox" id="pj-mentor"${p.mentorMode ? ' checked' : ''}><span class="track"></span></label>
    <span>Режим наставника: ИИ не пишет код, а только направляет и объясняет</span>
  </div>`);
  root.appendChild(switchRow);
  switchRow.querySelector('#pj-mentor').addEventListener('change', e => {
    p.mentorMode = e.target.checked;
    saveProject(p);
    renderProject();
  });

  // План шагов
  if (!p.steps.length) {
    const genBtn = el('<button class="btn primary"><span class="icon" data-icon="calendar"></span>Составить план проекта</button>');
    root.appendChild(genBtn);
    genBtn.addEventListener('click', async () => {
      genBtn.disabled = true;
      showLoader('Составляю план проекта...');
      try {
        const data = await genJSON(
          'Ты — ментор по разработке проектов. Отвечай ТОЛЬКО валидным JSON: {"steps":[{"title":"кратко","hint":"что сделать и как подойти"}]}. 5-8 шагов от простого к сложному. Пиши на русском.',
          `Проект: «${p.name}». Описание: ${p.desc}. Составь пошаговый план реализации.`,
          'quiz'
        );
        const raw = Array.isArray(data && data.steps) ? data.steps : [];
        p.steps = raw.map(s => ({ title: asStr(s && s.title), hint: asStr(s && s.hint), done: false })).filter(s => s.title);
        if (!p.steps.length) throw new Error('Модель вернула план без шагов. Попробуйте ещё раз.');
        saveProject(p);
        hideLoader();
        renderProject();
      } catch (e) { hideLoader(); showError(root, e); genBtn.disabled = false; }
    });
  } else {
    const stepsBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="calendar"></span>План проекта</div></div>');
    p.steps.forEach((st, i) => {
      const row = el(`<div class="proj-step${st.done ? ' done' : ''}">
        <input type="checkbox" class="step-check"${st.done ? ' checked' : ''} title="Отметить шаг">
        <div style="flex:1">
          <div class="step-title"><strong>${i + 1}.</strong> ${escapeHtml(st.title)}</div>
          ${st.hint ? `<div class="step-hint">${escapeHtml(st.hint)}</div>` : ''}
          <div class="proj-step-actions"></div>
          <div class="proj-step-detail hidden"></div>
        </div>
      </div>`);
      row.querySelector('.step-check').addEventListener('change', async e => {
        st.done = e.target.checked;
        p.done = p.steps.every(s => s.done);
        saveProject(p);
        if (p.done && !p.completedAt) {
          // первое завершение проекта: ачивка + XP ближайшей тематической ачивке
          p.completedAt = Date.now();
          saveProject(p);
          onProjectCompleted(p);
          const discId = await pickClosestDisc(`${p.name}. ${p.desc}`);
          if (discId) addThemeXP(discId, 'all', 50, 'project');
        }
        renderProject();
      });

      const actions = row.querySelector('.proj-step-actions');
      const detail = row.querySelector('.proj-step-detail');
      st.subtasks = st.subtasks || [];
      st.notes = st.notes || '';
      st.chat = st.chat || [];

      const toggleBtn = el(`<button class="btn small">${st.subtasks.length || st.chat.length || st.notes ? 'Шаг ▾' : 'Детализировать шаг ▾'}</button>`);
      actions.appendChild(toggleBtn);
      toggleBtn.addEventListener('click', () => {
        detail.classList.toggle('hidden');
        toggleBtn.textContent = detail.classList.contains('hidden')
          ? (st.subtasks.length || st.chat.length || st.notes ? 'Шаг ▸' : 'Детализировать шаг ▸')
          : (st.subtasks.length || st.chat.length || st.notes ? 'Шаг ▾' : 'Детализировать шаг ▾');
      });

      /* --- содержимое детализации --- */
      // 1. Подзадачи от ИИ
      const subBox = el('<div class="proj-subtasks"></div>');
      const renderSubtasks = () => {
        subBox.innerHTML = '';
        st.subtasks.forEach((sub, si) => {
          const line = el(`<label class="check-row" style="font-size:13px">
            <input type="checkbox" ${sub.done ? 'checked' : ''}> ${escapeHtml(sub.text)}
          </label>`);
          line.querySelector('input').addEventListener('change', e => {
            sub.done = e.target.checked;
            saveProject(p);
          });
          subBox.appendChild(line);
        });
      };
      renderSubtasks();
      const detailBtn = el('<button class="btn small" style="margin:6px 0">Разбить на подзадачи (ИИ)</button>');
      detailBtn.addEventListener('click', async () => {
        detailBtn.disabled = true;
        detailBtn.textContent = 'Работаю...';
        try {
          const data = await genJSON(
            'Ты — ментор по разработке. Отвечай ТОЛЬКО валидным JSON: {"subtasks":["короткая подзадача", "..."]}. 4-8 конкретных подзадач для этого шага, от простого к сложному. Пиши на русском.' +
            (p.mentorMode ? ' Режим наставника: подзадачи должны вести ученика к самостоятельной реализации, без готового кода.' : ''),
            `Проект: «${p.name}» (${p.desc}). Шаг проекта: «${st.title}» — ${st.hint || ''}. Разбей шаг на подзадачи.`,
            'tasks'
          );
          const raw = Array.isArray(data && data.subtasks) ? data.subtasks : [];
          st.subtasks = raw.map(asStr).filter(Boolean).map(text => ({ text, done: false }));
          if (!st.subtasks.length) throw new Error('Модель вернула пустой список подзадач. Попробуйте ещё раз.');
          saveProject(p);
          renderSubtasks();
        } catch (e) { showError(detail, e); }
        detailBtn.disabled = false;
        detailBtn.textContent = 'Разбить на подзадачи (ИИ)';
      });
      detail.appendChild(subBox);
      detail.appendChild(detailBtn);

      // 2. Заметки
      detail.appendChild(el('<div class="disc-meta" style="margin:8px 0 4px">Заметки по шагу</div>'));
      const notes = el('<textarea class="disc-textarea" placeholder="Свои мысли, ссылки, черновики..." maxlength="4000"></textarea>');
      notes.value = st.notes;
      notes.addEventListener('change', () => { st.notes = notes.value; saveProject(p); });
      detail.appendChild(notes);

      // 3. Чат по шагу
      detail.appendChild(el('<div class="disc-meta" style="margin:12px 0 4px">Вопросы по этому шагу</div>'));
      const stepBox = el('<div class="chat-messages" style="max-height:28vh"></div>');
      const addStepMsg = (text, who) => {
        const m = el(`<div class="msg ${who}${who === 'ai' ? ' markdown' : ''}"></div>`);
        if (who === 'ai') m.innerHTML = md(text); else m.textContent = text;
        stepBox.appendChild(m);
        stepBox.scrollTop = stepBox.scrollHeight;
        return m;
      };
      for (const m of st.chat) addStepMsg(m.content, m.role === 'user' ? 'user' : 'ai');
      detail.appendChild(stepBox);
      const stepRow = el(`<div class="chat-input-row">
        <input type="text" placeholder="Вопрос по шагу «${escapeHtml(truncateText(st.title, 30))}»...">
        <button class="btn small primary">Отправить</button>
      </div>`);
      detail.appendChild(stepRow);
      const stepInput = stepRow.querySelector('input');
      stepRow.querySelector('button').addEventListener('click', async () => {
        const text = stepInput.value.trim();
        if (!text) return;
        stepInput.value = '';
        addStepMsg(text, 'user');
        st.chat.push({ role: 'user', content: text });
        saveProject(p);
        bumpCounter('messages');
        const thinking = addStepMsg('Думаю...', 'ai');
        let sys = `Ты — ментор по проекту «${p.name}» (${p.desc}). Конкретный шаг: «${st.title}» (${st.hint || 'без описания'}). Пиши на русском.`;
        sys += p.mentorMode
          ? '\nВАЖНО: режим наставника. НЕ пиши готовый код — только идеи, подход, объяснения и наводящие вопросы.'
          : '\nМожешь приводить примеры кода с объяснениями.';
        try {
          const reply = await callAI([
            { role: 'system', content: sys },
            ...st.chat.slice(-20)
          ], { role: 'chat', onChunk: part => { thinking.innerHTML = md(part); stepBox.scrollTop = stepBox.scrollHeight; } });
          thinking.innerHTML = md(reply);
          st.chat.push({ role: 'assistant', content: reply });
          st.chat = st.chat.slice(-60);
          saveProject(p);
        } catch (e) { thinking.textContent = 'Ошибка: ' + e.message; }
        stepBox.scrollTop = stepBox.scrollHeight;
      });

      stepsBlock.appendChild(row);
    });
    root.appendChild(stepsBlock);
    if (p.done) root.appendChild(el('<p class="ok-note">Проект завершён — поздравляем!</p>'));
  }

  // Чат ментора по проекту — на всю оставшуюся высоту экрана
  const chatBlock = el('<div class="dash-block project-chat-fill" style="margin-top:20px"><div class="dash-block-title"><span class="icon" data-icon="chat"></span>Чат ментора</div></div>');
  root.appendChild(chatBlock);
  const box = el('<div class="chat-messages"></div>');
  const addMsg = (text, who) => {
    const m = el(`<div class="msg ${who}${who === 'ai' ? ' markdown' : ''}"></div>`);
    if (who === 'ai') m.innerHTML = md(text); else m.textContent = text;
    box.appendChild(m);
    box.scrollTop = box.scrollHeight;
    return m;
  };
  for (const m of p.chat) addMsg(m.content, m.role === 'user' ? 'user' : 'ai');
  if (!p.chat.length) addMsg('Задавайте вопросы по проекту — помогу с любым шагом.', 'ai');
  chatBlock.appendChild(box);

  const row = el(`<div class="chat-input-row">
    <input id="pj-chat-input" type="text" placeholder="Вопрос по проекту...">
    <button id="pj-chat-send" class="btn primary"><span class="icon" data-icon="send"></span>Отправить</button>
  </div>`);
  chatBlock.appendChild(row);

  const input = row.querySelector('#pj-chat-input');
  async function send() {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    addMsg(text, 'user');
    p.chat.push({ role: 'user', content: text });
    saveProject(p);
    bumpCounter('messages');
    const thinking = addMsg('Думаю...', 'ai');
    let sys = `Ты — ментор по проекту «${p.name}» (${p.desc}). Шаги: ${p.steps.map((s, i) => (i + 1) + '. ' + s.title).join('; ') || 'план ещё не составлен'}. Пиши на русском.`;
    sys += p.mentorMode
      ? '\nВАЖНО: режим наставника. НЕ пиши готовый код. Объясняй идеи, подход, алгоритм словами, направляй вопросами и подсказками. Можешь описывать структуру решения, но не давай готовых фрагментов кода — пусть ученик напишет сам.'
      : '\nМожешь приводить примеры кода, но объясняй их и подталкивай ученика самостоятельно разбираться.';
    try {
      const reply = await callAI([
        { role: 'system', content: sys },
        ...p.chat.slice(-20)
      ], { role: 'chat', onChunk: partial => { thinking.innerHTML = md(partial); box.scrollTop = box.scrollHeight; } });
      thinking.innerHTML = md(reply);
      p.chat.push({ role: 'assistant', content: reply });
      p.chat = p.chat.slice(-60);
      saveProject(p);
    } catch (e) { thinking.textContent = 'Ошибка: ' + e.message; }
    box.scrollTop = box.scrollHeight;
  }
  row.querySelector('#pj-chat-send').addEventListener('click', send);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });

  const delBtn = el('<button class="btn danger small" style="margin-top:16px"><span class="icon" data-icon="trash"></span>Удалить проект</button>');
  delBtn.addEventListener('click', () => {
    showConfirmModal('Удалить проект?', `«${p.name}» будет удалён безвозвратно.`, () => {
      store_projects.list = store_projects.list.filter(x => x.id !== p.id);
      navigate('projects');
    });
  });
  root.appendChild(delBtn);
  hydrateIcons(root);
}

/* ================= Инициализация ================= */
hydrateIcons(document);
checkOverduePenalties(); // штраф XP за этапы, просроченные с прошлого запуска
updateApiStatus();
applyAppearance();
navigate('dashboard');
