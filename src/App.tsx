import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import type {
  CalendarEvent,
  CalendarInfo,
  CalendarViewMode,
  EventDraft,
  ForestMode,
  PendingConfirmation,
  TimeOverride,
} from './types/calendar';
import { getPhaseForHour, resolveHour } from './utils/timeOfDay';
import {
  addDays,
  buildDefaultDraft,
  eventToDraft,
  startOfWeek,
  toDateKey,
} from './utils/calendarUtils';
import {
  clearCachedToken,
  googleSignIn,
  initAuth,
  logout,
} from './services/firebaseAuth';
import {
  CalendarApiError,
  createCalendarEvent,
  deleteCalendarEvent,
  fetchCalendars,
  fetchEventsForCalendars,
  parseQuickAddWithGemini,
  updateCalendarEvent,
} from './services/calendarApi';
import { ThreeForestStage, type PerchRect } from './components/forest/ThreeForestStage';
import { Header } from './components/Header';
import { SignedOutLanding } from './components/SignedOutLanding';
import { CalendarSidebar } from './components/CalendarSidebar';
import { WeekView } from './components/WeekView';
import { AgendaView } from './components/AgendaView';
import { EventModal } from './components/EventModal';
import { ConfirmDialog } from './components/ConfirmDialog';

export default function App() {
  // Forest ambiance preferences
  const [forestMode, setForestMode] = useState<ForestMode>('full');
  const [timeOverride, setTimeOverride] = useState<TimeOverride>('auto');
  const [nowTick, setNowTick] = useState(() => new Date());

  // Auth state (strictly gated; no fake/mocked Workspace data)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Calendar UI & live data state
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [viewMode, setViewMode] = useState<CalendarViewMode>('week');
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [calendars, setCalendars] = useState<CalendarInfo[]>([]);
  const [enabledCalendarIds, setEnabledCalendarIds] = useState<Set<string>>(new Set());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loadingCalendars, setLoadingCalendars] = useState(false);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // Modals & celebration
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [activeDraft, setActiveDraft] = useState<EventDraft | null>(null);
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [quickAddBusy, setQuickAddBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [celebrationTrigger, setCelebrationTrigger] = useState(0);

  // Measure main frosted-glass card top edge so songbirds perch on it accurately
  const perchContainerRef = useRef<HTMLDivElement | null>(null);
  const [perchRect, setPerchRect] = useState<PerchRect | null>(null);

  // Update clock every minute for smooth automatic day-to-night cycle
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(new Date()), 60000);
    return () => window.clearInterval(id);
  }, []);

  const currentHour = useMemo(() => resolveHour(timeOverride, nowTick), [timeOverride, nowTick]);
  const currentPhase = useMemo(() => getPhaseForHour(currentHour), [currentHour]);
  const isNight = currentPhase === 'night';
  const isSunset = currentPhase === 'sunset';

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isNight);
  }, [isNight]);

  // Measure frosted card bounds for bird perching
  useEffect(() => {
    const el = perchContainerRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setPerchRect({ left: r.left, top: r.top, width: r.width, height: r.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure);
    };
  }, [needsAuth, isCheckingAuth, sidebarOpen]);

  // Toast auto-dismiss
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Initialize Firebase Auth listener
  useEffect(() => {
    return initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
  }, []);

  const handleAuthError = useCallback((err: unknown) => {
    if (err instanceof CalendarApiError && err.status === 401) {
      clearCachedToken();
      setToken(null);
      setNeedsAuth(true);
      setAuthNotice('Your Google Calendar session expired. Please sign in again.');
      return true;
    }
    return false;
  }, []);

  const loadCalendars = useCallback(
    async (activeToken: string) => {
      setLoadingCalendars(true);
      setApiError(null);
      try {
        const list = await fetchCalendars(activeToken);
        setCalendars(list);
        setEnabledCalendarIds(
          new Set(list.filter((c) => c.selected !== false).map((c) => c.id))
        );
      } catch (err) {
        if (!handleAuthError(err)) {
          setApiError(err instanceof Error ? err.message : 'Unable to load calendars.');
        }
      } finally {
        setLoadingCalendars(false);
      }
    },
    [handleAuthError]
  );

  const loadEvents = useCallback(
    async (activeToken: string, cals: CalendarInfo[], enabled: Set<string>, anchor: Date, view: CalendarViewMode) => {
      const activeCals = cals.filter((c) => enabled.has(c.id));
      if (activeCals.length === 0) {
        setEvents([]);
        return;
      }
      setLoadingEvents(true);
      setApiError(null);
      try {
        const timeMin = view === 'week' ? startOfWeek(anchor, 0) : addDays(anchor, -1);
        const timeMax = view === 'week' ? addDays(timeMin, 7) : addDays(anchor, 31);
        const fetched = await fetchEventsForCalendars(activeToken, activeCals, timeMin, timeMax);
        setEvents(fetched);
      } catch (err) {
        if (!handleAuthError(err)) {
          setApiError(err instanceof Error ? err.message : 'Unable to load events.');
        }
      } finally {
        setLoadingEvents(false);
      }
    },
    [handleAuthError]
  );

  useEffect(() => {
    if (token && !needsAuth) {
      loadCalendars(token);
    }
  }, [token, needsAuth, loadCalendars]);

  useEffect(() => {
    if (token && !needsAuth && calendars.length > 0) {
      loadEvents(token, calendars, enabledCalendarIds, selectedDate, viewMode);
    }
  }, [token, needsAuth, calendars, enabledCalendarIds, selectedDate, viewMode, loadEvents]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const res = await googleSignIn();
      setUser(res.user);
      setToken(res.accessToken);
      setNeedsAuth(false);
    } catch (err) {
      console.error('Google sign-in failed:', err);
      setAuthNotice('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setToken(null);
    setCalendars([]);
    setEvents([]);
    setEnabledCalendarIds(new Set());
    setNeedsAuth(true);
  };

  const handleToggleCalendar = (id: string) => {
    setEnabledCalendarIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const primaryCalendarId = useMemo(() => {
    const primary = calendars.find((c) => c.primary);
    return primary?.id || calendars[0]?.id || 'primary';
  }, [calendars]);

  const getCalendarName = (id: string) =>
    calendars.find((c) => c.id === id)?.summary || id;

  const openCreateModal = (date: Date = selectedDate, hour?: number) => {
    setModalMode('create');
    setActiveDraft(buildDefaultDraft(primaryCalendarId, date, hour));
    setModalOpen(true);
  };

  const openEditModal = (ev: CalendarEvent) => {
    setModalMode('edit');
    setActiveDraft(eventToDraft(ev));
    setModalOpen(true);
  };

  const handleQuickAdd = async (input: string) => {
    if (!token) return;
    setQuickAddBusy(true);
    setApiError(null);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const parsed = await parseQuickAddWithGemini(
        token,
        input,
        toDateKey(selectedDate),
        tz
      );
      setModalMode('create');
      setActiveDraft({
        calendarId: primaryCalendarId,
        summary: parsed.summary || input,
        description: parsed.description || '',
        location: parsed.location || '',
        isAllDay: Boolean(parsed.isAllDay),
        startDate: parsed.startDate || toDateKey(selectedDate),
        startTime: parsed.startTime || '09:00',
        endDate: parsed.endDate || parsed.startDate || toDateKey(selectedDate),
        endTime: parsed.endTime || '10:00',
      });
      setModalOpen(true);
    } catch (err) {
      if (!handleAuthError(err)) {
        setApiError(err instanceof Error ? err.message : 'Unable to parse quick-add event.');
      }
    } finally {
      setQuickAddBusy(false);
    }
  };

  // Every create/update/delete passes through the explicit Confirmation Dialog
  const requestSaveConfirmation = (draft: EventDraft) => {
    if (!token) return;
    const isUpdate = modalMode === 'edit' && Boolean(draft.id);
    const when = draft.isAllDay
      ? `${draft.startDate}${draft.endDate !== draft.startDate ? ` – ${draft.endDate}` : ''} (All day)`
      : `${draft.startDate} ${draft.startTime} – ${draft.endTime}`;

    setConfirmation({
      kind: isUpdate ? 'update' : 'create',
      title: isUpdate ? 'Update calendar event?' : 'Create calendar event?',
      description: isUpdate
        ? 'This will update the event on your Google Calendar.'
        : 'This will add a new event to your Google Calendar.',
      confirmLabel: isUpdate ? 'Confirm update' : 'Create event',
      details: [
        { label: 'Title', value: draft.summary.trim() },
        { label: 'Calendar', value: getCalendarName(draft.calendarId) },
        { label: 'When', value: when },
        ...(draft.location.trim() ? [{ label: 'Location', value: draft.location.trim() }] : []),
      ],
      onConfirm: async () => {
        if (isUpdate) {
          await updateCalendarEvent(token, draft);
          setToast(`Updated "${draft.summary.trim()}"`);
        } else {
          await createCalendarEvent(token, draft);
          setToast(`Created "${draft.summary.trim()}"`);
          setCelebrationTrigger((c) => c + 1);
        }
        setModalOpen(false);
        await loadEvents(token, calendars, enabledCalendarIds, selectedDate, viewMode);
      },
    });
  };

  const requestDeleteConfirmation = (draft: EventDraft) => {
    if (!token || !draft.id) return;
    setConfirmation({
      kind: 'delete',
      title: 'Delete calendar event?',
      description: `Are you sure you want to permanently delete "${draft.summary}" from your Google Calendar?`,
      confirmLabel: 'Delete event',
      details: [
        { label: 'Title', value: draft.summary },
        { label: 'Calendar', value: getCalendarName(draft.calendarId) },
        { label: 'Date', value: draft.startDate },
      ],
      onConfirm: async () => {
        await deleteCalendarEvent(token, draft.calendarId, draft.id!);
        setToast(`Deleted "${draft.summary}"`);
        setModalOpen(false);
        await loadEvents(token, calendars, enabledCalendarIds, selectedDate, viewMode);
      },
    });
  };

  const handleConfirmAction = async () => {
    if (!confirmation) return;
    setConfirmBusy(true);
    try {
      await confirmation.onConfirm();
      setConfirmation(null);
    } catch (err) {
      setConfirmation(null);
      if (!handleAuthError(err)) {
        setApiError(err instanceof Error ? err.message : 'Unable to save calendar change.');
      }
    } finally {
      setConfirmBusy(false);
    }
  };

  const headerDateLabel = useMemo(() => {
    if (viewMode === 'agenda') {
      return selectedDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    }
    const start = startOfWeek(selectedDate, 0);
    const end = addDays(start, 6);
    if (start.getMonth() === end.getMonth()) {
      return `${start.toLocaleDateString(undefined, { month: 'long' })} ${start.getFullYear()}`;
    }
    return `${start.toLocaleDateString(undefined, { month: 'short' })} – ${end.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`;
  }, [selectedDate, viewMode]);

  const glassContainer = isSunset
    ? 'bg-amber-50/90 border-amber-100/90 text-stone-900 ring-1 ring-inset ring-white/55'
    : 'bg-white/90 dark:bg-[#0c1b18]/90 border-white/80 dark:border-emerald-200/18 text-slate-900 dark:text-slate-50 ring-1 ring-inset ring-white/45 dark:ring-white/5';

  return (
    <div className="relative h-screen w-screen overflow-hidden flex flex-col">
      {/* Full-bleed living 2.5D/3D WebGL forest diorama (pointer-events-none) */}
      <ThreeForestStage
        mode={forestMode}
        hour={currentHour}
        perchRect={perchRect}
        celebrationTrigger={celebrationTrigger}
      />

      {/* Clean Top Bar with Forest World & Lighting controls */}
      <Header
        forestMode={forestMode}
        onForestModeChange={setForestMode}
        timeOverride={timeOverride}
        onTimeOverrideChange={setTimeOverride}
        showSidebarToggle={!needsAuth && !isCheckingAuth}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        isSunset={isSunset}
      />

      {isCheckingAuth ? (
        <main className="relative z-10 flex-1 flex items-center justify-center p-6 pointer-events-none">
          <div className={`px-6 py-4 rounded-2xl border backdrop-blur-xl text-sm shadow-lg ${glassContainer}`}>
            Checking Google session…
          </div>
        </main>
      ) : needsAuth || !user ? (
        <SignedOutLanding
          onSignIn={handleSignIn}
          isSigningIn={isSigningIn}
          notice={authNotice}
          cardRef={perchContainerRef}
          isSunset={isSunset}
        />
      ) : (
        <main className="relative z-10 flex-1 min-h-0 px-3 sm:px-6 pb-9 sm:pb-16 pt-2 flex flex-col pointer-events-none">
          <div
            ref={perchContainerRef}
            className={`pointer-events-auto flex-1 min-h-0 w-full max-w-[1380px] mx-auto rounded-2xl border backdrop-blur-xl shadow-[0_28px_75px_-22px_rgba(8,24,18,0.42)] flex flex-col md:flex-row overflow-hidden ${glassContainer}`}
          >
            {/* Collapsible Left Sidebar */}
            <CalendarSidebar
              open={sidebarOpen}
              user={user}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              calendars={calendars}
              enabledCalendarIds={enabledCalendarIds}
              onToggleCalendar={handleToggleCalendar}
              onQuickAdd={handleQuickAdd}
              quickAddBusy={quickAddBusy}
              onCreateClick={() => openCreateModal(selectedDate)}
              onSignOut={handleSignOut}
              loadingCalendars={loadingCalendars}
            />

            {/* Main Schedule Viewport */}
            <section className="flex-1 min-w-0 min-h-0 flex flex-col">
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-900/10 dark:border-white/10">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedDate(new Date())}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-900/15 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                  >
                    Today
                  </button>
                  <div className="flex items-center">
                    <button
                      type="button"
                      aria-label={viewMode === 'week' ? 'Previous week' : 'Previous month'}
                      onClick={() => setSelectedDate((d) => addDays(d, viewMode === 'week' ? -7 : -30))}
                      className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={viewMode === 'week' ? 'Next week' : 'Next month'}
                      onClick={() => setSelectedDate((d) => addDays(d, viewMode === 'week' ? 7 : 30))}
                      className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                  <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight truncate ml-1">
                    {headerDateLabel}
                  </h1>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Refresh calendars and events"
                    onClick={() => {
                      if (token) {
                        loadEvents(token, calendars, enabledCalendarIds, selectedDate, viewMode);
                      }
                    }}
                    className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                  >
                    <RefreshCw className={`w-4 h-4 ${loadingEvents ? 'animate-spin' : ''}`} />
                  </button>

                  <div
                    role="group"
                    aria-label="Calendar view"
                    className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08]"
                  >
                    <button
                      type="button"
                      aria-pressed={viewMode === 'week'}
                      onClick={() => setViewMode('week')}
                      className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        viewMode === 'week'
                          ? 'bg-white dark:bg-emerald-600 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Week
                    </button>
                    <button
                      type="button"
                      aria-pressed={viewMode === 'agenda'}
                      onClick={() => setViewMode('agenda')}
                      className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        viewMode === 'agenda'
                          ? 'bg-white dark:bg-emerald-600 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Agenda
                    </button>
                  </div>
                </div>
              </div>

              {apiError && (
                <div
                  role="alert"
                  className="mx-4 mt-3 px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3"
                >
                  <span>{apiError}</span>
                  <button
                    type="button"
                    onClick={() => token && loadCalendars(token)}
                    className="font-semibold underline shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}

              {viewMode === 'week' ? (
                <WeekView
                  selectedDate={selectedDate}
                  events={events}
                  loading={loadingEvents}
                  hasEnabledCalendars={enabledCalendarIds.size > 0 || calendars.length === 0}
                  onSelectEvent={openEditModal}
                  onCreateAtSlot={(date, hour) => openCreateModal(date, hour)}
                />
              ) : (
                <AgendaView
                  selectedDate={selectedDate}
                  events={events}
                  loading={loadingEvents}
                  onSelectEvent={openEditModal}
                  onCreateClick={() => openCreateModal(selectedDate)}
                />
              )}
            </section>
          </div>
        </main>
      )}

      {/* Create / Edit Event Modal */}
      <EventModal
        open={modalOpen}
        mode={modalMode}
        initialDraft={activeDraft}
        calendars={calendars}
        onClose={() => setModalOpen(false)}
        onSubmitDraft={requestSaveConfirmation}
        onRequestDelete={requestDeleteConfirmation}
      />

      {/* Explicit Confirmation Dialog for all Calendar mutations */}
      <ConfirmDialog
        confirmation={confirmation}
        busy={confirmBusy}
        onCancel={() => setConfirmation(null)}
        onConfirm={handleConfirmAction}
      />

      {/* Subtle status toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-emerald-950/92 dark:bg-emerald-800/95 backdrop-blur-md border border-emerald-200/20 text-white text-xs font-medium shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
