import { DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { AC04, accessReads, aliceItem, CALENDAR_ID, CALENDAR_KEY, calendarItem, callsPastTheGate, claimsOf, failAccess, linkItem, lockBusy, NO_CALENDAR, NOW, P1, patternItem, POOL, stubAccess, typeItems, ULID, UNKNOWN } from './patternFixtures';

// calendarDb reads its configuration once per container: each test loads a fresh handler.
type Handler = typeof import('../../../src/handlers/createPattern').handler;
let handler: Handler;

const ddb = mockClient(DynamoDBDocumentClient);
const ROUTE = 'POST /calendars/{calendarId}/patterns';

async function load(timeZone = 'Europe/Rome'): Promise<Handler> {
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', timeZone);
  vi.resetModules();
  return (await import('../../../src/handlers/createPattern')).handler;
}

// The event as API Gateway delivers it after the authorizer allowed the request: the calendar in
// the path, and the pattern beside it when the route has one.
function eventWith(route: string, lambda: Record<string, string> | undefined, patternId: string | undefined, body?: string): APIGatewayProxyEventV2 {
  return {
    routeKey: route,
    requestContext: { requestId: 'req-1', ...(lambda && { authorizer: { lambda } }) },
    pathParameters: { calendarId: CALENDAR_ID, ...(patternId !== undefined && { patternId }) },
    body,
    isBase64Encoded: false,
  } as unknown as APIGatewayProxyEventV2;
}

const asCaller = (who: string, body?: string) => eventWith(ROUTE, claimsOf(who), undefined, body);
const asAdmin = (body: string | undefined = JSON.stringify(AC04)) => asCaller('admin', body);
const onPartition = (pk: string, items: object[]) =>
  ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': pk } }).resolves({ Items: items });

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
  ddb.on(QueryCommand).resolves({ Items: [] });
  onPartition('CAL#00000000000000000000000000#TYPE', typeItems);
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
const bound = (pk: string) =>
  ddb
    .commandCalls(QueryCommand)
    .map((call) => call.args[0].input)
    .find((q) => q.ExpressionAttributeValues![':pk'] === pk)!.ExpressionAttributeValues![':from'];

// Test names: AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in its section
// 18.3).
describe('createPattern handler', () => {
  it('creates the pattern with a new ULID and "now", and answers 201 with it', async () => {
    const response = await handler(asAdmin());
    expect(response.statusCode).toBe(201);
    expect(response.headers).toEqual({ 'content-type': 'application/json' });
    const created = body(response);
    expect(created).toEqual({ patternId: expect.stringMatching(ULID), ...AC04, createdAt: NOW, updatedAt: NOW });
    expect(transactions()[0]!.TransactItems![1]).toEqual({
      Put: { TableName: 'calendar-test', Item: { PK: 'CAL#00000000000000000000000000#PATTERN', SK: created.patternId, ...AC04, createdAt: NOW, updatedAt: NOW } },
    });
  });

  it('reads from "today" in the calendar zone and from now − 24 h', async () => {
    vi.setSystemTime(new Date('2026-11-16T23:30:00.000Z'));
    await handler(asAdmin());
    expect(bound('CAL#00000000000000000000000000#OVERRIDE')).toBe('2026-11-17');
    expect(bound('CAL#00000000000000000000000000#WINDOW')).toBe('2026-11-17');
    expect(bound('CAL#00000000000000000000000000#APPT')).toBe('2026-11-15T23:30:00.000Z');
  });

  it('answers 409 availability_overlap with the date and both windows (AC-05)', async () => {
    onPartition('CAL#00000000000000000000000000#PATTERN', [patternItem(P1)]);
    const response = await handler(asAdmin(JSON.stringify({ ...AC04, start: '11:00', end: '13:00', typeId: POOL })));
    expect(response.statusCode).toBe(409);
    expect(body(response)).toEqual({
      error: 'availability_overlap',
      message: 'On 2026-11-02 the window 11:00–13:00 would overlap the window 08:00–12:00',
    });
    expect(transactions()).toHaveLength(0);
  });

  it('allows a touching window', async () => {
    onPartition('CAL#00000000000000000000000000#PATTERN', [patternItem(P1)]);
    expect((await handler(asAdmin(JSON.stringify({ ...AC04, start: '12:00', end: '13:00', typeId: POOL })))).statusCode).toBe(201);
  });

  it('answers 409 type_not_found for an unknown typeId in the body', async () => {
    const response = await handler(asAdmin(JSON.stringify({ ...AC04, typeId: UNKNOWN })));
    expect(response.statusCode).toBe(409);
    expect(body(response)).toEqual({ error: 'type_not_found', message: 'No availability type with this id' });
  });

  it('answers 409 limit_reached for the 51st pattern', async () => {
    onPartition(
      'CAL#00000000000000000000000000#PATTERN',
      Array.from({ length: 50 }, (_, i) => patternItem(`P${i}`, { validFrom: `${1950 + i}-01-01`, validUntil: `${1950 + i}-01-31` })),
    );
    const response = await handler(asAdmin());
    expect(response.statusCode).toBe(409);
    expect(body(response)).toEqual({ error: 'limit_reached', message: 'The calendar already has the maximum number of weekly patterns' });
  });

  it('passes an appointment that a new pattern leaves inside its window: a create only adds availability', async () => {
    onPartition('CAL#00000000000000000000000000#PATTERN', [patternItem(P1)]);
    onPartition('CAL#00000000000000000000000000#APPT', [aliceItem]);
    expect((await handler(asAdmin(JSON.stringify({ ...AC04, weekday: 2 })))).statusCode).toBe(201);
  });

  it('AC-45: accepts a pattern 08:05–12:05, whole hours from a 5-minute start', async () => {
    const response = await handler(asAdmin(JSON.stringify({ ...AC04, start: '08:05', end: '12:05' })));
    expect(response.statusCode).toBe(201);
    expect(JSON.parse(response.body!)).toMatchObject({ start: '08:05', end: '12:05' });
  });

  it.each([
    { name: 'no body', raw: undefined, code: 'invalid_json', fields: undefined },
    { name: 'malformed JSON', raw: '{"weekday":', code: 'invalid_json', fields: undefined },
    { name: 'an unknown field (.strict())', raw: JSON.stringify({ ...AC04, patternId: P1 }), code: 'invalid_request', fields: 'patternId' },
    { name: 'a missing validUntil', raw: JSON.stringify({ ...AC04, validUntil: undefined }), code: 'invalid_request', fields: 'validUntil' },
    { name: 'end before start', raw: JSON.stringify({ ...AC04, start: '12:00', end: '08:00' }), code: 'invalid_request', fields: 'end' },
    { name: 'end equal to start', raw: JSON.stringify({ ...AC04, end: '08:00' }), code: 'invalid_request', fields: 'end' },
    {
      name: 'validUntil before validFrom',
      raw: JSON.stringify({ ...AC04, validUntil: '2026-10-31' }),
      code: 'invalid_request',
      fields: 'validUntil',
    },
    { name: 'a time off the 5-minute grid', raw: JSON.stringify({ ...AC04, start: '08:07' }), code: 'invalid_request', fields: 'start' },
    { name: 'a window not whole hours (AC-49)', raw: JSON.stringify({ ...AC04, start: '09:05', end: '10:30' }), code: 'invalid_request', fields: 'end' },
    { name: 'weekday 8', raw: JSON.stringify({ ...AC04, weekday: 8 }), code: 'invalid_request', fields: 'weekday' },
    { name: 'a typeId that is not a ULID', raw: JSON.stringify({ ...AC04, typeId: 'studio' }), code: 'invalid_request', fields: 'typeId' },
  ])('answers 400 $code and touches nothing for $name', async ({ raw, code, fields }) => {
    const response = await handler(asCaller('admin', raw));
    expect(response.statusCode).toBe(400);
    expect(body(response).error).toBe(code);
    if (fields) expect(body(response).message).toBe(`Invalid input: ${fields}`);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('answers 403 and touches nothing for a User of the calendar', async () => {
    const response = await handler(asCaller('alice', JSON.stringify(AC04)));
    expect(response.statusCode).toBe(403);
    expect(body(response).error).toBe('forbidden');
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it.each(['nobody', 'pending'])('answers 404 calendar_not_found and touches nothing for %s, who has no accepted link', async (who) => {
    const response = await handler(asCaller(who, JSON.stringify(AC04)));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: `sub-${who}`, calendarId: CALENDAR_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('lets a super-user in as the Administrator, without reading a link', async () => {
    const response = await handler(asCaller('root', JSON.stringify(AC04)));
    expect(response.statusCode).toBe(201);
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', calendarId: CALENDAR_ID, role: 'superuser', status: 201 })]);
  });

  it('answers 500 and touches nothing when the gate cannot read the calendar', async () => {
    failAccess(ddb, new Error('gate down'));
    const response = await handler(asCaller('admin', JSON.stringify(AC04)));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', userId: 'sub-admin', outcome: 'error', status: 500, reason: { name: 'Error', message: 'gate down' } })]);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(eventWith(ROUTE, undefined, undefined, JSON.stringify(AC04)))).statusCode).toBe(401);
  });

  it('keeps the same patternId across a retry', async () => {
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});
    const pending = handler(asAdmin());
    await vi.runAllTimersAsync();
    const created = body(await pending);
    expect(transactions().map((t) => t.TransactItems![1]!.Put!.Item!.SK)).toEqual([created.patternId, created.patternId]);
  });

  it('answers 409 concurrent_update when the lock stays busy', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = handler(asAdmin());
    await vi.runAllTimersAsync();
    const response = await pending;
    expect(response.statusCode).toBe(409);
    expect(body(response).error).toBe('concurrent_update');
  });

  it('answers 500 with a generic body when DynamoDB fails', async () => {
    ddb.on(TransactWriteCommand).rejects(new Error('secret detail'));
    const response = await handler(asAdmin());
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not create the pattern' });
  });

  it.each(['admin', 'alice', 'nobody'])('answers 500 to every caller (%s) when the time zone is invalid', async (who) => {
    handler = await load('Not/AZone');
    const response = await handler(asCaller(who, JSON.stringify(AC04)));
    expect(response.statusCode).toBe(500);
    expect(body(response).message).toBe('The calendar is not configured');
    expect(ddb.calls()).toHaveLength(0);
  });
});

describe('createPattern handler logging', () => {
  it('writes one info line with the new patternId and the lock attempts, never the body', async () => {
    const response = await handler(asAdmin());
    expect(logLines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'info',
        requestId: 'req-1',
        route: ROUTE,
        userId: 'sub-admin',
        calendarId: '00000000000000000000000000',
        role: 'admin',
        patternId: body(response).patternId,
        lockAttempts: 1,
        outcome: 'created',
        status: 201,
        durationMs: expect.any(Number),
      },
    ]);
    // Quoted, as a window time would be logged as a JSON value: the line's own timestamp holds
    // the clock time unquoted, so the check cannot fail on the minute it happens to run.
    expect(output.join('')).not.toContain('"08:00"');
  });

  it('logs a refusal as a conflict, without its message', async () => {
    onPartition('CAL#00000000000000000000000000#PATTERN', [patternItem(P1)]);
    await handler(asAdmin(JSON.stringify({ ...AC04, start: '11:00', end: '13:00' })));
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'conflict', status: 409, patternId: expect.stringMatching(ULID) })]);
    expect(output.join('')).not.toContain('overlap');
  });

  it('logs a rejected body without echoing it', async () => {
    await handler(asAdmin(JSON.stringify({ ...AC04, secretField: 'do-not-log-me' })));
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'invalid_request', status: 400 })]);
    expect(output.join('')).not.toContain('do-not-log-me');
  });

  it('logs a busy lock with 3 attempts', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = handler(asAdmin());
    await vi.runAllTimersAsync();
    await pending;
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'conflict', status: 409, lockAttempts: 3 })]);
  });

  it('logs a DynamoDB failure at error level with the reason', async () => {
    ddb.on(TransactWriteCommand).rejects(new Error('network down'));
    await handler(asAdmin());
    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'error', status: 500, patternId: expect.stringMatching(ULID), reason: { name: 'Error', message: 'network down' } }),
    ]);
  });
});

// The calendar is the one the path names, and the gate is asked for that one
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 8.1 and 9.4).
describe('createPattern handler, the calendar of the path', () => {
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
    const response = await handler(inCalendar(asAdmin('{"weekday":'), OTHER_ID));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    // The gate's two reads, of the path's calendar and of the caller's link to it, and no call past them.
    expect(keysRead()).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-admin' }]);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-admin', calendarId: OTHER_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
    // The other way round: the second calendar's Administrator is nobody on the first.
    ddb.resetHistory();
    expect((await handler(asCaller('olga', JSON.stringify(AC04)))).statusCode).toBe(404);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('creates the pattern in the calendar of the path, checked against that calendar and under its lock', async () => {
    onPartition(`CAL#${OTHER_ID}#TYPE`, typeItems);
    const response = await handler(inCalendar(asCaller('olga', JSON.stringify(AC04)), OTHER_ID));
    expect(response.statusCode).toBe(201);
    expect(keysRead().slice(0, 2)).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-olga' }]);
    expect(calendarsTouched()).toEqual([OTHER_ID]);
    expect(transactions()[0]!.TransactItems![1]!.Put!.Item!.PK).toBe(`CAL#${OTHER_ID}#PATTERN`);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-olga', calendarId: OTHER_ID, role: 'admin', status: 201 })]);
  });
});
