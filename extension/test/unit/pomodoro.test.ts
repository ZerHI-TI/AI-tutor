import { strict as assert } from 'assert';
import {
  applyPendingFreezes,
  getStreakState,
  mergePomodoroSettings,
  pomodoroDefaultState,
  pomodoroFinish,
  pomodoroPause,
  pomodoroRestore,
  pomodoroStart,
  pomodoroTick,
  pomodoroToggle,
  recomputeStreak
} from '../../src/core/pomodoro';
import { PomodoroSession, PomodoroStreak } from '../../src/core/types';

const T0 = new Date(2026, 4, 10, 10, 0, 0).getTime();
const SETTINGS = mergePomodoroSettings({ focusMin: 1, shortMin: 1, longMin: 1, longEvery: 2, autoStartBreak: false });

function session(id: string, startedAt: number, actualSec = 60): PomodoroSession {
  return {
    id,
    mode: 'focus',
    startedAt,
    endedAt: startedAt + actualSec * 1000,
    plannedSec: 60,
    actualSec,
    completed: true,
    interruptions: 0,
    label: null,
    discId: null,
    projectId: null,
    bookId: null
  };
}

describe('pomodoro', () => {
  it('запуск, пауза, продолжение и завершение', () => {
    let state = pomodoroStart(pomodoroDefaultState(SETTINGS), SETTINGS, { label: 'Файл' }, T0);
    assert.equal(state.status, 'running');
    assert.equal(state.endsAt, T0 + 60000);
    state = pomodoroPause(state, T0 + 30000);
    assert.equal(state.status, 'paused');
    assert.equal(state.remainingSec, 30);
    state = pomodoroToggle(state, SETTINGS, T0 + 31000);
    assert.equal(state.status, 'running');
    const finished = pomodoroFinish(state, SETTINGS, T0 + 61000);
    assert.ok(finished.session);
    assert.equal(finished.session?.completed, true);
    assert.equal(finished.state.status, 'idle');
    assert.equal(finished.nextMode, 'short');
  });

  it('тик не создаёт вторую сессию', () => {
    const state = pomodoroStart(pomodoroDefaultState(SETTINGS), SETTINGS, {}, T0);
    const first = pomodoroTick(state, SETTINGS, T0 + 60000);
    assert.ok(first.session);
    const second = pomodoroTick(first.state, SETTINGS, T0 + 61000);
    assert.equal(second.session, null);
  });

  it('восстанавливает просроченную сессию как завершённую', () => {
    const raw = {
      status: 'running',
      mode: 'focus',
      plannedSec: 600,
      remainingSec: 100,
      endsAt: T0 - 1000,
      startedAt: T0 - 601000,
      cycleIndex: 0,
      ctx: { label: 'Ночь' },
      interruptions: 0
    };
    const restored = pomodoroRestore(raw, SETTINGS, T0);
    assert.equal(restored.restored, true);
    assert.equal(restored.completed, true);
    assert.equal(restored.state.status, 'idle');
    assert.equal(restored.session?.actualSec, 600);
  });

  it('считает серию и заморозки', () => {
    const sessions = [session('a', T0), session('b', T0 + 86400000), session('c', T0 + 2 * 86400000)];
    const streak = recomputeStreak(sessions, { current: 0, best: 0, lastDay: null, freezes: { used: [] }, returnSeenFor: null }, SETTINGS, T0 + 2 * 86400000);
    assert.equal(streak.current, 3);
    assert.equal(streak.best, 3);

    const frozen = applyPendingFreezes(
      { current: 1, best: 1, lastDay: '2026-05-10', freezes: { used: [] }, returnSeenFor: null },
      new Set(['2026-05-10', '2026-05-12']),
      '2026-05-12',
      2
    );
    assert.equal(frozen.applied, 1);
    assert.deepEqual(frozen.state.freezes.used, ['2026-05-11']);
  });

  it('getStreakState отдаёт остаток заморозок', () => {
    const sessions = [session('a', T0)];
    const prev: PomodoroStreak = { current: 1, best: 1, lastDay: '2026-05-10', freezes: { used: [] }, returnSeenFor: null };
    const state = getStreakState(sessions, prev, SETTINGS, T0);
    assert.equal(state.current, 1);
    assert.equal(state.todayActive, true);
    assert.equal(state.freezesTotal, 2);
  });
});