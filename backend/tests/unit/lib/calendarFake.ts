import type { Actor } from '@shared-calendar/shared';
import { checkBooking, checkChange } from '../../../src/lib/calendarRules';
import type { tableFake } from './tableFake';

// Two calendars with their people, on the table in memory, for the tests that play whole writes
// against each other (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 10.3 and 10.4): each calendar
// has one type with room for several people and is open every Monday 08:00–12:00 local, which on
// Monday 2026-11-16 is 07:00Z–11:00Z. The bookings go through the real rules.
type CalendarDb = typeof import('../../../src/lib/calendarDb');
type Table = ReturnType<typeof tableFake>;

export const A = '01M6DMBE008N3QKX5R2D7W9VT4';
export const B = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
export const ADA = '11111111-1111-4111-8111-111111111111';
export const BEA = '44444444-4444-4444-8444-444444444444';
export const ALICE = '22222222-2222-4222-8222-222222222222';
export const BOB = '33333333-3333-4333-8333-333333333333';
export const ROOT = { id: '99999999-9999-4999-8999-999999999999', role: 'superuser' } as const;
export const ZONE = 'Europe/Rome';
export const NOW = '2026-11-10T09:00:00.000Z';
export const TODAY = '2026-11-10';
export const TYPE = '01JC0000000000000000000001';
export const ADMIN_OF: Record<string, Actor> = { [A]: { id: ADA, role: 'admin' }, [B]: { id: BEA, role: 'admin' } };

/** The n-th hour of Monday 2026-11-16 from 07:00Z, the first slot of the day: 0 to 3 are slots. */
export const hour = (n: number) => new Date(Date.parse('2026-11-16T07:00:00.000Z') + n * 3_600_000).toISOString();

/** Each new identifier in turn, in the order they are asked for. */
export function counter(prefix: string): () => string {
  let n = 0;
  return () => `${prefix}${String(++n).padStart(26 - prefix.length, '0')}`;
}

/** The calendars A and B, each with its Administrator, its type and its Monday, and alice and bob Users of both. */
export async function twoCalendars(db: CalendarDb): Promise<void> {
  for (const [calendarId, name, administratorId] of [[A, 'Studio', ADA], [B, 'Piscina', BEA]] as const) {
    await db.createCalendar({ calendarId, name, administratorId, by: ROOT }, NOW);
    await db.acceptLink(calendarId, administratorId, NOW);
    await db.createType(calendarId, { typeId: TYPE, name: 'Visit', nameKey: 'visit', capacity: 5 }, NOW, () => null);
    await db.createPattern(calendarId, { patternId: 'P1', weekday: 1, start: '08:00', end: '12:00', typeId: TYPE, validFrom: '2026-11-01', validUntil: null }, TODAY, NOW, () => null);
    for (const personId of [ALICE, BOB]) {
      await db.inviteUser(calendarId, personId, { id: administratorId, role: 'admin' }, NOW);
      await db.acceptLink(calendarId, personId, NOW);
    }
  }
}

/** A booking through the real rules: by the User themself, or by the calendar's Administrator for them. */
export function book(db: CalendarDb, calendarId: string, appointmentId: string, userId: string, start: string, end: string, by: 'user' | 'admin' = 'user') {
  const actor: Actor = by === 'user' ? { id: userId, role: 'user' } : ADMIN_OF[calendarId]!;
  return db.bookAppointment(calendarId, { appointmentId, eventId: `EV-${appointmentId}`, userId, start, end, note: null, by: actor }, TODAY, NOW, (state, settings, personBusy) =>
    checkBooking({ start, end, role: by, userId, settings, state, personBusy, now: NOW, today: TODAY, zone: ZONE }),
  );
}

/** A change through the real rules, by the calendar's Administrator. */
export function change(db: CalendarDb, calendarId: string, appointmentId: string, newAppointmentId: string, start: string, end: string) {
  const by = ADMIN_OF[calendarId]!;
  return db.changeAppointment(calendarId, { appointmentId, newAppointmentId, eventId: `EV-${newAppointmentId}`, start, end, note: undefined, by }, TODAY, NOW, (appointment, state, settings, personBusy) =>
    checkChange({ appointment, caller: { role: 'admin', sub: by.id }, start, end, settings, state, personBusy, now: NOW, today: TODAY, zone: ZONE }),
  );
}

/** A cancellation by the calendar's Administrator, which no rule of these tests refuses. */
export function cancel(db: CalendarDb, calendarId: string, appointmentId: string) {
  return db.cancelAppointment(calendarId, { appointmentId, eventId: `EV-X-${appointmentId}`, by: ADMIN_OF[calendarId]! }, NOW, () => null);
}

const partition = (item: Record<string, unknown>) => String(item.PK);

// The items of one partition, as stored, in the order of their sort keys.
const partitionOf = (table: Table, pk: string) => table.all().filter((item) => item.PK === pk).sort((a, b) => (String(a.SK) < String(b.SK) ? -1 : 1));

/** The appointments of a calendar, as stored, by start. */
export const appointmentsOf = (table: Table, calendarId: string) => partitionOf(table, `CAL#${calendarId}#APPT`);
/** The events of a calendar, as stored. */
export const eventsOf = (table: Table, calendarId: string) => partitionOf(table, `CAL#${calendarId}#EVENT`);
/** The booked times of a person, as stored, by start. */
export const busyOf = (table: Table, personId: string) => partitionOf(table, `PERSON#${personId}#BUSY`);

/**
 * What must hold after every write (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.2): an
 * appointment in the status `booked` has exactly one booked time, under its person, with its
 * start, its end and its calendar; any other appointment has none; and there is no booked time
 * without its appointment.
 */
export function expectBookedTimesInStep(table: Table): void {
  const expected = table
    .all()
    .filter((item) => /^CAL#[^#]+#APPT$/.test(partition(item)) && item.status === 'booked')
    .map((item) => ({ PK: `PERSON#${String(item.userId)}#BUSY`, SK: item.SK, end: item.end, calendarId: partition(item).split('#')[1] }));
  const stored = table.all().filter((item) => partition(item).endsWith('#BUSY'));
  const order = (a: Record<string, unknown>, b: Record<string, unknown>) => (`${String(a.PK)}|${String(a.SK)}` < `${String(b.PK)}|${String(b.SK)}` ? -1 : 1);
  expect([...stored].sort(order)).toEqual(expected.sort(order));
}
