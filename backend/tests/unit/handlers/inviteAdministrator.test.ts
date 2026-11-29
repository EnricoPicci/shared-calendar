import { AdminCreateUserCommand, AdminGetUserCommand } from '@aws-sdk/client-cognito-identity-provider';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { handler } from '../../../src/handlers/inviteAdministrator';
import { tableFake } from '../lib/tableFake';
import { account, ADA, BOB, calendarItem, CARL, directory, DORA, eventOf, linkItems, logCapture, ROOT, USER_POOL } from './personFixtures';

// POST /calendars/{calendarId}/administrator/invitation (docs/MULTI_CALENDAR_ARCHITECTURE.md
// sections 5.3 and 9.1). Calendar X: ada its Administrator, accepted; bob its User. Calendar Y:
// carl invited as its Administrator, pending, who has signed in before; bob its User. Calendar Z:
// eve invited as its Administrator, pending, who never has signed in. Calendar W: dora invited as
// its Administrator, who declined. Calendar V: its Administrator's account is gone. Root is the
// super-user. "Now" is 2026-11-25T23:30Z, already 2026-11-26 in Europe/Rome.
const table = tableFake();
const people = directory();
const lambda = mockClient(LambdaClient);
const log = logCapture();

const ROUTE = 'POST /calendars/{calendarId}/administrator/invitation';
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const Z = '01M70NR5E0Q7R2C9T5XH3KD8MV';
const W = '01M72NR5E0Q7R2C9T5XH3KD8MV';
const V = '01M73NR5E0Q7R2C9T5XH3KD8MV';
const NONE = '01M71NR5E0Q7R2C9T5XH3KD8MV';
const EVE = '55555555-5555-4555-8555-555555555555';
const GONE = '77777777-7777-4777-8777-777777777777';
const NOW = '2026-11-25T23:30:00.000Z';
const NO_CALENDAR = { error: 'calendar_not_found', message: 'No calendar with this identifier' };

const resend = (sub: string, calendarId: string = Y, groups: string[] = sub === ROOT ? ['superuser'] : []) => handler(eventOf(ROUTE, { sub, groups }, { pathParameters: { calendarId } }));
const bodyOf = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
const mailerStarts = () => lambda.commandCalls(InvokeCommand).map((call) => JSON.parse(new TextDecoder().decode(call.args[0].input.Payload as Uint8Array)) as Record<string, unknown>);
const counts = () => table.ddb.commandCalls(UpdateCommand).map((call) => call.args[0].input);
const cognitoResends = () => people.cognito.commandCalls(AdminCreateUserCommand).map((call) => call.args[0].input);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(NOW));
  table.reset();
  table.ddb.on(UpdateCommand).resolves({});
  [
    calendarItem(X, 'X', ADA),
    calendarItem(Y, 'Y', CARL),
    calendarItem(Z, 'Z', EVE),
    calendarItem(W, 'W', DORA),
    calendarItem(V, 'V', GONE),
    ...linkItems(X, ADA, 'admin', 'accepted'),
    ...linkItems(X, BOB, 'user', 'accepted'),
    ...linkItems(Y, CARL, 'admin', 'pending'),
    ...linkItems(Y, BOB, 'user', 'accepted'),
    ...linkItems(Z, EVE, 'admin', 'pending'),
    ...linkItems(W, DORA, 'admin', 'declined'),
    ...linkItems(V, GONE, 'admin', 'pending'),
  ].forEach((item) => table.put(item));
  people.reset();
  people.add(ADA, 'ada@example.com');
  people.add(BOB, 'bob@example.com');
  people.add(CARL, 'carl@example.com');
  people.add(DORA, 'dora@example.com');
  people.cognito.on(AdminGetUserCommand, { Username: EVE }).resolves({ ...account(EVE, 'eve@example.com'), UserStatus: 'FORCE_CHANGE_PASSWORD' });
  people.cognito.on(AdminCreateUserCommand).resolves({ User: { Username: EVE } });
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
  // Whatever the outcome, no log line holds an address.
  expect(log.text()).not.toContain('example.com');
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('inviteAdministrator handler', () => {
  it("an Administrator who has never signed in gets Cognito's invitation again, by their address, counted in the calendar's invitations of the local day; no mailer", async () => {
    const response = await resend(ROOT, Z);

    expect(response.statusCode).toBe(202);
    expect(bodyOf(response)).toEqual({ userId: EVE, email: 'eve@example.com', status: 'pending' });
    expect(cognitoResends()).toEqual([expect.objectContaining({ UserPoolId: USER_POOL, Username: 'eve@example.com', MessageAction: 'RESEND' })]);
    expect(mailerStarts()).toEqual([]);
    expect(counts().map((count) => count.Key)).toEqual([{ PK: `INVITES#${Z}`, SK: '2026-11-26' }]);
    expect(table.transactions()).toEqual([]);
  });

  it("an Administrator who has signed in gets the mailer's mail again, by their identifier; nothing at Cognito", async () => {
    const response = await resend(ROOT, Y);

    expect(response.statusCode).toBe(202);
    expect(bodyOf(response)).toEqual({ userId: CARL, email: 'carl@example.com', status: 'pending' });
    expect(mailerStarts()).toEqual([{ kind: 'invitation', sub: CARL, requestId: 'req-1' }]);
    expect(cognitoResends()).toEqual([]);
    expect(counts()).toHaveLength(1);
  });

  it('the answer and the log line do not say which of the two mails went: the same fields, only the calendar and the person differ', async () => {
    const first = await resend(ROOT, Z);
    const second = await resend(ROOT, Y);
    expect(first.statusCode).toBe(second.statusCode);
    expect(Object.keys(bodyOf(first))).toEqual(Object.keys(bodyOf(second)));
    const [one, two] = log.lines();
    expect(one).toEqual({ timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ROOT, calendarId: Z, role: 'superuser', invitedId: EVE, outcome: 'sent_again', status: 202, durationMs: expect.any(Number) });
    expect({ ...two, timestamp: '', durationMs: 0 }).toEqual({ ...one, timestamp: '', durationMs: 0, calendarId: Y, invitedId: CARL });
  });

  it.each([
    ['accepted', X],
    ['declined', W],
  ])('answers 409 not_pending while the Administrator’s invitation is %s, with nothing counted or sent', async (_case, calendarId) => {
    const response = await resend(ROOT, calendarId);
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({ error: 'not_pending', message: 'The invitation is not pending' });
    expect(counts()).toEqual([]);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(mailerStarts()).toEqual([]);
  });

  it('answers 404 user_not_found when the Administrator’s account is gone, with nothing counted or sent', async () => {
    const response = await resend(ROOT, V);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual({ error: 'user_not_found', message: 'No account with this identifier' });
    expect(counts()).toEqual([]);
    expect(mailerStarts()).toEqual([]);
    expect(cognitoResends()).toEqual([]);
  });

  it('answers 429 invitation_limit_reached once the calendar has its invitations of the day, sending nothing', async () => {
    table.ddb.on(UpdateCommand).rejects(new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} }));
    const response = await resend(ROOT, Z);
    expect(response.statusCode).toBe(429);
    expect(bodyOf(response)).toEqual({ error: 'invitation_limit_reached', message: 'No more invitations can be sent today' });
    expect(cognitoResends()).toEqual([]);
    expect(mailerStarts()).toEqual([]);
  });

  it('the checks in their order: 409 not_pending before the account and the count; 404 for an account that is gone before the count', async () => {
    table.ddb.on(UpdateCommand).rejects(new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} }));
    expect((await resend(ROOT, X)).statusCode).toBe(409);
    expect((await resend(ROOT, V)).statusCode).toBe(404);
    expect((await resend(ROOT, Y)).statusCode).toBe(429);
    expect(counts()).toHaveLength(1);
  });

  it('answers 500 when either mail fails, the invitation staying counted, and when the link cannot be read; the log names the failure only', async () => {
    people.cognito.on(AdminCreateUserCommand).rejects(Object.assign(new Error('eve@example.com cannot be reached'), { name: 'CodeDeliveryFailureException' }));
    const response = await resend(ROOT, Z);
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not send the invitation again' });
    expect(log.lines()[0]).toMatchObject({ level: 'error', outcome: 'error', invitedId: EVE, reason: 'CodeDeliveryFailureException' });

    lambda.on(InvokeCommand).callsFake(() => Promise.reject(null));
    expect((await resend(ROOT, Y)).statusCode).toBe(500);
    expect(log.lines()[1]).toMatchObject({ reason: 'Error' });
    expect(counts()).toHaveLength(2);

    table.ddb.on(GetCommand, { Key: { PK: `CAL#${Z}#LINK`, SK: EVE } }).rejects(new Error('down'));
    expect((await resend(ROOT, Z)).statusCode).toBe(500);
  });

  it('answers 503 mail_unavailable unless the stage is on, with no link read past the gate', async () => {
    vi.stubEnv('MAIL_STAGE', 'sandbox');
    const response = await resend(ROOT, Z);
    expect(response.statusCode).toBe(503);
    expect(bodyOf(response)).toEqual({ error: 'mail_unavailable', message: 'E-mail is not available yet' });
    expect(people.cognito.calls()).toHaveLength(0);
    expect(counts()).toEqual([]);
    // A super-user's gate reads the calendar alone.
    expect(table.ddb.commandCalls(GetCommand)).toHaveLength(1);
  });

  it.each([
    ['the Administrator of the calendar', ADA, X, 'admin'],
    ['a User of the calendar', BOB, Y, 'user'],
  ])('answers 403 forbidden to %s, before the stage, with nothing read past the gate', async (_case, sub, calendarId, role) => {
    vi.stubEnv('MAIL_STAGE', 'off');
    const response = await resend(sub, calendarId);
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual({ error: 'forbidden', message: 'Not allowed for this account' });
    expect(people.cognito.calls()).toHaveLength(0);
    expect(counts()).toEqual([]);
    expect(log.lines()[0]).toMatchObject({ userId: sub, calendarId, role, outcome: 'forbidden' });
  });

  it.each([
    ['the invited Administrator, about themself', CARL, Y],
    ['an Administrator who declined', DORA, W],
    ['a person with no link', DORA, X],
    ['the Administrator of another calendar', ADA, Y],
    ['a calendar that does not exist', ADA, NONE],
    ['a super-user on a calendar that does not exist', ROOT, NONE],
  ])('answers 404 calendar_not_found to %s, the same answer for all', async (_case, sub, calendarId) => {
    const response = await resend(sub, calendarId);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(counts()).toEqual([]);
  });

  it('a calendar being deleted answers 404 calendar_not_found to a super-user too: no invitation goes for it', async () => {
    table.put(calendarItem(Y, 'Y', CARL, 'deleting'));
    for (const sub of [ROOT, BOB, CARL]) {
      const response = await resend(sub, Y);
      expect(response.statusCode).toBe(404);
      expect(bodyOf(response)).toEqual(NO_CALENDAR);
    }
    expect(people.cognito.calls()).toHaveLength(0);
    expect(counts()).toEqual([]);
    expect(mailerStarts()).toEqual([]);
  });

  it('a body naming another person changes nothing: the person is the calendar’s Administrator', async () => {
    const response = await handler(eventOf(ROUTE, { sub: ROOT, groups: ['superuser'] }, { body: { userId: BOB, email: 'bob@example.com' }, pathParameters: { calendarId: Y, userId: BOB } }));
    expect(response.statusCode).toBe(202);
    expect(bodyOf(response)).toMatchObject({ userId: CARL });
    expect(mailerStarts()).toEqual([{ kind: 'invitation', sub: CARL, requestId: 'req-1' }]);
  });

  it('answers 400 for a path that is not a calendar, and 401 without an identity, reading nothing', async () => {
    expect((await resend(ROOT, 'not-a-calendar')).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, { sub: ROOT, groups: ['superuser'] }))).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, undefined, { pathParameters: { calendarId: Y } }))).statusCode).toBe(401);
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('answers 500 to everybody while the calendar or the mail is not configured', async () => {
    vi.stubEnv('MAIL_TABLE', '');
    const response = await resend(ROOT, Z);
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(table.ddb.calls()).toHaveLength(0);
  });
});
