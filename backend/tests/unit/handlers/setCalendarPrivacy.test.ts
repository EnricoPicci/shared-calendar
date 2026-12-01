import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../src/handlers/setCalendarPrivacy';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, DORA, eventOf, linkItems, logCapture, ROOT } from './personFixtures';

// PUT /calendars/{calendarId}/privacy (docs/GDPR_ANALYSIS.md section 6, G1). Calendar X, "Studio Ada": ada its
// Administrator, bob an accepted User, carl a pending one, dora a declined one. Calendar Y,
// "Piscina": bob its Administrator. Root is the super-user.
const table = tableFake();
const log = logCapture();

const ROUTE = 'PUT /calendars/{calendarId}/privacy';
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const NONE = '01M71NR5E0Q7R2C9T5XH3KD8MV';
const NOBODY = ROOT.replace('9', '8');
const NO_CALENDAR = { error: 'calendar_not_found', message: 'No calendar with this identifier' };
const NOTICE = 'Studio Ada keeps your appointments for its accounts.\nWrite to the desk for anything.';
const groupsOf = (sub: string) => (sub === ROOT ? ['superuser'] : []);
const bodyOf = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;

const write = (sub: string, body: unknown = { privacyNotice: NOTICE }, calendarId: string = X) =>
  handler(eventOf(ROUTE, { sub, groups: groupsOf(sub) }, { body, pathParameters: { calendarId } }));

beforeEach(() => {
  table.reset();
  [
    calendarItem(X, 'Studio Ada', ADA),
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

describe('setCalendarPrivacy handler', () => {
  it('the Administrator writes the notice: 200 with the text trimmed and its line ends made line feeds, kept on the calendar\'s item', async () => {
    const response = await write(ADA, { privacyNotice: `  ${NOTICE.replace('\n', '\r\n')}  ` });
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ calendarId: X, privacyNotice: NOTICE });
    expect(table.get('CALENDARS', X)).toMatchObject({ name: 'Studio Ada', state: 'active', administratorId: ADA, privacyNotice: NOTICE });
    expect(table.transactions()).toHaveLength(1);
    expect(log.lines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ADA, calendarId: X, role: 'admin', outcome: 'saved', status: 200, durationMs: expect.any(Number) },
    ]);
  });

  it('null takes the notice away, and the rest of the calendar stays', async () => {
    await write(ADA);
    const response = await write(ADA, { privacyNotice: null });
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ calendarId: X, privacyNotice: null });
    const stored = table.get('CALENDARS', X)!;
    expect('privacyNotice' in stored).toBe(false);
    expect(stored).toMatchObject({ name: 'Studio Ada', state: 'active', administratorId: ADA });
    expect(log.lines()[1]).toMatchObject({ outcome: 'removed', status: 200 });
  });

  it('a super-user writes the notice of any calendar, and the other calendar\'s is untouched', async () => {
    const response = await write(ROOT, { privacyNotice: NOTICE }, Y);
    expect(response.statusCode).toBe(200);
    expect(table.get('CALENDARS', Y)).toMatchObject({ privacyNotice: NOTICE });
    expect('privacyNotice' in table.get('CALENDARS', X)!).toBe(false);
    expect(log.lines()[0]).toMatchObject({ userId: ROOT, calendarId: Y, role: 'superuser', outcome: 'saved' });
  });

  it('answers 403 forbidden to a User of the calendar, before the body is read', async () => {
    const response = await write(BOB, { nonsense: true });
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual({ error: 'forbidden', message: 'Not allowed for this account' });
    expect(table.transactions()).toEqual([]);
    expect(log.lines()[0]).toMatchObject({ userId: BOB, calendarId: X, role: 'user', outcome: 'forbidden' });
  });

  it.each([
    ['a pending User', CARL, X],
    ['a declined User', DORA, X],
    ['a person with no link', NOBODY, X],
    ['the Administrator of another calendar', ADA, Y],
    ['a calendar that does not exist', ADA, NONE],
    ['a super-user on a calendar that does not exist', ROOT, NONE],
  ])('answers 404 calendar_not_found to %s, the same answer for all, before the body is read', async (_case, sub, calendarId) => {
    const response = await write(sub, { nonsense: true }, calendarId);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(table.transactions()).toEqual([]);
  });

  it('a calendar whose deletion is asked while the notice is written is 404 calendar_not_found, with nothing written', async () => {
    table.meanwhile(() => table.put(calendarItem(X, 'Studio Ada', ADA, 'deleting')));
    const response = await write(ADA);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect('privacyNotice' in table.get('CALENDARS', X)!).toBe(false);
  });

  it.each([
    ['no notice', {}],
    ['an empty notice', { privacyNotice: '  ' }],
    ['a notice of 5 001 characters', { privacyNotice: 'x'.repeat(5001) }],
    ['a notice with a tab', { privacyNotice: 'a\tb' }],
    ['an unknown field', { privacyNotice: NOTICE, name: 'Altro' }],
  ])('answers 400 invalid_request for %s, to the Administrator, with nothing written', async (_case, body) => {
    const response = await write(ADA, body);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toBe('invalid_request');
    expect(table.transactions()).toEqual([]);
  });

  it('answers 400 for a request with no body, and for a body that is not JSON', async () => {
    const none = await handler(eventOf(ROUTE, { sub: ADA }, { pathParameters: { calendarId: X } }));
    expect(none.statusCode).toBe(400);
    const broken = await write(ADA, '{');
    expect(broken.statusCode).toBe(400);
    expect(bodyOf(broken).error).toBe('invalid_json');
    expect(table.transactions()).toEqual([]);
  });

  it('answers 400 for a path that is not a calendar, 401 without an identity and 500 while the calendar is not configured, reading nothing', async () => {
    expect((await write(ADA, { privacyNotice: NOTICE }, 'studio')).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, undefined, { body: { privacyNotice: NOTICE }, pathParameters: { calendarId: X } }))).statusCode).toBe(401);
    vi.resetModules();
    vi.stubEnv('CALENDAR_TABLE', '');
    const fresh = (await import('../../../src/handlers/setCalendarPrivacy')).handler;
    const response = await fresh(eventOf(ROUTE, { sub: ADA }, { body: { privacyNotice: NOTICE }, pathParameters: { calendarId: X } }));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('answers 500 when the write fails, with the failure\'s name alone in the log', async () => {
    table.ddb.on(TransactWriteCommand).rejects(Object.assign(new Error('the notice could not be written'), { name: 'InternalServerError' }));
    const response = await write(ADA);
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not save the privacy notice' });
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', reason: 'InternalServerError' })]);
  });
});
