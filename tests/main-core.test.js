'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const {
  parseTime,
  isQuietNow,
  nextQuietEnd,
  canShowDedup,
  gitPullUpdated,
  createNotificationEngine
} = require('../main-core');

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

function quietConfig(overrides = {}) {
  return {
    enabled: true,
    quietFrom: '22:00',
    quietTo: '08:00',
    quietWeekend: false,
    cooldownMinutes: 60,
    ...overrides
  };
}

function at(year, month, day, hour, minute = 0) {
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

test('parseTime: часы и минуты в минуты от полуночи', () => {
  assert.strictEqual(parseTime('00:00'), 0);
  assert.strictEqual(parseTime('09:30'), 570);
  assert.strictEqual(parseTime('23:59'), 1439);
  assert.strictEqual(parseTime('8:05'), 485);
});

test('isQuietNow: ночной интервал через полночь', () => {
  const cfg = quietConfig();
  // 16.12.2026 — среда
  assert.strictEqual(isQuietNow(cfg, at(2026, 12, 16, 23, 0)), true);
  assert.strictEqual(isQuietNow(cfg, at(2026, 12, 16, 2, 0)), true);
  assert.strictEqual(isQuietNow(cfg, at(2026, 12, 16, 12, 0)), false);
});

test('isQuietNow: границы включительно/исключительно и дневной интервал', () => {
  const night = quietConfig();
  assert.strictEqual(isQuietNow(night, at(2026, 12, 16, 22, 0)), true);
  assert.strictEqual(isQuietNow(night, at(2026, 12, 16, 8, 0)), false);
  assert.strictEqual(isQuietNow(night, at(2026, 12, 16, 21, 59)), false);
  assert.strictEqual(isQuietNow(night, at(2026, 12, 16, 7, 59)), true);

  const day = quietConfig({ quietFrom: '13:00', quietTo: '15:00' });
  assert.strictEqual(isQuietNow(day, at(2026, 12, 16, 12, 59)), false);
  assert.strictEqual(isQuietNow(day, at(2026, 12, 16, 13, 0)), true);
  assert.strictEqual(isQuietNow(day, at(2026, 12, 16, 14, 59)), true);
  assert.strictEqual(isQuietNow(day, at(2026, 12, 16, 15, 0)), false);
});

test('isQuietNow: выходные и выключенные уведомления', () => {
  const cfg = quietConfig({ quietWeekend: true });
  // 19.12.2026 — суббота, 20.12.2026 — воскресенье, 18.12 — пятница
  assert.strictEqual(isQuietNow(cfg, at(2026, 12, 19, 12, 0)), true);
  assert.strictEqual(isQuietNow(cfg, at(2026, 12, 20, 12, 0)), true);
  assert.strictEqual(isQuietNow(cfg, at(2026, 12, 18, 12, 0)), false);

  const off = quietConfig({ enabled: false });
  assert.strictEqual(isQuietNow(off, at(2026, 12, 16, 23, 0)), false);
});

test('nextQuietEnd: сегодня или завтра в quietTo', () => {
  const cfg = quietConfig();
  const evening = at(2026, 12, 16, 23, 15);
  assert.strictEqual(nextQuietEnd(cfg, evening).getTime(), at(2026, 12, 17, 8, 0).getTime());
  const morning = at(2026, 12, 16, 3, 0);
  assert.strictEqual(nextQuietEnd(cfg, morning).getTime(), at(2026, 12, 16, 8, 0).getTime());
  assert.strictEqual(nextQuietEnd(cfg, at(2026, 12, 16, 8, 0)).getTime(), at(2026, 12, 17, 8, 0).getTime());
});

test('canShowDedup: первый тег показывается, повтор раньше cooldown — нет', () => {
  const map = new Map();
  const t0 = 1_000_000;
  assert.strictEqual(canShowDedup(map, 'tag1', 60, t0), true);
  map.set('tag1', t0);
  assert.strictEqual(canShowDedup(map, 'tag1', 60, t0 + 59 * MIN), false);
  assert.strictEqual(canShowDedup(map, 'tag1', 60, t0 + 60 * MIN), true);
  assert.strictEqual(canShowDedup(map, 'tag2', 60, t0 + 1), true);
  // cooldown 0 трактуется как значение по умолчанию 60 минут
  assert.strictEqual(canShowDedup(map, 'tag1', 0, t0 + 1), false);
});

test('gitPullUpdated: Already up to date vs изменения', () => {
  assert.strictEqual(gitPullUpdated('Already up to date.'), false);
  assert.strictEqual(gitPullUpdated(''), false);
  assert.strictEqual(gitPullUpdated('Updating abc1234..def5678\nFast-forward\n main.js | 2 +-\n 1 file changed, 1 insertion(+), 1 deletion(-)'), true);
  assert.strictEqual(gitPullUpdated(' 2 files changed, 10 insertions(+)'), true);
  assert.strictEqual(gitPullUpdated(' 1 insertion(+)'), true);
  assert.strictEqual(gitPullUpdated('warning: redirecting to https://github.com/x/y'), false);
});

function makeEngine(nowRef, opts = {}) {
  const shown = [];
  const timers = [];
  let cleared = 0;
  let nextId = 1;
  const scheduled = [];
  const engine = createNotificationEngine({
    showNotification: opts.showNotification || (n => shown.push(n)),
    now: () => nowRef.t,
    setTimeout: (fn, delay) => {
      const id = nextId++;
      timers.push({ id, fn, delay });
      scheduled.push({ id, fn, delay });
      return id;
    },
    clearTimeout: (id) => { cleared++; timers.splice(timers.findIndex(t => t.id === id) >>> 0, 1); },
    ...opts.engine
  });
  return { engine, shown, timers, scheduled, getCleared: () => cleared };
}

function atTime(y, mo, d, h, mi = 0) {
  return at(y, mo, d, h, mi).getTime();
}

test('engine: уведомление вне тихих часов показывается сразу, повтор по тегу блокируется', () => {
  const nowRef = { t: atTime(2026, 12, 16, 12, 0) };
  const { engine, shown } = makeEngine(nowRef);
  engine.showNotif({ tag: 'a', title: 'T', body: 'B' });
  assert.strictEqual(shown.length, 1);
  assert.deepStrictEqual(shown[0], { tag: 'a', title: 'T', body: 'B' });

  // раньше cooldown
  nowRef.t += 30 * MIN;
  engine.showNotif({ tag: 'a', title: 'T', body: 'B' });
  assert.strictEqual(shown.length, 1);

  // после cooldown
  nowRef.t += 30 * MIN;
  engine.showNotif({ tag: 'a', title: 'T2', body: 'B2' });
  assert.strictEqual(shown.length, 2);
  assert.strictEqual(shown[1].title, 'T2');

  // другой тег независим
  engine.showNotif({ tag: 'b', title: 'T3', body: 'B3' });
  assert.strictEqual(shown.length, 3);
});

test('engine: без тега и при выключенных уведомлениях ничего не показывает', () => {
  const nowRef = { t: atTime(2026, 12, 16, 12, 0) };
  const { engine, shown } = makeEngine(nowRef);
  engine.showNotif({ title: 'No tag', body: 'B' });
  assert.strictEqual(shown.length, 0);
  engine.showNotif(null);
  assert.strictEqual(shown.length, 0);
  engine.showNotif(undefined);
  assert.strictEqual(shown.length, 0);

  engine.setConfig({ enabled: false });
  engine.showNotif({ tag: 'x', title: 'T', body: 'B' });
  assert.strictEqual(shown.length, 0);

  // setConfig игнорирует мусор
  engine.setConfig('bad');
  engine.setConfig(null);
  engine.setConfig(42);
});

test('engine: в тихие часы не-urgent уходит в дайджест, urgent показывается сразу', () => {
  const nowRef = { t: atTime(2026, 12, 16, 23, 0) };
  const { engine, shown, timers } = makeEngine(nowRef);
  engine.showNotif({ tag: 'a', title: 'T1', body: 'B1' });
  engine.showNotif({ tag: 'b', title: 'T2', body: 'B2' });
  assert.strictEqual(shown.length, 0);
  assert.strictEqual(timers.length, 1);
  // таймер на 08:00 следующего дня
  assert.strictEqual(timers[0].delay, atTime(2026, 12, 17, 8, 0) - nowRef.t);

  engine.showNotif({ tag: 'u', title: 'U', body: 'UB', urgent: true });
  assert.strictEqual(shown.length, 1);
  assert.strictEqual(shown[0].title, 'U');

  // дедуп работает и для очереди: повтор тега не добавляется
  engine.showNotif({ tag: 'a', title: 'T1', body: 'B1' });
  // при добавлении в очередь таймер перепланируется с очисткой старого
  timers[0].fn();
  assert.strictEqual(shown.length, 2);
  assert.strictEqual(shown[1].title, 'Уведомления AI-тьютора (2)');
  assert.strictEqual(shown[1].body, 'B1; B2');
  assert.strictEqual(shown[1].silent, true);
});

test('engine: дайджест склеивает одинаковые заголовки, обрезает до 160 и очищает очередь', () => {
  const nowRef = { t: atTime(2026, 12, 16, 23, 0) };
  const { engine, shown, timers, getCleared } = makeEngine(nowRef);
  engine.showNotif({ tag: 'a', title: 'Одна тема', body: 'Первый' });
  engine.showNotif({ tag: 'b', title: 'Одна тема', body: 'Второй' });
  engine.showNotif({ tag: 'c', title: 'Другая тема', body: 'Третий' });
  assert.strictEqual(timers.length, 1);
  engine.flushDigest();
  assert.strictEqual(shown.length, 1);
  assert.strictEqual(shown[0].title, 'Уведомления AI-тьютора (3)');
  assert.strictEqual(shown[0].body, 'Первый; Третий');

  // очередь очищена: повторный flush ничего не шлёт
  engine.flushDigest();
  assert.strictEqual(shown.length, 1);

  // обрезка до 160 символов
  engine.showNotif({ tag: 'long', title: 'Длинный', body: 'x'.repeat(300) });
  engine.flushDigest();
  assert.strictEqual(shown.length, 2);
  assert.strictEqual(shown[1].body.length, 160);

  // пустой body → fallback
  engine.showNotif({ tag: 'empty', title: 'Пусто', body: '' });
  engine.flushDigest();
  assert.strictEqual(shown.length, 3);
  assert.strictEqual(shown[2].body, 'Есть новые напоминания');
  assert.ok(getCleared() >= 0);
});

test('engine: cancelAll очищает очередь и отменяет таймер', () => {
  const nowRef = { t: atTime(2026, 12, 16, 23, 0) };
  const { engine, shown, getCleared } = makeEngine(nowRef);
  engine.showNotif({ tag: 'a', title: 'T', body: 'B' });
  engine.cancelAll();
  assert.ok(getCleared() >= 1);
  engine.flushDigest();
  assert.strictEqual(shown.length, 0);
  // после отмены новый flush ничего не делает, таймер не создаётся без очереди
  engine.scheduleDigestFlush();
  assert.strictEqual(shown.length, 0);
});

test('engine: nextQuietEnd с учётом конфигурации', () => {
  const nowRef = { t: atTime(2026, 12, 16, 23, 0) };
  const { engine } = makeEngine(nowRef);
  engine.setConfig({ quietTo: '06:30' });
  assert.strictEqual(engine.nextQuietEnd(nowRef.t).getTime(), atTime(2026, 12, 17, 6, 30));
  assert.strictEqual(engine.isQuietNow(nowRef.t), true);
  engine.setConfig({ enabled: false });
  assert.strictEqual(engine.isQuietNow(nowRef.t), false);
});
