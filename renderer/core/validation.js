'use strict';

/* ================= Валидация структур от модели ================= */
function asStr(v) { return (typeof v === 'string' ? v : v == null ? '' : String(v)).trim(); }

function validatePlanItems(data) {
  const items = Array.isArray(data && data.items) ? data.items : [];
  return items.map(it => ({
    title: asStr(it && it.title),
    description: asStr(it && it.description),
    days: Math.max(1, Math.round(+((it && it.days_from_start)) || 1))
  })).filter(it => it.title);
}

function validateQuestions(data) {
  const qs = Array.isArray(data && data.questions) ? data.questions : [];
  return qs.map(q => {
    const options = (Array.isArray(q && q.options) ? q.options : []).map(asStr).filter(Boolean);
    const correct = Math.trunc(+(q && q.correct));
    return { q: asStr(q && q.q), options, correct, explanation: asStr(q && q.explanation) };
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

/* Практические задания. range — опциональный диапазон базового XP {min, max}:
   модель сама назначает сложность задания внутри диапазона (поле xp). */
function validateTasks(data, range) {
  const ts = Array.isArray(data && data.tasks) ? data.tasks : [];
  return ts.map(t => {
    let xp = Math.round(+(t && t.xp)) || (range ? range.min : 1);
    if (range) xp = Math.min(range.max, Math.max(range.min, xp));
    return { id: 't' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), question: asStr(t && t.question), answer: asStr(t && t.answer), xp };
  }).filter(t => t.question && t.answer);
}
