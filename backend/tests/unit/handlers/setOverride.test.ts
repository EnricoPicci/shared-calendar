import { GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import {
  accessReads,
  admin,
  aliceItem,
  bobItem,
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
  NOW,
  P1,
  patternItem,
  POOL,
  STUDIO,
  TODAY,
  UNKNOWN,
  W1,
  windowItem,
  YESTERDAY,
} from './availabilityFixtures';
import { calendarItem, linkItem, type TestLink } from './accessFixtures';
import { typeItems } from './patternFixtures';

// calendarDb reads its configuration once per container: each test loads a fresh handler.
type Handler = typeof import('../../../src/handlers/setOverride').handler;
let handler: Handler;

const ROUTE = 'PUT /calendars/{calendarId}/overrides/{date}';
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
  return (await import('../../../src/handlers/setOverride')).handler;
}

const w = (start: string, end: string, typeId = STUDIO) => ({ start, end, typeId });
/** The override of docs/SHARED_CALENDAR_SPEC.md AC-06: 2026-11-16 [09:00–12:00 Studio]. */
const AC06 = { windows: [w('09:00', '12:00')] };
const put = (date: string, body: unknown = AC06, claims = admin, calendarId: string | null = CALENDAR_ID) =>
  handler(event(claims, { date }, typeof body === 'string' ? body : JSON.stringify(body), calendarId));

beforeEach(async () => {
  reset();
  // The pattern of docs/SHARED_CALENDAR_SPEC.md AC-04, Mon 08:00–12:00 Studio from 2026-11-01.
  onPartition('CAL#00000000000000000000000000#PATTERN', [patternItem(P1)]);
  handler = await load();
});
afterEach(cleanUp);

// Test names: section numbers, R-… rules and AC-… scenarios are those of
// docs/SHARED_CALENDAR_SPEC.md (scenarios in its section 18.3).
describe('setOverride handler', () => {
  it('AC-06: sets the override and answers 200 with the DateOverride, no updatedBy', async () => {
    const response = await put(MONDAY);
    expect(response.statusCode).toBe(200);
    expect(response.headers).toEqual({ 'content-type': 'application/json' });
    expect(bodyOf(response)).toEqual({ date: MONDAY, windows: [w('09:00', '12:00')], updatedAt: NOW });
    expect(transactions()[0]!.TransactItems![1]).toEqual({
      Put: {
        TableName: 'calendar-test',
        Item: { PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: MONDAY, windows: [w('09:00', '12:00')], updatedAt: NOW, updatedBy: { id: 'sub-admin', role: 'admin' } },
      },
    });
  });

  it('stores and answers the windows sorted by start, whatever the body’s order', async () => {
    const response = await put(MONDAY, { windows: [w('14:00', '18:00', POOL), w('09:00', '12:00')] });
    expect(bodyOf(response).windows).toEqual([w('09:00', '12:00'), w('14:00', '18:00', POOL)]);
  });

  it('AC-07: accepts an empty list (a closed day)', async () => {
    const response = await put('2026-11-23', { windows: [] });
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ date: '2026-11-23', windows: [], updatedAt: NOW });
  });

  it('replaces an override the date already has (R-OVR-02)', async () => {
    onPartition('CAL#00000000000000000000000000#OVERRIDE', [{ PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: MONDAY, windows: [w('14:00', '15:00', POOL)], updatedAt: '2026-11-01T08:00:00.000Z' }]);
    expect((await put(MONDAY, { windows: [w('14:30', '16:30')] })).statusCode).toBe(200);
  });

  describe('date_in_past (R-AV-02), before the lock', () => {
    it('refuses yesterday with 409 and touches nothing', async () => {
      const response = await put(YESTERDAY);
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'date_in_past', message: 'The date is in the past' });
      expect(callsPastTheGate(ddb)).toHaveLength(0);
    });

    it('accepts today', async () => {
      expect((await put(TODAY, { windows: [w('18:00', '19:00')] })).statusCode).toBe(200);
    });

    it('uses the calendar zone’s today: at 23:30Z on the 16th, the 16th is already yesterday in Rome', async () => {
      vi.setSystemTime(new Date('2026-11-16T23:30:00.000Z'));
      expect((await put(MONDAY)).statusCode).toBe(409);
      expect((await put('2026-11-17')).statusCode).toBe(200);
    });

    it('answers a malformed body as 400 before date_in_past', async () => {
      expect((await put(YESTERDAY, { windows: 'none' })).statusCode).toBe(400);
    });
  });

  describe('limits', () => {
    const ten = Array.from({ length: 10 }, (_, i) => w(`${String(i + 8).padStart(2, '0')}:00`, `${String(i + 9).padStart(2, '0')}:00`));

    it('accepts 10 windows', async () => {
      expect((await put(MONDAY, { windows: ten })).statusCode).toBe(200);
    });

    it('refuses 11 windows with 400 (OverrideBody)', async () => {
      const response = await put(MONDAY, { windows: [...ten, w('20:00', '21:00')] });
      expect(response.statusCode).toBe(400);
      expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: windows' });
      expect(callsPastTheGate(ddb)).toHaveLength(0);
    });
  });

  describe('overlap (6.5, "set an override")', () => {
    it('refuses two of its own windows that overlap, 409 with the date and both windows', async () => {
      const response = await put(MONDAY, { windows: [w('10:00', '12:00', POOL), w('09:00', '11:00')] });
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({
        error: 'availability_overlap',
        message: 'On 2026-11-16 the window 09:00–11:00 would overlap the window 10:00–12:00',
      });
      expect(transactions()).toHaveLength(0);
    });

    it('refuses a window that overlaps a one-off window of the date', async () => {
      onPartition('CAL#00000000000000000000000000#WINDOW', [windowItem(W1, MONDAY, '12:00', '13:00', STUDIO)]);
      const response = await put(MONDAY, { windows: [w('11:00', '13:00')] });
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({
        error: 'availability_overlap',
        message: 'On 2026-11-16 the window 11:00–13:00 would overlap the window 12:00–13:00',
      });
    });

    it('allows touching windows, also of different types, and a one-off window it touches', async () => {
      onPartition('CAL#00000000000000000000000000#WINDOW', [windowItem(W1, MONDAY, '12:00', '13:00', STUDIO)]);
      expect((await put(MONDAY, { windows: [w('09:00', '10:00'), w('10:00', '12:00', POOL), w('13:00', '14:00', POOL)] })).statusCode).toBe(200);
    });

    it('does not compare with the patterns it replaces (R-OVR-01)', async () => {
      expect((await put(MONDAY, { windows: [w('07:00', '13:00', POOL)] })).statusCode).toBe(200);
    });
  });

  describe('conflicts with appointments (R-AV-03, R-AV-04)', () => {
    // alice holds 2026-11-16 09:00–10:00 local Studio (08:00Z–09:00Z).
    beforeEach(() => onPartition('CAL#00000000000000000000000000#APPT', [aliceItem]));
    const aliceConflict = { appointmentId: 'A1', userId: 'sub-alice', start: aliceItem.start, end: aliceItem.end };

    it('AC-25: an empty override under alice’s appointment is 409 with conflicts', async () => {
      const response = await put(MONDAY, { windows: [] });
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({
        error: 'availability_conflict',
        message: '1 appointment would fall outside the availability',
        conflicts: [aliceConflict],
      });
      expect(transactions()).toHaveLength(0);
    });

    it.each([
      ['shrinks the window under it', [w('09:30', '11:30')]],
      ['changes the type under it', [w('08:00', '12:00', POOL)]],
    ])('a window that %s is a conflict', async (_, windows) => {
      expect(bodyOf(await put(MONDAY, { windows })).error).toBe('availability_conflict');
    });

    it('an appointment in progress counts', async () => {
      vi.setSystemTime(new Date('2026-11-16T08:30:00.000Z'));
      expect(bodyOf(await put(MONDAY, { windows: [w('10:00', '12:00')] })).error).toBe('availability_conflict');
    });

    it('a longer window never conflicts', async () => {
      expect((await put(MONDAY, { windows: [w('07:00', '13:00')] })).statusCode).toBe(200);
    });

    it('a cancelled appointment never conflicts', async () => {
      onPartition('CAL#00000000000000000000000000#APPT', [{ ...aliceItem, status: 'cancelled' }]);
      expect((await put(MONDAY, { windows: [] })).statusCode).toBe(200);
    });

    it('an ended appointment never conflicts (today accepted)', async () => {
      vi.setSystemTime(new Date('2026-11-16T09:00:00.000Z'));
      expect((await put(MONDAY, { windows: [] })).statusCode).toBe(200);
    });

    it('lists the conflicts by start', async () => {
      onPartition('CAL#00000000000000000000000000#APPT', [bobItem, aliceItem]);
      const response = await put(MONDAY, { windows: [] });
      expect(bodyOf(response)).toEqual({
        error: 'availability_conflict',
        message: '2 appointments would fall outside the availability',
        conflicts: [aliceConflict, { appointmentId: 'A2', userId: 'sub-bob', start: bobItem.start, end: bobItem.end }],
      });
    });
  });

  it('answers 409 type_not_found for an unknown typeId in a window', async () => {
    const response = await put(MONDAY, { windows: [w('09:00', '10:00', UNKNOWN)] });
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({ error: 'type_not_found', message: 'No availability type with this id' });
  });

  it.each([
    { name: 'no body', raw: undefined, code: 'invalid_json', fields: undefined },
    { name: 'malformed JSON', raw: '{"windows":', code: 'invalid_json', fields: undefined },
    { name: 'an unknown field (.strict())', raw: JSON.stringify({ ...AC06, date: MONDAY }), code: 'invalid_request', fields: 'date' },
    { name: 'an unknown field in a window', raw: JSON.stringify({ windows: [{ ...w('09:00', '10:00'), note: 'x' }] }), code: 'invalid_request', fields: 'windows.0.note' },
    { name: 'a missing windows', raw: JSON.stringify({}), code: 'invalid_request', fields: 'windows' },
    { name: 'end before start', raw: JSON.stringify({ windows: [w('12:00', '09:00')] }), code: 'invalid_request', fields: 'windows.0.end' },
    { name: 'a time off the grid', raw: JSON.stringify({ windows: [w('09:07', '10:00')] }), code: 'invalid_request', fields: 'windows.0.start' },
  ])('answers 400 $code and touches nothing for $name', async ({ raw, code, fields }) => {
    const response = await handler(event(admin, { date: MONDAY }, raw));
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toBe(code);
    if (fields) expect(bodyOf(response).message).toBe(`Invalid input: ${fields}`);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it.each(['2026-02-30', '16-11-2026', 'tomorrow'])('answers 400 for the date %s', async (date) => {
    const response = await put(date);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: date' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('answers 403 and touches nothing for a User of the calendar', async () => {
    const response = await put(MONDAY, AC06, claimsOf('alice'));
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response).error).toBe('forbidden');
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it.each(['nobody', 'pending'])('answers 404 calendar_not_found and touches nothing for %s, who has no accepted link', async (who) => {
    const response = await put(MONDAY, AC06, claimsOf(who));
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: `sub-${who}`, calendarId: CALENDAR_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('lets a super-user in as the Administrator, without reading a link, and stores them as superuser', async () => {
    const response = await put(MONDAY, AC06, claimsOf('root'));
    expect(response.statusCode).toBe(200);
    expect(transactions()[0]!.TransactItems![1]!.Put!.Item).toMatchObject({ updatedBy: { id: 'sub-root', role: 'superuser' } });
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', calendarId: CALENDAR_ID, role: 'superuser', status: 200 })]);
  });

  it('answers 500 and touches nothing when the gate cannot read the calendar', async () => {
    failAccess(ddb, new Error('gate down'));
    const response = await put(MONDAY, AC06, claimsOf('admin'));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', userId: 'sub-admin', outcome: 'error', status: 500, reason: { name: 'Error', message: 'gate down' } })]);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(event(undefined, { date: MONDAY }, JSON.stringify(AC06)))).statusCode).toBe(401);
  });

  it('answers 409 concurrent_update when the lock stays busy', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = put(MONDAY);
    await vi.runAllTimersAsync();
    const response = await pending;
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response).error).toBe('concurrent_update');
    expect(transactions()).toHaveLength(3);
  });

  it('answers 500 with a generic body when DynamoDB fails', async () => {
    ddb.on(TransactWriteCommand).rejects(new Error('secret detail'));
    const response = await put(MONDAY);
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not set the override' });
  });

  it.each(['admin', 'alice', 'nobody'])('answers 500 to every caller (%s) when the time zone is invalid', async (who) => {
    handler = await load('Not/AZone');
    const response = await put(MONDAY, AC06, claimsOf(who));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response).message).toBe('The calendar is not configured');
    expect(ddb.calls()).toHaveLength(0);
  });
});

// Test names: AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in its section
// 18.3).
describe('setOverride handler logging (AC-36)', () => {
  it('writes one info line with the date and the lock attempts, never the windows', async () => {
    await put(MONDAY);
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
        outcome: 'updated',
        status: 200,
        durationMs: expect.any(Number),
      },
    ]);
    expect(output.join('')).not.toContain('windows');
    expect(output.join('')).not.toContain('"09:00"');
  });

  it('logs a conflict with conflictCount, never the conflicts or the usernames in them', async () => {
    onPartition('CAL#00000000000000000000000000#APPT', [aliceItem, bobItem]);
    await put(MONDAY, { windows: [] });
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'conflict', status: 409, date: MONDAY, lockAttempts: 1, conflictCount: 2 })]);
    expect(output.join('')).not.toContain('conflicts');
    expect(output.join('')).not.toContain('bob');
    expect(output.join('')).not.toContain('A1');
  });

  it('logs date_in_past with the date', async () => {
    await put(YESTERDAY);
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'conflict', status: 409, date: YESTERDAY })]);
  });

  it('logs a rejected body without echoing it', async () => {
    await put(MONDAY, { ...AC06, secretField: 'do-not-log-me' });
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'invalid_request', status: 400, date: MONDAY })]);
    expect(output.join('')).not.toContain('do-not-log-me');
  });

  it('logs a busy lock with 3 attempts, and a DynamoDB failure at error level', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = put(MONDAY);
    await vi.runAllTimersAsync();
    await pending;
    ddb.on(TransactWriteCommand).rejects(new Error('network down'));
    await put(MONDAY);
    expect(logLines()).toEqual([
      expect.objectContaining({ outcome: 'conflict', status: 409, date: MONDAY, lockAttempts: 3 }),
      expect.objectContaining({ level: 'error', status: 500, date: MONDAY, reason: { name: 'Error', message: 'network down' } }),
    ]);
  });
});

describe('setOverride handler, the calendar of the path', () => {
  const bruno = claimsOf('bruno');
  beforeEach(() => stubOther({ 'sub-bruno': { role: 'admin' } }));

  it.each([
    ['a path that names no calendar', null],
    ['a calendar that is not an identifier', 'not-a-calendar'],
  ])('answers 400 invalid_request for %s, reading nothing', async (_case, calendarId) => {
    const response = await put(MONDAY, AC06, admin, calendarId);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
    expect(ddb.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-admin', outcome: 'invalid_request', status: 400 })]);
    expect(logLines()[0]).not.toHaveProperty('calendarId');
  });

  it('asks the gate for the calendar of the path: 404 calendar_not_found to the Administrator of another calendar, before the date and the body are read', async () => {
    const response = await put('tomorrow', 'not json', admin, OTHER);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(keysRead()).toEqual(otherGate('sub-admin'));
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-admin', calendarId: OTHER, outcome: 'not_found', status: 404 })]);

    ddb.resetHistory();
    expect(bodyOf(await put('tomorrow', 'not json', bruno))).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('works on the calendar of the path: only its partitions are read and written, and the log line names it', async () => {
    onPartition(other('TYPE'), inOther('TYPE', typeItems));
    const response = await put(MONDAY, AC06, bruno, OTHER);
    expect(response.statusCode).toBe(200);
    expect(transactions()[0]!.TransactItems![1]!.Put!.Item).toMatchObject({ PK: other('OVERRIDE'), SK: MONDAY, updatedBy: { id: 'sub-bruno', role: 'admin' } });
    expect(strayPartitions()).toEqual([]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-bruno', calendarId: OTHER, role: 'admin', date: MONDAY, outcome: 'updated', status: 200 })]);
  });
});
