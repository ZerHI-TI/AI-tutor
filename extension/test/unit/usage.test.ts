import { strict as assert } from 'assert';
import { BudgetExceededError, checkBudget, getUsageStats, recordUsage, usageCost } from '../../src/core/usage';

const NOW = new Date(2026, 4, 10, 12, 0, 0).getTime();

describe('usage', () => {
  it('считает цену по MODEL_PRICES и override', () => {
    const base = usageCost(1_000_000, 1_000_000, 'gpt-4o-mini');
    assert.ok(Math.abs(base - 0.75) < 1e-9);
    const override = usageCost(1_000_000, 0, 'my-model', { 'my-model': { prompt: 2, completion: 0 } });
    assert.equal(override, 2);
  });

  it('записывает usage и агрегирует по локальным дням', () => {
    const first = recordUsage([], {
      ts: NOW,
      role: 'chat',
      model: 'gpt-4o-mini',
      promptTokens: 1000,
      completionTokens: 500
    }, {}, NOW);
    assert.ok(first.entry);
    assert.equal(first.entry?.totalTokens, 1500);
    assert.equal(first.entry?.estimated, false);
    const log = recordUsage(first.log, {
      ts: NOW - 24 * 60 * 60 * 1000,
      role: 'quiz',
      model: 'gpt-4o-mini',
      promptTokens: 100,
      completionTokens: 0
    }, {}, NOW).log;
    const day = getUsageStats(log, 'day', NOW);
    assert.equal(day.calls, 1);
    assert.equal(day.totalTokens, 1500);
    const week = getUsageStats(log, 'week', NOW);
    assert.equal(week.calls, 2);
  });

  it('возвращает ok/warn/block и BudgetExceededError', () => {
    const log = recordUsage([], { ts: NOW, role: 'chat', model: 'gpt-4o-mini', promptTokens: 100 }, {}, NOW).log;
    assert.equal(checkBudget(log, { dayTokens: 0, monthTokens: 0, dayUsd: 0, monthUsd: 0, action: 'warn' }, 'chat', NOW).level, 'ok');
    const warn = checkBudget(log, { dayTokens: 100, monthTokens: 0, dayUsd: 0, monthUsd: 0, action: 'warn' }, 'chat', NOW);
    assert.equal(warn.level, 'warn');
    assert.equal(warn.ok, true);
    const block = checkBudget(log, { dayTokens: 100, monthTokens: 0, dayUsd: 0, monthUsd: 0, action: 'block' }, 'chat', NOW);
    assert.equal(block.level, 'block');
    assert.equal(block.ok, false);
    const error = new BudgetExceededError(block);
    assert.equal(error.name, 'BudgetExceededError');
    assert.equal(error.period, 'day');
  });
});