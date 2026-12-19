'use strict';

/* ================= Суммаризация истории чатов ================= */
const CHAT_SUMMARY_THRESHOLD = 24;
const CHAT_CONTEXT_TOKEN_LIMIT = 6000;
const CHAT_KEEP_RECENT = 6;
const CHAT_SUMMARY_TIMEOUT_MS = 20000;
const CHAT_SUMMARY_SYSTEM = 'Ты сжимаешь историю учебного диалога. Сохрани факты, принятые решения, открытые вопросы, имена и термины, ограничения и договорённости. Не выдумывай и не добавляй того, чего не было в сообщениях. Пиши связным текстом на языке диалога, кратко.';

const chatSummaryInFlight = new WeakMap();

function chatMemoryEstimateTokens(messages) {
  const list = Array.isArray(messages) ? messages : [];
  let chars = 0;
  for (const m of list) {
    if (!m) continue;
    const content = typeof m === 'string' ? m : (m.content != null ? String(m.content) : '');
    chars += content.length;
  }
  return Math.ceil(chars / 4);
}

function chatSummaryRole() {
  return typeof ROLES !== 'undefined' && ROLES.summary ? 'summary' : 'chat';
}

/* Адаптер к существующим чатам: сообщения лежат в owner[key] (массив),
   сводка — рядом в owner[key + 'Summary']. Формат старых данных не меняется. */
function chatMemoryChat(owner, key = 'chat', opts = {}) {
  const messagesKey = key;
  const summaryKey = key + 'Summary';
  const options = opts && typeof opts === 'object' ? opts : {};
  const save = () => {
    if (typeof options.save === 'function') {
      try { options.save(); } catch (e) { appLog('chat_memory_save_error', e && e.message); }
    }
  };
  return {
    owner,
    _target: owner,
    get messages() {
      if (!owner) return [];
      if (!Array.isArray(owner[messagesKey])) owner[messagesKey] = [];
      return owner[messagesKey];
    },
    set messages(v) {
      if (!owner) return;
      owner[messagesKey] = Array.isArray(v) ? v : [];
      save();
    },
    get summary() {
      const s = owner && owner[summaryKey];
      if (!s || typeof s !== 'object' || typeof s.text !== 'string' || !s.text.trim()) return null;
      return s;
    },
    set summary(v) {
      if (!owner) return;
      if (v && typeof v === 'object') owner[summaryKey] = v;
      else delete owner[summaryKey];
      save();
    },
    save
  };
}

/* Обычный объект чата { messages, summary, save } тоже поддерживается */
function chatMemoryNorm(chat) {
  if (!chat || typeof chat !== 'object') return { messages: [], summary: null, save() {} };
  if (chat._target) return chat;
  return {
    _target: chat,
    get messages() {
      if (!Array.isArray(chat.messages)) {
        try { chat.messages = []; } catch { /* readonly */ }
      }
      return Array.isArray(chat.messages) ? chat.messages : [];
    },
    get summary() {
      const s = chat.summary;
      if (!s || typeof s !== 'object' || typeof s.text !== 'string' || !s.text.trim()) return null;
      return s;
    },
    set summary(v) {
      chat.summary = v;
      if (typeof chat.save === 'function') {
        try { chat.save(); } catch (e) { appLog('chat_memory_save_error', e && e.message); }
      }
    }
  };
}

function chatMemoryPendingMessages(chat) {
  const messages = chat.messages;
  const summary = chat.summary;
  return messages.slice(summary ? summary.upTo + 1 : 0);
}

function chatMemoryNeedsSummary(chat) {
  const messages = chat.messages;
  const summary = chat.summary;
  const start = summary ? summary.upTo + 1 : 0;
  if (messages.length - start <= CHAT_KEEP_RECENT) return false;
  const pending = messages.slice(start);
  return pending.length > CHAT_SUMMARY_THRESHOLD || chatMemoryEstimateTokens(pending) > CHAT_CONTEXT_TOKEN_LIMIT;
}

function chatMemorySerialize(messages) {
  return messages.map(m => {
    const role = m && m.role === 'assistant' ? 'Ассистент' : m && m.role === 'system' ? 'Система' : 'Пользователь';
    return role + ': ' + String(m && m.content != null ? m.content : '');
  }).join('\n\n');
}

function chatMemoryFormatPrompt(messages, summary) {
  const out = [];
  if (summary) out.push({ role: 'system', content: 'Сводка предыдущей переписки:\n' + summary.text });
  for (const m of messages) {
    if (!m) continue;
    out.push({ role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user', content: String(m.content != null ? m.content : '') });
  }
  return out;
}

function chatMemoryPromptMessages(chat) {
  const summary = chat.summary;
  const messages = chat.messages;
  const start = summary ? summary.upTo + 1 : 0;
  return chatMemoryFormatPrompt(messages.slice(start), summary);
}

function chatMemoryWithTimeout(promise, ms) {
  if (!(ms > 0) || typeof setTimeout !== 'function') return promise;
  let timer = null;
  const timeout = new Promise(resolve => {
    timer = setTimeout(() => resolve({ timedOut: true }), ms);
  });
  return Promise.race([promise, timeout]).then(res => {
    if (timer != null) clearTimeout(timer);
    return res;
  });
}

/* Сжимает старую часть истории. force=true — ручное действие, без проверки порога. */
function chatMemorySummarize(chat, opts = {}) {
  const c = chatMemoryNorm(chat);
  const key = c._target || chat;
  const options = opts && typeof opts === 'object' ? opts : {};
  if (chatSummaryInFlight.has(key)) return chatSummaryInFlight.get(key);
  const messages = c.messages;
  const summary = c.summary;
  const upTo = summary ? summary.upTo : -1;
  const cut = messages.length - CHAT_KEEP_RECENT - 1;
  const minUpTo = upTo;
  if (cut <= minUpTo) {
    return Promise.resolve({ changed: false, noop: true, summary });
  }
  if (!options.force && !chatMemoryNeedsSummary(c)) {
    return Promise.resolve({ changed: false, noop: true, summary });
  }
  if (options.force && upTo >= 0 && messages.length - (upTo + 1) <= 0) {
    return Promise.resolve({ changed: false, noop: true, summary });
  }

  const task = (async () => {
    const role = chatSummaryRole();
    const rc = getRoleConfig(role);
    const slice = messages.slice(upTo + 1, cut + 1);
    const parts = [];
    if (summary) parts.push('Текущая сводка:\n' + summary.text);
    parts.push('Сообщения для сжатия:\n' + chatMemorySerialize(slice));
    let text = '';
    try {
      text = await callAI([
        { role: 'system', content: CHAT_SUMMARY_SYSTEM },
        { role: 'user', content: parts.join('\n\n') }
      ], { role, temperature: 0.2, maxTokens: 1024 });
      text = String(text || '').trim();
      if (!text) throw new Error('Модель вернула пустую сводку.');
    } catch (e) {
      appLog('chat_summary_error', (e && e.message) || String(e));
      if (typeof showToast === 'function') showToast('Не удалось сжать историю: ' + ((e && e.message) || 'ошибка'));
      return { changed: false, error: e };
    }
    const prevCount = summary ? (Number(summary.count) || (summary.upTo + 1)) : 0;
    const next = {
      text,
      upTo: cut,
      count: prevCount + slice.length,
      tokens: chatMemoryEstimateTokens([{ content: text }]),
      ts: typeof calendarToday === 'function' ? calendarToday() : Date.now(),
      model: rc.model
    };
    c.summary = next;
    return { changed: true, summary: next };
  })();

  chatSummaryInFlight.set(key, task);
  return task.finally(() => {
    if (chatSummaryInFlight.get(key) === task) chatSummaryInFlight.delete(key);
  });
}

/* Фоновая предзагрузка после ответа ассистента: не блокирует UI */
function chatMemoryWarm(chat) {
  const c = chatMemoryNorm(chat);
  if (!chatMemoryNeedsSummary(c)) return;
  if (typeof activeController !== 'undefined' && activeController) return;
  const run = () => {
    if (typeof activeController !== 'undefined' && activeController) return;
    try {
      const p = chatMemorySummarize(chat);
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) { appLog('chat_summary_error', e && e.message); }
  };
  if (typeof setTimeout === 'function') setTimeout(run, 0);
  else run();
}

/* Точка входа перед отправкой сообщения в callAI */
async function chatMemoryPrepare(chat, opts = {}) {
  const c = chatMemoryNorm(chat);
  const options = opts && typeof opts === 'object' ? opts : {};
  let changed = false;
  const needed = chatMemoryNeedsSummary(c);
  let failed = false;
  if (needed) {
    const busy = options.busy || (typeof activeController !== 'undefined' && activeController);
    if (busy) {
      failed = true;
    } else {
      const timeoutMs = options.timeoutMs != null ? Number(options.timeoutMs) : CHAT_SUMMARY_TIMEOUT_MS;
      const result = await chatMemoryWithTimeout(chatMemorySummarize(c), timeoutMs);
      if (result && result.changed) changed = true;
      else if (result && result.timedOut) {
        failed = true;
        appLog('chat_summary_timeout', 'суммаризация не успела — история усечена');
      } else if (result && result.error) {
        failed = true;
        appLog('chat_summary_fallback', 'ошибка суммаризации — история усечена');
      }
    }
  }
  if (c.summary) {
    if (!failed) return { promptMessages: chatMemoryPromptMessages(c), changed };
    // новая сводка не получилась — не раздуваем контекст: прежняя сводка + последние CHAT_KEEP_RECENT
    const excerpt = c.messages.slice(-CHAT_KEEP_RECENT);
    return { promptMessages: chatMemoryFormatPrompt(excerpt, c.summary), changed };
  }
  // сводки нет (порог не достигнут, ошибка или таймаут): последние CHAT_KEEP_RECENT при превышении порога
  const messages = c.messages;
  const excerpt = messages.length > CHAT_KEEP_RECENT && (needed || options.truncate)
    ? messages.slice(-CHAT_KEEP_RECENT)
    : messages;
  return { promptMessages: chatMemoryFormatPrompt(excerpt, null), changed };
}

function chatMemorySummarizeNow(chat) {
  return chatMemorySummarize(chat, { force: true });
}

/* Ограничение длины истории: свёрнутый префикс удаляется, upTo сдвигается.
   Если summary нет — просто оставляем последние maxLen сообщений, как раньше. */
function chatMemoryTrim(chat, maxLen = 60) {
  const c = chatMemoryNorm(chat);
  const messages = c.messages;
  if (messages.length <= maxLen) return;
  const summary = c.summary;
  if (summary) {
    // свёрнутый префикс больше не нужен в массиве; сводка остаётся перед всеми сообщениями
    const rest = messages.slice(Math.max(0, summary.upTo + 1));
    c.messages = rest.length > maxLen ? rest.slice(-maxLen) : rest;
    c.summary = { ...summary, upTo: -1 };
  } else {
    c.messages = messages.slice(-maxLen);
  }
}

function chatMemoryVisibleMessages(chat) {
  const c = chatMemoryNorm(chat);
  const summary = c.summary;
  return summary ? c.messages.slice(summary.upTo + 1) : c.messages;
}

/* Свёрнутая плашка над лентой: «История свёрнута · N сообщений · пересчитано <дата>» */
function chatSummaryBanner(chat) {
  const c = chatMemoryNorm(chat);
  const summary = c.summary;
  if (!summary) return null;
  const count = Number(summary.count) > 0 ? Number(summary.count) : Math.max(0, summary.upTo + 1);
  const when = new Date(summary.ts);
  const whenText = Number.isFinite(when.getTime()) ? when.toLocaleString('ru-RU') : '';
  const details = el(`<details class="chat-summary-banner">
    <summary>История свёрнута · ${count} сообщений${whenText ? ' · пересчитано ' + escapeHtml(whenText) : ''}</summary>
    <div class="chat-summary-text markdown"></div>
  </details>`);
  const body = details.querySelector('.chat-summary-text');
  try { body.innerHTML = md(summary.text); } catch { body.textContent = summary.text; }
  return details;
}

function chatBudgetBanner() {
  if (typeof checkBudget !== 'function') return null;
  const info = checkBudget(null);
  if (!info || info.level !== 'warn') return null;
  const what = info.period === 'month' ? 'Месячный' : 'Дневной';
  const amount = info.metric === 'usd' ? fmtUsd(info.used) + ' из ' + fmtUsd(info.limit) : fmtTokens(info.used) + ' из ' + fmtTokens(info.limit) + ' токенов';
  return el(`<div class="chat-budget-banner"><span class="icon" data-icon="alert"></span>${what} лимит расхода ИИ превышен: ${escapeHtml(amount)}</div>`);
}

/* Кнопка «Сжать историю» в шапке чата */
function chatMemoryToolbarButton(chat, onDone) {
  const btn = el('<button class="btn small chat-summary-btn"><span class="icon" data-icon="refresh"></span>Сжать историю</button>');
  btn.addEventListener('click', () => {
    if (typeof showConfirmModal !== 'function') return;
    showConfirmModal('Сжать историю?', 'Старые сообщения будут заменены краткой сводкой. Последние сообщения останутся как есть.', async () => {
      btn.disabled = true;
      btn.textContent = 'Сжимаю...';
      const res = await chatMemorySummarizeNow(chat);
      if (res && res.changed) {
        if (typeof showToast === 'function') showToast('История свёрнута');
        if (typeof onDone === 'function') onDone();
      } else if (res && res.noop) {
        if (typeof showToast === 'function') showToast('Сжимать пока нечего');
      }
      btn.disabled = false;
    });
  });
  return btn;
}


/* Активный чат текущего экрана для команды «Сжать историю активного чата» */
function getActiveSummaryTarget() {
  if (typeof current === 'undefined' || !current) return null;
  if (current.type === 'discipline' && current.tab === 'chat' && typeof getDiscipline === 'function') {
    const d = getDiscipline(current.discId);
    if (!d) return null;
    const scope = typeof getChatUiScope === 'function' ? getChatUiScope(d) : { type: 'general' };
    const label = scope.type === 'general'
      ? 'общий чат дисциплины «' + d.name + '»'
      : (scope.type === 'stage' ? 'чат этапа дисциплины «' + d.name + '»' : 'чат урока дисциплины «' + d.name + '»');
    return {
      chat: typeof chatMemoryForScope === 'function' ? chatMemoryForScope(d.id, scope) : chatMemoryChat(d, 'chat', { save: () => saveDiscipline(d) }),
      label,
      rerender: () => { if (typeof renderDiscipline === 'function') renderDiscipline(); }
    };
  }
  if (current.type === 'project' && typeof store_projects !== 'undefined') {
    const p = store_projects.list.find(x => x.id === current.projectId);
    if (!p) return null;
    return {
      chat: chatMemoryChat(p, 'chat', { save: () => saveProject(p) }),
      label: 'чат ментора проекта «' + p.name + '»',
      rerender: () => { if (typeof renderProject === 'function') renderProject(); }
    };
  }
  if (current.type === 'book' && typeof getBook === 'function') {
    const b = getBook(current.bookId);
    if (!b) return null;
    return {
      chat: chatMemoryChat(b, 'chat', { save: () => saveBook(b) }),
      label: 'чат книги «' + b.title + '»',
      rerender: () => { if (typeof renderBook === 'function') renderBook(); }
    };
  }
  return null;
}
