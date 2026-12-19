'use strict';

/* ================= Синхронизация с VS Code ================= */
const SYNC_VERSION = 1;

function syncIsObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function syncMax(values, fallback) {
  let max = 0;
  for (const value of values) {
    const n = Number(value);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max || fallback;
}

function syncEntryValue(entry) {
  return syncIsObject(entry) && Object.prototype.hasOwnProperty.call(entry, 'value') ? entry.value : undefined;
}

function syncKeyTs(key, value, now) {
  if (key === 'topic_mastery' && syncIsObject(value)) {
    const stamps = [];
    for (const entry of Object.values(value)) {
      if (!syncIsObject(entry)) continue;
      stamps.push(entry.updatedAt);
      for (const row of (Array.isArray(entry.history) ? entry.history : [])) {
        if (row) stamps.push(row.at);
      }
    }
    return syncMax(stamps, now);
  }
  if (key === 'mistake_journal' && Array.isArray(value)) {
    const stamps = [];
    for (const entry of value) {
      if (!syncIsObject(entry)) continue;
      stamps.push(entry.lastAttemptAt, entry.createdAt, entry.resolvedAt);
    }
    return syncMax(stamps, now);
  }
  if (key === 'usage_log' && Array.isArray(value)) {
    return syncMax(value.map(entry => entry && entry.ts), now);
  }
  if (key === 'pomodoro_sessions' && Array.isArray(value)) {
    return syncMax(value.map(entry => entry && entry.endedAt), now);
  }
  if (key === 'ach_state' && syncIsObject(value)) {
    return syncMax(Object.values(syncIsObject(value.unlocked) ? value.unlocked : {}), now);
  }
  if (key === 'activity' && syncIsObject(value)) {
    const stamps = Object.keys(value)
      .filter(day => /^\d{4}-\d{2}-\d{2}$/.test(day))
      .map(day => (typeof dayStartTs === 'function' ? dayStartTs(day) : 0));
    return syncMax(stamps, now);
  }
  if (key === 'disciplines' && Array.isArray(value)) {
    const stamps = [];
    for (const disc of value) {
      const items = disc && disc.plan && Array.isArray(disc.plan.items) ? disc.plan.items : [];
      for (const item of items) if (item) stamps.push(item.completedAt);
    }
    return syncMax(stamps, now);
  }
  return now;
}

/* Собирает sync-документ из текущих хранилищ Electron. API-ключ сюда не попадает. */
function buildSyncDocument(now = Date.now()) {
  const tsNow = Number.isFinite(Number(now)) ? Number(now) : Date.now();
  const values = {
    topic_mastery: store_mastery.topics,
    mistake_journal: store_mistakes.entries,
    usage_log: getUsageLog(),
    usage_budget: getUsageBudget(),
    usage_prices: getUsagePrices(),
    pomodoro_sessions: getPomodoroSessions(),
    pomodoro_streak: getPomodoroStreak(),
    store_quests: getQuests(),
    ach_state: getAch(),
    activity: store.activity,
    disciplines: store.disciplines,
    calendar_settings: getCalendarSettings(),
    hotkeys: getHotkeyOverrides()
  };
  const keys = {};
  for (const [key, value] of Object.entries(values)) {
    keys[key] = { value, ts: syncKeyTs(key, value, tsNow) };
  }
  return { version: SYNC_VERSION, keys };
}

function syncMergeMastery(local, remote) {
  const out = {};
  const localMap = syncIsObject(local) ? local : {};
  const remoteMap = syncIsObject(remote) ? remote : {};
  for (const key of new Set([...Object.keys(localMap), ...Object.keys(remoteMap)])) {
    const left = localMap[key];
    const right = remoteMap[key];
    if (!syncIsObject(left)) { if (syncIsObject(right)) out[key] = right; continue; }
    if (!syncIsObject(right)) { out[key] = left; continue; }
    const base = (Number(left.updatedAt) || 0) >= (Number(right.updatedAt) || 0) ? left : right;
    const historyMap = new Map();
    for (const row of [...(Array.isArray(left.history) ? left.history : []), ...(Array.isArray(right.history) ? right.history : [])]) {
      if (!syncIsObject(row)) continue;
      const at = Number(row.at) || 0;
      if (!at) continue;
      const score = Math.min(1, Math.max(0, Number(row.score) || 0));
      const attempts = Math.max(1, Math.round(Number(row.attempts) || 1));
      const timeSec = Math.max(0, Math.round(Number(row.timeSec) || 0));
      const difficulty = row.difficulty == null || !Number.isFinite(Number(row.difficulty)) ? null : Number(row.difficulty);
      const sourceId = row.sourceId == null || row.sourceId === '' ? null : String(row.sourceId);
      historyMap.set(`${at}|${sourceId || ''}|${score}|${attempts}|${timeSec}`, { score, attempts, timeSec, difficulty, at, sourceId });
    }
    const history = [...historyMap.values()].sort((a, b) => a.at - b.at).slice(-MASTERY_HISTORY_LIMIT);
    const createdStamps = [Number(left.createdAt), Number(right.createdAt), history.length ? history[0].at : 0]
      .filter(n => Number.isFinite(n) && n > 0);
    const createdAt = createdStamps.length ? Math.min(...createdStamps) : Date.now();
    const updatedAt = Math.max(Number(left.updatedAt) || 0, Number(right.updatedAt) || 0, history.length ? history[history.length - 1].at : 0);
    const computed = computeMastery(history);
    out[key] = {
      ...base,
      key: base.key || key,
      history,
      totalChecks: Math.max(Number(left.totalChecks) || 0, Number(right.totalChecks) || 0, history.length),
      errorCount: Math.max(Number(left.errorCount) || 0, Number(right.errorCount) || 0),
      createdAt,
      updatedAt,
      ...computed
    };
  }
  return out;
}

function syncMergeMistakes(local, remote) {
  const byId = new Map();
  for (const entry of [...(Array.isArray(local) ? local : []), ...(Array.isArray(remote) ? remote : [])]) {
    if (!syncIsObject(entry) || !entry.id) continue;
    const existing = byId.get(entry.id);
    if (!existing || (Number(entry.lastAttemptAt) || 0) >= (Number(existing.lastAttemptAt) || 0)) byId.set(entry.id, entry);
  }
  const byNatural = new Map();
  for (const entry of byId.values()) {
    const topic = String(entry.normTopic || (typeof normTopic === 'function' ? normTopic(entry.topic) : '') || '');
    const question = String(entry.qNorm || (typeof normQuestion === 'function' ? normQuestion(entry.question) : '') || '');
    const key = `${entry.discId || ''}|${topic}|${question}`;
    const existing = byNatural.get(key);
    if (!existing || (Number(entry.lastAttemptAt) || 0) >= (Number(existing.lastAttemptAt) || 0)) byNatural.set(key, entry);
  }
  const sorted = [...byNatural.values()].sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  if (sorted.length <= MISTAKES_LIMIT) return sorted;
  const resolved = sorted.filter(entry => entry.resolvedAt).sort((a, b) => (Number(a.resolvedAt) || 0) - (Number(b.resolvedAt) || 0));
  const drop = new Set(resolved.slice(0, sorted.length - MISTAKES_LIMIT).map(entry => entry.id));
  return drop.size ? sorted.filter(entry => !drop.has(entry.id)) : sorted.slice(0, MISTAKES_LIMIT);
}

function syncMergeUsage(local, remote) {
  const map = new Map();
  for (const entry of [...(Array.isArray(local) ? local : []), ...(Array.isArray(remote) ? remote : [])]) {
    if (!syncIsObject(entry) || !(Number(entry.ts) > 0)) continue;
    const key = `${entry.ts}|${entry.role || 'chat'}|${entry.model || ''}|${Number(entry.promptTokens) || 0}|${Number(entry.completionTokens) || 0}`;
    if (!map.has(key)) map.set(key, entry);
  }
  return [...map.values()].sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0));
}

function syncMergeSessions(local, remote) {
  const map = new Map();
  for (const entry of [...(Array.isArray(local) ? local : []), ...(Array.isArray(remote) ? remote : [])]) {
    if (!syncIsObject(entry) || !entry.id) continue;
    const existing = map.get(entry.id);
    if (!existing || (Number(entry.endedAt) || 0) >= (Number(existing.endedAt) || 0)) map.set(entry.id, entry);
  }
  return [...map.values()].sort((a, b) => (Number(a.endedAt) || 0) - (Number(b.endedAt) || 0));
}

function syncMergeStreak(local, remote) {
  const left = syncIsObject(local) ? local : {};
  const right = syncIsObject(remote) ? remote : {};
  const used = new Set();
  for (const list of [left.freezes && left.freezes.used, right.freezes && right.freezes.used]) {
    if (!Array.isArray(list)) continue;
    for (const day of list) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(day))) used.add(String(day));
    }
  }
  const usedDays = [...used].sort();
  const lastDays = [left.lastDay, right.lastDay].filter(day => /^\d{4}-\d{2}-\d{2}$/.test(String(day))).sort();
  const seen = [left.returnSeenFor, right.returnSeenFor].filter(day => /^\d{4}-\d{2}-\d{2}$/.test(String(day))).sort();
  const current = Math.max(Number(left.current) || 0, Number(right.current) || 0);
  return {
    current,
    best: Math.max(Number(left.best) || 0, Number(right.best) || 0, current),
    lastDay: lastDays.length ? lastDays[lastDays.length - 1] : null,
    freezes: { used: usedDays.slice(-POMODORO_STREAK_FREEZES_CAP) },
    returnSeenFor: seen.length ? seen[seen.length - 1] : null
  };
}

function syncNormalizeQuestPeriod(raw) {
  const out = { key: '', items: [] };
  if (!syncIsObject(raw)) return out;
  const seen = new Set();
  for (const item of (Array.isArray(raw.items) ? raw.items : [])) {
    const quest = typeof questItemFromRaw === 'function' ? questItemFromRaw(item) : (syncIsObject(item) ? { ...item } : null);
    if (!quest || seen.has(quest.id)) continue;
    seen.add(quest.id);
    out.items.push(quest);
  }
  out.key = typeof raw.key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.key) ? raw.key : '';
  return out;
}

function syncMergeQuestPeriod(localRaw, remoteRaw, expectedKey) {
  const local = syncNormalizeQuestPeriod(localRaw);
  const remote = syncNormalizeQuestPeriod(remoteRaw);
  if (!local.items.length) return remote;
  if (!remote.items.length) return local;
  if (local.key !== remote.key) {
    if (local.key === expectedKey) return local;
    if (remote.key === expectedKey) return remote;
    return local.key > remote.key ? local : remote;
  }
  const map = new Map();
  for (const item of [...local.items, ...remote.items]) {
    const existing = map.get(item.id);
    if (!existing) { map.set(item.id, { ...item }); continue; }
    const left = item.progress >= existing.progress ? item : existing;
    map.set(item.id, {
      ...left,
      progress: Math.max(existing.progress, item.progress),
      done: existing.done || item.done,
      xpGiven: existing.xpGiven || item.xpGiven,
      discId: left.discId == null ? existing.discId : left.discId,
      match: left.match == null ? existing.match : left.match
    });
  }
  return { key: local.key, items: [...map.values()] };
}

function syncMergeThemeSources(localRaw, remoteRaw) {
  const local = syncIsObject(localRaw) ? localRaw : {};
  const remote = syncIsObject(remoteRaw) ? remoteRaw : {};
  const out = {};
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    out[key] = Math.max(Number(local[key]) || 0, Number(remote[key]) || 0);
  }
  return out;
}

function syncMergeThematic(localRaw, remoteRaw) {
  const local = syncIsObject(localRaw) ? localRaw : {};
  const remote = syncIsObject(remoteRaw) ? remoteRaw : {};
  const out = {};
  for (const discId of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const left = syncIsObject(local[discId]) ? local[discId] : null;
    const right = syncIsObject(remote[discId]) ? remote[discId] : null;
    if (!left) { if (right) out[discId] = right; continue; }
    if (!right) { out[discId] = left; continue; }
    const themes = new Map();
    for (const theme of [...(Array.isArray(left.themes) ? left.themes : []), ...(Array.isArray(right.themes) ? right.themes : [])]) {
      if (!syncIsObject(theme)) continue;
      const id = theme.id || JSON.stringify(theme);
      const existing = themes.get(id);
      if (!existing) { themes.set(id, theme); continue; }
      const better = (Number(theme.xp) || 0) > (Number(existing.xp) || 0) ? theme : existing;
      themes.set(id, {
        ...existing,
        ...theme,
        ...better,
        locked: !!existing.locked && !!theme.locked,
        sources: syncMergeThemeSources(existing.sources, theme.sources)
      });
    }
    const bonus = new Map();
    for (const item of [...(Array.isArray(left.bonus) ? left.bonus : []), ...(Array.isArray(right.bonus) ? right.bonus : [])]) {
      if (!syncIsObject(item)) continue;
      const id = item.id || JSON.stringify(item);
      const existing = bonus.get(id);
      if (!existing) { bonus.set(id, item); continue; }
      bonus.set(id, { ...existing, ...item, unlocked: existing.unlocked || item.unlocked || null });
    }
    const created = [Number(left.createdAt) || 0, Number(right.createdAt) || 0].filter(value => value > 0);
    out[discId] = {
      ...left,
      ...right,
      themes: [...themes.values()],
      bonus: [...bonus.values()],
      reserve: Math.max(Number(left.reserve) || 0, Number(right.reserve) || 0),
      createdAt: created.length ? Math.min(...created) : 0
    };
  }
  return out;
}

function syncMergeAch(localRaw, remoteRaw) {
  const base = defaultAchState();
  const local = syncIsObject(localRaw) ? { ...base, ...localRaw } : base;
  const remote = syncIsObject(remoteRaw) ? { ...base, ...remoteRaw } : base;
  const unlocked = { ...(syncIsObject(local.unlocked) ? local.unlocked : {}) };
  for (const [id, ts] of Object.entries(syncIsObject(remote.unlocked) ? remote.unlocked : {})) {
    const value = Number(ts) || 0;
    if (!value) continue;
    unlocked[id] = unlocked[id] ? Math.min(Number(unlocked[id]) || value, value) : value;
  }
  const counters = { ...base.counters, ...(syncIsObject(local.counters) ? local.counters : {}) };
  for (const [key, value] of Object.entries(syncIsObject(remote.counters) ? remote.counters : {})) {
    const left = counters[key];
    if (typeof left === 'number' && typeof value === 'number') counters[key] = Math.max(left, value);
    else if (left == null || typeof value === 'string') counters[key] = value == null ? left : value;
  }
  const events = [];
  const seenEvents = new Set();
  for (const event of [...(Array.isArray(local.events) ? local.events : []), ...(Array.isArray(remote.events) ? remote.events : [])]) {
    if (!syncIsObject(event)) continue;
    const key = `${event.date}|${event.text}`;
    if (seenEvents.has(key)) continue;
    seenEvents.add(key);
    events.push(event);
  }
  const projects = new Map();
  for (const entry of [...(Array.isArray(local.projectAch) ? local.projectAch : []), ...(Array.isArray(remote.projectAch) ? remote.projectAch : [])]) {
    if (!syncIsObject(entry)) continue;
    projects.set(entry.id || JSON.stringify(entry), entry);
  }
  const images = {};
  for (const source of [local.images, remote.images]) {
    if (!syncIsObject(source)) continue;
    for (const [key, value] of Object.entries(source)) {
      if (key && typeof value === 'string' && value) images[key] = value;
    }
  }
  const activeDays = [local.lastActive, remote.lastActive].filter(value => typeof value === 'string' && value).sort();
  return {
    ...base,
    ...local,
    thematic: syncMergeThematic(local.thematic, remote.thematic),
    unlocked,
    counters,
    events: events.slice(0, 100),
    projectAch: [...projects.values()],
    ...(Object.keys(images).length ? { images } : {}),
    lastActive: activeDays.length ? activeDays[activeDays.length - 1] : null,
    xpPenalty: Math.max(Number(local.xpPenalty) || 0, Number(remote.xpPenalty) || 0),
    questXp: Math.max(Number(local.questXp) || 0, Number(remote.questXp) || 0),
    returnsCount: Math.max(Number(local.returnsCount) || 0, Number(remote.returnsCount) || 0),
    overdueRecoveredCount: Math.max(Number(local.overdueRecoveredCount) || 0, Number(remote.overdueRecoveredCount) || 0)
  };
}

function syncMergeActivity(localRaw, remoteRaw) {
  const out = { ...(syncIsObject(localRaw) ? localRaw : {}) };
  const remote = syncIsObject(remoteRaw) ? remoteRaw : {};
  for (const [day, value] of Object.entries(remote)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const left = out[day];
    if (left === undefined) { out[day] = value; continue; }
    const leftValue = typeof activityDayValue === 'function' ? activityDayValue(left) : { count: Number(left) || 0, focusSec: 0 };
    const rightValue = typeof activityDayValue === 'function' ? activityDayValue(value) : { count: Number(value) || 0, focusSec: 0 };
    const count = Math.max(leftValue.count, rightValue.count);
    const focusSec = Math.max(leftValue.focusSec, rightValue.focusSec);
    out[day] = focusSec ? { count, focusSec } : count;
  }
  return out;
}

function syncMergeDisciplines(localRaw, remoteRaw) {
  const result = [...(Array.isArray(localRaw) ? localRaw : [])];
  const seen = new Set(result.filter(syncIsObject).map(disc => disc.id).filter(Boolean));
  for (const disc of Array.isArray(remoteRaw) ? remoteRaw : []) {
    if (!syncIsObject(disc) || !disc.id || seen.has(disc.id)) continue;
    seen.add(disc.id);
    result.push(disc);
  }
  return result;
}

/* Применяет sync-документ из VS Code: объединяет массивы и счётчики с локальными данными. */
function applySyncDocument(doc) {
  if (!syncIsObject(doc) || !syncIsObject(doc.keys)) {
    throw new Error('Файл не похож на синхронизацию AI-тьютора (нет объекта keys).');
  }
  const keys = doc.keys;
  const has = key => Object.prototype.hasOwnProperty.call(keys, key) && syncIsObject(keys[key]) && Object.prototype.hasOwnProperty.call(keys[key], 'value');
  const valueOf = key => syncEntryValue(keys[key]);

  if (has('topic_mastery')) {
    const incoming = valueOf('topic_mastery');
    if (syncIsObject(incoming)) store_mastery.topics = syncMergeMastery(store_mastery.topics, incoming);
  }

  if (has('mistake_journal')) {
    const incoming = valueOf('mistake_journal');
    if (Array.isArray(incoming)) store_mistakes.entries = syncMergeMistakes(store_mistakes.entries, incoming);
  }

  if (has('store_quests')) {
    const incoming = valueOf('store_quests');
    if (syncIsObject(incoming)) {
      const local = typeof getQuests === 'function'
        ? getQuests()
        : { daily: { key: '', items: [] }, weekly: { key: '', items: [] } };
      const merged = {
        daily: syncMergeQuestPeriod(local.daily, incoming.daily, typeof questDayKey === 'function' ? questDayKey() : ''),
        weekly: syncMergeQuestPeriod(local.weekly, incoming.weekly, typeof questWeekKey === 'function' ? questWeekKey() : '')
      };
      if (typeof importQuests === 'function') importQuests(merged);
      else if (typeof saveQuests === 'function') saveQuests(merged);
    }
  }

  if (has('ach_state')) {
    const incoming = valueOf('ach_state');
    if (syncIsObject(incoming)) saveAch(syncMergeAch(getAch(), incoming));
  }

  if (has('activity')) {
    const incoming = valueOf('activity');
    if (syncIsObject(incoming)) store.activity = syncMergeActivity(store.activity, incoming);
  }

  if (has('usage_log') || has('usage_budget') || has('usage_prices')) {
    const incomingLog = has('usage_log') ? valueOf('usage_log') : null;
    const budget = has('usage_budget') ? valueOf('usage_budget') : null;
    const prices = has('usage_prices') ? valueOf('usage_prices') : null;
    applyUsageImport({
      usageLog: Array.isArray(incomingLog) ? syncMergeUsage(getUsageLog(), incomingLog) : getUsageLog(),
      usageBudget: syncIsObject(budget) ? budget : getUsageBudget(),
      usagePrices: syncIsObject(prices) ? prices : getUsagePrices()
    });
  }

  if (has('pomodoro_sessions') || has('pomodoro_streak')) {
    const incomingSessions = has('pomodoro_sessions') ? valueOf('pomodoro_sessions') : null;
    const incomingStreak = has('pomodoro_streak') ? valueOf('pomodoro_streak') : null;
    applyPomodoroImport({
      pomodoroSessions: Array.isArray(incomingSessions) ? syncMergeSessions(getPomodoroSessions(), incomingSessions) : getPomodoroSessions(),
      pomodoro_streak: syncIsObject(incomingStreak) ? syncMergeStreak(getPomodoroStreak(), incomingStreak) : getPomodoroStreak(),
      pomodoroSettings: getPomodoroSettings()
    });
  }

  if (has('disciplines')) {
    const incoming = valueOf('disciplines');
    if (Array.isArray(incoming)) {
      // disciplines, calendar_settings и hotkeys — источник истины Electron.
      // Импорт sync из VS Code не должен затирать локальные дисциплины и настройки;
      // добавляем только отсутствующие дисциплины (например, из файла другого профиля).
      const local = store.disciplines;
      const merged = syncMergeDisciplines(local, incoming);
      if (merged.length !== local.length) store.disciplines = merged;
    }
  }

  return true;
}
