import { AdminCreateUserCommand, AdminDeleteUserCommand, AdminGetUserCommand, AdminListGroupsForUserCommand, AdminUserGlobalSignOutCommand } from '@aws-sdk/client-cognito-identity-provider';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { handler } from '../../../src/handlers/inviteUser';
import { tableFake } from '../lib/tableFake';
import { account, ADA, BOB, calendarItem, CARL, directory, DORA, eventOf, linkItems, logCapture, ROOT, USER_POOL } from './personFixtures';

// POST /calendars/{calendarId}/users (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 5.1 and 9.3).
// Calendar X: ada its Administrator, bob an accepted User, carl a pending one, dora a declined
// one. Calendar Y: bob its Administrator. Eve has an account and no link; nobody has the address
// new@example.com, and Cognito gives the account made for it the identifier NEW. "Now" is
// 2026-11-25T23:30Z, already 2026-11-26 in Europe/Rome: the invitations are counted on the local
// day.
const table = tableFake();
const people = directory();
const lambda = mockClient(LambdaClient);
const log = logCapture();

const ROUTE = 'POST /calendars/{calendarId}/users';
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const EVE = '55555555-5555-4555-8555-555555555555';
const NEW = '66666666-6666-4666-8666-666666666666';
const NOW = '2026-11-25T23:30:00.000Z';
const NEW_ADDRESS = 'new@example.com';
const EVE_ADDRESS = 'eve@example.com';

const invite = (sub: string, body: unknown = { email: NEW_ADDRESS }, calendarId: string = X, groups: string[] = []) => eventOf(ROUTE, { sub, groups }, { body, pathParameters: { calendarId } });
const bodyOf = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
const mailerStarts = () => lambda.commandCalls(InvokeCommand).map((call) => JSON.parse(new TextDecoder().decode(call.args[0].input.Payload as Uint8Array)) as Record<string, unknown>);
const counts = () => table.ddb.commandCalls(UpdateCommand).map((call) => call.args[0].input);
const created = () => people.cognito.commandCalls(AdminCreateUserCommand).map((call) => call.args[0].input);
const linkOf = (personId: string, calendarId: string = X) => table.get(`CAL#${calendarId}#LINK`, personId);
// The calls that end an account, in order, each with the identifier it named.
const accountCalls = () =>
  people.cognito
    .calls()
    .filter((call) => [AdminListGroupsForUserCommand, AdminUserGlobalSignOutCommand, AdminDeleteUserCommand].some((command) => call.args[0] instanceof command))
    .map((call) => [call.args[0].constructor.name, (call.args[0].input as { Username?: string }).Username]);
const ENDED = [
  ['AdminListGroupsForUserCommand', NEW],
  ['AdminUserGlobalSignOutCommand', NEW],
  ['AdminDeleteUserCommand', NEW],
];
// An account that is found by the address its person signs in with, as by its identifier.
const known = (id: string, email: string) => {
  people.add(id, email);
  people.cognito.on(AdminGetUserCommand, { Username: email }).resolves(account(id, email));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(NOW));
  table.reset();
  table.ddb.on(UpdateCommand).resolves({});
  [
    calendarItem(X, 'X', ADA),
    calendarItem(Y, 'Y', BOB),
    ...linkItems(X, ADA, 'admin', 'accepted'),
    ...linkItems(X, BOB, 'user', 'accepted'),
    ...linkItems(X, CARL, 'user', 'pending'),
    ...linkItems(X, DORA, 'user', 'declined'),
    ...linkItems(Y, BOB, 'admin', 'accepted'),
  ].forEach((item) => table.put(item));
  people.reset();
  known(ADA, 'ada@example.com');
  known(BOB, 'bob@example.com');
  known(CARL, 'carl@example.com');
  known(DORA, 'dora@example.com');
  known(EVE, EVE_ADDRESS);
  people.cognito.on(AdminCreateUserCommand).resolves({ User: { Username: NEW } });
  people.cognito.on(AdminListGroupsForUserCommand).resolves({ Groups: [] });
  people.cognito.on(AdminUserGlobalSignOutCommand).resolves({});
  people.cognito.on(AdminDeleteUserCommand).resolves({});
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

describe('inviteUser handler', () => {
  it('an address with no account: counted on the local day, the account made by Cognito, which e-mails its invitation, the link written pending, no mailer, 202', async () => {
    const response = await handler(invite(ADA, { email: '  New@Example.COM ' }));

    expect(response.statusCode).toBe(202);
    expect(bodyOf(response)).toEqual({ userId: NEW, email: NEW_ADDRESS, status: 'pending' });
    expect(people.reads()).toEqual([NEW_ADDRESS]);
    expect(counts().map((count) => count.Key)).toEqual([{ PK: `INVITES#${X}`, SK: '2026-11-26' }]);
    expect(created()).toEqual([expect.objectContaining({ UserPoolId: USER_POOL, Username: NEW_ADDRESS })]);
    expect(created()[0]!.MessageAction).toBeUndefined();
    const link = { calendarId: X, personId: NEW, role: 'user', state: 'pending', invitedAt: NOW, invitedBy: { id: ADA, role: 'admin' }, acceptedAt: null, declinedAt: null };
    expect(linkOf(NEW)).toEqual({ PK: `CAL#${X}#LINK`, SK: NEW, ...link });
    expect(table.get(`PERSON#${NEW}#LINK`, X)).toEqual({ PK: `PERSON#${NEW}#LINK`, SK: X, ...link });
    expect(mailerStarts()).toEqual([]);
    // The account made stays: nothing ends it.
    expect(accountCalls()).toEqual([]);
  });

  it('an address with an account: nothing changes in Cognito, the link written pending, the mailer started with the kind invitation and the identifier', async () => {
    const response = await handler(invite(ADA, { email: EVE_ADDRESS }));

    expect(response.statusCode).toBe(202);
    expect(bodyOf(response)).toEqual({ userId: EVE, email: EVE_ADDRESS, status: 'pending' });
    expect(created()).toEqual([]);
    expect(linkOf(EVE)).toMatchObject({ role: 'user', state: 'pending', invitedAt: NOW, invitedBy: { id: ADA, role: 'admin' } });
    expect(mailerStarts()).toEqual([{ kind: 'invitation', sub: EVE, requestId: 'req-1' }]);
    expect(counts()).toHaveLength(1);
  });

  it('answers the same status and body, and writes the same log line, whether the address had an account or not: only the identifier differs', async () => {
    const fresh = await handler(invite(ADA, { email: NEW_ADDRESS }));
    known(NEW, NEW_ADDRESS);
    table.reset();
    table.ddb.on(UpdateCommand).resolves({});
    [calendarItem(X, 'X', ADA), ...linkItems(X, ADA, 'admin', 'accepted')].forEach((item) => table.put(item));
    const existing = await handler(invite(ADA, { email: NEW_ADDRESS }));

    expect(mailerStarts()).toHaveLength(1);
    expect(existing.statusCode).toBe(fresh.statusCode);
    expect(existing.headers).toEqual(fresh.headers);
    expect(existing.body).toBe(fresh.body);
    const [first, second] = log.lines();
    expect(first).toEqual({ timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ADA, calendarId: X, role: 'admin', invitedId: NEW, outcome: 'invited', status: 202, durationMs: expect.any(Number) });
    expect({ ...second, timestamp: '', durationMs: 0 }).toEqual({ ...first, timestamp: '', durationMs: 0 });
  });

  it('a pending or an accepted link of the address to this calendar, the Administrator\'s own too, is 409 already_invited, with nothing counted', async () => {
    for (const address of ['bob@example.com', 'carl@example.com', 'ada@example.com']) {
      const response = await handler(invite(ADA, { email: address }));
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'already_invited', message: 'This calendar already has an invitation for this address' });
    }
    expect(counts()).toEqual([]);
    expect(created()).toEqual([]);
    expect(mailerStarts()).toEqual([]);
    expect(log.lines()[0]).toMatchObject({ userId: ADA, calendarId: X, role: 'admin', invitedId: BOB, outcome: 'already_invited', status: 409 });
  });

  it('a person who declined is invited again: the link pending anew, counted, the mailer started', async () => {
    const response = await handler(invite(ADA, { email: 'dora@example.com' }));
    expect(response.statusCode).toBe(202);
    expect(bodyOf(response)).toEqual({ userId: DORA, email: 'dora@example.com', status: 'pending' });
    expect(linkOf(DORA)).toMatchObject({ state: 'pending', invitedAt: NOW, declinedAt: null });
    expect(counts()).toHaveLength(1);
    expect(created()).toEqual([]);
    expect(mailerStarts()).toHaveLength(1);
  });

  it('a link to another calendar does not count: the Administrator of Y invites ada, an Administrator elsewhere', async () => {
    const response = await handler(invite(BOB, { email: 'ada@example.com' }, Y));
    expect(response.statusCode).toBe(202);
    expect(linkOf(ADA, Y)).toMatchObject({ role: 'user', state: 'pending' });
    expect(linkOf(ADA, X)).toMatchObject({ role: 'admin', state: 'accepted' });
  });

  it('a super-user invites as the Administrator; the link and the log line say who they are', async () => {
    const response = await handler(invite(ROOT, { email: EVE_ADDRESS }, X, ['superuser']));
    expect(response.statusCode).toBe(202);
    expect(linkOf(EVE)).toMatchObject({ invitedBy: { id: ROOT, role: 'superuser' } });
    expect(log.lines()[0]).toMatchObject({ userId: ROOT, role: 'superuser', invitedId: EVE, outcome: 'invited' });
  });

  it('answers 429 invitation_limit_reached once the calendar has its invitations of the day: no account, no link, no mail', async () => {
    table.ddb.on(UpdateCommand).rejects(new ConditionalCheckFailedException({ message: 'The conditional request failed', $metadata: {} }));
    for (const address of [NEW_ADDRESS, EVE_ADDRESS]) {
      const response = await handler(invite(ADA, { email: address }));
      expect(response.statusCode).toBe(429);
      expect(bodyOf(response)).toEqual({ error: 'invitation_limit_reached', message: 'No more invitations can be sent today' });
    }
    expect(created()).toEqual([]);
    expect(mailerStarts()).toEqual([]);
    expect(linkOf(EVE)).toBeUndefined();
    expect(log.lines().map((line) => line.outcome)).toEqual(['limit_reached', 'limit_reached']);
  });

  it('answers 500 and writes no link when Cognito does not make the account; the invitation stays counted and the log names the failure only', async () => {
    people.cognito.on(AdminCreateUserCommand).rejects(Object.assign(new Error(`An account with the email ${NEW_ADDRESS} already exists`), { name: 'UsernameExistsException' }));
    const response = await handler(invite(ADA));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not send the invitation' });
    expect(counts()).toHaveLength(1);
    expect(table.transactions()).toEqual([]);
    expect(log.lines()[0]).toMatchObject({ level: 'error', outcome: 'error', reason: 'UsernameExistsException' });
    expect(log.lines()[0]).not.toHaveProperty('invitedId');
  });

  it('answers 500 when the look-up, the count or the write fails, a failure without a name too', async () => {
    people.cognito.on(AdminGetUserCommand, { Username: NEW_ADDRESS }).callsFake(() => Promise.reject(null));
    expect((await handler(invite(ADA))).statusCode).toBe(500);
    expect(log.lines()[0]).toMatchObject({ outcome: 'error', reason: 'Error' });
    table.ddb.on(UpdateCommand).rejects(new Error('down'));
    expect((await handler(invite(ADA, { email: EVE_ADDRESS }))).statusCode).toBe(500);
    expect(linkOf(EVE)).toBeUndefined();
  });

  it('a link another request wrote a moment ago is 409 already_invited, and no mail goes', async () => {
    linkItems(X, NEW, 'user', 'pending').forEach((item) => table.put(item));
    const response = await handler(invite(ADA));
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response).error).toBe('already_invited');
    expect(mailerStarts()).toEqual([]);
    expect(log.lines()[0]).toMatchObject({ invitedId: NEW, outcome: 'already_invited' });
  });

  it('a calendar deleted while the invitation is written is 404 calendar_not_found, with no link', async () => {
    table.meanwhile(() => table.put(calendarItem(X, 'X', ADA, 'deleting')));
    const response = await handler(invite(ADA, { email: EVE_ADDRESS }));
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual({ error: 'calendar_not_found', message: 'No calendar with this identifier' });
    expect(linkOf(EVE)).toBeUndefined();
    expect(mailerStarts()).toEqual([]);
  });

  it("answers 409 concurrent_update when the person's lock is busy every time", async () => {
    let version = 100;
    table.meanwhile(() => table.put({ PK: `PERSON#${EVE}#LOCK`, SK: 'LOCK', version: version++ }));
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const response = await handler(invite(ADA, { email: EVE_ADDRESS }));
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({ error: 'concurrent_update', message: 'The calendar is busy; try again' });
    expect(linkOf(EVE)).toBeUndefined();
    expect(log.lines()[0]).toMatchObject({ outcome: 'conflict', invitedId: EVE, lockAttempts: 3 });
  });

  // No account left with no calendar: the account this request made is ended again when the link
  // is not written (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.4).
  describe('the account made by a request whose link is then not written', () => {
    it('a calendar deleted while the invitation is written: 404 calendar_not_found, and the account is ended, its groups read, signed out, deleted', async () => {
      table.meanwhile(() => table.put(calendarItem(X, 'X', ADA, 'deleting')));
      const response = await handler(invite(ADA));
      expect(response.statusCode).toBe(404);
      expect(bodyOf(response).error).toBe('calendar_not_found');
      expect(created()).toHaveLength(1);
      expect(linkOf(NEW)).toBeUndefined();
      expect(accountCalls()).toEqual(ENDED);
      expect(log.lines()).toEqual([expect.objectContaining({ level: 'info', outcome: 'not_found', status: 404, invitedId: NEW })]);
    });

    it("the person's lock busy every time: 409 concurrent_update; the account cannot be ended under the same lock, a warning with the identifier, and the answer stays", async () => {
      let version = 100;
      table.meanwhile(() => table.put({ PK: `PERSON#${NEW}#LOCK`, SK: 'LOCK', version: version++ }));
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const response = await handler(invite(ADA));
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response).error).toBe('concurrent_update');
      expect(accountCalls()).toEqual([]);
      expect(log.lines()).toEqual([
        { timestamp: expect.any(String), level: 'warn', requestId: 'req-1', route: ROUTE, userId: ADA, calendarId: X, role: 'admin', invitedId: NEW, outcome: 'account_not_ended', reason: 'ConcurrentUpdateError' },
        expect.objectContaining({ level: 'info', outcome: 'conflict', status: 409, invitedId: NEW }),
      ]);
    });

    it('the write fails: 500, and the account is ended', async () => {
      // The one write that fails is the link's: the next, the person's lock, goes through.
      let failed = false;
      table.meanwhile(() => {
        if (failed) return;
        failed = true;
        throw Object.assign(new Error('down'), { name: 'InternalServerError' });
      });
      const response = await handler(invite(ADA));
      expect(response.statusCode).toBe(500);
      expect(linkOf(NEW)).toBeUndefined();
      expect(accountCalls()).toEqual(ENDED);
      expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', status: 500, reason: 'InternalServerError' })]);
    });

    it("the account cannot be ended: a warning, account_not_ended, with the identifier and the failure's name only, and the answer is the same", async () => {
      table.meanwhile(() => table.put(calendarItem(X, 'X', ADA, 'deleting')));
      people.cognito.on(AdminDeleteUserCommand).rejects(Object.assign(new Error('new@example.com cannot be deleted'), { name: 'TooManyRequestsException' }));
      const response = await handler(invite(ADA));
      expect(response.statusCode).toBe(404);
      expect(log.lines()).toEqual([
        expect.objectContaining({ level: 'warn', invitedId: NEW, outcome: 'account_not_ended', reason: 'TooManyRequestsException' }),
        expect.objectContaining({ level: 'info', outcome: 'not_found', status: 404 }),
      ]);
      expect(log.lines()[0]).not.toHaveProperty('status');
    });

    it('a link another request wrote for the person meanwhile keeps the account: 409 already_invited, nothing ended', async () => {
      linkItems(X, NEW, 'user', 'pending').forEach((item) => table.put(item));
      expect((await handler(invite(ADA))).statusCode).toBe(409);
      expect(accountCalls()).toEqual([]);
    });

    it('an account that existed before the request is never ended, whatever stops the link; nor is one whose making failed', async () => {
      table.meanwhile(() => table.put(calendarItem(X, 'X', ADA, 'deleting')));
      expect((await handler(invite(ADA, { email: EVE_ADDRESS }))).statusCode).toBe(404);
      table.meanwhile(null);
      table.put(calendarItem(X, 'X', ADA));
      people.cognito.on(AdminCreateUserCommand).rejects(new Error('down'));
      expect((await handler(invite(ADA))).statusCode).toBe(500);
      expect(accountCalls()).toEqual([]);
    });
  });

  it("the mailer's start fails after the link is written: the link stands, 202 all the same, a warning in the log", async () => {
    lambda.on(InvokeCommand).rejects(Object.assign(new Error('throttled'), { name: 'TooManyRequestsException' }));
    const response = await handler(invite(ADA, { email: EVE_ADDRESS }));
    expect(response.statusCode).toBe(202);
    expect(bodyOf(response)).toEqual({ userId: EVE, email: EVE_ADDRESS, status: 'pending' });
    expect(linkOf(EVE)).toMatchObject({ state: 'pending' });
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'warn', outcome: 'mail_not_started', status: 202, invitedId: EVE, reason: 'TooManyRequestsException' })]);
  });

  it('answers 503 mail_unavailable unless the stage is on, before the body is read and with nothing looked up or counted', async () => {
    vi.stubEnv('MAIL_STAGE', 'sandbox');
    const response = await handler(invite(ADA, { email: 'not an address' }));
    expect(response.statusCode).toBe(503);
    expect(bodyOf(response)).toEqual({ error: 'mail_unavailable', message: 'E-mail is not available yet' });
    expect(people.cognito.calls()).toHaveLength(0);
    expect(counts()).toEqual([]);
  });

  it.each([
    ['an address that is not one', { email: 'not an address' }, 'invalid_request'],
    ['no address', {}, 'invalid_request'],
    ['a field it does not know', { email: NEW_ADDRESS, givenName: 'Nina' }, 'invalid_request'],
    ['a body that is not JSON', '{', 'invalid_json'],
  ])('answers 400 for %s, looking nothing up', async (_case, body, code) => {
    const response = await handler(invite(ADA, body));
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toBe(code);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(counts()).toEqual([]);
  });

  it('answers 403 forbidden to a User of the calendar, whatever the stage', async () => {
    vi.stubEnv('MAIL_STAGE', 'off');
    const response = await handler(invite(BOB));
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual({ error: 'forbidden', message: 'Not allowed for this account' });
    expect(log.lines()[0]).toMatchObject({ userId: BOB, calendarId: X, role: 'user', outcome: 'forbidden' });
    expect(people.cognito.calls()).toHaveLength(0);
  });

  it.each([
    ['a pending User', CARL, X],
    ['a declined User', DORA, X],
    ['a person with no link', EVE, X],
    ['the Administrator of another calendar', ADA, Y],
    ['a calendar that does not exist', ADA, '01M70NR5E0Q7R2C9T5XH3KD8MV'],
  ])('answers 404 calendar_not_found to %s, the same answer for all', async (_case, sub, calendarId) => {
    const response = await handler(invite(sub, { email: NEW_ADDRESS }, calendarId));
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual({ error: 'calendar_not_found', message: 'No calendar with this identifier' });
    expect(people.cognito.calls()).toHaveLength(0);
  });

  it('answers 400 for a path that is not a calendar identifier and 401 without an identity, reading nothing', async () => {
    expect((await handler(invite(ADA, { email: NEW_ADDRESS }, 'not-a-calendar'))).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, { sub: ADA }, { body: { email: NEW_ADDRESS } }))).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, undefined, { body: { email: NEW_ADDRESS }, pathParameters: { calendarId: X } }))).statusCode).toBe(401);
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('answers 500 to everybody while the calendar or the mail is not configured', async () => {
    vi.stubEnv('MAIL_TABLE', '');
    const response = await handler(invite(ADA));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(table.ddb.calls()).toHaveLength(0);
  });
});
