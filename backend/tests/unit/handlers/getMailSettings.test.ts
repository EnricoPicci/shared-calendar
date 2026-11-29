import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../src/handlers/getMailSettings';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, eventOf, INTERIM, linkItems, logCapture, ROOT } from './personFixtures';

// GET /calendars/{calendarId}/mail/settings (docs/EMAIL_ARCHITECTURE.md section 9.1), behind the
// gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): ada is the calendar's Administrator, bob
// a User of it, carl nothing on it.
const table = tableFake();
const log = logCapture();
const ROUTE = 'GET /calendars/{calendarId}/mail/settings';
// A second calendar, of which bob is the Administrator and ada nothing.
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const SETTINGS = { PK: `CAL#${INTERIM}#SETTINGS`, SK: 'SETTINGS' };

// The event of the route: the calendar in the path (`calendarId` null: a path that names none).
const at = (calendarId: string | null, caller?: { sub: string; groups?: string[] }, body?: unknown) => ({
  ...eventOf(ROUTE, caller, { body, ...(calendarId !== null && { pathParameters: { calendarId } }) }),
  rawPath: ROUTE.split(' ')[1]!.replace('{calendarId}', calendarId ?? ''),
});
const as = (sub: string, groups: string[] = [], calendarId: string | null = INTERIM) => at(calendarId, { sub, groups });
const body = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
const mailReads = () => table.ddb.commandCalls(GetCommand).filter((call) => call.args[0].input.TableName === 'mail');

beforeEach(() => {
  table.reset();
  [calendarItem(INTERIM, 'Studio', ADA), ...linkItems(INTERIM, ADA, 'admin', 'accepted'), ...linkItems(INTERIM, BOB, 'user', 'accepted'), calendarItem(Y, 'Other', BOB), ...linkItems(Y, BOB, 'admin', 'accepted')].forEach((item) => table.put(item));
  vi.stubEnv('MAIL_STAGE', 'on');
  vi.stubEnv('MAIL_TABLE', 'mail');
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  log.start();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('getMailSettings handler', () => {
  it('answers 200 with the defaults to the Administrator before the first save, and one log line', async () => {
    const response = await handler(as(ADA));
    expect(response.statusCode).toBe(200);
    expect(body(response)).toEqual({ dailyEnabled: true, dailyHour: 7 });
    expect(mailReads()[0]!.args[0].input.Key).toEqual(SETTINGS);
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'info', requestId: 'req-1', route: ROUTE, userId: ADA, calendarId: INTERIM, role: 'admin', outcome: 'ok', status: 200 })]);
  });

  it('answers the saved settings, to a super-user too', async () => {
    table.put({ ...SETTINGS, dailyEnabled: false, dailyHour: 20, updatedAt: 'x', updatedBy: ADA });
    expect(body(await handler(as(ADA)))).toEqual({ dailyEnabled: false, dailyHour: 20 });
    expect(body(await handler(as(ROOT, ['superuser'])))).toEqual({ dailyEnabled: false, dailyHour: 20 });
    expect(log.lines()[1]).toMatchObject({ userId: ROOT, role: 'superuser' });
  });

  it('answers 403 to a User of the calendar, before the stage, reading nothing of the mail', async () => {
    vi.stubEnv('MAIL_STAGE', 'off');
    const response = await handler(as(BOB));
    expect(response.statusCode).toBe(403);
    expect(body(response)).toEqual({ error: 'forbidden', message: 'Not allowed for this account' });
    expect(mailReads()).toHaveLength(0);
    expect(log.lines()[0]).toMatchObject({ userId: BOB, role: 'user', outcome: 'forbidden' });
  });

  it('answers 404 calendar_not_found to a person who is nothing on the calendar, whatever groups the token holds', async () => {
    const response = await handler(as(CARL, ['admin']));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual({ error: 'calendar_not_found', message: 'No calendar with this identifier' });
    expect(mailReads()).toHaveLength(0);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(at(INTERIM))).statusCode).toBe(401);
  });

  it.each(['off', 'domain', ''])('answers 503 mail_unavailable at the stage %j, reading nothing of the mail', async (stage) => {
    vi.stubEnv('MAIL_STAGE', stage);
    const response = await handler(as(ADA));
    expect(response.statusCode).toBe(503);
    expect(body(response)).toEqual({ error: 'mail_unavailable', message: 'E-mail is not available yet' });
    expect(mailReads()).toHaveLength(0);
    expect(log.lines()[0]).toMatchObject({ level: 'error', outcome: 'mail_unavailable' });
  });

  it('answers 500 without its table, or when DynamoDB fails, at the gate too', async () => {
    vi.stubEnv('MAIL_TABLE', '');
    expect(body(await handler(as(ADA)))).toEqual({ error: 'internal_error', message: 'Could not read the mail settings' });
    vi.stubEnv('MAIL_TABLE', 'mail');
    table.ddb.on(GetCommand, { TableName: 'mail' }).rejects(new Error('down'));
    const response = await handler(as(ADA));
    expect(response.statusCode).toBe(500);
    expect(log.lines()[1]).toMatchObject({ level: 'error', outcome: 'error', reason: { name: 'Error', message: 'down' } });

    table.ddb.on(GetCommand).rejects(new Error('gate down'));
    expect(body(await handler(as(ADA)))).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
  });

  it.each([
    ['a path that names no calendar', null],
    ['a calendar that is not an identifier', 'not-a-calendar'],
  ])('answers 400 invalid_request for %s, reading nothing', async (_case, calendarId) => {
    const response = await handler(as(ADA, [], calendarId));
    expect(response.statusCode).toBe(400);
    expect(body(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
    expect(table.ddb.calls()).toHaveLength(0);
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'info', userId: ADA, outcome: 'invalid_request', status: 400 })]);
    expect(log.lines()[0]).not.toHaveProperty('calendarId');
  });

  it('asks the gate for the calendar of the path: 404 calendar_not_found to the Administrator of another calendar, before the stage, with nothing else read', async () => {
    vi.stubEnv('MAIL_STAGE', 'off');
    const response = await handler(as(ADA, [], Y));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual({ error: 'calendar_not_found', message: 'No calendar with this identifier' });
    expect(table.ddb.calls().map((call) => (call.args[0].input as { Key?: unknown }).Key)).toEqual([{ PK: 'CALENDARS', SK: Y }, { PK: `CAL#${Y}#LINK`, SK: ADA }]);
    expect(log.lines()).toEqual([expect.objectContaining({ userId: ADA, calendarId: Y, outcome: 'not_found', status: 404 })]);
  });

  it('answers the settings of the calendar of the path, by the caller’s role there, and the log line names it', async () => {
    table.put({ ...SETTINGS, dailyEnabled: false, dailyHour: 20, updatedAt: 'x', updatedBy: ADA });
    table.put({ PK: `CAL#${Y}#SETTINGS`, SK: 'SETTINGS', dailyEnabled: true, dailyHour: 5, updatedAt: 'x', updatedBy: BOB });
    // Bob is a User of the first calendar and the Administrator of the second.
    expect((await handler(as(BOB))).statusCode).toBe(403);
    const response = await handler(as(BOB, [], Y));
    expect(response.statusCode).toBe(200);
    expect(body(response)).toEqual({ dailyEnabled: true, dailyHour: 5 });
    expect(mailReads().map((call) => call.args[0].input.Key)).toEqual([{ PK: `CAL#${Y}#SETTINGS`, SK: 'SETTINGS' }]);
    expect(log.lines()[1]).toMatchObject({ userId: BOB, calendarId: Y, role: 'admin', outcome: 'ok', status: 200 });
  });
});
