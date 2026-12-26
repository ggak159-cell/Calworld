import { useEffect, useState, type FormEvent } from 'react';
import { Trash2, X } from 'lucide-react';
import type { CalendarInfo, EventDraft } from '../types/calendar';
import { validateEventDraft } from '../utils/calendarUtils';

interface EventModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialDraft: EventDraft | null;
  calendars: CalendarInfo[];
  onClose: () => void;
  onSubmitDraft: (draft: EventDraft) => void;
  onRequestDelete?: (draft: EventDraft) => void;
}

export function EventModal({
  open,
  mode,
  initialDraft,
  calendars,
  onClose,
  onSubmitDraft,
  onRequestDelete,
}: EventModalProps) {
  const [draft, setDraft] = useState<EventDraft | null>(initialDraft);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(initialDraft);
    setError(null);
  }, [initialDraft, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !draft) return null;

  const writableCalendars = calendars.filter(
    (c) => c.accessRole === 'owner' || c.accessRole === 'writer' || !c.accessRole
  );
  const selectableCalendars = writableCalendars.length > 0 ? writableCalendars : calendars;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const validationErr = validateEventDraft(draft);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError(null);
    onSubmitDraft(draft);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl border border-white/80 dark:border-emerald-200/18 bg-white/94 dark:bg-[#0e1f1c]/95 ring-1 ring-inset ring-white/50 dark:ring-white/5 text-slate-900 dark:text-slate-100 shadow-2xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id="event-modal-title" className="font-display text-xl font-semibold">
            {mode === 'create' ? 'New event' : 'Edit event'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close event dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3.5">
          <div>
            <label htmlFor="ev-title" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Title
            </label>
            <input
              id="ev-title"
              type="text"
              autoFocus
              value={draft.summary}
              onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
              placeholder="Add title"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900/60 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ev-calendar" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Calendar
              </label>
              <select
                id="ev-calendar"
                value={draft.calendarId}
                disabled={mode === 'edit'}
                onChange={(e) => setDraft({ ...draft, calendarId: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900/60 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
              >
                {selectableCalendars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.summary}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.isAllDay}
                  onChange={(e) => setDraft({ ...draft, isAllDay: e.target.checked })}
                  className="rounded border-slate-300 text-emerald-800 focus:ring-emerald-700"
                />
                <span>All-day event</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ev-start-date" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Start date
              </label>
              <input
                id="ev-start-date"
                type="date"
                value={draft.startDate}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    startDate: e.target.value,
                    endDate: draft.endDate < e.target.value ? e.target.value : draft.endDate,
                  })
                }
                className="w-full px-3 py-2 text-sm tabular-nums rounded-xl border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900/60 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
              />
            </div>

            {!draft.isAllDay && (
              <div>
                <label htmlFor="ev-start-time" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Start time
                </label>
                <input
                  id="ev-start-time"
                  type="time"
                  value={draft.startTime}
                  onChange={(e) => setDraft({ ...draft, startTime: e.target.value })}
                  className="w-full px-3 py-2 text-sm tabular-nums rounded-xl border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900/60 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ev-end-date" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                End date
              </label>
              <input
                id="ev-end-date"
                type="date"
                value={draft.endDate}
                onChange={(e) => setDraft({ ...draft, endDate: e.target.value })}
                className="w-full px-3 py-2 text-sm tabular-nums rounded-xl border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900/60 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
              />
            </div>

            {!draft.isAllDay && (
              <div>
                <label htmlFor="ev-end-time" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  End time
                </label>
                <input
                  id="ev-end-time"
                  type="time"
                  value={draft.endTime}
                  onChange={(e) => setDraft({ ...draft, endTime: e.target.value })}
                  className="w-full px-3 py-2 text-sm tabular-nums rounded-xl border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900/60 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                />
              </div>
            )}
          </div>

          <div>
            <label htmlFor="ev-location" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Location
            </label>
            <input
              id="ev-location"
              type="text"
              value={draft.location}
              onChange={(e) => setDraft({ ...draft, location: e.target.value })}
              placeholder="Optional location or link"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900/60 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
            />
          </div>

          <div>
            <label htmlFor="ev-desc" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Description
            </label>
            <textarea
              id="ev-desc"
              rows={3}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              placeholder="Optional notes"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900/60 focus:outline-none focus:ring-2 focus:ring-emerald-700/40 resize-none"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-900/8 dark:border-white/10">
          {mode === 'edit' && onRequestDelete ? (
            <button
              type="button"
              onClick={() => onRequestDelete(draft)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Delete</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium rounded-xl bg-emerald-800 text-white hover:bg-emerald-900 dark:bg-emerald-600 dark:hover:bg-emerald-500 transition-colors"
            >
              {mode === 'create' ? 'Review & create' : 'Review changes'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
