'use strict';

/* ---------- Парсинг файлов ---------- */
function decodeTextFile(buf) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch { return new TextDecoder('windows-1251').decode(buf); }
}

// Заголовок главы: ключевое слово + ОБЯЗАТЕЛЬНЫЙ номер (цифра или римское число) + короткий хвост-название.
// Без номера ("Chapter Notes", "Part of the problem...") строка не считается заголовком.
const CHAPTER_HEAD_RE = /^(глава|chapter|часть|part|книга|book|act|акт)\s+(\d{1,4}|[ivxlcdm]{1,7})\b[.:)—\- ]{0,3}.{0,60}$/i;
const NUM_HEAD_RE = /^\d{1,3}[.)]\s+[A-ZА-ЯЁ«"'][^.?!,;(){}=]{2,60}$/;
const SECTION_HEAD_RE = /^((раздел|section|§)\s*[\d.]+|\d{1,3}\.\d{1,3}\.?)\s*.{0,80}$/i;

function splitIntoSections(title, text) {
  const lines = String(text).split('\n');
  const marks = [];
  lines.forEach((line, i) => {
    const t = line.trim();
    if (t && t.length <= 90 && SECTION_HEAD_RE.test(t)) marks.push({ i, title: t });
  });
  if (marks.length >= 2) {
    const sections = [];
    for (let k = 0; k < marks.length; k++) {
      const end = k + 1 < marks.length ? marks[k + 1].i : lines.length;
      sections.push({ title: marks[k].title, text: lines.slice(marks[k].i, end).join('\n').trim() });
    }
    return sections.filter(s => s.text);
  }
  // разделов нет — большую главу режем на равные куски по абзацам
  if (text.length > 20000) {
    const paras = text.split(/\n{2,}/);
    const target = Math.ceil(text.length / Math.ceil(text.length / 12000));
    const sections = [];
    let cur = '', n = 1;
    for (const p of paras) {
      cur += (cur ? '\n\n' : '') + p;
      if (cur.length >= target) { sections.push({ title: `Раздел ${n++}`, text: cur }); cur = ''; }
    }
    if (cur) sections.push({ title: `Раздел ${n}`, text: cur });
    return sections;
  }
  return [];
}

function detectStructure(text) {
  const clean = String(text).replace(/\r\n?/g, '\n');
  const lines = clean.split('\n');
  let marks = [];
  lines.forEach((line, i) => {
    const t = line.trim();
    // заголовок не заканчивается знаками конца предложения («Chapter 9.» с точкой после номера — можно)
    const probe = t.replace(/(\d)\.$/, '$1');
    if (t && t.length <= 80 && !/[,;?!.…]$/.test(probe) && CHAPTER_HEAD_RE.test(t)) marks.push({ i, title: t });
  });
  if (marks.length < 2) {
    // фолбэк: нумерованные заголовки вида «1. Название».
    // Шаги алгоритмов («1. if z = 0...») идут подряд — отсекаем кластеры: между главами ≥ 3000 знаков.
    marks = [];
    let off = 0, lastOff = -Infinity;
    lines.forEach((line, i) => {
      const t = line.trim();
      if (t && t.length <= 70 && NUM_HEAD_RE.test(t) && off - lastOff >= 3000) {
        marks.push({ i, title: t });
        lastOff = off;
      }
      off += line.length + 1;
    });
    // заголовки глав нумеруются подряд с 1 — одиночные «3.» из шагов алгоритмов отбрасываем
    const seq = [];
    let expect = 1;
    for (const m of marks) {
      const n = parseInt(m.title, 10);
      if (n === expect || (seq.length === 0 && n <= 2)) { seq.push(m); expect = n + 1; }
    }
    marks = seq;
  }
  const chapters = [];
  if (marks.length >= 2) {
    if (marks[0].i > 0) {
      const pre = lines.slice(0, marks[0].i).join('\n').trim();
      if (pre.length > 500) chapters.push({ title: 'Начало книги', text: pre });
    }
    for (let k = 0; k < marks.length; k++) {
      const end = k + 1 < marks.length ? marks[k + 1].i : lines.length;
      const t = lines.slice(marks[k].i, end).join('\n').trim();
      if (t) chapters.push({ title: marks[k].title, text: t });
    }
  } else {
    // глав не нашли — режем по размеру на границах абзацев
    const paras = clean.split(/\n{2,}/);
    const CHUNK = 30000;
    let cur = '', n = 1;
    for (const p of paras) {
      cur += (cur ? '\n\n' : '') + p;
      if (cur.length >= CHUNK) { chapters.push({ title: `Часть ${n++}`, text: cur }); cur = ''; }
    }
    if (cur.trim()) chapters.push({ title: `Часть ${n}`, text: cur });
  }
  return chapters.map(c => ({ ...c, sections: splitIntoSections(c.title, c.text) }));
}

function htmlToText(html) {
  const withBreaks = String(html)
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote|section|article|td)>/gi, '\n\n')
    .replace(/<br[^>]*>/gi, '\n');
  const doc = new DOMParser().parseFromString(withBreaks, 'text/html');
  return (doc.body ? doc.body.textContent : '').replace(/\n{3,}/g, '\n\n').trim();
}

/* ---------- Подготовка текста к чтению ---------- */
// Строка похожа на код: REPL-приглашения, комментарии, кодовые символы без прозаических слов
function looksLikeCode(t) {
  if (/^(>>>|\.\.\.($|\s)|#|\/\/|\/\*|\* )/.test(t) || /;\s*$/.test(t)) return true;
  const words = t.split(/\s+/).filter(w => /[\p{L}]{3,}/u.test(w)).length;
  return /[{}=<>()[\]\\]|->|::|==/.test(t) && words < 3;
}

/* Заголовки, свёрстанные с межбуквенным интервалом («I N T R O D U C T I O N»),
   склеиваем обратно. Только ЗАГЛАВНЫЕ/цифры, 4+ символа — «я и ты» не задевает. */
function collapseSpacedLetters(s) {
  return s.replace(/(?:\b[\p{Lu}\d]\s+){3,}[\p{Lu}\d]\b/gu, m => m.replace(/\s+/g, ''));
}

/* Пересборка «сырого» текста (из PDF/epub) в читаемый:
   строки склеиваются в абзацы, дефисные переносы убираются,
   кодовые фрагменты оборачиваются в ```-блоки. */
function reflowText(raw, title) {
  const lines = String(raw).replace(/\r/g, '').split('\n');
  const out = [];
  let par = '', code = [];
  const flushPar = () => { if (par.trim()) out.push(par.trim()); par = ''; };
  const flushCode = () => {
    if (code.length) { out.push('```\n' + code.join('\n').replace(/\s+$/, '') + '\n```'); code = []; }
  };
  const titleNorm = (title || '').trim();
  const isSectionHead = t => t.length <= 90 && /^\d+(\.\d+)+\.?\s+\S/.test(t) && !/[.,;:!?]$/.test(t.replace(/\d\.$/, '$1'));
  for (let line of lines) {
    line = collapseSpacedLetters(line);
    const t = line.trim();
    if (titleNorm && t === titleNorm) continue; // заголовок главы внутри текста не нужен
    if (!t) { flushPar(); flushCode(); continue; }
    // маркер картинки — отдельным абзацем, как есть
    if (/^!\[/.test(t)) { flushPar(); flushCode(); out.push(t); continue; }
    // нумерованный подзаголовок («8.17.3. Фильтрация...») — отдельным заголовком
    if (isSectionHead(t)) { flushPar(); flushCode(); out.push('#### ' + t); continue; }
    // маркированный пункт («♦», «•»...) — отдельной строкой списка
    if (/^[♦◆⬥⯈•●▪◦◊▸►]\s*/.test(t)) { flushPar(); flushCode(); out.push('- ' + t.replace(/^[♦◆⬥⯈•●▪◦◊▸►]\s*/, '')); continue; }
    // продолжение пункта списка: предыдущий блок — «- ...», строка без отступа-абзаца
    if (!code.length && out.length && out[out.length - 1].startsWith('- ') && !par && !/^\s{2,}/.test(line) && !looksLikeCode(t)) {
      out[out.length - 1] += ' ' + t;
      continue;
    }
    if (looksLikeCode(t)) {
      flushPar();
      code.push(line.replace(/\s+$/, ''));
      continue;
    }
    if (code.length) flushCode();
    if (!par) { par = t; continue; }
    // строка с отступом после непустого абзаца — начало нового абзаца
    if (/^\s{2,}/.test(line)) { flushPar(); par = t; continue; }
    // дефисный перенос: «пере-» + «менной» → «переменной»
    if (par.endsWith('-') && /^[\p{Ll}]/u.test(t)) { par = par.slice(0, -1) + t; continue; }
    par += ' ' + t;
  }
  flushCode(); flushPar();
  return out.join('\n\n');
}

/* Убирает колонтитулы и номера страниц. Колонтитул: строка в КРАЮ страницы
   (первая/последняя непустая), повторяющаяся на многих страницах.
   Строки, похожие на код, не трогаем — «import sys» может часто повторяться. */
function stripRunningLines(pages) {
  // нормализация: цифры выкидываются — «180 Часть I» и «Часть I 181» становятся одной строкой
  const norm = t => t.replace(/\d+/g, '').replace(/[\s—\-–]+/g, ' ').trim();
  const isPageNum = t => /^\d{1,4}$/.test(t) || /^[ivxlcdm]{1,6}$/i.test(t) || /^[—\-–\s]*\d{1,4}[—\-–\s]*$/.test(t);
  const isCodeStart = t => /^(import|from|def|class|return|print|if|else|elif|for|while|const|let|var|function|#include|using|public|private|static|void|int|>>>)/.test(t);
  const edgeFreq = new Map();
  for (const pg of pages) {
    const lines = pg.split('\n').map(l => l.trim()).filter(Boolean);
    const edges = new Set([lines[0], lines[lines.length - 1]]);
    for (const l of edges) {
      if (!l || l.length > 80) continue;
      const n = norm(l);
      edgeFreq.set(n, (edgeFreq.get(n) || 0) + 1);
    }
  }
  const threshold = Math.max(3, Math.ceil(pages.length * 0.03));
  const running = new Set();
  for (const [t, c] of edgeFreq) {
    if (c >= threshold && /[\p{L}]{2}/u.test(t) && !isCodeStart(t)) running.add(t);
  }
  return pages.map(pg => {
    const lines = pg.split('\n');
    const nonEmpty = lines.map((l, i) => ({ l, i })).filter(x => x.l.trim());
    const edgeIdx = new Set(nonEmpty.length ? [nonEmpty[0].i, nonEmpty[nonEmpty.length - 1].i] : []);
    return lines.filter((l, i) => {
      const t = l.trim();
      if (!t) return true;
      if (isPageNum(t)) return false;
      if (edgeIdx.has(i) && running.has(norm(t))) return false;
      return true;
    }).join('\n');
  });
}

async function parseEpub(arrayBuffer) {
  if (typeof JSZip === 'undefined') throw new Error('Библиотека JSZip не загружена.');
  const zip = await JSZip.loadAsync(arrayBuffer);
  const containerFile = zip.file('META-INF/container.xml');
  if (!containerFile) throw new Error('Некорректный epub: нет container.xml');
  const container = new DOMParser().parseFromString(await containerFile.async('text'), 'application/xml');
  const opfPath = container.querySelector('rootfile') && container.querySelector('rootfile').getAttribute('full-path');
  const opfEntry = opfPath && zip.file(opfPath);
  if (!opfEntry) throw new Error('Некорректный epub: не найден OPF-файл');
  const opf = new DOMParser().parseFromString(await opfEntry.async('text'), 'application/xml');
  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  const bookTitle = (opf.querySelector('metadata > title, metadata > dc\\:title') || {}).textContent || '';

  const manifest = {};
  opf.querySelectorAll('manifest > item').forEach(it => {
    manifest[it.getAttribute('id')] = it.getAttribute('href');
  });
  const chapters = [];
  for (const ref of opf.querySelectorAll('spine > itemref')) {
    const href = manifest[ref.getAttribute('idref')];
    if (!href) continue;
    const entry = zip.file(decodeURIComponent(opfDir + href)) || zip.file(opfDir + href);
    if (!entry) continue;
    const html = await entry.async('text');
    const text = htmlToText(html);
    if (text.length < 200) continue; // обложки, титульники и т.п.
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const h = doc.querySelector('h1, h2, h3');
    const title = (h && h.textContent.trim()) || `Глава ${chapters.length + 1}`;
    chapters.push({ title: title.slice(0, 120), text, sections: splitIntoSections(title, text) });
  }
  if (!chapters.length) throw new Error('В epub не найдено читаемых глав.');
  return { title: bookTitle.trim(), format: 'epub', chapters };
}

/* Картинки со страницы PDF: рисуем во canvas и вставляем dataURL-маркерами.
   Мелкие изображения (иконки, линии, буллеты) пропускаем. */
async function extractPageImages(page, maxImagesPerPage = 6) {
  const out = [];
  if (typeof document === 'undefined') return out;
  try {
    const ops = await page.getOperatorList();
    const seen = new Set();
    for (let i = 0; i < ops.fnArray.length && out.length < maxImagesPerPage; i++) {
      if (ops.fnArray[i] !== pdfjsLib.OPS.paintImageXObject) continue;
      const name = ops.argsArray[i][0];
      if (typeof name !== 'string' || seen.has(name)) continue;
      seen.add(name);
      const img = await new Promise(res => {
        let done = false;
        const finish = v => { if (!done) { done = true; res(v); } };
        try { page.objs.get(name, finish); } catch { finish(null); }
        setTimeout(() => finish(null), 700);
      });
      if (!img || !img.width || !img.height) continue;
      if (img.width < 80 || img.height < 60) continue;
      const scale = Math.min(1, 800 / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      try {
        if (img.bitmap) {
          ctx.drawImage(img.bitmap, 0, 0, canvas.width, canvas.height);
          if (img.bitmap.close) img.bitmap.close();
        } else if (img.data && img.data.length === img.width * img.height * 4) {
          const tmp = document.createElement('canvas');
          tmp.width = img.width; tmp.height = img.height;
          tmp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
          ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
        } else continue;
        out.push(canvas.toDataURL('image/jpeg', 0.75));
      } catch { /* не удалось отрисовать — пропускаем */ }
    }
  } catch { /* страница без картинок или ошибка парсинга */ }
  return out;
}

/* Диапазон страниц PDF для фрагмента: ищем первую и последнюю строки текста по страницам */
function findPageRange(text, pages) {
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const lines = String(text || '').split('\n').map(norm).filter(l => l.length >= 12);
  const first = (lines[0] || '').slice(0, 60);
  const last = (lines[lines.length - 1] || '').slice(-60);
  let start = null, end = null;
  if (first) {
    for (let i = 0; i < pages.length; i++) {
      if (norm(pages[i]).includes(first)) { start = i; break; }
    }
  }
  if (last && last !== first) {
    for (let i = pages.length - 1; i >= 0; i--) {
      if (norm(pages[i]).includes(last)) { end = i; break; }
    }
  }
  if (start == null && end == null) return {};
  if (start == null) start = end;
  if (end == null) end = start;
  return end >= start ? { pageStart: start, pageEnd: end } : {};
}

/* Поиск страницы по фрагментам текста главы: сравниваем только буквы и цифры,
   чтобы переносы строк, дефисы и markdown-разметка не мешали совпадению. */
function matchChapterStartPage(probes, pageTexts, fromIndex = 0) {
  const squash = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const keys = probes.map(squash).filter(k => k.length >= 20);
  if (!keys.length) return null;
  const normPages = pageTexts.map(squash);
  for (const key of keys) {
    const probe = key.slice(0, 50);
    for (let i = Math.max(0, fromIndex); i < normPages.length; i++) {
      if (normPages[i].includes(probe)) return i;
    }
  }
  return null;
}

/* Пул параллельных задач: fn(i) для i в [0, n), не больше `size` одновременно.
   Проверяет флаг отмены разбора книги — прерывает всё дерево задач. */
let parseCancelled = false;
function cancelBookParse() { parseCancelled = true; }

async function pool(n, size, fn) {
  let next = 0;
  const workers = Array.from({ length: Math.min(size, n) }, async () => {
    while (next < n) {
      if (parseCancelled) throw new Error('__cancelled__');
      const i = next++;
      await fn(i);
    }
  });
  await Promise.all(workers);
}

async function parsePdf(arrayBuffer, onProgress) {
  if (typeof pdfjsLib === 'undefined') throw new Error('Библиотека pdf.js не загружена.');
  pdfjsLib.GlobalWorkerOptions.workerSrc = '../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.js';
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  try {
    const numPages = pdf.numPages;
    const pages = new Array(numPages);
    let done = 0;
    // страницы обрабатываем параллельно пачками — в 4-8 раз быстрее, чем по одной
    await pool(numPages, 6, async (p) => {
      const page = await pdf.getPage(p + 1);
      try {
        const tc = await page.getTextContent();
        let text = '', lastY = null, line = '';
        for (const it of tc.items) {
          if (lastY !== null && Math.abs(it.transform[5] - lastY) > 2) { text += line + '\n'; line = ''; }
          line += it.str;
          lastY = it.transform[5];
        }
        text += line;
        const imgs = await extractPageImages(page);
        pages[p] = text + (imgs.length ? '\n' + imgs.map(d => `![рисунок](${d})`).join('\n') : '');
        done++;
        if (onProgress && done % 5 === 0) onProgress(done, numPages);
      } finally {
        page.cleanup();
      }
    });
    if (onProgress) onProgress(numPages, numPages);
    const cleaned = stripRunningLines(pages);
    const segments = await pdfOutlineSegments(pdf, cleaned);
    return { pages: cleaned, segments };
  } finally {
    // уничтожаем worker pdf.js: иначе он навсегда удерживает весь PDF и кэш декодированных страниц
    await pdf.destroy().catch(() => {});
  }
}

/* Сегменты книги из вложенного оглавления PDF.
   Слишком крупные пункты верхнего уровня («ЧАСТЬ I» на 600К) разворачиваются в детей,
   дети обычных глав становятся разделами. */
async function pdfOutlineSegments(pdf, pages) {
  let outline = null;
  try { outline = await pdf.getOutline(); } catch { return null; }
  if (!outline || !outline.length) return null;

  const pageOf = async (it) => {
    try {
      let d = it.dest;
      if (typeof d === 'string') d = await pdf.getDestination(d);
      if (Array.isArray(d) && d[0]) return await pdf.getPageIndex(d[0]);
    } catch { /* нет страницы */ }
    return null;
  };
  // пункты одного уровня → куски текста от страницы пункта до страницы следующего
  const build = async (items, endPage) => {
    const withPages = [];
    for (const it of items) {
      const p = await pageOf(it);
      if (p != null && (it.title || '').trim()) withPages.push({ it, page: p });
    }
    const out = [];
    for (let k = 0; k < withPages.length; k++) {
      const { it, page } = withPages[k];
      const end = k + 1 < withPages.length ? Math.max(withPages[k + 1].page, page + 1) : endPage;
      const text = pages.slice(page, end).join('\n\n').trim();
      if (text.length < 200) continue;
      out.push({ title: it.title.trim().slice(0, 120), text, kids: it.items || [], endPage: end, pageStart: page, pageEnd: end });
    }
    return out;
  };

  const top = await build(outline, pages.length);
  if (top.length < 2) return null;
  const segments = [];
  for (const s of top) {
    const kidSegs = s.kids.length ? await build(s.kids, s.endPage) : [];
    if (s.text.length > 300000 && kidSegs.length >= 2) {
      // это «часть» книги, а не глава — разворачиваем в детей
      for (const k of kidSegs) segments.push({ title: k.title, text: k.text, pageStart: k.pageStart, pageEnd: k.pageEnd, children: [] });
      continue;
    }
    segments.push({
      title: s.title,
      text: s.text,
      pageStart: s.pageStart,
      pageEnd: s.pageEnd,
      children: kidSegs.length >= 2 ? kidSegs.map(k => ({ title: k.title, text: k.text })) : []
    });
  }
  return segments.length >= 2 ? segments : null;
}

/* ---------- Сборка оглавления: сегменты → главы ---------- */
// Служебные разделы (фронт-материя): склеиваются в «Дополнительные материалы»
const AUX_TITLE_RE = /^(благодарност|об авторе|от издательства|от автора|предисловие|вступительное слово|приложени|литература|библиография|предметный указатель|указатель|содержание|оглавление|для кого|как построена|как пользоваться|условные обозначения|обозначения, используемые|исходный код|несколько слов|preface|foreword|acknowledg|about the (author|book)|bibliography|index|contents|table of contents)/i;

function segmentToChapter(seg) {
  return {
    title: seg.title,
    text: seg.text,
    pageStart: seg.pageStart,
    pageEnd: seg.pageEnd,
    sections: seg.children && seg.children.length >= 2
      ? seg.children.map(c => ({ title: c.title, text: c.text }))
      : splitIntoSections(seg.title, seg.text)
  };
}

// Эвристический фолбэк: сегменты = главы, мелкая фронт-материя склеивается
function mergeAuxChapters(chapters) {
  const aux = [], main = [];
  for (const c of chapters) {
    if (AUX_TITLE_RE.test(c.title.trim()) || c.text.length < 3000) aux.push(c);
    else main.push(c);
  }
  if (!aux.length) return chapters;
  if (!main.length) return [aux.length > 1
    ? { title: 'Дополнительные материалы', text: aux.map(c => c.title + '\n\n' + c.text).join('\n\n\n'), sections: aux.map(c => ({ title: c.title, text: c.text })) }
    : aux[0]];
  return [...main, {
    title: 'Дополнительные материалы',
    text: aux.map(c => c.title + '\n\n' + c.text).join('\n\n\n'),
    sections: aux.map(c => ({ title: c.title, text: c.text }))
  }];
}

// Превращает группы {title, first, last} от модели в главы из сегментов
function buildChaptersFromGroups(segments, data) {
  const groups = Array.isArray(data && data.chapters) ? data.chapters : [];
  const n = segments.length;
  const used = new Set();
  const chapters = [];
  for (const g of groups) {
    const first = Math.trunc(+(g && g.first)), last = Math.trunc(+(g && g.last));
    if (!Number.isInteger(first) || !Number.isInteger(last) || first < 0 || last >= n || first > last) continue;
    let ok = true;
    for (let i = first; i <= last; i++) if (used.has(i)) { ok = false; break; }
    if (!ok) continue;
    for (let i = first; i <= last; i++) used.add(i);
    const segs = segments.slice(first, last + 1);
    const text = segs.map(s => s.text).join('\n\n');
    const sections = segs.length > 1
      ? segs.map(s => ({ title: s.title, text: s.text }))
      : segmentToChapter(segs[0]).sections;
    chapters.push({
      title: asStr(g.title) || segs[0].title, text, sections,
      pageStart: segs[0].pageStart, pageEnd: segs[segs.length - 1].pageEnd
    });
  }
  // модель потеряла много фрагментов — не доверяем разбивке
  if (chapters.length < 2 || used.size < Math.ceil(n * 0.7)) return null;
  // немного потерянных — добавляем в конец, чтобы текст не пропал
  for (let i = 0; i < n; i++) {
    if (!used.has(i)) chapters.push(segmentToChapter(segments[i]));
  }
  return chapters;
}

// ИИ структурирует книгу: группирует сегменты в главы, выделяет доп. материалы
async function aiStructureBook(bookTitle, segments) {
  const listing = segments.map((s, i) => `${i}. «${s.title}» — ${Math.round(s.text.length / 1000)} тыс. знаков`).join('\n');
  const data = await genJSON(
    'Ты — библиотекарь, составляешь оглавление книги. Отвечай ТОЛЬКО валидным JSON: {"chapters":[{"title":"Название главы","first":0,"last":0}]}, где first и last — индексы фрагментов (включительно), из которых состоит глава. Пиши на русском.',
    `Фрагменты книги «${bookTitle}» по порядку:\n${listing}\n\nСгруппируй фрагменты в главы для изучения:\n- содержательные главы — отдельно: один фрагмент = одна глава (или склей несколько подряд, если это куски одной главы);\n- все служебные фрагменты (благодарности, об авторе, от издательства, предисловия, приложения, литература, указатели, содержание) объедини в ОДНУ главу с названием «Дополнительные материалы» и поставь её последней;\n- каждый индекс фрагмента должен войти ровно в одну главу, порядок глав — по порядку фрагментов;\n- названия глав делай краткими и понятными.`,
    'quiz'
  );
  return buildChaptersFromGroups(segments, data);
}

async function parseBookFile(file, onProgress) {
  parseCancelled = false; // новый разбор — сброс отмены
  const ext = ((file.name.match(/\.(\w+)$/) || [])[1] || '').toLowerCase();
  const buf = await file.arrayBuffer();
  const baseName = cleanBookTitle(file.name);

  let title = baseName, segments = null, pdfPages = null, pdfData = null;
  if (ext === 'txt' || ext === 'md') {
    segments = detectStructure(decodeTextFile(buf)).map(c => ({ title: c.title, text: c.text, children: c.sections }));
  } else if (ext === 'epub') {
    const r = await parseEpub(buf);
    title = cleanBookTitle(r.title) || baseName;
    segments = r.chapters.map(c => ({ title: c.title, text: c.text, children: c.sections }));
  } else if (ext === 'pdf') {
    // pdf.js отсоединяет (detach) переданный буфер — отдаём копию, оригинал сохраняем в pdfData
    pdfData = buf;
    const r = await parsePdf(buf.slice(0), onProgress);
    pdfPages = r.pages;
    segments = r.segments || detectStructure(r.pages.join('\n\n')).map(c => ({ title: c.title, text: c.text, children: c.sections }));
    // эвристическая разбивка без оглавления — ищем диапазоны страниц по тексту
    if (!r.segments) for (const s of segments) Object.assign(s, findPageRange(s.text, r.pages));
  } else {
    throw new Error('Неподдерживаемый формат. Загрузите файл .txt, .pdf или .epub');
  }
  if (!segments || !segments.length) throw new Error('Не удалось извлечь текст из файла.');

  // пересборка сырого текста в читаемый (абзацы, переносы, блоки кода)
  segments = segments.map(s => ({
    title: s.title,
    text: reflowText(s.text, s.title),
    pageStart: s.pageStart,
    pageEnd: s.pageEnd,
    children: (s.children || []).map(c => ({ title: c.title, text: reflowText(c.text, c.title) }))
  }));
  if (!segments.some(s => s.text.length > 100)) throw new Error('Не удалось извлечь текст из файла.');

  // ИИ-структурирование — всегда; при недоступности API — эвристический фолбэк
  let chapters = null;
  try {
    if (typeof loaderDetail !== 'undefined') loaderDetail.textContent = 'ИИ составляет оглавление книги...';
    chapters = await aiStructureBook(title, segments);
    if (!chapters) appLog('book_ai_structure_fail', 'модель вернула непригодную разбивку, использована эвристика');
  } catch (e) {
    appLog('book_ai_structure_fail', e.message);
    notifyError('ИИ-структурирование не сработало (' + e.message + ') — использована автоматическая разбивка.');
  }
  if (!chapters) chapters = mergeAuxChapters(segments.map(segmentToChapter));
  return { title, format: ext, chapters, pdfData, pdfPageCount: pdfPages ? pdfPages.length : 0 };
}
