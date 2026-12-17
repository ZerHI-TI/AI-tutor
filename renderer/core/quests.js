'use strict';

/* ================= Ежедневные и недельные квесты =================
   Квесты выбираются seeded-PRNG от ключа дня/недели: перезапуск и повторный
   вход дают тот же набор. Всё считается из существующих сторов, без ИИ. */
const QUESTS_KEY = 'store_quests';
const QUESTS_DAILY_COUNT = 2;
const QUESTS_WEEKLY_COUNT = 1;

const QUEST_POOL_DAILY = [
  { id: 'close_stage', type: 'close_stage', target: 1, xp: 15, title: 'Закрой 1 этап', icon: 'check', nav: { view: 'calendar' } },
  { id: 'srs_10', type: 'srs_review', target: 10, xp: 15, title: '10 повторений SRS', icon: 'refresh', nav: { view: 'mistakes' } },
  { id: 'focus_3', type: 'focus_session', target: 3, xp: 15, title: '3 фокус-сессии', icon: 'focus', nav: { focus: true } },
  { id: 'focus_50', type: 'focus_minutes', target: 50, xp: 15, title: '50 минут фокуса', icon: 'clock', nav: { focus: true } },
  { id: 'practice_5', type: 'practice_answer', target: 5, xp: 15, title: '5 ответов в практике', icon: 'pencil', nav: { view: 'practice' } },
  { id: 'read_chapter', type: 'chapter_done', target: 1, xp: 20, title: 'Дочитай главу', icon: 'book', nav: { view: 'books' } },
  { id: 'mindmap_1', type: 'mindmap_saved', target: 1, xp: 20, title: 'Собери карту понятий', icon: 'mindmap', nav: { view: 'books' } }
];

const QUEST_POOL_WEEKLY = [
  { id: 'w_close_3', type: 'close_stage', target: 3, xp: 40, title: 'Закрой 3 этапа за неделю', icon: 'check', nav: { view: 'calendar' } },
  { id: 'w_srs_40', type: 'srs_review', target: 40, xp: 40, title: '40 повторений SRS', icon: 'refresh', nav: { view: 'mistakes' } },
  { id: 'w_focus_15', type: 'focus_session', target: 15, xp: 40, title: '15 фокус-сессий', icon: 'focus', nav: { focus: true } },
  { id: 'w_focus_300', type: 'focus_minutes', target: 300, xp: 40, title: '5 часов фокуса', icon: 'clock', nav: { focus: true } }
];

const QUEST_POOL = [...QUEST_POOL_DAILY, ...QUEST_POOL_WEEKLY];

/* ---------- Детерминированный выбор ---------- */
function questDayKey() {
  return typeof dayKey === 'function' ? dayKey(calendarToday()) : '';
}

/* Ключ недели — понедельник текущей недели в локальном ключе дня */
function questWeekKey() {
  if (typeof getWeekStart !== 'function' || typeof dayKey !== 'function') return '';
  const start = getWeekStart(calendarToday(), 1);
  return start ? dayKey(start) : '';
}

function questHash(str) {
  let h = 2166136261;
  const s = String(str == null ? '' : str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function questRandom(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle(pool, seed) {
  const list = Array.isArray(pool) ? pool.slice() : [];
  const rnd = typeof seed === 'function' ? seed : questRandom(typeof seed === 'number' ? seed : questHash(seed));
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

function questItemFromPool(def) {
  return {
    id: def.id,
    type: def.type,
    target: def.target,
    progress: 0,
    done: false,
    xp: def.xp,
    title: def.title,
    icon: def.icon,
    nav: def.nav || null,
    discId: null,
    match: null,
    xpGiven: false
  };
}

function questRollPeriod(pool, count, key) {
  if (!key) return [];
  return seededShuffle(pool, questHash(key)).slice(0, count).map(questItemFromPool);
}

function questRoll(dailyKey, weeklyKey) {
  const day = dailyKey || questDayKey();
  const week = weeklyKey || questWeekKey();
  return {
    daily: { key: day, items: questRollPeriod(QUEST_POOL_DAILY, QUESTS_DAILY_COUNT, day) },
    weekly: { key: week, items: questRollPeriod(QUEST_POOL_WEEKLY, QUESTS_WEEKLY_COUNT, week) }
  };
}

/* ---------- Хранилище ---------- */
function questPeriodDefaults() {
  return { daily: { key: '', items: [] }, weekly: { key: '', items: [] } };
}

function questItemFromRaw(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const type = typeof raw.type === 'string' ? raw.type.trim() : '';
  if (!id || !type) return null;
  const def = QUEST_POOL.find(q => q.id === id);
  if (!def || def.type !== type) return null;
  const target = Math.floor(Number(raw.target));
  if (!(target > 0)) return null;
  let progress = Math.max(0, Math.floor(Number(raw.progress) || 0));
  const xpGiven = !!raw.xpGiven;
  if (xpGiven) progress = target;
  progress = Math.min(target, progress);
  const matchRaw = Number(raw.match);
  return {
    id,
    type,
    target,
    progress,
    done: progress >= target,
    xp: Math.max(0, Math.floor(Number(raw.xp) || 0)),
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : def.title,
    icon: typeof raw.icon === 'string' && raw.icon ? raw.icon : def.icon,
    nav: def.nav || null,
    discId: raw.discId == null || raw.discId === '' ? null : String(raw.discId),
    match: Number.isInteger(matchRaw) ? matchRaw : null,
    xpGiven
  };
}

function questPeriodFromRaw(raw, expectedKey) {
  const out = { key: '', items: [] };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const key = typeof raw.key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.key) ? raw.key : '';
  if (!key || key !== expectedKey) return out;
  const seen = new Set();
  for (const item of (Array.isArray(raw.items) ? raw.items : [])) {
    const quest = questItemFromRaw(item);
    if (!quest || seen.has(quest.id)) continue;
    seen.add(quest.id);
    out.items.push(quest);
  }
  out.key = key;
  return out;
}

function getQuests() {
  const day = questDayKey();
  const week = questWeekKey();
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(QUESTS_KEY) || 'null'); } catch { raw = null; }
  const daily = questPeriodFromRaw(raw && raw.daily, day);
  const weekly = questPeriodFromRaw(raw && raw.weekly, week);
  const needDaily = daily.key !== day || !daily.items.length;
  const needWeekly = weekly.key !== week || !weekly.items.length;
  const state = {
    daily: needDaily ? { key: day, items: questRollPeriod(QUEST_POOL_DAILY, QUESTS_DAILY_COUNT, day) } : daily,
    weekly: needWeekly ? { key: week, items: questRollPeriod(QUEST_POOL_WEEKLY, QUESTS_WEEKLY_COUNT, week) } : weekly
  };
  if (needDaily || needWeekly) saveQuests(state);
  return state;
}

function saveQuests(state) {
  const daily = state && state.daily && Array.isArray(state.daily.items) ? state.daily : { key: '', items: [] };
  const weekly = state && state.weekly && Array.isArray(state.weekly.items) ? state.weekly : { key: '', items: [] };
  const payload = {
    daily: { key: String(daily.key || ''), items: daily.items },
    weekly: { key: String(weekly.key || ''), items: weekly.items }
  };
  const ok = safeSet(QUESTS_KEY, JSON.stringify(payload));
  if (!ok && typeof appLog === 'function') appLog('quests_save_failed', 'прогресс квестов не сохранён');
  return ok;
}

/* Импорт бэкапа: валидируем обе записи, мусор отбрасываем — период перероллится. */
function importQuests(raw) {
  const day = questDayKey();
  const week = questWeekKey();
  const daily = questPeriodFromRaw(raw && raw.daily, day);
  const weekly = questPeriodFromRaw(raw && raw.weekly, week);
  const state = {
    daily: daily.items.length ? daily : { key: day, items: questRollPeriod(QUEST_POOL_DAILY, QUESTS_DAILY_COUNT, day) },
    weekly: weekly.items.length ? weekly : { key: week, items: questRollPeriod(QUEST_POOL_WEEKLY, QUESTS_WEEKLY_COUNT, week) }
  };
  saveQuests(state);
  return state;
}

/* ---------- События ---------- */
function questGrantXp(quest) {
  if (!quest || quest.xpGiven) return false;
  quest.xpGiven = true;
  const xp = Math.max(0, Math.round(Number(quest.xp) || 0));
  if (!xp) return true;
  try {
    if (quest.discId && typeof addThemeXP === 'function') {
      const match = quest.match == null ? 'all' : quest.match;
      addThemeXP(quest.discId, match, xp, 'quest');
    } else if (typeof addQuestXP === 'function') {
      addQuestXP(xp);
    }
  } catch (e) {
    if (typeof appLog === 'function') appLog('quest_xp_error', e && e.message);
  }
  if (typeof showToast === 'function') showToast(`Квест выполнен: ${quest.title} +${xp} XP`);
  return true;
}

function checkDailyPerfect(state) {
  const items = state && state.daily ? state.daily.items : [];
  if (!items.length || !items.every(q => q.done)) return false;
  return typeof unlockAchievement === 'function' ? unlockAchievement('daily_perfect') : false;
}

function questEvent(type, n = 1, meta = {}) {
  const evtType = String(type == null ? '' : type);
  const step = Math.max(0, Math.floor(Number(n) || 0));
  if (!evtType || !step) return 0;
  const ctx = meta && typeof meta === 'object' ? meta : {};
  const hasDisc = ctx.discId != null && ctx.discId !== '';
  const matchRaw = Number(ctx.match);
  const hasMatch = ctx.match != null && ctx.match !== '' && Number.isInteger(matchRaw);
  const state = getQuests();
  let changed = false;
  let completed = 0;
  for (const period of [state.daily, state.weekly]) {
    for (const quest of period.items) {
      if (!quest || quest.type !== evtType || quest.done) continue;
      if (!quest.discId && hasDisc) quest.discId = String(ctx.discId);
      if (quest.match == null && hasMatch) quest.match = matchRaw;
      quest.progress = Math.min(quest.target, quest.progress + step);
      if (quest.progress >= quest.target) {
        quest.done = true;
        completed++;
        questGrantXp(quest);
      }
      changed = true;
    }
  }
  if (changed) saveQuests(state);
  if (completed) checkDailyPerfect(state);
  return completed;
}

/* ---------- UI ---------- */
function questNavigate(quest) {
  const nav = quest && quest.nav ? quest.nav : null;
  if (!nav) return;
  if (nav.focus) {
    if (typeof openPomodoroOverlay === 'function') openPomodoroOverlay();
    else if (typeof navigate === 'function') navigate('dashboard');
    return;
  }
  if (nav.view && typeof navigate === 'function') navigate(nav.view);
}

function questRow(quest, periodLabel) {
  const pct = Math.round(quest.progress / Math.max(1, quest.target) * 100);
  const row = el(`<div class="quest-row${quest.done ? ' done' : ''}" title="${escapeHtml(quest.title)}">
    <span class="icon quest-icon" data-icon="${quest.icon}"></span>
    <div class="quest-body">
      <div class="quest-title">${escapeHtml(quest.title)}${quest.done ? ' <span class="quest-done-mark">✓</span>' : ''}</div>
      <div class="quest-meta">${periodLabel} · ${quest.progress}/${quest.target} · +${quest.xp} XP</div>
      <div class="progressbar quest-bar"><div style="width:${pct}%"></div></div>
    </div>
  </div>`);
  row.addEventListener('click', () => questNavigate(quest));
  return row;
}

function renderQuestsCard() {
  const state = getQuests();
  const daily = state.daily.items;
  const weekly = state.weekly.items;
  if (!daily.length && !weekly.length) return null;
  const card = el(`<div class="dash-block dash-quests" id="dash-quests">
    <div class="dash-block-title"><span class="icon" data-icon="target"></span>Квесты</div>
  </div>`);
  if (daily.length) {
    card.appendChild(el('<div class="quest-period">Сегодня</div>'));
    for (const quest of daily) card.appendChild(questRow(quest, 'день'));
  }
  if (weekly.length) {
    card.appendChild(el('<div class="quest-period">На неделю</div>'));
    for (const quest of weekly) card.appendChild(questRow(quest, 'неделя'));
  }
  return card;
}