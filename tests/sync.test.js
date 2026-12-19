'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp } = require('./harness');

function makeSession(id, endedAt, actualSec = 120) {
  return {
    id,
    mode: 'focus',
    startedAt: endedAt - actualSec * 1000,
    endedAt,
    plannedSec: actualSec,
    actualSec,
    completed: true,
    interruptions: 0,
    label: null,
    discId: null,
    projectId: null,
    bookId: null
  };
}

test('sync: buildSyncDocument собирает все ключи из хранилищ и не содержит API-ключ', async () => {
  const ctx = createApp();
  const { app, window } = ctx;
  const now = Date.now();
  window.localStorage.setItem('api_key', 'sk-secret-key');

  app.updateTopicMastery({ topic: 'JS', score: 1, attempts: 1, timeSec: 90, difficulty: 5 });
  app.recordMistake({ topic: 'JS', question: 'Что такое замыкание?', userAnswer: 'x', feedback: 'f' });
  app.recordUsage({ ts: now - 1000, role: 'codeReview', model: 'gpt-4o-mini', promptTokens: 100, completionTokens: 50 });
  app.saveUsageBudget({ dayTokens: 5000, action: 'block' });
  app.saveUsagePrices({ 'my-model': { prompt: 1, completion: 2 } });
  app.pomodoroLogSession(makeSession('s1', now - 5000));
  app.savePomodoroStreak({ current: 2, best: 4, lastDay: '2026-01-01', freezes: { used: ['2025-12-30'] }, returnSeenFor: null });
  const quests = app.getQuests();
  app.saveQuests(quests);
  const ach = app.getAch();
  ach.unlocked.first_disc = now;
  ach.questXp = 25;
  app.saveAch(ach);
  app.store.activity = { '2026-01-02': { count: 3, focusSec: 900 } };
  app.store.disciplines = [{ id: 'd1', name: 'JS', plan: { goal: 'g', items: [{ id: 'i1', title: 'Тема', status: 'done', completedAt: now - 2000 }] } }];
  app.setCalendarSettings({ dayCapacity: 4 });
  window.localStorage.setItem('hotkeys', JSON.stringify({ 'nav:sidebar': 'Ctrl+Shift+B' }));

  const doc = app.buildSyncDocument(now);
  assert.strictEqual(doc.version, 1);
  const expected = [
    'topic_mastery', 'mistake_journal', 'usage_log', 'usage_budget', 'usage_prices',
    'pomodoro_sessions', 'pomodoro_streak', 'store_quests', 'ach_state', 'activity',
    'disciplines', 'calendar_settings', 'hotkeys'
  ];
  for (const key of expected) {
    assert.ok(doc.keys[key], `нет ключа ${key}`);
    assert.ok('value' in doc.keys[key], `нет value в ${key}`);
    assert.ok(doc.keys[key].ts > 0, `нет ts в ${key}`);
  }
  const text = JSON.stringify(doc);
  assert.ok(!text.includes('sk-secret-key'));
  assert.ok(!text.includes('api_key'));
  assert.ok(!('api_key' in doc.keys));
  assert.ok(doc.keys.ach_state.value.unlocked.first_disc === now);
  assert.ok(doc.keys.ach_state.ts >= now);
  assert.ok(doc.keys.calendar_settings.value.dayCapacity === 4);
  assert.ok(doc.keys.hotkeys.value['nav:sidebar'] === 'Ctrl+Shift+b');
  assert.ok(doc.keys.topic_mastery.value['js']);
  assert.ok(doc.keys.mistake_journal.value.length === 1);
  assert.ok(doc.keys.usage_log.value.length === 1);
  assert.ok(doc.keys.pomodoro_sessions.value.length === 1);
  assert.ok(doc.keys.pomodoro_streak.value.current === 2);
  assert.ok(doc.keys.activity.value['2026-01-02'].focusSec === 900);
  assert.ok(doc.keys.disciplines.value.length === 1);
  assert.ok(doc.keys.mistake_journal.ts >= doc.keys.mistake_journal.value[0].lastAttemptAt);

  // Экспорт для VS Code кладёт тот же документ в Blob без API-ключа
  const exported = app.exportSyncForVSCode();
  assert.strictEqual(exported.version, 1);
  const blob = ctx.blobs[ctx.blobs.length - 1];
  const parsed = JSON.parse(await blob.text());
  assert.strictEqual(parsed.version, 1);
  assert.ok(parsed.keys.topic_mastery);
  assert.ok(!JSON.stringify(parsed).includes('sk-secret-key'));
});

test('sync: applySyncDocument объединяет mastery, ошибки, usage, pomodoro, ачивки, активность и квесты', () => {
  const ctx = createApp();
  const { app, window } = ctx;
  window.localStorage.setItem('api_key', 'sk-keep-me');
  const now = Date.now();

  // Локальное мастерство + удалённая история
  const local = app.updateTopicMastery({ topic: 'JS', score: 0, attempts: 2, timeSec: 200, difficulty: 5 });
  const localRow = local.history[0];
  const remoteRow = { score: 1, attempts: 1, timeSec: 50, difficulty: 5, at: localRow.at + 1000, sourceId: 'vs' };
  const remoteMastery = {
    js: {
      ...local,
      history: [{ ...localRow }, remoteRow],
      updatedAt: localRow.at + 1000
    }
  };

  // Локальная ошибка и удалённый дубликат «тема + вопрос» с более поздней попыткой
  app.recordMistake({ topic: 'JS', question: 'Что такое замыкание?', userAnswer: 'old', feedback: 'old' });
  const remoteMistake = {
    id: 'm_remote',
    topic: 'JS',
    normTopic: 'js',
    qNorm: 'что такое замыкание',
    discId: null,
    discName: '',
    kind: 'task',
    question: 'Что такое замыкание?',
    options: null,
    correctAnswer: '',
    userAnswer: 'new',
    feedback: 'new feedback',
    difficulty: 5,
    createdAt: now - 10000,
    lastAttemptAt: now + 10000,
    errorCount: 2,
    srs: { stage: 1, reps: 1, dueAt: now + 86400000 },
    resolvedAt: null
  };

  // Usage: дубликат локальной записи + новая запись
  const localUsage = app.recordUsage({ ts: now - 1000, role: 'codeReview', model: 'gpt-4o-mini', promptTokens: 100, completionTokens: 50 });
  const remoteExtra = { ts: now, role: 'codeExplain', model: 'gpt-4o-mini', promptTokens: 300, completionTokens: 100, totalTokens: 400, costUsd: 0.0001, estimated: false };

  // Pomodoro: локальная сессия и удалённая с той же id, но позже + новая
  const localSession = makeSession('s_shared', now - 20000);
  app.pomodoroLogSession(localSession);
  const remoteShared = makeSession('s_shared', now - 15000, 180);
  const remoteNew = makeSession('s_remote', now - 5000);

  // Ачивки
  const localAch = app.getAch();
  localAch.unlocked.old_ach = 500;
  localAch.questXp = 30;
  localAch.counters.tasksAccepted = 2;
  localAch.thematic = {
    d1: {
      themes: [{ id: 'th0', title: 'JS', xp: 100, sources: { course: 100 }, locked: false }],
      bonus: [],
      reserve: 0,
      createdAt: 1000
    }
  };
  localAch.images = { old_ach: 'data:local' };
  app.saveAch(localAch);
  const remoteAch = {
    unlocked: { old_ach: 300, code_clean: 400 },
    questXp: 50,
    counters: { tasksAccepted: 5, codeReviews: 3 },
    events: [{ date: 'd', text: 'event', kind: 'unlock' }],
    thematic: {
      d1: {
        themes: [{ id: 'th0', title: 'JS', xp: 150, sources: { quest: 50 }, locked: false }],
        bonus: [{ id: 'b1', title: 'Bonus', unlocked: 123 }],
        reserve: 20,
        createdAt: 900
      }
    },
    images: { code_clean: 'data:remote' }
  };

  // Локальные «только читаемые» ключи Electron не должны затираться импортом sync
  app.setCalendarSettings({ dayCapacity: 4, defaultStageDays: 5 });
  window.localStorage.setItem('hotkeys', JSON.stringify({ 'nav:sidebar': 'Ctrl+Shift+b' }));
  app.store.disciplines = [
    { id: 'local1', name: 'Локальная', meta: { keep: true }, plan: { goal: 'g', items: [] } },
    { id: 'd1', name: 'Локальная JS', plan: { goal: 'local', items: [] }, settings: { lockStages: false } }
  ];

  // Активность
  app.store.activity = { '2026-01-02': { count: 2, focusSec: 600 } };

  // Квесты: тот же период, прогресс берём максимум
  const localQuests = app.getQuests();
  const savedQuests = JSON.parse(JSON.stringify(localQuests));
  savedQuests.daily.items[0].progress = 0;
  savedQuests.daily.items[0].done = false;
  savedQuests.daily.items[0].xpGiven = false;
  app.saveQuests(savedQuests);
  const remoteQuests = JSON.parse(JSON.stringify(savedQuests));
  remoteQuests.daily.items[0].progress = 1;
  remoteQuests.daily.items[0].done = remoteQuests.daily.items[0].target <= 1;
  const localProgressBefore = localQuests.daily.items[0].progress;

  const doc = {
    version: 1,
    keys: {
      topic_mastery: { value: remoteMastery, ts: now + 1000 },
      mistake_journal: { value: [remoteMistake], ts: now + 10000 },
      usage_log: { value: [localUsage, remoteExtra], ts: now },
      usage_budget: { value: { dayTokens: 1000, monthTokens: 0, dayUsd: 0, monthUsd: 0, action: 'warn' }, ts: now },
      usage_prices: { value: { custom: { prompt: 1, completion: 2 } }, ts: now },
      pomodoro_sessions: { value: [remoteShared, remoteNew], ts: now },
      pomodoro_streak: { value: { current: 1, best: 3, lastDay: '2026-01-02', freezes: { used: ['2025-12-30', '2025-12-31'] }, returnSeenFor: null }, ts: now },
      store_quests: { value: remoteQuests, ts: now },
      ach_state: { value: remoteAch, ts: now },
      activity: { value: { '2026-01-02': { count: 5, focusSec: 300 }, '2026-01-01': 4 }, ts: now },
      disciplines: { value: [{ id: 'd1', name: 'JS', plan: { goal: 'remote', items: [] } }, { id: 'd2', name: 'Новая дисциплина', plan: { goal: 'new', items: [] } }], ts: now },
      calendar_settings: { value: { firstDayOfWeek: 1, showCompleted: true, workdays: [1, 2, 3], defaultStageDays: 3, dayCapacity: 6, skipWeekendsInAuto: true, viewMode: 'week' }, ts: now },
      hotkeys: { value: { 'nav:sidebar': 'Ctrl+Alt+b' }, ts: now },
      api_key: { value: 'sk-evil', ts: now }
    }
  };

  app.applySyncDocument(doc);

  // Мастерство: история объединена, скор пересчитан
  const mastery = app.getTopicMastery('JS');
  assert.strictEqual(mastery.history.length, 2);
  assert.ok(mastery.history.some(h => h.at === remoteRow.at));
  assert.ok(mastery.score > 0);

  // Ошибки: естественный дубликат заменён более поздней записью
  const mistakes = app.store_mistakes.entries;
  assert.strictEqual(mistakes.length, 1);
  assert.strictEqual(mistakes[0].id, 'm_remote');
  assert.strictEqual(mistakes[0].userAnswer, 'new');
  assert.strictEqual(mistakes[0].srs.stage, 1);

  // Usage: дубликат не задвоен, новые записи добавлены, бюджет и цены применены
  const usage = app.getUsageLog();
  assert.strictEqual(usage.length, 2);
  assert.ok(usage.some(e => e.role === 'codeExplain'));
  assert.strictEqual(app.getUsageBudget().dayTokens, 1000);
  assert.strictEqual(app.getUsagePrices().custom.prompt, 1);

  // Pomodoro: конфликт по id разрешён в пользу поздней сессии
  const sessions = app.getPomodoroSessions();
  assert.strictEqual(sessions.length, 2);
  assert.strictEqual(sessions.find(s => s.id === 's_shared').endedAt, remoteShared.endedAt);
  const streak = app.getPomodoroStreak();
  assert.ok(streak.current >= 1);
  assert.ok(streak.best >= 3);
  assert.ok(streak.freezes.used.includes('2025-12-31'));

  // Ачивки: unlocked union (min ts), questXp max, counters max
  const ach = app.getAch();
  assert.strictEqual(ach.unlocked.old_ach, 300);
  assert.strictEqual(ach.unlocked.code_clean, 400);
  assert.strictEqual(ach.questXp, 50);
  assert.strictEqual(ach.counters.tasksAccepted, 5);
  assert.strictEqual(ach.counters.codeReviews, 3);
  // Тематические ачивки и картинки объединяются, а не затираются
  assert.strictEqual(ach.thematic.d1.themes[0].xp, 150);
  assert.strictEqual(ach.thematic.d1.themes[0].sources.course, 100);
  assert.strictEqual(ach.thematic.d1.themes[0].sources.quest, 50);
  assert.strictEqual(ach.thematic.d1.bonus.length, 1);
  assert.strictEqual(ach.thematic.d1.bonus[0].unlocked, 123);
  assert.strictEqual(ach.images.old_ach, 'data:local');
  assert.strictEqual(ach.images.code_clean, 'data:remote');

  // Активность: max по count/focusSec, новые дни добавлены
  assert.strictEqual(app.store.activity['2026-01-02'].count, 5);
  assert.strictEqual(app.store.activity['2026-01-02'].focusSec, 600);
  assert.strictEqual(app.store.activity['2026-01-01'], 4);

  // Квесты: прогресс не уменьшился
  const quests = app.getQuests();
  assert.ok(quests.daily.items[0].progress >= 1);
  assert.ok(quests.daily.items[0].progress >= localProgressBefore);

  // «Только читаемые» ключи Electron сохраняют локальные значения; новые дисциплины добавляются
  assert.strictEqual(app.getCalendarSettings().dayCapacity, 4);
  assert.strictEqual(app.getCalendarSettings().defaultStageDays, 5);
  assert.strictEqual(app.getHotkeyOverrides()['nav:sidebar'], 'Ctrl+Shift+b');
  assert.strictEqual(app.store.disciplines.length, 3);
  const localDisc = app.store.disciplines.find(disc => disc.id === 'd1');
  assert.strictEqual(localDisc.name, 'Локальная JS');
  assert.strictEqual(localDisc.plan.goal, 'local');
  assert.strictEqual(localDisc.settings.lockStages, false);
  assert.strictEqual(app.store.disciplines.find(disc => disc.id === 'local1').meta.keep, true);
  assert.ok(app.store.disciplines.find(disc => disc.id === 'd2'));
  assert.strictEqual(window.localStorage.getItem('api_key'), 'sk-keep-me');
});

test('sync: code-ачивки из VS Code отображаются в профиле Electron и дают XP', () => {
  const { app } = createApp();
  for (const id of ['code_first_review', 'code_clean', 'code_surgeon']) {
    assert.ok(app.GENERIC_ACHIEVEMENTS.find(item => item.id === id), `нет ачивки ${id}`);
  }
  assert.ok(app.icon('code').includes('<path'), 'иконка code должна быть в наборе Electron');
  const before = app.getAchievementCollection();
  const xpBefore = app.totalXP();
  const now = Date.now();
  app.applySyncDocument({
    version: 1,
    keys: {
      ach_state: {
        value: {
          ...app.getAch(),
          unlocked: { code_first_review: now, code_clean: now, code_surgeon: now },
          counters: { ...app.getAch().counters, codeReviews: 12, codeCleanReviews: 5, codeAcceptedStreak: 10 }
        },
        ts: now
      }
    }
  });
  const ach = app.getAch();
  assert.strictEqual(ach.counters.codeReviews, 12);
  assert.strictEqual(ach.counters.codeCleanReviews, 5);
  assert.strictEqual(ach.counters.codeAcceptedStreak, 10);
  assert.ok(app.getAchievementCollection().unlocked >= before.unlocked + 3);
  assert.strictEqual(app.totalXP(), xpBefore + 75);
  const progress = app.achProgress('code_clean', ach);
  assert.ok(progress && progress.done && progress.threshold === 5);
});

test('sync: applySyncDocument отклоняет битый документ и не портит данные', () => {
  const { app, window, document } = createApp();
  window.localStorage.setItem('api_key', 'sk-keep');
  app.recordUsage({ ts: Date.now(), role: 'chat', model: 'gpt-4o-mini', promptTokens: 10, completionTokens: 5 });
  const before = JSON.stringify(app.getUsageLog());

  assert.throws(() => app.applySyncDocument(null), /keys/);
  assert.throws(() => app.applySyncDocument('not json'), /keys/);
  assert.throws(() => app.applySyncDocument({ version: 1 }), /keys/);
  assert.throws(() => app.applySyncDocument({ version: 1, keys: [] }), /keys/);
  assert.strictEqual(JSON.stringify(app.getUsageLog()), before);
  assert.strictEqual(window.localStorage.getItem('api_key'), 'sk-keep');

  // Пустой keys — валидная пустая операция
  assert.strictEqual(app.applySyncDocument({ version: 1, keys: {} }), true);
  assert.strictEqual(JSON.stringify(app.getUsageLog()), before);

  // Элементы блока синхронизации есть в настройках
  assert.ok(document.getElementById('sync-import'));
  assert.ok(document.getElementById('sync-export'));
  assert.ok(document.getElementById('sync-file'));
});
