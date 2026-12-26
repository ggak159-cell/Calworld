import { type RefObject } from 'react';
import { CalendarRange, ShieldCheck, Sparkles } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice?: string | null;
  cardRef: RefObject<HTMLDivElement | null>;
  isSunset?: boolean;
}

export function SignedOutLanding({
  onSignIn,
  isSigningIn,
  notice,
  cardRef,
  isSunset = false,
}: SignedOutLandingProps) {
  const surface = isSunset
    ? 'bg-amber-50/90 border-amber-100/90 text-stone-900 ring-1 ring-inset ring-white/55'
    : 'bg-white/88 dark:bg-[#0c1b18]/88 border-white/80 dark:border-emerald-200/20 text-slate-900 dark:text-slate-50 ring-1 ring-inset ring-white/50 dark:ring-white/5';

  const divider = isSunset
    ? 'border-stone-900/10'
    : 'border-slate-900/10 dark:border-white/10';

  const iconTone = isSunset
    ? 'text-amber-900'
    : 'text-emerald-800 dark:text-emerald-300';

  return (
    <main className="relative z-10 flex-1 flex items-start sm:items-center justify-center px-3.5 sm:px-4 pt-3 sm:pt-4 pb-8 sm:pb-12 pointer-events-none">
      <div
        ref={cardRef}
        className={`pointer-events-auto w-full max-w-[448px] rounded-2xl border backdrop-blur-xl shadow-[0_28px_72px_-20px_rgba(6,18,16,0.5)] px-5 py-5 sm:px-9 sm:py-8 ${surface}`}
      >
        <p className={`text-[11px] font-semibold uppercase tracking-[0.14em] mb-1.5 sm:mb-2.5 ${iconTone}`}>
          Calworld · Google Calendar
        </p>

        <h1 className="font-display text-[28px] sm:text-[36px] font-semibold tracking-tight leading-[1.1] text-balance mb-2 sm:mb-3">
          A quieter place for your week.
        </h1>

        <p className="text-[13px] sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300 mb-4 sm:mb-6">
          Your live Google Calendar inside a sunlit woodland sanctuary—crafted for calm planning and clear decisions.
        </p>

        <ul className={`space-y-2 sm:space-y-2.5 py-3 sm:py-4 mb-4 sm:mb-6 border-y text-xs text-slate-700 dark:text-slate-300 ${divider}`}>
          <li className="flex items-center gap-2.5">
            <CalendarRange className={`w-4 h-4 shrink-0 ${iconTone}`} aria-hidden="true" />
            <span>Weekly grid and chronological agenda synced to your calendars</span>
          </li>
          <li className="flex items-center gap-2.5">
            <Sparkles className={`w-4 h-4 shrink-0 ${iconTone}`} aria-hidden="true" />
            <span>Natural-language quick add with editable draft review</span>
          </li>
          <li className="flex items-center gap-2.5">
            <ShieldCheck className={`w-4 h-4 shrink-0 ${iconTone}`} aria-hidden="true" />
            <span>Explicit confirmation before creating, updating, or deleting</span>
          </li>
        </ul>

        <div className="flex flex-col gap-2.5 sm:gap-3">
          <GoogleSignInButton
            onClick={onSignIn}
            disabled={isSigningIn}
            label={isSigningIn ? 'Signing in...' : 'Sign in with Google'}
          />
          <p className="text-[11px] text-slate-600 dark:text-slate-400 text-center">
            OAuth access tokens stay in browser memory only.
          </p>
        </div>

        {notice && (
          <p
            role="alert"
            className="mt-3.5 text-xs text-rose-800 dark:text-rose-200 bg-rose-50/90 dark:bg-rose-950/60 border border-rose-200/80 dark:border-rose-800/60 rounded-xl px-3.5 py-2.5"
          >
            {notice}
          </p>
        )}
      </div>
    </main>
  );
}
