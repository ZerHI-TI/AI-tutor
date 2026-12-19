import { ActivityState, CalendarSettings, Discipline } from './types';

export const DEFAULT_CALENDAR_SETTINGS: CalendarSettings = {
  firstDayOfWeek: 1,
  workdays: [1, 2, 3, 4, 5],
  showCompleted: true,
  dayCapacity: 3,
  defaultStageDays: 3,
  skipWeekendsInAuto: true,
  viewMode: 'week'
};

export const OVERDUE_XP_PENALTY = 15;

export function calendarNow(): number {
  return Date.now();
}

export function parseDayKey(value: unknown): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  date.setHours(0, 0, 0, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

export function calendarDate(value: unknown): Date | null {
  if (value == null) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  if (typeof value === 'string') return parseDayKey(value);
  const date = new Date(Number(value));
  if (Number.isNaN(date.getTime())) return null;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function dayKey(value: unknown): string {
  const date = calendarDate(value);
  if (!date) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function dayStartTs(value: unknown): number | null {
  const date = calendarDate(value);
  return date ? date.getTime() : null;
}

export function dayEndTs(value: unknown): number | null {
  const date = calendarDate(value);
  if (!date) return null;
  date.setHours(23, 59, 59, 999);
  return date.getTime();
}

export function addDays(value: unknown, count: number): Date | null {
  const date = calendarDate(value);
  if (!date) return null;
  date.setDate(date.getDate() + Math.round(Number(count) || 0));
  return date;
}

export function normalizeWorkdays(list: unknown): number[] {
  const raw = Array.isArray(list) ? list : [];
  const result: number[] = [];
  for (const item of raw) {
    const day = Number(item);
    if (Number.isInteger(day) && day >= 0 && day <= 6 && !result.includes(day)) result.push(day);
  }
  return result.length ? result.sort((a, b) => a - b) : [...DEFAULT_CALENDAR_SETTINGS.workdays];
}

export function isWorkday(value: unknown, workdays: unknown): boolean {
  const date = calendarDate(value);
  if (!date) return false;
  return normalizeWorkdays(workdays).includes(date.getDay());
}

export function nextWorkday(value: unknown, workdays: unknown): Date | null {
  let date = addDays(value, 1);
  if (!date) return null;
  const days = normalizeWorkdays(workdays);
  let guard = 0;
  while (!days.includes(date.getDay()) && guard++ < 21) {
    const next = addDays(date, 1);
    if (!next) break;
    date = next;
  }
  return date;
}

export function addWorkDays(value: unknown, count: number, workdays: unknown): Date | null {
  let date = calendarDate(value);
  if (!date) return null;
  const days = normalizeWorkdays(workdays);
  let guard = 0;
  while (!days.includes(date.getDay()) && guard++ < 21) {
    const next = addDays(date, 1);
    if (!next) break;
    date = next;
  }
  let steps = Math.max(0, Math.round(Number(count) || 0));
  guard = 0;
  while (steps > 0 && guard++ < 4000) {
    const next = addDays(date, 1);
    if (!next) break;
    date = next;
    if (days.includes(date.getDay())) steps--;
  }
  return date;
}

export function workdayCount(from: unknown, to: unknown, workdays: unknown): number {
  let date = calendarDate(from);
  const end = calendarDate(to);
  if (!date || !end || date > end) return 0;
  const days = normalizeWorkdays(workdays);
  let count = 0;
  let guard = 0;
  while (date && date <= end && guard++ < 4000) {
    if (days.includes(date.getDay())) count++;
    const next = addDays(date, 1);
    if (!next) break;
    date = next;
  }
  return count;
}

export function calendarDayCount(from: unknown, to: unknown): number {
  let date = calendarDate(from);
  const end = calendarDate(to);
  if (!date || !end || date > end) return 0;
  let count = 0;
  let guard = 0;
  while (date && date <= end && guard++ < 4000) {
    count++;
    const next = addDays(date, 1);
    if (!next) break;
    date = next;
  }
  return count;
}

export function getWeekStart(value: unknown, firstDay: number): Date | null {
  const date = calendarDate(value);
  if (!date) return null;
  const first = firstDay === 0 ? 0 : 1;
  const diff = (date.getDay() - first + 7) % 7;
  return addDays(date, -diff);
}

export function getWeekDays(weekStart: unknown): Date[] {
  const start = calendarDate(weekStart);
  if (!start) return [];
  return Array.from({ length: 7 }, (_, index) => addDays(start, index)).filter((date): date is Date => !!date);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const number = Math.floor(Number(value));
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

export function sanitizeCalendarSettings(raw: unknown): CalendarSettings {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  return {
    firstDayOfWeek: source.firstDayOfWeek === 0 ? 0 : 1,
    workdays: normalizeWorkdays(source.workdays),
    showCompleted: typeof source.showCompleted === 'boolean' ? source.showCompleted : true,
    dayCapacity: clampInt(source.dayCapacity, 1, 50, 3),
    defaultStageDays: clampInt(source.defaultStageDays, 1, 60, 3),
    skipWeekendsInAuto: typeof source.skipWeekendsInAuto === 'boolean' ? source.skipWeekendsInAuto : true,
    viewMode: source.viewMode === 'month' ? 'month' : 'week'
  };
}

export interface StageEntry {
  discId: string;
  discName: string;
  stageId: string;
  title: string;
  dueDate: number | null;
  dueKey: string | null;
  completed: boolean;
  order: number;
}

export function collectStageEntries(disciplines: Discipline[], includeCompleted = false): StageEntry[] {
  const result: StageEntry[] = [];
  for (const discipline of Array.isArray(disciplines) ? disciplines : []) {
    if (!discipline || !discipline.plan || !Array.isArray(discipline.plan.items)) continue;
    discipline.plan.items.forEach((item, order) => {
      if (!item || !item.id) return;
      const completed = item.status === 'done';
      if (!includeCompleted && completed) return;
      const due = Number(item.dueDate);
      const hasDue = Number.isFinite(due) && due > 0;
      result.push({
        discId: discipline.id,
        discName: discipline.name || '',
        stageId: item.id,
        title: item.title || 'Этап',
        dueDate: hasDue ? due : null,
        dueKey: hasDue ? dayKey(due) : null,
        completed,
        order
      });
    });
  }
  return result;
}

export function countOverdueStages(disciplines: Discipline[], now: number = calendarNow()): number {
  const today = dayKey(now);
  return collectStageEntries(disciplines, false).filter(entry => entry.dueKey && today && entry.dueKey < today).length;
}

export function computeXpPenalty(disciplines: Discipline[], now: number = calendarNow()): { count: number; penalty: number; list: StageEntry[] } {
  const today = dayKey(now);
  const list = collectStageEntries(disciplines, false)
    .filter(entry => entry.dueKey && today && entry.dueKey < today)
    .sort((a, b) => ((a.dueDate || 0) - (b.dueDate || 0)) || a.order - b.order);
  return { count: list.length, penalty: list.length * OVERDUE_XP_PENALTY, list };
}

export function calcActivityStreak(activity: ActivityState, now: number = calendarNow()): number {
  let date = calendarDate(now);
  if (!date) return 0;
  if (!activity[dayKey(date)]) date = addDays(date, -1);
  if (!date) return 0;
  let streak = 0;
  let guard = 0;
  while (guard++ < 4000 && activity[dayKey(date)]) {
    streak++;
    date = addDays(date, -1);
    if (!date) break;
  }
  return streak;
}

export function activityDay(value: ActivityValueLike): { count: number; focusSec: number } {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return { count: Math.max(0, Number(value.count) || 0), focusSec: Math.max(0, Number(value.focusSec) || 0) };
  }
  return { count: Math.max(0, Number(value) || 0), focusSec: 0 };
}

type ActivityValueLike = number | { count?: number; focusSec?: number } | null | undefined;