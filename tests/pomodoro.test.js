'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp } = require('./harness');

/* Управляемый клок: pomodoroNow подменяется на счётчик в VM-песочнице */
let clockNow = 0;

function withClock(ts) {
  const ctx = createApp();
  clockNow = ts;
  ctx.sandbox.pomodoroNow = () => clockNow;
  return ctx;
}

function setNow(ts) { clockNow = ts; }

function keydown(document, target, key, opts = {}) {
  const ev = new document.defaultView.KeyboardEvent('keydown', {
    key, code: opts.code || '', ctrlKey: !!opts.ctrlKey, metaKey: !!opts.metaKey,
    altKey: !!opts.altKey, shiftKey: !!opts.shiftKey, bubbles: true, cancelable: true
  });
  target.dispatchEvent(ev);
  return ev;
}

function focusSessions(app) {
  return app.getPomodoroSessions().filter(s => s.mode === 'focus');
}

const T0 = new Date(2026, 4, 10, 10, 0, 0).getTime();

/* ============ Машина состояний ============ */
test('pomodoro: старт/пауза/продолжить/сброс', () => {
  const { app, window } = withClock(T0);
  app.pomodoroReset();
  const started = app.pomodoroStart({ label: 'Глава 3' });
  assert.strictEqual(started.status, 'running');
  assert.strictEqual(started.mode, 'focus');
  assert.strictEqual(started.plannedSec, 25 * 60);
  assert.strictEqual(started.endsAt, T0 + 25 * 60 * 1000);
  assert.strictEqual(app.pomodoroGetState().ctx.label, 'Глава 3');

  setNow(T0 + 30000);
  const paused = app.pomodoroPause();
  assert.strictEqual(paused.status, 'paused');
  assert.strictEqual(paused.remainingSec, 25 * 60 - 30);
  assert.strictEqual(paused.endsAt, null);
  assert.strictEqual(paused.interruptions, 1);
  assert.strictEqual(JSON.parse(window.localStorage.getItem('pomodoro_state')).status, 'paused');

  setNow(T0 + 35000);
  const resumed = app.pomodoroResume();
  assert.strictEqual(resumed.status, 'running');
  assert.strictEqual(resumed.endsAt, T0 + 35000 + (25 * 60 - 30) * 1000);

  const reset = app.pomodoroReset();
  assert.strictEqual(reset.status, 'idle');
  assert.strictEqual(reset.remainingSec, 25 * 60);
  assert.strictEqual(reset.startedAt, null);
  assert.strictEqual(reset.interruptions, 0);
});

test('pomodoro: тик уменьшает remainingSec и учитывает паузу', () => {
  const { app } = withClock(T0);
  app.pomodoroStart({});
  setNow(T0 + 61000);
  const state = app.pomodoroTick();
  assert.strictEqual(state.remainingSec, 25 * 60 - 61);
  assert.strictEqual(state.status, 'running');
});

/* ============ Завершение и логирование ============ */
test('pomodoro: завершение фокуса логируется и начисляет focusSec один раз', () => {
  const { app, window } = withClock(T0);
  app.savePomodoroSettings({ focusMin: 1, autoStartBreak: false });
  app.pomodoroStart({ label: 'Конспект' });
  setNow(T0 + 60000);
  const record = app.pomodoroFinish(T0 + 60000);

  assert.strictEqual(record.completed, true);
  assert.strictEqual(record.actualSec, 60);
  assert.strictEqual(record.mode, 'focus');
  assert.strictEqual(record.label, 'Конспект');

  const sessions = app.getPomodoroSessions();
  assert.strictEqual(sessions.length, 1);
  const key = app.pomodoroSessionDateKey(sessions[0]);
  const day = app.activityDayValue(app.store.activity[key]);
  assert.strictEqual(day.focusSec, 60);

  assert.strictEqual(app.getFocusToday().sessions, 1);
  assert.strictEqual(app.getFocusToday().focusMin, 1);
  assert.strictEqual(app.getFocusToday().goal, 4);

  const counters = app.getAch().counters;
  assert.strictEqual(counters.pomodoroSessions, 1);
  assert.strictEqual(counters.pomodoroFocusMin, 1);
  assert.strictEqual(app.getAch().unlocked.pomodoro_first > 0, true);

  // повторный вызов ничего не дублирует
  app.pomodoroTick();
  app.pomodoroFinish(T0 + 60000);
  assert.strictEqual(focusSessions(app).length, 1);
  assert.strictEqual(app.activityDayValue(app.store.activity[key]).focusSec, 60);
  assert.strictEqual(JSON.parse(window.localStorage.getItem('pomodoro_state')).status, 'idle');
});

test('pomodoro: сессия короче 60 секунд не идёт в активность', () => {
  const { app } = withClock(T0);
  app.pomodoroStart({});
  setNow(T0 + 30000);
  app.pomodoroStop({ confirm: false });
  assert.strictEqual(app.getPomodoroSessions().length, 0);
  assert.strictEqual(Object.keys(app.store.activity).length, 0);
});

test('pomodoro: прерывание логируется как completed:false с числом пауз', () => {
  const { app } = withClock(T0);
  app.pomodoroStart({ label: 'Черновик' });
  setNow(T0 + 40000);
  app.pomodoroPause();
  app.pomodoroResume();
  setNow(T0 + 90000);
  const state = app.pomodoroStop({ confirm: false });

  const sessions = app.getPomodoroSessions();
  assert.strictEqual(sessions.length, 1);
  assert.strictEqual(sessions[0].completed, false);
  assert.strictEqual(sessions[0].actualSec, 90);
  assert.strictEqual(sessions[0].interruptions, 1);
  assert.strictEqual(sessions[0].label, 'Черновик');
  assert.strictEqual(state.status, 'idle');
  assert.strictEqual(app.activityDayValue(app.store.activity[app.pomodoroSessionDateKey(sessions[0])]).focusSec, 90);
});

test('pomodoro: прерывание спрашивает подтверждение через модалку', () => {
  const { app, document } = withClock(T0);
  app.pomodoroStart({});
  setNow(T0 + 120000);

  app.pomodoroStop();
  const modal = document.querySelector('.modal-overlay');
  assert.ok(modal);
  modal.querySelector('.modal-cancel').click();
  assert.strictEqual(app.pomodoroGetState().status, 'running');
  assert.strictEqual(app.getPomodoroSessions().length, 0);

  app.pomodoroStop();
  document.querySelector('.modal-overlay .modal-yes').click();
  assert.strictEqual(app.pomodoroGetState().status, 'idle');
  assert.strictEqual(app.getPomodoroSessions().length, 1);
});

/* ============ Автопереходы ============ */
test('pomodoro: автопереходы и длинный перерыв каждый longEvery-й фокус', () => {
  const { app } = withClock(T0);
  app.savePomodoroSettings({
    focusMin: 1, shortMin: 1, longMin: 1, longEvery: 2,
    autoStartBreak: true, autoStartFocus: false
  });

  app.pomodoroStart({});
  setNow(T0 + 60000);
  app.pomodoroTick();
  let state = app.pomodoroGetState();
  assert.strictEqual(state.mode, 'short');
  assert.strictEqual(state.status, 'running', 'перерыв стартует автоматически');
  assert.strictEqual(state.cycleIndex, 1);

  setNow(T0 + 120000);
  app.pomodoroTick();
  state = app.pomodoroGetState();
  assert.strictEqual(state.mode, 'focus');
  assert.strictEqual(state.status, 'idle', 'фокус не стартует без autoStartFocus');

  app.pomodoroStart({});
  setNow(T0 + 180000);
  app.pomodoroTick();
  state = app.pomodoroGetState();
  assert.strictEqual(state.mode, 'long');
  assert.strictEqual(state.cycleIndex, 2);
  assert.strictEqual(state.status, 'running');
});

test('pomodoro: выключенные автопереходы оставляют таймер в idle', () => {
  const { app } = withClock(T0);
  app.savePomodoroSettings({ focusMin: 1, autoStartBreak: false });
  app.pomodoroStart({});
  setNow(T0 + 60000);
  app.pomodoroTick();
  const state = app.pomodoroGetState();
  assert.strictEqual(state.status, 'idle');
  assert.strictEqual(state.mode, 'short');
  assert.strictEqual(state.remainingSec, 5 * 60);
});

test('pomodoro: пропуск этапа переводит к следующему режиму', () => {
  const { app } = withClock(T0);
  app.savePomodoroSettings({ longEvery: 4 });
  app.pomodoroStart({});
  const state = app.pomodoroSkip();
  assert.strictEqual(state.status, 'idle');
  assert.strictEqual(state.mode, 'short');
  assert.strictEqual(state.cycleIndex, 1);
});

/* ============ Тепловая карта ============ */
test('pomodoro: тепловая карта учитывает focusSec и подсказывает минуты фокуса', () => {
  const { app, document, window } = createApp();
  const todayKey = new Date().toISOString().slice(0, 10);

  window.localStorage.setItem('activity', JSON.stringify({ [todayKey]: 1 }));
  const plain = document.createElement('div');
  app.renderActivityHeatmap(plain);
  const plainCells = plain.querySelectorAll('.activity-grid .activity-cell');
  const plainToday = plainCells[plainCells.length - 1];
  assert.ok(plainToday.classList.contains('l1'));
  assert.ok(!plainToday.getAttribute('title').includes('фокус'));

  window.localStorage.setItem('activity', JSON.stringify({ [todayKey]: { count: 1, focusSec: 120 } }));
  const withFocus = document.createElement('div');
  app.renderActivityHeatmap(withFocus);
  const cells = withFocus.querySelectorAll('.activity-grid .activity-cell');
  const todayCell = cells[cells.length - 1];
  assert.ok(todayCell.classList.contains('l2'), '2 минуты фокуса поднимают уровень дня');
  assert.match(todayCell.getAttribute('title'), /1 действий · фокус 2 мин/);
});

test('pomodoro: getFocusStats агрегирует по дням', () => {
  const { app } = withClock(T0);
  const day = app.pomodoroDateKey(T0);
  const make = (id, endedAt, actualSec) => ({ id, mode: 'focus', startedAt: endedAt - actualSec * 1000, endedAt, plannedSec: 1500, actualSec, completed: true, interruptions: 0 });
  app.applyPomodoroImport({
    pomodoroSessions: [make('a', T0, 1500), make('b', T0 + 3600000, 600), make('c', T0 - 86400000, 60)]
  });
  const stats = app.getFocusStats({ from: day, to: day });
  assert.strictEqual(stats.length, 1);
  assert.strictEqual(stats[0].dateKey, day);
  assert.strictEqual(stats[0].sessions, 2);
  assert.strictEqual(stats[0].focusSec, 2100);
  assert.strictEqual(stats[0].completed, 2);
});

/* ============ Восстановление ============ */
test('pomodoro: восстановление — running с живым endsAt продолжает идти', () => {
  const { app, window } = withClock(T0);
  window.localStorage.setItem('pomodoro_state', JSON.stringify({
    status: 'running', mode: 'focus', plannedSec: 600, remainingSec: 600,
    endsAt: T0 + 300000, startedAt: T0 - 300000, cycleIndex: 0,
    ctx: { label: 'Восстановление' }, interruptions: 0
  }));
  const result = app.pomodoroRestore();
  const state = app.pomodoroGetState();
  assert.strictEqual(result.restored, true);
  assert.strictEqual(state.status, 'running');
  assert.strictEqual(state.remainingSec, 300);
  assert.strictEqual(state.ctx.label, 'Восстановление');
});

test('pomodoro: восстановление — просроченная сессия закрывается и логируется', () => {
  const { app, window } = withClock(T0);
  window.localStorage.setItem('pomodoro_state', JSON.stringify({
    status: 'running', mode: 'focus', plannedSec: 600, remainingSec: 100,
    endsAt: T0 - 60000, startedAt: T0 - 660000, cycleIndex: 0,
    ctx: { label: 'Ночь' }, interruptions: 0
  }));
  const result = app.pomodoroRestore();
  assert.strictEqual(result.completed, true);
  assert.strictEqual(result.notice.body, 'Сессия завершилась, пока приложение было закрыто');

  const sessions = app.getPomodoroSessions();
  assert.strictEqual(sessions.length, 1);
  assert.strictEqual(sessions[0].completed, true);
  assert.strictEqual(sessions[0].actualSec, 600);
  const state = app.pomodoroGetState();
  assert.strictEqual(state.status, 'idle');
  assert.strictEqual(state.mode, 'short');
  assert.ok(app.pomodoroTakeRestoreNotice());
  assert.strictEqual(app.pomodoroTakeRestoreNotice(), null);
});

test('pomodoro: восстановление — paused остаётся на паузе, битый JSON сбрасывается', () => {
  const { app, window } = withClock(T0);
  window.localStorage.setItem('pomodoro_state', JSON.stringify({
    status: 'paused', mode: 'focus', plannedSec: 600, remainingSec: 42,
    endsAt: null, startedAt: T0 - 1000, cycleIndex: 0, ctx: {}, interruptions: 2
  }));
  app.pomodoroRestore();
  let state = app.pomodoroGetState();
  assert.strictEqual(state.status, 'paused');
  assert.strictEqual(state.remainingSec, 42);

  window.localStorage.setItem('pomodoro_state', '{oops');
  const broken = app.pomodoroRestore();
  assert.strictEqual(broken.restored, false);
  state = app.pomodoroGetState();
  assert.strictEqual(state.status, 'idle');
  assert.strictEqual(state.remainingSec, 25 * 60);
  assert.ok(app.getLogs().some(l => l.kind === 'pomodoro_state'));
});

/* ============ Горячие клавиши и оверлей ============ */
test('pomodoro: Ctrl+Shift+P запускает и ставит на паузу', () => {
  const { app, document } = createApp();
  app.pomodoroReset();
  const start = keydown(document, document.body, 'p', { ctrlKey: true, shiftKey: true, code: 'KeyP' });
  assert.ok(start.defaultPrevented);
  assert.strictEqual(app.pomodoroGetState().status, 'running');

  keydown(document, document.body, 'p', { ctrlKey: true, shiftKey: true, code: 'KeyP' });
  assert.strictEqual(app.pomodoroGetState().status, 'paused');
});

test('pomodoro: оверлей открывается, блокирует чужие хоткеи и закрывается Esc', () => {
  const { app, document, sandbox } = createApp();
  const calls = [];
  sandbox.navigate = (...args) => calls.push(args);

  const open = keydown(document, document.body, 'o', { ctrlKey: true, shiftKey: true, code: 'KeyO' });
  assert.ok(open.defaultPrevented);
  const overlay = document.getElementById('focus-overlay');
  assert.ok(overlay);
  assert.strictEqual(overlay.getAttribute('role'), 'dialog');
  assert.ok(app.navLayerIsOpen('focus-overlay'));

  const nav = keydown(document, document.body, '1', { ctrlKey: true, code: 'Digit1' });
  assert.strictEqual(nav.defaultPrevented, false, 'навигация заблокирована оверлеем');
  assert.deepStrictEqual(calls, []);

  const toggle = keydown(document, document.body, 'p', { ctrlKey: true, shiftKey: true, code: 'KeyP' });
  assert.ok(toggle.defaultPrevented, 'таймер переключается поверх оверлея');

  const esc = keydown(document, document.body, 'Escape');
  assert.ok(esc.defaultPrevented);
  assert.strictEqual(document.getElementById('focus-overlay'), null);
  assert.strictEqual(app.navLayerIsOpen('focus-overlay'), false);
});

test('pomodoro: конфликт комбинаций с новыми действиями валидируется', () => {
  const { app } = createApp();
  const conflict = app.validateHotkeyCombo('nav:section:2', 'Ctrl+Shift+P');
  assert.strictEqual(conflict.ok, false);
  assert.strictEqual(conflict.reason, 'conflict');
  assert.strictEqual(conflict.conflictId, 'pomodoro.toggle');
  assert.strictEqual(app.setBinding('nav:section:2', 'Ctrl+Shift+P').ok, false);
  assert.strictEqual(app.setBinding('nav:section:2', 'Ctrl+Shift+J').ok, true);
});

/* ============ Настройки ============ */
test('pomodoro: настройки клампятся и применяются сразу в idle', () => {
  const { app, window } = withClock(T0);
  app.resetPomodoroSettings();
  let settings = app.savePomodoroSettings({ focusMin: 999, shortMin: 0, longEvery: 99, dailyGoalSessions: -5 });
  assert.strictEqual(settings.focusMin, 120);
  assert.strictEqual(settings.shortMin, 1);
  assert.strictEqual(settings.longEvery, 8);
  assert.strictEqual(settings.dailyGoalSessions, 1);

  app.pomodoroReset();
  app.savePomodoroSettings({ focusMin: 10 });
  let state = app.pomodoroGetState();
  assert.strictEqual(state.remainingSec, 600);
  assert.strictEqual(state.plannedSec, 600);
  assert.strictEqual(JSON.parse(window.localStorage.getItem('pomodoro_state')).remainingSec, 600);

  app.resetPomodoroSettings();
  settings = app.getPomodoroSettings();
  assert.strictEqual(settings.focusMin, 25);
  state = app.pomodoroGetState();
  assert.strictEqual(state.remainingSec, 25 * 60);
});

test('pomodoro: форма настроек сохраняет и нормализует значения', () => {
  const { app, document, window } = withClock(T0);
  app.resetPomodoroSettings();
  app.renderPomodoroSettings();
  const box = document.getElementById('settings-focus');
  assert.ok(box, 'секция «Фокус» создана в настройках');

  const input = box.querySelector('[data-pomo-setting="focusMin"]');
  assert.strictEqual(input.value, '25');
  input.value = '999';
  input.dispatchEvent(new window.Event('change'));
  assert.strictEqual(JSON.parse(window.localStorage.getItem('pomodoro_settings')).focusMin, 120);
  assert.strictEqual(input.value, '120');

  const sound = box.querySelector('[data-pomo-bool="sound"]');
  sound.checked = false;
  sound.dispatchEvent(new window.Event('change'));
  assert.strictEqual(app.getPomodoroSettings().sound, false);

  box.querySelector('.pomo-settings-reset').click();
  assert.strictEqual(app.getPomodoroSettings().sound, true);
  assert.strictEqual(box.querySelector('[data-pomo-setting="focusMin"]').value, '25');
});

/* ============ Бэкап ============ */
test('pomodoro: бэкап экспортирует ключи и импортирует со сбросом состояния', async () => {
  const { app, blobs } = withClock(T0);
  app.savePomodoroSettings({ focusMin: 30 });
  app.pomodoroStart({ label: 'Экспорт' });
  await app.exportBackup();
  const backup = JSON.parse(await blobs[blobs.length - 1].text());
  assert.strictEqual(Array.isArray(backup.pomodoroSessions), true);
  assert.strictEqual(backup.pomodoroSettings.focusMin, 30);
  assert.strictEqual(backup.pomodoroState.status, 'running');

  const fresh = createApp();
  await fresh.app.importBackup({ disciplines: [] });
  assert.deepStrictEqual(fresh.app.getPomodoroSessions(), []);
  assert.strictEqual(fresh.app.getPomodoroSettings().focusMin, 25);
  assert.strictEqual(fresh.app.pomodoroGetState().status, 'idle');

  const target = createApp();
  await target.app.importBackup({
    disciplines: [],
    pomodoroSessions: [{ id: 's1', mode: 'focus', startedAt: T0, endedAt: T0 + 60000, plannedSec: 1500, actualSec: 60, completed: false }],
    pomodoroSettings: { focusMin: 40, sound: false },
    pomodoroState: { status: 'running', mode: 'focus', plannedSec: 600, remainingSec: 300, endsAt: T0 + 300000 }
  });
  assert.strictEqual(target.app.getPomodoroSessions().length, 1);
  assert.strictEqual(target.app.getPomodoroSettings().focusMin, 40);
  assert.strictEqual(target.app.getPomodoroSettings().sound, false);
  assert.strictEqual(target.app.pomodoroGetState().status, 'idle', 'чужой running не запускает фантомный таймер');
});

/* ============ Достижения ============ */
test('pomodoro: счётчики достижений и разблокировка на порогах', () => {
  const { app } = createApp();
  let ach = app.getAch();
  assert.strictEqual(ach.counters.pomodoroSessions, 0);
  assert.strictEqual(ach.counters.pomodoroFocusMin, 0);
  assert.strictEqual(ach.counters.pomodoroStreak, 0);

  app.bumpCounter('pomodoroSessions');
  assert.ok(app.getAch().unlocked.pomodoro_first > 0);
  assert.strictEqual(app.getAch().unlocked.pomodoro_flow, undefined);

  app.bumpCounter('pomodoroSessions', 9);
  assert.ok(app.getAch().unlocked.pomodoro_flow > 0);

  app.bumpCounter('pomodoroFocusMin', 600);
  assert.ok(app.getAch().unlocked.pomodoro_marathon > 0);

  app.setPomodoroStreak(6);
  assert.strictEqual(app.getAch().unlocked.pomodoro_streak, undefined);
  app.setPomodoroStreak(7);
  assert.ok(app.getAch().unlocked.pomodoro_streak > 0);

  // старый бэкап без новых счётчиков не ломает getAch
  app.saveAch({ unlocked: {}, thematic: {}, projectAch: [], events: [], lastActive: null, xpPenalty: 0 });
  ach = app.getAch();
  assert.strictEqual(ach.counters.pomodoroSessions, 0);
  assert.strictEqual(ach.counters.pomodoroStreak, 0);
});

/* ============ Виджет и заголовок ============ */
test('pomodoro: виджет в сайдбаре и заголовок окна', () => {
  const { app, document, window } = withClock(T0);
  app.renderPomodoroWidget();
  assert.ok(document.querySelector('#sidebar #sidebar-timer .st-time'));
  assert.strictEqual(document.querySelector('.st-time').textContent, '25:00');

  app.pomodoroStart({});
  assert.match(document.title, /^⏱ 25:00 — AI-тьютор$/);
  setNow(T0 + 30000);
  app.pomodoroTick();
  assert.match(document.title, /^⏱ 24:30 — AI-тьютор$/);

  app.pomodoroPause();
  assert.match(document.title, /^⏸ 24:30 — AI-тьютор$/);
  assert.strictEqual(document.querySelector('.st-time').textContent, '24:30');

  app.pomodoroReset();
  assert.strictEqual(document.title, 'AI-тьютор');
  assert.strictEqual(window.document.title, 'AI-тьютор');
});

test('pomodoro: карточка дашборда показывает цель дня', () => {
  const { app, document } = withClock(T0);
  app.resetPomodoroSettings();
  const card = app.renderPomodoroCard();
  document.getElementById('view-dashboard').appendChild(card);
  assert.match(card.textContent, /Фокус: 0 мин/);
  assert.match(card.textContent, /сессий 0 \/ цель 4/);
  assert.match(card.textContent, /осталось 4 до цели/);
});