import { activityDay, dayKey } from '../core/calendar';
import { formatSrsInterval, getDueMistakes } from '../core/mastery';
import { hostOf, ProviderPreset } from '../core/net';
import { getStreakState, pomodoroPlannedSec } from '../core/pomodoro';
import { fmtTokens, fmtUsd, getUsageStats, usageShiftDay } from '../core/usage';
import {
  ActivityState,
  MistakeEntry,
  PomodoroSession,
  PomodoroSettings,
  PomodoroState,
  PomodoroStreak,
  UsageEntry
} from '../core/types';

export interface HomeConnection {
  state: 'unknown' | 'ok' | 'fail';
  message?: string;
  hint?: string;
  latencyMs?: number;
}

export interface HomeMistake {
  id: string;
  topic: string;
  question: string;
  dueLabel: string;
  due: boolean;
  stage: number;
  errorCount: number;
  discName: string;
}

export interface HomeDay {
  key: string;
  label: string;
  count: number;
  focusMin: number;
  title: string;
}

export interface HomeState {
  ai: {
    baseUrl: string;
    model: string;
    provider: string;
    hasApiKey: boolean;
  };
  sync: { label: string; enabled: boolean };
  connection: HomeConnection;
  pomodoro: {
    status: PomodoroState['status'];
    mode: PomodoroState['mode'];
    endsAt: number | null;
    remainingSec: number;
    plannedSec: number;
    label: string | null;
    modeLabel: string;
    streak: number;
    best: number;
    freezesLeft: number;
    freezesTotal: number;
    goalMin: number;
    todayFocusMin: number;
    goalPercent: number;
  };
  mistakes: { due: number; total: number; items: HomeMistake[] };
  progress: {
    days: HomeDay[];
    focusTodayLabel: string;
    tokensLabel: string;
    costLabel: string;
    achievements: number;
  };
  presets: ProviderPreset[];
}

export interface HomeStateInput {
  now: number;
  ai: { baseUrl: string; model: string; hasApiKey: boolean };
  sync: { label: string; enabled: boolean };
  pomodoro: PomodoroState;
  pomodoroSettings: PomodoroSettings;
  sessions: PomodoroSession[];
  streak: PomodoroStreak;
  mistakes: MistakeEntry[];
  activity: ActivityState;
  usageLog: UsageEntry[];
  unlockedAchievements: number;
  presets: ProviderPreset[];
}

const WEEKDAYS = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

function providerLabel(baseUrl: string, presets: ProviderPreset[]): string {
  const normalized = String(baseUrl || '').replace(/\/+$/, '').toLowerCase();
  const preset = presets.find(item => item.baseUrl && item.baseUrl.replace(/\/+$/, '').toLowerCase() === normalized);
  if (preset) return preset.label;
  return hostOf(baseUrl) || 'Свой';
}

function mistakeItems(entries: MistakeEntry[], now: number): HomeMistake[] {
  return entries
    .filter(entry => !entry.resolvedAt)
    .sort((a, b) => {
      const left = Number(a.srs?.dueAt);
      const right = Number(b.srs?.dueAt);
      const leftDue = Number.isFinite(left) && left > 0 ? left : Number.MAX_SAFE_INTEGER;
      const rightDue = Number.isFinite(right) && right > 0 ? right : Number.MAX_SAFE_INTEGER;
      return leftDue - rightDue;
    })
    .slice(0, 50)
    .map(entry => {
      const dueAt = Number(entry.srs?.dueAt);
      const hasDue = Number.isFinite(dueAt) && dueAt > 0;
      return {
        id: entry.id,
        topic: entry.topic,
        question: String(entry.question || '').trim().slice(0, 280),
        dueLabel: !hasDue ? 'без срока' : dueAt <= now ? 'пора повторить' : formatSrsInterval(dueAt - now),
        due: hasDue && dueAt <= now,
        stage: Math.min(3, Number(entry.srs?.stage) || 0),
        errorCount: Math.max(1, Number(entry.errorCount) || 1),
        discName: entry.discName || ''
      };
    });
}

export function buildHomeState(input: HomeStateInput): HomeState {
  const now = input.now;
  const active = input.mistakes.filter(entry => !entry.resolvedAt);
  const due = getDueMistakes(input.mistakes, now);
  const days: HomeDay[] = [];
  for (let index = 13; index >= 0; index--) {
    const ts = usageShiftDay(now, -index);
    const key = dayKey(ts);
    const day = activityDay(input.activity[key]);
    const focusMin = Math.round(day.focusSec / 60);
    days.push({
      key,
      label: WEEKDAYS[new Date(ts).getDay()],
      count: day.count,
      focusMin,
      title: `${key}: ${focusMin} мин фокуса, действий ${day.count}`
    });
  }
  const today = days[days.length - 1];
  const usage = getUsageStats(input.usageLog, 'day', now);
  const streak = getStreakState(input.sessions, input.streak, input.pomodoroSettings, now);
  const plannedSec = pomodoroPlannedSec(input.pomodoro.mode, input.pomodoroSettings);
  const running = input.pomodoro.status === 'running' && Number(input.pomodoro.endsAt) > 0;
  const remainingSec = running
    ? Math.max(0, Math.ceil((Number(input.pomodoro.endsAt) - now) / 1000))
    : Math.max(0, Number(input.pomodoro.remainingSec) || 0);
  const goalMin = Math.max(1, Number(input.pomodoroSettings.dailyGoalMin) || 90);
  const modeLabel = input.pomodoro.mode === 'focus'
    ? 'Фокус'
    : input.pomodoro.mode === 'short' ? 'Короткий перерыв' : 'Длинный перерыв';

  return {
    ai: {
      baseUrl: input.ai.baseUrl,
      model: input.ai.model,
      provider: providerLabel(input.ai.baseUrl, input.presets),
      hasApiKey: input.ai.hasApiKey
    },
    sync: { label: input.sync.label, enabled: input.sync.enabled },
    connection: { state: 'unknown' },
    pomodoro: {
      status: input.pomodoro.status,
      mode: input.pomodoro.mode,
      endsAt: running ? Number(input.pomodoro.endsAt) : null,
      remainingSec,
      plannedSec,
      label: input.pomodoro.ctx.label,
      modeLabel,
      streak: streak.current,
      best: streak.best,
      freezesLeft: streak.freezesLeft,
      freezesTotal: streak.freezesTotal,
      goalMin,
      todayFocusMin: today.focusMin,
      goalPercent: Math.min(100, Math.round((today.focusMin / goalMin) * 100))
    },
    mistakes: {
      due: due.length,
      total: active.length,
      items: mistakeItems(input.mistakes, now)
    },
    progress: {
      days,
      focusTodayLabel: `${today.focusMin} мин`,
      tokensLabel: fmtTokens(usage.totalTokens),
      costLabel: fmtUsd(usage.costUsd),
      achievements: Math.max(0, Number(input.unlockedAchievements) || 0)
    },
    presets: input.presets
  };
}