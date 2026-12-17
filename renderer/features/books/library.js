'use strict';

/* ---------- UI: список книг и редактор структуры ---------- */
let pendingBook = null; // распарсенная книга на экране проверки структуры

const LANG_OPTIONS = ['английский', 'немецкий', 'французский', 'испанский', 'итальянский', 'португальский', 'польский', 'китайский', 'японский', 'корейский', 'турецкий'];

/* Комбо выбора языка книги: пресеты + «свой вариант» */
function langComboField(anchor, value) {
  const own = value && !LANG_OPTIONS.includes(value);
  anchor.appendChild(el(`<span class="combo-field">
    <select>
      ${LANG_OPTIONS.map(n => `<option value="${n}" ${n === value ? 'selected' : ''}>${n}</option>`).join('')}
      <option value="__own"${own ? ' selected' : ''}>Свой…</option>
    </select>
    <span class="combo-own${own ? '' : ' hidden'}"><input type="text" value="${own ? escapeHtml(value) : ''}" placeholder="язык книги"></span>
  </span>`));
  const sel = anchor.querySelector('select');
  const ownBox = anchor.querySelector('.combo-own');
  sel.addEventListener('change', () => ownBox.classList.toggle('hidden', sel.value !== '__own'));
  return () => sel.value === '__own' ? ownBox.querySelector('input').value.trim() : sel.value;
}

function renderBooks() {
  if (typeof closeReaderPdf === 'function') closeReaderPdf();
  const root = document.getElementById('view-books');
  root.innerHTML = '';
  root.appendChild(el(`<h1><span class="icon" data-icon="library"></span>Разбор книги</h1>`));

  if (pendingBook) { renderStructureEditor(root); hydrateIcons(root); return; }

  root.appendChild(el('<p class="hint">Загрузите книгу (.txt, .pdf, .epub) — приложение разобьёт её на главы, а ИИ проверит понимание тестами и объяснит непонятные места.</p>'));

  const controls = el(`<div class="controls">
    <button id="book-upload" class="btn primary"><span class="icon" data-icon="plus"></span>Загрузить книгу</button>
    <input id="book-file" type="file" accept=".txt,.md,.pdf,.epub" class="hidden">
  </div>`);
  root.appendChild(controls);
  controls.querySelector('#book-upload').addEventListener('click', () => controls.querySelector('#book-file').click());
  controls.querySelector('#book-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    showLoader('Разбираю книгу «' + file.name + '»...');
    try {
      pendingBook = await parseBookFile(file, (p, total) => {
        loaderDetail.textContent = `Страница ${p} из ${total}`;
      });
      if (!pendingBook.chapters.length) throw new Error('Не удалось извлечь текст из файла.');
    } catch (err) {
      if (err.message === '__cancelled__') {
        hideLoader();
        return;
      }
      appLog('book_parse_fail', `${file.name}: ${err.message}`);
      notifyError('Не удалось разобрать книгу: ' + err.message);
    }
    hideLoader();
    renderBooks();
  });

  const list = store_books.list;
  if (!list.length) {
    root.appendChild(el('<div class="empty-state"><span class="icon" data-icon="library"></span><div>Пока нет ни одной книги. Загрузите первую!</div></div>'));
  } else {
    const grid = el('<div class="disc-cards-grid"></div>');
    for (const b of list) {
      const done = b.chapters.filter(c => c.status === 'done').length;
      const pct = b.chapters.length ? Math.round(done / b.chapters.length * 100) : 0;
      const u = bookUnderstanding(b);
      const card = el(`<div class="disc-card">
        <div class="disc-name"><span class="icon" data-icon="book"></span>${escapeHtml(cleanBookTitle(b.title) || b.title)}</div>
        <div class="disc-meta">${(b.format || '').toUpperCase()} · глав: ${b.chapters.length}${u != null ? ` · понимание: ${u}%` : ''}${b.doneAt ? ' · разобрана ✓' : ''}</div>
        <div class="progressbar"><div style="width:${pct}%"></div></div>
        <div class="disc-meta" style="margin-top:8px;margin-bottom:0">глав закрыто: ${done} из ${b.chapters.length}</div>
      </div>`);
      card.addEventListener('click', () => navigate('book', null, 'plan', b.id));
      grid.appendChild(card);
    }
    root.appendChild(grid);
  }
  hydrateIcons(root);
}

function renderStructureEditor(root) {
  const pb = pendingBook;
  root.appendChild(el(`<h2>Проверка структуры: «${escapeHtml(pb.title)}»</h2>`));
  root.appendChild(el('<p class="hint">Автоматически определены главы. Проверьте: можно переименовать главу, объединить её с предыдущей или удалить. Текст глав при объединении склеивается.</p>'));

  const langRow = el('<div class="controls" style="margin-bottom:14px"><span class="disc-meta" style="margin:0">Язык книги (для переводов и разбора):</span></div>');
  const getLang = langComboField(langRow, pb.lang || 'английский');
  pb.getLang = getLang;
  root.appendChild(langRow);

  const listBox = el('<div class="structure-list"></div>');
  const redraw = () => { root.innerHTML = ''; renderBooks(); };
  pb.chapters.forEach((ch, i) => {
    const row = el(`<div class="structure-row">
      <span class="structure-num">${i + 1}</span>
      <input type="text" class="structure-title" value="${escapeHtml(ch.title)}">
      <span class="structure-meta">${Math.round(ch.text.length / 1000)} тыс. зн.${ch.sections.length ? ' · разделов: ' + ch.sections.length : ''}</span>
      <button class="btn small structure-merge" title="Объединить с предыдущей главой" ${i === 0 ? 'disabled' : ''}>↑ объединить</button>
      <button class="btn small danger structure-del" title="Удалить главу"><span class="icon" data-icon="trash"></span></button>
    </div>`);
    row.querySelector('.structure-title').addEventListener('change', (e) => {
      ch.title = e.target.value.trim() || ch.title;
    });
    row.querySelector('.structure-merge').addEventListener('click', () => {
      const prev = pb.chapters[i - 1];
      prev.text += '\n\n' + ch.text;
      prev.sections = splitIntoSections(prev.title, prev.text);
      pb.chapters.splice(i, 1);
      redraw();
    });
    row.querySelector('.structure-del').addEventListener('click', () => {
      pb.chapters.splice(i, 1);
      redraw();
    });
    listBox.appendChild(row);
  });
  root.appendChild(listBox);

  const actions = el('<div class="controls" style="margin-top:16px"></div>');
  const startBtn = el(`<button class="btn primary"><span class="icon" data-icon="check"></span>Начать разбор (${pb.chapters.length} глав)</button>`);
  startBtn.addEventListener('click', async () => {
    if (!pb.chapters.length) { notifyError('В книге не осталось глав.'); return; }
    const book = {
      id: 'b' + Date.now(),
      title: pb.title,
      format: pb.format,
      createdAt: Date.now(),
      hasPdf: !!pb.pdfData,
      pdfPageCount: pb.pdfPageCount || 0,
      lang: (pb.getLang && pb.getLang()) || pb.lang || '',
      langMode: 'read',
      chapters: pb.chapters.map((c, i) => ({
        id: 'ch' + i,
        title: c.title,
        status: 'unread',
        pageStart: c.pageStart != null ? c.pageStart : null,
        pageEnd: c.pageEnd != null ? c.pageEnd : null,
        quiz: null,
        sections: (c.sections || []).map((s, j) => ({ id: 'ch' + i + 's' + j, title: s.title, quiz: null }))
      })),
      finalExam: null,
      chat: [],
      doneAt: null
    };
    try {
      await bookTextStore.set('book_' + book.id, {
        chapterIds: book.chapters.map(c => c.id),
        chapters: pb.chapters.map(c => ({ text: c.text, sections: (c.sections || []).map(s => ({ text: s.text })) }))
      });
      if (pb.pdfData) {
        // IndexedDB сам клонирует буфер при записи — повторный slice(0) лишь удваивает расход ОЗУ
        if (pb.pdfData.byteLength > 0) await bookTextStore.set('pdf_' + book.id, pb.pdfData);
        else appLog('pdf_save_skip', 'буфер PDF пуст после разбора — просмотр оригинала будет недоступен');
        pb.pdfData = null;
      }
    } catch (e) {
      appLog('idb_error', 'сохранение текста книги: ' + e.message);
      notifyError('Не удалось сохранить текст книги: ' + e.message);
      return;
    }
    saveBook(book);
    unlockAchievement('first_book');
    pendingBook = null;
    navigate('book', null, 'plan', book.id);
  });
  const cancelBtn = el('<button class="btn">Отмена</button>');
  cancelBtn.addEventListener('click', () => { pendingBook = null; renderBooks(); });
  actions.appendChild(startBtn);
  actions.appendChild(cancelBtn);
  root.appendChild(actions);
}
