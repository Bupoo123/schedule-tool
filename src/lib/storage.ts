import dayjs from 'dayjs';
import type { CourseEvent } from '../types';

const STORAGE_KEY = 'schedule_events_v1';

function sortEvents(events: CourseEvent[]): CourseEvent[] {
  return [...events].sort((a, b) => {
    if (a.dateKey === b.dateKey) {
      return a.startTime.localeCompare(b.startTime);
    }
    return a.dateKey.localeCompare(b.dateKey);
  });
}

function readStore(): CourseEvent[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as CourseEvent[];
    return Array.isArray(parsed) ? sortEvents(parsed) : [];
  } catch {
    return [];
  }
}

function writeStore(events: CourseEvent[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sortEvents(events)));
}

export const LocalEventRepository = {
  listAll(): CourseEvent[] {
    return readStore();
  },

  listByMonth(year: number, month: number): Record<string, CourseEvent[]> {
    const all = readStore();
    const map: Record<string, CourseEvent[]> = {};
    for (const event of all) {
      const d = dayjs(event.dateKey);
      if (d.year() === year && d.month() + 1 === month) {
        map[event.dateKey] ||= [];
        map[event.dateKey].push(event);
      }
    }
    return map;
  },

  create(input: Omit<CourseEvent, 'id' | 'createdAt' | 'updatedAt'>): CourseEvent {
    const all = readStore();
    const now = new Date().toISOString();
    const event: CourseEvent = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    all.push(event);
    writeStore(all);
    return event;
  },

  update(id: string, patch: Partial<Omit<CourseEvent, 'id' | 'createdAt'>>): CourseEvent | null {
    const all = readStore();
    const target = all.find((item) => item.id === id);
    if (!target) {
      return null;
    }
    Object.assign(target, patch, { updatedAt: new Date().toISOString() });
    writeStore(all);
    return target;
  },

  remove(id: string): void {
    const next = readStore().filter((item) => item.id !== id);
    writeStore(next);
  },

  clear(): void {
    localStorage.removeItem(STORAGE_KEY);
  },
};
