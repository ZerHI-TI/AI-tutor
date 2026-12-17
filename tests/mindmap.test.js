'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, aiResponse, makeDiscipline } = require('./harness');

function mockMermaid(overrides = {}) {
  const calls = { init: [], parse: [], render: [] };
  const lib = {
    version: '11.17.2-mock',
    initialize: cfg => { calls.init.push(cfg); },
    parse: async src => {
      calls.parse.push(src);
      if (overrides.parseError) throw new Error(overrides.parseError);
      return { diagramType: 'mindmap' };
    },
    render: async (id, src) => {
      calls.render.push({ id, src });
      if (overrides.renderError) throw new Error(overrides.renderError);
      return { svg: overrides.svg || '<svg viewBox="0 0 400 300"><g class="mindmap-node"><text>Тема</text></g><g class="mindmap-node"><text>Понятие</text></g></svg>' };
    }
  };
  return { lib, calls };
}

function seedBook(app, opts = {}) {
  const book = {
    id: 'b1', title: 'Книга', format: 'txt', createdAt: Date.now(),
    chapters: [{ id: 'ch1', title: opts.chapterTitle || 'Глава 1. Введение', status: 'unread', sections: [] }],
    finalExam: null, chat: []
  };
  app.saveBook(book);
  return book;
}

function makeStage(app, idx, extra = {}) {
  return {
    id: 'item_' + idx, title: 'Этап ' + (idx + 1), description: 'Описание этапа ' + (idx + 1),
    dueDate: Date.now() + 86400000, unlockDate: null, status: 'pending', attempts: 0, score: null,
    completedAt: null, lesson: { material: false, tasks: false, cards: false }, materialText: null, ...extra
  };
}

function makeDisc(app, items) {
  const d = {
    id: 'd_test', name: 'Дисциплина', createdAt: Date.now(),
    settings: { ...app.DEFAULT_DISC_SETTINGS },
    plan: { goal: 'Цель', deadline: '2099-01-01', hoursPerDay: '1', createdAt: Date.now(), summary: '', items },
    exam: null, chat: [], journal: []
  };
  app.saveDiscipline(d);
  return d;
}

/* ============ Валидация ============ */
test('mindmap: validateMindmap срезает ```-обёртки и проверяет заголовок', async () => {
  const { app } = createApp();
  const res = await app.validateMindmap('```mermaid\nmindmap\n  root((Тема))\n    Понятие\n    Ещё\n```');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.error, null);
  assert.strictEqual(res.source.split('\n')[0], 'mindmap');
  assert.ok(!res.source.includes('```'));
  assert.ok(!res.source.includes('mermaid\n'));

  const plain = await app.validateMindmap('  \n  mindmap\n  root((X))\n');
  assert.strictEqual(plain.ok, true);
});

test('mindmap: validateMindmap отклоняет flowchart/graph — нужен mindmap', async () => {
  const { app } = createApp();
  const flow = await app.validateMindmap('flowchart TD\n  A[Тема] --> B[Понятие]');
  assert.strictEqual(flow.ok, false);
  assert.match(flow.error, /mindmap/i);
  assert.strictEqual(flow.unsupported, true);
  const graph = await app.validateMindmap('graph LR\n  A[Тема] --> B[Понятие]');
  assert.strictEqual(graph.ok, false);
  assert.match(graph.error, /mindmap/i);
});

test('mindmap: validateMindmap отклоняет пустое и мусор', async () => {
  const { app } = createApp();
  for (const bad of ['', '   ', '{"a":1}', 'Просто текст без синтаксиса', 'mind']) {
    const res = await app.validateMindmap(bad);
    assert.strictEqual(res.ok, false, `должно отклоняться: ${JSON.stringify(bad)}`);
    assert.ok(res.error);
  }
});

test('mindmap: validateMindmap обрезает узлы (>40) и глубину (>5)', async () => {
  const { app } = createApp();
  const many = ['mindmap', '  root((Тема))', ...Array.from({ length: 60 }, (_, i) => `    Узел${i}`)].join('\n');
  const manyRes = await app.validateMindmap(many);
  assert.strictEqual(manyRes.ok, true, 'лишние узлы обрезаются, а не ломают карту');
  const nodeLines = manyRes.source.split('\n').slice(1).filter(l => l.trim() && !l.trim().startsWith('%%'));
  assert.ok(nodeLines.length <= 40, `узлов не больше 40, а не ${nodeLines.length}`);
  assert.ok(nodeLines.length >= 30);

  const deep = ['mindmap', '  root((Тема))', '    a', '      b', '        c', '          d', '            e'].join('\n');
  const deepRes = await app.validateMindmap(deep);
  assert.strictEqual(deepRes.ok, true, 'глубина подрезается до 5, а не ломает карту');
  const deepIndents = deepRes.source.split('\n').slice(1).map(l => l.match(/^(\s*)/)[1].length);
  assert.ok(Math.max(...deepIndents) <= 10, `максимальный отступ 10 пробелов (5 уровней), а не ${Math.max(...deepIndents)}`);

  const ok = ['mindmap', '  root((Тема))', '    a', '      b', '        c', '          d'].join('\n');
  const okRes = await app.validateMindmap(ok);
  assert.strictEqual(okRes.ok, true);
});

test('mindmap: несколько корней сводятся к одному', async () => {
  const { app } = createApp();
  const raw = ['mindmap', '  Первая тема', '  Вторая тема', '    Деталь', '  Третья тема'].join('\n');
  const res = await app.validateMindmap(raw, { rootLabel: 'Общая тема' });
  assert.strictEqual(res.ok, true);
  const lines = res.source.split('\n').slice(1);
  const roots = lines.filter(l => /^\s{2}\S/.test(l));
  assert.strictEqual(roots.length, 1, 'ровно один корень');
  assert.strictEqual(lines[0].trim(), 'Общая тема');
  assert.strictEqual(lines.length, 5);
  assert.ok(lines.some(l => l.trim() === 'Деталь' && /^\s{6}\S/.test(l)), 'потомки сохранили вложенность');
});

test('mindmap: при отказе парсера ошибка возвращается без плоского фолбэка', async () => {
  const { app, sandbox } = createApp();
  sandbox.mermaid = {
    render: async () => ({ svg: '<svg></svg>' }),
    parse: async src => {
      if (src.split('\n').some(l => /^\s{6,}\S/.test(l))) throw new Error('There can be only one root.');
      return { diagramType: 'mindmap' };
    }
  };
  const raw = ['mindmap', '  Тема', '    Ветка', '      Лист'].join('\n');
  const res = await app.validateMindmap(raw);
  assert.strictEqual(res.ok, false);
  assert.match(res.error, /only one root/);
  assert.strictEqual(res.flattened, undefined);
  assert.ok(res.source.includes('Лист'), 'исходник сохраняется для показа и ретрая');
});

test('mindmap: validateMindmap вызывает mermaid.parse и возвращает ошибку синтаксиса', async () => {
  const { app, sandbox } = createApp();
  const { lib, calls } = mockMermaid();
  sandbox.mermaid = lib;
  const res = await app.validateMindmap('```mermaid\nmindmap\n  root((Тема))\n```');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(calls.parse.length, 1);
  assert.strictEqual(calls.parse[0].split('\n')[0], 'mindmap');

  const bad = mockMermaid({ parseError: 'Parse error on line 2' });
  sandbox.mermaid = bad.lib;
  const res2 = await app.validateMindmap('mindmap\n  root((Тема))');
  assert.strictEqual(res2.ok, false);
  assert.match(res2.error, /Parse error/);
});

/* ============ Хранение ============ */
test('mindmap: saveMindmap/getMindmaps/deleteMindmap и хранение в store_mindmaps', () => {
  const { app, window } = createApp();
  assert.strictEqual(Object.keys(app.getMindmaps()).length, 0);
  const entry = { mermaid: 'mindmap\n  root((Тема))', ts: 1000, model: 'm1', source: 'stage', title: 'Этап', truncated: false };
  assert.strictEqual(app.saveMindmap('disc:d1:s1', entry), true);
  assert.strictEqual(JSON.stringify(app.getMindmaps()['disc:d1:s1']), JSON.stringify(entry));
  const raw = JSON.parse(window.localStorage.getItem('store_mindmaps'));
  assert.strictEqual(raw['disc:d1:s1'].mermaid, entry.mermaid);
  assert.strictEqual(app.deleteMindmap('disc:d1:s1'), true);
  assert.strictEqual(Object.keys(app.getMindmaps()).length, 0);
  assert.strictEqual(app.deleteMindmap('disc:d1:s1'), false);
});

test('mindmap: геттер устойчив к битому localStorage и не-объектам', () => {
  const { app, window } = createApp();
  window.localStorage.setItem('store_mindmaps', '{битый json');
  assert.strictEqual(Object.keys(app.getMindmaps()).length, 0);
  window.localStorage.setItem('store_mindmaps', JSON.stringify(['массив']));
  assert.strictEqual(Object.keys(app.getMindmaps()).length, 0);
  window.localStorage.setItem('store_mindmaps', JSON.stringify({ k1: { mermaid: 'mindmap', ts: 1 }, k2: 'мусор', k3: null }));
  const maps = app.getMindmaps();
  assert.ok(maps.k1);
  assert.ok(!('k2' in maps));
  assert.ok(!('k3' in maps));
});

test('mindmap: кап 200 записей вытесняет самые старые по ts', () => {
  const { app } = createApp();
  for (let i = 0; i < 205; i++) {
    app.saveMindmap('disc:d:' + i, { mermaid: 'mindmap\n  root((X))', ts: i, model: 'm', source: 'stage', title: 'T', truncated: false });
  }
  const maps = app.getMindmaps();
  assert.strictEqual(Object.keys(maps).length, 200);
  assert.ok(!maps['disc:d:0']);
  assert.ok(!maps['disc:d:4']);
  assert.ok(maps['disc:d:5']);
  assert.ok(maps['disc:d:204']);
});

/* ============ Экспорт и буфер обмена ============ */
test('mindmap: downloadMindmapSvg формирует Blob и имя файла', () => {
  const { app, window, blobs } = createApp();
  const downloads = [];
  const origClick = window.HTMLAnchorElement.prototype.click;
  window.HTMLAnchorElement.prototype.click = function () { downloads.push({ download: this.download, href: this.href }); };
  try {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>';
    const name = app.downloadMindmapSvg(svg, 'Глава 3: Тест/пример');
    const date = app.todayKey();
    assert.strictEqual(name, `mindmap-Глава 3- Тест-пример-${date}.svg`);
    assert.strictEqual(downloads.length, 1);
    assert.strictEqual(downloads[0].download, name);
    const blob = blobs[blobs.length - 1];
    assert.match(blob.type, /image\/svg\+xml/);
  } finally {
    window.HTMLAnchorElement.prototype.click = origClick;
  }
});

test('mindmap: PNG-экспорт без canvas деградирует с тостом', async () => {
  const { app, document } = createApp();
  const res = await app.downloadMindmapPng('<svg viewBox="0 0 10 10"></svg>', 'Тема');
  assert.strictEqual(res, false);
  const toast = document.querySelector('#app-toasts .app-toast');
  assert.ok(toast);
  assert.match(toast.textContent, /PNG недоступен, скачайте SVG/);
});

test('mindmap: копирование Mermaid — clipboard или фолбэк showInputModal', async () => {
  const { app, sandbox, document } = createApp();
  let copied = null;
  sandbox.navigator = { clipboard: { writeText: async text => { copied = text; } } };
  assert.strictEqual(await app.copyMindmapSource('mindmap\n  root((X))'), true);
  assert.strictEqual(copied, 'mindmap\n  root((X))');

  delete sandbox.navigator;
  assert.strictEqual(await app.copyMindmapSource('mindmap\n  root((Y))'), false);
  const area = document.querySelector('.modal-overlay .modal-textarea');
  assert.ok(area);
  assert.strictEqual(area.value, 'mindmap\n  root((Y))');
});

/* ============ Бэкап ============ */
test('mindmap: exportBackup содержит store_mindmaps, старый бэкап получает пустой объект', async () => {
  const { app, blobs } = createApp();
  app.saveMindmap('book:b1:ch1', { mermaid: 'mindmap\n  root((Тема))', ts: 123, model: 'm', source: 'chapter', title: 'Глава', truncated: false });
  await app.exportBackup();
  const backup = JSON.parse(await blobs[blobs.length - 1].text());
  assert.strictEqual(backup.mindmaps['book:b1:ch1'].mermaid, 'mindmap\n  root((Тема))');

  const fresh = createApp({});
  await fresh.app.importBackup({ disciplines: [] });
  assert.strictEqual(Object.keys(fresh.app.getMindmaps()).length, 0);
});

test('mindmap: importBackup помечает невалидный исходник broken:true', async () => {
  const { app, sandbox } = createApp();
  const { lib } = mockMermaid();
  lib.parse = async src => {
    if (!/^mindmap/.test(src)) throw new Error('bad syntax');
    return { diagramType: 'mindmap' };
  };
  sandbox.mermaid = lib;
  await app.importBackup({
    disciplines: [],
    mindmaps: {
      'disc:d:1': { mermaid: 'mindmap\n  root((Ok))', ts: 1, model: 'm', source: 'stage', title: 'Ok', truncated: false },
      'disc:d:2': { mermaid: 'не mermaid', ts: 2, model: 'm', source: 'stage', title: 'Bad', truncated: false }
    }
  });
  const maps = app.getMindmaps();
  assert.ok(maps['disc:d:1']);
  assert.strictEqual(maps['disc:d:1'].broken, undefined);
  assert.strictEqual(maps['disc:d:2'].broken, true);
});

/* ============ Палитра, хоткей, ачивка, роль ============ */
test('mindmap: команды палитры зависят от активной вьюхи', () => {
  const { app, window } = createApp();
  makeDisc(app, [makeStage(app, 0)]);
  seedBook(app);
  let ids = app.buildCommands().map(c => c.id);
  assert.ok(!ids.includes('action:mindmap-chapter'));
  assert.ok(!ids.includes('action:mindmap-stage'));

  app.navigate('book', null, 'plan', 'b1', 'ch1');
  ids = app.buildCommands().map(c => c.id);
  assert.ok(ids.includes('action:mindmap-chapter'));
  assert.ok(!ids.includes('action:mindmap-stage'));
  assert.ok(app.filterCommands('карта понятий').some(c => c.id === 'action:mindmap-chapter'));

  app.navigate('discipline', 'd_test', 'plan');
  ids = app.buildCommands().map(c => c.id);
  assert.ok(!ids.includes('action:mindmap-chapter'));
  assert.ok(ids.includes('action:mindmap-stage'), 'этап доступен сразу: берётся сохранённый или первый');
  app.mindmapRememberStage('d_test', 'item_0');
  ids = app.buildCommands().map(c => c.id);
  assert.ok(ids.includes('action:mindmap-stage'));
  assert.strictEqual(JSON.parse(window.localStorage.getItem('mindmap_last_stage')).stageId, 'item_0');
});

test('mindmap: хоткей mindmap.open срабатывает в нужной вьюхе и игнорируется в поле/при слое', () => {
  const { app, window, document } = createApp();
  makeDisc(app, [makeStage(app, 0)]);
  seedBook(app);
  const key = (target) => document.dispatchEvent(new window.KeyboardEvent('keydown', {
    key: 'm', code: 'KeyM', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true
  }));
  const action = app.ACTIONS.find(a => a.id === 'mindmap.open');
  assert.ok(action);
  assert.strictEqual(action.defaultCombo, 'Ctrl+Shift+M');
  assert.strictEqual(app.getBinding('mindmap.open'), 'Ctrl+Shift+m');


  app.navigate('book', null, 'plan', 'b1', 'ch1');
  const input = document.createElement('input');
  document.body.appendChild(input);
  const ev = new window.KeyboardEvent('keydown', { key: 'm', code: 'KeyM', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true });
  input.dispatchEvent(ev);
  assert.ok(!document.getElementById('mindmap-modal'), 'фокус в поле — хоткей игнорируется');

  key();
  assert.ok(document.getElementById('mindmap-modal'), 'хоткей открывает карту в главе');

  key();
  assert.ok(document.getElementById('mindmap-modal'), 'поверх открытого слоя второй запрос не создаёт');
  app.closeMindmap();
  input.remove();
});

test('mindmap: Esc закрывает модалку через стек слоёв, клик по фону — тоже', async () => {
  const { app, window, document, sandbox } = createApp();
  const { lib } = mockMermaid();
  sandbox.mermaid = lib;
  seedBook(app);
  app.saveMindmap('book:b1:ch1', { mermaid: 'mindmap\n  root((Тема))', ts: 1, model: 'm', source: 'chapter', title: 'Глава', truncated: false });
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  const modal = document.getElementById('mindmap-modal');
  assert.ok(modal);
  assert.ok(modal.querySelector('svg'), 'SVG отрендерен');
  assert.match(modal.querySelector('.mindmap-footer').textContent, /Модель: m/);
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.ok(!document.getElementById('mindmap-modal'));
  assert.strictEqual(app.navLayerIsOpen('mindmap'), false);

  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  const modal2 = document.getElementById('mindmap-modal');
  modal2.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  assert.ok(!document.getElementById('mindmap-modal'));
});

test('mindmap: подпись круглого корня центрируется и становится белой', () => {
  const { app, sandbox } = createApp();
  const { document } = sandbox;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.innerHTML = '<g class="mindmap-node section-root"><circle cx="0" cy="0" r="80"></circle>' +
    '<g class="label" transform="translate(0, -10)"><text><tspan>Центральный узел</tspan></text></g></g>';
  const circle = svg.querySelector('circle');
  circle.getBBox = () => ({ x: -80, y: -80, width: 160, height: 160 });
  const text = svg.querySelector('text');
  text.getBBox = () => ({ x: 0, y: -1, width: 128, height: 20 });

  const changed = app.mindmapFixNodeLabels(svg);
  assert.strictEqual(changed, 1);
  const label = svg.querySelector('.label');
  assert.strictEqual(label.getAttribute('transform'), 'translate(-64, -9)',
    'текст сдвинут на половину своей ширины и выровнен по центру круга');
  assert.match(text.style.fill, /#fff|255,\s*255,\s*255/i, 'текст корня светлый');
});

test('mindmap: без getBBox постобработка подписей не падает', () => {
  const { app, sandbox } = createApp();
  const { document } = sandbox;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.innerHTML = '<g class="mindmap-node section-root"><circle r="80"></circle>' +
    '<g class="label" transform="translate(0, -10)"><text>Тема</text></g></g>';
  assert.doesNotThrow(() => app.mindmapFixNodeLabels(svg));
});

test('mindmap: ошибка mermaid.render показывает .mindmap-error с исходником', async () => {
  const { app, sandbox, document } = createApp();
  const { lib } = mockMermaid({ renderError: 'boom' });
  sandbox.mermaid = lib;
  seedBook(app);
  app.saveMindmap('book:b1:ch1', { mermaid: 'mindmap\n  root((Тема))', ts: 1, model: 'm', source: 'chapter', title: 'Глава', truncated: false });
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  const err = document.querySelector('#mindmap-canvas .mindmap-error');
  assert.ok(err);
  assert.match(err.textContent, /boom/);
  assert.match(err.querySelector('pre').textContent, /Тема/);
  app.closeMindmap();
});

/* ============ Генерация и достижения ============ */
test('mindmap: роль mindmap в ROLES и учёт расхода через callAI', async () => {
  const { app } = createApp(aiResponse('mindmap\n  root((Тема))\n    Понятие'));
  assert.ok(app.ROLES.mindmap);
  assert.strictEqual(app.ROLES.mindmap.defaultMax, 4096);
  assert.strictEqual(app.getRoleConfig('mindmap').maxTokens, 4096);
  const out = await app.callAI([{ role: 'user', content: 'привет' }], { role: 'mindmap' });
  assert.match(out, /mindmap/);
  const log = app.getUsageLog();
  assert.strictEqual(log[log.length - 1].role, 'mindmap');
});

test('mindmap: генерация из главы, сохранение, повторное открытие без запроса к ИИ', async () => {
  let fetchCount = 0;
  const aiPayload = 'mindmap\n  root((Тема))\n    Понятие\n    Второе\n    Третье\n%% notes: {"Тема": "Главное понятие главы", "Понятие": "Определение понятия"}';
  const fetchImpl = async (...args) => { fetchCount++; return aiResponse(aiPayload)(...args); };
  const { app, sandbox, document } = createApp(fetchImpl);
  const { lib, calls } = mockMermaid();
  sandbox.mermaid = lib;
  seedBook(app);
  await app.bookTextStore.set('book_b1', { chapters: [{ text: 'Длинный текст главы про тему и понятие.' }] });
  const res = await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  assert.strictEqual(res.ok, true);
  const saved = app.getMindmaps()['book:b1:ch1'];
  assert.ok(saved);
  assert.strictEqual(saved.source, 'chapter');
  assert.strictEqual(saved.title, 'Глава 1. Введение');
  assert.strictEqual(saved.truncated, false);
  assert.ok(saved.model);
  assert.match(saved.mermaid, /^mindmap/);
  assert.strictEqual(saved.notes['Тема'], 'Главное понятие главы');
  assert.strictEqual(saved.notes['Понятие'], 'Определение понятия');
  assert.ok(document.querySelector('#mindmap-canvas svg'));
  assert.ok(document.querySelector('#mindmap-modal .mindmap-regen'));
  assert.strictEqual(calls.render.length, 1);

  const before = fetchCount;
  app.closeMindmap();
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  assert.strictEqual(fetchCount, before, 'сохранённая карта открывается без запроса к ИИ');
  assert.strictEqual(calls.render.length, 2);
  app.closeMindmap();
});

test('mindmap: пустая глава — тост и ни одного запроса к ИИ', async () => {
  let fetchCount = 0;
  const fetchImpl = async (...args) => { fetchCount++; return aiResponse('mindmap\n  root((X))')(...args); };
  const { app, document } = createApp(fetchImpl);
  seedBook(app);
  await app.bookTextStore.set('book_b1', { chapters: [{ text: '   ' }] });
  const res = await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(fetchCount, 0);
  const toast = document.querySelector('#app-toasts .app-toast');
  assert.ok(toast);
  assert.match(toast.textContent, /Текст главы не найден/);
  assert.ok(document.querySelector('#mindmap-canvas .mindmap-error'));
  app.closeMindmap();
});

test('mindmap: этап без материала — тост «Нет материала для карты»', async () => {
  let fetchCount = 0;
  const fetchImpl = async (...args) => { fetchCount++; return aiResponse('mindmap\n  root((X))')(...args); };
  const { app, document } = createApp(fetchImpl);
  makeDisc(app, [makeStage(app, 0, { title: '', description: '', materialText: '' })]);
  const res = await app.openMindmap('stage', { discId: 'd_test', stageId: 'item_0' });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(fetchCount, 0);
  assert.match(document.querySelector('#app-toasts .app-toast').textContent, /Нет материала для карты/);
  app.closeMindmap();
});

test('mindmap: генерация этапа и ретрай при ошибке парсинга Mermaid', async () => {
  const responses = ['невалидный ответ модели', 'невалидный ответ модели', 'mindmap\n  root((Этап))\n    Тема\n    Второе\n    Третье'];
  let idx = 0;
  const fetchImpl = async () => aiResponse(responses[Math.min(idx++, responses.length - 1)])();
  const { app, sandbox } = createApp(fetchImpl);
  const mm = mockMermaid();
  sandbox.mermaid = mm.lib;
  makeDisc(app, [makeStage(app, 0, { materialText: 'Конспект этапа про тему.' })]);
  const res = await app.openMindmap('stage', { discId: 'd_test', stageId: 'item_0' });
  assert.strictEqual(res.ok, true);
  const saved = app.getMindmaps()['disc:d_test:item_0'];
  assert.ok(saved);
  assert.strictEqual(saved.source, 'stage');
  assert.strictEqual(saved.title, 'Этап 1');
  assert.ok(mm.calls.render.length >= 1);
  assert.ok(idx >= 2, 'должна была быть вторая попытка');
});

test('mindmap: промпты содержат требования и пометку ретрая, текст обрезается', () => {
  const { app } = createApp();
  const t = app.mindmapTrimText('x'.repeat(app.MINDMAP_SOURCE_LIMIT + 500));
  assert.strictEqual(t.truncated, true);
  assert.ok(t.text.endsWith('…[текст сокращён]'));
  const short = app.mindmapTrimText('короткий текст');
  assert.strictEqual(short.truncated, false);
  const msgs = app.buildMindmapPrompts('stage', { title: 'Этап', description: 'Описание', materialText: 'Конспект' });
  assert.match(msgs[0].content, /Mermaid/);
  assert.match(msgs[0].content, /mindmap/);
  assert.match(msgs[1].content, /Название этапа: Этап/);
  assert.match(msgs[1].content, /Описание: Описание/);
  assert.match(msgs[1].content, /Конспект/);
  const retry = app.buildMindmapPrompts('stage', { title: 'Этап', description: '', materialText: '' }, 'Parse error');
  assert.match(retry[1].content, /Предыдущий ответ не прошёл проверку Mermaid: Parse error\. Исправь синтаксис\./);
  const chapter = app.buildMindmapPrompts('chapter', { title: 'Глава 1', text: 'Текст' });
  assert.match(chapter[1].content, /Построй карту понятий по тексту главы/);
  assert.match(chapter[1].content, /Название: Глава 1/);
});

test('mindmap: достижение «Картограф» и счётчик mindmapsBuilt при первом сохранении', () => {
  const { app } = createApp();
  assert.strictEqual(app.unlockAchievement('mindmapper'), true);
  const ach = app.GENERIC_ACHIEVEMENTS.find(a => a.id === 'mindmapper');
  assert.strictEqual(ach.name, 'Картограф');

  const fresh = createApp();
  const before = fresh.app.getAch();
  assert.ok(!before.unlocked.mindmapper);
  const entry = { mermaid: 'mindmap\n  root((X))', ts: 1, model: 'm', source: 'stage', title: 'T', truncated: false };
  fresh.app.saveMindmap('disc:d:1', entry);
  const after = fresh.app.getAch();
  assert.ok(after.unlocked.mindmapper);
  assert.strictEqual(after.counters.mindmapsBuilt, 1);
  fresh.app.saveMindmap('disc:d:1', entry);
  assert.strictEqual(fresh.app.getAch().counters.mindmapsBuilt, 1, 'перезапись не увеличивает счётчик');
});

/* ============ Нормализация, подсказки, отображение ============ */
test('mindmap: нормализация ответа модели — пояснения, обёртки, маркеры, формы, отступы', async () => {
  const { app } = createApp();
  const raw = [
    'Вот карта понятий по главе:',
    '```mermaid',
    'mindmap',
    '        root((Основы))',
    '- Термин (уточнение)',
    '            1. Пример [важный]',
    '                 Деталь',
    '```',
    'Готово!'
  ].join('\n');
  const res = await app.validateMindmap(raw, { rootLabel: 'Основы главы' });
  assert.strictEqual(res.ok, true);
  const lines = res.source.split('\n');
  assert.deepStrictEqual(lines, [
    'mindmap', '  Основы главы', '    ((Основы))', '    Термин уточнение', '      Пример важный', '        Деталь'
  ]);
  assert.ok(!/```/.test(res.source));
  assert.ok(lines[2].includes('((Основы))'), 'распознанная форма корня сохраняется');
});

test('mindmap: extractMindmapNotes читает одну и несколько строк JSON', async () => {
  const { app } = createApp();
  const one = 'mindmap\n  root((Тема))\n    Понятие\n%% notes: {"Тема":"корень","Понятие":"деталь"}';
  assert.strictEqual(app.extractMindmapNotes(one)['Тема'], 'корень');
  const multiline = 'mindmap\n  root((Тема))\n%% notes: {\n  "Тема": "многострочный"\n}';
  assert.strictEqual(app.extractMindmapNotes(multiline)['Тема'], 'многострочный');
  assert.strictEqual(Object.keys(app.extractMindmapNotes('mindmap\n  root((Тема))')).length, 0);
  assert.strictEqual(Object.keys(app.extractMindmapNotes('mindmap\n%% notes: {мусор}')).length, 0);
});

test('mindmap: mindmapNodeDescription берёт заметку, иначе путь по ветви', () => {
  const { app } = createApp();
  const src = 'mindmap\n  Тема\n    Раздел\n      Деталь';
  assert.strictEqual(app.mindmapNodeDescription('Деталь', { 'Деталь': 'описание' }, src), 'описание');
  assert.strictEqual(app.mindmapNodeDescription('деталь', {}, src), 'Тема → Раздел → Деталь');
  assert.strictEqual(app.mindmapNodeDescription('Незнакомый', {}, src), '');
});

test('mindmap: карта вписывается в область и центрируется, при отсутствии размеров — без сдвига', async () => {
  const { app, sandbox, document } = createApp();
  const { lib } = mockMermaid();
  sandbox.mermaid = lib;
  seedBook(app);
  app.saveMindmap('book:b1:ch1', { mermaid: 'mindmap\n  Тема', ts: 1, model: 'm', source: 'chapter', title: 'Глава', truncated: false });
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  const canvas = document.getElementById('mindmap-canvas');
  const stage = canvas.querySelector('.mindmap-stage');
  assert.ok(stage);
  // jsdom не считает layout: fallback — масштаб 1 без сдвига
  assert.match(stage.style.transform, /scale\(1\)/);
  Object.defineProperty(canvas, 'clientWidth', { value: 800, configurable: true });
  Object.defineProperty(canvas, 'clientHeight', { value: 600, configurable: true });
  app.mindmapFitView();
  assert.match(stage.style.transform, /translate\(200px, 150px\)/);
  assert.match(stage.style.transform, /scale\(1\)/);
  app.mindmapZoom(1 / 1.15, { anchor: { x: 0, y: 0 } });
  assert.match(stage.style.transform, /scale\(0\.\d+\)/);
  app.mindmapResetView();
  assert.match(stage.style.transform, /translate\(200px, 150px\)/);
  app.closeMindmap();
});

test('mindmap: при наведении на узел показывается краткое описание', async () => {
  const { app, window, sandbox, document } = createApp();
  const { lib } = mockMermaid();
  sandbox.mermaid = lib;
  seedBook(app);
  app.saveMindmap('book:b1:ch1', {
    mermaid: 'mindmap\n  Тема\n    Понятие\n%% notes: {"Тема":"Корневое понятие","Понятие":"Дочернее понятие"}',
    ts: 1, model: 'm', source: 'chapter', title: 'Глава', truncated: false
  });
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  const canvas = document.getElementById('mindmap-canvas');
  const nodes = canvas.querySelectorAll('.mindmap-node');
  assert.ok(nodes.length >= 2);
  const move = (node) => node.dispatchEvent(new window.MouseEvent('mousemove', { bubbles: true, clientX: 10, clientY: 10 }));
  move(nodes[0]);
  const tip = canvas.querySelector('.mindmap-tooltip');
  assert.ok(tip);
  assert.strictEqual(tip.classList.contains('hidden'), false);
  assert.strictEqual(tip.textContent, 'Корневое понятие');
  move(nodes[1]);
  assert.strictEqual(tip.textContent, 'Дочернее понятие');
  canvas.dispatchEvent(new window.MouseEvent('mouseleave', { bubbles: true }));
  assert.strictEqual(tip.classList.contains('hidden'), true);
  app.closeMindmap();
});

test('mindmap: заметки попадают в бэкап', async () => {
  const { app, blobs } = createApp();
  app.saveMindmap('disc:d:1', {
    mermaid: 'mindmap\n  Тема', notes: { 'Тема': 'пояснение' },
    ts: 5, model: 'm', source: 'stage', title: 'Этап', truncated: false
  });
  await app.exportBackup();
  const backup = JSON.parse(await blobs[blobs.length - 1].text());
  assert.strictEqual(backup.mindmaps['disc:d:1'].notes['Тема'], 'пояснение');
});

/* ============ Самовосстановление сохранённых карт ============ */
test('mindmap: старая запись с двумя корнями открывается и чинится в хранилище', async () => {
  const { app, sandbox, document } = createApp();
  const { lib } = mockMermaid();
  sandbox.mermaid = lib;
  seedBook(app);
  const brokenSource = 'mindmap\n  Тема A\n  Тема B\n    Деталь';
  app.saveMindmap('book:b1:ch1', { mermaid: brokenSource, ts: 1, model: 'm', source: 'chapter', title: 'Глава', truncated: false });
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  assert.ok(!document.querySelector('#mindmap-canvas .mindmap-error'), 'старая карта отрисована без ошибки');
  assert.ok(document.querySelector('#mindmap-canvas svg'));
  const healed = app.getMindmaps()['book:b1:ch1'].mermaid;
  assert.notStrictEqual(healed, brokenSource);
  const roots = healed.split('\n').slice(1).filter(l => /^\s{2}\S/.test(l));
  assert.strictEqual(roots.length, 1, 'в починенной карте один корень');
  const nodeLines = healed.split('\n').slice(1).filter(l => l.trim());
  assert.strictEqual(nodeLines.length, 4);
  assert.match(healed, /Глава/);
  app.closeMindmap();
});

test('mindmap: если рендер падает, показывается ошибка без плоского фолбэка', async () => {
  const { app, sandbox, document } = createApp();
  sandbox.mermaid = {
    parse: async () => ({ diagramType: 'mindmap' }),
    render: async (id, src) => {
      if (src.split('\n').some(l => /^\s{6,}\S/.test(l))) throw new Error('There can be only one root.');
      return { svg: '<svg viewBox="0 0 100 100"><g class="mindmap-node"><text>X</text></g></svg>' };
    }
  };
  seedBook(app);
  app.saveMindmap('book:b1:ch1', { mermaid: 'mindmap\n  Тема\n    Ветка\n      Лист', ts: 1, model: 'm', source: 'chapter', title: 'Глава', truncated: false });
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  const err = document.querySelector('#mindmap-canvas .mindmap-error');
  assert.ok(err, 'ошибка рендера видна пользователю');
  assert.match(err.textContent, /only one root/);
  assert.match(err.querySelector('pre').textContent, /Лист/);
  assert.ok(!document.querySelector('#mindmap-canvas svg'));
  app.closeMindmap();
});

test('mindmap: если и плоская карта не рендерится, показывается ошибка с исходником', async () => {
  const { app, sandbox, document } = createApp();
  sandbox.mermaid = {
    parse: async () => ({ diagramType: 'mindmap' }),
    render: async () => { throw new Error('mermaid сломался'); }
  };
  seedBook(app);
  app.saveMindmap('book:b1:ch1', { mermaid: 'mindmap\n  Тема\n    Ветка', ts: 1, model: 'm', source: 'chapter', title: 'Глава', truncated: false });
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  const err = document.querySelector('#mindmap-canvas .mindmap-error');
  assert.ok(err);
  assert.match(err.textContent, /mermaid сломался/);
  assert.match(err.querySelector('pre').textContent, /Ветка/);
  app.closeMindmap();
});

/* ============ Регрессии после разбора ============ */
test('mindmap: корень без отступа сохраняет иерархию', async () => {
  const { app } = createApp();
  const raw = ['mindmap', 'root((Тема))', '  Понятие', '    Деталь'].join('\n');
  const res = await app.validateMindmap(raw);
  assert.strictEqual(res.ok, true);
  const lines = res.source.split('\n');
  assert.deepStrictEqual(lines, ['mindmap', '  ((Тема))', '    Понятие', '      Деталь']);
  const tree = app.mindmapParseTree(res.source);
  assert.strictEqual(tree.map(n => n.depth).join(','), '1,2,3');
  assert.strictEqual(tree.map(n => n.label).join(','), 'Тема,Понятие,Деталь');
});

test('mindmap: формы узлов сохраняются, директивы не становятся узлами', async () => {
  const { app } = createApp();
  const raw = [
    'mindmap',
    '  root((Тема))',
    '    A[Важное]::icon(fa fa-star)',
    '    B{{Решение}}:::hot',
    '    C(Обычное)'
  ].join('\n');
  const res = await app.validateMindmap(raw);
  assert.strictEqual(res.ok, true);
  assert.ok(res.source.includes('((Тема))'));
  assert.ok(res.source.includes('[Важное]'));
  assert.ok(res.source.includes('{{Решение}}'));
  assert.ok(res.source.includes('(Обычное)'));
  assert.ok(!res.source.includes('::icon'));
  assert.ok(!res.source.includes(':::hot'));
  assert.ok(res.warnings.some(w => /Директивы/.test(w)));
});

test('mindmap: скобки внутри заметок не съедают узлы, обрезанный JSON не ломает карту', async () => {
  const { app } = createApp();
  const source = [
    'mindmap',
    '  Тема',
    '    Понятие',
    '%% notes: {"Тема":"описание { со скобкой","Понятие":"второе } описание"}'
  ].join('\n');
  const notes = app.extractMindmapNotes(source);
  assert.strictEqual(notes['Тема'], 'описание { со скобкой');
  assert.strictEqual(notes['Понятие'], 'второе } описание');
  const normalized = app.mindmapNormalizeMindmap(source, 'Тема');
  assert.strictEqual(normalized.stats.nodes, 2);

  const truncated = [
    'mindmap',
    '  Тема',
    '%% notes: {"Тема": "обрыв',
    '  Второе',
    '    Деталь'
  ].join('\n');
  const broken = app.mindmapNormalizeMindmap(truncated, 'Общая');
  const labels = broken.source.split('\n').slice(1).filter(l => l.trim() && !l.trim().startsWith('%%')).map(l => l.trim());
  assert.ok(labels.includes('Второе'));
  assert.ok(labels.includes('Деталь'));

  const fenced = ['```mermaid', 'mindmap', '  Тема', '```', '%% notes: {"Тема":"после ограждения"}'].join('\n');
  assert.strictEqual(app.extractMindmapNotes(fenced)['Тема'], 'после ограждения');
});

test('mindmap: minNodes применяется только к новой генерации', async () => {
  const { app } = createApp();
  const small = await app.validateMindmap('mindmap\n  Тема\n    Один', { minNodes: 4 });
  assert.strictEqual(small.ok, false);
  assert.match(small.error, /Слишком мало узлов/);
  const saved = await app.validateMindmap('mindmap\n  Тема\n    Один');
  assert.strictEqual(saved.ok, true, 'старые маленькие карты продолжают открываться');
});

test('mindmap: переполнение localStorage возвращает false из saveMindmap', () => {
  const { app, window } = createApp();
  const proto = Object.getPrototypeOf(window.localStorage);
  const original = proto.setItem;
  try {
    proto.setItem = function (key, value) {
      if (key === 'store_mindmaps') throw new Error('QuotaExceededError');
      return original.call(this, key, value);
    };
    const ok = app.saveMindmap('disc:d:1', { mermaid: 'mindmap\n  Тема', ts: 1, model: 'm', source: 'stage', title: 'T', truncated: false });
    assert.strictEqual(ok, false);
    assert.strictEqual(Object.keys(app.getMindmaps()).length, 0);
  } finally {
    proto.setItem = original;
  }
  assert.strictEqual(app.saveMindmap('disc:d:1', { mermaid: 'mindmap\n  Тема', ts: 1 }), true);
});

test('mindmap: заметки не дублируются в сохранённом Mermaid', () => {
  const { app } = createApp();
  const entry = {
    mermaid: 'mindmap\n  Тема\n    Понятие\n%% notes: {"Тема":"корень","Понятие":"деталь"}',
    ts: 1, model: 'm', source: 'stage', title: 'T', truncated: false
  };
  assert.strictEqual(app.saveMindmap('disc:d:1', entry), true);
  const saved = app.getMindmaps()['disc:d:1'];
  assert.ok(!saved.mermaid.includes('%% notes'));
  assert.strictEqual(saved.notes['Тема'], 'корень');
  assert.strictEqual(saved.notes['Понятие'], 'деталь');
});

test('mindmap: импорт бэкапа капит 200 карт и пересчитывает заметки', async () => {
  const { app, sandbox } = createApp();
  const { lib } = mockMermaid();
  sandbox.mermaid = lib;
  const mindmaps = {};
  for (let i = 0; i < 205; i++) {
    mindmaps['disc:d:' + i] = {
      mermaid: 'mindmap\n  Тема\n    Понятие\n%% notes: {"Тема":"из источника"}',
      notes: { 'Устаревший ключ': 'старое' },
      ts: i, model: 'm', source: 'stage', title: 'T', truncated: false
    };
  }
  await app.importBackup({ disciplines: [], mindmaps });
  const maps = app.getMindmaps();
  assert.strictEqual(Object.keys(maps).length, 200);
  assert.ok(!maps['disc:d:0']);
  assert.ok(!maps['disc:d:4']);
  assert.ok(maps['disc:d:5']);
  assert.ok(!maps['disc:d:204'].mermaid.includes('%% notes'));
  assert.strictEqual(maps['disc:d:204'].notes['Тема'], 'из источника');
});

test('mindmap: устаревший источник показывает баннер и не теряет карту', async () => {
  const { app, sandbox, document } = createApp();
  const { lib } = mockMermaid();
  sandbox.mermaid = lib;
  seedBook(app);
  await app.bookTextStore.set('book_b1', { chapters: [{ text: 'Новый текст главы про тему.' }] });
  app.saveMindmap('book:b1:ch1', {
    mermaid: 'mindmap\n  Тема\n    Понятие', notes: { 'Тема': 'старое' },
    ts: 1, model: 'm', source: 'chapter', title: 'Глава 1. Введение', truncated: false, srcHash: 'old-hash'
  });
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  const notice = document.querySelector('#mindmap-modal .mindmap-notice');
  assert.ok(notice);
  assert.strictEqual(notice.classList.contains('hidden'), false);
  assert.match(notice.textContent, /Источник изменился/);
  assert.ok(document.querySelector('#mindmap-canvas svg'));
  app.closeMindmap();
});

test('mindmap: клик по потомку выбирает его поддерево, а не снимает подсветку', async () => {
  const { app, window, sandbox, document } = createApp();
  const svg = '<svg viewBox="0 0 400 300">' +
    '<g class="mindmap-node"><text>Тема</text></g>' +
    '<g class="mindmap-node"><text>Понятие</text></g>' +
    '<g class="mindmap-node"><text>Деталь</text></g>' +
    '<g class="mindmap-node"><text>Второе</text></g></svg>';
  const { lib } = mockMermaid({ svg });
  sandbox.mermaid = lib;
  seedBook(app);
  app.saveMindmap('book:b1:ch1', {
    mermaid: 'mindmap\n  Тема\n    Понятие\n      Деталь\n    Второе',
    ts: 1, model: 'm', source: 'chapter', title: 'Глава', truncated: false
  });
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  const canvas = document.getElementById('mindmap-canvas');
  const nodes = [...canvas.querySelectorAll('.mindmap-node')];
  nodes[0].dispatchEvent(new window.MouseEvent('click', { bubbles: true, detail: 1 }));
  assert.ok(nodes[0].classList.contains('mindmap-hl-root'));
  assert.ok(nodes[1].classList.contains('mindmap-hl'));
  assert.ok(nodes[2].classList.contains('mindmap-hl'));
  assert.ok(nodes[3].classList.contains('mindmap-hl'), 'Второе — тоже потомок корня');
  nodes[1].dispatchEvent(new window.MouseEvent('click', { bubbles: true, detail: 1 }));
  assert.ok(nodes[1].classList.contains('mindmap-hl-root'));
  assert.ok(!nodes[0].classList.contains('mindmap-hl-root'));
  assert.ok(!nodes[0].classList.contains('mindmap-hl'));
  assert.ok(nodes[2].classList.contains('mindmap-hl'));
  assert.ok(!nodes[3].classList.contains('mindmap-hl'), 'соседняя ветвь больше не подсвечена');
  app.closeMindmap();
});

test('mindmap: заметки сравниваются точно, без подстрочных совпадений', () => {
  const { app } = createApp();
  const src = 'mindmap\n  Ток\n  Поток';
  assert.strictEqual(app.mindmapNodeDescription('Ток', { 'Поток': 'чужое описание' }, src), '');
  assert.strictEqual(app.mindmapNodeDescription('Поток', { 'Поток': 'нужное' }, src), 'нужное');
  assert.strictEqual(app.mindmapSubtreeLabels(src, 'Ток').join(','), 'Ток');
});

test('mindmap: смена акцента переинициализирует Mermaid', async () => {
  const { app, window, sandbox } = createApp();
  const { lib, calls } = mockMermaid();
  sandbox.mermaid = lib;
  seedBook(app);
  app.saveMindmap('book:b1:ch1', { mermaid: 'mindmap\n  Тема', ts: 1, model: 'm', source: 'chapter', title: 'Глава', truncated: false });
  window.localStorage.setItem('ui_accent', '#ff0000');
  app.applyAppearance();
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  app.closeMindmap();
  window.localStorage.setItem('ui_accent', '#00ff00');
  app.applyAppearance();
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  app.closeMindmap();
  assert.ok(calls.init.length >= 2, 'Mermaid переинициализирован с новым акцентом');
  assert.strictEqual(calls.init[calls.init.length - 1].themeVariables.primaryBorderColor, '#00ff00');
});

test('mindmap: большая карта вписывается ниже прежнего минимума 0.25', async () => {
  const { app, sandbox, document } = createApp();
  const { lib } = mockMermaid({ svg: '<svg viewBox="0 0 10000 1000"><g class="mindmap-node"><text>Тема</text></g></svg>' });
  sandbox.mermaid = lib;
  seedBook(app);
  app.saveMindmap('book:b1:ch1', { mermaid: 'mindmap\n  Тема', ts: 1, model: 'm', source: 'chapter', title: 'Глава', truncated: false });
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  const canvas = document.getElementById('mindmap-canvas');
  Object.defineProperty(canvas, 'clientWidth', { value: 800, configurable: true });
  Object.defineProperty(canvas, 'clientHeight', { value: 600, configurable: true });
  app.mindmapFitView();
  const stage = canvas.querySelector('.mindmap-stage');
  const match = /scale\(([0-9.]+)\)/.exec(stage.style.transform);
  assert.ok(match);
  const scale = Number(match[1]);
  assert.ok(scale < 0.25, `масштаб ${scale} должен быть меньше 0.25`);
  assert.ok(scale >= 0.05);
  app.closeMindmap();
});

test('mindmap: удаление книги убирает карты, undo возвращает их', async () => {
  const { app } = createApp();
  const book = seedBook(app);
  await app.bookTextStore.set('book_' + book.id, { chapters: [{ text: 'Текст' }] });
  app.saveMindmap('book:b1:ch1', {
    mermaid: 'mindmap\n  Тема', notes: { 'Тема': 'описание' },
    ts: 1, model: 'm', source: 'chapter', title: 'Глава', truncated: false
  });
  const entry = await app.deleteBookSoft('b1');
  assert.strictEqual(entry.kind, 'book.delete');
  assert.strictEqual(app.getMindmaps()['book:b1:ch1'], undefined);
  assert.strictEqual(await app.Undo.pop(), true);
  const restored = app.getMindmaps()['book:b1:ch1'];
  assert.ok(restored);
  assert.strictEqual(restored.notes['Тема'], 'описание');
});

test('mindmap: удаление этапа убирает карту, undo возвращает', async () => {
  const { app } = createApp();
  const d = makeDisc(app, [makeStage(app, 0), makeStage(app, 1)]);
  app.navigate('discipline', d.id, 'plan');
  app.saveMindmap('disc:d_test:item_0', {
    mermaid: 'mindmap\n  Этап 1', ts: 1, model: 'm', source: 'stage', title: 'Этап 1', truncated: false
  });
  assert.strictEqual(app.deleteStage(d.id, 'item_0'), true);
  assert.strictEqual(app.getMindmaps()['disc:d_test:item_0'], undefined);
  assert.strictEqual(await app.Undo.pop(), true);
  assert.ok(app.getMindmaps()['disc:d_test:item_0']);
});

test('mindmap: finish_reason=length заставляет повторить запрос', async () => {
  let calls = 0;
  const fetchImpl = async (url, opts) => {
    const body = JSON.parse(opts.body);
    if (body.stream) return { ok: false, body: null };
    calls++;
    const content = calls === 1
      ? 'mindmap\n  Тема'
      : 'mindmap\n  Тема\n    Ветка\n    Ещё\n    Третье';
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content }, finish_reason: calls === 1 ? 'length' : 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }),
      text: async () => content
    };
  };
  const { app, sandbox } = createApp(fetchImpl);
  const { lib } = mockMermaid();
  sandbox.mermaid = lib;
  seedBook(app);
  await app.bookTextStore.set('book_b1', { chapters: [{ text: 'Текст главы' }] });
  const res = await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(calls, 2);
  assert.ok(app.getMindmaps()['book:b1:ch1']);
});

test('mindmap: отмена перегенерации возвращает прежнюю карту', async () => {
  let pendingReject = null;
  const fetchImpl = async (url, opts) => {
    const body = JSON.parse(opts.body);
    if (body.stream) return { ok: false, body: null };
    return await new Promise((resolve, reject) => {
      pendingReject = reject;
      if (opts.signal) opts.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    });
  };
  const { app, sandbox, document } = createApp(fetchImpl);
  const { lib } = mockMermaid();
  sandbox.mermaid = lib;
  seedBook(app);
  await app.bookTextStore.set('book_b1', { chapters: [{ text: 'Текст главы для новой карты.' }] });
  app.saveMindmap('book:b1:ch1', {
    mermaid: 'mindmap\n  Тема\n    Понятие', notes: { 'Тема': 'старое' },
    ts: 1, model: 'm', source: 'chapter', title: 'Глава', truncated: false
  });
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  assert.ok(document.querySelector('#mindmap-canvas svg'));
  const running = app.generateMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' }, {});
  for (let i = 0; i < 20 && !pendingReject; i++) await new Promise(r => setTimeout(r, 5));
  assert.strictEqual(!!pendingReject, true, 'запрос дошёл до API');
  assert.strictEqual(app.cancelMindmap(), true);
  const result = await running;
  assert.strictEqual(result.ok, false);
  assert.ok(document.querySelector('#mindmap-canvas svg'), 'прежняя карта вернулась на экран');
  assert.match(document.querySelector('.mindmap-footer').textContent, /Модель: m/);
  app.closeMindmap();
});

test('mindmap: drag и отпускание на подложке не закрывают модалку', async () => {
  const { app, window, sandbox, document } = createApp();
  const { lib } = mockMermaid();
  sandbox.mermaid = lib;
  seedBook(app);
  app.saveMindmap('book:b1:ch1', { mermaid: 'mindmap\n  Тема', ts: 1, model: 'm', source: 'chapter', title: 'Глава', truncated: false });
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  const overlay = document.getElementById('mindmap-modal');
  const canvas = document.getElementById('mindmap-canvas');
  canvas.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true, pointerId: 1, clientX: 100, clientY: 100, button: 0 }));
  window.dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientX: 180, clientY: 160 }));
  window.dispatchEvent(new window.PointerEvent('pointerup', { bubbles: true, pointerId: 1, clientX: 180, clientY: 160 }));
  overlay.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  assert.ok(document.getElementById('mindmap-modal'), 'первый клик после drag только сбрасывает флаг');
  overlay.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  assert.ok(!document.getElementById('mindmap-modal'), 'обычный клик по фону закрывает');
});

test('mindmap: диалог и узлы доступны с клавиатуры', async () => {
  const { app, sandbox, document } = createApp();
  const { lib } = mockMermaid();
  sandbox.mermaid = lib;
  seedBook(app);
  app.saveMindmap('book:b1:ch1', { mermaid: 'mindmap\n  Тема\n    Понятие', ts: 1, model: 'm', source: 'chapter', title: 'Глава', truncated: false });
  await app.openMindmap('chapter', { bookId: 'b1', chapterId: 'ch1' });
  const modal = document.getElementById('mindmap-modal');
  assert.strictEqual(modal.getAttribute('role'), 'dialog');
  assert.strictEqual(modal.getAttribute('aria-modal'), 'true');
  assert.ok(modal.getAttribute('aria-labelledby'));
  assert.ok(document.getElementById(modal.getAttribute('aria-labelledby')));
  const nodes = [...document.querySelectorAll('#mindmap-canvas .mindmap-node')];
  assert.ok(nodes.length >= 2);
  assert.strictEqual(nodes[0].getAttribute('tabindex'), '0');
  assert.strictEqual(nodes[0].getAttribute('role'), 'button');
  assert.ok(nodes[0].getAttribute('aria-label'));
  for (const sel of ['.mindmap-x', '.mindmap-regen', '.mindmap-copy', '.mindmap-svg', '.mindmap-png', '.mindmap-delete']) {
    const btn = modal.querySelector(sel);
    assert.ok(btn && (btn.getAttribute('aria-label') || btn.getAttribute('title') || btn.textContent.trim()), sel);
  }
  app.closeMindmap();
});

test('mindmap: очистка осиротевших карт оставляет только существующие главы/этапы', () => {
  const { app } = createApp();
  seedBook(app);
  app.saveMindmap('book:b1:ch1', { mermaid: 'mindmap\n  Тема', ts: 1 });
  app.saveMindmap('book:b1:нет-такой', { mermaid: 'mindmap\n  Тема', ts: 2 });
  app.saveMindmap('disc:нет-дисциплины:item_0', { mermaid: 'mindmap\n  Тема', ts: 3 });
  const removed = app.mindmapPruneOrphans();
  assert.strictEqual(removed, 2);
  const maps = app.getMindmaps();
  assert.ok(maps['book:b1:ch1']);
  assert.strictEqual(maps['book:b1:нет-такой'], undefined);
  assert.strictEqual(maps['disc:нет-дисциплины:item_0'], undefined);
});

test('mindmap: новый план получает новые id этапов и чистит старые карты', async () => {
  const planJson = {
    summary: 'Стратегия',
    items: [
      { title: 'Первый', description: 'база', days_from_start: 2 },
      { title: 'Второй', description: 'практика', days_from_start: 5 }
    ]
  };
  const { app, document } = createApp(aiResponse(planJson));
  const d = makeDisc(app, []);
  d.plan = null;
  app.saveDiscipline(d);
  const form = document.createElement('div');
  form.innerHTML = `
    <input id="plan-goal" value="Цель">
    <input id="plan-deadline" value="2099-01-01">
    <select id="plan-hours"><option value="1" selected>1</option></select>`;
  document.body.appendChild(form);
  await app.generatePlan(app.getDiscipline(d.id), form);
  const firstIds = app.getDiscipline(d.id).plan.items.map(it => it.id);
  assert.ok(firstIds.every(id => id !== 'item_0' && id !== 'item_1'), 'id не переиспользуют item_N');
  app.saveMindmap(`disc:${d.id}:${firstIds[0]}`, {
    mermaid: 'mindmap\n  Старый этап', ts: 1, model: 'm', source: 'stage', title: 'Первый', truncated: false
  });
  await app.generatePlan(app.getDiscipline(d.id), form);
  const secondIds = app.getDiscipline(d.id).plan.items.map(it => it.id);
  assert.notStrictEqual(secondIds[0], firstIds[0]);
  assert.strictEqual(app.getMindmaps()[`disc:${d.id}:${firstIds[0]}`], undefined, 'карта старого этапа удалена');
});
