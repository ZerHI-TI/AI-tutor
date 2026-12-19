'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, aiResponse, makeDiscipline } = require('./harness');

function flush(rounds = 4) {
  let p = Promise.resolve();
  for (let i = 0; i < rounds; i++) p = p.then(() => new Promise(r => setImmediate(r)));
  return p;
}

async function waitFor(fn, label = 'условие') {
  for (let i = 0; i < 80; i++) {
    const v = fn();
    if (v) return v;
    await flush(2);
  }
  throw new Error('Не дождались: ' + label);
}

function stageScope(stageId, lessonId) {
  return lessonId ? { type: 'lesson', stageId, lessonId } : { type: 'stage', stageId };
}

test('chat scopes: старый disc.chat мигрирует в общий чат, чат этапа создаётся пустым', () => {
  const raw = [{
    id: 'd_mig', name: 'Миграция', settings: {}, plan: null, exam: null, journal: [],
    chat: [
      { role: 'user', content: 'Старый вопрос' },
      { role: 'assistant', content: 'Старый ответ' }
    ],
    chatSummary: { text: 'Старая сводка', upTo: 0, count: 1, tokens: 3, ts: 100, model: 'm' }
  }];
  const { app, window } = createApp(undefined, { localStorage: { disciplines: JSON.stringify(raw) } });
  const general = app.getChatScope('d_mig', { type: 'general' });
  assert.strictEqual(general.messages.length, 2);
  assert.strictEqual(general.messages[0].content, 'Старый вопрос');
  assert.ok(general.messages[0].id);
  assert.strictEqual(general.messages[0].scope, 'general');
  assert.strictEqual(general.chatSummary.text, 'Старая сводка');
  const stored = JSON.parse(window.localStorage.getItem('chat:d_mig:general'));
  assert.strictEqual(stored.messages.length, 2);
  assert.strictEqual(stored.draft, '');
  assert.strictEqual(Object.prototype.hasOwnProperty.call(stored, 'chatSummary'), true);
  const savedDisc = JSON.parse(window.localStorage.getItem('disciplines'))[0];
  assert.strictEqual(Object.prototype.hasOwnProperty.call(savedDisc, 'chat'), false, 'старое поле не дублируется в дисциплине');
  assert.strictEqual(app.getChatScope('d_mig', stageScope('item_x')).messages.length, 0);
});

test('chat scopes: сообщения и сводки разных скоупов не смешиваются', () => {
  const { app, window } = createApp();
  const d = makeDiscipline(app, 2);
  const disc = app.getDiscipline(d.id);
  const s1 = disc.plan.items[0].id;
  const l1 = disc.plan.items[0].lessons[0].id;
  app.appendChatMessage(d.id, { type: 'general' }, { role: 'user', content: 'Общее сообщение' });
  app.appendChatMessage(d.id, stageScope(s1), { role: 'user', content: 'Сообщение этапа' });
  app.appendChatMessage(d.id, stageScope(s1, l1), { role: 'user', content: 'Сообщение урока' });

  const gen = app.getChatScope(d.id, { type: 'general' });
  gen.chatSummary = { text: 'Сводка общего', upTo: 0, count: 1, tokens: 2, ts: 1, model: 'm' };
  app.saveChatScope(d.id, { type: 'general' }, gen);
  const st = app.getChatScope(d.id, stageScope(s1));
  st.chatSummary = { text: 'Сводка этапа', upTo: 0, count: 1, tokens: 2, ts: 1, model: 'm' };
  app.saveChatScope(d.id, stageScope(s1), st);

  assert.strictEqual(app.getChatScope(d.id, { type: 'general' }).messages[0].content, 'Общее сообщение');
  assert.strictEqual(app.getChatScope(d.id, stageScope(s1)).messages[0].content, 'Сообщение этапа');
  assert.strictEqual(app.getChatScope(d.id, stageScope(s1, l1)).messages[0].content, 'Сообщение урока');
  assert.notStrictEqual(app.getChatScope(d.id, stageScope(s1)).messages[0].id, gen.messages[0].id);
  assert.strictEqual(app.getChatScope(d.id, { type: 'general' }).chatSummary.text, 'Сводка общего');
  assert.strictEqual(app.getChatScope(d.id, stageScope(s1)).chatSummary.text, 'Сводка этапа');
  assert.strictEqual(app.getChatScope(d.id, stageScope(s1, l1)).chatSummary, null);
  assert.ok(window.localStorage.getItem('chat:d_test:general'));
  assert.ok(window.localStorage.getItem(`chat:d_test:stage:${s1}`));
  assert.ok(window.localStorage.getItem(`chat:d_test:lesson:${l1}`));
});

test('chat scopes: buildTutorContext этапа и урока не содержит общий чат и другие этапы', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 2);
  const disc = app.getDiscipline(d.id);
  const s1 = disc.plan.items[0];
  const s2 = disc.plan.items[1];
  s1.lessons[0].materialText = 'Секретный материал первого этапа';
  s2.lessons[0].materialText = 'Секретный материал второго этапа';
  s1.lessons[0].tasks = [{ id: 't1', question: 'Вопрос первого этапа', answer: 'A', xp: 2 }];
  app.saveDiscipline(disc);
  const fresh = app.getDiscipline(d.id);
  app.appendChatMessage(d.id, { type: 'general' }, { role: 'user', content: 'СЕКРЕТ ОБЩЕГО ЧАТА' });
  app.updateTopicMastery({ topic: fresh.plan.items[0].title, discId: d.id, score: 0, attempts: 1, timeSec: 10, difficulty: 5 });
  app.recordMistake({ topic: fresh.plan.items[0].title, discId: d.id, discName: fresh.name, kind: 'task', question: 'Ошибочный вопрос', correctAnswer: 'A', userAnswer: 'B', feedback: '' });

  const general = app.buildTutorContext(d.id, { type: 'general' });
  assert.match(general, /Цель ученика: «Выучить тестирование»/);
  assert.match(general, /Закрыто 0 из 2 этапов/);

  const stageCtx = app.buildTutorContext(d.id, stageScope(fresh.plan.items[0].id));
  assert.match(stageCtx, /Секретный материал первого этапа/);
  assert.match(stageCtx, /Вопрос первого этапа/);
  assert.match(stageCtx, /в контексте этапа «Тема 1»/);
  assert.match(stageCtx, /Мастерство по теме «Тема 1»/);
  assert.match(stageCtx, /Ошибочный вопрос/);
  assert.ok(!stageCtx.includes('СЕКРЕТ ОБЩЕГО ЧАТА'), 'общий чат не попадает в контекст этапа');
  assert.ok(!stageCtx.includes('Секретный материал второго этапа'), 'другой этап не попадает');
  assert.ok(!stageCtx.includes('Тема 2'), 'другой этап не упоминается');

  const lessonCtx = app.buildTutorContext(d.id, stageScope(fresh.plan.items[0].id, fresh.plan.items[0].lessons[0].id));
  assert.match(lessonCtx, /Секретный материал первого этапа/);
  assert.ok(!lessonCtx.includes('СЕКРЕТ ОБЩЕГО ЧАТА'));
});

test('chat scopes: UI показывает скоуп, хоткей отправляет в активный чат, черновик сохраняется', async () => {
  const { app, document, window } = createApp(aiResponse('Ответ модели'));
  const d = makeDiscipline(app, 1);
  app.navigate('discipline', d.id, 'chat');

  const generalInput = document.querySelector('#chat-input');
  generalInput.value = 'Вопрос в общем';
  document.querySelector('#chat-send').click();
  await waitFor(() => app.getChatScope(d.id, { type: 'general' }).messages.length === 2, 'ответ общего чата');
  assert.strictEqual(app.getChatScope(d.id, stageScope('item_0')).messages.length, 0);

  app.openStageChat(d.id, 'item_0');
  const view = document.getElementById('view-discipline');
  assert.ok(view.querySelector('.chat-scope-tab.active[data-chat-scope="stage"]'));
  assert.match(view.querySelector('.chat-scope-title').textContent, /Чат этапа/);
  assert.match(view.querySelector('.chat-context-note').textContent, /Тема 1/);
  const stageInput = view.querySelector('#chat-input');
  stageInput.value = 'Вопрос этапа';
  stageInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.strictEqual(app.getChatScope(d.id, stageScope('item_0')).draft, 'Вопрос этапа');
  assert.ok(app.sendActiveChat());
  await waitFor(() => app.getChatScope(d.id, stageScope('item_0')).messages.length === 2, 'ответ чата этапа');
  assert.strictEqual(app.getChatScope(d.id, { type: 'general' }).messages.length, 2, 'общий чат не изменился');
  assert.strictEqual(app.getChatScope(d.id, stageScope('item_0')).draft, '');

  const target = app.getActiveSummaryTarget();
  assert.ok(target);
  assert.match(target.label, /чат этапа/);

  const titles = app.buildCommands().map(c => c.title);
  assert.ok(titles.some(t => t.includes('Открыть общий чат дисциплины')));
  assert.ok(titles.some(t => t.includes('Открыть чат этапа')));
});

test('chat scopes: бэкап включает все скоупы, импорт разделяет их и не переносит этап в общий', async () => {
  const { app, blobs } = createApp();
  const d = makeDiscipline(app, 1);
  const sid = 'item_0';
  app.appendChatMessage(d.id, { type: 'general' }, { role: 'user', content: 'Общий вопрос' });
  app.appendChatMessage(d.id, stageScope(sid), { role: 'user', content: 'Вопрос этапа' });
  const gen = app.getChatScope(d.id, { type: 'general' });
  gen.chatSummary = { text: 'Общая сводка', upTo: 0, count: 1, tokens: 2, ts: 1, model: 'm' };
  app.saveChatScope(d.id, { type: 'general' }, gen);
  const st = app.getChatScope(d.id, stageScope(sid));
  st.chatSummary = { text: 'Сводка этапа', upTo: 0, count: 1, tokens: 2, ts: 1, model: 'm' };
  app.saveChatScope(d.id, stageScope(sid), st);

  await app.exportBackup();
  const backup = JSON.parse(await blobs[blobs.length - 1].text());
  assert.strictEqual(backup.version, 2);
  assert.ok(backup.chats[`chat:${d.id}:general`]);
  assert.ok(backup.chats[`chat:${d.id}:stage:${sid}`]);
  assert.strictEqual(backup.chats[`chat:${d.id}:general`].chatSummary.text, 'Общая сводка');
  assert.strictEqual(backup.chats[`chat:${d.id}:stage:${sid}`].chatSummary.text, 'Сводка этапа');

  const fresh = createApp();
  await fresh.app.importBackup(backup);
  assert.strictEqual(fresh.app.getChatScope(d.id, { type: 'general' }).messages[0].content, 'Общий вопрос');
  assert.strictEqual(fresh.app.getChatScope(d.id, stageScope(sid)).messages[0].content, 'Вопрос этапа');
  assert.strictEqual(fresh.app.getChatScope(d.id, { type: 'general' }).chatSummary.text, 'Общая сводка');
  assert.strictEqual(fresh.app.getChatScope(d.id, stageScope(sid)).chatSummary.text, 'Сводка этапа');

  // сообщение со scope general в stage-ключе отбрасывается и не попадает в общий чат
  const bad = JSON.parse(JSON.stringify(backup));
  bad.chats[`chat:${d.id}:stage:${sid}`] = {
    messages: [{ id: 'bad1', role: 'user', content: 'Чужой scope', ts: 2, scope: 'general' }],
    chatSummary: null, draft: '', updatedAt: 0
  };
  bad.chats[`chat:${d.id}:general`] = {
    messages: [{ id: 'g1', role: 'user', content: 'Только общий', ts: 3, scope: 'general' }],
    chatSummary: null, draft: '', updatedAt: 0
  };
  const fresh2 = createApp();
  await fresh2.app.importBackup(bad);
  assert.strictEqual(fresh2.app.getChatScope(d.id, stageScope(sid)).messages.length, 0);
  const g = fresh2.app.getChatScope(d.id, { type: 'general' });
  assert.strictEqual(g.messages.length, 1);
  assert.strictEqual(g.messages[0].content, 'Только общий');
  assert.ok(!g.messages.some(m => m.content === 'Чужой scope'));
});

test('chat scopes: старый бэкап с disc.chat восстанавливает общий чат и получает дефолтную заморозку', async () => {
  const fresh = createApp();
  const old = {
    version: 1,
    disciplines: [{
      id: 'd_old', name: 'Старая', settings: {}, plan: null, exam: null, journal: [],
      chat: [{ role: 'user', content: 'Из старого бэкапа' }]
    }]
  };
  await fresh.app.importBackup(old);
  const d = fresh.app.getDiscipline('d_old');
  assert.ok(d);
  assert.strictEqual(d.freeze.active, false);
  assert.strictEqual(fresh.app.getChatScope('d_old', { type: 'general' }).messages[0].content, 'Из старого бэкапа');
});
test('chat scopes: этап выбирается кастомным тёмным дропдауном, заблокированный пункт не выбирается', () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 2);
  app.openStageChat(d.id, 'item_0');
  const view = document.getElementById('view-discipline');
  assert.strictEqual(view.querySelector('select.chat-stage-select'), null, 'нативный select удалён');
  const trigger = view.querySelector('.stage-select-trigger');
  assert.ok(trigger);
  assert.match(trigger.textContent, /Тема 1/);
  trigger.click();

  const options = view.querySelectorAll('.stage-select-option');
  assert.strictEqual(options.length, 2);
  assert.strictEqual(options[0].getAttribute('aria-selected'), 'true');
  assert.ok(options[0].classList.contains('active'));
  assert.ok(options[1].classList.contains('locked'));
  assert.strictEqual(options[1].disabled, true);
  assert.ok(options[1].querySelector('[data-icon="lock"]'));

  const reset = view.querySelector('.chat-context-reset');
  assert.ok(reset);
  reset.click();
  const general = app.getChatUiScope(d);
  assert.strictEqual(general.type, 'general');
  assert.ok(document.querySelector('.chat-scope-tab.active[data-chat-scope="general"]'));
  assert.strictEqual(document.querySelector('.chat-context-reset'), null);
});

function makeLessonPlan(app, opts = {}) {
  const now = Date.now();
  const raw = {
    id: opts.id || 'd_lessons',
    name: 'Дисциплина уроков',
    createdAt: now,
    settings: { ...app.DEFAULT_DISC_SETTINGS },
    plan: {
      goal: 'Выучить уроки',
      deadline: '2099-01-01',
      hoursPerDay: '1',
      createdAt: now,
      summary: '',
      items: [
        {
          id: 'item_0', title: 'Этап уроков', description: 'Описание',
          dueDate: now + 86400000, unlockDate: 0, status: 'pending',
          attempts: 0, score: null, completedAt: null,
          lessons: [
            { id: 'lesson_a', title: 'Первый урок', order: 0, completedAt: opts.firstCompleted ? now : null, progress: {} },
            { id: 'lesson_b', title: 'Второй урок', order: 1, completedAt: null, progress: {} }
          ],
          check: null
        },
        {
          id: 'item_1', title: 'Другой этап', description: 'Описание',
          dueDate: now + 2 * 86400000, unlockDate: 0, status: 'pending',
          attempts: 0, score: null, completedAt: null,
          lessons: [
            { id: 'lesson_c', title: 'Третий урок', order: 0, completedAt: null, progress: {} }
          ],
          check: null
        }
      ]
    },
    exam: null,
    journal: []
  };
  app.saveDiscipline(raw);
  return raw;
}

test('чат урока: селектор показывает уроки активного этапа и переключает скоуп', async () => {
  const { app, document, window } = createApp(aiResponse('Ответ урока'));
  const d = makeLessonPlan(app, { firstCompleted: true });
  app.openLessonChat(d.id, 'item_0', 'lesson_a');
  const view = document.getElementById('view-discipline');
  const trigger = view.querySelector('.stage-select-trigger');
  assert.ok(view.querySelector('.lesson-select'), 'в режиме урока используется селектор уроков');
  assert.match(trigger.textContent, /Первый урок/);
  assert.ok(!trigger.textContent.includes('Этап уроков'), 'кнопка показывает урок, а не этап');
  assert.match(view.querySelector('.chat-scope-title').textContent, /Чат урока «Первый урок»/);

  trigger.click();
  const options = view.querySelectorAll('.stage-select-menu [data-lesson-id]');
  assert.strictEqual(options.length, 2);
  assert.strictEqual(options[0].getAttribute('aria-selected'), 'true');
  options[1].click();

  const scope = app.getChatUiScope(app.getDiscipline(d.id));
  assert.strictEqual(scope.type, 'lesson');
  assert.strictEqual(scope.stageId, 'item_0');
  assert.strictEqual(scope.lessonId, 'lesson_b');
  const freshView = document.getElementById('view-discipline');
  assert.match(freshView.querySelector('.stage-select-trigger').textContent, /Второй урок/);
  assert.match(freshView.querySelector('.chat-scope-title').textContent, /Чат урока «Второй урок»/);
  assert.match(freshView.querySelector('#chat-input').placeholder, /Второй урок/);

  const input = freshView.querySelector('#chat-input');
  input.value = 'Вопрос по второму уроку';
  freshView.querySelector('#chat-send').click();
  await waitFor(() => app.getChatScope(d.id, { type: 'lesson', stageId: 'item_0', lessonId: 'lesson_b' }).messages.length === 2, 'ответ чата урока');
  assert.strictEqual(app.getChatScope(d.id, { type: 'stage', stageId: 'item_0' }).messages.length, 0);
  assert.strictEqual(app.getChatScope(d.id, { type: 'lesson', stageId: 'item_0', lessonId: 'lesson_a' }).messages.length, 0);
  assert.ok(window.localStorage.getItem(`chat:${d.id}:lesson:lesson_b`));
});

test('чат урока: заблокированный урок помечен замком и не открывается', () => {
  const { app, document } = createApp();
  const d = makeLessonPlan(app, { firstCompleted: false });
  app.openLessonChat(d.id, 'item_0', 'lesson_a');
  const view = document.getElementById('view-discipline');
  view.querySelector('.stage-select-trigger').click();
  const options = view.querySelectorAll('.stage-select-menu [data-lesson-id]');
  assert.strictEqual(options.length, 2);
  assert.strictEqual(options[1].disabled, true);
  assert.ok(options[1].classList.contains('locked'));
  assert.ok(options[1].querySelector('[data-icon="lock"]'));
  options[1].click();
  const scope = app.getChatUiScope(app.getDiscipline(d.id));
  assert.strictEqual(scope.type, 'lesson');
  assert.strictEqual(scope.stageId, 'item_0');
  assert.strictEqual(scope.lessonId, 'lesson_a');
});

test('чат урока: переключение этапа внутри списка уроков открывает урок другого этапа', () => {
  const { app, document } = createApp();
  const d = makeLessonPlan(app, { firstCompleted: true });
  app.openLessonChat(d.id, 'item_0', 'lesson_a');
  const view = document.getElementById('view-discipline');
  view.querySelector('.stage-select-trigger').click();
  const stageRow = view.querySelector('.stage-select-stage-switch');
  assert.ok(stageRow);
  stageRow.click();
  const stageOptions = view.querySelectorAll('.stage-select-stage-list [data-stage-id]');
  assert.strictEqual(stageOptions.length, 2);
  assert.strictEqual(stageOptions[0].getAttribute('aria-selected'), 'true');
  stageOptions[1].click();
  const scope = app.getChatUiScope(app.getDiscipline(d.id));
  assert.strictEqual(scope.type, 'lesson');
  assert.strictEqual(scope.stageId, 'item_1');
  assert.strictEqual(scope.lessonId, 'lesson_c');
  assert.match(document.querySelector('#view-discipline .stage-select-trigger').textContent, /Третий урок/);
});

test('чат урока: активный урок из плана синхронизируется с селектором чата', () => {
  const { app, document } = createApp();
  const d = makeLessonPlan(app, { firstCompleted: true });
  app.openLessonChat(d.id, 'item_0', 'lesson_a');
  app.navigate('discipline', d.id, 'plan');
  const view = document.getElementById('view-discipline');
  const lessonItems = view.querySelectorAll('.stage[data-stage-id="item_0"] .lesson-item');
  assert.strictEqual(lessonItems.length, 2);
  lessonItems[1].click();
  assert.strictEqual(app.getDiscipline(d.id).plan.items[0]._activeLessonId, 'lesson_b');
  app.navigate('discipline', d.id, 'chat');
  const scope = app.getChatUiScope(app.getDiscipline(d.id));
  assert.strictEqual(scope.type, 'lesson');
  assert.strictEqual(scope.stageId, 'item_0');
  assert.strictEqual(scope.lessonId, 'lesson_b');
  assert.match(document.querySelector('#view-discipline .stage-select-trigger').textContent, /Второй урок/);
  assert.match(document.querySelector('#view-discipline .chat-scope-title').textContent, /Чат урока «Второй урок»/);
});