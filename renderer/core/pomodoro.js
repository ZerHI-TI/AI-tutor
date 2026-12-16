'use strict';

/* ================= Pomodoro: состояние, сессии, статистика ================= */
const POMODORO_SESSIONS_KEY = 'pomodoro_sessions';
const POMODORO_STATE_KEY = 'pomodoro_state';
const POMODORO_SETTINGS_KEY = 'pomodoro_settings';
const POMODORO_SESSIONS_LIMIT = 5000;
const POMODORO_SESSIONS_DAYS = 365;
const POMODORO_TICK_MS = 250;

const POMODORO_MODES = {
  focus: { label: 'Фокус', setting: 'focusMin' },
  short: { label: 'Короткий перерыв', setting: 'shortMin' },
  long: { label: 'Длинный перерыв', setting: 'longMin' }
};

const POMODORO_LIMITS = {
  focusMin: [1, 120],
  shortMin: [1, 60],
  longMin: [1, 90],
  longEvery: [2, 8],
  dailyGoalSessions: [1, 20]
};

const POMODORO_DEFAULTS = {
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  longEvery: 4,
  autoStartBreak: true,
  autoStartFocus: false,
  sound: true,
  notify: true,
  dailyGoalSessions: 4
};

const POMODORO_BOOL_KEYS = ['autoStartBreak', 'autoStartFocus', 'sound', 'notify'];

function pomodoroClamp(value, min, max, fallback) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function pomodoroMergeSettings(raw) {
  const out = { ...POMODORO_DEFAULTS };
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  for (const [key, [min, max]] of Object.entries(POMODORO_LIMITS)) {
    if (src[key] == null || src[key] === '') continue;
    out[key] = pomodoroClamp(src[key], min, max, POMODORO_DEFAULTS[key]);
  }
  for (const key of POMODORO_BOOL_KEYS) {
    if (typeof src[key] === 'boolean') out[key] = src[key];
  }
  return out;
}

function getPomodoroSettings() {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(POMODORO_SETTINGS_KEY) || '{}'); } catch { raw = {}; }
  return pomodoroMergeSettings(raw);
}

function pomodoroPlannedSec(mode, settings) {
  const s = settings || getPomodoroSettings();
  const meta = POMODORO_MODES[mode] || POMODORO_MODES.focus;
  const min = pomodoroClamp(s[meta.setting], POMODORO_LIMITS[meta.setting][0], POMODORO_LIMITS[meta.setting][1], POMODORO_DEFAULTS[meta.setting]);
  return min * 60;
}

function savePomodoroSettings(patch) {
  const current = getPomodoroSettings();
  const next = pomodoroMergeSettings({ ...current, ...(patch && typeof patch === 'object' ? patch : {}) });
  safeSet(POMODORO_SETTINGS_KEY, JSON.stringify(next));
  if (pomodoroState.status === 'idle') {
    const planned = pomodoroPlannedSec(pomodoroState.mode, next);
    if (pomodoroState.plannedSec !== planned || pomodoroState.remainingSec !== planned) {
      pomodoroState = { ...pomodoroState, plannedSec: planned, remainingSec: planned };
      pomodoroSaveState();
    }
  }
  pomodoroEmit('state');
  return next;
}

function resetPomodoroSettings() {
  safeSet(POMODORO_SETTINGS_KEY, JSON.stringify({ ...POMODORO_DEFAULTS }));
  if (pomodoroState.status === 'idle') {
    const planned = pomodoroPlannedSec(pomodoroState.mode);
    pomodoroState = { ...pomodoroState, plannedSec: planned, remainingSec: planned };
    pomodoroSaveState();
  }
  pomodoroEmit('state');
  return getPomodoroSettings();
}

/* ---------- Время и контекст ---------- */
function pomodoroNow() { return Date.now(); }

function pomodoroDateKey(ts) {
  const d = new Date(Number(ts) || pomodoroNow());
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function pomodoroSessionDateKey(session) {
  if (!session) return pomodoroDateKey(pomodoroNow());
  const start = pomodoroDateKey(session.startedAt);
  const end = pomodoroDateKey(session.endedAt);
  return start === end ? end : start;
}

function pomodoroDefaultCtx() {
  return { label: null, discId: null, projectId: null, bookId: null };
}

function pomodoroMergeCtx(base, ctx) {
  const out = { ...pomodoroDefaultCtx(), ...(base || {}) };
  if (!ctx || typeof ctx !== 'object') return out;
  for (const key of ['label', 'discId', 'projectId', 'bookId']) {
    if (!Object.prototype.hasOwnProperty.call(ctx, key)) continue;
    const value = ctx[key];
    out[key] = value == null || value === '' ? null : String(value);
  }
  if (out.label && out.label.length > 200) out.label = out.label.slice(0, 200);
  return out;
}

function pomodoroCurrentContext() {
  try {
    if (typeof current === 'undefined' || !current) return {};
    if (current.type === 'discipline' && current.discId) return { discId: current.discId };
    if (current.type === 'project' && current.projectId) return { projectId: current.projectId };
    if (current.type === 'book' && current.bookId) return { bookId: current.bookId };
  } catch { /* навигация недоступна */ }
  return {};
}

/* ---------- Состояние ---------- */
function pomodoroDefaultState(settings) {
  const s = settings || getPomodoroSettings();
  const planned = pomodoroPlannedSec('focus', s);
  return {
    status: 'idle',
    mode: 'focus',
    plannedSec: planned,
    remainingSec: planned,
    endsAt: null,
    startedAt: null,
    cycleIndex: 0,
    ctx: pomodoroDefaultCtx(),
    interruptions: 0
  };
}

let pomodoroState = pomodoroDefaultState();
let pomodoroTickerStarted = false;
let pomodoroRestoreNotice = null;
const pomodoroListeners = new Set();

function pomodoroGetState() {
  return { ...pomodoroState, ctx: { ...pomodoroState.ctx } };
}

function pomodoroSaveState() {
  safeSet(POMODORO_STATE_KEY, JSON.stringify(pomodoroState));
}

function pomodoroEmit(type, data) {
  for (const listener of [...pomodoroListeners]) {
    try { listener(type, data); } catch (e) { appLog('pomodoro_ui', e && e.message ? e.message : String(e)); }
  }
}

function pomodoroSubscribe(listener) {
  if (typeof listener !== 'function') return () => {};
  pomodoroListeners.add(listener);
  return () => pomodoroListeners.delete(listener);
}

function pomodoroSetContext(ctx) {
  pomodoroState = { ...pomodoroState, ctx: pomodoroMergeCtx(pomodoroState.ctx, ctx) };
  pomodoroSaveState();
  pomodoroEmit('state');
  return pomodoroGetState();
}

function pomodoroSanitizeState(raw) {
  const settings = getPomodoroSettings();
  const base = pomodoroDefaultState(settings);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const mode = Object.prototype.hasOwnProperty.call(POMODORO_MODES, raw.mode) ? raw.mode : 'focus';
  const status = ['idle', 'running', 'paused'].includes(raw.status) ? raw.status : 'idle';
  const fallbackPlanned = pomodoroPlannedSec(mode, settings);
  const plannedSec = pomodoroClamp(raw.plannedSec, 1, 12 * 3600, fallbackPlanned);
  const remainingSec = pomodoroClamp(raw.remainingSec, 0, plannedSec, plannedSec);
  const endsAt = Number(raw.endsAt) > 0 ? Number(raw.endsAt) : null;
  const startedAt = Number(raw.startedAt) > 0 ? Number(raw.startedAt) : null;
  const cycleIndex = pomodoroClamp(raw.cycleIndex, 0, settings.longEvery, 0);
  const state = {
    status,
    mode,
    plannedSec,
    remainingSec,
    endsAt: status === 'running' ? endsAt : null,
    startedAt,
    cycleIndex,
    ctx: pomodoroMergeCtx(null, raw.ctx),
    interruptions: Math.max(0, Math.round(Number(raw.interruptions) || 0))
  };
  if (state.status === 'running' && !state.endsAt) {
    state.status = 'paused';
    state.remainingSec = Math.max(1, remainingSec);
  }
  if (state.status !== 'idle' && !state.startedAt) {
    state.startedAt = pomodoroNow() - Math.max(0, state.plannedSec - state.remainingSec) * 1000;
  }
  return state;
}

function pomodoroRestore() {
  pomodoroRestoreNotice = null;
  let raw = null;
  let broken = false;
  try {
    const text = localStorage.getItem(POMODORO_STATE_KEY);
    if (text) raw = JSON.parse(text);
  } catch { broken = true; }

  if (broken) {
    appLog('pomodoro_state', 'Битый JSON в pomodoro_state — таймер сброшен');
    pomodoroState = pomodoroDefaultState();
    pomodoroSaveState();
    pomodoroEmit('state');
    return { restored: false, completed: false, notice: null };
  }

  const state = pomodoroSanitizeState(raw);
  pomodoroState = state;

  if (state.status === 'running') {
    const now = pomodoroNow();
    if (state.endsAt > now) {
      state.remainingSec = Math.max(1, Math.ceil((state.endsAt - now) / 1000));
      pomodoroSaveState();
      pomodoroEmit('state');
      return { restored: true, completed: false, notice: null };
    }
    const record = pomodoroBuildSession(state, state.endsAt || now, {
      completed: true,
      actualSec: state.plannedSec
    });
    pomodoroLogSession(record);
    const next = pomodoroNextMode(state.mode, state.cycleIndex, getPomodoroSettings());
    pomodoroSetIdle(next.mode, next.cycleIndex, state.ctx);
    pomodoroSaveState();
    pomodoroRestoreNotice = {
      title: 'Фокус завершён',
      body: 'Сессия завершилась, пока приложение было закрыто'
    };
    pomodoroEmit('complete', { record, restored: true });
    return { restored: true, completed: true, notice: pomodoroRestoreNotice };
  }

  if (state.status === 'paused') {
    pomodoroSaveState();
    pomodoroEmit('state');
    return { restored: true, completed: false, notice: null };
  }

  state.plannedSec = pomodoroPlannedSec(state.mode);
  state.remainingSec = state.plannedSec;
  pomodoroState = state;
  return { restored: false, completed: false, notice: null };
}

function pomodoroTakeRestoreNotice() {
  const notice = pomodoroRestoreNotice;
  pomodoroRestoreNotice = null;
  return notice;
}

function pomodoroSetIdle(mode, cycleIndex, ctx) {
  const settings = getPomodoroSettings();
  const planned = pomodoroPlannedSec(mode, settings);
  pomodoroState = {
    status: 'idle',
    mode,
    plannedSec: planned,
    remainingSec: planned,
    endsAt: null,
    startedAt: null,
    cycleIndex: pomodoroClamp(cycleIndex, 0, settings.longEvery, 0),
    ctx: ctx ? pomodoroMergeCtx(ctx) : pomodoroMergeCtx(pomodoroState.ctx),
    interruptions: 0
  };
}

/* ---------- Машина состояний ---------- */
function pomodoroStart(ctx) {
  if (pomodoroState.status === 'running') return pomodoroGetState();
  if (pomodoroState.status === 'paused') return pomodoroResume();
  const settings = getPomodoroSettings();
  const planned = pomodoroPlannedSec(pomodoroState.mode, settings);
  const context = ctx === undefined ? pomodoroCurrentContext() : ctx;
  const now = pomodoroNow();
  pomodoroState = {
    ...pomodoroState,
    status: 'running',
    plannedSec: planned,
    remainingSec: planned,
    endsAt: now + planned * 1000,
    startedAt: now,
    interruptions: 0,
    ctx: pomodoroMergeCtx(pomodoroState.ctx, context)
  };
  pomodoroEnsureAudio();
  pomodoroEnsureTicker();
  pomodoroSaveState();
  pomodoroEmit('state');
  return pomodoroGetState();
}

function pomodoroPause() {
  if (pomodoroState.status !== 'running') return pomodoroGetState();
  const remaining = Math.max(0, Math.ceil((pomodoroState.endsAt - pomodoroNow()) / 1000));
  pomodoroState = {
    ...pomodoroState,
    status: 'paused',
    remainingSec: remaining,
    endsAt: null,
    interruptions: pomodoroState.interruptions + (pomodoroState.mode === 'focus' ? 1 : 0)
  };
  pomodoroSaveState();
  pomodoroEmit('state');
  return pomodoroGetState();
}

function pomodoroResume() {
  if (pomodoroState.status !== 'paused') return pomodoroGetState();
  const remaining = Math.max(1, pomodoroState.remainingSec);
  pomodoroState = {
    ...pomodoroState,
    status: 'running',
    remainingSec: remaining,
    endsAt: pomodoroNow() + remaining * 1000
  };
  pomodoroEnsureAudio();
  pomodoroEnsureTicker();
  pomodoroSaveState();
  pomodoroEmit('state');
  return pomodoroGetState();
}

function pomodoroToggle() {
  if (pomodoroState.status === 'running') return pomodoroPause();
  if (pomodoroState.status === 'paused') return pomodoroResume();
  return pomodoroStart();
}

function pomodoroReset() {
  const settings = getPomodoroSettings();
  const planned = pomodoroPlannedSec(pomodoroState.mode, settings);
  pomodoroState = {
    ...pomodoroState,
    status: 'idle',
    plannedSec: planned,
    remainingSec: planned,
    endsAt: null,
    startedAt: null,
    interruptions: 0
  };
  pomodoroSaveState();
  pomodoroEmit('state');
  return pomodoroGetState();
}

function pomodoroSkip() {
  const settings = getPomodoroSettings();
  const next = pomodoroNextMode(pomodoroState.mode, pomodoroState.cycleIndex, settings);
  pomodoroSetIdle(next.mode, next.cycleIndex, pomodoroState.ctx);
  pomodoroSaveState();
  pomodoroEmit('state');
  return pomodoroGetState();
}

function pomodoroStop(opts = {}) {
  if (pomodoroState.status === 'idle') return pomodoroReset();

  const finishStop = () => {
    const state = pomodoroState;
    const now = pomodoroNow();
    const remaining = state.status === 'running'
      ? Math.max(0, Math.ceil((state.endsAt - now) / 1000))
      : state.remainingSec;
    const actualSec = Math.max(0, Math.min(state.plannedSec, state.plannedSec - remaining));
    if (actualSec >= 60) {
      const record = pomodoroBuildSession(state, now, { completed: false, actualSec });
      pomodoroLogSession(record);
      pomodoroEmit('stop', { record });
    }
    const settings = getPomodoroSettings();
    const planned = pomodoroPlannedSec(state.mode, settings);
    pomodoroState = {
      ...state,
      status: 'idle',
      plannedSec: planned,
      remainingSec: planned,
      endsAt: null,
      startedAt: null,
      interruptions: 0
    };
    pomodoroSaveState();
    pomodoroEmit('state');
    return pomodoroGetState();
  };

  if (opts.confirm === false) return finishStop();
  if (typeof showConfirmModal !== 'function') return finishStop();
  showConfirmModal('Прервать сессию?', 'Текущий этап не будет засчитан как завершённый.', finishStop);
  return pomodoroGetState();
}

function pomodoroTick() {
  if (pomodoroState.status !== 'running') return pomodoroGetState();
  const now = pomodoroNow();
  if (!(pomodoroState.endsAt > now)) {
    pomodoroFinish(now);
    return pomodoroGetState();
  }
  const remaining = Math.max(1, Math.ceil((pomodoroState.endsAt - now) / 1000));
  if (remaining !== pomodoroState.remainingSec) {
    pomodoroState = { ...pomodoroState, remainingSec: remaining };
    pomodoroEmit('tick');
  }
  return pomodoroGetState();
}

function pomodoroNextMode(mode, cycleIndex, settings) {
  const s = settings || getPomodoroSettings();
  if (mode === 'focus') {
    const done = Math.max(0, Math.round(Number(cycleIndex) || 0)) + 1;
    if (done >= s.longEvery) return { mode: 'long', cycleIndex: s.longEvery };
    return { mode: 'short', cycleIndex: done };
  }
  return { mode: 'focus', cycleIndex: mode === 'long' ? 0 : Math.max(0, Math.round(Number(cycleIndex) || 0)) };
}

function pomodoroFinish(now) {
  const state = pomodoroState;
  if (state.status !== 'running') return null;
  const endedAt = state.endsAt || now;
  const record = pomodoroBuildSession(state, endedAt, { completed: true, actualSec: state.plannedSec });
  pomodoroLogSession(record);

  const settings = getPomodoroSettings();
  const next = pomodoroNextMode(state.mode, state.cycleIndex, settings);
  const autoStart = state.mode === 'focus' ? settings.autoStartBreak : settings.autoStartFocus;
  pomodoroSetIdle(next.mode, next.cycleIndex, state.ctx);
  pomodoroSaveState();

  pomodoroPlaySound();
  if (state.mode === 'focus') pomodoroNotify('Фокус завершён', 'Пора сделать перерыв');
  else pomodoroNotify('Перерыв закончен', 'Пора вернуться к фокусу');

  pomodoroEmit('complete', { record, nextMode: next.mode });
  if (autoStart) pomodoroStart(pomodoroGetState().ctx);
  return record;
}

function pomodoroEnsureTicker() {
  if (pomodoroTickerStarted) return;
  pomodoroTickerStarted = true;
  try { setInterval(pomodoroTick, POMODORO_TICK_MS); } catch { pomodoroTickerStarted = false; }
}

/* ---------- Журнал сессий ---------- */
function pomodoroSessionId() {
  try {
    if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch { /* нет crypto */ }
  return Date.now() + '-' + Math.random().toString(36).slice(2, 10);
}

function pomodoroNormalizeSession(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.id == null || String(raw.id).trim() === '') return null;
  if (!Object.prototype.hasOwnProperty.call(POMODORO_MODES, raw.mode)) return null;
  const startedAt = Number(raw.startedAt);
  const endedAt = Number(raw.endedAt);
  const actualSec = Number(raw.actualSec);
  if (!Number.isFinite(startedAt) || !Number.isFinite(endedAt) || !Number.isFinite(actualSec)) return null;
  const plannedSec = Number(raw.plannedSec);
  return {
    id: String(raw.id),
    mode: raw.mode,
    startedAt,
    endedAt,
    plannedSec: Number.isFinite(plannedSec) ? Math.max(0, Math.round(plannedSec)) : Math.max(0, Math.round(actualSec)),
    actualSec: Math.max(0, Math.round(actualSec)),
    completed: !!raw.completed,
    interruptions: Math.max(0, Math.round(Number(raw.interruptions) || 0)),
    label: raw.label == null || String(raw.label).trim() === '' ? null : String(raw.label).slice(0, 200),
    discId: raw.discId == null ? null : String(raw.discId),
    projectId: raw.projectId == null ? null : String(raw.projectId),
    bookId: raw.bookId == null ? null : String(raw.bookId)
  };
}

function pomodoroPruneSessions(list, now) {
  const ts = Number(now) || pomodoroNow();
  const cutoff = ts - POMODORO_SESSIONS_DAYS * 24 * 60 * 60 * 1000;
  return list.filter(s => s.endedAt >= cutoff).slice(-POMODORO_SESSIONS_LIMIT);
}

function pomodoroSanitizeSessions(list, now) {
  if (!Array.isArray(list)) return [];
  return pomodoroPruneSessions(list.map(pomodoroNormalizeSession).filter(Boolean), now);
}

function getPomodoroSessions() {
  let list = null;
  try { list = JSON.parse(localStorage.getItem(POMODORO_SESSIONS_KEY) || '[]'); } catch { return []; }
  return pomodoroSanitizeSessions(list, pomodoroNow());
}

function pomodoroBuildSession(state, endedAt, opts = {}) {
  const actualSec = opts.actualSec == null ? state.plannedSec : Math.max(0, Math.round(Number(opts.actualSec) || 0));
  const ctx = state.ctx || pomodoroDefaultCtx();
  return {
    id: pomodoroSessionId(),
    mode: state.mode,
    startedAt: Number(state.startedAt) || Math.max(0, endedAt - actualSec * 1000),
    endedAt,
    plannedSec: state.plannedSec,
    actualSec,
    completed: !!opts.completed,
    interruptions: Math.max(0, Math.round(Number(state.interruptions) || 0)),
    label: ctx.label || null,
    discId: ctx.discId || null,
    projectId: ctx.projectId || null,
    bookId: ctx.bookId || null
  };
}

function pomodoroLogSession(record) {
  if (!record) return null;
  const list = getPomodoroSessions();
  list.push(record);
  safeSet(POMODORO_SESSIONS_KEY, JSON.stringify(pomodoroPruneSessions(list, pomodoroNow())));

  if (record.mode === 'focus' && record.actualSec >= 60) {
    recordFocusActivity(pomodoroSessionDateKey(record), record.actualSec);
    if (typeof checkActivityAchievements === 'function') checkActivityAchievements();
  }
  pomodoroRegisterAchievements(record);
  return record;
}

function pomodoroFocusStreak(sessions, now) {
  const days = new Set();
  for (const s of sessions || []) {
    if (s.mode !== 'focus' || !s.completed) continue;
    days.add(pomodoroSessionDateKey(s));
  }
  if (!days.size) return 0;
  let key = pomodoroDateKey(Number(now) || pomodoroNow());
  if (!days.has(key)) key = pomodoroShiftDateKey(key, -1);
  let streak = 0;
  while (days.has(key) && streak < 4000) {
    streak++;
    key = pomodoroShiftDateKey(key, -1);
  }
  return streak;
}

function pomodoroShiftDateKey(key, delta) {
  const parts = String(key).split('-').map(Number);
  const d = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  d.setDate(d.getDate() + delta);
  return pomodoroDateKey(d.getTime());
}

function pomodoroRegisterAchievements(record) {
  if (!record || record.mode !== 'focus' || !record.completed) return;
  if (typeof bumpCounter === 'function') {
    bumpCounter('pomodoroSessions');
    bumpCounter('pomodoroFocusMin', Math.max(1, Math.round(record.actualSec / 60)));
  }
  const streak = pomodoroFocusStreak(getPomodoroSessions(), pomodoroNow());
  if (typeof setPomodoroStreak === 'function') setPomodoroStreak(streak);
}

/* ---------- Статистика ---------- */
function getFocusStats(range) {
  let days = 30;
  let fromKey = null;
  let toKey = null;
  if (typeof range === 'number' && range > 0) {
    days = Math.min(POMODORO_SESSIONS_DAYS, Math.round(range));
  } else if (range && typeof range === 'object') {
    fromKey = typeof range.from === 'string' ? range.from : null;
    toKey = typeof range.to === 'string' ? range.to : null;
  }
  const now = pomodoroNow();
  const from = fromKey || pomodoroDateKey(now - (days - 1) * 24 * 60 * 60 * 1000);
  const to = toKey || pomodoroDateKey(now);
  const rows = new Map();
  for (const s of getPomodoroSessions()) {
    if (s.mode !== 'focus') continue;
    const key = pomodoroSessionDateKey(s);
    if (key < from || key > to) continue;
    const row = rows.get(key) || { dateKey: key, sessions: 0, focusSec: 0, completed: 0 };
    row.sessions++;
    row.focusSec += s.actualSec;
    if (s.completed) row.completed++;
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => (a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : 0));
}

function getFocusToday() {
  const key = pomodoroDateKey(pomodoroNow());
  const row = getFocusStats({ from: key, to: key })[0] || { sessions: 0, focusSec: 0, completed: 0 };
  return {
    sessions: row.completed,
    focusMin: Math.round(row.focusSec / 60),
    goal: getPomodoroSettings().dailyGoalSessions
  };
}

/* ---------- Звук ---------- */
let pomodoroAudioContext = null;

function pomodoroEnsureAudio() {
  if (pomodoroAudioContext) return pomodoroAudioContext;
  try {
    const Ctx = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) || null;
    if (Ctx) pomodoroAudioContext = new Ctx();
  } catch { pomodoroAudioContext = null; }
  return pomodoroAudioContext;
}

function pomodoroPlaySound() {
  const settings = getPomodoroSettings();
  if (!settings.sound) return false;
  try {
    const ctx = pomodoroEnsureAudio();
    if (!ctx) return false;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') ctx.resume().catch(() => {});
    const start = ctx.currentTime;
    [0, 0.18].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = idx === 0 ? 880 : 660;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.12, start + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start + offset);
      osc.stop(start + offset + 0.16);
    });
    return true;
  } catch { return false; }
}

/* ---------- Уведомления ---------- */
function pomodoroToast(title, body) {
  try {
    let toast = document.getElementById('pomodoro-toast');
    if (!toast) {
      toast = el('<div id="pomodoro-toast" class="pomo-toast" role="status"></div>');
      document.body.appendChild(toast);
    }
    toast.innerHTML = `<div class="pomo-toast-title">${escapeHtml(title)}</div><div class="pomo-toast-body">${escapeHtml(body)}</div>`;
    toast.classList.remove('out');
    toast.classList.add('show');
    clearTimeout(pomodoroToast._timer);
    pomodoroToast._timer = setTimeout(() => {
      toast.classList.remove('show');
      toast.classList.add('out');
    }, 4500);
    const widget = document.getElementById('sidebar-timer');
    if (widget) {
      widget.classList.add('pomo-alert');
      setTimeout(() => widget.classList.remove('pomo-alert'), 4000);
    }
    return true;
  } catch { return false; }
}

function pomodoroNotify(title, body) {
  const settings = getPomodoroSettings();
  if (!settings.notify) return false;
  try {
    if (typeof window !== 'undefined' && window.notify && typeof window.notify.show === 'function') {
      window.notify.show({ title, body, tag: 'pomodoro', silent: false }).catch(() => {});
      return true;
    }
  } catch { /* мост недоступен */ }
  try {
    if (typeof window !== 'undefined' && typeof window.Notification === 'function') {
      const show = () => {
        try { new window.Notification(title, { body }); return true; } catch { return false; }
      };
      if (window.Notification.permission === 'granted') return show();
      if (window.Notification.permission === 'default' && typeof window.Notification.requestPermission === 'function') {
        window.Notification.requestPermission()
          .then(permission => { if (permission === 'granted') show(); else pomodoroToast(title, body); })
          .catch(() => pomodoroToast(title, body));
        return true;
      }
    }
  } catch { /* Notification недоступен */ }
  return pomodoroToast(title, body);
}

/* ---------- Импорт из бэкапа ---------- */
function applyPomodoroImport(data) {
  const src = data && typeof data === 'object' ? data : {};
  if (Array.isArray(src.pomodoroSessions)) {
    safeSet(POMODORO_SESSIONS_KEY, JSON.stringify(pomodoroSanitizeSessions(src.pomodoroSessions, pomodoroNow())));
  }
  if (src.pomodoroSettings && typeof src.pomodoroSettings === 'object' && !Array.isArray(src.pomodoroSettings)) {
    safeSet(POMODORO_SETTINGS_KEY, JSON.stringify(pomodoroMergeSettings(src.pomodoroSettings)));
  }
  // чужое активное состояние не восстанавливаем — иначе запустится «фантомный» таймер
  pomodoroState = pomodoroDefaultState();
  pomodoroSaveState();
  pomodoroEmit('state');
}

pomodoroRestore();
pomodoroEnsureTicker();