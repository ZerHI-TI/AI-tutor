'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp } = require('./harness');

const hasKatex = html => /class="katex"/.test(html);
const hasDisplay = html => html.includes('katex-display');

/* ============ Делимитеры ============ */
test('math: $$…$$ рендерится как display', () => {
  const { app } = createApp();
  const out = app.md('$$a^2+b^2=c^2$$');
  assert.ok(hasKatex(out));
  assert.ok(hasDisplay(out));
  assert.ok(out.startsWith('<span class="katex-display"'), 'display-формула не обёрнута в <p>');
});

test('math: дробь с индексами и степенями', () => {
  const { app } = createApp();
  const out = app.md('$\\frac{a_1}{b^2}$');
  assert.ok(hasKatex(out));
  assert.ok(!out.includes('katex-error'));
});

test('math: $…$ рендерится как inline', () => {
  const { app } = createApp();
  const out = app.md('$x_1$');
  assert.ok(hasKatex(out));
  assert.ok(!hasDisplay(out));
});

test('math: \\(…\\) inline и \\[…\\] display', () => {
  const { app } = createApp();
  const inline = app.md('\\(y^2\\)');
  assert.ok(hasKatex(inline));
  assert.ok(!hasDisplay(inline));
  const display = app.md('\\[z\\]');
  assert.ok(hasKatex(display));
  assert.ok(hasDisplay(display));
});

test('math: \\begin{align} внутри $$…$$', () => {
  const { app } = createApp();
  const out = app.md(String.raw`$$\begin{align} a &= b \\ c &= d \end{align}$$`);
  assert.ok(hasKatex(out));
  assert.ok(!out.includes('katex-error'));
});

/* ============ Формулы внутри markdown-разметки ============ */
test('math: формула в заголовке', () => {
  const { app } = createApp();
  const out = app.md('# $x$');
  assert.match(out, /<h2>/);
  assert.match(out, /<h2>[\s\S]*class="katex"/);
});

test('math: формула в жирном тексте', () => {
  const { app } = createApp();
  const out = app.md('**$x$**');
  assert.match(out, /<strong>[\s\S]*class="katex"/);
});

test('math: формула в таблице с символом | не ломает разметку', () => {
  const { app } = createApp();
  const out = app.md('| Формула | Значение |\n|---|---|\n| $|x|$ | 1 |');
  assert.match(out, /<table>/);
  assert.match(out, /<\/table>/);
  assert.ok(hasKatex(out));
});

/* ============ Контекстные ограничения ============ */
test('math: внутри блока кода формулы не рендерятся', () => {
  const { app } = createApp();
  const out = app.md('```\n$x$\n```');
  assert.ok(!hasKatex(out));
  assert.match(out, /<pre><code>\$x\$<\/code><\/pre>/);
});

test('math: внутри инлайн-кода формулы не рендерятся', () => {
  const { app } = createApp();
  const out = app.md('`$x$`');
  assert.ok(!hasKatex(out));
  assert.match(out, /<code>\$x\$<\/code>/);
});

test('math: экранированный \\$ — литерал', () => {
  const { app } = createApp();
  const out = app.md('\\$100 и \\$200');
  assert.ok(!hasKatex(out));
  assert.ok(out.includes('$100'));
  assert.ok(out.includes('$200'));
  assert.ok(!out.includes('\\$'));
});

test('math: валютные суммы не становятся формулой', () => {
  const { app } = createApp();
  const out = app.md('$100 and $200');
  assert.ok(!hasKatex(out));
  assert.ok(out.includes('$100 and $200'));
});

test('math: незакрытая формула в стриме остаётся текстом', () => {
  const { app } = createApp();
  const inline = app.md('Ответ: $x');
  assert.ok(!hasKatex(inline));
  assert.ok(inline.includes('$x'));
  const display = app.md('$$x^');
  assert.ok(!hasKatex(display));
  assert.ok(display.includes('$$x^'));
});

/* ============ Ошибки и безопасность ============ */
test('math: невалидный TeX даёт katex-error без исключения', () => {
  const { app } = createApp();
  const out = app.md('$$\\frac{1}$$');
  assert.match(out, /katex-error/);
  assert.ok(out.includes('frac'));
});

test('math: HTML в формуле экранируется', () => {
  const { app } = createApp();
  const out = app.md('$$\\text{<script>alert(1)</script>}$$');
  assert.ok(!out.includes('<script'));
});

test('math: \\href с trust:false не становится ссылкой', () => {
  const { app } = createApp();
  const out = app.md('$$\\href{javascript:alert(1)}{x}$$');
  assert.ok(!/href="javascript:/i.test(out));
  assert.ok(!/<a\s/i.test(out));
});

test('math: кириллица в \\text{…}', () => {
  const { app } = createApp();
  const out = app.md('$$\\text{привет}$$');
  assert.ok(hasKatex(out));
  assert.ok(!out.includes('katex-error'));
  assert.ok(out.includes('привет'));
});

/* ============ Деградация и идемпотентность ============ */
test('math: без window.katex — тихий fallback', () => {
  const { app, sandbox } = createApp();
  sandbox.katex = undefined;
  const out = app.md('$x^2$');
  assert.ok(!hasKatex(out));
  assert.match(out, /class="math-fallback"/);
  assert.ok(out.includes('x^2'));
});

test('math: повторный рендер той же строки идентичен', () => {
  const { app } = createApp();
  const first = app.md('Формула $x_1$ и display $$y^2$$');
  const second = app.md('Формула $x_1$ и display $$y^2$$');
  assert.strictEqual(first, second);
  assert.strictEqual(app.md(first), app.md(first));
});

test('math: второй проход по готовому HTML не бросает исключение', () => {
  const { app } = createApp();
  const html = app.md('$$a^2$$');
  assert.doesNotThrow(() => app.md(html));
  assert.strictEqual(typeof app.md(html), 'string');
});

test('math: формулы кэшируются по tex и display', () => {
  const { app, sandbox } = createApp();
  const katexLib = sandbox.katex;
  const orig = katexLib.renderToString;
  let calls = 0;
  katexLib.renderToString = function (...args) {
    calls++;
    return orig.apply(katexLib, args);
  };
  app.md('$x^2$');
  app.md('$x^2$');
  assert.strictEqual(calls, 1);
  app.md('$$x^2$$');
  assert.strictEqual(calls, 2);
});/* ============ Задания, тесты, карточки, журнал ошибок ============ */
test('math: mdInline рендерит формулы без блочных обёрток', () => {
  const { app } = createApp();
  const out = app.mdInline('Сумма $x_1$ и **$y^2$**');
  assert.ok(hasKatex(out));
  assert.ok(!out.includes('<p>'));
  assert.match(out, /<strong>[\s\S]*class="katex"/);
});

test('math: вопросы, варианты и объяснения теста', () => {
  const { app, document } = createApp();
  const box = document.createElement('div');
  app.renderQuiz(box, [{ q: 'Чему равно $x^2$?', options: ['$4$', '$5$'], correct: 0, explanation: '$2^2=4$' }], () => {});
  assert.strictEqual(box.querySelectorAll('.q-text .katex').length, 1);
  assert.strictEqual(box.querySelectorAll('.quiz-opt .katex').length, 2);
  box.querySelector('.quiz-opt').click();
  assert.strictEqual(box.querySelectorAll('.quiz-expl .katex').length, 1);
});

test('math: задания этапа и флешкарты', () => {
  const { app, document } = createApp();
  const tasks = document.createElement('div');
  app.renderTasks(tasks, [{ question: 'Найдите $f(x)$', answer: 'x', xp: 1 }]);
  assert.strictEqual(tasks.querySelectorAll('.task-q .katex').length, 1);
  const cards = document.createElement('div');
  app.renderFlashcards(cards, [{ front: '$x$', back: '$$y^2$$' }]);
  assert.strictEqual(cards.querySelectorAll('.flash-front .katex').length, 1);
  assert.ok(cards.querySelector('.flash-back .katex-display'));
});

test('math: журнал ошибок показывает формулы', () => {
  const { app, document } = createApp();
  app.recordMistake({
    topic: 'Формулы', discId: 'd_math', discName: 'Математика', kind: 'quiz',
    question: 'Чему равно $x^2$?', options: ['$4$', '$5$'], correctAnswer: '$4$',
    userAnswer: '$5$', feedback: 'Нужно $2^2$'
  });
  app.renderMistakes();
  const view = document.getElementById('view-mistakes');
  assert.strictEqual(view.querySelectorAll('.task-q .katex').length, 1);
  view.querySelector('.mist-review-btn').click();
  const card = view.querySelector('.mistake-review-slot .mistake-card');
  assert.ok(card);
  assert.strictEqual(card.querySelectorAll('.quiz-opt .katex').length, 2);
});