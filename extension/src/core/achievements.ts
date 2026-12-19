import { EMPTY_ACH_STATE, sanitizeAchState } from './storage';
import { AchState, AchievementDef, PomodoroSession, TopicMasteryState } from './types';

export { sanitizeAchState };

export const THEME_LEVEL_XP = [0, 100, 300, 600];
export const LEVEL_NAMES = ['—', 'Новичок', 'Средний', 'Профессионал'];
export const RANKS = [
  { min: 0, name: 'Новичок' },
  { min: 500, name: 'Знаток' },
  { min: 1500, name: 'Мастер' },
  { min: 3000, name: 'Гуру' }
];

export const GENERIC_ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_disc', icon: 'book', name: 'Первый шаг', desc: 'Создать первую дисциплину' },
  { id: 'first_plan', icon: 'calendar', name: 'Маршрут построен', desc: 'Составить план обучения' },
  { id: 'planner', icon: 'calendar', name: 'Планировщик', desc: 'Впервые авто-распределить план по датам' },
  { id: 'steady_rhythm', icon: 'check', name: 'Ровный ритм', desc: 'Закрыть все этапы завершившейся недели' },
  { id: 'first_stage', icon: 'check', name: 'Первый этап', desc: 'Закрыть первый этап плана' },
  { id: 'first_exam', icon: 'award', name: 'Дипломированный', desc: 'Сдать итоговый экзамен по дисциплине' },
  { id: 'exams_3', icon: 'award', name: 'Коллекционер дипломов', desc: 'Сдать итоговые экзамены по 3 дисциплинам', counter: 'examsPassed', threshold: 3 },
  { id: 'perfect_stage', icon: 'target', name: 'Перфекционист', desc: 'Закрыть этап на 100% с первой попытки' },
  { id: 'plan_half', icon: 'activity', name: 'Экватор', desc: 'Закрыть половину этапов одной дисциплины' },
  { id: 'stages_10', icon: 'check', name: 'Десятка', desc: 'Закрыть 10 этапов суммарно', counter: 'stagesCompleted', threshold: 10 },
  { id: 'stages_25', icon: 'check', name: 'Марафонец', desc: 'Закрыть 25 этапов суммарно', counter: 'stagesCompleted', threshold: 25 },
  { id: 'discs_3', icon: 'layers', name: 'Многопрофильный', desc: 'Создать 3 дисциплины' },
  { id: 'materials_10', icon: 'book', name: 'Библиотекарь', desc: 'Изучить 10 сгенерированных конспектов', counter: 'materials', threshold: 10 },
  { id: 'cards_100', icon: 'layers', name: 'Карточный маг', desc: 'Повторить 100 флешкарт', counter: 'cardsReviewed', threshold: 100 },
  { id: 'streak_3', icon: 'flame', name: 'Разгон', desc: 'Заниматься 3 дня подряд' },
  { id: 'streak_7', icon: 'flame', name: 'Неделя огня', desc: 'Заниматься 7 дней подряд' },
  { id: 'streak_30', icon: 'flame', name: 'Месяц дисциплины', desc: 'Заниматься 30 дней подряд' },
  { id: 'msgs_50', icon: 'chat', name: 'Диалог с наставником', desc: 'Отправить тьютору 50 сообщений', counter: 'messages', threshold: 50 },
  { id: 'msgs_200', icon: 'chat', name: 'Приятель тьютора', desc: 'Отправить тьютору 200 сообщений', counter: 'messages', threshold: 200 },
  { id: 'tasks_25', icon: 'pencil', name: 'Решала', desc: 'Получить 25 принятых ИИ ответов на задания', counter: 'tasksAccepted', threshold: 25 },
  { id: 'tasks_100', icon: 'pencil', name: 'Гроссмейстер практики', desc: 'Получить 100 принятых ИИ ответов на задания', counter: 'tasksAccepted', threshold: 100 },
  { id: 'first_book', icon: 'library', name: 'Читальный зал', desc: 'Добавить первую книгу в разбор' },
  { id: 'book_done', icon: 'award', name: 'Книголюб', desc: 'Полностью разобрать книгу: все главы и итоговый тест' },
  { id: 'books_3', icon: 'library', name: 'Книжный червь', desc: 'Полностью разобрать 3 книги', counter: 'booksDone', threshold: 3 },
  { id: 'lang_first_word', icon: 'journal', name: 'Первое слово', desc: 'Добавить первое слово в языковой словарь', counter: 'langWords', threshold: 1 },
  { id: 'lang_words_50', icon: 'layers', name: 'Собирататель', desc: 'Накопить 50 слов и оборотов в языковом словаре', counter: 'langWords', threshold: 50 },
  { id: 'lang_words_200', icon: 'library', name: 'Лексикон', desc: 'Накопить 200 слов и оборотов в языковом словаре', counter: 'langWords', threshold: 200 },
  { id: 'lang_review_100', icon: 'graduation', name: 'Полиглот', desc: 'Повторить 100 языковых карточек', counter: 'langReviewed', threshold: 100 },
  { id: 'pomodoro_first', icon: 'clock', name: 'Первый помидор', desc: 'Завершить первую сессию фокуса', counter: 'pomodoroSessions', threshold: 1 },
  { id: 'pomodoro_flow', icon: 'flame', name: 'В потоке', desc: 'Завершить 10 сессий фокуса', counter: 'pomodoroSessions', threshold: 10 },
  { id: 'pomodoro_marathon', icon: 'target', name: 'Марафонец', desc: 'Набрать 600 минут фокуса суммарно', counter: 'pomodoroFocusMin', threshold: 600 },
  { id: 'pomodoro_streak', icon: 'check', name: 'Дисциплина', desc: '7 дней подряд с хотя бы одной сессией фокуса', counter: 'pomodoroStreak', threshold: 7 },
  { id: 'mindmapper', icon: 'mindmap', name: 'Картограф', desc: 'Построить первую карту понятий', counter: 'mindmapsBuilt', threshold: 1 },
  { id: 'night_owl', icon: 'clock', name: 'Ночной студент', desc: 'Заниматься с полуночи до 5 утра или начать фокус после 23:00', secret: true, hint: 'Когда город спит, а формулы — нет' },
  { id: 'early_bird', icon: 'flame', name: 'Ранняя пташка', desc: 'Заниматься с 5 до 7 утра или закрыть этап до 07:00', secret: true, hint: 'Пока петух не встал' },
  { id: 'weekend', icon: 'calendar', name: 'Выходной? Не слышал', desc: 'Заниматься и в субботу, и в воскресенье одной недели', secret: true, hint: 'Два дня, когда все отдыхают' },
  { id: 'clicker', icon: 'target', name: 'Щёлкунчик', desc: 'Кликнуть по логотипу 100 раз', secret: true, hint: 'Сто щелчков по одному месту' },
  { id: 'comeback', icon: 'refresh', name: 'Возвращение', desc: 'Вернуться к занятиям после перерыва от 7 дней', secret: true, hint: 'Неделя тишины — и снова здесь' },
  { id: 'marathoner_day', icon: 'clock', name: 'Семь помидоров', desc: 'Завершить 7 фокус-сессий за один день', secret: true, hint: 'Семь помидоров на одной тарелке' },
  { id: 'flawless_exam', icon: 'award', name: 'Без осечки', desc: 'Сдать итоговый экзамен на 100%', secret: true, hint: 'Экзамен без единой осечки' },
  { id: 'comeback_stage', icon: 'refresh', name: 'Снова в бой', desc: 'Закрыть просроченный этап', secret: true, hint: 'Вернулся — и сразу в бой' },
  { id: 'polyglot_week', icon: 'graduation', name: 'Семь дней — семь слов', desc: 'Повторять языковые карточки 7 дней подряд', secret: true, hint: 'Семь дней — семь слов' },
  { id: 'bookworm', icon: 'book', name: 'Три главы за вечер', desc: 'Закрыть 3 главы за один день', secret: true, hint: 'Три главы за вечер' },
  { id: 'deep_focus', icon: 'focus', name: 'Час тишины', desc: 'Провести сессию фокуса от 60 минут без пауз', secret: true, hint: 'Час без единого тика' },
  { id: 'daily_perfect', icon: 'target', name: 'Перфекционист дня', desc: 'Закрыть оба дневных квеста' },
  { id: 'returned', icon: 'refresh', name: 'Вернулся', desc: 'Вернуться после паузы или закрыть просроченный этап', xp: 20 },
  { id: 'code_first_review', icon: 'code', name: 'Первый коммит', desc: 'Провести первое ревью кода' },
  { id: 'code_clean', icon: 'check', name: 'Чистый код', desc: 'Пять ревью без замечаний', counter: 'codeCleanReviews', threshold: 5 },
  { id: 'code_surgeon', icon: 'target', name: 'Хирург', desc: 'Десять принятых решений подряд', counter: 'codeAcceptedStreak', threshold: 10 }
];

export function defaultAchState(): AchState {
  return {
    ...EMPTY_ACH_STATE,
    thematic: {},
    unlocked: {},
    projectAch: [],
    counters: { ...EMPTY_ACH_STATE.counters },
    events: []
  };
}

export function achievementDef(id: string): AchievementDef | undefined {
  return GENERIC_ACHIEVEMENTS.find(item => item.id === id);
}

function pushEvent(state: AchState, text: string, kind: string): void {
  state.events.unshift({ date: new Date().toLocaleString('ru-RU'), text, kind });
  state.events = state.events.slice(0, 100);
}

export interface UnlockResult {
  state: AchState;
  unlocked: boolean;
  def: AchievementDef | null;
}

export function unlockAchievement(state: AchState, id: string, now: number = Date.now()): UnlockResult {
  const next = sanitizeAchState(state);
  if (next.unlocked[id]) return { state: next, unlocked: false, def: achievementDef(id) || null };
  const def = achievementDef(id);
  if (!def) return { state: next, unlocked: false, def: null };
  next.unlocked[id] = now;
  pushEvent(next, `Получена ачивка «${def.name}»`, 'unlock');
  return { state: next, unlocked: true, def };
}

function achThreshold(def: AchievementDef): number {
  const threshold = Number(def.threshold);
  return Number.isFinite(threshold) && threshold > 0 ? threshold : 0;
}

export interface CounterResult {
  state: AchState;
  unlocked: UnlockResult[];
}

export function applyCounterAchievements(state: AchState, now: number = Date.now()): CounterResult {
  let current = sanitizeAchState(state);
  const unlocked: UnlockResult[] = [];
  for (const def of GENERIC_ACHIEVEMENTS) {
    if (!def.counter) continue;
    const threshold = achThreshold(def);
    if (!threshold) continue;
    if ((Number(current.counters[def.counter]) || 0) >= threshold) {
      const result = unlockAchievement(current, def.id, now);
      current = result.state;
      if (result.unlocked) unlocked.push(result);
    }
  }
  return { state: current, unlocked };
}

export function checkCounterAchievements(state: AchState, now: number = Date.now()): UnlockResult[] {
  return applyCounterAchievements(state, now).unlocked;
}

export function bumpCounter(state: AchState, name: string, amount = 1, now: number = Date.now()): CounterResult {
  const next = sanitizeAchState(state);
  const current = typeof next.counters[name] === 'number' ? Number(next.counters[name]) : 0;
  next.counters[name] = Math.max(0, current + Math.round(Number(amount) || 0));
  return applyCounterAchievements(next, now);
}

export function setCounter(state: AchState, name: string, value: number, now: number = Date.now()): CounterResult {
  const next = sanitizeAchState(state);
  next.counters[name] = Math.max(0, Math.round(Number(value) || 0));
  return applyCounterAchievements(next, now);
}

export function addQuestXP(state: AchState, amount: number): AchState {
  const add = Math.max(0, Math.round(Number(amount) || 0));
  if (!add) return sanitizeAchState(state);
  const next = sanitizeAchState(state);
  next.questXp = (Number(next.questXp) || 0) + add;
  pushEvent(next, `Квест: +${add} XP`, 'xp');
  return next;
}

export function addThemeXP(state: AchState, discId: string, match: number | 'all', amount: number, source: string): AchState {
  const next = sanitizeAchState(state);
  const theme = next.thematic[discId];
  if (!theme || !Array.isArray(theme.themes)) return next;
  let reserve = 0;
  for (const rawTheme of theme.themes as Array<Record<string, any>>) {
    const itemIdxs = Array.isArray(rawTheme.itemIdxs) ? rawTheme.itemIdxs : [];
    if (match !== 'all' && !itemIdxs.includes(match)) continue;
    rawTheme.sources = rawTheme.sources && typeof rawTheme.sources === 'object' ? rawTheme.sources : { course: 0, quest: 0, practice: 0 };
    rawTheme.sources[source] = (Number(rawTheme.sources[source]) || 0) + amount;
    if (rawTheme.locked) {
      reserve += amount;
      continue;
    }
    rawTheme.xp = (Number(rawTheme.xp) || 0) + amount;
  }
  if (reserve > 0) theme.reserve = (Number(theme.reserve) || 0) + reserve;
  return next;
}

export function recordReviewAchievements(state: AchState, findingCount: number, now: number = Date.now()): CounterResult {
  const next = sanitizeAchState(state);
  next.counters.codeReviews = (Number(next.counters.codeReviews) || 0) + 1;
  if (findingCount === 0) next.counters.codeCleanReviews = (Number(next.counters.codeCleanReviews) || 0) + 1;
  const counters = applyCounterAchievements(next, now);
  const first = unlockAchievement(counters.state, 'code_first_review', now);
  return {
    state: first.state,
    unlocked: first.unlocked ? [first, ...counters.unlocked] : counters.unlocked
  };
}

export function recordSolutionAchievements(state: AchState, accepted: boolean, now: number = Date.now()): CounterResult {
  const next = sanitizeAchState(state);
  if (accepted) {
    next.counters.codeAcceptedStreak = (Number(next.counters.codeAcceptedStreak) || 0) + 1;
    next.counters.tasksAccepted = (Number(next.counters.tasksAccepted) || 0) + 1;
  } else {
    next.counters.codeAcceptedStreak = 0;
  }
  return applyCounterAchievements(next, now);
}

export function focusAchievements(
  state: AchState,
  record: PomodoroSession,
  sessions: PomodoroSession[],
  now: number = Date.now()
): CounterResult {
  const next = sanitizeAchState(state);
  const unlocked: UnlockResult[] = [];
  const started = new Date(record.startedAt);
  if (Number.isFinite(started.getTime()) && started.getHours() >= 23) {
    const result = unlockAchievement(next, 'night_owl', now);
    if (result.unlocked) unlocked.push(result);
  }
  if (record.completed && record.actualSec >= 3600 && record.interruptions === 0) {
    const result = unlockAchievement(next, 'deep_focus', now);
    if (result.unlocked) unlocked.push(result);
  }
  if (record.mode === 'focus' && record.completed) {
    const day = new Date(record.startedAt);
    const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    const count = sessions.filter(item => {
      if (item.mode !== 'focus' || !item.completed) return false;
      const date = new Date(item.startedAt);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` === key;
    }).length;
    if (count >= 7) {
      const result = unlockAchievement(next, 'marathoner_day', now);
      if (result.unlocked) unlocked.push(result);
    }
  }
  return { state: next, unlocked };
}

export function getAchievementCollection(state: AchState): {
  unlocked: number;
  total: number;
  bySection: { generic: { unlocked: number; total: number }; thematic: { unlocked: number; total: number }; secret: { unlocked: number; total: number } };
  percent: number;
} {
  const current = sanitizeAchState(state);
  const genericDefs = GENERIC_ACHIEVEMENTS.filter(item => !item.secret);
  const secretDefs = GENERIC_ACHIEVEMENTS.filter(item => item.secret);
  const genericUnlocked = genericDefs.filter(item => current.unlocked[item.id]).length;
  const secretUnlocked = secretDefs.filter(item => current.unlocked[item.id]).length;
  let thematicTotal = 0;
  let thematicUnlocked = 0;
  for (const theme of Object.values(current.thematic)) {
    const record = theme as Record<string, any>;
    for (const item of Array.isArray(record.themes) ? record.themes : []) {
      thematicTotal++;
      if (Number(item.xp) >= 100) thematicUnlocked++;
    }
    for (const item of Array.isArray(record.bonus) ? record.bonus : []) {
      thematicTotal++;
      if (item.unlocked) thematicUnlocked++;
    }
  }
  thematicTotal += current.projectAch.length;
  thematicUnlocked += current.projectAch.length;
  const unlocked = genericUnlocked + thematicUnlocked + secretUnlocked;
  const total = genericDefs.length + thematicTotal + secretDefs.length;
  return {
    unlocked,
    total,
    bySection: {
      generic: { unlocked: genericUnlocked, total: genericDefs.length },
      thematic: { unlocked: thematicUnlocked, total: thematicTotal },
      secret: { unlocked: secretUnlocked, total: secretDefs.length }
    },
    percent: total ? Math.round(unlocked / total * 100) : 0
  };
}

export function totalXP(state: AchState, mastery?: TopicMasteryState): number {
  const current = sanitizeAchState(state);
  let xp = 0;
  for (const id of Object.keys(current.unlocked)) {
    const def = achievementDef(id);
    xp += def && Number.isFinite(Number(def.xp)) ? Number(def.xp) : 25;
  }
  for (const theme of Object.values(current.thematic)) {
    const record = theme as Record<string, any>;
    for (const item of Array.isArray(record.themes) ? record.themes : []) xp += Number(item.xp) || 0;
    for (const item of Array.isArray(record.bonus) ? record.bonus : []) if (item.unlocked) xp += 25;
  }
  xp += current.projectAch.length * 25;
  xp += Number(current.questXp) || 0;
  xp -= Number(current.xpPenalty) || 0;
  return Math.max(0, xp + (mastery ? 0 : 0));
}

export function rankInfo(xp: number): { name: string; next: { min: number; name: string } | null; pct: number } {
  let current = RANKS[0];
  let next: { min: number; name: string } | null = null;
  for (const rank of RANKS) {
    if (xp >= rank.min) current = rank;
    else {
      next = rank;
      break;
    }
  }
  return {
    name: current.name,
    next,
    pct: next ? Math.min(100, Math.round((xp - current.min) / (next.min - current.min) * 100)) : 100
  };
}