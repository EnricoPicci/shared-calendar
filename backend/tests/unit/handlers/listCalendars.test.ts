import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../src/handlers/listCalendars';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, directory, DORA, eventOf, linkItems, LINK_TIMES, logCapture, ROOT } from './personFixtures';

// GET /calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.1). Four calendars, stored in the
// order of their identifiers: "beta" (ada its Administrator, accepted; bob, carl and dora its
// Users, accepted, pending and declined), "Alfa" (bob invited as its Administrator, pending; no
// User), "gamma", being deleted, whose Administrator's link is already erased while one User's is
// left, and "delta", whose Administrator accepted and whose account is gone.
const table = tableFake();
const people = directory();
const log = logCapture();

const ROUTE = 'GET /calendars';
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const Z = '01M70NR5E0Q7R2C9T5XH3KD8MV';
const W = '01M71NR5E0Q7R2C9T5XH3KD8MV';
const GONE = '77777777-7777-4777-8777-777777777777';
const CREATED_AT = LINK_TIMES.invitedAt;

const list = (sub: string = ROOT, groups: string[] = sub === ROOT ? ['superuser'] : []) => handler(eventOf(ROUTE, { sub, groups }));
const bodyOf = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;

beforeEach(() => {
  table.reset();
  [
    calendarItem(X, 'beta', ADA),
    { ...calendarItem(Y, 'Alfa', BOB), globalKeyAllowed: false, assistantKey: { endsWith: 'wxyz', setAt: CREATED_AT, setBy: { id: BOB, role: 'admin' }, responsibleAt: CREATED_AT } },
    calendarItem(Z, 'gamma', CARL, 'deleting'),
    { ...calendarItem(W, 'delta', GONE), globalKeyAllowed: false },
    ...linkItems(X, ADA, 'admin', 'accepted'),
    ...linkItems(X, BOB, 'user', 'accepted'),
    ...linkItems(X, CARL, 'user', 'pending'),
    ...linkItems(X, DORA, 'user', 'declined'),
    ...linkItems(Y, BOB, 'admin', 'pending'),
    ...linkItems(Z, DORA, 'user', 'accepted'),
    ...linkItems(W, GONE, 'admin', 'accepted'),
  ].forEach((item) => table.put(item));
  people.reset();
  people.add(ADA, 'ada@example.com', { givenName: 'Ada', familyName: 'Bianchi' });
  people.add(BOB, 'bob@example.com');
  people.add(CARL, 'carl@example.com');
  people.add(ROOT, 'root@example.com');
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  log.start();
});

afterEach(() => {
  // Whatever the outcome, no log line holds an address or a calendar's name.
  for (const word of ['example.com', 'Alfa', 'beta', 'gamma', 'delta', 'Bianchi']) expect(log.text()).not.toContain(word);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('listCalendars handler', () => {
  it('a super-user gets every calendar, the one being deleted too, sorted by name without case, each with its Administrator, the number of its Users and what its assistant runs on, never anything of a key', async () => {
    const response = await list();
    expect(response.statusCode).toBe(200);
    expect(response.body).not.toContain('wxyz');
    expect(bodyOf(response)).toEqual({
      calendars: [
        { calendarId: Y, name: 'Alfa', state: 'active', createdAt: CREATED_AT, administrator: { email: 'bob@example.com', status: 'pending' }, userCount: 0, assistant: { ownKey: true, globalKeyAllowed: false } },
        { calendarId: X, name: 'beta', state: 'active', createdAt: CREATED_AT, administrator: { email: 'ada@example.com', status: 'accepted' }, userCount: 3, assistant: { ownKey: false, globalKeyAllowed: true } },
        { calendarId: W, name: 'delta', state: 'active', createdAt: CREATED_AT, administrator: { email: '', status: 'accepted' }, userCount: 0, assistant: { ownKey: false, globalKeyAllowed: false } },
        { calendarId: Z, name: 'gamma', state: 'deleting', createdAt: CREATED_AT, administrator: { email: '', status: 'declined' }, userCount: 1, assistant: { ownKey: false, globalKeyAllowed: true } },
      ],
    });
  });

  it('answers the address and nothing else of an Administrator, and reads each account once', async () => {
    table.put(calendarItem('01M72NR5E0Q7R2C9T5XH3KD8MV', 'epsilon', ADA));
    linkItems('01M72NR5E0Q7R2C9T5XH3KD8MV', ADA, 'admin', 'accepted').forEach((item) => table.put(item));
    const response = await list();
    expect(response.body).not.toContain('Bianchi');
    expect(response.body).not.toContain(ADA);
    expect([...people.reads()].sort()).toEqual([ADA, BOB, CARL, GONE].sort());
  });

  it('with no calendar the list is empty', async () => {
    table.reset();
    const response = await list();
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ calendars: [] });
    expect(people.cognito.calls()).toHaveLength(0);
  });

  it.each([
    ['the Administrator of a calendar', ADA],
    ['a User of a calendar', DORA],
    ['a person invited as an Administrator', BOB],
    ['a person with no link', GONE],
  ])('answers 403 forbidden to %s, with nothing read', async (_case, sub) => {
    const response = await list(sub);
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual({ error: 'forbidden', message: 'Not allowed for this account' });
    expect(table.ddb.calls()).toHaveLength(0);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(log.lines()).toEqual([expect.objectContaining({ userId: sub, outcome: 'forbidden', status: 403 })]);
  });

  it('a group of the old kind is no super-user: 403', async () => {
    expect((await list(ADA, ['admin'])).statusCode).toBe(403);
  });

  it('answers 401 without an identity and 500 while the calendar is not configured, reading nothing', async () => {
    expect((await handler(eventOf(ROUTE))).statusCode).toBe(401);
    vi.resetModules();
    vi.stubEnv('CALENDAR_TIME_ZONE', 'Mars/Olympus');
    const fresh = (await import('../../../src/handlers/listCalendars')).handler;
    const response = await fresh(eventOf(ROUTE, { sub: ROOT, groups: ['superuser'] }));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('answers 500 when the calendars cannot be read, with the failure’s name alone in the log', async () => {
    table.ddb.on(QueryCommand).rejects(Object.assign(new Error('beta is unreachable'), { name: 'ProvisionedThroughputExceededException' }));
    const response = await list();
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendars' });
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', userId: ROOT, outcome: 'error', reason: 'ProvisionedThroughputExceededException' })]);
  });

  it('writes one line with the caller, the number of calendars and the outcome', async () => {
    await list();
    expect(log.lines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ROOT, calendarCount: 4, outcome: 'ok', status: 200, durationMs: expect.any(Number) },
    ]);
  });
});
