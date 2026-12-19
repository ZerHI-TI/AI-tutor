'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, makeDiscipline } = require('./harness');

/* ============ pluralize ============ */
test('pluralize: формы 1 / 2–4 / 5+ и 11–14', () => {
  const { app } = createApp();
  const forms = ['слово', 'слова', 'слов'];
  assert.strictEqual(app.pluralize(1, forms), 'слово');
  assert.strictEqual(app.pluralize(2, forms), 'слова');
  assert.strictEqual(app.pluralize(4, forms), 'слова');
  assert.strictEqual(app.pluralize(5, forms), 'слов');
  assert.strictEqual(app.pluralize(11, forms), 'слов');
  assert.strictEqual(app.pluralize(14, forms), 'слов');
  assert.strictEqual(app.pluralize(21, forms), 'слово');
  assert.strictEqual(app.pluralize(0, forms), 'слов');
});

/* ============ achProgress / achCounterProgress ============ */
test('achProgress: счётчика нет в состоянии — 0 и не получено', () => {
  const { app } = createApp();
  const p = app.achProgress('lang_words_50', { counters: {} });
  assert.strictEqual(p.current, 0);
  assert.strictEqual(p.threshold, 50);
  assert.strictEqual(p.ratio, 0);
  assert.strictEqual(p.done, false);
});

test('achProgress: current === threshold закрывает ачивку', () => {
  const { app } = createApp();
  const p = app.achProgress('lang_words_50', { counters: { langWords: 50 } });
  assert.strictEqual(p.current, 50);
  assert.strictEqual(p.ratio, 1);
  assert.strictEqual(p.done, true);
});

test('achProgress: current > threshold клампит ratio к 1', () => {
  const { app } = createApp();
  const p = app.achProgress('lang_words_50', { counters: { langWords: 80 } });
  assert.strictEqual(p.current, 80);
  assert.strictEqual(p.ratio, 1);
  assert.strictEqual(p.done, true);
});

test('achProgress: бинарная ачивка без counter → null', () => {
  const { app } = createApp();
  assert.strictEqual(app.achProgress('first_disc', { counters: {} }), null);
  assert.strictEqual(app.achProgress('nope', { counters: {} }), null);
});

test('achProgress: старый бэкап без counters не падает', () => {
  const { app } = createApp();
  const p = app.achProgress('lang_first_word', {});
  assert.strictEqual(p.current, 0);
  assert.strictEqual(p.done, false);
});

test('achProgress: секретная неразблокированная скрывает название', () => {
  const { app } = createApp();
  app.GENERIC_ACHIEVEMENTS.push({ id: 'test_secret_counter', icon: 'lock', name: 'Скрытая', desc: '', secret: true, counter: 'langWords', threshold: 10 });
  const hidden = app.achProgress('test_secret_counter', { counters: { langWords: 5 } });
  assert.strictEqual(hidden.title, '???');
  assert.strictEqual(hidden.secret, true);
  const opened = app.achProgress('test_secret_counter', { counters: { langWords: 5 }, unlocked: { test_secret_counter: 1 } });
  assert.strictEqual(opened.title, 'Скрытая');
  assert.strictEqual(opened.secret, false);
  assert.strictEqual(opened.done, true);
});

test('achCounterProgress: только счётчиковые, с прогрессом каждой', () => {
  const { app } = createApp();
  const list = app.achCounterProgress({ counters: { langWords: 13, langReviewed: 40 } });
  assert.strictEqual(list.length, app.GENERIC_ACHIEVEMENTS.filter(a => a.counter).length);
  assert.ok(!list.some(p => p.id === 'first_disc'));
  const collector = list.find(p => p.id === 'lang_words_50');
  assert.strictEqual(collector.current, 13);
  assert.strictEqual(Math.round(collector.ratio * 100), 26);
});

/* ============ achAlmostDone ============ */
test('achAlmostDone: сортирует по ratio и отсекает далёкие/полученные', () => {
  const { app } = createApp();
  const state = { counters: { langWords: 13, langReviewed: 60, pomodoroSessions: 4, pomodoroFocusMin: 420, messages: 25 } };
  const list = app.achAlmostDone(state);
  assert.strictEqual(list.map(x => x.id).join(','), 'pomodoro_marathon,lang_review_100');
  assert.strictEqual(list[0].remaining, 180);
  assert.strictEqual(list[0].unit, 'минута');
  assert.strictEqual(list[0].unitForms.join(','), 'минута,минуты,минут');
  assert.strictEqual(list[1].remaining, 40);
});

test('achAlmostDone: при равном ratio сначала меньший остаток', () => {
  const { app } = createApp();
  app.GENERIC_ACHIEVEMENTS.push(
    { id: 'tie_a', icon: 'target', name: 'Тай A', desc: '', counter: 'tieA', threshold: 10 },
    { id: 'tie_b', icon: 'target', name: 'Тай B', desc: '', counter: 'tieB', threshold: 100 }
  );
  const list = app.achAlmostDone({ counters: { tieA: 5, tieB: 50 } });
  assert.strictEqual(list.map(x => x.id).join(','), 'tie_a,tie_b');
  assert.strictEqual(list[0].remaining, 5);
  assert.strictEqual(list[1].remaining, 50);
});

test('achAlmostDone: секретные неразблокированные исключены', () => {
  const { app } = createApp();
  app.GENERIC_ACHIEVEMENTS.push({ id: 'test_secret_almost', icon: 'lock', name: 'Скрытая', desc: '', secret: true, counter: 'langWords', threshold: 10 });
  const state = { counters: { langWords: 6 } };
  assert.ok(!app.achAlmostDone(state, 5).some(x => x.id === 'test_secret_almost'));
});

test('achAlmostDone: соблюдает limit, пустой результат — []', () => {
  const { app } = createApp();
  const state = { counters: { langReviewed: 60, pomodoroFocusMin: 420, messages: 25 } };
  assert.strictEqual(app.achAlmostDone(state, 1).length, 1);
  assert.strictEqual(app.achAlmostDone(state, 5).length, 3);
  assert.strictEqual(app.achAlmostDone({ counters: {} }).length, 0);
});

/* ============ disciplineRankProgress ============ */
function setTheme(app, d, xp, sources, extra = {}) {
  const s = app.getAch();
  s.thematic[d.id] = {
    themes: [{
      id: 'th0', title: d.name, desc: '', itemIdxs: d.plan.items.map((_, i) => i),
      xp, sources, locked: !!extra.locked
    }],
    bonus: [],
    reserve: Number(extra.reserve) || 0,
    createdAt: Date.now()
  };
  app.saveAch(s);
}

test('disciplineRankProgress: промежуточный ранг и остаток до следующего', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 3);
  setTheme(app, d, 420, { course: 260, quest: 110, practice: 50 });
  const rp = app.disciplineRankProgress(d.id);
  assert.strictEqual(rp.current.title, 'Средний');
  assert.strictEqual(rp.next.title, 'Профессионал');
  assert.strictEqual(rp.xpCurrent, 420);
  assert.strictEqual(rp.xpNext, 600);
  assert.strictEqual(rp.xpRemaining, 180);
  assert.strictEqual(Math.round(rp.ratio * 100), 40); // (420 − 300) / (600 − 300)
  assert.strictEqual(rp.breakdown.reduce((sum, b) => sum + b.xp, 0), rp.xpCurrent);
});

test('disciplineRankProgress: максимальный ранг — next: null', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 2);
  setTheme(app, d, 700, { course: 700, quest: 0, practice: 0 });
  const rp = app.disciplineRankProgress(d.id);
  assert.strictEqual(rp.current.title, 'Профессионал');
  assert.strictEqual(rp.next, null);
  assert.strictEqual(rp.xpRemaining, 0);
  assert.strictEqual(rp.ratio, 1);
});

test('disciplineRankProgress: без XP следующий ранг — Новичок', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 2);
  setTheme(app, d, 0, { course: 0, quest: 0, practice: 0 });
  const rp = app.disciplineRankProgress(d.id);
  assert.strictEqual(rp.current.title, 'Без ранга');
  assert.strictEqual(rp.level, 0);
  assert.strictEqual(rp.next.title, 'Новичок');
  assert.strictEqual(rp.xpRemaining, 100);
});

test('disciplineRankProgress: разбивка по источникам и штраф просрочки', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 2);
  setTheme(app, d, 120, { course: 70, quest: 0, practice: 0, project: 50 });
  d.plan.items[1].overduePenalized = true;
  app.saveDiscipline(d);
  const rp = app.disciplineRankProgress(d.id);
  const project = rp.breakdown.find(b => b.source === 'project');
  assert.ok(project);
  assert.strictEqual(project.xp, 50);
  assert.strictEqual(project.hint, 'Проекты');
  assert.strictEqual(rp.breakdown.reduce((sum, b) => sum + b.xp, 0), 120);
  assert.strictEqual(rp.penalty, 15);
  assert.strictEqual(rp.xpCurrent, 120); // штраф не вычитается из ранга
});

test('disciplineRankProgress: без тематической ачивки — null', () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 1);
  assert.strictEqual(app.disciplineRankProgress(d.id), null);
});

/* ============ Рендер ============ */
test('renderProfile: шкала у незакрытой счётчиковой ачивки', () => {
  const { app, document } = createApp();
  const s = app.getAch();
  s.counters.langWords = 37;
  app.saveAch(s);
  app.renderProfile();
  const card = [...document.querySelectorAll('.ach-card')]
    .find(c => c.querySelector('.ach-name') && c.querySelector('.ach-name').textContent === 'Собирататель');
  assert.ok(card, 'карточка «Собирататель» не найдена');
  const bar = card.querySelector('.ach-progress');
  assert.ok(bar, 'шкала прогресса не отрендерена');
  assert.strictEqual(bar.getAttribute('aria-valuenow'), '37');
  assert.strictEqual(bar.getAttribute('aria-valuemax'), '50');
  assert.strictEqual(bar.querySelector('.ach-progress__label').textContent, '37/50');
  assert.strictEqual(bar.querySelector('.ach-progress__bar').style.width, '74%');
});

test('renderProfile: у полученной ачивки шкалы нет', () => {
  const { app, document } = createApp();
  const s = app.getAch();
  s.counters.langWords = 37;
  app.saveAch(s);
  app.unlockAchievement('lang_words_50');
  app.renderProfile();
  const card = [...document.querySelectorAll('.ach-card')]
    .find(c => c.querySelector('.ach-name') && c.querySelector('.ach-name').textContent === 'Собирататель');
  assert.ok(card.classList.contains('unlocked'));
  assert.strictEqual(card.querySelector('.ach-progress'), null);
});

test('renderProfile: шкала ранга дисциплины и разбивка по источникам', () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 3);
  setTheme(app, d, 420, { course: 260, quest: 110, practice: 50 });
  app.renderProfile();
  const rp = document.querySelector('.rank-progress');
  assert.ok(rp, 'блок ранга не отрендерен');
  const bar = rp.querySelector('.ach-progress');
  assert.strictEqual(bar.getAttribute('aria-valuenow'), '420');
  assert.strictEqual(bar.getAttribute('aria-valuemax'), '600');
  assert.match(rp.textContent, /Уроки и тесты: \+260 XP/);
  assert.match(rp.textContent, /Задания-квесты: \+110 XP/);
  assert.match(rp.textContent, /420 \/ 600 XP/);
  assert.match(rp.textContent, /Ещё 180 XP до «Профессионала»/);
});

test('renderDashboard: блок «Почти готово» с подсказкой', () => {
  const { app, document } = createApp();
  const s = app.getAch();
  s.counters.langWords = 37;
  app.saveAch(s);
  app.renderDashboard();
  const block = document.querySelector('.dash-almost');
  assert.ok(block, 'блок «Почти готово» не отрендерен');
  assert.match(block.querySelector('.dash-almost__hint').textContent, /ещё 13 слов до «Собиратателя»/);
  assert.ok(block.querySelector('.ach-progress[aria-valuenow="37"]'));
});

test('renderDashboard: без кандидатов блок не рендерится', () => {
  const { app, document } = createApp();
  app.renderDashboard();
  assert.strictEqual(document.querySelector('.dash-almost'), null);
});

test('подсказка «Почти готово»: плюрализация 1 / 2 / 5', () => {
  const cases = [[49, /ещё 1 слово до/], [48, /ещё 2 слова до/], [45, /ещё 5 слов до/]];
  for (const [words, expected] of cases) {
    const { app, document } = createApp();
    const s = app.getAch();
    s.counters.langWords = words;
    app.saveAch(s);
    app.renderDashboard();
    assert.match(document.querySelector('.dash-almost__hint').textContent, expected);
  }
});

test('клик по «Почти готово» открывает профиль', () => {
  const { app, document } = createApp();
  const s = app.getAch();
  s.counters.langWords = 37;
  app.saveAch(s);
  app.renderDashboard();
  document.querySelector('.dash-almost__item').click();
  assert.ok(document.getElementById('view-profile').classList.contains('active'));
});

test('renderDashboard: карточка дисциплины показывает путь до ранга', () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 3);
  setTheme(app, d, 120, { course: 120, quest: 0, practice: 0 });
  app.renderDashboard();
  const card = document.querySelector('.disc-card');
  assert.ok(card);
  const bar = card.querySelector('.ach-progress');
  assert.ok(bar, 'шкала ранга в карточке дисциплины не отрендерена');
  assert.strictEqual(bar.getAttribute('aria-valuenow'), '120');
  assert.match(card.textContent, /До «Среднего»: 180 XP/);
});