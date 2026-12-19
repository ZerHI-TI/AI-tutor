'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, makeDiscipline } = require('./harness');

const flush = () => new Promise(resolve => setImmediate(resolve));

function click(node) {
  node.dispatchEvent(new node.ownerDocument.defaultView.MouseEvent('click', { bubbles: true, cancelable: true }));
}

function toastTexts(document) {
  return [...document.querySelectorAll('.app-toast')].map(t => t.textContent.replace(/\s+/g, ' ').trim());
}

function clearToasts(document) {
  const box = document.getElementById('app-toasts');
  if (box) box.remove();
}

function keyZ(document, target, opts = {}) {
  const ev = new document.defaultView.KeyboardEvent('keydown', {
    key: 'z', code: 'KeyZ', ctrlKey: !!opts.ctrlKey, metaKey: !!opts.metaKey,
    bubbles: true, cancelable: true
  });
  target.dispatchEvent(ev);
  return ev;
}

test('undo: push/last/pop/clear — LIFO-порядок и очистка', async () => {
  const { app, window } = createApp();
  const calls = [];
  app.Undo.registerHandler('t.one', p => { calls.push(p.v); return true; });
  app.Undo.registerHandler('t.two', p => { calls.push(p.v); return true; });

  app.Undo.push({ kind: 't.one', label: 'Первое', payload: { v: 1 } });
  app.Undo.push({ kind: 't.two', label: 'Второе', payload: { v: 2 } });
  assert.deepStrictEqual(Array.from(app.Undo.list(), e => e.label), ['Первое', 'Второе']);
  assert.strictEqual(app.Undo.last().label, 'Второе');
  assert.strictEqual(app.Undo.list().length, 2);

  assert.strictEqual(await app.Undo.pop(), true);
  assert.deepStrictEqual(calls, [2]);
  assert.strictEqual(app.Undo.last().label, 'Первое');
  assert.strictEqual(await app.Undo.pop(), true);
  assert.deepStrictEqual(calls, [2, 1]);
  assert.strictEqual(app.Undo.last(), null);
  assert.strictEqual(await app.Undo.pop(), false);

  app.Undo.push({ kind: 't.one', label: 'Третье', payload: { v: 3 } });
  app.Undo.clear();
  assert.deepStrictEqual(Array.from(app.Undo.list()), []);
  assert.strictEqual(app.Undo.last(), null);
  assert.deepStrictEqual(JSON.parse(window.localStorage.getItem('undo_stack')), []);
});

test('undo: лимит 20 вытесняет старейшую запись и запускает очистку текста книги', async () => {
  const { app } = createApp();
  app.Undo.registerHandler('t.x', () => true);
  app.saveBook({ id: 'b1', title: 'Книга 1', chapters: [] });
  await app.bookTextStore.set('book_b1', { chapters: [{ text: 'текст' }] });
  const entry = await app.deleteBookSoft('b1');
  assert.strictEqual(entry.kind, 'book.delete');

  for (let i = 0; i < 20; i++) {
    app.Undo.push({ kind: 't.x', label: 'X' + i, payload: { i } });
  }
  await flush();
  await flush();

  assert.strictEqual(app.UNDO_LIMIT, 20);
  assert.strictEqual(app.Undo.list().length, 20);
  assert.ok(!app.Undo.list().some(e => e.kind === 'book.delete'), 'старейшая книга вытеснена');
  assert.strictEqual(await app.bookTextStore.get('book_b1'), undefined, 'текст вытесненной книги очищен');
});

test('undo: восстановление дисциплины из снимка (включая связанные данные)', async () => {
  const { app, document, window } = createApp();
  const d = makeDiscipline(app, 2);
  d.chat = [{ role: 'user', content: 'привет' }];
  d.journal = [{ date: 'сегодня', text: 'запись', type: 'pass' }];
  app.saveDiscipline(d);
  const topics = app.store_mastery.topics;
  topics['тема 1'] = { topic: 'Тема 1', discId: d.id, history: [{ score: 1 }], totalChecks: 1, score: 100 };
  app.store_mastery.topics = topics;
  app.store_mistakes.entries = [{ id: 'm1', discId: d.id, topic: 'Тема 1' }];

  app.navigate('discipline', d.id, 'settings');
  click(document.getElementById('s-delete'));
  click(document.querySelector('.modal-yes'));

  assert.strictEqual(app.getDiscipline(d.id), undefined);
  assert.strictEqual(app.store_mastery.topics['тема 1'], undefined);
  assert.strictEqual(app.store_mistakes.entries.length, 0);
  assert.strictEqual(app.Undo.last().kind, 'discipline.delete');
  assert.strictEqual(app.Undo.last().label, 'Дисциплина «Тестовая дисциплина»');

  assert.strictEqual(await app.Undo.pop(), true);
  const restored = app.getDiscipline(d.id);
  assert.ok(restored);
  assert.strictEqual(restored.plan.items.length, 2);
  assert.strictEqual(restored.chat[0].content, 'привет');
  assert.strictEqual(restored.journal.length, 1);
  assert.ok(app.store_mastery.topics['тема 1']);
  assert.strictEqual(app.store_mistakes.entries.length, 1);
  assert.deepStrictEqual(JSON.parse(window.localStorage.getItem('undo_stack')), []);
});

test('undo: восстановление этапа с пересчётом unlockDate и идемпотентность', async () => {
  const { app, document } = createApp();
  const d = makeDiscipline(app, 3);
  d.plan.items.forEach((it, i) => { it.dueDate = Date.now() + (i + 1) * 86400000; });
  app.recomputeUnlockChain(d);
  app.saveDiscipline(d);
  const before = app.getDiscipline(d.id).plan.items.map(it => ({ id: it.id, unlockDate: it.unlockDate }));

  app.navigate('discipline', d.id, 'plan');
  const stageMenuTrigger = document.querySelector('.stage-top .menu-trigger');
  assert.ok(stageMenuTrigger, 'меню действий этапа есть');
  stageMenuTrigger.click();
  assert.ok(document.querySelector('.stage-menu .popup-item.danger'), 'удаление этапа доступно из меню');

  assert.strictEqual(app.deleteStage(d.id, 'item_1'), true);
  let cur = app.getDiscipline(d.id);
  assert.deepStrictEqual(cur.plan.items.map(it => it.id), ['item_0', 'item_2']);
  const entry = app.Undo.last();
  assert.strictEqual(entry.kind, 'stage.delete');
  assert.strictEqual(entry.label, 'Этап «Тема 2»');

  assert.strictEqual(await app.Undo.pop(), true);
  cur = app.getDiscipline(d.id);
  assert.deepStrictEqual(cur.plan.items.map(it => it.id), ['item_0', 'item_1', 'item_2']);
  assert.deepStrictEqual(cur.plan.items.map(it => ({ id: it.id, unlockDate: it.unlockDate })), before);

  // повторная отмена уже существующего этапа → false и тост ошибки, запись не возвращается
  clearToasts(document);
  app.Undo.push({ kind: entry.kind, label: entry.label, payload: entry.payload });
  assert.strictEqual(await app.Undo.pop(), false);
  assert.strictEqual(app.Undo.last(), null);
  assert.ok(toastTexts(document).some(t => t.includes('Не удалось отменить: действие устарело')));
});

test('undo: восстановление флеш-карточки', async () => {
  const { app } = createApp();
  const d = makeDiscipline(app, 1);
  d.plan.items[0].cardsData = [
    { front: 'A', back: '1' },
    { front: 'B', back: '2' },
    { front: 'C', back: '3' }
  ];
  d.plan.items[0].cardsReviewed = [0, 1, 2];
  app.saveDiscipline(d);

  assert.strictEqual(app.deleteFlashcard(d.id, 'item_0', 1), true);
  let stage = app.getDiscipline(d.id).plan.items[0];
  assert.deepStrictEqual(stage.cardsData.map(c => c.front), ['A', 'C']);
  assert.deepStrictEqual(stage.cardsReviewed, [0, 1]);
  assert.strictEqual(app.Undo.last().kind, 'flashcard.delete');

  assert.strictEqual(await app.Undo.pop(), true);
  stage = app.getDiscipline(d.id).plan.items[0];
  assert.deepStrictEqual(stage.cardsData.map(c => c.front), ['A', 'B', 'C']);
});

test('undo: восстановление языковой карточки без дубликата по term', async () => {
  const { app, document } = createApp();
  app.saveBook({
    id: 'b_lang', title: 'Book', format: 'txt', lang: 'английский', langMode: 'study',
    chapters: [{ id: 'ch0', title: 'Гл', status: 'unread', sections: [] }],
    finalExam: null, chat: [], doneAt: null
  });
  const cat = app.addLangEntry({ term: 'cat', translation: 'кот', bookId: 'b_lang', bookTitle: 'Book', chapterId: 'ch0', chapterTitle: 'Гл' });
  app.addLangEntry({ term: 'dog', translation: 'пёс', bookId: 'b_lang', bookTitle: 'Book', chapterId: 'ch0', chapterTitle: 'Гл' });

  app.navigate('book', null, 'lang', 'b_lang');
  click(document.querySelector('.lang-del'));
  click(document.querySelector('.modal-yes'));
  assert.deepStrictEqual(app.getLangDict().map(x => x.term), ['dog']);
  assert.strictEqual(app.Undo.last().kind, 'langCard.delete');

  assert.strictEqual(await app.Undo.pop(), true);
  assert.deepStrictEqual(app.getLangDict().map(x => x.term), ['cat', 'dog']);

  clearToasts(document);
  app.Undo.push({ kind: 'langCard.delete', label: 'Карточка «cat»', payload: { term: 'cat', entry: cat, index: 0 } });
  assert.strictEqual(await app.Undo.pop(), false);
  assert.deepStrictEqual(app.getLangDict().map(x => x.term), ['cat', 'dog']);
  assert.ok(toastTexts(document).some(t => t.includes('Не удалось отменить')));
});

test('undo: книга — soft-delete текста, восстановление и ошибка при удалённом тексте', async () => {
  const { app, document } = createApp();
  const book = {
    id: 'b_test', title: 'Тестовая книга', format: 'txt', createdAt: Date.now(), langMode: 'study',
    chapters: [{ id: 'ch0', title: 'Глава 1', status: 'unread', quiz: null, sections: [] }],
    finalExam: null, chat: [], doneAt: null
  };
  app.saveBook(book);
  app.saveBook({ id: 'b2', title: 'Вторая', chapters: [] });
  await app.bookTextStore.set('book_b_test', { chapters: [{ text: 'Важный текст', sections: [] }] });

  const entry = await app.deleteBookSoft('b_test');
  assert.ok(entry);
  assert.strictEqual(app.getBook('b_test'), undefined);
  assert.ok(app.getBook('b2'));
  const rec = await app.bookTextStore.get('book_b_test');
  assert.ok(rec.deletedAt, 'текст помечен deletedAt');
  assert.strictEqual(rec.chapters[0].text, 'Важный текст');
  assert.strictEqual(app.Undo.last().kind, 'book.delete');

  assert.strictEqual(await app.Undo.pop(), true);
  assert.ok(app.getBook('b_test'));
  assert.deepStrictEqual(app.store_books.list.map(b => b.id), ['b_test', 'b2']);
  const restored = await app.bookTextStore.get('book_b_test');
  assert.strictEqual(restored.deletedAt, undefined);
  assert.strictEqual(restored.chapters[0].text, 'Важный текст');

  await app.bookTextStore.set('book_b2', { chapters: [{ text: 'вторая', sections: [] }] });
  await app.deleteBookSoft('b2');
  await app.bookTextStore.del('book_b2');
  clearToasts(document);
  assert.strictEqual(await app.Undo.pop(), false);
  assert.strictEqual(app.getBook('b2'), undefined);
  assert.ok(toastTexts(document).some(t => t.includes('Не удалось отменить: текст книги уже удалён')));
});

test('undo: персистентность — запись/чтение после перезапуска, битый JSON, неизвестный kind, >200 КБ', async () => {
  // запись и чтение после «перезапуска»
  const first = createApp();
  const d = makeDiscipline(first.app, 2);
  first.app.deleteStage(d.id, 'item_0');
  const savedStack = first.window.localStorage.getItem('undo_stack');
  const savedDiscs = first.window.localStorage.getItem('disciplines');
  assert.ok(JSON.parse(savedStack).some(e => e.kind === 'stage.delete'));

  const second = createApp(null, { localStorage: { undo_stack: savedStack, disciplines: savedDiscs } });
  assert.strictEqual(second.app.Undo.list().length, 1);
  assert.strictEqual(second.app.Undo.last().kind, 'stage.delete');
  assert.strictEqual(second.app.getDiscipline(d.id).plan.items.length, 1);
  assert.strictEqual(await second.app.Undo.pop(), true);
  assert.strictEqual(second.app.getDiscipline(d.id).plan.items.length, 2);

  // битый JSON сбрасывает стек и пишет в лог
  const broken = createApp(null, { localStorage: { undo_stack: '{битый json' } });
  assert.deepStrictEqual(Array.from(broken.app.Undo.list()), []);
  assert.ok(broken.app.getLogs().some(l => l.kind === 'undo_stack_corrupt'));
  assert.strictEqual(broken.window.localStorage.getItem('undo_stack'), '[]');

  // неизвестный kind отбрасывается после загрузки всех модулей
  const unknown = createApp(null, {
    localStorage: {
      undo_stack: JSON.stringify([{ id: 'u1', ts: 1, kind: 'no.such', label: 'X', payload: {}, persisted: true }])
    }
  });
  assert.deepStrictEqual(Array.from(unknown.app.Undo.list()), []);

  // payload > 200 КБ остаётся только в памяти
  const big = createApp();
  big.app.Undo.registerHandler('t.ok', () => true);
  big.app.Undo.registerHandler('t.big', () => true);
  big.app.Undo.push({ kind: 't.ok', label: 'Маленькая', payload: { x: 1 } });
  const bigEntry = big.app.Undo.push({ kind: 't.big', label: 'Большая', payload: { text: 'x'.repeat(210 * 1024) } });
  assert.strictEqual(bigEntry.persisted, false);
  assert.strictEqual(big.app.Undo.last().id, bigEntry.id);
  const stored = JSON.parse(big.window.localStorage.getItem('undo_stack'));
  assert.deepStrictEqual(stored.map(e => e.label), ['Маленькая']);
  assert.ok(!stored.some(e => e.id === bigEntry.id));
});

test('undo: purgePendingTexts удаляет старые/осиротевшие soft-deleted тексты и не трогает актуальные', async () => {
  const { app } = createApp();
  app.saveBook({ id: 'active', title: 'Active', chapters: [] });
  await app.bookTextStore.set('book_active', {
    chapters: [{ text: 'a' }],
    deletedAt: Date.now() - 10 * 86400000
  });

  app.saveBook({ id: 'pending', title: 'Pending', chapters: [] });
  await app.bookTextStore.set('book_pending', { chapters: [{ text: 'p' }] });
  await app.deleteBookSoft('pending');

  await app.bookTextStore.set('book_orphan', {
    chapters: [{ text: 'o' }],
    deletedAt: Date.now()
  });
  await app.bookTextStore.set('pdf_orphan', 'pdf');

  app.saveBook({ id: 'stale', title: 'Stale', chapters: [] });
  await app.bookTextStore.set('book_stale', { chapters: [{ text: 's' }] });
  await app.deleteBookSoft('stale');
  const staleRec = await app.bookTextStore.get('book_stale');
  staleRec.deletedAt = Date.now() - (app.UNDO_TEXT_TTL_MS + 1000);
  await app.bookTextStore.set('book_stale', staleRec);

  await app.bookTextStore.set('book_legacy', { chapters: [{ text: 'legacy' }] });

  const removed = await app.Undo.purgePendingTexts();
  assert.strictEqual(removed, 2);
  assert.ok(await app.bookTextStore.get('book_active'), 'актуальная книга не тронута');
  assert.ok(await app.bookTextStore.get('book_pending'), 'свежая запись в стеке не тронута');
  assert.strictEqual(await app.bookTextStore.get('book_orphan'), undefined);
  assert.strictEqual(await app.bookTextStore.get('pdf_orphan'), undefined);
  assert.strictEqual(await app.bookTextStore.get('book_stale'), undefined);
  assert.ok(await app.bookTextStore.get('book_legacy'), 'текст без deletedAt не чистится');
});

test('undo: тост с кнопкой «Отменить» восстанавливает и показывает «Действие отменено»', async () => {
  const { app, document } = createApp();
  let restored = 0;
  app.Undo.registerHandler('t.toast', () => { restored++; return true; });
  app.Undo.push({ kind: 't.toast', label: 'Дисциплина «Математика»', payload: {} });

  const toast = document.querySelector('#app-toasts .app-toast');
  assert.ok(toast);
  assert.match(toast.textContent, /Дисциплина «Математика» удалена/);
  const btn = toast.querySelector('.toast-action');
  assert.ok(btn);
  assert.strictEqual(btn.textContent, 'Отменить');

  click(btn);
  await flush();
  assert.strictEqual(restored, 1);
  assert.strictEqual(app.Undo.last(), null);
  assert.ok(toastTexts(document).some(t => t.includes('Действие отменено')));
});

test('undo: undoRefreshUI перерисовывает нужную вьюху и общие элементы', () => {
  const { app, sandbox } = createApp();
  const d = makeDiscipline(app, 1);
  app.saveBook({ id: 'b1', title: 'Книга', chapters: [] });
  const names = ['renderSidebar', 'updateMistakesBadge', 'updateCalendarBadge'];
  const originals = {};
  for (const n of ['renderSidebar', 'updateMistakesBadge', 'updateCalendarBadge',
    'renderDashboard', 'renderDiscipline', 'renderBooks', 'renderBook', 'renderCalendar', 'renderProfile']) {
    originals[n] = sandbox[n];
  }
  const cases = [
    ['dashboard', () => app.navigate('dashboard'), 'renderDashboard'],
    ['discipline', () => app.navigate('discipline', d.id, 'plan'), 'renderDiscipline'],
    ['books', () => app.navigate('books'), 'renderBooks'],
    ['book', () => app.navigate('book', null, 'plan', 'b1'), 'renderBook'],
    ['calendar', () => app.navigate('calendar'), 'renderCalendar'],
    ['profile', () => app.navigate('profile'), 'renderProfile']
  ];
  try {
    for (const [type, setup, renderer] of cases) {
      setup();
      const calls = [];
      for (const n of [...names, renderer]) sandbox[n] = () => calls.push(n);
      app.undoRefreshUI();
      for (const n of [...names, renderer]) {
        assert.ok(calls.includes(n), `${type}: должен вызываться ${n}`);
      }
      Object.assign(sandbox, originals);
    }
  } finally {
    Object.assign(sandbox, originals);
  }
});

test('undo: хоткей Ctrl/Cmd+Z — вне полей, не в input/textarea, не при слое, metaKey на macOS', async () => {
  const { app, document, sandbox } = createApp();
  let restored = 0;
  app.Undo.registerHandler('t.hotkey', () => { restored++; return true; });

  app.Undo.push({ kind: 't.hotkey', label: 'Тест', payload: {} });
  const ev = keyZ(document, document.body, { ctrlKey: true });
  await flush();
  assert.ok(ev.defaultPrevented);
  assert.strictEqual(restored, 1);
  assert.strictEqual(app.Undo.last(), null);

  app.Undo.push({ kind: 't.hotkey', label: 'Тест 2', payload: {} });
  const input = document.createElement('input');
  document.body.appendChild(input);
  const inputEv = keyZ(document, input, { ctrlKey: true });
  await flush();
  assert.strictEqual(inputEv.defaultPrevented, false);
  assert.strictEqual(restored, 1);
  assert.strictEqual(app.Undo.list().length, 1);
  input.remove();

  const textarea = document.createElement('textarea');
  document.body.appendChild(textarea);
  const taEv = keyZ(document, textarea, { ctrlKey: true });
  await flush();
  assert.strictEqual(taEv.defaultPrevented, false);
  assert.strictEqual(restored, 1);
  textarea.remove();

  const layer = document.createElement('div');
  layer.className = 'modal-overlay';
  document.body.appendChild(layer);
  const layerEv = keyZ(document, document.body, { ctrlKey: true });
  await flush();
  assert.strictEqual(layerEv.defaultPrevented, false);
  assert.strictEqual(restored, 1);
  layer.remove();

  // пустой стек → «Нечего отменять»
  app.Undo.clear();
  clearToasts(document);
  const emptyEv = keyZ(document, document.body, { ctrlKey: true });
  await flush();
  assert.ok(emptyEv.defaultPrevented);
  assert.ok(toastTexts(document).some(t => t.includes('Нечего отменять')));

  // macOS — metaKey; Ctrl не должен срабатывать
  sandbox.hotkeyIsMac = () => true;
  app.Undo.push({ kind: 't.hotkey', label: 'Mac', payload: {} });
  const ctrlEv = keyZ(document, document.body, { ctrlKey: true });
  await flush();
  assert.strictEqual(ctrlEv.defaultPrevented, false);
  assert.strictEqual(restored, 1);
  const metaEv = keyZ(document, document.body, { metaKey: true });
  await flush();
  assert.ok(metaEv.defaultPrevented);
  assert.strictEqual(restored, 2);
  assert.strictEqual(app.Undo.last(), null);
});

test('undo: командная палитра показывает «Отменить: <label>» только при непустом стеке', async () => {
  const { app } = createApp();
  app.Undo.registerHandler('t.cmd', () => true);
  assert.ok(!app.buildCommands().some(c => c.id === 'action:undo-last'));

  app.Undo.push({ kind: 't.cmd', label: 'Книга «Тест»', payload: {} });
  let cmd = app.buildCommands().find(c => c.id === 'action:undo-last');
  assert.ok(cmd);
  assert.strictEqual(cmd.group, 'Действия');
  assert.strictEqual(cmd.title, 'Отменить: Книга «Тест»');

  cmd.run();
  await flush();
  assert.strictEqual(app.Undo.last(), null);
  cmd = app.buildCommands().find(c => c.id === 'action:undo-last');
  assert.strictEqual(cmd, undefined);
});

test('undo: бэкап не содержит undo_stack, импорт очищает стек и чистит тексты', async () => {
  const { app, window, blobs } = createApp();
  app.saveBook({ id: 'b1', title: 'Книга', chapters: [] });
  await app.bookTextStore.set('book_b1', { chapters: [{ text: 'т' }] });
  await app.deleteBookSoft('b1');
  assert.strictEqual(app.Undo.list().length, 1);

  await app.exportBackup();
  const backup = JSON.parse(await blobs[blobs.length - 1].text());
  assert.ok(!Object.prototype.hasOwnProperty.call(backup, 'undo_stack'));

  await app.importBackup({
    disciplines: [],
    undo_stack: [{ id: 'u1', ts: 1, kind: 'x', label: 'X', payload: {} }]
  });
  assert.deepStrictEqual(Array.from(app.Undo.list()), []);
  assert.strictEqual(window.localStorage.getItem('undo_stack'), '[]');
  await flush();
  await flush();
  assert.strictEqual(await app.bookTextStore.get('book_b1'), undefined);
});
