import { AdminDeleteUserCommand, AdminListGroupsForUserCommand, AdminUserGlobalSignOutCommand } from '@aws-sdk/client-cognito-identity-provider';
import { A, ADA, ALICE, appointmentsOf, B, BEA, BOB, book, hour, NOW, twoCalendars } from '../lib/calendarFake';
import { tableFake } from '../lib/tableFake';
import { directory, logCapture } from './personFixtures';

// Shared by the tests of the two handlers that take a User out of a calendar, removeUser and
// leaveCalendar (docs/MULTI_CALENDAR_ARCHITECTURE.md section 6.3): the two calendars of
// ../lib/calendarFake on the table in memory, with appointments in both, and the mocked Cognito
// with the three calls that end an account (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.4).

export { A, ADA, ALICE, B, BEA, BOB, NOW };

type CalendarDb = typeof import('../../../src/lib/calendarDb');

/** A User of the calendar A alone. */
export const CARL = '55555555-5555-4555-8555-555555555555';
/** A person with no link at all. */
export const NOBODY = '66666666-6666-4666-8666-666666666666';
export const ROOT = '99999999-9999-4999-8999-999999999999';
/** A calendar's identifier that no calendar has. */
export const NO_SUCH_CALENDAR = '01M70Q0000Q7R2C9T5XH3KD8MV';

export const table = tableFake();
export const people = directory();
export const log = logCapture();

/** The words of a person's account that no log line may hold. */
export const PERSONAL = ['example.com', 'Alice', 'Rossi', 'Carl', 'Neri', 'Via Roma', 'Studio', 'Piscina'];

/**
 * Before each test: the table with the calendars A and B, alice and bob Users of both, carl a User
 * of A alone; alice holds two hours in A and one in B, bob one in A, carl one in A. Every account
 * exists and is in no group, and the calls that end an account succeed.
 */
export async function arrange(db: CalendarDb): Promise<void> {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(NOW) });
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  table.reset();
  await twoCalendars(db);
  await db.inviteUser(A, CARL, { id: ADA, role: 'admin' }, NOW);
  await db.acceptLink(A, CARL, NOW);
  await book(db, A, 'A-ALICE-0', ALICE, hour(0), hour(1));
  await book(db, A, 'A-ALICE-1', ALICE, hour(1), hour(2));
  await book(db, B, 'B-ALICE-2', ALICE, hour(2), hour(3));
  await book(db, A, 'A-BOB-0', BOB, hour(0), hour(1));
  await book(db, A, 'A-CARL-3', CARL, hour(3), hour(4));
  table.ddb.resetHistory();
  people.reset();
  people.add(ALICE, 'alice@example.com', { givenName: 'Alice', familyName: 'Rossi', address: 'Via Roma 1' });
  people.add(CARL, 'carl@example.com', { givenName: 'Carl', familyName: 'Neri', address: 'Via Roma 2' });
  people.cognito.on(AdminListGroupsForUserCommand).resolves({ Groups: [] });
  people.cognito.on(AdminUserGlobalSignOutCommand).resolves({});
  people.cognito.on(AdminDeleteUserCommand).resolves({});
  log.start();
}

export function cleanUp(): void {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
}

/** The two items of one link, as stored: by calendar and by person; undefined once deleted. */
export const linkOf = (calendarId: string, personId: string) => [table.get(`CAL#${calendarId}#LINK`, personId), table.get(`PERSON#${personId}#LINK`, calendarId)];

/** A person's appointments in a calendar, as stored, by start. */
export const appointmentsIn = (calendarId: string, personId: string) => appointmentsOf(table, calendarId).filter((item) => item.userId === personId);

/** Everything stored that is not a lock, but the items a test says it expects to change. */
export const stored = (except: (item: Record<string, unknown>) => boolean = () => false) =>
  JSON.stringify(
    table
      .all()
      .filter((item) => item.SK !== 'LOCK' && !except(item))
      .sort((x, y) => (`${String(x.PK)}|${String(x.SK)}` < `${String(y.PK)}|${String(y.SK)}` ? -1 : 1)),
  );

/** Whether an item belongs to a person in a calendar: their link there, their appointments, the events and their booked times. */
export const ofPersonIn = (calendarId: string, personId: string) => (item: Record<string, unknown>) => {
  const pk = String(item.PK);
  if (pk === `CAL#${calendarId}#LINK`) return item.SK === personId;
  if (pk === `PERSON#${personId}#LINK`) return item.SK === calendarId;
  if (pk === `CAL#${calendarId}#APPT`) return item.userId === personId;
  if (pk === `CAL#${calendarId}#EVENT`) return true;
  if (pk === `PERSON#${personId}#BUSY`) return item.calendarId === calendarId;
  return false;
};

/** The calls that end an account, in order, each with the identifier it named. */
export const accountCalls = () =>
  people.cognito
    .calls()
    .filter((call) => [AdminListGroupsForUserCommand, AdminUserGlobalSignOutCommand, AdminDeleteUserCommand].some((command) => call.args[0] instanceof command))
    .map((call) => [call.args[0].constructor.name, (call.args[0].input as { Username?: string }).Username]);

/** The calls of an account that is ended: its groups read, signed out everywhere, deleted. */
export const ended = (personId: string) => [
  ['AdminListGroupsForUserCommand', personId],
  ['AdminUserGlobalSignOutCommand', personId],
  ['AdminDeleteUserCommand', personId],
];

/** Makes every transaction lose the lock of a calendar: another writer moves it on each time. */
export function keepCalendarBusy(calendarId: string): void {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  let version = 100;
  table.meanwhile(() => table.put({ PK: `CAL#${calendarId}#LOCK`, SK: 'LOCK', version: version++ }));
}
