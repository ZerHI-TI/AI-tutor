'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, makeDiscipline } = require('./harness');

function at(y, m, d, h = 12, min = 0) {
  return new Date(y, m - 1, d, h, min, 0, 0).getTime();
}

function localParts(ts) {
  const d = new Date(ts);
  return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), min: d.getMinutes() };
}

test('freeze: состояние по умолчанию неактивно, заморозка и разморозка в один день дают сдвиг 0', () => {
  const { app, sandbox } = createApp();
  const now = at(2026, 1, 10, 12);
  sandbox.calendarToday = () => now;
  assert.deepStrictEqual(JSON.parse(JSON.stringify(app.normalizeFreeze(null))), { active: false, startedAt: 0, startedDay: '', totalDays: 0 });

  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  const due = at(2026, 1, 12, 15, 30);
  disc.plan.items[0].dueDate = due;
  app.saveDiscipline(disc);

  assert.strictEqual(app.freezeDiscipline(disc), true);
  let saved = app.getDiscipline(d.id);
  assert.strictEqual(saved.freeze.active, true);
  assert.strictEqual(saved.freeze.startedAt, now);
  assert.strictEqual(saved.freeze.startedDay, '2026-01-10');
  assert.strictEqual(app.freezeDiscipline(saved), false, 'повторная заморозка идемпотентна');

  const res = app.unfreezeDiscipline(saved);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.shiftDays, 0);
  saved = app.getDiscipline(d.id);
  assert.strictEqual(saved.freeze.active, false);
  assert.strictEqual(saved.plan.items[0].dueDate, due);
  assert.strictEqual(saved.freeze.totalDays, 0);
});

test('freeze: замороженный курс исключён из просрочек, штрафов, бейджей и напоминаний, этапы не открываются', () => {
  const { app, sandbox, window } = createApp();
  const now = at(2026, 1, 10, 12);
  sandbox.calendarToday = () => now;
  const d = makeDiscipline(app, 2);
  const disc = app.getDiscipline(d.id);
  disc.plan.items[0].dueDate = at(2026, 1, 9, 10);
  disc.plan.items[1].dueDate = at(2026, 1, 20, 10);
  disc.plan.items[1].unlockDate = at(2026, 1, 11, 0);
  app.saveDiscipline(disc);

  app.checkOverduePenalties();
  assert.strictEqual(app.computeXpPenalty().count, 1, 'до заморозки просрочка есть');
  assert.ok(app.getAch().xpPenalty > 0);

  const frozen = app.getDiscipline(d.id);
  app.freezeDiscipline(frozen);
  assert.strictEqual(app.computeXpPenalty().count, 0);
  assert.strictEqual(app.computeXpPenalty().penalty, 0);
  assert.strictEqual(app.countOverdueStages(), 0);
  app.checkOverduePenalties();
  assert.strictEqual(app.getAch().xpPenalty, 0);

  const achState = { thematic: { [d.id]: { themes: [{ title: 'Тема', xp: 100 }] } } };
  const rank = app.disciplineRankProgress(d.id, achState);
  assert.ok(rank);
  assert.strictEqual(rank.penalty, 0);

  app.notifications.config.enabled = true;
  app.notifications.config.triggers.overdue.enabled = true;
  app.notifications.config.triggers.today.enabled = true;
  window.notify.calls.length = 0;
  app.notifications.collectOverdue();
  app.notifications.collectToday();
  assert.strictEqual(window.notify.calls.filter(c => c.type === 'show').length, 0, 'напоминания по замороженному курсу не отправляются');

  const later = at(2026, 1, 20, 12);
  const saved = app.getDiscipline(d.id);
  assert.strictEqual(app.isStageLocked(saved, saved.plan.items[1], later), true, 'этап не открывается по календарю во время заморозки');
  const unlockedDisc = app.getDiscipline(d.id);
  unlockedDisc.freeze.active = false;
  app.saveDiscipline(unlockedDisc);
  assert.strictEqual(app.isStageLocked(app.getDiscipline(d.id), app.getDiscipline(d.id).plan.items[1], later), false, 'без заморозки этап бы открылся');

  const again = app.getDiscipline(d.id);
  app.freezeDiscipline(again);
  assert.strictEqual(app.autoDistributePlan(d.id).ok, false);
  assert.match(app.autoDistributePlan(d.id).error, /заморожен/i);
  assert.strictEqual(app.planStageMove(d.id, again.plan.items[0].id, '2026-01-25').ok, false);
  assert.strictEqual(app.applyAutoDistribute(d.id, [{ stageId: again.plan.items[0].id, dueTs: at(2026, 1, 25) }]).ok, false);
});

test('freeze: разморозка сдвигает сроки незавершённых этапов на локальные дни и возвращает старые просрочки', () => {
  const { app, sandbox } = createApp();
  const day1 = at(2026, 1, 10, 12);
  sandbox.calendarToday = () => day1;
  const d = makeDiscipline(app, 3);
  const disc = app.getDiscipline(d.id);
  const oldOverdueDue = at(2026, 1, 9, 9);
  const doneDue = at(2026, 1, 10, 10);
  const futureDue = at(2026, 1, 12, 15, 30);
  const futureUnlock = at(2026, 1, 11, 0);
  disc.plan.items[0].dueDate = oldOverdueDue;
  disc.plan.items[1].dueDate = doneDue;
  disc.plan.items[1].status = 'done';
  disc.plan.items[1].completedAt = at(2026, 1, 9, 18);
  disc.plan.items[1].lessons[0].completedAt = at(2026, 1, 9, 18);
  disc.plan.items[1].check.completedAt = at(2026, 1, 9, 18);
  disc.plan.items[2].dueDate = futureDue;
  disc.plan.items[2].unlockDate = futureUnlock;
  app.saveDiscipline(disc);
  app.freezeDiscipline(app.getDiscipline(d.id));

  // прошло 3 локальных календарных дня
  const day4 = at(2026, 1, 13, 12);
  sandbox.calendarToday = () => day4;
  assert.strictEqual(app.computeXpPenalty().count, 0, 'пока заморожено, просрочек нет');

  const res = app.unfreezeDiscipline(app.getDiscipline(d.id));
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.shiftDays, 3);
  const saved = app.getDiscipline(d.id);
  assert.strictEqual(saved.freeze.active, false);
  assert.strictEqual(saved.freeze.totalDays, 3);

  assert.strictEqual(saved.plan.items[0].dueDate, oldOverdueDue, 'просрочка до заморозки не сдвигается');
  assert.strictEqual(saved.plan.items[1].dueDate, doneDue, 'завершённый этап не сдвигается');
  assert.strictEqual(saved.plan.items[1].unlockDate, disc.plan.items[1].unlockDate, 'unlock завершённого не меняется');

  const shifted = saved.plan.items[2].dueDate;
  const parts = localParts(shifted);
  assert.strictEqual(parts.y, 2026);
  assert.strictEqual(parts.m, 1);
  assert.strictEqual(parts.d, 15);
  assert.strictEqual(parts.h, 15, 'время суток сохраняется');
  assert.strictEqual(parts.min, 30);
  assert.strictEqual(localParts(saved.plan.items[2].unlockDate).d, 14, 'unlockDate сдвигается на те же дни');
  assert.strictEqual(localParts(saved.plan.items[2].unlockDate).h, 0);

  const penalty = app.computeXpPenalty();
  assert.strictEqual(penalty.count, 1, 'старая просрочка вернулась после разморозки');
  assert.strictEqual(penalty.list[0].stageId, saved.plan.items[0].id);
  app.checkOverduePenalties();
  assert.strictEqual(app.getAch().xpPenalty, 15);
});

test('freeze: сдвиг через границу месяца и года считается по локальным календарным датам', () => {
  const { app, sandbox } = createApp();
  const start = at(2025, 12, 30, 10);
  sandbox.calendarToday = () => start;
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  disc.plan.items[0].dueDate = at(2026, 1, 1, 8, 15);
  app.saveDiscipline(disc);
  app.freezeDiscipline(app.getDiscipline(d.id));
  sandbox.calendarToday = () => at(2026, 1, 2, 10);
  const res = app.unfreezeDiscipline(app.getDiscipline(d.id));
  assert.strictEqual(res.shiftDays, 3);
  const due = app.getDiscipline(d.id).plan.items[0].dueDate;
  const p = localParts(due);
  assert.strictEqual(p.y, 2026);
  assert.strictEqual(p.m, 1);
  assert.strictEqual(p.d, 4);
  assert.strictEqual(p.h, 8);
  assert.strictEqual(p.min, 15);
});

test('freeze: заморозка не удаляет чаты, уроки, карты и достижения; состояние входит в бэкап', async () => {
  const { app, blobs } = createApp();
  const d = makeDiscipline(app, 1);
  const disc = app.getDiscipline(d.id);
  const lessonId = disc.plan.items[0].lessons[0].id;
  app.saveDiscipline(disc);
  app.appendChatMessage(d.id, { type: 'general' }, { role: 'user', content: 'Чат жив' });
  app.saveMindmap(`disc:${d.id}:item_0`, { mermaid: 'mindmap\n  root((Тема))', ts: Date.now(), title: 'Карта' });
  app.freezeDiscipline(app.getDiscipline(d.id));
  const saved = app.getDiscipline(d.id);
  assert.ok(saved.plan.items[0].lessons.some(l => l.id === lessonId));
  assert.strictEqual(app.getChatScope(d.id, { type: 'general' }).messages.length, 1);
  assert.ok(app.getMindmaps()[`disc:${d.id}:item_0`]);

  await app.exportBackup();
  const backup = JSON.parse(await blobs[blobs.length - 1].text());
  assert.strictEqual(backup.disciplines[0].freeze.active, true);
  assert.strictEqual(backup.disciplines[0].freeze.startedDay, app.dayKey(backup.disciplines[0].freeze.startedAt));
  const fresh = createApp();
  await fresh.app.importBackup(backup);
  const restored = fresh.app.getDiscipline(d.id);
  assert.strictEqual(restored.freeze.active, true);
  assert.strictEqual(restored.freeze.startedAt, backup.disciplines[0].freeze.startedAt);
  assert.strictEqual(fresh.app.getChatScope(d.id, { type: 'general' }).messages.length, 1);

  const old = { version: 1, disciplines: [{ id: 'd_old_f', name: 'Старая', settings: {}, plan: null, journal: [] }] };
  const fresh2 = createApp();
  await fresh2.app.importBackup(old);
  assert.strictEqual(fresh2.app.getDiscipline('d_old_f').freeze.active, false);
});
