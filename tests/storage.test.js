'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, makeDiscipline } = require('./harness');

/* ============ safeSet: переполнение localStorage ============ */
test('safeSet: при переполнении не бросает, показывает баннер и логирует storage_error', () => {
  const { app, window, document, sandbox } = createApp();
  const warnings = [];
  const origWarn = sandbox.console.warn;
  sandbox.console.warn = (...args) => { warnings.push(args.join(' ')); };

  sandbox.localStorage = {
    getItem: () => null,
    setItem: () => { throw new Error('QuotaExceededError'); },
    removeItem: () => {}
  };

  assert.doesNotThrow(() => { app.store.disciplines = [{ id: 'd1', name: 'X' }]; });

  const banner = document.getElementById('app-banner');
  assert.ok(banner, 'баннер должен быть создан');
  assert.ok(!banner.classList.contains('hidden'), 'баннер должен быть виден');
  assert.match(banner.textContent, /Не удалось сохранить данные/);
  assert.match(banner.textContent, /переполнено/);
  assert.ok(warnings.some(w => /storage_error/.test(w) && /disciplines/.test(w)), 'ошибка должна попасть в лог');
  sandbox.console.warn = origWarn;
});

/* ============ Битый JSON из localStorage ============ */
test('битый JSON: дисциплины, роли API и конфиг уведомлений дают безопасный фолбэк', () => {
  const { app, window } = createApp();
  const ls = window.localStorage;
  ls.setItem('disciplines', '{битый json');
  ls.setItem('activity', '[не объект');
  ls.setItem('api_roles', '{oops');
  ls.setItem('notifications_config', '{bad');

  assert.deepStrictEqual(JSON.parse(JSON.stringify(app.store.disciplines)), []);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(app.store.activity)), {});
  const role = app.getRoleConfig('material');
  assert.strictEqual(role.model, app.settings.model);
  assert.strictEqual(role.maxTokens, 8192);
  const cfg = app.loadNotifConfig();
  assert.strictEqual(cfg.enabled, false);
  assert.strictEqual(cfg.quietFrom, '22:00');
  assert.strictEqual(cfg.quietTo, '08:00');
  assert.strictEqual(cfg.triggers.overdue.enabled, true);
  assert.strictEqual(cfg.triggers.practice.time, '19:00');
});

/* ============ Каскадное удаление дисциплины ============ */
test('удаление дисциплины: чистит дисциплину, мастерство, ошибки и тематические ачивки', () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 2);
  const other = { id: 'd_other', name: 'Другая', settings: { ...app.DEFAULT_DISC_SETTINGS }, plan: null, exam: null, chat: [], journal: [] };
  app.saveDiscipline(other);

  app.updateTopicMastery({ topic: 'Тема 1', discId: d.id, score: 0, attempts: 1, timeSec: 30 });
  app.updateTopicMastery({ topic: 'Чужая', discId: other.id, score: 1, attempts: 1, timeSec: 20 });
  app.recordMistake({ topic: 'Тема 1', discId: d.id, question: 'Вопрос 1', userAnswer: 'x' });
  app.recordMistake({ topic: 'Чужая', discId: other.id, question: 'Вопрос 2', userAnswer: 'y' });
  const st = app.getAch();
  st.thematic[d.id] = { themes: [{ id: 'th0', title: 'Тема 1', xp: 10 }], bonus: [], reserve: 0 };
  st.thematic[other.id] = { themes: [{ id: 'th0', title: 'Чужая', xp: 5 }], bonus: [], reserve: 0 };
  app.saveAch(st);

  const root = document.createElement('div');
  document.body.appendChild(root);
  app.renderDiscSettingsTab(root, app.getDiscipline(d.id));
  root.querySelector('#s-delete').click();
  document.querySelector('.modal-yes').click();

  assert.strictEqual(app.getDiscipline(d.id), undefined);
  assert.ok(app.getDiscipline(other.id), 'другая дисциплина должна остаться');

  assert.deepStrictEqual(app.getAllMastery(d.id), []);
  assert.strictEqual(app.getAllMastery(other.id).length, 1);
  assert.strictEqual(app.store_mistakes.entries.filter(m => m.discId === d.id).length, 0);
  assert.strictEqual(app.store_mistakes.entries.filter(m => m.discId === other.id).length, 1);

  const after = app.getAch();
  assert.strictEqual(after.thematic[d.id], undefined);
  assert.ok(after.thematic[other.id], 'ачивки другой дисциплины должны остаться');
});

test('removeDisciplineMastery / removeDisciplineMistakes удаляют только свою дисциплину', () => {
  const { app } = createApp();
  app.updateTopicMastery({ topic: 'A', discId: 'd1', score: 1 });
  app.updateTopicMastery({ topic: 'B', discId: 'd2', score: 0.5 });
  app.recordMistake({ topic: 'A', discId: 'd1', question: 'Q1', userAnswer: 'x' });
  app.recordMistake({ topic: 'B', discId: 'd2', question: 'Q2', userAnswer: 'y' });

  app.removeDisciplineMastery('d1');
  assert.strictEqual(app.getAllMastery('d1').length, 0);
  assert.strictEqual(app.getAllMastery('d2').length, 1);

  app.removeDisciplineMistakes('d1');
  assert.strictEqual(app.store_mistakes.entries.length, 1);
  assert.strictEqual(app.store_mistakes.entries[0].discId, 'd2');
});

/* ============ removeTopicMasterySource ============ */
test('removeTopicMasterySource: удаляет историю источника, пересчитывает мастерство и ошибки', () => {
  const { app } = createApp();
  app.updateTopicMastery({ topic: 'SQL', discId: 'd1', score: 0, attempts: 1, timeSec: 30, sourceId: 'task1' });
  app.updateTopicMastery({ topic: 'SQL', discId: 'd1', score: 1, attempts: 1, timeSec: 25, sourceId: 'task2' });
  app.updateTopicMastery({ topic: 'SQL', discId: 'd1', score: 1, attempts: 1, timeSec: 25, sourceId: 'task3' });
  const before = app.getTopicMastery('SQL', 'd1');
  assert.strictEqual(before.totalChecks, 3);
  assert.strictEqual(before.errorCount, 1);

  app.removeTopicMasterySource('task1');
  const after = app.getTopicMastery('SQL', 'd1');
  assert.strictEqual(after.history.length, 2);
  assert.ok(after.history.every(h => h.sourceId !== 'task1'));
  assert.strictEqual(after.totalChecks, 2);
  assert.strictEqual(after.errorCount, 0);
  assert.notStrictEqual(after.score, before.score);
  assert.ok(after.score > before.score, 'после удаления ошибки мастерство должно вырасти');

  // без sourceId и несуществующий источник — без изменений
  app.removeTopicMasterySource('');
  app.removeTopicMasterySource('nope');
  assert.strictEqual(app.getTopicMastery('SQL', 'd1').history.length, 2);
  assert.strictEqual(app.getTopicMastery('SQL', 'd1').totalChecks, 2);
});

/* ============ deleteBook ============ */
test('deleteBook: удаляет книгу и её текст и PDF из bookTextStore', async () => {
  const { app } = createApp();
  app.saveBook({ id: 'b1', title: 'Книга 1', chapters: [] });
  app.saveBook({ id: 'b2', title: 'Книга 2', chapters: [] });
  await app.bookTextStore.set('book_b1', { chapters: ['текст'] });
  await app.bookTextStore.set('pdf_b1', 'data:application/pdf;base64,AAA');
  await app.bookTextStore.set('book_b2', { chapters: ['другая'] });

  app.deleteBook('b1');

  assert.strictEqual(app.getBook('b1'), undefined);
  assert.ok(app.getBook('b2'));
  assert.strictEqual(await app.bookTextStore.get('book_b1'), undefined);
  assert.strictEqual(await app.bookTextStore.get('pdf_b1'), undefined);
  assert.deepStrictEqual(await app.bookTextStore.get('book_b2'), { chapters: ['другая'] });
});

/* ============ removePracticeTask ============ */
test('removePracticeTask: удаляет задание, пустую сессию убирает, XP не отзывает', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 1);
  const st = app.getAch();
  st.thematic[d.id] = {
    themes: [{ id: 'th0', title: d.name, desc: '', itemIdxs: [0], xp: 15, sources: { course: 0, quest: 0, practice: 15 }, locked: false }],
    bonus: [], reserve: 0
  };
  app.saveAch(st);
  const xpBefore = JSON.stringify(app.getAch().thematic[d.id]);

  const t1 = { id: 't1', question: 'Q1', answer: 'A1', accepted: true, earnedXP: 10 };
  const t2 = { id: 't2', question: 'Q2', answer: 'A2', accepted: true, earnedXP: 5 };
  const session = { id: 'ps1', topic: 'Тема 1', discId: d.id, tasks: [t1, t2], date: Date.now() };
  app.store_practice.sessions = [session];

  app.removePracticeTask([session], t1);
  let sessions = app.store_practice.sessions;
  assert.strictEqual(sessions.length, 1);
  assert.strictEqual(sessions[0].tasks.length, 1);
  assert.strictEqual(sessions[0].tasks[0].id, 't2');

  app.removePracticeTask([sessions[0]], sessions[0].tasks[0]);
  sessions = app.store_practice.sessions;
  assert.strictEqual(sessions.length, 0, 'сессия без заданий должна удаляться');
  assert.strictEqual(JSON.stringify(app.getAch().thematic[d.id]), xpBefore, 'XP за принятые задания не должен меняться');
});

/* ============ importBackup с частичными/битыми данными ============ */
test('importBackup: книги без chapters, битые типы и отсутствующие поля не ломают импорт', async () => {
  const { app, window } = createApp();
  const ls = window.localStorage;
  ls.setItem('api_roles', JSON.stringify({ quiz: { model: 'keep-me' } }));
  ls.setItem('api_baseurl', 'https://old.example/v1');
  ls.setItem('api_model', 'old-model');
  const savedActivity = { '2026-01-01': 3 };
  app.store.activity = savedActivity;
  app.saveProfile({ name: 'Старое имя' });

  await app.importBackup({
    disciplines: [{ id: 'd_imp', name: 'Импорт', settings: {}, chat: [], journal: [] }],
    books: [{ id: 'b1', title: 'Без глав' }],
    bookTexts: 'not-an-object',
    activity: ['broken-array'],
    profile: 'broken',
    achievements: [1, 2],
    langDict: { not: 'array' },
    api: { roles: ['not', 'object'] },
    practiceSessions: 'bad',
    projects: { bad: true },
    topicMastery: 'bad',
    mistakeJournal: { bad: true }
  });

  assert.strictEqual(app.getDiscipline('d_imp').name, 'Импорт');
  assert.ok(app.getBook('b1'), 'книга без chapters должна сохраниться');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(app.store.activity)), savedActivity);
  assert.strictEqual(app.getProfile().name, 'Старое имя');
  assert.strictEqual(JSON.parse(ls.getItem('api_roles')).quiz.model, 'keep-me');
  assert.strictEqual(ls.getItem('api_baseurl'), 'https://old.example/v1');
  assert.strictEqual(ls.getItem('api_model'), 'old-model');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(app.store_practice.sessions)), []);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(app.getLangDict())), []);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(app.getAllMastery())), []);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(app.store_mistakes.entries)), []);
});

test('importBackup: books без bookTexts не трогает сохранённые тексты, валидные поля импортируются', async () => {
  const { app, window } = createApp();
  await app.bookTextStore.set('book_old', { chapters: ['старый текст'] });
  app.saveBook({ id: 'old', title: 'Старая', chapters: [] });

  await app.importBackup({
    disciplines: [],
    books: [{ id: 'new1', title: 'Новая', chapters: [{ title: 'Гл.1', text: 't' }] }],
    api: { baseUrl: 'https://new.example/v1', model: 'new-model', roles: { material: { maxTokens: 9000 } } },
    langDict: [{ word: 'cat', translation: 'кот' }],
    mistakeJournal: []
  });

  assert.strictEqual(app.getBook('new1').title, 'Новая');
  assert.strictEqual(app.getBook('old'), undefined);
  assert.deepStrictEqual(await app.bookTextStore.get('book_old'), { chapters: ['старый текст'] });
  assert.strictEqual(window.localStorage.getItem('api_baseurl'), 'https://new.example/v1');
  assert.strictEqual(window.localStorage.getItem('api_model'), 'new-model');
  assert.strictEqual(app.getRoleConfig('material').maxTokens, 9000);

  await assert.rejects(() => app.importBackup({}), /не похож на бэкап/);
  await assert.rejects(() => app.importBackup(null), /не похож на бэкап/);
});
