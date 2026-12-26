import type { CalendarEvent, CalendarInfo, EventDraft } from '../types/calendar';
import { draftToGoogleEventPayload } from '../utils/calendarUtils';

export class CalendarApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(url: string, token: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });

  if (res.status === 204) {
    return undefined as unknown as T;
  }

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const msg =
      data?.error?.message ||
      data?.error ||
      `Calendar request failed (${res.status})`;
    throw new CalendarApiError(msg, res.status);
  }

  return data as T;
}

export async function fetchCalendars(token: string): Promise<CalendarInfo[]> {
  const data = await apiFetch<{ items?: any[] }>('/api/calendar/calendars', token);
  const items = Array.isArray(data.items) ? data.items : [];
  return items
    .map((item) => ({
      id: item.id as string,
      summary: (item.summaryOverride || item.summary || 'Untitled calendar') as string,
      description: item.description as string | undefined,
      backgroundColor: (item.backgroundColor || '#2D6A4F') as string,
      foregroundColor: item.foregroundColor as string | undefined,
      primary: Boolean(item.primary),
      accessRole: item.accessRole as string | undefined,
      selected: item.selected !== false,
      timeZone: item.timeZone as string | undefined,
    }))
    .sort((a, b) => (a.primary ? -1 : b.primary ? 1 : a.summary.localeCompare(b.summary)));
}

function normalizeEvent(raw: any, calendar: CalendarInfo): CalendarEvent {
  const isAllDay = Boolean(raw.start?.date && !raw.start?.dateTime);
  return {
    id: raw.id as string,
    calendarId: calendar.id,
    calendarColor: calendar.backgroundColor,
    calendarName: calendar.summary,
    summary: (raw.summary || '(No title)') as string,
    description: raw.description as string | undefined,
    location: raw.location as string | undefined,
    htmlLink: raw.htmlLink as string | undefined,
    start: raw.start || {},
    end: raw.end || {},
    isAllDay,
    status: raw.status as string | undefined,
    attendees: Array.isArray(raw.attendees) ? raw.attendees : undefined,
  };
}

export async function fetchEventsForCalendars(
  token: string,
  calendars: CalendarInfo[],
  timeMin: Date,
  timeMax: Date
): Promise<CalendarEvent[]> {
  const results = await Promise.all(
    calendars.map(async (cal) => {
      const params = new URLSearchParams({
        calendarId: cal.id,
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString(),
      });
      const data = await apiFetch<{ items?: any[] }>(`/api/calendar/events?${params.toString()}`, token);
      const items = Array.isArray(data.items) ? data.items : [];
      return items
        .filter((item) => item.status !== 'cancelled')
        .map((item) => normalizeEvent(item, cal));
    })
  );

  return results.flat();
}

export async function createCalendarEvent(token: string, draft: EventDraft): Promise<any> {
  const payload = draftToGoogleEventPayload(draft);
  return apiFetch('/api/calendar/events', token, {
    method: 'POST',
    body: JSON.stringify({
      calendarId: draft.calendarId,
      event: payload,
    }),
  });
}

export async function updateCalendarEvent(token: string, draft: EventDraft): Promise<any> {
  if (!draft.id) {
    throw new CalendarApiError('Missing event ID for update.', 400);
  }
  const payload = draftToGoogleEventPayload(draft);
  return apiFetch(`/api/calendar/events/${encodeURIComponent(draft.id)}`, token, {
    method: 'PATCH',
    body: JSON.stringify({
      calendarId: draft.calendarId,
      event: payload,
    }),
  });
}

export async function deleteCalendarEvent(
  token: string,
  calendarId: string,
  eventId: string
): Promise<void> {
  const params = new URLSearchParams({ calendarId });
  await apiFetch(`/api/calendar/events/${encodeURIComponent(eventId)}?${params.toString()}`, token, {
    method: 'DELETE',
  });
}

export interface QuickAddParsedPayload {
  summary: string;
  location: string;
  description: string;
  isAllDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
}

export async function parseQuickAddWithGemini(
  token: string,
  text: string,
  referenceDate: string,
  timeZone: string
): Promise<QuickAddParsedPayload> {
  const data = await apiFetch<{ draft?: QuickAddParsedPayload }>(
    '/api/calendar/quick-add-parse',
    token,
    {
      method: 'POST',
      body: JSON.stringify({ text, referenceDate, timeZone }),
    }
  );
  if (!data?.draft || typeof data.draft.summary !== 'string') {
    throw new CalendarApiError('Invalid response from quick-add parser.', 502);
  }
  return data.draft;
}
