import dayjs from 'dayjs';

export function expandWeeklyToMonthEnd(startDateKey: string): string[] {
  const start = dayjs(startDateKey, 'YYYY-MM-DD', true);
  if (!start.isValid()) {
    return [startDateKey];
  }
  const result: string[] = [];
  let cursor = start;
  const targetMonth = start.month();
  const targetYear = start.year();
  while (cursor.month() === targetMonth && cursor.year() === targetYear) {
    result.push(cursor.format('YYYY-MM-DD'));
    cursor = cursor.add(7, 'day');
  }
  return result;
}
