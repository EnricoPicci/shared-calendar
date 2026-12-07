import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../src/handlers/setGlobalKeyAllowed';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, DORA, eventOf, linkItems, logCapture, ROOT } from './personFixtures';

// PUT /calendars/{calendarId}/assistant/global-key (docs/CALENDAR_KEYS_ARCHITECTURE.md section
// 8.1). Calendar X, "Studio Ada": ada its Administrator, bob an accepted User, carl a pending
// one, dora a declined one; its item holds no word on the platform's key, as a calendar made
// before the attribute existed. Calendar Y, "Piscina": bob its Administrator, the platform's key
// not allowed, a key of its own saved. Root is the super-user.
const table = tableFake();
const log = logCapture();

const ROUTE = 'PUT /calendars/{calendarId}/assistant/global-key';
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const NONE = '01M71NR5E0Q7R2C9T5XH3KD8MV';
const NOBODY = ROOT.replace('9', '8');
const NO_CALENDAR = { error: 'calendar_not_found', message: 'No calendar with this identifier' };
const FORBIDDEN = { error: 'forbidden', message: 'Not allowed for this account' };
const SET_AT = '2026-12-01T09:00:00.000Z';
const OWN_KEY = { endsWith: 'wxyz', setAt: SET_AT, setBy: { id: BOB, role: 'admin' }, responsibleAt: SET_AT };
const groupsOf = (sub: string) => (sub === ROOT ? ['superuser'] : []);
const bodyOf = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;

const write = (sub: string, body: unknown = { allowed: false }, calendarId: string = X) =>
  handler(eventOf(ROUTE, { sub, groups: groupsOf(sub) }, { body, pathParameters: { calendarId } }));

beforeEach(() => {
  table.reset();
  [
    calendarItem(X, 'Studio Ada', ADA),
    { ...calendarItem(Y, 'Piscina', BOB), globalKeyAllowed: false, assistantKey: OWN_KEY },
    ...linkItems(X, ADA, 'admin', 'accepted'),
    ...linkItems(X, BOB, 'user', 'accepted'),
    ...linkItems(X, CARL, 'user', 'pending'),
    ...linkItems(X, DORA, 'user', 'declined'),
    ...linkItems(Y, BOB, 'admin', 'accepted'),
  ].forEach((item) => table.put(item));
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  log.start();
});

afterEach(() => {
  // Whatever the outcome, no log line holds a calendar's name or the last characters of a key.
  for (const word of ['Studio', 'Piscina', 'wxyz']) expect(log.text()).not.toContain(word);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('setGlobalKeyAllowed handler', () => {
  it('a super-user turns the platform\'s key off: 200 with the calendar\'s assistant, which it no longer has, and the item says so', async () => {
    const response = await write(ROOT, { allowed: false });
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ calendarId: X, globalKeyAllowed: false, ownKey: null, available: false });
    expect(table.get('CALENDARS', X)).toMatchObject({ name: 'Studio Ada', state: 'active', administratorId: ADA, globalKeyAllowed: false });
    expect(table.transactions()).toHaveLength(1);
    expect(log.lines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ROOT, calendarId: X, role: 'superuser', outcome: 'not_allowed', status: 200, durationMs: expect.any(Number) },
    ]);
  });

  it('a super-user turns it on for a calendar with a key of its own: the key\'s last characters and its date are answered, the rest of the item stays', async () => {
    const response = await write(ROOT, { allowed: true }, Y);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ calendarId: Y, globalKeyAllowed: true, ownKey: { endsWith: 'wxyz', setAt: SET_AT }, available: true });
    expect(table.get('CALENDARS', Y)).toMatchObject({ name: 'Piscina', globalKeyAllowed: true, assistantKey: OWN_KEY });
    expect('globalKeyAllowed' in table.get('CALENDARS', X)!).toBe(false);
    expect(log.lines()[0]).toMatchObject({ calendarId: Y, outcome: 'allowed' });
  });

  it.each([
    ['the calendar\'s Administrator', ADA, 'admin'],
    ['a User of the calendar', BOB, 'user'],
  ])('answers 403 forbidden to %s, before the body is read', async (_case, sub, role) => {
    const response = await write(sub, { nonsense: true });
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual(FORBIDDEN);
    expect(table.transactions()).toEqual([]);
    expect(log.lines()[0]).toMatchObject({ userId: sub, calendarId: X, role, outcome: 'forbidden' });
  });

  it.each([
    ['a pending User', CARL, X],
    ['a declined User', DORA, X],
    ['a person with no link', NOBODY, X],
    ['the Administrator of another calendar', ADA, Y],
    ['a super-user on a calendar that does not exist', ROOT, NONE],
  ])('answers 404 calendar_not_found to %s, before the body is read', async (_case, sub, calendarId) => {
    const response = await write(sub, { nonsense: true }, calendarId);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(table.transactions()).toEqual([]);
  });

  it('a calendar whose deletion is asked while the setting is written is 404 calendar_not_found, with nothing written', async () => {
    table.meanwhile(() => table.put(calendarItem(X, 'Studio Ada', ADA, 'deleting')));
    const response = await write(ROOT);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect('globalKeyAllowed' in table.get('CALENDARS', X)!).toBe(false);
  });

  it.each([
    ['no value', {}],
    ['a word in the place of yes or no', { allowed: 'yes' }],
    ['an unknown field', { allowed: true, key: 'sk-ant-something-long-enough' }],
  ])('answers 400 invalid_request for %s, to a super-user, with nothing written', async (_case, body) => {
    const response = await write(ROOT, body);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toBe('invalid_request');
    expect(table.transactions()).toEqual([]);
  });

  it('answers 400 for a request with no body, and for a body that is not JSON', async () => {
    const none = await handler(eventOf(ROUTE, { sub: ROOT, groups: ['superuser'] }, { pathParameters: { calendarId: X } }));
    expect(none.statusCode).toBe(400);
    const broken = await write(ROOT, '{');
    expect(broken.statusCode).toBe(400);
    expect(bodyOf(broken).error).toBe('invalid_json');
    expect(table.transactions()).toEqual([]);
  });

  it('answers 400 for a path that is not a calendar, 401 without an identity and 500 while the calendar is not configured, reading nothing', async () => {
    expect((await write(ROOT, { allowed: true }, 'studio')).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, undefined, { body: { allowed: true }, pathParameters: { calendarId: X } }))).statusCode).toBe(401);
    vi.resetModules();
    vi.stubEnv('CALENDAR_TABLE', '');
    const fresh = (await import('../../../src/handlers/setGlobalKeyAllowed')).handler;
    const response = await fresh(eventOf(ROUTE, { sub: ROOT, groups: ['superuser'] }, { body: { allowed: true }, pathParameters: { calendarId: X } }));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('answers 500 when the write fails, with the failure\'s name alone in the log', async () => {
    table.ddb.on(TransactWriteCommand).rejects(Object.assign(new Error('the setting could not be written'), { name: 'InternalServerError' }));
    const response = await write(ROOT);
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not save the setting' });
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', reason: 'InternalServerError' })]);
  });
});
