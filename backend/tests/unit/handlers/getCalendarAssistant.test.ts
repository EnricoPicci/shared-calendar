import { handler } from '../../../src/handlers/getCalendarAssistant';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, DORA, eventOf, linkItems, logCapture, ROOT } from './personFixtures';

// GET /calendars/{calendarId}/assistant (docs/CALENDAR_KEYS_ARCHITECTURE.md section 8.1).
// Calendar X, "Studio Ada": ada its Administrator, bob an accepted User, carl a pending one,
// dora a declined one; its item holds no word on the platform's key, as a calendar made before
// the attribute existed. Calendar Y, "Piscina": bob its Administrator, the platform's key not
// allowed, a key of its own saved. Calendar Z, "Bottega": carl its Administrator, neither.
// Root is the super-user.
const table = tableFake();
const log = logCapture();

const ROUTE = 'GET /calendars/{calendarId}/assistant';
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const Z = '01M6DMQ2G0T8W4B6Y1N5E7RJ3P';
const NONE = '01M71NR5E0Q7R2C9T5XH3KD8MV';
const NOBODY = ROOT.replace('9', '8');
const NO_CALENDAR = { error: 'calendar_not_found', message: 'No calendar with this identifier' };
const SET_AT = '2026-12-01T09:00:00.000Z';
const OWN_KEY = { endsWith: 'wxyz', setAt: SET_AT, setBy: { id: BOB, role: 'admin' }, responsibleAt: SET_AT };
const groupsOf = (sub: string) => (sub === ROOT ? ['superuser'] : []);
const bodyOf = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;

const read = (sub: string, calendarId: string = X) => handler(eventOf(ROUTE, { sub, groups: groupsOf(sub) }, { pathParameters: { calendarId } }));

beforeEach(() => {
  table.reset();
  [
    calendarItem(X, 'Studio Ada', ADA),
    { ...calendarItem(Y, 'Piscina', BOB), globalKeyAllowed: false, assistantKey: OWN_KEY },
    { ...calendarItem(Z, 'Bottega', CARL), globalKeyAllowed: false },
    ...linkItems(X, ADA, 'admin', 'accepted'),
    ...linkItems(X, BOB, 'user', 'accepted'),
    ...linkItems(X, CARL, 'user', 'pending'),
    ...linkItems(X, DORA, 'user', 'declined'),
    ...linkItems(Y, BOB, 'admin', 'accepted'),
    ...linkItems(Z, CARL, 'admin', 'accepted'),
  ].forEach((item) => table.put(item));
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  log.start();
});

afterEach(() => {
  // Whatever the outcome, no log line holds a calendar's name or the last characters of a key.
  for (const word of ['Studio', 'Piscina', 'wxyz']) expect(log.text()).not.toContain(word);
  expect(table.transactions()).toEqual([]);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('getCalendarAssistant handler', () => {
  it('a calendar whose item says nothing may use the platform\'s key: its Administrator reads it, with no key of its own', async () => {
    const response = await read(ADA);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ calendarId: X, globalKeyAllowed: true, ownKey: null, available: true });
    expect(log.lines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ADA, calendarId: X, role: 'admin', outcome: 'ok', status: 200, durationMs: expect.any(Number) },
    ]);
  });

  it('a key of its own is answered by its last characters and its date alone: not who saved it, not the box', async () => {
    const response = await read(BOB, Y);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ calendarId: Y, globalKeyAllowed: false, ownKey: { endsWith: 'wxyz', setAt: SET_AT }, available: true });
  });

  it('with no key and the platform\'s not allowed, the calendar does not have the assistant; a super-user reads any calendar', async () => {
    const response = await read(ROOT, Z);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ calendarId: Z, globalKeyAllowed: false, ownKey: null, available: false });
    expect(log.lines()[0]).toMatchObject({ userId: ROOT, calendarId: Z, role: 'superuser', outcome: 'ok' });
  });

  it('answers 403 forbidden to a User of the calendar', async () => {
    const response = await read(BOB);
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual({ error: 'forbidden', message: 'Not allowed for this account' });
    expect(log.lines()[0]).toMatchObject({ userId: BOB, calendarId: X, role: 'user', outcome: 'forbidden' });
  });

  it.each([
    ['a pending User', CARL, X],
    ['a declined User', DORA, X],
    ['a person with no link', NOBODY, X],
    ['the Administrator of another calendar', ADA, Y],
    ['a calendar that does not exist', ADA, NONE],
    ['a super-user on a calendar that does not exist', ROOT, NONE],
  ])('answers 404 calendar_not_found to %s, the same answer for all', async (_case, sub, calendarId) => {
    const response = await read(sub, calendarId);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
  });

  it('answers 400 for a path that is not a calendar, 401 without an identity and 500 while the calendar is not configured, reading nothing', async () => {
    expect((await read(ADA, 'studio')).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, undefined, { pathParameters: { calendarId: X } }))).statusCode).toBe(401);
    vi.resetModules();
    vi.stubEnv('CALENDAR_TABLE', '');
    const fresh = (await import('../../../src/handlers/getCalendarAssistant')).handler;
    const response = await fresh(eventOf(ROUTE, { sub: ADA }, { pathParameters: { calendarId: X } }));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(table.ddb.calls()).toHaveLength(0);
  });
});
