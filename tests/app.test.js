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

test('stepUnlocked: материал и задания открываются по порядку, итоговый тест — после шагов', () => {
  const { app } = createApp();
  const d = { settings: { ...app.DEFAULT_DISC_SETTINGS } };
  const item = { lesson: { material: false, tasks: false, cards: false } };
  assert.strictEqual(app.stepUnlocked(d, item, 'material'), true);
  assert.strictEqual(app.stepUnlocked(d, item, 'tasks'), false);
  assert.strictEqual(app.stepUnlocked(d, item, 'test'), false); // итоговая проверка ждёт завершения урока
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
  assert.strictEqual(app.stepUnlocked(d, item, 'test'), false); // пока обязательные шаги не закрыты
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
  assert.strictEqual(app.stepUnlocked(d, item, 'material'), true);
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
  assert.strictEqual(app.getCardsToday(), 1, 'просмотр карточки учитывается в дневном счётчике');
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
      if (req.action === 'notesInfo') {
        return { ok: true, json: async () => ({ result: req.params.notes.map(n => ({ noteId: n, cards: [n + 1] })), error: null }) };
      }
      if (req.action === 'changeDeck') return { ok: true, json: async () => ({ result: null, error: null }) };
      return { ok: true, json: async () => ({ result: [101, null, 103], error: null }) };
    }
    throw new Error('unexpected url ' + url);
  });
  const d = makeDiscipline(app, 1);
  const item = d.plan.items[0];
  item.cardsData = [{ front: 'F1', back: 'B1' }, { front: 'F2', back: 'B2' }, { front: 'F3', back: 'B3' }];

  const result = await app.sendToAnki(d, item);
  assert.strictEqual(result.filter(x => x !== null).length, 2);
  // карточки созданных заметок перенесены в нужную колоду (обход бага AnkiConnect)
  const notesInfo = ankiCalls.find(c => c.action === 'notesInfo');
  assert.deepStrictEqual(notesInfo.params.notes, [101, 103]);
  const changeDeck = ankiCalls.find(c => c.action === 'changeDeck');
  assert.deepStrictEqual(changeDeck.params, { cards: [102, 104], deck: 'Тестовая дисциплина' });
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
  assert.strictEqual(backup.version, 2);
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

  // повторная проверка не меняет XP: штраф — пересчёт, а не накопление
  assert.strictEqual(app.checkOverduePenalties(), 1);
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
  assert.strictEqual(app.totalXP(), 0); // 25 - 30 → обрезается до 0
  assert.strictEqual(app.getAch().xpPenalty, 30);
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


/* ============ Командная палитра (Ctrl+K) ============ */
function cmdkKey(document, target, key, opts = {}) {
  const ev = new document.defaultView.KeyboardEvent('keydown', {
    key, code: opts.code || '', ctrlKey: !!opts.ctrlKey, metaKey: !!opts.metaKey,
    shiftKey: !!opts.shiftKey, bubbles: true, cancelable: true
  });
  target.dispatchEvent(ev);
  return ev;
}

function cmdkType(document, input, value) {
  input.value = value;
  input.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
}

function seedCmdkData(app, window) {
  const d = makeDiscipline(app, 1);
  app.saveBook({
    id: 'b1', title: 'Английская книга', format: 'txt', createdAt: Date.now(),
    lang: 'английский', langMode: 'read', hasPdf: false,
    chapters: [{ id: 'ch1', title: 'Уникальная глава', status: 'unread', sections: [] }],
    finalExam: null, chat: [], doneAt: null
  });
  window.localStorage.setItem('projects', JSON.stringify([
    { id: 'p1', name: 'Проектная работа', desc: 'описание', steps: [], chat: [] }
  ]));
  return d;
}

test('cmdk: buildCommands собирает все секции, пустые секции отсутствуют', () => {
  const empty = createApp();
  const emptyGroups = [...new Set(empty.app.buildCommands().map(c => c.group))];
  assert.deepStrictEqual(emptyGroups, ['Переход', 'Действия']);

  const { app, window } = createApp();
  seedCmdkData(app, window);
  const commands = app.buildCommands();
  const groups = [...new Set(commands.map(c => c.group))];
  assert.deepStrictEqual(groups, ['Переход', 'Дисциплины', 'Книги', 'Проекты', 'Действия']);
  assert.ok(commands.every(c => c.id && c.title && typeof c.run === 'function'));
  assert.ok(commands.some(c => c.id === 'disc:d_test:chat' && c.group === 'Дисциплины'));
  assert.ok(commands.some(c => c.id === 'book:b1:lang' && c.group === 'Книги'));
  assert.ok(commands.some(c => c.id === 'book:b1:chapter:ch1' && c.group === 'Книги'));
  assert.ok(commands.some(c => c.id === 'project:p1' && c.group === 'Проекты'));
});

test('cmdk: filterCommands("чат") находит чат дисциплины и команды книги', () => {
  const { app, window } = createApp();
  seedCmdkData(app, window);
  const ids = app.filterCommands('чат').map(c => c.id);
  assert.ok(ids.includes('disc:d_test:chat'), 'команда чата дисциплины');
  assert.ok(ids.includes('book:b1'), 'команда книги');
  assert.ok(ids.includes('book:b1:chapter:ch1'), 'команда главы книги');
  // регистр и ё→е
  const normalized = app.filterCommands('ТЕМНАЯ').map(c => c.id);
  assert.ok(normalized.includes('action:theme-dark'));
});

test('cmdk: Ctrl+K открывает и повторно закрывает, Esc закрывает, фокус возвращается', () => {
  const { app, document, window } = createApp();
  const field = document.createElement('input');
  document.body.appendChild(field);
  field.focus();

  const openEv = cmdkKey(document, field, 'k', { ctrlKey: true, code: 'KeyK' });
  assert.ok(openEv.defaultPrevented);
  const overlay = document.getElementById('cmdk');
  assert.ok(overlay);
  assert.strictEqual(overlay.getAttribute('role'), 'dialog');
  assert.strictEqual(overlay.getAttribute('aria-modal'), 'true');
  assert.strictEqual(overlay.getAttribute('aria-label'), 'Командная палитра');
  assert.strictEqual(document.activeElement.id, 'cmdk-input');
  assert.strictEqual(overlay.querySelector('.cmdk-row[aria-selected="true"]').dataset.index, '0');

  cmdkKey(document, document.activeElement, 'k', { ctrlKey: true, code: 'KeyK' });
  assert.ok(!document.getElementById('cmdk'));
  assert.strictEqual(document.activeElement, field);

  cmdkKey(document, field, 'k', { metaKey: true, code: 'KeyK' });
  assert.ok(document.getElementById('cmdk'));
  cmdkKey(document, document.getElementById('cmdk-input'), 'Escape');
  assert.ok(!document.getElementById('cmdk'));
  assert.strictEqual(document.activeElement, field);
});

test('cmdk: Enter выполняет команду, вызывает navigate и закрывает палитру', () => {
  const { app, document, window, sandbox } = createApp();
  seedCmdkData(app, window);
  const navCalls = [];
  sandbox.navigate = (...args) => navCalls.push(args);

  app.openCommandPalette();
  const input = document.getElementById('cmdk-input');
  cmdkType(document, input, 'Дашборд');
  const enterEv = cmdkKey(document, input, 'Enter');
  assert.ok(enterEv.defaultPrevented);
  assert.deepStrictEqual(navCalls[0], ['dashboard']);
  assert.ok(!document.getElementById('cmdk'));

  // команда главы книги передаёт нужные аргументы
  app.openCommandPalette();
  cmdkType(document, document.getElementById('cmdk-input'), 'Уникальная');
  cmdkKey(document, document.getElementById('cmdk-input'), 'Enter');
  assert.deepStrictEqual(navCalls[1], ['book', null, null, 'b1', 'ch1']);

  // команда проекта
  app.openCommandPalette();
  cmdkType(document, document.getElementById('cmdk-input'), 'Проектная');
  cmdkKey(document, document.getElementById('cmdk-input'), 'Enter');
  assert.deepStrictEqual(navCalls[2], ['project', null, null, null, null, 'p1']);
});

test('cmdk: «Недавние» сохраняются в localStorage и поднимаются в топ', () => {
  const { app, document, window, sandbox } = createApp();
  sandbox.navigate = () => {};
  app.openCommandPalette();
  let input = document.getElementById('cmdk-input');
  cmdkType(document, input, 'Дашборд');
  cmdkKey(document, input, 'Enter');

  const recent = JSON.parse(window.localStorage.getItem('cmdk_recent'));
  assert.deepStrictEqual(recent, ['nav:dashboard']);

  app.openCommandPalette();
  const overlay = document.getElementById('cmdk');
  const titles = [...overlay.querySelectorAll('.cmdk-group-title')].map(el => el.textContent);
  assert.strictEqual(titles[0], 'Недавние');
  const firstRow = overlay.querySelector('.cmdk-row');
  assert.strictEqual(firstRow.querySelector('.cmdk-row-title').textContent, 'Дашборд');
  assert.strictEqual(firstRow.getAttribute('aria-selected'), 'true');
  // в обычных секциях команда не дублируется
  const dashboardRows = [...overlay.querySelectorAll('.cmdk-row-title')].filter(el => el.textContent === 'Дашборд');
  assert.strictEqual(dashboardRows.length, 1);
  app.closeCommandPalette();

  // храним не больше пяти последних команд
  app.openCommandPalette();
  input = document.getElementById('cmdk-input');
  for (const q of ['Профиль', 'Практика', 'Книги', 'Проекты', 'Настройки']) {
    app.closeCommandPalette();
    app.openCommandPalette();
    input = document.getElementById('cmdk-input');
    cmdkType(document, input, q);
    cmdkKey(document, input, 'Enter');
  }
  const capped = JSON.parse(window.localStorage.getItem('cmdk_recent'));
  assert.strictEqual(capped.length, 5);
});

test('cmdk: новая сессия практики фокусирует поле ввода темы', () => {
  const { app, document, window, sandbox } = createApp();
  sandbox.navigate = () => {};
  const topicInput = document.createElement('input');
  topicInput.id = 'pr-custom';
  document.body.appendChild(topicInput);
  app.openCommandPalette();
  const input = document.getElementById('cmdk-input');
  cmdkType(document, input, 'Новая сессия практики');
  cmdkKey(document, input, 'Enter');
  assert.strictEqual(document.activeElement, topicInput);
});

test('cmdk: удалённая цель тихо закрывает палитру без вызова navigate', () => {
  const { app, document, window, sandbox } = createApp();
  const d = makeDiscipline(app, 1);
  const navCalls = [];
  sandbox.navigate = (...args) => navCalls.push(args);
  app.openCommandPalette();
  app.store.disciplines = [];
  const input = document.getElementById('cmdk-input');
  cmdkType(document, input, 'Тестовая дисциплина · Чат');
  cmdkKey(document, input, 'Enter');
  assert.ok(!document.getElementById('cmdk'));
  assert.strictEqual(navCalls.length, 0);
});

test('cmdk: книги группируются «Книга → Главы», заголовки книг очищаются', () => {
  const { app, document } = createApp();
  assert.strictEqual(app.cleanBookTitle('C:\\Books\\01_N_Prokhorenok_JavaScript_(1).pdf'), 'N Prokhorenok JavaScript');
  assert.strictEqual(app.cleanBookTitle('/tmp/books/02. Английская_книга.txt'), 'Английская книга');
  assert.strictEqual(app.cleanBookTitle('Английская книга'), 'Английская книга');

  app.saveBook({
    id: 'b2', title: 'C:\\Books\\01_N_Prokhorenok_JavaScript_(1).pdf', format: 'pdf', createdAt: Date.now(),
    lang: '', langMode: 'read', hasPdf: false,
    chapters: [
      { id: 'ch1', title: 'Глава 1. Введение', status: 'unread', sections: [] },
      { id: 'ch2', title: 'Глава 2. Функции', status: 'unread', sections: [] }
    ],
    finalExam: null, chat: [], doneAt: null
  });

  const commands = app.buildCommands();
  const bookCmd = commands.find(c => c.id === 'book:b2');
  assert.strictEqual(bookCmd.title, 'N Prokhorenok JavaScript');
  const ch1 = commands.find(c => c.id === 'book:b2:chapter:ch1');
  assert.strictEqual(ch1.title, 'Глава 1. Введение');
  assert.strictEqual(ch1.parentId, 'book:b2');
  assert.strictEqual(ch1.subgroup, 'N Prokhorenok JavaScript → Главы');
  assert.ok(!ch1.title.includes('Prokhorenok'));

  const ids = app.filterCommands('Prokhorenok').map(c => c.id);
  assert.ok(ids.includes('book:b2:chapter:ch2'), 'поиск по очищенному названию книги находит главу');

  app.openCommandPalette();
  const overlay = document.getElementById('cmdk');
  // книга изначально свёрнута: глав и их группы нет
  assert.strictEqual(overlay.querySelector('.cmdk-subgroup-title'), null);
  assert.ok(![...overlay.querySelectorAll('.cmdk-row-title')].some(el => el.textContent === 'Глава 1. Введение'));
  const findBookRow = () => [...overlay.querySelectorAll('.cmdk-row')]
    .find(row => row.querySelector('.cmdk-row-title').textContent === 'N Prokhorenok JavaScript');
  const firstToggle = findBookRow().querySelector('.cmdk-book-toggle');
  assert.ok(firstToggle);
  assert.strictEqual(firstToggle.getAttribute('aria-expanded'), 'false');

  // клик по стрелке раскрывает главы, повторный — сворачивает
  firstToggle.click();
  const subgroup = overlay.querySelector('.cmdk-subgroup-title');
  assert.ok(subgroup);
  assert.strictEqual(subgroup.textContent, 'N Prokhorenok JavaScript → Главы');
  const chapterRow = [...overlay.querySelectorAll('.cmdk-row')]
    .find(row => row.querySelector('.cmdk-row-title').textContent === 'Глава 1. Введение');
  assert.ok(chapterRow);
  assert.ok(chapterRow.classList.contains('cmdk-row-child'));
  assert.strictEqual(chapterRow.querySelector('.cmdk-row-hint').textContent, 'Книга → Глава');
  const secondToggle = findBookRow().querySelector('.cmdk-book-toggle');
  assert.strictEqual(secondToggle.getAttribute('aria-expanded'), 'true');
  secondToggle.click();
  assert.strictEqual(overlay.querySelector('.cmdk-subgroup-title'), null);
  assert.ok(![...overlay.querySelectorAll('.cmdk-row-title')].some(el => el.textContent === 'Глава 1. Введение'));

  // поиск автоматически показывает подходящие главы
  cmdkType(document, document.getElementById('cmdk-input'), 'Функции');
  assert.ok([...overlay.querySelectorAll('.cmdk-row-title')].some(el => el.textContent === 'Глава 2. Функции'));
  app.closeCommandPalette();
});

test('cmdk: книги раскрываются и сворачиваются с клавиатуры (→/←)', () => {
  const { app, document } = createApp();
  app.saveBook({
    id: 'b3', title: 'Книга для стрелок', format: 'txt', createdAt: Date.now(),
    lang: '', langMode: 'read', hasPdf: false,
    chapters: [
      { id: 'c1', title: 'Первая глава', status: 'unread', sections: [] },
      { id: 'c2', title: 'Вторая глава', status: 'unread', sections: [] }
    ],
    finalExam: null, chat: [], doneAt: null
  });
  app.openCommandPalette();
  const overlay = document.getElementById('cmdk');
  const input = document.getElementById('cmdk-input');
  for (let i = 0; i < 100; i++) {
    const sel = overlay.querySelector('.cmdk-row[aria-selected="true"] .cmdk-row-title');
    if (sel && sel.textContent === 'Книга для стрелок') break;
    cmdkKey(document, input, 'ArrowDown');
  }
  let sel = overlay.querySelector('.cmdk-row[aria-selected="true"] .cmdk-row-title');
  assert.strictEqual(sel.textContent, 'Книга для стрелок');

  const rightEv = cmdkKey(document, input, 'ArrowRight');
  assert.ok(rightEv.defaultPrevented);
  assert.ok(overlay.querySelector('.cmdk-subgroup-title'));
  assert.ok([...overlay.querySelectorAll('.cmdk-row-title')].some(el => el.textContent === 'Первая глава'));

  // → на раскрытой книге переводит к первой главе
  cmdkKey(document, input, 'ArrowRight');
  sel = overlay.querySelector('.cmdk-row[aria-selected="true"] .cmdk-row-title');
  assert.strictEqual(sel.textContent, 'Первая глава');

  // ← с главы сворачивает книгу и возвращает выбор на неё
  const leftEv = cmdkKey(document, input, 'ArrowLeft');
  assert.ok(leftEv.defaultPrevented);
  assert.strictEqual(overlay.querySelector('.cmdk-subgroup-title'), null);
  sel = overlay.querySelector('.cmdk-row[aria-selected="true"] .cmdk-row-title');
  assert.strictEqual(sel.textContent, 'Книга для стрелок');
  app.closeCommandPalette();
});

test('cmdk: переключение темы через палитру применяет внешний вид', () => {
  const { app, document, window, sandbox } = createApp();
  sandbox.navigate = () => {};
  app.openCommandPalette();
  let input = document.getElementById('cmdk-input');
  cmdkType(document, input, 'Светлая тема');
  cmdkKey(document, input, 'Enter');
  assert.strictEqual(window.localStorage.getItem('ui_theme'), 'light');
  assert.strictEqual(document.documentElement.dataset.theme, 'light');

  app.openCommandPalette();
  input = document.getElementById('cmdk-input');
  cmdkType(document, input, 'Системная тема');
  cmdkKey(document, input, 'Enter');
  assert.strictEqual(window.localStorage.getItem('ui_theme'), 'system');
  assert.strictEqual(document.documentElement.dataset.theme, undefined);
});
/* ============ Горячие клавиши ============ */
function hkKey(document, target, key, opts = {}) {
  const ev = new document.defaultView.KeyboardEvent('keydown', {
    key, code: opts.code || '', ctrlKey: !!opts.ctrlKey, metaKey: !!opts.metaKey,
    altKey: !!opts.altKey, shiftKey: !!opts.shiftKey, bubbles: true, cancelable: true
  });
  target.dispatchEvent(ev);
  return ev;
}

function hkTick() {
  return new Promise(r => setImmediate(r));
}

test('горячие клавиши: дефолтные комбинации соответствуют таблице', () => {
  const { app } = createApp();
  const bindings = app.getBindings();
  assert.strictEqual(bindings['nav:cmdk'], 'Ctrl+k');
  const sections = ['dashboard', 'practice', 'projects', 'books', 'mistakes', 'profile', 'settings', 'calendar'];
  sections.forEach((_, i) => assert.strictEqual(bindings['nav:section:' + (i + 1)], 'Ctrl+' + (i + 1)));
  assert.strictEqual(bindings['nav:back'], 'Alt+ArrowLeft');
  assert.strictEqual(bindings['nav:forward'], 'Alt+ArrowRight');
  assert.strictEqual(bindings['nav:sidebar'], 'Ctrl+b');
  assert.strictEqual(bindings['nav:help'], 'Ctrl+/');
  assert.strictEqual(bindings['chat:send'], 'Ctrl+Enter');
  assert.strictEqual(bindings['chat:newline'], 'Shift+Enter');
  assert.strictEqual(bindings['chat:cancel'], 'Escape');
  assert.strictEqual(bindings['chat:focus'], 'Alt+c');
  assert.strictEqual(bindings['pomodoro.toggle'], 'Ctrl+Shift+p');
  assert.strictEqual(bindings['pomodoro.focus'], 'Ctrl+Shift+o');
  assert.strictEqual(bindings['pomodoro.skip'], '');
  assert.strictEqual(app.comboLabel('Alt+ArrowLeft'), 'Alt+←');
  assert.strictEqual(app.comboLabel('Ctrl+b'), 'Ctrl+B');

  const help = app.getHotkeyHelp();
  assert.deepStrictEqual([...help.map(s => s.name)], ['Навигация', 'Чат', 'Фокус']);
  assert.ok(help[0].items.some(i => i.id === 'nav:cmdk' && i.reserved));
  assert.deepStrictEqual([...help[1].items.map(i => i.id)], ['chat:send', 'chat:newline', 'chat:cancel', 'chat:focus']);
  assert.deepStrictEqual([...help[2].items.map(i => i.id)], ['pomodoro.toggle', 'pomodoro.focus', 'pomodoro.skip']);
});

test('горячие клавиши: Ctrl+1…7 переключают разделы', () => {
  const { app, document, sandbox } = createApp();
  const calls = [];
  sandbox.navigate = (...args) => calls.push(args);
  const expected = [['dashboard'], ['practice'], ['projects'], ['books'], ['mistakes'], ['profile'], ['settings']];
  expected.forEach((args, i) => {
    const ev = hkKey(document, document.body, String(i + 1), { ctrlKey: true, code: 'Digit' + (i + 1) });
    assert.ok(ev.defaultPrevented, 'комбинация Ctrl+' + (i + 1) + ' обработана');
  });
  assert.deepStrictEqual(calls, expected);
});

test('горячие клавиши: Alt+←/→ листают историю navigate() и обрезают ветку', () => {
  const { app, document } = createApp();
  app.navigate('practice');
  app.navigate('projects');
  assert.ok(document.getElementById('view-projects').classList.contains('active'));

  hkKey(document, document.body, 'ArrowLeft', { altKey: true });
  assert.ok(document.getElementById('view-practice').classList.contains('active'));
  hkKey(document, document.body, 'ArrowLeft', { altKey: true });
  assert.ok(document.getElementById('view-dashboard').classList.contains('active'));
  hkKey(document, document.body, 'ArrowLeft', { altKey: true });
  assert.ok(document.getElementById('view-dashboard').classList.contains('active'), 'раньше начала истории не уходим');

  hkKey(document, document.body, 'ArrowRight', { altKey: true });
  assert.ok(document.getElementById('view-practice').classList.contains('active'));

  app.navigate('books');
  hkKey(document, document.body, 'ArrowRight', { altKey: true });
  assert.ok(document.getElementById('view-books').classList.contains('active'), 'ветка вперёд обрезана');
});

test('горячие клавиши: Ctrl+B сворачивает сайдбар и запоминает состояние', () => {
  const { app, document, window } = createApp();
  const appEl = document.getElementById('app');
  assert.ok(!appEl.classList.contains('sidebar-collapsed'));

  const ev = hkKey(document, document.body, 'b', { ctrlKey: true, code: 'KeyB' });
  assert.ok(ev.defaultPrevented);
  assert.ok(appEl.classList.contains('sidebar-collapsed'));
  assert.strictEqual(window.localStorage.getItem('ui_sidebar_collapsed'), '1');
  assert.ok(!document.getElementById('sidebar-toggle').classList.contains('hidden'));

  hkKey(document, document.body, 'b', { ctrlKey: true, code: 'KeyB' });
  assert.ok(!appEl.classList.contains('sidebar-collapsed'));
  assert.strictEqual(window.localStorage.getItem('ui_sidebar_collapsed'), '0');
});

test('горячие клавиши: Ctrl+/ открывает окно со списком, Esc и повторное нажатие закрывают', () => {
  const { app, document } = createApp();
  const openEv = hkKey(document, document.body, '/', { ctrlKey: true, code: 'Slash' });
  assert.ok(openEv.defaultPrevented);
  const help = document.getElementById('hotkeys-help');
  assert.ok(help);
  assert.strictEqual(help.getAttribute('role'), 'dialog');
  assert.deepStrictEqual([...help.querySelectorAll('.hotkey-help-title')].map(x => x.textContent), ['Навигация', 'Чат', 'Фокус']);
  assert.match(help.textContent, /Ctrl\+1/);
  assert.match(help.textContent, /Ctrl\+Enter/);

  const escEv = hkKey(document, document.body, 'Escape');
  assert.ok(escEv.defaultPrevented);
  assert.ok(!document.getElementById('hotkeys-help'));

  hkKey(document, document.body, '/', { ctrlKey: true, code: 'Slash' });
  assert.ok(document.getElementById('hotkeys-help'));
  hkKey(document, document.body, '/', { ctrlKey: true, code: 'Slash' });
  assert.ok(!document.getElementById('hotkeys-help'));
});

test('горячие клавиши: навигационные комбинации не срабатывают при вводе', () => {
  const { app, document, sandbox } = createApp();
  const calls = [];
  sandbox.navigate = (...args) => calls.push(args);
  const targets = [];
  const input = document.createElement('input');
  const textarea = document.createElement('textarea');
  const select = document.createElement('select');
  const editable = document.createElement('div');
  editable.setAttribute('contenteditable', 'true');
  for (const node of [input, textarea, select, editable]) {
    document.body.appendChild(node);
    targets.push(node);
  }
  for (const node of targets) {
    const ev = hkKey(document, node, '1', { ctrlKey: true, code: 'Digit1' });
    assert.strictEqual(ev.defaultPrevented, false);
  }
  const backEv = hkKey(document, input, 'ArrowLeft', { altKey: true });
  assert.strictEqual(backEv.defaultPrevented, false);
  assert.deepStrictEqual(calls, []);
});

test('горячие клавиши: при открытой палитре и модалке навигация не выполняется', () => {
  const { app, document, sandbox } = createApp();
  const calls = [];
  sandbox.navigate = (...args) => calls.push(args);

  app.openCommandPalette();
  const paletteEv = hkKey(document, document.body, '2', { ctrlKey: true });
  assert.strictEqual(paletteEv.defaultPrevented, false);
  assert.deepStrictEqual(calls, []);
  hkKey(document, document.activeElement, 'Escape');
  assert.ok(!document.getElementById('cmdk'));

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  document.body.appendChild(overlay);
  const modalEv = hkKey(document, document.body, '3', { ctrlKey: true });
  assert.strictEqual(modalEv.defaultPrevented, false);
  assert.deepStrictEqual(calls, []);
  const escEv = hkKey(document, document.body, 'Escape');
  assert.ok(escEv.defaultPrevented);
  assert.ok(!document.querySelector('.modal-overlay'));
});

test('горячие клавиши: на macOS используется metaKey', () => {
  const { app, document, sandbox } = createApp();
  sandbox.hotkeyIsMac = () => true;
  const calls = [];
  sandbox.navigate = (...args) => calls.push(args);
  const metaEv = hkKey(document, document.body, '3', { metaKey: true });
  assert.ok(metaEv.defaultPrevented);
  assert.deepStrictEqual(calls, [['projects']]);
  const ctrlEv = hkKey(document, document.body, '3', { ctrlKey: true });
  assert.strictEqual(ctrlEv.defaultPrevented, false);
  assert.strictEqual(calls.length, 1);
});

test('чат: getActiveChat берёт видимое поле и игнорирует поля в неактивных вьюхах', () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 1);
  app.navigate('discipline', d.id, 'chat');
  const discInput = document.querySelector('[data-chat-input]');
  assert.ok(discInput);
  assert.ok(discInput.closest('.chat-input-row').querySelector('[data-chat-send]'));

  const stray = document.createElement('input');
  stray.setAttribute('data-chat-input', '');
  document.getElementById('view-projects').appendChild(stray);
  const chat = app.getActiveChat();
  assert.strictEqual(chat.input, discInput);
  assert.ok(chat.button);
});

test('чат: Ctrl+Enter отправляет сообщение в чате дисциплины и не дублирует Enter', async () => {
  const { app, document } = createApp(aiResponse('Ответ тьютора'));
  const d = makeDiscipline(app, 1);
  app.navigate('discipline', d.id, 'chat');
  const input = document.querySelector('[data-chat-input]');
  input.value = 'Как учить?';
  const ev = hkKey(document, input, 'Enter', { ctrlKey: true });
  assert.ok(ev.defaultPrevented);
  await hkTick();
  const saved = app.getDiscipline(d.id);
  assert.deepStrictEqual(saved.chat.map(m => m.role), ['user', 'assistant']);
  assert.strictEqual(saved.chat[0].content, 'Как учить?');
  assert.strictEqual(saved.chat[1].content, 'Ответ тьютора');
  assert.strictEqual(input.value, '');
});

test('чат: Shift+Enter не отправляет, обычный Enter отправляет как раньше', async () => {
  const { app, document } = createApp(aiResponse('Ок'));
  const d = makeDiscipline(app, 1);
  app.navigate('discipline', d.id, 'chat');
  const input = document.querySelector('[data-chat-input]');
  input.value = 'Строка';
  hkKey(document, input, 'Enter', { shiftKey: true });
  await hkTick();
  assert.strictEqual(app.getDiscipline(d.id).chat.length, 0);
  assert.strictEqual(input.value, 'Строка');

  hkKey(document, input, 'Enter');
  await hkTick();
  assert.strictEqual(app.getDiscipline(d.id).chat.length, 2);
});

test('чат: Alt+C переводит фокус в поле активного чата', () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 1);
  app.navigate('discipline', d.id, 'chat');
  const input = document.querySelector('[data-chat-input]');
  input.blur();
  const ev = hkKey(document, document.body, 'c', { altKey: true, code: 'KeyC' });
  assert.ok(ev.defaultPrevented);
  assert.strictEqual(document.activeElement, input);
});

test('чат: Ctrl+Enter отправляет в чате проекта и книги', async () => {
  const { app, document, window } = createApp(aiResponse('Ответ'));
  window.localStorage.setItem('projects', JSON.stringify([
    { id: 'p1', name: 'Проект', desc: 'описание', steps: [], chat: [], mentorMode: false, done: false }
  ]));
  app.navigate('project', null, null, null, null, 'p1');
  const pjInput = document.querySelector('[data-chat-input]');
  assert.ok(pjInput);
  pjInput.value = 'Вопрос по проекту';
  hkKey(document, pjInput, 'Enter', { ctrlKey: true });
  await hkTick();
  const project = JSON.parse(window.localStorage.getItem('projects'))[0];
  assert.deepStrictEqual(project.chat.map(m => m.role), ['user', 'assistant']);

  app.saveBook({
    id: 'b1', title: 'Книга', format: 'txt', createdAt: Date.now(), lang: '',
    chapters: [{ id: 'ch1', title: 'Глава', status: 'unread', sections: [] }],
    finalExam: null, chat: [], doneAt: null
  });
  app.navigate('book', null, null, 'b1', 'ch1');
  await hkTick();
  await hkTick();
  const bookInput = document.querySelector('#view-book [data-chat-input]');
  assert.ok(bookInput);
  bookInput.value = 'Вопрос по книге';
  hkKey(document, bookInput, 'Enter', { ctrlKey: true });
  await hkTick();
  const book = app.getBook('b1');
  assert.deepStrictEqual(book.chat.map(m => m.role), ['user', 'assistant']);
});

test('чат: Esc отменяет генерацию, закрывает панель выделения и модальные окна', async () => {
  let aborted = false;
  const { app, document } = createApp((url, opts) => new Promise((resolve, reject) => {
    if (opts && opts.signal) {
      opts.signal.addEventListener('abort', () => {
        aborted = true;
        reject(new Error('aborted'));
      });
    }
  }));
  const d = makeDiscipline(app, 1);
  app.navigate('discipline', d.id, 'chat');
  const input = document.querySelector('[data-chat-input]');
  input.value = 'Долгий вопрос';
  document.querySelector('[data-chat-send]').click();
  await hkTick();
  const escEv = hkKey(document, document.body, 'Escape');
  assert.ok(escEv.defaultPrevented);
  assert.ok(aborted, 'AbortController прервал запрос');

  // панель выделения
  const panel = document.createElement('div');
  panel.className = 'explain-panel';
  document.body.appendChild(panel);
  const bar = document.createElement('div');
  bar.className = 'explain-btn';
  document.body.appendChild(bar);
  hkKey(document, document.body, 'Escape');
  assert.ok(!document.querySelector('.explain-panel'));
  assert.ok(bar.classList.contains('hidden'));
});

test('горячие клавиши: Esc без активных слоёв и генерации ничего не перехватывает', () => {
  const { app, document } = createApp();
  const ev = hkKey(document, document.body, 'Escape');
  assert.strictEqual(ev.defaultPrevented, false);
});

test('настройки: переопределение применяется сразу, сохраняется и отображается', () => {
  const { app, document, window, sandbox } = createApp();
  const calls = [];
  sandbox.navigate = (...args) => calls.push(args);
  const result = app.setBinding('nav:section:2', 'Ctrl+Shift+J');
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.combo, 'Ctrl+Shift+j');
  assert.strictEqual(JSON.parse(window.localStorage.getItem('hotkeys'))['nav:section:2'], 'Ctrl+Shift+j');

  hkKey(document, document.body, '2', { ctrlKey: true });
  assert.deepStrictEqual(calls, [], 'старая комбинация больше не срабатывает');
  const ev = hkKey(document, document.body, 'j', { ctrlKey: true, shiftKey: true, code: 'KeyJ' });
  assert.ok(ev.defaultPrevented);
  assert.deepStrictEqual(calls, [['practice']]);

  app.navigate('settings');
  const row = document.querySelector('[data-action="nav:section:2"]');
  assert.ok(row);
  assert.match(row.textContent, /Ctrl\+Shift\+J/);
});

test('настройки: конфликт блокирует сохранение, явная замена переназначает', () => {
  const { app, window } = createApp();
  const conflict = app.setBinding('nav:section:2', 'Ctrl+1');
  assert.strictEqual(conflict.ok, false);
  assert.strictEqual(conflict.reason, 'conflict');
  assert.strictEqual(conflict.conflictId, 'nav:section:1');
  assert.strictEqual(window.localStorage.getItem('hotkeys'), null);

  const replaced = app.setBinding('nav:section:2', 'Ctrl+1', { replace: true });
  assert.strictEqual(replaced.ok, true);
  assert.strictEqual(replaced.replaced, 'nav:section:1');
  const bindings = app.getBindings();
  assert.strictEqual(bindings['nav:section:2'], 'Ctrl+1');
  assert.strictEqual(bindings['nav:section:1'], '');
});

test('настройки: валидация — модификатор, зарезервированные комбинации и действия', () => {
  const { app } = createApp();
  assert.strictEqual(app.validateHotkeyCombo('nav:sidebar', 'b').reason, 'modifier');
  assert.strictEqual(app.validateHotkeyCombo('nav:sidebar', '').reason, 'invalid');
  assert.strictEqual(app.validateHotkeyCombo('nav:sidebar', 'Escape').reason, 'reserved');
  assert.strictEqual(app.validateHotkeyCombo('nav:sidebar', 'Shift+Enter').reason, 'reserved');
  assert.strictEqual(app.validateHotkeyCombo('nav:sidebar', 'Ctrl+K').reason, 'reserved');
  assert.strictEqual(app.validateHotkeyCombo('nav:cmdk', 'Ctrl+Shift+K').reason, 'reserved');
  assert.strictEqual(app.validateHotkeyCombo('chat:cancel', 'Ctrl+Shift+X').reason, 'reserved');
  assert.strictEqual(app.validateHotkeyCombo('nav:sidebar', 'Ctrl+Shift+B').ok, true);
  assert.strictEqual(app.setBinding('nav:cmdk', 'Ctrl+Shift+K').ok, false);
});

test('настройки: сброс к дефолтам и устойчивость к битому localStorage', () => {
  const { app, window } = createApp();
  app.setBinding('nav:section:2', 'Ctrl+Shift+J');
  app.setBinding('nav:sidebar', 'Ctrl+Shift+B');
  assert.ok(app.resetBinding('nav:sidebar'));
  assert.strictEqual(app.getBindings()['nav:sidebar'], 'Ctrl+b');

  app.resetBindings();
  assert.strictEqual(window.localStorage.getItem('hotkeys'), null);
  assert.strictEqual(app.getBindings()['nav:section:2'], 'Ctrl+2');

  window.localStorage.setItem('hotkeys', '{битый json');
  assert.strictEqual(app.getBindings()['nav:section:2'], 'Ctrl+2');

  window.localStorage.setItem('hotkeys', JSON.stringify({
    'nav:section:2': 'garbage',
    'nav:section:3': 'Ctrl+Shift+Y',
    unknown: 'Ctrl+9'
  }));
  const bindings = app.getBindings();
  assert.strictEqual(bindings['nav:section:2'], 'Ctrl+2');
  assert.strictEqual(bindings['nav:section:3'], 'Ctrl+Shift+y');
  assert.ok(!('unknown' in bindings));
});

test('настройки: редактор комбинации перехватывает нажатие и сохраняет без перезапуска', () => {
  const { app, document, window } = createApp();
  app.navigate('settings');
  const row = document.querySelector('[data-action="nav:sidebar"]');
  row.querySelector('.hotkey-edit').click();
  const modal = document.getElementById('hotkey-record-modal');
  assert.ok(modal);

  hkKey(document, document.body, 'k', { ctrlKey: true, shiftKey: true, code: 'KeyK' });
  assert.match(modal.querySelector('.hotkey-capture').textContent, /Ctrl\+Shift\+K/);
  const saveBtn = modal.querySelector('.hotkey-record-save');
  assert.strictEqual(saveBtn.disabled, false);
  saveBtn.click();

  assert.ok(!document.getElementById('hotkey-record-modal'));
  assert.strictEqual(app.getBindings()['nav:sidebar'], 'Ctrl+Shift+k');
  assert.match(document.querySelector('[data-action="nav:sidebar"]').textContent, /Ctrl\+Shift\+K/);
  assert.ok(window.localStorage.getItem('hotkeys'));
});

test('настройки: редактор показывает конфликт и предлагает замену', () => {
  const { app, document } = createApp();
  app.navigate('settings');
  document.querySelector('[data-action="nav:section:2"] .hotkey-edit').click();
  const modal = document.getElementById('hotkey-record-modal');
  hkKey(document, document.body, '1', { ctrlKey: true, code: 'Digit1' });
  const saveBtn = modal.querySelector('.hotkey-record-save');
  const replaceBtn = modal.querySelector('.hotkey-record-replace');
  assert.match(modal.querySelector('.hotkey-record-msg').textContent, /занята/i);
  assert.strictEqual(saveBtn.disabled, true);
  assert.ok(!replaceBtn.classList.contains('hidden'));

  replaceBtn.click();
  assert.ok(!document.getElementById('hotkey-record-modal'));
  const bindings = app.getBindings();
  assert.strictEqual(bindings['nav:section:2'], 'Ctrl+1');
  assert.strictEqual(bindings['nav:section:1'], '');
});

test('настройки: кнопка «Сбросить всё к дефолтам» возвращает стандартные комбинации', () => {
  const { app, document, window } = createApp();
  app.setBinding('nav:section:2', 'Ctrl+Shift+J');
  app.navigate('settings');
  const resetBtn = document.getElementById('hotkeys-reset');
  assert.ok(resetBtn);
  resetBtn.click();
  const confirm = document.querySelector('.modal-overlay .modal-yes');
  assert.ok(confirm);
  confirm.click();
  assert.strictEqual(window.localStorage.getItem('hotkeys'), null);
  assert.strictEqual(app.getBindings()['nav:section:2'], 'Ctrl+2');
  assert.match(document.querySelector('[data-action="nav:section:2"]').textContent, /Ctrl\+2/);
});

test('бэкап: переопределения hotkeys экспортируются и импортируются, старый бэкап даёт дефолты', async () => {
  const { app, blobs } = createApp();
  app.setBinding('nav:section:2', 'Ctrl+Shift+J');
  app.exportBackup();
  const backup = JSON.parse(await blobs[blobs.length - 1].text());
  assert.strictEqual(backup.hotkeys['nav:section:2'], 'Ctrl+Shift+j');

  const fresh = createApp();
  await fresh.app.importBackup(backup);
  assert.strictEqual(fresh.app.getBindings()['nav:section:2'], 'Ctrl+Shift+j');

  const legacy = JSON.parse(JSON.stringify(backup));
  delete legacy.hotkeys;
  const old = createApp();
  await old.app.importBackup(legacy);
  assert.strictEqual(old.app.getBindings()['nav:section:2'], 'Ctrl+2');
});

test('горячие клавиши: окно помощи и подсказки показывают пользовательские комбинации', () => {
  const { app, document } = createApp();
  app.setBinding('nav:sidebar', 'Ctrl+Shift+B');
  app.setBinding('chat:send', 'Ctrl+Shift+Enter');
  app.openHotkeyHelp();
  const text = document.getElementById('hotkeys-help').textContent;
  assert.match(text, /Ctrl\+Shift\+B/);
  assert.match(text, /Ctrl\+Shift\+Enter/);
  app.closeHotkeyHelp();

  app.navigate('dashboard');
  assert.strictEqual(document.getElementById('nav-dashboard').title, 'Сегодня (Ctrl+1)');
  const d = makeDiscipline(app, 1);
  app.navigate('discipline', d.id, 'chat');
  assert.strictEqual(document.querySelector('[data-chat-send]').title, 'Отправить (Ctrl+Shift+Enter)');
});

test('расход ИИ: карточка дашборда, секция настроек и команда палитры', () => {
  const { app, document } = createApp();
  app.navigate('dashboard');
  let root = document.getElementById('view-dashboard');
  assert.strictEqual(root.querySelector('.usage-card'), null);

  app.recordUsage({ role: 'chat', model: 'gpt-4o-mini', promptTokens: 1000, completionTokens: 500, totalTokens: 1500 });
  app.saveUsageBudget({ dayTokens: 3000, action: 'warn' });
  app.renderDashboard();
  const card = root.querySelector('.usage-card');
  assert.ok(card);
  assert.match(card.textContent, /Расход ИИ/);
  assert.match(card.textContent, /1[\s\u00a0]?500|1,5k/);
  assert.ok(card.innerHTML.includes('width:50%'));

  card.click();
  assert.strictEqual(document.getElementById('view-settings').classList.contains('active'), true);
  assert.ok(document.getElementById('usage-day-tokens'));
  assert.strictEqual(document.getElementById('usage-day-tokens').value, '3000');
  assert.strictEqual(document.getElementById('usage-action').value, 'warn');
  assert.ok(document.querySelector('.usage-table'));
  assert.ok(document.getElementById('usage-reset'));
  assert.ok(document.getElementById('usage-prices-save'));

  const ids = app.buildCommands().map(c => c.id);
  assert.ok(ids.includes('action:chat-summarize'));
  assert.ok(app.filterCommands('сжать историю').some(c => c.id === 'action:chat-summarize'));
});

/* ============ Дашборд: «Сделай сейчас», «Победы дня», «Вечерний итог» ============ */
function dashDayKey(ts) {
  const d = new Date(ts);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function createDashApp(extraStorage = {}) {
  const today = dashDayKey(Date.now());
  return createApp(undefined, {
    localStorage: { dashboard_evening_summary: today, ...extraStorage }
  });
}

test('dashboard: «Сделай сейчас» ранжирует SRS → этап на сегодня → шаг', () => {
  const { app, sandbox } = createDashApp();
  const now = new Date(2026, 0, 15, 19, 0, 0).getTime();
  sandbox.calendarToday = () => now;
  sandbox.pomodoroNow = () => now;

  const d = makeDiscipline(app, 3);
  const fresh = app.getDiscipline(d.id);
  fresh.settings.lockStages = false;
  fresh.plan.items.forEach((item, i) => { item.dueDate = now + i * 86400000; item.status = 'pending'; item.completedAt = null; });
  app.saveDiscipline(fresh);
  app.store_mistakes.entries = [{
    id: 'm_dash', topic: 'Алгебра', normTopic: 'алгебра', qNorm: 'q', resolvedAt: null,
    srs: { stage: 0, reps: 0, dueAt: now - 1000 }
  }];

  const actions = app.buildNowActions(now);
  assert.strictEqual(actions.map(a => a.id).join(','), 'srs,stage-due,stage-step');
  assert.match(actions[0].text, /Повторить: Алгебра/);
  assert.match(actions[1].text, /срок сегодня/);
  assert.match(actions[2].text, /шаг «Материал»/);
  assert.strictEqual(actions.length, 3);
});

test('dashboard: без SRS первым идёт этап, этап не дублируется шагом', () => {
  const { app, sandbox } = createDashApp();
  const now = new Date(2026, 0, 16, 12, 0, 0).getTime();
  sandbox.calendarToday = () => now;
  sandbox.pomodoroNow = () => now;

  const d = makeDiscipline(app, 2);
  const fresh = app.getDiscipline(d.id);
  fresh.settings.lockStages = false;
  fresh.plan.items[0].dueDate = now;
  fresh.plan.items[1].dueDate = now + 86400000;
  app.saveDiscipline(fresh);
  app.store_mistakes.entries = [];

  const actions = app.buildNowActions(now);
  assert.strictEqual(actions[0].id, 'stage-due');
  assert.strictEqual(actions.filter(a => a.id === 'stage-step').length, 1);
  assert.ok(!/Тема 1/.test(actions.find(a => a.id === 'stage-step').text), 'этап со сроком сегодня не повторяется');
  assert.ok(actions.length <= 3);
});

test('dashboard: пустые источники — карточка «Сделай сейчас» не рендерится', () => {
  const { app, sandbox, document, window } = createDashApp();
  const now = new Date(2026, 0, 17, 12, 0, 0).getTime();
  sandbox.calendarToday = () => now;
  sandbox.pomodoroNow = () => now;
  window.localStorage.setItem('pomodoro_settings', JSON.stringify({ dailyGoalSessions: 1 }));
  window.localStorage.setItem('pomodoro_sessions', JSON.stringify([{
    id: 's_done', mode: 'focus', startedAt: now - 25 * 60000, endedAt: now,
    plannedSec: 1500, actualSec: 1500, completed: true, interruptions: 0
  }]));

  assert.strictEqual(app.buildNowActions(now).length, 0);
  app.renderDashboard();
  assert.ok(!document.getElementById('view-dashboard').textContent.includes('Сделай сейчас'));
  const emptyWins = app.renderWinsCard({ stages: 0, cards: 0, reviews: 0, focusMin: 0, empty: true });
  assert.match(emptyWins.textContent, /День только начинается/);
});

test('dashboard: «Победы дня» показывает счётчики и тост при переходе 0 → >0', () => {
  const { app, sandbox, document } = createDashApp();
  const now = new Date(2026, 0, 18, 12, 0, 0).getTime();
  sandbox.calendarToday = () => now;
  sandbox.pomodoroNow = () => now;

  app.renderDashboard(); // базовый снимок нулей
  app.recordDailyCount('card', 1);
  app.renderDashboard();

  const root = document.getElementById('view-dashboard');
  assert.match(root.textContent, /Победы дня/);
  assert.match(root.textContent, /Карточки:\s*1/);
  assert.match(document.body.textContent, /Победа: карточки/);
  assert.strictEqual((document.body.textContent.match(/Победа: карточки/g) || []).length, 1, 'тост один раз за день');

  app.renderDashboard();
  assert.strictEqual((document.body.textContent.match(/Победа: карточки/g) || []).length, 1);
});

test('dashboard: вечерний итог до 18:00 не показывается, после 18:00 — один раз', () => {
  const { app, sandbox, document, window } = createDashApp();
  const morning = new Date(2026, 0, 19, 10, 0, 0).getTime();
  sandbox.calendarToday = () => morning;
  app.renderDashboard();
  assert.ok(!document.getElementById('dashboard-evening-inline'));

  const evening = new Date(2026, 0, 19, 19, 0, 0).getTime();
  sandbox.calendarToday = () => evening;
  window.localStorage.removeItem('dashboard_evening_summary');
  app.renderDashboard();
  const card = document.getElementById('dashboard-evening-inline');
  assert.ok(card, 'итог показан после 18:00');
  assert.match(card.textContent, /Сегодня: 0 этапов/);

  card.querySelector('[data-evening-close]').click();
  assert.strictEqual(app.getEveningSummaryDate(), '2026-01-19');
  app.renderDashboard();
  assert.ok(!document.getElementById('dashboard-evening-inline'), 'повторно в тот же день не показывается');
});

test('dashboard: ручная кнопка «Итог дня» работает всегда и не меняет флаг', () => {
  const { app, sandbox, document, window } = createDashApp();
  const now = new Date(2026, 0, 20, 10, 0, 0).getTime();
  sandbox.calendarToday = () => now;
  const before = window.localStorage.getItem('dashboard_evening_summary');
  app.renderDashboard();
  document.getElementById('dash-evening-btn').click();
  const overlay = document.querySelector('.modal-overlay');
  assert.ok(overlay);
  assert.match(overlay.textContent, /Итог дня/);
  overlay.querySelector('[data-evening-close]').click();
  assert.ok(!document.querySelector('.modal-overlay'));
  assert.strictEqual(window.localStorage.getItem('dashboard_evening_summary'), before);
});

test('dashboard: «Завтра» выбирает ошибку, затем этап, затем свободный день', () => {
  const { app, sandbox } = createDashApp();
  const now = new Date(2026, 0, 21, 19, 0, 0).getTime();
  sandbox.calendarToday = () => now;
  app.store_mistakes.entries = [{
    id: 'm_tomorrow', topic: 'Пределы', normTopic: 'пределы', qNorm: 'q', resolvedAt: null,
    srs: { stage: 0, reps: 0, dueAt: new Date(2026, 0, 22, 10, 0, 0).getTime() }
  }];
  assert.match(app.getEveningSummary(now).tomorrowText, /повторение по теме «Пределы»/);

  app.store_mistakes.entries = [];
  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  fresh.plan.items[0].dueDate = new Date(2026, 0, 23, 12, 0, 0).getTime();
  app.saveDiscipline(fresh);
  assert.match(app.getEveningSummary(now).tomorrowText, /этап «Тема 1»/);

  fresh.plan.items[0].status = 'done';
  fresh.plan.items[0].completedAt = now;
  app.saveDiscipline(fresh);
  assert.match(app.getEveningSummary(now).tomorrowText, /свободный день/);
});test('празднование: этап закрыт — тост и конфетти, reduced-motion и исключения не ломают', () => {
  const { app, window, document } = createDashApp();
  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  const item = fresh.plan.items[0];
  item.status = 'done';
  item.score = '1/1';
  item.attempts = 1;
  item.completedAt = Date.now();
  app.saveDiscipline(fresh);

  app.onStageCompleted(fresh, item);
  assert.match(document.body.textContent, /Этап закрыт!/);
  assert.strictEqual(document.querySelectorAll('.confetti-piece').length, 24);

  window.matchMedia = () => ({ matches: true });
  const before = document.querySelectorAll('.confetti-layer').length;
  app.fireConfetti();
  assert.strictEqual(document.querySelectorAll('.confetti-layer').length, before, 'reduced-motion отключает частицы');

  window.matchMedia = () => { throw new Error('matchMedia сломан'); };
  assert.doesNotThrow(() => app.onStageCompleted(fresh, item));
});

test('бэкап: дневные логи и флаг итога экспортируются и импортируются', async () => {
  const { app, sandbox, window, blobs } = createDashApp();
  const now = new Date(2026, 0, 24, 12, 0, 0).getTime();
  sandbox.calendarToday = () => now;
  app.recordDailyCount('review', 2);
  app.recordDailyCount('card', 3);
  app.markEveningSummaryShown('2026-01-24');

  await app.exportBackup();
  const backup = JSON.parse(await blobs[blobs.length - 1].text());
  assert.deepStrictEqual(backup.reviewLog, { '2026-01-24': 2 });
  assert.deepStrictEqual(backup.cardsLog, { '2026-01-24': 3 });
  assert.strictEqual(backup.dashboardEveningSummary, '2026-01-24');

  const fresh = createDashApp();
  fresh.sandbox.calendarToday = () => now;
  await fresh.app.importBackup(backup);
  assert.strictEqual(fresh.app.getReviewsToday(), 2);
  assert.strictEqual(fresh.app.getCardsToday(), 3);
  assert.strictEqual(fresh.app.getEveningSummaryDate(), '2026-01-24');

  const oldBackup = { ...backup };
  delete oldBackup.reviewLog;
  delete oldBackup.cardsLog;
  delete oldBackup.dashboardEveningSummary;
  await fresh.app.importBackup(oldBackup);
  assert.strictEqual(JSON.stringify(fresh.app.getDailyLog('review')), '{}');
  assert.strictEqual(JSON.stringify(fresh.app.getDailyLog('card')), '{}');
  assert.strictEqual(fresh.app.getEveningSummaryDate(), '');
  assert.strictEqual(fresh.window.localStorage.getItem('review_log'), '{}');
});

test('бэкап: битый JSON дневных логов не ломает геттеры', () => {
  const { app, window } = createDashApp();
  window.localStorage.setItem('review_log', '{битый');
  window.localStorage.setItem('cards_log', 'не json');
  assert.strictEqual(JSON.stringify(app.getDailyLog('review')), '{}');
  assert.strictEqual(app.getReviewsToday(), 0);
  assert.strictEqual(app.getCardsToday(), 0);
  assert.strictEqual(JSON.stringify(app.sanitizeDailyLog(null)), '{}');
});
test('dashboard: клик по шагу открывает нужный этап и шаг после перехода', () => {
  const { app, sandbox, document } = createDashApp();
  const now = new Date(2026, 0, 25, 12, 0, 0).getTime();
  sandbox.calendarToday = () => now;
  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  fresh.settings.lockStages = false;
  fresh.plan.items[0].lesson = { material: true, tasks: true, cards: false };
  fresh.plan.items[0].cardsData = [{ front: 'Вопрос', back: 'Ответ' }];
  app.saveDiscipline(fresh);

  app.requestStageOpen(d.id, fresh.plan.items[0].id, 'cards');
  app.navigate('discipline', d.id, 'plan');
  const stage = document.querySelector('[data-stage-id="item_0"]');
  assert.ok(stage);
  assert.ok(!stage.querySelector('.lesson-workspace').classList.contains('hidden'));
  assert.strictEqual(stage.querySelectorAll('.flashcard').length, 1);
});
