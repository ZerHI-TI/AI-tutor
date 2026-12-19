'use strict';

/* ================= Валидация структур от модели ================= */
function asStr(v) { return (typeof v === 'string' ? v : v == null ? '' : String(v)).trim(); }

function validateLessonItem(raw, index) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const title = asStr(raw.title || raw.name);
  if (!title) return null;
  const description = asStr(raw.description);
  const materialText = asStr(raw.materialText || raw.material) || null;
  const tasks = validateTasks({ tasks: raw.tasks || raw.tasksData }, { min: 1, max: 14 });
  const cards = validateCards({ cards: raw.cards || raw.cardsData });
  const rawCheck = raw.check !== undefined ? raw.check : raw.test;
  const checkQuestions = validateQuestions({ questions: Array.isArray(rawCheck) ? rawCheck : (rawCheck && rawCheck.questions) || [] });
  const hasCheck = raw.check !== false && rawCheck !== null;
  const hasContent = !!(description || materialText || tasks.length || cards.length || checkQuestions.length);
  if (!hasContent) return null;
  return {
    title,
    description,
    materialText,
    tasks,
    cards,
    check: hasCheck ? { questions: checkQuestions } : null,
    order: index
  };
}

function validatePlanItems(data) {
  const items = Array.isArray(data && data.items) ? data.items : [];
  return items.map(it => {
    const title = asStr(it && it.title);
    const rawLessons = Array.isArray(it && it.lessons) ? it.lessons : [];
    const lessons = rawLessons.map((l, i) => validateLessonItem(l, i)).filter(Boolean);
    const finalCheck = !(it && (it.final_check === false || it.finalCheck === false));
    return {
      title,
      description: asStr(it && it.description),
      days: Math.max(1, Math.round(+((it && it.days_from_start)) || 1)),
      lessons,
      finalCheck
    };
  }).filter(it => it.title);
}

function validateStageLessonBreakdown(data) {
  const raw = Array.isArray(data)
    ? data
    : Array.isArray(data && data.lessons)
      ? data.lessons
      : Array.isArray(data && data.items && data.items[0] && data.items[0].lessons)
        ? data.items[0].lessons
        : [];
  const out = [];
  const seen = new Set();
  for (const lesson of raw) {
    const title = asStr(lesson && (lesson.title || lesson.name));
    if (!title) continue;
    const key = title.toLowerCase().replace(/\s+/g, ' ').trim();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title, description: asStr(lesson && lesson.description) });
    if (out.length >= 4) break;
  }
  return out;
}

function validateQuestions(data) {
  const qs = Array.isArray(data && data.questions) ? data.questions : [];
  return qs.map((q, i) => {
    const options = (Array.isArray(q && q.options) ? q.options : []).map(asStr).filter(Boolean);
    const correct = Math.trunc(+(q && q.correct));
    const text = asStr(q && q.q);
    const id = asStr(q && q.id) || 'q_' + (typeof modelHash === 'function' ? modelHash(text + '|' + options.join('|')) : i.toString(36)) + '_' + i;
    return { id, q: text, options, correct, explanation: asStr(q && q.explanation) };
  }).filter(q => q.q && q.options.length >= 2 && Number.isInteger(q.correct) && q.correct >= 0 && q.correct < q.options.length);
}

function validateCards(data) {
  const cs = Array.isArray(data && data.cards) ? data.cards : [];
  return cs.map(c => ({ front: asStr(c && c.front), back: asStr(c && c.back) }))
    .filter(c => c.front && c.back);
}

/* Валидатор языковых карточек из ответа модели (извлечение слов/оборотов из главы).
   type: word | phrase | idiom | collocation; confidence: verified | generated | check */
const LANG_TYPES = ['word', 'phrase', 'idiom', 'collocation'];
const LANG_CONFIDENCES = ['verified', 'generated', 'check'];
function validateLangEntries(data) {
  const es = Array.isArray(data && data.entries) ? data.entries : [];
  return es.map(e => ({
    term: asStr(e && e.term),
    translation: asStr(e && e.translation),
    type: LANG_TYPES.includes(e && e.type) ? e.type : 'word',
    note: asStr(e && e.note),
    confidence: LANG_CONFIDENCES.includes(e && e.confidence) ? e.confidence : 'check'
  })).filter(e => e.term && e.translation);
}

/* ================= Карта понятий (Mermaid) ================= */
function getMermaid() {
  try {
    if (typeof mermaid !== 'undefined' && mermaid && typeof mermaid.render === 'function') return mermaid;
  } catch { /* mermaid не подключён */ }
  try {
    if (typeof window !== 'undefined' && window.mermaid && typeof window.mermaid.render === 'function') return window.mermaid;
  } catch { /* нет window */ }
  return null;
}

/* Уровни отступов: 0 — тоже уровень (корень без отступа).
   Глубина = ранг уникального отступа + 1, поэтому «неровные» отступы не ломают дерево. */
function mindmapIndentLevels(indents) {
  return [...new Set((indents || []).filter(i => Number.isFinite(i) && i >= 0))].sort((a, b) => a - b);
}

function mindmapIndentDepth(indent, levels) {
  const idx = (levels || []).indexOf(indent);
  return idx < 0 ? 1 : idx + 1;
}

/* Глубины по стеку отступов: уменьшение отступа закрывает ветви, а «прыжок»
   на несколько уровней не создаёт узлов без родителей. */
function mindmapIndentDepths(indents) {
  const stack = [];
  const depths = [];
  for (const raw of (indents || [])) {
    const indent = Number.isFinite(raw) && raw > 0 ? raw : 0;
    while (stack.length && indent <= stack[stack.length - 1]) stack.pop();
    stack.push(indent);
    depths.push(stack.length);
  }
  return depths;
}

/* Подпись узла: убирает маркеры списка и символы, ломающие парсер Mermaid mindmap. */
function mindmapCleanLabel(text, report) {
  let s = String(text == null ? '' : text)
    .replace(/^[-*•]\s+/, '')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/[()\[\]{}"'`<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length > 60) {
    s = s.slice(0, 60).trim();
    if (report) report.truncated = true;
  }
  return s;
}

/* Форма распознаётся только вплотную к идентификатору: "root((Тема))", "A[Текст]".
   Текст вида "Термин (уточнение)" формой не считается — скобки просто вычищаются. */
const MINDMAP_SHAPE_RE = /^([A-Za-zА-Яа-яЁё0-9_]*)(?:\(\(([\s\S]*)\)\)|\[\[([\s\S]*)\]\]|\(\[([\s\S]*)\]\)|\{\{([\s\S]*)\}\}|\[([\s\S]*)\]|\(([\s\S]*)\)|\{([\s\S]*)\}|\)\)([\s\S]*)\(\()$/;
const MINDMAP_SHAPES = {
  circle: l => `((${l}))`,
  subroutine: l => `[[${l}]]`,
  cylinder: l => `([${l}])`,
  hexagon: l => `{{${l}}}`,
  square: l => `[${l}]`,
  rounded: l => `(${l})`,
  rhombus: l => `{${l}}`,
  bang: l => `))${l}((`
};
const MINDMAP_SHAPE_KEYS = [null, null, 'circle', 'subroutine', 'cylinder', 'hexagon', 'square', 'rounded', 'rhombus', 'bang'];

/* Директивы Mermaid после подписи (::icon(...), :::class) — не узлы, а украшения. */
function mindmapStripDirectives(text) {
  let s = String(text == null ? '' : text).trim();
  let count = 0;
  for (;;) {
    const next = s.replace(/\s*(?:::icon\([^)]*\)|:::[\w-]+)$/i, '');
    if (next === s) break;
    s = next;
    count++;
  }
  return { text: s.trim(), count };
}

function mindmapExtractNode(line) {
  let t = String(line == null ? '' : line).trim()
    .replace(/^[-*•]\s+/, '')
    .replace(/^\d+[.)]\s+/, '');
  if (!t) return { label: '', shape: null, directives: 0, labelTruncated: false };
  const dir = mindmapStripDirectives(t);
  t = dir.text;
  if (!t) return { label: '', shape: null, directives: dir.count, labelTruncated: false };
  const shape = t.match(MINDMAP_SHAPE_RE);
  let label = t;
  let form = null;
  if (shape) {
    const valueIndex = shape.slice(2).findIndex(v => v != null);
    if (valueIndex >= 0) {
      label = shape[valueIndex + 2];
      form = MINDMAP_SHAPE_KEYS[valueIndex + 2] || null;
    } else {
      label = shape[1] || '';
    }
  }
  const report = {};
  const clean = mindmapCleanLabel(label, report);
  return { label: clean, shape: clean ? form : null, directives: dir.count, labelTruncated: !!report.truncated };
}

function mindmapExtractLabel(line) {
  return mindmapExtractNode(line).label;
}

function mindmapFormatNode(node) {
  const label = mindmapCleanLabel(node && node.label);
  const wrap = node && node.shape ? MINDMAP_SHAPES[node.shape] : null;
  return wrap && label ? wrap(label) : label;
}

/* Сканер JSON: учитывает строки и экранирование, поэтому скобки внутри
   описаний не «съедают» остаток карты. */
function mindmapJSONState(text) {
  let depth = 0, inStr = false, esc = false, started = false, closed = false;
  for (const ch of String(text == null ? '' : text)) {
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{' || ch === '[') { depth++; started = true; }
    else if (ch === '}' || ch === ']') {
      depth--;
      if (started && depth <= 0) closed = true;
    }
  }
  return { depth, inStr, started, closed, complete: closed && depth === 0 && !inStr };
}

function mindmapJSONComplete(text) {
  return mindmapJSONState(text).complete;
}

function mindmapLooksLikeNodeLine(text) {
  const t = String(text || '').trim();
  if (!t) return false;
  if (/^["'}\],:[{]/.test(t)) return false;
  if (/:$/.test(t)) return false;
  return true;
}

/* Читает блок %% notes, начиная со строки start. Возвращает последнюю
   поглощённую строку и признак завершённости JSON. */
function mindmapReadNotesBlock(lines, start) {
  let buf = String(lines[start] || '').replace(/\t/g, '  ').trim();
  let end = start;
  let complete = mindmapJSONComplete(buf);
  for (let j = start + 1; !complete && j < lines.length && j - start <= 80 && buf.length < 8000; j++) {
    const t = String(lines[j] || '').replace(/\t/g, '  ').trim();
    if (!t) { end = j; continue; }
    if (t.startsWith('```') || t.startsWith('%%')) break;
    const state = mindmapJSONState(buf);
    if (state.started && !state.complete && mindmapLooksLikeNodeLine(t)) break;
    buf = buf + ' ' + t;
    end = j;
    complete = mindmapJSONComplete(buf);
    if (buf.length >= 8000) break;
  }
  return { text: buf, end, complete };
}

/* Единый разбор исходника Mermaid: заголовок, строки-узлы, комментарии и заметки. */
function mindmapParseSource(raw) {
  const text = String(raw == null ? '' : raw).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const warnings = [];
  let head = null;
  let headIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) continue;
    if (/^```/.test(t)) {
      const fenced = t.match(/^```+([\w-]*)\s*$/);
      const lang = (fenced && fenced[1] ? fenced[1] : '').toLowerCase();
      if (lang === 'mindmap' || lang === 'graph' || lang === 'flowchart') {
        head = lang;
        headIdx = i;
        break;
      }
      continue;
    }
    const m = t.match(/^(mindmap|graph|flowchart)\b/i);
    if (m) {
      head = m[1].toLowerCase();
      headIdx = i;
      break;
    }
  }
  if (!head) return { head: null, nodes: [], comments: [], notesComments: [], warnings };
  if (head !== 'mindmap') return { head, nodes: [], comments: [], notesComments: [], warnings, unsupported: true };

  const nodes = [];
  const comments = [];
  const notesComments = [];
  let afterFence = false;
  for (let i = headIdx + 1; i < lines.length; i++) {
    const rawLine = lines[i].replace(/\t/g, '  ').replace(/\s+$/, '');
    const trim = rawLine.trim();
    if (!trim) continue;
    if (trim.startsWith('```')) { afterFence = true; continue; }
    if (/^%%\s*notes\s*:/i.test(trim)) {
      const block = mindmapReadNotesBlock(lines, i);
      notesComments.push(block.text);
      i = block.end;
      continue;
    }
    if (afterFence) continue; // после закрывающего ограждения узлы/пояснения не разбираем
    if (trim.startsWith('%%')) { comments.push(trim); continue; }
    const indent = (rawLine.match(/^(\s*)/) || ['', ''])[1].length;
    const node = mindmapExtractNode(trim);
    if (node.directives) warnings.push('Директивы ::icon/:::class удалены');
    if (node.labelTruncated) warnings.push('Подписи длиннее 60 символов сокращены');
    if (node.label) nodes.push({ indent, label: node.label, shape: node.shape });
  }
  return { head, nodes, comments, notesComments, warnings: [...new Set(warnings)] };
}

/* Приводит ответ модели к предсказуемому mindmap: убирает пояснения до заголовка,
   обёртки ```, маркеры списка, сохраняет распознанные формы узлов, оставляет один корень,
   ограничивает глубину 5 и число узлов 40, сохраняя %% комментарии. */
function mindmapNormalizeMindmap(raw, rootLabel, opts = {}) {
  const text = String(raw == null ? '' : raw).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const parsed = mindmapParseSource(text);
  const warnings = [...(parsed.warnings || [])];
  if (!parsed.head) return { source: text.trim(), head: null, stats: null, warnings };
  if (parsed.head !== 'mindmap') {
    return { source: text.trim(), head: parsed.head, unsupported: true, stats: null, warnings };
  }

  const depths = mindmapIndentDepths(parsed.nodes.map(n => n.indent));
  let list = parsed.nodes.map((n, i) => ({
    label: n.label,
    shape: n.shape,
    depth: depths[i]
  }));

  // Mermaid требует ровно один корень: если тем верхнего уровня несколько
  // (или первый узел не корень) — добавляем общий корень с названием карты.
  const rootCount = list.filter(x => x.depth === 1).length;
  if (list.length && (rootCount !== 1 || list[0].depth !== 1)) {
    const rootText = mindmapCleanLabel(rootLabel) || 'Карта понятий';
    list = [{ label: rootText, shape: null, depth: 1 }, ...list.map(x => ({ ...x, depth: x.depth + 1 }))];
  }

  const mergedDepth = list.filter(x => x.depth > 5).length;
  if (mergedDepth) {
    list = list.map(x => ({ ...x, depth: Math.max(1, Math.min(5, x.depth)) }));
    warnings.push(`Вложенность глубже 5 уровней объединена (${mergedDepth} узл.)`);
  }

  const beforeLimit = list.length;
  if (list.length > 40) {
    const dropDepth = list[39].depth;
    const kept = list.slice(0, 40);
    for (let i = 40; i < list.length && kept.length < 40; i++) {
      if (list[i].depth > dropDepth) continue;
      kept.push(list[i]);
    }
    list = kept;
  }
  const droppedNodes = beforeLimit - list.length;
  if (droppedNodes) warnings.push(`Карта сокращена до 40 узлов (удалено ${droppedNodes})`);

  const out = ['mindmap'];
  for (const x of list) out.push('  '.repeat(Math.max(1, x.depth)) + mindmapFormatNode(x));
  for (const c of parsed.comments) out.push(c);
  if (opts.keepNotes !== false) for (const c of parsed.notesComments) out.push(c);

  const depth = list.reduce((max, x) => Math.max(max, x.depth), 0);
  return {
    source: out.join('\n'),
    head: 'mindmap',
    stats: {
      nodes: list.length,
      depth,
      originalNodes: parsed.nodes.length,
      droppedNodes,
      mergedDepth
    },
    warnings: [...new Set(warnings)]
  };
}

/* Служебная запись хранит заметки отдельно, без дубля %% notes в Mermaid.
   Удаляем только блоки заметок, не трогая остальные строки и формы узлов. */
function mindmapStripNotes(source) {
  const text = String(source == null ? '' : source).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  let headSeen = false;
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!headSeen) {
      out.push(lines[i]);
      if (/^```+\s*mindmap\b/i.test(t) || /^mindmap\b/i.test(t)) headSeen = true;
      continue;
    }
    if (/^%%\s*notes\s*:/i.test(t)) {
      const block = mindmapReadNotesBlock(lines, i);
      i = block.end;
      continue;
    }
    out.push(lines[i]);
  }
  const joined = out.join('\n');
  return (headSeen ? joined : text.trim()).replace(/\n{3,}/g, '\n\n').trim();
}

/* Дерево узлов для подсветки и путей: depth считается по ранку отступов,
   index — порядок узла в исходнике (совпадает с порядком DOM Mermaid). */
function mindmapParseTree(source) {
  const parsed = mindmapParseSource(source);
  if (!parsed.head || parsed.head !== 'mindmap') return [];
  const depths = mindmapIndentDepths(parsed.nodes.map(n => n.indent));
  return parsed.nodes.map((n, index) => ({
    depth: depths[index],
    label: n.label,
    indent: n.indent,
    shape: n.shape,
    index
  }));
}

/* Комментарии Mermaid %% notes: {«узел»: «описание»} после кода — краткие описания узлов. */
function extractMindmapNotes(source) {
  const parsed = mindmapParseSource(source);
  const notes = {};
  for (const chunk of parsed.notesComments) {
    const m = String(chunk).match(/^%%\s*notes\s*:\s*([\s\S]*)$/i);
    if (!m) continue;
    let json = m[1].replace(/^```[\w-]*\s*/, '').replace(/```\s*$/, '').trim();
    const a = json.indexOf('{');
    const b = json.lastIndexOf('}');
    if (a < 0 || b <= a) continue;
    json = json.slice(a, b + 1);
    try {
      const obj = JSON.parse(json);
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) continue;
      for (const [k, v] of Object.entries(obj)) {
        const key = mindmapCleanLabel(k);
        const val = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
        if (key && val) notes[key] = val.slice(0, 240);
      }
    } catch { /* заметки не распарсились — карта всё равно валидна */ }
  }
  return notes;
}

/* Проверка исходника Mermaid mindmap: нормализация, заголовок, ограничения,
   затем синтаксис через mermaid.parse (если библиотека загружена). */
async function validateMindmap(source, opts = {}) {
  const normalized = mindmapNormalizeMindmap(source, opts && opts.rootLabel);
  const src = normalized.source;
  if (!src) return { ok: false, source: '', error: 'Пустой ответ модели.' };
  if (!normalized.head) {
    return { ok: false, source: src, error: 'Первая строка должна быть «mindmap».', stats: normalized.stats, warnings: normalized.warnings };
  }
  if (normalized.head !== 'mindmap') {
    return {
      ok: false,
      source: src,
      error: `Модель вернула «${normalized.head}» вместо mindmap — нужна карта понятий Mermaid mindmap.`,
      stats: normalized.stats,
      warnings: normalized.warnings,
      unsupported: true
    };
  }

  const stats = normalized.stats || { nodes: 0, depth: 0 };
  if (!stats.nodes) {
    return { ok: false, source: src, error: 'В карте нет узлов.', stats, warnings: normalized.warnings };
  }
  const minNodes = Math.max(0, Math.trunc(Number(opts && opts.minNodes) || 0));
  if (minNodes && stats.nodes < minNodes) {
    return {
      ok: false,
      source: src,
      error: `Слишком мало узлов: ${stats.nodes} (нужно минимум ${minNodes}).`,
      stats,
      warnings: normalized.warnings
    };
  }

  const lib = typeof getMermaid === 'function' ? getMermaid() : null;
  if (lib && typeof lib.parse === 'function') {
    let parseError = null;
    try {
      await lib.parse(src);
    } catch (e) {
      parseError = e;
    }
    if (parseError) {
      const msg = (parseError && (parseError.message || parseError.str || (parseError.toString && parseError.toString()))) || 'Неизвестная ошибка синтаксиса Mermaid';
      return {
        ok: false,
        source: src,
        error: String(msg).split('\n')[0].slice(0, 300),
        stats,
        warnings: normalized.warnings
      };
    }
  }
  return { ok: true, source: src, error: null, stats, warnings: normalized.warnings };
}

/* Стабильный отпечаток источника: по нему модалка понимает, что текст главы
   или материал этапа изменился после сохранения карты. */
function mindmapHashString(text) {
  let h = 0x811c9dc5;
  const s = String(text == null ? '' : text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function mindmapSourceHash(kind, data) {
  const d = data || {};
  const parts = kind === 'chapter'
    ? ['chapter', d.bookId, d.chapterId, d.title, d.text]
    : ['stage', d.discId, d.stageId, d.planCreatedAt, d.title, d.description, d.materialText];
  return mindmapHashString(parts.map(v => String(v == null ? '' : v)).join('\u0000'));
}

/* Практические задания. range — опциональный диапазон базового XP {min, max}:
   модель сама назначает сложность задания внутри диапазона (поле xp). */
function validateTasks(data, range) {
  const ts = Array.isArray(data && data.tasks) ? data.tasks : [];
  return ts.map(t => {
    let xp = Math.round(+(t && t.xp)) || (range ? range.min : 1);
    if (range) xp = Math.min(range.max, Math.max(range.min, xp));
    const question = asStr(t && t.question);
    return { id: 't' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), question, answer: asStr(t && t.answer), xp };
  }).filter(t => t.question && t.answer);
}