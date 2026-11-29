import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../src/handlers/updateMailSettings';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, eventOf, INTERIM, linkItems, logCapture, ROOT } from './personFixtures';

// PUT /calendars/{calendarId}/mail/settings (docs/EMAIL_ARCHITECTURE.md section 9.1), behind the
// gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): ada is the calendar's Administrator, bob
// a User of it, carl nothing on it.
const table = tableFake();
const log = logCapture();
const ROUTE = 'PUT /calendars/{calendarId}/mail/settings';
// A second calendar, of which bob is the Administrator and ada nothing.
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';

// The event of the route: the calendar in the path (`calendarId` null: a path that names none).
const at = (calendarId: string | null, caller?: { sub: string; groups?: string[] }, body?: unknown) => ({
  ...eventOf(ROUTE, caller, { body, ...(calendarId !== null && { pathParameters: { calendarId } }) }),
  rawPath: ROUTE.split(' ')[1]!.replace('{calendarId}', calendarId ?? ''),
});
const as = (sub: string, value: unknown = { dailyEnabled: false, dailyHour: 18 }, groups: string[] = [], calendarId: string | null = INTERIM) => at(calendarId, { sub, groups }, value);
const body = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
const writes = () => table.ddb.commandCalls(PutCommand);

beforeEach(() => {
  table.reset();
  table.ddb.on(PutCommand).resolves({});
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

describe('updateMailSettings handler', () => {
  it('saves both values with the caller’s identifier and answers 200 with them, and one log line', async () => {
    const response = await handler(as(ADA));
    expect(response.statusCode).toBe(200);
    expect(body(response)).toEqual({ dailyEnabled: false, dailyHour: 18 });
    expect(writes()[0]!.args[0].input).toMatchObject({ TableName: 'mail', Item: { PK: `CAL#${INTERIM}#SETTINGS`, SK: 'SETTINGS', dailyEnabled: false, dailyHour: 18, updatedBy: ADA } });
    expect(log.lines()).toEqual([
      expect.objectContaining({ level: 'info', route: ROUTE, userId: ADA, calendarId: INTERIM, role: 'admin', outcome: 'updated', status: 200, dailyEnabled: false, dailyHour: 18 }),
    ]);
  });

  it('a super-user saves as the Administrator does', async () => {
    expect((await handler(as(ROOT, undefined, ['superuser']))).statusCode).toBe(200);
    expect(writes()[0]!.args[0].input.Item).toMatchObject({ updatedBy: ROOT });
    expect(log.lines()[0]).toMatchObject({ role: 'superuser' });
  });

  it.each([
    [{ dailyEnabled: true, dailyHour: 24 }, 'dailyHour'],
    [{ dailyEnabled: true, dailyHour: 6.5 }, 'dailyHour'],
    [{ dailyEnabled: 'yes', dailyHour: 6 }, 'dailyEnabled'],
    [{ dailyEnabled: true, dailyHour: 6, to: 'x@example.com' }, 'to'],
  ])('answers 400 for %j, writing nothing', async (value, field) => {
    const response = await handler(as(ADA, value));
    expect(response.statusCode).toBe(400);
    expect(body(response)).toEqual({ error: 'invalid_request', message: `Invalid input: ${field}` });
    expect(writes()).toHaveLength(0);
  });

  it('answers 400 invalid_json for a body that is not JSON', async () => {
    const response = await handler(as(ADA, '{'));
    expect(response.statusCode).toBe(400);
    expect(body(response).error).toBe('invalid_json');
  });

  it('answers 403 to a User of the calendar before the stage and the body, writing nothing', async () => {
    vi.stubEnv('MAIL_STAGE', 'off');
    const response = await handler(as(BOB, 'not even a body'));
    expect(response.statusCode).toBe(403);
    expect(writes()).toHaveLength(0);
  });

  it('answers 404 calendar_not_found to a person who is nothing on the calendar, whatever groups the token holds', async () => {
    const response = await handler(as(CARL, undefined, ['admin']));
    expect(response.statusCode).toBe(404);
    expect(body(response).error).toBe('calendar_not_found');
    expect(writes()).toHaveLength(0);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(at(INTERIM, undefined, {}))).statusCode).toBe(401);
  });

  it('answers 503 mail_unavailable at a stage other than on, before the body', async () => {
    vi.stubEnv('MAIL_STAGE', 'domain');
    const response = await handler(as(ADA, { dailyHour: 99 }));
    expect(response.statusCode).toBe(503);
    expect(body(response)).toEqual({ error: 'mail_unavailable', message: 'E-mail is not available yet' });
    expect(writes()).toHaveLength(0);
  });

  it('answers 500 without its table, or when DynamoDB fails, at the gate too', async () => {
    vi.stubEnv('MAIL_TABLE', '');
    expect(body(await handler(as(ADA)))).toEqual({ error: 'internal_error', message: 'E-mail is not configured' });
    vi.stubEnv('MAIL_TABLE', 'mail');
    table.ddb.on(PutCommand).rejects(new Error('down'));
    expect(body(await handler(as(ADA)))).toEqual({ error: 'internal_error', message: 'Could not save the mail settings' });
    table.ddb.on(GetCommand).rejects(new Error('gate down'));
    expect(body(await handler(as(ADA)))).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
  });

  it.each([
    ['a path that names no calendar', null],
    ['a calendar that is not an identifier', 'not-a-calendar'],
  ])('answers 400 invalid_request for %s, reading and writing nothing', async (_case, calendarId) => {
    const response = await handler(as(ADA, undefined, [], calendarId));
    expect(response.statusCode).toBe(400);
    expect(body(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
    expect(table.ddb.calls()).toHaveLength(0);
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'info', userId: ADA, outcome: 'invalid_request', status: 400 })]);
    expect(log.lines()[0]).not.toHaveProperty('calendarId');
  });

  it('asks the gate for the calendar of the path: 404 calendar_not_found to the Administrator of another calendar, before the stage and the body, with nothing else read or written', async () => {
    vi.stubEnv('MAIL_STAGE', 'off');
    const response = await handler(as(ADA, 'not json', [], Y));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual({ error: 'calendar_not_found', message: 'No calendar with this identifier' });
    expect(table.ddb.calls().map((call) => (call.args[0].input as { Key?: unknown }).Key)).toEqual([{ PK: 'CALENDARS', SK: Y }, { PK: `CAL#${Y}#LINK`, SK: ADA }]);
    expect(log.lines()).toEqual([expect.objectContaining({ userId: ADA, calendarId: Y, outcome: 'not_found', status: 404 })]);
  });

  it('saves the settings of the calendar of the path, by the caller’s role there, and the log line names it', async () => {
    // Bob is a User of the first calendar and the Administrator of the second.
    expect((await handler(as(BOB))).statusCode).toBe(403);
    const response = await handler(as(BOB, { dailyEnabled: true, dailyHour: 5 }, [], Y));
    expect(response.statusCode).toBe(200);
    expect(writes().map((call) => call.args[0].input)).toEqual([expect.objectContaining({ TableName: 'mail', Item: expect.objectContaining({ PK: `CAL#${Y}#SETTINGS`, SK: 'SETTINGS', dailyEnabled: true, dailyHour: 5, updatedBy: BOB }) })]);
    expect(log.lines()[1]).toMatchObject({ userId: BOB, calendarId: Y, role: 'admin', outcome: 'updated', status: 200 });
  });
});
