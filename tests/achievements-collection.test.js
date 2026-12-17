'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp } = require('./harness');

const DAY = 24 * 60 * 60 * 1000;

function baseToday(hour = 12) {
  const d = new Date();
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
}

function setup(now) {
  const ctx = createApp();
  ctx.sandbox.calendarToday = () => now;
  return ctx;
}

function localAt(base, dayOffset, hour, minute = 0) {
  const d = new Date(base + dayOffset * DAY);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

function focusRecord(id, startedAt, actualSec = 1500, over = {}) {
  return {
    id, mode: 'focus', startedAt, endedAt: startedAt + actualSec * 1000,
    plannedSec: actualSec, actualSec, completed: true, interruptions: 0,
    label: null, discId: null, projectId: null, bookId: null, ...over
  };
}

test('collection: считает разделы и проценты по умолчанию', () => {
  const ctx = createApp();
  const coll = ctx.app.getAchievementCollection();
  const genericTotal = ctx.app.GENERIC_ACHIEVEMENTS.filter(a => !a.secret).length;
  const secretTotal = ctx.app.GENERIC_ACHIEVEMENTS.filter(a => a.secret).length;
  assert.strictEqual(coll.bySection.generic.total, genericTotal);
  assert.strictEqual(coll.bySection.secret.total, secretTotal);
  assert.strictEqual(coll.bySection.thematic.total, 0);
  assert.strictEqual(coll.unlocked, 0);
  assert.strictEqual(coll.total, genericTotal + secretTotal);
  assert.strictEqual(coll.percent, 0);
});

test('collection: тематические, бонусные и проектные ачивки попадают в раздел thematic', () => {
  const ctx = createApp();
  const s = ctx.app.getAch();
  s.thematic = {
    d_test: {
      themes: [
        { id: 't1', title: 'Тема', xp: 150, sources: {}, locked: false },
        { id: 't2', title: 'Тема 2', xp: 0, sources: {}, locked: false }
      ],
      bonus: [{ id: 'b1', title: 'Бонус', desc: '', unlocked: 123 }],
      reserve: 0
    }
  };
  s.projectAch = [{ id: 'pr1', name: 'Проект', desc: '', icon: 'layers', ts: 1 }];
  ctx.app.saveAch(s);

  const coll = ctx.app.getAchievementCollection();
  assert.strictEqual(coll.bySection.thematic.total, 4);
  assert.strictEqual(coll.bySection.thematic.unlocked, 3);
});

test('секреты: ночная и ранняя ачивки разблокируются через achEvent', () => {
  const now = baseToday();
  const ctx = setup(now);
  const night = localAt(now, 0, 23, 30);
  ctx.app.achEvent('focus_session', { record: focusRecord('n1', night, 600) });
  assert.ok(ctx.app.getAch().unlocked.night_owl > 0);

  const morning = localAt(now, 0, 6, 30);
  ctx.app.achEvent('stage_completed', { at: morning });
  assert.ok(ctx.app.getAch().unlocked.early_bird > 0);

  const evening = localAt(now, 0, 12);
  ctx.app.achEvent('stage_completed', { at: evening });
  assert.ok(ctx.app.getAch().unlocked.early_bird > 0, 'условие уже выполнено');
});

test('секреты: глубокий фокус, марафон дня, экзамен, возврат и главы', () => {
  const now = baseToday();
  const ctx = setup(now);
  const longStart = localAt(now, 0, 10);
  ctx.app.achEvent('focus_session', { record: focusRecord('d1', longStart, 3600) });
  assert.ok(ctx.app.getAch().unlocked.deep_focus > 0);

  const day = localAt(now, 0, 9);
  const sessions = [];
  for (let i = 0; i < 7; i++) sessions.push(focusRecord('m' + i, day + i * 3600000, 1500));
  ctx.window.localStorage.setItem('pomodoro_sessions', JSON.stringify(sessions));
  ctx.app.achEvent('focus_session', { record: sessions[0] });
  assert.ok(ctx.app.getAch().unlocked.marathoner_day > 0);

  ctx.app.achEvent('exam_passed', { pct: 100 });
  assert.ok(ctx.app.getAch().unlocked.flawless_exam > 0);
  ctx.app.achEvent('overdue_stage', { item: { id: 's1' } });
  assert.ok(ctx.app.getAch().unlocked.comeback_stage > 0);

  ctx.app.recordDailyCount('chapter');
  ctx.app.recordDailyCount('chapter');
  ctx.app.achEvent('chapter_done');
  assert.strictEqual(ctx.app.getAch().unlocked.bookworm, undefined, 'двух глав недостаточно');
  ctx.app.recordDailyCount('chapter');
  ctx.app.achEvent('chapter_done');
  assert.ok(ctx.app.getAch().unlocked.bookworm > 0);
});

test('секреты: полиглот недели требует 7 дней подряд с повторениями', () => {
  const now = baseToday();
  const ctx = setup(now);
  const log = {};
  for (let i = 0; i < 7; i++) log[ctx.app.dayKey(now - i * DAY)] = 1;
  ctx.window.localStorage.setItem('lang_log', JSON.stringify(log));
  ctx.app.achEvent('lang_reviewed');
  assert.ok(ctx.app.getAch().unlocked.polyglot_week > 0);
});

test('секреты: повторное событие не начисляет XP заново', () => {
  const now = baseToday();
  const ctx = setup(now);
  const night = localAt(now, 0, 23, 15);
  ctx.app.achEvent('focus_session', { record: focusRecord('n1', night, 600) });
  const once = ctx.app.totalXP();
  const stamp = ctx.app.getAch().unlocked.night_owl;
  ctx.app.achEvent('focus_session', { record: focusRecord('n2', night, 600) });
  assert.strictEqual(ctx.app.totalXP(), once);
  assert.strictEqual(ctx.app.getAch().unlocked.night_owl, stamp);
});

test('questXp: общий котёл входит в totalXP и переживает бэкап', async () => {
  const ctx = createApp();
  ctx.app.addQuestXP(30);
  assert.strictEqual(ctx.app.getAch().questXp, 30);
  assert.strictEqual(ctx.app.totalXP(), 30);

  await ctx.app.exportBackup();
  const backup = JSON.parse(await ctx.blobs[ctx.blobs.length - 1].text());
  assert.strictEqual(backup.achievements.questXp, 30);

  const fresh = createApp();
  await fresh.app.importBackup({ disciplines: [], achievements: backup.achievements });
  assert.strictEqual(fresh.app.getAch().questXp, 30);
  assert.strictEqual(fresh.app.totalXP(), 30);
});

test('профиль: скрытые секреты показывают «???», подсказку и прогресс коллекции', () => {
  const ctx = createApp();
  const def = ctx.app.GENERIC_ACHIEVEMENTS.find(a => a.id === 'marathoner_day');
  assert.ok(def.secret);
  assert.match(def.hint, /помидор/);
  assert.ok(ctx.app.GENERIC_ACHIEVEMENTS.every(a => !a.secret || typeof a.hint === 'string'));

  ctx.app.renderProfile();
  const view = ctx.document.getElementById('view-profile');
  const text = view.textContent;
  assert.match(text, /Открыто \d+ из \d+/);
  assert.match(text, /\?\?\?/);
  assert.match(text, /Семь помидоров на одной тарелке/);

  const cards = [...view.querySelectorAll('.ach-card')];
  const lockedSecret = cards.find(c => c.querySelector('.ach-hint'));
  assert.ok(lockedSecret);
  assert.strictEqual(lockedSecret.querySelector('.ach-name').textContent, '???');
});

test('профиль: разблокированные ачивки идут первыми', () => {
  const ctx = createApp();
  ctx.app.unlockAchievement('night_owl');
  ctx.app.renderProfile();
  const cards = [...ctx.document.getElementById('view-profile').querySelectorAll('.ach-card')];
  assert.ok(cards[0].classList.contains('unlocked'));
});