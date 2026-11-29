import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { GetCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { handler } from '../../../src/handlers/deleteCalendar';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, DORA, eventOf, linkItems, logCapture, ROOT } from './personFixtures';

// DELETE /calendars/{calendarId} (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 7.2 and 9.1).
// Calendar X, "Studio Ada": ada its Administrator, bob an accepted User, carl a pending one.
// Calendar Y, "Piscina": bob its Administrator. Root is the super-user.
const table = tableFake();
const lambda = mockClient(LambdaClient);
const log = logCapture();

const ROUTE = 'DELETE /calendars/{calendarId}';
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const NONE = '01M71NR5E0Q7R2C9T5XH3KD8MV';
const NO_CALENDAR = { error: 'calendar_not_found', message: 'No calendar with this identifier' };

const remove = (sub: string, body: unknown = { name: 'Studio Ada' }, calendarId: string = X, groups: string[] = sub === ROOT ? ['superuser'] : []) =>
  handler(eventOf(ROUTE, { sub, groups }, { body, pathParameters: { calendarId } }));
const bodyOf = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
const mailerStarts = () => lambda.commandCalls(InvokeCommand).map((call) => JSON.parse(new TextDecoder().decode(call.args[0].input.Payload as Uint8Array)) as Record<string, unknown>);
const stateOf = (calendarId: string) => table.get('CALENDARS', calendarId)?.state;

beforeEach(() => {
  table.reset();
  [
    calendarItem(X, 'Studio Ada', ADA),
    calendarItem(Y, 'Piscina', BOB),
    ...linkItems(X, ADA, 'admin', 'accepted'),
    ...linkItems(X, BOB, 'user', 'accepted'),
    ...linkItems(X, CARL, 'user', 'pending'),
    ...linkItems(Y, BOB, 'admin', 'accepted'),
  ].forEach((item) => table.put(item));
  lambda.reset();
  lambda.on(InvokeCommand).resolves({ StatusCode: 202 });
  vi.stubEnv('MAIL_STAGE', 'on');
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.stubEnv('MAILER_FUNCTION', 'mailer');
  log.start();
});

afterEach(() => {
  // Whatever the outcome, no log line holds a calendar's name.
  for (const word of ['Studio', 'studio', 'Piscina', 'piscina']) expect(log.text()).not.toContain(word);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('deleteCalendar handler', () => {
  it('a super-user who types the name: the calendar marked deleting in one conditional write, the mailer started with the kind closing, 202; nothing else of the calendar touched', async () => {
    const others = () => JSON.stringify(table.all().filter((item) => !(item.PK === 'CALENDARS' && item.SK === X)));
    const before = others();
    const response = await remove(ROOT);

    expect(response.statusCode).toBe(202);
    expect(bodyOf(response)).toEqual({ state: 'deleting' });
    expect(table.get('CALENDARS', X)).toEqual({ ...calendarItem(X, 'Studio Ada', ADA), state: 'deleting' });
    expect(others()).toBe(before);
    expect(table.transactions()).toHaveLength(1);
    expect(mailerStarts()).toEqual([{ kind: 'closing', calendarId: X, requestId: 'req-1' }]);
    expect(log.lines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'info',
        requestId: 'req-1',
        route: ROUTE,
        userId: ROOT,
        calendarId: X,
        role: 'superuser',
        alreadyDeleting: false,
        outcome: 'deleting',
        status: 202,
        durationMs: expect.any(Number),
      },
    ]);
  });

  it('the name is compared without case, and trimmed', async () => {
    expect((await remove(ROOT, { name: '  STUDIO ada ' })).statusCode).toBe(202);
    expect(stateOf(X)).toBe('deleting');
  });

  it('asked again on a calendar already being deleted: the same 202, nothing written, the mailer started again', async () => {
    await remove(ROOT);
    const again = await remove(ROOT);
    expect(again.statusCode).toBe(202);
    expect(bodyOf(again)).toEqual({ state: 'deleting' });
    expect(table.transactions()).toHaveLength(1);
    expect(mailerStarts()).toHaveLength(2);
    expect(log.lines()[1]).toMatchObject({ outcome: 'deleting', alreadyDeleting: true });
  });

  it('a calendar being deleted answers 404 calendar_not_found to everybody but a super-user, its Administrator too', async () => {
    table.put(calendarItem(X, 'Studio Ada', ADA, 'deleting'));
    for (const sub of [ADA, BOB, CARL]) {
      const response = await remove(sub);
      expect(response.statusCode).toBe(404);
      expect(bodyOf(response)).toEqual(NO_CALENDAR);
    }
    expect(mailerStarts()).toEqual([]);
  });

  it('a name that is not the calendar’s is 409 name_mismatch, another calendar’s name too: nothing marked, no mailer', async () => {
    for (const name of ['Studio', 'Piscina', 'Studio Ada!']) {
      const response = await remove(ROOT, { name });
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'name_mismatch', message: 'The name is not the name of this calendar' });
    }
    expect(stateOf(X)).toBe('active');
    expect(table.transactions()).toEqual([]);
    expect(mailerStarts()).toEqual([]);
    expect(log.lines()[0]).toMatchObject({ userId: ROOT, calendarId: X, role: 'superuser', outcome: 'name_mismatch', status: 409 });
  });

  it.each([
    ['the Administrator of the calendar', ADA, 'admin'],
    ['a User of the calendar', BOB, 'user'],
  ])('answers 403 forbidden to %s, before the stage and the body', async (_case, sub, role) => {
    vi.stubEnv('MAIL_STAGE', 'off');
    const response = await remove(sub, { nonsense: true });
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual({ error: 'forbidden', message: 'Not allowed for this account' });
    expect(stateOf(X)).toBe('active');
    expect(mailerStarts()).toEqual([]);
    expect(log.lines()).toEqual([expect.objectContaining({ userId: sub, calendarId: X, role, outcome: 'forbidden', status: 403 })]);
  });

  it.each([
    ['a pending User', CARL, X],
    ['a person with no link', DORA, X],
    ['the Administrator of another calendar', ADA, Y],
    ['a calendar that does not exist', ADA, NONE],
    ['a super-user on a calendar that does not exist', ROOT, NONE],
  ])('answers 404 calendar_not_found to %s, the same answer for all, before the stage and the body', async (_case, sub, calendarId) => {
    vi.stubEnv('MAIL_STAGE', 'off');
    const response = await remove(sub, { nonsense: true }, calendarId);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(table.transactions()).toEqual([]);
    expect(mailerStarts()).toEqual([]);
  });

  it('answers 503 mail_unavailable unless the stage is on, before the body is read: no closing mail, no deletion', async () => {
    vi.stubEnv('MAIL_STAGE', 'domain');
    const response = await remove(ROOT, { name: 'not the name' });
    expect(response.statusCode).toBe(503);
    expect(bodyOf(response)).toEqual({ error: 'mail_unavailable', message: 'E-mail is not available yet' });
    expect(stateOf(X)).toBe('active');
    expect(mailerStarts()).toEqual([]);
  });

  it.each([
    ['no name', {}],
    ['an empty name', { name: ' ' }],
    ['an unknown field', { name: 'Studio Ada', force: true }],
  ])('answers 400 invalid_request for %s, with nothing marked', async (_case, body) => {
    const response = await remove(ROOT, body);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toBe('invalid_request');
    expect(stateOf(X)).toBe('active');
    expect(mailerStarts()).toEqual([]);
  });

  it('answers 400 for a request with no body, and for a body that is not JSON, with nothing marked', async () => {
    const none = await handler(eventOf(ROUTE, { sub: ROOT, groups: ['superuser'] }, { pathParameters: { calendarId: X } }));
    expect(none.statusCode).toBe(400);
    const broken = await remove(ROOT, '{');
    expect(broken.statusCode).toBe(400);
    expect(bodyOf(broken).error).toBe('invalid_json');
    expect(stateOf(X)).toBe('active');
    expect(mailerStarts()).toEqual([]);
  });

  it("the mailer's start fails: the calendar stays deleting, 202 all the same, a warning in the log; asking again starts it", async () => {
    lambda.on(InvokeCommand).rejects(Object.assign(new Error('Studio Ada: throttled'), { name: 'TooManyRequestsException' }));
    const response = await remove(ROOT);
    expect(response.statusCode).toBe(202);
    expect(bodyOf(response)).toEqual({ state: 'deleting' });
    expect(stateOf(X)).toBe('deleting');
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'warn', outcome: 'mail_not_started', status: 202, calendarId: X, reason: 'TooManyRequestsException' })]);

    lambda.on(InvokeCommand).resolves({ StatusCode: 202 });
    expect((await remove(ROOT)).statusCode).toBe(202);
    expect(mailerStarts()).toHaveLength(2);
  });

  it('a calendar erased between the gate and the mark is 404 calendar_not_found, with no mailer', async () => {
    table.put(calendarItem(X, 'Studio Ada', ADA, 'deleting'));
    // The gate reads the calendar once; the eraser finishes before the handler reads it again.
    let reads = 0;
    table.ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: X } }).callsFake(() => {
      reads += 1;
      return reads === 1 ? { Item: calendarItem(X, 'Studio Ada', ADA, 'deleting') } : {};
    });
    const response = await remove(ROOT);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(mailerStarts()).toEqual([]);
  });

  it('answers 500 when the mark cannot be written, with the failure’s name alone in the log and no mailer', async () => {
    table.ddb.on(TransactWriteCommand).rejects(Object.assign(new Error('Studio Ada could not be written'), { name: 'InternalServerError' }));
    const response = await remove(ROOT);
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not delete the calendar' });
    expect(mailerStarts()).toEqual([]);
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', reason: 'InternalServerError' })]);
  });

  it('answers 400 for a path that is not a calendar, 401 without an identity and 500 while the calendar is not configured, reading nothing', async () => {
    expect((await remove(ROOT, { name: 'Studio Ada' }, 'studio')).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, undefined, { body: { name: 'Studio Ada' }, pathParameters: { calendarId: X } }))).statusCode).toBe(401);
    vi.resetModules();
    vi.stubEnv('CALENDAR_TABLE', '');
    const fresh = (await import('../../../src/handlers/deleteCalendar')).handler;
    const response = await fresh(eventOf(ROUTE, { sub: ROOT, groups: ['superuser'] }, { body: { name: 'Studio Ada' }, pathParameters: { calendarId: X } }));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(table.ddb.calls()).toHaveLength(0);
  });
});
