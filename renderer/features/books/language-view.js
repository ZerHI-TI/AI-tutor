'use strict';

/* ---------- Вкладка «Языковой инструктор» ---------- */
const LANG_TYPE_LABELS = { word: 'слово', phrase: 'оборот', idiom: 'идиома', collocation: 'коллокация' };
const LANG_CONF_LABELS = { verified: 'проверено по словарю', generated: 'сгенерировано', check: 'требует проверки' };

function langEntriesForBook(bookId) {
  return getLangDict().filter(e => (e.sources || []).some(s => s.bookId === bookId));
}

function renderLangTab(root, book) {
  const entries = langEntriesForBook(book.id);
  root.appendChild(el(`<h2><span class="icon" data-icon="graduation"></span>Языковой инструктор: ${escapeHtml(book.lang)}</h2>`));
  root.appendChild(el(`<p class="hint">Выделяйте фрагменты прямо в тексте главы — в режиме «Учусь» доступны перевод с разбором оборотов, анализ слов и добавление в словарь. Всего в словаре: <strong>${getLangDict().length}</strong>, из этой книги: <strong>${entries.length}</strong>.</p>`));

  // --- Извлечение слов из главы (предлагает ИИ, пользователь отмечает нужные) ---
  const extractBlock = el(`<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="sparkles"></span>Подобрать слова из главы</div></div>`);
  const chSel = el(`<select class="lang-ch-select">${book.chapters.map((c, i) => `<option value="${i}">${escapeHtml(truncateText(c.title, 60))}</option>`).join('')}</select>`);
  const extractBtn = el('<button class="btn small primary">Подобрать слова и обороты</button>');
  const extractWs = el('<div class="lang-extract-ws"></div>');
  const extractRow = el('<div class="controls"></div>');
  extractRow.appendChild(chSel);
  extractRow.appendChild(extractBtn);
  extractBlock.appendChild(extractRow);
  extractBlock.appendChild(extractWs);
  root.appendChild(extractBlock);

  extractBtn.addEventListener('click', async () => {
    const idx = +chSel.value;
    const ch = book.chapters[idx];
    extractWs.innerHTML = '';
    extractWs.appendChild(el('<p class="hint">Подбираю полезные слова, идиомы и коллокации...</p>'));
    extractBtn.disabled = true;
    try {
      const texts = await bookTextStore.get('book_' + book.id);
      const chText = texts && texts.chapters[idx] ? texts.chapters[idx].text : '';
      if (!chText) throw new Error('Текст главы не найден.');
      const data = await genJSON(
        `Ты — преподаватель ${book.lang} языка. Извлеки из фрагмента самые полезные для изучения единицы: частотные слова, идиомы, коллокации, устойчивые обороты. Имена собственные, артикли и редкие слова, встречающиеся один раз в сцене, НЕ включай или помечай "check". Отвечай ТОЛЬКО валидным JSON: {"entries":[{"term":"слово или оборот","translation":"перевод на русский","type":"word|phrase|idiom|collocation","note":"краткий комментарий: регистр, нюанс, типичная ошибка","confidence":"verified|generated|check"}]}. verified — только если уверен по словарю; иначе generated или check. Не воспроизводи длинные фрагменты текста. Пиши на русском.`,
        `Глава «${ch.title}» книги «${book.title}»:\n${truncateText(textForAI(chText), 10000)}`,
        'language'
      );
      const found = validateLangEntries(data).filter(e => !getLangDict().some(x => x.term.toLowerCase() === e.term.toLowerCase()));
      extractWs.innerHTML = '';
      if (!found.length) {
        extractWs.appendChild(el('<p class="hint">Новых полезных единиц не нашлось — возможно, они уже в словаре.</p>'));
        return;
      }
      extractWs.appendChild(el(`<p class="hint">Отметьте, что добавить в словарь (найдено: ${found.length}):</p>`));
      const list = el('<div class="lang-extract-list"></div>');
      found.forEach((e, i) => {
        const row = el(`<label class="lang-extract-row">
          <input type="checkbox" checked data-i="${i}">
          <span class="lang-term">${escapeHtml(e.term)}</span>
          <span class="lang-translation">${escapeHtml(e.translation)}</span>
          <span class="conf-badge ${e.confidence}">${LANG_CONF_LABELS[e.confidence]}</span>
        </label>`);
        list.appendChild(row);
      });
      extractWs.appendChild(list);
      const addBtn = el('<button class="btn small primary">Добавить отмеченные в словарь</button>');
      addBtn.addEventListener('click', () => {
        let added = 0;
        list.querySelectorAll('input[type=checkbox]:checked').forEach(cb => {
          const e = found[+cb.dataset.i];
          if (addLangEntry({ ...e, bookId: book.id, bookTitle: book.title, chapterId: ch.id, chapterTitle: ch.title })) added++;
        });
        showConfirmModal('Готово', `Добавлено в словарь: ${added}.`, () => { if (current.type === 'book') renderBook(); });
      });
      extractWs.appendChild(addBtn);
    } catch (e) {
      extractWs.innerHTML = '';
      showError(extractWs, e);
    }
    extractBtn.disabled = false;
  });

  // --- Словарь по книге ---
  const dictBlock = el(`<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="journal"></span>Словарь по книге (${entries.length})</div></div>`);
  if (!entries.length) {
    dictBlock.appendChild(el('<p class="hint">Пока пусто: выделяйте слова в тексте главы («Разобрать» → «В словарь») или подберите их кнопкой выше.</p>'));
  } else {
    const list = el('<div class="lang-dict-list"></div>');
    entries.sort((a, b) => a.term.localeCompare(b.term)).forEach(e => {
      const src = (e.sources || []).map(s => s.chapterTitle || s.bookTitle).filter(Boolean).join('; ');
      const row = el(`<div class="lang-dict-row">
        <div class="lang-dict-head">
          <span class="lang-term">${escapeHtml(e.term)}</span>
          <span class="conf-badge type">${LANG_TYPE_LABELS[e.type] || e.type}</span>
          <span class="conf-badge ${e.confidence}">${LANG_CONF_LABELS[e.confidence]}</span>
          <button class="btn small danger lang-del" title="Удалить из словаря"><span class="icon" data-icon="trash"></span></button>
        </div>
        <div class="lang-translation">${escapeHtml(e.translation)}</div>
        ${e.note ? `<div class="disc-meta" style="margin:4px 0 0">${escapeHtml(e.note)}</div>` : ''}
        ${e.quote ? `<div class="lang-quote">«${escapeHtml(truncateText(e.quote, 180))}»</div>` : ''}
        ${src ? `<div class="disc-meta" style="margin:2px 0 0">${escapeHtml(src)}</div>` : ''}
      </div>`);
      row.querySelector('.lang-del').addEventListener('click', () => {
        showConfirmModal('Удалить запись?', `«${e.term}» будет удалено из словаря.`, () => {
          const index = store_lang.entries.findIndex(x => x.id === e.id);
          if (typeof Undo !== 'undefined') {
            let entry;
            try { entry = JSON.parse(JSON.stringify(e)); } catch { entry = e; }
            Undo.push({ kind: 'langCard.delete', label: `Карточка «${e.term}»`, payload: { term: e.term, entry, index } });
          }
          removeLangEntry(e.id);
          renderBook();
        });
      });
      list.appendChild(row);
    });
    dictBlock.appendChild(list);
  }
  root.appendChild(dictBlock);

  // --- Добавить вручную ---
  const manualBlock = el(`<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="plus"></span>Добавить вручную</div></div>`);
  const mTerm = el('<input type="text" class="lang-manual-term" placeholder="Слово или оборот">');
  const mTrans = el('<input type="text" class="lang-manual-trans" placeholder="Перевод">');
  const mType = el(`<select class="lang-manual-type">${LANG_TYPES.map(t => `<option value="${t}">${LANG_TYPE_LABELS[t]}</option>`).join('')}</select>`);
  const mBtn = el('<button class="btn small primary">Добавить</button>');
  const mRow = el('<div class="controls lang-manual-row"></div>');
  mRow.appendChild(mTerm); mRow.appendChild(mTrans); mRow.appendChild(mType); mRow.appendChild(mBtn);
  manualBlock.appendChild(mRow);
  mBtn.addEventListener('click', () => {
    const e = addLangEntry({
      term: mTerm.value, translation: mTrans.value, type: mType.value, confidence: 'check',
      bookId: book.id, bookTitle: book.title
    });
    if (!e) { notifyError('Введите слово или оборот.'); return; }
    mTerm.value = ''; mTrans.value = '';
    renderBook();
  });
  root.appendChild(manualBlock);

  // --- Повторение и экспорт ---
  const revBlock = el(`<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="layers"></span>Повторение карточек</div></div>`);
  const scopeSel = el(`<select class="lang-scope">
    <option value="book">по этой книге (${entries.length})</option>
    <option value="all">весь словарь (${getLangDict().length})</option>
  </select>`);
  const scopeEntries = () => scopeSel.value === 'all' ? getLangDict() : langEntriesForBook(book.id);
  const startBtn = el('<button class="btn small primary">Начать повторение</button>');
  const ctl = el('<div class="controls"></div>');
  ctl.appendChild(scopeSel);
  ctl.appendChild(startBtn);
  revBlock.appendChild(ctl);
  const revWs = el('<div class="lang-review-ws"></div>');
  revBlock.appendChild(revWs);
  startBtn.addEventListener('click', () => {
    const es = scopeEntries();
    revWs.innerHTML = '';
    if (!es.length) { revWs.appendChild(el('<p class="hint">Нет карточек для повторения — сначала добавьте слова в словарь.</p>')); return; }
    revWs.appendChild(el(`<p class="hint">Переверните каждую карточку, чтобы проверить себя: ${es.length} шт.</p>`));
    renderFlashcards(revWs, es.map(langEntryToCard), () => {
      bumpCounter('langReviewed');
      if (typeof recordDailyCount === 'function') recordDailyCount('lang');
      if (typeof achEvent === 'function') achEvent('lang_reviewed');
    });
  });
  const ankiBtn = el('<button class="btn small">Отправить в Anki</button>');
  const ankiNote = el('<span class="ok-note"></span>');
  ankiBtn.addEventListener('click', async () => {
    const es = scopeEntries();
    ankiBtn.disabled = true;
    ankiNote.textContent = 'Отправка...';
    ankiNote.style.color = 'var(--muted)';
    try {
      const result = await sendLangToAnki(es, 'Языковой инструктор');
      const added = result.filter(x => x !== null).length;
      const dupes = result.length - added;
      ankiNote.textContent = `Добавлено в колоду «Языковой инструктор»: ${added}` + (dupes ? ` (дубликатов пропущено: ${dupes})` : '');
      ankiNote.style.color = 'var(--good)';
    } catch (e) {
      ankiNote.textContent = e.message;
      ankiNote.style.color = 'var(--bad)';
      appLog('anki_error', e.message);
    }
    ankiBtn.disabled = false;
  });
  const tsvBtn = el('<button class="btn small">Экспорт для Anki (.txt)</button>');
  tsvBtn.addEventListener('click', () => {
    exportLangCardsForAnki(scopeEntries(), `anki-lang-${ankiTag(book.title)}.txt`);
  });
  const ankiRow = el('<div class="controls" style="margin-top:10px"></div>');
  ankiRow.appendChild(ankiBtn);
  ankiRow.appendChild(tsvBtn);
  ankiRow.appendChild(ankiNote);
  revBlock.appendChild(ankiRow);
  root.appendChild(revBlock);
}
