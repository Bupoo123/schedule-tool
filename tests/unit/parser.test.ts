import { describe, expect, it } from 'vitest';
import { parseEventText } from '../../src/lib/parser';

describe('parseEventText', () => {
  it('parses chinese weekday and afternoon hour', () => {
    const result = parseEventText('周三下午两点到四点 IG数学', '2026-03-02');
    expect(result.dateKey).toBe('2026-03-04');
    expect(result.startTime).toBe('14:00');
    expect(result.endTime).toBe('16:00');
    expect(result.title).toContain('IG数学');
    expect(result.errors).toHaveLength(0);
  });

  it('parses tomorrow with 24h format', () => {
    const result = parseEventText('明天 Louis 16:00-18:00', '2026-03-02');
    expect(result.dateKey).toBe('2026-03-03');
    expect(result.startTime).toBe('16:00');
    expect(result.endTime).toBe('18:00');
    expect(result.title).toContain('Louis');
  });

  it('parses absolute date with noon conversion', () => {
    const result = parseEventText('3月12日 中午1点到3点 Chemistry', '2026-03-02');
    expect(result.dateKey).toBe('2026-03-12');
    expect(result.startTime).toBe('13:00');
    expect(result.endTime).toBe('15:00');
    expect(result.errors).toHaveLength(0);
  });

  it('parses next week weekday', () => {
    const result = parseEventText('下周一 数学 10:00-12:00', '2026-03-02');
    expect(result.dateKey).toBe('2026-03-09');
  });

  it('returns validation error on invalid time order', () => {
    const result = parseEventText('今天 数学 12:00-10:00', '2026-03-02');
    expect(result.errors).toContain('结束时间必须晚于开始时间');
  });

  it('returns missing-time error', () => {
    const result = parseEventText('今天 物理课', '2026-03-02');
    expect(result.errors).toContain('未识别完整时间');
  });
});
