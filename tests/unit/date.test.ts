import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';
import { formatMonthTitle, getMonthGrid, toDateKey, withinMonth } from '../../src/lib/date';

describe('date utils', () => {
  it('formats date key', () => {
    expect(toDateKey('2026-03-02')).toBe('2026-03-02');
  });

  it('builds fixed 42-day grid starting from monday', () => {
    const grid = getMonthGrid(dayjs('2026-03-01'));
    expect(grid).toHaveLength(42);
    expect(grid[0].format('YYYY-MM-DD')).toBe('2026-02-23');
    expect(grid[41].format('YYYY-MM-DD')).toBe('2026-04-05');
  });

  it('checks month containment and title', () => {
    const month = dayjs('2026-03-01');
    expect(formatMonthTitle(month)).toBe('2026 年 3 月');
    expect(withinMonth(dayjs('2026-03-20'), month)).toBe(true);
    expect(withinMonth(dayjs('2026-04-01'), month)).toBe(false);
  });
});
