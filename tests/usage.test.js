'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, aiResponse } = require('./harness');

function localTs(y, m, d, h = 12) {
  return new Date(y, m - 1, d, h, 0, 0, 0).getTime();
}

function jsonResponse(payload) {
  return async () => ({
    ok: true,
    json: async () => payload,
    text: async () => JSON.stringify(payload)
  });
}

function streamResponse(chunks) {
  const encoder = new TextEncoder();
  return async () => {
    let i = 0;
    return {
      ok: true,
      body: {
        getReader() {
          return {
            read: async () => {
              if (i >= chunks.length) return { done: true, value: undefined };
              const value = encoder.encode(chunks[i++]);
              return { done: false, value };
            }
          };
        }
      },
      json: async () => ({}),
      text: async () => ''
    };
  };
}

test('usage: callAI (non-stream) извлекает usage и пишет запись с ценой модели', async () => {
  const payload = {
    choices: [{ message: { content: 'Ответ' } }],
    usage: { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 }
  };
  const { app } = createApp(jsonResponse(payload));
  const text = await app.callAI([{ role: 'user', content: 'Привет' }], { role: 'quiz' });
  assert.strictEqual(text, 'Ответ');
  const log = app.getUsageLog();
  assert.strictEqual(log.length, 1);
  const rec = log[0];
  assert.strictEqual(rec.role, 'quiz');
  assert.strictEqual(rec.promptTokens, 1000);
  assert.strictEqual(rec.completionTokens, 500);
  assert.strictEqual(rec.totalTokens, 1500);
  assert.strictEqual(rec.estimated, false);
  assert.ok(Math.abs(rec.costUsd - (1000 * 0.15 + 500 * 0.6) / 1e6) < 1e-12);
});

test('usage: callAI (stream) берёт usage из последнего чанка', async () => {
  const chunks = [
    'data: {"choices":[{"delta":{"content":"При"}}]}\n',
    'data: {"choices":[{"delta":{"content":"вет"}}]}\n',
    'data: {"choices":[],"usage":{"prompt_tokens":42,"completion_tokens":7,"total_tokens":49}}\n',
    'data: [DONE]\n'
  ];
  const { app } = createApp(streamResponse(chunks));
  let streamed = '';
  const text = await app.callAI([{ role: 'user', content: 'Привет' }], { role: 'chat', onChunk: c => { streamed = c; } });
  assert.strictEqual(text, 'Привет');
  assert.strictEqual(streamed, 'Привет');
  const rec = app.getUsageLog()[0];
  assert.strictEqual(rec.totalTokens, 49);
  assert.strictEqual(rec.estimated, false);
});

test('usage: при отсутствии usage токены оцениваются по chars/4 и помечаются estimated', async () => {
  const noUsage = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '12345678' } }] }), text: async () => '12345678' });
  const { app, calls } = createApp(noUsage);
  await app.callAI([{ role: 'user', content: '1234567890' }], { role: 'chat' });
  const rec = app.getUsageLog()[0];
  assert.strictEqual(rec.estimated, true);
  assert.strictEqual(rec.promptTokens, 3); // ceil(10/4)
  assert.strictEqual(rec.completionTokens, 2); // ceil(8/4)
  assert.strictEqual(rec.totalTokens, 5);
  const body = JSON.parse(calls[0][1].body);
  assert.strictEqual(body.model, 'gpt-4o-mini');
});

test('usage: costUsd по MODEL_PRICES, override и неизвестной модели', () => {
  const { app } = createApp();
  const rec = app.recordUsage({ role: 'chat', model: 'gpt-4o-mini', promptTokens: 1000000, completionTokens: 1000000 });
  assert.ok(Math.abs(rec.costUsd - 0.75) < 1e-9);
  assert.strictEqual(rec.estimated, false);
  // gpt-4o не перехватывается ключом gpt-4o-mini
  const rec4o = app.recordUsage({ role: 'chat', model: 'gpt-4o', promptTokens: 1000000, completionTokens: 0 });
  assert.ok(Math.abs(rec4o.costUsd - 2.5) < 1e-9);
  app.saveUsagePrices({ 'gpt-4o-mini': { prompt: 1, completion: 2 } });
  const custom = app.recordUsage({ role: 'chat', model: 'gpt-4o-mini', promptTokens: 1000000, completionTokens: 0 });
  assert.ok(Math.abs(custom.costUsd - 1) < 1e-9);
  const unknown = app.recordUsage({ role: 'chat', model: 'my-private-model', promptTokens: 1000, completionTokens: 10 });
  assert.strictEqual(unknown.costUsd, 0);
  assert.strictEqual(unknown.estimated, true);
  app.saveUsagePrices({ _default: { prompt: 0.5, completion: 1 } });
  const fallback = app.recordUsage({ role: 'chat', model: 'my-private-model', promptTokens: 1000000, completionTokens: 0 });
  assert.ok(Math.abs(fallback.costUsd - 0.5) < 1e-9);
  assert.strictEqual(fallback.estimated, false);
});

test('usage: журнал капится 5000 записей и 180 дней', () => {
  const ctx = createApp();
  const now = localTs(2026, 6, 15);
  ctx.sandbox.calendarToday = () => now;
  const old = now - 200 * 24 * 60 * 60 * 1000;
  const seed = [{ ts: old, role: 'chat', model: 'gpt-4o-mini', promptTokens: 10, completionTokens: 0, totalTokens: 10, costUsd: 0, estimated: false }];
  for (let i = 0; i < 5005; i++) {
    seed.push({ ts: now - i, role: 'chat', model: 'gpt-4o-mini', promptTokens: 1, completionTokens: 0, totalTokens: 1, costUsd: 0, estimated: false });
  }
  ctx.window.localStorage.setItem('usage_log', JSON.stringify(seed));
  ctx.app.recordUsage({ ts: now, role: 'chat', model: 'gpt-4o-mini', promptTokens: 1, completionTokens: 0 });
  const log = ctx.app.getUsageLog();
  assert.strictEqual(log.length, ctx.app.USAGE_LOG_LIMIT);
  assert.ok(log.every(e => e.ts >= now - 180 * 24 * 60 * 60 * 1000));
  assert.ok(log.every(e => e.ts !== old));
});

test('usage: getUsageStats по диапазонам и локальным dayKey', () => {
  const ctx = createApp();
  const now = localTs(2026, 3, 15);
  ctx.sandbox.calendarToday = () => now;
  const add = (ts, role, model, tokens) => ctx.app.recordUsage({ ts, role, model, promptTokens: tokens, completionTokens: 0 });
  add(localTs(2026, 3, 15), 'chat', 'gpt-4o-mini', 100);
  add(localTs(2026, 3, 14), 'quiz', 'gpt-4o', 50);
  add(localTs(2026, 3, 1), 'chat', 'gpt-4o-mini', 70);
  add(localTs(2026, 2, 28), 'chat', 'gpt-4o-mini', 30);

  const day = ctx.app.getUsageStats('day');
  assert.strictEqual(day.totalTokens, 100);
  assert.strictEqual(day.calls, 1);
  assert.strictEqual(day.byRole.chat.totalTokens, 100);
  assert.strictEqual(day.byModel['gpt-4o-mini'].totalTokens, 100);
  assert.deepStrictEqual(Array.from(day.byDay, x => x.dayKey), ['2026-03-15']);

  const week = ctx.app.getUsageStats('week');
  assert.strictEqual(week.totalTokens, 150);
  assert.deepStrictEqual(Array.from(week.byDay, x => x.dayKey), ['2026-03-14', '2026-03-15']);

  const month = ctx.app.getUsageStats('month');
  assert.strictEqual(month.totalTokens, 220);
  assert.strictEqual(month.byRole.quiz.totalTokens, 50);
  assert.strictEqual(month.byDay[0].dayKey, '2026-03-01');

  const all = ctx.app.getUsageStats('all');
  assert.strictEqual(all.totalTokens, 250);
  const today = ctx.app.getUsageToday();
  assert.strictEqual(today.stats.totalTokens, 100);
});

test('usage: checkBudget — ok / warn / block и нулевые лимиты', () => {
  const ctx = createApp();
  const now = localTs(2026, 3, 15);
  ctx.sandbox.calendarToday = () => now;
  const { app } = ctx;
  app.recordUsage({ ts: now, role: 'chat', model: 'gpt-4o-mini', promptTokens: 100, completionTokens: 0 });

  assert.strictEqual(app.checkBudget('chat').level, 'ok');

  app.saveUsageBudget({ dayTokens: 100, action: 'warn' });
  let info = app.checkBudget('chat');
  assert.strictEqual(info.level, 'warn');
  assert.strictEqual(info.ok, true);
  assert.strictEqual(info.period, 'day');
  assert.strictEqual(info.used, 100);
  assert.strictEqual(info.limit, 100);

  app.saveUsageBudget({ dayTokens: 0, monthTokens: 50, action: 'block' });
  info = app.checkBudget('chat');
  assert.strictEqual(info.level, 'block');
  assert.strictEqual(info.ok, false);
  assert.strictEqual(info.period, 'month');

  app.saveUsageBudget({ monthTokens: 0, dayUsd: 0.00001, action: 'block' });
  info = app.checkBudget('chat');
  assert.strictEqual(info.level, 'block');
  assert.strictEqual(info.metric, 'usd');

  // битый JSON и старые бэкапы дают дефолты
  ctx.window.localStorage.setItem('usage_budget', '{битый');
  assert.deepStrictEqual({ ...app.getUsageBudget() }, { ...app.DEFAULT_USAGE_BUDGET });
});

test('usage: callAI бросает BudgetExceededError при block и не делает запрос', async () => {
  const ctx = createApp(aiResponse('ok'));
  const now = localTs(2026, 3, 15);
  ctx.sandbox.calendarToday = () => now;
  const { app, calls } = ctx;
  app.recordUsage({ ts: now, role: 'chat', model: 'gpt-4o-mini', promptTokens: 100, completionTokens: 0 });
  app.saveUsageBudget({ dayTokens: 50, action: 'block' });
  await assert.rejects(
    () => app.callAI([{ role: 'user', content: 'вопрос' }], { role: 'chat' }),
    err => err instanceof app.BudgetExceededError && err.name === 'BudgetExceededError' && err.period === 'day'
  );
  assert.strictEqual(calls.length, 0);
  assert.ok(app.getLogs().some(l => l.kind === 'budget_exceeded'));
  // в режиме warn запрос проходит
  app.saveUsageBudget({ dayTokens: 50, action: 'warn' });
  const text = await app.callAI([{ role: 'user', content: 'вопрос' }], { role: 'chat' });
  assert.strictEqual(text, 'ok');
  assert.strictEqual(calls.length, 1);
});

test('usage: экспорт/импорт бэкапа — новые ключи и фолбэк для старых', async () => {
  const ctx = createApp();
  const { app, blobs } = ctx;
  app.recordUsage({ role: 'chat', model: 'gpt-4o-mini', promptTokens: 10, completionTokens: 5 });
  app.saveUsageBudget({ dayTokens: 999, action: 'block' });
  app.saveUsagePrices({ 'my-model': { prompt: 1, completion: 2 } });
  await app.exportBackup();
  const backup = JSON.parse(await blobs[blobs.length - 1].text());
  assert.strictEqual(backup.usageLog.length, 1);
  assert.strictEqual(backup.usageBudget.dayTokens, 999);
  assert.strictEqual(backup.usageBudget.action, 'block');
  assert.strictEqual(backup.usagePrices['my-model'].completion, 2);

  // импорт нового бэкапа
  await app.importBackup({ disciplines: [], usageLog: backup.usageLog, usageBudget: { dayTokens: 10, action: 'warn' }, usagePrices: backup.usagePrices });
  assert.strictEqual(app.getUsageLog().length, 1);
  assert.strictEqual(app.getUsageBudget().dayTokens, 10);
  assert.strictEqual(app.getUsagePrices()['my-model'].prompt, 1);

  // старый бэкап без ключей — дефолты
  await app.importBackup({ disciplines: [] });
  assert.strictEqual(app.getUsageLog().length, 0);
  assert.deepStrictEqual({ ...app.getUsageBudget() }, { ...app.DEFAULT_USAGE_BUDGET });
  assert.deepStrictEqual({ ...app.getUsagePrices() }, {});
});
