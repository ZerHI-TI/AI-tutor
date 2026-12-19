import { CodeTask, ReviewIssue, SolutionReview } from './types';

export function asStr(value: unknown): string {
  return (typeof value === 'string' ? value : value == null ? '' : String(value)).trim();
}

export function validateQuestions(data: unknown): Array<{ q: string; options: string[]; correct: number; explanation: string }> {
  const source = data && typeof data === 'object' ? data as Record<string, unknown> : {};
  const questions = Array.isArray(source.questions) ? source.questions : [];
  return questions.map(raw => {
    const item = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
    const options = (Array.isArray(item.options) ? item.options : []).map(asStr).filter(Boolean);
    const correct = Math.trunc(Number(item.correct));
    return {
      q: asStr(item.q),
      options,
      correct,
      explanation: asStr(item.explanation)
    };
  }).filter(item => item.q && item.options.length >= 2 && Number.isInteger(item.correct) && item.correct >= 0 && item.correct < item.options.length);
}

export function validateCards(data: unknown): Array<{ front: string; back: string }> {
  const source = data && typeof data === 'object' ? data as Record<string, unknown> : {};
  const cards = Array.isArray(source.cards) ? source.cards : [];
  return cards.map(raw => {
    const item = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
    return { front: asStr(item.front), back: asStr(item.back) };
  }).filter(item => item.front && item.back);
}

export function validateTasks(data: unknown, range?: { min: number; max: number }): Array<{ id: string; question: string; answer: string; xp: number }> {
  const source = data && typeof data === 'object' ? data as Record<string, unknown> : {};
  const tasks = Array.isArray(source.tasks) ? source.tasks : [];
  return tasks.map(raw => {
    const item = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
    let xp = Math.round(Number(item.xp)) || (range ? range.min : 1);
    if (range) xp = Math.min(range.max, Math.max(range.min, xp));
    return {
      id: `t${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      question: asStr(item.question),
      answer: asStr(item.answer),
      xp
    };
  }).filter(item => item.question && item.answer);
}

export const LANG_TYPES = ['word', 'phrase', 'idiom', 'collocation'];
export const LANG_CONFIDENCES = ['verified', 'generated', 'check'];

export function validateLangEntries(data: unknown): Array<{ term: string; translation: string; type: string; note: string; confidence: string }> {
  const source = data && typeof data === 'object' ? data as Record<string, unknown> : {};
  const entries = Array.isArray(source.entries) ? source.entries : [];
  return entries.map(raw => {
    const item = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
    return {
      term: asStr(item.term),
      translation: asStr(item.translation),
      type: LANG_TYPES.includes(String(item.type)) ? String(item.type) : 'word',
      note: asStr(item.note),
      confidence: LANG_CONFIDENCES.includes(String(item.confidence)) ? String(item.confidence) : 'check'
    };
  }).filter(item => item.term && item.translation);
}

export function validateCodeTask(data: unknown, fallback?: Partial<CodeTask>): CodeTask | null {
  const source = data && typeof data === 'object' ? data as Record<string, unknown> : {};
  const nested = source.task && typeof source.task === 'object' ? source.task as Record<string, unknown> : source;
  const question = asStr(nested.question) || asStr(nested.prompt) || asStr(nested.description);
  if (!question) return null;
  const language = asStr(nested.language) || fallback?.language || 'text';
  return {
    title: asStr(nested.title) || fallback?.title || 'Практика',
    question,
    language,
    starterCode: asStr(nested.starterCode) || asStr(nested.starter_code) || fallback?.starterCode || '',
    tests: asStr(nested.tests) || fallback?.tests || '',
    difficulty: Math.min(14, Math.max(1, Math.round(Number(nested.difficulty) || fallback?.difficulty || 6)))
  };
}

function normalizeIssue(raw: unknown): ReviewIssue | null {
  const item = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const message = asStr(item.message) || asStr(item.text) || asStr(item.summary);
  if (!message) return null;
  const line = Number(item.line);
  const severity = item.severity === 'error' || item.severity === 'warning' ? item.severity : 'info';
  return { line: Number.isFinite(line) && line > 0 ? Math.round(line) : null, severity, message };
}

export function validateSolution(data: unknown): SolutionReview | null {
  const source = data && typeof data === 'object' ? data as Record<string, unknown> : {};
  const accepted = !!source.accepted;
  const score = Math.min(1, Math.max(0, Number(source.score) || (accepted ? 1 : 0)));
  const summary = asStr(source.summary) || asStr(source.feedback);
  if (!summary && !Array.isArray(source.issues)) return null;
  return {
    accepted,
    score,
    summary,
    issues: (Array.isArray(source.issues) ? source.issues : []).map(normalizeIssue).filter((issue): issue is ReviewIssue => !!issue)
  };
}

export function validateFileReview(data: unknown): { summary: string; issues: ReviewIssue[]; findingCount: number } | null {
  const source = data && typeof data === 'object' ? data as Record<string, unknown> : {};
  const summary = asStr(source.summary);
  const issues = (Array.isArray(source.issues) ? source.issues : []).map(normalizeIssue).filter((issue): issue is ReviewIssue => !!issue);
  if (!summary && !issues.length) return null;
  return { summary, issues, findingCount: issues.length };
}

export function parseReviewFindingCount(markdown: string): number {
  const match = String(markdown || '').match(/(?:ИТОГО\s+ЗАМЕЧАНИЙ|FINDINGS)\s*:\s*(\d+)/i);
  if (match) return Math.max(0, Number(match[1]) || 0);
  const headings = String(markdown || '').match(/^#{2,4}\s+(?:Строка|Line)\s+\d+/gim);
  return headings ? headings.length : 0;
}