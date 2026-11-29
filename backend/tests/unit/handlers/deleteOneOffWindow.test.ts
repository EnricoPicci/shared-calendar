import { GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import {
  accessReads,
  admin,
  aliceItem,
  bodyOf,
  CALENDAR_ID,
  CALENDAR_KEY,
  callsPastTheGate,
  claimsOf,
  cleanUp,
  eventAt,
  failAccess,
  harness,
  lockBusy,
  MONDAY,
  NO_CALENDAR,
  P1,
  patternItem,
  STUDIO,
  TODAY,
  W1,
  W2,
  windowItem,
  YESTERDAY,
} from './availabilityFixtures';
import { calendarItem, linkItem, type TestLink } from './accessFixtures';

type Handler = typeof import('../../../src/handlers/deleteOneOffWindow').handler;
let handler: Handler;

const ROUTE = 'DELETE /calendars/{calendarId}/windows/{windowId}';
const { ddb, reset, onPartition, logLines, transactions, output } = harness();

// The event as API Gateway delivers it for this route: the calendar of the path beside the route's
// own path parameters (`calendarId` null: a path that names no calendar), and the path itself.
function event(claims: Record<string, string> | undefined, params: Record<string, string> = {}, body?: string, calendarId: string | null = CALENDAR_ID) {
  const pathParameters: Record<string, string> = { ...(calendarId !== null && { calendarId }), ...params };
  const rawPath = ROUTE.split(' ')[1]!.replace(/\{(\w+)\}/g, (_, name: string) => pathParameters[name] ?? '');
  return { ...eventAt(ROUTE, claims, pathParameters, body), rawPath };
}

// A second calendar beside the one of ./accessFixtures, with people of its own: what the gate
// reads there, items moved into its partitions, and what a request sent to the table.
const OTHER = '01M6DMBE008N3QKX5R2D7W9VT4';
const other = (kind: string) => `CAL#${OTHER}#${kind}`;
const inOther = (kind: string, items: object[]) => items.map((item) => ({ ...item, PK: other(kind) }));
function stubOther(links: Record<string, TestLink>) {
  const items = Object.entries(links).map(([personId, link]) => ({ ...linkItem(personId, link), PK: other('LINK'), calendarId: OTHER }));
  ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: OTHER } }).resolves({ Item: calendarItem({ SK: OTHER, name: 'Studio Bruno', nameKey: 'studio bruno', administratorId: 'sub-bruno' }) });
  for (const item of items) ddb.on(GetCommand, { Key: { PK: other('LINK'), SK: item.SK } }).resolves({ Item: item });
  ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': other('LINK') } }).resolves({ Items: items });
}
/** The gate's two reads in the second calendar, for a caller who is no super-user. */
const otherGate = (personId: string) => [{ PK: 'CALENDARS', SK: OTHER }, { PK: other('LINK'), SK: personId }];
/** The key of every call a request made, in order; a call that is not a read by key gives none. */
const keysRead = () => ddb.calls().map((call) => (call.args[0].input as { Key?: unknown }).Key);
type Sent = { Key?: { PK?: unknown }; Item?: { PK?: unknown }; ExpressionAttributeValues?: Record<string, unknown> };
/**
 * The partition keys a request sent (of a key, of an item, of a query, of each item of a
 * transaction) that belong neither to the second calendar nor to the list of the calendars.
 */
const strayPartitions = () =>
  ddb
    .calls()
    .flatMap((call) => {
      const input = call.args[0].input as unknown as Sent & { TransactItems?: Record<string, Sent>[] };
      return [input, ...(input.TransactItems ?? []).flatMap((item) => Object.values(item))];
    })
    .flatMap((sent) => [sent.Key?.PK, sent.Item?.PK, sent.ExpressionAttributeValues?.[':pk']])
    .filter((pk) => typeof pk === 'string' && pk !== 'CALENDARS' && !pk.startsWith(`CAL#${OTHER}#`));

async function load(timeZone = 'Europe/Rome'): Promise<Handler> {
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', timeZone);
  vi.resetModules();
  return (await import('../../../src/handlers/deleteOneOffWindow')).handler;
}

const del = (windowId: string, claims = admin, calendarId: string | null = CALENDAR_ID) => handler(event(claims, { windowId }, undefined, calendarId));
// The windows from today on (the state) and the whole partition (the past lookup) are two queries.
const onWindows = (fromToday: object[], all: object[] = fromToday) => {
  ddb.on(QueryCommand, { KeyConditionExpression: 'PK = :pk AND SK >= :from', ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#WINDOW' } }).resolves({ Items: fromToday });
  ddb.on(QueryCommand, { KeyConditionExpression: 'PK = :pk', ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#WINDOW' } }).resolves({ Items: all });
};

beforeEach(async () => {
  reset();
  // The pattern of docs/SHARED_CALENDAR_SPEC.md AC-04 (Mon 08:00–12:00 Studio) and the window of
  // docs/SHARED_CALENDAR_SPEC.md AC-08 (12:00–13:00 Studio on 2026-11-16).
  onPartition('CAL#00000000000000000000000000#PATTERN', [patternItem(P1)]);
  onWindows([windowItem(W1, MONDAY, '12:00', '13:00', STUDIO)]);
  handler = await load();
});
afterEach(cleanUp);

// Test names: section numbers and R-… rules are those of docs/SHARED_CALENDAR_SPEC.md.
describe('deleteOneOffWindow handler', () => {
  it('deletes the window and answers 204 with no body', async () => {
    expect(await del(W1)).toEqual({ statusCode: 204 });
    expect(transactions()[0]!.TransactItems![1]).toEqual({ Delete: { TableName: 'calendar-test', Key: { PK: 'CAL#00000000000000000000000000#WINDOW', SK: `${MONDAY}#${W1}` } } });
  });

  it('answers 404 window_not_found for an unknown id', async () => {
    const response = await del(W2);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual({ error: 'window_not_found', message: 'No one-off window with this id' });
    expect(transactions()).toHaveLength(0);
  });

  describe('date_in_past, inside the locked attempt', () => {
    it('refuses a window dated yesterday with 409', async () => {
      onWindows([], [windowItem(W2, YESTERDAY, '09:00', '10:00', STUDIO)]);
      const response = await del(W2);
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'date_in_past', message: 'The window is dated in the past' });
      expect(transactions()).toHaveLength(0);
    });

    it('accepts a window dated today', async () => {
      onWindows([windowItem(W2, TODAY, '18:00', '19:00', STUDIO)]);
      expect((await del(W2)).statusCode).toBe(204);
    });
  });

  it('refuses with 409 availability_conflict when the window carries an appointment (R-AV-03)', async () => {
    // alice's 12:00–13:00 local Studio lies in the one-off window only.
    const held = { ...aliceItem, SK: '2026-11-16T11:00:00.000Z#A1', start: '2026-11-16T11:00:00.000Z', end: '2026-11-16T12:00:00.000Z' };
    onPartition('CAL#00000000000000000000000000#APPT', [held]);
    const response = await del(W1);
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({
      error: 'availability_conflict',
      message: '1 appointment would fall outside the availability',
      conflicts: [{ appointmentId: 'A1', userId: 'sub-alice', start: held.start, end: held.end }],
    });
  });

  it('refuses when the appointment lies across the merged pattern and window (6.6)', async () => {
    // 11:00–13:00 local = 10:00Z–12:00Z: inside 08:00–13:00 only while the window is there.
    onPartition('CAL#00000000000000000000000000#APPT', [{ ...aliceItem, SK: '2026-11-16T10:00:00.000Z#A1', start: '2026-11-16T10:00:00.000Z', end: '2026-11-16T12:00:00.000Z' }]);
    expect(bodyOf(await del(W1)).error).toBe('availability_conflict');
  });

  it('passes an appointment the pattern still holds', async () => {
    onPartition('CAL#00000000000000000000000000#APPT', [aliceItem]);
    expect((await del(W1)).statusCode).toBe(204);
  });

  it.each(['not-a-ulid', '01JC00000000000000000000w1', ''])('answers 400 for the windowId %j', async (windowId) => {
    const response = await del(windowId);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: windowId' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('answers 403 and touches nothing for a User of the calendar', async () => {
    const response = await del(W1, claimsOf('alice'));
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response).error).toBe('forbidden');
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it.each(['nobody', 'pending'])('answers 404 calendar_not_found and touches nothing for %s, who has no accepted link', async (who) => {
    const response = await del(W1, claimsOf(who));
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: `sub-${who}`, calendarId: CALENDAR_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('lets a super-user in as the Administrator, without reading a link', async () => {
    const response = await del(W1, claimsOf('root'));
    expect(response.statusCode).toBe(204);
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', calendarId: CALENDAR_ID, role: 'superuser', status: 204 })]);
  });

  it('answers 500 and touches nothing when the gate cannot read the calendar', async () => {
    failAccess(ddb, new Error('gate down'));
    const response = await del(W1, claimsOf('admin'));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', userId: 'sub-admin', outcome: 'error', status: 500, reason: { name: 'Error', message: 'gate down' } })]);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(event(undefined, { windowId: W1 }))).statusCode).toBe(401);
  });

  it('answers 409 concurrent_update when the lock stays busy', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = del(W1);
    await vi.runAllTimersAsync();
    const response = await pending;
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response).error).toBe('concurrent_update');
  });

  it('answers 500 with a generic body when DynamoDB fails', async () => {
    ddb.on(TransactWriteCommand).rejects(new Error('secret detail'));
    const response = await del(W1);
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not delete the window' });
  });

  it.each(['admin', 'alice', 'nobody'])('answers 500 to every caller (%s) when the time zone is invalid', async (who) => {
    handler = await load('Not/AZone');
    const response = await del(W1, claimsOf(who));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response).message).toBe('The calendar is not configured');
    expect(ddb.calls()).toHaveLength(0);
  });
});

// Test names: AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in its section
// 18.3).
describe('deleteOneOffWindow handler logging (AC-36)', () => {
  it('writes one info line with the windowId and the lock attempts', async () => {
    await del(W1);
    expect(logLines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'info',
        requestId: 'req-1',
        route: ROUTE,
        userId: 'sub-admin',
        calendarId: '00000000000000000000000000',
        role: 'admin',
        windowId: W1,
        lockAttempts: 1,
        outcome: 'deleted',
        status: 204,
        durationMs: expect.any(Number),
      },
    ]);
  });

  it('logs not_found, date_in_past and a conflict with conflictCount, never the conflicts', async () => {
    await del(W2);
    onWindows([], [windowItem(W2, YESTERDAY, '09:00', '10:00', STUDIO)]);
    await del(W2);
    onWindows([windowItem(W1, MONDAY, '12:00', '13:00', STUDIO)]);
    onPartition('CAL#00000000000000000000000000#APPT', [{ ...aliceItem, SK: '2026-11-16T11:00:00.000Z#A1', start: '2026-11-16T11:00:00.000Z', end: '2026-11-16T12:00:00.000Z' }]);
    await del(W1);
    expect(logLines()).toEqual([
      expect.objectContaining({ outcome: 'not_found', status: 404, windowId: W2 }),
      expect.objectContaining({ outcome: 'conflict', status: 409, windowId: W2 }),
      expect.objectContaining({ outcome: 'conflict', status: 409, windowId: W1, conflictCount: 1 }),
    ]);
    expect(output.join('')).not.toContain('alice');
    expect(output.join('')).not.toContain('conflicts');
  });

  it('logs a busy lock with 3 attempts, and a DynamoDB failure at error level', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = del(W1);
    await vi.runAllTimersAsync();
    await pending;
    ddb.on(TransactWriteCommand).rejects(new Error('network down'));
    await del(W1);
    expect(logLines()).toEqual([
      expect.objectContaining({ outcome: 'conflict', status: 409, windowId: W1, lockAttempts: 3 }),
      expect.objectContaining({ level: 'error', status: 500, windowId: W1, reason: { name: 'Error', message: 'network down' } }),
    ]);
  });
});

describe('deleteOneOffWindow handler, the calendar of the path', () => {
  const bruno = claimsOf('bruno');
  beforeEach(() => stubOther({ 'sub-bruno': { role: 'admin' } }));

  it.each([
    ['a path that names no calendar', null],
    ['a calendar that is not an identifier', 'not-a-calendar'],
  ])('answers 400 invalid_request for %s, reading nothing', async (_case, calendarId) => {
    const response = await del(W1, admin, calendarId);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
    expect(ddb.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-admin', outcome: 'invalid_request', status: 400 })]);
    expect(logLines()[0]).not.toHaveProperty('calendarId');
  });

  it('asks the gate for the calendar of the path: 404 calendar_not_found to the Administrator of another calendar, before the window’s id is read', async () => {
    const response = await del('not-an-id', admin, OTHER);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(keysRead()).toEqual(otherGate('sub-admin'));
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-admin', calendarId: OTHER, outcome: 'not_found', status: 404 })]);

    ddb.resetHistory();
    expect(bodyOf(await del('not-an-id', bruno))).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('works on the calendar of the path: only its partitions are read and written, and the log line names it', async () => {
    // The second calendar has the window W2; the window W1 is the first calendar's.
    onPartition(other('WINDOW'), inOther('WINDOW', [windowItem(W2, MONDAY, '14:00', '15:00', STUDIO)]));
    expect(await del(W2, bruno, OTHER)).toEqual({ statusCode: 204 });
    expect(transactions()[0]!.TransactItems![1]).toEqual({ Delete: { TableName: 'calendar-test', Key: { PK: other('WINDOW'), SK: `${MONDAY}#${W2}` } } });
    expect(strayPartitions()).toEqual([]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-bruno', calendarId: OTHER, role: 'admin', windowId: W2, outcome: 'deleted', status: 204 })]);

    expect(bodyOf(await del(W1, bruno, OTHER)).error).toBe('window_not_found');
  });
});
