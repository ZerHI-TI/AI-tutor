'use strict';

/* ================= Языковой инструктор =================
   Общий словарь пользователя (сквозь все книги): localStorage 'lang_dict'.
   Запись: { id, term, translation, type, note, confidence, quote,
             sources: [{bookId, bookTitle, chapterId, chapterTitle}], addedAt } */
const store_lang = {
  get entries() { try { return JSON.parse(localStorage.getItem('lang_dict')) || []; } catch { return []; } },
  set entries(v) { safeSet('lang_dict', JSON.stringify(v)); }
};

function getLangDict() { return store_lang.entries; }

/* Добавление записи: дедупликация по term (регистронезависимо) — перевод и заметка
   обновляются, источник (книга/глава/цитата) дописывается. Возвращает запись. */
function addLangEntry({ term, translation, type = 'word', note = '', confidence = 'generated', quote = '', bookId = null, bookTitle = '', chapterId = null, chapterTitle = '' }) {
  term = String(term || '').trim();
  if (!term) return null;
  const list = store_lang.entries;
  const key = term.toLowerCase();
  let e = list.find(x => x.term.toLowerCase() === key);
  if (!e) {
    e = { id: 'le' + Date.now() + Math.floor(Math.random() * 1e4), term, translation: '', type, note: '', confidence: 'generated', quote: '', sources: [], addedAt: Date.now() };
    list.push(e);
    bumpCounter('langWords');
  }
  if (translation) e.translation = translation;
  if (LANG_TYPES.includes(type)) e.type = type;
  if (note) e.note = note;
  if (LANG_CONFIDENCES.includes(confidence)) e.confidence = confidence;
  if (quote) e.quote = String(quote).slice(0, 300);
  if (bookId) {
    e.sources = e.sources || [];
    if (!e.sources.some(s => s.bookId === bookId && s.chapterId === chapterId)) {
      e.sources.push({ bookId, bookTitle, chapterId, chapterTitle });
    }
  }
  store_lang.entries = list;
  return e;
}

function removeLangEntry(id) {
  store_lang.entries = store_lang.entries.filter(e => e.id !== id);
}

if (typeof Undo !== 'undefined') {
  Undo.registerHandler('langCard.delete', payload => {
    const p = payload || {};
    const entry = p.entry;
    if (!entry || typeof entry !== 'object' || !entry.term) return false;
    const term = String(p.term || entry.term).trim().toLowerCase();
    const list = store_lang.entries;
    if (list.some(x => x.id === entry.id || (term && String(x.term || '').trim().toLowerCase() === term))) return false;
    let copy;
    try { copy = JSON.parse(JSON.stringify(entry)); } catch { copy = entry; }
    const idx = Math.max(0, Math.min(Number.isInteger(p.index) ? p.index : list.length, list.length));
    list.splice(idx, 0, copy);
    store_lang.entries = list;
    return true;
  });
}

/* Бейджи достоверности из ответов модели.
   Модель помечает утверждения токенами ⟦verified⟧ / ⟦generated⟧ / ⟦check⟧ —
   заменяем их на бейджи после рендера markdown. */
const CONF_BADGES = {
  verified:  '<span class="conf-badge verified">проверено по словарю</span>',
  generated: '<span class="conf-badge generated">сгенерировано</span>',
  check:     '<span class="conf-badge check">требует проверки</span>'
};
function renderConfidenceBadges(html) {
  return String(html).replace(/⟦(verified|generated|check)⟧/g, (_, k) => CONF_BADGES[k] || '');
}

/* Anki для языковых карточек: фронт — слово/оборот, бэк — перевод + контекст */
function langEntryToCard(e) {
  const back = [e.translation, e.note, e.quote ? `«${e.quote}»` : '']
    .filter(Boolean).join('<br><br>');
  return { front: e.term, back };
}

async function sendLangToAnki(entries, deckName) {
  const [modelName] = await Promise.all([ensureAnkiModel(), ankiInvoke('createDeck', { deck: deckName })]);
  const notes = entries.map(e => {
    const c = langEntryToCard(e);
    return {
      deckName,
      modelName,
      fields: { Front: c.front, Back: c.back },
      options: { allowDuplicate: false },
      tags: ['ai-tutor', 'language', ankiTag(e.term).slice(0, 40)]
    };
  });
  const result = await ankiInvoke('addNotes', { notes });
  await moveAnkiNotesToDeck(result, deckName);
  return result;
}

function exportLangCardsForAnki(entries, filename) {
  const clean = s => String(s).replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
  const text = entries.map(e => {
    const c = langEntryToCard(e);
    return `${clean(c.front)}\t${clean(c.back)}`;
  }).join('\n');
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
