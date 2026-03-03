import dayjs, { Dayjs } from 'dayjs';
import { toDateKey } from './date';
import type { ParseResult } from '../types';

const cnDigits: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

function parseCnNumber(token: string): number | null {
  if (!token) return null;
  if (/^\d+$/.test(token)) return Number(token);
  if (token === '十') return 10;
  if (token.includes('十')) {
    const [head, tail] = token.split('十');
    const tens = head ? cnDigits[head] ?? null : 1;
    const ones = tail ? cnDigits[tail] ?? null : 0;
    if (tens === null || ones === null) return null;
    return tens * 10 + ones;
  }
  return cnDigits[token] ?? null;
}

function normalizeHour(hour: number, period?: string): number {
  if (!period) return hour;
  if (period.includes('下午') || period.includes('晚上')) {
    return hour < 12 ? hour + 12 : hour;
  }
  if (period.includes('中午')) {
    if (hour < 11) return hour + 12;
    return hour;
  }
  if (period.includes('上午')) {
    return hour === 12 ? 0 : hour;
  }
  return hour;
}

function parseDate(rawText: string, now: Dayjs): string | undefined {
  if (rawText.includes('今天')) return toDateKey(now);
  if (rawText.includes('明天')) return toDateKey(now.add(1, 'day'));
  if (rawText.includes('后天')) return toDateKey(now.add(2, 'day'));

  const absoluteDate = rawText.match(/(\d{1,2})月(\d{1,2})日/);
  if (absoluteDate) {
    const month = Number(absoluteDate[1]);
    const date = Number(absoluteDate[2]);
    return toDateKey(dayjs(`${now.year()}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`));
  }

  const weekday = rawText.match(/(下周)?周([一二三四五六日天])/);
  if (weekday) {
    const nextWeek = Boolean(weekday[1]);
    const indexMap: Record<string, number> = {
      一: 1,
      二: 2,
      三: 3,
      四: 4,
      五: 5,
      六: 6,
      日: 0,
      天: 0,
    };
    const target = indexMap[weekday[2]];
    const currentWeekday = now.day();
    let delta = target - currentWeekday;
    if (delta <= 0) delta += 7;
    if (nextWeek) delta += 7;
    return toDateKey(now.add(delta, 'day'));
  }

  return undefined;
}

function toHHMM(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function parseTime(rawText: string): { startTime?: string; endTime?: string; fragment?: string } {
  const arabic = rawText.match(/(上午|中午|下午|晚上)?\s*(\d{1,2})(?::|点)?([0-5]\d)?\s*(?:到|-|至)\s*(上午|中午|下午|晚上)?\s*(\d{1,2})(?::|点)?([0-5]\d)?/);
  if (arabic) {
    const p1 = arabic[1];
    const h1 = normalizeHour(Number(arabic[2]), p1);
    const m1 = arabic[3] ? Number(arabic[3]) : 0;
    const p2 = arabic[4] || p1;
    const h2 = normalizeHour(Number(arabic[5]), p2);
    const m2 = arabic[6] ? Number(arabic[6]) : 0;
    return { startTime: toHHMM(h1, m1), endTime: toHHMM(h2, m2), fragment: arabic[0] };
  }

  const chinese = rawText.match(/(上午|中午|下午|晚上)?\s*([零一二三四五六七八九十两\d]{1,3})点\s*(?:到|-|至)\s*(上午|中午|下午|晚上)?\s*([零一二三四五六七八九十两\d]{1,3})点/);
  if (chinese) {
    const p1 = chinese[1];
    const rawH1 = parseCnNumber(chinese[2]);
    const p2 = chinese[3] || p1;
    const rawH2 = parseCnNumber(chinese[4]);
    if (rawH1 == null || rawH2 == null) {
      return {};
    }
    const h1 = normalizeHour(rawH1, p1);
    const h2 = normalizeHour(rawH2, p2);
    return { startTime: toHHMM(h1, 0), endTime: toHHMM(h2, 0), fragment: chinese[0] };
  }

  return {};
}

export function parseEventText(rawText: string, contextDate: string): ParseResult {
  const now = dayjs(contextDate);
  const dateKey = parseDate(rawText, now) ?? contextDate;
  const { startTime, endTime, fragment } = parseTime(rawText);

  let title = rawText;
  if (fragment) title = title.replace(fragment, ' ');
  title = title.replace(/(今天|明天|后天|下周?[一二三四五六日天]|周[一二三四五六日天]|\d{1,2}月\d{1,2}日)/g, ' ');
  title = title.replace(/\s+/g, ' ').trim();

  const errors: string[] = [];
  if (!title) errors.push('课程名称为空');
  if (!startTime || !endTime) errors.push('未识别完整时间');
  if (startTime && endTime && startTime >= endTime) errors.push('结束时间必须晚于开始时间');

  return {
    title: title || undefined,
    dateKey,
    startTime,
    endTime,
    confidence: errors.length === 0 ? 0.95 : 0.6,
    errors,
  };
}
