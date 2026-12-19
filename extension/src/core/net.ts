export interface ProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  model: string;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { id: 'ollama', label: 'Ollama', baseUrl: 'http://localhost:11434/v1', model: 'llama3.1' },
  { id: 'lmstudio', label: 'LM Studio', baseUrl: 'http://localhost:1234/v1', model: 'local-model' }
];

export function hostOf(url: unknown): string | null {
  try {
    return new URL(String(url || '')).host || null;
  } catch {
    return null;
  }
}

export interface BaseUrlCheck {
  ok: boolean;
  url: string;
  error?: string;
}

export function normalizeBaseUrl(value: unknown): BaseUrlCheck {
  let trimmed = String(value ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { ok: false, url: '', error: 'Укажите Base URL, например https://api.openai.com/v1' };
  }
  trimmed = trimmed.replace(/\/chat\/completions$/i, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, url: '', error: 'Base URL должен быть полным адресом, например https://api.openai.com/v1' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, url: '', error: 'Base URL должен начинаться с http:// или https://' };
  }
  if (!parsed.hostname) {
    return { ok: false, url: '', error: 'В Base URL не указан хост' };
  }
  return { ok: true, url: trimmed };
}

export interface NetworkDiagnosis {
  code: string | null;
  host: string | null;
  message: string;
  hint: string;
}

function causeChain(error: unknown): Record<string, unknown>[] {
  const chain: Record<string, unknown>[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current && typeof current === 'object'; depth++) {
    chain.push(current as Record<string, unknown>);
    current = (current as Record<string, unknown>).cause;
  }
  return chain;
}

function firstDetail(chain: Record<string, unknown>[]): string {
  for (let index = chain.length - 1; index >= 0; index--) {
    const value = chain[index];
    const message = typeof value.message === 'string' ? value.message : '';
    if (message && message !== 'fetch failed' && message !== 'Failed to fetch') return message;
  }
  return '';
}

export function describeNetworkError(error: unknown, requestUrl: string): NetworkDiagnosis {
  const host = hostOf(requestUrl);
  const chain = causeChain(error);
  let code = '';
  for (const entry of chain) {
    const raw = entry.code;
    if (typeof raw === 'string' && /^[A-Za-z][A-Za-z0-9_]+$/.test(raw.trim())) {
      code = raw.trim().toUpperCase();
      break;
    }
  }
  const name = chain[0] && typeof chain[0].name === 'string' ? String(chain[0].name) : '';
  const detail = firstDetail(chain);
  const target = host ? `с ${host}` : 'с сервером';
  const timeout = /CONNECT_TIMEOUT|HEADERS_TIMEOUT|BODY_TIMEOUT|TIMEOUT|ETIMEDOUT|ESOCKETTIMEDOUT/.test(code)
    || name === 'AbortError'
    || /timeout/i.test(detail);

  if (timeout) {
    return {
      code: code || 'TIMEOUT',
      host,
      message: `Сервер ${target} не ответил вовремя (таймаут).`,
      hint: 'Домен может быть недоступен или заблокирован в вашей сети. Включите VPN/прокси или выберите другого провайдера в настройках API.'
    };
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || /getaddrinfo|enotfound/i.test(detail)) {
    return {
      code: code || 'ENOTFOUND',
      host,
      message: `Не удалось найти хост ${host || 'сервера'}.`,
      hint: 'Проверьте Base URL и DNS. Если адрес начинается с http://localhost, убедитесь, что локальный сервер запущен.'
    };
  }
  if (code === 'ECONNREFUSED') {
    return {
      code,
      host,
      message: `Соединение ${target} отклонено.`,
      hint: 'Для локального сервера (Ollama/LM Studio) проверьте, что он запущен и порт совпадает с Base URL.'
    };
  }
  if (code === 'ECONNRESET' || code === 'EPIPE' || code === 'UND_ERR_SOCKET') {
    return {
      code,
      host,
      message: `Соединение ${target} сброшено.`,
      hint: 'Возможен прокси/VPN или блокировка на стороне провайдера. Повторите запрос или смените Base URL.'
    };
  }
  if (/^CERT_|SELF_SIGNED|UNABLE_TO_VERIFY|ERR_TLS|ERR_SSL|DEPTH_ZERO/.test(code)) {
    return {
      code,
      host,
      message: `Не удалось установить защищённое соединение ${target}.`,
      hint: 'Проблема с TLS-сертификатом. Для локального сервера с самоподписанным сертификатом используйте http://localhost или доверенный сертификат.'
    };
  }
  return {
    code: code || null,
    host,
    message: `Не удалось связаться ${target}.${detail && detail !== 'fetch failed' ? ` ${detail}` : ''}`,
    hint: 'Проверьте Base URL, интернет и настройки прокси/VPN. Точную причину можно посмотреть в логе расширения.'
  };
}

function extractErrorMessage(bodyText: string): string {
  const text = String(bodyText || '').trim();
  if (!text) return '';
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const error = parsed.error;
    if (typeof error === 'string' && error.trim()) return error.trim().slice(0, 400);
    if (error && typeof error === 'object') {
      const message = (error as Record<string, unknown>).message;
      if (typeof message === 'string' && message.trim()) return message.trim().slice(0, 400);
    }
    if (typeof parsed.message === 'string' && parsed.message.trim()) return parsed.message.trim().slice(0, 400);
    if (typeof parsed.detail === 'string' && parsed.detail.trim()) return parsed.detail.trim().slice(0, 400);
  } catch {
    // not JSON
  }
  return text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400);
}

export interface HttpDiagnosis {
  status: number;
  message: string;
  hint: string;
}

export function diagnoseHttpError(status: number, bodyText: string, baseUrl = '', model = ''): HttpDiagnosis {
  const detail = extractErrorMessage(bodyText) || 'пустой ответ';
  const message = `Ошибка API (${status}): ${detail}`;
  let hint = '';
  if (status === 401) {
    hint = 'Проверьте API-ключ: он должен быть от того же провайдера, что и Base URL (ключ OpenAI не подойдёт для OpenRouter).';
  } else if (status === 403) {
    hint = 'Доступ запрещён: проверьте ключ, права и регион. Возможно, провайдер блокирует запросы из вашей сети.';
  } else if (status === 404) {
    hint = `Endpoint не найден. Base URL обычно заканчивается на /v1 и не содержит /chat/completions${baseUrl ? ` (сейчас: ${baseUrl})` : ''}.`;
  } else if (status === 400 || status === 422) {
    hint = `Провайдер отклонил запрос: чаще всего неверное имя модели${model ? ` (${model})` : ''} или слишком большой max_tokens.`;
  } else if (status === 408) {
    hint = 'Сервер не дождался ответа модели. Повторите запрос или выберите модель быстрее.';
  } else if (status === 429) {
    hint = 'Лимит запросов или квота исчерпаны. Подождите или проверьте тариф провайдера.';
  } else if (status >= 500) {
    hint = 'Сбой на стороне провайдера. Повторите позже или смените модель.';
  }
  return { status, message, hint };
}

export function describeHttpError(status: number, bodyText: string, baseUrl = '', model = ''): string {
  const diagnosis = diagnoseHttpError(status, bodyText, baseUrl, model);
  return diagnosis.hint ? `${diagnosis.message}\n${diagnosis.hint}` : diagnosis.message;
}

export interface ConnectionTestInput {
  baseUrl: string;
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface ConnectionTestResult {
  ok: boolean;
  status?: number;
  latencyMs: number;
  code?: string | null;
  message: string;
  hint?: string;
}

interface Attempt {
  response?: Response;
  error?: unknown;
  ms: number;
}

async function attempt(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Attempt> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const response = await fetchImpl(url, { ...init, signal: controller.signal });
    return { response, ms: Date.now() - started };
  } catch (error) {
    return { error, ms: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

async function safeText(response: Response): Promise<string> {
  try {
    return String(await response.text()).slice(0, 2000);
  } catch {
    return '';
  }
}

function networkFailure(error: unknown, url: string, latencyMs: number): ConnectionTestResult {
  const diagnosis = describeNetworkError(error, url);
  return {
    ok: false,
    latencyMs,
    code: diagnosis.code,
    message: diagnosis.message,
    hint: diagnosis.hint
  };
}

export async function testConnection(input: ConnectionTestInput): Promise<ConnectionTestResult> {
  const check = normalizeBaseUrl(input.baseUrl);
  if (!check.ok) {
    return {
      ok: false,
      latencyMs: 0,
      message: check.error || 'Некорректный Base URL.',
      hint: 'Пример: https://api.openai.com/v1'
    };
  }
  const baseUrl = check.url;
  const model = String(input.model || '').trim() || 'gpt-4o-mini';
  const apiKey = String(input.apiKey || '').trim();
  const fetchImpl = input.fetchImpl || fetch;
  const timeoutMs = Math.max(1000, Number(input.timeoutMs) || 10000);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const started = Date.now();
  const elapsed = () => Date.now() - started;

  const models = await attempt(fetchImpl, `${baseUrl}/models`, { method: 'GET', headers }, timeoutMs);
  if (models.response) {
    if (models.response.ok) {
      return { ok: true, status: models.response.status, latencyMs: elapsed(), message: 'Соединение работает.' };
    }
    if (models.response.status !== 404 && models.response.status !== 405 && models.response.status !== 501) {
      const diagnosis = diagnoseHttpError(models.response.status, await safeText(models.response), baseUrl, model);
      return {
        ok: false,
        status: models.response.status,
        latencyMs: elapsed(),
        message: diagnosis.message,
        hint: diagnosis.hint
      };
    }
  } else {
    return networkFailure(models.error, `${baseUrl}/models`, elapsed());
  }

  const body = JSON.stringify({
    model,
    messages: [{ role: 'user', content: 'ping' }],
    max_tokens: 16
  });
  const chat = await attempt(fetchImpl, `${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body
  }, timeoutMs);
  if (!chat.response) return networkFailure(chat.error, `${baseUrl}/chat/completions`, elapsed());
  if (chat.response.ok) {
    return { ok: true, status: chat.response.status, latencyMs: elapsed(), message: 'Соединение работает.' };
  }
  const diagnosis = diagnoseHttpError(chat.response.status, await safeText(chat.response), baseUrl, model);
  return {
    ok: false,
    status: chat.response.status,
    latencyMs: elapsed(),
    message: diagnosis.message,
    hint: diagnosis.hint
  };
}