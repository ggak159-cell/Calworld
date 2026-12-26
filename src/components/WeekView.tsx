import { useEffect, useMemo, useRef, useState } from 'react';
import type { CalendarEvent } from '../types/calendar';
import {
  eventOccursOnDay,
  formatEventTimeRange,
  formatHourLabel,
  getWeekDays,
  hexWithAlpha,
  isSameDay,
  layoutDayEvents,
} from '../utils/calendarUtils';

interface WeekViewProps {
  selectedDate: Date;
  events: CalendarEvent[];
  loading: boolean;
  onSelectEvent: (event: CalendarEvent) => void;
  onCreateAtSlot: (date: Date, hour: number) => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const ROW_HEIGHT = 56;

export function WeekView({
  selectedDate,
  events,
  loading,
  onSelectEvent,
  onCreateAtSlot,
}: WeekViewProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [now, setNow] = useState(() => new Date());

  const weekDays = useMemo(() => getWeekDays(selectedDate, 0), [selectedDate]);
  const today = useMemo(() => new Date(), []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(id);
  }, []);

  // Scroll smoothly to 7 AM on initial mount
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = ROW_HEIGHT * 7;
    }
  }, []);

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const indicatorTop = (currentMinutes / 60) * ROW_HEIGHT;

  const hasAnyAllDay = useMemo(
    () => weekDays.some((day) => events.some((ev) => ev.isAllDay && eventOccursOnDay(ev, day))),
    [weekDays, events]
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Sticky Day Headers */}
      <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-slate-900/10 dark:border-white/10 pr-2">
        <div className="h-16" aria-hidden="true" />
        {weekDays.map((day) => {
          const isToday = isSameDay(day, today);
          return (
            <div
              key={day.toISOString()}
              className="flex flex-col items-center justify-center h-16 px-1 min-w-0"
            >
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {day.toLocaleDateString(undefined, { weekday: 'short' })}
              </span>
              <span
                className={`mt-1 w-8 h-8 rounded-full flex items-center justify-center text-sm tabular-nums font-semibold ${
                  isToday
                    ? 'bg-emerald-800 text-white dark:bg-emerald-600'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {day.getDate()}
              </span>
            </div>
          );
        })}
      </div>

      {/* All-day row */}
      {hasAnyAllDay && (
        <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-slate-900/10 dark:border-white/10 pr-2 py-1.5 bg-slate-900/[0.02] dark:bg-white/[0.02]">
          <div className="flex items-center justify-end pr-2 text-[10px] font-medium text-slate-500 dark:text-slate-400">
            All day
          </div>
          {weekDays.map((day) => {
            const dayAllDay = events.filter((ev) => ev.isAllDay && eventOccursOnDay(ev, day));
            return (
              <div key={day.toISOString()} className="px-0.5 space-y-1 min-w-0">
                {dayAllDay.map((ev) => {
                  const color = ev.calendarColor || '#2D6A4F';
                  return (
                    <button
                      key={`${ev.calendarId}-${ev.id}`}
                      type="button"
                      onClick={() => onSelectEvent(ev)}
                      className="w-full text-left px-1.5 py-0.5 rounded-md text-[11px] font-medium truncate border transition-opacity hover:opacity-85"
                      style={{
                        backgroundColor: hexWithAlpha(color, 0.16),
                        borderColor: hexWithAlpha(color, 0.35),
                      }}
                    >
                      {ev.summary}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {/* Main Scrollable Hour Grid */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto overflow-x-auto calendar-scroll relative">
        {loading && (
          <div className="absolute inset-x-0 top-0 z-20 h-0.5 bg-emerald-700/25 overflow-hidden" aria-label="Loading events">
            <div className="h-full w-1/3 bg-emerald-700 animate-pulse" />
          </div>
        )}

        <div className="grid grid-cols-[56px_repeat(7,minmax(92px,1fr))] min-w-[680px]">
          {/* Time Labels Column */}
          <div className="relative" style={{ height: HOURS.length * ROW_HEIGHT }}>
            {HOURS.map((hour) => (
              <div
                key={hour}
                className="flex justify-end pr-2 -mt-2 text-[11px] tabular-nums text-slate-500 dark:text-slate-400 select-none"
                style={{ height: ROW_HEIGHT }}
              >
                {hour === 0 ? '' : formatHourLabel(hour)}
              </div>
            ))}
          </div>

          {/* 7 Day Columns */}
          {weekDays.map((day) => {
            const isToday = isSameDay(day, today);
            const placedEvents = layoutDayEvents(events, day);

            return (
              <div
                key={day.toISOString()}
                className={`relative border-l border-slate-900/8 dark:border-white/8 ${
                  isToday ? 'bg-emerald-900/[0.025] dark:bg-emerald-300/[0.03]' : ''
                }`}
                style={{ height: HOURS.length * ROW_HEIGHT }}
              >
                {/* Clickable Hour Slots */}
                {HOURS.map((hour) => (
                  <button
                    key={hour}
                    type="button"
                    aria-label={`Create event on ${day.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} at ${formatHourLabel(hour)}`}
                    onClick={() => onCreateAtSlot(day, hour)}
                    className="block w-full border-b border-slate-900/6 dark:border-white/6 hover:bg-emerald-800/[0.045] dark:hover:bg-emerald-300/[0.06] transition-colors text-left focus-visible:outline-none focus-visible:bg-emerald-800/10"
                    style={{ height: ROW_HEIGHT }}
                  />
                ))}

                {/* Live Current-Time Indicator Line */}
                {isToday && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 z-10 pointer-events-none flex items-center"
                    style={{ top: indicatorTop }}
                  >
                    <span className="w-2.5 h-2.5 -ml-1.5 rounded-full bg-rose-600 shadow-xs shrink-0" />
                    <span className="h-[2px] flex-1 bg-rose-600/90" />
                  </div>
                )}

                {/* Event Cards */}
                {placedEvents.map((item) => {
                  const top = (item.startMinutes / 60) * ROW_HEIGHT;
                  const height = Math.max(24, ((item.endMinutes - item.startMinutes) / 60) * ROW_HEIGHT - 2);
                  const widthPct = 100 / item.totalColumns;
                  const leftPct = item.column * widthPct;
                  const color = item.event.calendarColor || '#2D6A4F';

                  return (
                    <button
                      key={`${item.event.calendarId}-${item.event.id}`}
                      type="button"
                      onClick={() => onSelectEvent(item.event)}
                      className="absolute z-[5] rounded-lg px-2 py-1 text-left border overflow-hidden transition-transform hover:z-20 hover:scale-[1.01] focus-visible:outline-2 focus-visible:outline-emerald-700"
                      style={{
                        top: top + 1,
                        height,
                        left: `calc(${leftPct}% + 2px)`,
                        width: `calc(${widthPct}% - 4px)`,
                        backgroundColor: hexWithAlpha(color, 0.16),
                        borderColor: hexWithAlpha(color, 0.36),
                      }}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                          aria-hidden="true"
                        />
                        <span className="text-[11.5px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.event.summary}
                        </span>
                      </div>
                      {height >= 38 && (
                        <p className="text-[10.5px] tabular-nums text-slate-600 dark:text-slate-300 truncate mt-0.5 pl-3.5">
                          {formatEventTimeRange(item.event)}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
