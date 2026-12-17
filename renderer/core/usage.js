'use strict';

/* ================= Учёт расхода ИИ ================= */
const USAGE_LOG_KEY = 'usage_log';
const USAGE_BUDGET_KEY = 'usage_budget';
const USAGE_PRICES_KEY = 'usage_prices';
const USAGE_WARN_KEY = 'usage_warn_state';
const USAGE_LOG_LIMIT = 5000;
const USAGE_LOG_DAYS = 180;

const DEFAULT_USAGE_BUDGET = {
  dayTokens: 0,
  monthTokens: 0,
  dayUsd: 0,
  monthUsd: 0,
  action: 'warn'
};

/* Цены в долларах за 1 млн токенов. Ключ — подстрока имени модели.
   Порядок обхода — от длинных ключей к коротким, чтобы gpt-4o-mini
   не перехватывался раньше gpt-4o. */
const MODEL_PRICES = {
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

class BudgetExceededError extends Error {
  constructor(info) {
    const p = info || {};
    const metric = p.metric === 'usd' ? '$' : 'токенов';
    super(`Лимит расхода исчерпан (${p.period === 'month' ? 'месячный' : 'дневной'}: ${p.used} ${metric} из ${p.limit}).`);
    this.name = 'BudgetExceededError';
    this.period = p.period || 'day';
    this.used = Number(p.used) || 0;
    this.limit = Number(p.limit) || 0;
    this.metric = p.metric || 'tokens';
  }
}

function usageNum(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function getUsageBudget() {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(USAGE_BUDGET_KEY) || '{}') || {}; } catch { raw = {}; }
  const b = raw && typeof raw === 'object' ? raw : {};
  return {
    dayTokens: usageNum(b.dayTokens),
    monthTokens: usageNum(b.monthTokens),
    dayUsd: usageNum(b.dayUsd),
    monthUsd: usageNum(b.monthUsd),
    action: b.action === 'block' ? 'block' : 'warn'
  };
}

function saveUsageBudget(patch) {
  const next = { ...getUsageBudget(), ...(patch || {}) };
  next.action = next.action === 'block' ? 'block' : 'warn';
  next.dayTokens = usageNum(next.dayTokens);
  next.monthTokens = usageNum(next.monthTokens);
  next.dayUsd = usageNum(next.dayUsd);
  next.monthUsd = usageNum(next.monthUsd);
  safeSet(USAGE_BUDGET_KEY, JSON.stringify(next));
  return next;
}

function usageSanitizePrice(p) {
  const src = p && typeof p === 'object' ? p : {};
  return { prompt: usageNum(src.prompt), completion: usageNum(src.completion) };
}

function getUsagePrices() {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(USAGE_PRICES_KEY) || '{}') || {}; } catch { raw = {}; }
  const out = {};
  if (raw && typeof raw === 'object') {
    for (const [key, val] of Object.entries(raw)) {
      const k = String(key).trim();
      if (k) out[k] = usageSanitizePrice(val);
    }
  }
  return out;
}

function saveUsagePrices(overrides) {
  const clean = {};
  if (overrides && typeof overrides === 'object') {
    for (const [key, val] of Object.entries(overrides)) {
      const k = String(key).trim();
      if (k) clean[k] = usageSanitizePrice(val);
    }
  }
  safeSet(USAGE_PRICES_KEY, JSON.stringify(clean));
  return clean;
}

/* Ищет цену модели: override точным ключом, затем по подстроке (длинные ключи первыми),
   затем встроенная таблица, затем общая ставка override._default. null — модель неизвестна. */
function usagePriceFor(model) {
  const name = String(model || '').toLowerCase();
  const overrides = getUsagePrices();
  const overrideKeys = Object.keys(overrides).filter(k => k !== '_default').sort((a, b) => b.length - a.length);
  for (const k of overrideKeys) {
    if (name.includes(k.toLowerCase())) return overrides[k];
  }
  const builtinKeys = Object.keys(MODEL_PRICES).sort((a, b) => b.length - a.length);
  for (const k of builtinKeys) {
    if (name.includes(k)) return MODEL_PRICES[k];
  }
  if (overrides._default) return overrides._default;
  return null;
}

function usageCost(promptTokens, completionTokens, model) {
  const price = usagePriceFor(model);
  if (!price) return 0;
  return (usageNum(promptTokens) * price.prompt + usageNum(completionTokens) * price.completion) / 1e6;
}

function usageSanitizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const ts = Number(raw.ts);
  if (!Number.isFinite(ts) || ts <= 0) return null;
  const promptTokens = Math.round(usageNum(raw.promptTokens));
  const completionTokens = Math.round(usageNum(raw.completionTokens));
  const totalTokens = Math.round(usageNum(raw.totalTokens)) || (promptTokens + completionTokens);
  return {
    ts,
    role: String(raw.role || 'chat'),
    model: String(raw.model || ''),
    promptTokens,
    completionTokens,
    totalTokens,
    costUsd: usageNum(raw.costUsd),
    estimated: !!raw.estimated
  };
}

function getUsageLog() {
  let list = null;
  try { list = JSON.parse(localStorage.getItem(USAGE_LOG_KEY) || '[]'); } catch { return []; }
  if (!Array.isArray(list)) return [];
  return list.map(usageSanitizeEntry).filter(Boolean);
}

function usagePrune(list, now = calendarToday()) {
  const minTs = now - USAGE_LOG_DAYS * 24 * 60 * 60 * 1000;
  const alive = list.filter(e => e.ts >= minTs);
  return alive.length > USAGE_LOG_LIMIT ? alive.slice(alive.length - USAGE_LOG_LIMIT) : alive;
}

/* Запись расхода. Либо готовая запись ({ ts, ... }), либо результат вызова ИИ:
   { role, model, promptTokens, completionTokens, totalTokens, estimated }. */
function recordUsage(entry) {
  const src = entry && typeof entry === 'object' ? entry : {};
  const now = calendarToday();
  const promptTokens = Math.round(usageNum(src.promptTokens));
  const completionTokens = Math.round(usageNum(src.completionTokens));
  const totalTokens = Math.round(usageNum(src.totalTokens)) || (promptTokens + completionTokens);
  const model = String(src.model || '');
  const known = !!usagePriceFor(model);
  const costUsd = src.costUsd != null ? usageNum(src.costUsd) : usageCost(promptTokens, completionTokens, model);
  const rec = usageSanitizeEntry({
    ts: Number(src.ts) > 0 ? Number(src.ts) : now,
    role: src.role || 'chat',
    model,
    promptTokens,
    completionTokens,
    totalTokens,
    costUsd,
    estimated: src.estimated != null ? !!src.estimated : !known
  });
  if (!rec || !rec.totalTokens) return null;
  const log = getUsageLog();
  log.push(rec);
  const pruned = usagePrune(log, now);
  safeSet(USAGE_LOG_KEY, JSON.stringify(pruned));
  return rec;
}

function usageShiftDay(ts, deltaDays) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + deltaDays);
  return d.getTime();
}

function usageRangeBounds(range) {
  const now = calendarToday();
  const today = dayKey(now);
  if (range === 'all') return { from: null, to: today };
  if (range === 'week') return { from: dayKey(usageShiftDay(now, -6)), to: today };
  if (range === 'month') {
    const d = new Date(now);
    return { from: dayKey(new Date(d.getFullYear(), d.getMonth(), 1).getTime()), to: today };
  }
  return { from: today, to: today };
}

function getUsageStats(range = 'day') {
  const { from, to } = usageRangeBounds(range);
  const stats = {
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
  const days = new Map();
  for (const e of getUsageLog()) {
    const key = dayKey(e.ts);
    if (!key) continue;
    if ((from && key < from) || key > to) continue;
    stats.totalTokens += e.totalTokens;
    stats.promptTokens += e.promptTokens;
    stats.completionTokens += e.completionTokens;
    stats.costUsd += e.costUsd;
    stats.calls++;
    if (e.estimated) stats.estimatedTokens += e.totalTokens;
    const role = stats.byRole[e.role] || (stats.byRole[e.role] = { totalTokens: 0, costUsd: 0, calls: 0 });
    role.totalTokens += e.totalTokens; role.costUsd += e.costUsd; role.calls++;
    const modelKey = e.model || '—';
    const model = stats.byModel[modelKey] || (stats.byModel[modelKey] = { totalTokens: 0, costUsd: 0, calls: 0 });
    model.totalTokens += e.totalTokens; model.costUsd += e.costUsd; model.calls++;
    const day = days.get(key) || { dayKey: key, tokens: 0, costUsd: 0 };
    day.tokens += e.totalTokens; day.costUsd += e.costUsd;
    days.set(key, day);
  }
  stats.byDay = [...days.values()].sort((a, b) => (a.dayKey < b.dayKey ? -1 : a.dayKey > b.dayKey ? 1 : 0));
  return stats;
}

function checkBudget(role) {
  const budget = getUsageBudget();
  const day = getUsageStats('day');
  const month = getUsageStats('month');
  const checks = [
    { period: 'day', metric: 'tokens', used: day.totalTokens, limit: budget.dayTokens },
    { period: 'day', metric: 'usd', used: day.costUsd, limit: budget.dayUsd },
    { period: 'month', metric: 'tokens', used: month.totalTokens, limit: budget.monthTokens },
    { period: 'month', metric: 'usd', used: month.costUsd, limit: budget.monthUsd }
  ];
  const hit = checks.find(c => c.limit > 0 && c.used >= c.limit);
  if (!hit) return { ok: true, level: 'ok', period: null, used: 0, limit: 0, metric: null, role: role || null };
  const level = budget.action === 'block' ? 'block' : 'warn';
  return {
    ok: level !== 'block',
    level,
    period: hit.period,
    used: hit.used,
    limit: hit.limit,
    metric: hit.metric,
    role: role || null
  };
}

function getUsageToday() {
  const stats = getUsageStats('day');
  const budget = getUsageBudget();
  const level = checkBudget(null);
  return { stats, budget, level: level.level, budgetInfo: level };
}

/* Предупреждение о бюджете показываем один раз за период (день/месяц) */
function budgetWarnKey(info) {
  const b = info || {};
  if (b.period === 'month') {
    const d = new Date(calendarToday());
    return 'month:' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  return 'day:' + dayKey(calendarToday());
}

function shouldShowBudgetWarn(info) {
  let state = {};
  try { state = JSON.parse(localStorage.getItem(USAGE_WARN_KEY) || '{}') || {}; } catch { state = {}; }
  const key = budgetWarnKey(info);
  if (state.key === key) return false;
  safeSet(USAGE_WARN_KEY, JSON.stringify({ key, ts: calendarToday() }));
  return true;
}

let budgetBypassOnce = false;

function setBudgetBypassOnce(v) { budgetBypassOnce = !!v; }
function consumeBudgetBypassOnce() {
  const v = budgetBypassOnce;
  budgetBypassOnce = false;
  return v;
}

function showBudgetBlockedModal(role, info) {
  if (typeof document === 'undefined' || !document.body) return;
  const p = info || {};
  const title = p.period === 'month' ? 'Месячный лимит исчерпан' : 'Дневной лимит исчерпан';
  const amount = p.metric === 'usd' ? fmtUsd(p.used) + ' из ' + fmtUsd(p.limit) : fmtTokens(p.used) + ' из ' + fmtTokens(p.limit) + ' токенов';
  const overlay = el(`<div class="modal-overlay">
    <div class="modal">
      <h3>${escapeHtml(title)}</h3>
      <p class="hint" style="margin-bottom:16px">Израсходовано ${escapeHtml(amount)}. Можно продолжить один раз или изменить лимиты в настройках.</p>
      <div class="modal-actions">
        <button class="btn modal-cancel">Открыть настройки</button>
        <button class="btn primary modal-yes">Продолжить разово</button>
      </div>
    </div>
  </div>`);
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.querySelector('.modal-cancel').addEventListener('click', () => {
    close();
    setBudgetBypassOnce(false);
    if (typeof openSettingsTab === 'function') openSettingsTab('usage');
  });
  overlay.querySelector('.modal-yes').addEventListener('click', () => {
    close();
    setBudgetBypassOnce(true);
    if (typeof showToast === 'function') showToast('Следующий запрос будет выполнен несмотря на лимит');
  });
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
}

function applyUsageImport(data) {
  const src = data && typeof data === 'object' ? data : {};
  const log = Array.isArray(src.usageLog) ? src.usageLog.map(usageSanitizeEntry).filter(Boolean) : [];
  safeSet(USAGE_LOG_KEY, JSON.stringify(usagePrune(log, calendarToday())));
  try { localStorage.removeItem(USAGE_WARN_KEY); } catch { /* пусто */ }
  if (src.usageBudget && typeof src.usageBudget === 'object') saveUsageBudget(src.usageBudget);
  else safeSet(USAGE_BUDGET_KEY, JSON.stringify({ ...DEFAULT_USAGE_BUDGET }));
  if (src.usagePrices && typeof src.usagePrices === 'object') saveUsagePrices(src.usagePrices);
  else safeSet(USAGE_PRICES_KEY, JSON.stringify({}));
  if (typeof renderUsageSettings === 'function') renderUsageSettings();
}

function resetUsage() {
  safeSet(USAGE_LOG_KEY, JSON.stringify([]));
  try { localStorage.removeItem(USAGE_WARN_KEY); } catch { /* пусто */ }
}

function fmtTokens(n) {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(2).replace('.', ',') + 'M';
  if (Math.abs(v) >= 1e4) return (v / 1e3).toFixed(1).replace('.', ',') + 'k';
  return Math.round(v).toLocaleString('ru-RU');
}

function fmtUsd(n) {
  const v = Number(n) || 0;
  if (!v) return '$0';
  if (v < 0.01) return '$' + v.toFixed(4);
  if (v < 1) return '$' + v.toFixed(3);
  return '$' + v.toFixed(2);
}

function usageRoleLabel(role) {
  const id = role || 'chat';
  if (typeof ROLES !== 'undefined' && ROLES[id] && ROLES[id].label) return ROLES[id].label;
  return id;
}
