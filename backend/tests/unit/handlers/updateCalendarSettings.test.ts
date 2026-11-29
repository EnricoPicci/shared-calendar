import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { accessReads, CALENDAR_ID, CALENDAR_KEY, calendarItem, callsPastTheGate, claimsOf, failAccess, linkItem, NO_CALENDAR, stubAccess } from './accessFixtures';

// calendarDb reads its configuration once per container: each test loads a fresh handler.
type Handler = typeof import('../../../src/handlers/updateCalendarSettings').handler;
let handler: Handler;

const ddb = mockClient(DynamoDBDocumentClient);
const ROUTE = 'PUT /calendars/{calendarId}/settings';
const NOW = '2026-11-12T09:30:00.000Z';
const VALUES = { cancellationNoticeHours: 48, minBookingNoticeHours: 2, bookingHorizonDays: 30, maxFutureAppointmentsPerUser: 3 };

async function load(timeZone = 'Europe/Rome'): Promise<Handler> {
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', timeZone);
  vi.resetModules();
  return (await import('../../../src/handlers/updateCalendarSettings')).handler;
}

// The event as API Gateway delivers it after the authorizer allowed the request.
function eventWith(lambda: Record<string, string> | undefined, body?: string, isBase64Encoded = false) {
  return {
    routeKey: ROUTE,
    requestContext: { requestId: 'req-1', ...(lambda && { authorizer: { lambda } }) },
    pathParameters: { calendarId: CALENDAR_ID },
    body,
    isBase64Encoded,
  } as unknown as APIGatewayProxyEventV2;
}

const asCaller = (who: string, body?: string) =>
  eventWith(claimsOf(who), body);
const asAdmin = (body = JSON.stringify(VALUES)) => asCaller('admin', body);

const lockBusy = () =>
  new TransactionCanceledException({
    message: 'Transaction cancelled, please refer cancellation reasons for specific reasons [ConditionalCheckFailed, None]',
    $metadata: {},
    CancellationReasons: [{ Code: 'ConditionalCheckFailed', Message: 'The conditional request failed' }, { Code: 'None' }],
  });

// A second calendar, for the tests of the path: `sub-olga` is its Administrator and `sub-ugo` a
// User of it, and nobody of the first calendar has a link to it.
const OTHER_ID = '01M6DMBE008N3QKX5R2D7W9VT4';
const OTHER_KEY = { PK: 'CALENDARS', SK: OTHER_ID };
const OTHER_LINKS = `CAL#${OTHER_ID}#LINK`;
function stubOtherCalendar(): void {
  ddb.on(GetCommand, { Key: OTHER_KEY }).resolves({ Item: calendarItem({ ...OTHER_KEY, administratorId: 'sub-olga' }) });
  ddb.on(GetCommand, { Key: { PK: OTHER_LINKS } }).resolves({});
  for (const [personId, role] of [['sub-olga', 'admin'], ['sub-ugo', 'user']] as const) {
    ddb.on(GetCommand, { Key: { PK: OTHER_LINKS, SK: personId } }).resolves({ Item: { ...linkItem(personId, { role }), PK: OTHER_LINKS, calendarId: OTHER_ID } });
  }
}
// The same request with another calendar in its path, or with none (`undefined`).
const inCalendar = (event: APIGatewayProxyEventV2, calendarId: string | undefined): APIGatewayProxyEventV2 => ({ ...event, pathParameters: { ...event.pathParameters, calendarId } });
// The key of every call of the table a request made, in order: a read of one item has one, any
// other call stands as `undefined`.
const keysRead = () => ddb.calls().map((call) => (call.args[0].input as { Key?: unknown }).Key);
// The calendars whose partitions (`CAL#<calendarId>#…`) a request read or wrote.
const calendarsTouched = () => [...new Set(Array.from(JSON.stringify(ddb.calls().map((call) => call.args[0].input)).matchAll(/CAL#([^#"]+)#/g), (match) => match[1]))];

let output: string[];
beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  ddb.reset();
  ddb.on(GetCommand).resolves({});
  ddb.on(TransactWriteCommand).resolves({});
  stubAccess(ddb);
  output = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
  handler = await load();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const logLines = () => output.map((line) => JSON.parse(line) as Record<string, unknown>);
const body = (response: Awaited<ReturnType<Handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
const transactions = () => ddb.commandCalls(TransactWriteCommand);

// Test names: R-… rules and AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in
// its section 18.3).
describe('updateCalendarSettings handler', () => {
  it('saves the four values with "now" and the caller, and answers what it saved', async () => {
    const response = await handler(asAdmin());
    expect(response.statusCode).toBe(200);
    expect(response.headers).toEqual({ 'content-type': 'application/json' });
    const expected = { ...VALUES, updatedAt: NOW, updatedBy: { id: 'sub-admin', role: 'admin' } };
    expect(body(response)).toEqual({ timeZone: 'Europe/Rome', ...expected });
    expect(transactions()).toHaveLength(1);
    expect(transactions()[0]!.args[0].input.TransactItems![1]).toEqual({
      Put: { TableName: 'calendar-test', Item: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS', ...expected } },
    });
  });

  it('records a super-user, who saves as the Administrator does, as superuser', async () => {
    const response = await handler(asCaller('root', JSON.stringify(VALUES)));
    expect(response.statusCode).toBe(200);
    expect(body(response).updatedBy).toEqual({ id: 'sub-root', role: 'superuser' });
    expect(transactions()[0]!.args[0].input.TransactItems![1]!.Put!.Item).toMatchObject({ updatedBy: { id: 'sub-root', role: 'superuser' } });
  });

  it('gives the group admin of a token no meaning: a User by link is refused', async () => {
    const response = await handler(eventWith(claimsOf('alice', ['admin']), JSON.stringify(VALUES)));
    expect(response.statusCode).toBe(403);
    expect(transactions()).toHaveLength(0);
  });

  it('accepts null as an unlimited appointment count, and a base64-encoded body', async () => {
    const raw = Buffer.from(JSON.stringify({ ...VALUES, maxFutureAppointmentsPerUser: null })).toString('base64');
    const response = await handler(
      eventWith(claimsOf('admin'), raw, true),
    );
    expect(response.statusCode).toBe(200);
    expect(body(response).maxFutureAppointmentsPerUser).toBeNull();
  });

  it('answers 403 and writes nothing for a User of the calendar (AC-02)', async () => {
    const response = await handler(asCaller('alice', JSON.stringify(VALUES)));
    expect(response.statusCode).toBe(403);
    expect(body(response)).toEqual({ error: 'forbidden', message: 'Not allowed for this account' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it.each(['nobody', 'pending'])('answers 404 calendar_not_found and touches nothing for %s, who has no accepted link', async (who) => {
    const response = await handler(asCaller(who, JSON.stringify(VALUES)));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: `sub-${who}`, calendarId: CALENDAR_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('lets a super-user in as the Administrator, without reading a link', async () => {
    const response = await handler(asCaller('root', JSON.stringify(VALUES)));
    expect(response.statusCode).toBe(200);
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', calendarId: CALENDAR_ID, role: 'superuser', status: 200 })]);
  });

  it('answers 500 and touches nothing when the gate cannot read the calendar', async () => {
    failAccess(ddb, new Error('gate down'));
    const response = await handler(asCaller('admin', JSON.stringify(VALUES)));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', userId: 'sub-admin', outcome: 'error', status: 500, reason: { name: 'Error', message: 'gate down' } })]);
  });

  it('answers 401 and writes nothing without an authorizer context', async () => {
    const response = await handler(eventWith(undefined, JSON.stringify(VALUES)));
    expect(response.statusCode).toBe(401);
    expect(body(response).error).toBe('unauthorized');
    expect(ddb.calls()).toHaveLength(0);
  });

  it.each([
    { name: 'no body', raw: undefined, code: 'invalid_json', fields: undefined },
    { name: 'malformed JSON', raw: '{"cancellationNoticeHours":', code: 'invalid_json', fields: undefined },
    { name: 'a JSON array', raw: '[]', code: 'invalid_request', fields: '(root)' },
    {
      name: 'an unknown field',
      raw: JSON.stringify({ ...VALUES, timeZone: 'Asia/Tokyo' }),
      code: 'invalid_request',
      fields: 'timeZone',
    },
    {
      name: 'a missing field',
      raw: JSON.stringify({ ...VALUES, bookingHorizonDays: undefined }),
      code: 'invalid_request',
      fields: 'bookingHorizonDays',
    },
    {
      name: 'a value above its range',
      raw: JSON.stringify({ ...VALUES, cancellationNoticeHours: 721 }),
      code: 'invalid_request',
      fields: 'cancellationNoticeHours',
    },
    {
      name: 'a value below its range',
      raw: JSON.stringify({ ...VALUES, bookingHorizonDays: 0 }),
      code: 'invalid_request',
      fields: 'bookingHorizonDays',
    },
    {
      name: 'a limit of 0 instead of null',
      raw: JSON.stringify({ ...VALUES, maxFutureAppointmentsPerUser: 0 }),
      code: 'invalid_request',
      fields: 'maxFutureAppointmentsPerUser',
    },
    {
      name: 'a fractional value',
      raw: JSON.stringify({ ...VALUES, minBookingNoticeHours: 1.5 }),
      code: 'invalid_request',
      fields: 'minBookingNoticeHours',
    },
  ])('answers 400 $code and writes nothing for $name', async ({ raw, code, fields }) => {
    // asCaller rather than asAdmin, whose default body would replace an undefined one.
    const response = await handler(asCaller('admin', raw));
    expect(response.statusCode).toBe(400);
    expect(body(response).error).toBe(code);
    if (fields) expect(body(response).message).toBe(`Invalid input: ${fields}`);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('answers 409 concurrent_update when the lock stays busy', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = handler(asAdmin());
    await vi.runAllTimersAsync();
    const response = await pending;
    expect(response.statusCode).toBe(409);
    expect(body(response)).toEqual({ error: 'concurrent_update', message: 'The calendar is busy; try again' });
    expect(transactions()).toHaveLength(3);
  });

  it('answers 500 with a generic body when DynamoDB fails', async () => {
    ddb.on(TransactWriteCommand).rejects(new Error('ProvisionedThroughputExceededException: secret detail'));
    const response = await handler(asAdmin());
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not save the settings' });
  });

  it.each(['admin', 'alice', 'nobody'])(
    'answers 500 to every caller (%s) when the time zone is invalid (R-TIME-01)',
    async (who) => {
      handler = await load('Not/AZone');
      const response = await handler(asCaller(who, JSON.stringify(VALUES)));
      expect(response.statusCode).toBe(500);
      expect(body(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
      expect(ddb.calls()).toHaveLength(0);
    },
  );
});

describe('updateCalendarSettings handler logging', () => {
  it('writes one info line with the lock attempts and without the body', async () => {
    await handler(asAdmin());
    expect(logLines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'info',
        requestId: 'req-1',
        route: ROUTE,
        userId: 'sub-admin',
        calendarId: '00000000000000000000000000',
        role: 'admin',
        outcome: 'updated',
        status: 200,
        lockAttempts: 1,
        durationMs: expect.any(Number),
      },
    ]);
  });

  it('counts the attempts when the lock was busy before succeeding', async () => {
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).rejectsOnce(lockBusy()).resolves({});
    const pending = handler(asAdmin());
    await vi.runAllTimersAsync();
    expect((await pending).statusCode).toBe(200);
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'updated', status: 200, lockAttempts: 3 })]);
  });

  it('logs a busy lock as a conflict with 3 attempts', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = handler(asAdmin());
    await vi.runAllTimersAsync();
    await pending;
    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'info', userId: 'sub-admin', outcome: 'conflict', status: 409, lockAttempts: 3 }),
    ]);
  });

  it('logs a forbidden call with the caller', async () => {
    await handler(asCaller('alice', JSON.stringify(VALUES)));
    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'info', userId: 'sub-alice', role: 'user', outcome: 'forbidden', status: 403 }),
    ]);
  });

  it('logs a rejected body without echoing it', async () => {
    await handler(asAdmin(JSON.stringify({ ...VALUES, secretField: 'do-not-log-me' })));
    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'info', userId: 'sub-admin', outcome: 'invalid_request', status: 400 }),
    ]);
    expect(output.join('')).not.toContain('do-not-log-me');
  });

  it('never logs the saved values', async () => {
    await handler(asAdmin(JSON.stringify({ ...VALUES, bookingHorizonDays: 321 })));
    expect(output.join('')).not.toContain('321');
    expect(output.join('')).not.toContain('bookingHorizonDays');
  });

  it('logs a DynamoDB failure at error level with the reason', async () => {
    ddb.on(TransactWriteCommand).rejects(new Error('network down'));
    await handler(asAdmin());
    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'error', outcome: 'error', status: 500, reason: { name: 'Error', message: 'network down' } }),
    ]);
  });

  it('logs an invalid time zone at error level with the reason', async () => {
    handler = await load('Not/AZone');
    await handler(asAdmin());
    expect(logLines()).toEqual([
      expect.objectContaining({
        level: 'error',
        outcome: 'error',
        status: 500,
        reason: { name: 'CalendarConfigError', message: 'CALENDAR_TIME_ZONE is not a valid time zone: "Not/AZone"' },
      }),
    ]);
  });
});

// The calendar is the one the path names, and the gate is asked for that one
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 8.1 and 9.4).
describe('updateCalendarSettings handler, the calendar of the path', () => {
  beforeEach(() => stubOtherCalendar());

  it.each([
    { name: 'no calendarId in the path', event: () => inCalendar(asAdmin(), undefined) },
    { name: 'no path parameter at all', event: () => ({ ...asAdmin(), pathParameters: undefined }) },
    { name: 'a calendarId that is not a calendar’s identifier', event: () => inCalendar(asAdmin(), 'studio-rossi') },
    { name: 'a calendarId in lower case', event: () => inCalendar(asAdmin(), OTHER_ID.toLowerCase()) },
  ])('answers 400 invalid_request and reads nothing for $name', async ({ event }) => {
    const response = await handler(event());
    expect(response.statusCode).toBe(400);
    expect(body(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
    expect(ddb.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-admin', outcome: 'invalid_request', status: 400 })]);
    expect(logLines()[0]).not.toHaveProperty('calendarId');
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('asks the gate for the calendar of the path: 404 calendar_not_found to the Administrator of another calendar, before the body is looked at', async () => {
    const response = await handler(inCalendar(asAdmin('{"cancellationNoticeHours":'), OTHER_ID));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    // The gate's two reads, of the path's calendar and of the caller's link to it, and no call past them.
    expect(keysRead()).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-admin' }]);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-admin', calendarId: OTHER_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
    // The other way round: the second calendar's Administrator is nobody on the first.
    ddb.resetHistory();
    expect((await handler(asCaller('olga', JSON.stringify(VALUES)))).statusCode).toBe(404);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('saves the settings of the calendar of the path, under that calendar’s lock', async () => {
    const response = await handler(inCalendar(asCaller('olga', JSON.stringify(VALUES)), OTHER_ID));
    expect(response.statusCode).toBe(200);
    expect(keysRead().slice(0, 2)).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-olga' }]);
    expect(calendarsTouched()).toEqual([OTHER_ID]);
    expect(transactions()[0]!.args[0].input.TransactItems![1]!.Put!.Item).toMatchObject({ PK: `CAL#${OTHER_ID}#SETTINGS`, SK: 'SETTINGS', updatedBy: { id: 'sub-olga', role: 'admin' } });
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-olga', calendarId: OTHER_ID, role: 'admin', status: 200 })]);
  });
});
