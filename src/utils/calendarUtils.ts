import type { CalendarEvent, EventDraft, PositionedEvent } from '../types/calendar';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function toTimeInput(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  return next;
}

export function startOfWeek(date: Date, weekStartsOn: 0 | 1 = 0): Date {
  const d = startOfDay(date);
  const diff = (d.getDay() - weekStartsOn + 7) % 7;
  return addDays(d, -diff);
}

export function getWeekDays(anchor: Date, weekStartsOn: 0 | 1 = 0): Date[] {
  const start = startOfWeek(anchor, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function getMonthGrid(year: number, monthIndex: number, weekStartsOn: 0 | 1 = 0): Date[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const gridStart = startOfWeek(firstOfMonth, weekStartsOn);
  return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatHourLabel(hour: number): string {
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

export function formatTimeShort(date: Date): string {
  const h = date.getHours();
  const m = date.getMinutes();
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${pad2(m)} ${suffix}`;
}

export function formatEventTimeRange(event: CalendarEvent): string {
  if (event.isAllDay) return 'All day';
  const start = event.start.dateTime ? new Date(event.start.dateTime) : null;
  const end = event.end.dateTime ? new Date(event.end.dateTime) : null;
  if (!start) return '';
  if (!end) return formatTimeShort(start);
  return `${formatTimeShort(start)} – ${formatTimeShort(end)}`;
}

export function eventOccursOnDay(event: CalendarEvent, day: Date): boolean {
  const dayKey = toDateKey(day);
  if (event.isAllDay && event.start.date && event.end.date) {
    // Google Calendar all-day end.date is exclusive
    return dayKey >= event.start.date && dayKey < event.end.date;
  }
  if (!event.start.dateTime) return false;
  const start = new Date(event.start.dateTime);
  const end = event.end.dateTime ? new Date(event.end.dateTime) : new Date(start.getTime() + 3600000);
  const dayStart = startOfDay(day).getTime();
  const dayEnd = addDays(day, 1).getTime();
  return start.getTime() < dayEnd && end.getTime() > dayStart;
}

/**
 * Computes non-overlapping side-by-side columns for timed events on a single day.
 */
export function layoutDayEvents(events: CalendarEvent[], day: Date): PositionedEvent[] {
  const dayStartMs = startOfDay(day).getTime();
  const dayEndMs = addDays(day, 1).getTime();

  const items = events
    .filter((ev) => !ev.isAllDay && ev.start.dateTime && eventOccursOnDay(ev, day))
    .map((ev) => {
      const s = new Date(ev.start.dateTime!).getTime();
      const e = ev.end.dateTime ? new Date(ev.end.dateTime).getTime() : s + 3600000;
      const clampedStart = Math.max(s, dayStartMs);
      const clampedEnd = Math.min(Math.max(e, clampedStart + 15 * 60000), dayEndMs);
      return {
        event: ev,
        startMinutes: (clampedStart - dayStartMs) / 60000,
        endMinutes: (clampedEnd - dayStartMs) / 60000,
      };
    })
    .sort((a, b) => a.startMinutes - b.startMinutes || b.endMinutes - a.endMinutes);

  const positioned: PositionedEvent[] = [];
  let cluster: PositionedEvent[] = [];
  let clusterEnd = -1;
  let colEnds: number[] = [];

  const finalizeCluster = () => {
    const total = Math.max(1, colEnds.length);
    for (const item of cluster) {
      item.totalColumns = total;
      positioned.push(item);
    }
    cluster = [];
    colEnds = [];
    clusterEnd = -1;
  };

  for (const item of items) {
    if (cluster.length > 0 && item.startMinutes >= clusterEnd) {
      finalizeCluster();
    }

    let placedCol = colEnds.findIndex((end) => end <= item.startMinutes);
    if (placedCol === -1) {
      placedCol = colEnds.length;
      colEnds.push(item.endMinutes);
    } else {
      colEnds[placedCol] = item.endMinutes;
    }

    cluster.push({
      ...item,
      column: placedCol,
      totalColumns: 1,
    });
    clusterEnd = Math.max(clusterEnd, item.endMinutes);
  }

  if (cluster.length > 0) {
    finalizeCluster();
  }

  return positioned;
}

export function buildDefaultDraft(
  calendarId: string,
  baseDate: Date = new Date(),
  startHour?: number
): EventDraft {
  const date = startOfDay(baseDate);
  const hour = startHour ?? Math.min(22, Math.max(8, new Date().getHours() + 1));
  const endHour = Math.min(23, hour + 1);
  return {
    calendarId,
    summary: '',
    description: '',
    location: '',
    isAllDay: false,
    startDate: toDateKey(date),
    startTime: `${pad2(hour)}:00`,
    endDate: toDateKey(date),
    endTime: endHour === hour ? `${pad2(hour)}:45` : `${pad2(endHour)}:00`,
  };
}

export function eventToDraft(event: CalendarEvent): EventDraft {
  if (event.isAllDay && event.start.date) {
    const startD = parseDateKey(event.start.date);
    const exclEnd = event.end.date ? parseDateKey(event.end.date) : addDays(startD, 1);
    const inclusiveEnd = addDays(exclEnd, -1);
    return {
      id: event.id,
      calendarId: event.calendarId,
      summary: event.summary,
      description: event.description || '',
      location: event.location || '',
      isAllDay: true,
      startDate: toDateKey(startD),
      startTime: '09:00',
      endDate: toDateKey(inclusiveEnd >= startD ? inclusiveEnd : startD),
      endTime: '10:00',
    };
  }

  const s = event.start.dateTime ? new Date(event.start.dateTime) : new Date();
  const e = event.end.dateTime ? new Date(event.end.dateTime) : new Date(s.getTime() + 3600000);
  return {
    id: event.id,
    calendarId: event.calendarId,
    summary: event.summary,
    description: event.description || '',
    location: event.location || '',
    isAllDay: false,
    startDate: toDateKey(s),
    startTime: toTimeInput(s),
    endDate: toDateKey(e),
    endTime: toTimeInput(e),
  };
}

export function draftToGoogleEventPayload(draft: EventDraft): {
  summary: string;
  description?: string;
  location?: string;
  start: { date?: string; dateTime?: string; timeZone?: string };
  end: { date?: string; dateTime?: string; timeZone?: string };
} {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  if (draft.isAllDay) {
    const startD = parseDateKey(draft.startDate);
    const endD = parseDateKey(draft.endDate);
    const exclusiveEnd = addDays(endD >= startD ? endD : startD, 1);
    return {
      summary: draft.summary.trim(),
      description: draft.description.trim() || undefined,
      location: draft.location.trim() || undefined,
      start: { date: toDateKey(startD) },
      end: { date: toDateKey(exclusiveEnd) },
    };
  }

  const [sh, sm] = draft.startTime.split(':').map(Number);
  const [eh, em] = draft.endTime.split(':').map(Number);
  const startDate = parseDateKey(draft.startDate);
  startDate.setHours(sh || 0, sm || 0, 0, 0);
  const endDate = parseDateKey(draft.endDate);
  endDate.setHours(eh || 0, em || 0, 0, 0);

  return {
    summary: draft.summary.trim(),
    description: draft.description.trim() || undefined,
    location: draft.location.trim() || undefined,
    start: { dateTime: startDate.toISOString(), timeZone },
    end: { dateTime: endDate.toISOString(), timeZone },
  };
}

const WEEKDAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WEEKDAY_SHORT = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function parseClockTime(raw: string): { h: number; m: number } | null {
  const match = raw.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!match) return null;
  let h = Number(match[1]);
  const m = match[2] ? Number(match[2]) : 0;
  const meridiem = match[3]?.toLowerCase();
  if (m > 59 || h > 23) return null;
  if (meridiem === 'pm' && h < 12) h += 12;
  if (meridiem === 'am' && h === 12) h = 0;
  return { h, m };
}

/**
 * Parses natural quick-add strings like:
 * - "Coffee with Maya tomorrow 10am"
 * - "Team sync Friday 2:30-3:30pm"
 * - "Dentist 9am at Oak Clinic"
 */
export function parseQuickAddEvent(
  input: string,
  calendarId: string,
  now: Date = new Date()
): EventDraft | null {
  const cleaned = input.trim();
  if (!cleaned) return null;

  let working = cleaned;
  let targetDate = startOfDay(now);
  let location = '';

  // Location extraction: "at <place>" at the end
  const locMatch = working.match(/\s+at\s+([^,]+)$/i);
  if (locMatch) {
    location = locMatch[1].trim();
    working = working.slice(0, locMatch.index).trim();
  }

  // Day keywords
  if (/\btomorrow\b/i.test(working)) {
    targetDate = addDays(targetDate, 1);
    working = working.replace(/\btomorrow\b/i, '').trim();
  } else if (/\btoday\b/i.test(working)) {
    working = working.replace(/\btoday\b/i, '').trim();
  } else {
    const dayRegex = new RegExp(`\\b(${[...WEEKDAY_NAMES, ...WEEKDAY_SHORT].join('|')})\\b`, 'i');
    const dm = working.match(dayRegex);
    if (dm) {
      const token = dm[1].toLowerCase();
      const targetIdx = WEEKDAY_NAMES.findIndex((n) => n === token || n.startsWith(token));
      if (targetIdx >= 0) {
        let delta = (targetIdx - targetDate.getDay() + 7) % 7;
        if (delta === 0) delta = 7;
        targetDate = addDays(targetDate, delta);
        working = working.replace(dm[0], '').trim();
      }
    }
  }

  // Time range e.g. "2:30-3:30pm" or "10am - 11am"
  let startClock: { h: number; m: number } | null = null;
  let endClock: { h: number; m: number } | null = null;

  const rangeMatch = working.match(
    /\b(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*(?:-|–|to)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i
  );
  if (rangeMatch) {
    const rawEnd = rangeMatch[2];
    const endMeridiem = rawEnd.match(/(am|pm)/i)?.[1] || '';
    const rawStart = /(am|pm)/i.test(rangeMatch[1])
      ? rangeMatch[1]
      : `${rangeMatch[1]}${endMeridiem}`;
    startClock = parseClockTime(rawStart);
    endClock = parseClockTime(rawEnd);
    working = working.replace(rangeMatch[0], '').trim();
  } else {
    const singleMatch = working.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i);
    if (singleMatch) {
      startClock = parseClockTime(singleMatch[1]);
      if (startClock) {
        endClock = { h: Math.min(23, startClock.h + 1), m: startClock.m };
      }
      working = working.replace(singleMatch[0], '').trim();
    }
  }

  // Strip leftover trailing prepositions like "on", "at", "from"
  const summary = working
    .replace(/\s+/g, ' ')
    .replace(/\s+(on|at|from)$/i, '')
    .trim();

  if (!summary) return null;

  if (!startClock || !endClock) {
    return {
      calendarId,
      summary,
      description: '',
      location,
      isAllDay: true,
      startDate: toDateKey(targetDate),
      startTime: '09:00',
      endDate: toDateKey(targetDate),
      endTime: '10:00',
    };
  }

  const endTotalMin = endClock.h * 60 + endClock.m;
  const startTotalMin = startClock.h * 60 + startClock.m;
  const safeEndTotal = endTotalMin > startTotalMin ? endTotalMin : Math.min(23 * 60 + 59, startTotalMin + 60);

  return {
    calendarId,
    summary,
    description: '',
    location,
    isAllDay: false,
    startDate: toDateKey(targetDate),
    startTime: `${pad2(startClock.h)}:${pad2(startClock.m)}`,
    endDate: toDateKey(targetDate),
    endTime: `${pad2(Math.floor(safeEndTotal / 60))}:${pad2(safeEndTotal % 60)}`,
  };
}

export function validateEventDraft(draft: EventDraft): string | null {
  if (!draft.summary.trim()) {
    return 'Please enter an event title.';
  }
  if (!draft.calendarId) {
    return 'Please select a calendar.';
  }
  if (draft.isAllDay) {
    if (draft.endDate < draft.startDate) {
      return 'End date must be on or after start date.';
    }
    return null;
  }
  const [sh, sm] = draft.startTime.split(':').map(Number);
  const [eh, em] = draft.endTime.split(':').map(Number);
  const start = parseDateKey(draft.startDate);
  start.setHours(sh || 0, sm || 0, 0, 0);
  const end = parseDateKey(draft.endDate);
  end.setHours(eh || 0, em || 0, 0, 0);
  if (end.getTime() <= start.getTime()) {
    return 'End time must be after start time.';
  }
  return null;
}

export function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(45, 106, 79, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
