'use strict';

/* ================= Календарь: модель, даты, авто-распределение ================= */

/* Сроки этапов в store — числовые timestamp (ms), как их пишет план.
   Вся логика календаря работает в локальных ключах дня, а на границе
   преобразует их через dayStartTs/dayEndTs. toISOString() не используется:
   он даёт UTC и ломает полночь. */
const CALENDAR_SETTINGS_KEY = 'calendar_settings';
const CALENDAR_UNDO_LIMIT = 20;
const CALENDAR_COLORS = ['#6c8cff', '#4ade80', '#fbbf24', '#f472b6', '#38bdf8', '#a78bfa', '#fb923c', '#2dd4bf'];
const CALENDAR_DOW = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const CALENDAR_MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const CALENDAR_MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

const DEFAULT_CALENDAR_SETTINGS = {
  firstDayOfWeek: 1,
  showCompleted: true,
  workdays: [1, 2, 3, 4, 5],
  defaultStageDays: 3,
  dayCapacity: 3,
  skipWeekendsInAuto: true,
  viewMode: 'week'
};

let calendarUndoStack = [];

/* Единая точка «сегодня» — тесты могут подменить её так же, как pomodoroNow */
function calendarToday() { return Date.now(); }

function calendarClampInt(value, min, max, fallback) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function calendarNormWorkdays(list) {
  const raw = Array.isArray(list) ? list : [];
  const out = [];
  for (const value of raw) {
    const n = Number(value);
    if (Number.isInteger(n) && n >= 0 && n <= 6 && !out.includes(n)) out.push(n);
  }
  return out.length ? out.sort((a, b) => a - b) : [...DEFAULT_CALENDAR_SETTINGS.workdays];
}

function parseDayKey(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value == null ? '' : value).trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], day = +m[3];
  const d = new Date(y, mo - 1, day);
  d.setHours(0, 0, 0, 0);
  if (d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== day) return null;
  return d;
}

/* Date → локальная полночь; принимает Date, ms, ключ дня или null */
function calendarDate(value) {
  if (value == null) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  if (typeof value === 'string') return parseDayKey(value);
  const d = new Date(Number(value));
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function dayKey(value) {
  const d = calendarDate(value);
  if (!d) return '';
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function dayStartTs(value) {
  const d = calendarDate(value);
  return d ? d.getTime() : null;
}

function dayEndTs(value) {
  const d = calendarDate(value);
  if (!d) return null;
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

function addDays(value, n) {
  const d = calendarDate(value);
  if (!d) return null;
  d.setDate(d.getDate() + Math.round(Number(n) || 0));
  return d;
}

function isWorkday(value, workdays) {
  const d = calendarDate(value);
  if (!d) return false;
  return calendarNormWorkdays(workdays).includes(d.getDay());
}

function nextWorkday(value, workdays) {
  let d = addDays(value, 1);
  if (!d) return null;
  const wd = calendarNormWorkdays(workdays);
  let guard = 0;
  while (!wd.includes(d.getDay()) && guard++ < 21) d = addDays(d, 1);
  return d;
}

/* n — сколько рабочих дней прибавить. Если старт выходной, сначала сдвигаем на рабочий. */
function addWorkDays(value, n, workdays) {
  let d = calendarDate(value);
  if (!d) return null;
  const wd = calendarNormWorkdays(workdays);
  while (!wd.includes(d.getDay())) d = addDays(d, 1);
  let steps = Math.max(0, Math.round(Number(n) || 0));
  let guard = 0;
  while (steps > 0 && guard++ < 4000) {
    d = addDays(d, 1);
    if (wd.includes(d.getDay())) steps--;
  }
  return d;
}

/* Количество рабочих дней в отрезке включительно */
function workdayCount(from, to, workdays) {
  let d = calendarDate(from);
  const end = calendarDate(to);
  if (!d || !end || d > end) return 0;
  const wd = calendarNormWorkdays(workdays);
  let count = 0, guard = 0;
  while (d <= end && guard++ < 4000) {
    if (wd.includes(d.getDay())) count++;
    d = addDays(d, 1);
  }
  return count;
}

/* Календарные дни включительно — без Date-арифметики на 86400000 (DST) */
function calendarDayCount(from, to) {
  let d = calendarDate(from);
  const end = calendarDate(to);
  if (!d || !end || d > end) return 0;
  let count = 0, guard = 0;
  while (d <= end && guard++ < 4000) {
    count++;
    d = addDays(d, 1);
  }
  return count;
}

function getWeekStart(value, firstDay) {
  const d = calendarDate(value);
  if (!d) return null;
  const fd = firstDay === 0 ? 0 : 1;
  const diff = (d.getDay() - fd + 7) % 7;
  return addDays(d, -diff);
}

function getWeekDays(weekStart) {
  const start = calendarDate(weekStart);
  if (!start) return [];
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

function getMonthGrid(year, month, firstDay) {
  const y = Number(year), m = Number(month);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 0 || m > 11) return [];
  const first = new Date(y, m, 1);
  const gridStart = getWeekStart(first, firstDay);
  return Array.from({ length: 42 }, (_, i) => {
    const date = addDays(gridStart, i);
    return { date, key: dayKey(date), inMonth: date.getMonth() === m };
  });
}

/* ================= Настройки ================= */

function getCalendarSettings() {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(CALENDAR_SETTINGS_KEY) || '{}') || {}; } catch { raw = {}; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) raw = {};
  const base = DEFAULT_CALENDAR_SETTINGS;
  return {
    firstDayOfWeek: raw.firstDayOfWeek === 0 ? 0 : 1,
    showCompleted: typeof raw.showCompleted === 'boolean' ? raw.showCompleted : base.showCompleted,
    workdays: calendarNormWorkdays(raw.workdays),
    defaultStageDays: calendarClampInt(raw.defaultStageDays, 1, 60, base.defaultStageDays),
    dayCapacity: calendarClampInt(raw.dayCapacity, 1, 50, base.dayCapacity),
    skipWeekendsInAuto: typeof raw.skipWeekendsInAuto === 'boolean' ? raw.skipWeekendsInAuto : base.skipWeekendsInAuto,
    viewMode: raw.viewMode === 'month' ? 'month' : 'week'
  };
}

function setCalendarSettings(patch) {
  const next = { ...getCalendarSettings(), ...(patch && typeof patch === 'object' ? patch : {}) };
  safeSet(CALENDAR_SETTINGS_KEY, JSON.stringify(next));
  return getCalendarSettings();
}

/* ================= Этапы ================= */

function stageStarted(item) {
  if (!item) return false;
  if (Number(item.attempts) > 0) return true;
  const lesson = item.lesson;
  if (!lesson || typeof lesson !== 'object') return false;
  return !!(lesson.material || lesson.tasks || lesson.cards);
}

function stageDueKey(item) {
  const ts = item ? Number(item.dueDate) : NaN;
  return Number.isFinite(ts) && ts > 0 ? dayKey(ts) : null;
}

/* Дата открытия этапа: явная unlockDate или следующий день после срока предыдущего */
function stageUnlockKey(d, item) {
  if (!d || !d.plan || !Array.isArray(d.plan.items) || !item) return null;
  const items = d.plan.items;
  const idx = items.findIndex(x => x === item || x.id === item.id);
  const explicit = Number(item.unlockDate);
  if (idx > 0 && Number.isFinite(explicit) && explicit > 0) return dayKey(explicit);
  if (idx <= 0) return null;
  const prevDue = Number(items[idx - 1].dueDate);
  if (!Number.isFinite(prevDue) || prevDue <= 0) return null;
  const next = addDays(dayKey(prevDue), 1);
  const ownDue = Number(item.dueDate);
  if (Number.isFinite(ownDue) && ownDue > 0 && ownDue < dayStartTs(next)) return dayKey(ownDue);
  return dayKey(next);
}

function collectStageEntries(opts = {}) {
  const list = store.disciplines;
  const out = [];
  const discFilter = opts.discId && opts.discId !== 'all' ? opts.discId : null;
  list.forEach((d, di) => {
    if (!d || !d.plan || !Array.isArray(d.plan.items)) return;
    if (discFilter && d.id !== discFilter) return;
    d.plan.items.forEach((item, idx) => {
      if (!item || !item.id) return;
      const completed = item.status === 'done';
      if (opts.includeCompleted === false && completed) return;
      const dueTs = Number(item.dueDate);
      const hasDue = Number.isFinite(dueTs) && dueTs > 0;
      if (opts.withDue === true && !hasDue) return;
      const unlockKey = stageUnlockKey(d, item);
      out.push({
        discId: d.id,
        discName: d.name,
        stageId: item.id,
        title: item.title || 'Этап',
        description: item.description || '',
        dueDate: hasDue ? dueTs : null,
        dueKey: hasDue ? dayKey(dueTs) : null,
        unlockDate: Number.isFinite(Number(item.unlockDate)) && Number(item.unlockDate) > 0 ? Number(item.unlockDate) : null,
        unlockKey,
        completed,
        frozen: typeof isDisciplineFrozen === 'function' && isDisciplineFrozen(d),
        started: stageStarted(item),
        color: CALENDAR_COLORS[di % CALENDAR_COLORS.length],
        order: idx,
        item
      });
    });
  });
  return out;
}

function calendarSortEntries(a, b) {
  if (a.discId !== b.discId) return 0;
  return a.order - b.order;
}

function getStagesForDay(key) {
  return collectStageEntries().filter(e => e.dueKey === key).sort(calendarSortEntries);
}

function getUndatedStages(opts = {}) {
  return collectStageEntries(opts).filter(e => !e.dueKey);
}

function getWeekLoad(weekStart) {
  const settings = getCalendarSettings();
  const start = getWeekStart(weekStart, settings.firstDayOfWeek);
  const entries = collectStageEntries();
  const days = getWeekDays(start).map(date => {
    const key = dayKey(date);
    const dayEntries = entries.filter(e => e.dueKey === key);
    const open = dayEntries.filter(e => !e.completed).length;
    return {
      key,
      date,
      count: dayEntries.length,
      open,
      capacity: settings.dayCapacity,
      overload: open > settings.dayCapacity
    };
  });
  return { weekStart: dayKey(start), days, capacity: settings.dayCapacity };
}

function getMonthLoad(year, month) {
  const settings = getCalendarSettings();
  const entries = collectStageEntries();
  const grid = getMonthGrid(year, month, settings.firstDayOfWeek);
  const days = grid.map(cell => {
    const dayEntries = entries.filter(e => e.dueKey === cell.key);
    const open = dayEntries.filter(e => !e.completed).length;
    return {
      key: cell.key,
      date: cell.date,
      inMonth: cell.inMonth,
      count: dayEntries.length,
      open,
      capacity: settings.dayCapacity,
      overload: open > settings.dayCapacity
    };
  });
  return { year, month, days, capacity: settings.dayCapacity, grid };
}

function countOverdueStages() {
  const today = dayKey(calendarToday());
  return collectStageEntries({ includeCompleted: false }).filter(e => e.dueKey && !e.frozen && e.dueKey < today).length;
}

/* Просрочки как путь возврата: штраф пересчитывается из живого списка, а не копится.
   Закрыл этап — он выпал из списка, и 15 XP штрафа снимается. */
function computeXpPenalty() {
  const today = dayKey(calendarToday());
  const unit = typeof OVERDUE_XP_PENALTY === 'number' ? OVERDUE_XP_PENALTY : 15;
  const list = collectStageEntries({ includeCompleted: false })
    .filter(e => e && !e.frozen && e.dueKey && today && e.dueKey < today && !(e.item && e.item.overdueClosed))
    .sort((a, b) => ((a.dueDate || 0) - (b.dueDate || 0)) || a.order - b.order);
  return { count: list.length, penalty: list.length * unit, list };
}

function getOverduePenalties() {
  return computeXpPenalty();
}

/* Отметка «просроченный этап закрыт»: идемпотентно, плюс счётчик в профиле. */
function markOverdueRecovered(item) {
  if (!item || item.overdueClosed) return false;
  item.overdueClosed = true;
  try {
    const s = getAch();
    s.overdueRecoveredCount = Math.max(0, Math.floor(Number(s.overdueRecoveredCount) || 0)) + 1;
    saveAch(s);
  } catch { /* достижения недоступны — флаг всё равно важен */ }
  return true;
}

/* Разовый бонус за закрытие просроченного этапа; XP начисляет вызывающий. */
function markComebackBonus(item) {
  if (!item || item.comebackBonusGiven) return false;
  item.comebackBonusGiven = true;
  return true;
}

/* ================= Сдвиг срока и каскад ================= */

function recomputeUnlockChain(disc) {
  const byId = typeof disc === 'string';
  const d = byId ? getDiscipline(disc) : disc;
  if (!d || !d.plan || !Array.isArray(d.plan.items)) return null;
  const items = d.plan.items;
  items.forEach((item, idx) => {
    if (idx === 0) { item.unlockDate = null; return; }
    const prevDue = Number(items[idx - 1].dueDate);
    if (!Number.isFinite(prevDue) || prevDue <= 0) { item.unlockDate = null; return; }
    const nextStart = dayStartTs(dayKey(addDays(dayKey(prevDue), 1)));
    const ownDue = Number(item.dueDate);
    item.unlockDate = Number.isFinite(ownDue) && ownDue > 0 ? Math.min(nextStart, ownDue) : nextStart;
  });
  if (byId) saveDiscipline(d);
  return d;
}

function pushCalendarUndo(d) {
  if (!d || !d.plan || !Array.isArray(d.plan.items)) return;
  calendarUndoStack.push({
    discId: d.id,
    at: calendarToday(),
    items: d.plan.items.map(i => ({ id: i.id, dueDate: i.dueDate, unlockDate: i.unlockDate }))
  });
  while (calendarUndoStack.length > CALENDAR_UNDO_LIMIT) calendarUndoStack.shift();
}

function calendarUndoDepth() { return calendarUndoStack.length; }

function undoLastCalendarChange() {
  const snap = calendarUndoStack.pop();
  if (!snap) return false;
  const d = getDiscipline(snap.discId);
  if (!d || !d.plan || !Array.isArray(d.plan.items)) return false;
  const byId = new Map(snap.items.map(x => [x.id, x]));
  for (const item of d.plan.items) {
    const old = byId.get(item.id);
    if (!old) continue;
    item.dueDate = old.dueDate;
    item.unlockDate = old.unlockDate;
  }
  saveDiscipline(d);
  if (typeof refreshCalendarRelated === 'function') refreshCalendarRelated();
  return true;
}

/* Чистый расчёт переноса: проверки + изменения, без записи */
function planStageMove(discId, stageId, targetKey, opts = {}) {
  const d = getDiscipline(discId);
  if (!d || !d.plan || !Array.isArray(d.plan.items) || !d.plan.items.length) {
    return { ok: false, error: 'План не найден', changes: [], affected: [] };
  }
  if (typeof isDisciplineFrozen === 'function' && isDisciplineFrozen(d)) {
    return { ok: false, error: 'Курс заморожен: изменение сроков недоступно до разморозки', changes: [], affected: [] };
  }
  const items = d.plan.items;
  const idx = items.findIndex(i => i.id === stageId);
  if (idx < 0) return { ok: false, error: 'Этап не найден', changes: [], affected: [] };
  const item = items[idx];
  if (item.status === 'done') {
    return { ok: false, error: 'Завершённый этап нельзя перенести', changes: [], affected: [] };
  }
  const target = parseDayKey(targetKey);
  if (!target) return { ok: false, error: 'Некорректная дата', changes: [], affected: [] };
  const toKey = dayKey(target);
  const today = dayKey(calendarToday());
  if (opts.allowPast !== true && toKey < today) {
    return { ok: false, error: 'Нельзя поставить срок в прошлое', changes: [], affected: [] };
  }
  const lockOn = !(d.settings && d.settings.lockStages === false);
  if (lockOn) {
    const unlockKey = stageUnlockKey(d, item);
    if (unlockKey && toKey < unlockKey) {
      return { ok: false, error: 'Срок не может быть раньше даты открытия этапа', changes: [], affected: [] };
    }
  }

  const changes = [{
    stageId: item.id,
    title: item.title || 'Этап',
    from: stageDueKey(item),
    to: toKey,
    dueTs: dayEndTs(toKey),
    moved: true
  }];
  const affected = [];
  let prevDue = dayEndTs(toKey);

  for (let j = idx + 1; j < items.length; j++) {
    const next = items[j];
    const nextDue = Number(next.dueDate);
    if (next.status === 'done') {
      /* Завершённые этапы заморожены: каскад через них не идёт, но цепочка опирается на их срок */
      if (Number.isFinite(nextDue) && nextDue > 0) prevDue = nextDue;
      continue;
    }
    if (!Number.isFinite(nextDue) || nextDue <= 0) {
      /* Этап без срока не участвует в цепочке */
      continue;
    }
    const unlockKey = dayKey(addDays(dayKey(prevDue), 1));
    const unlockTs = dayStartTs(unlockKey);
    if (nextDue >= unlockTs) {
      prevDue = nextDue;
      continue;
    }
    const newDue = dayEndTs(unlockKey);
    changes.push({
      stageId: next.id,
      title: next.title || 'Этап',
      from: dayKey(nextDue),
      to: unlockKey,
      dueTs: newDue,
      moved: false
    });
    affected.push(next);
    prevDue = newDue;
  }

  return { ok: true, error: null, disc: d, item, changes, affected };
}

function applyStageChanges(discId, changes) {
  const d = getDiscipline(discId);
  if (!d || !d.plan || !Array.isArray(d.plan.items)) return false;
  if (typeof isDisciplineFrozen === 'function' && isDisciplineFrozen(d)) return false;
  pushCalendarUndo(d);
  const byId = new Map(d.plan.items.map(i => [i.id, i]));
  for (const ch of changes) {
    const item = byId.get(ch.stageId);
    if (!item || item.status === 'done') continue;
    const ts = Number(ch.dueTs);
    item.dueDate = Number.isFinite(ts) ? ts : dayEndTs(ch.to);
  }
  recomputeUnlockChain(d);
  saveDiscipline(d);
  return true;
}

/* Публичная точка: валидация → (подтверждение каскада) → запись → обновление UI */
function setStageDueDate(discId, stageId, targetKey, opts = {}) {
  const plan = planStageMove(discId, stageId, targetKey, opts);
  if (!plan.ok) {
    appLog('calendar_error', `${discId}/${stageId}: ${plan.error}`);
    if (opts.silent !== true && typeof calendarToast === 'function') calendarToast(plan.error, null, 'bad');
    return plan;
  }
  if (plan.affected.length && opts.confirmed !== true) {
    const names = plan.affected.map(x => x.title || 'Этап').slice(0, 5).join(', ');
    const more = plan.affected.length > 5 ? ` и ещё ${plan.affected.length - 5}` : '';
    if (typeof showConfirmModal !== 'function') return plan;
    showConfirmModal(
      'Сдвинуть следующие этапы?',
      `Чтобы сохранить порядок, сроки сдвинутся: ${names}${more}. Всего этапов: ${plan.affected.length + 1}.`,
      () => {
        applyStageChanges(discId, plan.changes);
        if (typeof refreshCalendarRelated === 'function') refreshCalendarRelated();
        if (typeof calendarToast === 'function') calendarToast(`Срок обновлён, сдвинуто этапов: ${plan.affected.length + 1}`, true);
      }
    );
    return { ok: true, pending: true, error: null, changes: plan.changes, affected: plan.affected };
  }
  applyStageChanges(discId, plan.changes);
  if (typeof refreshCalendarRelated === 'function') refreshCalendarRelated();
  if (typeof calendarToast === 'function') {
    const moved = plan.changes.length;
    calendarToast(moved > 1 ? `Срок обновлён, сдвинуто этапов: ${moved}` : 'Срок обновлён', true);
  }
  return { ok: true, error: null, changes: plan.changes, affected: plan.affected };
}

/* ================= Авто-распределение ================= */

function autoDistributePlan(discId, opts = {}) {
  const d = getDiscipline(discId);
  if (!d || !d.plan || !Array.isArray(d.plan.items) || !d.plan.items.length) {
    return { ok: false, error: 'В плане нет этапов', changes: [], warnings: [] };
  }
  if (typeof isDisciplineFrozen === 'function' && isDisciplineFrozen(d)) {
    return { ok: false, error: 'Курс заморожен: авто-распределение недоступно до разморозки', changes: [], warnings: [] };
  }
  const settings = getCalendarSettings();
  const workdays = calendarNormWorkdays(opts.workdays || settings.workdays);
  const skipWeekends = opts.skipWeekends != null ? !!opts.skipWeekends : settings.skipWeekendsInAuto;
  const keepStarted = !!opts.keepStarted;
  const mode = opts.mode === 'byFinish' ? 'byFinish' : 'byDuration';
  const capacity = calendarClampInt(opts.capacity != null ? opts.capacity : settings.dayCapacity, 1, 50, settings.dayCapacity);
  const items = d.plan.items;

  const frozen = new Set();
  for (const item of items) {
    if (item.status === 'done' || (keepStarted && stageStarted(item))) frozen.add(item.id);
  }
  const free = items.filter(i => !frozen.has(i.id));
  if (!free.length) return { ok: false, error: 'Все этапы уже завершены', changes: [], warnings: [] };

  const todayKeyStr = dayKey(calendarToday());
  const explicitStart = parseDayKey(opts.startDate);
  let start = explicitStart || parseDayKey(todayKeyStr);
  if (!start) return { ok: false, error: 'Некорректная дата старта', changes: [], warnings: [] };
  if (skipWeekends) {
    let guard = 0;
    while (!workdays.includes(start.getDay()) && guard++ < 21) start = addDays(start, 1);
  }
  if (!explicitStart && !skipWeekends && dayKey(start) < todayKeyStr) start = parseDayKey(todayKeyStr);

  /* Якорь: последний замороженный этап перед первым незамороженным */
  const firstFreeIdx = items.findIndex(i => !frozen.has(i.id));
  let anchorDue = null;
  for (let i = 0; i < firstFreeIdx; i++) {
    const ts = Number(items[i].dueDate);
    if (Number.isFinite(ts) && ts > 0) anchorDue = ts;
  }

  let cursor = start;
  if (anchorDue != null) {
    const minCursor = parseDayKey(dayKey(addDays(dayKey(anchorDue), 1)));
    if (minCursor && cursor < minCursor) cursor = minCursor;
  }

  const finish = parseDayKey(opts.finishDate);
  let per = calendarClampInt(opts.stageDays != null ? opts.stageDays : settings.defaultStageDays, 1, 60, settings.defaultStageDays);
  const warnings = [];

  if (mode === 'byFinish') {
    if (!finish) return { ok: false, error: 'Укажите дату финиша', changes: [], warnings: [] };
    if (finish < cursor) return { ok: false, error: 'Дата финиша раньше даты старта', changes: [], warnings: [] };
    const span = skipWeekends
      ? workdayCount(cursor, finish, workdays)
      : calendarDayCount(cursor, finish);
    per = Math.floor(span / free.length);
    if (per < 1) return { ok: false, error: 'На этапы не хватает дней до финиша', changes: [], warnings: [] };
  }

  /* Занятость дней: все дисциплины; сдвигаемые этапы этой дисциплины не считаются */
  const moving = new Set(free.map(i => i.id));
  const load = new Map();
  for (const e of collectStageEntries()) {
    if (!e.dueKey) continue;
    if (e.discId === d.id && moving.has(e.stageId)) continue;
    load.set(e.dueKey, (load.get(e.dueKey) || 0) + 1);
  }

  let prevDue = anchorDue;
  let lastKey = null;
  const changes = [];

  for (const item of free) {
    let dueDate = skipWeekends ? addWorkDays(cursor, per - 1, workdays) : addDays(cursor, per - 1);
    if (!dueDate) return { ok: false, error: 'Не удалось рассчитать даты', changes: [], warnings: [] };

    if (prevDue != null) {
      const unlockKey = dayKey(addDays(dayKey(prevDue), 1));
      if (dayKey(dueDate) < unlockKey) dueDate = parseDayKey(unlockKey);
    }

    let guard = 0;
    while ((load.get(dayKey(dueDate)) || 0) >= capacity && guard++ < 999) {
      dueDate = skipWeekends ? nextWorkday(dueDate, workdays) : addDays(dueDate, 1);
    }

    const key = dayKey(dueDate);
    if (!key || (lastKey && key <= lastKey)) {
      return { ok: false, error: 'Не удалось сохранить порядок этапов', changes: [], warnings: [] };
    }
    lastKey = key;
    load.set(key, (load.get(key) || 0) + 1);
    prevDue = dayEndTs(key);
    cursor = parseDayKey(dayKey(addDays(dueDate, 1)));
    changes.push({ stageId: item.id, title: item.title || 'Этап', from: stageDueKey(item), to: key, dueTs: dayEndTs(key) });
  }

  if (mode === 'byFinish' && finish && lastKey && lastKey > dayKey(finish)) {
    warnings.push(`Последний этап выходит за дату финиша (${dayKey(finish)})`);
  }

  return { ok: true, error: null, changes, warnings, per };
}

function applyAutoDistribute(discId, changes) {
  const d = getDiscipline(discId);
  if (!d || !d.plan || !Array.isArray(changes) || !changes.length) {
    return { ok: false, error: 'Нет изменений' };
  }
  if (typeof isDisciplineFrozen === 'function' && isDisciplineFrozen(d)) {
    return { ok: false, error: 'Курс заморожен: авто-распределение недоступно до разморозки' };
  }
  pushCalendarUndo(d);
  const byId = new Map(d.plan.items.map(i => [i.id, i]));
  let applied = 0;
  for (const ch of changes) {
    const item = byId.get(ch.stageId);
    if (!item || item.status === 'done') continue;
    const ts = Number(ch.dueTs);
    item.dueDate = Number.isFinite(ts) ? ts : dayEndTs(ch.to);
    applied++;
  }
  recomputeUnlockChain(d);
  saveDiscipline(d);
  appLog('calendar_auto', `План «${d.name}»: распределено этапов — ${applied}`);
  if (applied > 0 && typeof unlockAchievement === 'function') unlockAchievement('planner');
  if (typeof refreshCalendarRelated === 'function') refreshCalendarRelated();
  if (typeof calendarToast === 'function') calendarToast(`План распределён: ${applied} этапов`, true);
  return { ok: true, applied };
}

/* «Ровный ритм»: последняя полностью истёкшая неделя закрыта целиком */
function checkCalendarAchievements(reference) {
  const settings = getCalendarSettings();
  const today = calendarDate(reference != null ? reference : calendarToday());
  if (!today) return false;
  const weekStart = getWeekStart(today, settings.firstDayOfWeek);
  const prevStart = addDays(weekStart, -7);
  const fromKey = dayKey(prevStart);
  const toKey = dayKey(addDays(prevStart, 6));
  const entries = collectStageEntries().filter(e => e.dueKey && e.dueKey >= fromKey && e.dueKey <= toKey);
  if (entries.length < 3) return false;
  if (!entries.every(e => e.completed)) return false;
  if (typeof unlockAchievement !== 'function') return false;
  return unlockAchievement('steady_rhythm');
}