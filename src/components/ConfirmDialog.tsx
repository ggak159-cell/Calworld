import { useEffect } from 'react';
import { AlertTriangle, CalendarCheck2, X } from 'lucide-react';
import type { PendingConfirmation } from '../types/calendar';

interface ConfirmDialogProps {
  confirmation: PendingConfirmation | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  confirmation,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!confirmation || busy) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmation, busy, onCancel]);

  if (!confirmation) return null;

  const isDelete = confirmation.kind === 'delete';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={(e) => {
        if (!busy && e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-white/80 dark:border-emerald-200/18 bg-white/95 dark:bg-[#0e1f1c]/95 ring-1 ring-inset ring-white/50 dark:ring-white/5 text-slate-900 dark:text-slate-100 shadow-2xl p-6">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isDelete
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
              }`}
            >
              {isDelete ? (
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              ) : (
                <CalendarCheck2 className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <h2 id="confirm-dialog-title" className="font-display text-xl font-semibold leading-tight">
              {confirmation.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close confirmation dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 mb-4 leading-relaxed">
          {confirmation.description}
        </p>

        {confirmation.details.length > 0 && (
          <dl className="divide-y divide-slate-900/8 dark:divide-white/10 border-y border-slate-900/8 dark:border-white/10 mb-6 text-sm">
            {confirmation.details.map((row) => (
              <div key={row.label} className="flex items-baseline justify-between gap-4 py-2">
                <dt className="text-slate-500 dark:text-slate-400 shrink-0">{row.label}</dt>
                <dd className="text-right font-medium text-slate-900 dark:text-slate-100 truncate">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`px-4 py-2 text-sm font-medium rounded-xl text-white transition-colors whitespace-nowrap disabled:opacity-60 ${
              isDelete
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-600 dark:hover:bg-emerald-500'
            }`}
          >
            {busy ? 'Saving...' : confirmation.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
