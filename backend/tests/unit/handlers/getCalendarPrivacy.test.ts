import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../src/handlers/getCalendarPrivacy';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, DORA, eventOf, linkItems, logCapture, ROOT } from './personFixtures';

// GET /calendars/{calendarId}/privacy (docs/GDPR_ANALYSIS.md section 6, G1). Calendar X, "Studio Ada": ada its
// Administrator, bob an accepted User, carl a pending one, dora a declined one. Calendar Y,
// "Piscina": bob its Administrator. Root is the super-user.
const table = tableFake();
const log = logCapture();

const ROUTE = 'GET /calendars/{calendarId}/privacy';
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const NONE = '01M71NR5E0Q7R2C9T5XH3KD8MV';
const NOBODY = ROOT.replace('9', '8');
const NO_CALENDAR = { error: 'calendar_not_found', message: 'No calendar with this identifier' };
const NOTICE = 'Studio Ada keeps your appointments for its accounts.\nWrite to the desk for anything.';
const groupsOf = (sub: string) => (sub === ROOT ? ['superuser'] : []);
const bodyOf = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;

const read = (sub: string, calendarId: string = X) => handler(eventOf(ROUTE, { sub, groups: groupsOf(sub) }, { pathParameters: { calendarId } }));

beforeEach(() => {
  table.reset();
  [
    { ...calendarItem(X, 'Studio Ada', ADA), privacyNotice: NOTICE },
    calendarItem(Y, 'Piscina', BOB),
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
  // Whatever the outcome, no log line holds a word of a notice.
  for (const word of ['Studio', 'appointments', 'desk', 'notice']) expect(log.text()).not.toContain(word);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('getCalendarPrivacy handler', () => {
  it.each([
    ['the Administrator', ADA],
    ['an accepted User', BOB],
    ['a person invited who has not answered', CARL],
    ['a super-user', ROOT],
  ])('answers the calendar\'s notice to %s', async (_case, sub) => {
    const response = await read(sub);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ calendarId: X, privacyNotice: NOTICE });
    expect(log.lines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: sub, calendarId: X, outcome: 'ok', status: 200, durationMs: expect.any(Number) },
    ]);
  });

  it('answers null for a calendar that has no notice of its own', async () => {
    const response = await read(BOB, Y);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ calendarId: Y, privacyNotice: null });
  });

  it.each([
    ['a person who declined', DORA, X],
    ['a person with no link', NOBODY, X],
    ['the Administrator of another calendar', ADA, Y],
    ['a calendar that does not exist', ADA, NONE],
    ['a super-user on a calendar that does not exist', ROOT, NONE],
  ])('answers 404 calendar_not_found to %s, the same answer for all', async (_case, sub, calendarId) => {
    const response = await read(sub, calendarId);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(log.lines()[0]).toMatchObject({ userId: sub, calendarId, outcome: 'not_found', status: 404 });
  });

  it('a calendar being deleted answers 404 calendar_not_found to everybody', async () => {
    table.put({ ...calendarItem(X, 'Studio Ada', ADA, 'deleting'), privacyNotice: NOTICE });
    for (const sub of [ADA, BOB, CARL, ROOT]) {
      const response = await read(sub);
      expect(response.statusCode).toBe(404);
      expect(bodyOf(response)).toEqual(NO_CALENDAR);
    }
  });

  it('writes nothing', async () => {
    await read(ADA);
    expect(table.transactions()).toEqual([]);
  });

  it('answers 400 for a path that is not a calendar, 401 without an identity and 500 while the calendar is not configured, reading nothing', async () => {
    expect((await read(ADA, 'studio')).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, undefined, { pathParameters: { calendarId: X } }))).statusCode).toBe(401);
    vi.resetModules();
    vi.stubEnv('CALENDAR_TABLE', '');
    const fresh = (await import('../../../src/handlers/getCalendarPrivacy')).handler;
    const response = await fresh(eventOf(ROUTE, { sub: ADA }, { pathParameters: { calendarId: X } }));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('answers 500 when the read fails', async () => {
    table.ddb.on(GetCommand).rejects(new Error('down'));
    const response = await read(ADA);
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error' })]);
  });
});
