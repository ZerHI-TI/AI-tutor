'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, makeDiscipline } = require('./harness');

function msgs(n, prefix = 'm') {
  return Array.from({ length: n }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: prefix + i }));
}

function summaryFetch(log, reply = 'Краткая сводка диалога') {
  return async (url, init) => {
    log.push(JSON.parse(init.body));
    return {
      ok: true,
      json: async () => ({
        choices: [{ message: { content: reply } }],
        usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 }
      }),
      text: async () => reply
    };
  };
}

test('chat-memory: оценка токенов chars/4', () => {
  const { app } = createApp();
  assert.strictEqual(app.chatMemoryEstimateTokens([{ content: '12345678' }, { content: '1234' }]), 3);
  assert.strictEqual(app.chatMemoryEstimateTokens([]), 0);
  assert.strictEqual(app.chatMemoryEstimateTokens(null), 0);
});

test('chat-memory: порог по числу сообщений и по токенам', () => {
  const { app } = createApp();
  const chat = (messages) => ({ messages, summary: null });
  assert.strictEqual(app.chatMemoryNeedsSummary(chat(msgs(app.CHAT_SUMMARY_THRESHOLD))), false);
  assert.strictEqual(app.chatMemoryNeedsSummary(chat(msgs(app.CHAT_SUMMARY_THRESHOLD + 1))), true);

  const longMessages = Array.from({ length: app.CHAT_KEEP_RECENT + 1 }, (_, i) => ({ role: 'user', content: 'x'.repeat(4000) }));
  assert.ok(app.chatMemoryEstimateTokens(longMessages) > app.CHAT_CONTEXT_TOKEN_LIMIT);
  assert.strictEqual(app.chatMemoryNeedsSummary(chat(longMessages)), true);

  // после сводки старые сообщения не учитываются в пороге
  const summarized = {
    messages: msgs(30),
    summary: { text: 'сводка', upTo: 28, tokens: 2, ts: Date.now(), model: 'm' }
  };
  assert.strictEqual(app.chatMemoryNeedsSummary(summarized), false);
});

test('chat-memory: сжатие ставит корректный upTo и сохраняет последние CHAT_KEEP_RECENT дословно', async () => {
  const calls = [];
  const { app } = createApp(summaryFetch(calls));
  const chat = { messages: msgs(30), summary: null, save() {} };
  const res = await app.chatMemorySummarize(chat);
  assert.strictEqual(res.changed, true);
  assert.strictEqual(chat.summary.text, 'Краткая сводка диалога');
  assert.strictEqual(chat.summary.upTo, 23); // 30 - 6 - 1
  assert.strictEqual(chat.summary.count, 24);
  assert.strictEqual(chat.summary.model, 'gpt-4o-mini');
  assert.strictEqual(chat.summary.tokens, app.chatMemoryEstimateTokens([{ content: 'Краткая сводка диалога' }]));
  assert.ok(chat.summary.ts > 0);

  const sent = calls[0];
  assert.strictEqual(sent.temperature, 0.2);
  assert.strictEqual(sent.messages[0].role, 'system');
  assert.ok(/сожми|сжимаешь/i.test(sent.messages[0].content));
  assert.ok(sent.messages[1].content.includes('m0'));
  assert.ok(sent.messages[1].content.includes('m23'));
  assert.ok(!sent.messages[1].content.includes('m24'));

  const prompt = app.chatMemoryPrepare ? null : null;
  assert.strictEqual(prompt, null);
  const prepared = await app.chatMemoryPrepare(chat);
  assert.strictEqual(prepared.changed, false);
  assert.strictEqual(prepared.promptMessages[0].role, 'system');
  assert.ok(prepared.promptMessages[0].content.includes('Краткая сводка диалога'));
  const visible = prepared.promptMessages.slice(1).map(m => m.content);
  assert.deepStrictEqual(Array.from(visible), ['m24', 'm25', 'm26', 'm27', 'm28', 'm29']);
});

test('chat-memory: инкрементальный пересчёт кладёт прежнюю сводку и только новые сообщения', async () => {
  const calls = [];
  const { app } = createApp(summaryFetch(calls, 'Сводка v2'));
  const chat = { messages: msgs(30), summary: null, save() {} };
  await app.chatMemorySummarize(chat);
  chat.summary = { ...chat.summary, text: 'Сводка v1' };
  chat.messages = msgs(50);
  const res = await app.chatMemorySummarize(chat);
  assert.strictEqual(res.changed, true);
  assert.strictEqual(chat.summary.text, 'Сводка v2');
  assert.strictEqual(chat.summary.upTo, 43); // 50 - 6 - 1
  assert.strictEqual(chat.summary.count, 44);
  const user = calls[1].messages[1].content;
  assert.ok(user.includes('Сводка v1'));
  assert.ok(user.includes('m24'));
  assert.ok(user.includes('m43'));
  assert.ok(!user.includes('m23'));
  assert.ok(!user.includes('m44'));
});

test('chat-memory: ручное сжатие работает ниже порога, повторный вызов — no-op', async () => {
  const calls = [];
  const { app } = createApp(summaryFetch(calls));
  const chat = { messages: msgs(10), summary: null, save() {} };
  assert.strictEqual(app.chatMemoryNeedsSummary(chat), false);
  assert.strictEqual((await app.chatMemorySummarize(chat)).noop, true);
  assert.strictEqual(calls.length, 0);

  const res = await app.chatMemorySummarizeNow(chat);
  assert.strictEqual(res.changed, true);
  assert.strictEqual(chat.summary.upTo, 3);
  assert.strictEqual(calls.length, 1);

  const again = await app.chatMemorySummarizeNow(chat);
  assert.strictEqual(again.changed, false);
  assert.strictEqual(again.noop, true);
  assert.strictEqual(calls.length, 1);
});

test('chat-memory: ошибка ИИ — сводка не меняется, лог и фолбэк на последние сообщения', async () => {
  const failing = async () => ({ ok: false, status: 500, json: async () => ({}), text: async () => 'server error' });
  const { app } = createApp(failing);
  const chat = { messages: msgs(30), summary: null, save() {} };
  const res = await app.chatMemorySummarize(chat);
  assert.strictEqual(res.changed, false);
  assert.strictEqual(chat.summary, null);
  assert.ok(app.getLogs().some(l => l.kind === 'chat_summary_error'));

  const prepared = await app.chatMemoryPrepare(chat);
  assert.strictEqual(prepared.changed, false);
  assert.deepStrictEqual(Array.from(prepared.promptMessages.map(m => m.content)), ['m24', 'm25', 'm26', 'm27', 'm28', 'm29']);
  assert.strictEqual(chat.summary, null);
  assert.ok(app.getLogs().some(l => l.kind === 'chat_summary_fallback'));
});

test('chat-memory: адаптер хранит сводку рядом с массивом и trim сохраняет инвариант', async () => {
  const calls = [];
  const { app } = createApp(summaryFetch(calls));
  const owner = { chat: msgs(30) };
  let saves = 0;
  const mem = app.chatMemoryChat(owner, 'chat', { save: () => { saves++; } });
  await app.chatMemorySummarize(mem);
  assert.strictEqual(owner.chatSummary.upTo, 23);
  assert.ok(saves > 0);

  // добавляем сообщения до переполнения 60 — префикс удаляется, сводка остаётся перед всеми
  owner.chat = owner.chat.concat(msgs(35).map(m => ({ ...m, content: 'n' + m.content })));
  app.chatMemoryTrim(mem, 60);
  assert.ok(owner.chat.length <= 60);
  assert.strictEqual(owner.chatSummary.upTo, -1);
  assert.ok(!owner.chat.some(m => m.content === 'm0'));
  // после удаления свёрнутого префикса остаётся 41 сообщение — порог снова срабатывает
  const prepared = await app.chatMemoryPrepare(mem);
  assert.strictEqual(prepared.changed, true);
  assert.strictEqual(prepared.promptMessages[0].role, 'system');
  assert.ok(prepared.promptMessages[0].content.includes('Краткая сводка'));
  assert.strictEqual(prepared.promptMessages.length, app.CHAT_KEEP_RECENT + 1);
  assert.ok(owner.chatSummary.count > 24);
});

test('chat-memory: интеграция в чат дисциплины — плашка, кнопка и сводка в запросе', async () => {
  const calls = [];
  const fetchMock = async (url, init) => {
    calls.push(JSON.parse(init.body));
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'Ответ тьютора' } }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } }),
      text: async () => 'Ответ тьютора'
    };
  };
  const { app, document } = createApp(fetchMock);
  const d = makeDiscipline(app);
  d.chat = msgs(30);
  d.chatSummary = { text: 'Готовая сводка', upTo: 23, count: 24, tokens: 4, ts: Date.now(), model: 'gpt-4o-mini' };
  app.saveDiscipline(d);

  const root = document.createElement('div');
  app.renderChatTab(root, d);
  const banner = root.querySelector('.chat-summary-banner');
  assert.ok(banner);
  assert.ok(/История свёрнута/.test(banner.textContent));
  assert.ok(root.querySelector('.chat-summary-btn'));

  const input = root.querySelector('#chat-input');
  input.value = 'Новый вопрос';
  root.querySelector('#chat-send').click();
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));

  // сначала потоковая попытка (мок без getReader) и откат на обычный запрос
  assert.strictEqual(calls.length, 2);
  const mainMessages = calls[calls.length - 1].messages;
  assert.ok(mainMessages[1].content.includes('Готовая сводка'));
  assert.ok(!mainMessages.some(m => m.content === 'm0'));
  assert.ok(mainMessages.some(m => m.content === 'm29'));
  assert.ok(mainMessages.some(m => m.content === 'Новый вопрос'));
  const saved = app.getDiscipline(d.id);
  assert.strictEqual(saved.chatSummary.text, 'Готовая сводка');
  assert.strictEqual(saved.chat[saved.chat.length - 1].content, 'Ответ тьютора');
});
