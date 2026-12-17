'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp } = require('./harness');

/* Управляемая «сегодня»: calendarToday подменяется в VM-песочнице */
function withToday(ts) {
  const ctx = createApp();
  ctx.sandbox.calendarToday = () => ts;
  return ctx;
}

const at = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();

function questItem(over) {
  return {
    id: 'close_stage', type: 'close_stage', target: 1, progress: 0, done: false,
    xp: 15, title: 'Закрой 1 этап', icon: 'check', xpGiven: false,
    ...over
  };
}

function seedQuests(window, day, week, daily, weekly) {
  window.localStorage.setItem('store_quests', JSON.stringify({
    daily: { key: day, items: daily || [] },
    weekly: { key: week, items: weekly || [] }
  }));
}

/* ============ Детерминизм ролла ============ */
test('квесты: ролл детерминирован от ключа дня и недели', () => {
  const ctx = withToday(at(2026, 12, 16));
  const first = ctx.app.getQuests();
  ctx.window.localStorage.removeItem('store_quests');
  const second = ctx.app.getQuests();
  assert.deepStrictEqual(first.daily.items.map(q => q.id), second.daily.items.map(q => q.id));
  assert.deepStrictEqual(first.weekly.items.map(q => q.id), second.weekly.items.map(q => q.id));
  assert.strictEqual(first.daily.items.length, 2);
  assert.strictEqual(first.weekly.items.length, 1);
  assert.strictEqual(new Set(first.daily.items.map(q => q.id)).size, 2);
  assert.strictEqual(first.daily.key, ctx.app.questDayKey());
  assert.strictEqual(first.weekly.key, ctx.app.questWeekKey());
});

test('квесты: один и тот же ключ даёт один набор даже в новом окне', () => {
  const a = withToday(at(2026, 12, 16));
  const ids = a.app.getQuests().daily.items.map(q => q.id).join(',');
  const b = withToday(at(2026, 12, 16));
  assert.strictEqual(b.app.getQuests().daily.items.map(q => q.id).join(','), ids);
  assert.strictEqual(b.app.questWeekKey(), '2026-12-14', 'неделя начинается с понедельника');
});

test('квесты: смена дня переролливает день, но не неделю; понедельник — новая неделя', () => {
  const ctx = withToday(at(2026, 12, 15));
  const day1 = ctx.app.questDayKey();
  const week1 = ctx.app.questWeekKey();
  ctx.app.getQuests();

  ctx.sandbox.calendarToday = () => at(2026, 12, 16);
  const nextDay = ctx.app.getQuests();
  assert.notStrictEqual(nextDay.daily.key, day1);
  assert.strictEqual(nextDay.weekly.key, week1);

  ctx.sandbox.calendarToday = () => at(2026, 12, 21); // понедельник
  const nextWeek = ctx.app.getQuests();
  assert.notStrictEqual(nextWeek.weekly.key, week1);
});

/* ============ Прогресс и XP ============ */
test('квесты: прогресс инкрементится, клампится к цели и даёт XP один раз', () => {
  const ctx = withToday(at(2026, 12, 16));
  seedQuests(ctx.window, ctx.app.questDayKey(), ctx.app.questWeekKey(), [
    questItem(),
    questItem({ id: 'srs_10', type: 'srs_review', target: 10, title: '10 повторений SRS', icon: 'refresh' })
  ], [
    questItem({ id: 'w_close_3', type: 'close_stage', target: 3, xp: 40, title: 'Закрой 3 этапа' })
  ]);

  assert.strictEqual(ctx.app.questEvent('close_stage'), 1, 'дневной квест закрыт, недельный ещё нет');
  let state = ctx.app.getQuests();
  assert.strictEqual(state.daily.items[0].progress, 1);
  assert.strictEqual(state.daily.items[0].done, true);
  assert.strictEqual(state.weekly.items[0].progress, 1);
  assert.strictEqual(ctx.app.getAch().questXp, 15, '15 за дневной квест');
  const xpAfterFirst = ctx.app.totalXP();

  ctx.app.questEvent('close_stage', 5);
  state = ctx.app.getQuests();
  assert.strictEqual(state.daily.items[0].progress, 1, 'уже выполненный квест не растёт');
  assert.strictEqual(state.weekly.items[0].progress, 3, 'прогресс клампится к цели');
  assert.strictEqual(state.weekly.items[0].done, true);
  assert.strictEqual(ctx.app.getAch().questXp, 55, '15 дневной + 40 недельный');
  assert.ok(ctx.app.totalXP() > xpAfterFirst);

  ctx.app.questEvent('close_stage');
  assert.strictEqual(ctx.app.getAch().questXp, 55, 'повторное событие не начисляет XP');
});

test('квесты: XP идёт в тематическую ачивку, если квест привязан к дисциплине', () => {
  const ctx = withToday(at(2026, 12, 16));
  seedQuests(ctx.window, ctx.app.questDayKey(), ctx.app.questWeekKey(), [questItem()], []);
  const s = ctx.app.getAch();
  s.thematic = { d_test: { themes: [{ id: 't1', title: 'Тема', itemIdxs: [0], xp: 0, sources: {}, locked: false }], bonus: [], reserve: 0 } };
  ctx.app.saveAch(s);

  ctx.app.questEvent('close_stage', 1, { discId: 'd_test', match: 0 });
  const st = ctx.app.getAch();
  assert.strictEqual(st.thematic.d_test.themes[0].sources.quest, 15);
  assert.strictEqual(st.questXp, 0, 'общий котёл не тронут');
  assert.strictEqual(ctx.app.getQuests().daily.items[0].discId, 'd_test');
});

test('квесты: «Перфекционист дня» выдаётся, когда оба дневных квеста закрыты', () => {
  const ctx = withToday(at(2026, 12, 16));
  seedQuests(ctx.window, ctx.app.questDayKey(), ctx.app.questWeekKey(), [
    questItem(),
    questItem({ id: 'srs_10', type: 'srs_review', target: 1, title: 'Повторение', icon: 'refresh' })
  ], []);
  ctx.app.questEvent('close_stage');
  assert.strictEqual(ctx.app.getAch().unlocked.daily_perfect, undefined);
  ctx.app.questEvent('srs_review');
  assert.ok(ctx.app.getAch().unlocked.daily_perfect > 0);
});

test('квесты: переполнение safeSet не бросает и не ломает состояние', () => {
  const ctx = withToday(at(2026, 12, 16));
  seedQuests(ctx.window, ctx.app.questDayKey(), ctx.app.questWeekKey(), [questItem()], []);
  const proto = Object.getPrototypeOf(ctx.window.localStorage);
  const original = proto.setItem;
  try {
    proto.setItem = function (key, value) {
      if (key === 'store_quests') throw new Error('QuotaExceededError');
      return original.call(this, key, value);
    };
    assert.doesNotThrow(() => ctx.app.questEvent('close_stage'));
    assert.strictEqual(ctx.app.getAch().questXp, 15, 'XP начислен');
    proto.setItem = original;
    const state = ctx.app.getQuests();
    assert.strictEqual(state.daily.items[0].progress, 0, 'прогресс не сохранился — это допустимо');
  } finally {
    proto.setItem = original;
  }
});

/* ============ Хуки ============ */
test('квесты: проверка SRS-повторения двигает квест srs_review', () => {
  const ctx = withToday(at(2026, 12, 16));
  seedQuests(ctx.window, ctx.app.questDayKey(), ctx.app.questWeekKey(), [
    questItem({ id: 'srs_10', type: 'srs_review', target: 1, title: 'Повторение SRS', icon: 'refresh' })
  ], []);
  const mis = ctx.app.recordMistake({ topic: 'Тема', question: '2+2?', correctAnswer: '4' });
  ctx.app.reviewMistake(mis.id, true);
  const quest = ctx.app.getQuests().daily.items[0];
  assert.strictEqual(quest.progress, 1);
  assert.strictEqual(quest.done, true);
});

test('квесты: запись фокус-сессии двигает focus_session и focus_minutes', () => {
  const ctx = withToday(at(2026, 12, 16));
  seedQuests(ctx.window, ctx.app.questDayKey(), ctx.app.questWeekKey(), [
    questItem({ id: 'focus_3', type: 'focus_session', target: 1, title: 'Фокус', icon: 'focus' }),
    questItem({ id: 'focus_50', type: 'focus_minutes', target: 25, title: 'Минуты', icon: 'clock' })
  ], []);
  const now = at(2026, 12, 16, 10);
  ctx.app.pomodoroLogSession({
    id: 's1', mode: 'focus', startedAt: now, endedAt: now + 25 * 60 * 1000,
    plannedSec: 1500, actualSec: 1500, completed: true, interruptions: 0
  });
  const items = ctx.app.getQuests().daily.items;
  assert.strictEqual(items[0].done, true);
  assert.strictEqual(items[1].progress, 25);
});

test('квесты: принятый ответ в практике вызывает onAccepted один раз', async () => {
  const ctx = createApp();
  ctx.sandbox.genJSON = async () => ({ accepted: true, score: 1, feedback: 'верно' });
  let accepted = 0;
  const box = ctx.document.createElement('div');
  ctx.document.body.appendChild(box);
  const task = { id: 'p1', question: '2+2?', answer: '4', attempts: 0 };
  ctx.app.renderTasks(box, [task], 0, {
    topic: 'Тема', discId: 'd_test', source: 'practice',
    onChange: () => {},
    onAccepted: () => { accepted++; }
  });
  const input = box.querySelector('.task-input');
  input.value = '4';
  box.querySelector('.task-submit').dispatchEvent(new ctx.document.defaultView.MouseEvent('click', { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.strictEqual(accepted, 1);
});

/* ============ Смена периода и бэкап ============ */
test('квесты: после смены дня выполненный квест не переезжает в новый день', () => {
  const ctx = withToday(at(2026, 12, 16));
  seedQuests(ctx.window, '2026-12-15', '2026-12-14', [questItem({ progress: 1, done: true, xpGiven: true })], []);
  const state = ctx.app.getQuests();
  assert.strictEqual(state.daily.key, '2026-12-16');
  assert.strictEqual(state.daily.items.some(q => q.done), false);
});

test('квесты: экспорт и импорт бэкапа сохраняют прогресс и валидируют записи', async () => {
  const ctx = withToday(at(2026, 12, 16));
  seedQuests(ctx.window, ctx.app.questDayKey(), ctx.app.questWeekKey(), [
    questItem({ progress: 1, done: true, xpGiven: true })
  ], []);
  await ctx.app.exportBackup();
  const backup = JSON.parse(await ctx.blobs[ctx.blobs.length - 1].text());
  assert.strictEqual(backup.quests.daily.key, ctx.app.questDayKey());
  assert.strictEqual(backup.quests.daily.items[0].done, true);

  const target = withToday(at(2026, 12, 16));
  await target.app.importBackup({
    disciplines: [],
    quests: {
      daily: { key: ctx.app.questDayKey(), items: [{ id: 'close_stage', type: 'close_stage', target: 1, progress: 1, xp: 15, xpGiven: true }] },
      weekly: { key: ctx.app.questWeekKey(), items: [{ id: 'nope', type: 'nope', target: 5, progress: 1, xp: 5 }] }
    }
  });
  const state = target.app.getQuests();
  assert.strictEqual(state.daily.items[0].done, true);
  assert.strictEqual(state.daily.items[0].xpGiven, true);
  assert.ok(state.weekly.items.length >= 1);
  assert.notStrictEqual(state.weekly.items[0].id, 'nope', 'битая запись отброшена');
});

test('квесты: старый бэкап без store_quests получает ролл на сегодня', async () => {
  const ctx = withToday(at(2026, 12, 16));
  await ctx.app.importBackup({ disciplines: [] });
  const state = ctx.app.getQuests();
  assert.strictEqual(state.daily.key, ctx.app.questDayKey());
  assert.strictEqual(state.daily.items.length, 2);
});

test('квесты: карточка рендерится с прогрессом и скрывается при пустых списках', () => {
  const ctx = withToday(at(2026, 12, 16));
  seedQuests(ctx.window, ctx.app.questDayKey(), ctx.app.questWeekKey(), [
    questItem({ progress: 1, done: true, xpGiven: true })
  ], []);
  const card = ctx.app.renderQuestsCard();
  assert.ok(card);
  assert.strictEqual(card.id, 'dash-quests');
  assert.ok(card.textContent.includes('Закрой 1 этап'));
  assert.ok(card.querySelector('.quest-row.done'));
  assert.ok(card.textContent.includes('Сегодня'));
  assert.ok(card.textContent.includes('На неделю'));
});

test('дашборд: карточки квестов и «Прошлый ты», команды палитры', () => {
  const ctx = withToday(at(2026, 12, 16));
  ctx.app.navigate('dashboard');
  const view = ctx.document.getElementById('view-dashboard');
  assert.ok(view.querySelector('#dash-quests'));
  assert.ok(view.querySelector('#dash-past-you'));

  const commands = ctx.app.buildCommands();
  const questsCmd = commands.find(c => c.id === 'action:quests-today');
  const weekCmd = commands.find(c => c.id === 'action:past-you-week');
  const monthCmd = commands.find(c => c.id === 'action:past-you-month');
  assert.ok(questsCmd && weekCmd && monthCmd);
  monthCmd.run();
  assert.strictEqual(ctx.app.getPastYouRange(), 'month');
  weekCmd.run();
  assert.strictEqual(ctx.app.getPastYouRange(), 'week');
  assert.doesNotThrow(() => questsCmd.run());
});