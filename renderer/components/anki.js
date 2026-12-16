'use strict';

/* ================= Интеграция с Anki ================= */
const ANKI_URL = 'http://localhost:8765';

function ankiTag(s) {
  return String(s).replace(/[^\p{L}\p{N}_]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 60);
}

// Общий вызов AnkiConnect (дополнение к Anki, порт 8765)
async function ankiInvoke(action, params = {}) {
  let res;
  try {
    res = await fetch(ANKI_URL, {
      method: 'POST',
      body: JSON.stringify({ action, version: 6, params })
    });
  } catch {
    throw new Error('Anki не отвечает. Установите Anki и дополнение AnkiConnect (код 2055492159), затем запустите Anki и повторите.');
  }
  const data = await res.json();
  if (data.error) {
    const msg = Array.isArray(data.error) ? data.error.join('; ') : data.error;
    throw new Error('Anki вернул ошибку: ' + msg);
  }
  return data.result;
}

const ANKI_MODEL_NAME = 'AI-Tutor Basic';

/* Имя стандартной модели зависит от локали Anki («Basic», «Базовый», «Basic-…»)
   и она могла быть удалена из профиля. Поэтому используем свою модель
   с известными полями Front/Back и создаём её один раз, если её ещё нет. */
let ankiModelPromise = null;
function ensureAnkiModel() {
  if (!ankiModelPromise) {
    ankiModelPromise = (async () => {
      const names = await ankiInvoke('modelNames');
      if (names.includes(ANKI_MODEL_NAME)) return ANKI_MODEL_NAME;
      await ankiInvoke('createModel', {
        modelName: ANKI_MODEL_NAME,
        inOrderFields: ['Front', 'Back'],
        css: '.card { font-family: Arial, sans-serif; font-size: 20px; text-align: center; }',
        cardTemplates: [{
          Name: 'Карточка',
          Front: '{{Front}}',
          Back: '{{FrontSide}}<hr id="answer"><div>{{Back}}</div>'
        }]
      });
      return ANKI_MODEL_NAME;
    })();
  }
  return ankiModelPromise;
}

/* В некоторых сборках AnkiConnect (в т.ч. форк Shige) колода из addNotes
   игнорируется, и карточки падают в «текущую» колоду окна добавления Anki.
   Принудительно переносим созданные карточки в нужную колоду. */
async function moveAnkiNotesToDeck(noteIds, deckName) {
  const ids = noteIds.filter(Boolean);
  if (!ids.length) return;
  const infos = await ankiInvoke('notesInfo', { notes: ids });
  const cardIds = (infos || []).filter(Boolean).flatMap(i => i.cards || []);
  if (cardIds.length) await ankiInvoke('changeDeck', { cards: cardIds, deck: deckName });
}

// Отправка карточек через AnkiConnect
async function sendToAnki(d, item) {
  const [modelName] = await Promise.all([ensureAnkiModel(), ankiInvoke('createDeck', { deck: d.name })]);
  const notes = item.cardsData.map(c => ({
    deckName: d.name,
    modelName,
    fields: { Front: c.front, Back: c.back },
    options: { allowDuplicate: false },
    tags: ['ai-tutor', ankiTag(item.title)]
  }));
  const result = await ankiInvoke('addNotes', { notes }); // массив id заметок; null = дубликат, пропущен
  await moveAnkiNotesToDeck(result, d.name);
  return result;
}

// Экспорт в TSV-файл для импорта в Anki вручную
function exportCardsForAnki(d, item) {
  const clean = s => String(s).replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
  const text = item.cardsData.map(c => `${clean(c.front)}\t${clean(c.back)}`).join('\n');
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `anki-${ankiTag(d.name)}-${ankiTag(item.title)}.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
}
