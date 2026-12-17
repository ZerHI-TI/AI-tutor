'use strict';

/* ---------- UI: книга (главы, итоговый тест) ---------- */
function renderBook() {
  if (typeof closeReaderPdf === 'function') closeReaderPdf();
  const root = document.getElementById('view-book');
  root.innerHTML = '';
  const book = getBook(current.bookId);
  if (!book) { navigate('books'); return; }
  if (current.chapterId) { renderChapter(root, book); hydrateIcons(root); return; }

  const back = el('<button class="btn small"><span class="icon" data-icon="chevron" style="transform:rotate(180deg)"></span>К списку книг</button>');
  back.addEventListener('click', () => navigate('books'));
  root.appendChild(back);

  root.appendChild(el(`<h1><span class="icon" data-icon="book"></span>${escapeHtml(cleanBookTitle(book.title) || book.title)}</h1>`));

  const done = book.chapters.filter(c => c.status === 'done').length;
  const pct = book.chapters.length ? Math.round(done / book.chapters.length * 100) : 0;
  const u = bookUnderstanding(book);
  root.appendChild(el(`<div class="plan-header">
    <div class="plan-meta">${(book.format || '').toUpperCase()} · добавлена ${fmtDate(book.createdAt)} · закрыто глав: ${done} из ${book.chapters.length}${u != null ? ` · оценка понимания: <strong>${u}%</strong>` : ''}${book.doneAt ? ` · разобрана ${fmtDate(book.doneAt)}` : ''}</div>
    <div class="progressbar"><div style="width:${pct}%"></div></div>
  </div>`));

  // Языковой инструктор: язык можно включить/сменить в любой момент,
  // без него вкладка инструктора недоступна
  {
    const langRow = el(`<div class="controls lang-mode-row" style="align-items:center">
      <span class="disc-meta" style="margin:0">Язык книги (для переводов и разбора):</span>
    </div>`);
    const getLang = langComboField(langRow, book.lang || 'английский');
    const applyBtn = el(`<button class="btn small${book.lang ? '' : ' primary'}">${book.lang ? 'Сменить язык' : 'Включить языковой инструктор'}</button>`);
    langRow.appendChild(applyBtn);
    applyBtn.addEventListener('click', () => {
      const lang = getLang();
      if (!lang) { notifyError('Укажите язык книги.'); return; }
      book.lang = lang;
      saveBook(book);
      renderBook();
    });
    root.appendChild(langRow);
    if (book.lang) {
      const modeRow = el(`<div class="controls lang-mode-row">
        <span class="disc-meta" style="margin:0">Режим:</span>
        <button class="btn small mode-read${book.langMode !== 'study' ? ' primary' : ''}">Читаю</button>
        <button class="btn small mode-study${book.langMode === 'study' ? ' primary' : ''}">Учусь</button>
      </div>`);
      modeRow.querySelector('.mode-read').addEventListener('click', () => { book.langMode = 'read'; saveBook(book); renderBook(); });
      modeRow.querySelector('.mode-study').addEventListener('click', () => { book.langMode = 'study'; saveBook(book); renderBook(); });
      root.appendChild(modeRow);
      root.appendChild(el(`<p class="hint">${book.langMode === 'study'
        ? 'Режим «Учусь»: перевод фрагментов сопровождается разбором оборотов, можно разбирать слова и отправлять их в словарь.'
        : 'Режим «Читаю»: минимум вмешательства — выделите фрагмент и нажмите «Объяснить» или «Перевести». Полный разбор доступен в режиме «Учусь».'}</p>`));
    } else {
      root.appendChild(el('<p class="hint">Языковой инструктор выключен. Укажите язык книги выше — откроются перевод фрагментов, разбор слов и словарь.</p>'));
    }
  }

  const tabs = el(`<div class="tabs">
    <button class="tab-btn${current.tab !== 'lang' ? ' active' : ''}" data-tab="plan">Главы и тесты</button>
    <button class="tab-btn${current.tab === 'lang' ? ' active' : ''}" data-tab="lang" ${book.lang ? '' : 'disabled title="Укажите язык книги при загрузке, чтобы открыть языковой инструктор"'}>Языковой инструктор</button>
  </div>`);
  tabs.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => {
    if (b.disabled) return;
    navigate('book', null, b.dataset.tab, book.id);
  }));
  root.appendChild(tabs);

  if (current.tab === 'lang' && book.lang) { renderLangTab(root, book); hydrateIcons(root); return; }

  const chBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="journal"></span>Главы</div></div>');
  book.chapters.forEach((ch, i) => {
    const best = ch.quiz && ch.quiz.best != null ? ` · тест: ${ch.quiz.best}%` : '';
    const row = el(`<div class="chapter-row${ch.status === 'done' ? ' done' : ''}">
      <span class="chapter-num">${ch.status === 'done' ? '✓' : i + 1}</span>
      <div class="chapter-info">
        <div class="chapter-title">${escapeHtml(ch.title)}</div>
        <div class="disc-meta" style="margin:0">${ch.sections.length ? 'разделов: ' + ch.sections.length + ' · ' : ''}${ch.status === 'done' ? 'закрыта' : 'не закрыта'}${best}</div>
      </div>
      <button class="btn small chapter-mindmap" title="Карта понятий"><span class="icon" data-icon="mindmap"></span>Карта понятий</button>
      <button class="btn small primary chapter-open">Читать</button>
    </div>`);
    row.querySelector('.chapter-open').addEventListener('click', () => navigate('book', null, 'plan', book.id, ch.id));
    row.querySelector('.chapter-mindmap').addEventListener('click', () => {
      if (typeof openMindmap === 'function') openMindmap('chapter', { bookId: book.id, chapterId: ch.id });
    });
    chBlock.appendChild(row);
  });
  root.appendChild(chBlock);

  // Итоговый тест по всей книге
  const examBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="award"></span>Итоговый тест по книге</div></div>');
  const allDone = book.chapters.every(c => c.status === 'done');
  if (!allDone) {
    const left = book.chapters.filter(c => c.status !== 'done').length;
    examBlock.appendChild(el(`<div class="exam-locked"><span class="icon" data-icon="lock"></span><div>Откроется, когда будут закрыты все главы.<br>Осталось: <strong>${left}</strong></div></div>`));
  } else {
    if (book.finalExam && book.finalExam.best != null) {
      examBlock.appendChild(el(`<p class="hint">Лучший результат: <strong>${book.finalExam.best}%</strong> (попыток: ${book.finalExam.attempts})${book.finalExam.passed ? ' — тест сдан ✓' : ` — нужно ${BOOK_PASS_RATIO}%`}</p>`));
    } else {
      examBlock.appendChild(el(`<p class="hint">Тест по всей книге целиком. Для сдачи нужно ${BOOK_PASS_RATIO}% правильных ответов.</p>`));
    }
    const area = el('<div></div>');
    const startBtn = el(`<button class="btn primary"><span class="icon" data-icon="award"></span>${book.finalExam && book.finalExam.best != null ? 'Пересдать итоговый тест' : 'Начать итоговый тест'}</button>`);
    startBtn.addEventListener('click', async () => {
      startBtn.remove();
      showLoader('Составляю итоговый тест по книге...');
      try {
        book.finalExam = book.finalExam || { questions: null, best: null, attempts: 0, passed: false };
        if (!book.finalExam.questions) {
          const texts = await bookTextStore.get('book_' + book.id);
          const perChapter = Math.max(600, Math.floor(14000 / book.chapters.length));
          const digest = book.chapters.map((c, i) =>
            `Глава «${c.title}»:\n${truncateText(textForAI(texts && texts.chapters[i] ? texts.chapters[i].text : ''), perChapter)}`
          ).join('\n\n');
          book.finalExam.questions = await genBookQuiz(book, 'итоговый тест по всей книге', digest, BOOK_EXAM_QUESTIONS);
          saveBook(book);
        }
        hideLoader();
        renderQuiz(area, book.finalExam.questions, (correct, total) => {
          const p = Math.round(correct / total * 100);
          book.finalExam.attempts++;
          book.finalExam.best = Math.max(book.finalExam.best || 0, p);
          if (p >= BOOK_PASS_RATIO) book.finalExam.passed = true;
          saveBook(book);
          checkBookDone(book);
          setTimeout(() => { if (current.type === 'book') renderBook(); }, 1500);
        });
      } catch (e) { hideLoader(); showError(area, e); }
    });
    examBlock.appendChild(startBtn);
    examBlock.appendChild(area);
  }
  root.appendChild(examBlock);

  const dangerRow = el('<div class="controls" style="margin-top:20px"></div>');
  const delBtn = el('<button class="btn danger small"><span class="icon" data-icon="trash"></span>Удалить книгу</button>');
  delBtn.addEventListener('click', () => {
    showConfirmModal('Удалить книгу?', `«${book.title}» будет удалена вместе с текстом и прогрессом безвозвратно.`, async () => {
      await deleteBookSoft(book.id);
      navigate('books');
    });
  });
  dangerRow.appendChild(delBtn);
  root.appendChild(dangerRow);
  hydrateIcons(root);
}
