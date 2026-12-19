import { strict as assert } from 'assert';
import { addDays, computeXpPenalty, dayKey, getWeekStart, parseDayKey } from '../../src/core/calendar';
import { Discipline } from '../../src/core/types';

describe('calendar', () => {
  it('использует локальные дни и корректно считает неделю', () => {
    const date = new Date(2026, 4, 10, 23, 30);
    assert.equal(dayKey(date), '2026-05-10');
    assert.equal(dayKey(parseDayKey('2026-02-30')), '');
    const week = getWeekStart(date, 1);
    assert.equal(dayKey(week), '2026-05-04');
    assert.equal(dayKey(addDays(date, 1)), '2026-05-11');
  });

  it('пересчитывает штраф по текущим просрочкам', () => {
    const now = new Date(2026, 4, 10, 12).getTime();
    const disciplines: Discipline[] = [{
      id: 'd1',
      name: 'Тест',
      plan: {
        items: [
          { id: 'a', title: 'Просрочен', dueDate: new Date(2026, 4, 8, 23, 59).getTime(), status: 'pending' },
          { id: 'b', title: 'Сегодня', dueDate: new Date(2026, 4, 10, 23, 59).getTime(), status: 'pending' },
          { id: 'c', title: 'Готов', dueDate: new Date(2026, 4, 1, 23, 59).getTime(), status: 'done' }
        ]
      }
    }];
    const result = computeXpPenalty(disciplines, now);
    assert.equal(result.count, 1);
    assert.equal(result.penalty, 15);
    assert.equal(result.list[0].stageId, 'a');
  });
});