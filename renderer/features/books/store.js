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
  }
};

function deleteBook(id) {
  store_books.list = store_books.list.filter(b => b.id !== id);
  bookTextStore.del('book_' + id);
  bookTextStore.del('pdf_' + id);
}
