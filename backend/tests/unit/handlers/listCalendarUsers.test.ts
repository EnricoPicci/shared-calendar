import { AdminGetUserCommand } from '@aws-sdk/client-cognito-identity-provider';
import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../src/handlers/listCalendarUsers';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, directory, DORA, eventOf, linkItems, LINK_TIMES, logCapture, ROOT } from './personFixtures';

// GET /calendars/{calendarId}/users (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.3). Calendar X:
// ada its Administrator; bob an accepted User, carl a pending one, dora a declined one. Calendar
// Y: bob its Administrator, ada a pending User.
const table = tableFake();
const people = directory();
const log = logCapture();

const ROUTE = 'GET /calendars/{calendarId}/users';
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const as = (sub: string, calendarId: string = X, groups: string[] = []) => eventOf(ROUTE, { sub, groups }, { pathParameters: { calendarId } });
const body = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;

beforeEach(() => {
  table.reset();
  [
    calendarItem(X, 'X', ADA),
    calendarItem(Y, 'Y', BOB),
    ...linkItems(X, ADA, 'admin', 'accepted'),
    ...linkItems(X, BOB, 'user', 'accepted'),
    ...linkItems(X, CARL, 'user', 'pending', '2026-11-22T10:00:00.000Z'),
    ...linkItems(X, DORA, 'user', 'declined'),
    ...linkItems(Y, BOB, 'admin', 'accepted'),
    ...linkItems(Y, ADA, 'user', 'pending'),
  ].forEach((item) => table.put(item));
  people.reset();
  people.add(ADA, 'ada@example.com', { givenName: 'Ada', familyName: 'Verdi', address: 'Via Po 1' });
  people.add(BOB, 'zoe.bob@example.com', { givenName: 'Bob', familyName: 'Bianchi', address: 'Via Roma 2\n00100 Roma' });
  people.add(CARL, 'carl@example.com', { givenName: 'Carl', familyName: 'Neri', address: 'Via Milano 3' });
  people.add(DORA, 'Dora@example.com', { givenName: 'Dora', familyName: 'Gialli', address: 'Via Bari 4' });
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  log.start();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('listCalendarUsers handler', () => {
  it('answers the Administrator the links with the role user, sorted by address in code units; the details only of who accepted', async () => {
    const response = await handler(as(ADA));
    expect(response.statusCode).toBe(200);
    expect(body(response)).toEqual({
      users: [
        { userId: DORA, email: 'Dora@example.com', invitedAt: LINK_TIMES.invitedAt, status: 'declined' },
        { userId: CARL, email: 'carl@example.com', invitedAt: '2026-11-22T10:00:00.000Z', status: 'pending' },
        { userId: BOB, email: 'zoe.bob@example.com', invitedAt: LINK_TIMES.invitedAt, status: 'accepted', givenName: 'Bob', familyName: 'Bianchi', address: 'Via Roma 2\n00100 Roma', acceptedAt: LINK_TIMES.acceptedAt },
      ],
    });
    // The Administrator's own link is not a User's, and their account is not read.
    expect(people.reads().sort()).toEqual([BOB, CARL, DORA].sort());
    expect(table.ddb.commandCalls(QueryCommand).map((call) => call.args[0].input.ExpressionAttributeValues![':pk'])).toEqual([`CAL#${X}#LINK`]);
  });

  it('answers a super-user as the Administrator, on any calendar', async () => {
    const response = await handler(as(ROOT, Y, ['superuser']));
    expect(body(response)).toEqual({ users: [{ userId: ADA, email: 'ada@example.com', invitedAt: LINK_TIMES.invitedAt, status: 'pending' }] });
    expect(log.lines()[0]).toMatchObject({ userId: ROOT, calendarId: Y, role: 'superuser', userCount: 1 });
  });

  it('a link whose account is gone is left out', async () => {
    people.cognito.on(AdminGetUserCommand, { Username: CARL }).rejects(Object.assign(new Error('User does not exist.'), { name: 'UserNotFoundException' }));
    const users = body(await handler(as(ADA))).users as { userId: string }[];
    expect(users.map((user) => user.userId)).toEqual([DORA, BOB]);
  });

  it('answers 403 forbidden to a User of the calendar, reading no list', async () => {
    const response = await handler(as(BOB));
    expect(response.statusCode).toBe(403);
    expect(body(response)).toEqual({ error: 'forbidden', message: 'Not allowed for this account' });
    expect(table.ddb.commandCalls(QueryCommand)).toHaveLength(0);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(log.lines()[0]).toMatchObject({ userId: BOB, calendarId: X, role: 'user', outcome: 'forbidden' });
  });

  it.each([
    ['a pending User', CARL, X],
    ['a declined User', DORA, X],
    ['the Administrator of another calendar', ADA, Y],
    ['a calendar that does not exist', ADA, '01M70NR5E0Q7R2C9T5XH3KD8MV'],
  ])('answers 404 calendar_not_found to %s, the same answer for all', async (_case, sub, calendarId) => {
    const response = await handler(as(sub, calendarId));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual({ error: 'calendar_not_found', message: 'No calendar with this identifier' });
    expect(people.cognito.calls()).toHaveLength(0);
  });

  it('answers 400 invalid_request for a path that is not a calendar identifier, or none, reading nothing', async () => {
    const response = await handler(as(ADA, 'not-a-calendar'));
    expect(response.statusCode).toBe(400);
    expect(body(response).error).toBe('invalid_request');
    expect((await handler(eventOf(ROUTE, { sub: ADA }))).statusCode).toBe(400);
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(eventOf(ROUTE, undefined, { pathParameters: { calendarId: X } }))).statusCode).toBe(401);
  });

  it('answers 500 when the gate, the list or Cognito fails', async () => {
    people.cognito.on(AdminGetUserCommand, { Username: BOB }).rejects(new Error('boom'));
    const response = await handler(as(ADA));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the users' });
    expect(log.lines()[0]).toMatchObject({ level: 'error', outcome: 'error', role: 'admin', reason: { message: 'boom' } });

    table.ddb.on(QueryCommand).rejects(new Error('down'));
    expect((await handler(as(ADA))).statusCode).toBe(500);
  });

  it('answers 500 to everybody while the calendar is not configured', async () => {
    vi.stubEnv('CALENDAR_TIME_ZONE', 'Mars/Olympus');
    vi.resetModules();
    const broken = (await import('../../../src/handlers/listCalendarUsers')).handler;
    const response = await broken(as(ADA));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    vi.resetModules();
  });

  it('writes one log line with the identifier, the calendar, the role and the count, never an address or a name', async () => {
    await handler(as(ADA));
    expect(log.lines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ADA, calendarId: X, role: 'admin', userCount: 3, outcome: 'ok', status: 200, durationMs: expect.any(Number) },
    ]);
    for (const secret of ['example.com', 'Bianchi', 'Via Roma']) expect(log.text()).not.toContain(secret);
  });
});
