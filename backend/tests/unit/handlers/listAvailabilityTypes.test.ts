import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { accessReads, CALENDAR_KEY, calendarItem, callsPastTheGate, claimsOf, failAccess, LINK_PARTITION, LINKS, NO_CALENDAR, stubAccess } from './accessFixtures';

// calendarDb reads its configuration once per container: each test loads a fresh handler.
type Handler = typeof import('../../../src/handlers/listAvailabilityTypes').handler;
let handler: Handler;

const ddb = mockClient(DynamoDBDocumentClient);
const ROUTE = 'GET /calendar/types';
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
  } as unknown as APIGatewayProxyEventV2;
}
const caller = (who: string) =>
  eventWith(claimsOf(who));

const item = (typeId: string, name: string) => ({ PK: 'CAL#00000000000000000000000000#TYPE', SK: typeId, name, nameKey: name.toLowerCase(), createdAt: AT, updatedAt: AT });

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

  it('answers 404 for everybody but a super-user on a calendar being deleted', async () => {
    stubAccess(ddb, LINKS, calendarItem({ state: 'deleting' }));
    expect((await handler(caller('admin'))).statusCode).toBe(404);
    expect((await handler(caller('alice'))).statusCode).toBe(404);
    expect((await handler(caller('root'))).statusCode).toBe(200);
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
