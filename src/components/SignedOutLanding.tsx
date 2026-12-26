import { type RefObject } from 'react';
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
    ? 'bg-amber-50/92 border-white/80 text-stone-900'
    : 'bg-white/92 dark:bg-[#0d1c1a]/92 border-white/80 dark:border-emerald-200/22 text-slate-900 dark:text-slate-50';

  return (
    <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8 pointer-events-none">
      <div
        ref={cardRef}
        className={`pointer-events-auto w-full max-w-[436px] rounded-2xl border backdrop-blur-xl shadow-[0_24px_64px_-20px_rgba(6,18,16,0.52)] px-7 py-7 sm:px-9 sm:py-8 ${surface}`}
      >
        <p className="text-xs font-semibold tracking-wide text-emerald-800 dark:text-emerald-300 mb-2">
          Calworld · Google Calendar
        </p>

        <h1 className="font-display text-3xl sm:text-[34px] font-semibold tracking-tight leading-[1.12] text-balance mb-3">
          A quieter place for your week.
        </h1>

        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 mb-6">
          Browse Weekly and Agenda schedules, toggle color-coded calendars, and review every event change before it saves.
        </p>

        <div className="flex flex-col gap-3">
          <GoogleSignInButton
            onClick={onSignIn}
            disabled={isSigningIn}
            label={isSigningIn ? 'Signing in...' : 'Sign in with Google'}
          />
          <p className="text-xs text-slate-600 dark:text-slate-300 text-center">
            Access tokens stay in memory only.
          </p>
        </div>

        {notice && (
          <p
            role="alert"
            className="mt-4 text-xs text-rose-800 dark:text-rose-200 bg-rose-50/90 dark:bg-rose-950/60 border border-rose-200/80 dark:border-rose-800/60 rounded-xl px-3.5 py-2.5"
          >
            {notice}
          </p>
        )}
      </div>
    </main>
  );
}
