import { DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { accessReads, aliceItem, CALENDAR_ID, CALENDAR_KEY, callsPastTheGate, claimsOf, eventWith, failAccess, lockBusy, NO_CALENDAR, NOW, P1, patternItem, stubAccess, typeItems } from './patternFixtures';

// calendarDb reads its configuration once per container: each test loads a fresh handler.
type Handler = typeof import('../../../src/handlers/deletePattern').handler;
let handler: Handler;

const ddb = mockClient(DynamoDBDocumentClient);
const ROUTE = 'DELETE /calendar/patterns/{patternId}';
const P2 = '01JC00000000000000000000P2';

async function load(timeZone = 'Europe/Rome'): Promise<Handler> {
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', timeZone);
  vi.resetModules();
  return (await import('../../../src/handlers/deletePattern')).handler;
}

// `null`: no path parameter at all.
const asAdmin = (patternId: string | null = P1) => eventWith(ROUTE, claimsOf('admin'), patternId ?? undefined);
const onPartition = (pk: string, items: object[]) =>
  ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': pk } }).resolves({ Items: items });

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

describe('deletePattern handler', () => {
  it('deletes the pattern and answers 204 with no body', async () => {
    expect(await handler(asAdmin())).toEqual({ statusCode: 204 });
    expect(transactions()[0]!.TransactItems![1]).toEqual({ Delete: { TableName: 'calendar-test', Key: { PK: 'CAL#00000000000000000000000000#PATTERN', SK: P1 } } });
  });

  it('answers 409 availability_conflict with the conflicts when an appointment depends on it', async () => {
    onPartition('CAL#00000000000000000000000000#APPT', [aliceItem]);
    const response = await handler(asAdmin());
    expect(response.statusCode).toBe(409);
    expect(body(response)).toEqual({
      error: 'availability_conflict',
      message: '1 appointment would fall outside the availability',
      conflicts: [{ appointmentId: 'A1', userId: 'sub-alice', start: aliceItem.start, end: aliceItem.end }],
    });
    expect(transactions()).toHaveLength(0);
  });

  it('deletes it when the appointment has ended', async () => {
    vi.setSystemTime(new Date('2026-11-16T09:00:00.000Z'));
    onPartition('CAL#00000000000000000000000000#APPT', [aliceItem]);
    expect((await handler(asAdmin())).statusCode).toBe(204);
  });

  it('answers 404 pattern_not_found for an unknown id', async () => {
    const response = await handler(asAdmin(P2));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual({ error: 'pattern_not_found', message: 'No weekly pattern with this id' });
  });

  it.each([
    { name: 'a lower-case id', patternId: P1.toLowerCase() },
    { name: 'no id', patternId: null },
  ])('answers 400 invalid_request and touches nothing for $name', async ({ patternId }) => {
    const response = await handler(asAdmin(patternId));
    expect(response.statusCode).toBe(400);
    expect(body(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: patternId' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('answers 403 and touches nothing for a User of the calendar', async () => {
    const response = await handler(eventWith(ROUTE, claimsOf('alice'), P1));
    expect(response.statusCode).toBe(403);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it.each(['nobody', 'pending'])('answers 404 calendar_not_found and touches nothing for %s, who has no accepted link', async (who) => {
    const response = await handler(eventWith(ROUTE, claimsOf(who), P1));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: `sub-${who}`, calendarId: CALENDAR_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('lets a super-user in as the Administrator, without reading a link', async () => {
    const response = await handler(eventWith(ROUTE, claimsOf('root'), P1));
    expect(response.statusCode).toBe(204);
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', calendarId: CALENDAR_ID, role: 'superuser', status: 204 })]);
  });

  it('answers 500 and touches nothing when the gate cannot read the calendar', async () => {
    failAccess(ddb, new Error('gate down'));
    const response = await handler(eventWith(ROUTE, claimsOf('admin'), P1));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', userId: 'sub-admin', outcome: 'error', status: 500, reason: { name: 'Error', message: 'gate down' } })]);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(eventWith(ROUTE, undefined, P1))).statusCode).toBe(401);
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
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not delete the pattern' });
  });

  it.each(['admin', 'alice', 'nobody'])('answers 500 to every caller (%s) when the time zone is invalid', async (who) => {
    handler = await load('Not/AZone');
    const response = await handler(eventWith(ROUTE, claimsOf(who), P1));
    expect(response.statusCode).toBe(500);
    expect(ddb.calls()).toHaveLength(0);
  });
});

describe('deletePattern handler logging', () => {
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
        outcome: 'deleted',
        status: 204,
        durationMs: expect.any(Number),
      },
    ]);
  });

  it('logs a conflict with its count, never the conflicts or their usernames', async () => {
    onPartition('CAL#00000000000000000000000000#APPT', [aliceItem]);
    await handler(asAdmin());
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'conflict', status: 409, conflictCount: 1 })]);
    expect(output.join('')).not.toContain('alice');
  });

  it('logs an unknown id as not_found', async () => {
    await handler(asAdmin(P2));
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'not_found', status: 404, patternId: P2 })]);
  });

  it('logs a busy lock with 3 attempts', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = handler(asAdmin());
    await vi.runAllTimersAsync();
    await pending;
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'conflict', lockAttempts: 3 })]);
  });

  it('logs a DynamoDB failure at error level', async () => {
    ddb.on(QueryCommand).rejects(new Error('network down'));
    await handler(asAdmin());
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', status: 500, patternId: P1 })]);
  });
});
