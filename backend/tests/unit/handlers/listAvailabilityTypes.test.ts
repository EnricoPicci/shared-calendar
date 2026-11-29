import { DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { accessReads, CALENDAR_ID, CALENDAR_KEY, calendarItem, callsPastTheGate, claimsOf, failAccess, LINK_PARTITION, linkItem, LINKS, NO_CALENDAR, stubAccess } from './accessFixtures';

// calendarDb reads its configuration once per container: each test loads a fresh handler.
type Handler = typeof import('../../../src/handlers/listAvailabilityTypes').handler;
let handler: Handler;

const ddb = mockClient(DynamoDBDocumentClient);
const ROUTE = 'GET /calendars/{calendarId}/types';
const AT = '2026-11-01T08:00:00.000Z';

async function load(timeZone = 'Europe/Rome'): Promise<Handler> {
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', timeZone);
  vi.resetModules();
  return (await import('../../../src/handlers/listAvailabilityTypes')).handler;
}

function eventWith(lambda?: Record<string, string>): APIGatewayProxyEventV2 {
  return {
    routeKey: ROUTE,
    requestContext: { requestId: 'req-1', ...(lambda && { authorizer: { lambda } }) },
    pathParameters: { calendarId: CALENDAR_ID },
  } as unknown as APIGatewayProxyEventV2;
}
const caller = (who: string) =>
  eventWith(claimsOf(who));

const item = (typeId: string, name: string) => ({ PK: 'CAL#00000000000000000000000000#TYPE', SK: typeId, name, nameKey: name.toLowerCase(), createdAt: AT, updatedAt: AT });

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
  ddb.reset();
  ddb.on(QueryCommand).resolves({
    Items: [item('01JC0000000000000000000001', 'Studio'), item('01JC0000000000000000000002', 'alpha'), item('01JC0000000000000000000003', 'Beta')],
  });
  stubAccess(ddb);
  output = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
  handler = await load();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const logLines = () => output.map((line) => JSON.parse(line) as Record<string, unknown>);
const body = (response: Awaited<ReturnType<Handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;

describe('listAvailabilityTypes handler', () => {
  it.each([
    { who: 'alice', role: 'user' },
    { who: 'admin', role: 'admin' },
    { who: 'root', role: 'superuser' },
  ])('answers 200 with every type sorted by name, case-insensitively, to $who ($role)', async ({ who }) => {
    const response = await handler(caller(who));
    expect(response.statusCode).toBe(200);
    expect(response.headers).toEqual({ 'content-type': 'application/json' });
    expect(body(response)).toEqual({
      types: [
        { typeId: '01JC0000000000000000000002', name: 'alpha', capacity: 1, createdAt: AT, updatedAt: AT },
        { typeId: '01JC0000000000000000000003', name: 'Beta', capacity: 1, createdAt: AT, updatedAt: AT },
        { typeId: '01JC0000000000000000000001', name: 'Studio', capacity: 1, createdAt: AT, updatedAt: AT },
      ],
    });
  });

  it('answers an empty list when there is no type', async () => {
    ddb.on(QueryCommand).resolves({ Items: [] });
    expect(body(await handler(caller('alice')))).toEqual({ types: [] });
  });

  it.each(['nobody', 'pending'])('answers 404 calendar_not_found and reads nothing for %s, who has no accepted link', async (who) => {
    const response = await handler(caller(who));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('reads the calendar and then the caller’s link, and no link for a super-user', async () => {
    await handler(caller('alice'));
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY, { PK: LINK_PARTITION, SK: 'sub-alice' }]);
    ddb.resetHistory();
    expect((await handler(caller('root'))).statusCode).toBe(200);
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
  });

  it('gives the groups admin and user of a token no meaning: the link decides', async () => {
    expect((await handler(eventWith(claimsOf('nobody', ['admin', 'user'])))).statusCode).toBe(404);
    await handler(eventWith(claimsOf('alice', ['admin'])));
    expect(logLines()[1]).toEqual(expect.objectContaining({ userId: 'sub-alice', role: 'user', status: 200 }));
  });

  it('answers 404 for everybody, a super-user too, on a calendar being deleted, and reads nothing of it', async () => {
    stubAccess(ddb, LINKS, calendarItem({ state: 'deleting' }));
    expect((await handler(caller('admin'))).statusCode).toBe(404);
    expect((await handler(caller('alice'))).statusCode).toBe(404);
    expect((await handler(caller('root'))).statusCode).toBe(404);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('answers 500 and reads nothing more when the gate cannot read the calendar', async () => {
    failAccess(ddb, new Error('gate down'));
    const response = await handler(caller('alice'));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', userId: 'sub-alice', outcome: 'error', status: 500, reason: { name: 'Error', message: 'gate down' } })]);
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('answers 401 without an authorizer context', async () => {
    const response = await handler(eventWith());
    expect(response.statusCode).toBe(401);
    expect(ddb.calls()).toHaveLength(0);
  });

  it('answers 500 with a generic body when DynamoDB fails', async () => {
    ddb.on(QueryCommand).rejects(new Error('secret detail'));
    const response = await handler(caller('alice'));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the types' });
  });

  it.each(['admin', 'alice', 'nobody'])('answers 500 to every caller (%s) when the time zone is invalid', async (who) => {
    handler = await load('Not/AZone');
    const response = await handler(caller(who));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(ddb.calls()).toHaveLength(0);
  });
});

describe('listAvailabilityTypes handler logging', () => {
  it('writes one info line without the types', async () => {
    await handler(caller('alice'));
    expect(logLines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'info',
        requestId: 'req-1',
        route: ROUTE,
        userId: 'sub-alice',
        calendarId: '00000000000000000000000000',
        role: 'user',
        outcome: 'ok',
        status: 200,
        durationMs: expect.any(Number),
      },
    ]);
    expect(output.join('')).not.toContain('Studio');
  });

  it('logs a call the gate refuses with the caller and the calendar, and no role', async () => {
    await handler(caller('mallory'));
    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'info', userId: 'sub-mallory', calendarId: '00000000000000000000000000', outcome: 'not_found', status: 404 }),
    ]);
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('logs a failure at error level with the reason', async () => {
    ddb.on(QueryCommand).rejects(new Error('network down'));
    await handler(caller('alice'));
    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'error', outcome: 'error', status: 500, reason: { name: 'Error', message: 'network down' } }),
    ]);
  });
});

// The calendar is the one the path names, and the gate is asked for that one
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 8.1 and 9.4).
describe('listAvailabilityTypes handler, the calendar of the path', () => {
  beforeEach(() => stubOtherCalendar());

  it.each([
    { name: 'no calendarId in the path', event: () => inCalendar(caller('admin'), undefined) },
    { name: 'no path parameter at all', event: () => ({ ...caller('admin'), pathParameters: undefined }) },
    { name: 'a calendarId that is not a calendar’s identifier', event: () => inCalendar(caller('admin'), 'studio-rossi') },
    { name: 'a calendarId in lower case', event: () => inCalendar(caller('admin'), OTHER_ID.toLowerCase()) },
  ])('answers 400 invalid_request and reads nothing for $name', async ({ event }) => {
    const response = await handler(event());
    expect(response.statusCode).toBe(400);
    expect(body(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
    expect(ddb.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-admin', outcome: 'invalid_request', status: 400 })]);
    expect(logLines()[0]).not.toHaveProperty('calendarId');
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('asks the gate for the calendar of the path: 404 calendar_not_found to the Administrator of another calendar, reading no type', async () => {
    const response = await handler(inCalendar(caller('admin'), OTHER_ID));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    // The gate's two reads, of the path's calendar and of the caller's link to it, and no call past them.
    expect(keysRead()).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-admin' }]);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-admin', calendarId: OTHER_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
    // The other way round: the second calendar's Administrator is nobody on the first.
    ddb.resetHistory();
    expect((await handler(caller('olga'))).statusCode).toBe(404);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('reads the types of the calendar of the path', async () => {
    const response = await handler(inCalendar(caller('olga'), OTHER_ID));
    expect(response.statusCode).toBe(200);
    expect(keysRead().slice(0, 2)).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-olga' }]);
    expect(calendarsTouched()).toEqual([OTHER_ID]);
    expect(ddb.commandCalls(QueryCommand).map((call) => call.args[0].input.ExpressionAttributeValues![':pk'])).toEqual([`CAL#${OTHER_ID}#TYPE`]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-olga', calendarId: OTHER_ID, role: 'admin', status: 200 })]);
  });
});
