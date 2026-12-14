'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, aiResponse, aiError, makeDiscipline } = require('./harness');

/* ============ parseJSON ============ */
test('parseJSON: чистый JSON', () => {
  const { app } = createApp();
  assert.strictEqual(app.parseJSON('{"a":1}').a, 1);
});

test('parseJSON: JSON в markdown-ограждении', () => {
  const { app } = createApp();
  const raw = 'Вот ответ:\n```json\n{"tasks":[{"q":"x"}]}\n```\nНадеюсь, помог!';
  assert.strictEqual(app.parseJSON(raw).tasks.length, 1);
});

test('parseJSON: текст перед JSON', () => {
  const { app } = createApp();
  assert.strictEqual(app.parseJSON('Конечно! {"ok":true}').ok, true);
});

test('parseJSON: массив на верхнем уровне', () => {
  const { app } = createApp();
  assert.strictEqual(app.parseJSON('[1,2,3]').length, 3);
});

/* ============ escapeHtml / md ============ */
test('escapeHtml экранирует опасные символы', () => {
  const { app } = createApp();
  assert.strictEqual(app.escapeHtml('<b>"x"</b>&'), '&lt;b&gt;&quot;x&quot;&lt;/b&gt;&amp;');
});

test('md: заголовки, жирный, списки, код', () => {
  const { app } = createApp();
  const out = app.md('## Заголовок\n\n**жирный** и `код`\n\n- пункт 1\n- пункт 2\n\n1. первый\n2. второй\n\n```js\nconst a = 1;\n```');
  assert.match(out, /<h2>Заголовок<\/h2>/);
  assert.match(out, /<strong>жирный<\/strong>/);
  assert.match(out, /<code>код<\/code>/);
  assert.match(out, /<ul><li>пункт 1<\/li><li>пункт 2<\/li><\/ul>/);
  assert.match(out, /<ol><li>первый<\/li><li>второй<\/li><\/ol>/);
  assert.match(out, /<pre><code>const a = 1;<\/code><\/pre>/);
});

test('md: XSS из ответа модели экранируется', () => {
  const { app } = createApp();
  const out = app.md('<script>alert(1)</script>');
  assert.ok(!out.includes('<script>'));
  assert.match(out, /&lt;script&gt;/);
});

/* ============ Стрик и активность ============ */
function dayKey(offset) {
  const d = new Date();
  d.setDate(d.getDate() - offset);
  return d.toISOString().slice(0, 10);
}

test('calcStreak: нет активности — 0', () => {
  const { app } = createApp();
  assert.strictEqual(app.calcStreak(), 0);
});

test('calcStreak: только сегодня — 1', () => {
  const { app } = createApp();
  app.store.activity = { [dayKey(0)]: 3 };
  assert.strictEqual(app.calcStreak(), 1);
});

test('calcStreak: сегодня + 2 дня подряд — 3', () => {
  const { app } = createApp();
  app.store.activity = { [dayKey(0)]: 1, [dayKey(1)]: 2, [dayKey(2)]: 1 };
  assert.strictEqual(app.calcStreak(), 3);
});

test('calcStreak: сегодня пусто, но вчера+позавчера есть — серия жива (2)', () => {
  const { app } = createApp();
  app.store.activity = { [dayKey(1)]: 1, [dayKey(2)]: 1 };
  assert.strictEqual(app.calcStreak(), 2);
});

test('calcStreak: разрыв обнуляет серию', () => {
  const { app } = createApp();
  app.store.activity = { [dayKey(0)]: 1, [dayKey(3)]: 5, [dayKey(4)]: 2 };
  assert.strictEqual(app.calcStreak(), 1);
});

test('recordActivity увеличивает счётчик дня', () => {
  const { app } = createApp();
  app.recordActivity();
  app.recordActivity();
  assert.strictEqual(app.store.activity[app.todayKey()], 2);
});

/* ============ Хранилище дисциплин ============ */
test('saveDiscipline / getDiscipline: создание и обновление', () => {
  const { app } = createApp();
  const d = { id: 'd1', name: 'Математика', settings: {}, journal: [], chat: [] };
  app.saveDiscipline(d);
  assert.strictEqual(app.getDiscipline('d1').name, 'Математика');
  d.name = 'Алгебра';
  app.saveDiscipline(d);
  assert.strictEqual(app.store.disciplines.length, 1);
  assert.strictEqual(app.getDiscipline('d1').name, 'Алгебра');
});

test('addJournal: новые записи сверху, лимит 200', () => {
  const { app } = createApp();
  const d = { id: 'd1', name: 'X', journal: [], chat: [] };
  app.saveDiscipline(d);
  app.addJournal(d, 'первая', 'pass');
  app.addJournal(d, 'вторая', 'fail');
  assert.strictEqual(d.journal.length, 2);
  assert.strictEqual(d.journal[0].text, 'вторая');
  for (let i = 0; i < 250; i++) app.addJournal(d, 'запись ' + i, 'pass');
  assert.strictEqual(d.journal.length, 200);
});

/* ============ callAI ============ */
test('callAI: успешный ответ, заголовок авторизации и модель', async () => {
  const { app, calls } = createApp(aiResponse('привет'));
  localStorageShim(app);
  const out = await app.callAI([{ role: 'user', content: 'hi' }]);
  assert.strictEqual(out, 'привет');
  const [url, opts] = calls[0];
  assert.match(url, /\/chat\/completions$/);
  assert.strictEqual(JSON.parse(opts.body).model, app.settings.model);
});

test('callAI: ошибка HTTP пробрасывается с кодом', async () => {
  const { app } = createApp(aiError(401, 'invalid key'));
  await assert.rejects(() => app.callAI([{ role: 'user', content: 'hi' }]), /401/);
});

test('callAI: сетевая ошибка → понятное сообщение', async () => {
  const { app } = createApp(async () => { throw new Error('ECONNREFUSED'); });
  await assert.rejects(() => app.callAI([{ role: 'user', content: 'hi' }]), /Сетевая ошибка/);
});

test('callAI: успешный вызов засчитывается в активность', async () => {
  const { app } = createApp(aiResponse('ok'));
  await app.callAI([{ role: 'user', content: 'hi' }]);
  assert.strictEqual(app.store.activity[app.todayKey()], 1);
});

function localStorageShim() { /* настройки по умолчанию уже работают */ }

/* ============ Шаги урока и блокировки ============ */
test('lessonSteps: при всех обязательных шагах порядок material→tasks→cards→test', () => {
  const { app } = createApp();
  const d = { settings: { ...app.DEFAULT_DISC_SETTINGS } };
  assert.deepStrictEqual(
    JSON.parse(JSON.stringify(app.lessonSteps(d).map(s => s.id))),
    ['material', 'tasks', 'cards', 'test']
  );
});

test('lessonSteps: отключённые шаги исключаются', () => {
  const { app } = createApp();
  const d = { settings: { ...app.DEFAULT_DISC_SETTINGS, requireCards: false, requireMaterial: false } };
  assert.deepStrictEqual(
    JSON.parse(JSON.stringify(app.lessonSteps(d).map(s => s.id))),
    ['tasks', 'test']
  );
});

test('stepUnlocked: материал и задания открываются по порядку, тест — всегда', () => {
  const { app } = createApp();
  const d = { settings: { ...app.DEFAULT_DISC_SETTINGS } };
  const item = { lesson: { material: false, tasks: false, cards: false } };
  assert.strictEqual(app.stepUnlocked(d, item, 'material'), true);
  assert.strictEqual(app.stepUnlocked(d, item, 'tasks'), false);
  assert.strictEqual(app.stepUnlocked(d, item, 'test'), true); // тест доступен всегда
  item.lesson.material = true;
  assert.strictEqual(app.stepUnlocked(d, item, 'tasks'), true);
  assert.strictEqual(app.stepUnlocked(d, item, 'cards'), false);
  item.lesson.tasks = true;
  item.lesson.cards = true;
  assert.strictEqual(app.stepUnlocked(d, item, 'test'), true);
});

test('stepUnlocked: необязательные шаги не блокируют', () => {
  const { app } = createApp();
  const d = { settings: { ...app.DEFAULT_DISC_SETTINGS, requireMaterial: false, requireCards: false } };
  const item = { lesson: { material: false, tasks: false, cards: false } };
  assert.strictEqual(app.stepUnlocked(d, item, 'tasks'), true);
  assert.strictEqual(app.stepUnlocked(d, item, 'test'), true); // тест не требует задания
  item.lesson.tasks = true;
  assert.strictEqual(app.stepUnlocked(d, item, 'test'), true);
});

/* ============ Блокировка будущих этапов по срокам ============ */
test('isStageLocked: следующий этап открывается на следующий день после дедлайна предыдущего', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 3);
  const now = Date.now();
  const [first, second, third] = d.plan.items;

  assert.strictEqual(app.isStageLocked(d, first, now), false);
  assert.strictEqual(app.stageUnlockDate(d, first), 0);

  const expectedSecond = new Date(first.dueDate).setHours(0, 0, 0, 0) + 86400000;
  assert.strictEqual(app.stageUnlockDate(d, second), expectedSecond);
  assert.ok(expectedSecond < second.dueDate, 'у этапа остаётся время на выполнение до своего дедлайна');
  assert.strictEqual(app.isStageLocked(d, second, expectedSecond - 1), true);
  assert.strictEqual(app.isStageLocked(d, second, expectedSecond), false);
  assert.strictEqual(app.isStageLocked(d, third, expectedSecond), true);

  // в заблокированном этапе закрыты все шаги, включая проверку
  assert.strictEqual(app.stepUnlocked(d, second, 'material'), false);
  assert.strictEqual(app.stepUnlocked(d, second, 'tasks'), false);
  assert.strictEqual(app.stepUnlocked(d, second, 'test'), false);
  second.lesson.material = true;
  second.lesson.tasks = true;
  second.lesson.cards = true;
  assert.strictEqual(app.stepUnlocked(d, second, 'test'), false);

  second.status = 'done';
  assert.strictEqual(app.isStageLocked(d, second, now), false);
});

test('isStageLocked: сохранённый unlockDate имеет приоритет, блокировку можно отключить в настройках', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 2);
  const item = d.plan.items[1];
  item.unlockDate = Date.now() + 10 * 86400000;
  assert.strictEqual(app.isStageLocked(d, item), true);

  d.settings.lockStages = false;
  assert.strictEqual(app.isStageLocked(d, item), false);
  assert.strictEqual(app.stepUnlocked(d, item, 'test'), true);
});

test('openLessonStep: заблокированный этап не открывает шаги и не дёргает ИИ', async () => {
  const { app, document, calls } = createApp();
  const d = makeDiscipline(app, 2);
  const stage = stageEl(document);
  await app.openLessonStep(d, d.plan.items[1], 'test', stage);
  assert.strictEqual(stage.querySelector('.lesson-workspace').innerHTML, '');
  assert.strictEqual(calls.length, 0);
});

test('renderStage: заблокированный этап показывает дату открытия вместо кнопок шагов', () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 2);
  const lockedEl = app.renderStage(d, d.plan.items[1], 1, Date.now());
  assert.ok(lockedEl.classList.contains('locked'));
  assert.match(lockedEl.querySelector('.stage-lock').textContent, /Этап откроется/);
  assert.strictEqual(lockedEl.querySelectorAll('.lesson-step').length, 0);

  const openEl = app.renderStage(d, d.plan.items[0], 0, Date.now());
  assert.ok(!openEl.classList.contains('locked'));
  assert.ok(openEl.querySelectorAll('.lesson-step').length > 0);
});

/* ============ renderQuiz ============ */
test('renderQuiz: подсветка ответов и подсчёт результата', () => {
  const { app, document } = createApp();
  const container = document.createElement('div');
  let result = null;
  app.renderQuiz(container, [
    { q: '2+2?', options: ['3', '4'], correct: 1, explanation: 'арифметика' },
    { q: 'Столица Франции?', options: ['Париж', 'Лион'], correct: 0, explanation: '' }
  ], (correct, total) => { result = { correct, total }; });

  const boxes = container.querySelectorAll('.quiz-q');
  assert.strictEqual(boxes.length, 2);

  // первый вопрос — отвечаем правильно (вариант index 1)
  boxes[0].querySelectorAll('.quiz-opt')[1].click();
  assert.ok(boxes[0].querySelectorAll('.quiz-opt')[1].classList.contains('correct'));
  assert.strictEqual(result, null); // тест ещё не завершён

  // второй — неправильно (правильный index 0, жмём 1)
  boxes[1].querySelectorAll('.quiz-opt')[1].click();
  assert.ok(boxes[1].querySelectorAll('.quiz-opt')[1].classList.contains('wrong'));
  assert.ok(boxes[1].querySelectorAll('.quiz-opt')[0].classList.contains('correct'));

  assert.deepStrictEqual(result, { correct: 1, total: 2 });
  assert.match(container.querySelector('.quiz-result').textContent, /1 \/ 2/);
  // после ответа все кнопки заблокированы
  assert.ok([...container.querySelectorAll('.quiz-opt')].every(b => b.disabled));
});

/* ============ renderFlashcards / renderTasks ============ */
test('renderFlashcards: карточки переворачиваются по клику', () => {
  const { app, document } = createApp();
  const c = document.createElement('div');
  app.renderFlashcards(c, [{ front: 'Вопрос', back: 'Ответ' }]);
  const card = c.querySelector('.flashcard');
  assert.strictEqual(card.querySelector('.flash-front').textContent, 'Вопрос');
  card.click();
  assert.ok(card.classList.contains('flipped'));
  card.click();
  assert.ok(!card.classList.contains('flipped'));
});

test('renderTasks: эталонное решение не показывается', () => {
  const { app, document } = createApp();
  const c = document.createElement('div');
  app.renderTasks(c, [{ question: 'Реши', answer: '42' }]);
  assert.strictEqual(c.querySelector('.task-q').textContent, 'Реши');
  assert.ok(!c.querySelector('details'));
  assert.ok(!c.querySelector('.task-input')); // без ctx — режим только чтения
});

test('renderTasks: принятый ответ помечается и сохраняется', async () => {
  const { app, document } = createApp(aiResponse({ accepted: true, feedback: 'Всё верно.' }));
  const c = document.createElement('div');
  const t = { question: 'Реши', answer: '42' };
  let changed = 0;
  app.renderTasks(c, [t], 0, { onChange: () => changed++ });
  c.querySelector('.task-input').value = 'ответ: 42';
  c.querySelector('.task-submit').click();
  await new Promise(r => setImmediate(r));
  assert.strictEqual(t.accepted, true);
  assert.strictEqual(t.userAnswer, 'ответ: 42');
  assert.strictEqual(changed, 1);
  assert.ok(c.querySelector('.task-status').textContent.includes('принято'));
  assert.ok(c.querySelector('.task-feedback .ok-note'));
});

test('renderTasks: отклонённый ответ показывает обратную связь, попытки не ограничены', async () => {
  const { app, document } = createApp(aiResponse({ accepted: false, feedback: 'Неверно: 6*7=42, а не 41.' }));
  const c = document.createElement('div');
  const t = { question: 'Сколько будет 6*7?', answer: '42' };
  app.renderTasks(c, [t], 0, { onChange: () => {} });
  c.querySelector('.task-input').value = '41';
  c.querySelector('.task-submit').click();
  await new Promise(r => setImmediate(r));
  assert.strictEqual(t.accepted, false);
  assert.ok(c.querySelector('.task-fb-bad').textContent.includes('Неверно'));
  const btn = c.querySelector('.task-submit');
  assert.strictEqual(btn.disabled, false); // можно отправить снова
});

test('renderTasks: ранее сохранённые ответ и вердикт восстанавливаются', () => {
  const { app, document } = createApp();
  const c = document.createElement('div');
  app.renderTasks(c, [{ question: 'Реши', answer: '42', userAnswer: '42', accepted: true, feedback: 'Ок' }], 0, { onChange: () => {} });
  assert.strictEqual(c.querySelector('.task-input').value, '42');
  assert.ok(c.querySelector('.task-status').textContent.includes('принято'));
});

/* ============ Генерация плана (интеграция с моком ИИ) ============ */
test('generatePlan: план создаётся, сохраняется и пишется в журнал', async () => {
  const planJson = {
    summary: 'Стратегия обучения',
    items: [
      { title: 'Основы', description: 'база', days_from_start: 2 },
      { title: 'Практика', description: 'задачи', days_from_start: 5 },
      { title: 'Проект', description: 'итог', days_from_start: 7 }
    ]
  };
  const { app, document } = createApp(aiResponse(planJson));
  const d = {
    id: 'd1', name: 'Haskell', createdAt: Date.now(),
    settings: { ...app.DEFAULT_DISC_SETTINGS },
    plan: null, exam: null, chat: [], journal: []
  };
  app.saveDiscipline(d);

  const form = document.createElement('div');
  form.innerHTML = `
    <input id="plan-goal" value="Выучить Haskell">
    <input id="plan-deadline" value="2099-01-01">
    <select id="plan-hours"><option value="1" selected>1</option></select>`;
  document.body.appendChild(form);

  await app.generatePlan(app.getDiscipline('d1'), form);

  const saved = app.getDiscipline('d1');
  assert.strictEqual(saved.plan.goal, 'Выучить Haskell');
  assert.strictEqual(saved.plan.items.length, 3);
  assert.strictEqual(saved.plan.summary, 'Стратегия обучения');
  // сроки этапов возрастают
  const dues = saved.plan.items.map(i => i.dueDate);
  assert.ok(dues[0] < dues[1] && dues[1] < dues[2]);
  // первый этап открыт сразу, следующие — на следующий день после дедлайна предыдущего
  assert.strictEqual(saved.plan.items[0].unlockDate, 0);
  assert.strictEqual(saved.plan.items[1].unlockDate, new Date(dues[0]).setHours(0, 0, 0, 0) + 86400000);
  assert.strictEqual(saved.plan.items[2].unlockDate, new Date(dues[1]).setHours(0, 0, 0, 0) + 86400000);
  assert.strictEqual(app.isStageLocked(saved, saved.plan.items[0]), false);
  assert.strictEqual(app.isStageLocked(saved, saved.plan.items[1]), true);
  // все этапы в исходном состоянии
  assert.ok(saved.plan.items.every(i => i.status === 'pending' && !i.lesson.material));
  // журнал пополнен
  assert.match(saved.journal[0].text, /Создан план/);
});

test('generatePlan: без цели план не создаётся и API не дёргается', async () => {
  const { app, document, calls } = createApp(aiResponse({ items: [] }));
  const d = { id: 'd1', name: 'X', settings: {}, plan: null, journal: [], chat: [] };
  app.saveDiscipline(d);
  const form = document.createElement('div');
  form.innerHTML = `
    <input id="plan-goal" value="">
    <input id="plan-deadline" value="2099-01-01">
    <select id="plan-hours"><option value="1" selected>1</option></select>`;
  document.body.appendChild(form);
  await app.generatePlan(app.getDiscipline('d1'), form);
  assert.strictEqual(app.getDiscipline('d1').plan, null);
  assert.strictEqual(calls.length, 0);
});

/* ============ Экспорт в Markdown ============ */
test('exportDiscipline: собирает план, материалы и журнал', async () => {
  const { app, blobs } = createApp();
  const d = makeDiscipline(app, 2);
  const fresh = app.getDiscipline(d.id);
  fresh.plan.items[0].status = 'done';
  fresh.plan.items[0].score = '3/3';
  fresh.plan.items[0].completedAt = Date.now();
  fresh.plan.items[0].materialText = 'Конспект по теме первой';
  fresh.journal = [{ date: '01.01.2026', text: 'тестовая запись', type: 'pass' }];
  app.saveDiscipline(fresh);

  app.exportDiscipline(fresh);

  assert.strictEqual(blobs.length, 1);
  const text = await blobs[0].text();
  assert.match(text, /# Тестовая дисциплина/);
  assert.match(text, /\*\*Цель:\*\* Выучить тестирование/);
  assert.match(text, /## 1\. Тема 1 \(закрыто\)/);
  assert.match(text, /Конспект по теме первой/);
  assert.match(text, /Результат проверки: 3\/3/);
  assert.match(text, /тестовая запись/);
  // HTML-теги из журнала вычищены
  assert.ok(!text.includes('<strong>'));
});

/* ============ Дашборд ============ */
test('renderDashboard: показывает просроченные этапы', () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 2);
  const fresh = app.getDiscipline(d.id);
  fresh.plan.items[0].dueDate = Date.now() - 5 * 86400000; // просрочен
  app.saveDiscipline(fresh);
  app.renderDashboard();
  const html = document.getElementById('view-dashboard').innerHTML;
  assert.match(html, /Требуют внимания/);
  assert.match(html, /просрочено/);
  assert.match(html, /Тема 1/);
});

/* ============ Кнопка «+»: создание дисциплины через модальное окно ============ */
test('кнопка «+» открывает модалку и создаёт дисциплину (без prompt())', () => {
  const { app, document } = createApp();
  document.getElementById('add-discipline').click();

  const overlay = document.querySelector('.modal-overlay');
  assert.ok(overlay, 'модальное окно должно появиться');

  // пустое имя не принимается
  overlay.querySelector('.modal-ok').click();
  assert.strictEqual(app.store.disciplines.length, 0);
  assert.ok(document.querySelector('.modal-overlay'), 'модалка остаётся открытой');

  // вводим имя и подтверждаем
  overlay.querySelector('input').value = 'Математика';
  overlay.querySelector('.modal-ok').click();
  assert.strictEqual(app.store.disciplines.length, 1);
  assert.strictEqual(app.store.disciplines[0].name, 'Математика');
  assert.ok(!document.querySelector('.modal-overlay'), 'модалка закрылась');
  // открылась вкладка плана новой дисциплины
  assert.ok(document.getElementById('plan-goal'));
});

test('модалка: отмена и Escape закрывают без создания', () => {
  const { app, document } = createApp();
  document.getElementById('add-discipline').click();
  document.querySelector('.modal-cancel').click();
  assert.strictEqual(app.store.disciplines.length, 0);
  assert.ok(!document.querySelector('.modal-overlay'));

  document.getElementById('add-discipline').click();
  const input = document.querySelector('.modal-overlay input');
  input.dispatchEvent(new document.defaultView.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.ok(!document.querySelector('.modal-overlay'));
});

/* ============ Потоковая генерация (streaming) ============ */
function sseResponse(chunks) {
  const enc = new TextEncoder();
  const parts = chunks.map(c =>
    enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`)
  );
  parts.push(enc.encode('data: [DONE]\n\n'));
  let i = 0;
  return async () => ({
    ok: true,
    body: { getReader: () => ({ read: async () => i < parts.length ? { done: false, value: parts[i++] } : { done: true } }) },
    text: async () => ''
  });
}

test('callAI streaming: собирает чанки и вызывает onChunk с накопленным текстом', async () => {
  const { app } = createApp(sseResponse(['Привет', ', ', 'мир', '!']));
  const seen = [];
  const out = await app.callAI([{ role: 'user', content: 'hi' }], { onChunk: c => seen.push(c) });
  assert.strictEqual(out, 'Привет, мир!');
  assert.deepStrictEqual(seen, ['Привет', 'Привет, ', 'Привет, мир', 'Привет, мир!']);
});

test('callAI streaming: в запросе уходит stream:true', async () => {
  const { app, calls } = createApp(sseResponse(['ok']));
  await app.callAI([{ role: 'user', content: 'hi' }], { onChunk: () => {} });
  assert.strictEqual(JSON.parse(calls[0][1].body).stream, true);
});

test('callAI: провайдер без поддержки stream → автоматический откат на обычный запрос', async () => {
  let callNum = 0;
  const { app } = createApp(async (url, opts) => {
    callNum++;
    if (JSON.parse(opts.body).stream) return { ok: false, status: 400, text: async () => 'stream not supported' };
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'обычный ответ' } }] }), text: async () => '' };
  });
  const out = await app.callAI([{ role: 'user', content: 'hi' }], { onChunk: () => {} });
  assert.strictEqual(out, 'обычный ответ');
  assert.strictEqual(callNum, 2);
});

test('callAI streaming: пустой поток → ошибка', async () => {
  const { app } = createApp(sseResponse([]));
  await assert.rejects(() => app.callAI([{ role: 'user', content: 'hi' }], { onChunk: () => {} }), /Пустой ответ/);
});

test('лоадер: при видимом лоадере прогресс обновляется автоматически', async () => {
  const { app, document } = createApp(sseResponse(['раз', 'два', 'три']));
  app.showLoader('Тестовая генерация');
  await app.callAI([{ role: 'user', content: 'hi' }]);
  assert.match(document.getElementById('loader-detail').textContent, /Получено 9 символов/);
  const preview = document.getElementById('loader-preview');
  assert.ok(!preview.classList.contains('hidden'));
  assert.strictEqual(preview.textContent, 'раздватри');
  app.hideLoader();
  assert.ok(document.getElementById('loader').classList.contains('hidden'));
});

test('лоадер: showLoader сбрасывает превью прошлой генерации', () => {
  const { app, document } = createApp();
  app.showLoader('Первый');
  app.loaderChunk('старый текст');
  app.hideLoader();
  app.showLoader('Второй');
  assert.strictEqual(document.getElementById('loader-preview').textContent, '');
  assert.ok(document.getElementById('loader-preview').classList.contains('hidden'));
  assert.strictEqual(document.getElementById('loader-detail').textContent, 'Отправка запроса...');
  app.hideLoader();
});

/* ============ Markdown-таблицы ============ */
test('md: таблица с заголовком и строками', () => {
  const { app } = createApp();
  const out = app.md('## Типы\n\n| Тип | Описание | Примеры |\n|-----|----------|---------|\n| `Int` | Целые числа | 42, -7 |\n| `Bool` | Логическое | True, False |\n\nТекст после.');
  assert.match(out, /<table>/);
  assert.match(out, /<thead><tr><th>Тип<\/th><th>Описание<\/th><th>Примеры<\/th><\/tr><\/thead>/);
  assert.match(out, /<td><code>Int<\/code><\/td><td>Целые числа<\/td><td>42, -7<\/td>/);
  assert.strictEqual((out.match(/<tr>/g) || []).length, 3); // заголовок + 2 строки
  assert.ok(!out.includes('|-----'), 'разделитель не должен попадать в вывод');
  assert.match(out, /<p>Текст после\.<\/p>/);
  // таблица не обёрнута в <p>
  assert.ok(!/<p><table>/.test(out));
});

test('md: таблица без строки-разделителя рендерится как tbody', () => {
  const { app } = createApp();
  const out = app.md('| a | b |\n| 1 | 2 |');
  assert.match(out, /<tbody><tr><td>a<\/td><td>b<\/td><\/tr><tr><td>1<\/td><td>2<\/td><\/tr><\/tbody>/);
  assert.ok(!out.includes('<th>'));
});

test('md: обычный текст с символом | не превращается в таблицу', () => {
  const { app } = createApp();
  const out = app.md('выражение a | b в логике');
  assert.ok(!out.includes('<table>'));
});

/* ============ Устойчивость parseJSON / genJSON ============ */
test('parseJSON: ограждение с другим языком (```haskell)', () => {
  const { app } = createApp();
  const raw = '```haskell\n{"tasks":[{"question":"q","answer":"a"}]}\n```';
  assert.strictEqual(app.parseJSON(raw).tasks.length, 1);
});

test('parseJSON: незакрытое ограждение (обрыв потока)', () => {
  const { app } = createApp();
  const raw = '```json\n{"ok":true}';
  assert.strictEqual(app.parseJSON(raw).ok, true);
});

test('parseJSON: мусорный хвост после JSON обрезается', () => {
  const { app } = createApp();
  assert.strictEqual(app.parseJSON('{"a":1} Надеюсь, это поможет! }').a, 1);
});

test('parseJSON: полный мусор → понятная ошибка', () => {
  const { app } = createApp();
  assert.throws(() => app.parseJSON('haskell\nsome code without json'), /не в формате JSON/);
});

test('genJSON: первая попытка мусорная → автоматический повтор', async () => {
  let n = 0;
  const { app } = createApp(async () => {
    n++;
    const content = n === 1 ? 'haskell\nnot json at all' : '{"tasks":[1,2]}';
    return { ok: true, json: async () => ({ choices: [{ message: { content } }] }), text: async () => '' };
  });
  const out = await app.genJSON('sys', 'user');
  assert.strictEqual(out.tasks.length, 2);
  assert.strictEqual(n, 2);
});

test('genJSON: обе попытки мусорные → ошибка', async () => {
  const { app } = createApp(async () => ({
    ok: true, json: async () => ({ choices: [{ message: { content: 'no json here' } }] }), text: async () => ''
  }));
  await assert.rejects(() => app.genJSON('sys', 'user'), /не в формате JSON/);
});

/* ============ Пошаговая генерация заданий (по 2) ============ */
test('задания генерируются порциями по 2 с продолжением нумерации', async () => {
  let callNum = 0;
  const prompts = [];
  const { app, document } = createApp(async (url, opts) => {
    callNum++;
    const body = JSON.parse(opts.body);
    prompts.push(body.messages[1].content);
    // каждая порция — 2 задания
    const tasks = [
      { question: `Вопрос ${callNum}А`, answer: 'решение' },
      { question: `Вопрос ${callNum}Б`, answer: 'решение' }
    ];
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ tasks }) } }] }), text: async () => '' };
  });

  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  fresh.settings.taskCount = 5;
  app.saveDiscipline(fresh);
  const item = fresh.plan.items[0];

  const stage = document.createElement('div');
  stage.innerHTML = '<div class="lesson-workspace"></div>';
  document.body.appendChild(stage);

  await app.openLessonStep(fresh, item, 'tasks', stage);

  const cards = stage.querySelectorAll('.task-card');
  assert.strictEqual(cards.length, 5); // 2+2+1: последняя порция обрезана до нужного количества
  assert.strictEqual(callNum, 3); // ceil(5/2) = 3 запроса
  // нумерация сквозная
  assert.match(cards[0].querySelector('.task-num').textContent, /Задание 1/);
  assert.match(cards[2].querySelector('.task-num').textContent, /Задание 3/);
  // в промпте следующей порции — защита от повторов
  assert.match(prompts[1], /Не повторяй уже созданные/);
  // кнопка подтверждения появилась
  assert.ok(stage.querySelector('.tasks-done-row button'));
});

test('задания: сбой порции → кнопка «Продолжить генерацию» догенерирует остаток', async () => {
  let callNum = 0;
  const { app, document } = createApp(async () => {
    callNum++;
    if (callNum === 2 || callNum === 3) { // порция 2 падает дважды (обе попытки genJSON)
      return { ok: true, json: async () => ({ choices: [{ message: { content: 'сломанный ответ' } }] }), text: async () => '' };
    }
    const tasks = [{ question: 'Q' + callNum, answer: 'A' }, { question: 'Q' + callNum + 'b', answer: 'A' }];
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ tasks }) } }] }), text: async () => '' };
  });

  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  fresh.settings.taskCount = 4;
  app.saveDiscipline(fresh);
  const item = fresh.plan.items[0];

  const stage = document.createElement('div');
  stage.innerHTML = '<div class="lesson-workspace"></div>';
  document.body.appendChild(stage);

  await app.openLessonStep(fresh, item, 'tasks', stage);

  // первая порция есть, вторая упала
  assert.strictEqual(stage.querySelectorAll('.task-card').length, 2);
  const cont = [...stage.querySelectorAll('button')].find(b => b.textContent.includes('Продолжить'));
  assert.ok(cont, 'должна быть кнопка продолжения');

  await cont.click();
  // дожидаемся асинхронной догенерации
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  assert.strictEqual(stage.querySelectorAll('.task-card').length, 4);
});

/* ============ Логи ============ */
test('логи: невалидный JSON от модели пишется в лог с фрагментом ответа', async () => {
  const { app } = createApp(async () => ({
    ok: true, json: async () => ({ choices: [{ message: { content: 'haskell garbage response' } }] }), text: async () => ''
  }));
  await assert.rejects(() => app.genJSON('sys', 'user'));
  const logs = app.getLogs();
  assert.strictEqual(logs.length, 2); // обе попытки залогированы
  assert.strictEqual(logs[0].kind, 'json_parse_fail');
  assert.match(logs[0].detail, /haskell garbage response/);
  assert.match(logs[1].detail, /попытка 1\/2/);
});

test('логи: HTTP-ошибка API пишется в лог', async () => {
  const { app } = createApp(aiError(429, 'rate limit exceeded'));
  await assert.rejects(() => app.callAI([{ role: 'user', content: 'hi' }]));
  const logs = app.getLogs();
  assert.strictEqual(logs[0].kind, 'api_http_error');
  assert.match(logs[0].detail, /429/);
  assert.match(logs[0].detail, /rate limit/);
});

test('логи: дубли заданий отбрасываются и пишутся в лог', async () => {
  let callNum = 0;
  const { app, document } = createApp(async () => {
    callNum++;
    // вторая порция — полный дубль первой
    const q = callNum === 1 ? ['Одинаковый вопрос', 'Второй вопрос'] : ['одинаковый  вопрос!', 'Новый вопрос'];
    const tasks = q.map(x => ({ question: x, answer: 'A' }));
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ tasks }) } }] }), text: async () => '' };
  });

  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  fresh.settings.taskCount = 3;
  app.saveDiscipline(fresh);
  const item = fresh.plan.items[0];
  const stage = document.createElement('div');
  stage.innerHTML = '<div class="lesson-workspace"></div>';
  document.body.appendChild(stage);

  await app.openLessonStep(fresh, item, 'tasks', stage);

  // дубль отброшен: 2 из первой порции + 1 уникальный из второй = 3
  const cards = stage.querySelectorAll('.task-card');
  assert.strictEqual(cards.length, 3);
  const logs = app.getLogs();
  const dup = logs.find(l => l.kind === 'duplicate_tasks');
  assert.ok(dup, 'дубль должен быть залогирован');
  assert.match(dup.detail, /отброшено дублей: 1/);
  assert.match(dup.detail, /Одинаковый вопрос|одинаковый/i);
});

test('логи: лимит 300 записей', () => {
  const { app } = createApp();
  for (let i = 0; i < 320; i++) app.appLog('test_kind', 'запись ' + i);
  assert.strictEqual(app.getLogs().length, 300);
  assert.match(app.getLogs()[0].detail, /запись 319/); // новые сверху
});

/* ============ Персистентность заданий и карточек ============ */
function tasksMock(counter) {
  return async () => {
    counter.n++;
    const tasks = [
      { question: `Вопрос ${counter.n}А`, answer: 'решение' },
      { question: `Вопрос ${counter.n}Б`, answer: 'решение' }
    ];
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ tasks }) } }] }), text: async () => '' };
  };
}

function stageEl(document) {
  const stage = document.createElement('div');
  stage.innerHTML = '<div class="lesson-workspace"></div>';
  document.body.appendChild(stage);
  return stage;
}

test('задания: повторное открытие шага показывает сохранённые, без новых запросов', async () => {
  const counter = { n: 0 };
  const { app, document } = createApp(tasksMock(counter));
  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  fresh.settings.taskCount = 4;
  app.saveDiscipline(fresh);
  const item = fresh.plan.items[0];

  await app.openLessonStep(fresh, item, 'tasks', stageEl(document));
  assert.strictEqual(counter.n, 2); // 2 порции

  // «ушли со страницы» и вернулись — берём свежую копию из хранилища
  const reopened = app.getDiscipline(d.id);
  const stage2 = stageEl(document);
  await app.openLessonStep(reopened, reopened.plan.items[0], 'tasks', stage2);

  assert.strictEqual(counter.n, 2, 'новых запросов к API быть не должно');
  assert.strictEqual(stage2.querySelectorAll('.task-card').length, 4);
  assert.ok(stage2.querySelector('.tasks-done-row button'), 'кнопка подтверждения на месте');
  // кнопка «Сгенерировать заново» тоже есть
  assert.ok([...stage2.querySelectorAll('button')].some(b => b.textContent.includes('заново')));
});

test('задания: прерванная генерация продолжается с сохранённого места, без дублей', async () => {
  let call = 0;
  const { app, document } = createApp(async () => {
    call++;
    if (call >= 2 && call <= 3) { // вторая порция падает (обе попытки genJSON)
      return { ok: true, json: async () => ({ choices: [{ message: { content: 'garbage' } }] }), text: async () => '' };
    }
    const tasks = [{ question: 'Q' + call + 'а', answer: 'A' }, { question: 'Q' + call + 'б', answer: 'A' }];
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ tasks }) } }] }), text: async () => '' };
  });

  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  fresh.settings.taskCount = 4;
  app.saveDiscipline(fresh);

  await app.openLessonStep(fresh, fresh.plan.items[0], 'tasks', stageEl(document));
  // первая порция сохранилась, вторая упала
  assert.strictEqual(app.getDiscipline(d.id).plan.items[0].tasksData.length, 2);

  // пользователь ушёл и вернулся позже — API уже «починился»
  const reopened = app.getDiscipline(d.id);
  const stage2 = stageEl(document);
  await app.openLessonStep(reopened, reopened.plan.items[0], 'tasks', stage2);

  const cards = stage2.querySelectorAll('.task-card');
  assert.strictEqual(cards.length, 4); // 2 старых + 2 новых
  assert.match(cards[0].querySelector('.task-q').textContent, /Q1а/); // старые на месте
  assert.match(cards[3].querySelector('.task-q').textContent, /Q4/); // новые продолжают
});

test('флешкарты: генерация НЕ засчитывает шаг — нужно перевернуть каждую', async () => {
  const { app, document } = createApp(async () => {
    const cards = [{ front: 'Т1', back: 'О1' }, { front: 'Т2', back: 'О2' }, { front: 'Т3', back: 'О3' }];
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ cards }) } }] }), text: async () => '' };
  });
  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  const stage = stageEl(document);
  await app.openLessonStep(fresh, fresh.plan.items[0], 'cards', stage);

  // сгенерировано, но шаг не выполнен
  assert.strictEqual(stage.querySelectorAll('.flashcard').length, 3);
  assert.ok(!app.getDiscipline(d.id).plan.items[0].lesson.cards, 'шаг не должен засчитаться сразу');
  assert.match(stage.querySelector('.hint').textContent, /просмотрено 0 из 3/);

  // переворачиваем две — прогресс сохраняется, шаг всё ещё не выполнен
  const cardsEls = stage.querySelectorAll('.flashcard');
  cardsEls[0].click();
  cardsEls[1].click();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(app.getDiscipline(d.id).plan.items[0].cardsReviewed)), [0, 1]);
  assert.ok(!app.getDiscipline(d.id).plan.items[0].lesson.cards);
  assert.match(stage.querySelector('.hint').textContent, /просмотрено 2 из 3/);

  // переворачиваем последнюю — шаг засчитан, журнал пополнен
  cardsEls[2].click();
  const done = app.getDiscipline(d.id);
  assert.ok(done.plan.items[0].lesson.cards, 'шаг засчитан после просмотра всех');
  assert.ok(done.journal.some(j => j.text.includes('Повторены флешкарты')));
});

test('флешкарты: повторное открытие — без запросов, прогресс просмотра сохранён', async () => {
  let calls = 0;
  const { app, document } = createApp(async () => {
    calls++;
    const cards = [{ front: 'Т1', back: 'О1' }, { front: 'Т2', back: 'О2' }];
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ cards }) } }] }), text: async () => '' };
  });
  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  const stage = stageEl(document);
  await app.openLessonStep(fresh, fresh.plan.items[0], 'cards', stage);
  stage.querySelectorAll('.flashcard')[0].click();
  const callsAfterFirst = calls;

  const reopened = app.getDiscipline(d.id);
  const stage2 = stageEl(document);
  await app.openLessonStep(reopened, reopened.plan.items[0], 'cards', stage2);
  assert.strictEqual(calls, callsAfterFirst, 'повторных запросов нет');
  assert.strictEqual(stage2.querySelectorAll('.flashcard').length, 2);
  assert.match(stage2.querySelector('.hint').textContent, /просмотрено 1 из 2/);
});

test('anki: отправка карточек через AnkiConnect', async () => {
  const ankiCalls = [];
  const { app } = createApp(async (url, opts) => {
    if (String(url).includes('8765')) {
      const req = JSON.parse(opts.body);
      ankiCalls.push(req);
      if (req.action === 'modelNames') return { ok: true, json: async () => ({ result: ['Basic'], error: null }) };
      return { ok: true, json: async () => ({ result: [101, null, 103], error: null }) };
    }
    throw new Error('unexpected url ' + url);
  });
  const d = makeDiscipline(app, 1);
  const item = d.plan.items[0];
  item.cardsData = [{ front: 'F1', back: 'B1' }, { front: 'F2', back: 'B2' }, { front: 'F3', back: 'B3' }];

  const result = await app.sendToAnki(d, item);
  assert.strictEqual(result.filter(x => x !== null).length, 2);
  const req = ankiCalls.find(c => c.action === 'addNotes');
  assert.strictEqual(req.params.notes.length, 3);
  assert.strictEqual(req.params.notes[0].deckName, 'Тестовая дисциплина');
  assert.strictEqual(req.params.notes[0].modelName, 'AI-Tutor Basic');
  assert.strictEqual(req.params.notes[0].fields.Front, 'F1');
  assert.ok(req.params.notes[0].tags.includes('ai-tutor'));
  // модель создаётся при первой отправке
  assert.strictEqual(ankiCalls.find(c => c.action === 'createModel').params.modelName, 'AI-Tutor Basic');
  // колода создаётся, если отсутствует
  assert.ok(ankiCalls.some(c => c.action === 'createDeck' && c.params.deck === 'Тестовая дисциплина'));
});

test('anki: недоступный AnkiConnect → понятная ошибка', async () => {
  const { app } = createApp(async (url) => {
    if (String(url).includes('8765')) throw new Error('ECONNREFUSED');
    throw new Error('unexpected');
  });
  const d = makeDiscipline(app, 1);
  const item = d.plan.items[0];
  item.cardsData = [{ front: 'F', back: 'B' }];
  await assert.rejects(() => app.sendToAnki(d, item), /AnkiConnect/);
});

test('anki: экспорт TSV — табы и переносы очищены', async () => {
  const { app, blobs } = createApp();
  const d = makeDiscipline(app, 1);
  const item = d.plan.items[0];
  item.cardsData = [{ front: 'Вопрос\tс табом', back: 'Ответ\nс переносом' }];
  app.exportCardsForAnki(d, item);
  const text = await blobs[0].text();
  assert.strictEqual(text, 'Вопрос с табом\tОтвет<br>с переносом');
});

/* ============ Генерация по материалу и правкам пользователя ============ */
test('задания: материал передаётся в каждой порции, перегенерация учитывает правки', async () => {
  let call = 0;
  const prompts = [];
  const { app, document } = createApp(async (url, opts) => {
    call++;
    const body = JSON.parse(opts.body);
    prompts.push(body.messages[1].content);
    const tasks = [
      { question: `Вопрос ${call}А`, answer: 'решение' },
      { question: `Вопрос ${call}Б`, answer: 'решение' }
    ];
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ tasks }) } }] }), text: async () => '' };
  });
  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  fresh.settings.taskCount = 3;
  const item = fresh.plan.items[0];
  item.lesson.material = true;
  item.materialText = '## Массивы\nИндексы начинаются с нуля. Последний индекс равен длине минус один.';
  app.saveDiscipline(fresh);
  const stage = stageEl(document);

  await app.openLessonStep(fresh, item, 'tasks', stage);
  assert.strictEqual(call, 2);
  for (const prompt of prompts) {
    assert.match(prompt, /Индексы начинаются с нуля/);
    assert.match(prompt, /Основывайся прежде всего на учебном материале/);
    assert.ok(!prompt.includes('Правки пользователя'));
  }
  assert.ok(stage.querySelector('.tasks-regen-note'));

  stage.querySelector('.tasks-regen-note').value = 'Добавь задачи на выход за границы массива и примеры на Python.';
  const regen = [...stage.querySelector('.regen-panel').querySelectorAll('button')]
    .find(b => b.textContent.includes('Сгенерировать заново'));
  regen.click();
  assert.ok(document.querySelector('.modal-overlay'));
  assert.strictEqual(call, 2, 'до подтверждения новый запрос не отправляется');
  assert.strictEqual(app.getDiscipline(d.id).plan.items[0].tasksData[0].question, 'Вопрос 1А');

  document.querySelector('.modal-yes').click();
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  assert.strictEqual(call, 4);
  for (const prompt of prompts.slice(2)) {
    assert.match(prompt, /Индексы начинаются с нуля/);
    assert.match(prompt, /Добавь задачи на выход за границы массива и примеры на Python/);
  }
  const saved = app.getDiscipline(d.id).plan.items[0];
  assert.strictEqual(saved.tasksData.length, 3);
  assert.strictEqual(saved.tasksData[0].question, 'Вопрос 3А');
  assert.ok(!document.querySelector('.modal-overlay'));
});

test('флешкарты: перегенерация передаёт материал и правки и сбрасывает прогресс', async () => {
  const prompts = [];
  const { app, document } = createApp(async (url, opts) => {
    prompts.push(JSON.parse(opts.body).messages[1].content);
    const cards = [{ front: 'Что сохраняет замыкание?', back: 'Лексическое окружение функции.' }];
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ cards }) } }] }), text: async () => '' };
  });
  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  const item = fresh.plan.items[0];
  item.materialText = 'Замыкание — функция вместе с её лексическим окружением.';
  item.cardsData = [{ front: 'Старая карточка', back: 'Старый ответ' }];
  item.cardsReviewed = [0];
  item.lesson.cards = true;
  app.saveDiscipline(fresh);
  const stage = stageEl(document);
  await app.openLessonStep(fresh, item, 'cards', stage);

  assert.ok(stage.querySelector('.cards-regen-note'));
  stage.querySelector('.cards-regen-note').value = 'Оставь только определения, убери вопросы о синтаксисе.';
  const regen = [...stage.querySelector('.regen-panel').querySelectorAll('button')]
    .find(b => b.textContent.includes('Сгенерировать заново'));
  regen.click();
  document.querySelector('.modal-yes').click();
  await new Promise(r => setImmediate(r));

  assert.ok(prompts.length > 0);
  for (const prompt of prompts) {
    assert.match(prompt, /Замыкание — функция вместе с её лексическим окружением/);
    assert.match(prompt, /Оставь только определения, убери вопросы о синтаксисе/);
  }
  const saved = app.getDiscipline(d.id).plan.items[0];
  assert.strictEqual(saved.cardsData[0].front, 'Что сохраняет замыкание?');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(saved.cardsReviewed)), []);
  assert.strictEqual(saved.lesson.cards, false);
});

/* ============ Ремонт обрезанного JSON (лимит токенов) ============ */
test('parseJSON: обрыв посередине второго задания — первое спасается', () => {
  const { app } = createApp();
  const truncated = '{"tasks":[{"question":"Q1","answer":"A1 полное решение"},{"question":"Q2","answer":"A2 обрыв на сере';
  const out = app.parseJSON(truncated);
  assert.strictEqual(out.tasks.length, 1);
  assert.strictEqual(out.tasks[0].question, 'Q1');
});

test('parseJSON: обрыв сразу после запятой между объектами', () => {
  const { app } = createApp();
  const out = app.parseJSON('{"cards":[{"front":"a","back":"b"},');
  assert.strictEqual(out.cards.length, 1);
});

test('parseJSON: обрыв внутри массива questions с вложенными скобками', () => {
  const { app } = createApp();
  const truncated = '{"questions":[{"q":"2+2?","options":["3","4"],"correct":1,"explanation":"ок"},{"q":"обрыв';
  const out = app.parseJSON(truncated);
  assert.strictEqual(out.questions.length, 1);
  assert.strictEqual(out.questions[0].correct, 1);
});

test('callAI: в запросе явно задан max_tokens', async () => {
  const { app, calls } = createApp(aiResponse('ok'));
  await app.callAI([{ role: 'user', content: 'hi' }]);
  assert.strictEqual(JSON.parse(calls[0][1].body).max_tokens, 4096);
});

test('genJSON: вторая попытка просит краткости', async () => {
  const systems = [];
  const { app } = createApp(async (url, opts) => {
    const body = JSON.parse(opts.body);
    systems.push(body.messages[0].content);
    const content = systems.length === 1 ? 'мусор без json' : '{"ok":true}';
    return { ok: true, json: async () => ({ choices: [{ message: { content } }] }), text: async () => '' };
  });
  await app.genJSON('Ты генератор.', 'сделай');
  assert.strictEqual(systems.length, 2);
  assert.ok(!systems[0].includes('краток'));
  assert.match(systems[1], /краток/);
});

test('genJSON: лог содержит длину обрезанного ответа', async () => {
  const { app } = createApp(async () => ({
    ok: true, json: async () => ({ choices: [{ message: { content: 'x'.repeat(777) } }] }), text: async () => ''
  }));
  await assert.rejects(() => app.genJSON('s', 'u'));
  assert.match(app.getLogs()[0].detail, /длина ответа: 777/);
});

test('порции заданий: обрезанная порция частично спасается и цикл догенерирует', async () => {
  let call = 0;
  const { app, document } = createApp(async () => {
    call++;
    let content;
    if (call === 1) {
      // порция из 2, но обрезана посередине второго
      content = '{"tasks":[{"question":"Целый вопрос","answer":"решение"},{"question":"Обрезанный","answer":"недопи';
    } else {
      content = JSON.stringify({ tasks: [{ question: 'Дополнительный ' + call, answer: 'A' }, { question: 'Ещё ' + call, answer: 'A' }] });
    }
    return { ok: true, json: async () => ({ choices: [{ message: { content } }] }), text: async () => '' };
  });
  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  fresh.settings.taskCount = 3;
  app.saveDiscipline(fresh);
  const stage = stageEl(document);
  await app.openLessonStep(fresh, fresh.plan.items[0], 'tasks', stage);
  // 1 спасённый из обрезанной порции + догенерация до 3
  const cards = stage.querySelectorAll('.task-card');
  assert.strictEqual(cards.length, 3);
  assert.match(cards[0].querySelector('.task-q').textContent, /Целый вопрос/);
});

/* ============ Маршрутизация моделей по ролям ============ */
test('роли: без настройки используется основная модель и дефолтный лимит роли', async () => {
  const { app, calls } = createApp(aiResponse('ok'));
  await app.callAI([{ role: 'user', content: 'hi' }], { role: 'material' });
  const body = JSON.parse(calls[0][1].body);
  assert.strictEqual(body.model, app.settings.model);
  assert.strictEqual(body.max_tokens, 8192); // дефолт роли material
});

test('роли: назначенная модель и лимит применяются к своей роли', async () => {
  const { app, calls, window } = createApp(aiResponse('ok'));
  window.localStorage.setItem('api_roles', JSON.stringify({
    material: { model: 'deepseek-v4.1-flash:yellow', maxTokens: 32768 },
    quiz: { model: 'gpt-4o' }
  }));
  await app.callAI([{ role: 'user', content: 'a' }], { role: 'material' });
  await app.callAI([{ role: 'user', content: 'b' }], { role: 'quiz' });
  await app.callAI([{ role: 'user', content: 'c' }], { role: 'chat' });
  const b0 = JSON.parse(calls[0][1].body);
  const b1 = JSON.parse(calls[1][1].body);
  const b2 = JSON.parse(calls[2][1].body);
  assert.strictEqual(b0.model, 'deepseek-v4.1-flash:yellow');
  assert.strictEqual(b0.max_tokens, 32768);
  assert.strictEqual(b1.model, 'gpt-4o');
  assert.strictEqual(b1.max_tokens, 4096); // дефолт quiz
  assert.strictEqual(b2.model, app.settings.model); // chat не настроен → основная
});

test('роли: genJSON передаёт роль в запрос', async () => {
  const { app, calls, window } = createApp(aiResponse({ tasks: [] }));
  window.localStorage.setItem('api_roles', JSON.stringify({ quiz: { model: 'smart-model' } }));
  await app.genJSON('sys', 'user', 'quiz');
  assert.strictEqual(JSON.parse(calls[0][1].body).model, 'smart-model');
});

test('роли: форма в настройках сохраняет конфиг', () => {
  const { app, document } = createApp();
  document.getElementById('role-model-material').value = 'long-model';
  document.getElementById('role-max-material').value = '16384';
  document.getElementById('settings-save').click();
  const saved = JSON.parse(document.defaultView.localStorage.getItem('api_roles'));
  assert.strictEqual(saved.material.model, 'long-model');
  assert.strictEqual(saved.material.maxTokens, 16384);
  // роль без значений не сохраняется
  assert.strictEqual(saved.chat, undefined);
  // getRoleConfig подхватывает
  const rc = app.getRoleConfig ? app.getRoleConfig('material') : null;
  if (rc) assert.strictEqual(rc.model, 'long-model');
});

/* ============ Валидация структур от модели ============ */
test('validatePlanItems: мусор отфильтровывается, days нормализуется', () => {
  const { app } = createApp();
  const items = app.validatePlanItems({ items: [
    { title: 'Тема 1', description: 'ок', days_from_start: 3 },
    { title: '', description: 'без названия', days_from_start: 1 },
    { title: 'Тема 2', description: null, days_from_start: 'abc' },
    null
  ] });
  assert.strictEqual(items.length, 2);
  assert.strictEqual(items[0].days, 3);
  assert.strictEqual(items[1].days, 1); // мусор → 1
  assert.strictEqual(items[1].description, '');
});

test('validateQuestions: вопросы с битым correct или без options отбрасываются', () => {
  const { app } = createApp();
  const qs = app.validateQuestions({ questions: [
    { q: 'Ок?', options: ['а', 'б'], correct: 1, explanation: 'x' },
    { q: 'correct вне диапазона', options: ['а', 'б'], correct: 5 },
    { q: 'нет options', correct: 0 },
    { q: 'correct не число', options: ['а', 'б'], correct: 'x' },
    { q: 'один вариант', options: ['а'], correct: 0 }
  ] });
  assert.strictEqual(qs.length, 1);
  assert.strictEqual(qs[0].q, 'Ок?');
});

test('validateCards и validateTasks: пустые поля отбрасываются', () => {
  const { app } = createApp();
  assert.strictEqual(app.validateCards({ cards: [{ front: 'a', back: 'b' }, { front: 'a' }, {}] }).length, 1);
  assert.strictEqual(app.validateTasks({ tasks: [{ question: 'q', answer: 'a' }, { question: 'q' }] }).length, 1);
  assert.strictEqual(app.validateTasks(null).length, 0);
});

/* ============ Бэкап ============ */
test('exportBackup → importBackup: данные восстанавливаются, ключ не экспортируется', async () => {
  const { app, document, blobs } = createApp();
  const d = makeDiscipline(app, 2);
  document.defaultView.localStorage.setItem('api_key', 'sk-secret');
  app.exportBackup();
  const text = await blobs[blobs.length - 1].text();
  assert.ok(!text.includes('sk-secret'));
  const backup = JSON.parse(text);
  assert.strictEqual(backup.version, 1);
  assert.strictEqual(backup.disciplines.length, 1);

  // импорт в чистое приложение
  const fresh = createApp();
  fresh.app.importBackup(backup);
  const restored = fresh.app.getDiscipline(d.id);
  assert.strictEqual(restored.name, d.name);
  assert.strictEqual(restored.plan.items.length, 2);
});

test('importBackup: файл без disciplines отклоняется', async () => {
  const { app } = createApp();
  await assert.rejects(() => app.importBackup({ foo: 1 }), /не похож на бэкап/);
  await assert.rejects(() => app.importBackup(null), /не похож на бэкап/);
});

/* ============ Отмена запроса ============ */
test('cancelActiveAI: запрос прерывается с понятной ошибкой', async () => {
  const hangingFetch = (url, opts) => new Promise((resolve, reject) => {
    opts.signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
  const { app } = createApp(hangingFetch);
  const p = app.callAI([{ role: 'user', content: 'hi' }]);
  app.cancelActiveAI();
  await assert.rejects(p, /отменена/);
});

/* ============ Ачивки и профиль ============ */
test('themeLevel: пороги XP', () => {
  const { app } = createApp();
  assert.strictEqual(app.themeLevel(0), 0);
  assert.strictEqual(app.themeLevel(99), 0);
  assert.strictEqual(app.themeLevel(100), 1);
  assert.strictEqual(app.themeLevel(299), 1);
  assert.strictEqual(app.themeLevel(300), 2);
  assert.strictEqual(app.themeLevel(600), 3);
});

test('unlockAchievement: выдаёт один раз и пишет в ленту', () => {
  const { app } = createApp();
  assert.strictEqual(app.unlockAchievement('first_disc'), true);
  assert.strictEqual(app.unlockAchievement('first_disc'), false); // повторно — нет
  const s = app.getAch();
  assert.ok(s.unlocked.first_disc);
  assert.match(s.events[0].text, /Первый шаг/);
});

test('unlockAchievement: неизвестный id игнорируется', () => {
  const { app } = createApp();
  assert.strictEqual(app.unlockAchievement('nope'), false);
  assert.strictEqual(Object.keys(app.getAch().unlocked).length, 0);
});

/* Хелпер: тематическая ачивка дисциплины напрямую в состоянии (без ИИ).
   По умолчанию открыта — чтобы сохранить старые ожидания тестов. */
function mkThemes(app, d, { locked = false, bonus = [] } = {}) {
  const s = app.getAch();
  s.thematic[d.id] = {
    themes: [{
      id: 'th0', title: d.name, desc: '', itemIdxs: d.plan.items.map((_, i) => i),
      xp: 0, sources: { course: 0, quest: 0, practice: 0 }, locked
    }],
    bonus, reserve: 0, createdAt: Date.now()
  };
  app.saveAch(s);
}

test('generateDiscAchievements: ИИ создаёт центральную (locked) + бонусные ачивки', async () => {
  const { app } = createApp(aiResponse({
    main: { title: 'Путь мастера', desc: 'Центральная ачивка' },
    bonus: [
      { title: 'Первые шаги', desc: 'Первый этап', afterStages: 1 },
      { title: 'Почти всё', desc: 'Почти все этапы', afterStages: 99 }
    ]
  }));
  const d = makeDiscipline(app, 3);
  await app.generateDiscAchievements(d);
  const t = app.getAch().thematic[d.id];
  assert.strictEqual(t.themes.length, 1);
  assert.strictEqual(t.themes[0].title, 'Путь мастера');
  assert.strictEqual(t.themes[0].locked, true);
  assert.deepStrictEqual(t.themes[0].itemIdxs, [0, 1, 2]);
  assert.strictEqual(t.bonus.length, 2);
  assert.strictEqual(t.bonus[0].afterStages, 1);
  assert.strictEqual(t.bonus[1].afterStages, 3); // clamp до числа этапов
  assert.ok(!t.bonus[0].unlocked);
});

test('generateDiscAchievements: перегенерация сохраняет XP, резерв и полученные бонусные', async () => {
  const { app } = createApp(aiResponse({
    main: { title: 'Новое название', desc: '' },
    bonus: [{ title: 'Ещё одна', desc: '', afterStages: 2 }]
  }));
  const d = makeDiscipline(app, 3);
  mkThemes(app, d, { locked: true, bonus: [{ id: 'b0', title: 'Старая полученная', desc: '', afterStages: 1, unlocked: Date.now() }] });
  let s = app.getAch();
  s.thematic[d.id].reserve = 30;
  app.saveAch(s);
  await app.generateDiscAchievements(d);
  const t = app.getAch().thematic[d.id];
  assert.strictEqual(t.themes[0].title, 'Новое название');
  assert.strictEqual(t.themes[0].locked, true); // экзамен ещё не сдан — остаётся закрытой
  assert.strictEqual(t.reserve, 30);
  assert.ok(t.bonus.some(b => b.title === 'Старая полученная' && b.unlocked));
  assert.ok(t.bonus.some(b => b.title === 'Ещё одна'));
});

test('addThemeXP по закрытой теме копится в резерв, а не в прогресс', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 2);
  mkThemes(app, d, { locked: true });
  app.addThemeXP(d.id, 0, 20, 'practice');
  const t = app.getAch().thematic[d.id];
  assert.strictEqual(t.themes[0].xp, 0);
  assert.strictEqual(t.reserve, 20);
  assert.strictEqual(t.themes[0].sources.practice, 20); // источник учитывается
});

test('onCourseCompleted: открывает тему и сливает резерв в прогресс', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 3);
  mkThemes(app, d, { locked: true });
  app.addThemeXP(d.id, 'all', 40, 'practice'); // в резерв
  app.onCourseCompleted(d);
  const t = app.getAch().thematic[d.id];
  assert.strictEqual(t.themes[0].locked, false);
  assert.strictEqual(t.reserve, 0);
  assert.strictEqual(t.themes[0].xp, 140); // 40 из резерва + 100 за курс
  assert.strictEqual(app.themeLevel(t.themes[0].xp), 1);
});

test('checkBonusAchievements: выдаёт бонусные ачивки за закрытые этапы', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 3);
  mkThemes(app, d, { bonus: [
    { id: 'b0', title: 'Старт', desc: '', afterStages: 1, unlocked: null },
    { id: 'b1', title: 'Финиш', desc: '', afterStages: 3, unlocked: null }
  ] });
  d.plan.items[0].status = 'done';
  app.checkBonusAchievements(d);
  let t = app.getAch().thematic[d.id];
  assert.ok(t.bonus[0].unlocked);
  assert.ok(!t.bonus[1].unlocked);
  d.plan.items[1].status = 'done';
  app.checkBonusAchievements(d);
  t = app.getAch().thematic[d.id];
  assert.ok(!t.bonus[1].unlocked); // 2 из 3 — ещё рано
  d.plan.items[2].status = 'done';
  app.checkBonusAchievements(d);
  t = app.getAch().thematic[d.id];
  assert.ok(t.bonus[1].unlocked);
});

test('onProjectCompleted: ачивка за проект создаётся один раз и даёт XP', () => {
  const { app } = createApp();
  app.onProjectCompleted({ id: 'p1', name: 'Тетрис' });
  app.onProjectCompleted({ id: 'p1', name: 'Тетрис' });
  const s = app.getAch();
  assert.strictEqual(s.projectAch.length, 1);
  assert.match(s.projectAch[0].name, /Тетрис/);
  assert.strictEqual(app.totalXP(), 25);
});

test('pickClosestDisc: ИИ выбирает ближайшую тему, невалидный индекс — null', async () => {
  const { app } = createApp(aiResponse({ index: 0 }));
  const d = makeDiscipline(app, 2);
  mkThemes(app, d);
  assert.strictEqual(await app.pickClosestDisc('запрос про тестирование'), d.id);
  const { app: app2 } = createApp(aiResponse({ index: 99 }));
  const d2 = makeDiscipline(app2, 2);
  mkThemes(app2, d2);
  assert.strictEqual(await app2.pickClosestDisc('мимо всех тем'), null);
});

test('addThemeXP: начисление по этапу и повышение ранга', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 2);
  mkThemes(app, d);
  app.addThemeXP(d.id, 0, 20, 'course');
  let th = app.getAch().thematic[d.id].themes[0];
  assert.strictEqual(th.xp, 20);
  assert.strictEqual(th.sources.course, 20);
  app.addThemeXP(d.id, 1, 80, 'course'); // 100 XP → Новичок
  th = app.getAch().thematic[d.id].themes[0];
  assert.strictEqual(app.themeLevel(th.xp), 1);
  assert.ok(app.getAch().events.some(e => e.kind === 'rank'));
});

test('onCourseCompleted: +100 XP дисциплине, ранг «Новичок»', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 3);
  mkThemes(app, d);
  d.exam = { passed: true, pct: 90, score: 9, total: 10, date: Date.now() };
  app.onCourseCompleted(d);
  const s = app.getAch();
  assert.ok(s.unlocked.first_exam);
  const th = s.thematic[d.id].themes[0];
  assert.strictEqual(th.xp, 100);
  assert.strictEqual(app.themeLevel(th.xp), 1);
  assert.strictEqual(s.counters.examsPassed, 1);
});

test('onStageCompleted: первая попытка на 100% даёт «Перфекционист»', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 2);
  mkThemes(app, d);
  const item = d.plan.items[0];
  item.status = 'done';
  item.score = '5/5';
  item.attempts = 1;
  app.onStageCompleted(d, item);
  const s = app.getAch();
  assert.ok(s.unlocked.first_stage);
  assert.ok(s.unlocked.perfect_stage);
  assert.ok(s.unlocked.plan_half); // 1 из 2 этапов = половина
  assert.strictEqual(s.counters.stagesCompleted, 1);
  assert.strictEqual(s.thematic[d.id].themes[0].xp, 20);
});

test('bumpCounter: пороги счётчиков открывают ачивки', () => {
  const { app } = createApp();
  app.bumpCounter('messages', 49);
  assert.ok(!app.getAch().unlocked.msgs_50);
  app.bumpCounter('messages', 1);
  assert.ok(app.getAch().unlocked.msgs_50);
  app.bumpCounter('messages', 150);
  assert.ok(app.getAch().unlocked.msgs_200);
  app.bumpCounter('stagesCompleted', 10);
  assert.ok(app.getAch().unlocked.stages_10);
  app.bumpCounter('examsPassed', 3);
  assert.ok(app.getAch().unlocked.exams_3);
});

test('totalXP и rankInfo: очки из тем и ачивок, пороги рангов', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 2);
  mkThemes(app, d);
  assert.strictEqual(app.totalXP(), 0);
  assert.strictEqual(app.rankInfo(0).name, 'Новичок');
  app.addThemeXP(d.id, 'all', 100, 'course');
  assert.strictEqual(app.totalXP(), 100);
  app.unlockAchievement('first_disc'); // +25
  assert.strictEqual(app.totalXP(), 125);
  assert.strictEqual(app.rankInfo(500).name, 'Знаток');
  assert.strictEqual(app.rankInfo(1500).name, 'Мастер');
  const r = app.rankInfo(250);
  assert.strictEqual(r.next.name, 'Знаток');
  assert.strictEqual(r.pct, 50);
});

test('checkOverduePenalties: списывает 15 XP из общего опыта один раз, резерв темы не трогает', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 2);
  mkThemes(app, d, { locked: true });
  app.addThemeXP(d.id, 'all', 40, 'practice'); // в резерв
  app.unlockAchievement('first_disc'); // +25 общего XP
  d.plan.items[0].dueDate = Date.now() - 86400000;
  d.plan.items[1].dueDate = Date.now() + 86400000; // ещё не просрочен
  app.saveDiscipline(d);

  assert.strictEqual(app.totalXP(), 25);
  assert.strictEqual(app.checkOverduePenalties(), 1);
  assert.strictEqual(app.totalXP(), 10);
  const t = app.getAch().thematic[d.id];
  assert.strictEqual(t.reserve, 40); // штраф идёт из общего опыта, а не из резерва
  assert.strictEqual(t.themes[0].xp, 0);
  assert.ok(app.getDiscipline(d.id).plan.items[0].overduePenalized);
  assert.match(app.getAch().events[0].text, /−15 XP из общего опыта/);

  // повторная проверка не штрафует тот же этап повторно
  assert.strictEqual(app.checkOverduePenalties(), 0);
  assert.strictEqual(app.totalXP(), 10);
});

test('checkOverduePenalties: работает без сгенерированных ачивок и не уводит XP ниже нуля', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 2);
  app.onProjectCompleted({ id: 'p1', name: 'Тетрис' }); // +25 XP, тематических ачивок нет
  d.plan.items[0].dueDate = Date.now() - 86400000;
  d.plan.items[1].dueDate = Date.now() - 86400000;
  app.saveDiscipline(d);

  assert.strictEqual(app.checkOverduePenalties(), 2);
  assert.strictEqual(app.totalXP(), 0); // 25 - 30 = -5 → обрезается до 0
  assert.strictEqual(app.getAch().xpPenalty, 25);
});

test('renderProfile: рендерится без данных и с ачивками', () => {
  const { app, document } = createApp();
  app.renderProfile();
  assert.ok(document.querySelector('.profile-head'));
  assert.ok(document.querySelector('.profile-avatar .icon')); // аватар по умолчанию — иконка
  const d = makeDiscipline(app, 2);
  mkThemes(app, d);
  app.onCourseCompleted(d);
  app.renderProfile();
  assert.strictEqual(document.querySelectorAll('.theme-card').length, 1);
  assert.ok(document.querySelector('.ach-card.unlocked'));
});

test('аватар: своя картинка рендерится как img', () => {
  const { app, document } = createApp();
  app.saveProfile({ name: 'Илья', avatarImage: 'data:image/jpeg;base64,xxx' });
  app.renderProfile();
  assert.ok(document.querySelector('.profile-avatar img'));
});

test('бэкап: профиль и ачивки экспортируются и импортируются', async () => {
  const { app, blobs } = createApp();
  makeDiscipline(app, 1);
  app.unlockAchievement('first_disc');
  app.saveProfile({ name: 'Илья', avatarImage: 'data:image/jpeg;base64,xxx' });
  app.exportBackup();
  const backup = JSON.parse(await blobs[blobs.length - 1].text());
  assert.strictEqual(backup.profile.name, 'Илья');
  assert.ok(backup.achievements.unlocked.first_disc);

  const fresh = createApp();
  fresh.app.importBackup(backup);
  assert.strictEqual(fresh.app.getProfile().name, 'Илья');
  assert.ok(fresh.app.getAch().unlocked.first_disc);
});

/* ============ Новые разделы: практика, проекты, внешний вид ============ */
test('практика и проекты попадают в бэкап', async () => {
  const { app, window, blobs } = createApp();
  const ls = window.localStorage;
  ls.setItem('practice_sessions', JSON.stringify([{ id: 'ps1', topic: 'Python', tasks: [], date: 1 }]));
  ls.setItem('projects', JSON.stringify([{ id: 'pj1', name: 'Бот', desc: 'тг-бот', steps: [], chat: [] }]));
  app.exportBackup();
  const backup = JSON.parse(await blobs[blobs.length - 1].text());
  assert.strictEqual(backup.practiceSessions.length, 1);
  assert.strictEqual(backup.projects[0].name, 'Бот');

  const fresh = createApp();
  fresh.app.importBackup(backup);
  assert.strictEqual(JSON.parse(ls.getItem('practice_sessions'))[0].topic, 'Python');
  assert.strictEqual(JSON.parse(ls.getItem('projects'))[0].id, 'pj1');
});

test('проекты: создание и рендер детального вида с переключателем наставника', () => {
  const { app, window, document } = createApp();
  window.localStorage.setItem('projects', JSON.stringify([{
    id: 'pj1', name: 'Бот', desc: 'телеграм-бот', createdAt: 1,
    mentorMode: true, done: false,
    steps: [{ title: 'Шаг 1', hint: 'подсказка', done: false }],
    chat: []
  }]));
  app.navigate('project', null, 'plan', null, null, 'pj1');
  const root = document.getElementById('view-project');
  assert.ok(root.classList.contains('active'));
  assert.strictEqual(root.querySelectorAll('.proj-step').length, 1);
  assert.ok(root.querySelector('#pj-mentor').checked);
});

test('внешний вид: тема и акцент применяются к документу', () => {
  const { app, window, document } = createApp();
  const ls = window.localStorage;
  ls.setItem('ui_theme', 'light');
  ls.setItem('ui_accent', '#ff0000');
  app.applyAppearance();
  assert.strictEqual(document.documentElement.dataset.theme, 'light');
  assert.strictEqual(document.documentElement.style.getPropertyValue('--accent').trim(), '#ff0000');
  ls.removeItem('ui_theme');
  ls.removeItem('ui_accent');
  app.applyAppearance();
  assert.ok(!document.documentElement.dataset.theme);
});

test('ачивка «Щёлкунчик» за 100 кликов по логотипу', () => {
  const { app, document } = createApp();
  const logo = document.querySelector('.logo');
  for (let i = 0; i < 99; i++) logo.click();
  assert.ok(!app.getAch().unlocked.clicker);
  logo.click();
  assert.ok(app.getAch().unlocked.clicker);
});

test('findPageRange: диапазон страниц по фрагменту текста', () => {
  const { app } = createApp();
  const pages = [
    'Введение\nАлгоритмы это основа.',
    'Глава 1. Сортировка\nВставками метод простой. Продолжение темы.',
    'Окончание вставками и выводы.'
  ];
  const r = app.findPageRange('Сортировка\nВставками метод простой. Продолжение темы.\nОкончание вставками', pages);
  assert.strictEqual(r.pageStart, 1);
  assert.strictEqual(r.pageEnd, 2);
  // не найдено — пустой объект, без ошибок
  const miss = app.findPageRange('совершенно другой текст не из книги ' + 'x'.repeat(200), pages);
  assert.strictEqual(Object.keys(miss).length, 0);
});


/* ============ Уведомления ============ */
function getNotifyShows(app) { return app.notifications ? [] : []; } // placeholder, используем window.notify.calls напрямую

function enableNotifications(app) {
  app.notifications.config = { ...app.notifications.config, enabled: true };
}

test('уведомления по умолчанию отключены — show не вызывается', () => {
  const { app, window } = createApp();
  const shows = window.notify.calls.filter(c => c.type === 'show');
  assert.strictEqual(shows.length, 0);
});

test('уведомления: просроченный этап генерирует show с правильным тегом', () => {
  const { app, window } = createApp();
  app.notifications.config = { ...app.notifications.config, enabled: true };
  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  fresh.plan.items[0].dueDate = Date.now() - 2 * 86400000;
  app.saveDiscipline(fresh);

  app.notifications.rescan();
  const shows = window.notify.calls.filter(c => c.type === 'show');
  assert.strictEqual(shows.length, 1);
  assert.match(shows[0].opts.tag, /^overdue:/);
  assert.match(shows[0].opts.body, /Тема 1/);
});

test('уведомления: дедупликация — один и тот же тег не показывается дважды подряд', () => {
  const { app, window } = createApp();
  app.notifications.config = { ...app.notifications.config, enabled: true };
  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  fresh.plan.items[0].dueDate = Date.now() - 86400000;
  app.saveDiscipline(fresh);

  app.notifications.rescan();
  app.notifications.rescan();
  const shows = window.notify.calls.filter(c => c.type === 'show');
  assert.strictEqual(shows.length, 1);
});

test('уведомления: этап с дедлайном на сегодня', () => {
  const { app, window } = createApp();
  app.notifications.config = { ...app.notifications.config, enabled: true };
  const d = makeDiscipline(app, 1);
  const todayMidnight = new Date().setHours(0, 0, 0, 0);
  const fresh = app.getDiscipline(d.id);
  fresh.plan.items[0].dueDate = todayMidnight + 12 * 3600000;
  app.saveDiscipline(fresh);

  app.notifications.collectToday();
  const shows = window.notify.calls.filter(c => c.type === 'show');
  assert.strictEqual(shows.length, 1);
  assert.match(shows[0].opts.tag, /^today:/);
});

test('уведомления: практика — напоминание, если последняя сессия давно', () => {
  const { app, window } = createApp();
  app.notifications.config = { ...app.notifications.config, enabled: true };
  window.localStorage.setItem('practice_sessions', JSON.stringify([{ id: 'ps1', topic: 'X', tasks: [], date: Date.now() - 48 * 3600000 }]));

  app.notifications.collectPractice();
  const shows = window.notify.calls.filter(c => c.type === 'show');
  assert.strictEqual(shows.length, 1);
  assert.match(shows[0].opts.tag, /^practice:/);
});

test('уведомления: тихие часы определяются корректно', () => {
  const { app } = createApp();
  app.notifications.config = { ...app.notifications.config, enabled: true, quietFrom: '22:00', quietTo: '08:00', quietWeekend: false };
  assert.ok(app.notifications.isQuiet(new Date('2026-01-01T23:00:00')));
  assert.ok(!app.notifications.isQuiet(new Date('2026-01-01T10:00:00')));
  app.notifications.config.quietWeekend = true;
  assert.ok(app.notifications.isQuiet(new Date('2026-01-03T10:00:00'))); // суббота
});

test('уведомления: checkOverduePenalties вызывает pushOverdue при включённых уведомлениях', () => {
  const { app, window } = createApp();
  app.notifications.config = { ...app.notifications.config, enabled: true };
  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  fresh.plan.items[0].dueDate = Date.now() - 86400000;
  app.saveDiscipline(fresh);

  window.notify.calls.length = 0;
  app.checkOverduePenalties();
  const shows = window.notify.calls.filter(c => c.type === 'show');
  assert.strictEqual(shows.length, 1);
  assert.match(shows[0].opts.tag, /^overdue:/);
});
