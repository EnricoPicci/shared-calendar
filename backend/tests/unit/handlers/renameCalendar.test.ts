import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../src/handlers/renameCalendar';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, DORA, eventOf, linkItems, logCapture, ROOT } from './personFixtures';

// PUT /calendars/{calendarId} (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 7.1 and 9.1). Calendar
// X, "Studio Ada": ada its Administrator, bob an accepted User, carl a pending one, dora a
// declined one. Calendar Y, "Piscina": bob its Administrator. Root is the super-user.
const table = tableFake();
const log = logCapture();

const ROUTE = 'PUT /calendars/{calendarId}';
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const NONE = '01M71NR5E0Q7R2C9T5XH3KD8MV';
const NO_CALENDAR = { error: 'calendar_not_found', message: 'No calendar with this identifier' };

const rename = (sub: string, body: unknown = { name: 'Ambulatorio' }, calendarId: string = X, groups: string[] = sub === ROOT ? ['superuser'] : []) =>
  handler(eventOf(ROUTE, { sub, groups }, { body, pathParameters: { calendarId } }));
const bodyOf = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
const nameItem = (nameKey: string) => table.get(`CALNAME#${nameKey}`, 'CALNAME');

beforeEach(() => {
  table.reset();
  [
    calendarItem(X, 'Studio Ada', ADA),
    calendarItem(Y, 'Piscina', BOB),
    { PK: 'CALNAME#studio ada', SK: 'CALNAME', calendarId: X },
    { PK: 'CALNAME#piscina', SK: 'CALNAME', calendarId: Y },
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
  // Whatever the outcome, no log line holds a calendar's name, the old one or the new.
  for (const word of ['Studio', 'studio', 'Piscina', 'piscina', 'Ambulatorio', 'ambulatorio']) expect(log.text()).not.toContain(word);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('renameCalendar handler', () => {
  it('the Administrator renames the calendar: 200 with the name trimmed, the calendar’s item and the name’s item moved in one transaction', async () => {
    const response = await rename(ADA, { name: '  Ambulatorio ' });
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ calendarId: X, name: 'Ambulatorio' });
    expect(table.get('CALENDARS', X)).toMatchObject({ name: 'Ambulatorio', nameKey: 'ambulatorio', state: 'active', administratorId: ADA });
    expect(nameItem('ambulatorio')).toMatchObject({ calendarId: X });
    expect(nameItem('studio ada')).toBeUndefined();
    expect(table.transactions()).toHaveLength(1);
    expect(log.lines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ADA, calendarId: X, role: 'admin', outcome: 'renamed', status: 200, durationMs: expect.any(Number) },
    ]);
  });

  it('a super-user renames any calendar', async () => {
    const response = await rename(ROOT, { name: 'Ambulatorio' }, Y);
    expect(response.statusCode).toBe(200);
    expect(table.get('CALENDARS', Y)).toMatchObject({ name: 'Ambulatorio' });
    expect(log.lines()[0]).toMatchObject({ userId: ROOT, calendarId: Y, role: 'superuser', outcome: 'renamed' });
  });

  it('the same name in another case is the calendar’s own; the very same name answers 200 and writes nothing', async () => {
    expect((await rename(ADA, { name: 'STUDIO ada' })).statusCode).toBe(200);
    expect(table.get('CALENDARS', X)).toMatchObject({ name: 'STUDIO ada', nameKey: 'studio ada' });
    expect(nameItem('studio ada')).toMatchObject({ calendarId: X });
    const written = table.transactions().length;
    const again = await rename(ADA, { name: 'STUDIO ada' });
    expect(again.statusCode).toBe(200);
    expect(bodyOf(again)).toEqual({ calendarId: X, name: 'STUDIO ada' });
    expect(table.transactions()).toHaveLength(written);
  });

  it('a name another calendar holds, in any case, is 409 calendar_name_taken, to the Administrator as to a super-user, with nothing changed', async () => {
    const before = JSON.stringify(table.all());
    for (const sub of [ADA, ROOT]) {
      const response = await rename(sub, { name: 'PISCINA' });
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'calendar_name_taken', message: 'Another calendar has this name' });
    }
    expect(JSON.stringify(table.all())).toBe(before);
    expect(log.lines()[0]).toMatchObject({ userId: ADA, calendarId: X, role: 'admin', outcome: 'name_taken', status: 409 });
  });

  it('answers 403 forbidden to a User of the calendar, before the body is read', async () => {
    const response = await rename(BOB, { nonsense: true });
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual({ error: 'forbidden', message: 'Not allowed for this account' });
    expect(table.get('CALENDARS', X)).toMatchObject({ name: 'Studio Ada' });
    expect(log.lines()[0]).toMatchObject({ userId: BOB, calendarId: X, role: 'user', outcome: 'forbidden' });
  });

  it.each([
    ['a pending User', CARL, X],
    ['a declined User', DORA, X],
    ['a person with no link', ROOT.replace('9', '8'), X],
    ['the Administrator of another calendar', ADA, Y],
    ['a calendar that does not exist', ADA, NONE],
    ['a super-user on a calendar that does not exist', ROOT, NONE],
  ])('answers 404 calendar_not_found to %s, the same answer for all, before the body is read', async (_case, sub, calendarId) => {
    const response = await rename(sub, { nonsense: true }, calendarId);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(table.transactions()).toEqual([]);
  });

  it('a calendar being deleted answers 404 calendar_not_found to its Administrator and to a super-user: nothing of it may be changed', async () => {
    table.put(calendarItem(X, 'Studio Ada', ADA, 'deleting'));
    for (const sub of [ADA, ROOT, BOB]) {
      const response = await rename(sub);
      expect(response.statusCode).toBe(404);
      expect(bodyOf(response)).toEqual(NO_CALENDAR);
    }
    expect(table.get('CALENDARS', X)).toMatchObject({ name: 'Studio Ada', state: 'deleting' });
    expect(table.transactions()).toEqual([]);
  });

  it('a calendar whose deletion is asked while the name is written is 404 calendar_not_found, with the name unchanged', async () => {
    table.meanwhile(() => table.put(calendarItem(X, 'Studio Ada', ADA, 'deleting')));
    const response = await rename(ADA);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(table.get('CALENDARS', X)).toMatchObject({ name: 'Studio Ada' });
    expect(nameItem('ambulatorio')).toBeUndefined();
  });

  it('a calendar renamed by somebody else at the same moment is 409 concurrent_update', async () => {
    table.meanwhile(() => table.put({ ...calendarItem(X, 'Altro', ADA) }));
    const response = await rename(ADA);
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({ error: 'concurrent_update', message: 'The calendar is busy; try again' });
    expect(log.lines()[0]).toMatchObject({ outcome: 'conflict', lockAttempts: 1 });
  });

  it.each([
    ['no name', {}],
    ['an empty name', { name: '  ' }],
    ['a name of 61 characters', { name: 'x'.repeat(61) }],
    ['a name on two lines', { name: 'Studio\nAda' }],
    ['an unknown field', { name: 'Ambulatorio', state: 'deleting' }],
  ])('answers 400 invalid_request for %s, to the Administrator, with nothing written', async (_case, body) => {
    const response = await rename(ADA, body);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toBe('invalid_request');
    expect(table.transactions()).toEqual([]);
  });

  it('answers 400 for a request with no body, and for a body that is not JSON', async () => {
    const none = await handler(eventOf(ROUTE, { sub: ADA }, { pathParameters: { calendarId: X } }));
    expect(none.statusCode).toBe(400);
    const broken = await rename(ADA, '{');
    expect(broken.statusCode).toBe(400);
    expect(bodyOf(broken).error).toBe('invalid_json');
    expect(table.transactions()).toEqual([]);
  });

  it('answers 400 for a path that is not a calendar, 401 without an identity and 500 while the calendar is not configured, reading nothing', async () => {
    expect((await rename(ADA, { name: 'Ambulatorio' }, 'studio')).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, undefined, { body: { name: 'Ambulatorio' }, pathParameters: { calendarId: X } }))).statusCode).toBe(401);
    vi.resetModules();
    vi.stubEnv('CALENDAR_TABLE', '');
    const fresh = (await import('../../../src/handlers/renameCalendar')).handler;
    const response = await fresh(eventOf(ROUTE, { sub: ADA }, { body: { name: 'Ambulatorio' }, pathParameters: { calendarId: X } }));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('answers 500 when the write fails, with the failure’s name alone in the log', async () => {
    table.ddb.on(TransactWriteCommand).rejects(Object.assign(new Error('Ambulatorio could not be written'), { name: 'InternalServerError' }));
    const response = await rename(ADA);
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not rename the calendar' });
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', reason: 'InternalServerError' })]);
  });
});
