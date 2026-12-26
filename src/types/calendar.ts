export type ForestMode = 'full' | 'calm' | 'minimal';

export type TimeOverride = 'auto' | 'morning' | 'afternoon' | 'sunset' | 'night';

export type TimePhase = 'morning' | 'afternoon' | 'sunset' | 'night';

export type CalendarViewMode = 'week' | 'agenda';

export interface CalendarInfo {
  id: string;
  summary: string;
  description?: string;
  backgroundColor: string;
  foregroundColor?: string;
  primary?: boolean;
  accessRole?: string;
  selected?: boolean;
  timeZone?: string;
}

export interface CalendarEventDate {
  dateTime?: string;
  date?: string;
  timeZone?: string;
}

export interface CalendarEvent {
  id: string;
  calendarId: string;
  calendarColor?: string;
  calendarName?: string;
  summary: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start: CalendarEventDate;
  end: CalendarEventDate;
  isAllDay: boolean;
  status?: string;
  attendees?: Array<{
    email: string;
    displayName?: string;
    responseStatus?: string;
  }>;
}

export interface EventDraft {
  id?: string;
  calendarId: string;
  summary: string;
  description: string;
  location: string;
  isAllDay: boolean;
  startDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endDate: string;   // YYYY-MM-DD
  endTime: string;   // HH:mm
}

export interface PendingConfirmation {
  kind: 'create' | 'update' | 'delete';
  title: string;
  description: string;
  confirmLabel: string;
  details: Array<{ label: string; value: string }>;
  onConfirm: () => Promise<void>;
}

export interface PositionedEvent {
  event: CalendarEvent;
  startMinutes: number;
  endMinutes: number;
  column: number;
  totalColumns: number;
}
