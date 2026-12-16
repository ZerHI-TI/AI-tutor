'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, aiResponse, makeDiscipline } = require('./harness');

const TEN_MIN = 10 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

test('computeMastery: пустая история — 0, быстрое верное с 1-й попытки — 100', () => {
  const { app } = createApp();
  assert.strictEqual(app.computeMastery([]).score, 0);
  const fast = app.computeMastery([{ score: 1, attempts: 1, timeSec: 30, difficulty: 5 }]);
  assert.strictEqual(fast.score, 100);
  const slow = app.computeMastery([{ score: 1, attempts: 1, timeSec: 400, difficulty: 5 }]);
  assert.ok(slow.score < fast.score && slow.score >= 70);
});

test('computeMastery: повторные ошибки и попытки снижают мастерство', () => {
  const { app } = createApp();
  const struggling = app.computeMastery([
    { score: 0, attempts: 1, timeSec: 20, difficulty: 5 },
    { score: 0, attempts: 1, timeSec: 25, difficulty: 5 },
    { score: 0.5, attempts: 3, timeSec: 90, difficulty: 5 }
  ]);
  assert.ok(struggling.score < 40, `ожидалось <40, получено ${struggling.score}`);
});

test('updateTopicMastery: копит проверки, ошибки и нормализует название темы', () => {
  const { app, window } = createApp();
  app.updateTopicMastery({ topic: 'Циклы Ёлочки', discId: 'd1', score: 0, attempts: 1, timeSec: 40, difficulty: 6 });
  app.updateTopicMastery({ topic: 'циклы елочки', discId: 'd1', score: 1, attempts: 2, timeSec: 60, difficulty: 6 });
  const m = app.getTopicMastery('ЦИКЛЫ ЁЛОЧКИ', 'd1');
  assert.strictEqual(m.totalChecks, 2);
  assert.strictEqual(m.errorCount, 1);
  assert.strictEqual(m.history.length, 2);
  assert.strictEqual(JSON.parse(window.localStorage.getItem('topic_mastery'))['d1:циклы елочки'].totalChecks, 2);
});

test('getAdaptiveDifficulty: без истории — normal, слабая тема — easy, сильная — hard', () => {
  const { app } = createApp();
  assert.strictEqual(app.getAdaptiveDifficulty('Алгебра', 'd1'), 'normal');
  for (let i = 0; i < 4; i++) {
    app.updateTopicMastery({ topic: 'Алгебра', discId: 'd1', score: 0, attempts: 2, timeSec: 120, difficulty: 8 });
  }
  assert.ok(app.getTopicMastery('Алгебра', 'd1').score < 40);
  assert.strictEqual(app.getAdaptiveDifficulty('Алгебра', 'd1'), 'easy');
  for (let i = 0; i < 6; i++) {
    app.updateTopicMastery({ topic: 'Алгебра', discId: 'd1', score: 1, attempts: 1, timeSec: 25, difficulty: 8 });
  }
  assert.ok(app.getTopicMastery('Алгебра', 'd1').score >= 75);
  assert.strictEqual(app.getAdaptiveDifficulty('Алгебра', 'd1'), 'hard');
});

test('журнал ошибок: дедупликация вопроса и полный цикл SRS до отработки', () => {
  const { app } = createApp();
  const t0 = Date.now();
  const m = app.recordMistake({
    topic: 'Python · Функции', discId: 'd1', kind: 'task',
    question: 'Что вернёт map(str, [1, 2])?', correctAnswer: "['1', '2']",
    userAnswer: '[1, 2]', feedback: 'map возвращает итератор строк', difficulty: 6
  });
  assert.ok(m.id);
  assert.strictEqual(app.store_mistakes.entries.length, 1);
  assert.strictEqual(app.getDueMistakes(t0 + TEN_MIN - 1000).length, 0);
  assert.strictEqual(app.getDueMistakes(t0 + TEN_MIN + 1000).length, 1);

  // повторная ошибка в том же вопросе обновляет запись, а не плодит дубль
  app.recordMistake({ topic: 'Python · Функции', discId: 'd1', question: 'Что вернёт map(str, [1, 2])?', userAnswer: 'null' });
  assert.strictEqual(app.store_mistakes.entries.length, 1);
  assert.strictEqual(app.store_mistakes.entries[0].errorCount, 2);

  // SRS: 1-е верное → +1 день, 2-е → +3 дня, 3-е → отработана
  const r1 = app.reviewMistake(m.id, true);
  assert.strictEqual(r1.srs.stage, 1);
  assert.ok(Math.abs((r1.srs.dueAt - Date.now()) - DAY) < 2000);
  assert.strictEqual(r1.resolvedAt, null);
  const r2 = app.reviewMistake(m.id, true);
  assert.strictEqual(r2.srs.stage, 2);
  assert.ok(r2.srs.dueAt - Date.now() > 2.9 * DAY);
  const r3 = app.reviewMistake(m.id, true);
  assert.strictEqual(r3.srs.stage, 3);
  assert.ok(r3.resolvedAt > 0);
  assert.strictEqual(app.getDueMistakes().length, 0);

  // новая ошибка по отработанной теме возвращает её в активные со сбросом ступени
  const r4 = app.reviewMistake(m.id, false, { userAnswer: 'опять неверно' });
  assert.strictEqual(r4.srs.stage, 0);
  assert.strictEqual(r4.resolvedAt, null);
  assert.ok(r4.srs.dueAt <= Date.now() + TEN_MIN + 1000);

  app.removeMistake(m.id);
  assert.strictEqual(app.store_mistakes.entries.length, 0);
});

test('buildAdaptivePrompt: пусто без статистики, иначе содержит мастерство и разбор ошибок', () => {
  const { app } = createApp();
  assert.strictEqual(app.buildAdaptivePrompt('SQL', 'd1'), '');
  app.updateTopicMastery({ topic: 'SQL', discId: 'd1', score: 0, attempts: 1, timeSec: 50, difficulty: 7 });
  app.recordMistake({
    topic: 'SQL', discId: 'd1', question: 'Где фильтруют группы?', correctAnswer: 'HAVING',
    userAnswer: 'WHERE', feedback: 'WHERE работает до группировки'
  });
  const p = app.buildAdaptivePrompt('SQL', 'd1');
  assert.match(p, /Мастерство по теме:/);
  assert.match(p, /Где фильтруют группы\?/);
  assert.match(p, /WHERE/);
  assert.match(p, /HAVING|WHERE работает до группировки/);
});

test('renderTasks с topic в ctx: ошибка попадает в журнал, повторный успех обновляет мастерство', async () => {
  const { app, document } = createApp(aiResponse({ accepted: false, score: 0, feedback: 'Неверно: 6*7=42.' }));
  const c = document.createElement('div');
  const t = { question: 'Сколько будет 6*7?', answer: '42', xp: 5 };
  app.renderTasks(c, [t], 0, { topic: 'Арифметика', discId: 'd1', source: 'practice', onChange: () => {} });
  c.querySelector('.task-input').value = '41';
  c.querySelector('.task-submit').click();
  await new Promise(r => setImmediate(r));

  assert.strictEqual(app.store_mistakes.entries.length, 1);
  assert.strictEqual(app.store_mistakes.entries[0].userAnswer, '41');
  assert.strictEqual(app.store_mistakes.entries[0].feedback, 'Неверно: 6*7=42.');
  assert.strictEqual(app.getTopicMastery('Арифметика', 'd1').totalChecks, 1);
});

test('renderQuiz с opts: неверный вариант сохраняется с контекстом теста', () => {
  const { app, document } = createApp();
  const c = document.createElement('div');
  app.renderQuiz(c, [{ q: '2+2?', options: ['3', '4'], correct: 1, explanation: 'базовая арифметика' }], null, { topic: 'Математика', discId: 'd1', source: 'quiz' });
  c.querySelectorAll('.quiz-opt')[0].click();
  const m = app.store_mistakes.entries[0];
  assert.strictEqual(m.kind, 'quiz');
  assert.deepStrictEqual([...m.options], ['3', '4']);
  assert.strictEqual(m.correctAnswer, '4');
  assert.strictEqual(m.userAnswer, '3');
  assert.strictEqual(app.getTopicMastery('Математика', 'd1').errorCount, 1);
});

test('openLessonStep: статистика ошибок и mastery попадают в промпт генерации заданий', async () => {
  const prompts = [];
  const { app, document } = createApp(async (url, opts) => {
    const body = JSON.parse(opts.body);
    prompts.push(body.messages[body.messages.length - 1].content);
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ tasks: [{ question: 'Q1', answer: 'A1' }] }) } }] }), text: async () => '' };
  });
  const d = makeDiscipline(app, 1);
  const fresh = app.getDiscipline(d.id);
  const item = fresh.plan.items[0];
  app.updateTopicMastery({ topic: item.title, discId: fresh.id, score: 0, attempts: 2, timeSec: 80, difficulty: 5 });
  app.recordMistake({ topic: item.title, discId: fresh.id, question: 'Старая ошибка', correctAnswer: '42', userAnswer: '40', feedback: 'Считай внимательнее' });

  const stage = document.createElement('div');
  stage.innerHTML = '<div class="lesson-workspace"></div>';
  document.body.appendChild(stage);
  await app.openLessonStep(fresh, item, 'tasks', stage);

  assert.ok(prompts.length >= 1);
  assert.match(prompts[0], /Адаптация под ученика/);
  assert.match(prompts[0], /Старая ошибка/);
  assert.match(stage.textContent, /Мастерство по теме:/);
});

test('renderMistakes: карточка SRS повторения и обновление бейджа сайдбара', () => {
  const { app, document } = createApp();
  app.recordMistake({ topic: 'География', question: 'Столица Франции?', options: ['Лион', 'Париж'], correctAnswer: 'Париж', userAnswer: 'Лион', kind: 'quiz' });
  const entry = app.store_mistakes.entries[0];
  // делаем запись доступной для повторения прямо сейчас
  entry.srs.dueAt = Date.now() - 1000;
  app.store_mistakes.entries = [entry];

  app.navigate('mistakes');
  assert.ok(document.getElementById('view-mistakes').classList.contains('active'));
  assert.strictEqual(document.querySelectorAll('#mist-due-list .mistake-card').length, 1);
  app.updateMistakesBadge();
  assert.strictEqual(document.getElementById('mistakes-badge').textContent, '1');

  const opts = document.querySelectorAll('#mist-due-list .quiz-opt');
  opts[1].click();
  assert.strictEqual(app.store_mistakes.entries[0].srs.stage, 1);
  assert.ok(document.querySelector('#mist-due-list .ok-note').textContent.includes('Верно!'));
});

test('removeTopicMastery: удаляет одну тему и её строку из блока мастерства', () => {
  const { app, document } = createApp();
  app.updateTopicMastery({ topic: 'Алгебра', discId: 'd1', score: 0.5, attempts: 2, timeSec: 50 });
  app.updateTopicMastery({ topic: 'Геометрия', discId: 'd1', score: 1, attempts: 1, timeSec: 30 });
  app.navigate('mistakes');

  const rows = document.querySelectorAll('.mastery-row');
  assert.strictEqual(rows.length, 2);
  rows[0].querySelector('.mastery-del').click();
  assert.ok(document.querySelector('.modal-yes'), 'должно появиться подтверждение');
  document.querySelector('.modal-yes').click();

  assert.strictEqual(app.getAllMastery().length, 1);
  assert.strictEqual(app.getAllMastery()[0].topic, 'Геометрия');
  assert.strictEqual(document.querySelectorAll('.mastery-row').length, 1);
});

test('бэкап: мастерство и журнал ошибок экспортируются и восстанавливаются', async () => {
  const first = createApp();
  first.app.updateTopicMastery({ topic: 'Rust', score: 0.5, attempts: 2, timeSec: 50 });
  first.app.recordMistake({ topic: 'Rust', question: 'Что такое borrow?', userAnswer: 'копия' });
  first.app.exportBackup();
  const backup = JSON.parse(await first.blobs[0].text());

  const second = createApp();
  await second.app.importBackup(backup);
  assert.ok(second.app.getTopicMastery('Rust'));
  assert.strictEqual(second.app.store_mistakes.entries.length, 1);
});
