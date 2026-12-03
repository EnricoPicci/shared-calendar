import { AdminDeleteUserCommand, AdminListGroupsForUserCommand } from '@aws-sdk/client-cognito-identity-provider';
import { DeleteParameterCommand, ParameterNotFound, SSMClient } from '@aws-sdk/client-ssm';
import { mockClient } from 'aws-sdk-client-mock';
import { handler, MAX_PASSES, TIME_KEPT_MS } from '../../../src/handlers/eraser';
import * as db from '../../../src/lib/calendarDb';
import { busyOf, expectBookedTimesInStep } from '../lib/calendarFake';
import { MAIL_TABLE_FAKE } from '../lib/tableFake';
import { A, ADA, ALICE, arrange, B, BEA, BOB, CARL, cleanUp, linkOf, log, NO_SUCH_CALENDAR, NOW, people, PERSONAL, ROOT, table } from './removalFixtures';

// The eraser (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 4.4 and 7.2), on the two tables in
// memory and a mocked Cognito: the calendars A (Administrator ada) and B (bea) of
// ./removalFixtures, alice and bob Users of both, carl a User of A alone, with appointments in
// both. Here A also has dora, invited and not yet answered, and a super-user invited as a User;
// A's settings are saved, and the table `mail` holds the daily mail's settings, the daily marks
// and the counts of invitations of both calendars, and the count of alice's mails of a day.
// Parameter Store is mocked: A has no key of its own unless a test says so.
const ssm = mockClient(SSMClient);
const KEYS_PATH = '/shared-calendar-test/calendar-anthropic-keys';
const deletedKeys = () => ssm.commandCalls(DeleteParameterCommand).map((call) => call.args[0].input.Name);
const DORA = '77777777-7777-4777-8777-777777777777';
const ERASE = { calendarId: A, requestId: 'req-delete' };
const DELETED = { appointments: 4, events: 4, types: 1, patterns: 1, overrides: 0, windows: 0, settings: 1, links: 6, mail: 34 };

type Item = Record<string, unknown>;
const sorted = (items: Item[]) => JSON.stringify([...items].sort((x, y) => (`${String(x.PK)}|${String(x.SK)}` < `${String(y.PK)}|${String(y.SK)}` ? -1 : 1)));
// Whether an item names the calendar: in its key or in any attribute.
const names = (calendarId: string) => (item: Item) => JSON.stringify(item).includes(calendarId);
// A lock holds a count of writes and nothing of a calendar's data.
const notALock = (item: Item) => item.SK !== 'LOCK';
// Everything in both tables that is not of calendar A: calendar B item by item, the list of the
// calendars and the names, and the people's own partitions (their links and booked times elsewhere).
const allButA = () => sorted([...table.all().filter(notALock), ...table.mail.all()].filter((item) => !names(A)(item)));
const deletedAccounts = () => people.cognito.commandCalls(AdminDeleteUserCommand).map((call) => call.args[0].input.Username);

const mailItems = (calendarId: string, days: number): Item[] => [
  { PK: `CAL#${calendarId}#SETTINGS`, SK: 'SETTINGS', dailyEnabled: true, dailyHour: 7, updatedBy: ADA },
  ...Array.from({ length: days }, (_, day) => ({ PK: `CAL#${calendarId}#DAILY`, SK: `2026-10-${String(day + 1).padStart(2, '0')}`, state: 'sent' })),
  { PK: `INVITES#${calendarId}`, SK: '2026-11-09', count: 2 },
  { PK: `INVITES#${calendarId}`, SK: '2026-11-10', count: 1 },
];

let untouched: string;

// The two tables and the accounts as the comment above says, with calendar A marked `deleting`.
async function prepare(): Promise<void> {
  await arrange(db);
  vi.stubEnv('MAIL_TABLE', MAIL_TABLE_FAKE);
  vi.stubEnv('CALENDAR_KEYS_PATH', KEYS_PATH);
  ssm.reset();
  ssm.on(DeleteParameterCommand).rejects(new ParameterNotFound({ message: 'Parameter not found', $metadata: {} }));
  await db.inviteUser(A, DORA, { id: ADA, role: 'admin' }, NOW);
  await db.inviteUser(A, ROOT, { id: ADA, role: 'admin' }, NOW);
  await db.putSettings(A, { cancellationNoticeHours: 1, minBookingNoticeHours: 0, bookingHorizonDays: 7, maxFutureAppointmentsPerUser: null }, { id: ADA, role: 'admin' }, NOW);
  for (const item of [...mailItems(A, 31), ...mailItems(B, 3), { PK: `QUOTA#${ALICE}`, SK: '2026-11-10', count: 1 }]) table.mail.put(item);
  people.cognito.on(AdminListGroupsForUserCommand, { Username: ROOT }).resolves({ Groups: [{ GroupName: 'superuser' }] });
  untouched = allButA();
  await db.markCalendarDeleting(A);
  table.ddb.resetHistory();
}

beforeEach(prepare);

afterEach(cleanUp);

// What must hold once calendar A is erased, however many runs it took.
function expectErased(): void {
  // Nothing that names A, in either table: no partition of it, no link under a person, no booked time, no name.
  expect(table.all().filter(names(A))).toEqual([]);
  expect(table.mail.all().filter(names(A))).toEqual([]);
  expect(table.all().filter((item) => String(item.PK).startsWith('CALNAME#')).map((item) => item.calendarId)).toEqual([B]);
  // Everything else is as it was, item by item.
  expect(allButA()).toBe(untouched);
  expectBookedTimesInStep(table);
  // A person with another calendar keeps their link and their booked times there.
  for (const personId of [ALICE, BOB]) expect(linkOf(B, personId).map((item) => item?.state)).toEqual(['accepted', 'accepted']);
  expect(busyOf(table, ALICE).map((item) => item.calendarId)).toEqual([B]);
  // The accounts ended are those whose last link went, and never a super-user's.
  expect(new Set(deletedAccounts())).toEqual(new Set([ADA, CARL, DORA]));
}

describe('eraser handler', () => {
  it('deletes everything of the calendar in both tables, ends the accounts whose last link went, and leaves the other calendar untouched, item by item', async () => {
    await expect(handler(ERASE, { awsRequestId: 'inv-1' })).resolves.toEqual({ outcome: 'erased', deleted: DELETED, accountsEnded: 3, accountsNotEnded: 0 });

    expectErased();
    expect(await db.readCalendar(A)).toBeNull();
    expect((await db.listCalendars()).map((calendar) => calendar.calendarId)).toEqual([B]);
    expect(deletedAccounts().sort()).toEqual([ADA, CARL, DORA].sort());
  });

  it('a person with a link elsewhere keeps their account, and a super-user\'s is never ended: Cognito is asked nothing about the first, the groups alone about the second', async () => {
    await handler(ERASE);
    const asked = people.cognito.calls().map((call) => [call.args[0].constructor.name, (call.args[0].input as { Username?: string }).Username]);
    expect(asked.filter(([, id]) => id === ALICE || id === BOB || id === BEA)).toEqual([]);
    expect(asked.filter(([, id]) => id === ROOT)).toEqual([['AdminListGroupsForUserCommand', ROOT]]);
  });

  it('writes one log line: the calendar, the items deleted by kind, the accounts ended as a count, the passes, the outcome; no name and no address', async () => {
    await handler(ERASE, { awsRequestId: 'inv-1' });

    expect(log.lines()).toEqual([
      expect.objectContaining({ level: 'info', requestId: 'req-delete', invocationId: 'inv-1', calendarId: A, outcome: 'erased', deleted: DELETED, accountsEnded: 3, accountsNotEnded: 0, passes: 2 }),
    ]);
    for (const word of PERSONAL) expect(log.text()).not.toContain(word);
  });

  it('stopped half way, at any write, and started again: nothing of the calendar is left, the same accounts are ended, the other calendar is untouched', async () => {
    // How many writes a whole run sends, counted on a first table; then one stop at each of them.
    await handler(ERASE);
    const writes = table.transactions().length + table.ddb.calls().filter((call) => call.args[0].constructor.name === 'DeleteCommand').length;
    expect(writes).toBeGreaterThan(20);

    for (let stop = 0; stop < writes; stop++) {
      cleanUp();
      await prepare();

      table.stopWritesAfter(stop);
      const first = await handler(ERASE).then(
        () => 'finished',
        (err: unknown) => (err as Error).message,
      );
      // A write that fails while an account is ended is a warning; the run then fails at its next write.
      expect(first, `stop ${stop}`).toBe('The calendar was not erased: Error');
      // The calendar is still there, being deleted, for the next run to find.
      expect(table.get('CALENDARS', A), `stop ${stop}`).toMatchObject({ state: 'deleting' });

      table.stopWritesAfter(null);
      await expect(handler(ERASE), `stop ${stop}`).resolves.toMatchObject({ outcome: 'erased' });
      expectErased();
    }
  });

  it('started twice for a calendar already erased: the second run finds no calendar, deletes nothing and does not throw', async () => {
    await handler(ERASE);
    const after = sorted([...table.all(), ...table.mail.all()]);
    await expect(handler(ERASE)).resolves.toEqual({ outcome: 'no_calendar' });
    expect(sorted([...table.all(), ...table.mail.all()])).toBe(after);
    expect(log.lines().at(-1)).toMatchObject({ level: 'warn', calendarId: A, outcome: 'no_calendar' });
  });

  it('refuses a calendar that is not being deleted: a logged failure, nothing deleted in either table, nothing thrown', async () => {
    const before = sorted([...table.all(), ...table.mail.all()]);
    await expect(handler({ calendarId: B, requestId: 'req-delete' })).resolves.toEqual({ outcome: 'not_deleting' });
    await expect(handler({ calendarId: NO_SUCH_CALENDAR, requestId: 'req-delete' })).resolves.toEqual({ outcome: 'no_calendar' });

    expect(sorted([...table.all(), ...table.mail.all()])).toBe(before);
    expect(table.transactions()).toEqual([]);
    expect(people.cognito.calls()).toEqual([]);
    expect(log.lines().map((line) => [line.level, line.calendarId, line.outcome])).toEqual([['error', B, 'not_deleting'], ['warn', NO_SUCH_CALENDAR, 'no_calendar']]);
  });

  it('an event that is not one deletes nothing and logs only the paths of what is wrong', async () => {
    await expect(handler({ calendarId: 'studio', name: 'Studio' })).resolves.toEqual({ outcome: 'invalid_event' });
    expect(table.ddb.calls()).toEqual([]);
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'invalid_event', problems: ['calendarId', 'requestId', 'name'] })]);
    expect(log.text()).not.toContain('Studio');
  });

  it('an account that cannot be ended is a warning with the person\'s identifier, and the erasing goes on to its end', async () => {
    people.cognito.on(AdminDeleteUserCommand, { Username: CARL }).rejects(Object.assign(new Error('carl@example.com cannot be deleted'), { name: 'TooManyRequestsException' }));

    await expect(handler(ERASE)).resolves.toMatchObject({ outcome: 'erased', accountsEnded: 2, accountsNotEnded: 1 });

    expect(table.all().filter(names(A))).toEqual([]);
    expect(log.lines()[0]).toMatchObject({ level: 'warn', calendarId: A, userId: CARL, outcome: 'account_not_ended', reason: 'TooManyRequestsException' });
    expect(log.text()).not.toContain('example.com');
  });

  it('a request under way that writes into the calendar after its kind was gone through is found by the next pass', async () => {
    // Just before the first link is erased, a type is written, as by a request that entered the calendar earlier.
    let written = false;
    table.meanwhile(() => {
      if (written || table.all().some((item) => item.PK === `CAL#${A}#TYPE`)) return;
      written = true;
      table.put({ PK: `CAL#${A}#TYPE`, SK: 'LATE', name: 'Late', nameKey: 'late' });
    });

    await expect(handler(ERASE)).resolves.toMatchObject({ outcome: 'erased', deleted: { ...DELETED, types: 2 } });

    expectErased();
    expect(log.lines().at(-1)).toMatchObject({ passes: 3 });
  });

  it(`something that never stops writing into the calendar: thrown after ${MAX_PASSES} passes, the calendar still being deleted`, async () => {
    let n = 0;
    table.meanwhile(() => table.put({ PK: `CAL#${A}#TYPE`, SK: `LATE-${n++}`, name: 'Late', nameKey: 'late' }));

    await expect(handler(ERASE)).rejects.toThrow('The calendar was not erased: StillWrittenError');
    expect(table.get('CALENDARS', A)).toMatchObject({ state: 'deleting' });
    expect(log.lines().at(-1)).toMatchObject({ level: 'error', outcome: 'error', reason: 'StillWrittenError', passes: MAX_PASSES });
  });

  it('another run finished the erasing first: this one ends with no calendar and throws nothing', async () => {
    let transactions = 0;
    table.meanwhile(() => {
      if (++transactions === 2) table.remove('CALENDARS', A);
    });
    await expect(handler(ERASE)).resolves.toMatchObject({ outcome: 'no_calendar', deleted: { appointments: 4 } });
    expect(log.lines().at(-1)).toMatchObject({ level: 'warn', outcome: 'no_calendar' });
  });

  it('too little time left: the run writes its line and throws, and the next run goes on where it stopped', async () => {
    let left = TIME_KEPT_MS + 2;
    const context = { awsRequestId: 'inv-1', getRemainingTimeInMillis: () => left-- };

    await expect(handler(ERASE, context)).rejects.toThrow('The calendar was not erased: OutOfTimeError');
    expect(log.lines().at(-1)).toMatchObject({ level: 'error', outcome: 'error', reason: 'OutOfTimeError', deleted: { appointments: 4, events: 4, types: 1, patterns: 0 } });
    expect(table.get('CALENDARS', A)).toMatchObject({ state: 'deleting' });

    await expect(handler(ERASE, { awsRequestId: 'inv-2', getRemainingTimeInMillis: () => 900_000 })).resolves.toMatchObject({ outcome: 'erased', deleted: { appointments: 0, patterns: 1, links: 6 } });
    expectErased();
  });

  it('a broken configuration deletes nothing: thrown before the first read', async () => {
    vi.stubEnv('MAIL_TABLE', '');
    await expect(handler(ERASE)).rejects.toThrow('The calendar was not erased: MailConfigError');
    expect(table.ddb.calls()).toEqual([]);
    vi.stubEnv('MAIL_TABLE', MAIL_TABLE_FAKE);
    vi.stubEnv('CALENDAR_KEYS_PATH', '');
    await expect(handler(ERASE)).rejects.toThrow('The calendar was not erased: AssistantKeyStoreConfigError');
    expect(table.ddb.calls()).toEqual([]);
    expect(ssm.calls()).toEqual([]);
  });

  it('the calendar\'s own key goes with it: its one parameter is deleted, once, before the calendar\'s item, and no other calendar\'s', async () => {
    let itemThere: boolean | undefined;
    ssm.on(DeleteParameterCommand).callsFake(() => {
      itemThere = table.get('CALENDARS', A) !== undefined;
      return {};
    });
    await expect(handler(ERASE)).resolves.toMatchObject({ outcome: 'erased' });
    expect(deletedKeys()).toEqual([`${KEYS_PATH}/${A}`]);
    expect(itemThere).toBe(true);
    expectErased();
  });

  it('a key that cannot be deleted: thrown with the failure\'s name, the calendar still being deleted, and the next run deletes it', async () => {
    ssm.on(DeleteParameterCommand).rejects(Object.assign(new Error(`not authorized on ${KEYS_PATH}/${A}`), { name: 'AccessDeniedException' }));
    await expect(handler(ERASE)).rejects.toThrow('The calendar was not erased: AccessDeniedException');
    expect(table.get('CALENDARS', A)).toMatchObject({ state: 'deleting' });
    expect(log.text()).not.toContain(KEYS_PATH);

    ssm.on(DeleteParameterCommand).resolves({});
    await expect(handler(ERASE)).resolves.toMatchObject({ outcome: 'erased' });
    expect(deletedKeys()).toEqual([`${KEYS_PATH}/${A}`, `${KEYS_PATH}/${A}`]);
    expectErased();
  });
});
