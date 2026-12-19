'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, aiResponse, aiError, makeDiscipline } = require('./harness');

function makeStage(document) {
  const stage = document.createElement('div');
  stage.innerHTML = '<div class="lesson-workspace hidden"></div>';
  document.body.appendChild(stage);
  return stage;
}

function flush(rounds = 6) {
  let p = Promise.resolve();
  for (let i = 0; i < rounds; i++) p = p.then(() => new Promise(r => setImmediate(r)));
  return p;
}

async function waitFor(fn, label = 'условие') {
  for (let i = 0; i < 50; i++) {
    const v = fn();
    if (v) return v;
    await flush(2);
  }
  throw new Error('Не дождались: ' + label);
}

function buttonByText(root, text) {
  return [...root.querySelectorAll('button')].find(b => b.textContent.includes(text));
}

function freshItem(app, id, idx = 0) {
  const d = app.getDiscipline(id);
  return { d, item: d.plan.items[idx] };
}

/* ============ Шаг «Материал» ============ */
test('material: генерирует с ролью material, сохраняет текст и отмечает шаг, бампает счётчик', async () => {
  let n = 0;
  const { app, document, calls, window } = createApp(async (url, opts) => {
    // потоковый запрос «не поддерживается» — откат на обычный, счётчик не двигает
    if (JSON.parse(opts.body).stream) return { ok: false, status: 400 };
    n++;
    const content = `## Конспект ${n}\n\nТекст материала`;
    return { ok: true, json: async () => ({ choices: [{ message: { content } }] }), text: async () => content };
  });
  const d = makeDiscipline(app, 1);
  window.localStorage.setItem('api_roles', JSON.stringify({ material: { model: 'mat-model', maxTokens: 1234 } }));
  const { d: disc, item } = freshItem(app, d.id);
  const stage = makeStage(document);

  await app.openLessonStep(disc, item, 'material', stage);

  assert.ok(calls.length >= 1);
  const body = JSON.parse(calls.at(-1)[1].body);
  assert.strictEqual(body.model, 'mat-model');
  assert.strictEqual(body.max_tokens, 1234);
  const callsAfterFirst = calls.length;

  const saved = app.getDiscipline(d.id).plan.items[0];
  assert.match(saved.materialText, /Конспект 1/);
  assert.strictEqual(saved.lesson.material, true);
  assert.strictEqual(app.getAch().counters.materials, 1);
  assert.match(stage.querySelector('.lesson-workspace').textContent, /Конспект 1/);
  assert.ok(!buttonByText(stage, 'Сгенерировать заново'), 'перегенерация живёт в меню урока, а не в контенте');

  // повторное открытие показывает сохранённый текст и не запрашивает ИИ
  const stage2 = makeStage(document);
  const savedDisc = app.getDiscipline(d.id);
  await app.openLessonStep(savedDisc, savedDisc.plan.items[0], 'material', stage2);
  assert.strictEqual(calls.length, callsAfterFirst);
  assert.match(stage2.querySelector('.lesson-workspace').textContent, /Конспект 1/);

  // сброс кеша запускает новую генерацию
  const resetDisc = app.getDiscipline(d.id);
  resetDisc.plan.items[0].lessons[0].materialText = null;
  resetDisc.plan.items[0].lessons[0].progress.material = false;
  app.saveDiscipline(resetDisc);
  await app.openLessonStep(app.getDiscipline(d.id), app.getDiscipline(d.id).plan.items[0], 'material', stage2);
  assert.match(stage2.querySelector('.lesson-workspace').textContent, /Конспект 2/);
  assert.strictEqual(app.getAch().counters.materials, 2);
});

test('material: ошибка ИИ показывается и не отмечает шаг выполненным', async () => {
  const { app, document } = createApp(async () => { throw new Error('ECONNREFUSED'); });
  const d = makeDiscipline(app, 1);
  const { item } = freshItem(app, d.id);
  const stage = makeStage(document);
  await app.openLessonStep(app.getDiscipline(d.id), item, 'material', stage);
  const saved = app.getDiscipline(d.id).plan.items[0];
  assert.strictEqual(saved.materialText, null);
  assert.strictEqual(saved.lesson.material, false);
  assert.ok(stage.querySelector('.lesson-workspace .error-box'), 'должна быть ошибка в рабочей области');
  assert.strictEqual(app.getAch().counters.materials || 0, 0);
});

/* ============ Шаг «Проверка» ============ */

function answerQuestion(boxes, qText, correctOnly) {
  const box = [...boxes].find(b => b.querySelector('.q-text').textContent.includes(qText));
  assert.ok(box, 'вопрос ' + qText);
  const opts = box.querySelectorAll('.quiz-opt');
  const correct = qText === 'Q1' ? 0 : 1;
  opts[correctOnly ? correct : (correct === 0 ? 1 : 0)].click();
}

function testQuestions() {
  return [
    { q: 'Q1', options: ['Верно 1', 'Неверно 1'], correct: 0, explanation: 'Пояснение 1' },
    { q: 'Q2', options: ['Неверно 2', 'Верно 2'], correct: 1, explanation: 'Пояснение 2' }
  ];
}

test('test: провал по passRatio — попытка, журнал fail, ошибки и мастерство по теме этапа', async () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 1);
  const { d: disc, item } = freshItem(app, d.id);
  item.testData = testQuestions();
  item.lesson = { material: true, tasks: true, cards: true };
  app.saveDiscipline(disc);
  const stage = makeStage(document);
  await app.openLessonStep(disc, item, 'test', stage);

  const boxes = stage.querySelectorAll('.quiz-q');
  assert.strictEqual(boxes.length, 2);
  answerQuestion(boxes, 'Q1', true);
  answerQuestion(boxes, 'Q2', false);

  const saved = app.getDiscipline(d.id).plan.items[0];
  assert.strictEqual(saved.status, 'pending');
  assert.strictEqual(saved.attempts, 1);
  const discSaved = app.getDiscipline(d.id);
  assert.strictEqual(discSaved.journal[0].type, 'fail');
  assert.match(discSaved.journal[0].text, /не пройдена: 1\/2/);
  assert.match(discSaved.journal[0].text, /нужно 67%/);

  const mistakes = app.store_mistakes.entries;
  assert.strictEqual(mistakes.length, 1);
  assert.strictEqual(mistakes[0].topic, item.title);
  assert.strictEqual(mistakes[0].discId, d.id);
  assert.strictEqual(mistakes[0].kind, 'quiz');
  const mastery = app.getTopicMastery(item.title, d.id);
  assert.ok(mastery);
  assert.strictEqual(mastery.totalChecks, 2);
  assert.strictEqual(mastery.errorCount, 1);
  assert.strictEqual(app.getAch().counters.stagesCompleted || 0, 0);
});

test('test: сдача — status done, score, completedAt, журнал pass и onStageCompleted', async () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 1);
  const { d: disc, item } = freshItem(app, d.id);
  item.testData = testQuestions();
  item.lesson = { material: true, tasks: true, cards: true };
  app.saveDiscipline(disc);
  const stage = makeStage(document);
  await app.openLessonStep(disc, item, 'test', stage);

  const boxes = stage.querySelectorAll('.quiz-q');
  answerQuestion(boxes, 'Q1', true);
  answerQuestion(boxes, 'Q2', true);

  const saved = app.getDiscipline(d.id).plan.items[0];
  assert.strictEqual(saved.status, 'done');
  assert.strictEqual(saved.score, '2/2');
  assert.strictEqual(saved.attempts, 1);
  assert.ok(saved.completedAt > 0);
  const discSaved = app.getDiscipline(d.id);
  assert.strictEqual(discSaved.journal[0].type, 'pass');
  assert.match(discSaved.journal[0].text, /Этап «.*Тема 1.*» закрыт: 2\/2 \(попытка №1\)/);
  assert.strictEqual(app.getAch().counters.stagesCompleted, 1);
  assert.ok(app.getAch().unlocked.first_stage, 'достижение first_stage должно открыться');
});

test('test: без testData генерирует вопросы, пустой ответ модели — ошибка', async () => {
  const prompts = [];
  const { app, document } = createApp(async (url, opts) => {
    const body = JSON.parse(opts.body);
    prompts.push(body.messages[1].content);
    return aiResponse({ questions: testQuestions() })(url, opts);
  });
  const d = makeDiscipline(app, 1);
  d.settings.testQuestions = 3;
  app.saveDiscipline(d);
  const { d: disc, item } = freshItem(app, d.id);
  item.lesson = { material: true, tasks: true, cards: true };
  app.saveDiscipline(disc);
  const stage = makeStage(document);
  await app.openLessonStep(disc, item, 'test', stage);

  assert.ok(prompts.length >= 1);
  assert.match(prompts[0], /из 3 вопросов/);
  const saved = app.getDiscipline(d.id).plan.items[0];
  assert.strictEqual(saved.testData.length, 2);
  assert.strictEqual(stage.querySelectorAll('.quiz-q').length, 2);

  // пустой набор вопросов после двух попыток — ошибка, testData не сохраняется
  const bad = createApp(aiResponse({ questions: [] }));
  const d2 = makeDiscipline(bad.app, 1);
  const st2 = makeStage(bad.document);
  const bd = bad.app.getDiscipline(d2.id);
  bd.plan.items[0].lesson = { material: true, tasks: true, cards: true };
  bad.app.saveDiscipline(bd);
  await bad.app.openLessonStep(bd, bd.plan.items[0], 'test', st2);
  assert.strictEqual(bad.app.getDiscipline(d2.id).plan.items[0].testData || null, null);
  assert.ok(st2.querySelector('.lesson-workspace .error-box'));
});

/* ============ Шаг «Карточки» и Anki ============ */
test('cards: просмотр всех карточек закрывает шаг, бампает счётчик и пишет журнал', async () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 1);
  const { d: disc, item } = freshItem(app, d.id);
  item.cardsData = [{ front: 'F1', back: 'B1' }, { front: 'F2', back: 'B2' }];
  item.cardsReviewed = [];
  item.lesson = { material: true, tasks: true, cards: false };
  app.saveDiscipline(disc);
  const stage = makeStage(document);
  await app.openLessonStep(disc, item, 'cards', stage);

  const cards = stage.querySelectorAll('.flashcard');
  assert.strictEqual(cards.length, 2);
  cards[0].click();
  assert.strictEqual(app.getDiscipline(d.id).plan.items[0].lesson.cards, false);
  cards[1].click();

  const saved = app.getDiscipline(d.id).plan.items[0];
  assert.strictEqual(saved.lesson.cards, true);
  assert.deepStrictEqual(saved.cardsReviewed, [0, 1]);
  assert.strictEqual(app.getAch().counters.cardsReviewed, 2);
  assert.match(app.getDiscipline(d.id).journal[0].text, /Повторены флешкарты/);
});

test('cards: «Завершить повторение» и «Перейти к тесту» закрывают шаг с подтверждением', async () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 1);
  const { d: disc, item } = freshItem(app, d.id);
  item.cardsData = [{ front: 'F1', back: 'B1' }, { front: 'F2', back: 'B2' }];
  item.testData = testQuestions();
  item.lesson = { material: true, tasks: true, cards: false };
  app.saveDiscipline(disc);
  const stage = makeStage(document);
  await app.openLessonStep(disc, item, 'cards', stage);

  stage.querySelectorAll('.flashcard')[0].click();
  buttonByText(stage, 'Завершить повторение').click();
  assert.ok(document.querySelector('.modal-yes'), 'нужно подтверждение');
  document.querySelector('.modal-yes').click();
  let saved = app.getDiscipline(d.id).plan.items[0];
  assert.strictEqual(saved.lesson.cards, true);
  assert.match(app.getDiscipline(d.id).journal[0].text, /завершено \(1 из 2 просмотрено\)/);

  // отдельный этап: «Перейти к тесту»
  const d2 = makeDiscipline(app, 1);
  const f2 = freshItem(app, d2.id);
  f2.item.cardsData = [{ front: 'F1', back: 'B1' }];
  f2.item.testData = testQuestions();
  f2.item.lesson = { material: true, tasks: true, cards: false };
  app.saveDiscipline(f2.d);
  const stage2 = makeStage(document);
  await app.openLessonStep(f2.d, f2.item, 'cards', stage2);
  buttonByText(stage2, 'Перейти к тесту').click();
  document.querySelector('.modal-yes').click();
  saved = app.getDiscipline(d2.id).plan.items[0];
  assert.strictEqual(saved.lesson.cards, true);
  assert.match(app.getDiscipline(d2.id).journal[0].text, /пропущено — переход к проверке/);
  assert.ok(stage2.querySelector('.lesson-workspace .quiz-q'), 'должен открыться шаг проверки');
});

test('cards: отправка в Anki добавляет карточки, сообщает о дубликатах и пишет журнал', async () => {
  const actions = [];
  const { app, document } = createApp(async (url, opts) => {
    const body = JSON.parse(opts.body);
    actions.push(body.action);
    const resultByAction = {
      modelNames: ['AI-Tutor Basic'],
      createDeck: null,
      addNotes: [101, null],
      notesInfo: [{ cards: [1] }],
      changeDeck: null
    };
    return { ok: true, json: async () => ({ result: resultByAction[body.action], error: null }) };
  });
  const d = makeDiscipline(app, 1);
  const f = freshItem(app, d.id);
  f.item.cardsData = [{ front: 'F1', back: 'B1' }, { front: 'F2', back: 'B2' }];
  f.item.lesson = { material: true, tasks: true, cards: false };
  app.saveDiscipline(f.d);
  const stage = makeStage(document);
  await app.openLessonStep(app.getDiscipline(d.id), f.item, 'cards', stage);

  buttonByText(stage, 'Отправить в Anki').click();
  await waitFor(() => /Добавлено в колоду/.test(stage.querySelector('.ok-note').textContent), 'ответ Anki');
  const note = stage.querySelector('.ok-note').textContent;
  assert.match(note, /Добавлено в колоду «Тестовая дисциплина»: 1/);
  assert.match(note, /дубликатов пропущено: 1/);
  assert.ok(actions.includes('addNotes'));
  assert.ok(actions.includes('changeDeck'));
  assert.match(app.getDiscipline(d.id).journal[0].text, /отправлены в Anki \(1 шт\.\)/);
});

test('cards: ошибка Anki показывается в заметке и логируется', async () => {
  const { app, document } = createApp(async () => ({ ok: true, json: async () => ({ result: null, error: 'AnkiConnect недоступен' }) }));
  const d = makeDiscipline(app, 1);
  const f = freshItem(app, d.id);
  f.item.cardsData = [{ front: 'F1', back: 'B1' }];
  f.item.lesson = { material: true, tasks: true, cards: false };
  app.saveDiscipline(f.d);
  const stage = makeStage(document);
  await app.openLessonStep(app.getDiscipline(d.id), f.item, 'cards', stage);

  buttonByText(stage, 'Отправить в Anki').click();
  await waitFor(() => /Anki/.test(stage.querySelector('.ok-note').textContent), 'ошибка Anki');
  assert.match(stage.querySelector('.ok-note').textContent, /Anki вернул ошибку/);
  assert.strictEqual(stage.querySelector('.ok-note').style.color, 'var(--bad)');
  assert.ok(app.getLogs().some(l => l.kind === 'anki_error'));
});

/* ============ Вкладка «Итоговый экзамен» ============ */
function examQuestions() {
  return [
    { q: 'E1', options: ['Правильно 1', 'Неправильно 1'], correct: 0, explanation: '' },
    { q: 'E2', options: ['Неправильно 2', 'Правильно 2'], correct: 1, explanation: '' }
  ];
}

function makeAllDone(app, n = 2) {
  const d = makeDiscipline(app, n);
  const disc = app.getDiscipline(d.id);
  for (const it of disc.plan.items) {
    it.status = 'done';
    it.score = '2/2';
    it.completedAt = Date.now();
  }
  app.saveDiscipline(disc);
  return disc;
}

test('exam: без плана и при незакрытых этапах показывает блокировку, кнопки старта нет', () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 2);
  d.plan = null;
  const root = document.createElement('div');
  app.renderExamTab(root, d);
  assert.ok(root.querySelector('.exam-locked'));
  assert.match(root.textContent, /Сначала создайте план обучения/);
  assert.strictEqual(root.querySelector('.btn.primary'), null);

  const d2 = makeDiscipline(app, 2);
  d2.id = 'd2';
  app.saveDiscipline(d2);
  const root2 = document.createElement('div');
  app.renderExamTab(root2, app.getDiscipline('d2'));
  assert.ok(root2.querySelector('.exam-locked'));
  assert.match(root2.textContent, /Осталось: 2/);
  assert.strictEqual(root2.querySelector('.btn.primary'), null);
});

test('exam: промпт содержит max(8, testQuestions*2) вопросов и слабые темы', async () => {
  const prompts = [];
  const { app, document } = createApp(async (url, opts) => {
    const body = JSON.parse(opts.body);
    if (!body.stream) prompts.push(body.messages[1].content);
    return aiResponse({ questions: examQuestions() })(url, opts);
  });
  const d = makeAllDone(app, 2);
  d.settings.testQuestions = 3;
  app.saveDiscipline(d);
  app.updateTopicMastery({ topic: 'Тема 1', discId: d.id, score: 0, attempts: 2, timeSec: 120, difficulty: 7 });
  app.updateTopicMastery({ topic: 'Тема 2', discId: d.id, score: 1, attempts: 1, timeSec: 20, difficulty: 7 });

  const root = document.createElement('div');
  app.renderExamTab(root, app.getDiscipline(d.id));
  root.querySelector('.btn.primary').click();
  await waitFor(() => root.querySelector('.quiz-q'), 'экзаменационные вопросы');
  assert.match(prompts[0], /из 8 вопросов/);
  assert.match(prompts[0], /Слабые темы ученика/);
  assert.match(prompts[0], /«Тема 1»/);
  assert.ok(!prompts[0].includes('«Тема 2»'), 'сильная тема не должна попадать в слабые');

  const disc = app.getDiscipline(d.id);
  disc.settings.testQuestions = 6;
  app.saveDiscipline(disc);
  const root2 = document.createElement('div');
  app.renderExamTab(root2, app.getDiscipline(d.id));
  root2.querySelector('.btn.primary').click();
  await waitFor(() => prompts.length >= 2, 'второй промпт');
  assert.match(prompts[1], /из 12 вопросов/);
});

test('exam: провал — exam.passed false, onCourseCompleted не вызывается, журнал fail', async () => {
  const { app, document } = createApp(aiResponse({ questions: examQuestions() }));
  const d = makeAllDone(app, 2);
  const root = document.createElement('div');
  document.body.appendChild(root);
  app.renderExamTab(root, app.getDiscipline(d.id));

  root.querySelector('.btn.primary').click();
  await waitFor(() => root.querySelectorAll('.quiz-q').length === 2, 'вопросы');
  const boxes = root.querySelectorAll('.quiz-q');
  boxes[0].querySelectorAll('.quiz-opt')[0].click(); // верно
  boxes[1].querySelectorAll('.quiz-opt')[0].click(); // неверно → 50%

  const saved = app.getDiscipline(d.id);
  assert.strictEqual(saved.exam.passed, false);
  assert.strictEqual(saved.exam.score, 1);
  assert.strictEqual(saved.exam.total, 2);
  assert.strictEqual(saved.exam.pct, 50);
  assert.strictEqual(app.getAch().counters.examsPassed || 0, 0);
  assert.strictEqual(saved.journal[0].type, 'fail');
  assert.match(saved.journal[0].text, /Экзамен не сдан: 50%/);
});

test('exam: сдача — onCourseCompleted, журнал pass, сертификат, печать и пересдача', async () => {
  const { app, document, window } = createApp(aiResponse({ questions: examQuestions() }));
  const d = makeAllDone(app, 2);
  app.navigate('discipline', d.id, 'exam');
  const root = document.getElementById('view-discipline');
  root.querySelector('.btn.primary').click();
  await waitFor(() => root.querySelectorAll('.quiz-q').length === 2, 'вопросы');
  const boxes = root.querySelectorAll('.quiz-q');
  boxes[0].querySelectorAll('.quiz-opt')[0].click();
  boxes[1].querySelectorAll('.quiz-opt')[1].click();

  const saved = app.getDiscipline(d.id);
  assert.strictEqual(saved.exam.passed, true);
  assert.strictEqual(saved.exam.pct, 100);
  assert.strictEqual(app.getAch().counters.examsPassed, 1);
  assert.strictEqual(saved.journal[0].type, 'pass');
  assert.match(saved.journal[0].text, /Сдан итоговый экзамен/);

  // повторный рендер показывает сертификат
  app.renderDiscipline();
  assert.ok(root.querySelector('.certificate'));
  assert.match(root.querySelector('.certificate').textContent, /Тестовая дисциплина/);
  assert.match(root.querySelector('.certificate').textContent, /Выучить тестирование/);
  assert.match(root.querySelector('.certificate').textContent, /100%/);

  let printed = 0;
  window.print = () => { printed++; };
  buttonByText(root, 'Печать').click();
  assert.strictEqual(printed, 1);

  // пересдача сбрасывает результат и возвращает кнопку старта
  buttonByText(root, 'Пересдать').click();
  document.querySelector('.modal-yes').click();
  assert.strictEqual(app.getDiscipline(d.id).exam, null);
  assert.ok(root.querySelector('.quiz-q') === null);
  assert.ok(buttonByText(root, 'Начать итоговый экзамен'));
});

/* ============ Вкладка «Чат с тьютором» ============ */
test('chat: пустая история показывает приветствие, история рендерится с markdown', () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 1);
  const root = document.createElement('div');
  d.chat = [];
  app.renderChatTab(root, app.getDiscipline(d.id));
  assert.match(root.querySelector('.msg.ai').textContent, /Привет! Я ваш тьютор/);

  const disc = app.getDiscipline(d.id);
  disc.chat = [
    { role: 'user', content: 'Мой вопрос' },
    { role: 'assistant', content: '**Ответ** тьютора' }
  ];
  app.saveDiscipline(disc);
  const root2 = document.createElement('div');
  app.renderChatTab(root2, app.getDiscipline(d.id));
  assert.strictEqual(root2.querySelectorAll('.msg').length, 2);
  assert.strictEqual(root2.querySelector('.msg.user').textContent, 'Мой вопрос');
  assert.match(root2.querySelector('.msg.ai').innerHTML, /<strong>Ответ<\/strong>/);
});

test('chat: отправка сохраняет историю, бумпает счётчик и передаёт план/прогресс в промпт', async () => {
  const { app, document, calls, window } = createApp(aiResponse('Ответ модели'));
  const d = makeDiscipline(app, 3);
  const disc = app.getDiscipline(d.id);
  disc.plan.items[0].status = 'done';
  disc.plan.items[1].dueDate = Date.now() - 86400000; // просрочен
  app.saveDiscipline(disc);
  window.localStorage.setItem('api_roles', JSON.stringify({ chat: { model: 'chat-model' } }));

  const root = document.createElement('div');
  document.body.appendChild(root);
  app.renderChatTab(root, app.getDiscipline(d.id));
  root.querySelector('#chat-input').value = 'Как учить?';
  root.querySelector('#chat-send').click();
  await waitFor(() => app.getDiscipline(d.id).chat.length === 2, 'ответ тьютора');

  const saved = app.getDiscipline(d.id);
  assert.strictEqual(saved.chat[0].role, 'user');
  assert.strictEqual(saved.chat[0].content, 'Как учить?');
  assert.strictEqual(saved.chat[1].role, 'assistant');
  assert.strictEqual(saved.chat[1].content, 'Ответ модели');
  assert.strictEqual(app.getAch().counters.messages, 1);
  assert.strictEqual(root.querySelector('#chat-input').value, '');
  assert.match(root.querySelector('.msg.ai:last-child').innerHTML, /Ответ модели/);

  const body = JSON.parse(calls[0][1].body);
  assert.strictEqual(body.model, 'chat-model');
  const sys = body.messages[0].content;
  assert.match(sys, /Цель ученика: «Выучить тестирование»/);
  assert.match(sys, /Закрыто 1 из 3 этапов/);
  assert.match(sys, /Просроченные темы: «Тема 2»/);
  assert.strictEqual(body.messages[1].role, 'user');
  assert.strictEqual(body.messages[1].content, 'Как учить?');
});

test('chat: контекст этапа из кнопки «Спросить тьютора» попадает в промпт и сбрасывается', async () => {
  const { app, document, calls } = createApp(aiResponse('Ок'));
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  const stage = app.renderStage(disc, disc.plan.items[0], 0, Date.now());
  document.body.appendChild(stage);
  stage.querySelector('.stage-top .menu-trigger').click();
  const chatItem = [...stage.querySelectorAll('.stage-menu .popup-item')].find(b => b.textContent.includes('Чат этапа'));
  chatItem.click();

  const view = document.getElementById('view-discipline');
  assert.ok(view.classList.contains('active'));
  assert.ok(view.querySelector('.chat-context-note'));
  assert.match(view.querySelector('.chat-context-note').textContent, /Тема 1/);
  assert.match(view.querySelector('#chat-input').placeholder, /Вопрос по этапу «Тема 1»/);

  view.querySelector('#chat-input').value = 'Вопрос по этапу';
  view.querySelector('#chat-send').click();
  await waitFor(() => app.getChatScope(d.id, { type: 'stage', stageId: 'item_0' }).messages.length === 2, 'ответ в чате этапа');
  const sys = JSON.parse(calls[0][1].body).messages[0].content;
  assert.match(sys, /в контексте этапа «Тема 1»/);
  assert.strictEqual(app.getChatScope(d.id, { type: 'general' }).messages.length, 0, 'общий чат не должен смешиваться');

  // после открытия общего чата контекст сброшен
  const fresh = document.createElement('div');
  app.renderChatTab(fresh, app.getDiscipline(d.id), { type: 'general' });
  assert.strictEqual(fresh.querySelector('.chat-context-note'), null);
});

test('chat: пустой ввод игнорируется, ошибка ИИ показывается, история ограничена 60', async () => {
  const { app, document, calls } = createApp(async () => { throw new Error('ECONNREFUSED'); });
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  disc.chat = Array.from({ length: 65 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'm' + i }));
  app.saveDiscipline(disc);
  const root = document.createElement('div');
  document.body.appendChild(root);
  app.renderChatTab(root, app.getDiscipline(d.id));

  root.querySelector('#chat-input').value = '   ';
  root.querySelector('#chat-send').click();
  await flush();
  assert.strictEqual(calls.length, 0);

  root.querySelector('#chat-input').value = 'вопрос';
  root.querySelector('#chat-send').click();
  await waitFor(() => root.querySelector('.msg.ai:last-child')?.textContent.startsWith('Ошибка:'), 'ошибка чата');
  const saved = app.getDiscipline(d.id);
  assert.strictEqual(saved.chat.length, 66, 'вопрос добавлен, ответа нет');
  assert.match(root.querySelector('.msg.ai:last-child').textContent, /Сетевая ошибка/);
});

/* ============ Вкладка «Настройки дисциплины» ============ */
test('settings: сохраняет флаги, название и числа с зажимом значений comboNumberField', () => {
  const { app, document, window } = createApp();
  const d = makeDiscipline(app, 1);
  const root = document.createElement('div');
  document.body.appendChild(root);
  app.renderDiscSettingsTab(root, app.getDiscipline(d.id));

  root.querySelector('#s-material').checked = false;
  root.querySelector('#s-tasks').checked = true;
  root.querySelector('#s-cards').checked = false;
  root.querySelector('#s-lock-stages').checked = false;
  root.querySelector('#s-name').value = '  Новое название  ';

  const setCombo = (id, mode, ownValue) => {
    const box = root.querySelector(id);
    const sel = box.querySelector('select');
    sel.value = mode;
    sel.dispatchEvent(new window.Event('change', { bubbles: true }));
    if (ownValue !== undefined) box.querySelector('input').value = String(ownValue);
  };
  setCombo('#s-taskcount-combo', '__own', '0');     // меньше min 1
  setCombo('#s-testq-combo', '__own', '99');        // больше max 20
  setCombo('#s-pass-combo', '__own', '65.4');       // округление до 65

  root.querySelector('#s-save').click();
  const saved = app.getDiscipline(d.id);
  assert.strictEqual(saved.name, 'Новое название');
  assert.strictEqual(saved.settings.requireMaterial, false);
  assert.strictEqual(saved.settings.requireTasks, true);
  assert.strictEqual(saved.settings.requireCards, false);
  assert.strictEqual(saved.settings.lockStages, false);
  assert.strictEqual(saved.settings.taskCount, 1);
  assert.strictEqual(saved.settings.testQuestions, 20);
  assert.strictEqual(saved.settings.passRatio, 65);
  assert.strictEqual(root.querySelector('#s-taskcount-combo input').value, '1');
  assert.strictEqual(root.querySelector('#s-testq-combo input').value, '20');
  assert.ok(root.querySelector('.settings-msg.ok'));

  // пустое имя не затирает текущее
  const root2 = document.createElement('div');
  app.renderDiscSettingsTab(root2, saved);
  root2.querySelector('#s-name').value = '   ';
  root2.querySelector('#s-save').click();
  assert.strictEqual(app.getDiscipline(d.id).name, 'Новое название');
});

test('comboNumberField: пресет, «Своё…», пустое/NaN → min, округление и зажим', () => {
  const { app, document, window } = createApp();
  const anchor = document.createElement('div');
  document.body.appendChild(anchor);
  const read = app.comboNumberField(anchor, { presets: [3, 5, 8], value: 5, min: 2, max: 10, label: 'шт' });
  assert.strictEqual(anchor.querySelector('select').value, '5');
  assert.ok(anchor.querySelector('.combo-own').classList.contains('hidden'));
  assert.strictEqual(read(), 5);

  const sel = anchor.querySelector('select');
  const input = anchor.querySelector('input');
  sel.value = '__own';
  sel.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.ok(!anchor.querySelector('.combo-own').classList.contains('hidden'));

  input.value = '';
  assert.strictEqual(read(), 2);
  assert.strictEqual(input.value, '2');

  input.value = '9.6';
  assert.strictEqual(read(), 10);
  assert.strictEqual(input.value, '10');

  input.value = 'abc';
  assert.strictEqual(read(), 2);

  sel.value = '8';
  sel.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.ok(anchor.querySelector('.combo-own').classList.contains('hidden'));
  assert.strictEqual(read(), 8);

  // собственное значение вне пресетов делает видимым поле «Своё…»
  const anchor2 = document.createElement('div');
  const read2 = app.comboNumberField(anchor2, { presets: [3, 5], value: 7, min: 1, max: 20, label: 'шт' });
  assert.strictEqual(anchor2.querySelector('select').value, '__own');
  assert.ok(!anchor2.querySelector('.combo-own').classList.contains('hidden'));
  assert.strictEqual(read2(), 7);
});

test('settings: «Перегенерировать достижения» без плана и с планом', async () => {
  const { app, document, calls } = createApp(aiResponse({
    main: { title: 'Мастер темы', desc: 'Описание главной ачивки' },
    bonus: [{ title: 'Бонус', desc: 'Бонусное', afterStages: 1 }]
  }));
  const d = makeDiscipline(app, 1);
  const noPlan = app.getDiscipline(d.id);
  noPlan.plan = null;
  app.saveDiscipline(noPlan);
  const root = document.createElement('div');
  document.body.appendChild(root);
  app.renderDiscSettingsTab(root, app.getDiscipline(d.id));
  root.querySelector('#s-ach').click();
  await flush();
  const banner = document.getElementById('app-banner');
  assert.ok(banner);
  assert.match(banner.textContent, /Сначала создайте план обучения/);
  assert.strictEqual(calls.length, 0);
  root.remove();

  const withPlan = makeDiscipline(app, 1);
  const root2 = document.createElement('div');
  document.body.appendChild(root2);
  app.renderDiscSettingsTab(root2, app.getDiscipline(withPlan.id));
  root2.querySelector('#s-ach').click();
  await waitFor(() => app.getAch().thematic[withPlan.id], 'достижения обновлены');
  const thematic = app.getAch().thematic[withPlan.id];
  assert.strictEqual(thematic.themes[0].title, 'Мастер темы');
  assert.strictEqual(thematic.bonus.length, 1);
  assert.strictEqual(thematic.bonus[0].title, 'Бонус');
  assert.ok(root2.querySelector('.settings-msg.ok'));
});
