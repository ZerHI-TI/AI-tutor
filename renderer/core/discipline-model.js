'use strict';

/* ================= Доменная модель дисциплин ================= */
const LESSON_TITLE_FALLBACK = 'Урок';
const COURSE_FREEZE_DEFAULT = Object.freeze({ active: false, startedAt: 0, startedDay: '', totalDays: 0 });

function modelStr(v) { return (typeof v === 'string' ? v : v == null ? '' : String(v)).trim(); }

function modelHash(text) {
  let h = 0x811c9dc5;
  const s = String(text == null ? '' : text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function modelDayKey(value) {
  if (typeof dayKey === 'function') return dayKey(value);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function normalizeFreeze(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const startedAt = Number(src.startedAt);
  const startedDay = /^\d{4}-\d{2}-\d{2}$/.test(String(src.startedDay || '')) ? String(src.startedDay) : '';
  return {
    active: !!src.active,
    startedAt: Number.isFinite(startedAt) && startedAt > 0 ? startedAt : 0,
    startedDay,
    totalDays: Math.max(0, Math.floor(Number(src.totalDays) || 0))
  };
}

function normalizeCheckQuestion(q, index, prefix) {
  if (!q || typeof q !== 'object') return null;
  const text = modelStr(q.q);
  const options = (Array.isArray(q.options) ? q.options : []).map(modelStr).filter(Boolean);
  const correct = Math.trunc(Number(q.correct));
  if (!text || options.length < 2 || !Number.isInteger(correct) || correct < 0 || correct >= options.length) return null;
  q.id = modelStr(q.id) || `q_${prefix || 'check'}_${index}`;
  q.q = text;
  q.options = options;
  q.correct = correct;
  q.explanation = modelStr(q.explanation);
  return q;
}

function normalizeCheckQuestions(list, prefix) {
  const out = [];
  (Array.isArray(list) ? list : []).forEach((q, i) => {
    const norm = normalizeCheckQuestion(q, out.length, prefix || `check_${i}`);
    if (norm) out.push(norm);
  });
  return out;
}

function normalizeAttempt(raw, questionIds) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const ids = new Set(questionIds);
  const order = (Array.isArray(raw.order) ? raw.order : []).map(String).filter(id => ids.has(id));
  const seen = new Set();
  const unique = order.filter(id => (seen.has(id) ? false : (seen.add(id), true)));
  if (!unique.length) return null;
  const startedAt = Number(raw.startedAt);
  raw.id = modelStr(raw.id) || `attempt_${modelHash(unique.join('|'))}_${Math.max(0, Math.round(startedAt || 0)).toString(36)}`;
  raw.startedAt = Number.isFinite(startedAt) && startedAt > 0 ? startedAt : Date.now();
  raw.order = unique;
  return raw;
}

function normalizeCheck(raw, prefix) {
  if (raw == null) return null;
  const src = Array.isArray(raw) ? { questions: raw } : (raw && typeof raw === 'object' ? raw : { questions: [] });
  const questions = normalizeCheckQuestions(src.questions, prefix);
  const attempts = Math.max(0, Math.floor(Number(src.attempts) || 0));
  const score = src.score == null ? null : modelStr(src.score);
  const completedAt = Number(src.completedAt);
  const target = Array.isArray(raw) ? src : src;
  target.questions = questions;
  target.currentAttempt = normalizeAttempt(src.currentAttempt, questions.map(q => q.id));
  target.attempts = attempts;
  target.score = score;
  target.passRatio = src.passRatio == null ? null : Math.max(0, Math.min(100, Math.round(Number(src.passRatio) || 0)));
  target.completedAt = Number.isFinite(completedAt) && completedAt > 0 ? completedAt : null;
  return target;
}

function normalizeTaskItem(t, prefix, index) {
  if (!t || typeof t !== 'object') return null;
  const question = modelStr(t.question);
  const answer = modelStr(t.answer);
  if (!question || !answer) return null;
  t.id = modelStr(t.id) || `t_${prefix}_${index}_${modelHash(question)}`;
  t.question = question;
  t.answer = answer;
  t.xp = Math.max(1, Math.round(Number(t.xp) || 1));
  return t;
}

function normalizeTaskItems(list, prefix) {
  const out = [];
  (Array.isArray(list) ? list : []).forEach(t => {
    const norm = normalizeTaskItem(t, prefix, out.length);
    if (norm) out.push(norm);
  });
  return out;
}

function normalizeCardItem(c) {
  if (!c || typeof c !== 'object') return null;
  const front = modelStr(c.front);
  const back = modelStr(c.back);
  if (!front || !back) return null;
  c.front = front;
  c.back = back;
  return c;
}

function normalizeCards(list) {
  return (Array.isArray(list) ? list : []).map(normalizeCardItem).filter(Boolean);
}

function normalizeLessonProgress(raw, cardsReviewed, existing) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const target = existing && typeof existing === 'object' && !Array.isArray(existing) ? existing : src;
  const sourceList = Array.isArray(cardsReviewed) ? cardsReviewed : (Array.isArray(src.cardsReviewed) ? src.cardsReviewed : []);
  const valid = sourceList.map(Number).filter(n => Number.isInteger(n) && n >= 0);
  target.material = !!src.material;
  target.tasks = !!src.tasks;
  target.cards = !!src.cards;
  if (Array.isArray(target.cardsReviewed)) {
    const seen = new Set();
    let write = 0;
    for (const v of target.cardsReviewed) {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || seen.has(n)) continue;
      seen.add(n);
      target.cardsReviewed[write++] = n;
    }
    target.cardsReviewed.length = write;
    for (const n of valid) {
      if (seen.has(n)) continue;
      seen.add(n);
      target.cardsReviewed.push(n);
    }
  } else {
    target.cardsReviewed = [];
    for (const n of valid) if (!target.cardsReviewed.includes(n)) target.cardsReviewed.push(n);
  }
  return target;
}

function normalizeLesson(raw, index, stageId, opts = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const title = modelStr(raw.title) || modelStr(raw.name);
  if (!title) return null;
  raw.id = modelStr(raw.id) || `lesson_${stageId || 'stage'}_${index}`;
  raw.title = title;
  raw.order = Number.isFinite(Number(raw.order)) ? Math.max(0, Math.floor(Number(raw.order))) : index;
  const progressRaw = raw.progress && typeof raw.progress === 'object' ? raw.progress : raw.lesson;
  raw.progress = normalizeLessonProgress(progressRaw, raw.cardsReviewed, raw.progress);
  raw.materialText = typeof raw.materialText === 'string' && raw.materialText.trim() ? raw.materialText : (typeof raw.material === 'string' && raw.material.trim() ? raw.material : null);
  raw.tasks = normalizeTaskItems(raw.tasks || raw.tasksData, raw.id);
  raw.cards = normalizeCards(raw.cards || raw.cardsData);
  const checkRaw = raw.check !== undefined ? raw.check : raw.test;
  raw.check = normalizeCheck(checkRaw, raw.id);
  const completedAt = Number(raw.completedAt);
  raw.completedAt = Number.isFinite(completedAt) && completedAt > 0 ? completedAt : null;
  if (raw.description != null) raw.description = modelStr(raw.description);
  if (opts.legacyDone && !raw.completedAt && opts.completedAt) raw.completedAt = opts.completedAt;
  return raw;
}

function makeLegacyLesson(item, stageId) {
  const legacyProgress = item.lesson && typeof item.lesson === 'object' && !Array.isArray(item.lesson) ? item.lesson : {};
  const raw = {
    id: `lesson_${stageId || modelHash(item.title || 'stage')}_0`,
    title: modelStr(item.title) || LESSON_TITLE_FALLBACK,
    order: 0,
    materialText: item.materialText,
    tasks: item.tasksData || item.tasks,
    cards: item.cardsData || item.cards,
    cardsReviewed: item.cardsReviewed,
    progress: legacyProgress,
    check: null
  };
  return normalizeLesson(raw, 0, stageId, { legacyDone: item.status === 'done', completedAt: item.completedAt });
}

function stageAliasTarget(item) {
  const lessons = Array.isArray(item.lessons) ? item.lessons : [];
  const activeId = item._activeLessonId;
  if (activeId) {
    const found = lessons.find(l => l && l.id === activeId);
    if (found) return found;
  }
  return lessons[0] || null;
}

function defineStageAliases(item) {
  if (!item || typeof item !== 'object') return;
  const maxCheck = () => {
    if (!item.check || typeof item.check !== 'object') {
      item.check = normalizeCheck({ questions: [] }, item.id || 'stage');
    }
    return item.check;
  };
  const def = (name, get, set) => {
    try {
      Object.defineProperty(item, name, { configurable: true, enumerable: false, get, set });
    } catch { /* объект может быть заморожен */ }
  };
  def('materialText', () => {
    const lesson = stageAliasTarget(item);
    return lesson ? lesson.materialText : null;
  }, v => {
    const lesson = stageAliasTarget(item);
    if (lesson) lesson.materialText = typeof v === 'string' && v.trim() ? v : null;
  });
  def('tasksData', () => {
    const lesson = stageAliasTarget(item);
    if (!lesson) return [];
    if (!Array.isArray(lesson.tasks)) lesson.tasks = [];
    return lesson.tasks;
  }, v => {
    const lesson = stageAliasTarget(item);
    if (lesson) lesson.tasks = normalizeTaskItems(v, lesson.id);
  });
  def('cardsData', () => {
    const lesson = stageAliasTarget(item);
    return lesson && Array.isArray(lesson.cards) ? lesson.cards : [];
  }, v => {
    const lesson = stageAliasTarget(item);
    if (lesson) lesson.cards = normalizeCards(v);
  });
  def('cardsReviewed', () => {
    const lesson = stageAliasTarget(item);
    return lesson && lesson.progress ? lesson.progress.cardsReviewed : [];
  }, v => {
    const lesson = stageAliasTarget(item);
    if (lesson && lesson.progress) lesson.progress.cardsReviewed = Array.isArray(v) ? [...v] : [];
  });
  def('lesson', () => {
    const lesson = stageAliasTarget(item);
    return lesson && lesson.progress ? lesson.progress : { material: false, tasks: false, cards: false, cardsReviewed: [] };
  }, v => {
    const lesson = stageAliasTarget(item);
    if (!lesson) return;
    const src = v && typeof v === 'object' ? v : {};
    lesson.progress = normalizeLessonProgress(src, src.cardsReviewed || lesson.progress.cardsReviewed);
  });
  def('testData', () => {
    const check = item.check;
    return check && Array.isArray(check.questions) && check.questions.length ? check.questions : null;
  }, v => {
    const check = maxCheck();
    check.questions = normalizeCheckQuestions(v, item.id || 'stage');
    check.currentAttempt = null;
  });
}

function normalizeStage(item, index, fallbackId) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
  const stageId = modelStr(item.id) || `item_${fallbackId || index}`;
  item.id = stageId;
  item.title = modelStr(item.title);
  item.description = modelStr(item.description);
  const wasLegacy = !Array.isArray(item.lessons);

  let lessons = [];
  if (Array.isArray(item.lessons)) {
    lessons = item.lessons
      .map((l, i) => normalizeLesson(l, i, stageId, { legacyDone: item.status === 'done', completedAt: item.completedAt }))
      .filter(Boolean);
  }
  if (!lessons.length) lessons = [makeLegacyLesson(item, stageId)];
  lessons.forEach((l, i) => { l.order = Number.isFinite(Number(l.order)) ? i : i; });
  lessons.sort((a, b) => a.order - b.order);
  lessons.forEach((l, i) => { l.order = i; });
  item.lessons = lessons;

  if (item.check !== undefined || wasLegacy || item.testData !== undefined) {
    const rawCheck = item.check !== undefined ? item.check : { questions: Array.isArray(item.testData) ? item.testData : [] };
    item.check = normalizeCheck(rawCheck, stageId);
  } else {
    item.check = null;
  }

  item.attempts = Math.max(0, Math.floor(Number(item.attempts) || 0));
  item.score = item.score == null ? null : modelStr(item.score);
  const completedAt = Number(item.completedAt);
  item.completedAt = Number.isFinite(completedAt) && completedAt > 0 ? completedAt : null;
  if (item.status !== 'done') item.status = 'pending';
  if (item.status === 'done' && !item.completedAt) item.completedAt = Date.now();

  defineStageAliases(item);
  return item;
}

function normalizeDiscipline(disc) {
  if (!disc || typeof disc !== 'object' || Array.isArray(disc)) return disc;
  if (!disc.id) disc.id = 'd' + Date.now();
  disc.name = modelStr(disc.name) || 'Дисциплина';
  disc.journal = Array.isArray(disc.journal) ? disc.journal : [];
  if (!disc.settings || typeof disc.settings !== 'object' || Array.isArray(disc.settings)) disc.settings = {};
  if (!disc.exam || typeof disc.exam !== 'object' || Array.isArray(disc.exam)) disc.exam = null;
  disc.freeze = normalizeFreeze(disc.freeze);

  if (disc.plan && typeof disc.plan === 'object' && !Array.isArray(disc.plan)) {
    if (!Array.isArray(disc.plan.items)) disc.plan.items = [];
    disc.plan.items = disc.plan.items
      .map((it, i) => normalizeStage(it, i, disc.id))
      .filter(Boolean);
  } else if (disc.plan != null) {
    disc.plan = null;
  }

  // Старый чат переносим до установки аксессоров: иначе потеряем исходный массив.
  const chatDesc = Object.getOwnPropertyDescriptor(disc, 'chat');
  const summaryDesc = Object.getOwnPropertyDescriptor(disc, 'chatSummary');
  const isAccessor = p => !!p && typeof p.get === 'function';
  const hasLegacyChat = (!!chatDesc && !isAccessor(chatDesc)) || (!!summaryDesc && !isAccessor(summaryDesc));
  let legacyChatSafe = true;
  if (hasLegacyChat && typeof migrateDisciplineChats === 'function') {
    try { legacyChatSafe = migrateDisciplineChats(disc) !== false; } catch { legacyChatSafe = false; }
    if (legacyChatSafe) {
      try { delete disc.chat; } catch { /* пусто */ }
      try { delete disc.chatSummary; } catch { /* пусто */ }
    }
  }
  if (legacyChatSafe && typeof getChatScope === 'function' && typeof saveChatScope === 'function') {
    try {
      Object.defineProperty(disc, 'chat', {
        configurable: true,
        enumerable: false,
        get() { return getChatScope(disc.id, { type: 'general' }).messages; },
        set(v) {
          const data = getChatScope(disc.id, { type: 'general' });
          data.messages = Array.isArray(v) ? v : [];
          saveChatScope(disc.id, { type: 'general' }, data);
        }
      });
      Object.defineProperty(disc, 'chatSummary', {
        configurable: true,
        enumerable: false,
        get() { return getChatScope(disc.id, { type: 'general' }).chatSummary; },
        set(v) {
          const data = getChatScope(disc.id, { type: 'general' });
          data.chatSummary = v || null;
          saveChatScope(disc.id, { type: 'general' }, data);
        }
      });
    } catch { /* аксессоры необязательны */ }
  }
  return disc;
}

/* Сохраняет мигрированные данные один раз при старте. Возвращает число изменённых дисциплин. */
function migrateAppData() {
  let changed = 0;
  let list = [];
  try { list = store.disciplines; } catch { return 0; }
  if (!Array.isArray(list)) return 0;
  for (let i = 0; i < list.length; i++) {
    const before = JSON.stringify(list[i]);
    const d = normalizeDiscipline(list[i]);
    let after = JSON.stringify(d);
    // аксессоры не сериализуются, но legacy-чат уже перенесён в отдельный ключ
    if (before !== after) changed++;
  }
  if (changed > 0) {
    try { store.disciplines = list; } catch { /* ошибка записи уже показана safeSet */ }
  }
  return changed;
}

function setActiveLesson(item, lessonId) {
  if (!item) return null;
  item._activeLessonId = lessonId || null;
  return stageAliasTarget(item);
}

function stageLessons(item) {
  return item && Array.isArray(item.lessons) ? item.lessons : [];
}

function findLesson(item, lessonId) {
  return stageLessons(item).find(l => l && l.id === lessonId) || null;
}

function lessonStepFlags(d) {
  const s = (d && d.settings) || {};
  return {
    material: s.requireMaterial !== false,
    tasks: s.requireTasks !== false,
    cards: s.requireCards !== false
  };
}

function isLessonComplete(d, lesson) {
  if (!lesson) return false;
  if (lesson.completedAt) return true;
  const req = lessonStepFlags(d);
  const p = lesson.progress || {};
  if (req.material && !p.material) return false;
  if (req.tasks && !p.tasks) return false;
  if (req.cards && !p.cards) return false;
  if (lesson.check && typeof lesson.check === 'object') {
    if (!lesson.check.completedAt) return false;
  }
  return true;
}

function stageProgress(d, item) {
  const lessons = stageLessons(item);
  const done = lessons.filter(l => isLessonComplete(d, l)).length;
  const total = lessons.length;
  const finalDone = !!(item.check && item.check.completedAt);
  return {
    lessonsDone: done,
    lessonsTotal: total,
    lessonsPct: total ? Math.round(done / total * 100) : 0,
    finalDone,
    stageDone: item.status === 'done'
  };
}

function allLessonsComplete(d, item) {
  const lessons = stageLessons(item);
  return lessons.length > 0 && lessons.every(l => isLessonComplete(d, l));
}
