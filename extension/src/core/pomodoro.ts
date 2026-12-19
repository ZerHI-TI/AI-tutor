import {
  EMPTY_POMODORO_STREAK,
  POMODORO_SESSIONS_DAYS,
  POMODORO_SESSIONS_LIMIT,
  POMODORO_STREAK_FREEZES_CAP,
  prunePomodoroSessions,
  sanitizePomodoroSessions,
  sanitizePomodoroStreak
} from './storage';
import { PomodoroSession, PomodoroSettings, PomodoroState, PomodoroStreak } from './types';

export const POMODORO_TICK_MS = 250;

export const POMODORO_DEFAULTS: PomodoroSettings = {
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  longEvery: 4,
  autoStartBreak: false,
  autoStartFocus: false,
  freezesPerMonth: 2,
  dailyGoalMin: 90
};

export const POMODORO_MODES = {
  focus: { label: 'Фокус', setting: 'focusMin' as const },
  short: { label: 'Короткий перерыв', setting: 'shortMin' as const },
  long: { label: 'Длинный перерыв', setting: 'longMin' as const }
};

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

export function mergePomodoroSettings(raw: unknown): PomodoroSettings {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const result: PomodoroSettings = { ...POMODORO_DEFAULTS };
  result.focusMin = clamp(source.focusMin, 1, 120, POMODORO_DEFAULTS.focusMin);
  result.shortMin = clamp(source.shortMin ?? source.shortBreakMin, 1, 60, POMODORO_DEFAULTS.shortMin);
  result.longMin = clamp(source.longMin ?? source.longBreakMin, 1, 90, POMODORO_DEFAULTS.longMin);
  result.longEvery = clamp(source.longEvery, 2, 8, POMODORO_DEFAULTS.longEvery);
  result.freezesPerMonth = clamp(source.freezesPerMonth, 0, 2, POMODORO_DEFAULTS.freezesPerMonth);
  result.dailyGoalMin = clamp(source.dailyGoalMin, 1, 1440, POMODORO_DEFAULTS.dailyGoalMin);
  result.autoStartBreak = typeof source.autoStartBreak === 'boolean' ? source.autoStartBreak : POMODORO_DEFAULTS.autoStartBreak;
  result.autoStartFocus = typeof source.autoStartFocus === 'boolean' ? source.autoStartFocus : POMODORO_DEFAULTS.autoStartFocus;
  return result;
}

export function pomodoroNow(): number {
  return Date.now();
}

export function pomodoroPlannedSec(mode: PomodoroState['mode'], settings: PomodoroSettings): number {
  const meta = POMODORO_MODES[mode] || POMODORO_MODES.focus;
  return clamp(settings[meta.setting], 1, 120, POMODORO_DEFAULTS[meta.setting]) * 60;
}

export function pomodoroDateKey(ts: number = pomodoroNow()): string {
  const date = new Date(Number(ts) || pomodoroNow());
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function pomodoroSessionDateKey(session: PomodoroSession): string {
  const start = pomodoroDateKey(session.startedAt);
  const end = pomodoroDateKey(session.endedAt);
  return start === end ? end : start;
}

export function pomodoroShiftDateKey(key: string, delta: number): string {
  const parts = String(key).split('-').map(Number);
  const date = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  date.setDate(date.getDate() + delta);
  return pomodoroDateKey(date.getTime());
}

export function pomodoroDayDiff(fromKey: string, toKey: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromKey) || !/^\d{4}-\d{2}-\d{2}$/.test(toKey)) return 0;
  const from = fromKey.split('-').map(Number);
  const to = toKey.split('-').map(Number);
  return Math.round((Date.UTC(to[0], to[1] - 1, to[2]) - Date.UTC(from[0], from[1] - 1, from[2])) / 86400000);
}

export function pomodoroDefaultCtx(): PomodoroState['ctx'] {
  return { label: null, discId: null, projectId: null, bookId: null };
}

export function pomodoroMergeCtx(base: Partial<PomodoroState['ctx']> | null, patch: Partial<PomodoroState['ctx']> | null): PomodoroState['ctx'] {
  const result = { ...pomodoroDefaultCtx(), ...(base || {}) };
  if (!patch) return result;
  for (const key of ['label', 'discId', 'projectId', 'bookId'] as const) {
    if (!Object.prototype.hasOwnProperty.call(patch, key)) continue;
    const value = patch[key];
    result[key] = value == null || value === '' ? null : String(value);
  }
  if (result.label && result.label.length > 200) result.label = result.label.slice(0, 200);
  return result;
}

export function pomodoroDefaultState(settings: PomodoroSettings = POMODORO_DEFAULTS): PomodoroState {
  const planned = pomodoroPlannedSec('focus', settings);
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

export function sanitizePomodoroState(raw: unknown, settings: PomodoroSettings): PomodoroState {
  const base = pomodoroDefaultState(settings);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const source = raw as Record<string, any>;
  const mode = source.mode === 'short' || source.mode === 'long' ? source.mode : 'focus';
  const status = source.status === 'running' || source.status === 'paused' ? source.status : 'idle';
  const fallbackPlanned = pomodoroPlannedSec(mode, settings);
  const plannedSec = clamp(source.plannedSec, 1, 12 * 3600, fallbackPlanned);
  const remainingSec = clamp(source.remainingSec, 0, plannedSec, plannedSec);
  const endsAt = Number(source.endsAt) > 0 ? Number(source.endsAt) : null;
  const startedAt = Number(source.startedAt) > 0 ? Number(source.startedAt) : null;
  const state: PomodoroState = {
    status,
    mode,
    plannedSec,
    remainingSec,
    endsAt: status === 'running' ? endsAt : null,
    startedAt,
    cycleIndex: clamp(source.cycleIndex, 0, settings.longEvery, 0),
    ctx: pomodoroMergeCtx(null, source.ctx),
    interruptions: Math.max(0, Math.round(Number(source.interruptions) || 0))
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

export function pomodoroNextMode(mode: PomodoroState['mode'], cycleIndex: number, settings: PomodoroSettings): { mode: PomodoroState['mode']; cycleIndex: number } {
  if (mode === 'focus') {
    const done = Math.max(0, Math.round(Number(cycleIndex) || 0)) + 1;
    return done >= settings.longEvery ? { mode: 'long', cycleIndex: settings.longEvery } : { mode: 'short', cycleIndex: done };
  }
  return { mode: 'focus', cycleIndex: mode === 'long' ? 0 : Math.max(0, Math.round(Number(cycleIndex) || 0)) };
}

export function pomodoroSetIdle(
  state: PomodoroState,
  mode: PomodoroState['mode'],
  cycleIndex: number,
  settings: PomodoroSettings,
  ctx?: Partial<PomodoroState['ctx']>
): PomodoroState {
  const planned = pomodoroPlannedSec(mode, settings);
  return {
    status: 'idle',
    mode,
    plannedSec: planned,
    remainingSec: planned,
    endsAt: null,
    startedAt: null,
    cycleIndex: clamp(cycleIndex, 0, settings.longEvery, 0),
    ctx: ctx ? pomodoroMergeCtx(state.ctx, ctx) : { ...state.ctx },
    interruptions: 0
  };
}

export function pomodoroStart(
  state: PomodoroState,
  settings: PomodoroSettings,
  ctx: Partial<PomodoroState['ctx']> = {},
  now: number = pomodoroNow()
): PomodoroState {
  if (state.status === 'running') return state;
  if (state.status === 'paused') return pomodoroResume(state, now);
  const planned = pomodoroPlannedSec(state.mode, settings);
  return {
    ...state,
    status: 'running',
    plannedSec: planned,
    remainingSec: planned,
    endsAt: now + planned * 1000,
    startedAt: now,
    interruptions: 0,
    ctx: pomodoroMergeCtx(state.ctx, ctx)
  };
}

export function pomodoroPause(state: PomodoroState, now: number = pomodoroNow()): PomodoroState {
  if (state.status !== 'running') return state;
  const remaining = Math.max(0, Math.ceil(((state.endsAt || now) - now) / 1000));
  return {
    ...state,
    status: 'paused',
    remainingSec: remaining,
    endsAt: null,
    interruptions: state.interruptions + (state.mode === 'focus' ? 1 : 0)
  };
}

export function pomodoroResume(state: PomodoroState, now: number = pomodoroNow()): PomodoroState {
  if (state.status !== 'paused') return state;
  const remaining = Math.max(1, state.remainingSec);
  return {
    ...state,
    status: 'running',
    remainingSec: remaining,
    endsAt: now + remaining * 1000
  };
}

export function pomodoroToggle(state: PomodoroState, settings: PomodoroSettings, now: number = pomodoroNow()): PomodoroState {
  if (state.status === 'running') return pomodoroPause(state, now);
  if (state.status === 'paused') return pomodoroResume(state, now);
  return pomodoroStart(state, settings, {}, now);
}

export function pomodoroReset(state: PomodoroState, settings: PomodoroSettings): PomodoroState {
  const planned = pomodoroPlannedSec(state.mode, settings);
  return {
    ...state,
    status: 'idle',
    plannedSec: planned,
    remainingSec: planned,
    endsAt: null,
    startedAt: null,
    interruptions: 0
  };
}

export function pomodoroSkip(state: PomodoroState, settings: PomodoroSettings): PomodoroState {
  const next = pomodoroNextMode(state.mode, state.cycleIndex, settings);
  return pomodoroSetIdle(state, next.mode, next.cycleIndex, settings, state.ctx);
}

export function pomodoroSessionId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    // no crypto
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function pomodoroBuildSession(
  state: PomodoroState,
  endedAt: number,
  options: { completed?: boolean; actualSec?: number } = {}
): PomodoroSession {
  const actualSec = options.actualSec == null ? state.plannedSec : Math.max(0, Math.round(Number(options.actualSec) || 0));
  return {
    id: pomodoroSessionId(),
    mode: state.mode,
    startedAt: Number(state.startedAt) || Math.max(0, endedAt - actualSec * 1000),
    endedAt,
    plannedSec: state.plannedSec,
    actualSec,
    completed: !!options.completed,
    interruptions: Math.max(0, Math.round(Number(state.interruptions) || 0)),
    label: state.ctx.label || null,
    discId: state.ctx.discId || null,
    projectId: state.ctx.projectId || null,
    bookId: state.ctx.bookId || null
  };
}

export interface PomodoroTickResult {
  state: PomodoroState;
  session: PomodoroSession | null;
  nextMode: PomodoroState['mode'] | null;
  autoStart: boolean;
}

export function pomodoroFinish(
  state: PomodoroState,
  settings: PomodoroSettings,
  now: number = pomodoroNow()
): PomodoroTickResult {
  if (state.status !== 'running') return { state, session: null, nextMode: null, autoStart: false };
  const endedAt = state.endsAt || now;
  const session = pomodoroBuildSession(state, endedAt, { completed: true, actualSec: state.plannedSec });
  const next = pomodoroNextMode(state.mode, state.cycleIndex, settings);
  const autoStart = state.mode === 'focus' ? settings.autoStartBreak : settings.autoStartFocus;
  const nextState = pomodoroSetIdle(state, next.mode, next.cycleIndex, settings, state.ctx);
  return { state: nextState, session, nextMode: next.mode, autoStart };
}

export function pomodoroTick(
  state: PomodoroState,
  settings: PomodoroSettings,
  now: number = pomodoroNow()
): PomodoroTickResult {
  if (state.status !== 'running') return { state, session: null, nextMode: null, autoStart: false };
  if (!(Number(state.endsAt) > now)) return pomodoroFinish(state, settings, now);
  const remaining = Math.max(1, Math.ceil(((state.endsAt || now) - now) / 1000));
  return {
    state: remaining === state.remainingSec ? state : { ...state, remainingSec: remaining },
    session: null,
    nextMode: null,
    autoStart: false
  };
}

export function pomodoroStop(
  state: PomodoroState,
  settings: PomodoroSettings,
  now: number = pomodoroNow()
): { state: PomodoroState; session: PomodoroSession | null } {
  if (state.status === 'idle') return { state: pomodoroReset(state, settings), session: null };
  const remaining = state.status === 'running'
    ? Math.max(0, Math.ceil(((state.endsAt || now) - now) / 1000))
    : state.remainingSec;
  const actualSec = Math.max(0, Math.min(state.plannedSec, state.plannedSec - remaining));
  const session = actualSec >= 60 ? pomodoroBuildSession(state, now, { completed: false, actualSec }) : null;
  return {
    state: {
      ...state,
      status: 'idle',
      plannedSec: pomodoroPlannedSec(state.mode, settings),
      remainingSec: pomodoroPlannedSec(state.mode, settings),
      endsAt: null,
      startedAt: null,
      interruptions: 0
    },
    session
  };
}

export function pomodoroRestore(
  raw: unknown,
  settings: PomodoroSettings,
  now: number = pomodoroNow()
): { state: PomodoroState; session: PomodoroSession | null; completed: boolean; restored: boolean } {
  const state = sanitizePomodoroState(raw, settings);
  if (state.status === 'running') {
    if ((state.endsAt || 0) > now) {
      return {
        state: { ...state, remainingSec: Math.max(1, Math.ceil(((state.endsAt || now) - now) / 1000)) },
        session: null,
        completed: false,
        restored: true
      };
    }
    const result = pomodoroFinish(state, settings, state.endsAt || now);
    return { state: result.state, session: result.session, completed: !!result.session, restored: true };
  }
  if (state.status === 'paused') return { state, session: null, completed: false, restored: true };
  return { state: pomodoroReset(state, settings), session: null, completed: false, restored: false };
}

export function pomodoroNormalizeSession(raw: unknown): PomodoroSession | null {
  const entries = sanitizePomodoroSessions([raw], Date.now());
  return entries[0] || null;
}

export function pomodoroPruneSessions(entries: PomodoroSession[], now: number = pomodoroNow()): PomodoroSession[] {
  return prunePomodoroSessions(entries, now);
}

export function pomodoroActiveDays(sessions: PomodoroSession[]): Set<string> {
  const days = new Set<string>();
  for (const session of sessions || []) {
    if (!session || session.mode !== 'focus' || session.actualSec < 60) continue;
    days.add(pomodoroSessionDateKey(session));
  }
  return days;
}

export function pomodoroStreakDefaults(): PomodoroStreak {
  return { ...EMPTY_POMODORO_STREAK, freezes: { used: [] } };
}

export function applyPendingFreezes(
  state: PomodoroStreak,
  activeDays: Set<string>,
  todayKey: string,
  total: number
): { state: PomodoroStreak; applied: number } {
  const limit = Math.max(0, Math.round(Number(total) || 0));
  const out: PomodoroStreak = { ...state, freezes: { used: [...state.freezes.used] } };
  const lastDay = state.lastDay;
  if (!lastDay || lastDay >= todayKey || limit <= 0) return { state: out, applied: 0 };
  const used = new Set(out.freezes.used);
  const pending: string[] = [];
  let key = pomodoroShiftDateKey(lastDay, 1);
  let guard = 0;
  while (key < todayKey && guard++ < 4000) {
    if (!used.has(key) && !activeDays.has(key)) pending.push(key);
    key = pomodoroShiftDateKey(key, 1);
  }
  if (!pending.length) return { state: out, applied: 0 };
  const perMonth = new Map<string, number>();
  for (const day of pending) {
    const month = day.slice(0, 7);
    perMonth.set(month, (perMonth.get(month) || 0) + 1);
  }
  for (const [month, count] of perMonth) {
    const already = out.freezes.used.filter(day => day.startsWith(month)).length;
    if (already + count > limit) return { state: out, applied: 0 };
  }
  out.freezes.used.push(...pending);
  out.freezes.used.sort();
  if (out.freezes.used.length > POMODORO_STREAK_FREEZES_CAP) {
    out.freezes.used = out.freezes.used.slice(-POMODORO_STREAK_FREEZES_CAP);
  }
  return { state: out, applied: pending.length };
}

export function pomodoroStreakCurrent(activeDays: Set<string>, frozen: Set<string>, todayKey: string): number {
  let key = todayKey;
  if (!activeDays.has(key) && !frozen.has(key)) key = pomodoroShiftDateKey(key, -1);
  let current = 0;
  let guard = 0;
  while (guard++ < 4000 && (activeDays.has(key) || frozen.has(key))) {
    if (activeDays.has(key)) current++;
    key = pomodoroShiftDateKey(key, -1);
  }
  return current;
}

export function recomputeStreak(
  sessions: PomodoroSession[],
  previous: PomodoroStreak,
  settings: PomodoroSettings,
  now: number = pomodoroNow()
): PomodoroStreak {
  const todayKey = pomodoroDateKey(now);
  const activeDays = pomodoroActiveDays(sessions);
  const prev = sanitizePomodoroStreak(previous);
  let state: PomodoroStreak = { ...prev, freezes: { used: [...prev.freezes.used] } };
  if (!state.lastDay && activeDays.size) {
    const keys = [...activeDays].filter(key => key <= todayKey).sort();
    if (keys.length) state.lastDay = keys[keys.length - 1];
  }
  state = applyPendingFreezes(state, activeDays, todayKey, settings.freezesPerMonth).state;
  state.current = pomodoroStreakCurrent(activeDays, new Set(state.freezes.used), todayKey);
  state.best = Math.max(state.best, state.current);
  return sanitizePomodoroStreak(state);
}

export function getStreakState(
  sessions: PomodoroSession[],
  streak: PomodoroStreak,
  settings: PomodoroSettings,
  now: number = pomodoroNow()
): { current: number; best: number; isReturning: boolean; freezesLeft: number; freezesTotal: number; monthKey: string; todayActive: boolean } {
  const state = recomputeStreak(sessions, streak, settings, now);
  const monthKey = pomodoroDateKey(now).slice(0, 7);
  const used = state.freezes.used.filter(key => key.startsWith(monthKey)).length;
  return {
    current: state.current,
    best: state.best,
    isReturning: state.current === 0 && state.best > 0,
    freezesLeft: Math.max(0, settings.freezesPerMonth - used),
    freezesTotal: settings.freezesPerMonth,
    monthKey,
    todayActive: pomodoroActiveDays(sessions).has(pomodoroDateKey(now))
  };
}

export function getFocusStats(
  sessions: PomodoroSession[],
  range: number | { from?: string; to?: string } = 30,
  now: number = pomodoroNow()
): Array<{ dateKey: string; sessions: number; focusSec: number; completed: number }> {
  let days = 30;
  let fromKey: string | null = null;
  let toKey: string | null = null;
  if (typeof range === 'number' && range > 0) days = Math.min(POMODORO_SESSIONS_DAYS, Math.round(range));
  else if (range && typeof range === 'object') {
    fromKey = typeof range.from === 'string' ? range.from : null;
    toKey = typeof range.to === 'string' ? range.to : null;
  }
  const from = fromKey || pomodoroDateKey(now - (days - 1) * 24 * 60 * 60 * 1000);
  const to = toKey || pomodoroDateKey(now);
  const rows = new Map<string, { dateKey: string; sessions: number; focusSec: number; completed: number }>();
  for (const session of sessions) {
    if (session.mode !== 'focus') continue;
    const key = pomodoroSessionDateKey(session);
    if (key < from || key > to) continue;
    const row = rows.get(key) || { dateKey: key, sessions: 0, focusSec: 0, completed: 0 };
    row.sessions++;
    row.focusSec += session.actualSec;
    if (session.completed) row.completed++;
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => (a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : 0));
}

export function getFocusToday(
  sessions: PomodoroSession[],
  settings: PomodoroSettings,
  now: number = pomodoroNow()
): { sessions: number; focusMin: number; goal: number } {
  const key = pomodoroDateKey(now);
  const row = getFocusStats(sessions, { from: key, to: key }, now)[0] || { sessions: 0, focusSec: 0, completed: 0 };
  return {
    sessions: row.completed,
    focusMin: Math.round(row.focusSec / 60),
    goal: settings.dailyGoalMin
  };
}

export { POMODORO_SESSIONS_LIMIT };