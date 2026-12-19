'use strict';

/* ================= Хранилище скоупов чата ================= */
const CHAT_KEY_PREFIX = 'chat:';

function chatScopeNorm(scope) {
  if (scope && typeof scope === 'object') {
    const type = scope.type === 'stage' || scope.type === 'lesson' ? scope.type : 'general';
    if (type === 'stage') return { type, stageId: String(scope.stageId || '') };
    if (type === 'lesson') return { type, stageId: String(scope.stageId || ''), lessonId: String(scope.lessonId || '') };
    return { type: 'general' };
  }
  const s = String(scope == null ? '' : scope);
  if (s.startsWith('stage:')) return { type: 'stage', stageId: s.slice(6) };
  if (s.startsWith('lesson:')) return { type: 'lesson', lessonId: s.slice(7) };
  return { type: 'general' };
}

function chatScopeString(scope) {
  const s = chatScopeNorm(scope);
  if (s.type === 'stage' && s.stageId) return 'stage:' + s.stageId;
  if (s.type === 'lesson' && s.lessonId) return 'lesson:' + s.lessonId;
  return 'general';
}

function chatScopeKey(discId, scope) {
  const s = chatScopeNorm(scope);
  const prefix = CHAT_KEY_PREFIX + String(discId || '');
  if (s.type === 'stage' && s.stageId) return prefix + ':stage:' + s.stageId;
  if (s.type === 'lesson' && s.lessonId) return prefix + ':lesson:' + s.lessonId;
  return prefix + ':general';
}

function chatParseKey(key) {
  const m = /^chat:([^:]+):(general|stage:.+|lesson:.+)$/.exec(String(key || ''));
  if (!m) return null;
  const discId = m[1];
  const tail = m[2];
  if (tail === 'general') return { discId, scope: { type: 'general' } };
  if (tail.startsWith('stage:')) {
    const stageId = tail.slice(6);
    return stageId ? { discId, scope: { type: 'stage', stageId } } : null;
  }
  const lessonId = tail.slice(7);
  return lessonId ? { discId, scope: { type: 'lesson', lessonId } } : null;
}

function chatHash(text) {
  let h = 0x811c9dc5;
  const s = String(text == null ? '' : text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function newChatMessageId() {
  return 'm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

function normalizeChatUsage(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const promptTokens = Math.max(0, Math.floor(Number(raw.promptTokens != null ? raw.promptTokens : raw.prompt_tokens) || 0));
  const completionTokens = Math.max(0, Math.floor(Number(raw.completionTokens != null ? raw.completionTokens : raw.completion_tokens) || 0));
  const totalRaw = raw.totalTokens != null ? raw.totalTokens : raw.total_tokens;
  const out = {
    promptTokens,
    completionTokens,
    totalTokens: Math.max(0, Math.floor(Number(totalRaw) || (promptTokens + completionTokens)))
  };
  const cost = raw.costUsd != null ? raw.costUsd : raw.cost_usd;
  if (cost != null && Number.isFinite(Number(cost))) out.costUsd = Number(cost);
  if (raw.estimated) out.estimated = true;
  return out;
}

function normalizeChatMessage(raw, scopeStr, index, strictScope = false) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const role = raw.role === 'assistant' || raw.role === 'system' ? raw.role : (raw.role === 'user' ? 'user' : '');
  if (!role) return null;
  const content = typeof raw.content === 'string' ? raw.content : (raw.content == null ? '' : String(raw.content));
  if (!content.trim()) return null;
  if (strictScope && raw.scope && String(raw.scope) !== scopeStr) return null;
  const ts = Number(raw.ts);
  const msgScope = raw.scope && String(raw.scope) === scopeStr ? String(raw.scope) : scopeStr;
  const id = typeof raw.id === 'string' && raw.id.trim()
    ? raw.id.trim()
    : 'legacy_' + chatHash(role + '\u0000' + content + '\u0000' + index);
  const meta = raw.meta && typeof raw.meta === 'object' && !Array.isArray(raw.meta) ? raw.meta : null;
  raw.id = id;
  raw.role = role;
  raw.content = content;
  raw.ts = Number.isFinite(ts) && ts > 0 ? ts : Date.now();
  raw.scope = msgScope;
  raw.model = typeof raw.model === 'string' ? raw.model : (raw.model == null ? null : String(raw.model));
  raw.usage = normalizeChatUsage(raw.usage);
  raw.meta = meta;
  return raw;
}

function normalizeChatSummary(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const text = typeof raw.text === 'string' ? raw.text.trim() : '';
  if (!text) return null;
  const out = {
    text,
    upTo: Math.max(-1, Math.floor(Number(raw.upTo)) || -1),
    count: Math.max(0, Math.floor(Number(raw.count) || 0)),
    tokens: Math.max(0, Math.floor(Number(raw.tokens) || 0)),
    ts: Number.isFinite(Number(raw.ts)) ? Number(raw.ts) : 0,
    model: typeof raw.model === 'string' ? raw.model : ''
  };
  if (raw.meta && typeof raw.meta === 'object' && !Array.isArray(raw.meta)) out.meta = raw.meta;
  return out;
}

function emptyChatScopeData() {
  return { messages: [], chatSummary: null, draft: '', updatedAt: 0 };
}

function normalizeChatData(raw, scope, opts = {}) {
  const scopeStr = chatScopeString(scope);
  const strictScope = !!(opts && opts.strictScope);
  let base = raw;
  if (Array.isArray(raw)) base = { messages: raw, chatSummary: opts && opts.summary ? opts.summary : null };
  if (!base || typeof base !== 'object' || Array.isArray(base)) return emptyChatScopeData();
  const srcMessages = Array.isArray(base.messages) ? base.messages : (Array.isArray(base.chat) ? base.chat : []);
  const messages = [];
  for (let i = 0; i < srcMessages.length; i++) {
    const norm = normalizeChatMessage(srcMessages[i], scopeStr, i, strictScope);
    if (norm) messages.push(norm);
  }
  if (!(Array.isArray(base.messages) && messages.length === srcMessages.length && messages.every((m, i) => m === srcMessages[i]))) {
    base.messages = messages;
  }
  base.chatSummary = normalizeChatSummary(base.chatSummary || base.summary);
  base.draft = typeof base.draft === 'string' ? base.draft : '';
  const updatedAt = Number(base.updatedAt);
  base.updatedAt = Number.isFinite(updatedAt) && updatedAt > 0 ? updatedAt : 0;
  return base;
}

function readChatScopeRaw(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}

function getChatScope(discId, scope) {
  if (!discId) return emptyChatScopeData();
  const key = chatScopeKey(discId, scope);
  return normalizeChatData(readChatScopeRaw(key), scope);
}

function saveChatScope(discId, scope, data) {
  if (!discId) return false;
  const key = chatScopeKey(discId, scope);
  const normalized = normalizeChatData(data, scope);
  normalized.updatedAt = normalized.updatedAt || (typeof calendarToday === 'function' ? calendarToday() : Date.now());
  return safeSet(key, JSON.stringify(normalized));
}

function migrateDisciplineChats(disc) {
  if (!disc || !disc.id) return false;
  const desc = Object.getOwnPropertyDescriptor(disc, 'chat');
  const summaryDesc = Object.getOwnPropertyDescriptor(disc, 'chatSummary');
  const legacyMessages = desc && !desc.get ? desc.value : null;
  const legacySummary = summaryDesc && !summaryDesc.get ? summaryDesc.value : null;
  if (!Array.isArray(legacyMessages) && !legacySummary) return false;
  const scope = { type: 'general' };
  const oldData = normalizeChatData(Array.isArray(legacyMessages) ? legacyMessages : [], scope, { summary: legacySummary });
  const existing = getChatScope(disc.id, scope);
  if (existing.messages.length || existing.chatSummary) {
    const seen = new Set(existing.messages.map(m => m.id));
    for (const m of oldData.messages) {
      if (seen.has(m.id)) continue;
      // одинаковые legacy-сообщения без id не задваиваем
      if (existing.messages.some(e => e.role === m.role && e.content === m.content && e.ts === m.ts)) continue;
      seen.add(m.id);
      existing.messages.push(m);
    }
    existing.messages.sort((a, b) => (a.ts || 0) - (b.ts || 0));
    if (!existing.chatSummary && oldData.chatSummary) existing.chatSummary = oldData.chatSummary;
    existing.updatedAt = Math.max(existing.updatedAt || 0, oldData.updatedAt || 0);
    return saveChatScope(disc.id, scope, existing);
  }
  return saveChatScope(disc.id, scope, oldData);
}

function listChatKeys() {
  const keys = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(CHAT_KEY_PREFIX) && chatParseKey(key)) keys.push(key);
    }
  } catch { /* localStorage недоступен */ }
  return keys.sort();
}

function exportChatScopes() {
  const out = {};
  for (const key of listChatKeys()) {
    const parsed = chatParseKey(key);
    if (!parsed) continue;
    out[key] = normalizeChatData(readChatScopeRaw(key), parsed.scope);
  }
  return out;
}

function normalizeImportedChatKey(key, raw) {
  const parsed = chatParseKey(key);
  if (!parsed || !raw || typeof raw !== 'object') return null;
  const data = normalizeChatData(raw, parsed.scope, { strictScope: true });
  // Импорт не переносит чужие сообщения в скоуп: если все сообщения были из другого скоупа — запись пустая.
  if (!data.messages.length && !data.chatSummary && !data.draft) return null;
  return { discId: parsed.discId, scope: parsed.scope, data };
}

function replaceAllChatScopes(map) {
  const existing = listChatKeys();
  for (const key of existing) {
    try { localStorage.removeItem(key); } catch { /* пусто */ }
  }
  const entries = map && typeof map === 'object' && !Array.isArray(map) ? Object.entries(map) : [];
  let saved = 0;
  for (const [key, raw] of entries) {
    const item = normalizeImportedChatKey(key, raw);
    if (!item) continue;
    if (saveChatScope(item.discId, item.scope, item.data)) saved++;
  }
  return saved;
}

function clearChatScopesForDisc(discId) {
  for (const key of listChatKeys()) {
    const parsed = chatParseKey(key);
    if (parsed && parsed.discId === discId) {
      try { localStorage.removeItem(key); } catch { /* пусто */ }
    }
  }
}

function chatMemoryForScope(discId, scope) {
  const scopeNorm = chatScopeNorm(scope);
  const data = getChatScope(discId, scopeNorm);
  const owner = {
    get chat() { return data.messages; },
    set chat(v) { data.messages = Array.isArray(v) ? v : []; },
    get chatSummary() { return data.chatSummary; },
    set chatSummary(v) { data.chatSummary = v || null; }
  };
  return chatMemoryChat(owner, 'chat', {
    save: () => {
      data.updatedAt = typeof calendarToday === 'function' ? calendarToday() : Date.now();
      saveChatScope(discId, scopeNorm, data);
    }
  });
}

function saveChatDraft(discId, scope, draft) {
  const data = getChatScope(discId, scope);
  const next = typeof draft === 'string' ? draft : '';
  if (data.draft === next) return true;
  data.draft = next;
  data.updatedAt = typeof calendarToday === 'function' ? calendarToday() : Date.now();
  return saveChatScope(discId, scope, data);
}

function appendChatMessage(discId, scope, fields) {
  const scopeNorm = chatScopeNorm(scope);
  const data = getChatScope(discId, scopeNorm);
  const raw = { ...(fields || {}), scope: chatScopeString(scopeNorm) };
  const msg = normalizeChatMessage(raw, chatScopeString(scopeNorm), data.messages.length);
  if (!msg) return null;
  if (!msg.id || msg.id.startsWith('legacy_')) msg.id = newChatMessageId();
  data.messages.push(msg);
  data.updatedAt = typeof calendarToday === 'function' ? calendarToday() : Date.now();
  saveChatScope(discId, scopeNorm, data);
  return msg;
}

function chatStageFor(d, stageId, lessonId) {
  if (!d || !d.plan || !Array.isArray(d.plan.items)) return null;
  const stage = d.plan.items.find(it => it && it.id === stageId) || null;
  if (!stage) return null;
  const lesson = lessonId && Array.isArray(stage.lessons) ? stage.lessons.find(l => l && l.id === lessonId) || null : null;
  return { stage, lesson };
}

function contextMasteryLine(title, discId) {
  if (typeof getTopicMastery !== 'function' || !title) return '';
  const m = getTopicMastery(title, discId);
  if (!m || !m.totalChecks) return '';
  return `Мастерство по теме «${title}»: ${m.score}/100`;
}

function contextMistakesLine(topic, discId, limit = 4) {
  if (typeof store_mistakes === 'undefined') return '';
  const list = (store_mistakes.entries || []).filter(m => m && m.discId === discId && (!topic || m.topic === topic))
    .slice(0, limit);
  if (!list.length) return '';
  return 'Ошибки по теме: ' + list.map(m => `«${String(m.question || '').slice(0, 100)}»`).join('; ') + '.';
}

function truncateContextText(text, limit) {
  const s = String(text == null ? '' : text).trim();
  if (!s) return '';
  return s.length > limit ? s.slice(0, limit) + '\n…[текст сокращён]' : s;
}

function buildTutorContext(discId, scopeArg) {
  let id = discId;
  let scope = scopeArg;
  if (discId && typeof discId === 'object') {
    scope = discId;
    id = scope.discId || (typeof current !== 'undefined' && current ? current.discId : '');
  }
  const d = typeof getDiscipline === 'function' ? getDiscipline(id) : null;
  if (!d) return '';
  const sc = chatScopeNorm(scope);
  const frozen = typeof isDisciplineFrozen === 'function' && isDisciplineFrozen(d);
  const lines = [`Ты — дружелюбный AI-тьютор по дисциплине «${d.name}». Объясняй понятно и по делу, на русском.`];

  if (sc.type === 'stage' || sc.type === 'lesson') {
    const found = chatStageFor(d, sc.stageId || '', sc.lessonId || '');
    const stage = found && found.stage;
    if (!stage) {
      lines.push('Этап не найден. Уточни у ученика, какой материал он изучает.');
      return lines.join('\n');
    }
    if (sc.type === 'lesson' && found.lesson) {
      const lesson = found.lesson;
      lines.push(`Ученик спрашивает в контексте урока «${lesson.title}» этапа «${stage.title}».`);
      lines.push(`Описание этапа: ${stage.description || '—'}.`);
      if (lesson.materialText) lines.push('Материал урока:\n' + truncateContextText(lesson.materialText, 3500));
      const tasks = (lesson.tasks || []).map((t, i) => `${i + 1}. ${t.question}`).join('\n');
      if (tasks) lines.push('Задания урока:\n' + tasks);
      const mastery = contextMasteryLine(lesson.title, d.id) || contextMasteryLine(stage.title, d.id);
      if (mastery) lines.push(mastery);
      const mistakes = contextMistakesLine(stage.title, d.id) || contextMistakesLine(lesson.title, d.id);
      if (mistakes) lines.push(mistakes);
    } else {
      lines.push(`Ученик спрашивает в контексте этапа «${stage.title}».`);
      lines.push(`Описание этапа: ${stage.description || '—'}.`);
      const lessons = Array.isArray(stage.lessons) ? stage.lessons : [];
      if (lessons.length) {
        lines.push('Уроки этапа: ' + lessons.map(l => `«${l.title}»${l.completedAt ? ' (завершён)' : ''}`).join(', ') + '.');
      }
      if (stage.materialText) lines.push('Материал этапа:\n' + truncateContextText(stage.materialText, 3500));
      const tasks = lessons.flatMap(l => Array.isArray(l.tasks) ? l.tasks : []);
      if (tasks.length) lines.push('Задания этапа:\n' + tasks.map((t, i) => `${i + 1}. ${t.question}`).join('\n'));
      const mastery = contextMasteryLine(stage.title, d.id);
      if (mastery) lines.push(mastery);
      const mistakes = contextMistakesLine(stage.title, d.id);
      if (mistakes) lines.push(mistakes);
    }
    lines.push('Отвечай только по материалу этого этапа и не смешивай его с другими темами.');
    return lines.join('\n');
  }

  const plan = d.plan;
  if (plan && Array.isArray(plan.items)) {
    const done = plan.items.filter(i => i.status === 'done');
    const overdue = frozen ? [] : plan.items.filter(i => i.status !== 'done' && Date.now() > i.dueDate);
    lines.push(`Цель ученика: «${plan.goal}», дедлайн ${typeof fmtDate === 'function' ? fmtDate(plan.deadline) : plan.deadline}. Закрыто ${done.length} из ${plan.items.length} этапов.`);
    if (frozen) lines.push('Курс заморожен: сроки и новые этапы по календарю сейчас не двигаются.');
    if (overdue.length) lines.push(`Просроченные темы: ${overdue.map(i => '«' + i.title + '»').join(', ')}. Мягко, но настойчиво напомни о них.`);
    const next = plan.items.filter(i => i.status !== 'done')
      .sort((a, b) => (Number(a.dueDate) || 0) - (Number(b.dueDate) || 0))
      .slice(0, 3);
    if (next.length) lines.push('Ближайшие этапы: ' + next.map(i => `«${i.title}» (${typeof fmtDate === 'function' ? fmtDate(i.dueDate) : i.dueDate})`).join(', ') + '.');
    const lessonsTotal = plan.items.reduce((n, it) => n + (Array.isArray(it.lessons) ? it.lessons.length : 0), 0);
    const lessonsDone = plan.items.reduce((n, it) => n + (Array.isArray(it.lessons) ? it.lessons.filter(l => l.completedAt).length : 0), 0);
    if (lessonsTotal) lines.push(`Пройдено уроков: ${lessonsDone} из ${lessonsTotal}.`);
  }
  if (typeof getAllMastery === 'function') {
    try {
      const all = getAllMastery(d.id);
      const weak = (Array.isArray(all) ? all : Object.values(all || {}))
        .filter(m => m && m.totalChecks && m.score < 60)
        .sort((a, b) => a.score - b.score).slice(0, 3);
      if (weak.length) lines.push('Слабые темы: ' + weak.map(m => `«${m.topic}» (${m.score}/100)`).join(', ') + '.');
    } catch { /* мастерство необязательно */ }
  }
  const mistakes = contextMistakesLine('', d.id, 3);
  if (mistakes) lines.push(mistakes);
  return lines.join('\n');
}

function chatTakeScopesForDisc(discId) {
  const taken = {};
  for (const key of listChatKeys()) {
    const parsed = chatParseKey(key);
    if (!parsed || parsed.discId !== discId) continue;
    taken[key] = normalizeChatData(readChatScopeRaw(key), parsed.scope);
    try { localStorage.removeItem(key); } catch { /* пусто */ }
  }
  return taken;
}

function chatRestoreScopes(map) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return 0;
  let restored = 0;
  for (const [key, raw] of Object.entries(map)) {
    const item = normalizeImportedChatKey(key, raw);
    if (!item) continue;
    if (saveChatScope(item.discId, item.scope, item.data)) restored++;
  }
  return restored;
}
