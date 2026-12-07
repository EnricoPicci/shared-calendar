import { AdminGetUserCommand, AdminListGroupsForUserCommand, UserNotFoundException } from '@aws-sdk/client-cognito-identity-provider';
import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../src/handlers/leaveCalendar';
import * as db from '../../../src/lib/calendarDb';
import { busyOf, eventsOf, expectBookedTimesInStep, hour } from '../lib/calendarFake';
import { eventOf } from './personFixtures';
import {
  A,
  accountCalls,
  ADA,
  ALICE,
  appointmentsIn,
  arrange,
  B,
  BOB,
  CARL,
  cleanUp,
  ended,
  keepCalendarBusy,
  linkOf,
  log,
  NO_SUCH_CALENDAR,
  NOBODY,
  NOW,
  ofPersonIn,
  people,
  PERSONAL,
  ROOT,
  stored,
  table,
} from './removalFixtures';

// DELETE /me/calendars/{calendarId} (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 6.3 and 9.2), on
// the table in memory: the calendars A (Administrator ada) and B (bea), alice and bob Users of
// both, carl a User of A alone.
const ROUTE = 'DELETE /me/calendars/{calendarId}';
const leave = (caller: { sub: string; groups?: string[] } = { sub: ALICE }, calendarId: string = A) => handler(eventOf(ROUTE, caller, { pathParameters: { calendarId } }));
const body = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
// The gate's answer to a caller with no access (src/lib/access.ts), byte for byte.
const NO_CALENDAR = JSON.stringify({ error: 'calendar_not_found', message: 'No calendar with this identifier' });
const ALICE_DETAILS = { givenName: 'Alice', familyName: 'Rossi', address: 'Via Roma 1' };

beforeEach(() => arrange(db));
afterEach(cleanUp);

describe('leaveCalendar handler', () => {
  it('a User leaves: 200 as GET /me without the calendar, the link deleted, the appointments not yet ended cancelled as user_removed by the User', async () => {
    const response = await leave();
    expect(response.statusCode).toBe(200);
    expect(body(response)).toEqual({
      id: ALICE,
      email: 'alice@example.com',
      ...ALICE_DETAILS,
      superuser: false,
      calendars: [{ calendarId: B, name: 'Piscina', role: 'user', assistant: false, assistantOwnKey: false }],
      invitations: [],
      assistantPayer: null,
    });
    expect(linkOf(A, ALICE)).toEqual([undefined, undefined]);
    const cancelled = appointmentsIn(A, ALICE);
    expect(cancelled).toHaveLength(2);
    for (const appointment of cancelled) {
      expect(appointment).toMatchObject({ status: 'cancelled', cancelReason: 'user_removed', cancelledAt: NOW, cancelledBy: { id: ALICE, role: 'user' } });
    }
    const events = eventsOf(table, A).filter((event) => event.type === 'appointment.cancelled');
    expect(events).toHaveLength(2);
    for (const event of events) expect(event).toMatchObject({ actor: { id: ALICE, role: 'user' }, appointment: { userId: ALICE } });
    expectBookedTimesInStep(table);
  });

  it('leaves the other calendar as it was: its link, its appointment and its booked time; and everybody else of this one', async () => {
    const before = stored(ofPersonIn(A, ALICE));
    await leave();
    expect(stored(ofPersonIn(A, ALICE))).toBe(before);
    expect(linkOf(B, ALICE).map((item) => item?.state)).toEqual(['accepted', 'accepted']);
    expect(appointmentsIn(B, ALICE)).toEqual([expect.objectContaining({ status: 'booked', start: hour(2) })]);
    expect(busyOf(table, ALICE)).toEqual([expect.objectContaining({ calendarId: B })]);
    expect(appointmentsIn(A, BOB)).toEqual([expect.objectContaining({ status: 'booked' })]);
    // The account stays: it is read for the answer, and nothing else of it is called.
    expect(accountCalls()).toEqual([]);
    expect(people.reads()).toEqual([ALICE]);
  });

  it('a User who leaves their only calendar: the account is signed out everywhere and deleted, and the answer is 204 with no body', async () => {
    const response = await leave({ sub: CARL });
    expect(response).toEqual({ statusCode: 204 });
    expect(linkOf(A, CARL)).toEqual([undefined, undefined]);
    expect(appointmentsIn(A, CARL)).toEqual([expect.objectContaining({ status: 'cancelled', cancelReason: 'user_removed', cancelledBy: { id: CARL, role: 'user' } })]);
    expect(accountCalls()).toEqual(ended(CARL));
    // Nobody is left to describe: the account is not read.
    expect(people.reads()).toEqual([]);
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'info', userId: CARL, calendarId: A, cancelledCount: 1, outcome: 'left', status: 204 })]);
  });

  it('an account that somebody else ended meanwhile is answered 204 as well', async () => {
    people.cognito.on(AdminListGroupsForUserCommand).rejects(new UserNotFoundException({ message: 'User does not exist.', $metadata: {} }));
    expect(await leave({ sub: CARL })).toEqual({ statusCode: 204 });
    expect(linkOf(A, CARL)).toEqual([undefined, undefined]);
  });

  it.each(['pending', 'declined'] as const)('a %s link of the caller is removed too: it is their own', async (state) => {
    await db.inviteUser(A, NOBODY, { id: ADA, role: 'admin' }, NOW);
    if (state === 'declined') await db.declineLink(A, NOBODY, NOW);
    expect(await leave({ sub: NOBODY })).toEqual({ statusCode: 204 });
    expect(linkOf(A, NOBODY)).toEqual([undefined, undefined]);
    expect(accountCalls()).toEqual(ended(NOBODY));
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(eventOf(ROUTE, undefined, { pathParameters: { calendarId: A } }))).statusCode).toBe(401);
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('answers 500 when the calendar is not configured', async () => {
    vi.resetModules();
    vi.stubEnv('CALENDAR_TIME_ZONE', 'Mars/Olympus');
    const fresh = (await import('../../../src/handlers/leaveCalendar')).handler;
    const response = await fresh(eventOf(ROUTE, { sub: ALICE }, { pathParameters: { calendarId: A } }));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
  });

  it.each([['no identifier', undefined], ['a word that is no identifier', 'studio'], ['a person identifier', BOB]])('answers 400 invalid_request for %s in the path, and reads nothing', async (_name, calendarId) => {
    const response = await handler(eventOf(ROUTE, { sub: ALICE }, calendarId === undefined ? {} : { pathParameters: { calendarId } }));
    expect(response.statusCode).toBe(400);
    expect(body(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
    expect(table.ddb.calls()).toHaveLength(0);
  });
});

// The order: a super-user's 404 before anything is read; then the link decides, 403 for the
// Administrator's and 404 for none.
describe('leaveCalendar handler, who may leave', () => {
  it('a super-user has no calendar to leave: 404 calendar_not_found, the gate’s own answer, with nothing read, also with a link stored', async () => {
    await db.inviteUser(A, ROOT, { id: ADA, role: 'admin' }, NOW);
    await db.acceptLink(A, ROOT, NOW);
    table.ddb.resetHistory();
    const before = stored();
    const response = await leave({ sub: ROOT, groups: ['superuser'] });
    expect(response.statusCode).toBe(404);
    expect(response.body).toBe(NO_CALENDAR);
    expect(table.ddb.calls()).toHaveLength(0);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(stored()).toBe(before);
  });

  it('the Administrator cannot leave their calendar: 403 forbidden, nothing written, the account not looked at', async () => {
    const before = stored();
    const response = await leave({ sub: ADA });
    expect(response.statusCode).toBe(403);
    expect(body(response)).toEqual({ error: 'forbidden', message: 'The Administrator of a calendar cannot leave it' });
    expect(stored()).toBe(before);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(log.lines()).toEqual([expect.objectContaining({ userId: ADA, calendarId: A, cancelledCount: 0, outcome: 'forbidden', status: 403 })]);
  });

  it.each([
    ['a calendar the caller has no link to', { sub: CARL }, B],
    ['a calendar that does not exist', { sub: ALICE }, NO_SUCH_CALENDAR],
    ['a person with no link at all', { sub: NOBODY }, A],
  ])('answers 404 calendar_not_found, the gate’s own bytes, for %s; nothing is written and no account is ended', async (_name, caller, calendarId) => {
    const before = stored();
    const response = await leave(caller, calendarId);
    expect(response.statusCode).toBe(404);
    expect(response.body).toBe(NO_CALENDAR);
    expect(stored()).toBe(before);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(log.lines()).toEqual([expect.objectContaining({ outcome: 'not_found', status: 404, cancelledCount: 0 })]);
  });

  it('a calendar being deleted answers 404 calendar_not_found to its own User, the gate’s own bytes: the link and the appointments stay for the eraser', async () => {
    table.put({ ...table.get('CALENDARS', A)!, state: 'deleting' });
    const before = stored();
    const response = await leave();
    expect(response.statusCode).toBe(404);
    expect(response.body).toBe(NO_CALENDAR);
    expect(stored()).toBe(before);
    expect(table.transactions()).toEqual([]);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(log.lines()).toEqual([expect.objectContaining({ userId: ALICE, calendarId: A, outcome: 'not_found', status: 404 })]);
  });

  it('only the link of the token is left: a path field, a body or a query naming another person changes nothing', async () => {
    const before = stored(ofPersonIn(A, ALICE));
    const event = {
      ...eventOf(ROUTE, { sub: ALICE }, { pathParameters: { calendarId: A, userId: BOB }, body: { userId: BOB, personId: BOB, sub: BOB, calendarId: B } }),
      queryStringParameters: { userId: BOB, calendarId: B },
    };
    const response = await handler(event);
    expect(response.statusCode).toBe(200);
    expect(body(response).id).toBe(ALICE);
    expect(linkOf(A, ALICE)).toEqual([undefined, undefined]);
    // Bob is as he was, in both calendars, and so is alice in the other one.
    expect(stored(ofPersonIn(A, ALICE))).toBe(before);
    expect(linkOf(A, BOB).map((item) => item?.state)).toEqual(['accepted', 'accepted']);
    // No partition of bob's own was read or written, and no account but alice's.
    expect(JSON.stringify(table.ddb.calls().map((call) => call.args[0].input))).not.toContain(`PERSON#${BOB}`);
    expect(people.cognito.calls().every((call) => (call.args[0].input as { Username?: string }).Username === ALICE)).toBe(true);
  });

  it('leaving twice: the second answers 404 calendar_not_found', async () => {
    expect((await leave()).statusCode).toBe(200);
    const again = await leave();
    expect(again.statusCode).toBe(404);
    expect(again.body).toBe(NO_CALENDAR);
  });
});

describe('leaveCalendar handler, failures', () => {
  it('answers 409 concurrent_update when the calendar’s lock stays busy, and removes nothing', async () => {
    keepCalendarBusy(A);
    const response = await leave();
    expect(response.statusCode).toBe(409);
    expect(body(response)).toEqual({ error: 'concurrent_update', message: 'The calendar is busy; try again' });
    expect(linkOf(A, ALICE).map((item) => item?.state)).toEqual(['accepted', 'accepted']);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(log.lines()).toEqual([expect.objectContaining({ userId: ALICE, outcome: 'conflict', status: 409, lockAttempts: 3 })]);
  });

  it('answers 500 when the removal fails, with the failure’s name alone in the log', async () => {
    table.ddb.on(TransactWriteCommand).rejects(new Error('alice@example.com could not be written'));
    const response = await leave();
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not leave the calendar' });
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', status: 500, reason: 'Error' })]);
    expect(log.text()).not.toContain('example.com');
  });

  it.each([
    ['an error', new Error('carl@example.com is locked')],
    ['something that is no error', 'carl@example.com'],
  ])('when the account cannot be ended after the leaving (%s), the leaving stands and the account is answered: 200, and one warning with the failure’s name alone', async (_name, failure) => {
    people.cognito.on(AdminListGroupsForUserCommand).rejects(failure);
    const response = await leave({ sub: CARL });
    expect(response.statusCode).toBe(200);
    expect(body(response)).toMatchObject({ id: CARL, calendars: [], invitations: [], assistantPayer: null });
    expect(linkOf(A, CARL)).toEqual([undefined, undefined]);
    expect(log.lines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'warn',
        requestId: 'req-1',
        route: ROUTE,
        userId: CARL,
        calendarId: A,
        cancelledCount: 1,
        lockAttempts: 1,
        reason: 'Error',
        outcome: 'account_not_ended',
        status: 200,
        durationMs: expect.any(Number),
      },
    ]);
    expect(log.text()).not.toContain('example.com');
  });

  it('an account that is gone when the answer is read, while its token lives: the leaving stands, 204', async () => {
    people.reset();
    expect(await leave()).toEqual({ statusCode: 204 });
    expect(linkOf(A, ALICE)).toEqual([undefined, undefined]);
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'info', outcome: 'left', status: 204 })]);
  });

  it('answers 500 when the account cannot be read for the answer; the leaving stands', async () => {
    people.cognito.on(AdminGetUserCommand).rejects(new Error('alice@example.com unreadable'));
    const response = await leave();
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the account' });
    expect(linkOf(A, ALICE)).toEqual([undefined, undefined]);
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', status: 500, reason: 'Error' })]);
    expect(log.text()).not.toContain('example.com');
  });
});

describe('leaveCalendar handler logging', () => {
  it('writes one line with the caller, the calendar, the appointments cancelled and the lock attempts; never an address or a name', async () => {
    await leave();
    expect(log.lines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'info',
        requestId: 'req-1',
        route: ROUTE,
        userId: ALICE,
        calendarId: A,
        cancelledCount: 2,
        lockAttempts: 1,
        outcome: 'left',
        status: 200,
        durationMs: expect.any(Number),
      },
    ]);
    for (const word of PERSONAL) expect(log.text()).not.toContain(word);
  });
});
