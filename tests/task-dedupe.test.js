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

function stageEl(document) {
  const s = document.createElement('div');
  s.innerHTML = '<div class="lesson-workspace hidden"></div>';
  document.body.appendChild(s);
  return s;
}

test('task dedupe: нормализация текста убирает регистр, пробелы и незначащую пунктуацию', () => {
  const { app } = createApp();
  assert.strictEqual(app.normalizeTaskText('  Что   такое HTML?  '), 'что такое html');
  assert.strictEqual(app.normalizeTaskText('Что такое html'), 'что такое html');
  assert.strictEqual(app.normalizeTaskText('Сумма 2 + 2 = ?'), app.normalizeTaskText('сумма 2 + 2 ='));
  assert.strictEqual(app.normalizeTaskText('«Привет», мир!'), 'привет мир');
});

test('task dedupe: дубликаты с существующими и внутри порции отбрасываются до сохранения', async () => {
  const { app } = createApp();
  const calls = [];
  const res = await app.generateUniqueTasks({
    existing: [{ question: 'Что такое HTML?' }],
    count: 2,
    requestBatch: async info => {
      calls.push(info);
      return [
        { question: ' что такое html ', answer: 'A' },
        { question: 'Новый вопрос', answer: 'A' },
        { question: 'новый вопрос!', answer: 'A' }
      ];
    }
  });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(res.duplicateOnly, false);
  assert.strictEqual(res.tasks.length, 1);
  assert.strictEqual(res.tasks[0].question, 'Новый вопрос');
  assert.ok(res.dropped >= 2);
  assert.ok(calls[0].existingQuestions.includes('Что такое HTML?'));
});

test('task dedupe: при дублях делает до двух повторов с запретом повторять существующие', async () => {
  const { app } = createApp();
  const seen = [];
  const res = await app.generateUniqueTasks({
    existing: [{ question: 'Старая задача' }],
    count: 2,
    requestBatch: async info => {
      seen.push(info);
      if (info.attempt < 2) return [{ question: 'старая задача!', answer: 'A' }];
      return [{ question: 'Свежая задача', answer: 'A' }];
    }
  });
  assert.strictEqual(seen.length, 3, 'первичный запрос + два повтора');
  assert.strictEqual(seen[0].retry, false);
  assert.strictEqual(seen[1].retry, true);
  assert.ok(seen[1].existingQuestions.includes('Старая задача'));
  assert.strictEqual(res.tasks.length, 1);
  assert.strictEqual(res.tasks[0].question, 'Свежая задача');
  assert.strictEqual(res.retries, 2);
});

test('task dedupe: если везде только дубли — не бросает, пишет предупреждение, возвращает пустой список', async () => {
  const { app } = createApp();
  const existing = [{ question: 'Старая задача' }];
  let calls = 0;
  const res = await app.generateUniqueTasks({
    existing,
    count: 2,
    maxRetries: 2,
    requestBatch: async () => {
      calls++;
      return [{ question: 'СТАРАЯ ЗАДАЧА', answer: 'A' }, { question: ' старая   задача? ', answer: 'A' }];
    }
  });
  assert.strictEqual(calls, 3);
  assert.strictEqual(res.duplicateOnly, true);
  assert.strictEqual(res.tasks.length, 0);
  assert.strictEqual(existing.length, 1);
  assert.strictEqual(existing[0].question, 'Старая задача');
  const warn = app.getLogs().find(l => l.kind === 'duplicate_tasks');
  assert.ok(warn);
  assert.strictEqual(warn.level, 'warn');
});

test('task dedupe UI: только дубли — существующие задачи сохранены, показано сообщение и «Повторить»', async () => {
  let call = 0;
  const { app, document } = createApp(async (url, opts) => {
    call++;
    if (call <= 3) {
      return aiResponse({ tasks: [
        { question: 'Существующая задача?', answer: 'A' },
        { question: 'существующая   задача', answer: 'A' }
      ] })(url, opts);
    }
    return aiResponse({ tasks: [{ question: 'Совсем новая задача', answer: 'B' }] })(url, opts);
  });
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  disc.settings.taskCount = 2;
  const item = disc.plan.items[0];
  item.lessons[0].tasks = [{ id: 'old', question: 'Существующая задача', answer: 'A', xp: 1 }];
  app.saveDiscipline(disc);

  const fresh = app.getDiscipline(d.id);
  const stage = fresh.plan.items[0];
  const host = stageEl(document);
  await app.openLessonStep(fresh, stage, 'tasks', host, '', stage.lessons[0]);

  assert.strictEqual(call, 3, 'первичный запрос и два повтора');
  const notice = host.querySelector('.duplicate-tasks-notice');
  assert.ok(notice);
  assert.match(notice.textContent, /Модель предложила только дубликаты\. Существующие задачи сохранены\. Попробуйте перегенерировать или изменить тему/);
  const retry = notice.querySelector('.duplicate-retry');
  assert.ok(retry);
  assert.match(retry.textContent, /Повторить/);

  const saved = app.getDiscipline(d.id).plan.items[0];
  assert.strictEqual(saved.tasksData.length, 1);
  assert.strictEqual(saved.tasksData[0].question, 'Существующая задача');
  assert.strictEqual(saved.tasksData[0].id, 'old');
  assert.strictEqual(host.querySelectorAll('.task-card').length, 1);
  assert.ok(app.getLogs().some(l => l.kind === 'duplicate_tasks' && l.level === 'warn'));

  retry.click();
  await waitFor(() => app.getDiscipline(d.id).plan.items[0].tasksData.length === 2, 'задача после повтора');
  const after = app.getDiscipline(d.id).plan.items[0].tasksData;
  assert.strictEqual(after[0].question, 'Существующая задача');
  assert.strictEqual(after[1].question, 'Совсем новая задача');
  assert.strictEqual(host.querySelector('.duplicate-tasks-notice'), null);
});
