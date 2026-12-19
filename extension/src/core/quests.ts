import { addQuestXP, addThemeXP, applyCounterAchievements, unlockAchievement } from './achievements';
import { dayKey, getWeekStart } from './calendar';
import { sanitizeAchState, sanitizeQuests } from './storage';
import { AchState, QuestEventResult, QuestItem, QuestPeriod, QuestState } from './types';

export const QUESTS_DAILY_COUNT = 2;
export const QUESTS_WEEKLY_COUNT = 1;

const DAILY_POOL: Omit<QuestItem, 'progress' | 'done' | 'discId' | 'match' | 'xpGiven'>[] = [
  { id: 'close_stage', type: 'close_stage', target: 1, xp: 15, title: 'Закрой 1 этап', icon: 'check', nav: { view: 'calendar' } },
  { id: 'srs_10', type: 'srs_review', target: 10, xp: 15, title: '10 повторений SRS', icon: 'refresh', nav: { view: 'mistakes' } },
  { id: 'focus_3', type: 'focus_session', target: 3, xp: 15, title: '3 фокус-сессии', icon: 'focus', nav: { focus: true } },
  { id: 'focus_50', type: 'focus_minutes', target: 50, xp: 15, title: '50 минут фокуса', icon: 'clock', nav: { focus: true } },
  { id: 'practice_5', type: 'practice_answer', target: 5, xp: 15, title: '5 ответов в практике', icon: 'pencil', nav: { view: 'practice' } },
  { id: 'read_chapter', type: 'chapter_done', target: 1, xp: 20, title: 'Дочитай главу', icon: 'book', nav: { view: 'books' } },
  { id: 'mindmap_1', type: 'mindmap_saved', target: 1, xp: 20, title: 'Собери карту понятий', icon: 'mindmap', nav: { view: 'books' } }
];

const WEEKLY_POOL: Omit<QuestItem, 'progress' | 'done' | 'discId' | 'match' | 'xpGiven'>[] = [
  { id: 'w_close_3', type: 'close_stage', target: 3, xp: 40, title: 'Закрой 3 этапа за неделю', icon: 'check', nav: { view: 'calendar' } },
  { id: 'w_srs_40', type: 'srs_review', target: 40, xp: 40, title: '40 повторений SRS', icon: 'refresh', nav: { view: 'mistakes' } },
  { id: 'w_focus_15', type: 'focus_session', target: 15, xp: 40, title: '15 фокус-сессий', icon: 'focus', nav: { focus: true } },
  { id: 'w_focus_300', type: 'focus_minutes', target: 300, xp: 40, title: '5 часов фокуса', icon: 'clock', nav: { focus: true } }
];

export const QUEST_POOL_DAILY = DAILY_POOL;
export const QUEST_POOL_WEEKLY = WEEKLY_POOL;
export const QUEST_POOL = [...DAILY_POOL, ...WEEKLY_POOL];

export function questHash(value: unknown): number {
  let hash = 2166136261;
  const text = String(value ?? '');
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function questRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6D2B79F5) >>> 0;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(pool: T[], seed: number | string | (() => number)): T[] {
  const list = Array.isArray(pool) ? pool.slice() : [];
  const random = typeof seed === 'function' ? seed : questRandom(typeof seed === 'number' ? seed : questHash(seed));
  for (let index = list.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [list[index], list[swap]] = [list[swap], list[index]];
  }
  return list;
}

export function questDayKey(now: number = Date.now()): string {
  return dayKey(now);
}

export function questWeekKey(now: number = Date.now()): string {
  const start = getWeekStart(now, 1);
  return dayKey(start);
}

function itemFromPool(def: Omit<QuestItem, 'progress' | 'done' | 'discId' | 'match' | 'xpGiven'>): QuestItem {
  return {
    id: def.id,
    type: def.type,
    target: def.target,
    progress: 0,
    done: false,
    xp: def.xp,
    title: def.title,
    icon: def.icon,
    nav: def.nav,
    discId: null,
    match: null,
    xpGiven: false
  };
}

export function questRollPeriod(pool: typeof DAILY_POOL | typeof WEEKLY_POOL, count: number, key: string): QuestItem[] {
  if (!key) return [];
  return seededShuffle(pool, questHash(key)).slice(0, count).map(itemFromPool);
}

export function questRoll(now: number = Date.now()): QuestState {
  return {
    daily: { key: questDayKey(now), items: questRollPeriod(DAILY_POOL, QUESTS_DAILY_COUNT, questDayKey(now)) },
    weekly: { key: questWeekKey(now), items: questRollPeriod(WEEKLY_POOL, QUESTS_WEEKLY_COUNT, questWeekKey(now)) }
  };
}

export function normalizeQuestPeriod(raw: QuestPeriod, expectedKey: string): QuestPeriod {
  if (!raw || raw.key !== expectedKey || !Array.isArray(raw.items) || !raw.items.length) {
    return { key: expectedKey, items: [] };
  }
  return { key: raw.key, items: raw.items };
}

export function getQuests(state: QuestState, now: number = Date.now()): QuestState {
  const day = questDayKey(now);
  const week = questWeekKey(now);
  const source = sanitizeQuests(state);
  const daily = normalizeQuestPeriod(source.daily, day);
  const weekly = normalizeQuestPeriod(source.weekly, week);
  return {
    daily: daily.items.length ? daily : { key: day, items: questRollPeriod(DAILY_POOL, QUESTS_DAILY_COUNT, day) },
    weekly: weekly.items.length ? weekly : { key: week, items: questRollPeriod(WEEKLY_POOL, QUESTS_WEEKLY_COUNT, week) }
  };
}

function checkDailyPerfect(quests: QuestState, ach: AchState, now: number): { ach: AchState; unlocked: boolean; def: ReturnType<typeof unlockAchievement>['def'] } {
  const items = quests.daily.items;
  if (!items.length || !items.every(item => item.done)) return { ach, unlocked: false, def: null };
  const result = unlockAchievement(ach, 'daily_perfect', now);
  return { ach: result.state, unlocked: result.unlocked, def: result.def };
}

export interface QuestEventOptions {
  discId?: string | null;
  match?: number | null;
}

export function questEvent(
  questsRaw: QuestState,
  achRaw: AchState,
  type: string,
  amount = 1,
  meta: QuestEventOptions = {},
  now: number = Date.now()
): QuestEventResult {
  const eventType = String(type ?? '');
  const step = Math.max(0, Math.floor(Number(amount) || 0));
  if (!eventType || !step) {
    return { quests: getQuests(questsRaw, now), ach: sanitizeAchState(achRaw), completed: [], xpAdded: 0 };
  }
  const quests = getQuests(questsRaw, now);
  let ach = sanitizeAchState(achRaw);
  const completed: QuestItem[] = [];
 let xpAdded = 0;

  for (const period of [quests.daily, quests.weekly]) {
    for (const quest of period.items) {
      if (!quest || quest.type !== eventType || quest.done) continue;
      if (!quest.discId && meta.discId) quest.discId = String(meta.discId);
      if (quest.match == null && Number.isInteger(Number(meta.match))) quest.match = Number(meta.match);
      quest.progress = Math.min(quest.target, quest.progress + step);
      if (quest.progress < quest.target) continue;
      quest.done = true;
      if (!quest.xpGiven) {
        quest.xpGiven = true;
        const xp = Math.max(0, Math.round(Number(quest.xp) || 0));
        if (xp) {
          if (quest.discId) ach = addThemeXP(ach, quest.discId, quest.match == null ? 'all' : quest.match, xp, 'quest');
          else ach = addQuestXP(ach, xp);
          xpAdded += xp;
        }
      }
      completed.push(quest);
    }
  }

  const perfect = checkDailyPerfect(quests, ach, now);
  ach = perfect.ach;
  if (perfect.unlocked) {
    completed.push({ ...quests.daily.items[0], id: 'daily_perfect', title: 'Перфекционист дня', xp: 0 });
  }
  ach = applyCounterAchievements(ach, now).state;
  return { quests, ach, completed, xpAdded };
}

export function getQuestProgress(quest: QuestItem): number {
  return Math.round(quest.progress / Math.max(1, quest.target) * 100);
}