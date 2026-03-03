import dayjs, { Dayjs } from 'dayjs';

export const WEEKDAY_LABELS = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];

export function toDateKey(value: Dayjs | Date | string): string {
  return dayjs(value).format('YYYY-MM-DD');
}

export function getMonthGrid(month: Dayjs): Dayjs[] {
  const monthStart = month.startOf('month');
  const startOffset = (monthStart.day() + 6) % 7;
  const gridStart = monthStart.subtract(startOffset, 'day');
  return Array.from({ length: 42 }, (_, index) => gridStart.add(index, 'day'));
}

export function getWeekDays(anchor: Dayjs): Dayjs[] {
  const startOffset = (anchor.day() + 6) % 7;
  const weekStart = anchor.startOf('day').subtract(startOffset, 'day');
  return Array.from({ length: 7 }, (_, index) => weekStart.add(index, 'day'));
}

export function formatMonthTitle(month: Dayjs): string {
  return month.format('YYYY 年 M 月');
}

export function formatWeekTitle(anchor: Dayjs): string {
  const weekDays = getWeekDays(anchor);
  const start = weekDays[0];
  const end = weekDays[6];
  if (start.year() === end.year()) {
    return `${start.format('M月D日')} - ${end.format('M月D日')}`;
  }
  return `${start.format('YYYY年M月D日')} - ${end.format('YYYY年M月D日')}`;
}

export function withinMonth(day: Dayjs, month: Dayjs): boolean {
  return day.month() === month.month() && day.year() === month.year();
}
