'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, makeDiscipline } = require('./harness');

/* Управляемые часы: серия считается по pomodoroNow, просрочки — по calendarToday */
function clockApp(ts) {
  let now = ts;
  const ctx = createApp();
  ctx.sandbox.pomodoroNow = () => now;
  ctx.sandbox.calendarToday = () => now;
  ctx.setNow = value => { now = value; };
  return ctx;
}

/* Локальный полдень через offset дней от 10 мая 2026 (без арифметики на 86400000 — DST) */
function slot(offset, base = [2026, 4, 10]) {
  return new Date(base[0], base[1], base[2] + offset, 12, 0, 0).getTime();
}

function keyOf(ts) {
  const d = new Date(ts);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function session(ts, id) {
  const [y, m, d] = keyOf(ts).split('-').map(Number);
  const start = new Date(y, m - 1, d, 10, 0, 0).getTime();
  return { id: id || 's-' + keyOf(ts), mode: 'focus', startedAt: start, endedAt: start + 60000, plannedSec: 1500, actualSec: 60, completed: true, interruptions: 0 };
}

function seedSessions(window, list) {
  window.localStorage.setItem('pomodoro_sessions', JSON.stringify(list));
}

function seedStreak(window, state) {
  window.localStorage.setItem('pomodoro_streak', JSON.stringify(state));
}

/* Массивы из VM-контекста не reference-equal к литералам Node — сравниваем по значению */
function sameList(actual, expected) {
  assert.strictEqual(JSON.stringify(actual), JSON.stringify(expected));
}

/* ============ Серия ============ */
test('streak: три активных дня подряд дают current=3, best=3 и legacy-счётчик', () => {
  const ctx = clockApp(slot(0));
  seedSessions(ctx.window, [session(slot(-2)), session(slot(-1)), session(slot(0))]);
  const state = ctx.app.recomputeStreak();
  assert.strictEqual(state.current, 3);
  assert.strictEqual(state.best, 3);
  assert.strictEqual(state.lastDay, keyOf(slot(0)));
  assert.strictEqual(ctx.app.getAch().counters.pomodoroStreak, 3);
  assert.strictEqual(ctx.app.getStreakState().isReturning, false);
});

test('streak: getStreakState отдаёт остаток заморозок и месяц', () => {
  const ctx = clockApp(slot(0));
  seedSessions(ctx.window, [session(slot(0))]);
  const state = ctx.app.getStreakState();
  assert.strictEqual(state.freezesTotal, 2);
  assert.strictEqual(state.freezesLeft, 2);
  assert.strictEqual(state.monthKey, keyOf(slot(0)).slice(0, 7));
  assert.strictEqual(state.todayActive, true);
});

/* ============ Заморозки ============ */
test('заморозка: один пропущенный день не рвёт серию и тратит один остаток', () => {
  const ctx = clockApp(slot(-3));
  seedSessions(ctx.window, [session(slot(-3)), session(slot(-2))]);
  ctx.app.recomputeStreak();

  ctx.setNow(slot(0));
  seedSessions(ctx.window, [session(slot(-3)), session(slot(-2)), session(slot(0))]);
  const state = ctx.app.recomputeStreak();

  assert.strictEqual(state.current, 3);
  sameList(state.freezes.used, [keyOf(slot(-1))]);
  assert.strictEqual(ctx.app.getFreezesState().left, 1);

  // повторный пересчёт ничего не задваивает
  const again = ctx.app.recomputeStreak();
  sameList(again.freezes.used, [keyOf(slot(-1))]);
  assert.strictEqual(again.current, 3);
  assert.strictEqual(ctx.app.getFreezesState().left, 1);
});

test('заморозка: два пропущенных дня съедают обе заморозки', () => {
  const ctx = clockApp(slot(-3));
  seedSessions(ctx.window, [session(slot(-3))]);
  ctx.app.recomputeStreak();

  ctx.setNow(slot(0));
  seedSessions(ctx.window, [session(slot(-3)), session(slot(0))]);
  const state = ctx.app.recomputeStreak();

  assert.strictEqual(state.current, 2, 'заморозки сохраняют серию, но сами дни не считаются');
  sameList(state.freezes.used, [keyOf(slot(-2)), keyOf(slot(-1))]);
  assert.strictEqual(ctx.app.getFreezesState().left, 0);
});

test('заморозка: три пропущенных дня — обрыв, заморозки не сожжены', () => {
  const ctx = clockApp(slot(-4));
  seedSessions(ctx.window, [session(slot(-4))]);
  const before = ctx.app.recomputeStreak();
  assert.strictEqual(before.current, 1);

  ctx.setNow(slot(0));
  seedSessions(ctx.window, [session(slot(-4))]);
  const state = ctx.app.recomputeStreak();

  assert.strictEqual(state.current, 0);
  assert.strictEqual(state.best, 1, 'лучший результат не уменьшается');
  sameList(state.freezes.used, []);
  assert.strictEqual(ctx.app.getFreezesState().left, 2);

  // новая активность после обрыва начинает новую серию с 1, best остаётся
  seedSessions(ctx.window, [session(slot(-4)), session(slot(0))]);
  const resumed = ctx.app.recomputeStreak();
  assert.strictEqual(resumed.current, 1);
  assert.strictEqual(resumed.best, 1);
  sameList(resumed.freezes.used, []);
});

test('заморозки: лимит считается по каждому месяцу отдельно', () => {
  const feb2 = new Date(2026, 1, 2, 12, 0, 0).getTime();
  const jan31 = new Date(2026, 0, 31, 12, 0, 0).getTime();

  // Январь уже израсходован полностью, но гэп только февральский — лимит февраля свой
  const ctx = clockApp(feb2);
  seedStreak(ctx.window, { current: 0, best: 3, lastDay: '2026-01-31', freezes: { used: ['2026-01-20', '2026-01-21'] } });
  seedSessions(ctx.window, [session(jan31), session(feb2)]);
  const state = ctx.app.recomputeStreak();
  assert.strictEqual(state.current, 2);
  assert.ok(state.freezes.used.includes('2026-02-01'));
  assert.strictEqual(ctx.app.getFreezesState().left, 1);

  // А если гэп требует ещё один день января, где лимит исчерпан, — не тратим ничего
  const blocked = clockApp(feb2);
  seedStreak(blocked.window, { current: 0, best: 3, lastDay: '2026-01-30', freezes: { used: ['2026-01-20', '2026-01-21'] } });
  seedSessions(blocked.window, [session(new Date(2026, 0, 30, 12, 0, 0).getTime()), session(feb2)]);
  const broken = blocked.app.recomputeStreak();
  assert.strictEqual(broken.current, 1, 'февральская активность начинает новую серию, январская — нет');
  sameList(broken.freezes.used, ['2026-01-20', '2026-01-21']);
});

/* ============ Возвращение ============ */
test('getStreakState: «Возвращение» при current=0 и best>0', () => {
  const ctx = clockApp(slot(0));
  seedStreak(ctx.window, { current: 0, best: 5, lastDay: keyOf(slot(-4)), freezes: { used: [] } });
  seedSessions(ctx.window, []);
  const state = ctx.app.getStreakState();
  assert.strictEqual(state.current, 0);
  assert.strictEqual(state.best, 5);
  assert.strictEqual(state.isReturning, true);
  assert.strictEqual(state.todayActive, false);

  seedSessions(ctx.window, [session(slot(0))]);
  const after = ctx.app.getStreakState();
  assert.strictEqual(after.current, 1);
  assert.strictEqual(after.isReturning, false);
  assert.strictEqual(after.todayActive, true);
});

test('ачивка «Вернулся»: первый фокус после паузы от 3 дней, счётчик растёт', () => {
  const ctx = clockApp(slot(0));
  const app = ctx.app;
  seedStreak(ctx.window, { current: 0, best: 2, lastDay: keyOf(slot(-5)), freezes: { used: [] } });
  seedSessions(ctx.window, []);
  app.savePomodoroSettings({ focusMin: 1, autoStartBreak: false });

  app.pomodoroStart({});
  ctx.setNow(slot(0) + 60000);
  app.pomodoroFinish(slot(0) + 60000);

  let ach = app.getAch();
  assert.ok(ach.unlocked.returned > 0);
  assert.strictEqual(ach.returnsCount, 1);
  const firstUnlock = ach.unlocked.returned;

  // второй возврат: счётчик растёт, ачивка повторно не выдаётся
  const state = app.getPomodoroStreak();
  seedStreak(ctx.window, { ...state, lastDay: keyOf(slot(-2)) });
  ctx.setNow(slot(1));
  app.pomodoroSkip(); // после фокуса таймер уходит в перерыв — возвращаемся к фокусу
  app.pomodoroStart({});
  ctx.setNow(slot(1) + 60000);
  app.pomodoroFinish(slot(1) + 60000);

  ach = app.getAch();
  assert.strictEqual(ach.unlocked.returned, firstUnlock);
  assert.strictEqual(ach.returnsCount, 2);
});

test('ачивка «Вернулся»: закрытие просроченного этапа', () => {
  const ctx = clockApp(slot(0));
  const app = ctx.app;
  const d = makeDiscipline(app, 2);
  const item = d.plan.items[0];
  item.dueDate = slot(-2);
  app.saveDiscipline(d);

  assert.strictEqual(app.computeXpPenalty().count, 1);
  app.checkOverduePenalties();
  assert.strictEqual(app.getAch().xpPenalty, 15);

  item.status = 'done';
  item.score = '5/5';
  item.completedAt = slot(0);
  app.onStageCompleted(d, item);

  assert.strictEqual(item.overdueClosed, true);
  assert.strictEqual(item.comebackBonusGiven, true);
  const ach = app.getAch();
  assert.ok(ach.unlocked.returned > 0);
  assert.strictEqual(ach.returnsCount, 1);
  assert.strictEqual(ach.overdueRecoveredCount, 1);

  // как в lessons.js: сохранить этап и сразу пересчитать штраф
  app.saveDiscipline(d);
  assert.strictEqual(app.checkOverduePenalties(), 0);
  assert.strictEqual(app.getAch().xpPenalty, 0);
  assert.strictEqual(app.computeXpPenalty().penalty, 0);
  assert.ok(app.getAch().events.some(e => /Штраф снижен на 15 XP/.test(e.text)));
});

/* ============ Просрочки: пересчёт ============ */
test('computeXpPenalty: 2 просроченных → 30 XP, закрытие этапа снимает 15', () => {
  const ctx = clockApp(slot(0));
  const app = ctx.app;
  const d = makeDiscipline(app, 2);
  d.plan.items[0].dueDate = slot(-3);
  d.plan.items[1].dueDate = slot(-1);
  app.saveDiscipline(d);

  const first = app.computeXpPenalty();
  assert.strictEqual(first.count, 2);
  assert.strictEqual(first.penalty, 30);
  assert.strictEqual(first.list.length, 2);
  assert.strictEqual(first.list[0].stageId, d.plan.items[0].id, 'самый ранний просроченный — первым');
  assert.strictEqual(app.checkOverduePenalties(), 2);
  assert.strictEqual(app.getAch().xpPenalty, 30);

  const stored = app.getDiscipline(d.id);
  const item = stored.plan.items[0];
  assert.strictEqual(app.markOverdueRecovered(item), true);
  assert.strictEqual(app.markOverdueRecovered(item), false, 'флаг ставится один раз');
  assert.strictEqual(app.markComebackBonus(item), true);
  assert.strictEqual(app.markComebackBonus(item), false);
  item.status = 'done';
  app.saveDiscipline(stored);

  assert.strictEqual(app.computeXpPenalty().count, 1);
  assert.strictEqual(app.checkOverduePenalties(), 1);
  assert.strictEqual(app.getAch().xpPenalty, 15);
  assert.strictEqual(app.getAch().overdueRecoveredCount, 1);
});

test('computeXpPenalty: overdueClosed исключает этап из штрафа', () => {
  const ctx = clockApp(slot(0));
  const app = ctx.app;
  const d = makeDiscipline(app, 2);
  const stored = app.getDiscipline(d.id);
  stored.plan.items[0].dueDate = slot(-2);
  stored.plan.items[0].overdueClosed = true;
  stored.plan.items[1].dueDate = slot(-2);
  app.saveDiscipline(stored);

  const computed = app.computeXpPenalty();
  assert.strictEqual(computed.count, 1);
  assert.strictEqual(computed.penalty, 15);
  assert.strictEqual(computed.list[0].stageId, stored.plan.items[1].id);
});

/* ============ Бэкап ============ */
test('бэкап: pomodoro_streak экспортируется и импортируется', async () => {
  const ctx = clockApp(slot(0));
  seedSessions(ctx.window, [session(slot(-1)), session(slot(0))]);
  ctx.app.recomputeStreak();
  await ctx.app.exportBackup();
  const backup = JSON.parse(await ctx.blobs[ctx.blobs.length - 1].text());
  assert.ok(backup.pomodoro_streak);
  assert.strictEqual(backup.pomodoro_streak.current, 2);
  assert.strictEqual(backup.pomodoro_streak.lastDay, keyOf(slot(0)));

  const target = createApp();
  await target.app.importBackup({ disciplines: [], pomodoro_streak: backup.pomodoro_streak });
  const restored = target.app.getPomodoroStreak();
  assert.strictEqual(restored.best, 2);
  assert.strictEqual(restored.lastDay, keyOf(slot(0)));
});

test('бэкап: старый файл без pomodoro_streak получает дефолт из счётчика', async () => {
  const target = createApp();
  await target.app.importBackup({
    disciplines: [],
    achievements: { unlocked: {}, thematic: {}, events: [], counters: { pomodoroStreak: 4 } }
  });
  const state = target.app.getPomodoroStreak();
  assert.strictEqual(state.best, 4);
  assert.strictEqual(state.lastDay, null);
  sameList(state.freezes.used, []);

  const fresh = createApp();
  await fresh.app.importBackup({ disciplines: [] });
  assert.strictEqual(fresh.app.getPomodoroStreak().best, 0);
});

test('бэкап: невалидные заморозки отфильтрованы', async () => {
  const target = createApp();
  await target.app.importBackup({
    disciplines: [],
    pomodoro_streak: {
      current: 2, best: 3, lastDay: '2020-01-01',
      freezes: { used: ['2020-01-02', '2999-01-01', '2020-01-02', 'мусор', 42] }
    }
  });
  const state = target.app.getPomodoroStreak();
  sameList(state.freezes.used, ['2020-01-02']);
  assert.strictEqual(state.best >= 3, true);
});

/* ============ Ачивки и XP ============ */
test('achXP: «Вернулся» стоит 20 XP, остальные — прежние 25', () => {
  const ctx = clockApp(slot(0));
  assert.strictEqual(ctx.app.achXP({ id: 'returned', xp: 20 }), 20);
  assert.strictEqual(ctx.app.achXP({ id: 'first_disc' }), 25);
  assert.strictEqual(ctx.app.achXP(undefined), 25);
  ctx.app.unlockAchievement('returned');
  assert.strictEqual(ctx.app.totalXP(), 20);
});

test('legacy-счётчик: серия из 7 дней даёт ачивку «Дисциплина»', () => {
  const ctx = clockApp(slot(0));
  const sessions = [];
  for (let i = 6; i >= 0; i--) sessions.push(session(slot(-i)));
  seedSessions(ctx.window, sessions);
  ctx.app.recomputeStreak();
  assert.strictEqual(ctx.app.getAch().counters.pomodoroStreak, 7);
  assert.ok(ctx.app.getAch().unlocked.pomodoro_streak > 0);
});

/* ============ UI ============ */
test('UI: «Возвращение» в карточке фокуса, счётчик заморозок в настройках, ачивка в профиле', () => {
  const ctx = clockApp(slot(0));
  const app = ctx.app;
  seedStreak(ctx.window, { current: 0, best: 6, lastDay: keyOf(slot(-10)), freezes: { used: [] } });

  const card = app.renderPomodoroCard();
  ctx.document.getElementById('view-dashboard').appendChild(card);
  assert.match(card.textContent, /Возвращение\. Лучший результат: 6 дней/);
  assert.ok(card.querySelector('.pomo-card-start'), 'CTA «Начать серию»');

  app.renderPomodoroSettings();
  const box = ctx.document.getElementById('settings-focus');
  assert.match(box.querySelector('.pomo-freezes-line').textContent, /Заморозки стрика: 2\/2 в этом месяце/);
  assert.strictEqual(box.querySelector('[data-pomo-setting="freezesPerMonth"]').value, '2');

  app.checkReturnedAchievement({ type: 'overdueStage' });
  app.renderProfile();
  const profile = ctx.document.getElementById('view-profile').textContent;
  assert.match(profile, /Вернулся/);
  assert.match(profile, /Возвращался 1 раз/);
});

test('UI: блок просрочек на дашборде обещает +15 XP и ведёт к этапу', () => {
  const ctx = clockApp(slot(0));
  const app = ctx.app;
  const d = makeDiscipline(app, 2);
  d.plan.items[0].dueDate = slot(-2);
  app.saveDiscipline(d);

  app.renderDashboard();
  const view = ctx.document.getElementById('view-dashboard');
  assert.match(view.textContent, /Просрочено 1 этап, −15 XP/);
  assert.match(view.textContent, /Закрой один сегодня — вернёшь \+15 XP/);
  assert.ok(view.querySelector('.dash-overdue-open'));
});

test('UI: тултип сайдбар-таймера показывает серию и лучший результат', () => {
  const ctx = clockApp(slot(0));
  seedStreak(ctx.window, { current: 2, best: 9, lastDay: keyOf(slot(0)), freezes: { used: [] } });
  seedSessions(ctx.window, [session(slot(-1)), session(slot(0))]);
  ctx.app.renderPomodoroWidget();
  assert.strictEqual(ctx.app.updatePomodoroStreakTooltip(), 'Серия 2 · Лучшее 9');
  assert.strictEqual(ctx.document.getElementById('sidebar-timer').title, 'Серия 2 · Лучшее 9');
});