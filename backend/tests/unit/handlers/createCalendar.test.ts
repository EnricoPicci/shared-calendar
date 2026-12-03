import { AdminCreateUserCommand, AdminDeleteUserCommand, AdminGetUserCommand, AdminListGroupsForUserCommand, AdminUserGlobalSignOutCommand } from '@aws-sdk/client-cognito-identity-provider';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { handler } from '../../../src/handlers/createCalendar';
import { tableFake } from '../lib/tableFake';
import { account, ADA, BOB, calendarItem, directory, eventOf, linkItems, logCapture, ROOT, USER_POOL } from './personFixtures';

// POST /calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 7.1 and 9.1). One calendar exists,
// "Studio Ada" (ada its Administrator, bob its User). Eve has an account and no link; nobody has
// the address new@example.com, and Cognito gives the account made for it the identifier NEW. Root
// is the super-user. "Now" is 2026-11-25T23:30Z, already 2026-11-26 in Europe/Rome: the invitation
// is counted on the local day. Root's account is in the group `superuser`, and no other is in any.
const table = tableFake();
const people = directory();
const lambda = mockClient(LambdaClient);
const log = logCapture();

const ROUTE = 'POST /calendars';
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const EVE = '55555555-5555-4555-8555-555555555555';
const NEW = '66666666-6666-4666-8666-666666666666';
const NOW = '2026-11-25T23:30:00.000Z';
const NEW_ADDRESS = 'new@example.com';
const EVE_ADDRESS = 'eve@example.com';
const NAME = 'Piscina Comunale';
const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;
const SUPERUSER = { sub: ROOT, groups: ['superuser'] };

const create = (body: unknown = { name: NAME, administratorEmail: NEW_ADDRESS }, caller: { sub: string; groups?: string[] } = SUPERUSER) => handler(eventOf(ROUTE, caller, { body }));
const bodyOf = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
const mailerStarts = () => lambda.commandCalls(InvokeCommand).map((call) => JSON.parse(new TextDecoder().decode(call.args[0].input.Payload as Uint8Array)) as Record<string, unknown>);
const counts = () => table.ddb.commandCalls(UpdateCommand).map((call) => call.args[0].input);
const created = () => people.cognito.commandCalls(AdminCreateUserCommand).map((call) => call.args[0].input);
const calendars = () => table.all().filter((item) => item.PK === 'CALENDARS');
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
const seed = () => {
  table.reset();
  table.ddb.on(UpdateCommand).resolves({});
  [calendarItem(X, 'Studio Ada', ADA), { PK: 'CALNAME#studio ada', SK: 'CALNAME', calendarId: X }, ...linkItems(X, ADA, 'admin', 'accepted'), ...linkItems(X, BOB, 'user', 'accepted')].forEach((item) =>
    table.put(item),
  );
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(NOW));
  seed();
  people.reset();
  known(ADA, 'ada@example.com');
  known(BOB, 'bob@example.com');
  known(EVE, EVE_ADDRESS);
  known(ROOT, 'root@example.com');
  people.cognito.on(AdminCreateUserCommand).resolves({ User: { Username: NEW } });
  people.cognito.on(AdminListGroupsForUserCommand).resolves({ Groups: [] });
  people.cognito.on(AdminListGroupsForUserCommand, { Username: ROOT }).resolves({ Groups: [{ GroupName: 'superuser' }] });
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
  // Whatever the outcome, no log line holds an address or a calendar's name.
  for (const word of ['example.com', 'Piscina', 'Studio', 'studio']) expect(log.text()).not.toContain(word);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('createCalendar handler', () => {
  it('an address with no account: the invitation counted for the new calendar on the local day, the account made by Cognito, which e-mails its invitation, then the calendar, its name and the pending link of its Administrator; no mailer; 201', async () => {
    const response = await create({ name: `  ${NAME} `, administratorEmail: '  New@Example.COM ' });

    expect(response.statusCode).toBe(201);
    const body = bodyOf(response);
    const calendarId = body.calendarId as string;
    expect(calendarId).toMatch(ULID);
    expect(body).toEqual({ calendarId, name: NAME, state: 'active', createdAt: NOW, administrator: { email: NEW_ADDRESS, status: 'pending' }, userCount: 0, assistant: { ownKey: false, globalKeyAllowed: false } });

    expect(people.reads()).toEqual([NEW_ADDRESS]);
    expect(counts().map((count) => count.Key)).toEqual([{ PK: `INVITES#${calendarId}`, SK: '2026-11-26' }]);
    expect(created()).toEqual([expect.objectContaining({ UserPoolId: USER_POOL, Username: NEW_ADDRESS })]);
    expect(created()[0]!.MessageAction).toBeUndefined();
    expect(table.get('CALENDARS', calendarId)).toEqual({
      PK: 'CALENDARS',
      SK: calendarId,
      name: NAME,
      nameKey: 'piscina comunale',
      state: 'active',
      administratorId: NEW,
      createdAt: NOW,
      createdBy: { id: ROOT, role: 'superuser' },
      globalKeyAllowed: false,
    });
    expect(table.get('CALNAME#piscina comunale', 'CALNAME')).toMatchObject({ calendarId });
    const link = { calendarId, personId: NEW, role: 'admin', state: 'pending', invitedAt: NOW, invitedBy: { id: ROOT, role: 'superuser' }, acceptedAt: null, declinedAt: null };
    expect(table.get(`CAL#${calendarId}#LINK`, NEW)).toEqual({ PK: `CAL#${calendarId}#LINK`, SK: NEW, ...link });
    expect(table.get(`PERSON#${NEW}#LINK`, calendarId)).toEqual({ PK: `PERSON#${NEW}#LINK`, SK: calendarId, ...link });
    // One transaction: the calendar, its name and the link's two items, with the person's lock.
    expect(table.transactions()).toHaveLength(1);
    expect(mailerStarts()).toEqual([]);
    // The account made stays: nothing asks about its groups, and nothing ends it.
    expect(accountCalls()).toEqual([]);
  });

  it('an address with an account: nothing changes in Cognito, the calendar written, the mailer started with the kind invitation and the identifier', async () => {
    const response = await create({ name: NAME, administratorEmail: EVE_ADDRESS });

    expect(response.statusCode).toBe(201);
    const calendarId = bodyOf(response).calendarId as string;
    expect(bodyOf(response)).toMatchObject({ administrator: { email: EVE_ADDRESS, status: 'pending' } });
    expect(created()).toEqual([]);
    expect(table.get('CALENDARS', calendarId)).toMatchObject({ administratorId: EVE, state: 'active' });
    expect(table.get(`CAL#${calendarId}#LINK`, EVE)).toMatchObject({ role: 'admin', state: 'pending' });
    expect(mailerStarts()).toEqual([{ kind: 'invitation', sub: EVE, requestId: 'req-1' }]);
    expect(counts()).toHaveLength(1);
  });

  it('answers the same status, headers and body, and writes the same log line, whether the address had an account or not: only the identifiers made for the request differ', async () => {
    const fresh = await create();
    known(NEW, NEW_ADDRESS);
    seed();
    const existing = await create();

    expect(mailerStarts()).toHaveLength(1);
    expect(existing.statusCode).toBe(fresh.statusCode);
    expect(existing.headers).toEqual(fresh.headers);
    expect({ ...bodyOf(existing), calendarId: '' }).toEqual({ ...bodyOf(fresh), calendarId: '' });
    const [first, second] = log.lines();
    expect(first).toEqual({
      timestamp: expect.any(String),
      level: 'info',
      requestId: 'req-1',
      route: ROUTE,
      userId: ROOT,
      calendarId: bodyOf(fresh).calendarId,
      invitedId: NEW,
      outcome: 'created',
      status: 201,
      durationMs: expect.any(Number),
    });
    expect({ ...second, timestamp: '', durationMs: 0, calendarId: '' }).toEqual({ ...first, timestamp: '', durationMs: 0, calendarId: '' });
  });

  it('each request makes a calendar of its own identifier', async () => {
    const first = bodyOf(await create()).calendarId;
    const second = bodyOf(await create({ name: 'Altra', administratorEmail: EVE_ADDRESS })).calendarId;
    expect(second).not.toBe(first);
    expect(calendars()).toHaveLength(3);
  });

  it('a name another calendar holds, in any case, is 409 calendar_name_taken, the same for an address with an account and for one without: nothing looked up, counted, made or written', async () => {
    for (const administratorEmail of [NEW_ADDRESS, EVE_ADDRESS]) {
      const response = await create({ name: 'studio ADA', administratorEmail });
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'calendar_name_taken', message: 'Another calendar has this name' });
    }
    expect(people.cognito.calls()).toHaveLength(0);
    expect(counts()).toEqual([]);
    expect(table.transactions()).toEqual([]);
    expect(mailerStarts()).toEqual([]);
    expect(log.lines()[0]).toMatchObject({ userId: ROOT, outcome: 'name_taken', status: 409 });
    expect(log.lines()[0]).not.toHaveProperty('calendarId');
  });

  it('a name taken by another request while this one is written is 409 calendar_name_taken, with no calendar and no link of this request', async () => {
    table.meanwhile(() => table.put({ PK: 'CALNAME#piscina comunale', SK: 'CALNAME', calendarId: '01M70NR5E0Q7R2C9T5XH3KD8MV' }));
    const response = await create({ name: NAME, administratorEmail: EVE_ADDRESS });
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response).error).toBe('calendar_name_taken');
    expect(calendars()).toHaveLength(1);
    expect(table.all().filter((item) => String(item.PK).startsWith(`PERSON#${EVE}#LINK`))).toEqual([]);
    expect(mailerStarts()).toEqual([]);
    // Eve's account existed before the request: it is asked about once, before the count, and not ended.
    expect(accountCalls()).toEqual([['AdminListGroupsForUserCommand', EVE]]);
  });

  it('a person may be invited as the Administrator of a second calendar', async () => {
    const second = await create({ name: 'Secondo', administratorEmail: 'ada@example.com' });
    expect(second.statusCode).toBe(201);
    expect(table.get('CALENDARS', bodyOf(second).calendarId as string)).toMatchObject({ administratorId: ADA });
    expect(mailerStarts()).toEqual([{ kind: 'invitation', sub: ADA, requestId: 'req-1' }]);
  });

  describe("a super-user's address", () => {
    it("is 409 administrator_not_allowed, the caller's own address and another super-user's alike: nothing counted, made or written, nobody mailed", async () => {
      const OTHER_ROOT = '88888888-8888-4888-8888-888888888888';
      known(OTHER_ROOT, 'root2@example.com');
      people.cognito.on(AdminListGroupsForUserCommand, { Username: OTHER_ROOT }).resolves({ Groups: [{ GroupName: 'testers' }, { GroupName: 'superuser' }] });
      const before = JSON.stringify(table.all());

      for (const administratorEmail of ['root@example.com', '  Root2@Example.com ']) {
        const response = await create({ name: NAME, administratorEmail });
        expect(response.statusCode).toBe(409);
        expect(bodyOf(response)).toEqual({ error: 'administrator_not_allowed', message: 'A super-user cannot be the Administrator of a calendar' });
      }

      expect(JSON.stringify(table.all())).toBe(before);
      expect(counts()).toEqual([]);
      expect(created()).toEqual([]);
      expect(table.transactions()).toEqual([]);
      expect(mailerStarts()).toEqual([]);
      expect(accountCalls()).toEqual([
        ['AdminListGroupsForUserCommand', ROOT],
        ['AdminListGroupsForUserCommand', OTHER_ROOT],
      ]);
      expect(log.lines()).toEqual([
        expect.objectContaining({ level: 'info', userId: ROOT, invitedId: ROOT, outcome: 'administrator_not_allowed', status: 409 }),
        expect.objectContaining({ level: 'info', userId: ROOT, invitedId: OTHER_ROOT, outcome: 'administrator_not_allowed', status: 409 }),
      ]);
      expect(log.lines()[0]).not.toHaveProperty('calendarId');
    });

    it('comes after the name: a name that is taken answers calendar_name_taken, and no account is asked about', async () => {
      const response = await create({ name: 'Studio Ada', administratorEmail: 'root@example.com' });
      expect(bodyOf(response).error).toBe('calendar_name_taken');
      expect(people.cognito.calls()).toHaveLength(0);
    });

    it('an address with no account is asked nothing about groups before its account is made', async () => {
      expect((await create()).statusCode).toBe(201);
      expect(accountCalls()).toEqual([]);
    });

    it('when the groups cannot be read the answer is 500 and nothing is counted, made or written', async () => {
      people.cognito.on(AdminListGroupsForUserCommand, { Username: EVE }).rejects(Object.assign(new Error('eve@example.com'), { name: 'TooManyRequestsException' }));
      const response = await create({ name: NAME, administratorEmail: EVE_ADDRESS });
      expect(response.statusCode).toBe(500);
      expect([counts(), created(), table.transactions(), mailerStarts()]).toEqual([[], [], [], []]);
      expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', reason: 'TooManyRequestsException' })]);
    });
  });

  // No account left with no calendar: the account this request made is ended again when the
  // calendar is not written (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.4).
  describe('the account made by a request whose calendar is then not written', () => {
    const accountLeft = () => table.all().filter((item) => String(item.PK).startsWith(`PERSON#${NEW}#`) && item.SK !== 'LOCK');

    it('a name taken by another request meanwhile: 409 calendar_name_taken, and the account is ended, its groups read, signed out, deleted', async () => {
      let taken = false;
      table.meanwhile(() => {
        if (!taken) table.put({ PK: 'CALNAME#piscina comunale', SK: 'CALNAME', calendarId: '01M70NR5E0Q7R2C9T5XH3KD8MV' });
        taken = true;
      });
      const response = await create();
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'calendar_name_taken', message: 'Another calendar has this name' });
      expect(created()).toHaveLength(1);
      expect(accountCalls()).toEqual(ENDED);
      expect(calendars()).toHaveLength(1);
      expect(accountLeft()).toEqual([]);
      expect(log.lines()).toEqual([expect.objectContaining({ level: 'info', outcome: 'name_taken', status: 409, invitedId: NEW })]);
    });

    it("the person's lock busy every time: 409 concurrent_update; the account cannot be ended under the same lock, a warning with the identifier, and the answer stays", async () => {
      let version = 100;
      table.meanwhile(() => table.put({ PK: `PERSON#${NEW}#LOCK`, SK: 'LOCK', version: version++ }));
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const response = await create();
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response).error).toBe('concurrent_update');
      expect(accountCalls()).toEqual([]);
      expect(log.lines()).toEqual([
        { timestamp: expect.any(String), level: 'warn', requestId: 'req-1', route: ROUTE, userId: ROOT, invitedId: NEW, outcome: 'account_not_ended', reason: 'ConcurrentUpdateError' },
        expect.objectContaining({ level: 'info', outcome: 'conflict', status: 409, invitedId: NEW }),
      ]);
    });

    it('the write fails: 500, and the account is ended', async () => {
      // The one write that fails is the calendar's: the next, the person's lock, goes through.
      let failed = false;
      table.meanwhile(() => {
        if (failed) return;
        failed = true;
        throw Object.assign(new Error('down'), { name: 'InternalServerError' });
      });
      const response = await create();
      expect(response.statusCode).toBe(500);
      expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not create the calendar' });
      expect(calendars()).toHaveLength(1);
      expect(accountCalls()).toEqual(ENDED);
      expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', status: 500, reason: 'InternalServerError' })]);
    });

    it('the account cannot be ended: a warning, account_not_ended, with the identifier and the failure\'s name only, and the answer is the same', async () => {
      table.meanwhile(() => table.put({ PK: 'CALNAME#piscina comunale', SK: 'CALNAME', calendarId: '01M70NR5E0Q7R2C9T5XH3KD8MV' }));
      people.cognito.on(AdminDeleteUserCommand).rejects(Object.assign(new Error('new@example.com cannot be deleted'), { name: 'TooManyRequestsException' }));
      const response = await create();
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response).error).toBe('calendar_name_taken');
      expect(log.lines()).toEqual([
        { timestamp: expect.any(String), level: 'warn', requestId: 'req-1', route: ROUTE, userId: ROOT, invitedId: NEW, outcome: 'account_not_ended', reason: 'TooManyRequestsException' },
        expect.objectContaining({ level: 'info', outcome: 'name_taken', status: 409 }),
      ]);
    });

    it('a link the person got meanwhile from another request keeps the account: nothing is ended', async () => {
      table.meanwhile(() => {
        table.put({ PK: 'CALNAME#piscina comunale', SK: 'CALNAME', calendarId: '01M70NR5E0Q7R2C9T5XH3KD8MV' });
        linkItems(X, NEW, 'user', 'pending').forEach((item) => table.put(item));
      });
      const response = await create();
      expect(response.statusCode).toBe(409);
      expect(accountCalls()).toEqual([]);
      expect(table.get(`PERSON#${NEW}#LINK`, X)).toBeDefined();
    });

    it('an account that existed before the request is never ended, whatever stops the calendar', async () => {
      table.meanwhile(() => table.put({ PK: 'CALNAME#piscina comunale', SK: 'CALNAME', calendarId: '01M70NR5E0Q7R2C9T5XH3KD8MV' }));
      expect((await create({ name: NAME, administratorEmail: EVE_ADDRESS })).statusCode).toBe(409);
      expect(accountCalls()).toEqual([['AdminListGroupsForUserCommand', EVE]]);
    });

    it('a failure before the account is made, or in making it, ends nothing; nor does a mailer that cannot be started', async () => {
      people.cognito.on(AdminCreateUserCommand).rejects(new Error('down'));
      expect((await create()).statusCode).toBe(500);
      lambda.on(InvokeCommand).rejects(new Error('throttled'));
      expect((await create({ name: NAME, administratorEmail: EVE_ADDRESS })).statusCode).toBe(201);
      expect(accountCalls()).toEqual([['AdminListGroupsForUserCommand', EVE]]);
    });
  });

  it.each([
    ['the Administrator of a calendar', { sub: ADA }],
    ['a User of a calendar', { sub: BOB }],
    ['a person with no link', { sub: EVE }],
    ['a group of the old kind', { sub: ADA, groups: ['admin'] }],
  ])('answers 403 forbidden to %s, before the stage and the body, with nothing read', async (_case, caller) => {
    vi.stubEnv('MAIL_STAGE', 'off');
    const response = await create({ nonsense: true }, caller);
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual({ error: 'forbidden', message: 'Not allowed for this account' });
    expect(table.ddb.calls()).toHaveLength(0);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(log.lines()).toEqual([expect.objectContaining({ userId: caller.sub, outcome: 'forbidden', status: 403 })]);
  });

  it('answers 503 mail_unavailable unless the stage is on, before the body is read and with nothing looked up or written', async () => {
    vi.stubEnv('MAIL_STAGE', 'domain');
    const response = await create({ name: '', administratorEmail: 'not an address' });
    expect(response.statusCode).toBe(503);
    expect(bodyOf(response)).toEqual({ error: 'mail_unavailable', message: 'E-mail is not available yet' });
    expect(table.ddb.calls()).toHaveLength(0);
    expect(people.cognito.calls()).toHaveLength(0);
  });

  it.each([
    ['no name', { administratorEmail: NEW_ADDRESS }],
    ['an empty name', { name: '   ', administratorEmail: NEW_ADDRESS }],
    ['a name of 61 characters', { name: 'x'.repeat(61), administratorEmail: NEW_ADDRESS }],
    ['no address', { name: NAME }],
    ['something that is not an address', { name: NAME, administratorEmail: 'new.example.com' }],
    ['an unknown field', { name: NAME, administratorEmail: NEW_ADDRESS, calendarId: X }],
  ])('answers 400 invalid_request for %s, with nothing read', async (_case, body) => {
    const response = await create(body);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toBe('invalid_request');
    expect(table.ddb.calls()).toHaveLength(0);
    expect(people.cognito.calls()).toHaveLength(0);
  });

  it('answers 400 for a request with no body, and for a body that is not JSON, with nothing read', async () => {
    const none = await handler(eventOf(ROUTE, SUPERUSER));
    expect(none.statusCode).toBe(400);
    const broken = await create('{');
    expect(broken.statusCode).toBe(400);
    expect(bodyOf(broken).error).toBe('invalid_json');
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('when Cognito cannot make the account the answer is 500 and no calendar is written; the log names the failure only', async () => {
    people.cognito.on(AdminCreateUserCommand).rejects(Object.assign(new Error('new@example.com cannot be reached'), { name: 'CodeDeliveryFailureException' }));
    const response = await create();
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not create the calendar' });
    expect(calendars()).toHaveLength(1);
    expect(table.transactions()).toEqual([]);
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', reason: 'CodeDeliveryFailureException' })]);
  });

  it("answers 409 concurrent_update when the person's lock is busy every time, with no calendar written", async () => {
    let version = 100;
    table.meanwhile(() => table.put({ PK: `PERSON#${EVE}#LOCK`, SK: 'LOCK', version: version++ }));
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const response = await create({ name: NAME, administratorEmail: EVE_ADDRESS });
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({ error: 'concurrent_update', message: 'Another change is in progress; try again' });
    expect(calendars()).toHaveLength(1);
    expect(log.lines()[0]).toMatchObject({ outcome: 'conflict', invitedId: EVE, lockAttempts: 3 });
  });

  it("the mailer's start fails after the calendar is written: the calendar stands, 201 all the same, a warning in the log", async () => {
    lambda.on(InvokeCommand).rejects(Object.assign(new Error('throttled'), { name: 'TooManyRequestsException' }));
    const response = await create({ name: NAME, administratorEmail: EVE_ADDRESS });
    expect(response.statusCode).toBe(201);
    const calendarId = bodyOf(response).calendarId as string;
    expect(table.get('CALENDARS', calendarId)).toMatchObject({ state: 'active' });
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'warn', outcome: 'mail_not_started', status: 201, calendarId, invitedId: EVE, reason: 'TooManyRequestsException' })]);
  });

  it('answers 401 without an identity, and 500 to everybody while the calendar or the mail is not configured, reading nothing', async () => {
    expect((await handler(eventOf(ROUTE, undefined, { body: { name: NAME, administratorEmail: NEW_ADDRESS } }))).statusCode).toBe(401);
    vi.stubEnv('MAIL_TABLE', '');
    const response = await create();
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(table.ddb.calls()).toHaveLength(0);
  });
});
