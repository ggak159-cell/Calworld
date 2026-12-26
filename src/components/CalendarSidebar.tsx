import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, LogOut, Plus, Sparkles } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CalendarInfo } from '../types/calendar';
import { getMonthGrid, isSameDay } from '../utils/calendarUtils';

interface CalendarSidebarProps {
  open: boolean;
  user: User;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  calendars: CalendarInfo[];
  enabledCalendarIds: Set<string>;
  onToggleCalendar: (id: string) => void;
  onQuickAdd: (text: string) => Promise<void> | void;
  quickAddBusy?: boolean;
  onCreateClick: () => void;
  onSignOut: () => void;
  loadingCalendars: boolean;
}

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function CalendarSidebar({
  open,
  user,
  selectedDate,
  onSelectDate,
  calendars,
  enabledCalendarIds,
  onToggleCalendar,
  onQuickAdd,
  quickAddBusy = false,
  onCreateClick,
  onSignOut,
  loadingCalendars,
}: CalendarSidebarProps) {
  const [pickerMonth, setPickerMonth] = useState(
    () => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
  );
  const [quickText, setQuickText] = useState('');

  // Keep mini-calendar aligned when toolbar navigation steps across months
  useEffect(() => {
    setPickerMonth((prev) => {
      if (
        prev.getFullYear() === selectedDate.getFullYear() &&
        prev.getMonth() === selectedDate.getMonth()
      ) {
        return prev;
      }
      return new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
    });
  }, [selectedDate]);

  const today = useMemo(() => new Date(), []);
  const monthDays = useMemo(
    () => getMonthGrid(pickerMonth.getFullYear(), pickerMonth.getMonth(), 0),
    [pickerMonth]
  );

  const monthLabel = pickerMonth.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const userInitial = (user.displayName || user.email || 'G').charAt(0).toUpperCase();

  const handleQuickSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickText.trim();
    if (!trimmed || quickAddBusy) return;
    await onQuickAdd(trimmed);
    setQuickText('');
  };

  if (!open) return null;

  return (
    <aside className="w-full md:w-[272px] shrink-0 flex flex-col border-b md:border-b-0 md:border-r border-slate-900/10 dark:border-white/10 p-4 gap-5 overflow-y-auto calendar-scroll">
      {/* Primary Create Button */}
      <button
        type="button"
        onClick={onCreateClick}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-emerald-800 text-white hover:bg-emerald-900 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors shadow-sm whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
      >
        <Plus className="w-4 h-4" aria-hidden="true" />
        <span>New event</span>
      </button>

      {/* Quick-add input bar */}
      <form onSubmit={handleQuickSubmit} className="space-y-1.5">
        <label htmlFor="quick-add-input" className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Quick add
        </label>
        <div className="flex items-center gap-1.5">
          <input
            id="quick-add-input"
            type="text"
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            disabled={quickAddBusy}
            placeholder="Coffee tomorrow 10am"
            className="flex-1 min-w-0 px-3 py-2 text-xs rounded-xl border border-slate-900/12 dark:border-white/15 bg-white/80 dark:bg-slate-900/55 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-700/40 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!quickText.trim() || quickAddBusy}
            aria-label={quickAddBusy ? 'Parsing quick event' : 'Add quick event'}
            className="p-2 rounded-xl border border-slate-900/12 dark:border-white/15 bg-white/80 dark:bg-slate-900/55 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 disabled:opacity-40 transition-colors shrink-0"
          >
            <Sparkles className={`w-3.5 h-3.5 ${quickAddBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {quickAddBusy ? 'Parsing schedule…' : 'Example: Team sync Fri 2-3pm at Loft'}
        </p>
      </form>

      {/* Mini Month Picker */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-semibold text-slate-800 dark:text-slate-200 tracking-tight">
            {monthLabel}
          </h2>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() =>
                setPickerMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))
              }
              className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Next month"
              onClick={() =>
                setPickerMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))
              }
              className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
          {WEEKDAY_INITIALS.map((d, i) => (
            <span key={i} className="text-[11px] font-medium text-slate-500 dark:text-slate-400 py-1">
              {d}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-center">
          {monthDays.map((day) => {
            const inMonth = day.getMonth() === pickerMonth.getMonth();
            const isSelected = isSameDay(day, selectedDate);
            const isToday = isSameDay(day, today);
            return (
              <button
                key={day.toISOString()}
                type="button"
                aria-label={day.toLocaleDateString(undefined, { dateStyle: 'full' })}
                aria-pressed={isSelected}
                onClick={() => onSelectDate(day)}
                className={`h-8 w-full rounded-lg text-xs tabular-nums transition-colors ${
                  isSelected
                    ? 'bg-emerald-800 text-white font-semibold dark:bg-emerald-600 shadow-xs'
                    : isToday
                      ? 'bg-emerald-800/12 text-emerald-900 dark:bg-emerald-400/20 dark:text-emerald-200 ring-1 ring-inset ring-emerald-700/25 dark:ring-emerald-300/25 font-semibold'
                      : inMonth
                        ? 'text-slate-800 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10'
                        : 'text-slate-400 dark:text-slate-600 hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {day.getDate()}
              </button>
            );
          })}
        </div>
      </div>

      {/* Color-coded Google Calendar List Toggles */}
      <div className="flex-1 min-h-0">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
          My calendars
        </h2>
        {loadingCalendars ? (
          <div className="space-y-2" aria-busy="true">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-5 rounded-md bg-slate-900/6 dark:bg-white/8" />
            ))}
          </div>
        ) : calendars.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No calendars found for this account.
          </p>
        ) : (
          <ul className="space-y-1">
            {calendars.map((cal) => {
              const checked = enabledCalendarIds.has(cal.id);
              return (
                <li key={cal.id}>
                  <label className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleCalendar(cal.id)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors"
                      style={{
                        borderColor: cal.backgroundColor,
                        backgroundColor: checked ? cal.backgroundColor : 'transparent',
                      }}
                    >
                      {checked && (
                        <svg viewBox="0 0 12 12" className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M2.5 6.2 5 8.7 9.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    <span className="text-xs text-slate-800 dark:text-slate-200 truncate">
                      {cal.summary}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Account Footer */}
      <div className="pt-3 border-t border-slate-900/8 dark:border-white/10 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt=""
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-full object-cover border border-slate-900/10 dark:border-white/15 shrink-0"
            />
          ) : (
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-full bg-emerald-800/12 dark:bg-emerald-400/20 text-emerald-900 dark:text-emerald-200 text-xs font-semibold flex items-center justify-center shrink-0"
            >
              {userInitial}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
              {user.displayName || 'Google Account'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {user.email || ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out"
          title="Sign out"
          className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
