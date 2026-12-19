import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  defaultAchState,
  recordReviewAchievements,
  recordSolutionAchievements
} from '../../src/core/achievements';
import { recordMistake, reviewMistake, updateTopicMastery } from '../../src/core/mastery';
import { getQuests, questEvent } from '../../src/core/quests';
import { syncDocumentFromState } from '../../src/core/storage';
import { recordUsage } from '../../src/core/usage';

describe('e2e', () => {
  it('ошибка → ревью → решение → SRS → достижение → sync → импорт в Electron', () => {
    const now = Date.now();
    let ach = defaultAchState();

    const review = recordReviewAchievements(ach, 0, now);
    ach = review.state;
    assert.ok(review.unlocked.some(item => item.def && item.def.id === 'code_first_review'));
    assert.strictEqual(ach.counters.codeCleanReviews, 1);

    const rejected = recordSolutionAchievements(ach, false, now + 1);
    ach = rejected.state;
    assert.strictEqual(ach.counters.codeAcceptedStreak, 0);

    let mastery = updateTopicMastery({}, { topic: 'Замыкания', score: 0, attempts: 2, timeSec: 180, difficulty: 5, sourceId: 'e2e' }, now + 2).state;
    const recorded = recordMistake([], {
      topic: 'Замыкания',
      question: 'Что выведет функция-счётчик?',
      userAnswer: '0 0',
      feedback: 'Замыкание сохраняет состояние — будет 1 2',
      difficulty: 5
    }, now + 3);
    assert.ok(recorded.entry);
    let mistakes = recorded.entries;

    for (let i = 0; i < 10; i++) {
      ach = recordSolutionAchievements(ach, true, now + 10 + i).state;
    }
    assert.ok(ach.unlocked.code_surgeon, 'после 10 принятых решений открывается «Хирург»');
    mastery = updateTopicMastery(mastery, { topic: 'Замыкания', score: 1, attempts: 1, timeSec: 60, difficulty: 5, sourceId: 'e2e' }, now + 30).state;

    const mistakeId = mistakes[0].id;
    for (let i = 0; i < 3; i++) {
      mistakes = reviewMistake(mistakes, mistakeId, true, {}, now + 40 + i).entries;
    }
    assert.ok(mistakes[0].resolvedAt, 'три верных ответа закрывают ошибку');

    const emptyQuests = { daily: { key: '', items: [] }, weekly: { key: '', items: [] } };
    const rolled = getQuests(emptyQuests, now);
    const quest = rolled.daily.items[0];
    assert.ok(quest);
    const afterQuest = questEvent(rolled, ach, quest.type, quest.target, {}, now + 50);
    assert.ok(afterQuest.completed.length >= 1);
    assert.ok(afterQuest.xpAdded > 0);
    ach = afterQuest.ach;
    const quests = afterQuest.quests;

    const usage = recordUsage([], {
      role: 'codeReview',
      model: 'gpt-4o-mini',
      promptTokens: 300,
      completionTokens: 120,
      estimated: false
    }, {}, now + 60);
    assert.ok(usage.entry);

    const doc = syncDocumentFromState({
      topic_mastery: mastery,
      mistake_journal: mistakes,
      usage_log: usage.log,
      ach_state: ach,
      store_quests: quests,
      activity: { [new Date(now).toISOString().slice(0, 10)]: { count: 2, focusSec: 300 } }
    }, now + 70);

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-tutor-e2e-'));
    const syncFile = path.join(dir, 'sync.json');
    fs.writeFileSync(syncFile, JSON.stringify(doc, null, 2), 'utf8');

    try {
      const harnessPath = path.resolve(__dirname, '../../../../tests/harness');
      const { createApp } = require(harnessPath);
      const ctx = createApp();
      ctx.window.localStorage.setItem('api_key', 'sk-e2e-secret');
      const imported = JSON.parse(fs.readFileSync(syncFile, 'utf8'));
      ctx.app.applySyncDocument(imported);

      assert.strictEqual(ctx.window.localStorage.getItem('api_key'), 'sk-e2e-secret');
      assert.ok(ctx.app.getTopicMastery('Замыкания'), 'мастерство попало в Electron');
      assert.strictEqual(ctx.app.store_mistakes.entries.length, 1);
      assert.ok(ctx.app.store_mistakes.entries[0].resolvedAt);
      assert.ok(ctx.app.getAch().unlocked.code_surgeon);
      assert.ok(ctx.app.getAch().unlocked.code_first_review);
      assert.ok(ctx.app.getUsageLog().some((entry: { role: string }) => entry.role === 'codeReview'));
      const electronQuests = ctx.app.getQuests();
      assert.ok(electronQuests.daily.items.some((item: { done: boolean; xpGiven: boolean }) => item.done && item.xpGiven));
      assert.ok(!fs.readFileSync(syncFile, 'utf8').includes('sk-e2e-secret'));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
