import { strict as assert } from 'assert';
import { defaultAchState } from '../../src/core/achievements';
import { dayKey, getWeekStart } from '../../src/core/calendar';
import { getQuests, questDayKey, questEvent, questRoll, questWeekKey, seededShuffle } from '../../src/core/quests';
import { QuestItem, QuestState } from '../../src/core/types';

const NOW = new Date(2026, 4, 10, 12, 0, 0).getTime();

function questItem(overrides: Partial<QuestItem> = {}): QuestItem {
  return {
    id: 'practice_5',
    type: 'practice_answer',
    target: 1,
    progress: 0,
    done: false,
    xp: 15,
    title: '5 ответов в практике',
    icon: 'pencil',
    nav: null,
    discId: null,
    match: null,
    xpGiven: false,
    ...overrides
  };
}

describe('quests', () => {
  it('ролл детерминирован и меняется при смене дня/недели', () => {
    assert.deepEqual(questRoll(NOW), questRoll(NOW));
    assert.equal(questDayKey(NOW), dayKey(NOW));
    assert.equal(questWeekKey(NOW), dayKey(getWeekStart(NOW, 1)));
    const nextDay = questRoll(NOW + 24 * 60 * 60 * 1000);
    assert.notDeepEqual(questRoll(NOW).daily.items.map(item => item.id), nextDay.daily.items.map(item => item.id));
  });

  it('seededShuffle стабилен для одной строки', () => {
    const pool = [1, 2, 3, 4, 5];
    assert.deepEqual(seededShuffle(pool, 'day'), seededShuffle(pool, 'day'));
    assert.deepEqual(pool, [1, 2, 3, 4, 5]);
  });

  it('начисляет XP один раз и сохраняет прогресс периода', () => {
    const quests: QuestState = {
      daily: { key: dayKey(NOW), items: [questItem()] },
      weekly: { key: dayKey(getWeekStart(NOW, 1)), items: [] }
    };
    const ach = defaultAchState();
    const first = questEvent(quests, ach, 'practice_answer', 1, {}, NOW);
    assert.ok(first.completed.some(item => item.id === 'practice_5'));
    assert.equal(first.quests.daily.items[0].progress, 1);
    assert.equal(first.quests.daily.items[0].done, true);
    assert.equal(first.ach.questXp, 15);
    const second = questEvent(first.quests, first.ach, 'practice_answer', 1, {}, NOW);
    assert.equal(second.completed.length, 0);
    assert.equal(second.ach.questXp, 15);
  });

  it('getQuests переролливает устаревший период', () => {
    const stale: QuestState = {
      daily: { key: '2000-01-01', items: [questItem({ done: true })] },
      weekly: { key: '2000-01-01', items: [] }
    };
    const fresh = getQuests(stale, NOW);
    assert.equal(fresh.daily.key, dayKey(NOW));
    assert.notEqual(fresh.daily.items[0].id, undefined);
    assert.equal(fresh.weekly.key, dayKey(getWeekStart(NOW, 1)));
  });
});