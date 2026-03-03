import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import EventFormModal from './components/EventFormModal';
import { formatMonthTitle, formatWeekTitle, getMonthGrid, getWeekDays, toDateKey, WEEKDAY_LABELS, withinMonth } from './lib/date';
import { expandWeeklyToMonthEnd } from './lib/recurrence';
import { LocalEventRepository } from './lib/storage';
import type { CourseEvent } from './types';

const ENABLE_VOICE_INPUT = import.meta.env.VITE_ENABLE_VOICE_INPUT !== 'false';

function byDate(events: CourseEvent[]): Record<string, CourseEvent[]> {
  const map: Record<string, CourseEvent[]> = {};
  for (const event of events) {
    map[event.dateKey] ||= [];
    map[event.dateKey].push(event);
  }
  for (const key of Object.keys(map)) {
    map[key].sort((a, b) => a.startTime.localeCompare(b.startTime));
  }
  return map;
}

export default function App() {
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [month, setMonth] = useState(dayjs());
  const [events, setEvents] = useState<CourseEvent[]>(LocalEventRepository.listAll());
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(toDateKey(new Date()));
  const [editingEvent, setEditingEvent] = useState<CourseEvent | undefined>(undefined);

  const days = useMemo(() => getMonthGrid(month), [month]);
  const weekDays = useMemo(() => getWeekDays(dayjs(selectedDate)), [selectedDate]);
  const eventMap = useMemo(() => byDate(events), [events]);

  const refresh = () => setEvents(LocalEventRepository.listAll());

  return (
    <main className="page">
      <header className="toolbar">
        {viewMode === 'month' ? (
          <>
            <button data-testid="calendar-prev-month" onClick={() => setMonth((m) => m.subtract(1, 'month'))}>
              上个月
            </button>
            <h1 data-testid="calendar-month-title">{formatMonthTitle(month)}</h1>
            <button data-testid="calendar-next-month" onClick={() => setMonth((m) => m.add(1, 'month'))}>
              下个月
            </button>
          </>
        ) : (
          <>
            <button
              data-testid="calendar-prev-week"
              onClick={() => {
                const previous = dayjs(selectedDate).subtract(7, 'day');
                setSelectedDate(toDateKey(previous));
                setMonth(previous);
              }}
            >
              上一周
            </button>
            <h1 data-testid="calendar-week-title">{formatWeekTitle(dayjs(selectedDate))}</h1>
            <button
              data-testid="calendar-next-week"
              onClick={() => {
                const next = dayjs(selectedDate).add(7, 'day');
                setSelectedDate(toDateKey(next));
                setMonth(next);
              }}
            >
              下一周
            </button>
          </>
        )}
      </header>

      <section className="view-switch" aria-label="视图切换">
        <button
          type="button"
          className={viewMode === 'month' ? 'active' : ''}
          onClick={() => setViewMode('month')}
        >
          月视图
        </button>
        <button
          type="button"
          className={viewMode === 'week' ? 'active' : ''}
          onClick={() => setViewMode('week')}
        >
          周视图（横向）
        </button>
      </section>

      {viewMode === 'month' ? (
        <>
          <section className="weekdays">
            {WEEKDAY_LABELS.map((label) => (
              <div key={label} className="weekday">{label}</div>
            ))}
          </section>

          <section className="grid">
            {days.map((day) => {
              const dateKey = toDateKey(day);
              const dayEvents = eventMap[dateKey] ?? [];
              const visible = dayEvents.slice(0, 5);
              const overflow = dayEvents.length - visible.length;

              return (
                <article
                  key={dateKey}
                  data-testid={`day-cell-${dateKey}`}
                  className={`day-cell ${withinMonth(day, month) ? '' : 'outside'}`}
                  onClick={() => setSelectedDate(dateKey)}
                >
                  <div className="day-number">{day.date()}</div>
                  <div className="events">
                    {visible.map((event) => (
                      <button
                        key={event.id}
                        type="button"
                        data-testid="event-item"
                        className="event-item"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingEvent(event);
                          setSelectedDate(event.dateKey);
                          setModalOpen(true);
                        }}
                      >
                        <span>{event.title}</span>
                        <small>{event.startTime}-{event.endTime}</small>
                      </button>
                    ))}
                    {overflow > 0 ? (
                      <p data-testid="day-overflow-count" className="overflow">还有 {overflow} 条</p>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </section>
        </>
      ) : (
        <section className="week-scroller" data-testid="week-view">
          {weekDays.map((day, index) => {
            const dateKey = toDateKey(day);
            const dayEvents = eventMap[dateKey] ?? [];
            return (
              <article
                key={dateKey}
                data-testid={`week-day-cell-${dateKey}`}
                className="week-day"
                onClick={() => setSelectedDate(dateKey)}
              >
                <header>
                  <strong>{WEEKDAY_LABELS[index]}</strong>
                  <span>{day.format('M月D日')}</span>
                </header>
                <div className="events week-events">
                  {dayEvents.length === 0 ? <p className="empty">暂无课程</p> : null}
                  {dayEvents.map((event) => (
                    <button
                      key={event.id}
                      type="button"
                      data-testid="event-item"
                      className="event-item week-item"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingEvent(event);
                        setSelectedDate(event.dateKey);
                        setModalOpen(true);
                      }}
                    >
                      <span>{event.title}</span>
                      <small>{event.startTime}-{event.endTime}</small>
                    </button>
                  ))}
                </div>
              </article>
            );
          })}
        </section>
      )}

      <button
        data-testid="add-event-button"
        className="fab"
        onClick={() => {
          setEditingEvent(undefined);
          setModalOpen(true);
        }}
      >
        + 新增课程
      </button>

      <EventFormModal
        open={modalOpen}
        mode={editingEvent ? 'edit' : 'create'}
        event={editingEvent}
        initialDateKey={selectedDate}
        enableVoiceInput={ENABLE_VOICE_INPUT}
        onClose={() => setModalOpen(false)}
        onSave={(payload) => {
          if (editingEvent) {
            LocalEventRepository.update(editingEvent.id, payload);
          } else {
            const dates = payload.repeatWeeklyInMonth ? expandWeeklyToMonthEnd(payload.dateKey) : [payload.dateKey];
            for (const dateKey of dates) {
              LocalEventRepository.create({
                title: payload.title,
                dateKey,
                startTime: payload.startTime,
                endTime: payload.endTime,
                source: payload.source,
                rawText: payload.rawText,
              });
            }
          }
          setSelectedDate(payload.dateKey);
          setMonth(dayjs(payload.dateKey));
          refresh();
          setEditingEvent(undefined);
        }}
        onDelete={
          editingEvent
            ? () => {
                LocalEventRepository.remove(editingEvent.id);
                refresh();
                setModalOpen(false);
                setEditingEvent(undefined);
              }
            : undefined
        }
      />
    </main>
  );
}
