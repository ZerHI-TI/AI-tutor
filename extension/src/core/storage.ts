import { calcActivityStreak, dayKey, getWeekStart, sanitizeCalendarSettings } from './calendar';
import {
  AchState,
  ActivityState,
  CalendarSettings,
  Discipline,
  Hotkeys,
  MistakeEntry,
  PomodoroSession,
  PomodoroStreak,
  QuestItem,
  QuestPeriod,
  QuestState,
  SyncConflictStrategy,
  SyncDocument,
  SyncKey,
  SyncMergeResult,
  TopicHistory,
  TopicMastery,
  TopicMasteryState,
  UsageBudget,
  UsageEntry,
  UsagePrices,
  UsagePrice
} from './types';

export const USAGE_LOG_LIMIT = 5000;
export const USAGE_LOG_DAYS = 180;
export const MISTAKES_LIMIT = 500;
export const MASTERY_HISTORY_LIMIT = 20;
export const POMODORO_SESSIONS_LIMIT = 5000;
export const POMODORO_SESSIONS_DAYS = 365;
export const POMODORO_STREAK_FREEZES_CAP = 60;

export const EMPTY_USAGE_BUDGET: UsageBudget = {
  dayTokens: 0,
  monthTokens: 0,
  dayUsd: 0,
  monthUsd: 0,
  action: 'warn'
};

export const EMPTY_QUEST_STATE: QuestState = {
  daily: { key: '', items: [] },
  weekly: { key: '', items: [] }
};

export const EMPTY_ACH_STATE: AchState = {
  thematic: {},
  unlocked: {},
  projectAch: [],
  counters: {
    messages: 0,
    tasksAccepted: 0,
    stagesCompleted: 0,
    materials: 0,
    cardsReviewed: 0,
    examsPassed: 0,
    satWeek: null,
    sunWeek: null,
    pomodoroSessions: 0,
    pomodoroFocusMin: 0,
    pomodoroStreak: 0,
    mindmapsBuilt: 0,
    codeReviews: 0,
    codeCleanReviews: 0,
    codeAcceptedStreak: 0
  },
  events: [],
  lastActive: null,
  xpPenalty: 0,
  questXp: 0,
  returnsCount: 0,
  overdueRecoveredCount: 0
};

export const EMPTY_POMODORO_STREAK: PomodoroStreak = {
  current: 0,
  best: 0,
  lastDay: null,
  freezes: { used: [] },
  returnSeenFor: null
};

export interface StateStore {
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T): void;
}

export function createMemoryStore(initial: Record<string, unknown> = {}): StateStore {
  const data = new Map<string, unknown>(Object.entries(initial));
  return {
    get<T>(key: string): T | undefined {
      return data.get(key) as T | undefined;
    },
    set<T>(key: string, value: T): void {
      data.set(key, value);
    }
  };
}

export function safeJsonParse<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function num(value: unknown): number {
  const result = Number(value);
  return Number.isFinite(result) && result > 0 ? result : 0;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const result = Number(value);
  if (!Number.isFinite(result)) return fallback;
  return Math.min(max, Math.max(min, result));
}

export function normTopic(topic: unknown): string {
  return str(topic).toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function normQuestion(question: unknown): string {
  return str(question).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function expectedTaskSec(difficulty: unknown): number {
  const value = Number(difficulty);
  const diff = Number.isFinite(value) ? Math.min(14, Math.max(1, value)) : 6;
  return 25 + diff * 5;
}

export function computeMasteryFromHistory(history: TopicHistory[]): Pick<TopicMastery, 'score' | 'accuracy' | 'firstTryRate' | 'avgTimeSec' | 'avgDifficulty'> {
  const list = Array.isArray(history) ? history : [];
  if (!list.length) return { score: 0, accuracy: 0, firstTryRate: 0, avgTimeSec: 0, avgDifficulty: 0 };
  const alpha = 0.25;
  let accuracy = 0;
  let independent = 0;
  let speed = 1;
  let avgTime = 0;
  let avgDifficulty = 6;
  let initialized = false;
  for (const row of list) {
    const score = Math.min(1, Math.max(0, Number(row.score) || 0));
    const attempts = Math.max(1, Math.round(Number(row.attempts) || 1));
    const timeSec = Math.max(0, Number(row.timeSec) || 0);
    const difficulty = Number.isFinite(Number(row.difficulty)) ? Number(row.difficulty) : 6;
    const speedRatio = timeSec > 0 ? Math.min(1.25, expectedTaskSec(difficulty) / timeSec) : 1;
    if (!initialized) {
      accuracy = score;
      independent = score > 0 && attempts === 1 ? 1 : 0;
      speed = speedRatio;
      avgTime = timeSec;
      avgDifficulty = difficulty;
      initialized = true;
    } else {
      accuracy = accuracy * (1 - alpha) + score * alpha;
      independent = independent * (1 - alpha) + (score > 0 && attempts === 1 ? 1 : 0) * alpha;
      speed = speed * (1 - alpha) + speedRatio * alpha;
      if (timeSec > 0) avgTime = avgTime * (1 - alpha) + timeSec * alpha;
      avgDifficulty = avgDifficulty * (1 - alpha) + difficulty * alpha;
    }
  }
  return {
    score: Math.round(100 * (0.60 * accuracy + 0.25 * independent + 0.15 * Math.min(1, speed))),
    accuracy: Math.round(accuracy * 100),
    firstTryRate: Math.round(independent * 100),
    avgTimeSec: Math.round(avgTime),
    avgDifficulty: Math.round(avgDifficulty * 10) / 10
  };
}

export function sanitizeTopicMastery(raw: unknown): TopicMasteryState {
  const source = isObject(raw) ? raw : {};
  const result: TopicMasteryState = {};
  for (const [rawKey, rawEntry] of Object.entries(source)) {
    if (!isObject(rawEntry)) continue;
    const topic = str(rawEntry.topic) || str(rawKey);
    const norm = str(rawEntry.normTopic) || normTopic(topic);
    if (!norm) continue;
    const key = str(rawEntry.key) || rawKey;
    const history: TopicHistory[] = asArray(rawEntry.history)
      .filter(isObject)
      .map(row => ({
        score: Math.min(1, Math.max(0, Number(row.score) || 0)),
        attempts: Math.max(1, Math.round(Number(row.attempts) || 1)),
        timeSec: Math.max(0, Math.round(Number(row.timeSec) || 0)),
        difficulty: row.difficulty == null || !Number.isFinite(Number(row.difficulty)) ? null : Number(row.difficulty),
        at: num(row.at),
        sourceId: row.sourceId == null || str(row.sourceId) === '' ? null : str(row.sourceId)
      }))
      .filter(row => row.at > 0)
      .sort((a, b) => a.at - b.at)
      .slice(-MASTERY_HISTORY_LIMIT);
    const createdAt = num(rawEntry.createdAt) || (history[0]?.at ?? 0) || Date.now();
    const updatedAt = Math.max(num(rawEntry.updatedAt), history.at(-1)?.at ?? 0, createdAt);
    const computed = computeMasteryFromHistory(history);
    result[key] = {
      key,
      topic: topic || key,
      normTopic: norm,
      discId: rawEntry.discId == null || str(rawEntry.discId) === '' ? null : str(rawEntry.discId),
      history,
      totalChecks: Math.max(0, Math.round(Number(rawEntry.totalChecks) || history.length)),
      errorCount: Math.max(0, Math.round(Number(rawEntry.errorCount) || history.filter(row => row.score < 1).length)),
      createdAt,
      updatedAt,
      ...computed
    };
  }
  return result;
}

export function sanitizeMistakes(raw: unknown): MistakeEntry[] {
  const entries = asArray(raw).filter(isObject).map(rawEntry => {
    const topic = str(rawEntry.topic).trim();
    const question = str(rawEntry.question).trim();
    const id = str(rawEntry.id).trim();
    if (!id || !topic || !question) return null;
    const srsRaw = isObject(rawEntry.srs) ? rawEntry.srs : {};
    const entry: MistakeEntry = {
      id,
      topic,
      normTopic: str(rawEntry.normTopic) || normTopic(topic),
      qNorm: str(rawEntry.qNorm) || normQuestion(question),
      discId: rawEntry.discId == null || str(rawEntry.discId) === '' ? null : str(rawEntry.discId),
      discName: str(rawEntry.discName),
      kind: str(rawEntry.kind) || 'task',
      question,
      options: Array.isArray(rawEntry.options) ? rawEntry.options.map(str) : null,
      correctAnswer: str(rawEntry.correctAnswer),
      userAnswer: str(rawEntry.userAnswer),
      feedback: str(rawEntry.feedback),
      difficulty: rawEntry.difficulty == null || !Number.isFinite(Number(rawEntry.difficulty)) ? null : Number(rawEntry.difficulty),
      createdAt: num(rawEntry.createdAt) || Date.now(),
      lastAttemptAt: num(rawEntry.lastAttemptAt) || num(rawEntry.createdAt) || Date.now(),
      errorCount: Math.max(1, Math.round(Number(rawEntry.errorCount) || 1)),
      srs: {
        stage: Math.max(0, Math.round(Number(srsRaw.stage) || 0)),
        reps: Math.max(0, Math.round(Number(srsRaw.reps) || 0)),
        dueAt: srsRaw.dueAt == null ? null : num(srsRaw.dueAt) || null
      },
      resolvedAt: rawEntry.resolvedAt == null ? null : num(rawEntry.resolvedAt) || null
    };
    return entry;
  }).filter((entry): entry is MistakeEntry => !!entry);
  return capMistakes(entries);
}

function capMistakes(entries: MistakeEntry[]): MistakeEntry[] {
  const sorted = [...entries].sort((a, b) => b.createdAt - a.createdAt);
  if (sorted.length <= MISTAKES_LIMIT) return sorted;
  const resolved = sorted.filter(entry => entry.resolvedAt).sort((a, b) => (a.resolvedAt || 0) - (b.resolvedAt || 0));
  const drop = new Set(resolved.slice(0, sorted.length - MISTAKES_LIMIT).map(entry => entry.id));
  return drop.size ? sorted.filter(entry => !drop.has(entry.id)) : sorted.slice(0, MISTAKES_LIMIT);
}

export function sanitizeUsageBudget(raw: unknown): UsageBudget {
  const source = isObject(raw) ? raw : {};
  return {
    dayTokens: Math.round(num(source.dayTokens)),
    monthTokens: Math.round(num(source.monthTokens)),
    dayUsd: num(source.dayUsd),
    monthUsd: num(source.monthUsd),
    action: source.action === 'block' ? 'block' : 'warn'
  };
}

export function sanitizeUsagePrices(raw: unknown): UsagePrices {
  const source = isObject(raw) ? raw : {};
  const result: UsagePrices = {};
  for (const [key, value] of Object.entries(source)) {
    const name = key.trim();
    if (!name || !isObject(value)) continue;
    result[name] = { prompt: num(value.prompt), completion: num(value.completion) };
  }
  return result;
}

export function sanitizeUsageLog(raw: unknown): UsageEntry[] {
  const entries = asArray(raw).filter(isObject).map(rawEntry => {
    const ts = num(rawEntry.ts);
    if (!ts) return null;
    const promptTokens = Math.round(num(rawEntry.promptTokens));
    const completionTokens = Math.round(num(rawEntry.completionTokens));
    const totalTokens = Math.round(num(rawEntry.totalTokens)) || promptTokens + completionTokens;
    if (!totalTokens) return null;
    return {
      ts,
      role: str(rawEntry.role) || 'chat',
      model: str(rawEntry.model),
      promptTokens,
      completionTokens,
      totalTokens,
      costUsd: num(rawEntry.costUsd),
      estimated: !!rawEntry.estimated
    } satisfies UsageEntry;
  }).filter((entry): entry is UsageEntry => !!entry);
  return pruneUsage(entries, Date.now());
}

export function pruneUsage(entries: UsageEntry[], now: number = Date.now()): UsageEntry[] {
  const minTs = now - USAGE_LOG_DAYS * 24 * 60 * 60 * 1000;
  const alive = entries.filter(entry => entry.ts >= minTs).sort((a, b) => a.ts - b.ts);
  return alive.length > USAGE_LOG_LIMIT ? alive.slice(alive.length - USAGE_LOG_LIMIT) : alive;
}

export function sanitizePomodoroSessions(raw: unknown, now: number = Date.now()): PomodoroSession[] {
  const entries = asArray(raw).filter(isObject).map(rawEntry => {
    const id = str(rawEntry.id).trim();
    const mode = rawEntry.mode;
    if (!id || (mode !== 'focus' && mode !== 'short' && mode !== 'long')) return null;
    const startedAt = Number(rawEntry.startedAt);
    const endedAt = Number(rawEntry.endedAt);
    const actualSec = Number(rawEntry.actualSec);
    if (!Number.isFinite(startedAt) || !Number.isFinite(endedAt) || !Number.isFinite(actualSec)) return null;
    return {
      id,
      mode,
      startedAt,
      endedAt,
      plannedSec: Math.max(0, Math.round(Number(rawEntry.plannedSec) || actualSec)),
      actualSec: Math.max(0, Math.round(actualSec)),
      completed: !!rawEntry.completed,
      interruptions: Math.max(0, Math.round(Number(rawEntry.interruptions) || 0)),
      label: rawEntry.label == null || str(rawEntry.label).trim() === '' ? null : str(rawEntry.label).slice(0, 200),
      discId: rawEntry.discId == null ? null : str(rawEntry.discId),
      projectId: rawEntry.projectId == null ? null : str(rawEntry.projectId),
      bookId: rawEntry.bookId == null ? null : str(rawEntry.bookId)
    } satisfies PomodoroSession;
  }).filter((entry): entry is PomodoroSession => !!entry);
  return prunePomodoroSessions(entries, now);
}

export function prunePomodoroSessions(entries: PomodoroSession[], now: number = Date.now()): PomodoroSession[] {
  const cutoff = now - POMODORO_SESSIONS_DAYS * 24 * 60 * 60 * 1000;
  const alive = entries.filter(entry => entry.endedAt >= cutoff).sort((a, b) => a.endedAt - b.endedAt);
  return alive.length > POMODORO_SESSIONS_LIMIT ? alive.slice(alive.length - POMODORO_SESSIONS_LIMIT) : alive;
}

export function sanitizePomodoroStreak(raw: unknown): PomodoroStreak {
  const source = isObject(raw) ? raw : {};
  const current = Math.max(0, Math.round(Number(source.current) || 0));
  const best = Math.max(current, Math.max(0, Math.round(Number(source.best) || 0)));
  const freezesRaw = isObject(source.freezes) ? source.freezes.used : [];
  const seen = new Set<string>();
  const used: string[] = [];
  for (const value of asArray(freezesRaw)) {
    const key = str(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || seen.has(key)) continue;
    seen.add(key);
    used.push(key);
  }
  used.sort();
  return {
    current,
    best,
    lastDay: /^\d{4}-\d{2}-\d{2}$/.test(str(source.lastDay)) ? str(source.lastDay) : null,
    freezes: { used: used.length > POMODORO_STREAK_FREEZES_CAP ? used.slice(-POMODORO_STREAK_FREEZES_CAP) : used },
    returnSeenFor: /^\d{4}-\d{2}-\d{2}$/.test(str(source.returnSeenFor)) ? str(source.returnSeenFor) : null
  };
}

export function sanitizeQuestItem(raw: unknown): QuestItem | null {
  if (!isObject(raw)) return null;
  const id = str(raw.id).trim();
  const type = str(raw.type).trim();
  const target = Math.floor(Number(raw.target));
  if (!id || !type || !(target > 0)) return null;
  let progress = Math.max(0, Math.floor(Number(raw.progress) || 0));
  const xpGiven = !!raw.xpGiven;
  if (xpGiven) progress = target;
  return {
    id,
    type,
    target,
    progress: Math.min(target, progress),
    done: !!raw.done || progress >= target,
    xp: Math.max(0, Math.floor(Number(raw.xp) || 0)),
    title: str(raw.title) || id,
    icon: str(raw.icon) || 'target',
    nav: isObject(raw.nav) ? raw.nav : null,
    discId: raw.discId == null || str(raw.discId) === '' ? null : str(raw.discId),
    match: Number.isInteger(Number(raw.match)) ? Number(raw.match) : null,
    xpGiven
  };
}

export function sanitizeQuestPeriod(raw: unknown): QuestPeriod {
  if (!isObject(raw)) return { key: '', items: [] };
  const key = /^\d{4}-\d{2}-\d{2}$/.test(str(raw.key)) ? str(raw.key) : '';
  const items: QuestItem[] = [];
  const seen = new Set<string>();
  for (const value of asArray(raw.items)) {
    const item = sanitizeQuestItem(value);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    items.push(item);
  }
  return { key, items };
}

export function sanitizeQuests(raw: unknown): QuestState {
  const source = isObject(raw) ? raw : {};
  return {
    daily: sanitizeQuestPeriod(source.daily),
    weekly: sanitizeQuestPeriod(source.weekly)
  };
}

export function sanitizeAchState(raw: unknown): AchState {
  const source = isObject(raw) ? raw : {};
  const countersRaw = isObject(source.counters) ? source.counters : {};
  const counters: Record<string, number | string | null> = { ...EMPTY_ACH_STATE.counters };
  for (const [key, value] of Object.entries(countersRaw)) {
    if (typeof value === 'number' && Number.isFinite(value)) counters[key] = value;
    else if (typeof value === 'string') counters[key] = value;
    else if (value == null) counters[key] = null;
  }
  const unlocked: Record<string, number> = {};
  if (isObject(source.unlocked)) {
    for (const [key, value] of Object.entries(source.unlocked)) {
      const ts = num(value);
      if (key && ts) unlocked[key] = ts;
    }
  }
  const thematic: Record<string, Record<string, unknown>> = {};
  if (isObject(source.thematic)) {
    for (const [key, value] of Object.entries(source.thematic)) {
      if (isObject(value)) thematic[key] = value;
    }
  }
  const images: Record<string, string> = {};
  if (isObject(source.images)) {
    for (const [key, value] of Object.entries(source.images)) {
      if (key && typeof value === 'string' && value) images[key] = value;
    }
  }
  return {
    thematic,
    unlocked,
    projectAch: asArray(source.projectAch).filter(isObject),
    counters,
    events: asArray(source.events).filter(isObject).map(event => ({
      date: str(event.date),
      text: str(event.text),
      kind: str(event.kind)
    })).filter(event => event.text).slice(0, 100),
    ...(Object.keys(images).length ? { images } : {}),
    lastActive: typeof source.lastActive === 'string' ? source.lastActive : null,
    xpPenalty: Math.max(0, Number(source.xpPenalty) || 0),
    questXp: Math.max(0, Math.floor(Number(source.questXp) || 0)),
    returnsCount: Math.max(0, Math.floor(Number(source.returnsCount) || 0)),
    overdueRecoveredCount: Math.max(0, Math.floor(Number(source.overdueRecoveredCount) || 0))
  };
}

export function sanitizeActivity(raw: unknown): ActivityState {
  const source = isObject(raw) ? raw : {};
  const result: ActivityState = {};
  for (const [key, value] of Object.entries(source)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
    if (isObject(value)) {
      result[key] = { count: Math.max(0, Number(value.count) || 0), focusSec: Math.max(0, Number(value.focusSec) || 0) };
    } else {
      const count = Math.max(0, Number(value) || 0);
      if (count) result[key] = count;
    }
  }
  return result;
}

export function sanitizeDisciplines(raw: unknown): Discipline[] {
  // Ключ только читается плагином: сохраняем все поля дисциплин без потерь,
  // чтобы не обеднять sync-файл и бэкап для Electron.
  return asArray(raw)
    .filter(isObject)
    .filter(item => str(item.id) || str(item.name))
    .map(item => ({ ...item })) as unknown as Discipline[];
}

export function sanitizeHotkeys(raw: unknown): Hotkeys {
  const source = isObject(raw) ? raw : {};
  const result: Hotkeys = {};
  for (const [key, value] of Object.entries(source)) {
    if (key && typeof value === 'string') result[key] = value;
  }
  return result;
}

const SANITIZERS: Record<SyncKey, (value: unknown) => unknown> = {
  topic_mastery: sanitizeTopicMastery,
  mistake_journal: sanitizeMistakes,
  usage_log: sanitizeUsageLog,
  usage_budget: sanitizeUsageBudget,
  usage_prices: sanitizeUsagePrices,
  pomodoro_sessions: sanitizePomodoroSessions,
  pomodoro_streak: sanitizePomodoroStreak,
  store_quests: sanitizeQuests,
  ach_state: sanitizeAchState,
  activity: sanitizeActivity,
  disciplines: sanitizeDisciplines,
  calendar_settings: sanitizeCalendarSettings,
  hotkeys: sanitizeHotkeys
};

export function normalizeSyncDocument(raw: unknown): SyncDocument {
  if (!isObject(raw)) return { version: 1, keys: {} };
  const keysRaw = isObject(raw.keys) ? raw.keys : {};
  const keys: SyncDocument['keys'] = {};
  for (const [key, entry] of Object.entries(keysRaw)) {
    if (!(key in SANITIZERS) || !isObject(entry)) continue;
    const syncKey = key as SyncKey;
    const value = SANITIZERS[syncKey](entry.value);
    const ts = Math.max(0, Math.round(Number(entry.ts) || 0));
    keys[syncKey] = { value, ts };
  }
  return { version: 1, keys };
}

function entryTs(entry: { ts?: unknown } | undefined, fallback = 0): number {
  const ts = Number(entry?.ts);
  return Number.isFinite(ts) && ts > 0 ? ts : fallback;
}

function pickByStrategy<T>(
  local: T | undefined,
  remote: T | undefined,
  localTs: number,
  remoteTs: number,
  strategy: SyncConflictStrategy
): { value: T | undefined; ts: number; fromRemote: boolean } {
  if (local === undefined) return { value: remote, ts: remoteTs, fromRemote: true };
  if (remote === undefined) return { value: local, ts: localTs, fromRemote: false };
  if (strategy === 'prefer-vscode') return { value: local, ts: Math.max(localTs, remoteTs), fromRemote: false };
  if (strategy === 'prefer-electron') return { value: remote, ts: Math.max(localTs, remoteTs), fromRemote: true };
  return remoteTs >= localTs
    ? { value: remote, ts: Math.max(localTs, remoteTs), fromRemote: true }
    : { value: local, ts: Math.max(localTs, remoteTs), fromRemote: false };
}

function mergeTopicMastery(local: TopicMasteryState, remote: TopicMasteryState, strategy: SyncConflictStrategy): TopicMasteryState {
  const result: TopicMasteryState = {};
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const left = local[key];
    const right = remote[key];
    if (!left) { result[key] = right; continue; }
    if (!right) { result[key] = left; continue; }
    const base = (strategy === 'prefer-vscode' || (strategy === 'newest' && left.updatedAt >= right.updatedAt)) ? left : right;
    const historyByKey = new Map<string, TopicHistory>();
    for (const row of [...left.history, ...right.history]) {
      historyByKey.set(`${row.at}|${row.sourceId || ''}|${row.score}|${row.attempts}|${row.timeSec}`, row);
    }
    const history = [...historyByKey.values()].sort((a, b) => a.at - b.at).slice(-MASTERY_HISTORY_LIMIT);
    const createdAt = Math.min(left.createdAt, right.createdAt);
    const updatedAt = Math.max(left.updatedAt, right.updatedAt, history.at(-1)?.at ?? 0);
    result[key] = {
      ...base,
      history,
      createdAt,
      updatedAt,
      totalChecks: Math.max(left.totalChecks, right.totalChecks, history.length),
      errorCount: Math.max(left.errorCount, right.errorCount),
      ...computeMasteryFromHistory(history)
    };
  }
  return result;
}

function mergeMistakes(local: MistakeEntry[], remote: MistakeEntry[], strategy: SyncConflictStrategy): MistakeEntry[] {
  const byId = new Map<string, MistakeEntry>();
  for (const entry of [...local, ...remote]) {
    const existing = byId.get(entry.id);
    if (!existing || entry.lastAttemptAt > existing.lastAttemptAt || (entry.lastAttemptAt === existing.lastAttemptAt && strategy === 'prefer-vscode')) {
      byId.set(entry.id, entry);
    }
  }
  const byNatural = new Map<string, MistakeEntry>();
  for (const entry of byId.values()) {
    const key = `${entry.discId || ''}|${entry.normTopic}|${entry.qNorm}`;
    const existing = byNatural.get(key);
    if (!existing || entry.lastAttemptAt > existing.lastAttemptAt) byNatural.set(key, entry);
  }
  return capMistakes([...byNatural.values()]);
}

function usageIdentity(entry: UsageEntry): string {
  return `${entry.ts}|${entry.role}|${entry.model}|${entry.promptTokens}|${entry.completionTokens}`;
}

function mergeUsageLog(local: UsageEntry[], remote: UsageEntry[], now: number): UsageEntry[] {
  const map = new Map<string, UsageEntry>();
  for (const entry of [...local, ...remote]) {
    const key = usageIdentity(entry);
    if (!map.has(key)) map.set(key, entry);
  }
  return pruneUsage([...map.values()], now);
}

function mergeSessions(local: PomodoroSession[], remote: PomodoroSession[], now: number): PomodoroSession[] {
  const map = new Map<string, PomodoroSession>();
  for (const entry of [...local, ...remote]) {
    const existing = map.get(entry.id);
    if (!existing || entry.endedAt > existing.endedAt) map.set(entry.id, entry);
  }
  return prunePomodoroSessions([...map.values()], now);
}

function mergeStreak(local: PomodoroStreak, remote: PomodoroStreak): PomodoroStreak {
  const used = [...new Set([...local.freezes.used, ...remote.freezes.used])].sort();
  return {
    current: Math.max(local.current, remote.current),
    best: Math.max(local.best, remote.best),
    lastDay: [local.lastDay, remote.lastDay].filter((value): value is string => !!value).sort().at(-1) ?? null,
    freezes: { used: used.length > POMODORO_STREAK_FREEZES_CAP ? used.slice(-POMODORO_STREAK_FREEZES_CAP) : used },
    returnSeenFor: [local.returnSeenFor, remote.returnSeenFor].filter((value): value is string => !!value).sort().at(-1) ?? null
  };
}

function mergeQuestPeriod(local: QuestPeriod, remote: QuestPeriod, expectedKey: string): QuestPeriod {
  if (!local.items.length) return remote;
  if (!remote.items.length) return local;
  if (local.key !== remote.key) {
    if (local.key === expectedKey) return local;
    if (remote.key === expectedKey) return remote;
    return local.key > remote.key ? local : remote;
  }
  const items = new Map<string, QuestItem>();
  for (const item of [...local.items, ...remote.items]) {
    const existing = items.get(item.id);
    if (!existing) {
      items.set(item.id, item);
      continue;
    }
    const left = item.progress >= existing.progress ? item : existing;
    items.set(item.id, {
      ...left,
      progress: Math.max(existing.progress, item.progress),
      done: existing.done || item.done,
      xpGiven: existing.xpGiven || item.xpGiven,
      discId: left.discId ?? existing.discId,
      match: left.match ?? existing.match
    });
  }
  return { key: local.key, items: [...items.values()] };
}

function mergeQuests(local: QuestState, remote: QuestState, now: number): QuestState {
  const day = dayKey(now);
  const weekDate = getWeekStart(now, 1);
  const week = dayKey(weekDate);
  return {
    daily: mergeQuestPeriod(local.daily, remote.daily, day),
    weekly: mergeQuestPeriod(local.weekly, remote.weekly, week)
  };
}

function mergeThemeSources(localRaw: unknown, remoteRaw: unknown): Record<string, number> {
  const local = isObject(localRaw) ? localRaw : {};
  const remote = isObject(remoteRaw) ? remoteRaw : {};
  const result: Record<string, number> = {};
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    result[key] = Math.max(Number(local[key]) || 0, Number(remote[key]) || 0);
  }
  return result;
}

function mergeThematic(localRaw: unknown, remoteRaw: unknown): Record<string, Record<string, unknown>> {
  const local = isObject(localRaw) ? localRaw : {};
  const remote = isObject(remoteRaw) ? remoteRaw : {};
  const result: Record<string, Record<string, unknown>> = {};
  for (const discId of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const left = isObject(local[discId]) ? local[discId] as Record<string, unknown> : null;
    const right = isObject(remote[discId]) ? remote[discId] as Record<string, unknown> : null;
    if (!left) { if (right) result[discId] = right; continue; }
    if (!right) { result[discId] = left; continue; }
    const themes = new Map<string, Record<string, unknown>>();
    for (const theme of [...asArray(left.themes), ...asArray(right.themes)]) {
      if (!isObject(theme)) continue;
      const id = str(theme.id) || JSON.stringify(theme);
      const existing = themes.get(id);
      if (!existing) { themes.set(id, theme); continue; }
      const better = (Number(theme.xp) || 0) > (Number(existing.xp) || 0) ? theme : existing;
      themes.set(id, {
        ...existing,
        ...theme,
        ...better,
        locked: !!existing.locked && !!theme.locked,
        sources: mergeThemeSources(existing.sources, theme.sources)
      });
    }
    const bonus = new Map<string, Record<string, unknown>>();
    for (const item of [...asArray(left.bonus), ...asArray(right.bonus)]) {
      if (!isObject(item)) continue;
      const id = str(item.id) || JSON.stringify(item);
      const existing = bonus.get(id);
      if (!existing) { bonus.set(id, item); continue; }
      bonus.set(id, {
        ...existing,
        ...item,
        unlocked: existing.unlocked || item.unlocked || null
      });
    }
    const created = [Number(left.createdAt) || 0, Number(right.createdAt) || 0].filter(value => value > 0);
    result[discId] = {
      ...left,
      ...right,
      themes: [...themes.values()],
      bonus: [...bonus.values()],
      reserve: Math.max(Number(left.reserve) || 0, Number(right.reserve) || 0),
      createdAt: created.length ? Math.min(...created) : 0
    };
  }
  return result;
}

function mergeAch(local: AchState, remote: AchState, strategy: SyncConflictStrategy, localTs: number, remoteTs: number): AchState {
  const unlocked: Record<string, number> = { ...local.unlocked };
  for (const [key, value] of Object.entries(remote.unlocked)) {
    unlocked[key] = unlocked[key] ? Math.min(unlocked[key], value) : value;
  }
  const counters: Record<string, number | string | null> = { ...local.counters };
  for (const [key, value] of Object.entries(remote.counters)) {
    const left = counters[key];
    if (typeof left === 'number' && typeof value === 'number') counters[key] = Math.max(left, value);
    else if (left == null || typeof value === 'string') counters[key] = value ?? left;
  }
  const eventMap = new Map<string, { date: string; text: string; kind: string }>();
  for (const event of [...local.events, ...remote.events]) eventMap.set(`${event.date}|${event.text}`, event);
  const projectMap = new Map<string, Record<string, unknown>>();
  for (const entry of [...local.projectAch, ...remote.projectAch]) {
    const key = str(entry.id) || JSON.stringify(entry);
    projectMap.set(key, entry);
  }
  const images: Record<string, string> = {};
  for (const source of [local.images, remote.images]) {
    if (!isObject(source)) continue;
    for (const [key, value] of Object.entries(source)) {
      if (key && typeof value === 'string' && value) images[key] = value;
    }
  }
  const base = pickByStrategy(local, remote, localTs, remoteTs, strategy).value ?? local;
  return {
    ...base,
    thematic: mergeThematic(local.thematic, remote.thematic),
    unlocked,
    counters,
    events: [...eventMap.values()].slice(0, 100),
    projectAch: [...projectMap.values()],
    ...(Object.keys(images).length ? { images } : {}),
    lastActive: [local.lastActive, remote.lastActive].filter((value): value is string => !!value).sort().at(-1) ?? null,
    xpPenalty: Math.max(local.xpPenalty, remote.xpPenalty),
    questXp: Math.max(local.questXp, remote.questXp),
    returnsCount: Math.max(local.returnsCount, remote.returnsCount),
    overdueRecoveredCount: Math.max(local.overdueRecoveredCount, remote.overdueRecoveredCount)
  };
}

function mergeActivity(local: ActivityState, remote: ActivityState): ActivityState {
  const result: ActivityState = { ...local };
  for (const [key, value] of Object.entries(remote)) {
    const left = result[key];
    if (left === undefined) { result[key] = value; continue; }
    const leftValue = typeof left === 'number' ? { count: left, focusSec: 0 } : left;
    const rightValue = typeof value === 'number' ? { count: value, focusSec: 0 } : value;
    result[key] = {
      count: Math.max(leftValue.count, rightValue.count),
      focusSec: Math.max(leftValue.focusSec, rightValue.focusSec)
    };
  }
  return result;
}

export function mergeSyncDocuments(
  localRaw: SyncDocument,
  remoteRaw: SyncDocument,
  strategy: SyncConflictStrategy = 'newest',
  now: number = Date.now()
): SyncMergeResult {
  const local = normalizeSyncDocument(localRaw);
  const remote = normalizeSyncDocument(remoteRaw);
  const keys: SyncDocument['keys'] = {};
  let changed = false;

  for (const key of Object.keys({ ...local.keys, ...remote.keys }) as SyncKey[]) {
    const leftEntry = local.keys[key];
    const rightEntry = remote.keys[key];
    const leftTs = entryTs(leftEntry);
    const rightTs = entryTs(rightEntry);
    const left = leftEntry?.value;
    const right = rightEntry?.value;
    let value: unknown;
    let ts = Math.max(leftTs, rightTs);

    switch (key) {
      case 'topic_mastery':
        value = mergeTopicMastery(
          sanitizeTopicMastery(left),
          sanitizeTopicMastery(right),
          strategy
        );
        break;
      case 'mistake_journal':
        value = mergeMistakes(sanitizeMistakes(left), sanitizeMistakes(right), strategy);
        break;
      case 'usage_log':
        value = mergeUsageLog(sanitizeUsageLog(left), sanitizeUsageLog(right), now);
        break;
      case 'pomodoro_sessions':
        value = mergeSessions(sanitizePomodoroSessions(left), sanitizePomodoroSessions(right), now);
        break;
      case 'pomodoro_streak':
        value = mergeStreak(
          sanitizePomodoroStreak(left ?? {}),
          sanitizePomodoroStreak(right ?? {})
        );
        break;
      case 'store_quests':
        value = mergeQuests(sanitizeQuests(left), sanitizeQuests(right), now);
        break;
      case 'ach_state':
        value = mergeAch(
          sanitizeAchState(left ?? {}),
          sanitizeAchState(right ?? {}),
          strategy,
          leftTs,
          rightTs
        );
        break;
      case 'activity':
        value = mergeActivity(sanitizeActivity(left), sanitizeActivity(right));
        break;
      case 'usage_budget':
      case 'usage_prices':
      case 'disciplines':
      case 'calendar_settings':
      case 'hotkeys': {
        const picked = pickByStrategy(left, right, leftTs, rightTs, strategy);
        value = picked.value;
        ts = picked.ts;
        break;
      }
      default:
        value = undefined;
    }

    if (value === undefined) continue;
    const normalized = SANITIZERS[key](value);
    keys[key] = { value: normalized, ts };
  }

  const document: SyncDocument = { version: 1, keys };
  changed = JSON.stringify(document) !== JSON.stringify({ version: 1, keys: remote.keys });
  return { document, changed };
}

export function syncDocumentFromState(state: Partial<Record<SyncKey, unknown>>, ts: number = Date.now()): SyncDocument {
  const keys: SyncDocument['keys'] = {};
  for (const [key, value] of Object.entries(state)) {
    if (!(key in SANITIZERS)) continue;
    const syncKey = key as SyncKey;
    keys[syncKey] = { value: SANITIZERS[syncKey](value), ts };
  }
  return { version: 1, keys };
}

export function activityStreakFromState(activity: ActivityState, now: number = Date.now()): number {
  return calcActivityStreak(activity, now);
}