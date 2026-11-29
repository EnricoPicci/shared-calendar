import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../src/handlers/getMailSettings';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, eventOf, INTERIM, linkItems, logCapture, ROOT } from './personFixtures';

// GET /mail/settings (docs/EMAIL_ARCHITECTURE.md section 9.1), behind the gate
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): ada is the calendar's Administrator, bob a
// User of it, carl nothing on it.
const table = tableFake();
const log = logCapture();
const ROUTE = 'GET /mail/settings';
const SETTINGS = { PK: `CAL#${INTERIM}#SETTINGS`, SK: 'SETTINGS' };

const as = (sub: string, groups: string[] = []) => eventOf(ROUTE, { sub, groups });
const body = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
const mailReads = () => table.ddb.commandCalls(GetCommand).filter((call) => call.args[0].input.TableName === 'mail');

beforeEach(() => {
  table.reset();
  [calendarItem(INTERIM, 'Studio', ADA), ...linkItems(INTERIM, ADA, 'admin', 'accepted'), ...linkItems(INTERIM, BOB, 'user', 'accepted')].forEach((item) => table.put(item));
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
    expect((await handler(eventOf(ROUTE))).statusCode).toBe(401);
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
});
