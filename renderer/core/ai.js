'use strict';

/* ================= API ================= */
const AI_TIMEOUT_MS = 300000; // 5 минут на ответ (длинные материалы)
let activeController = null;  // текущий запрос — для кнопки «Отмена» в лоадере

function cancelActiveAI() {
  if (activeController) activeController.abort();
}

async function callAI(messages, { json = false, temperature = 0.7, onChunk = null, role = null } = {}) {
  // Если лоадер на экране и колбэк не задан — показываем прогресс автоматически
  if (!onChunk && !loader.classList.contains('hidden')) onChunk = loaderChunk;

  const rc = getRoleConfig(role);
  // Явный лимит ответа: без него некоторые провайдеры режут ответ на ~1-2K токенов,
  // и длинный JSON обрывается посередине.
  const body = { model: rc.model, messages, temperature, max_tokens: rc.maxTokens };
  if (json) body.response_format = { type: 'json_object' };

  const headers = {
    'Content-Type': 'application/json',
    ...(settings.apiKey ? { 'Authorization': 'Bearer ' + settings.apiKey } : {})
  };

  const controller = new AbortController();
  activeController = controller;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, AI_TIMEOUT_MS);
  const abortError = () => new Error(timedOut
    ? 'Модель не ответила за 5 минут. Попробуйте ещё раз или смените модель.'
    : 'Генерация отменена.');

  try {
    // Потоковый запрос; если провайдер не поддерживает stream — откат на обычный
    let res = null;
    if (onChunk) {
      try {
        res = await fetch(settings.baseUrl + '/chat/completions', {
          method: 'POST', headers, signal: controller.signal,
          body: JSON.stringify({ ...body, stream: true })
        });
        if (!res.ok || !res.body || !res.body.getReader) res = null;
      } catch (e) {
        if (controller.signal.aborted) throw abortError();
        res = null;
      }
    }

    if (!res) {
      // Обычный (не потоковый) запрос
      try {
        res = await fetch(settings.baseUrl + '/chat/completions', {
          method: 'POST', headers, signal: controller.signal, body: JSON.stringify(body)
        });
      } catch (e) {
        if (controller.signal.aborted) throw abortError();
        appLog('api_network_error', e.message);
        throw new Error('Сетевая ошибка: ' + e.message + '\nПроверьте Base URL и доступность сервера.');
      }
      if (!res.ok) {
        const text = await res.text();
        appLog('api_http_error', `HTTP ${res.status}: ${text.slice(0, 500)}`);
        throw new Error('Ошибка API (' + res.status + '): ' + text.slice(0, 400));
      }
      const data = await res.json();
      const msg = data.choices?.[0]?.message || {};
      // у reasoning-моделей текст ответа идёт в reasoning_content — берём как фолбэк
      const content = msg.content || msg.reasoning_content || msg.reasoning;
      if (!content) throw new Error('Пустой ответ от модели.');
      recordActivity();
      return content;
    }

    // Читаем SSE-поток
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '', content = '', reasoning = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith('data:')) continue;
        const payload = t.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const j = JSON.parse(payload);
          const ch = j.choices?.[0] || {};
          const delta = ch.delta || ch.message || {};
          const d = delta.content || '';
          if (d) { content += d; onChunk(content); }
          reasoning += delta.reasoning_content || delta.reasoning || '';
        } catch { /* неполный JSON-чанк — пропускаем */ }
      }
    }
    if (!content && reasoning) content = reasoning;
    if (!content) throw new Error('Пустой ответ от модели.');
    recordActivity();
    return content;
  } catch (e) {
    if (controller.signal.aborted && !/отменена|не ответила/.test(e.message)) throw abortError();
    throw e;
  } finally {
    clearTimeout(timer);
    if (activeController === controller) activeController = null;
  }
}

// Вырезает первое сбалансированное {...} или [...] из строки (с учётом строк и экранирования)
function extractBalancedJSON(t) {
  if (t[0] !== '{' && t[0] !== '[') return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') {
      depth--;
      if (depth === 0) return t.slice(0, i + 1);
    }
  }
  return null;
}

// Пытается спасти обрезанный по лимиту токенов JSON вида {"key":[{...},{...обрыв
function repairTruncatedJSON(t) {
  if (t[0] !== '{' && t[0] !== '[') return null;
  const suffixes = [']}', '}]', '"}]}', '"}]'];
  // пробуем отрезать по каждой '}' с конца (обрыв почти всегда внутри последнего объекта)
  let tried = 0;
  for (let i = t.length - 1; i >= 0 && tried < 60; i--) {
    if (t[i] !== '}') continue;
    tried++;
    for (const suf of suffixes) {
      try { return JSON.parse(t.slice(0, i + 1) + suf); } catch { /* дальше */ }
    }
  }
  return null;
}

function parseJSON(text) {
  let t = text.trim();
  // снять кодовое ограждение любого языка (```json, ```haskell, ``` и т.п.)
  const fence = t.match(/```[\w-]*[ \t]*\n?([\s\S]*?)```/);
  if (fence) t = fence[1].trim();
  // незакрытое ограждение (обрыв потока)
  t = t.replace(/^```[\w-]*[ \t]*\n?/, '').trim();
  const start = t.search(/[\[{]/);
  if (start > 0) t = t.slice(start);
  try { return JSON.parse(t); } catch { /* пробуем дальше */ }
  // вырезать сбалансированный JSON, отбросив мусорный хвост
  const candidate = extractBalancedJSON(t);
  if (candidate) {
    try { return JSON.parse(candidate); } catch { /* не вышло */ }
  }
  // ответ обрезан по лимиту токенов — спасаем целые элементы массива
  const repaired = repairTruncatedJSON(t);
  if (repaired) return repaired;
  throw new Error('Модель вернула ответ не в формате JSON. Нажмите кнопку ещё раз — обычно помогает повторная генерация.');
}

async function genJSON(systemPrompt, userPrompt, role = 'tasks') {
  // до двух попыток: модели иногда возвращают невалидный или обрезанный JSON
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const sys = attempt === 0
      ? systemPrompt
      : systemPrompt + ' ВАЖНО: будь максимально краток — короткие формулировки, решения в 2-3 предложения, без лишнего текста. Ответ обязан целиком поместиться в лимит токенов.';
    const raw = await callAI([
      { role: 'system', content: sys },
      { role: 'user', content: userPrompt }
    ], { json: true, role });
    try {
      return parseJSON(raw);
    } catch (e) {
      lastErr = e;
      appLog('json_parse_fail', `попытка ${attempt + 1}/2; длина ответа: ${raw.length} символов; фрагмент: ${raw.slice(0, 500)}`);
    }
  }
  throw lastErr;
}
