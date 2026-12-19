import { strict as assert } from 'assert';
import { dayKey } from '../../src/core/calendar';
import { PROVIDER_PRESETS } from '../../src/core/net';
import { POMODORO_DEFAULTS, pomodoroDefaultState, pomodoroStreakDefaults } from '../../src/core/pomodoro';
import { MistakeEntry, UsageEntry } from '../../src/core/types';
import { buildHomeState } from '../../src/ui/home-state';

const NOW = new Date(2026, 4, 10, 12, 0, 0).getTime();

function mistake(overrides: Partial<MistakeEntry> = {}): MistakeEntry {
  return {
    id: 'm1',
    topic: 'Рекурсия',
    normTopic: 'рекурсия',
    qNorm: 'q',
    discId: null,
    discName: 'Алгоритмы',
    kind: 'task',
    question: 'Что выведет функция-счётчик?',
    options: null,
    correctAnswer: '1 2',
    userAnswer: '0 0',
    feedback: 'Замыкание сохраняет состояние',
    difficulty: 5,
    createdAt: NOW - 1000,
    lastAttemptAt: NOW - 500,
    errorCount: 2,
    srs: { stage: 1, reps: 1, dueAt: NOW - 60000 },
    resolvedAt: null,
    ...overrides
  };
}

const usage: UsageEntry = {
  ts: NOW,
  role: 'codeReview',
  model: 'gpt-4o-mini',
  promptTokens: 100,
  completionTokens: 50,
  totalTokens: 150,
  costUsd: 0.012,
  estimated: false
};

function state(overrides: { pomodoro?: ReturnType<typeof pomodoroDefaultState>; mistakes?: MistakeEntry[] } = {}) {
  return buildHomeState({
    now: NOW,
    ai: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', hasApiKey: true },
    sync: { label: '.ai-tutor/sync.json', enabled: true },
    pomodoro: overrides.pomodoro || pomodoroDefaultState(POMODORO_DEFAULTS),
    pomodoroSettings: POMODORO_DEFAULTS,
    sessions: [],
    streak: pomodoroStreakDefaults(),
    mistakes: overrides.mistakes || [mistake()],
    activity: { [dayKey(NOW)]: { count: 3, focusSec: 1800 } },
    usageLog: [usage],
    unlockedAchievements: 3,
    presets: PROVIDER_PRESETS
  });
}

describe('home-state', () => {
  it('собирает ошибки, фокус и расход', () => {
    const result = state();
    assert.equal(result.ai.provider, 'DeepSeek');
    assert.equal(result.mistakes.due, 1);
    assert.equal(result.mistakes.total, 1);
    assert.equal(result.mistakes.items[0].due, true);
    assert.equal(result.mistakes.items[0].dueLabel, 'пора повторить');
    assert.equal(result.mistakes.items[0].errorCount, 2);
    assert.equal(result.progress.days.length, 14);
    assert.equal(result.progress.days[13].focusMin, 30);
    assert.equal(result.progress.focusTodayLabel, '30 мин');
    assert.equal(result.progress.tokensLabel, '150');
    assert.equal(result.progress.costLabel, '$0.012');
    assert.equal(result.progress.achievements, 3);
    assert.equal(result.pomodoro.todayFocusMin, 30);
    assert.equal(result.pomodoro.goalPercent, 33);
  });

  it('не считает отработанные ошибки активными', () => {
    const result = state({ mistakes: [mistake({ resolvedAt: NOW })] });
    assert.equal(result.mistakes.due, 0);
    assert.equal(result.mistakes.total, 0);
    assert.equal(result.mistakes.items.length, 0);
  });

  it('пересчитывает остаток запущенного таймера', () => {
    const running = {
      ...pomodoroDefaultState(POMODORO_DEFAULTS),
      status: 'running' as const,
      endsAt: NOW + 60000,
      remainingSec: 1500
    };
    const result = state({ pomodoro: running });
    assert.equal(result.pomodoro.remainingSec, 60);
    assert.equal(result.pomodoro.status, 'running');
    assert.equal(result.pomodoro.plannedSec, 1500);
  });
});