import { PanelLeft, Sun, Sunrise, Sunset, Moon, Clock } from 'lucide-react';
import type { ForestMode, TimeOverride } from '../types/calendar';

interface HeaderProps {
  forestMode: ForestMode;
  onForestModeChange: (mode: ForestMode) => void;
  timeOverride: TimeOverride;
  onTimeOverrideChange: (override: TimeOverride) => void;
  showSidebarToggle?: boolean;
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  isSunset?: boolean;
}

const FOREST_MODES: Array<{ value: ForestMode; label: string }> = [
  { value: 'full', label: 'Full WebGL' },
  { value: 'calm', label: 'Calm' },
  { value: 'minimal', label: 'Minimal' },
];

const TIME_OPTIONS: Array<{ value: TimeOverride; label: string; icon: typeof Clock }> = [
  { value: 'auto', label: 'Auto', icon: Clock },
  { value: 'morning', label: 'Morning Mist', icon: Sunrise },
  { value: 'afternoon', label: 'Sunlit Canopy', icon: Sun },
  { value: 'sunset', label: 'Golden Sunset', icon: Sunset },
  { value: 'night', label: 'Starry Firefly Night', icon: Moon },
];

export function Header({
  forestMode,
  onForestModeChange,
  timeOverride,
  onTimeOverrideChange,
  showSidebarToggle = false,
  sidebarOpen = true,
  onToggleSidebar,
  isSunset = false,
}: HeaderProps) {
  const glassSurface = isSunset
    ? 'bg-amber-50/88 border-amber-100/85 text-stone-900 ring-1 ring-inset ring-white/50'
    : 'bg-white/86 dark:bg-[#0c1b18]/86 border-white/75 dark:border-emerald-200/18 text-slate-900 dark:text-slate-50 ring-1 ring-inset ring-white/40 dark:ring-white/5';

  return (
    <header className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-6 pt-3.5 pb-1.5 pointer-events-auto">
      <div
        className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl border backdrop-blur-xl shadow-[0_10px_30px_-14px_rgba(8,22,18,0.34)] ${glassSurface}`}
      >
        {showSidebarToggle && onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            aria-expanded={sidebarOpen}
            className="p-1.5 -ml-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-700"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        )}
        <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap shrink-0">
          Calworld
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 justify-end ml-auto">
        {/* Forest Mode Selector */}
        <div
          role="group"
          aria-label="Forest"
          className={`flex items-center gap-0.5 p-1 rounded-xl border backdrop-blur-xl shadow-[0_10px_30px_-14px_rgba(8,22,18,0.34)] ${glassSurface}`}
        >
          <span className="hidden lg:inline pl-2.5 pr-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            Forest
          </span>
          {FOREST_MODES.map((option) => {
            const active = forestMode === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => onForestModeChange(option.value)}
                className={`px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-700 ${
                  active
                    ? 'bg-emerald-800 text-white dark:bg-emerald-600 dark:text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {/* Time-of-Day Mood Control */}
        <div
          role="group"
          aria-label="Time of day lighting"
          className={`flex items-center gap-0.5 p-1 rounded-xl border backdrop-blur-xl shadow-[0_10px_30px_-14px_rgba(8,22,18,0.34)] ${glassSurface}`}
        >
          {TIME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = timeOverride === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                title={opt.label}
                aria-label={`Lighting: ${opt.label}`}
                aria-pressed={active}
                onClick={() => onTimeOverrideChange(opt.value)}
                className={`p-1.5 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-emerald-700 ${
                  active
                    ? isSunset
                      ? 'bg-amber-900/12 text-amber-950'
                      : 'bg-emerald-800/15 text-emerald-900 dark:bg-emerald-400/22 dark:text-emerald-200'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
