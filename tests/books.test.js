'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp } = require('./harness');

function makeBook(app, over = {}) {
  const b = {
    id: 'b_test',
    title: 'Тестовая книга',
    format: 'txt',
    createdAt: Date.now(),
    chapters: [
      { id: 'ch0', title: 'Глава 1', status: 'unread', quiz: null, sections: [] },
      { id: 'ch1', title: 'Глава 2', status: 'unread', quiz: null, sections: [] }
    ],
    finalExam: null,
    chat: [],
    doneAt: null,
    ...over
  };
  app.saveBook(b);
  return b;
}

test('detectStructure: главы по слову «Глава»', () => {
  const { app } = createApp();
  const text = 'Вступление, достаточно длинное чтобы считаться преамбулой книги. '.repeat(15) +
    '\n\nГлава 1. Начало\n\nТекст первой главы.\n\nГлава 2. Продолжение\n\nТекст второй главы.';
  const chapters = app.detectStructure(text);
  assert.strictEqual(chapters.length, 3); // преамбула + 2 главы
  assert.strictEqual(chapters[0].title, 'Начало книги');
  assert.match(chapters[1].title, /Глава 1/);
  assert.match(chapters[2].text, /второй главы/);
});

test('detectStructure: без заголовков — нарезка по размеру', () => {
  const { app } = createApp();
  const para = 'Обычный абзац без заголовков, просто сплошной текст для проверки нарезки. ';
  const text = Array.from({ length: 1200 }, () => para).join('\n\n'); // ~100К знаков
  const chapters = app.detectStructure(text);
  assert.ok(chapters.length >= 3, 'должно быть несколько частей');
  assert.match(chapters[0].title, /^Часть 1/);
  assert.ok(chapters.every(c => c.text.length > 0));
});

test('detectStructure: нумерованные заголовки как фолбэк', () => {
  const { app } = createApp();
  const filler = 'Обычный текст главы без заголовков. '.repeat(150); // > 3000 знаков между главами
  const text = `1. Введение\n\n${filler}\n\n2. Основы\n\n${filler}\n\n3. Итоги\n\n${filler}`;
  const chapters = app.detectStructure(text);
  assert.strictEqual(chapters.length, 3);
  assert.strictEqual(chapters[1].title, '2. Основы');
});

test('detectStructure: шаги алгоритмов не считаются главами', () => {
  const { app } = createApp();
  const text = 'Алгоритм:\n\n1. if z = 0 then return(0) else\n\n2. Do something useful here\n\n3. Perform a DFS of G\n\nКонец описания.';
  const chapters = app.detectStructure(text);
  // глав не найдено → нарезка по размеру (одна часть), а не псевдоглавы из шагов
  assert.ok(chapters.every(c => /^Часть \d+$/.test(c.title)));
});

test('splitIntoSections: режет большую главу без разделов', () => {
  const { app } = createApp();
  const text = Array.from({ length: 60 }, (_, i) => `Абзац ${i}. ` + 'текст '.repeat(120)).join('\n\n');
  const sections = app.splitIntoSections('Глава', text);
  assert.ok(sections.length >= 2);
  assert.strictEqual(sections[0].title, 'Раздел 1');
});

test('decodeTextFile: utf-8 и windows-1251', () => {
  const { app } = createApp();
  const utf8 = new TextEncoder().encode('Привет, мир');
  assert.strictEqual(app.decodeTextFile(utf8.buffer), 'Привет, мир');
  // «Привет» в windows-1251
  const cp1251 = new Uint8Array([0xCF, 0xF0, 0xE8, 0xE2, 0xE5, 0xF2]);
  assert.strictEqual(app.decodeTextFile(cp1251.buffer), 'Привет');
});

test('книги: сохранение, получение, удаление', async () => {
  const { app } = createApp();
  const b = makeBook(app);
  assert.strictEqual(app.getBook('b_test').title, 'Тестовая книга');
  await app.bookTextStore.set('book_b_test', { chapters: [{ text: 'abc', sections: [] }] });
  const t = await app.bookTextStore.get('book_b_test');
  assert.strictEqual(t.chapters[0].text, 'abc');
  app.deleteBook(b.id);
  assert.strictEqual(app.getBook('b_test'), undefined);
  assert.strictEqual(await app.bookTextStore.get('book_b_test'), undefined);
});

test('bookUnderstanding: среднее по лучшим результатам', () => {
  const { app } = createApp();
  const b = makeBook(app);
  assert.strictEqual(app.bookUnderstanding(b), null);
  b.chapters[0].quiz = { best: 80 };
  b.chapters[1].quiz = { best: 60 };
  b.finalExam = { best: 100 };
  assert.strictEqual(app.bookUnderstanding(b), 80);
});

test('checkBookDone: книга завершена после всех глав и итогового теста', () => {
  const { app } = createApp();
  const b = makeBook(app);
  b.chapters[0].status = 'done';
  app.checkBookDone(b);
  assert.strictEqual(b.doneAt, null);
  b.chapters[1].status = 'done';
  b.finalExam = { passed: true, best: 90 };
  app.checkBookDone(b);
  assert.ok(b.doneAt);
  assert.ok(app.getAch().unlocked.book_done);
});

test('renderBooks: пустой список и карточка книги', () => {
  const { app, document } = createApp();
  app.navigate('books');
  const root = document.getElementById('view-books');
  assert.ok(root.classList.contains('active'));
  assert.ok(root.querySelector('.empty-state'));
  makeBook(app);
  app.navigate('books');
  const card = root.querySelector('.disc-card');
  assert.ok(card);
  assert.match(card.textContent, /Тестовая книга/);
});

test('renderBook: главы и заблокированный итоговый тест', () => {
  const { app, document } = createApp();
  makeBook(app);
  app.navigate('book', null, 'plan', 'b_test');
  const root = document.getElementById('view-book');
  assert.ok(root.classList.contains('active'));
  assert.strictEqual(root.querySelectorAll('.chapter-row').length, 2);
  assert.ok(root.querySelector('.exam-locked'));
});

test('mergeAuxChapters: фронт-материя склеивается в «Дополнительные материалы»', () => {
  const { app } = createApp();
  const chapters = [
    { title: 'Благодарности', text: 'x'.repeat(1000), sections: [] },
    { title: 'Глава 1. Начало', text: 'x'.repeat(50000), sections: [] },
    { title: 'Предметный указатель', text: 'x'.repeat(20000), sections: [] },
    { title: 'Глава 2. Продолжение', text: 'x'.repeat(40000), sections: [] }
  ];
  const out = app.mergeAuxChapters(chapters);
  assert.strictEqual(out.length, 3);
  assert.strictEqual(out[0].title, 'Глава 1. Начало');
  assert.strictEqual(out[1].title, 'Глава 2. Продолжение');
  assert.strictEqual(out[2].title, 'Дополнительные материалы');
  assert.strictEqual(out[2].sections.length, 2);
  assert.match(out[2].text, /Благодарности/);
});

test('buildChaptersFromGroups: группы от модели собираются в главы', () => {
  const { app } = createApp();
  const segments = [
    { title: 'Предисловие', text: 'p'.repeat(2000), children: [] },
    { title: 'Глава 1', text: 'a'.repeat(30000), children: [{ title: '1.1', text: 'a1' }, { title: '1.2', text: 'a2' }] },
    { title: 'Глава 2 ч.1', text: 'b'.repeat(20000), children: [] },
    { title: 'Глава 2 ч.2', text: 'c'.repeat(20000), children: [] }
  ];
  const out = app.buildChaptersFromGroups(segments, {
    chapters: [
      { title: 'Дополнительные материалы', first: 0, last: 0 },
      { title: 'Глава 1', first: 1, last: 1 },
      { title: 'Глава 2', first: 2, last: 3 }
    ]
  });
  assert.strictEqual(out.length, 3);
  assert.strictEqual(out[1].sections.length, 2); // разделы из детей оглавления
  assert.strictEqual(out[2].sections.length, 2); // склеенные фрагменты = разделы
  assert.ok(out[2].text.includes('b'.repeat(100)) && out[2].text.includes('c'.repeat(100)));
});

test('buildChaptersFromGroups: пересечения и потери отклоняются', () => {
  const { app } = createApp();
  const segments = Array.from({ length: 10 }, (_, i) => ({ title: 'S' + i, text: 'x'.repeat(10000), children: [] }));
  // пересекающиеся группы
  assert.strictEqual(app.buildChaptersFromGroups(segments, {
    chapters: [{ title: 'A', first: 0, last: 5 }, { title: 'B', first: 3, last: 8 }]
  }), null);
  // покрыто меньше 70% фрагментов
  assert.strictEqual(app.buildChaptersFromGroups(segments, {
    chapters: [{ title: 'A', first: 0, last: 3 }]
  }), null);
  // мусорные индексы отбрасываются, валидные группы собираются
  const out = app.buildChaptersFromGroups(segments, {
    chapters: [
      { title: 'A', first: 0, last: 4 },
      { title: 'B', first: 5, last: 9 },
      { title: 'bad', first: -1, last: 99 }
    ]
  });
  assert.strictEqual(out.length, 2);
});

test('reflowText: строки склеиваются в абзацы, дефисы убираются', () => {
  const { app } = createApp();
  const raw = 'Это первое предложение абзаца, которое\nпродолжается на следующей строке и закан-\nчивается здесь.\n\nНовый абзац начинается тут.';
  const out = app.reflowText(raw);
  assert.strictEqual(out, 'Это первое предложение абзаца, которое продолжается на следующей строке и заканчивается здесь.\n\nНовый абзац начинается тут.');
});

test('reflowText: код оборачивается в блок, проза снова становится абзацем', () => {
  const { app } = createApp();
  const raw = 'Пример, иллюстрирующий сказанное:\n>>> a = [1, 2, 3]\n>>> print(a)\n[1, 2, 3]\n\nПосле примера идёт обычный текст с длинными словами и объяснениями про списки.';
  const out = app.reflowText(raw);
  assert.match(out, /```\n>>> a = \[1, 2, 3\]\n>>> print\(a\)\n\[1, 2, 3\]\n```/);
  assert.match(out, /После примера идёт обычный текст/);
  assert.ok(!/```[\s\S]*После примера/.test(out.split('```')[3] || ''));
});

test('reflowText: отступ начинает новый абзац, заголовок главы выкидывается', () => {
  const { app } = createApp();
  const raw = 'Глава 5. Функции\nПервый абзац текста главы про функции и всё такое.\n    Второй абзац начинается с отступа, как в книгах.';
  const out = app.reflowText(raw, 'Глава 5. Функции');
  assert.ok(!out.includes('Глава 5'));
  const paras = out.split('\n\n');
  assert.strictEqual(paras.length, 2);
  assert.match(paras[1], /^Второй абзац/);
});

test('stripRunningLines: колонтитулы и номера страниц удаляются', () => {
  const { app } = createApp();
  const words = ['альфа', 'бета', 'гамма', 'дельта', 'эпсилон', 'дзета', 'эта', 'тета', 'йота', 'каппа',
    'лямбда', 'мю', 'ню', 'кси', 'омикрон', 'пи', 'ро', 'сигма', 'тау', 'фи'];
  const pages = Array.from({ length: 20 }, (_, i) =>
    `Изучаем C++ на странице ${i + 1}\n${i + 1}\nСодержимое про ${words[i]}: уникальный текст страницы.` +
    (i % 2 === 0 ? '\nimport sys' : ''));
  const out = app.stripRunningLines(pages);
  // колонтитул с меняющимся номером страницы удалён на всех страницах
  assert.ok(out.every(p => !p.includes('Изучаем C++')));
  // номера страниц удалены
  assert.ok(out.every(p => !/^\d+$/m.test(p)));
  // уникальный контент остался
  assert.ok(out[4].includes('эпсилон'));
  // частый код, повторяющийся не подряд, — не колонтитул, остаётся
  assert.ok(out[0].includes('import sys') && out[2].includes('import sys'));
});

test('looksLikeCode: код от прозы отличается', () => {
  const { app } = createApp();
  assert.ok(app.looksLikeCode('>>> a = [1, 2, 3]'));
  assert.ok(app.looksLikeCode('# Присваиваем список переменной'));
  assert.ok(app.looksLikeCode('x = foo(bar);'));
  assert.ok(!app.looksLikeCode('Это обычное предложение русского текста без кода.'));
  assert.ok(!app.looksLikeCode('Функция (метод) вызывается с аргументами в скобках обычно.'));
});

test('collapseSpacedLetters: разреженные заголовки склеиваются', () => {
  const { app } = createApp();
  assert.strictEqual(app.collapseSpacedLetters('4 1 . I N T R O D U C T I O N T O A L G O R I T H M S'),
    '4 1 . INTRODUCTIONTOALGORITHMS');
  // обычный текст не трогаем
  assert.strictEqual(app.collapseSpacedLetters('я и ты идём в дом'), 'я и ты идём в дом');
  assert.strictEqual(app.collapseSpacedLetters('a = b + c'), 'a = b + c');
});

test('textForAI: dataURL картинок вырезаются из промптов', () => {
  const { app } = createApp();
  const s = 'Текст до.\n![рисунок](data:image/jpeg;base64,' + 'A'.repeat(5000) + ')\nТекст после.';
  const out = app.textForAI(s);
  assert.strictEqual(out, 'Текст до.\n[рисунок]\nТекст после.');
});

test('md: картинка из dataURL рендерится, внешний URL — нет', () => {
  const { app } = createApp();
  const html = app.md('![рис](data:image/png;base64,iVBORw0KGgo=)');
  assert.match(html, /<img class="book-img"[^>]*src="data:image\/png;base64,iVBORw0KGgo="/);
  const ext = app.md('![x](https://evil.example/x.png)');
  assert.ok(!ext.includes('<img'));
});

test('бэкап: книги попадают в экспорт и восстанавливаются', async () => {
  const { app } = createApp();
  makeBook(app);
  await app.bookTextStore.set('book_b_test', { chapters: [{ text: 'текст', sections: [] }] });
  // exportBackup рисует blob — проверяем через importBackup на «чистом» приложении
  const dump = {
    disciplines: [],
    books: app.store_books.list,
    bookTexts: { b_test: await app.bookTextStore.get('book_b_test') }
  };
  const { app: app2 } = createApp();
  await app2.importBackup(dump);
  assert.strictEqual(app2.getBook('b_test').title, 'Тестовая книга');
  const t = await app2.bookTextStore.get('book_b_test');
  assert.strictEqual(t.chapters[0].text, 'текст');
});

test('matchChapterStartPage: находит начало главы несмотря на переносы и дефисы', () => {
  const { app } = createApp();
  const pages = [
    'Обложка и оглавление книги',
    'Вводные замечания перед началом основной части',
    'Глава 2. Устойчивые\nалгорит- мы сортировки. Первый абзац главы содержит важные сведения.',
    'Продолжение второй главы с примерами кода.',
    'Глава 3. Финальные выводы и заключение.'
  ];
  const probes = [
    'Глава 2. Устойчивые алгоритмы сортировки. Первый абзац главы содержит важные сведения.',
    'Глава 2. Устойчивые\n\nалгоритмы сортировки. Первый абзац'
  ];
  assert.strictEqual(app.matchChapterStartPage(probes, pages), 2);
  assert.strictEqual(app.matchChapterStartPage(['Продолжение второй главы с примерами кода'], pages, 2), 3);
  assert.strictEqual(app.matchChapterStartPage(['Совершенно посторонний текст, которого нет на страницах'], pages), null);
});


function mockPdfJs(pageImpl, numPages = 3) {
  const state = { destroyed: false, cleaned: [] };
  const pdf = {
    numPages,
    getPage: async (n) => ({
      getTextContent: async () => pageImpl(n),
      getOperatorList: async () => ({ fnArray: [], argsArray: [] }),
      cleanup: () => { state.cleaned.push(n); }
    }),
    getOutline: async () => null,
    destroy: async () => { state.destroyed = true; }
  };
  return {
    state,
    pdfjsLib: {
      GlobalWorkerOptions: {},
      OPS: { paintImageXObject: 1 },
      getDocument: () => ({ promise: Promise.resolve(pdf) })
    }
  };
}

test('parsePdf: очищает ресурсы страниц и уничтожает worker pdf.js после разбора', async () => {
  const { app, sandbox } = createApp();
  const mock = mockPdfJs(n => ({ items: [{ str: 'Текст страницы ' + n, transform: [1, 0, 0, 1, 10, 700] }] }), 2);
  sandbox.pdfjsLib = mock.pdfjsLib;
  const r = await app.parsePdf(new ArrayBuffer(16));
  assert.strictEqual(r.pages.length, 2);
  assert.match(r.pages[0], /Текст страницы 1/);
  assert.deepStrictEqual(mock.state.cleaned.sort(), [1, 2]);
  assert.strictEqual(mock.state.destroyed, true);
});

test('parsePdf: уничтожает worker и очищает страницу даже при ошибке разбора', async () => {
  const { app, sandbox } = createApp();
  const mock = mockPdfJs(n => {
    if (n === 1) throw new Error('битая страница');
    return { items: [] };
  });
  sandbox.pdfjsLib = mock.pdfjsLib;
  await assert.rejects(app.parsePdf(new ArrayBuffer(16)), /битая страница/);
  assert.ok(mock.state.cleaned.includes(1));
  assert.strictEqual(mock.state.destroyed, true);
});

test('extractPageImages: закрывает ImageBitmap после отрисовки в canvas', async () => {
  const { app, window, sandbox } = createApp();
  sandbox.pdfjsLib = { OPS: { paintImageXObject: 1 } };
  let closed = false;
  const origGetContext = window.HTMLCanvasElement.prototype.getContext;
  const origToDataURL = window.HTMLCanvasElement.prototype.toDataURL;
  window.HTMLCanvasElement.prototype.getContext = () => ({ drawImage: () => {} });
  window.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,AAAA';
  try {
    const page = {
      getOperatorList: async () => ({ fnArray: [1], argsArray: [['img1']] }),
      objs: { get: (name, cb) => cb({ width: 200, height: 100, bitmap: { close: () => { closed = true; } } }) }
    };
    const imgs = await app.extractPageImages(page);
    assert.strictEqual(imgs.length, 1);
    assert.strictEqual(closed, true);
  } finally {
    window.HTMLCanvasElement.prototype.getContext = origGetContext;
    window.HTMLCanvasElement.prototype.toDataURL = origToDataURL;
  }
});


test('books: активный чат книги доступен для сжатия истории', async () => {
  const requests = [];
  const fetchMock = async (url, init) => {
    requests.push(JSON.parse(init.body));
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'Сводка книги' } }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } }),
      text: async () => 'Сводка книги'
    };
  };
  const { app } = createApp(fetchMock);
  const messages = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'book message ' + i }));
  makeBook(app, { chat: messages });
  app.navigate('book', null, 'plan', 'b_test');
  const target = app.getActiveSummaryTarget();
  assert.ok(target);
  assert.match(target.label, /книги/);
  const res = await app.chatMemorySummarizeNow(target.chat);
  assert.strictEqual(res.changed, true);
  const saved = app.getBook('b_test');
  assert.strictEqual(saved.chatSummary.text, 'Сводка книги');
  assert.strictEqual(saved.chatSummary.upTo, 23);
  assert.strictEqual(requests.length, 1);
  assert.ok(requests[0].messages[1].content.includes('book message 0'));
});
