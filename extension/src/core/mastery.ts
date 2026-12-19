import {
  MASTERY_HISTORY_LIMIT,
  MISTAKES_LIMIT,
  computeMasteryFromHistory,
  normQuestion,
  normTopic
} from './storage';
import { MistakeEntry, TopicHistory, TopicMastery, TopicMasteryState } from './types';

export const SRS_INTERVALS_MS = [
  10 * 60 * 1000,
  24 * 60 * 60 * 1000,
  3 * 24 * 60 * 60 * 1000,
  7 * 24 * 60 * 60 * 1000,
  14 * 24 * 60 * 60 * 1000,
  30 * 24 * 60 * 60 * 1000
];
export const SRS_MASTERED_STAGE = 3;

export function topicKey(topic: string, discId: string | null = null): string {
  const norm = normTopic(topic);
  return discId ? `${discId}:${norm}` : norm;
}

export function computeMastery(history: TopicHistory[]): Pick<TopicMastery, 'score' | 'accuracy' | 'firstTryRate' | 'avgTimeSec' | 'avgDifficulty'> {
  return computeMasteryFromHistory(history);
}

export function getTopicMastery(state: TopicMasteryState, topic: string, discId: string | null = null): TopicMastery | null {
  const norm = normTopic(topic);
  if (!norm) return null;
  if (discId && state[topicKey(norm, discId)]) return state[topicKey(norm, discId)];
  if (!discId && state[norm]) return state[norm];
  const matches = Object.values(state).filter(entry => entry.normTopic === norm && (!discId || entry.discId === discId));
  if (!matches.length && discId) {
    return Object.values(state)
      .filter(entry => entry.normTopic === norm)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0] || null;
  }
  return matches.sort((a, b) => b.updatedAt - a.updatedAt)[0] || null;
}

export function getAllMastery(state: TopicMasteryState, discId: string | null = null): TopicMastery[] {
  return Object.values(state)
    .filter(entry => !discId || entry.discId === discId)
    .sort((a, b) => a.score - b.score || b.updatedAt - a.updatedAt);
}

export interface MasteryInput {
  topic: string;
  discId?: string | null;
  score: number;
  attempts?: number;
  timeSec?: number;
  difficulty?: number | null;
  sourceId?: string | null;
}

export function updateTopicMastery(
  state: TopicMasteryState,
  input: MasteryInput,
  now: number = Date.now()
): { state: TopicMasteryState; entry: TopicMastery | null } {
  const norm = normTopic(input.topic);
  if (!norm) return { state, entry: null };
  const discId = input.discId || null;
  const key = topicKey(norm, discId);
  const next: TopicMasteryState = { ...state };
  const entry: TopicMastery = next[key] ? { ...next[key], history: [...next[key].history] } : {
    key,
    topic: String(input.topic).trim(),
    normTopic: norm,
    discId,
    history: [],
    totalChecks: 0,
    errorCount: 0,
    createdAt: now,
    updatedAt: now,
    ...computeMasteryFromHistory([])
  };
  const score = Math.min(1, Math.max(0, Number(input.score) || 0));
  const attempts = Math.max(1, Math.round(Number(input.attempts) || 1));
  const timeSec = Math.max(0, Math.round(Number(input.timeSec) || 0));
  const difficulty = input.difficulty != null && Number.isFinite(Number(input.difficulty)) ? Number(input.difficulty) : null;
  entry.history = [...entry.history, {
    score,
    attempts,
    timeSec,
    difficulty,
    at: now,
    sourceId: input.sourceId || null
  }].slice(-MASTERY_HISTORY_LIMIT);
  entry.totalChecks = (entry.totalChecks || 0) + 1;
  if (score < 1) entry.errorCount = (entry.errorCount || 0) + 1;
  Object.assign(entry, computeMasteryFromHistory(entry.history));
  entry.updatedAt = now;
  next[key] = entry;
  return { state: next, entry };
}

export interface MistakeInput {
  topic: string;
  discId?: string | null;
  discName?: string;
  kind?: string;
  question: string;
  options?: string[] | null;
  correctAnswer?: string;
  userAnswer?: string;
  feedback?: string;
  difficulty?: number | null;
}

export function recordMistake(
  entries: MistakeEntry[],
  input: MistakeInput,
  now: number = Date.now()
): { entries: MistakeEntry[]; entry: MistakeEntry | null } {
  const norm = normTopic(input.topic);
  const questionNorm = normQuestion(input.question);
  if (!norm || !questionNorm) return { entries, entry: null };
  const next = entries.map(entry => ({ ...entry, srs: { ...entry.srs } }));
  const existing = next.find(entry =>
    entry.normTopic === norm &&
    entry.qNorm === questionNorm &&
    (!input.discId || entry.discId === input.discId)
  );
  if (existing) {
    existing.userAnswer = String(input.userAnswer || '');
    if (input.feedback) existing.feedback = String(input.feedback);
    existing.lastAttemptAt = now;
    existing.errorCount = (existing.errorCount || 1) + 1;
    existing.srs = { stage: 0, reps: 0, dueAt: now + SRS_INTERVALS_MS[0] };
    existing.resolvedAt = null;
    return { entries: next, entry: existing };
  }
  const entry: MistakeEntry = {
    id: `m${now}_${Math.random().toString(36).slice(2, 6)}`,
    topic: String(input.topic).trim(),
    normTopic: norm,
    qNorm: questionNorm,
    discId: input.discId || null,
    discName: input.discName || '',
    kind: input.kind || 'task',
    question: String(input.question || '').trim(),
    options: Array.isArray(input.options) ? input.options.map(String) : null,
    correctAnswer: String(input.correctAnswer || '').trim(),
    userAnswer: String(input.userAnswer || '').trim(),
    feedback: String(input.feedback || '').trim(),
    difficulty: input.difficulty != null && Number.isFinite(Number(input.difficulty)) ? Number(input.difficulty) : null,
    createdAt: now,
    lastAttemptAt: now,
    errorCount: 1,
    srs: { stage: 0, reps: 0, dueAt: now + SRS_INTERVALS_MS[0] },
    resolvedAt: null
  };
  next.unshift(entry);
  if (next.length > MISTAKES_LIMIT) {
    const resolvedOld = next
      .filter(item => item.resolvedAt)
      .sort((a, b) => (a.resolvedAt || 0) - (b.resolvedAt || 0));
    const drop = new Set(resolvedOld.slice(0, next.length - MISTAKES_LIMIT).map(item => item.id));
    return { entries: drop.size ? next.filter(item => !drop.has(item.id)) : next.slice(0, MISTAKES_LIMIT), entry };
  }
  return { entries: next, entry };
}

export function reviewMistake(
  entries: MistakeEntry[],
  id: string,
  isCorrect: boolean,
  patch: { userAnswer?: string; feedback?: string } = {},
  now: number = Date.now()
): { entries: MistakeEntry[]; entry: MistakeEntry | null } {
  const next = entries.map(entry => ({ ...entry, srs: { ...entry.srs } }));
  const entry = next.find(item => item.id === id);
  if (!entry) return { entries, entry: null };
  const srs = entry.srs;
  if (isCorrect) {
    srs.stage = (srs.stage || 0) + 1;
    srs.reps = (srs.reps || 0) + 1;
    if (srs.stage >= SRS_MASTERED_STAGE) {
      entry.resolvedAt = now;
      srs.dueAt = null;
    } else {
      srs.dueAt = now + SRS_INTERVALS_MS[Math.min(srs.stage, SRS_INTERVALS_MS.length - 1)];
    }
    if (patch.userAnswer !== undefined) entry.userAnswer = String(patch.userAnswer);
  } else {
    srs.stage = 0;
    srs.reps = 0;
    srs.dueAt = now + SRS_INTERVALS_MS[0];
    entry.errorCount = (entry.errorCount || 1) + 1;
    entry.resolvedAt = null;
    if (patch.userAnswer !== undefined) entry.userAnswer = String(patch.userAnswer);
    if (patch.feedback) entry.feedback = String(patch.feedback);
  }
  entry.lastAttemptAt = now;
  entry.srs = srs;
  return { entries: next, entry };
}

export function getMistakesForTopic(
  entries: MistakeEntry[],
  topic: string,
  discId: string | null = null,
  includeResolved = false
): MistakeEntry[] {
  const norm = normTopic(topic);
  return entries.filter(entry =>
    entry.normTopic === norm &&
    (!discId || entry.discId === discId) &&
    (includeResolved || !entry.resolvedAt)
  );
}

export function getDueMistakes(entries: MistakeEntry[], now: number = Date.now()): MistakeEntry[] {
  return entries
    .filter(entry => !entry.resolvedAt && entry.srs && Number.isFinite(entry.srs.dueAt) && Number(entry.srs.dueAt) <= now)
    .sort((a, b) => (Number(a.srs.dueAt) || 0) - (Number(b.srs.dueAt) || 0));
}

export function getAdaptiveDifficulty(state: TopicMasteryState, topic: string, discId: string | null = null): 'easy' | 'normal' | 'hard' {
  const mastery = getTopicMastery(state, topic, discId);
  if (!mastery || !mastery.totalChecks) return 'normal';
  if (mastery.score < 40) return 'easy';
  if (mastery.score < 75) return 'normal';
  return 'hard';
}

export function masteryLevelLabel(score: number): string {
  if (score >= 85) return 'отличное владение';
  if (score >= 70) return 'уверенный уровень';
  if (score >= 40) return 'закрепление';
  return 'нужна проработка базы';
}

export function formatSrsInterval(ms: number | null): string {
  if (ms == null) return 'отработана';
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `через ${mins} мин`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `через ${hours} ч`;
  return `через ${Math.round(hours / 24)} дн.`;
}

export function buildAdaptivePrompt(
  topic: string,
  state: TopicMasteryState,
  mistakes: MistakeEntry[],
  discId: string | null = null,
  options: { diffMin?: number; diffMax?: number } = {}
): string {
  const mastery = getTopicMastery(state, topic, discId);
  const active = getMistakesForTopic(mistakes, topic, discId).slice(0, 4);
  if (!mastery && !active.length) return '';
  const diffMin = options.diffMin ?? 1;
  const diffMax = options.diffMax ?? 14;
  const lines = ['\n\nАдаптация под ученика (по результатам его прошлых заданий и тестов):'];
  if (mastery && mastery.totalChecks) {
    lines.push(`- Мастерство по теме: ${mastery.score}/100 (${masteryLevelLabel(mastery.score)}). Точность последних ответов: ${mastery.accuracy}%, с первой попытки решено: ${mastery.firstTryRate}%, среднее время ответа: ${mastery.avgTimeSec} с.`);
    lines.push(`- Подбери сложность под уровень ученика: <40 — базовые задания на фундаментальные понятия, 40–74 — средние с постепенным усложнением, ≥75 — сложные и комбинированные. Задавай поле difficulty в диапазоне ${diffMin}–${diffMax} в соответствии с реальной трудностью.`);
  }
  if (active.length) {
    lines.push('- Недавние ошибки ученика — обязательно проработай эти слабые места в новых заданиях (с другими формулировками, примерами и данными, не копируя вопросы дословно):');
    active.forEach((mistake, index) => {
      const answer = mistake.kind === 'task'
        ? `ответ ученика «${String(mistake.userAnswer || '').slice(0, 120)}», разбор: ${String(mistake.feedback || '').slice(0, 180)}`
        : `ученик выбрал «${mistake.userAnswer}», правильный ответ: «${mistake.correctAnswer}»`;
      lines.push(`  ${index + 1}) ${mistake.question.slice(0, 160)} — ${answer}`);
    });
  }
  return lines.join('\n');
}