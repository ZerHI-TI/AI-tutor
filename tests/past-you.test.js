'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp } = require('./harness');

function baseToday() {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d.getTime();
}

const DAY = 24 * 60 * 60 * 1000;
const shift = (ts, days) => ts + days * DAY;

function setup(now) {
  const ctx = createApp();
  ctx.sandbox.calendarToday = () => now;
  return ctx;
}

function setDisciplines(window, items) {
  window.localStorage.setItem('disciplines', JSON.stringify([{
    id: 'd_test', name: 'Тест', createdAt: 1,
    settings: {}, plan: { goal: 'Цель', items }
  }]));
}

function stageItem(id, status, completedAt) {
  return { id, title: id, dueDate: 1, status, attempts: 1, score: '5/5', completedAt, lesson: { material: true, tasks: true, cards: true } };
}

function focusSession(id, startedAt, actualSec, completed = true) {
  return {
    id, mode: 'focus', startedAt, endedAt: startedAt + actualSec * 1000,
    plannedSec: actualSec, actualSec, completed, interruptions: 0,
    label: null, discId: null, projectId: null, bookId: null
  };
}

test('past-you: агрегирует этапы, фокус, точность и практику по локальным дням', () => {
  const now = baseToday();
  const ctx = setup(now);
  setDisciplines(ctx.window, [
    stageItem('s_today', 'done', shift(now, -1)),
    stageItem('s_prev', 'done', shift(now, -10)),
    stageItem('s_open', 'pending', null)
  ]);
  ctx.window.localStorage.setItem('pomodoro_sessions', JSON.stringify([
    focusSession('f1', shift(now, -2), 1500),
    focusSession('f2', shift(now, -8), 600),
    focusSession('f3', shift(now, -1), 900, false)
  ]));
  ctx.window.localStorage.setItem('topic_mastery', JSON.stringify({
    'tema': {
      key: 'tema', topic: 'Тема', normTopic: 'тема', discId: null,
      history: [
        { score: 1, attempts: 1, timeSec: 10, difficulty: 5, at: shift(now, -3) },
        { score: 0.5, attempts: 2, timeSec: 20, difficulty: 5, at: shift(now, -4) },
        { score: 1, attempts: 1, timeSec: 10, difficulty: 5, at: shift(now, -9) }
      ]
    }
  }));
  ctx.window.localStorage.setItem('practice_sessions', JSON.stringify([
    { id: 'p1', topic: 'Тема', discId: 'd_test', difficulty: 'normal', date: shift(now, -1), tasks: [{ accepted: true }, { accepted: true }, { accepted: false }] },
    { id: 'p2', topic: 'Тема', discId: 'd_test', difficulty: 'normal', date: shift(now, -9), tasks: [{ accepted: true }] }
  ]));

  const summary = ctx.app.getPeriodSummary('week', 0);
  assert.strictEqual(summary.stages, 1);
  assert.strictEqual(summary.stagesApprox, false);
  assert.strictEqual(summary.focusMin, 25);
  assert.strictEqual(summary.focusSessions, 1, 'прерванная сессия не считается');
  assert.strictEqual(summary.accuracy, 75);
  assert.strictEqual(summary.practice, 2);
  assert.strictEqual(summary.days, 7);

  const previous = ctx.app.getPeriodSummary('week', 1);
  assert.strictEqual(previous.stages, 1);
  assert.strictEqual(previous.focusMin, 10);
  assert.strictEqual(previous.accuracy, 100);
  assert.strictEqual(previous.practice, 1);

  const cmp = ctx.app.compareWithPast('week');
  assert.strictEqual(cmp.deltas.stages, 0);
  assert.strictEqual(cmp.deltas.focusMin, 15);
  assert.strictEqual(cmp.deltas.accuracy, -25);
  assert.strictEqual(cmp.deltas.practice, 1);
  assert.strictEqual(cmp.trend.stages, 'flat');
  assert.strictEqual(cmp.trend.focusMin, 'up');
  assert.strictEqual(cmp.trend.accuracy, 'down');
  assert.strictEqual(cmp.trend.practice, 'up');
});

test('past-you: месяц шире недели и включает более старые записи', () => {
  const now = baseToday();
  const ctx = setup(now);
  setDisciplines(ctx.window, [
    stageItem('s_recent', 'done', shift(now, -1)),
    stageItem('s_old', 'done', shift(now, -20)),
    stageItem('s_ancient', 'done', shift(now, -40))
  ]);
  const month = ctx.app.getPeriodSummary('month', 0);
  assert.strictEqual(month.stages, 2);
  assert.strictEqual(month.days, 30);
  const week = ctx.app.getPeriodSummary('week', 0);
  assert.strictEqual(week.stages, 1);
});

test('past-you: границы периода включают первый и последний день', () => {
  const now = baseToday();
  const ctx = setup(now);
  const period = ctx.app.pastYouPeriod('week', 0);
  const startTs = ctx.app.dayStartTs(period.startKey);
  const endTs = ctx.app.dayEndTs(period.endKey);
  setDisciplines(ctx.window, [
    stageItem('s_start', 'done', startTs),
    stageItem('s_end', 'done', endTs),
    stageItem('s_before', 'done', startTs - 1),
    stageItem('s_after', 'done', endTs + 1)
  ]);
  const summary = ctx.app.getPeriodSummary('week', 0);
  assert.strictEqual(summary.stages, 2);
  assert.strictEqual(period.endKey, ctx.app.dayKey(now));
});

test('past-you: без completedAt используется активность с пометкой «~»', () => {
  const now = baseToday();
  const ctx = setup(now);
  setDisciplines(ctx.window, [stageItem('s_legacy', 'done', null)]);
  ctx.window.localStorage.setItem('activity', JSON.stringify({
    [ctx.app.dayKey(shift(now, -1))]: 2,
    [ctx.app.dayKey(shift(now, -2))]: { count: 3, focusSec: 600 }
  }));
  const summary = ctx.app.getPeriodSummary('week', 0);
  assert.strictEqual(summary.stages, 5);
  assert.strictEqual(summary.stagesApprox, true);
});

test('past-you: без меток времени точность скрывается, а сравнение не врёт', () => {
  const now = baseToday();
  const ctx = setup(now);
  ctx.window.localStorage.setItem('topic_mastery', JSON.stringify({
    tema: { key: 'tema', topic: 'Тема', history: [{ score: 1, attempts: 1, timeSec: 5, difficulty: 3 }] }
  }));
  const summary = ctx.app.getPeriodSummary('week', 0);
  assert.strictEqual(summary.accuracy, null);
  const cmp = ctx.app.compareWithPast('week');
  assert.strictEqual(cmp.deltas.accuracy, null);
  assert.strictEqual(cmp.trend.accuracy, null);
});

test('past-you: пустой предыдущий период сравним с нулём и даёт подсказку', () => {
  const now = baseToday();
  const ctx = setup(now);
  setDisciplines(ctx.window, [stageItem('s_today', 'done', now)]);
  const cmp = ctx.app.compareWithPast('week');
  assert.strictEqual(cmp.previous.stages, 0);
  assert.strictEqual(cmp.deltas.stages, 1);
  assert.strictEqual(cmp.trend.stages, 'up');

  const card = ctx.app.renderPastYouCard();
  assert.ok(card);
  assert.match(card.textContent, /Начинаем считать с этой недели/);
  assert.match(card.textContent, /Неделя/);
  assert.match(card.textContent, /Месяц/);
});

test('past-you: переключение периода меняет состояние и перерисовывает карточку', () => {
  const now = baseToday();
  const ctx = setup(now);
  ctx.app.setPastYouRange('month');
  assert.strictEqual(ctx.app.getPastYouRange(), 'month');
  assert.strictEqual(ctx.app.setPastYouRange('nope'), 'month');
  const card = ctx.app.renderPastYouCard({ extended: true });
  assert.ok(card.textContent.includes('Практика'));
  const buttons = [...card.querySelectorAll('button')];
  assert.strictEqual(buttons.length, 2);
  assert.ok(buttons[1].classList.contains('primary'));
  buttons[0].dispatchEvent(new ctx.document.defaultView.MouseEvent('click', { bubbles: true }));
  assert.strictEqual(ctx.app.getPastYouRange(), 'week');
});