import { AdminListGroupsForUserCommand } from '@aws-sdk/client-cognito-identity-provider';
import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../src/handlers/removeUser';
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
  BEA,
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

// DELETE /calendars/{calendarId}/users/{userId} (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 6.3
// and 9.3), on the table in memory: the calendars A (Administrator ada) and B (bea), alice and bob
// Users of both, carl a User of A alone.
const ROUTE = 'DELETE /calendars/{calendarId}/users/{userId}';
const SUPER = { sub: ROOT, groups: ['superuser'] };
const remove = (userId: string, caller: { sub: string; groups?: string[] } = { sub: ADA }, calendarId: string = A) =>
  handler(eventOf(ROUTE, caller, { pathParameters: { calendarId, userId } }));
const body = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
const NO_CALENDAR = { error: 'calendar_not_found', message: 'No calendar with this identifier' };
const NO_USER = { error: 'user_not_found', message: 'No user of this calendar with this identifier' };
const FORBIDDEN = { error: 'forbidden', message: 'Not allowed for this account' };

beforeEach(() => arrange(db));
afterEach(cleanUp);

describe('removeUser handler', () => {
  it('removes a User: 204 with no body, the link deleted, the appointments not yet ended cancelled as user_removed by the Administrator', async () => {
    const response = await remove(ALICE);
    expect(response).toEqual({ statusCode: 204 });
    expect(linkOf(A, ALICE)).toEqual([undefined, undefined]);
    const cancelled = appointmentsIn(A, ALICE);
    expect(cancelled).toHaveLength(2);
    for (const appointment of cancelled) {
      expect(appointment).toMatchObject({ status: 'cancelled', cancelReason: 'user_removed', cancelledAt: NOW, cancelledBy: { id: ADA, role: 'admin' } });
    }
    const events = eventsOf(table, A).filter((event) => event.type === 'appointment.cancelled');
    expect(events).toHaveLength(2);
    for (const event of events) expect(event).toMatchObject({ actor: { id: ADA, role: 'admin' }, appointment: { userId: ALICE, cancelReason: 'user_removed' } });
    expectBookedTimesInStep(table);
  });

  it('leaves the person’s other calendar as it was: its link, its appointment and its booked time; and the other Users of this one', async () => {
    const before = stored(ofPersonIn(A, ALICE));
    await remove(ALICE);
    expect(stored(ofPersonIn(A, ALICE))).toBe(before);
    expect(linkOf(B, ALICE).map((item) => item?.state)).toEqual(['accepted', 'accepted']);
    expect(appointmentsIn(B, ALICE)).toEqual([expect.objectContaining({ status: 'booked', start: hour(2) })]);
    expect(busyOf(table, ALICE)).toEqual([expect.objectContaining({ calendarId: B })]);
    expect(appointmentsIn(A, BOB)).toEqual([expect.objectContaining({ status: 'booked' })]);
    // No partition of the other calendar was read or written.
    expect(JSON.stringify(table.ddb.calls().map((call) => call.args[0].input))).not.toContain(`CAL#${B}#`);
  });

  it('a person with another calendar keeps the account: the links are read again, and nothing of the account is called', async () => {
    await remove(ALICE);
    expect(people.cognito.calls()).toHaveLength(0);
  });

  it('a person with no link left is signed out everywhere and the account deleted, after the removal', async () => {
    expect(await remove(CARL)).toEqual({ statusCode: 204 });
    expect(linkOf(A, CARL)).toEqual([undefined, undefined]);
    expect(accountCalls()).toEqual(ended(CARL));
  });

  it('the answer and the log line say the same of a person of one calendar and of a person of two: nothing tells whether the account was ended', async () => {
    const one = await remove(CARL);
    const two = await remove(BOB);
    expect(one).toEqual(two);
    const [first, second] = log.lines();
    expect(Object.keys(first!)).toEqual(Object.keys(second!));
    expect({ ...first, removedId: BOB, timestamp: 0, durationMs: 0 }).toEqual({ ...second, timestamp: 0, durationMs: 0 });
    for (const word of ['account', 'deleted', 'kept', 'ended']) expect(log.text()).not.toContain(word);
  });

  it('a super-user removes a User as the Administrator does, and is stored as superuser', async () => {
    expect(await remove(ALICE, SUPER)).toEqual({ statusCode: 204 });
    expect(appointmentsIn(A, ALICE)[0]).toMatchObject({ cancelledBy: { id: ROOT, role: 'superuser' }, cancelReason: 'user_removed' });
    expect(log.lines()).toEqual([expect.objectContaining({ userId: ROOT, role: 'superuser', removedId: ALICE, outcome: 'removed', status: 204 })]);
  });

  it('never ends a super-user’s account, though no link is left', async () => {
    people.cognito.on(AdminListGroupsForUserCommand, { Username: CARL }).resolves({ Groups: [{ GroupName: 'superuser' }] });
    expect(await remove(CARL)).toEqual({ statusCode: 204 });
    expect(accountCalls()).toEqual([['AdminListGroupsForUserCommand', CARL]]);
  });

  it.each(['pending', 'declined'] as const)('removes a %s link too: an invitation is withdrawn this way, and its account ended when it was the only link', async (state) => {
    await db.inviteUser(A, NOBODY, { id: ADA, role: 'admin' }, NOW);
    if (state === 'declined') await db.declineLink(A, NOBODY, NOW);
    expect(linkOf(A, NOBODY).map((item) => item?.state)).toEqual([state, state]);
    expect(await remove(NOBODY)).toEqual({ statusCode: 204 });
    expect(linkOf(A, NOBODY)).toEqual([undefined, undefined]);
    expect(accountCalls()).toEqual(ended(NOBODY));
    expect(log.lines()).toEqual([expect.objectContaining({ removedId: NOBODY, cancelledCount: 0, outcome: 'removed' })]);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(eventOf(ROUTE, undefined, { pathParameters: { calendarId: A, userId: ALICE } }))).statusCode).toBe(401);
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('answers 500 when the calendar is not configured', async () => {
    vi.resetModules();
    vi.stubEnv('CALENDAR_TIME_ZONE', 'Mars/Olympus');
    const fresh = (await import('../../../src/handlers/removeUser')).handler;
    const response = await fresh(eventOf(ROUTE, { sub: ADA }, { pathParameters: { calendarId: A, userId: ALICE } }));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
  });

  it.each([
    ['no calendar', { userId: ALICE }, 'calendarId'],
    ['a calendar that is no identifier', { calendarId: 'studio', userId: ALICE }, 'calendarId'],
    ['no person', { calendarId: A }, 'userId'],
    ['a person that is no identifier', { calendarId: A, userId: 'alice@example.com' }, 'userId'],
    ['a person’s identifier in upper case', { calendarId: A, userId: ALICE.toUpperCase().replace(/2/g, 'A') }, 'userId'],
  ])('answers 400 invalid_request for %s in the path, and reads nothing', async (_name, pathParameters, field) => {
    const response = await handler(eventOf(ROUTE, { sub: ADA }, { pathParameters: pathParameters as Record<string, string> }));
    expect(response.statusCode).toBe(400);
    expect(body(response)).toEqual({ error: 'invalid_request', message: `Invalid input: ${field}` });
    expect(table.ddb.calls()).toHaveLength(0);
    expect(log.text()).not.toContain('example.com');
  });
});

// The order: the gate's 404 before the role's 403 before anything about the person named.
describe('removeUser handler, who may remove', () => {
  it.each([
    ['a person with no link', { sub: NOBODY }, A],
    ['the Administrator of another calendar', { sub: BEA }, A],
    ['a calendar that does not exist', { sub: ADA }, NO_SUCH_CALENDAR],
  ])('answers 404 calendar_not_found to %s, whoever is named, and writes nothing', async (_name, caller, calendarId) => {
    const before = stored();
    for (const target of [ALICE, ADA, NOBODY]) {
      const response = await remove(target, caller, calendarId);
      expect(response.statusCode).toBe(404);
      expect(body(response)).toEqual(NO_CALENDAR);
    }
    expect(stored()).toBe(before);
    expect(table.transactions()).toHaveLength(0);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(log.lines().every((line) => line.outcome === 'not_found' && !('role' in line) && !('removedId' in line))).toBe(true);
  });

  it.each(['pending', 'declined'] as const)('answers 404 calendar_not_found to a person whose own link is %s', async (state) => {
    await db.inviteUser(A, NOBODY, { id: ADA, role: 'admin' }, NOW);
    if (state === 'declined') await db.declineLink(A, NOBODY, NOW);
    const response = await remove(ALICE, { sub: NOBODY });
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    expect(linkOf(A, ALICE).map((item) => item?.state)).toEqual(['accepted', 'accepted']);
  });

  it('answers 403 forbidden to a User of the calendar, whoever is named: another User, themself, the Administrator, nobody', async () => {
    const before = stored();
    for (const target of [BOB, ALICE, ADA, NOBODY]) {
      table.ddb.resetHistory();
      const response = await remove(target, { sub: ALICE });
      expect(response.statusCode).toBe(403);
      expect(body(response)).toEqual(FORBIDDEN);
      // The gate's two reads and nothing else: the person named is not looked for.
      expect(table.ddb.calls()).toHaveLength(2);
    }
    expect(stored()).toBe(before);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(log.lines()[0]).toMatchObject({ userId: ALICE, calendarId: A, role: 'user', removedId: BOB, outcome: 'forbidden', status: 403 });
  });

  it.each([
    ['the Administrator', { sub: ADA }],
    ['a super-user', SUPER],
  ])('answers 403 forbidden when %s names the calendar’s Administrator: that link is never removed', async (_name, caller) => {
    const before = stored();
    const response = await remove(ADA, caller);
    expect(response.statusCode).toBe(403);
    expect(body(response)).toEqual({ error: 'forbidden', message: 'The Administrator of a calendar cannot be removed from it' });
    expect(stored()).toBe(before);
    expect(linkOf(A, ADA).map((item) => item?.state)).toEqual(['accepted', 'accepted']);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(log.lines()).toEqual([expect.objectContaining({ removedId: ADA, cancelledCount: 0, outcome: 'forbidden', status: 403 })]);
  });

  it('answers 404 user_not_found, the same bytes, for a person of another calendar only, for a person with no link and for a super-user; nothing is written and no account is looked at', async () => {
    const before = stored();
    const answers = [];
    for (const target of [BEA, NOBODY, ROOT]) answers.push(await remove(target));
    for (const response of answers) {
      expect(response.statusCode).toBe(404);
      expect(body(response)).toEqual(NO_USER);
      expect(response).toEqual(answers[0]);
    }
    expect(stored()).toBe(before);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(log.lines()[0]).toMatchObject({ removedId: BEA, cancelledCount: 0, outcome: 'not_found', status: 404 });
  });

  it('removing twice: the second answers 404 user_not_found', async () => {
    expect((await remove(ALICE)).statusCode).toBe(204);
    expect((await remove(ALICE)).statusCode).toBe(404);
  });
});

describe('removeUser handler, failures', () => {
  it('answers 409 concurrent_update when the calendar’s lock stays busy, and removes nothing', async () => {
    keepCalendarBusy(A);
    const response = await remove(ALICE);
    expect(response.statusCode).toBe(409);
    expect(body(response)).toEqual({ error: 'concurrent_update', message: 'The calendar is busy; try again' });
    expect(linkOf(A, ALICE).map((item) => item?.state)).toEqual(['accepted', 'accepted']);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(log.lines()).toEqual([expect.objectContaining({ removedId: ALICE, outcome: 'conflict', status: 409, lockAttempts: 3 })]);
  });

  it('answers 500 when the removal fails, with the failure’s name alone in the log', async () => {
    table.ddb.on(TransactWriteCommand).rejects(new Error('alice@example.com could not be written'));
    const response = await remove(ALICE);
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not remove the user' });
    expect(people.cognito.calls()).toHaveLength(0);
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', status: 500, reason: 'Error' })]);
    expect(log.text()).not.toContain('example.com');
  });

  it.each([
    ['an error', new Error('carl@example.com is locked')],
    ['something that is no error', 'carl@example.com'],
  ])('when the account cannot be ended after the removal (%s), the removal stands: 204, and one warning with the failure’s name alone', async (_name, failure) => {
    people.cognito.on(AdminListGroupsForUserCommand).rejects(failure);
    expect(await remove(CARL)).toEqual({ statusCode: 204 });
    expect(linkOf(A, CARL)).toEqual([undefined, undefined]);
    expect(appointmentsIn(A, CARL)).toEqual([expect.objectContaining({ status: 'cancelled', cancelReason: 'user_removed' })]);
    expect(log.lines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'warn',
        requestId: 'req-1',
        route: ROUTE,
        userId: ADA,
        calendarId: A,
        role: 'admin',
        removedId: CARL,
        cancelledCount: 1,
        lockAttempts: 1,
        reason: 'Error',
        outcome: 'account_not_ended',
        status: 204,
        durationMs: expect.any(Number),
      },
    ]);
    expect(log.text()).not.toContain('example.com');
  });
});

describe('removeUser handler logging', () => {
  it('writes one line with the caller, the calendar, the role, the person removed, the appointments cancelled and the lock attempts; never an address or a name', async () => {
    await remove(ALICE);
    expect(log.lines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'info',
        requestId: 'req-1',
        route: ROUTE,
        userId: ADA,
        calendarId: A,
        role: 'admin',
        removedId: ALICE,
        cancelledCount: 2,
        lockAttempts: 1,
        outcome: 'removed',
        status: 204,
        durationMs: expect.any(Number),
      },
    ]);
    for (const word of PERSONAL) expect(log.text()).not.toContain(word);
  });
});
