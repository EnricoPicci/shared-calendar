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
  NOW,
  overrideItem,
  P1,
  patternItem,
  POOL,
  STUDIO,
  TODAY,
  ULID,
  UNKNOWN,
  W1,
  windowItem,
  YESTERDAY,
} from './availabilityFixtures';
import { calendarItem, linkItem, type TestLink } from './accessFixtures';
import { typeItems } from './patternFixtures';

type Handler = typeof import('../../../src/handlers/createOneOffWindow').handler;
let handler: Handler;

const ROUTE = 'POST /calendars/{calendarId}/windows';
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
  return (await import('../../../src/handlers/createOneOffWindow')).handler;
}

/** The window of docs/SHARED_CALENDAR_SPEC.md AC-08: 2026-11-16 12:00–13:00 Studio. */
const AC08 = { date: MONDAY, start: '12:00', end: '13:00', typeId: STUDIO };
const post = (body: unknown = AC08, claims = admin, calendarId: string | null = CALENDAR_ID) => handler(event(claims, undefined, typeof body === 'string' ? body : JSON.stringify(body), calendarId));

beforeEach(async () => {
  reset();
  // The pattern of docs/SHARED_CALENDAR_SPEC.md AC-04, Mon 08:00–12:00 Studio from 2026-11-01.
  onPartition('CAL#00000000000000000000000000#PATTERN', [patternItem(P1)]);
  handler = await load();
});
afterEach(cleanUp);

// Test names: section numbers, R-… rules and AC-… scenarios are those of
// docs/SHARED_CALENDAR_SPEC.md (scenarios in its section 18.3).
describe('createOneOffWindow handler', () => {
  it('AC-08: creates the window with a new ULID and answers 201 with the OneOffWindow, no createdBy', async () => {
    const response = await post();
    expect(response.statusCode).toBe(201);
    const created = bodyOf(response);
    expect(created).toEqual({ windowId: expect.stringMatching(ULID), ...AC08, createdAt: NOW });
    expect(transactions()[0]!.TransactItems![1]).toEqual({
      Put: {
        TableName: 'calendar-test',
        Item: { PK: 'CAL#00000000000000000000000000#WINDOW', SK: `${MONDAY}#${created.windowId}`, ...AC08, createdAt: NOW, createdBy: { id: 'sub-admin', role: 'admin' } },
      },
    });
  });

  describe('date_in_past (R-AV-02), before the lock', () => {
    it('refuses yesterday with 409 and touches nothing', async () => {
      const response = await post({ ...AC08, date: YESTERDAY });
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'date_in_past', message: 'The date is in the past' });
      expect(callsPastTheGate(ddb)).toHaveLength(0);
    });

    it('accepts today', async () => {
      expect((await post({ ...AC08, date: TODAY })).statusCode).toBe(201);
    });
  });

  describe('overlap (6.5, "create a one-off window")', () => {
    it('AC-09: refuses 11:00–13:00 on a Monday with the pattern, naming the date and both windows', async () => {
      const response = await post({ ...AC08, start: '11:00', end: '13:00' });
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({
        error: 'availability_overlap',
        message: 'On 2026-11-16 the window 08:00–12:00 would overlap the window 11:00–13:00',
      });
      expect(transactions()).toHaveLength(0);
    });

    it('refuses an overlap with another one-off window of the date', async () => {
      onPartition('CAL#00000000000000000000000000#WINDOW', [windowItem(W1, '2026-11-17', '09:00', '10:00', POOL)]);
      expect(bodyOf(await post({ ...AC08, date: '2026-11-17', start: '09:30', end: '10:30' })).error).toBe('availability_overlap');
    });

    it('allows a touching window, also of another type', async () => {
      onPartition('CAL#00000000000000000000000000#WINDOW', [windowItem(W1, MONDAY, '13:00', '14:00', STUDIO)]);
      expect((await post({ ...AC08, typeId: POOL })).statusCode).toBe(201);
    });

    it('R-ONE-01, R-OVR-03: applies on a date with an empty override, compared with the override, not the patterns', async () => {
      onPartition('CAL#00000000000000000000000000#OVERRIDE', [overrideItem(MONDAY, [])]);
      expect((await post({ ...AC08, start: '09:00', end: '10:00' })).statusCode).toBe(201);
    });

    it('compares with the override’s windows on a date with an override', async () => {
      onPartition('CAL#00000000000000000000000000#OVERRIDE', [overrideItem(MONDAY, [{ start: '14:00', end: '15:00', typeId: STUDIO }])]);
      expect((await post({ ...AC08, start: '09:00', end: '10:00' })).statusCode).toBe(201);
      expect(bodyOf(await post({ ...AC08, start: '14:30', end: '16:30' })).error).toBe('availability_overlap');
    });
  });

  describe('limit (R-ONE-03)', () => {
    const nine = Array.from({ length: 9 }, (_, i) => windowItem(`W${i}`, '2026-11-17', `0${i}:00`, `0${i}:30`, POOL));
    const add = { date: '2026-11-17', start: '20:00', end: '21:00', typeId: POOL };

    it('accepts the 10th window of a date', async () => {
      onPartition('CAL#00000000000000000000000000#WINDOW', nine);
      expect((await post(add)).statusCode).toBe(201);
    });

    it('refuses the 11th with 409 limit_reached', async () => {
      onPartition('CAL#00000000000000000000000000#WINDOW', [...nine, windowItem('W9', '2026-11-17', '09:00', '09:30', POOL)]);
      const response = await post(add);
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'limit_reached', message: 'The date already has the maximum number of one-off windows' });
    });

    it('does not count another date’s windows', async () => {
      onPartition('CAL#00000000000000000000000000#WINDOW', [...nine, windowItem('W9', '2026-11-17', '09:00', '09:30', POOL)]);
      expect((await post({ ...add, date: '2026-11-18' })).statusCode).toBe(201);
    });
  });

  it('never conflicts: a new window only adds availability (R-AV-04)', async () => {
    onPartition('CAL#00000000000000000000000000#APPT', [aliceItem]);
    expect((await post()).statusCode).toBe(201);
  });

  it('answers 409 type_not_found for an unknown typeId', async () => {
    const response = await post({ ...AC08, typeId: UNKNOWN });
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({ error: 'type_not_found', message: 'No availability type with this id' });
  });

  it.each([
    { name: 'no body', raw: undefined, code: 'invalid_json', fields: undefined },
    { name: 'malformed JSON', raw: '{"date":', code: 'invalid_json', fields: undefined },
    { name: 'an unknown field (.strict())', raw: JSON.stringify({ ...AC08, windowId: W1 }), code: 'invalid_request', fields: 'windowId' },
    { name: 'a missing date', raw: JSON.stringify({ ...AC08, date: undefined }), code: 'invalid_request', fields: 'date' },
    { name: 'an impossible date', raw: JSON.stringify({ ...AC08, date: '2026-02-30' }), code: 'invalid_request', fields: 'date' },
    { name: 'end before start', raw: JSON.stringify({ ...AC08, end: '11:00' }), code: 'invalid_request', fields: 'end' },
    { name: 'a time off the grid', raw: JSON.stringify({ ...AC08, start: '12:07' }), code: 'invalid_request', fields: 'start' },
  ])('answers 400 $code and touches nothing for $name', async ({ raw, code, fields }) => {
    const response = await handler(event(admin, undefined, raw));
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toBe(code);
    if (fields) expect(bodyOf(response).message).toBe(`Invalid input: ${fields}`);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('answers 403 and touches nothing for a User of the calendar', async () => {
    const response = await post(AC08, claimsOf('alice'));
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response).error).toBe('forbidden');
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it.each(['nobody', 'pending'])('answers 404 calendar_not_found and touches nothing for %s, who has no accepted link', async (who) => {
    const response = await post(AC08, claimsOf(who));
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: `sub-${who}`, calendarId: CALENDAR_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('lets a super-user in as the Administrator, without reading a link, and stores them as superuser', async () => {
    const response = await post(AC08, claimsOf('root'));
    expect(response.statusCode).toBe(201);
    expect(transactions()[0]!.TransactItems![1]!.Put!.Item).toMatchObject({ createdBy: { id: 'sub-root', role: 'superuser' } });
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', calendarId: CALENDAR_ID, role: 'superuser', status: 201 })]);
  });

  it('answers 500 and touches nothing when the gate cannot read the calendar', async () => {
    failAccess(ddb, new Error('gate down'));
    const response = await post(AC08, claimsOf('admin'));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', userId: 'sub-admin', outcome: 'error', status: 500, reason: { name: 'Error', message: 'gate down' } })]);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(event(undefined, undefined, JSON.stringify(AC08)))).statusCode).toBe(401);
  });

  it('keeps the same windowId across a retry', async () => {
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});
    const pending = post();
    await vi.runAllTimersAsync();
    const created = bodyOf(await pending);
    expect(transactions().map((t) => t.TransactItems![1]!.Put!.Item!.SK)).toEqual([`${MONDAY}#${created.windowId}`, `${MONDAY}#${created.windowId}`]);
  });

  it('answers 409 concurrent_update when the lock stays busy', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = post();
    await vi.runAllTimersAsync();
    const response = await pending;
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response).error).toBe('concurrent_update');
  });

  it('answers 500 with a generic body when DynamoDB fails', async () => {
    ddb.on(TransactWriteCommand).rejects(new Error('secret detail'));
    const response = await post();
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not create the window' });
  });

  it.each(['admin', 'alice', 'nobody'])('answers 500 to every caller (%s) when the time zone is invalid', async (who) => {
    handler = await load('Not/AZone');
    const response = await post(AC08, claimsOf(who));
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response).message).toBe('The calendar is not configured');
    expect(ddb.calls()).toHaveLength(0);
  });
});

// Test names: AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in its section
// 18.3).
describe('createOneOffWindow handler logging (AC-36)', () => {
  it('writes one info line with the new windowId, its date and the lock attempts, never the times or the type', async () => {
    const response = await post();
    expect(logLines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'info',
        requestId: 'req-1',
        route: ROUTE,
        userId: 'sub-admin',
        calendarId: '00000000000000000000000000',
        role: 'admin',
        windowId: bodyOf(response).windowId,
        date: MONDAY,
        lockAttempts: 1,
        outcome: 'created',
        status: 201,
        durationMs: expect.any(Number),
      },
    ]);
    expect(output.join('')).not.toContain('"12:00"');
    expect(output.join('')).not.toContain(STUDIO);
  });

  it('logs a refusal as a conflict, without its message', async () => {
    await post({ ...AC08, start: '11:00', end: '13:00' });
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'conflict', status: 409, windowId: expect.stringMatching(ULID), date: MONDAY })]);
    expect(output.join('')).not.toContain('overlap');
  });

  it('logs date_in_past with the date and no windowId', async () => {
    await post({ ...AC08, date: YESTERDAY });
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'conflict', status: 409, date: YESTERDAY })]);
    expect(logLines()[0]).not.toHaveProperty('windowId');
  });

  it('logs a rejected body without echoing it', async () => {
    await post({ ...AC08, secretField: 'do-not-log-me' });
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'invalid_request', status: 400 })]);
    expect(output.join('')).not.toContain('do-not-log-me');
  });

  it('logs a busy lock with 3 attempts, and a DynamoDB failure at error level', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = post();
    await vi.runAllTimersAsync();
    await pending;
    ddb.on(TransactWriteCommand).rejects(new Error('network down'));
    await post();
    expect(logLines()).toEqual([
      expect.objectContaining({ outcome: 'conflict', status: 409, lockAttempts: 3, windowId: expect.stringMatching(ULID) }),
      expect.objectContaining({ level: 'error', status: 500, date: MONDAY, reason: { name: 'Error', message: 'network down' } }),
    ]);
  });
});

describe('createOneOffWindow handler, the calendar of the path', () => {
  const bruno = claimsOf('bruno');
  beforeEach(() => stubOther({ 'sub-bruno': { role: 'admin' } }));

  it.each([
    ['a path that names no calendar', null],
    ['a calendar that is not an identifier', 'not-a-calendar'],
  ])('answers 400 invalid_request for %s, reading nothing', async (_case, calendarId) => {
    const response = await post(AC08, admin, calendarId);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
    expect(ddb.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-admin', outcome: 'invalid_request', status: 400 })]);
    expect(logLines()[0]).not.toHaveProperty('calendarId');
  });

  it('asks the gate for the calendar of the path: 404 calendar_not_found to the Administrator of another calendar, before the body is read', async () => {
    const response = await post('not json', admin, OTHER);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(keysRead()).toEqual(otherGate('sub-admin'));
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-admin', calendarId: OTHER, outcome: 'not_found', status: 404 })]);

    ddb.resetHistory();
    expect(bodyOf(await post('not json', bruno))).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('works on the calendar of the path: only its partitions are read and written, and the log line names it', async () => {
    onPartition(other('TYPE'), inOther('TYPE', typeItems));
    const response = await post(AC08, bruno, OTHER);
    expect(response.statusCode).toBe(201);
    const { windowId } = bodyOf(response);
    expect(transactions()[0]!.TransactItems![1]!.Put!.Item).toMatchObject({ PK: other('WINDOW'), SK: `${MONDAY}#${String(windowId)}`, createdBy: { id: 'sub-bruno', role: 'admin' } });
    expect(strayPartitions()).toEqual([]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-bruno', calendarId: OTHER, role: 'admin', windowId, outcome: 'created', status: 201 })]);
  });
});
