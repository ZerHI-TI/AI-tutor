'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { createApp, aiResponse } = require('./harness');

function makeBook(app, over = {}) {
  const b = {
    id: 'b_lang',
    title: 'Language Book',
    format: 'txt',
    createdAt: Date.now(),
    lang: 'английский',
    langMode: 'study',
    chapters: [{ id: 'ch0', title: 'Глава 1', status: 'unread', quiz: null, sections: [] }],
    finalExam: null,
    chat: [],
    doneAt: null,
    ...over
  };
  app.saveBook(b);
  return b;
}

test('ROLES: есть роль language', () => {
  const { app } = createApp();
  assert.ok(app.ROLES.language, 'роль language должна быть определена');
  assert.ok(app.ROLES.language.label && app.ROLES.language.defaultMax > 0);
  const cfg = app.getRoleConfig('language');
  assert.ok(cfg.maxTokens > 0);
});

test('validateLangEntries: нормализация и фильтрация битых записей', () => {
  const { app } = createApp();
  const out = app.validateLangEntries({
    entries: [
      { term: 'make up', translation: 'выдумать', type: 'phrasal verb', note: 'н.', confidence: 'verified' },
      { term: '  ', translation: 'пусто' },
      { term: 'serendipity', translation: 'счастливая случайность', type: 'idiom', confidence: 'чушь' },
      { translation: 'без термина' }
    ]
  });
  assert.strictEqual(out.length, 2);
  assert.strictEqual(out[0].type, 'word');          // неизвестный тип → word
  assert.strictEqual(out[0].confidence, 'verified');
  assert.strictEqual(out[1].confidence, 'check');   // неизвестная достоверность → check
  assert.strictEqual(out[1].type, 'idiom');
  assert.strictEqual(app.validateLangEntries({ cards: [] }).length, 0);
});

test('addLangEntry: дедупликация по термину и дополнение источников', () => {
  const { app } = createApp();
  app.addLangEntry({ term: 'Ubiquitous', translation: 'вездесущий', type: 'word', confidence: 'verified', bookId: 'b_lang', bookTitle: 'A', chapterId: 'ch0', chapterTitle: 'Гл. 1', quote: 'the ubiquitous presence' });
  app.addLangEntry({ term: 'ubiquitous', translation: 'повсеместный', bookId: 'b_lang', bookTitle: 'A', chapterId: 'ch1', chapterTitle: 'Гл. 2' });
  const dict = app.getLangDict();
  assert.strictEqual(dict.length, 1, 'регистронезависимый дубликат не создаётся');
  assert.strictEqual(dict[0].translation, 'повсеместный', 'перевод обновляется');
  assert.strictEqual(dict[0].sources.length, 2, 'источник дописывается');
  assert.ok(app.getAch().unlocked.lang_first_word, 'первая запись даёт ачивку');
});

test('addLangEntry: пустой термин отклоняется, удаление работает', () => {
  const { app } = createApp();
  assert.strictEqual(app.addLangEntry({ term: '   ' }), null);
  const e = app.addLangEntry({ term: 'a bolt from the blue', translation: 'гром среди ясного неба', type: 'idiom' });
  assert.strictEqual(app.getLangDict().length, 1);
  app.removeLangEntry(e.id);
  assert.strictEqual(app.getLangDict().length, 0);
});

test('langEntriesForBook: фильтр по книге', () => {
  const { app } = createApp();
  app.addLangEntry({ term: 'w1', translation: 'с1', bookId: 'b_lang', bookTitle: 'A' });
  app.addLangEntry({ term: 'w2', translation: 'с2', bookId: 'b_other', bookTitle: 'B' });
  assert.deepStrictEqual(app.langEntriesForBook('b_lang').map(e => e.term), ['w1']);
});

test('достижения словаря: 50 слов разблокируют ачивки', () => {
  const { app } = createApp();
  for (let i = 0; i < 50; i++) app.addLangEntry({ term: 'word' + i, translation: 'с' + i });
  const unlocked = app.getAch().unlocked;
  assert.ok(unlocked.lang_words_50);
  assert.ok(!unlocked.lang_words_200);
});

test('langEntryToCard: фронт — термин, бэк — перевод + контекст', () => {
  const { app } = createApp();
  const c = app.langEntryToCard({ term: 'make up', translation: 'выдумать', note: 'регистр: разг.', quote: 'she made it all up', type: 'phrase' });
  assert.strictEqual(c.front, 'make up');
  assert.match(c.back, /выдумать/);
  assert.match(c.back, /регистр: разг\./);
  assert.match(c.back, /«she made it all up»/);
});

test('renderConfidenceBadges: токены заменяются на бейджи', () => {
  const { app } = createApp();
  const html = app.renderConfidenceBadges('<p>⟦verified⟧ Устойчивое значение.</p><p>⟦check⟧ Спорный нюанс.</p>');
  assert.match(html, /conf-badge verified/);
  assert.match(html, /conf-badge check/);
  assert.ok(!html.includes('⟦'), 'токены заменены полностью');
  assert.strictEqual(app.renderConfidenceBadges('<p>обычный текст</p>'), '<p>обычный текст</p>');
});

test('renderBook: вкладка «Языковой инструктор» и переключатель режима', () => {
  const { app, document } = createApp();
  makeBook(app);
  app.addLangEntry({ term: 'serendipity', translation: 'счастливая случайность', bookId: 'b_lang', bookTitle: 'Language Book', chapterId: 'ch0', chapterTitle: 'Глава 1' });
  app.navigate('book', null, 'lang', 'b_lang');
  const root = document.getElementById('view-book');
  assert.match(root.innerHTML, /Языковой инструктор/);
  assert.match(root.innerHTML, /serendipity/);
  assert.match(root.innerHTML, /Начать повторение/);
  assert.match(root.innerHTML, /Отправить в Anki/);
  // переключатель режима виден на основной вкладке
  app.navigate('book', null, 'plan', 'b_lang');
  assert.match(root.innerHTML, /mode-study/);
  assert.match(root.innerHTML, /Читаю/);
});

test('renderBook: без языка вкладка языкового инструктора недоступна', () => {
  const { app, document } = createApp();
  makeBook(app, { lang: '' });
  app.navigate('book', null, 'plan', 'b_lang');
  const root = document.getElementById('view-book');
  const langTab = root.querySelector('.tab-btn[data-tab="lang"]');
  assert.ok(langTab.disabled);
});

test('sendLangToAnki: корректный payload для AnkiConnect', async () => {
  let payload = null;
  const requests = [];
  const { app, calls } = createApp(async (url, opts) => {
    const req = JSON.parse(opts.body);
    requests.push(req);
    if (req.action === 'modelNames') return { json: async () => ({ result: ['Basic'], error: null }) };
    if (req.action === 'addNotes') payload = req;
    if (req.action === 'notesInfo') {
      return { json: async () => ({ result: req.params.notes.map(n => ({ noteId: n, cards: [n + 1] })), error: null }) };
    }
    return { json: async () => ({ result: [123, null], error: null }) };
  });
  const res = await app.sendLangToAnki(
    [{ term: 'make up', translation: 'выдумать', note: '', quote: '' }],
    'Языковой инструктор'
  );
  assert.deepStrictEqual(res, [123, null]);
  assert.strictEqual(payload.action, 'addNotes');
  assert.strictEqual(payload.params.notes[0].deckName, 'Языковой инструктор');
  assert.strictEqual(payload.params.notes[0].modelName, 'AI-Tutor Basic');
  assert.strictEqual(payload.params.notes[0].fields.Front, 'make up');
  assert.ok(payload.params.notes[0].tags.includes('language'));
  assert.strictEqual(requests.filter(r => r.action === 'addNotes').length, 1);
  // создалась модель AI-Tutor Basic с полями Front/Back
  const create = requests.find(r => r.action === 'createModel');
  assert.strictEqual(create.params.modelName, 'AI-Tutor Basic');
  assert.deepStrictEqual(create.params.inOrderFields, ['Front', 'Back']);
  assert.strictEqual(calls.length, 6); // modelNames + createModel + createDeck + addNotes + notesInfo + changeDeck
  const notesInfo = requests.find(r => r.action === 'notesInfo');
  assert.deepStrictEqual(notesInfo.params.notes, [123]); // null-дубликат отфильтрован
  const changeDeck = requests.find(r => r.action === 'changeDeck');
  assert.deepStrictEqual(changeDeck.params, { cards: [124], deck: 'Языковой инструктор' });
});

test('sendLangToAnki: понятная ошибка при выключенном Anki', async () => {
  const { app } = createApp(async () => { throw new Error('connection refused'); });
  await assert.rejects(
    () => app.sendLangToAnki([{ term: 'x', translation: 'y' }], 'D'),
    /Anki не отвечает/
  );
});

test('bumpCounter: langReviewed даёт ачивку Полиглот', () => {
  const { app } = createApp();
  for (let i = 0; i < 100; i++) app.bumpCounter('langReviewed');
  assert.ok(app.getAch().unlocked.lang_review_100);
});
