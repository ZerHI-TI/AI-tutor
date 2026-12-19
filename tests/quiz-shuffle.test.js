'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, makeDiscipline } = require('./harness');

function makeQuestions() {
  return [
    { id: 'q1', q: 'Первый?', options: ['верно', 'нет'], correct: 0, explanation: '' },
    { id: 'q2', q: 'Второй?', options: ['нет', 'верно'], correct: 1, explanation: '' },
    { id: 'q3', q: 'Третий?', options: ['верно', 'нет'], correct: 0, explanation: '' }
  ];
}

const rngZero = () => 0;
const rngHigh = () => 0.99;

test('quiz shuffle: Fisher–Yates не мутирует исходный массив и детерминирован при моке RNG', () => {
  const { app } = createApp();
  const src = ['a', 'b', 'c', 'd'];
  const snapshot = src.slice();
  const a = app.shuffleFisherYates(src, rngZero);
  const b = app.shuffleFisherYates(src, rngHigh);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(src)), snapshot);
  assert.notDeepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
  assert.strictEqual(a.length, src.length);
  assert.deepStrictEqual(new Set(a), new Set(src));
  assert.strictEqual(a.filter(x => src.includes(x)).length, src.length);
});

test('quiz shuffle: меньше двух вопросов — порядок не меняется', () => {
  const { app } = createApp();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(app.shuffleFisherYates(['one'], rngZero))), ['one']);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(app.shuffleFisherYates([], rngZero))), []);
});

test('quiz shuffle: новая попытка — новый порядок, resume сохраняет прежний, исходные вопросы не меняются', () => {
  const { app } = createApp();
  const questions = makeQuestions();
  const original = JSON.stringify(questions);
  const check = { questions, currentAttempt: null };
  const first = app.prepareQuizAttempt(check, questions, { rng: rngZero });
  assert.strictEqual(first.resumed, false);
  assert.notDeepStrictEqual(first.attempt.order, ['q1', 'q2', 'q3']);
  const firstOrder = first.attempt.order.slice();

  // возврат в незавершённую попытку с другим RNG — порядок тот же
  const resumed = app.prepareQuizAttempt(check, questions, { rng: rngHigh });
  assert.strictEqual(resumed.resumed, true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(resumed.attempt.order)), firstOrder);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(resumed.questions.map(q => q.id))), firstOrder);

  // новая попытка после завершения — порядок перемешан заново
  app.finishQuizAttempt(check);
  const second = app.prepareQuizAttempt(check, questions, { rng: rngHigh });
  assert.strictEqual(second.resumed, false);
  assert.notDeepStrictEqual(JSON.parse(JSON.stringify(second.attempt.order)), firstOrder);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(second.attempt.order)), ['q1', 'q2', 'q3']);

  // сохранённые вопросы и исходный массив не мутированы
  assert.strictEqual(JSON.stringify(questions), original);
  assert.strictEqual(JSON.stringify(check.questions), original);
  assert.strictEqual(questions[0].correct, 0);
  assert.strictEqual(questions[1].correct, 1);
});

test('quiz shuffle: порядок попытки переживает сохранение и чтение дисциплины', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  const item = disc.plan.items[0];
  item.check = { questions: makeQuestions(), currentAttempt: null, attempts: 0, score: null, passRatio: null, completedAt: null };
  const prepared = app.prepareQuizAttempt(item.check, item.check.questions, { rng: rngZero });
  item.check.currentAttempt = prepared.attempt;
  app.saveDiscipline(disc);

  const reopened = app.getDiscipline(d.id).plan.items[0];
  const again = app.prepareQuizAttempt(reopened.check, reopened.check.questions, { rng: rngHigh });
  assert.strictEqual(again.resumed, true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(again.attempt.order)), JSON.parse(JSON.stringify(prepared.attempt.order)));
  assert.notDeepStrictEqual(reopened.check.questions.map(q => q.id), again.attempt.order);
});

test('quiz shuffle: ответы проверяются по объекту вопроса, а не по индексу порядка', () => {
  const { app, document } = createApp();
  const questions = makeQuestions();
  const check = { questions, currentAttempt: null };
  const prepared = app.prepareQuizAttempt(check, questions, { rng: rngZero });
  const container = document.createElement('div');
  document.body.appendChild(container);
  let result = null;
  app.renderQuiz(container, prepared.questions, correct => { result = correct; }, { topic: 'Тема', discId: 'd', source: 'quiz' });
  const boxes = [...container.querySelectorAll('.quiz-q')];
  assert.strictEqual(boxes.length, 3);
  const safeRandom = { q1: 0, q2: 1, q3: 0 };
  for (const box of boxes) {
    const text = box.querySelector('.q-text').textContent;
    const qid = text.includes('Первый') ? 'q1' : text.includes('Второй') ? 'q2' : 'q3';
    box.querySelectorAll('.quiz-opt')[safeRandom[qid]].click();
  }
  assert.strictEqual(result, 3);
});
