import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { accessReads, CALENDAR_ID, CALENDAR_KEY, calendarItem, callsPastTheGate, claimsOf, failAccess, linkItem, NO_CALENDAR, stubAccess } from './accessFixtures';

// calendarDb reads its configuration once per container: each test loads a fresh handler.
type Handler = typeof import('../../../src/handlers/createAvailabilityType').handler;
let handler: Handler;

const ddb = mockClient(DynamoDBDocumentClient);
const ROUTE = 'POST /calendars/{calendarId}/types';
const NOW = '2026-11-12T09:30:00.000Z';
const EARLIER = '2026-11-01T08:00:00.000Z';
const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

async function load(timeZone = 'Europe/Rome'): Promise<Handler> {
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', timeZone);
  vi.resetModules();
  return (await import('../../../src/handlers/createAvailabilityType')).handler;
}

function eventWith(lambda: Record<string, string> | undefined, body?: string) {
  return {
    routeKey: ROUTE,
    requestContext: { requestId: 'req-1', ...(lambda && { authorizer: { lambda } }) },
    pathParameters: { calendarId: CALENDAR_ID },
    body,
    isBase64Encoded: false,
  } as unknown as APIGatewayProxyEventV2;
}
const asCaller = (who: string, body?: string) =>
  eventWith(claimsOf(who), body);
const asAdmin = (body = JSON.stringify({ name: '  Studio ' })) => asCaller('admin', body);

const typeItem = (n: number, name: string) => ({
  PK: 'CAL#00000000000000000000000000#TYPE',
  SK: `01JC00000000000000000000${String(n).padStart(2, '0')}`,
  name,
  nameKey: name.toLowerCase(),
  createdAt: EARLIER,
  updatedAt: EARLIER,
});
const lockBusy = () =>
  new TransactionCanceledException({
    message: 'Transaction cancelled [ConditionalCheckFailed, None]',
    $metadata: {},
    CancellationReasons: [{ Code: 'ConditionalCheckFailed' }, { Code: 'None' }],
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
  ddb.on(QueryCommand).resolves({ Items: [typeItem(1, 'Pool')] });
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
const transactions = () => ddb.commandCalls(TransactWriteCommand).map((call) => call.args[0].input);

// Test names: AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in its section
// 18.3).
describe('createAvailabilityType handler', () => {
  it('creates the type with a new ULID, the trimmed name and "now", and answers 201', async () => {
    const response = await handler(asAdmin());
    expect(response.statusCode).toBe(201);
    expect(response.headers).toEqual({ 'content-type': 'application/json' });
    const created = body(response);
    expect(created).toEqual({ typeId: expect.stringMatching(ULID), name: 'Studio', capacity: 1, createdAt: NOW, updatedAt: NOW });
    expect(transactions()[0]!.TransactItems![1]).toEqual({
      Put: {
        TableName: 'calendar-test',
        Item: { PK: 'CAL#00000000000000000000000000#TYPE', SK: created.typeId, name: 'Studio', nameKey: 'studio', capacity: 1, createdAt: NOW, updatedAt: NOW },
      },
    });
  });

  it.each([1, 3, 100])('creates the type with the capacity of the body, %i (R-TYPE-05)', async (capacity) => {
    const response = await handler(asAdmin(JSON.stringify({ name: 'Pool B', capacity })));
    expect(response.statusCode).toBe(201);
    expect(body(response).capacity).toBe(capacity);
    expect(transactions()[0]!.TransactItems![1]!.Put!.Item).toMatchObject({ capacity });
  });

  it('answers 403 and touches nothing for a User of the calendar', async () => {
    const response = await handler(asCaller('alice', JSON.stringify({ name: 'Gym' })));
    expect(response.statusCode).toBe(403);
    expect(body(response)).toEqual({ error: 'forbidden', message: 'Not allowed for this account' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it.each(['nobody', 'pending'])('answers 404 calendar_not_found and touches nothing for %s, who has no accepted link', async (who) => {
    const response = await handler(asCaller(who, JSON.stringify({ name: 'Gym' })));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: `sub-${who}`, calendarId: CALENDAR_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('lets a super-user in as the Administrator, without reading a link', async () => {
    const response = await handler(asCaller('root', JSON.stringify({ name: 'Gym' })));
    expect(response.statusCode).toBe(201);
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', calendarId: CALENDAR_ID, role: 'superuser', status: 201 })]);
  });

  it('answers 500 and touches nothing when the gate cannot read the calendar', async () => {
    failAccess(ddb, new Error('gate down'));
    const response = await handler(asCaller('admin', JSON.stringify({ name: 'Gym' })));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', userId: 'sub-admin', outcome: 'error', status: 500, reason: { name: 'Error', message: 'gate down' } })]);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(eventWith(undefined, JSON.stringify({ name: 'Gym' })))).statusCode).toBe(401);
    expect(ddb.calls()).toHaveLength(0);
  });

  it.each([
    { name: 'no body', raw: undefined, code: 'invalid_json', fields: undefined },
    { name: 'malformed JSON', raw: '{"name":', code: 'invalid_json', fields: undefined },
    { name: 'an unknown field (.strict())', raw: JSON.stringify({ name: 'Gym', color: 'red' }), code: 'invalid_request', fields: 'color' },
    { name: 'a missing name', raw: '{}', code: 'invalid_request', fields: 'name' },
    { name: 'a blank name', raw: JSON.stringify({ name: '   ' }), code: 'invalid_request', fields: 'name' },
    { name: 'a name of 41 characters', raw: JSON.stringify({ name: 'x'.repeat(41) }), code: 'invalid_request', fields: 'name' },
    { name: 'a control character', raw: JSON.stringify({ name: 'Gym\tA' }), code: 'invalid_request', fields: 'name' },
    { name: 'a number', raw: JSON.stringify({ name: 7 }), code: 'invalid_request', fields: 'name' },
    { name: 'a capacity of 0', raw: JSON.stringify({ name: 'Gym', capacity: 0 }), code: 'invalid_request', fields: 'capacity' },
    { name: 'a capacity of 101', raw: JSON.stringify({ name: 'Gym', capacity: 101 }), code: 'invalid_request', fields: 'capacity' },
    { name: 'a capacity of 2.5', raw: JSON.stringify({ name: 'Gym', capacity: 2.5 }), code: 'invalid_request', fields: 'capacity' },
  ])('answers 400 $code and touches nothing for $name', async ({ raw, code, fields }) => {
    const response = await handler(asCaller('admin', raw));
    expect(response.statusCode).toBe(400);
    expect(body(response).error).toBe(code);
    if (fields) expect(body(response).message).toBe(`Invalid input: ${fields}`);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('answers 409 type_name_exists for a name that exists in another case (AC-03)', async () => {
    ddb.on(QueryCommand).resolves({ Items: [typeItem(1, 'Studio')] });
    const response = await handler(asAdmin(JSON.stringify({ name: 'studio' })));
    expect(response.statusCode).toBe(409);
    expect(body(response)).toEqual({ error: 'type_name_exists', message: 'A type with this name already exists' });
    expect(transactions()).toHaveLength(0);
  });

  it('allows the 20th type and refuses the 21st with 409 limit_reached', async () => {
    ddb.on(QueryCommand).resolves({ Items: Array.from({ length: 19 }, (_, i) => typeItem(i, `Type ${i}`)) });
    expect((await handler(asAdmin(JSON.stringify({ name: 'Twentieth' })))).statusCode).toBe(201);

    ddb.on(QueryCommand).resolves({ Items: Array.from({ length: 20 }, (_, i) => typeItem(i, `Type ${i}`)) });
    const response = await handler(asAdmin(JSON.stringify({ name: 'Twenty-first' })));
    expect(response.statusCode).toBe(409);
    expect(body(response)).toEqual({ error: 'limit_reached', message: 'The calendar already has the maximum number of types' });
    expect(transactions()).toHaveLength(1);
  });

  it('answers 409 type_name_exists when the name was taken between two attempts', async () => {
    ddb
      .on(QueryCommand)
      .resolvesOnce({ Items: [] })
      .resolves({ Items: [typeItem(1, 'STUDIO')] });
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});
    const pending = handler(asAdmin());
    await vi.runAllTimersAsync();
    const response = await pending;
    expect(response.statusCode).toBe(409);
    expect(body(response).error).toBe('type_name_exists');
    expect(transactions()).toHaveLength(1);
  });

  it('keeps the same typeId across a retry', async () => {
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});
    const pending = handler(asAdmin());
    await vi.runAllTimersAsync();
    const created = body(await pending);
    expect(transactions().map((t) => t.TransactItems![1]!.Put!.Item!.SK)).toEqual([created.typeId, created.typeId]);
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
    ddb.on(TransactWriteCommand).rejects(new Error('secret detail'));
    const response = await handler(asAdmin());
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not create the type' });
  });

  it.each(['admin', 'alice', 'nobody'])('answers 500 to every caller (%s) when the time zone is invalid', async (who) => {
    handler = await load('Not/AZone');
    const response = await handler(asCaller(who, JSON.stringify({ name: 'Gym' })));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(ddb.calls()).toHaveLength(0);
  });
});

describe('createAvailabilityType handler logging', () => {
  it('writes one info line with the new typeId and the lock attempts, never the name', async () => {
    const response = await handler(asAdmin(JSON.stringify({ name: 'Secret-Name' })));
    expect(logLines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'info',
        requestId: 'req-1',
        route: ROUTE,
        userId: 'sub-admin',
        calendarId: '00000000000000000000000000',
        role: 'admin',
        typeId: body(response).typeId,
        lockAttempts: 1,
        outcome: 'created',
        status: 201,
        durationMs: expect.any(Number),
      },
    ]);
    expect(output.join('')).not.toMatch(/secret-name/i);
  });

  it('logs a refusal as a conflict with the code’s status', async () => {
    ddb.on(QueryCommand).resolves({ Items: [typeItem(1, 'Studio')] });
    await handler(asAdmin());
    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'info', outcome: 'conflict', status: 409, typeId: expect.stringMatching(ULID), lockAttempts: 1 }),
    ]);
  });

  it('logs a busy lock with 3 attempts', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = handler(asAdmin());
    await vi.runAllTimersAsync();
    await pending;
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'conflict', status: 409, lockAttempts: 3 })]);
  });

  it('logs a rejected body without echoing it', async () => {
    await handler(asAdmin(JSON.stringify({ name: 'Gym', secretField: 'do-not-log-me' })));
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'invalid_request', status: 400 })]);
    expect(output.join('')).not.toContain('do-not-log-me');
  });

  it('logs a DynamoDB failure at error level with the typeId and the reason', async () => {
    ddb.on(TransactWriteCommand).rejects(new Error('network down'));
    await handler(asAdmin());
    expect(logLines()).toEqual([
      expect.objectContaining({
        level: 'error',
        outcome: 'error',
        status: 500,
        typeId: expect.stringMatching(ULID),
        reason: { name: 'Error', message: 'network down' },
      }),
    ]);
  });
});

// The calendar is the one the path names, and the gate is asked for that one
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 8.1 and 9.4).
describe('createAvailabilityType handler, the calendar of the path', () => {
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
    const response = await handler(inCalendar(asAdmin('{"name":'), OTHER_ID));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    // The gate's two reads, of the path's calendar and of the caller's link to it, and no call past them.
    expect(keysRead()).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-admin' }]);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-admin', calendarId: OTHER_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
    // The other way round: the second calendar's Administrator is nobody on the first.
    ddb.resetHistory();
    expect((await handler(asCaller('olga', JSON.stringify({ name: 'Gym' })))).statusCode).toBe(404);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('creates the type in the calendar of the path, under that calendar’s lock', async () => {
    const response = await handler(inCalendar(asCaller('olga', JSON.stringify({ name: 'Gym' })), OTHER_ID));
    expect(response.statusCode).toBe(201);
    expect(keysRead().slice(0, 2)).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-olga' }]);
    expect(calendarsTouched()).toEqual([OTHER_ID]);
    expect(transactions()[0]!.TransactItems![1]!.Put!.Item!.PK).toBe(`CAL#${OTHER_ID}#TYPE`);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-olga', calendarId: OTHER_ID, role: 'admin', status: 201 })]);
  });
});
