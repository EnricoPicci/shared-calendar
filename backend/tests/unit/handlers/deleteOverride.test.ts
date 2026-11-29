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
  overrideItem,
  P1,
  patternItem,
  POOL,
  STUDIO,
  TODAY,
  W1,
  windowItem,
  YESTERDAY,
} from './availabilityFixtures';
import { calendarItem, linkItem, type TestLink } from './accessFixtures';

type Handler = typeof import('../../../src/handlers/deleteOverride').handler;
let handler: Handler;

const ROUTE = 'DELETE /calendars/{calendarId}/overrides/{date}';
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
  return (await import('../../../src/handlers/deleteOverride')).handler;
}

const del = (date: string, claims = admin, calendarId: string | null = CALENDAR_ID) => handler(event(claims, { date }, undefined, calendarId));

beforeEach(async () => {
  reset();
  // The pattern of docs/SHARED_CALENDAR_SPEC.md AC-04 (Mon 08:00–12:00 Studio) and the override of
  // docs/SHARED_CALENDAR_SPEC.md AC-06 on 2026-11-16.
  onPartition('CAL#00000000000000000000000000#PATTERN', [patternItem(P1)]);
  onPartition('CAL#00000000000000000000000000#OVERRIDE', [overrideItem(MONDAY, [{ start: '09:00', end: '12:00', typeId: STUDIO }])]);
  handler = await load();
});
afterEach(cleanUp);

// Test names: section numbers and R-… rules are those of docs/SHARED_CALENDAR_SPEC.md.
describe('deleteOverride handler', () => {
  it('deletes the override and answers 204 with no body; the patterns apply again (R-OVR-02)', async () => {
    const response = await del(MONDAY);
    expect(response).toEqual({ statusCode: 204 });
    expect(transactions()[0]!.TransactItems![1]).toEqual({ Delete: { TableName: 'calendar-test', Key: { PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: MONDAY } } });
  });

  it('answers 404 override_not_found for a date without one', async () => {
    const response = await del('2026-11-23');
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual({ error: 'override_not_found', message: 'No override on this date' });
    expect(transactions()).toHaveLength(0);
  });

  describe('date_in_past (R-AV-02), before the lock', () => {
    it('refuses yesterday with 409, whether it has an override or not, and touches nothing', async () => {
      onPartition('CAL#00000000000000000000000000#OVERRIDE', [overrideItem(YESTERDAY, [])]);
      const response = await del(YESTERDAY);
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'date_in_past', message: 'The date is in the past' });
      expect(callsPastTheGate(ddb)).toHaveLength(0);
    });

    it('accepts today', async () => {
      onPartition('CAL#00000000000000000000000000#OVERRIDE', [overrideItem(TODAY, [])]);
      expect((await del(TODAY)).statusCode).toBe(204);
    });
  });

  it('refuses with 409 availability_overlap when the returning pattern window overlaps a one-off window (6.5, last row)', async () => {
    onPartition('CAL#00000000000000000000000000#OVERRIDE', [overrideItem(MONDAY, [])]);
    onPartition('CAL#00000000000000000000000000#WINDOW', [windowItem(W1, MONDAY, '09:00', '10:00', POOL)]);
    const response = await del(MONDAY);
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({
      error: 'availability_overlap',
      message: 'On 2026-11-16 the window 08:00–12:00 would overlap the window 09:00–10:00',
    });
    expect(transactions()).toHaveLength(0);
  });

  it('allows it when the one-off window only touches the returning pattern window', async () => {
    onPartition('CAL#00000000000000000000000000#OVERRIDE', [overrideItem(MONDAY, [])]);
    onPartition('CAL#00000000000000000000000000#WINDOW', [windowItem(W1, MONDAY, '12:00', '13:00', POOL)]);
    expect((await del(MONDAY)).statusCode).toBe(204);
  });

  it('refuses with 409 availability_conflict when the override held an appointment the patterns do not', async () => {
    // The override gives 08:00–12:00 Pool; alice's 09:00–10:00 is a Pool appointment; the pattern is Studio.
    onPartition('CAL#00000000000000000000000000#OVERRIDE', [overrideItem(MONDAY, [{ start: '08:00', end: '12:00', typeId: POOL }])]);
    onPartition('CAL#00000000000000000000000000#APPT', [{ ...aliceItem, typeId: POOL }]);
    const response = await del(MONDAY);
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({
      error: 'availability_conflict',
      message: '1 appointment would fall outside the availability',
      conflicts: [{ appointmentId: 'A1', userId: 'sub-alice', start: aliceItem.start, end: aliceItem.end }],
    });
  });

  it('passes an appointment that the returning patterns still hold', async () => {
    onPartition('CAL#00000000000000000000000000#APPT', [aliceItem]);
    expect((await del(MONDAY)).statusCode).toBe(204);
  });

  it.each(['2026-02-30', '2026-11-16T00:00', ''])('answers 400 for the date %j', async (date) => {
    const response = await del(date);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: date' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('answers 403 and touches nothing for a User of the calendar', async () => {
    const response = await del(MONDAY, claimsOf('alice'));
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response).error).toBe('forbidden');
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it.each(['nobody', 'pending'])('answers 404 calendar_not_found and touches nothing for %s, who has no accepted link', async (who) => {
    const response = await del(MONDAY, claimsOf(who));
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: `sub-${who}`, calendarId: CALENDAR_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('lets a super-user in as the Administrator, without reading a link', async () => {
    const response = await del(MONDAY, claimsOf('root'));
    expect(response.statusCode).toBe(204);
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', calendarId: CALENDAR_ID, role: 'superuser', status: 204 })]);
  });

  it('answers 500 and touches nothing when the gate cannot read the calendar', async () => {
    failAccess(ddb, new Error('gate down'));
    const response = await del(MONDAY, claimsOf('admin'));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', userId: 'sub-admin', outcome: 'error', status: 500, reason: { name: 'Error', message: 'gate down' } })]);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(event(undefined, { date: MONDAY }))).statusCode).toBe(401);
  });

  it('answers 409 concurrent_update when the lock stays busy', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = del(MONDAY);
    await vi.runAllTimersAsync();
    const response = await pending;
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response).error).toBe('concurrent_update');
  });

  it('answers 500 with a generic body when DynamoDB fails', async () => {
    ddb.on(TransactWriteCommand).rejects(new Error('secret detail'));
    const response = await del(MONDAY);
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not delete the override' });
  });

  it.each(['admin', 'alice', 'nobody'])('answers 500 to every caller (%s) when the time zone is invalid', async (who) => {
    handler = await load('Not/AZone');
    const response = await del(MONDAY, claimsOf(who));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response).message).toBe('The calendar is not configured');
    expect(ddb.calls()).toHaveLength(0);
  });
});

// Test names: AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in its section
// 18.3).
describe('deleteOverride handler logging (AC-36)', () => {
  it('writes one info line with the date and the lock attempts', async () => {
    await del(MONDAY);
    expect(logLines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'info',
        requestId: 'req-1',
        route: ROUTE,
        userId: 'sub-admin',
        calendarId: '00000000000000000000000000',
        role: 'admin',
        date: MONDAY,
        lockAttempts: 1,
        outcome: 'deleted',
        status: 204,
        durationMs: expect.any(Number),
      },
    ]);
  });

  it('logs not_found, and a conflict with conflictCount but never the conflicts', async () => {
    await del('2026-11-23');
    onPartition('CAL#00000000000000000000000000#OVERRIDE', [overrideItem(MONDAY, [{ start: '08:00', end: '12:00', typeId: POOL }])]);
    onPartition('CAL#00000000000000000000000000#APPT', [{ ...aliceItem, typeId: POOL }]);
    await del(MONDAY);
    expect(logLines()).toEqual([
      expect.objectContaining({ outcome: 'not_found', status: 404, date: '2026-11-23' }),
      expect.objectContaining({ outcome: 'conflict', status: 409, date: MONDAY, conflictCount: 1 }),
    ]);
    expect(output.join('')).not.toContain('alice');
    expect(output.join('')).not.toContain('conflicts');
  });

  it('logs a busy lock with 3 attempts, and a DynamoDB failure at error level', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = del(MONDAY);
    await vi.runAllTimersAsync();
    await pending;
    ddb.on(TransactWriteCommand).rejects(new Error('network down'));
    await del(MONDAY);
    expect(logLines()).toEqual([
      expect.objectContaining({ outcome: 'conflict', status: 409, date: MONDAY, lockAttempts: 3 }),
      expect.objectContaining({ level: 'error', status: 500, date: MONDAY, reason: { name: 'Error', message: 'network down' } }),
    ]);
  });
});

describe('deleteOverride handler, the calendar of the path', () => {
  const bruno = claimsOf('bruno');
  beforeEach(() => stubOther({ 'sub-bruno': { role: 'admin' } }));

  it.each([
    ['a path that names no calendar', null],
    ['a calendar that is not an identifier', 'not-a-calendar'],
  ])('answers 400 invalid_request for %s, reading nothing', async (_case, calendarId) => {
    const response = await del(MONDAY, admin, calendarId);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
    expect(ddb.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-admin', outcome: 'invalid_request', status: 400 })]);
    expect(logLines()[0]).not.toHaveProperty('calendarId');
  });

  it('asks the gate for the calendar of the path: 404 calendar_not_found to the Administrator of another calendar, before the date is read', async () => {
    const response = await del('tomorrow', admin, OTHER);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(keysRead()).toEqual(otherGate('sub-admin'));
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-admin', calendarId: OTHER, outcome: 'not_found', status: 404 })]);

    ddb.resetHistory();
    expect(bodyOf(await del('tomorrow', bruno))).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('works on the calendar of the path: only its partitions are read and written, and the log line names it', async () => {
    // The second calendar has an override on a date where the first has none.
    onPartition(other('OVERRIDE'), inOther('OVERRIDE', [overrideItem('2026-11-23', [])]));
    expect(await del('2026-11-23', bruno, OTHER)).toEqual({ statusCode: 204 });
    expect(transactions()[0]!.TransactItems![1]).toEqual({ Delete: { TableName: 'calendar-test', Key: { PK: other('OVERRIDE'), SK: '2026-11-23' } } });
    expect(strayPartitions()).toEqual([]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-bruno', calendarId: OTHER, role: 'admin', date: '2026-11-23', outcome: 'deleted', status: 204 })]);

    // And the override of the first calendar is not one of the second.
    expect(bodyOf(await del(MONDAY, bruno, OTHER)).error).toBe('override_not_found');
  });
});
