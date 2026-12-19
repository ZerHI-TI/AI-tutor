import { strict as assert } from 'assert';
import {
  describeHttpError,
  describeNetworkError,
  diagnoseHttpError,
  normalizeBaseUrl,
  testConnection
} from '../../src/core/net';

function response(status: number, body: string): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
    json: async () => JSON.parse(body)
  } as unknown as Response;
}

function fetchFailing(error: unknown): typeof fetch {
  return (async () => { throw error; }) as unknown as typeof fetch;
}

describe('net', () => {
  it('объясняет таймаут соединения и указывает хост', () => {
    const error = new TypeError('fetch failed');
    (error as any).cause = Object.assign(new Error('Connect Timeout Error'), { code: 'UND_ERR_CONNECT_TIMEOUT' });
    const diagnosis = describeNetworkError(error, 'https://api.openai.com/v1/chat/completions');
    assert.equal(diagnosis.code, 'UND_ERR_CONNECT_TIMEOUT');
    assert.equal(diagnosis.host, 'api.openai.com');
    assert.match(diagnosis.message, /api\.openai\.com/);
    assert.match(diagnosis.message, /таймаут/i);
    assert.match(diagnosis.hint, /VPN|прокси|провайдер/i);

    const aborted = new Error('This operation was aborted');
    aborted.name = 'AbortError';
    (aborted as any).code = 20;
    assert.equal(describeNetworkError(aborted, 'https://api.openai.com/v1').code, 'TIMEOUT');
  });

  it('различает DNS, отказ соединения и TLS', () => {
    const dns = new TypeError('fetch failed');
    (dns as any).cause = Object.assign(new Error('getaddrinfo ENOTFOUND nope.test'), { code: 'ENOTFOUND' });
    assert.match(describeNetworkError(dns, 'https://nope.test/v1').message, /nope\.test/);

    const refused = new TypeError('fetch failed');
    (refused as any).cause = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:11434'), { code: 'ECONNREFUSED' });
    assert.match(describeNetworkError(refused, 'http://localhost:11434/v1').hint, /Ollama|LM Studio/);

    const tls = new TypeError('fetch failed');
    (tls as any).cause = Object.assign(new Error('self signed certificate'), { code: 'DEPTH_ZERO_SELF_SIGNED_CERT' });
    assert.match(describeNetworkError(tls, 'https://localhost:8443/v1').hint, /сертификат/i);
  });

  it('даёт подсказки для HTTP-кодов', () => {
    assert.match(diagnoseHttpError(401, '{"error":{"message":"Invalid API key"}}').hint, /ключ/i);
    assert.match(diagnoseHttpError(404, 'not found', 'https://example.test/v1').hint, /Base URL/);
    assert.match(diagnoseHttpError(429, 'quota').hint, /квота|лимит/i);
    assert.match(describeHttpError(400, '{"error":{"message":"model not found"}}', 'https://example.test/v1', 'oops'), /model not found/);
  });

  it('нормализует Base URL и отсекает полный endpoint', () => {
    assert.deepEqual(normalizeBaseUrl(' https://api.openai.com/v1/ '), { ok: true, url: 'https://api.openai.com/v1' });
    assert.deepEqual(
      normalizeBaseUrl('https://api.openai.com/v1/chat/completions'),
      { ok: true, url: 'https://api.openai.com/v1' }
    );
    assert.equal(normalizeBaseUrl('ftp://example.test').ok, false);
    assert.equal(normalizeBaseUrl('').ok, false);
  });

  it('проверяет соединение и возвращает подсказку при 401', async () => {
    const fetchImpl = (async () => response(401, '{"error":{"message":"Invalid API key"}}')) as unknown as typeof fetch;
    const result = await testConnection({ baseUrl: 'https://example.test/v1', apiKey: 'bad', fetchImpl });
    assert.equal(result.ok, false);
    assert.equal(result.status, 401);
    assert.match(result.hint || '', /ключ/i);
  });

  it('переходит к chat/completions, если /models не поддерживается', async () => {
    const calls: string[] = [];
    const fetchImpl = (async (url: string) => {
      calls.push(String(url));
      if (String(url).endsWith('/models')) return response(404, 'not found');
      return response(200, '{"choices":[]}');
    }) as unknown as typeof fetch;
    const result = await testConnection({ baseUrl: 'https://example.test/v1', model: 'test-model', fetchImpl });
    assert.equal(result.ok, true);
    assert.equal(calls.length, 2);
    assert.match(calls[1], /\/chat\/completions$/);
  });

  it('возвращает сетевую диагностику из testConnection', async () => {
    const error = new TypeError('fetch failed');
    (error as any).cause = Object.assign(new Error('getaddrinfo ENOTFOUND nope.test'), { code: 'ENOTFOUND' });
    const result = await testConnection({ baseUrl: 'https://nope.test/v1', fetchImpl: fetchFailing(error) });
    assert.equal(result.ok, false);
    assert.equal(result.code, 'ENOTFOUND');
    assert.match(result.message, /nope\.test/);
  });

  it('не делает запрос при некорректном Base URL', async () => {
    let called = false;
    const fetchImpl = (async () => { called = true; return response(200, '{}'); }) as unknown as typeof fetch;
    const result = await testConnection({ baseUrl: 'не-url', fetchImpl });
    assert.equal(result.ok, false);
    assert.equal(called, false);
  });
});