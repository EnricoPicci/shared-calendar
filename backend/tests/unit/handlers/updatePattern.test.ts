import { DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { AC04, accessReads, aliceItem, CALENDAR_ID, CALENDAR_KEY, calendarItem, callsPastTheGate, claimsOf, EARLIER, failAccess, linkItem, lockBusy, NO_CALENDAR, NOW, P1, patternItem, POOL, stubAccess, typeItems, UNKNOWN } from './patternFixtures';

// calendarDb reads its configuration once per container: each test loads a fresh handler.
type Handler = typeof import('../../../src/handlers/updatePattern').handler;
let handler: Handler;

const ddb = mockClient(DynamoDBDocumentClient);
const ROUTE = 'PUT /calendars/{calendarId}/patterns/{patternId}';
const P2 = '01JC00000000000000000000P2';

async function load(timeZone = 'Europe/Rome'): Promise<Handler> {
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', timeZone);
  vi.resetModules();
  return (await import('../../../src/handlers/updatePattern')).handler;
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

const asCaller = (who: string, patternId: string | undefined, body?: string) =>
  eventWith(ROUTE, claimsOf(who), patternId, body);
// `null`: no patternId in the path.
const asAdmin = (patternId: string | null = P1, body: string | undefined = JSON.stringify({ ...AC04, start: '07:00' })) =>
  asCaller('admin', patternId ?? undefined, body);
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
  onPartition('CAL#00000000000000000000000000#PATTERN', [patternItem(P1)]);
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
const ALICE_CONFLICT = { appointmentId: 'A1', userId: 'sub-alice', start: aliceItem.start, end: aliceItem.end };

// Test names: AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in its section
// 18.3).
describe('updatePattern handler', () => {
  it('replaces every field, keeps createdAt, sets updatedAt to "now", and answers 200 (AC-27: extended)', async () => {
    onPartition('CAL#00000000000000000000000000#APPT', [aliceItem]);
    const response = await handler(asAdmin());
    expect(response.statusCode).toBe(200);
    const updated = { patternId: P1, ...AC04, start: '07:00', createdAt: EARLIER, updatedAt: NOW };
    expect(body(response)).toEqual(updated);
    const { patternId, ...item } = updated;
    expect(transactions()[0]!.TransactItems![1]).toEqual({ Put: { TableName: 'calendar-test', Item: { PK: 'CAL#00000000000000000000000000#PATTERN', SK: patternId, ...item } } });
  });

  it('answers 409 availability_conflict with the conflicts when the type changes under an appointment (AC-26)', async () => {
    onPartition('CAL#00000000000000000000000000#APPT', [aliceItem]);
    const response = await handler(asAdmin(P1, JSON.stringify({ ...AC04, typeId: POOL })));
    expect(response.statusCode).toBe(409);
    expect(body(response)).toEqual({
      error: 'availability_conflict',
      message: '1 appointment would fall outside the availability',
      conflicts: [ALICE_CONFLICT],
    });
    expect(transactions()).toHaveLength(0);
  });

  it('answers 409 availability_overlap when the new window overlaps another pattern', async () => {
    onPartition('CAL#00000000000000000000000000#PATTERN', [patternItem(P1), patternItem(P2, { start: '13:00', end: '14:00' })]);
    const response = await handler(asAdmin(P1, JSON.stringify({ ...AC04, end: '14:00' })));
    expect(response.statusCode).toBe(409);
    expect(body(response).error).toBe('availability_overlap');
  });

  it('answers 409 type_not_found for an unknown typeId in the body', async () => {
    const response = await handler(asAdmin(P1, JSON.stringify({ ...AC04, typeId: UNKNOWN })));
    expect(response.statusCode).toBe(409);
    expect(body(response).error).toBe('type_not_found');
  });

  it('answers 404 pattern_not_found for an unknown id', async () => {
    const response = await handler(asAdmin(P2));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual({ error: 'pattern_not_found', message: 'No weekly pattern with this id' });
    expect(transactions()).toHaveLength(0);
  });

  it.each([
    { name: 'a lower-case id', patternId: P1.toLowerCase() },
    { name: 'a short id', patternId: 'P1' },
    { name: 'no id', patternId: null },
  ])('answers 400 invalid_request on patternId and touches nothing for $name', async ({ patternId }) => {
    const response = await handler(asAdmin(patternId));
    expect(response.statusCode).toBe(400);
    expect(body(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: patternId' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it.each([
    { name: 'no body', raw: undefined, code: 'invalid_json', fields: undefined },
    { name: 'a field left out (full replacement, nothing is kept)', raw: JSON.stringify({ ...AC04, typeId: undefined }), code: 'invalid_request', fields: 'typeId' },
    { name: 'an unknown field', raw: JSON.stringify({ ...AC04, createdAt: NOW }), code: 'invalid_request', fields: 'createdAt' },
    { name: 'validUntil before validFrom', raw: JSON.stringify({ ...AC04, validUntil: '2026-10-01' }), code: 'invalid_request', fields: 'validUntil' },
  ])('answers 400 $code and touches nothing for $name', async ({ raw, code, fields }) => {
    const response = await handler(asCaller('admin', P1, raw));
    expect(response.statusCode).toBe(400);
    expect(body(response).error).toBe(code);
    if (fields) expect(body(response).message).toBe(`Invalid input: ${fields}`);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('answers 403 and touches nothing for a User of the calendar', async () => {
    const response = await handler(asCaller('alice', P1, JSON.stringify(AC04)));
    expect(response.statusCode).toBe(403);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it.each(['nobody', 'pending'])('answers 404 calendar_not_found and touches nothing for %s, who has no accepted link', async (who) => {
    const response = await handler(asCaller(who, P1, JSON.stringify(AC04)));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: `sub-${who}`, calendarId: CALENDAR_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('lets a super-user in as the Administrator, without reading a link', async () => {
    const response = await handler(asCaller('root', P1, JSON.stringify(AC04)));
    expect(response.statusCode).toBe(200);
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', calendarId: CALENDAR_ID, role: 'superuser', status: 200 })]);
  });

  it('answers 500 and touches nothing when the gate cannot read the calendar', async () => {
    failAccess(ddb, new Error('gate down'));
    const response = await handler(asCaller('admin', P1, JSON.stringify(AC04)));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', userId: 'sub-admin', outcome: 'error', status: 500, reason: { name: 'Error', message: 'gate down' } })]);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(eventWith(ROUTE, undefined, P1, JSON.stringify(AC04)))).statusCode).toBe(401);
  });

  it('answers 409 concurrent_update when the lock stays busy', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = handler(asAdmin());
    await vi.runAllTimersAsync();
    expect(body(await pending).error).toBe('concurrent_update');
  });

  it('answers 500 with a generic body when DynamoDB fails', async () => {
    ddb.on(QueryCommand).rejects(new Error('secret detail'));
    const response = await handler(asAdmin());
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not update the pattern' });
  });

  it.each(['admin', 'alice', 'nobody'])('answers 500 to every caller (%s) when the time zone is invalid', async (who) => {
    handler = await load('Not/AZone');
    const response = await handler(asCaller(who, P1, JSON.stringify(AC04)));
    expect(response.statusCode).toBe(500);
    expect(ddb.calls()).toHaveLength(0);
  });
});

describe('updatePattern handler logging', () => {
  it('writes one info line with the patternId and the lock attempts', async () => {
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
        patternId: P1,
        lockAttempts: 1,
        outcome: 'updated',
        status: 200,
        durationMs: expect.any(Number),
      },
    ]);
  });

  it('logs a conflict with the number of conflicts, never the conflicts, their usernames or the note', async () => {
    onPartition('CAL#00000000000000000000000000#APPT', [aliceItem]);
    await handler(asAdmin(P1, JSON.stringify({ ...AC04, typeId: POOL })));
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'conflict', status: 409, patternId: P1, conflictCount: 1 })]);
    expect(output.join('')).not.toContain('alice');
    expect(output.join('')).not.toContain('A1');
    expect(output.join('')).not.toContain('secret note');
  });

  it('logs an unknown id as not_found', async () => {
    await handler(asAdmin(P2));
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'not_found', status: 404, patternId: P2 })]);
  });

  it('logs a rejected body with the patternId, without echoing it', async () => {
    await handler(asAdmin(P1, JSON.stringify({ ...AC04, secretField: 'do-not-log-me' })));
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'invalid_request', status: 400, patternId: P1 })]);
    expect(output.join('')).not.toContain('do-not-log-me');
  });

  it('logs a busy lock with 3 attempts', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = handler(asAdmin());
    await vi.runAllTimersAsync();
    await pending;
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'conflict', status: 409, patternId: P1, lockAttempts: 3 })]);
  });

  it('logs a DynamoDB failure at error level with the reason', async () => {
    ddb.on(QueryCommand).rejects(new Error('network down'));
    await handler(asAdmin());
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', status: 500, patternId: P1 })]);
  });
});

// The calendar is the one the path names, and the gate is asked for that one
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 8.1 and 9.4).
describe('updatePattern handler, the calendar of the path', () => {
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

  it('asks the gate for the calendar of the path: 404 calendar_not_found to the Administrator of another calendar, before the patternId and the body are looked at', async () => {
    const response = await handler(inCalendar(asAdmin('not-a-pattern', '{"weekday":'), OTHER_ID));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    // The gate's two reads, of the path's calendar and of the caller's link to it, and no call past them.
    expect(keysRead()).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-admin' }]);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-admin', calendarId: OTHER_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
    // The other way round: the second calendar's Administrator is nobody on the first.
    ddb.resetHistory();
    expect((await handler(asCaller('olga', P1, JSON.stringify({ ...AC04, start: '07:00' })))).statusCode).toBe(404);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('replaces the pattern in the calendar of the path, checked against that calendar and under its lock', async () => {
    onPartition(`CAL#${OTHER_ID}#TYPE`, typeItems);
    onPartition(`CAL#${OTHER_ID}#PATTERN`, [patternItem(P1)]);
    const response = await handler(inCalendar(asCaller('olga', P1, JSON.stringify({ ...AC04, start: '07:00' })), OTHER_ID));
    expect(response.statusCode).toBe(200);
    expect(keysRead().slice(0, 2)).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-olga' }]);
    expect(calendarsTouched()).toEqual([OTHER_ID]);
    expect(transactions()[0]!.TransactItems![1]!.Put!.Item!.PK).toBe(`CAL#${OTHER_ID}#PATTERN`);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-olga', calendarId: OTHER_ID, role: 'admin', status: 200 })]);
  });
});
