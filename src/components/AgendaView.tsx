import { useMemo } from 'react';
import { CalendarDays, MapPin, Plus } from 'lucide-react';
import type { CalendarEvent } from '../types/calendar';
import {
  addDays,
  eventOccursOnDay,
  formatEventTimeRange,
  hexWithAlpha,
  isSameDay,
  startOfDay,
} from '../utils/calendarUtils';

interface AgendaViewProps {
  selectedDate: Date;
  events: CalendarEvent[];
  loading: boolean;
  onSelectEvent: (event: CalendarEvent) => void;
  onCreateClick: () => void;
}

export function AgendaView({
  selectedDate,
  events,
  loading,
  onSelectEvent,
  onCreateClick,
}: AgendaViewProps) {
  const today = useMemo(() => new Date(), []);

  const groupedDays = useMemo(() => {
    const start = startOfDay(selectedDate);
    const days: Array<{ date: Date; items: CalendarEvent[] }> = [];
    for (let i = 0; i < 30; i++) {
      const day = addDays(start, i);
      const dayEvents = events
        .filter((ev) => eventOccursOnDay(ev, day))
        .sort((a, b) => {
          if (a.isAllDay !== b.isAllDay) return a.isAllDay ? -1 : 1;
          const ta = a.start.dateTime ? new Date(a.start.dateTime).getTime() : 0;
          const tb = b.start.dateTime ? new Date(b.start.dateTime).getTime() : 0;
          return ta - tb;
        });
      if (dayEvents.length > 0) {
        days.push({ date: day, items: dayEvents });
      }
    }
    return days;
  }, [selectedDate, events]);

  if (loading) {
    return (
      <div className="flex-1 p-6 space-y-5 overflow-y-auto calendar-scroll" aria-busy="true">
        {[1, 2, 3].map((i) => (
          <div key={i} className="space-y-2.5">
            <div className="h-4 w-40 rounded-md bg-slate-900/8 dark:bg-white/10" />
            <div className="h-14 w-full rounded-xl bg-slate-900/5 dark:bg-white/6" />
          </div>
        ))}
      </div>
    );
  }

  if (groupedDays.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
        <div className="w-12 h-12 rounded-2xl bg-emerald-800/10 dark:bg-emerald-400/15 text-emerald-800 dark:text-emerald-300 flex items-center justify-center mb-4">
          <CalendarDays className="w-6 h-6" aria-hidden="true" />
        </div>
        <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
          Quiet clearing ahead
        </h3>
        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-sm mb-5">
          No upcoming events are scheduled for the selected calendars in the next 30 days.
        </p>
        <button
          type="button"
          onClick={onCreateClick}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-emerald-800 text-white hover:bg-emerald-900 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Create event</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto calendar-scroll p-4 sm:p-6 space-y-6">
      {groupedDays.map(({ date, items }) => {
        const todayMatch = isSameDay(date, today);
        return (
          <section key={date.toISOString()} className="space-y-2.5">
            <div className="sticky top-0 z-10 flex items-baseline gap-2 py-1.5 border-b border-slate-900/10 dark:border-white/10 bg-white/85 dark:bg-[#0c1b18]/85 backdrop-blur-md">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
              </h3>
              {todayMatch && (
                <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  · Today
                </span>
              )}
            </div>

            <div className="space-y-2">
              {items.map((ev) => {
                const color = ev.calendarColor || '#2D6A4F';
                return (
                  <button
                    key={`${ev.calendarId}-${ev.id}`}
                    type="button"
                    onClick={() => onSelectEvent(ev)}
                    className="w-full flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4 px-4 py-3 rounded-xl border text-left transition-all hover:shadow-xs focus-visible:outline-2 focus-visible:outline-emerald-700"
                    style={{
                      borderColor: hexWithAlpha(color, 0.3),
                      backgroundColor: hexWithAlpha(color, 0.1),
                    }}
                  >
                    <div className="w-36 shrink-0 text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300">
                      {formatEventTimeRange(ev)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {ev.summary}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400 mt-0.5 pl-4">
                        {ev.calendarName && <span>{ev.calendarName}</span>}
                        {ev.location && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                              {ev.location}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
