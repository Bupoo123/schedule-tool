import { beforeEach, describe, expect, it } from 'vitest';
import { LocalEventRepository } from '../../src/lib/storage';

describe('LocalEventRepository', () => {
  beforeEach(() => {
    LocalEventRepository.clear();
  });

  it('creates and lists events sorted by time', () => {
    LocalEventRepository.create({
      title: 'B',
      dateKey: '2026-03-02',
      startTime: '12:00',
      endTime: '13:00',
      source: 'manual',
    });
    LocalEventRepository.create({
      title: 'A',
      dateKey: '2026-03-02',
      startTime: '10:00',
      endTime: '11:00',
      source: 'manual',
    });

    const list = LocalEventRepository.listAll();
    expect(list[0].title).toBe('A');
    expect(list[1].title).toBe('B');
  });

  it('updates and removes event', () => {
    const created = LocalEventRepository.create({
      title: 'Old',
      dateKey: '2026-03-02',
      startTime: '09:00',
      endTime: '10:00',
      source: 'manual',
    });

    LocalEventRepository.update(created.id, { title: 'New' });
    expect(LocalEventRepository.listAll()[0].title).toBe('New');

    LocalEventRepository.remove(created.id);
    expect(LocalEventRepository.listAll()).toHaveLength(0);
  });

  it('lists by month', () => {
    LocalEventRepository.create({
      title: 'March class',
      dateKey: '2026-03-18',
      startTime: '10:00',
      endTime: '11:00',
      source: 'manual',
    });
    LocalEventRepository.create({
      title: 'April class',
      dateKey: '2026-04-18',
      startTime: '10:00',
      endTime: '11:00',
      source: 'manual',
    });

    const march = LocalEventRepository.listByMonth(2026, 3);
    expect(Object.keys(march)).toContain('2026-03-18');
    expect(Object.keys(march)).not.toContain('2026-04-18');
  });
});
