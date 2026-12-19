'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, aiResponse, makeDiscipline } = require('./harness');

function questions() {
  return [
    { q: 'Q1', options: ['да', 'нет'], correct: 0, explanation: '' },
    { q: 'Q2', options: ['да', 'нет'], correct: 1, explanation: '' }
  ];
}

function flush(rounds = 6) {
  let p = Promise.resolve();
  for (let i = 0; i < rounds; i++) p = p.then(() => new Promise(r => setImmediate(r)));
  return p;
}

async function waitFor(fn, label = 'условие') {
  for (let i = 0; i < 80; i++) {
    const value = fn();
    if (value) return value;
    await flush(2);
  }
  throw new Error('Не дождались: ' + label);
}

function stageEl(document) {
  const s = document.createElement('div');
  s.innerHTML = '<div class="lesson-workspace hidden"></div>';
  document.body.appendChild(s);
  return s;
}

function plainLesson(id, title, extra = {}) {
  return {
    id, title, order: 0, materialText: null, tasks: [], cards: [],
    check: { questions: [], currentAttempt: null, attempts: 0, score: null, passRatio: null, completedAt: null },
    completedAt: null,
    progress: { material: false, tasks: false, cards: false, cardsReviewed: [] },
    ...extra
  };
}

test('lessons: старый этап мигрирует в один урок без потери материала, заданий, карточек и теста', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  const item = disc.plan.items[0];
  item.materialText = 'Старый конспект';
  item.tasksData = [{ question: 'Старый вопрос', answer: 'Ответ', xp: 3, accepted: true }];
  item.cardsData = [{ front: 'Термин', back: 'Определение' }];
  item.cardsReviewed = [0];
  item.testData = questions();
  item.lesson = { material: true, tasks: true, cards: true };
  app.saveDiscipline(disc);

  const saved = app.getDiscipline(d.id).plan.items[0];
  assert.strictEqual(saved.lessons.length, 1);
  const lesson = saved.lessons[0];
  assert.ok(lesson.id);
  assert.strictEqual(lesson.title, 'Тема 1');
  assert.strictEqual(lesson.order, 0);
  assert.strictEqual(lesson.materialText, 'Старый конспект');
  assert.strictEqual(lesson.tasks.length, 1);
  assert.strictEqual(lesson.tasks[0].question, 'Старый вопрос');
  assert.strictEqual(lesson.cards.length, 1);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(lesson.progress.cardsReviewed)), [0]);
  assert.strictEqual(lesson.check, null, 'старый тест остаётся итоговой проверкой этапа');
  assert.strictEqual(saved.check.questions.length, 2);
  assert.strictEqual(saved.check.questions[0].q, 'Q1');
  assert.strictEqual(saved.testData.length, 2);
  assert.strictEqual(saved.materialText, 'Старый конспект');
});

test('lessons: завершённый старый этап сохраняет completedAt урока', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  const item = disc.plan.items[0];
  item.status = 'done';
  item.completedAt = 123456789;
  item.testData = questions();
  item.lesson = { material: true, tasks: true, cards: true };
  app.saveDiscipline(disc);
  const saved = app.getDiscipline(d.id).plan.items[0];
  assert.strictEqual(saved.lessons[0].completedAt, 123456789);
  assert.strictEqual(saved.check.questions.length, 2);
});

test('lessons: валидатор отбрасывает пустые и битые уроки, но сохраняет корректные', () => {
  const { app } = createApp();
  const items = app.validatePlanItems({
    items: [{
      title: 'Этап',
      description: 'Описание',
      days_from_start: 2,
      lessons: [
        null,
        { title: '', description: 'без названия' },
        { title: 'Пустой урок' },
        { title: 'Первый урок', description: 'Разобрать основы', tasks: [{ question: 'Q', answer: 'A' }] },
        { title: 'Второй урок', materialText: 'Текст', check: { questions: questions() } }
      ]
    }]
  });
  assert.strictEqual(items.length, 1);
  assert.strictEqual(items[0].lessons.length, 2);
  assert.strictEqual(items[0].lessons[0].title, 'Первый урок');
  assert.strictEqual(items[0].lessons[0].tasks.length, 1);
  assert.strictEqual(items[0].lessons[1].title, 'Второй урок');
  assert.strictEqual(items[0].lessons[1].check.questions.length, 2);
  assert.strictEqual(items[0].finalCheck, true);
});

test('lessons: генерация плана создаёт уроки, а без уроков — один урок из полей этапа', async () => {
  const plan = {
    summary: 'Стратегия',
    items: [
      {
        title: 'Этап с уроками',
        description: 'Описание',
        days_from_start: 2,
        lessons: [
          { title: 'Урок A', description: 'Первый', tasks: [{ question: 'Q1', answer: 'A1' }] },
          { title: 'Урок B', description: 'Второй', materialText: 'Материал B' }
        ],
        final_check: true
      },
      { title: 'Этап без уроков', description: 'Просто этап', days_from_start: 4, final_check: false }
    ]
  };
  const { app, document } = createApp(async (url, opts) => {
    const body = JSON.parse(opts.body);
    const sys = body.messages[0].content;
    if (sys.includes('методист')) return aiResponse(plan)(url, opts);
    return aiResponse({ main: { title: 'Главная', desc: 'Описание' }, bonus: [] })(url, opts);
  });
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  disc.plan = null;
  app.saveDiscipline(disc);

  const form = document.createElement('div');
  form.innerHTML = '<input id="plan-goal"><input id="plan-deadline"><select id="plan-hours"><option value="1">1</option></select>';
  form.querySelector('#plan-goal').value = 'Цель';
  form.querySelector('#plan-deadline').value = '2099-12-31';
  document.body.appendChild(form);
  await app.generatePlan(disc, form);

  const saved = app.getDiscipline(d.id);
  assert.strictEqual(saved.plan.items.length, 2);
  const first = saved.plan.items[0];
  assert.strictEqual(first.lessons.length, 2);
  assert.strictEqual(first.lessons[0].title, 'Урок A');
  assert.strictEqual(first.lessons[0].materialText, null, 'материал не предгенерируется');
  assert.strictEqual(first.lessons[0].tasks.length, 0, 'задания не предгенерируются');
  assert.strictEqual(first.lessons[0].cards.length, 0, 'карточки не предгенерируются');
  assert.strictEqual(first.lessons[0].check.questions.length, 0, 'тест не предгенерируется');
  assert.strictEqual(first.lessons[1].materialText, null, 'контент из ответа модели игнорируется');
  assert.ok(first.check, 'итоговая проверка предусмотрена');
  const second = saved.plan.items[1];
  assert.strictEqual(second.lessons.length, 1);
  assert.strictEqual(second.lessons[0].title, 'Этап без уроков');
  assert.strictEqual(second.check, null, 'final_check:false отключает итоговую проверку');
});

test('lessons: уроки открываются последовательно, этап закрывается после уроков и итоговой проверки', () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  const item = disc.plan.items[0];
  item.lessons = [plainLesson('l1', 'Урок 1', { check: null }), plainLesson('l2', 'Урок 2', { check: null })];
  item.check = { questions: questions(), currentAttempt: null, attempts: 0, score: null, passRatio: null, completedAt: null };
  app.saveDiscipline(disc);

  let saved = app.getDiscipline(d.id);
  let stage = saved.plan.items[0];
  assert.strictEqual(app.isLessonUnlocked(saved, stage, stage.lessons[1]), false);
  assert.strictEqual(app.stepUnlocked(saved, stage, 'material', stage.lessons[1]), false);
  assert.strictEqual(app.stepUnlocked(saved, stage, 'test'), false, 'итоговая проверка ждёт уроки');

  stage.lessons[0].progress = { material: true, tasks: true, cards: true, cardsReviewed: [] };
  assert.strictEqual(app.completeLessonIfReady(saved, stage, stage.lessons[0]), true);
  saved = app.getDiscipline(d.id);
  stage = saved.plan.items[0];
  assert.ok(stage.lessons[0].completedAt);
  assert.strictEqual(app.isLessonUnlocked(saved, stage, stage.lessons[1]), true);
  assert.strictEqual(app.stepUnlocked(saved, stage, 'test'), false);
  assert.strictEqual(app.completeStageIfReady(saved, stage), false, 'второй урок и итоговый тест не закрыты');

  stage.lessons[1].progress = { material: true, tasks: true, cards: true, cardsReviewed: [] };
  app.completeLessonIfReady(saved, stage, stage.lessons[1]);
  saved = app.getDiscipline(d.id);
  stage = saved.plan.items[0];
  assert.strictEqual(app.allLessonsComplete(saved, stage), true);
  assert.strictEqual(app.stepUnlocked(saved, stage, 'test'), true);
  assert.strictEqual(app.completeStageIfReady(saved, stage), false, 'итоговая проверка ещё не пройдена');
  stage.check.completedAt = Date.now();
  stage.check.score = '2/2';
  assert.strictEqual(app.completeStageIfReady(saved, stage, { silent: true }), true);
  assert.strictEqual(app.getDiscipline(d.id).plan.items[0].status, 'done');

  const el = app.renderStage(saved, stage, 0, Date.now());
  assert.ok(el.querySelector('.stage-lessons'));
});

test('lessons: удаление и перегенерация урока не затрагивают другие уроки и итоговую проверку', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  const item = disc.plan.items[0];
  item.lessons = [
    plainLesson('l1', 'Урок 1', { materialText: 'M1', tasks: [{ id: 't1', question: 'Q1', answer: 'A1' }] }),
    plainLesson('l2', 'Урок 2', { materialText: 'M2', tasks: [{ id: 't2', question: 'Q2', answer: 'A2' }] })
  ];
  item.check = { questions: questions(), currentAttempt: null, attempts: 0, score: null, passRatio: null, completedAt: null };
  app.saveDiscipline(disc);

  let saved = app.getDiscipline(d.id);
  let stage = saved.plan.items[0];
  app.regenerateLessonFields(saved, stage, stage.lessons[0], {});
  saved = app.getDiscipline(d.id);
  stage = saved.plan.items[0];
  assert.strictEqual(stage.lessons[0].materialText, null);
  assert.strictEqual(stage.lessons[0].tasks.length, 0);
  assert.strictEqual(stage.lessons[1].materialText, 'M2');
  assert.strictEqual(stage.lessons[1].tasks[0].question, 'Q2');
  assert.strictEqual(stage.check.questions.length, 2);

  assert.strictEqual(app.deleteLesson(d.id, stage.id, 'l1'), true);
  saved = app.getDiscipline(d.id);
  stage = saved.plan.items[0];
  assert.strictEqual(stage.lessons.length, 1);
  assert.strictEqual(stage.lessons[0].id, 'l2');
  assert.strictEqual(stage.lessons[0].materialText, 'M2');
  assert.strictEqual(stage.check.questions.length, 2);
});

test('lessons: материал и задания генерируются в выбранный урок, соседний урок не меняется', async () => {
  let calls = 0;
  const { app, document } = createApp(async (url, opts) => {
    calls++;
    const body = JSON.parse(opts.body);
    if (body.messages[0].content.includes('генератор учебных заданий')) {
      return aiResponse({ tasks: [{ question: 'Новое задание', answer: 'Решение' }] })(url, opts);
    }
    return aiResponse('## Новый материал урока 2')(url, opts);
  });
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  const item = disc.plan.items[0];
  disc.settings.taskCount = 1;
  item.lessons = [
    plainLesson('l1', 'Урок 1', { check: null, materialText: 'M1', tasks: [{ id: 't1', question: 'Q1', answer: 'A1' }] }),
    plainLesson('l2', 'Урок 2', { check: null, materialText: null })
  ];
  item.lessons[0].progress = { material: true, tasks: true, cards: true, cardsReviewed: [] };
  app.saveDiscipline(disc);
  const fresh = app.getDiscipline(d.id);
  const stage = fresh.plan.items[0];
  const lesson2 = stage.lessons[1];

  const host = stageEl(document);
  await app.openLessonStep(fresh, stage, 'material', host, '', lesson2);
  await app.openLessonStep(fresh, stage, 'tasks', host, '', stage.lessons[1]);

  const saved = app.getDiscipline(d.id).plan.items[0];
  assert.match(saved.lessons[1].materialText, /Новый материал урока 2/);
  assert.strictEqual(saved.lessons[1].tasks[0].question, 'Новое задание');
  assert.strictEqual(saved.lessons[0].materialText, 'M1');
  assert.strictEqual(saved.lessons[0].tasks[0].question, 'Q1');
  assert.ok(calls >= 2);
});
test('lessons: материал генерируется только по клику на вкладку и повторно берётся из кеша', async () => {
  let calls = 0;
  const { app, document } = createApp(async (url, opts) => {
    calls++;
    return aiResponse('## Материал по клику')(url, opts);
  });
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  const item = disc.plan.items[0];
  item.lessons = [plainLesson('l1', 'Урок 1', { check: null })];
  app.saveDiscipline(disc);

  const fresh = app.getDiscipline(d.id);
  const stage = app.renderStage(fresh, fresh.plan.items[0], 0, Date.now());
  document.body.appendChild(stage);
  assert.strictEqual(calls, 0, 'открытие урока не запускает генерацию');
  const tab = stage.querySelector('.lesson-step[data-step="material"]');
  assert.ok(tab);
  tab.click();
  await waitFor(() => app.getDiscipline(d.id).plan.items[0].lessons[0].materialText, 'материал');
  assert.strictEqual(calls, 1);
  assert.match(stage.querySelector('.lesson-workspace').textContent, /Материал по клику/);

  stage.querySelector('.lesson-step[data-step="material"]').click();
  stage.querySelector('.lesson-step[data-step="material"]').click();
  await flush(2);
  assert.strictEqual(calls, 1, 'повторное открытие использует кеш');
  assert.match(stage.querySelector('.lesson-workspace').textContent, /Материал по клику/);
});

test('lessons: ошибка материала показывает кнопку «Повторить» и повторный запрос работает', async () => {
  let calls = 0;
  const { app, document } = createApp(async (url, opts) => {
    calls++;
    if (calls === 1) throw new Error('ECONNREFUSED');
    return aiResponse('## Материал после повтора')(url, opts);
  });
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  const item = disc.plan.items[0];
  item.lessons = [plainLesson('l1', 'Урок 1', { check: null })];
  app.saveDiscipline(disc);
  const stage = stageEl(document);
  const fresh = app.getDiscipline(d.id);

  await app.openLessonStep(fresh, fresh.plan.items[0], 'material', stage);
  assert.ok(stage.querySelector('.material-error'));
  assert.strictEqual(app.getDiscipline(d.id).plan.items[0].lessons[0].materialText, null);
  stage.querySelector('.material-retry').click();
  await waitFor(() => app.getDiscipline(d.id).plan.items[0].lessons[0].materialText, 'повтор материала');
  assert.match(stage.querySelector('.lesson-workspace').textContent, /Материал после повтора/);
  assert.strictEqual(calls, 2);
});

test('lessons: перегенерация этапа создаёт новую разбивку, сбрасывает прогресс и не генерирует материал', async () => {
  let calls = 0;
  const { app } = createApp(async (url, opts) => {
    calls++;
    const body = JSON.parse(opts.body);
    if (!String(body.messages[0].content).includes('Пересобираешь этап')) throw new Error('неожиданный запрос');
    return aiResponse({ lessons: [{ title: 'Новый урок A', description: 'Первая часть' }, { title: 'Новый урок B', description: 'Вторая часть' }] })(url, opts);
  });
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  const item = disc.plan.items[0];
  const due = item.dueDate;
  item.lessons = [
    plainLesson('old1', 'Старый 1', { materialText: 'Старый материал' }),
    plainLesson('old2', 'Старый 2')
  ];
  item.lessons[0].progress = { material: true, tasks: true, cards: true, cardsReviewed: [] };
  item.lessons[0].completedAt = Date.now();
  item.status = 'done';
  item.completedAt = Date.now();
  item.score = '2/2';
  item.attempts = 1;
  item.check = { questions: questions(), currentAttempt: { id: 'a', order: ['q_1'], startedAt: 1 }, attempts: 1, score: '2/2', passRatio: 67, completedAt: Date.now() };
  app.saveDiscipline(disc);

  const ok = await app.regenerateStageLessons(d.id, item.id);
  assert.strictEqual(ok, true);
  assert.strictEqual(calls, 1, 'материал не запрашивается');
  const saved = app.getDiscipline(d.id).plan.items[0];
  assert.deepStrictEqual(saved.lessons.map(l => l.title), ['Новый урок A', 'Новый урок B']);
  assert.ok(saved.lessons.every(l => !l.materialText && !l.tasks.length && !l.cards.length));
  assert.ok(saved.lessons.every(l => l.check && l.check.questions.length === 0));
  assert.strictEqual(saved.status, 'pending');
  assert.strictEqual(saved.completedAt, null);
  assert.strictEqual(saved.score, null);
  assert.strictEqual(saved.attempts, 0);
  assert.strictEqual(saved.dueDate, due, 'срок этапа не меняется');
  assert.strictEqual(saved.check.questions.length, 2, 'вопросы итоговой проверки сохраняются');
  assert.strictEqual(saved.check.completedAt, null);
  assert.strictEqual(saved.check.currentAttempt, null);
  assert.strictEqual(app.activeLessonOf(saved).id, saved.lessons[0].id, 'первый урок активен');
  assert.strictEqual(app.stageProgress(app.getDiscipline(d.id), saved).lessonsDone, 0);
});

test('lessons: ошибка перегенерации этапа сохраняет старую разбивку', async () => {
  const { app, document } = createApp(async () => { throw new Error('API down'); });
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  const item = disc.plan.items[0];
  item.lessons = [plainLesson('old1', 'Старый 1', { materialText: 'M1' }), plainLesson('old2', 'Старый 2')];
  item.status = 'done';
  item.completedAt = Date.now();
  app.saveDiscipline(disc);

  const ok = await app.regenerateStageLessons(d.id, item.id);
  assert.strictEqual(ok, false);
  const saved = app.getDiscipline(d.id).plan.items[0];
  assert.deepStrictEqual(saved.lessons.map(l => l.title), ['Старый 1', 'Старый 2']);
  assert.strictEqual(saved.lessons[0].materialText, 'M1');
  assert.strictEqual(saved.status, 'done');
  assert.match(document.getElementById('app-toasts').textContent, /Не удалось перегенерировать этап/);
});

test('lessons: валидатор разбивки этапа обрезает до 4 уроков и убирает дубликаты', () => {
  const { app } = createApp();
  const lessons = app.validateStageLessonBreakdown({
    lessons: [
      { title: 'Первый', description: 'A' },
      { title: 'Первый', description: 'дубль' },
      { title: '', description: 'пусто' },
      { title: 'Второй' },
      { title: 'Третий' },
      { title: 'Четвёртый' },
      { title: 'Пятый' }
    ]
  });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(lessons.map(l => l.title))), ['Первый', 'Второй', 'Третий', 'Четвёртый']);
  assert.strictEqual(lessons[0].description, 'A');
});test('lessons: переход с дашборда на «Материал» без кеша не запускает ИИ', () => {
  let calls = 0;
  const { app, document } = createApp(async () => {
    calls++;
    throw new Error('не должно вызываться');
  });
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  disc.plan.items[0].lessons[0].materialText = null;
  app.saveDiscipline(disc);

  app.requestStageOpen(d.id, 'item_0', 'material', disc.plan.items[0].lessons[0].id);
  app.navigate('discipline', d.id, 'plan');
  assert.strictEqual(calls, 0);
  const stage = document.querySelector('.stage[data-stage-id="item_0"]');
  assert.ok(stage);
  assert.ok(stage.querySelector('.lesson-workspace').classList.contains('hidden'));
  const tab = stage.querySelector('.lesson-step[data-step="material"]');
  assert.strictEqual(document.activeElement, tab, 'вкладка получает фокус для явного запуска');
});

test('lessons: перегенерация этапа показывает skeleton и блокирует действия до ответа', async () => {
  let resolveFetch;
  const pending = new Promise(resolve => { resolveFetch = resolve; });
  const { app, document } = createApp(async () => pending);
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  disc.plan.items[0].lessons = [plainLesson('old1', 'Старый урок', { check: null })];
  app.saveDiscipline(disc);
  app.navigate('discipline', d.id, 'plan');

  const job = app.regenerateStageLessons(d.id, 'item_0');
  let stage = document.querySelector('.stage[data-stage-id="item_0"]');
  assert.ok(stage.classList.contains('is-regenerating'));
  assert.ok(stage.querySelector('.stage-lessons-skeleton'));
  assert.ok(stage.querySelector('.stage-regen-state'));
  assert.strictEqual(stage.querySelector('.stage-actions .menu-trigger').disabled, true);
  assert.strictEqual(stage.querySelectorAll('.lesson-item').length, 0);

  resolveFetch({
    ok: true,
    json: async () => ({
      choices: [{ message: { content: JSON.stringify({ lessons: [{ title: 'Свежий урок', description: 'Новая структура' }] }) } }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }
    }),
    text: async () => ''
  });
  assert.strictEqual(await job, true);
  stage = document.querySelector('.stage[data-stage-id="item_0"]');
  assert.ok(!stage.classList.contains('is-regenerating'));
  assert.strictEqual(stage.querySelector('.stage-lessons-skeleton'), null);
  assert.match(stage.querySelector('.lesson-item-title').textContent, /Свежий урок/);
});