import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { accessReads, CALENDAR_ID, CALENDAR_KEY, calendarItem, callsPastTheGate, claimsOf, failAccess, linkItem, NO_CALENDAR, stubAccess } from './accessFixtures';

// calendarDb reads its configuration once per container: each test loads a fresh handler.
type Handler = typeof import('../../../src/handlers/deleteAvailabilityType').handler;
let handler: Handler;

const ddb = mockClient(DynamoDBDocumentClient);
const ROUTE = 'DELETE /calendars/{calendarId}/types/{typeId}';
// The tests of docs/SHARED_CALENDAR_SPEC.md AC-28 run on Monday 2026-11-16, 10:30 in Europe/Rome.
const NOW = '2026-11-16T09:30:00.000Z';
const STUDIO = '01JC0000000000000000000001';
const UNKNOWN = '01JC0000000000000000000009';

async function load(timeZone = 'Europe/Rome'): Promise<Handler> {
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', timeZone);
  vi.resetModules();
  return (await import('../../../src/handlers/deleteAvailabilityType')).handler;
}

function eventWith(lambda: Record<string, string> | undefined, typeId: string | undefined) {
  return {
    routeKey: ROUTE,
    requestContext: { requestId: 'req-1', ...(lambda && { authorizer: { lambda } }) },
    pathParameters: { calendarId: CALENDAR_ID, ...(typeId !== undefined && { typeId }) },
  } as unknown as APIGatewayProxyEventV2;
}
const asCaller = (who: string, typeId: string | undefined = STUDIO) =>
  eventWith(claimsOf(who), typeId);
// `null`: no typeId in the path.
const asAdmin = (typeId: string | null = STUDIO) =>
  eventWith(claimsOf('admin'), typeId ?? undefined);

const onPartition = (pk: string, items: object[]) =>
  ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': pk } }).resolves({ Items: items });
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
  ddb.on(QueryCommand).resolves({ Items: [] });
  onPartition('CAL#00000000000000000000000000#TYPE', [{ PK: 'CAL#00000000000000000000000000#TYPE', SK: STUDIO, name: 'Studio', nameKey: 'studio', createdAt: NOW, updatedAt: NOW }]);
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
const queryBound = (pk: string) =>
  ddb
    .commandCalls(QueryCommand)
    .map((call) => call.args[0].input)
    .find((q) => q.ExpressionAttributeValues![':pk'] === pk)!.ExpressionAttributeValues![':from'];

// Test names: AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in its section
// 18.3).
describe('deleteAvailabilityType handler', () => {
  it('deletes an unused type and answers 204 with no body', async () => {
    const response = await handler(asAdmin());
    expect(response).toEqual({ statusCode: 204 });
    expect(transactions()[0]!.TransactItems![1]).toEqual({ Delete: { TableName: 'calendar-test', Key: { PK: 'CAL#00000000000000000000000000#TYPE', SK: STUDIO } } });
  });

  it('reads from "today" in the calendar zone and from now − 24 h', async () => {
    await handler(asAdmin());
    expect(queryBound('CAL#00000000000000000000000000#OVERRIDE')).toBe('2026-11-16');
    expect(queryBound('CAL#00000000000000000000000000#WINDOW')).toBe('2026-11-16');
    expect(queryBound('CAL#00000000000000000000000000#APPT')).toBe('2026-11-15T09:30:00.000Z');
  });

  it('takes "today" as the local date after midnight in Rome, still the day before in UTC', async () => {
    vi.setSystemTime(new Date('2026-11-16T23:30:00.000Z'));
    await handler(asAdmin());
    expect(queryBound('CAL#00000000000000000000000000#OVERRIDE')).toBe('2026-11-17');
    expect(queryBound('CAL#00000000000000000000000000#APPT')).toBe('2026-11-15T23:30:00.000Z');
  });

  describe('answers 409 type_in_use and writes nothing (AC-28)', () => {
    it.each<[string, () => void]>([
      ['a weekly pattern', () => onPartition('CAL#00000000000000000000000000#PATTERN', [{ PK: 'CAL#00000000000000000000000000#PATTERN', SK: 'P1', typeId: STUDIO, validUntil: '2026-01-31' }])],
      ['an override dated today', () => onPartition('CAL#00000000000000000000000000#OVERRIDE', [{ PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: '2026-11-16', windows: [{ typeId: STUDIO }] }])],
      ['a future one-off window', () => onPartition('CAL#00000000000000000000000000#WINDOW', [{ PK: 'CAL#00000000000000000000000000#WINDOW', SK: '2026-11-20#W1', date: '2026-11-20', typeId: STUDIO }])],
      [
        'a booked appointment not yet ended',
        () =>
          onPartition('CAL#00000000000000000000000000#APPT', [
            { PK: 'CAL#00000000000000000000000000#APPT', SK: '2026-11-16T09:00:00.000Z#A1', typeId: STUDIO, status: 'booked', end: '2026-11-16T10:00:00.000Z' },
          ]),
      ],
    ])('%s', async (_, given) => {
      given();
      const response = await handler(asAdmin());
      expect(response.statusCode).toBe(409);
      expect(body(response)).toEqual({
        error: 'type_in_use',
        message: 'The type is still used by availability or by appointments that have not ended',
      });
      expect(transactions()).toHaveLength(0);
    });
  });

  describe('answers 204 when only the past refers to the type', () => {
    it.each<[string, () => void]>([
      // These would not be returned by the bounded queries; the rule ignores them anyway.
      ['yesterday’s override', () => onPartition('CAL#00000000000000000000000000#OVERRIDE', [{ PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: '2026-11-15', windows: [{ typeId: STUDIO }] }])],
      [
        'an appointment that has ended',
        () => onPartition('CAL#00000000000000000000000000#APPT', [{ PK: 'CAL#00000000000000000000000000#APPT', SK: 'x#A1', typeId: STUDIO, status: 'booked', end: '2026-11-16T09:00:00.000Z' }]),
      ],
      [
        'a cancelled future appointment',
        () => onPartition('CAL#00000000000000000000000000#APPT', [{ PK: 'CAL#00000000000000000000000000#APPT', SK: 'x#A2', typeId: STUDIO, status: 'cancelled', end: '2026-11-20T09:00:00.000Z' }]),
      ],
    ])('%s', async (_, given) => {
      given();
      expect((await handler(asAdmin())).statusCode).toBe(204);
    });
  });

  it('answers 404 type_not_found for an unknown id', async () => {
    const response = await handler(asAdmin(UNKNOWN));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual({ error: 'type_not_found', message: 'No availability type with this id' });
    expect(transactions()).toHaveLength(0);
  });

  it.each([
    { name: 'a lower-case id', typeId: STUDIO.toLowerCase() },
    { name: 'an id of 27 characters', typeId: `${STUDIO}0` },
    { name: 'no id', typeId: null },
  ])('answers 400 invalid_request and touches nothing for $name', async ({ typeId }) => {
    const response = await handler(asAdmin(typeId));
    expect(response.statusCode).toBe(400);
    expect(body(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: typeId' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('answers 403 and touches nothing for a User of the calendar', async () => {
    const response = await handler(asCaller('alice'));
    expect(response.statusCode).toBe(403);
    expect(body(response).error).toBe('forbidden');
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it.each(['nobody', 'pending'])('answers 404 calendar_not_found and touches nothing for %s, who has no accepted link', async (who) => {
    const response = await handler(asCaller(who));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: `sub-${who}`, calendarId: CALENDAR_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('lets a super-user in as the Administrator, without reading a link', async () => {
    const response = await handler(asCaller('root'));
    expect(response.statusCode).toBe(204);
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', calendarId: CALENDAR_ID, role: 'superuser', status: 204 })]);
  });

  it('answers 500 and touches nothing when the gate cannot read the calendar', async () => {
    failAccess(ddb, new Error('gate down'));
    const response = await handler(asCaller('admin'));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', userId: 'sub-admin', outcome: 'error', status: 500, reason: { name: 'Error', message: 'gate down' } })]);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(eventWith(undefined, STUDIO))).statusCode).toBe(401);
  });

  it('answers 409 concurrent_update when the lock stays busy', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = handler(asAdmin());
    await vi.runAllTimersAsync();
    const response = await pending;
    expect(response.statusCode).toBe(409);
    expect(body(response).error).toBe('concurrent_update');
    expect(transactions()).toHaveLength(3);
  });

  it('answers 500 with a generic body when DynamoDB fails', async () => {
    ddb.on(QueryCommand).rejects(new Error('secret detail'));
    const response = await handler(asAdmin());
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not delete the type' });
  });

  it.each(['admin', 'alice', 'nobody'])('answers 500 to every caller (%s) when the time zone is invalid', async (who) => {
    handler = await load('Not/AZone');
    const response = await handler(asCaller(who));
    expect(response.statusCode).toBe(500);
    expect(body(response).message).toBe('The calendar is not configured');
    expect(ddb.calls()).toHaveLength(0);
  });
});

describe('deleteAvailabilityType handler logging', () => {
  it('writes one info line with the typeId and the lock attempts', async () => {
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
        typeId: STUDIO,
        lockAttempts: 1,
        outcome: 'deleted',
        status: 204,
        durationMs: expect.any(Number),
      },
    ]);
  });

  it('logs an unknown id as not_found and a type in use as conflict', async () => {
    await handler(asAdmin(UNKNOWN));
    onPartition('CAL#00000000000000000000000000#PATTERN', [{ PK: 'CAL#00000000000000000000000000#PATTERN', SK: 'P1', typeId: STUDIO }]);
    await handler(asAdmin());
    expect(logLines()).toEqual([
      expect.objectContaining({ outcome: 'not_found', status: 404, typeId: UNKNOWN }),
      expect.objectContaining({ outcome: 'conflict', status: 409, typeId: STUDIO }),
    ]);
  });

  it('logs a busy lock with 3 attempts', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = handler(asAdmin());
    await vi.runAllTimersAsync();
    await pending;
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'conflict', status: 409, typeId: STUDIO, lockAttempts: 3 })]);
  });

  it('logs a DynamoDB failure at error level with the reason', async () => {
    ddb.on(QueryCommand).rejects(new Error('network down'));
    await handler(asAdmin());
    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'error', status: 500, typeId: STUDIO, reason: { name: 'Error', message: 'network down' } }),
    ]);
  });
});

// The calendar is the one the path names, and the gate is asked for that one
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 8.1 and 9.4).
describe('deleteAvailabilityType handler, the calendar of the path', () => {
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

  it('asks the gate for the calendar of the path: 404 calendar_not_found to the Administrator of another calendar, before the typeId is looked at', async () => {
    const response = await handler(inCalendar(asAdmin('not-a-type'), OTHER_ID));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    // The gate's two reads, of the path's calendar and of the caller's link to it, and no call past them.
    expect(keysRead()).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-admin' }]);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-admin', calendarId: OTHER_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
    // The other way round: the second calendar's Administrator is nobody on the first.
    ddb.resetHistory();
    expect((await handler(asCaller('olga'))).statusCode).toBe(404);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('deletes the type in the calendar of the path, under that calendar’s lock', async () => {
    onPartition(`CAL#${OTHER_ID}#TYPE`, [{ PK: `CAL#${OTHER_ID}#TYPE`, SK: STUDIO, name: 'Studio', nameKey: 'studio', createdAt: NOW, updatedAt: NOW }]);
    const response = await handler(inCalendar(asCaller('olga'), OTHER_ID));
    expect(response.statusCode).toBe(204);
    expect(keysRead().slice(0, 2)).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-olga' }]);
    expect(calendarsTouched()).toEqual([OTHER_ID]);
    expect(transactions()[0]!.TransactItems![1]).toEqual({ Delete: { TableName: 'calendar-test', Key: { PK: `CAL#${OTHER_ID}#TYPE`, SK: STUDIO } } });
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-olga', calendarId: OTHER_ID, role: 'admin', status: 204 })]);
  });
});
