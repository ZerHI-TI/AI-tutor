'use strict';

/* ---------- UI: глава (чтение, пояснения, тесты, чат) ---------- */
const readerPrefs = {
  get font() { return Math.min(24, Math.max(13, +localStorage.getItem('reader_font') || 17)); },
  set font(v) { localStorage.setItem('reader_font', String(v)); },
  get width() { return Math.min(110, Math.max(50, +localStorage.getItem('reader_width') || 72)); },
  set width(v) { localStorage.setItem('reader_width', String(v)); }
};

/* Просмотр оригинальных страниц PDF через pdf.js:
   страница рендерится на canvas, поверх — прозрачный выделяемый текстовый слой,
   чтобы работало «выделил → Объяснить». */
const pdfSearchCache = new Map();
let activeReaderPdf = null;

function closeReaderPdf() {
  if (!activeReaderPdf) return;
  const doc = activeReaderPdf;
  activeReaderPdf = null;
  doc.destroy().catch(() => {});
}

async function resolveChapterPageRange(pdf, book, ch, chText) {
  if (ch.pageStart != null) return;
  let pages = pdfSearchCache.get(book.id);
  if (!pages) {
    pages = new Array(pdf.numPages);
    for (let i = 0; i < pdf.numPages; i += 12) {
      await Promise.all(Array.from({ length: Math.min(12, pdf.numPages - i) }, async (_, k) => {
        const tc = await (await pdf.getPage(i + k + 1)).getTextContent();
        pages[i + k] = tc.items.map(it => it.str).join(' ');
      }));
    }
    pdfSearchCache.set(book.id, pages);
  }
  const clean = textForAI(chText).replace(/[#*_`>]/g, ' ').replace(/\s+/g, ' ').trim();
  const start = matchChapterStartPage([clean.slice(0, 90), clean.slice(120, 210), clean.slice(350, 440)], pages);
  if (start == null) return;
  const tailIdx = matchChapterStartPage([clean.slice(-90)], pages, start);
  const next = book.chapters[book.chapters.indexOf(ch) + 1];
  ch.pageStart = start;
  ch.pageEnd = tailIdx >= start ? tailIdx
    : next && next.pageStart != null && next.pageStart > start ? next.pageStart - 1
    : pdf.numPages - 1;
  saveBook(book);
}

async function renderPdfPages(container, book, ch, chText) {
  const buf = await bookTextStore.get('pdf_' + book.id);
  if (!buf) throw new Error('Файл PDF не найден в хранилище. Удалите книгу и загрузите её заново.');
  const data = buf.slice ? buf.slice(0) : buf; // pdf.js отсоединяет переданный буфер — передаём копию
  if (typeof pdfjsLib === 'undefined') throw new Error('Библиотека pdf.js не загружена.');
  pdfjsLib.GlobalWorkerOptions.workerSrc = '../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.js';
  closeReaderPdf();
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  activeReaderPdf = pdf;
  try {
    if (ch.pageStart == null && chText) {
      try { await resolveChapterPageRange(pdf, book, ch, chText); } catch (e) { appLog('pdf_locate_fail', e.message); }
    }
    let from = ch.pageStart != null ? ch.pageStart : 0;
    let to = ch.pageEnd != null ? ch.pageEnd : pdf.numPages - 1;
    from = Math.max(0, Math.min(from, pdf.numPages - 1));
    to = Math.max(from, Math.min(to, pdf.numPages - 1));
    if (to - from > 60) to = from + 60; // не рендерим полкниги сразу
    container.innerHTML = '';
    for (let p = from; p <= to; p++) {
      if (!container.isConnected) break;
      const page = await pdf.getPage(p + 1);
      try {
        const scale = 1.5;
        const viewport = page.getViewport({ scale });
        const wrap = el('<div class="pdf-page"></div>');
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.className = 'pdf-canvas';
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        wrap.appendChild(canvas);
        // текстовый слой: реальный, но прозрачный текст — выделение работает
        const tc = await page.getTextContent();
        const layer = el('<div class="pdf-text-layer"></div>');
        layer.style.width = viewport.width + 'px';
        layer.style.height = viewport.height + 'px';
        for (const it of tc.items) {
          const tx = it.transform;
          const [vx, vy] = viewport.convertToViewportPoint(tx[4], tx[5]);
          const fontSize = Math.hypot(tx[2], tx[3]) || 10;
          const span = document.createElement('span');
          span.textContent = it.str;
          span.style.left = vx + 'px';
          span.style.top = vy + 'px';
          span.style.fontSize = (fontSize * scale * 1.05) + 'px';
          if (Math.abs(tx[1]) > 0.001) span.style.transform = `rotate(${Math.atan2(tx[1], tx[0])}rad)`;
          layer.appendChild(span);
        }
        wrap.appendChild(layer);
        wrap.appendChild(el(`<div class="pdf-pagenum">стр. ${p + 1} / ${pdf.numPages}</div>`));
        container.appendChild(wrap);
      } finally {
        page.cleanup();
      }
    }
  } catch (e) {
    if (activeReaderPdf === pdf) closeReaderPdf();
    throw e;
  }
}

function renderChapterText(container, text) {
  const prose = el('<div class="markdown book-prose"></div>');
  prose.innerHTML = md(text);
  prose.style.fontSize = readerPrefs.font + 'px';
  prose.style.maxWidth = readerPrefs.width + 'ch';
  container.appendChild(prose);
  return prose;
}

function renderReaderControls(bar, prose) {
  const apply = () => {
    prose.style.fontSize = readerPrefs.font + 'px';
    prose.style.maxWidth = readerPrefs.width + 'ch';
  };
  const mk = (label, title, fn) => {
    const b = el(`<button class="btn small" title="${title}">${label}</button>`);
    b.addEventListener('click', () => { fn(); apply(); });
    return b;
  };
  bar.appendChild(mk('A−', 'Меньше шрифт', () => { readerPrefs.font = readerPrefs.font - 1; }));
  bar.appendChild(mk('A+', 'Больше шрифт', () => { readerPrefs.font = readerPrefs.font + 1; }));
  bar.appendChild(mk('⇥⇤', 'Уже колонка', () => { readerPrefs.width = readerPrefs.width - 6; }));
  bar.appendChild(mk('⇤⇥', 'Шире колонка', () => { readerPrefs.width = readerPrefs.width + 6; }));
}

/* Панель «выделил → действие». Без langCtx — одна кнопка «Объяснить» (старое поведение).
   С langCtx = {book, chapter} — добавляются «Перевести» и «Разобрать слово»;
   в режиме «Учусь» перевод сопровождается разбором оборотов и заметкой о контексте,
   а внизу панели есть форма добавления слова в словарь. */
function attachExplainSelection(container, getSystemPrompt, langCtx = null) {
  const study = langCtx && langCtx.book.langMode === 'study';
  const bar = el('<div class="explain-btn hidden"></div>');
  bar.innerHTML = `
    <button class="btn small primary act-explain"><span class="icon" data-icon="chat"></span>Объяснить</button>
    ${langCtx ? '<button class="btn small act-translate">Перевести</button>' : ''}
    ${langCtx && study ? '<button class="btn small act-analyze">Разобрать слово</button>' : ''}`;
  container.appendChild(bar);
  hydrateIcons(bar);
  const btnExplain = bar.querySelector('.act-explain');
  const btnTranslate = bar.querySelector('.act-translate');
  const btnAnalyze = bar.querySelector('.act-analyze');
  let panel = null;
  let lastQuote = '';
  container.addEventListener('mouseup', () => {
    setTimeout(() => {
      const sel = window.getSelection();
      const text = sel ? String(sel).trim() : '';
      if (text.length > 15 && sel.rangeCount && container.contains(sel.anchorNode)) {
        const range = sel.getRangeAt(0).getBoundingClientRect();
        const cRect = container.getBoundingClientRect();
        bar.style.top = (range.bottom - cRect.top + container.scrollTop + 6) + 'px';
        bar.style.left = Math.max(0, range.left - cRect.left) + 'px';
        lastQuote = text.slice(0, 2000);
        bar.classList.remove('hidden');
      } else {
        bar.classList.add('hidden');
      }
    }, 0);
  });

  const confidenceNote = 'Если утверждаешь нюанс значения, этимологию, регистр или частотность — начни такое предложение токеном ⟦verified⟧ (проверено по словарю), ⟦generated⟧ (типично, но не проверено) или ⟦check⟧ (спорно, требует проверки). Пиши на русском, в markdown.';

  const openPanel = (title) => {
    if (panel) panel.remove();
    panel = el(`<div class="explain-panel">
      <div class="explain-quote">${escapeHtml(truncateText(lastQuote, 300))}</div>
      <div class="explain-answer markdown">${escapeHtml(title)}...</div>
      ${langCtx ? `<div class="explain-dict-row hidden">
        <input type="text" class="dict-term" placeholder="Слово или оборот">
        <select class="dict-type">${LANG_TYPES.map(t => `<option value="${t}">${LANG_TYPE_LABELS[t]}</option>`).join('')}</select>
        <button class="btn small primary dict-add">В словарь</button>
        <span class="ok-note dict-note"></span>
      </div>` : ''}
    </div>`);
    container.appendChild(panel);
    // панель добавляется в конец (потенциально длинного) контейнера —
    // без прокрутки она окажется за пределами видимой области и клик выглядит «мёртвым»
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    if (langCtx) {
      const row = panel.querySelector('.explain-dict-row');
      row.classList.remove('hidden');
      const termInput = row.querySelector('.dict-term');
      const typeSel = row.querySelector('.dict-type');
      const note = row.querySelector('.dict-note');
      row.querySelector('.dict-add').addEventListener('click', () => {
        const term = termInput.value.trim() || lastQuote.split(/\s+/).slice(0, 3).join(' ');
        const e = addLangEntry({
          term,
          translation: study ? lastQuote : '',
          type: typeSel.value, confidence: 'check',
          quote: lastQuote,
          bookId: langCtx.book.id, bookTitle: langCtx.book.title,
          chapterId: langCtx.chapter.id, chapterTitle: langCtx.chapter.title
        });
        if (e) {
          note.textContent = `«${e.term}» в словаре ✓`;
          note.style.color = 'var(--good)';
        }
      });
    }
    return panel.querySelector('.explain-answer');
  };

  const run = async (buildPrompts, prefillTerm) => {
    const quote = lastQuote;
    bar.classList.add('hidden');
    if (!quote) return;
    const ans = openPanel('Работаю');
    try {
      const reply = await callAI(buildPrompts(quote), {
        role: langCtx ? 'language' : 'chat',
        onChunk: p => { ans.innerHTML = renderConfidenceBadges(md(p)); }
      });
      ans.innerHTML = renderConfidenceBadges(md(reply));
      if (langCtx && prefillTerm) {
        const ti = panel.querySelector('.dict-term');
        if (ti && !ti.value) ti.value = prefillTerm(quote);
      }
    } catch (e) {
      ans.textContent = 'Ошибка: ' + e.message;
    }
  };

  btnExplain.addEventListener('click', () => run((quote) => [
    { role: 'system', content: getSystemPrompt() + ' Ученик выделил фрагмент книги и просит объяснить его простыми словами: разжуй, приведи примеры, свяжи с контекстом главы. Пиши на русском, в markdown.' },
    { role: 'user', content: 'Фрагмент из книги:\n' + quote }
  ]));

  if (btnTranslate) btnTranslate.addEventListener('click', () => run((quote) => [
    {
      role: 'system',
      content: `Ты — переводчик с ${langCtx.book.lang} языка на русский. Переведи фрагмент художественной книги «${langCtx.book.title}», сохрани тон и атмосферу сцены. ` +
        (study
          ? 'Затем отдельным разделом разбери речевые обороты (почему переведено именно так, какие обороты работают, регистр, культурные отсылки) и добавь короткую заметку о контексте сцены. Не воспроизводи большие куски оригинала — только нужное для разбора. '
          : 'Перевод и только перевод — без разбора, кратко. ') +
        confidenceNote
    },
    { role: 'user', content: 'Фрагмент:\n' + quote }
  ], q => q.split(/\s+/).slice(0, 5).join(' ')));

  if (btnAnalyze) btnAnalyze.addEventListener('click', () => run((quote) => [
    {
      role: 'system',
      content: `Ты — преподаватель ${langCtx.book.lang} языка. Ученик выделил слово или оборот — дай подробный разбор по шаблону: 1) значения; 2) коллокации и устойчивые сочетания; 3) регистр (разговорное/нейтральное/книжное); 4) частотность; 5) типичные ошибки русскоязычных с этим словом; 6) 2-3 примера употребления. ${confidenceNote}`
    },
    { role: 'user', content: 'Разбери: ' + quote }
  ], q => q.length <= 60 ? q : q.split(/\s+/)[0]));
}

function renderQuizHolder(ws, book, holder, scopeTitle, getText, onResult) {
  // тест не генерируем автоматически — только по нажатию кнопки (после прочтения)
  ws.innerHTML = '';
  const body = el('<div class="quiz-body"></div>');
  const startBtn = el(`<button class="btn small primary">${holder.questions && holder.questions.length ? 'Пройти тест' : 'Сгенерировать тест'}</button>`);
  ws.appendChild(startBtn);
  ws.appendChild(body);

  const startQuiz = () => {
    renderQuiz(body, holder.questions, (correct, total) => {
      const p = Math.round(correct / total * 100);
      holder.attempts = (holder.attempts || 0) + 1;
      holder.best = Math.max(holder.best || 0, p);
      saveBook(book);
      if (onResult) onResult(p);
    });
    const regenBtn = el('<button class="btn small" style="margin-top:10px">Новые вопросы</button>');
    regenBtn.addEventListener('click', () => {
      showConfirmModal('Новые вопросы?', 'Текущий тест будет заменён новой генерацией (лучший результат сохранится).', async () => {
        holder.questions = null;
        saveBook(book);
        body.innerHTML = '';
        startBtn.textContent = 'Сгенерировать тест';
        ws.prepend(startBtn);
        regenBtn.remove();
      });
    });
    body.appendChild(regenBtn);
  };

  startBtn.addEventListener('click', async () => {
    startBtn.remove();
    if (holder.questions && holder.questions.length) { startQuiz(); return; }
    showLoader('Генерирую тест...');
    try {
      holder.questions = await genBookQuiz(book, scopeTitle, await getText(), BOOK_QUIZ_QUESTIONS);
      saveBook(book);
      hideLoader();
      startQuiz();
    } catch (e) { hideLoader(); showError(body, e); ws.prepend(startBtn); }
  });
}

async function renderChapter(root, book) {
  const ch = book.chapters.find(c => c.id === current.chapterId);
  if (!ch) { navigate('book', null, 'plan', book.id); return; }
  let texts = null;
  try { texts = await bookTextStore.get('book_' + book.id); } catch (e) { appLog('idb_error', e.message); }
  const idx = book.chapters.indexOf(ch);
  const chText = texts && texts.chapters[idx] ? texts.chapters[idx].text : '';
  const getSys = () => `Ты — дружелюбный AI-тьютор, помогающий разобрать книгу «${book.title}». Сейчас ученик читает главу «${ch.title}». Отвечай по содержанию книги, понятно и по делу, на русском. Контекст главы:\n${truncateText(textForAI(chText), 3000)}`;

  const headRow = el('<div class="chapter-head"></div>');
  const back = el('<button class="btn small"><span class="icon" data-icon="chevron" style="transform:rotate(180deg)"></span>К книге</button>');
  back.addEventListener('click', () => navigate('book', null, 'plan', book.id));
  headRow.appendChild(back);
  const mindmapBtn = el('<button class="btn small chapter-mindmap"><span class="icon" data-icon="mindmap"></span>Карта понятий</button>');
  mindmapBtn.addEventListener('click', () => {
    if (typeof openMindmap === 'function') openMindmap('chapter', { bookId: book.id, chapterId: ch.id });
  });
  headRow.appendChild(mindmapBtn);
  root.appendChild(headRow);

  root.appendChild(el(`<h1>${escapeHtml(ch.title)}</h1>`));
  root.appendChild(el(`<p class="hint">${escapeHtml(book.title)} · чтобы закрыть главу, пройдите тест на ${BOOK_PASS_RATIO}%+. Выделите непонятный фрагмент текста и нажмите «Объяснить»${book.lang ? ' или «Перевести»' + (book.langMode === 'study' ? ', а одно слово можно «Разобрать» и отправить в словарь' : '') : ''} — или спросите в чате внизу.</p>`));

  // Разделы главы
  if (ch.sections.length) {
    const secBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="layers"></span>Разделы главы</div></div>');
    ch.sections.forEach((s, si) => {
      const best = s.quiz && s.quiz.best != null ? ` · лучший результат: ${s.quiz.best}%` : '';
      const row = el(`<div class="chapter-row">
        <div class="chapter-info">
          <div class="chapter-title">${escapeHtml(s.title)}</div>
          <div class="disc-meta" style="margin:0">${best || 'тест ещё не пройден'}</div>
        </div>
        <button class="btn small section-quiz-btn">Тест по разделу</button>
      </div>`);
      const ws = el('<div class="quiz-workspace hidden"></div>');
      const quizBtn = row.querySelector('.section-quiz-btn');
      quizBtn.addEventListener('click', () => {
        // повторный клик сворачивает блок теста
        if (!ws.classList.contains('hidden')) {
          ws.classList.add('hidden');
          quizBtn.textContent = 'Тест по разделу';
          return;
        }
        quizBtn.textContent = 'Свернуть тест';
        ws.classList.remove('hidden');
        if (!ws.dataset.built) {
          ws.dataset.built = '1';
          s.quiz = s.quiz || { questions: null, best: null, attempts: 0 };
          renderQuizHolder(ws, book, s.quiz, `раздел «${s.title}» главы «${ch.title}»`, async () => {
            const fresh = await bookTextStore.get('book_' + book.id);
            return fresh && fresh.chapters[idx] && fresh.chapters[idx].sections[si] ? fresh.chapters[idx].sections[si].text : chText;
          }, () => {
            setTimeout(() => { if (current.type === 'book') renderBook(); }, 1500);
          });
        }
      });
      secBlock.appendChild(row);
      secBlock.appendChild(ws);
    });
    root.appendChild(secBlock);
  }

  // Текст главы (или оригинальные страницы PDF)
  const readBlock = el('<div class="dash-block chapter-text-block"><div class="dash-block-title"><span class="icon" data-icon="book"></span>Текст главы</div></div>');
  const readArea = el('<div class="chapter-text"></div>');
  let prose = null;
  let pdfArea = null;
  if (book.hasPdf) {
    // переключатель: извлечённый текст / оригинал страниц
    const toggle = el(`<div class="controls" style="margin-bottom:10px">
      <button class="btn small mode-text primary">Текст</button>
      <button class="btn small mode-pdf">Оригинал страниц</button>
    </div>`);
    readBlock.appendChild(toggle);
    const bText = toggle.querySelector('.mode-text');
    const bPdf = toggle.querySelector('.mode-pdf');
    pdfArea = el('<div class="pdf-pages hidden"></div>');
    let pdfLoaded = false;
    const showText = () => {
      bText.classList.add('primary'); bPdf.classList.remove('primary');
      readArea.classList.remove('hidden');
      if (prose) prose.classList.remove('hidden');
      pdfArea.classList.add('hidden');
      closeReaderPdf();
      pdfArea.innerHTML = '';
      pdfLoaded = false;
    };
    const showPdf = async () => {
      bPdf.classList.add('primary'); bText.classList.remove('primary');
      readArea.classList.add('hidden');
      if (prose) prose.classList.add('hidden');
      pdfArea.classList.remove('hidden');
      if (pdfLoaded) return;
      pdfArea.appendChild(el('<p class="hint">Загружаю страницы...</p>'));
      try {
        await renderPdfPages(pdfArea, book, ch, chText);
        pdfLoaded = true;
      } catch (e) {
        pdfArea.innerHTML = '';
        showError(pdfArea, e);
      }
    };
    bText.addEventListener('click', showText);
    bPdf.addEventListener('click', showPdf);
  }
  if (chText) prose = renderChapterText(readArea, chText);
  else readArea.appendChild(el('<p class="hint">Текст главы не найден (возможно, книга была импортирована без текста).</p>'));
  readBlock.appendChild(readArea);
  if (pdfArea) readBlock.appendChild(pdfArea);
  if (prose) {
    const bar = el('<div class="reader-controls"></div>');
    renderReaderControls(bar, prose);
    readBlock.appendChild(bar);
  }
  if (pdfArea) {
    // «Объяснить» должно работать и в оригинале страниц
    attachExplainSelection(pdfArea, getSys, book.lang ? { book, chapter: ch } : null);
  }
  attachExplainSelection(readArea, getSys, book.lang ? { book, chapter: ch } : null);
  root.appendChild(readBlock);

  // Тест по главе
  const quizBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="check"></span>Тест по главе</div></div>');
  if (ch.quiz && ch.quiz.best != null) {
    quizBlock.appendChild(el(`<p class="hint">Лучший результат: <strong>${ch.quiz.best}%</strong> (попыток: ${ch.quiz.attempts || 0})${ch.status === 'done' ? ' — глава закрыта ✓' : ` — для закрытия нужно ${BOOK_PASS_RATIO}%`}</p>`));
  }
  const quizWs = el('<div class="quiz-workspace"></div>');
  ch.quiz = ch.quiz || { questions: null, best: null, attempts: 0 };
  renderQuizHolder(quizWs, book, ch.quiz, `глава «${ch.title}»`, async () => chText, (p) => {
    if (p >= BOOK_PASS_RATIO && ch.status !== 'done') {
      ch.status = 'done';
      saveBook(book);
      checkBookDone(book);
      if (typeof recordDailyCount === 'function') recordDailyCount('chapter');
      if (typeof questEvent === 'function') questEvent('chapter_done');
      if (typeof achEvent === 'function') achEvent('chapter_done');
    }
    setTimeout(() => { if (current.type === 'book') renderBook(); }, 1500);
  });
  quizBlock.appendChild(quizWs);
  root.appendChild(quizBlock);

  // Чат по книге
  const chatBlock = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="chat"></span>Спросить о книге</div></div>');
  const mem = chatMemoryChat(book, 'chat', { save: () => saveBook(book) });
  if (mem.messages.length > CHAT_KEEP_RECENT) {
    const bookTools = el('<div class="chat-toolbar"></div>');
    bookTools.appendChild(chatMemoryToolbarButton(mem, () => renderBook()));
    chatBlock.appendChild(bookTools);
  }
  const box = el('<div class="chat-messages"></div>');
  const addMsg = (text, who) => {
    const m = el(`<div class="msg ${who}${who === 'ai' ? ' markdown' : ''}"></div>`);
    if (who === 'ai') m.innerHTML = md(text);
    else m.textContent = text;
    box.appendChild(m);
    box.scrollTop = box.scrollHeight;
    return m;
  };
  const bookSummaryEl = chatSummaryBanner(mem);
  if (bookSummaryEl) box.appendChild(bookSummaryEl);
  for (const m of chatMemoryVisibleMessages(mem)) addMsg(m.content, m.role === 'user' ? 'user' : 'ai');
  if (!mem.messages.length) addMsg(`Привет! Спрашивайте что угодно по книге «${book.title}» — поясню, разжую, приведу примеры.`, 'ai');
  const row = el(`<div class="chat-input-row">
    <input type="text" placeholder="Вопрос по главе «${escapeHtml(truncateText(ch.title, 40))}»..." data-chat-input>
    <button class="btn primary chat-send-btn" data-chat-send><span class="icon" data-icon="send"></span>Отправить</button>
  </div>`);
  chatBlock.appendChild(box);
  const bookBudgetBanner = chatBudgetBanner();
  if (bookBudgetBanner) chatBlock.appendChild(bookBudgetBanner);
  chatBlock.appendChild(row);
  root.appendChild(chatBlock);

  const input = row.querySelector('input');
  async function send() {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    addMsg(text, 'user');
    book.chat.push({ role: 'user', content: text });
    saveBook(book);
    bumpCounter('messages');
    const thinking = addMsg('Думаю...', 'ai');
    try {
      const { promptMessages } = await chatMemoryPrepare(mem);
      const reply = await callAI([
        { role: 'system', content: getSys() },
        ...promptMessages
      ], { role: 'chat', onChunk: partial => {
        thinking.innerHTML = md(partial);
        box.scrollTop = box.scrollHeight;
      } });
      thinking.innerHTML = md(reply);
      book.chat.push({ role: 'assistant', content: reply });
      chatMemoryTrim(mem, 60);
      saveBook(book);
      chatMemoryWarm(mem);
    } catch (e) {
      thinking.textContent = 'Ошибка: ' + e.message;
    }
    box.scrollTop = box.scrollHeight;
  }
  row.querySelector('.chat-send-btn').addEventListener('click', send);
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) send(); });
}
