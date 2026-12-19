import { strict as assert } from 'assert';
import { defaultAchState, recordReviewAchievements } from '../../src/core/achievements';
import { dayKey, getWeekStart } from '../../src/core/calendar';
import { recordMistake, reviewMistake, updateTopicMastery } from '../../src/core/mastery';
import {
  mergeSyncDocuments,
  normalizeSyncDocument,
  syncDocumentFromState
} from '../../src/core/storage';
import { QuestState } from '../../src/core/types';

const T0 = Date.now() - 10_000;

describe('sync merge', () => {
  it('сливает историю мастерства и пересчитывает score', () => {
    const first = updateTopicMastery({}, {
      topic: 'Рекурсия', score: 1, attempts: 1, timeSec: 20, difficulty: 6
    }, T0);
    const second = updateTopicMastery({}, {
      topic: 'Рекурсия', score: 0, attempts: 2, timeSec: 100, difficulty: 8
    }, T0 + 1000);
    const merged = mergeSyncDocuments(
      syncDocumentFromState({ topic_mastery: first.state }, T0 + 1000),
      syncDocumentFromState({ topic_mastery: second.state }, T0 + 2000),
      'newest',
      T0 + 3000
    );
    const topics = merged.document.keys.topic_mastery?.value as Record<string, any>;
    const entry = Object.values(topics)[0];
    assert.equal(entry.history.length, 2);
    assert.equal(entry.totalChecks, 2);
    assert.ok(entry.score >= 0 && entry.score <= 100);
  });

  it('дедуплицирует usage и сохраняет кап/сортировку', () => {
    const entry = { ts: T0, role: 'chat', model: 'gpt-4o-mini', promptTokens: 10, completionTokens: 5, totalTokens: 15, costUsd: 0, estimated: false };
    const merged = mergeSyncDocuments(
      syncDocumentFromState({ usage_log: [entry] }, T0),
      syncDocumentFromState({ usage_log: [entry, { ...entry, ts: T0 + 1 }] }, T0 + 1),
      'newest',
      T0 + 2
    );
    const log = merged.document.keys.usage_log?.value as any[];
    assert.equal(log.length, 2);
    assert.equal(log[1].ts, T0 + 1);
  });

  it('сливает журнал ошибок по естественному ключу', () => {
    const first = recordMistake([], {
      topic: 'JOIN', question: 'Что делает LEFT JOIN?', userAnswer: 'только совпадения'
    }, T0);
    const second = recordMistake([], {
      topic: 'JOIN', question: 'Что делает LEFT JOIN?', userAnswer: 'все строки слева', feedback: 'Проверьте NULL'
    }, T0 + 1000);
    const merged = mergeSyncDocuments(
      syncDocumentFromState({ mistake_journal: first.entries }, T0),
      syncDocumentFromState({ mistake_journal: second.entries }, T0 + 1000),
      'newest',
      T0 + 2000
    );
    const entries = merged.document.keys.mistake_journal?.value as any[];
    assert.equal(entries.length, 1);
    assert.equal(entries[0].userAnswer, 'все строки слева');
    assert.equal(entries[0].errorCount, 1);
  });

  it('объединяет unlocked и counters достижений', () => {
    const left = defaultAchState();
    left.unlocked.code_first_review = T0;
    left.counters.codeReviews = 3;
    left.questXp = 10;
    const right = defaultAchState();
    right.unlocked.code_surgeon = T0 + 1;
    right.counters.codeReviews = 5;
    right.questXp = 20;
    const merged = mergeSyncDocuments(
      syncDocumentFromState({ ach_state: left }, T0),
      syncDocumentFromState({ ach_state: right }, T0 + 1),
      'newest',
      T0 + 2
    );
    const ach = merged.document.keys.ach_state?.value as any;
    assert.ok(ach.unlocked.code_first_review);
    assert.ok(ach.unlocked.code_surgeon);
    assert.equal(ach.counters.codeReviews, 5);
    assert.equal(ach.questXp, 20);
  });

  it('сливает прогресс квестов одного периода', () => {
    const now = T0;
    const quests: QuestState = {
      daily: {
        key: dayKey(now),
        items: [{ id: 'practice_5', type: 'practice_answer', target: 5, progress: 2, done: false, xp: 15, title: 'Практика', icon: 'pencil', nav: null, discId: null, match: null, xpGiven: false }]
      },
      weekly: { key: dayKey(getWeekStart(now, 1)), items: [] }
    };
    const other: QuestState = {
      daily: {
        key: dayKey(now),
        items: [{ ...quests.daily.items[0], progress: 4, done: false }]
      },
      weekly: { key: dayKey(getWeekStart(now, 1)), items: [] }
    };
    const merged = mergeSyncDocuments(
      syncDocumentFromState({ store_quests: quests }, now),
      syncDocumentFromState({ store_quests: other }, now),
      'newest',
      now
    );
    const value = merged.document.keys.store_quests?.value as QuestState;
    assert.equal(value.daily.items[0].progress, 4);
    assert.equal(value.daily.items[0].done, false);
  });

  it('уважает conflict strategy для бюджета', () => {
    const local = syncDocumentFromState({ usage_budget: { dayTokens: 10, monthTokens: 0, dayUsd: 0, monthUsd: 0, action: 'warn' } }, T0 + 10);
    const remote = syncDocumentFromState({ usage_budget: { dayTokens: 20, monthTokens: 0, dayUsd: 0, monthUsd: 0, action: 'block' } }, T0 + 20);
    const newest = mergeSyncDocuments(local, remote, 'newest').document.keys.usage_budget?.value as any;
    assert.equal(newest.dayTokens, 20);
    const preferVscode = mergeSyncDocuments(local, remote, 'prefer-vscode').document.keys.usage_budget?.value as any;
    assert.equal(preferVscode.dayTokens, 10);
  });

  it('нормализует битые ключи и значения', () => {
    const doc = normalizeSyncDocument({
      version: 1,
      keys: {
        mistake_journal: { value: [{ id: '', question: '' }, { id: 'ok', topic: 'T', question: 'Q' }], ts: 10 },
        usage_budget: { value: { dayTokens: -5, action: 'bad' }, ts: '20' },
        unknown_key: { value: 1, ts: 1 }
      }
    });
    assert.equal((doc.keys.mistake_journal?.value as any[]).length, 1);
    assert.equal((doc.keys.usage_budget?.value as any).dayTokens, 0);
    assert.equal((doc.keys.usage_budget?.value as any).action, 'warn');
    assert.equal((doc.keys as Record<string, unknown>).unknown_key, undefined);
  });

  it('записывает достижения за ревью идемпотентно', () => {
    let result = recordReviewAchievements(defaultAchState(), 0, T0);
    assert.equal(result.state.counters.codeReviews, 1);
    assert.equal(result.state.counters.codeCleanReviews, 1);
    assert.ok(result.state.unlocked.code_first_review);
    const again = recordReviewAchievements(result.state, 0, T0 + 1);
    assert.equal(again.state.unlocked.code_first_review, T0);
  });

  it('сохраняет id при повторном reviewMistake', () => {
    const created = recordMistake([], { topic: 'T', question: 'Q', userAnswer: 'bad' }, T0);
    const first = reviewMistake(created.entries, created.entry!.id, true, {}, T0 + 1000);
    assert.equal(first.entries[0].id, created.entry!.id);
    assert.equal(first.entries[0].srs.stage, 1);
  });

  it('сохраняет читаемые ключи Electron без потерь', () => {
    const doc = normalizeSyncDocument({
      version: 1,
      keys: {
        disciplines: {
          value: [{
            id: 'd1',
            name: 'D',
            settings: { lockStages: false },
            plan: { goal: 'g', items: [{ id: 'i1', title: 'T', lesson: { material: true }, materialText: 'конспект' }] },
            chat: [{ role: 'user', content: 'привет' }]
          }],
          ts: 1
        },
        calendar_settings: {
          value: { firstDayOfWeek: 0, showCompleted: false, workdays: [2, 3], defaultStageDays: 7, dayCapacity: 5, skipWeekendsInAuto: false, viewMode: 'month' },
          ts: 1
        },
        ach_state: {
          value: { ...defaultAchState(), images: { mindmapper: 'data:image/png;base64,AAA' } },
          ts: 1
        }
      }
    });
    const disc = (doc.keys.disciplines?.value as any[])[0];
    assert.equal(disc.settings.lockStages, false);
    assert.equal(disc.plan.items[0].lesson.material, true);
    assert.equal(disc.plan.items[0].materialText, 'конспект');
    assert.equal(disc.chat.length, 1);
    const cal = doc.keys.calendar_settings?.value as any;
    assert.equal(cal.defaultStageDays, 7);
    assert.equal(cal.dayCapacity, 5);
    assert.equal(cal.skipWeekendsInAuto, false);
    assert.equal(cal.viewMode, 'month');
    const ach = doc.keys.ach_state?.value as any;
    assert.equal(ach.images.mindmapper, 'data:image/png;base64,AAA');
  });

  it('объединяет тематические ачивки и картинки, не теряя прогресс', () => {
    const left = defaultAchState();
    left.thematic = {
      d1: {
        themes: [{ id: 'th0', title: 'JS', xp: 100, sources: { course: 100 }, locked: false }],
        bonus: [],
        reserve: 0,
        createdAt: 1000
      }
    };
    left.images = { old_ach: 'data:local' };
    const right = defaultAchState();
    right.thematic = {
      d1: {
        themes: [{ id: 'th0', title: 'JS', xp: 150, sources: { quest: 50 }, locked: false }],
        bonus: [{ id: 'b1', title: 'Bonus', unlocked: 123 }],
        reserve: 20,
        createdAt: 900
      }
    };
    right.images = { code_clean: 'data:remote' };
    const merged = mergeSyncDocuments(
      syncDocumentFromState({ ach_state: left }, T0),
      syncDocumentFromState({ ach_state: right }, T0 + 1),
      'newest',
      T0 + 2
    );
    const ach = merged.document.keys.ach_state?.value as any;
    assert.equal(ach.thematic.d1.themes[0].xp, 150);
    assert.equal(ach.thematic.d1.themes[0].sources.course, 100);
    assert.equal(ach.thematic.d1.themes[0].sources.quest, 50);
    assert.equal(ach.thematic.d1.bonus.length, 1);
    assert.equal(ach.thematic.d1.bonus[0].unlocked, 123);
    assert.equal(ach.images.old_ach, 'data:local');
    assert.equal(ach.images.code_clean, 'data:remote');
  });
});