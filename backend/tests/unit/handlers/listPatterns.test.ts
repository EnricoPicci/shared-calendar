import { DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { accessReads, CALENDAR_ID, CALENDAR_KEY, calendarItem, callsPastTheGate, claimsOf, failAccess, linkItem, NO_CALENDAR, stubAccess } from './accessFixtures';

// calendarDb reads its configuration once per container: each test loads a fresh handler.
type Handler = typeof import('../../../src/handlers/listPatterns').handler;
let handler: Handler;

const ddb = mockClient(DynamoDBDocumentClient);
const ROUTE = 'GET /calendars/{calendarId}/patterns';
const AT = '2026-11-01T08:00:00.000Z';
const STUDIO = '01JC0000000000000000000001';

async function load(timeZone = 'Europe/Rome'): Promise<Handler> {
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', timeZone);
  vi.resetModules();
  return (await import('../../../src/handlers/listPatterns')).handler;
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

const item = (patternId: string, weekday: number, start: string, end: string) => ({
  PK: 'CAL#00000000000000000000000000#PATTERN',
  SK: patternId,
  weekday,
  start,
  end,
  typeId: STUDIO,
  validFrom: '2026-11-01',
  validUntil: null,
  createdAt: AT,
  updatedAt: AT,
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
  ddb.reset();
  ddb.on(QueryCommand).resolves({
    Items: [
      item('01JC00000000000000000000P1', 2, '09:00', '10:00'),
      item('01JC00000000000000000000P2', 1, '12:00', '13:00'),
      item('01JC00000000000000000000P3', 1, '08:00', '12:00'),
    ],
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

describe('listPatterns handler', () => {
  it.each(['admin', 'root'])('answers 200 with every pattern by weekday, then start, to %s', async (who) => {
    const response = await handler(caller(who));
    expect(response.statusCode).toBe(200);
    expect(response.headers).toEqual({ 'content-type': 'application/json' });
    const patterns = body(response).patterns as { patternId: string }[];
    expect(patterns.map((p) => p.patternId)).toEqual(['01JC00000000000000000000P3', '01JC00000000000000000000P2', '01JC00000000000000000000P1']);
    expect(patterns[0]).toEqual({
      patternId: '01JC00000000000000000000P3',
      weekday: 1,
      start: '08:00',
      end: '12:00',
      typeId: STUDIO,
      validFrom: '2026-11-01',
      validUntil: null,
      createdAt: AT,
      updatedAt: AT,
    });
  });

  it('answers 403 and reads nothing for a User of the calendar: patterns are the Administrator’s', async () => {
    const response = await handler(caller('alice'));
    expect(response.statusCode).toBe(403);
    expect(body(response)).toEqual({ error: 'forbidden', message: 'Not allowed for this account' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it.each(['nobody', 'pending'])('answers 404 calendar_not_found and touches nothing for %s, who has no accepted link', async (who) => {
    const response = await handler(caller(who));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: `sub-${who}`, calendarId: CALENDAR_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('lets a super-user in as the Administrator, without reading a link', async () => {
    const response = await handler(caller('root'));
    expect(response.statusCode).toBe(200);
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', calendarId: CALENDAR_ID, role: 'superuser', status: 200 })]);
  });

  it('answers 500 and touches nothing when the gate cannot read the calendar', async () => {
    failAccess(ddb, new Error('gate down'));
    const response = await handler(caller('admin'));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', userId: 'sub-admin', outcome: 'error', status: 500, reason: { name: 'Error', message: 'gate down' } })]);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(eventWith())).statusCode).toBe(401);
    expect(ddb.calls()).toHaveLength(0);
  });

  it('answers 500 with a generic body when DynamoDB fails', async () => {
    ddb.on(QueryCommand).rejects(new Error('secret detail'));
    const response = await handler(caller('admin'));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the patterns' });
  });

  it.each(['admin', 'alice', 'nobody'])('answers 500 to every caller (%s) when the time zone is invalid', async (who) => {
    handler = await load('Not/AZone');
    const response = await handler(caller(who));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(ddb.calls()).toHaveLength(0);
  });
});

describe('listPatterns handler logging', () => {
  it('writes one info line without the patterns', async () => {
    await handler(caller('admin'));
    expect(logLines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'info',
        requestId: 'req-1',
        route: ROUTE,
        userId: 'sub-admin',
        calendarId: '00000000000000000000000000',
        role: 'admin',
        outcome: 'ok',
        status: 200,
        durationMs: expect.any(Number),
      },
    ]);
    // Quoted, as a window time would be logged as a JSON value: the line's own timestamp holds
    // the clock time unquoted, so the check cannot fail on the minute it happens to run.
    expect(output.join('')).not.toContain('"12:00"');
  });

  it('logs a failure at error level with the reason', async () => {
    ddb.on(QueryCommand).rejects(new Error('network down'));
    await handler(caller('admin'));
    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'error', outcome: 'error', status: 500, reason: { name: 'Error', message: 'network down' } }),
    ]);
  });
});

// The calendar is the one the path names, and the gate is asked for that one
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 8.1 and 9.4).
describe('listPatterns handler, the calendar of the path', () => {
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

  it('asks the gate for the calendar of the path: 404 calendar_not_found to the Administrator of another calendar, reading no pattern', async () => {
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

  it('reads the patterns of the calendar of the path', async () => {
    const response = await handler(inCalendar(caller('olga'), OTHER_ID));
    expect(response.statusCode).toBe(200);
    expect(keysRead().slice(0, 2)).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-olga' }]);
    expect(calendarsTouched()).toEqual([OTHER_ID]);
    expect(ddb.commandCalls(QueryCommand).map((call) => call.args[0].input.ExpressionAttributeValues![':pk'])).toEqual([`CAL#${OTHER_ID}#PATTERN`]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-olga', calendarId: OTHER_ID, role: 'admin', status: 200 })]);
  });
});
