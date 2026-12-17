'use strict';

/* ================= Мастерство по темам и журнал ошибок (SRS) ================= */
const MASTERY_HISTORY_LIMIT = 20;
const MISTAKES_LIMIT = 500;
const SRS_INTERVALS_MS = [
  10 * 60 * 1000,
  24 * 60 * 60 * 1000,
  3 * 24 * 60 * 60 * 1000,
  7 * 24 * 60 * 60 * 1000,
  14 * 24 * 60 * 60 * 1000,
  30 * 24 * 60 * 60 * 1000
];
const SRS_MASTERED_STAGE = 3;

function normTopic(topic) {
  return String(topic || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function topicKey(topic, discId) {
  const norm = normTopic(topic);
  return discId ? `${discId}:${norm}` : norm;
}

function normQuestion(q) {
  return String(q || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const store_mastery = {
  get topics() { try { return JSON.parse(localStorage.getItem('topic_mastery')) || {}; } catch { return {}; } },
  set topics(v) { safeSet('topic_mastery', JSON.stringify(v)); }
};

const store_mistakes = {
  get entries() { try { return JSON.parse(localStorage.getItem('mistake_journal')) || []; } catch { return []; } },
  set entries(v) { safeSet('mistake_journal', JSON.stringify(v)); }
};

function expectedTaskSec(difficulty) {
  const diff = Number.isFinite(+difficulty) ? Math.min(14, Math.max(1, +difficulty)) : 6;
  return 25 + diff * 5;
}

function computeMastery(history) {
  const list = Array.isArray(history) ? history : [];
  if (!list.length) return { score: 0, accuracy: 0, firstTryRate: 0, avgTimeSec: 0, avgDifficulty: 0 };
  const alpha = 0.25;
  let acc = 0, indep = 0, spd = 1, avgTime = 0, avgDiff = 6, initialized = false;
  for (const h of list) {
    const score = Math.min(1, Math.max(0, +h.score || 0));
    const attempts = Math.max(1, Math.round(+h.attempts) || 1);
    const timeSec = Math.max(0, +h.timeSec || 0);
    const diff = Number.isFinite(+h.difficulty) ? +h.difficulty : 6;
    const speedRatio = timeSec > 0 ? Math.min(1.25, expectedTaskSec(diff) / timeSec) : 1;
    if (!initialized) {
      acc = score;
      indep = score > 0 && attempts === 1 ? 1 : 0;
      spd = speedRatio;
      avgTime = timeSec;
      avgDiff = diff;
      initialized = true;
    } else {
      acc = acc * (1 - alpha) + score * alpha;
      indep = indep * (1 - alpha) + (score > 0 && attempts === 1 ? 1 : 0) * alpha;
      spd = spd * (1 - alpha) + speedRatio * alpha;
      if (timeSec > 0) avgTime = avgTime * (1 - alpha) + timeSec * alpha;
      avgDiff = avgDiff * (1 - alpha) + diff * alpha;
    }
  }
  const cappedSpeed = Math.min(1, spd);
  return {
    score: Math.round(100 * (0.60 * acc + 0.25 * indep + 0.15 * cappedSpeed)),
    accuracy: Math.round(acc * 100),
    firstTryRate: Math.round(indep * 100),
    avgTimeSec: Math.round(avgTime),
    avgDifficulty: Math.round(avgDiff * 10) / 10
  };
}

function findTopicEntry(all, topic, discId) {
  const norm = normTopic(topic);
  if (!norm) return null;
  if (discId && all[topicKey(norm, discId)]) return all[topicKey(norm, discId)];
  if (!discId && all[norm]) return all[norm];
  const matches = Object.values(all).filter(m => m.normTopic === norm && (!discId || m.discId === discId));
  if (!matches.length && discId) {
    return Object.values(all).filter(m => m.normTopic === norm).sort((a, b) => b.updatedAt - a.updatedAt)[0] || null;
  }
  return matches.sort((a, b) => b.updatedAt - a.updatedAt)[0] || null;
}

function getTopicMastery(topic, discId = null) {
  if (!normTopic(topic)) return null;
  return findTopicEntry(store_mastery.topics, topic, discId);
}

function getAllMastery(discId = null) {
  return Object.values(store_mastery.topics)
    .filter(m => !discId || m.discId === discId)
    .sort((a, b) => a.score - b.score || b.updatedAt - a.updatedAt);
}

function updateTopicMastery({ topic, discId = null, score, attempts = 1, timeSec = 0, difficulty = null, sourceId = null }) {
  const norm = normTopic(topic);
  if (!norm) return null;
  const all = store_mastery.topics;
  const key = topicKey(norm, discId);
  const entry = all[key] || {
    key, topic: String(topic).trim(), normTopic: norm, discId: discId || null,
    history: [], totalChecks: 0, errorCount: 0, createdAt: Date.now()
  };
  const numScore = Math.min(1, Math.max(0, +score || 0));
  const numAttempts = Math.max(1, Math.round(+attempts) || 1);
  const numTime = Math.max(0, Math.round(+timeSec) || 0);
  entry.history = [...(entry.history || []), { score: numScore, attempts: numAttempts, timeSec: numTime, difficulty: difficulty != null ? +difficulty : null, at: Date.now(), sourceId: sourceId || null }].slice(-MASTERY_HISTORY_LIMIT);
  entry.totalChecks = (entry.totalChecks || 0) + 1;
  if (numScore < 1) entry.errorCount = (entry.errorCount || 0) + 1;
  Object.assign(entry, computeMastery(entry.history));
  entry.updatedAt = Date.now();
  all[key] = entry;
  store_mastery.topics = all;
  return entry;
}

function masteryLevelLabel(score) {
  if (score >= 85) return 'отличное владение';
  if (score >= 70) return 'уверенный уровень';
  if (score >= 40) return 'закрепление';
  return 'нужна проработка базы';
}

function getAdaptiveDifficulty(topic, discId = null) {
  const m = getTopicMastery(topic, discId);
  if (!m || !m.totalChecks) return 'normal';
  if (m.score < 40) return 'easy';
  if (m.score < 75) return 'normal';
  return 'hard';
}

function getMistakesForTopic(topic, discId = null, includeResolved = false) {
  const norm = normTopic(topic);
  return store_mistakes.entries.filter(m =>
    m.normTopic === norm && (!discId || m.discId === discId) && (includeResolved || !m.resolvedAt)
  );
}

function recordMistake({ topic, discId = null, discName = '', kind = 'task', question, options = null, correctAnswer = '', userAnswer = '', feedback = '', difficulty = null }) {
  const norm = normTopic(topic);
  const qNorm = normQuestion(question);
  if (!norm || !qNorm) return null;
  const now = Date.now();
  const entries = store_mistakes.entries;
  const existing = entries.find(m => m.normTopic === norm && m.qNorm === qNorm && (!discId || m.discId === discId));
  if (existing) {
    existing.userAnswer = String(userAnswer || '');
    if (feedback) existing.feedback = String(feedback);
    existing.lastAttemptAt = now;
    existing.errorCount = (existing.errorCount || 1) + 1;
    existing.srs = { stage: 0, reps: 0, dueAt: now + SRS_INTERVALS_MS[0] };
    existing.resolvedAt = null;
    store_mistakes.entries = entries;
    return existing;
  }
  const entry = {
    id: 'm' + now + '_' + Math.random().toString(36).slice(2, 6),
    topic: String(topic).trim(),
    normTopic: norm,
    qNorm,
    discId: discId || null,
    discName: discName || '',
    kind: kind || 'task',
    question: String(question || '').trim(),
    options: Array.isArray(options) ? options.map(String) : null,
    correctAnswer: String(correctAnswer || '').trim(),
    userAnswer: String(userAnswer || '').trim(),
    feedback: String(feedback || '').trim(),
    difficulty: difficulty != null ? +difficulty : null,
    createdAt: now,
    lastAttemptAt: now,
    errorCount: 1,
    srs: { stage: 0, reps: 0, dueAt: now + SRS_INTERVALS_MS[0] },
    resolvedAt: null
  };
  entries.unshift(entry);
  if (entries.length > MISTAKES_LIMIT) {
    const resolvedOld = entries.filter(m => m.resolvedAt).sort((a, b) => a.resolvedAt - b.resolvedAt);
    const dropIds = new Set(resolvedOld.slice(0, entries.length - MISTAKES_LIMIT).map(m => m.id));
    store_mistakes.entries = dropIds.size ? entries.filter(m => !dropIds.has(m.id)) : entries.slice(0, MISTAKES_LIMIT);
  } else {
    store_mistakes.entries = entries;
  }
  return entry;
}

function reviewMistake(id, isCorrect, { userAnswer, feedback } = {}) {
  const entries = store_mistakes.entries;
  const entry = entries.find(m => m.id === id);
  if (!entry) return null;
  const now = Date.now();
  const srs = entry.srs || { stage: 0, reps: 0, dueAt: now };
  if (isCorrect) {
    srs.stage = (srs.stage || 0) + 1;
    srs.reps = (srs.reps || 0) + 1;
    if (srs.stage >= SRS_MASTERED_STAGE) {
      entry.resolvedAt = now;
      srs.dueAt = null;
    } else {
      srs.dueAt = now + SRS_INTERVALS_MS[Math.min(srs.stage, SRS_INTERVALS_MS.length - 1)];
    }
    if (userAnswer !== undefined) entry.userAnswer = String(userAnswer);
  } else {
    srs.stage = 0;
    srs.reps = 0;
    srs.dueAt = now + SRS_INTERVALS_MS[0];
    entry.errorCount = (entry.errorCount || 1) + 1;
    entry.resolvedAt = null;
    if (userAnswer !== undefined) entry.userAnswer = String(userAnswer);
    if (feedback) entry.feedback = String(feedback);
  }
  entry.lastAttemptAt = now;
  entry.srs = srs;
  store_mistakes.entries = entries;
  if (typeof recordDailyCount === 'function') {
    try { recordDailyCount('review'); } catch { /* счётчик не должен ломать повторение */ }
  }
  if (isCorrect && typeof questEvent === 'function') {
    try { questEvent('srs_review', 1, { discId: entry.discId || null }); } catch { /* квесты не должны ломать повторение */ }
  }
  return entry;
}

function removeMistake(id) {
  store_mistakes.entries = store_mistakes.entries.filter(m => m.id !== id);
}

function removeTopicMastery(key) {
  if (!key) return;
  const all = store_mastery.topics;
  if (!Object.prototype.hasOwnProperty.call(all, key)) return;
  delete all[key];
  store_mastery.topics = all;
}

function removeDisciplineMastery(discId) {
  const all = store_mastery.topics;
  for (const key of Object.keys(all)) {
    if (all[key].discId === discId) delete all[key];
  }
  store_mastery.topics = all;
}

function removeDisciplineMistakes(discId) {
  store_mistakes.entries = store_mistakes.entries.filter(m => m.discId !== discId);
}

function removeTopicMistakes(topic, discId = null) {
  const norm = normTopic(topic);
  if (!norm) return;
  store_mistakes.entries = store_mistakes.entries.filter(m => !(m.normTopic === norm && (!discId || m.discId === discId)));
}

function removeTopicMasterySource(sourceId) {
  if (!sourceId) return;
  const all = store_mastery.topics;
  for (const key of Object.keys(all)) {
    const entry = all[key];
    if (!entry.history || !entry.history.length) continue;
    const before = entry.history.length;
    entry.history = entry.history.filter(h => h.sourceId !== sourceId);
    const removed = before - entry.history.length;
    if (!removed) continue;
    entry.totalChecks = Math.max(0, (entry.totalChecks || 0) - removed);
    entry.errorCount = entry.history.filter(h => (h.score || 0) < 1).length;
    Object.assign(entry, computeMastery(entry.history));
    entry.updatedAt = Date.now();
  }
  store_mastery.topics = all;
}

function getDueMistakes(now = Date.now()) {
  return store_mistakes.entries
    .filter(m => !m.resolvedAt && m.srs && Number.isFinite(m.srs.dueAt) && m.srs.dueAt <= now)
    .sort((a, b) => a.srs.dueAt - b.srs.dueAt);
}

function formatSrsInterval(ms) {
  if (ms == null) return 'отработана';
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `через ${mins} мин`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `через ${hours} ч`;
  const days = Math.round(hours / 24);
  return `через ${days} дн.`;
}

function buildAdaptivePrompt(topic, discId = null, { diffMin = 1, diffMax = 14 } = {}) {
  const m = getTopicMastery(topic, discId);
  const mistakes = getMistakesForTopic(topic, discId).slice(0, 4);
  if (!m && !mistakes.length) return '';
  const lines = ['\n\nАдаптация под ученика (по результатам его прошлых заданий и тестов):'];
  if (m && m.totalChecks) {
    lines.push(`- Мастерство по теме: ${m.score}/100 (${masteryLevelLabel(m.score)}). Точность последних ответов: ${m.accuracy}%, с первой попытки решено: ${m.firstTryRate}%, среднее время ответа: ${m.avgTimeSec} с.`);
    lines.push(`- Подбери сложность под уровень ученика: <40 — базовые задания на фундаментальные понятия, 40–74 — средние с постепенным усложнением, ≥75 — сложные и комбинированные. Задавай поле xp в диапазоне ${diffMin}–${diffMax} в соответствии с реальной трудностью.`);
  }
  if (mistakes.length) {
    lines.push('- Недавние ошибки ученика — обязательно проработай эти слабые места в новых заданиях (с другими формулировками, примерами и данными, не копируя вопросы дословно):');
    mistakes.forEach((mis, i) => {
      const ans = mis.kind === 'task'
        ? `ответ ученика «${mis.userAnswer.slice(0, 120)}», разбор: ${mis.feedback.slice(0, 180)}`
        : `ученик выбрал «${mis.userAnswer}», правильный ответ: «${mis.correctAnswer}»`;
      lines.push(`  ${i + 1}) ${mis.question.slice(0, 160)} — ${ans}`);
    });
  }
  return lines.join('\n');
}
