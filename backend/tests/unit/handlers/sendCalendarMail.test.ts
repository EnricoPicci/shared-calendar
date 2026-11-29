import { AdminGetUserCommand } from '@aws-sdk/client-cognito-identity-provider';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { handler } from '../../../src/handlers/sendCalendarMail';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, directory, eventOf, INTERIM, linkItems, logCapture, ROOT, USER_POOL } from './personFixtures';

// POST /mail/calendar (docs/EMAIL_ARCHITECTURE.md sections 6.5 and 9.1), behind the gate
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): ada is the calendar's Administrator, bob a
// User of it, carl nothing on it. "Now" is 2026-11-25T23:30Z, already 2026-11-26 in Europe/Rome:
// the counter counts the local day.
const table = tableFake();
const people = directory();
const lambda = mockClient(LambdaClient);
const log = logCapture();
const NOW = '2026-11-25T23:30:00.000Z';
const RANGE = { from: '2026-12-01', to: '2026-12-07' };
const ROUTE = 'POST /mail/calendar';

const as = (sub: string, body: unknown = RANGE, groups: string[] = []) => eventOf(ROUTE, { sub, groups }, { body });
const bodyOf = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
const startedWith = () => JSON.parse(new TextDecoder().decode(lambda.commandCalls(InvokeCommand)[0]!.args[0].input.Payload as Uint8Array)) as Record<string, unknown>;
const counts = () => table.ddb.commandCalls(UpdateCommand);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  table.reset();
  table.ddb.on(UpdateCommand).resolves({});
  [calendarItem(INTERIM, 'Studio', ADA), ...linkItems(INTERIM, ADA, 'admin', 'accepted'), ...linkItems(INTERIM, BOB, 'user', 'accepted')].forEach((item) => table.put(item));
  people.reset();
  for (const [id, name] of [[ADA, 'ada'], [BOB, 'bob'], [ROOT, 'root']] as const) people.add(id, `${name}@example.com`);
  lambda.reset();
  lambda.on(InvokeCommand).resolves({ StatusCode: 202 });
  vi.stubEnv('MAIL_STAGE', 'on');
  vi.stubEnv('MAIL_TABLE', 'mail');
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.stubEnv('MAILER_FUNCTION', 'mailer');
  log.start();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('sendCalendarMail handler', () => {
  it('a User: counted on the local day, the mailer started for their own appointments by identifier, 202 queued', async () => {
    const response = await handler(as(BOB));

    expect(response.statusCode).toBe(202);
    expect(bodyOf(response)).toEqual({ status: 'queued' });
    expect(people.cognito.commandCalls(AdminGetUserCommand)[0]!.args[0].input).toEqual({ UserPoolId: USER_POOL, Username: BOB });
    expect(counts()[0]!.args[0].input.Key).toEqual({ PK: `QUOTA#${BOB}`, SK: '2026-11-26' });
    expect(startedWith()).toEqual({ kind: 'mine', sub: BOB, role: 'user', ...RANGE, requestId: 'req-1' });
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'info', route: ROUTE, userId: BOB, calendarId: INTERIM, role: 'user', kind: 'mine', ...RANGE, outcome: 'queued', status: 202 })]);
    expect(log.text()).not.toContain('example.com');
  });

  it('the Administrator gets the whole calendar: the role on the calendar decides, never the body or the groups', async () => {
    expect((await handler(as(ADA, RANGE, ['user']))).statusCode).toBe(202);
    expect(startedWith()).toEqual({ kind: 'calendar', sub: ADA, role: 'admin', ...RANGE, requestId: 'req-1' });
    expect((await handler(as(BOB, { ...RANGE, kind: 'calendar' }))).statusCode).toBe(400);
  });

  it('a super-user gets the whole calendar, as the Administrator; the log line says who they are', async () => {
    expect((await handler(as(ROOT, RANGE, ['superuser']))).statusCode).toBe(202);
    expect(startedWith()).toMatchObject({ kind: 'calendar', sub: ROOT, role: 'admin' });
    expect(log.lines()[0]).toMatchObject({ userId: ROOT, role: 'superuser', kind: 'calendar' });
  });

  it('401 without an identity; 404 calendar_not_found for a person who is nothing on the calendar, with nothing of the mail touched', async () => {
    expect((await handler(eventOf(ROUTE))).statusCode).toBe(401);
    const response = await handler(as(CARL, RANGE, ['admin', 'user']));
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual({ error: 'calendar_not_found', message: 'No calendar with this identifier' });
    expect([...people.cognito.calls(), ...counts(), ...lambda.calls()]).toHaveLength(0);
  });

  it('503 mail_unavailable unless the stage is on, before the body, the account or the count', async () => {
    for (const stage of ['off', 'domain', '']) {
      vi.stubEnv('MAIL_STAGE', stage);
      const response = await handler(as(BOB, 'not json'));
      expect(response.statusCode).toBe(503);
      expect(bodyOf(response)).toEqual({ error: 'mail_unavailable', message: 'E-mail is not available yet' });
    }
    expect([...people.cognito.calls(), ...counts(), ...lambda.calls()]).toHaveLength(0);
  });

  it('500 when the mail table is missing', async () => {
    vi.stubEnv('MAIL_TABLE', '');
    const response = await handler(as(BOB));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'E-mail is not configured' });
    expect(log.lines()[0]).toMatchObject({ level: 'error', outcome: 'error' });
  });

  it('400 for a body that is not JSON, or not a range of at most 366 days, with no account read', async () => {
    expect(bodyOf(await handler(as(BOB, 'not json'))).error).toBe('invalid_json');
    const tooLong = await handler(as(BOB, { from: '2026-12-01', to: '2027-12-02' }));
    expect(tooLong.statusCode).toBe(400);
    expect(bodyOf(tooLong)).toEqual({ error: 'invalid_request', message: 'Invalid input: to' });
    expect((await handler(as(BOB, { from: '2026-12-01', to: '2027-12-01' }))).statusCode).toBe(202);
    expect((await handler(as(BOB, { from: '2026-12-08', to: '2026-12-01' }))).statusCode).toBe(400);
    expect(people.cognito.calls()).toHaveLength(1);
  });

  it('429 mail_limit_reached when the day has its five, without starting the mailer', async () => {
    table.ddb.on(UpdateCommand).rejects(new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} }));
    const response = await handler(as(BOB));
    expect(response.statusCode).toBe(429);
    expect(bodyOf(response)).toEqual({ error: 'mail_limit_reached', message: 'No more e-mails can be asked for today' });
    expect(lambda.calls()).toHaveLength(0);
    expect(log.lines()[0]).toMatchObject({ level: 'info', outcome: 'limit_reached' });
  });

  it('404 user_not_found for an account that is gone while its token and its link live, before anything is counted', async () => {
    people.reset();
    const response = await handler(as(BOB));
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual({ error: 'user_not_found', message: 'No account with this identifier' });
    expect([...counts(), ...lambda.calls()]).toHaveLength(0);
  });

  it("500 when the mailer's start fails, the mail staying counted", async () => {
    lambda.on(InvokeCommand).resolves({ StatusCode: 500 });
    const response = await handler(as(BOB));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not ask for the e-mail' });
    expect(counts()).toHaveLength(1);
    expect(log.lines()[0]).toMatchObject({ level: 'error', outcome: 'error', status: 500 });
  });
});
