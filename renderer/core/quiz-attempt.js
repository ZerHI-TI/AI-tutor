'use strict';

/* ================= Перемешивание проверок и попытки ================= */
function shuffleFisherYates(items, rng) {
  const src = Array.isArray(items) ? items.slice() : [];
  if (src.length < 2) return src;
  const rand = typeof rng === 'function' ? rng : Math.random;
  for (let i = src.length - 1; i > 0; i--) {
    let r = Number(rand());
    if (!Number.isFinite(r)) r = 0;
    r = Math.min(0.999999999, Math.max(0, r));
    const j = Math.floor(r * (i + 1));
    const tmp = src[i];
    src[i] = src[j];
    src[j] = tmp;
  }
  return src;
}

function quizQuestionId(q, index) {
  if (q && q.id) return String(q.id);
  return 'q_' + index;
}

function quizQuestionIds(questions) {
  return (Array.isArray(questions) ? questions : []).map((q, i) => quizQuestionId(q, i));
}

function createQuizAttempt(questions, rng, now) {
  const ids = quizQuestionIds(questions);
  const order = shuffleFisherYates(ids, rng);
  return {
    id: 'attempt_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
    startedAt: Number.isFinite(Number(now)) && now != null ? Number(now) : Date.now(),
    order
  };
}

function quizAttemptValid(attempt, questionIds) {
  if (!attempt || typeof attempt !== 'object' || !Array.isArray(attempt.order)) return false;
  const ids = new Set(questionIds);
  if (!ids.size) return false;
  const seen = new Set();
  for (const id of attempt.order) {
    if (!ids.has(id) || seen.has(id)) return false;
    seen.add(id);
  }
  return seen.size === ids.size;
}

/* Возвращает попытку и вопросы в её порядке. Незавершённая попытка
   переиспользует сохранённый порядок; новая — перемешивается. */
function prepareQuizAttempt(check, questions, opts = {}) {
  const list = Array.isArray(questions) ? questions.slice() : [];
  const ids = quizQuestionIds(list);
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  const now = opts.now != null ? opts.now : Date.now();
  let attempt = check ? check.currentAttempt : null;
  let resumed = false;
  if (quizAttemptValid(attempt, ids)) {
    resumed = true;
  } else if (check) {
    attempt = createQuizAttempt(list, rng, now);
    check.currentAttempt = attempt;
  } else {
    attempt = createQuizAttempt(list, rng, now);
  }
  const byId = new Map();
  list.forEach((q, i) => { byId.set(quizQuestionId(q, i), q); });
  const ordered = [];
  for (const id of attempt.order) {
    if (byId.has(id)) {
      const q = byId.get(id);
      ordered.push(q);
      byId.delete(id);
    }
  }
  // Страховка для вопросов без корректного id
  list.forEach((q, i) => {
    const id = quizQuestionId(q, i);
    if (byId.has(id)) {
      ordered.push(q);
      byId.delete(id);
    }
  });
  return { attempt, questions: ordered, resumed };
}

function finishQuizAttempt(check) {
  if (check && typeof check === 'object') check.currentAttempt = null;
}

function resetQuizAttempt(check) {
  if (check && typeof check === 'object') check.currentAttempt = null;
}
