import { dayKey } from './calendar';
import { pruneUsage } from './storage';
import { BudgetInfo, UsageBudget, UsageEntry, UsagePrices, UsageStats } from './types';

export const MODEL_PRICES: UsagePrices = {
  'gpt-4o-mini': { prompt: 0.15, completion: 0.6 },
  'gpt-4o': { prompt: 2.5, completion: 10 },
  'gpt-4.1-mini': { prompt: 0.4, completion: 1.6 },
  'gpt-4.1': { prompt: 2, completion: 8 },
  'gpt-4.1-nano': { prompt: 0.1, completion: 0.4 },
  'o4-mini': { prompt: 1.1, completion: 4.4 },
  'deepseek-chat': { prompt: 0.27, completion: 1.1 },
  'deepseek-reasoner': { prompt: 0.55, completion: 2.19 },
  'claude-3-5-haiku': { prompt: 0.8, completion: 4 },
  'claude-3-5-sonnet': { prompt: 3, completion: 15 },
  'claude-sonnet-4': { prompt: 3, completion: 15 },
  'gemini-2.0-flash': { prompt: 0.1, completion: 0.4 },
  'gemini-1.5-flash': { prompt: 0.075, completion: 0.3 },
  'gemini-2.5-flash': { prompt: 0.3, completion: 2.5 }
};

export class BudgetExceededError extends Error {
  readonly period: 'day' | 'month';
  readonly used: number;
  readonly limit: number;
  readonly metric: 'tokens' | 'usd';

  constructor(info: Partial<BudgetInfo>) {
    const metric = info.metric === 'usd' ? '$' : 'токенов';
    super(`Лимит расхода исчерпан (${info.period === 'month' ? 'месячный' : 'дневной'}: ${info.used} ${metric} из ${info.limit}).`);
    this.name = 'BudgetExceededError';
    this.period = info.period === 'month' ? 'month' : 'day';
    this.used = Number(info.used) || 0;
    this.limit = Number(info.limit) || 0;
    this.metric = info.metric === 'usd' ? 'usd' : 'tokens';
  }
}

function usageNum(value: unknown): number {
  const result = Number(value);
  return Number.isFinite(result) && result > 0 ? result : 0;
}

export function usagePriceFor(model: unknown, overrides: UsagePrices = {}): UsagePrices[string] | null {
  const name = String(model || '').toLowerCase();
  const overrideKeys = Object.keys(overrides).filter(key => key !== '_default').sort((a, b) => b.length - a.length);
  for (const key of overrideKeys) {
    if (name.includes(key.toLowerCase())) return overrides[key];
  }
  const builtinKeys = Object.keys(MODEL_PRICES).sort((a, b) => b.length - a.length);
  for (const key of builtinKeys) {
    if (name.includes(key)) return MODEL_PRICES[key];
  }
  return overrides._default || null;
}

export function usageCost(promptTokens: unknown, completionTokens: unknown, model: unknown, prices: UsagePrices = {}): number {
  const price = usagePriceFor(model, prices);
  if (!price) return 0;
  return (usageNum(promptTokens) * price.prompt + usageNum(completionTokens) * price.completion) / 1e6;
}

export interface UsageInput {
  ts?: number;
  role?: string;
  model?: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  costUsd?: number;
  estimated?: boolean;
}

export function createUsageEntry(src: UsageInput, prices: UsagePrices, now: number): UsageEntry | null {
  const promptTokens = Math.round(usageNum(src.promptTokens));
  const completionTokens = Math.round(usageNum(src.completionTokens));
  const totalTokens = Math.round(usageNum(src.totalTokens)) || promptTokens + completionTokens;
  if (!totalTokens) return null;
  const model = String(src.model || '');
  const known = !!usagePriceFor(model, prices);
  return {
    ts: usageNum(src.ts) || now,
    role: String(src.role || 'chat'),
    model,
    promptTokens,
    completionTokens,
    totalTokens,
    costUsd: src.costUsd != null ? usageNum(src.costUsd) : usageCost(promptTokens, completionTokens, model, prices),
    estimated: src.estimated != null ? !!src.estimated : !known
  };
}

export function recordUsage(
  log: UsageEntry[],
  src: UsageInput,
  prices: UsagePrices,
  now: number = Date.now()
): { log: UsageEntry[]; entry: UsageEntry | null } {
  const entry = createUsageEntry(src, prices, now);
  if (!entry) return { log, entry: null };
  return { log: pruneUsage([...log, entry], now), entry };
}

export function usageShiftDay(ts: number, deltaDays: number): number {
  const date = new Date(ts);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + deltaDays);
  return date.getTime();
}

function usageRangeBounds(range: string, now: number): { from: string | null; to: string } {
  const today = dayKey(now);
  if (range === 'all') return { from: null, to: today };
  if (range === 'week') return { from: dayKey(usageShiftDay(now, -6)), to: today };
  if (range === 'month') {
    const date = new Date(now);
    return { from: dayKey(new Date(date.getFullYear(), date.getMonth(), 1).getTime()), to: today };
  }
  return { from: today, to: today };
}

export function getUsageStats(log: UsageEntry[], range: string = 'day', now: number = Date.now()): UsageStats {
  const { from, to } = usageRangeBounds(range, now);
  const stats: UsageStats = {
    totalTokens: 0,
    promptTokens: 0,
    completionTokens: 0,
    costUsd: 0,
    estimatedTokens: 0,
    calls: 0,
    byRole: {},
    byModel: {},
    byDay: []
  };
  const days = new Map<string, { dayKey: string; tokens: number; costUsd: number }>();
  for (const entry of log) {
    const key = dayKey(entry.ts);
    if (!key) continue;
    if ((from && key < from) || key > to) continue;
    stats.totalTokens += entry.totalTokens;
    stats.promptTokens += entry.promptTokens;
    stats.completionTokens += entry.completionTokens;
    stats.costUsd += entry.costUsd;
    stats.calls++;
    if (entry.estimated) stats.estimatedTokens += entry.totalTokens;
    const role = stats.byRole[entry.role] || (stats.byRole[entry.role] = { totalTokens: 0, costUsd: 0, calls: 0 });
    role.totalTokens += entry.totalTokens;
    role.costUsd += entry.costUsd;
    role.calls++;
    const modelKey = entry.model || '—';
    const model = stats.byModel[modelKey] || (stats.byModel[modelKey] = { totalTokens: 0, costUsd: 0, calls: 0 });
    model.totalTokens += entry.totalTokens;
    model.costUsd += entry.costUsd;
    model.calls++;
    const day = days.get(key) || { dayKey: key, tokens: 0, costUsd: 0 };
    day.tokens += entry.totalTokens;
    day.costUsd += entry.costUsd;
    days.set(key, day);
  }
  stats.byDay = [...days.values()].sort((a, b) => (a.dayKey < b.dayKey ? -1 : a.dayKey > b.dayKey ? 1 : 0));
  return stats;
}

export function checkBudget(log: UsageEntry[], budget: UsageBudget, role: string | null = null, now: number = Date.now()): BudgetInfo {
  const day = getUsageStats(log, 'day', now);
  const month = getUsageStats(log, 'month', now);
  const checks = [
    { period: 'day' as const, metric: 'tokens' as const, used: day.totalTokens, limit: budget.dayTokens },
    { period: 'day' as const, metric: 'usd' as const, used: day.costUsd, limit: budget.dayUsd },
    { period: 'month' as const, metric: 'tokens' as const, used: month.totalTokens, limit: budget.monthTokens },
    { period: 'month' as const, metric: 'usd' as const, used: month.costUsd, limit: budget.monthUsd }
  ];
  const hit = checks.find(check => check.limit > 0 && check.used >= check.limit);
  if (!hit) return { ok: true, level: 'ok', period: null, used: 0, limit: 0, metric: null, role };
  const level = budget.action === 'block' ? 'block' : 'warn';
  return {
    ok: level !== 'block',
    level,
    period: hit.period,
    used: hit.used,
    limit: hit.limit,
    metric: hit.metric,
    role
  };
}

export function usageWarnKey(info: BudgetInfo, now: number = Date.now()): string {
  if (info.period === 'month') {
    const date = new Date(now);
    return `month:${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }
  return `day:${dayKey(now)}`;
}

export function fmtTokens(value: unknown): string {
  const number = Number(value) || 0;
  if (Math.abs(number) >= 1e6) return `${(number / 1e6).toFixed(2).replace('.', ',')}M`;
  if (Math.abs(number) >= 1e4) return `${(number / 1e3).toFixed(1).replace('.', ',')}k`;
  return Math.round(number).toLocaleString('ru-RU');
}

export function fmtUsd(value: unknown): string {
  const number = Number(value) || 0;
  if (!number) return '$0';
  if (number < 0.01) return `$${number.toFixed(4)}`;
  if (number < 1) return `$${number.toFixed(3)}`;
  return `$${number.toFixed(2)}`;
}