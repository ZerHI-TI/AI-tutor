'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp } = require('./harness');

/* ---------- Фикстуры ---------- */
function offsetKey(app, days) {
  return app.dayKey(app.addDays(app.dayKey(app.calendarToday()), days));
}

function makeStage(app, idx, dueKey, extra = {}) {
  return {
    id: 'item_' + idx,
    title: 'Этап ' + (idx + 1),
    description: 'Описание ' + (idx + 1),
    dueDate: dueKey ? app.dayEndTs(dueKey) : null,
    unlockDate: null,
    status: 'pending',
    attempts: 0,
    score: null,
    completedAt: null,
    lesson: { material: false, tasks: false, cards: false },
    materialText: null,
    ...extra
  };
}

function makeDisc(app, items, opts = {}) {
  const d = {
    id: opts.id || 'd_cal',
    name: opts.name || 'Календарная дисциплина',
    createdAt: Date.now(),
    settings: { ...app.DEFAULT_DISC_SETTINGS, ...(opts.settings || {}) },
    plan: {
      goal: 'Цель',
      deadline: opts.deadline || '2099-01-01',
      hoursPerDay: '1',
      createdAt: Date.now(),
      summary: '',
      items
    },
    exam: null,
    chat: [],
    journal: []
  };
  app.saveDiscipline(d);
  return d;
}

function clickEl(node) {
  node.dispatchEvent(new node.ownerDocument.defaultView.MouseEvent('click', { bubbles: true, cancelable: true }));
}

/* ============ Даты ============ */
test('calendar: dayKey и parseDayKey — локальные даты без UTC-сдвига', () => {
  const { app } = createApp();
  assert.strictEqual(app.dayKey(new Date(2026, 4, 12, 0, 0, 0)), '2026-05-12');
  assert.strictEqual(app.dayKey(new Date(2026, 4, 12, 23, 59, 59)), '2026-05-12');
  assert.strictEqual(app.dayKey('2026-05-12'), '2026-05-12');
  assert.strictEqual(app.parseDayKey('2026-05-12').getDate(), 12);
  assert.strictEqual(app.parseDayKey('2026-13-01'), null);
  assert.strictEqual(app.parseDayKey('мусор'), null);
  assert.strictEqual(app.dayKey(app.addDays('2026-12-31', 1)), '2027-01-01');
  assert.strictEqual(app.dayKey(app.addDays('2026-02-28', 1)), '2026-03-01');
});

test('calendar: addWorkDays и workdayCount пропускают выходные', () => {
  const { app } = createApp();
  const friday = '2026-05-15';
  assert.strictEqual(new Date(2026, 4, 15).getDay(), 5);
  assert.strictEqual(app.dayKey(app.addWorkDays(friday, 1, [1, 2, 3, 4, 5])), '2026-05-18');
  assert.strictEqual(app.dayKey(app.addWorkDays(friday, 3, [1, 2, 3, 4, 5])), '2026-05-20');
  assert.strictEqual(app.workdayCount('2026-05-15', '2026-05-17', [1, 2, 3, 4, 5]), 1);
  assert.strictEqual(app.workdayCount('2026-05-15', '2026-05-20', [1, 2, 3, 4, 5]), 4);
  assert.strictEqual(app.isWorkday('2026-05-16', [1, 2, 3, 4, 5]), false);
  assert.strictEqual(app.dayKey(app.nextWorkday('2026-05-15', [1, 2, 3, 4, 5])), '2026-05-18');
});

test('calendar: неделя начинается с Пн или Вс по настройке', () => {
  const { app } = createApp();
  const sunday = new Date(2026, 4, 17);
  assert.strictEqual(sunday.getDay(), 0);
  const mondayStart = app.getWeekStart(sunday, 1);
  assert.strictEqual(app.dayKey(mondayStart), '2026-05-11');
  const sundayStart = app.getWeekStart(sunday, 0);
  assert.strictEqual(app.dayKey(sundayStart), '2026-05-17');
  const days = app.getWeekDays(mondayStart);
  assert.strictEqual(days.length, 7);
  assert.strictEqual(days[0].getDay(), 1);
  assert.strictEqual(days[6].getDay(), 0);
});

test('calendar: месячная сетка — 42 дня и флаг inMonth', () => {
  const { app } = createApp();
  const grid = app.getMonthGrid(2026, 4, 1);
  assert.strictEqual(grid.length, 42);
  assert.strictEqual(grid[0].date.getDay(), 1);
  const current = grid.filter(c => c.inMonth);
  assert.strictEqual(current.length, 31);
  assert.strictEqual(current[0].key, '2026-05-01');
});

/* ============ Настройки и данные ============ */
test('calendar: настройки сливаются с дефолтами и валидируются', () => {
  const { app, window } = createApp();
  const def = app.getCalendarSettings();
  assert.strictEqual(def.firstDayOfWeek, 1);
  assert.strictEqual(def.dayCapacity, 3);
  assert.strictEqual(def.viewMode, 'week');
  window.localStorage.setItem('calendar_settings', JSON.stringify({ firstDayOfWeek: 0, dayCapacity: 99, workdays: [8, 9], viewMode: 'month' }));
  const merged = app.getCalendarSettings();
  assert.strictEqual(merged.firstDayOfWeek, 0);
  assert.strictEqual(merged.dayCapacity, 50);
  assert.deepEqual(merged.workdays, [1, 2, 3, 4, 5]);
  assert.strictEqual(merged.showCompleted, true);
  assert.strictEqual(merged.viewMode, 'month');
  app.setCalendarSettings({ showCompleted: false });
  assert.strictEqual(app.getCalendarSettings().showCompleted, false);
  assert.strictEqual(app.getCalendarSettings().firstDayOfWeek, 0);
});

test('calendar: collectStageEntries собирает этапы всех дисциплин', () => {
  const { app } = createApp();
  const today = offsetKey(app, 0);
  makeDisc(app, [
    makeStage(app, 0, today),
    makeStage(app, 1, null),
    makeStage(app, 2, offsetKey(app, 1), { status: 'done', lesson: { material: true, tasks: true, cards: true } })
  ], { id: 'd_a', name: 'А' });
  makeDisc(app, [makeStage(app, 0, offsetKey(app, 2))], { id: 'd_b', name: 'Б' });

  const all = app.collectStageEntries();
  assert.strictEqual(all.length, 4);
  assert.strictEqual(all.filter(e => !e.dueKey).length, 1);
  assert.strictEqual(all.filter(e => e.completed).length, 1);
  assert.strictEqual(all.find(e => e.discId === 'd_a').color !== all.find(e => e.discId === 'd_b').color, true);
  assert.strictEqual(all.find(e => e.stageId === 'item_0' && e.discId === 'd_a').color.length > 0, true);

  const onlyB = app.collectStageEntries({ discId: 'd_b' });
  assert.strictEqual(onlyB.length, 1);
  assert.strictEqual(app.collectStageEntries({ includeCompleted: false }).length, 3);
  assert.strictEqual(app.getStagesForDay(today).length, 1);
  assert.strictEqual(app.getUndatedStages().length, 1);

  const weekStart = app.getWeekStart(app.calendarToday(), 1);
  const weekKeys = new Set(app.getWeekDays(weekStart).map(d => app.dayKey(d)));
  const expectedWeekCount = all.filter(e => e.dueKey && weekKeys.has(e.dueKey)).length;
  const load = app.getWeekLoad(weekStart);
  assert.strictEqual(load.days.length, 7);
  assert.strictEqual(load.days.reduce((n, d) => n + d.count, 0), expectedWeekCount);
});

test('calendar: countOverdueStages считает по ключу дня', () => {
  const { app } = createApp();
  makeDisc(app, [
    makeStage(app, 0, offsetKey(app, -2)),
    makeStage(app, 1, offsetKey(app, 1)),
    makeStage(app, 2, offsetKey(app, -1), { status: 'done' })
  ]);
  assert.strictEqual(app.countOverdueStages(), 1);
});

/* ============ Сдвиг и каскад ============ */
test('calendar: recomputeUnlockChain — первый null, следующий = день после срока', () => {
  const { app } = createApp();
  const d = makeDisc(app, [
    makeStage(app, 0, offsetKey(app, 1)),
    makeStage(app, 1, offsetKey(app, 3))
  ]);
  app.recomputeUnlockChain(d.id);
  const items = app.getDiscipline(d.id).plan.items;
  assert.strictEqual(items[0].unlockDate, null);
  assert.strictEqual(app.dayKey(items[1].unlockDate), offsetKey(app, 2));
});

test('calendar: setStageDueDate переносит срок и пересчитывает цепочку', () => {
  const { app } = createApp();
  makeDisc(app, [makeStage(app, 0, offsetKey(app, 1)), makeStage(app, 1, offsetKey(app, 5))]);
  const target = offsetKey(app, 4);
  const res = app.setStageDueDate('d_cal', 'item_0', target);
  assert.strictEqual(res.ok, true);
  const items = app.getDiscipline('d_cal').plan.items;
  assert.strictEqual(app.stageDueKey(items[0]), target);
  assert.strictEqual(app.dayKey(items[1].unlockDate), offsetKey(app, 5));
});

test('calendar: setStageDueDate отклоняет завершённый, прошлое и срок раньше открытия', () => {
  const { app } = createApp();
  makeDisc(app, [
    makeStage(app, 0, offsetKey(app, 1)),
    makeStage(app, 1, offsetKey(app, 4)),
    makeStage(app, 2, offsetKey(app, 6), { status: 'done' })
  ]);
  assert.strictEqual(app.setStageDueDate('d_cal', 'item_2', offsetKey(app, 3)).ok, false);
  assert.match(app.setStageDueDate('d_cal', 'item_1', offsetKey(app, 0)).error || '', /открытия/);
  const patched = app.getDiscipline('d_cal');
  patched.settings.lockStages = false;
  app.saveDiscipline(patched);
  assert.match(app.setStageDueDate('d_cal', 'item_0', offsetKey(app, -1)).error || '', /прошлое/);
});

test('calendar: перенос с каскадом просит подтверждение и сдвигает следующие', () => {
  const { app, document } = createApp();
  makeDisc(app, [
    makeStage(app, 0, offsetKey(app, 1)),
    makeStage(app, 1, offsetKey(app, 2)),
    makeStage(app, 2, offsetKey(app, 3))
  ]);
  const res = app.setStageDueDate('d_cal', 'item_0', offsetKey(app, 10));
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.pending, true);
  assert.strictEqual(res.affected.length, 2);
  const overlay = document.querySelector('.modal-overlay');
  assert.ok(overlay);
  clickEl(overlay.querySelector('.modal-yes'));
  const items = app.getDiscipline('d_cal').plan.items;
  assert.strictEqual(app.stageDueKey(items[0]), offsetKey(app, 10));
  assert.strictEqual(app.stageDueKey(items[1]), offsetKey(app, 11));
  assert.strictEqual(app.stageDueKey(items[2]), offsetKey(app, 12));
  assert.ok(app.calendarUndoDepth() > 0);
});

test('calendar: завершённый этап в середине каскада не сдвигается', () => {
  const { app } = createApp();
  const frozenDue = offsetKey(app, 2);
  makeDisc(app, [
    makeStage(app, 0, offsetKey(app, 1)),
    makeStage(app, 1, frozenDue, { status: 'done' }),
    makeStage(app, 2, offsetKey(app, 3))
  ]);
  const res = app.setStageDueDate('d_cal', 'item_0', offsetKey(app, 5), { confirmed: true });
  assert.strictEqual(res.ok, true);
  const items = app.getDiscipline('d_cal').plan.items;
  assert.strictEqual(app.stageDueKey(items[0]), offsetKey(app, 5));
  assert.strictEqual(app.stageDueKey(items[1]), frozenDue);
  assert.strictEqual(app.stageDueKey(items[2]), offsetKey(app, 3));
  assert.strictEqual(app.dayKey(items[2].unlockDate), offsetKey(app, 3));
});

/* ============ Авто-распределение ============ */
test('calendar: авто-распределение по длительности сохраняет порядок и цепочку', () => {
  const { app } = createApp();
  makeDisc(app, [makeStage(app, 0, null), makeStage(app, 1, null), makeStage(app, 2, null)]);
  const start = offsetKey(app, 0);
  const plan = app.autoDistributePlan('d_cal', { mode: 'byDuration', startDate: start, stageDays: 2, skipWeekends: false, capacity: 50 });
  assert.strictEqual(plan.ok, true);
  assert.strictEqual(plan.changes.length, 3);
  assert.deepEqual(plan.changes.map(c => c.to), [offsetKey(app, 1), offsetKey(app, 3), offsetKey(app, 5)]);
  const again = app.autoDistributePlan('d_cal', { mode: 'byDuration', startDate: start, stageDays: 2, skipWeekends: false, capacity: 50 });
  assert.deepEqual(again.changes.map(c => c.to), plan.changes.map(c => c.to));
  assert.strictEqual(app.getDiscipline('d_cal').plan.items[0].dueDate, null); // ничего не записано
});

test('calendar: авто-распределение по дате финиша делит рабочие дни', () => {
  const { app } = createApp();
  makeDisc(app, [makeStage(app, 0, null), makeStage(app, 1, null), makeStage(app, 2, null)]);
  const start = offsetKey(app, 0);
  const finish = offsetKey(app, 9);
  const plan = app.autoDistributePlan('d_cal', { mode: 'byFinish', startDate: start, finishDate: finish, skipWeekends: false });
  assert.strictEqual(plan.ok, true);
  assert.strictEqual(plan.per, 3);
  assert.strictEqual(plan.changes[2].to <= finish, true);
  assert.deepEqual(plan.changes.map(c => c.to), [offsetKey(app, 2), offsetKey(app, 5), offsetKey(app, 8)]);
});

test('calendar: пропуск выходных не ставит сроки на сб/вс', () => {
  const { app } = createApp();
  makeDisc(app, [makeStage(app, 0, null), makeStage(app, 1, null), makeStage(app, 2, null)]);
  const plan = app.autoDistributePlan('d_cal', {
    mode: 'byDuration', startDate: '2026-05-15', stageDays: 1, skipWeekends: true, capacity: 50
  });
  assert.strictEqual(plan.ok, true);
  assert.deepEqual(plan.changes.map(c => c.to), ['2026-05-15', '2026-05-18', '2026-05-19']);
  for (const ch of plan.changes) {
    const day = new Date(ch.to + 'T00:00:00').getDay();
    assert.notStrictEqual(day, 0);
    assert.notStrictEqual(day, 6);
  }
});

test('calendar: авто-распределение не трогает завершённые и (опционально) начатые', () => {
  const { app } = createApp();
  const frozenDue = offsetKey(app, -1);
  makeDisc(app, [
    makeStage(app, 0, frozenDue, { status: 'done' }),
    makeStage(app, 1, null, { attempts: 2 }),
    makeStage(app, 2, null)
  ]);
  const plan = app.autoDistributePlan('d_cal', {
    mode: 'byDuration', startDate: offsetKey(app, 0), stageDays: 1, skipWeekends: false, keepStarted: true, capacity: 50
  });
  assert.strictEqual(plan.ok, true);
  assert.deepEqual(plan.changes.map(c => c.stageId), ['item_2']);
  assert.strictEqual(app.getDiscipline('d_cal').plan.items[0].dueDate, app.dayEndTs(frozenDue));

  const plan2 = app.autoDistributePlan('d_cal', {
    mode: 'byDuration', startDate: offsetKey(app, 0), stageDays: 1, skipWeekends: false, keepStarted: false, capacity: 50
  });
  assert.deepEqual(plan2.changes.map(c => c.stageId), ['item_1', 'item_2']);
});

test('calendar: ошибка «финиш раньше старта» ничего не пишет', () => {
  const { app } = createApp();
  makeDisc(app, [makeStage(app, 0, offsetKey(app, 2))]);
  const before = JSON.stringify(app.getDiscipline('d_cal').plan.items);
  const plan = app.autoDistributePlan('d_cal', {
    mode: 'byFinish', startDate: offsetKey(app, 5), finishDate: offsetKey(app, 1)
  });
  assert.strictEqual(plan.ok, false);
  assert.match(plan.error, /раньше/);
  assert.strictEqual(JSON.stringify(app.getDiscipline('d_cal').plan.items), before);
});

test('calendar: ёмкость дня учитывает другие дисциплины и не ставит два этапа в день', () => {
  const { app } = createApp();
  app.setCalendarSettings({ dayCapacity: 1 });
  makeDisc(app, [makeStage(app, 0, offsetKey(app, 0))], { id: 'd_other' });
  makeDisc(app, [makeStage(app, 0, null), makeStage(app, 1, null), makeStage(app, 2, null)], { id: 'd_cal' });
  const plan = app.autoDistributePlan('d_cal', {
    mode: 'byDuration', startDate: offsetKey(app, 0), stageDays: 1, skipWeekends: false
  });
  assert.strictEqual(plan.ok, true);
  const keys = plan.changes.map(c => c.to);
  assert.strictEqual(new Set(keys).size, keys.length);
  assert.notStrictEqual(keys[0], offsetKey(app, 0));
});

test('calendar: applyAutoDistribute пишет сроки, цепочку и открывает ачивку, undo откатывает', () => {
  const { app } = createApp();
  makeDisc(app, [makeStage(app, 0, offsetKey(app, 2)), makeStage(app, 1, offsetKey(app, 6))]);
  const before = JSON.stringify(app.getDiscipline('d_cal').plan.items.map(i => [i.dueDate, i.unlockDate]));
  const plan = app.autoDistributePlan('d_cal', {
    mode: 'byDuration', startDate: offsetKey(app, 0), stageDays: 1, skipWeekends: false, capacity: 50
  });
  const applied = app.applyAutoDistribute('d_cal', plan.changes);
  assert.strictEqual(applied.ok, true);
  assert.strictEqual(applied.applied, 2);
  const items = app.getDiscipline('d_cal').plan.items;
  assert.strictEqual(app.dayKey(items[1].unlockDate), offsetKey(app, 1));
  assert.ok(app.getAch().unlocked.planner);

  assert.strictEqual(app.undoLastCalendarChange(), true);
  const restored = JSON.stringify(app.getDiscipline('d_cal').plan.items.map(i => [i.dueDate, i.unlockDate]));
  assert.strictEqual(restored, before);
});

/* ============ Вьюха ============ */
test('calendar: недельная сетка показывает карточки, статусы, «Без срока» и перегруз', () => {
  const { app, document } = createApp();
  app.setCalendarSettings({ dayCapacity: 1, viewMode: 'week' });
  const today = offsetKey(app, 0);
  makeDisc(app, [
    makeStage(app, 0, today),
    makeStage(app, 1, today),
    makeStage(app, 2, offsetKey(app, 1)),
    makeStage(app, 3, null),
    makeStage(app, 4, today, { status: 'done' })
  ]);
  app.navigate('calendar');
  assert.ok(document.getElementById('view-calendar').classList.contains('active'));
  assert.strictEqual(document.querySelectorAll('.cal-grid--week .cal-day').length, 7);
  assert.ok(document.querySelectorAll('.cal-stage-chip').length >= 4);
  const statuses = [...document.querySelectorAll('.cal-chip-status')].map(x => x.textContent);
  assert.ok(statuses.includes('сегодня'));
  assert.ok(statuses.includes('завершено'));
  assert.ok(document.querySelector('.cal-day--overload'));
  assert.ok(document.querySelector('.cal-undated').textContent.includes('Без срока'));
  assert.ok(document.querySelector('.cal-undated .cal-stage-chip'));
  assert.strictEqual(document.getElementById('calendar-settings') !== null, true);
});

test('calendar: месячный режим рисует 42 дня и сворачивает лишние карточки', () => {
  const { app, document } = createApp();
  app.setCalendarSettings({ viewMode: 'month', dayCapacity: 10 });
  const today = offsetKey(app, 0);
  makeDisc(app, [0, 1, 2, 3, 4].map(i => makeStage(app, i, today)));
  app.navigate('calendar');
  assert.ok(document.querySelector('.cal-grid--month'));
  assert.strictEqual(document.querySelectorAll('.cal-grid--month .cal-day').length, 42);
  assert.ok(document.querySelector('.cal-day-more'));
  assert.match(document.querySelector('.cal-day-more').textContent, /\+2/);
});

test('calendar: drag-and-drop переносит срок, запрещённый drop подсвечивается', () => {
  const { app, document, window, sandbox } = createApp();
  makeDisc(app, [makeStage(app, 0, null), makeStage(app, 1, offsetKey(app, 3))]);
  const weekStart = app.getWeekStart(app.calendarToday(), 1);
  const futureWeek = app.dayKey(app.addDays(weekStart, 7));
  makeDisc(app, [makeStage(app, 0, app.dayKey(app.addDays(app.parseDayKey(futureWeek), 2)))], { id: 'd_drag' });
  app.navigate('calendar');
  app.calendarShiftPeriod(1);

  const chip = document.querySelector('.cal-stage-chip[data-disc="d_drag"]');
  assert.ok(chip);
  const dt = new sandbox.DataTransfer();
  const start = new window.Event('dragstart', { bubbles: true, cancelable: true });
  start.dataTransfer = dt;
  chip.dispatchEvent(start);
  assert.strictEqual(dt.getData('text/plain'), 'd_drag::item_0');

  const targetKey = app.dayKey(app.addDays(app.parseDayKey(futureWeek), 4));
  const cell = document.querySelector(`.cal-day[data-day="${targetKey}"]`);
  assert.ok(cell);
  const over = new window.Event('dragover', { bubbles: true, cancelable: true });
  over.dataTransfer = dt;
  cell.dispatchEvent(over);
  assert.ok(cell.classList.contains('cal-day--drop'));

  const drop = new window.Event('drop', { bubbles: true, cancelable: true });
  drop.dataTransfer = dt;
  cell.dispatchEvent(drop);
  assert.strictEqual(app.stageDueKey(app.getDiscipline('d_drag').plan.items[0]), targetKey);
  assert.strictEqual(document.querySelectorAll('.cal-day--drop').length, 0);
});

test('calendar: drag-and-drop работает, когда getData недоступен в dragover (как в Chromium)', () => {
  const { app, document, window } = createApp();
  const weekStart = app.getWeekStart(app.calendarToday(), 1);
  const nextWeek = app.dayKey(app.addDays(weekStart, 7));
  makeDisc(app, [makeStage(app, 0, app.dayKey(app.addDays(app.parseDayKey(nextWeek), 2)))], { id: 'd_strict' });
  app.navigate('calendar');
  app.calendarShiftPeriod(1);

  const dt = {
    _data: {},
    effectAllowed: 'all',
    dropEffect: 'none',
    setData(type, value) { this._data[type] = String(value); },
    getData() { return ''; } // браузер не отдаёт данные во время dragover
  };
  const chip = document.querySelector('.cal-stage-chip[data-disc="d_strict"]');
  const start = new window.Event('dragstart', { bubbles: true, cancelable: true });
  start.dataTransfer = dt;
  chip.dispatchEvent(start);

  const targetKey = app.dayKey(app.addDays(app.parseDayKey(nextWeek), 4));
  const cell = document.querySelector(`.cal-day[data-day="${targetKey}"]`);
  const over = new window.Event('dragover', { bubbles: true, cancelable: true });
  over.dataTransfer = dt;
  cell.dispatchEvent(over);
  assert.strictEqual(over.defaultPrevented, true);
  assert.ok(cell.classList.contains('cal-day--drop'));

  const drop = new window.Event('drop', { bubbles: true, cancelable: true });
  drop.dataTransfer = dt;
  cell.dispatchEvent(drop);
  assert.strictEqual(app.stageDueKey(app.getDiscipline('d_strict').plan.items[0]), targetKey);

  // Перетаскивание извне календаря не принимается
  const foreign = new window.Event('dragover', { bubbles: true, cancelable: true });
  foreign.dataTransfer = { getData: () => '', types: ['text/plain'], dropEffect: 'none' };
  cell.dispatchEvent(foreign);
  assert.strictEqual(foreign.defaultPrevented, false);
});

test('calendar: клавиатурный выбор даты через модалку с type=date', () => {
  const { app, document } = createApp();
  const target = offsetKey(app, 4);
  makeDisc(app, [makeStage(app, 0, offsetKey(app, 1))]);
  app.navigate('calendar');
  app.openStageDateEditor('d_cal', 'item_0');
  const input = document.querySelector('.modal-overlay input[type="date"]');
  assert.ok(input);
  assert.strictEqual(input.value, offsetKey(app, 1));
  assert.strictEqual(input.getAttribute('min'), offsetKey(app, 0));
  input.value = target;
  clickEl(document.querySelector('.modal-overlay .modal-ok'));
  assert.strictEqual(app.stageDueKey(app.getDiscipline('d_cal').plan.items[0]), target);
  assert.strictEqual(document.querySelector('.modal-overlay'), null);
});

test('calendar: модалка авто-распределения показывает предпросмотр и применяет', () => {
  const { app, document } = createApp();
  makeDisc(app, [makeStage(app, 0, null), makeStage(app, 1, null)]);
  app.navigate('calendar');
  app.openAutoDistributeModal('d_cal');
  const modal = document.querySelector('.cal-modal');
  assert.ok(modal);
  assert.ok(modal.querySelector('.cal-auto-table'));
  const rows = modal.querySelectorAll('.cal-auto-table tbody tr');
  assert.strictEqual(rows.length, 2);
  const duration = modal.querySelector('.cal-auto-by-duration');
  duration.checked = true;
  duration.dispatchEvent(new document.defaultView.Event('change', { bubbles: true }));
  const days = modal.querySelector('.cal-auto-days');
  days.value = '1';
  days.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
  clickEl(modal.querySelector('.cal-auto-apply'));
  assert.strictEqual(document.querySelector('.cal-modal'), null);
  clickEl(document.querySelector('.modal-overlay .modal-yes'));
  assert.ok(app.getDiscipline('d_cal').plan.items.every(i => i.dueDate));
});

/* ============ Хоткеи, палитра, бэкап, достижения ============ */
test('calendar: хоткеи Ctrl+8 и Ctrl+Shift+←/→ листают период', () => {
  const { app, document, window } = createApp();
  makeDisc(app, [makeStage(app, 0, offsetKey(app, 1))]);
  app.navigate('dashboard');
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: '8', code: 'Digit8', ctrlKey: true, bubbles: true, cancelable: true }));
  assert.ok(document.getElementById('view-calendar').classList.contains('active'));
  const title = document.querySelector('.cal-title').textContent;
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }));
  assert.notStrictEqual(document.querySelector('.cal-title').textContent, title);

  const input = document.createElement('input');
  document.body.appendChild(input);
  app.navigate('dashboard');
  input.dispatchEvent(new window.KeyboardEvent('keydown', { key: '8', code: 'Digit8', ctrlKey: true, bubbles: true, cancelable: true }));
  assert.ok(!document.getElementById('view-calendar').classList.contains('active'));

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  document.body.appendChild(overlay);
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: '8', code: 'Digit8', ctrlKey: true, bubbles: true, cancelable: true }));
  assert.ok(!document.getElementById('view-calendar').classList.contains('active'));
  overlay.remove();
});

test('calendar: команды палитры и бэкап настроек', async () => {
  const { app, blobs } = createApp();
  makeDisc(app, [makeStage(app, 0, offsetKey(app, 1))]);
  const ids = app.buildCommands().map(c => c.id);
  assert.ok(ids.includes('nav:calendar'));
  assert.ok(ids.includes('action:calendar-next'));
  assert.ok(ids.includes('action:auto-distribute:d_cal'));
  assert.ok(app.filterCommands('календарь').some(c => c.id === 'nav:calendar'));

  app.setCalendarSettings({ firstDayOfWeek: 0, dayCapacity: 5, viewMode: 'month' });
  await app.exportBackup();
  const backup = JSON.parse(await blobs[blobs.length - 1].text());
  assert.strictEqual(backup.calendarSettings.dayCapacity, 5);
  assert.strictEqual(backup.calendarSettings.viewMode, 'month');

  await app.importBackup({ disciplines: [], calendarSettings: { dayCapacity: 7 } });
  assert.strictEqual(app.getCalendarSettings().dayCapacity, 7);
  const fresh = createApp();
  await fresh.app.importBackup({ disciplines: [] });
  assert.strictEqual(fresh.app.getCalendarSettings().dayCapacity, 3);
  assert.strictEqual(fresh.app.getCalendarSettings().firstDayOfWeek, 1);
});

test('calendar: ачивка «Ровный ритм» — все этапы истёкшей недели закрыты', () => {
  const { app } = createApp();
  const weekStart = app.getWeekStart(app.calendarToday(), 1);
  const prev = app.dayKey(app.addDays(weekStart, -7));
  const keys = [0, 1, 2].map(i => app.dayKey(app.addDays(app.parseDayKey(prev), i)));
  makeDisc(app, keys.map((k, i) => makeStage(app, i, k, { status: 'done' })));
  assert.strictEqual(app.checkCalendarAchievements(), true);
  assert.ok(app.getAch().unlocked.steady_rhythm);
});