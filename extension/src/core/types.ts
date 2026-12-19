export type JsonObject = Record<string, unknown>;

export interface Logger {
  debug(message: string): void;
  info(message: string): void;
  warn(message: string, error?: unknown): void;
  error(message: string, error?: unknown): void;
}

export interface TopicHistory {
  score: number;
  attempts: number;
  timeSec: number;
  difficulty: number | null;
  at: number;
  sourceId: string | null;
}

export interface TopicMastery {
  key: string;
  topic: string;
  normTopic: string;
  discId: string | null;
  history: TopicHistory[];
  totalChecks: number;
  errorCount: number;
  createdAt: number;
  updatedAt: number;
  score: number;
  accuracy: number;
  firstTryRate: number;
  avgTimeSec: number;
  avgDifficulty: number;
}

export type TopicMasteryState = Record<string, TopicMastery>;

export interface MistakeSrs {
  stage: number;
  reps: number;
  dueAt: number | null;
}

export interface MistakeEntry {
  id: string;
  topic: string;
  normTopic: string;
  qNorm: string;
  discId: string | null;
  discName: string;
  kind: string;
  question: string;
  options: string[] | null;
  correctAnswer: string;
  userAnswer: string;
  feedback: string;
  difficulty: number | null;
  createdAt: number;
  lastAttemptAt: number;
  errorCount: number;
  srs: MistakeSrs;
  resolvedAt: number | null;
}

export interface UsageEntry {
  ts: number;
  role: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  estimated: boolean;
}

export interface UsageBudget {
  dayTokens: number;
  monthTokens: number;
  dayUsd: number;
  monthUsd: number;
  action: 'warn' | 'block';
}

export interface UsagePrice {
  prompt: number;
  completion: number;
}

export type UsagePrices = Record<string, UsagePrice>;

export interface UsageStats {
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  estimatedTokens: number;
  calls: number;
  byRole: Record<string, { totalTokens: number; costUsd: number; calls: number }>;
  byModel: Record<string, { totalTokens: number; costUsd: number; calls: number }>;
  byDay: Array<{ dayKey: string; tokens: number; costUsd: number }>;
}

export interface BudgetInfo {
  ok: boolean;
  level: 'ok' | 'warn' | 'block';
  period: 'day' | 'month' | null;
  used: number;
  limit: number;
  metric: 'tokens' | 'usd' | null;
  role: string | null;
}

export interface AIUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimated: boolean;
}

export interface AIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface RoleConfig {
  model: string;
  maxTokens: number;
}

export interface AIConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  roles: Partial<Record<string, RoleConfig>>;
}

export interface CallOptions {
  role?: string;
  json?: boolean;
  temperature?: number;
  maxTokens?: number;
  onChunk?: (content: string) => void;
  signal?: AbortSignal;
  meta?: boolean;
  budgetCheck?: boolean;
}

export interface AIResult {
  content: string;
  finishReason: string | null;
  usage: AIUsage | null;
}

export interface AchievementDef {
  id: string;
  icon: string;
  name: string;
  desc: string;
  counter?: string;
  threshold?: number;
  secret?: boolean;
  hint?: string;
  xp?: number;
}

export interface AchievementEvent {
  date: string;
  text: string;
  kind: string;
}

export interface AchState {
  thematic: Record<string, JsonObject>;
  unlocked: Record<string, number>;
  projectAch: Array<JsonObject>;
  counters: Record<string, number | string | null>;
  events: AchievementEvent[];
  images?: Record<string, string>;
  lastActive: string | null;
  xpPenalty: number;
  questXp: number;
  returnsCount: number;
  overdueRecoveredCount: number;
}

export interface QuestItem {
  id: string;
  type: string;
  target: number;
  progress: number;
  done: boolean;
  xp: number;
  title: string;
  icon: string;
  nav: JsonObject | null;
  discId: string | null;
  match: number | null;
  xpGiven: boolean;
}

export interface QuestPeriod {
  key: string;
  items: QuestItem[];
}

export interface QuestState {
  daily: QuestPeriod;
  weekly: QuestPeriod;
}

export interface QuestEventResult {
  quests: QuestState;
  ach: AchState;
  completed: QuestItem[];
  xpAdded: number;
}

export interface PomodoroSession {
  id: string;
  mode: 'focus' | 'short' | 'long';
  startedAt: number;
  endedAt: number;
  plannedSec: number;
  actualSec: number;
  completed: boolean;
  interruptions: number;
  label: string | null;
  discId: string | null;
  projectId: string | null;
  bookId: string | null;
}

export interface PomodoroStreak {
  current: number;
  best: number;
  lastDay: string | null;
  freezes: { used: string[] };
  returnSeenFor: string | null;
}

export interface PomodoroState {
  status: 'idle' | 'running' | 'paused';
  mode: 'focus' | 'short' | 'long';
  plannedSec: number;
  remainingSec: number;
  endsAt: number | null;
  startedAt: number | null;
  cycleIndex: number;
  ctx: {
    label: string | null;
    discId: string | null;
    projectId: string | null;
    bookId: string | null;
  };
  interruptions: number;
}

export interface PomodoroSettings {
  focusMin: number;
  shortMin: number;
  longMin: number;
  longEvery: number;
  autoStartBreak: boolean;
  autoStartFocus: boolean;
  freezesPerMonth: number;
  dailyGoalMin: number;
}

export type ActivityValue = number | { count: number; focusSec: number };
export type ActivityState = Record<string, ActivityValue>;

export interface CalendarSettings {
  firstDayOfWeek: number;
  workdays: number[];
  showCompleted: boolean;
  dayCapacity: number;
  defaultStageDays: number;
  skipWeekendsInAuto: boolean;
  viewMode: 'week' | 'month';
}

export interface DisciplineStage {
  id: string;
  title?: string;
  description?: string;
  dueDate?: number | null;
  status?: string;
  completedAt?: number | null;
  score?: string | null;
  attempts?: number;
}

export interface Discipline {
  id: string;
  name: string;
  plan?: {
    goal?: string;
    items?: DisciplineStage[];
  } | null;
}

export interface Hotkeys {
  [action: string]: string;
}

export type SyncKey =
  | 'topic_mastery'
  | 'mistake_journal'
  | 'usage_log'
  | 'usage_budget'
  | 'usage_prices'
  | 'pomodoro_sessions'
  | 'pomodoro_streak'
  | 'store_quests'
  | 'ach_state'
  | 'activity'
  | 'disciplines'
  | 'calendar_settings'
  | 'hotkeys';

export interface SyncKeyEntry<T = unknown> {
  value: T;
  ts: number;
}

export type SyncDocument = {
  version: 1;
  keys: Partial<Record<SyncKey, SyncKeyEntry>>;
};

export type SyncConflictStrategy = 'newest' | 'prefer-electron' | 'prefer-vscode';

export interface SyncMergeResult {
  document: SyncDocument;
  changed: boolean;
}

export interface CodeTask {
  title: string;
  question: string;
  language: string;
  starterCode: string;
  tests: string;
  difficulty: number;
}

export interface ReviewIssue {
  line: number | null;
  severity: 'info' | 'warning' | 'error';
  message: string;
}

export interface SolutionReview {
  accepted: boolean;
  score: number;
  summary: string;
  issues: ReviewIssue[];
}

export interface FileReview {
  summary: string;
  issues: ReviewIssue[];
  findingCount: number;
}

export interface PracticeState {
  kind: 'practice' | 'srs';
  topic: string;
  discId: string | null;
  task: CodeTask;
  fileUri: string;
  startedAt: number;
  attempts: number;
  mistakeId?: string;
}

export interface SyncState {
  topic_mastery: TopicMasteryState;
  mistake_journal: MistakeEntry[];
  usage_log: UsageEntry[];
  usage_budget: UsageBudget;
  usage_prices: UsagePrices;
  pomodoro_sessions: PomodoroSession[];
  pomodoro_streak: PomodoroStreak;
  store_quests: QuestState;
  ach_state: AchState;
  activity: ActivityState;
  disciplines: Discipline[];
  calendar_settings: CalendarSettings;
  hotkeys: Hotkeys;
}