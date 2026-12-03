import { hasAssistant, type CalendarAssistant, type CalendarSummary } from '@shared-calendar/shared';
import type { CalendarRecord } from './calendarDb';

// What the routes answer of a calendar's assistant, from the calendar's item
// (docs/CALENDAR_KEYS_ARCHITECTURE.md section 8). Nothing here reads a key: all a calendar's item
// holds of one is its last characters and when it was saved.

/** Whether a calendar has a key of its own and whether it may use the platform's. */
export function assistantOf(calendar: Pick<CalendarRecord, 'globalKeyAllowed' | 'assistantKey'>): CalendarSummary['assistant'] {
  return { ownKey: calendar.assistantKey !== undefined, globalKeyAllowed: calendar.globalKeyAllowed };
}

/** Whether a calendar has the assistant: a key of its own, the platform's allowed, or both. */
export function calendarHasAssistant(calendar: Pick<CalendarRecord, 'globalKeyAllowed' | 'assistantKey'>): boolean {
  return hasAssistant(assistantOf(calendar));
}

/** A calendar's assistant as its Administrator and a super-user are answered it. */
export function calendarAssistant(calendar: Pick<CalendarRecord, 'calendarId' | 'globalKeyAllowed' | 'assistantKey'>): CalendarAssistant {
  const { assistantKey } = calendar;
  return {
    calendarId: calendar.calendarId,
    globalKeyAllowed: calendar.globalKeyAllowed,
    ownKey: assistantKey ? { endsWith: assistantKey.endsWith, setAt: assistantKey.setAt } : null,
    available: calendarHasAssistant(calendar),
  };
}

/**
 * What choosing who pays a conversation needs of a calendar the person joined
 * (docs/CALENDAR_KEYS_ARCHITECTURE.md section 4.1): when they joined it, whether it has a key of
 * its own, saved when, and whether it may use the platform's. Nothing of the key itself.
 */
export type PayerCalendar = { calendarId: string; acceptedAt: string; ownKey: { setAt: string } | null; globalKeyAllowed: boolean };

/** A calendar the person joined at `acceptedAt`, as the choice of who pays reads it. */
export function payerCalendar(calendar: Pick<CalendarRecord, 'calendarId' | 'globalKeyAllowed' | 'assistantKey'>, acceptedAt: string): PayerCalendar {
  return { calendarId: calendar.calendarId, acceptedAt, ownKey: calendar.assistantKey ? { setAt: calendar.assistantKey.setAt } : null, globalKeyAllowed: calendar.globalKeyAllowed };
}
