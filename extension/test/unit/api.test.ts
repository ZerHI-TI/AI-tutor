import { strict as assert } from 'assert';
import { AIClient, normalizeAIUsage, parseJSON } from '../../src/core/api';
import { BudgetExceededError } from '../../src/core/usage';
import { UsageBudget, UsageEntry } from '../../src/core/types';

const NOW = new Date(2026, 4, 10, 12, 0, 0).getTime();

function response(payload: unknown): Response {
  return {
    ok: true,
    json: async () => payload,
    text: async () => JSON.stringify(payload)
  } as unknown as Response;
}

describe('api', () => {
  it('нормализует usage и оценивает отсутствующий usage', () => {
    assert.deepEqual(normalizeAIUsage({ prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }, [], 'ok'), {
      promptTokens: 10,
      completionTokens: 5,
      totalTokens: 15,
      estimated: false
    });
    const estimated = normalizeAIUsage(null, [{ role: 'user', content: '12345678' }], '1234');
    assert.equal(estimated.promptTokens, 2);
    assert.equal(estimated.completionTokens, 1);
    assert.equal(estimated.estimated, true);
  });

  it('спасает обрезанный JSON', () => {
    assert.deepEqual(parseJSON('```json\n{"tasks":[{"question":"Q","answer":"A"}]}\n```'), { tasks: [{ question: 'Q', answer: 'A' }] });
    assert.deepEqual(parseJSON('{"tasks":[{"question":"Q","answer":"A"},{"question":"B"'), { tasks: [{ question: 'Q', answer: 'A' }] });
  });

  it('делает запрос, пишет usage и возвращает meta', async () => {
    const usage: Array<Record<string, unknown>> = [];
    const client = new AIClient({
      getConfig: () => ({ baseUrl: 'https://example.test/v1', apiKey: 'secret', model: 'gpt-4o-mini', roles: {} }),
      getUsageLog: () => [],
      getUsageBudget: () => ({ dayTokens: 0, monthTokens: 0, dayUsd: 0, monthUsd: 0, action: 'warn' }),
      getUsagePrices: () => ({}),
      onUsage: entry => usage.push(entry),
      fetchImpl: async () => response({
        choices: [{ message: { content: 'Ответ' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 }
      }),
      now: () => NOW
    });
    const result = await client.callAI([{ role: 'user', content: 'Вопрос' }], { role: 'chat', meta: true });
    assert.equal((result as any).content, 'Ответ');
    assert.equal((result as any).finishReason, 'stop');
    assert.equal(usage.length, 1);
    assert.equal(usage[0].totalTokens, 120);
  });

  it('блокирует запрос при бюджете', async () => {
    let called = false;
    const log: UsageEntry[] = [{ ts: NOW, role: 'chat', model: 'gpt-4o-mini', promptTokens: 100, completionTokens: 0, totalTokens: 100, costUsd: 0, estimated: false }];
    const budget: UsageBudget = { dayTokens: 100, monthTokens: 0, dayUsd: 0, monthUsd: 0, action: 'block' };
    const client = new AIClient({
      getConfig: () => ({ baseUrl: 'https://example.test/v1', apiKey: '', model: 'gpt-4o-mini', roles: {} }),
      getUsageLog: () => log,
      getUsageBudget: () => budget,
      getUsagePrices: () => ({}),
      onUsage: () => undefined,
      onBudgetBlock: () => false,
      fetchImpl: async () => { called = true; return response({}); },
      now: () => NOW
    });
    await assert.rejects(
      () => client.callAI([{ role: 'user', content: 'Вопрос' }], { role: 'chat' }),
      error => error instanceof BudgetExceededError
    );
    assert.equal(called, false);
  });

  it('ждёт асинхронное разовое продолжение при блокирующем бюджете', async () => {
    let called = false;
    const log: UsageEntry[] = [{ ts: NOW, role: 'chat', model: 'gpt-4o-mini', promptTokens: 100, completionTokens: 0, totalTokens: 100, costUsd: 0, estimated: false }];
    const budget: UsageBudget = { dayTokens: 100, monthTokens: 0, dayUsd: 0, monthUsd: 0, action: 'block' };
    const client = new AIClient({
      getConfig: () => ({ baseUrl: 'https://example.test/v1', apiKey: '', model: 'gpt-4o-mini', roles: {} }),
      getUsageLog: () => log,
      getUsageBudget: () => budget,
      getUsagePrices: () => ({}),
      onUsage: () => undefined,
      onBudgetBlock: async () => {
        await new Promise(resolve => setTimeout(resolve, 5));
        return true;
      },
      fetchImpl: async () => {
        called = true;
        return response({ choices: [{ message: { content: 'Можно' } }] });
      },
      now: () => NOW
    });
    const text = await client.callAI([{ role: 'user', content: 'Вопрос' }], { role: 'chat' });
    assert.equal(text, 'Можно');
    assert.equal(called, true);
  });

  it('повторяет genJSON при невалидном ответе', async () => {
    let calls = 0;
    const client = new AIClient({
      getConfig: () => ({ baseUrl: 'https://example.test/v1', apiKey: '', model: 'gpt-4o-mini', roles: {} }),
      getUsageLog: () => [],
      getUsageBudget: () => ({ dayTokens: 0, monthTokens: 0, dayUsd: 0, monthUsd: 0, action: 'warn' }),
      getUsagePrices: () => ({}),
      onUsage: () => undefined,
      fetchImpl: async () => {
        calls++;
        return response({ choices: [{ message: { content: calls === 1 ? 'не json' : '{"ok":true}' } }] });
      },
      now: () => NOW
    });
    const data = await client.genJSON('system', 'user', 'codeTask');
    assert.deepEqual(data, { ok: true });
    assert.equal(calls, 2);
  });
});