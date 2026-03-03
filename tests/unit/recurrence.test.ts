import { describe, expect, it } from 'vitest';
import { expandWeeklyToMonthEnd } from '../../src/lib/recurrence';

describe('expandWeeklyToMonthEnd', () => {
  it('expands weekly dates within month only', () => {
    expect(expandWeeklyToMonthEnd('2026-03-04')).toEqual([
      '2026-03-04',
      '2026-03-11',
      '2026-03-18',
      '2026-03-25',
    ]);
  });

  it('keeps single date if next week crosses month', () => {
    expect(expandWeeklyToMonthEnd('2026-03-30')).toEqual(['2026-03-30']);
  });
});
