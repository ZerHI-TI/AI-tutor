'use strict';

/* ================= Разбор книги ================= */
const BOOK_PASS_RATIO = 67;    // порог сдачи теста, %
const BOOK_QUIZ_QUESTIONS = 5; // вопросов в тесте по главе/разделу
const BOOK_EXAM_QUESTIONS = 10;

function truncateText(s, n) {
  s = String(s || '');
  return s.length > n ? s.slice(0, n) + '…' : s;
}

// Текст для промптов: без dataURL картинок (это мегабайты base64)
function textForAI(s) {
  return String(s || '').replace(/!\[[^\]]*\]\(data:[^)]+\)/g, '[рисунок]');
}

// Читаемое название книги из имени файла: без пути, расширения, префиксов нумерации и копий
function cleanBookTitle(raw) {
  const original = String(raw == null ? '' : raw).trim();
  if (!original) return '';
  let s = original.replace(/^.*[\\/]/, '');
  s = s.replace(/\.(?:pdf|epub|txt|md|markdown|djvu|fb2|rtf|docx?|odt|mobi|azw3?)$/i, '');
  s = s.replace(/\s*\(\d+\)\s*$/, '');
  let prev;
  do {
    prev = s;
    s = s.replace(/^\s*(?:\[\s*\d{1,4}\s*\]|\(\s*\d{1,4}\s*\)|\d{1,4}\s*[._\-\u2013\u2014)\]]|[#№]\s*\d{1,4})\s*[._\-\u2013\u2014:)\]]*\s*/, '');
  } while (s !== prev && s.trim());
  s = s.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^[\s._\-\u2013\u2014]+|[\s._\-\u2013\u2014]+$/g, '').trim();
  return s || original;
}

const store_books = {
  get list() { try { return JSON.parse(localStorage.getItem('books')) || []; } catch { return []; } },
  set list(v) { safeSet('books', JSON.stringify(v)); }
};
function saveBook(b) {
  const list = store_books.list;
  const i = list.findIndex(x => x.id === b.id);
  if (i >= 0) list[i] = b; else list.push(b);
  store_books.list = list;
}
function getBook(id) { return store_books.list.find(b => b.id === id); }

/* Тексты книг — в IndexedDB (в localStorage целые книги не помещаются).
   В тестовом окружении без IndexedDB — фолбэк в память. */
const bookTextStore = {
  _mem: new Map(),
  _dbPromise: null,
  _open() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (!this._dbPromise) {
      this._dbPromise = new Promise((resolve) => {
        const req = indexedDB.open('ai-tutor-books', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('texts');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => { appLog('idb_error', String(req.error)); resolve(null); };
      });
    }
    return this._dbPromise;
  },
  async set(key, val) {
    const db = await this._open();
    if (!db) { this._mem.set(key, val); return; }
    return new Promise((res, rej) => {
      const tx = db.transaction('texts', 'readwrite');
      tx.objectStore('texts').put(val, key);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  },
  async get(key) {
    const db = await this._open();
    if (!db) { return this._mem.get(key); }
    return new Promise((res, rej) => {
      const req = db.transaction('texts', 'readonly').objectStore('texts').get(key);
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  },
  async del(key) {
    const db = await this._open();
    if (!db) { this._mem.delete(key); return; }
    return new Promise((res) => {
      const tx = db.transaction('texts', 'readwrite');
      tx.objectStore('texts').delete(key);
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
  },
  async all() {
    const db = await this._open();
    if (!db) return [...this._mem.entries()].map(([key, value]) => ({ key, value }));
    return new Promise((res, rej) => {
      const tx = db.transaction('texts', 'readonly');
      const os = tx.objectStore('texts');
      const keysReq = os.getAllKeys();
      const valsReq = os.getAll();
      let keys = null, vals = null;
      const done = () => {
        if (keys && vals) res(keys.map((key, i) => ({ key, value: vals[i] })));
      };
      keysReq.onsuccess = () => { keys = keysReq.result || []; done(); };
      valsReq.onsuccess = () => { vals = valsReq.result || []; done(); };
      tx.onerror = () => rej(tx.error);
    });
  }
};

function deleteBook(id) {
  store_books.list = store_books.list.filter(b => b.id !== id);
  if (typeof mindmapDeleteForPrefix === 'function') mindmapDeleteForPrefix(`book:${id}:`);
  bookTextStore.del('book_' + id);
  bookTextStore.del('pdf_' + id);
}

async function deleteBookSoft(id) {
  const list = store_books.list;
  const index = list.findIndex(b => b.id === id);
  if (index < 0) return null;
  const book = list[index];
  let snapshot;
  try { snapshot = JSON.parse(JSON.stringify(book)); } catch { snapshot = book; }
  try {
    const rec = await bookTextStore.get('book_' + id);
    if (rec && typeof rec === 'object' && !Array.isArray(rec)) {
      await bookTextStore.set('book_' + id, { ...rec, deletedAt: Date.now() });
    }
  } catch (e) {
    appLog('idb_error', 'мягкое удаление текста книги: ' + e.message);
  }
  const mindmaps = typeof mindmapTakeForPrefix === 'function' ? mindmapTakeForPrefix(`book:${id}:`) : {};
  store_books.list = store_books.list.filter(b => b.id !== id);
  if (typeof Undo === 'undefined') return null;
  return Undo.push({
    kind: 'book.delete',
    label: `Книга «${cleanBookTitle(book.title) || book.title || 'Без названия'}»`,
    payload: { book: snapshot, index, langMode: book.langMode || null, mindmaps }
  });
}

if (typeof Undo !== 'undefined') {
  Undo.registerHandler('book.delete', async payload => {
    const p = payload || {};
    const book = p.book;
    if (!book || !book.id) return false;
    if (store_books.list.some(b => b.id === book.id)) return false;
    const key = 'book_' + book.id;
    const rec = await bookTextStore.get(key);
    if (rec === undefined || rec === null) throw new Error('текст книги уже удалён');
    if (rec && typeof rec === 'object' && !Array.isArray(rec) && rec.deletedAt != null) {
      const cleared = { ...rec };
      delete cleared.deletedAt;
      await bookTextStore.set(key, cleared);
    }
    const list = store_books.list;
    if (list.some(b => b.id === book.id)) return false;
    let snapshot;
    try { snapshot = JSON.parse(JSON.stringify(book)); } catch { snapshot = book; }
    const idx = Math.max(0, Math.min(Number.isInteger(p.index) ? p.index : list.length, list.length));
    list.splice(idx, 0, snapshot);
    store_books.list = list;
    if (p.mindmaps && typeof mindmapRestore === 'function') mindmapRestore(p.mindmaps);
    return true;
  });
}
