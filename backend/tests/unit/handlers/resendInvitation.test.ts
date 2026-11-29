import { AdminCreateUserCommand, AdminGetUserCommand } from '@aws-sdk/client-cognito-identity-provider';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { handler } from '../../../src/handlers/resendInvitation';
import { tableFake } from '../lib/tableFake';
import { account, ADA, BOB, calendarItem, CARL, directory, DORA, eventOf, linkItems, logCapture, ROOT, USER_POOL } from './personFixtures';

// POST /calendars/{calendarId}/users/{userId}/invitation (docs/MULTI_CALENDAR_ARCHITECTURE.md
// sections 5.3 and 9.3). Calendar X: ada its Administrator, bob an accepted User, carl a pending
// one who has signed in before, eve a pending one who never has, dora a declined one. Calendar Y:
// bob its Administrator, ada invited as its User, and zed invited as nothing a User is. "Now" is
// 2026-11-25T23:30Z, already 2026-11-26 in Europe/Rome.
const table = tableFake();
const people = directory();
const lambda = mockClient(LambdaClient);
const log = logCapture();

const ROUTE = 'POST /calendars/{calendarId}/users/{userId}/invitation';
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const Z = '01M70NR5E0Q7R2C9T5XH3KD8MV';
const EVE = '55555555-5555-4555-8555-555555555555';
const GONE = '77777777-7777-4777-8777-777777777777';
const NOW = '2026-11-25T23:30:00.000Z';

const resend = (sub: string, userId: string, calendarId: string = X, groups: string[] = []) => eventOf(ROUTE, { sub, groups }, { pathParameters: { calendarId, userId } });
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
    calendarItem(Y, 'Y', BOB),
    calendarItem(Z, 'Z', CARL),
    ...linkItems(X, ADA, 'admin', 'accepted'),
    ...linkItems(X, BOB, 'user', 'accepted'),
    ...linkItems(X, CARL, 'user', 'pending'),
    ...linkItems(X, EVE, 'user', 'pending'),
    ...linkItems(X, GONE, 'user', 'pending'),
    ...linkItems(X, DORA, 'user', 'declined'),
    ...linkItems(Y, BOB, 'admin', 'accepted'),
    ...linkItems(Y, ADA, 'user', 'pending'),
    ...linkItems(Z, CARL, 'admin', 'pending'),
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

describe('resendInvitation handler', () => {
  it("a person who has never signed in gets Cognito's invitation again, by their address, counted on the local day; no mailer", async () => {
    const response = await handler(resend(ADA, EVE));

    expect(response.statusCode).toBe(202);
    expect(bodyOf(response)).toEqual({ userId: EVE, email: 'eve@example.com', status: 'pending' });
    expect(cognitoResends()).toEqual([expect.objectContaining({ UserPoolId: USER_POOL, Username: 'eve@example.com', MessageAction: 'RESEND' })]);
    expect(mailerStarts()).toEqual([]);
    expect(counts().map((count) => count.Key)).toEqual([{ PK: `INVITES#${X}`, SK: '2026-11-26' }]);
    expect(table.transactions()).toEqual([]);
  });

  it("a person who has signed in gets the mailer's mail again, by their identifier; nothing at Cognito", async () => {
    const response = await handler(resend(ADA, CARL));

    expect(response.statusCode).toBe(202);
    expect(bodyOf(response)).toEqual({ userId: CARL, email: 'carl@example.com', status: 'pending' });
    expect(mailerStarts()).toEqual([{ kind: 'invitation', sub: CARL, requestId: 'req-1' }]);
    expect(cognitoResends()).toEqual([]);
    expect(counts()).toHaveLength(1);
  });

  it('the answer and the log line do not say which of the two mails went: the same fields, only the person differs', async () => {
    const first = await handler(resend(ADA, EVE));
    const second = await handler(resend(ADA, CARL));
    expect(first.statusCode).toBe(second.statusCode);
    expect(Object.keys(bodyOf(first))).toEqual(Object.keys(bodyOf(second)));
    const [one, two] = log.lines();
    expect(one).toEqual({ timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ADA, calendarId: X, role: 'admin', invitedId: EVE, outcome: 'sent_again', status: 202, durationMs: expect.any(Number) });
    expect({ ...two, timestamp: '', durationMs: 0 }).toEqual({ ...one, timestamp: '', durationMs: 0, invitedId: CARL });
  });

  it('a super-user sends it again as the Administrator, on any calendar', async () => {
    const response = await handler(resend(ROOT, ADA, Y, ['superuser']));
    expect(response.statusCode).toBe(202);
    expect(mailerStarts()).toEqual([{ kind: 'invitation', sub: ADA, requestId: 'req-1' }]);
    expect(log.lines()[0]).toMatchObject({ userId: ROOT, calendarId: Y, role: 'superuser', invitedId: ADA });
  });

  it.each([
    ['an accepted User', BOB],
    ['a User who declined', DORA],
  ])('answers 409 not_pending for %s, with nothing counted or sent', async (_case, userId) => {
    const response = await handler(resend(ADA, userId));
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({ error: 'not_pending', message: 'The invitation is not pending' });
    expect(counts()).toEqual([]);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(mailerStarts()).toEqual([]);
  });

  it('answers 404 user_not_found for a person with no link to the calendar, for the link of an Administrator, pending too, and for an account that is gone', async () => {
    const answers = [await handler(resend(ADA, ROOT)), await handler(resend(ADA, ADA)), await handler(resend(ROOT, CARL, Z, ['superuser'])), await handler(resend(ADA, GONE))];
    for (const response of answers) {
      expect(response.statusCode).toBe(404);
      expect(bodyOf(response)).toEqual({ error: 'user_not_found', message: 'No user of this calendar with this identifier' });
    }
    expect(people.reads()).toEqual([GONE]);
    expect(counts()).toEqual([]);
    expect(mailerStarts()).toEqual([]);
    expect(cognitoResends()).toEqual([]);
  });

  it('answers 429 invitation_limit_reached once the calendar has its invitations of the day, sending nothing', async () => {
    table.ddb.on(UpdateCommand).rejects(new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} }));
    const response = await handler(resend(ADA, EVE));
    expect(response.statusCode).toBe(429);
    expect(bodyOf(response)).toEqual({ error: 'invitation_limit_reached', message: 'No more invitations can be sent today' });
    expect(cognitoResends()).toEqual([]);
    expect(mailerStarts()).toEqual([]);
  });

  it('answers 500 when either mail fails, the invitation staying counted, and when the link cannot be read; the log names the failure only', async () => {
    people.cognito.on(AdminCreateUserCommand).rejects(Object.assign(new Error('eve@example.com cannot be reached'), { name: 'CodeDeliveryFailureException' }));
    const response = await handler(resend(ADA, EVE));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not send the invitation again' });
    expect(log.lines()[0]).toMatchObject({ level: 'error', outcome: 'error', invitedId: EVE, reason: 'CodeDeliveryFailureException' });

    lambda.on(InvokeCommand).callsFake(() => Promise.reject(null));
    expect((await handler(resend(ADA, CARL))).statusCode).toBe(500);
    expect(log.lines()[1]).toMatchObject({ reason: 'Error' });
    expect(counts()).toHaveLength(2);

    table.ddb.on(GetCommand, { Key: { PK: `CAL#${X}#LINK`, SK: EVE } }).rejects(new Error('down'));
    expect((await handler(resend(ADA, EVE))).statusCode).toBe(500);
  });

  it('answers 503 mail_unavailable unless the stage is on, with no link read past the gate', async () => {
    vi.stubEnv('MAIL_STAGE', 'sandbox');
    const response = await handler(resend(ADA, EVE));
    expect(response.statusCode).toBe(503);
    expect(bodyOf(response)).toEqual({ error: 'mail_unavailable', message: 'E-mail is not available yet' });
    expect(people.cognito.calls()).toHaveLength(0);
    expect(counts()).toEqual([]);
  });

  it('answers 403 forbidden to a User of the calendar', async () => {
    const response = await handler(resend(BOB, EVE));
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual({ error: 'forbidden', message: 'Not allowed for this account' });
    expect(log.lines()[0]).toMatchObject({ userId: BOB, calendarId: X, role: 'user', invitedId: EVE, outcome: 'forbidden' });
  });

  it.each([
    ['a pending User, about themself', CARL, X],
    ['a declined User', DORA, X],
    ['a person with no link', ROOT, X],
    ['the Administrator of another calendar', ADA, Y],
    ['a calendar that does not exist', ADA, '01M71NR5E0Q7R2C9T5XH3KD8MV'],
  ])('answers 404 calendar_not_found to %s, the same answer for all', async (_case, sub, calendarId) => {
    const response = await handler(resend(sub, CARL, calendarId));
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual({ error: 'calendar_not_found', message: 'No calendar with this identifier' });
    expect(people.cognito.calls()).toHaveLength(0);
  });

  it('answers 400 for a path that is not a calendar and a person, and 401 without an identity, reading nothing', async () => {
    expect((await handler(resend(ADA, 'carl@example.com'))).statusCode).toBe(400);
    expect((await handler(resend(ADA, CARL, 'not-a-calendar'))).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, { sub: ADA }))).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, undefined, { pathParameters: { calendarId: X, userId: CARL } }))).statusCode).toBe(401);
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('answers 500 to everybody while the calendar or the mail is not configured', async () => {
    vi.stubEnv('MAIL_TABLE', '');
    const response = await handler(resend(ADA, EVE));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(table.ddb.calls()).toHaveLength(0);
  });
});
