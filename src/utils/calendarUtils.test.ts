import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getWeekDays,
  getMonthGrid,
  layoutDayEvents,
  parseQuickAddEvent,
  validateEventDraft,
  draftToGoogleEventPayload,
} from './calendarUtils';
import type { CalendarEvent } from '../types/calendar';

test('getWeekDays returns 7 consecutive days starting Sunday', () => {
  const anchor = new Date(2026, 11, 26); // Saturday
  const week = getWeekDays(anchor, 0);
  assert.equal(week.length, 7);
  assert.equal(week[0].getDay(), 0);
  assert.equal(week[6].getDate(), 26);
});

test('getMonthGrid always returns 42 dates covering the full month', () => {
  const grid = getMonthGrid(2026, 11, 0);
  assert.equal(grid.length, 42);
  assert.equal(grid[0].getDay(), 0);
});

test('layoutDayEvents separates overlapping events into side-by-side columns', () => {
  const day = new Date(2026, 11, 26);
  const events: CalendarEvent[] = [
    {
      id: 'a',
      calendarId: 'primary',
      summary: 'Morning Standup',
      isAllDay: false,
      start: { dateTime: new Date(2026, 11, 26, 9, 0).toISOString() },
      end: { dateTime: new Date(2026, 11, 26, 10, 0).toISOString() },
    },
    {
      id: 'b',
      calendarId: 'primary',
      summary: 'Design Review',
      isAllDay: false,
      start: { dateTime: new Date(2026, 11, 26, 9, 30).toISOString() },
      end: { dateTime: new Date(2026, 11, 26, 10, 30).toISOString() },
    },
    {
      id: 'c',
      calendarId: 'primary',
      summary: 'Lunch Walk',
      isAllDay: false,
      start: { dateTime: new Date(2026, 11, 26, 12, 0).toISOString() },
      end: { dateTime: new Date(2026, 11, 26, 13, 0).toISOString() },
    },
  ];

  const placed = layoutDayEvents(events, day);
  assert.equal(placed.length, 3);
  const a = placed.find((p) => p.event.id === 'a')!;
  const b = placed.find((p) => p.event.id === 'b')!;
  const c = placed.find((p) => p.event.id === 'c')!;
  assert.equal(a.totalColumns, 2);
  assert.equal(b.totalColumns, 2);
  assert.notEqual(a.column, b.column);
  assert.equal(c.totalColumns, 1);
  assert.equal(c.column, 0);
});

test('parseQuickAddEvent extracts title, date, time range, and location', () => {
  const now = new Date(2026, 11, 26, 9, 0); // Sat Dec 26 2026
  const draft = parseQuickAddEvent('Coffee with Maya tomorrow 2:30-3:30pm at Pine Roasters', 'primary', now);
  assert.ok(draft);
  assert.equal(draft.summary, 'Coffee with Maya');
  assert.equal(draft.startDate, '2026-12-27');
  assert.equal(draft.startTime, '14:30');
  assert.equal(draft.endTime, '15:30');
  assert.equal(draft.location, 'Pine Roasters');
  assert.equal(draft.isAllDay, false);
});

test('validateEventDraft rejects missing title and inverted times', () => {
  const missingTitle = validateEventDraft({
    calendarId: 'primary',
    summary: '   ',
    description: '',
    location: '',
    isAllDay: false,
    startDate: '2026-12-26',
    startTime: '10:00',
    endDate: '2026-12-26',
    endTime: '11:00',
  });
  assert.ok(missingTitle);

  const inverted = validateEventDraft({
    calendarId: 'primary',
    summary: 'Meeting',
    description: '',
    location: '',
    isAllDay: false,
    startDate: '2026-12-26',
    startTime: '14:00',
    endDate: '2026-12-26',
    endTime: '13:00',
  });
  assert.ok(inverted);
});

test('draftToGoogleEventPayload uses exclusive end date for all-day events', () => {
  const payload = draftToGoogleEventPayload({
    calendarId: 'primary',
    summary: 'Cabin Retreat',
    description: '',
    location: '',
    isAllDay: true,
    startDate: '2026-12-26',
    startTime: '09:00',
    endDate: '2026-12-27',
    endTime: '10:00',
  });
  assert.equal(payload.start.date, '2026-12-26');
  assert.equal(payload.end.date, '2026-12-28');
});
