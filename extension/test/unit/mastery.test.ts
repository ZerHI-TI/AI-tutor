import { strict as assert } from 'assert';
import {
  SRS_INTERVALS_MS,
  computeMastery,
  getDueMistakes,
  recordMistake,
  reviewMistake,
  updateTopicMastery
} from '../../src/core/mastery';
import { TopicMasteryState } from '../../src/core/types';

const NOW = new Date(2026, 4, 10, 12, 0, 0).getTime();

describe('mastery', () => {
  it('считает скользящее среднее 60/25/15', () => {
    const perfect = computeMastery([{ score: 1, attempts: 1, timeSec: 30, difficulty: 6, at: NOW, sourceId: null }]);
    assert.equal(perfect.score, 100);
    assert.equal(perfect.firstTryRate, 100);
    const zero = computeMastery([{ score: 0, attempts: 2, timeSec: 300, difficulty: 12, at: NOW, sourceId: null }]);
    assert.ok(zero.score < 10);
  });

  it('обновляет историю и капит её 20 записями', () => {
    let state: TopicMasteryState = {};
    for (let index = 0; index < 25; index++) {
      const result = updateTopicMastery(state, {
        topic: 'Рекурсия',
        score: index % 2 ? 1 : 0,
        attempts: index % 2 ? 1 : 2,
        timeSec: 30,
        difficulty: 6
      }, NOW + index);
      state = result.state;
    }
    const entry = Object.values(state)[0];
    assert.equal(entry.history.length, 20);
    assert.equal(entry.totalChecks, 25);
  });

  it('SRS: 10 минут → 1 день → 3 дня → отработана', () => {
    const created = recordMistake([], {
      topic: 'SQL JOIN',
      question: 'Что вернёт LEFT JOIN?',
      userAnswer: 'только совпадения',
      feedback: 'LEFT JOIN сохраняет строки слева'
    }, NOW);
    assert.ok(created.entry);
    assert.equal(created.entry?.srs.dueAt, NOW + SRS_INTERVALS_MS[0]);
    let entries = created.entries;
    let result = reviewMistake(entries, created.entry!.id, true, {}, NOW + 10 * 60 * 1000);
    entries = result.entries;
    assert.equal(result.entry?.srs.stage, 1);
    assert.equal(result.entry?.srs.dueAt, NOW + 10 * 60 * 1000 + SRS_INTERVALS_MS[1]);
    result = reviewMistake(entries, created.entry!.id, true, {}, NOW + 2 * 24 * 60 * 60 * 1000);
    entries = result.entries;
    assert.equal(result.entry?.srs.stage, 2);
    result = reviewMistake(entries, created.entry!.id, true, {}, NOW + 5 * 24 * 60 * 60 * 1000);
    assert.equal(result.entry?.srs.stage, 3);
    assert.ok(result.entry?.resolvedAt);
    assert.equal(result.entry?.srs.dueAt, null);
  });

  it('дубликат тема+вопрос сбрасывает SRS и обновляет запись', () => {
    const first = recordMistake([], { topic: 'Массивы', question: 'Сложность доступа?', userAnswer: 'O(n)' }, NOW);
    const second = recordMistake(first.entries, { topic: 'Массивы', question: 'Сложность доступа?', userAnswer: 'O(1)', feedback: 'Индекс' }, NOW + 1000);
    assert.equal(second.entries.length, 1);
    assert.equal(second.entry?.errorCount, 2);
    assert.equal(second.entry?.srs.stage, 0);
    assert.equal(second.entry?.srs.dueAt, NOW + 1000 + SRS_INTERVALS_MS[0]);
  });

  it('возвращает только просроченные ошибки', () => {
    const result = recordMistake([], { topic: 'Тест', question: 'Вопрос', userAnswer: 'нет' }, NOW);
    assert.equal(getDueMistakes(result.entries, NOW + 1000).length, 0);
    assert.equal(getDueMistakes(result.entries, NOW + SRS_INTERVALS_MS[0]).length, 1);
  });
});