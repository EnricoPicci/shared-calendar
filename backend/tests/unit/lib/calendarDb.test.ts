import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { localDateOf } from '@shared-calendar/shared';
import { mockClient } from 'aws-sdk-client-mock';

// The calendar every call of these tests names.
const CAL = '00000000000000000000000000';

// The module reads its configuration once per container, so every test imports a fresh copy
// after setting the environment.
type CalendarDb = typeof import('../../../src/lib/calendarDb');
let db: CalendarDb;

const ddb = mockClient(DynamoDBDocumentClient);
const TABLE = 'calendar-test';
const NOW = '2026-11-12T09:30:00.000Z';
const ADMIN = { id: 'sub-admin', role: 'admin' } as const;
const VALUES = { cancellationNoticeHours: 48, minBookingNoticeHours: 2, bookingHorizonDays: 30, maxFutureAppointmentsPerUser: 3 };

// What DynamoDB answers when a transaction is cancelled: one reason per item, in item order
// (checked against DynamoDB Local on 2026-11-12: the SDK throws TransactionCanceledException).
const cancelled = (...codes: string[]) =>
  new TransactionCanceledException({
    message: `Transaction cancelled, please refer cancellation reasons for specific reasons [${codes.join(', ')}]`,
    $metadata: {},
    CancellationReasons: codes.map((Code) => (Code === 'None' ? { Code } : { Code, Message: 'The conditional request failed' })),
  });

const lockBusy = () => cancelled('ConditionalCheckFailed', 'None');

async function load(env: Record<string, string> = {}): Promise<CalendarDb> {
  vi.stubEnv('CALENDAR_TABLE', TABLE);
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  vi.resetModules();
  return import('../../../src/lib/calendarDb');
}

const lockItem = (version: number) => ({ Item: { PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK', version } });
const transactions = () => ddb.commandCalls(TransactWriteCommand).map((call) => call.args[0].input);

beforeEach(async () => {
  ddb.reset();
  ddb.on(GetCommand).resolves({});
  ddb.on(QueryCommand).resolves({ Items: [] });
  ddb.on(TransactWriteCommand).resolves({});
  db = await load();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('calendarConfig', () => {
  it('reads the table and the time zone', () => {
    expect(db.calendarConfig()).toEqual({ table: TABLE, timeZone: 'Europe/Rome' });
  });

  it('reads the environment once per container', () => {
    db.calendarConfig();
    vi.stubEnv('CALENDAR_TIME_ZONE', 'Asia/Kathmandu');
    expect(db.calendarConfig().timeZone).toBe('Europe/Rome');
  });

  it.each([
    { name: 'an unknown zone', zone: 'Not/AZone', message: 'CALENDAR_TIME_ZONE is not a valid time zone: "Not/AZone"' },
    { name: 'an empty zone', zone: '', message: 'CALENDAR_TIME_ZONE is not a valid time zone: ""' },
  ])('throws CalendarConfigError on use, not on import, for $name', async ({ zone, message }) => {
    const broken = await load({ CALENDAR_TIME_ZONE: zone });
    expect(() => broken.calendarConfig()).toThrow(broken.CalendarConfigError);
    expect(() => broken.calendarConfig()).toThrow(message);
  });

  it('throws when the zone is missing', async () => {
    vi.stubEnv('CALENDAR_TABLE', TABLE);
    delete process.env.CALENDAR_TIME_ZONE;
    vi.resetModules();
    const broken = await import('../../../src/lib/calendarDb');
    expect(() => broken.calendarConfig()).toThrow('CALENDAR_TIME_ZONE is not a valid time zone: null');
  });

  it('throws when the table is not set', async () => {
    const broken = await load({ CALENDAR_TABLE: '' });
    expect(() => broken.calendarConfig()).toThrow('CALENDAR_TABLE is not set');
  });

  it('keeps failing once it has failed, so every request answers alike', async () => {
    const broken = await load({ CALENDAR_TIME_ZONE: 'Not/AZone' });
    expect(() => broken.calendarConfig()).toThrow(broken.CalendarConfigError);
    vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
    expect(() => broken.calendarConfig()).toThrow(broken.CalendarConfigError);
  });

  it('makes every read and write fail before calling DynamoDB', async () => {
    const broken = await load({ CALENDAR_TIME_ZONE: 'Not/AZone' });
    await expect(broken.getSettings(CAL)).rejects.toThrow(broken.CalendarConfigError);
    await expect(broken.putSettings(CAL, VALUES, ADMIN, NOW)).rejects.toThrow(broken.CalendarConfigError);
    await expect(broken.listTypes(CAL)).rejects.toThrow(broken.CalendarConfigError);
    const pass = () => null;
    await expect(broken.createType(CAL, { typeId: 'T', name: 'n', nameKey: 'n' }, NOW, pass)).rejects.toThrow(broken.CalendarConfigError);
    await expect(broken.renameType(CAL, 'T', { name: 'n', nameKey: 'n' }, NOW, pass)).rejects.toThrow(broken.CalendarConfigError);
    await expect(broken.deleteType(CAL, 'T', '2026-11-12', NOW, pass)).rejects.toThrow(broken.CalendarConfigError);
    await expect(broken.listPatterns(CAL)).rejects.toThrow(broken.CalendarConfigError);
    const p = { patternId: 'P', weekday: 1, start: '08:00', end: '09:00', typeId: 'T', validFrom: '2026-11-01', validUntil: null };
    await expect(broken.createPattern(CAL, p, '2026-11-12', NOW, pass)).rejects.toThrow(broken.CalendarConfigError);
    await expect(broken.updatePattern(CAL, p, '2026-11-12', NOW, pass)).rejects.toThrow(broken.CalendarConfigError);
    await expect(broken.deletePattern(CAL, 'P', '2026-11-12', NOW, pass)).rejects.toThrow(broken.CalendarConfigError);
    expect(ddb.calls()).toHaveLength(0);
  });
});

describe('withCalendarLock', () => {
  const write = [{ Put: { TableName: TABLE, Item: { PK: 'X', SK: 'X' } } }];

  it('reads the lock with a consistent read', async () => {
    await db.withCalendarLock(CAL, async () => ({ write, result: 'done' }));
    expect(ddb.commandCalls(GetCommand)[0]!.args[0].input).toEqual({
      TableName: TABLE,
      Key: { PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' },
      ConsistentRead: true,
    });
  });

  it('creates the lock on first use, before the operation’s writes', async () => {
    const locked = await db.withCalendarLock(CAL, async () => ({ write, result: 'done' }));
    expect(locked).toEqual({ result: 'done', attempts: 1 });
    expect(transactions()).toEqual([
      {
        TransactItems: [
          {
            Update: {
              TableName: TABLE,
              Key: { PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' },
              UpdateExpression: 'SET #version = :next',
              ConditionExpression: 'attribute_not_exists(PK)',
              ExpressionAttributeNames: { '#version': 'version' },
              ExpressionAttributeValues: { ':next': 1 },
            },
          },
          ...write,
        ],
      },
    ]);
  });

  it('moves the version on by one if it is unchanged, on a later use', async () => {
    ddb.on(GetCommand, { Key: { PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' } }).resolves(lockItem(7));
    await db.withCalendarLock(CAL, async () => ({ write, result: 'done' }));
    expect(transactions()).toEqual([
      {
        TransactItems: [
          {
            Update: {
              TableName: TABLE,
              Key: { PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' },
              UpdateExpression: 'SET #version = :next',
              ConditionExpression: '#version = :current',
              ExpressionAttributeNames: { '#version': 'version' },
              ExpressionAttributeValues: { ':current': 7, ':next': 8 },
            },
          },
          ...write,
        ],
      },
    ]);
  });

  it('writes nothing when the operation stops after its checks', async () => {
    const attempt = vi.fn(async () => ({ write: null, result: 'type_name_exists' }));
    expect(await db.withCalendarLock(CAL, attempt)).toEqual({ result: 'type_name_exists', attempts: 1 });
    expect(transactions()).toHaveLength(0);
  });

  it('retries from the reads after the lock was taken twice, and reports 3 attempts', async () => {
    vi.useFakeTimers();
    ddb
      .on(GetCommand)
      .resolvesOnce(lockItem(1))
      .resolvesOnce(lockItem(2))
      .resolves(lockItem(3));
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).rejectsOnce(lockBusy()).resolves({});
    const attempt = vi.fn(async () => ({ write, result: 'done' }));

    const locked = db.withCalendarLock(CAL, attempt);
    await vi.runAllTimersAsync();

    expect(await locked).toEqual({ result: 'done', attempts: 3 });
    // Each attempt re-reads the lock and re-runs the operation's reads and checks.
    expect(attempt).toHaveBeenCalledTimes(3);
    expect(transactions().map((input) => input.TransactItems![0]!.Update!.ExpressionAttributeValues)).toEqual([
      { ':current': 1, ':next': 2 },
      { ':current': 2, ':next': 3 },
      { ':current': 3, ':next': 4 },
    ]);
  });

  it('gives up after 3 attempts with ConcurrentUpdateError, and makes no fourth', async () => {
    vi.useFakeTimers();
    ddb.on(TransactWriteCommand).rejects(lockBusy());

    const locked = db.withCalendarLock(CAL, async () => ({ write, result: 'done' }));
    const failed = expect(locked).rejects.toEqual(expect.objectContaining({ name: 'ConcurrentUpdateError', attempts: 3 }));
    await vi.runAllTimersAsync();
    await failed;

    await expect(locked).rejects.toBeInstanceOf(db.ConcurrentUpdateError);
    expect(transactions()).toHaveLength(3);
    expect(ddb.commandCalls(GetCommand)).toHaveLength(3);
  });

  it('also retries when real DynamoDB reports the lock item in another transaction', async () => {
    vi.useFakeTimers();
    ddb.on(TransactWriteCommand).rejectsOnce(cancelled('TransactionConflict', 'None')).resolves({});
    const locked = db.withCalendarLock(CAL, async () => ({ write, result: 'done' }));
    await vi.runAllTimersAsync();
    expect(await locked).toEqual({ result: 'done', attempts: 2 });
  });

  it('does not retry a condition that failed on another item', async () => {
    const otherItem = cancelled('None', 'ConditionalCheckFailed');
    ddb.on(TransactWriteCommand).rejects(otherItem);
    await expect(db.withCalendarLock(CAL, async () => ({ write, result: 'done' }))).rejects.toBe(otherItem);
    expect(transactions()).toHaveLength(1);
  });

  describe('a condition the plan names (onConditionFailed)', () => {
    const named = [...write, { ConditionCheck: { TableName: TABLE, Key: { PK: 'M', SK: 'M' }, ConditionExpression: 'attribute_not_exists(PK)' } }];
    const plan = async () => ({ write: named, result: 'done', onConditionFailed: { item: 1, result: 'refused' } });

    it('answers its result at once, without a retry, when that item’s condition fails (reason index item + 1)', async () => {
      ddb.on(TransactWriteCommand).rejects(cancelled('None', 'None', 'ConditionalCheckFailed'));
      expect(await db.withCalendarLock(CAL, plan)).toEqual({ result: 'refused', attempts: 1 });
      expect(transactions()).toHaveLength(1);
    });

    it('retries when the lock was lost too: the lock is looked at first', async () => {
      vi.useFakeTimers();
      ddb.on(TransactWriteCommand).rejectsOnce(cancelled('ConditionalCheckFailed', 'None', 'ConditionalCheckFailed')).resolves({});
      const locked = db.withCalendarLock(CAL, plan);
      await vi.runAllTimersAsync();
      expect(await locked).toEqual({ result: 'done', attempts: 2 });
    });

    it('throws a condition failure on another item', async () => {
      const other = cancelled('None', 'ConditionalCheckFailed', 'None');
      ddb.on(TransactWriteCommand).rejects(other);
      await expect(db.withCalendarLock(CAL, plan)).rejects.toBe(other);
    });

    it('throws any other failure', async () => {
      const throttled = Object.assign(new Error('Rate exceeded'), { name: 'ProvisionedThroughputExceededException' });
      ddb.on(TransactWriteCommand).rejects(throttled);
      await expect(db.withCalendarLock(CAL, plan)).rejects.toBe(throttled);
    });
  });

  it('does not retry a cancellation without reasons', async () => {
    const noReasons = new TransactionCanceledException({ message: 'cancelled', $metadata: {} });
    ddb.on(TransactWriteCommand).rejects(noReasons);
    await expect(db.withCalendarLock(CAL, async () => ({ write, result: 'done' }))).rejects.toBe(noReasons);
    expect(transactions()).toHaveLength(1);
  });

  it('does not retry a plain SDK error', async () => {
    const throttled = Object.assign(new Error('Rate exceeded'), { name: 'ProvisionedThroughputExceededException' });
    ddb.on(TransactWriteCommand).rejects(throttled);
    await expect(db.withCalendarLock(CAL, async () => ({ write, result: 'done' }))).rejects.toBe(throttled);
    expect(transactions()).toHaveLength(1);
  });

  it('does not retry when reading the lock fails', async () => {
    ddb.on(GetCommand).rejects(new Error('network down'));
    const attempt = vi.fn(async () => ({ write, result: 'done' }));
    await expect(db.withCalendarLock(CAL, attempt)).rejects.toThrow('network down');
    expect(attempt).not.toHaveBeenCalled();
  });

  it.each([
    { random: 0, waitMs: 50 },
    { random: 0.999999, waitMs: 150 },
  ])('waits $waitMs ms before the next attempt when the random source gives $random', async ({ random, waitMs }) => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(random);
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});

    const locked = db.withCalendarLock(CAL, async () => ({ write, result: 'done' }));
    await vi.advanceTimersByTimeAsync(waitMs - 1);
    expect(transactions()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(transactions()).toHaveLength(2);
    expect(await locked).toEqual({ result: 'done', attempts: 2 });
  });
});

describe('lockWaitMs', () => {
  it.each([
    [0, 50],
    [0.5, 100],
    [0.999999, 150],
  ])('maps the random value %d to %d ms', (random, ms) => {
    expect(db.lockWaitMs(() => random)).toBe(ms);
  });
});

// Test names: R-… rules are those of docs/SHARED_CALENDAR_SPEC.md.
describe('getSettings', () => {
  it('answers the defaults with no author until the first save (R-SET-01)', async () => {
    expect(await db.getSettings(CAL)).toEqual({
      timeZone: 'Europe/Rome',
      cancellationNoticeHours: 24,
      minBookingNoticeHours: 0,
      bookingHorizonDays: 56,
      maxFutureAppointmentsPerUser: null,
      updatedAt: null,
      updatedBy: null,
    });
    expect(ddb.commandCalls(GetCommand)[0]!.args[0].input).toEqual({
      TableName: TABLE,
      Key: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' },
      ConsistentRead: true,
    });
  });

  it('answers the saved item without its keys, with the zone of the configuration', async () => {
    ddb.on(GetCommand).resolves({
      Item: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS', ...VALUES, updatedAt: NOW, updatedBy: ADMIN },
    });
    expect(await db.getSettings(CAL)).toEqual({ timeZone: 'Europe/Rome', ...VALUES, updatedAt: NOW, updatedBy: ADMIN });
  });

  it('propagates a DynamoDB failure', async () => {
    ddb.on(GetCommand).rejects(new Error('network down'));
    await expect(db.getSettings(CAL)).rejects.toThrow('network down');
  });
});

describe('putSettings', () => {
  it('writes the settings item after the lock, and answers what it stored', async () => {
    const locked = await db.putSettings(CAL, VALUES, ADMIN, NOW);
    expect(locked).toEqual({
      result: { timeZone: 'Europe/Rome', ...VALUES, updatedAt: NOW, updatedBy: ADMIN },
      attempts: 1,
    });
    const items = transactions()[0]!.TransactItems!;
    expect(items).toHaveLength(2);
    expect(items[0]!.Update!.Key).toEqual({ PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' });
    // The time zone is a deployment parameter, never stored.
    expect(items[1]).toEqual({
      Put: { TableName: TABLE, Item: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS', ...VALUES, updatedAt: NOW, updatedBy: ADMIN } },
    });
  });

  it('stores an unlimited appointment count as null', async () => {
    await db.putSettings(CAL, { ...VALUES, maxFutureAppointmentsPerUser: null }, ADMIN, NOW);
    expect(transactions()[0]!.TransactItems![1]!.Put!.Item!.maxFutureAppointmentsPerUser).toBeNull();
  });

  it('throws ConcurrentUpdateError when the lock stays busy', async () => {
    vi.useFakeTimers();
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const locked = db.putSettings(CAL, VALUES, ADMIN, NOW);
    const failed = expect(locked).rejects.toBeInstanceOf(db.ConcurrentUpdateError);
    await vi.runAllTimersAsync();
    await failed;
  });
});

// ── Availability types ─────────────────────────────────────────────────────────────────────────

const STUDIO = '01JC0000000000000000000001';
const POOL = '01JC0000000000000000000002';
const NEW_ID = '01JC0000000000000000000009';
const EARLIER = '2026-11-01T08:00:00.000Z';

// A TYPE item without `capacity`, as written before the capacity existed: it reads as 1
// (docs/SHARED_CALENDAR_SPEC.md section 13.2). `capacity` gives it one.
const typeItem = (typeId: string, name: string, at = EARLIER, capacity?: number) => ({
  PK: 'CAL#00000000000000000000000000#TYPE',
  SK: typeId,
  name,
  nameKey: name.toLowerCase(),
  ...(capacity !== undefined && { capacity }),
  createdAt: at,
  updatedAt: at,
});
const queries = () => ddb.commandCalls(QueryCommand).map((call) => call.args[0].input);
const partitionQuery = (pk: string) => ({
  TableName: TABLE,
  KeyConditionExpression: 'PK = :pk',
  ExpressionAttributeValues: { ':pk': pk },
  ConsistentRead: true,
  ExclusiveStartKey: undefined,
});
const rangeQuery = (pk: string, from: string) => ({
  TableName: TABLE,
  KeyConditionExpression: 'PK = :pk AND SK >= :from',
  ExpressionAttributeValues: { ':pk': pk, ':from': from },
  ConsistentRead: true,
  ExclusiveStartKey: undefined,
});
const onTypes = (...items: object[]) =>
  ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#TYPE' } }).resolves({ Items: items });

// Test names: section numbers, R-… rules and decisions D… are those of
// docs/SHARED_CALENDAR_SPEC.md.
describe('listTypes', () => {
  it('reads the TYPE partition with one consistent query', async () => {
    await db.listTypes(CAL);
    expect(queries()).toEqual([partitionQuery('CAL#00000000000000000000000000#TYPE')]);
  });

  it('answers the types sorted by nameKey, without PK, SK or nameKey', async () => {
    onTypes(typeItem(STUDIO, 'Studio'), typeItem(POOL, 'alpha'), typeItem(NEW_ID, 'Beta'));
    expect(await db.listTypes(CAL)).toEqual([
      { typeId: POOL, name: 'alpha', capacity: 1, createdAt: EARLIER, updatedAt: EARLIER },
      { typeId: NEW_ID, name: 'Beta', capacity: 1, createdAt: EARLIER, updatedAt: EARLIER },
      { typeId: STUDIO, name: 'Studio', capacity: 1, createdAt: EARLIER, updatedAt: EARLIER },
    ]);
  });

  it('answers the stored capacity, and 1 for an item written without one (13.2)', async () => {
    onTypes(typeItem(POOL, 'Pool', EARLIER, 3), typeItem(STUDIO, 'Studio'));
    expect((await db.listTypes(CAL)).map((t) => [t.name, t.capacity])).toEqual([
      ['Pool', 3],
      ['Studio', 1],
    ]);
  });

  it('answers an empty list when there is no type (no Items in the answer)', async () => {
    ddb.on(QueryCommand).resolves({});
    expect(await db.listTypes(CAL)).toEqual([]);
  });

  it('follows LastEvaluatedKey to the last page', async () => {
    ddb
      .on(QueryCommand)
      .resolvesOnce({ Items: [typeItem(STUDIO, 'Studio')], LastEvaluatedKey: { PK: 'CAL#00000000000000000000000000#TYPE', SK: STUDIO } })
      .resolvesOnce({ Items: [typeItem(POOL, 'Pool')], LastEvaluatedKey: { PK: 'CAL#00000000000000000000000000#TYPE', SK: POOL } })
      .resolvesOnce({ Items: [] });
    expect((await db.listTypes(CAL)).map((t) => t.name)).toEqual(['Pool', 'Studio']);
    expect(queries().map((q) => q.ExclusiveStartKey)).toEqual([undefined, { PK: 'CAL#00000000000000000000000000#TYPE', SK: STUDIO }, { PK: 'CAL#00000000000000000000000000#TYPE', SK: POOL }]);
    expect(queries().every((q) => q.ConsistentRead === true)).toBe(true);
  });

  it('propagates a DynamoDB failure', async () => {
    ddb.on(QueryCommand).rejects(new Error('network down'));
    await expect(db.listTypes(CAL)).rejects.toThrow('network down');
  });
});

// Test names: section numbers, R-… rules and decisions D… are those of
// docs/SHARED_CALENDAR_SPEC.md.
describe('createType', () => {
  const studio = { typeId: NEW_ID, name: 'Studio', nameKey: 'studio' };

  it('reads the types after the lock, then writes the lock update and the whole TYPE item', async () => {
    const check = vi.fn(() => null);
    const locked = await db.createType(CAL, studio, NOW, check);
    expect(locked).toEqual({
      result: { ok: true, value: { typeId: NEW_ID, name: 'Studio', capacity: 1, createdAt: NOW, updatedAt: NOW } },
      attempts: 1,
    });
    // Lock first, then the types (inside the attempt).
    expect(ddb.calls().map((call) => call.args[0].constructor.name)).toEqual(['GetCommand', 'QueryCommand', 'TransactWriteCommand']);
    expect(queries()).toEqual([partitionQuery('CAL#00000000000000000000000000#TYPE')]);
    const items = transactions()[0]!.TransactItems!;
    expect(items).toHaveLength(2);
    expect(items[0]!.Update!.Key).toEqual({ PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' });
    expect(items[1]).toEqual({
      Put: {
        TableName: TABLE,
        Item: { PK: 'CAL#00000000000000000000000000#TYPE', SK: NEW_ID, name: 'Studio', nameKey: 'studio', capacity: 1, createdAt: NOW, updatedAt: NOW },
      },
    });
  });

  it('writes and answers the capacity given (R-TYPE-05)', async () => {
    const locked = await db.createType(CAL, { ...studio, capacity: 3 }, NOW, () => null);
    expect(locked.result).toEqual({ ok: true, value: { typeId: NEW_ID, name: 'Studio', capacity: 3, createdAt: NOW, updatedAt: NOW } });
    expect(transactions()[0]!.TransactItems![1]!.Put!.Item).toMatchObject({ capacity: 3 });
  });

  it('gives the check every type read inside the attempt, with its nameKey', async () => {
    onTypes(typeItem(POOL, 'Pool'));
    const check = vi.fn(() => null);
    await db.createType(CAL, studio, NOW, check);
    expect(check).toHaveBeenCalledWith([{ typeId: POOL, name: 'Pool', nameKey: 'pool', capacity: 1, createdAt: EARLIER, updatedAt: EARLIER }]);
  });

  it('writes nothing when the check refuses', async () => {
    const locked = await db.createType(CAL, studio, NOW, () => ({ error: 'limit_reached' as const }));
    expect(locked).toEqual({ result: { ok: false, error: 'limit_reached' }, attempts: 1 });
    expect(transactions()).toHaveLength(0);
  });

  it('re-reads the types on a retry: a name taken in between is refused, not duplicated', async () => {
    vi.useFakeTimers();
    ddb
      .on(QueryCommand)
      .resolvesOnce({ Items: [] })
      .resolves({ Items: [typeItem(POOL, 'STUDIO')] });
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});
    // The real rule, as the handler passes it.
    const { checkTypeName } = await import('../../../src/lib/calendarRules');
    const check = vi.fn((types: { typeId: string; nameKey: string }[]) => checkTypeName('Studio', types));

    const pending = db.createType(CAL, studio, NOW, check);
    await vi.runAllTimersAsync();

    expect(await pending).toEqual({ result: { ok: false, error: 'type_name_exists' }, attempts: 2 });
    expect(check).toHaveBeenCalledTimes(2);
    expect(queries()).toHaveLength(2);
    // The first transaction lost the lock; no second one was sent.
    expect(transactions()).toHaveLength(1);
  });

  it('writes the same typeId on every attempt', async () => {
    vi.useFakeTimers();
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});
    const pending = db.createType(CAL, studio, NOW, () => null);
    await vi.runAllTimersAsync();
    await pending;
    expect(transactions().map((t) => t.TransactItems![1]!.Put!.Item!.SK)).toEqual([NEW_ID, NEW_ID]);
  });
});

// Test names: section numbers, R-… rules and decisions D… are those of
// docs/SHARED_CALENDAR_SPEC.md.
describe('renameType', () => {
  const rename = { name: 'Gym', nameKey: 'gym' };

  it('writes the whole item again with the new name, keeping createdAt', async () => {
    onTypes(typeItem(STUDIO, 'Studio'), typeItem(POOL, 'Pool'));
    const check = vi.fn(() => null);
    const locked = await db.renameType(CAL, STUDIO, rename, NOW, check);
    expect(locked).toEqual({
      result: { ok: true, value: { typeId: STUDIO, name: 'Gym', capacity: 1, createdAt: EARLIER, updatedAt: NOW } },
      attempts: 1,
    });
    expect(queries()).toEqual([partitionQuery('CAL#00000000000000000000000000#TYPE')]);
    expect(check).toHaveBeenCalledWith([
      { typeId: STUDIO, name: 'Studio', nameKey: 'studio', capacity: 1, createdAt: EARLIER, updatedAt: EARLIER },
      { typeId: POOL, name: 'Pool', nameKey: 'pool', capacity: 1, createdAt: EARLIER, updatedAt: EARLIER },
    ]);
    // An item written without a capacity, edited without one, is written again without one.
    const items = transactions()[0]!.TransactItems!;
    expect(items).toHaveLength(2);
    expect(items[1]).toEqual({
      Put: { TableName: TABLE, Item: { PK: 'CAL#00000000000000000000000000#TYPE', SK: STUDIO, name: 'Gym', nameKey: 'gym', createdAt: EARLIER, updatedAt: NOW } },
    });
  });

  it('keeps the stored capacity when the edit has none (11.4)', async () => {
    onTypes(typeItem(STUDIO, 'Studio', EARLIER, 3));
    const locked = await db.renameType(CAL, STUDIO, rename, NOW, () => null);
    expect(locked.result).toEqual({ ok: true, value: { typeId: STUDIO, name: 'Gym', capacity: 3, createdAt: EARLIER, updatedAt: NOW } });
    expect(transactions()[0]!.TransactItems![1]!.Put!.Item).toEqual({
      PK: 'CAL#00000000000000000000000000#TYPE',
      SK: STUDIO,
      name: 'Gym',
      nameKey: 'gym',
      capacity: 3,
      createdAt: EARLIER,
      updatedAt: NOW,
    });
  });

  it('writes the capacity of the edit, also on an item that had none, and also lowered (R-TYPE-05, D28)', async () => {
    onTypes(typeItem(STUDIO, 'Studio'), typeItem(POOL, 'Pool', EARLIER, 5));
    const first = await db.renameType(CAL, STUDIO, { ...rename, capacity: 4 }, NOW, () => null);
    expect(first.result).toMatchObject({ ok: true, value: { capacity: 4 } });
    const second = await db.renameType(CAL, POOL, { name: 'Pool', nameKey: 'pool', capacity: 2 }, NOW, () => null);
    expect(second.result).toMatchObject({ ok: true, value: { capacity: 2 } });
    expect(transactions().map((t) => t.TransactItems![1]!.Put!.Item!.capacity)).toEqual([4, 2]);
    // Only the TYPE item and the lock: no appointment is touched.
    expect(transactions().every((t) => t.TransactItems!.length === 2)).toBe(true);
  });

  it('answers type_not_found, without calling the check or writing, when the type is not there', async () => {
    onTypes(typeItem(POOL, 'Pool'));
    const check = vi.fn(() => null);
    expect(await db.renameType(CAL, STUDIO, rename, NOW, check)).toEqual({ result: { ok: false, error: 'type_not_found' }, attempts: 1 });
    expect(check).not.toHaveBeenCalled();
    expect(transactions()).toHaveLength(0);
  });

  it('writes nothing when the check refuses', async () => {
    onTypes(typeItem(STUDIO, 'Studio'), typeItem(POOL, 'Pool'));
    const locked = await db.renameType(CAL, STUDIO, { name: 'pool', nameKey: 'pool' }, NOW, () => ({ error: 'type_name_exists' as const }));
    expect(locked).toEqual({ result: { ok: false, error: 'type_name_exists' }, attempts: 1 });
    expect(transactions()).toHaveLength(0);
  });

  it('answers type_not_found on a retry if the type was deleted in between', async () => {
    vi.useFakeTimers();
    ddb
      .on(QueryCommand)
      .resolvesOnce({ Items: [typeItem(STUDIO, 'Studio')] })
      .resolves({ Items: [] });
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});
    const pending = db.renameType(CAL, STUDIO, rename, NOW, () => null);
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ result: { ok: false, error: 'type_not_found' }, attempts: 2 });
    expect(transactions()).toHaveLength(1);
  });
});

// The availability state every check of a locked attempt reads (deleteType, the pattern writes).
describe('the state read inside a locked attempt', () => {
  // 23:30 UTC is already the next day in Europe/Rome (UTC+1 in November): "today" is the local date.
  const LATE = '2026-11-16T23:30:00.000Z';
  const TODAY = localDateOf(LATE, 'Europe/Rome');

  beforeEach(() => {
    onTypes(typeItem(STUDIO, 'Studio'));
  });

  it('computes today in the calendar zone across midnight UTC', () => {
    expect(TODAY).toBe('2026-11-17');
  });

  it('runs five consistent queries: types and patterns whole, overrides and windows from today, appointments from now − 24 h', async () => {
    await db.deleteType(CAL, STUDIO, TODAY, LATE, () => null);
    expect(ddb.commandCalls(GetCommand).map((call) => call.args[0].input)).toEqual([
      { TableName: TABLE, Key: { PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' }, ConsistentRead: true },
    ]);
    expect(queries()).toEqual([
      partitionQuery('CAL#00000000000000000000000000#TYPE'),
      partitionQuery('CAL#00000000000000000000000000#PATTERN'),
      rangeQuery('CAL#00000000000000000000000000#OVERRIDE', '2026-11-17'),
      // A window's SK is <date>#<windowId>: every one dated today or later sorts at or after today.
      rangeQuery('CAL#00000000000000000000000000#WINDOW', '2026-11-17'),
      rangeQuery('CAL#00000000000000000000000000#APPT', '2026-11-15T23:30:00.000Z'),
    ]);
  });

  it('maps only the fields the rules read: ids from the SK, an override’s date from its SK', async () => {
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#PATTERN' } }).resolves({
      Items: [
        { PK: 'CAL#00000000000000000000000000#PATTERN', SK: 'P1', weekday: 1, start: '08:00', end: '12:00', typeId: STUDIO, validFrom: '2026-01-01', validUntil: '2026-02-01', createdAt: EARLIER, updatedAt: EARLIER },
        { PK: 'CAL#00000000000000000000000000#PATTERN', SK: 'P2', weekday: 2, start: '08:00', end: '12:00', typeId: STUDIO, validFrom: '2026-01-01', validUntil: null, createdAt: EARLIER, updatedAt: EARLIER },
      ],
    });
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#OVERRIDE' } }).resolves({
      Items: [
        { PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: '2026-11-20', windows: [{ start: '09:00', end: '10:00', typeId: POOL }], updatedAt: EARLIER },
        { PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: '2026-11-21', updatedAt: EARLIER },
      ],
    });
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#WINDOW' } }).resolves({
      Items: [{ PK: 'CAL#00000000000000000000000000#WINDOW', SK: '2026-11-18#W1', date: '2026-11-18', start: '09:00', end: '10:00', typeId: STUDIO, createdAt: EARLIER }],
    });
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#APPT' } }).resolves({
      Items: [
        {
          PK: 'CAL#00000000000000000000000000#APPT',
          SK: '2026-11-18T08:00:00.000Z#A1',
          userId: 'sub-alice',
          start: '2026-11-18T08:00:00.000Z',
          end: '2026-11-18T09:00:00.000Z',
          date: '2026-11-18',
          typeId: STUDIO,
          status: 'booked',
          note: 'private',
        },
      ],
    });
    const check = vi.fn(() => null);
    await db.deleteType(CAL, STUDIO, TODAY, LATE, check);
    expect(check).toHaveBeenCalledWith({
      types: [{ typeId: STUDIO, name: 'Studio', nameKey: 'studio', capacity: 1, createdAt: EARLIER, updatedAt: EARLIER }],
      patterns: [
        { patternId: 'P1', weekday: 1, start: '08:00', end: '12:00', typeId: STUDIO, validFrom: '2026-01-01', validUntil: '2026-02-01', createdAt: EARLIER, updatedAt: EARLIER },
        { patternId: 'P2', weekday: 2, start: '08:00', end: '12:00', typeId: STUDIO, validFrom: '2026-01-01', validUntil: null, createdAt: EARLIER, updatedAt: EARLIER },
      ],
      overrides: [
        { date: '2026-11-20', windows: [{ start: '09:00', end: '10:00', typeId: POOL }] },
        { date: '2026-11-21', windows: [] },
      ],
      oneOffs: [{ windowId: 'W1', date: '2026-11-18', start: '09:00', end: '10:00', typeId: STUDIO }],
      // No note: the rules never read it.
      appointments: [
        {
          appointmentId: 'A1',
          userId: 'sub-alice',
          start: '2026-11-18T08:00:00.000Z',
          end: '2026-11-18T09:00:00.000Z',
          date: '2026-11-18',
          typeId: STUDIO,
          status: 'booked',
        },
      ],
    });
  });

  it('reads a pattern stored without validUntil as open-ended', async () => {
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#PATTERN' } }).resolves({
      Items: [{ PK: 'CAL#00000000000000000000000000#PATTERN', SK: 'P1', weekday: 1, start: '08:00', end: '12:00', typeId: STUDIO, validFrom: '2026-01-01' }],
    });
    const check = vi.fn(() => null);
    await db.deleteType(CAL, STUDIO, TODAY, LATE, check);
    expect(check).toHaveBeenCalledWith(expect.objectContaining({ patterns: [expect.objectContaining({ validUntil: null })] }));
  });

  it('follows LastEvaluatedKey on every query', async () => {
    ddb
      .on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#APPT' } })
      .resolvesOnce({ Items: [{ PK: 'CAL#00000000000000000000000000#APPT', SK: 'a#1', typeId: POOL, status: 'booked', end: LATE }], LastEvaluatedKey: { PK: 'CAL#00000000000000000000000000#APPT', SK: 'a#1' } })
      .resolvesOnce({ Items: [{ PK: 'CAL#00000000000000000000000000#APPT', SK: 'b#2', typeId: STUDIO, status: 'booked', end: LATE }] });
    const check = vi.fn(() => null);
    await db.deleteType(CAL, STUDIO, TODAY, LATE, check);
    expect(check).toHaveBeenCalledWith(
      expect.objectContaining({ appointments: [expect.objectContaining({ appointmentId: '1' }), expect.objectContaining({ appointmentId: '2' })] }),
    );
    expect(queries().filter((q) => q.ExpressionAttributeValues![':pk'] === 'CAL#00000000000000000000000000#APPT').map((q) => q.ExclusiveStartKey)).toEqual([
      undefined,
      { PK: 'CAL#00000000000000000000000000#APPT', SK: 'a#1' },
    ]);
  });
});

describe('deleteType', () => {
  const TODAY = '2026-11-16';

  beforeEach(() => {
    onTypes(typeItem(STUDIO, 'Studio'));
  });

  it('deletes the TYPE item after the lock, with no condition', async () => {
    const locked = await db.deleteType(CAL, STUDIO, TODAY, NOW, () => null);
    expect(locked).toEqual({ result: { ok: true, value: null }, attempts: 1 });
    const items = transactions()[0]!.TransactItems!;
    expect(items).toHaveLength(2);
    expect(items[0]!.Update!.Key).toEqual({ PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' });
    // No condition: the lock already serializes every calendar write.
    expect(items[1]).toEqual({ Delete: { TableName: TABLE, Key: { PK: 'CAL#00000000000000000000000000#TYPE', SK: STUDIO } } });
  });

  it('answers type_not_found, without calling the check or writing, when the type is not there', async () => {
    const check = vi.fn(() => null);
    expect(await db.deleteType(CAL, POOL, TODAY, NOW, check)).toEqual({ result: { ok: false, error: 'type_not_found' }, attempts: 1 });
    expect(check).not.toHaveBeenCalled();
    expect(transactions()).toHaveLength(0);
  });

  it('writes nothing when the check refuses', async () => {
    const locked = await db.deleteType(CAL, STUDIO, TODAY, NOW, () => ({ error: 'type_in_use' as const }));
    expect(locked).toEqual({ result: { ok: false, error: 'type_in_use' }, attempts: 1 });
    expect(transactions()).toHaveLength(0);
  });

  it('re-reads the state on a retry', async () => {
    vi.useFakeTimers();
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});
    ddb
      .on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#PATTERN' } })
      .resolvesOnce({ Items: [] })
      .resolves({ Items: [{ PK: 'CAL#00000000000000000000000000#PATTERN', SK: 'P1', typeId: STUDIO }] });
    const check = vi.fn((refs: { patterns: readonly { typeId: string }[] }) =>
      refs.patterns.length > 0 ? { error: 'type_in_use' as const } : null,
    );
    const pending = db.deleteType(CAL, STUDIO, TODAY, NOW, check);
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ result: { ok: false, error: 'type_in_use' }, attempts: 2 });
    expect(check).toHaveBeenCalledTimes(2);
    expect(transactions()).toHaveLength(1);
  });
});

// ── Weekly patterns ────────────────────────────────────────────────────────────────────────────

const P1 = '01JC00000000000000000000P1';
const P2 = '01JC00000000000000000000P2';
const P3 = '01JC00000000000000000000P3';
const fields = { weekday: 1, start: '08:00', end: '12:00', typeId: STUDIO, validFrom: '2026-11-01', validUntil: null };
const patternItem = (patternId: string, more: Record<string, unknown> = {}) => ({
  PK: 'CAL#00000000000000000000000000#PATTERN',
  SK: patternId,
  ...fields,
  createdAt: EARLIER,
  updatedAt: EARLIER,
  ...more,
});
const onPatterns = (...items: object[]) =>
  ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#PATTERN' } }).resolves({ Items: items });

describe('listPatterns', () => {
  it('reads the PATTERN partition with one consistent query', async () => {
    await db.listPatterns(CAL);
    expect(queries()).toEqual([partitionQuery('CAL#00000000000000000000000000#PATTERN')]);
  });

  it('answers the patterns by weekday, then start, then validity and id, without PK and SK', async () => {
    onPatterns(
      patternItem(P3, { weekday: 2, start: '07:00', end: '08:00' }),
      patternItem(P2, { start: '12:00', end: '13:00' }),
      patternItem('01JC00000000000000000000P5', { start: '07:00', end: '08:00', validFrom: '2027-01-01' }),
      patternItem('01JC00000000000000000000P4', { start: '07:00', end: '08:00', validFrom: '2026-01-01', validUntil: '2026-06-30' }),
      patternItem('01JC00000000000000000000P6', { start: '07:00', end: '08:00', validFrom: '2026-01-01', validUntil: '2026-06-30' }),
    );
    const listed = await db.listPatterns(CAL);
    expect(listed.map((p) => p.patternId)).toEqual([
      '01JC00000000000000000000P4',
      '01JC00000000000000000000P6',
      '01JC00000000000000000000P5',
      P2,
      P3,
    ]);
    expect(listed[3]).toEqual({ patternId: P2, ...fields, start: '12:00', end: '13:00', createdAt: EARLIER, updatedAt: EARLIER });
  });
});

describe('createPattern', () => {
  const TODAY = '2026-11-12';

  it('reads the state after the lock, then writes the lock update and the whole PATTERN item', async () => {
    const check = vi.fn(() => null);
    const locked = await db.createPattern(CAL, { patternId: P1, ...fields }, TODAY, NOW, check);
    expect(locked).toEqual({ result: { ok: true, value: { patternId: P1, ...fields, createdAt: NOW, updatedAt: NOW } }, attempts: 1 });
    expect(check).toHaveBeenCalledTimes(1);
    expect(queries().map((q) => q.ExpressionAttributeValues![':pk'])).toEqual(['CAL#00000000000000000000000000#TYPE', 'CAL#00000000000000000000000000#PATTERN', 'CAL#00000000000000000000000000#OVERRIDE', 'CAL#00000000000000000000000000#WINDOW', 'CAL#00000000000000000000000000#APPT']);
    const items = transactions()[0]!.TransactItems!;
    expect(items).toHaveLength(2);
    expect(items[0]!.Update!.Key).toEqual({ PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' });
    // validUntil null is stored as null: the item always has every field of 13.2.
    expect(items[1]).toEqual({
      Put: { TableName: TABLE, Item: { PK: 'CAL#00000000000000000000000000#PATTERN', SK: P1, ...fields, createdAt: NOW, updatedAt: NOW } },
    });
  });

  it('writes nothing and passes the check’s message and conflicts on when it refuses', async () => {
    const conflicts = [{ appointmentId: 'A1', userId: 'sub-alice', start: NOW, end: NOW }];
    const refusal = { error: 'availability_conflict' as const, message: '1 appointment would fall outside the availability', conflicts };
    const locked = await db.createPattern(CAL, { patternId: P1, ...fields }, TODAY, NOW, () => refusal);
    expect(locked).toEqual({ result: { ok: false, ...refusal }, attempts: 1 });
    expect(transactions()).toHaveLength(0);
  });

  it('re-reads the state on a retry: a clash made in between is refused, and the same id is written otherwise', async () => {
    vi.useFakeTimers();
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});
    const check = vi.fn((state: { patterns: readonly unknown[] }) => (state.patterns.length > 0 ? { error: 'availability_overlap' as const } : null));
    ddb
      .on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#PATTERN' } })
      .resolvesOnce({ Items: [] })
      .resolves({ Items: [patternItem(P2)] });
    const pending = db.createPattern(CAL, { patternId: P1, ...fields }, TODAY, NOW, check);
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ result: { ok: false, error: 'availability_overlap' }, attempts: 2 });
    expect(check).toHaveBeenCalledTimes(2);
    expect(transactions()).toHaveLength(1);
  });
});

describe('updatePattern', () => {
  const TODAY = '2026-11-12';
  const changed = { ...fields, start: '07:00', typeId: POOL, validUntil: '2026-12-31' };

  it('writes the whole item again, keeping createdAt', async () => {
    onPatterns(patternItem(P1), patternItem(P2, { weekday: 2 }));
    const check = vi.fn(() => null);
    const locked = await db.updatePattern(CAL, { patternId: P1, ...changed }, TODAY, NOW, check);
    expect(locked).toEqual({
      result: { ok: true, value: { patternId: P1, ...changed, createdAt: EARLIER, updatedAt: NOW } },
      attempts: 1,
    });
    expect(transactions()[0]!.TransactItems![1]).toEqual({
      Put: { TableName: TABLE, Item: { PK: 'CAL#00000000000000000000000000#PATTERN', SK: P1, ...changed, createdAt: EARLIER, updatedAt: NOW } },
    });
  });

  it('answers pattern_not_found, without calling the check or writing, when the pattern is not there', async () => {
    onPatterns(patternItem(P2));
    const check = vi.fn(() => null);
    expect(await db.updatePattern(CAL, { patternId: P1, ...changed }, TODAY, NOW, check)).toEqual({
      result: { ok: false, error: 'pattern_not_found' },
      attempts: 1,
    });
    expect(check).not.toHaveBeenCalled();
    expect(transactions()).toHaveLength(0);
  });

  it('writes nothing when the check refuses', async () => {
    onPatterns(patternItem(P1));
    const refusal = { error: 'availability_overlap' as const, message: 'On 2026-11-16 …' };
    expect(await db.updatePattern(CAL, { patternId: P1, ...changed }, TODAY, NOW, () => refusal)).toEqual({
      result: { ok: false, ...refusal },
      attempts: 1,
    });
    expect(transactions()).toHaveLength(0);
  });
});

describe('deletePattern', () => {
  const TODAY = '2026-11-12';

  it('deletes the PATTERN item after the lock, with no condition', async () => {
    onPatterns(patternItem(P1));
    expect(await db.deletePattern(CAL, P1, TODAY, NOW, () => null)).toEqual({ result: { ok: true, value: null }, attempts: 1 });
    const items = transactions()[0]!.TransactItems!;
    expect(items).toHaveLength(2);
    expect(items[1]).toEqual({ Delete: { TableName: TABLE, Key: { PK: 'CAL#00000000000000000000000000#PATTERN', SK: P1 } } });
  });

  it('answers pattern_not_found when the pattern is not there', async () => {
    const check = vi.fn(() => null);
    expect(await db.deletePattern(CAL, P1, TODAY, NOW, check)).toEqual({ result: { ok: false, error: 'pattern_not_found' }, attempts: 1 });
    expect(check).not.toHaveBeenCalled();
    expect(transactions()).toHaveLength(0);
  });

  it('writes nothing when the check refuses', async () => {
    onPatterns(patternItem(P1));
    const refusal = { error: 'availability_conflict' as const, message: '1 appointment would fall outside the availability', conflicts: [] };
    expect(await db.deletePattern(CAL, P1, TODAY, NOW, () => refusal)).toEqual({ result: { ok: false, ...refusal }, attempts: 1 });
    expect(transactions()).toHaveLength(0);
  });
});

// ── Date overrides and one-off windows ─────────────────────────────────────────────────────────

const W1 = '01JC00000000000000000000W1';
const W2 = '01JC00000000000000000000W2';
const windowItem = (windowId: string, date: string, more: Record<string, unknown> = {}) => ({
  PK: 'CAL#00000000000000000000000000#WINDOW',
  SK: `${date}#${windowId}`,
  date,
  start: '12:00',
  end: '13:00',
  typeId: STUDIO,
  createdAt: EARLIER,
  createdBy: ADMIN,
  ...more,
});
const onPartition = (pk: string, ...items: object[]) =>
  ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': pk } }).resolves({ Items: items });

// Test names: R-… rules are those of docs/SHARED_CALENDAR_SPEC.md.
describe('setOverride', () => {
  const TODAY = '2026-11-12';
  const DATE = '2026-11-16';
  const studio = { start: '09:00', end: '12:00', typeId: STUDIO };
  const pool = { start: '14:00', end: '18:00', typeId: POOL };

  it('reads the state after the lock, then puts the whole OVERRIDE item with updatedBy, windows sorted by start', async () => {
    const check = vi.fn(() => null);
    const locked = await db.setOverride(CAL, DATE, [pool, studio], ADMIN, TODAY, NOW, check);
    // The answer has no updatedBy (docs/SHARED_CALENDAR_SPEC.md section 11.5).
    expect(locked).toEqual({ result: { ok: true, value: { date: DATE, windows: [studio, pool], updatedAt: NOW } }, attempts: 1 });
    expect(check).toHaveBeenCalledTimes(1);
    expect(queries().map((q) => q.ExpressionAttributeValues![':pk'])).toEqual(['CAL#00000000000000000000000000#TYPE', 'CAL#00000000000000000000000000#PATTERN', 'CAL#00000000000000000000000000#OVERRIDE', 'CAL#00000000000000000000000000#WINDOW', 'CAL#00000000000000000000000000#APPT']);
    const items = transactions()[0]!.TransactItems!;
    expect(items).toHaveLength(2);
    expect(items[0]!.Update!.Key).toEqual({ PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' });
    expect(items[1]).toEqual({
      Put: { TableName: TABLE, Item: { PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: DATE, windows: [studio, pool], updatedAt: NOW, updatedBy: ADMIN } },
    });
  });

  it('stores an empty list for a closed day, and picks only the actor’s and the windows’ own fields', async () => {
    await db.setOverride(CAL, DATE, [], { ...ADMIN, extra: 'x' } as unknown as typeof ADMIN, TODAY, NOW, () => null);
    expect(transactions()[0]!.TransactItems![1]!.Put!.Item).toEqual({ PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: DATE, windows: [], updatedAt: NOW, updatedBy: ADMIN });
    await db.setOverride(CAL, DATE, [{ ...studio, extra: 'x' } as unknown as typeof studio], ADMIN, TODAY, NOW, () => null);
    expect(transactions()[1]!.TransactItems![1]!.Put!.Item!.windows).toEqual([studio]);
  });

  it('replaces an existing override with the same Put (R-OVR-02)', async () => {
    onPartition('CAL#00000000000000000000000000#OVERRIDE', { PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: DATE, windows: [pool], updatedAt: EARLIER, updatedBy: ADMIN });
    const check = vi.fn(() => null);
    await db.setOverride(CAL, DATE, [studio], ADMIN, TODAY, NOW, check);
    expect(check).toHaveBeenCalledWith(expect.objectContaining({ overrides: [{ date: DATE, windows: [pool] }] }));
    expect(transactions()[0]!.TransactItems![1]!.Put!.Item).toEqual({ PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: DATE, windows: [studio], updatedAt: NOW, updatedBy: ADMIN });
  });

  it('writes nothing and passes the check’s refusal on', async () => {
    const conflicts = [{ appointmentId: 'A1', userId: 'sub-alice', start: NOW, end: NOW }];
    const refusal = { error: 'availability_conflict' as const, message: '1 appointment would fall outside the availability', conflicts };
    expect(await db.setOverride(CAL, DATE, [], ADMIN, TODAY, NOW, () => refusal)).toEqual({ result: { ok: false, ...refusal }, attempts: 1 });
    expect(transactions()).toHaveLength(0);
  });

  it('re-reads and re-checks on a retry: a one-off window created in between is seen', async () => {
    vi.useFakeTimers();
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});
    ddb
      .on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#WINDOW' } })
      .resolvesOnce({ Items: [] })
      .resolves({ Items: [windowItem(W1, DATE, { start: '10:00', end: '11:00' })] });
    const check = vi.fn((state: { oneOffs: readonly unknown[] }) => (state.oneOffs.length > 0 ? { error: 'availability_overlap' as const } : null));
    const pending = db.setOverride(CAL, DATE, [studio], ADMIN, TODAY, NOW, check);
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ result: { ok: false, error: 'availability_overlap' }, attempts: 2 });
    expect(check).toHaveBeenCalledTimes(2);
    expect(transactions()).toHaveLength(1);
  });
});

describe('deleteOverride', () => {
  const TODAY = '2026-11-12';
  const DATE = '2026-11-16';

  it('deletes the OVERRIDE item after the lock, with no condition', async () => {
    onPartition('CAL#00000000000000000000000000#OVERRIDE', { PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: DATE, windows: [], updatedAt: EARLIER, updatedBy: ADMIN });
    const check = vi.fn(() => null);
    expect(await db.deleteOverride(CAL, DATE, TODAY, NOW, check)).toEqual({ result: { ok: true, value: null }, attempts: 1 });
    expect(check).toHaveBeenCalledTimes(1);
    const items = transactions()[0]!.TransactItems!;
    expect(items).toHaveLength(2);
    expect(items[0]!.Update!.Key).toEqual({ PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' });
    expect(items[1]).toEqual({ Delete: { TableName: TABLE, Key: { PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: DATE } } });
  });

  it('answers override_not_found, without calling the check or writing, when the date has none', async () => {
    onPartition('CAL#00000000000000000000000000#OVERRIDE', { PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: '2026-11-23', windows: [], updatedAt: EARLIER });
    const check = vi.fn(() => null);
    expect(await db.deleteOverride(CAL, DATE, TODAY, NOW, check)).toEqual({ result: { ok: false, error: 'override_not_found' }, attempts: 1 });
    expect(check).not.toHaveBeenCalled();
    expect(transactions()).toHaveLength(0);
  });

  it('writes nothing when the check refuses', async () => {
    onPartition('CAL#00000000000000000000000000#OVERRIDE', { PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: DATE, windows: [], updatedAt: EARLIER });
    const refusal = { error: 'availability_overlap' as const, message: 'On 2026-11-16 …' };
    expect(await db.deleteOverride(CAL, DATE, TODAY, NOW, () => refusal)).toEqual({ result: { ok: false, ...refusal }, attempts: 1 });
    expect(transactions()).toHaveLength(0);
  });

  it('re-reads on a retry: an override deleted in between answers override_not_found', async () => {
    vi.useFakeTimers();
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});
    ddb
      .on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#OVERRIDE' } })
      .resolvesOnce({ Items: [{ PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: DATE, windows: [], updatedAt: EARLIER }] })
      .resolves({ Items: [] });
    const pending = db.deleteOverride(CAL, DATE, TODAY, NOW, () => null);
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ result: { ok: false, error: 'override_not_found' }, attempts: 2 });
    expect(transactions()).toHaveLength(1);
  });
});

describe('createOneOffWindow', () => {
  const TODAY = '2026-11-12';
  const window = { windowId: W1, date: '2026-11-16', start: '12:00', end: '13:00', typeId: STUDIO };

  it('reads the state after the lock, then puts the WINDOW item <date>#<windowId> with createdBy', async () => {
    const check = vi.fn(() => null);
    const locked = await db.createOneOffWindow(CAL, window, ADMIN, TODAY, NOW, check);
    // The answer has no createdBy (docs/SHARED_CALENDAR_SPEC.md section 11.5).
    expect(locked).toEqual({ result: { ok: true, value: { ...window, createdAt: NOW } }, attempts: 1 });
    expect(check).toHaveBeenCalledTimes(1);
    expect(queries().map((q) => q.ExpressionAttributeValues![':pk'])).toEqual(['CAL#00000000000000000000000000#TYPE', 'CAL#00000000000000000000000000#PATTERN', 'CAL#00000000000000000000000000#OVERRIDE', 'CAL#00000000000000000000000000#WINDOW', 'CAL#00000000000000000000000000#APPT']);
    const items = transactions()[0]!.TransactItems!;
    expect(items).toHaveLength(2);
    expect(items[0]!.Update!.Key).toEqual({ PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' });
    expect(items[1]).toEqual({
      Put: {
        TableName: TABLE,
        Item: { PK: 'CAL#00000000000000000000000000#WINDOW', SK: `2026-11-16#${W1}`, date: '2026-11-16', start: '12:00', end: '13:00', typeId: STUDIO, createdAt: NOW, createdBy: ADMIN },
      },
    });
  });

  it('writes nothing when the check refuses', async () => {
    expect(await db.createOneOffWindow(CAL, window, ADMIN, TODAY, NOW, () => ({ error: 'limit_reached' as const }))).toEqual({
      result: { ok: false, error: 'limit_reached' },
      attempts: 1,
    });
    expect(transactions()).toHaveLength(0);
  });

  it('re-reads on a retry and writes the same id', async () => {
    vi.useFakeTimers();
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});
    const check = vi.fn(() => null);
    const pending = db.createOneOffWindow(CAL, window, ADMIN, TODAY, NOW, check);
    await vi.runAllTimersAsync();
    expect((await pending).attempts).toBe(2);
    expect(check).toHaveBeenCalledTimes(2);
    expect(transactions().map((t) => t.TransactItems![1]!.Put!.Item!.SK)).toEqual([`2026-11-16#${W1}`, `2026-11-16#${W1}`]);
  });
});

describe('deleteOneOffWindow', () => {
  const TODAY = '2026-11-12';

  it('finds the window among those from today on and deletes its item, with one read of the state', async () => {
    onPartition('CAL#00000000000000000000000000#WINDOW', windowItem(W2, '2026-11-12'), windowItem(W1, '2026-11-16'));
    const check = vi.fn(() => null);
    expect(await db.deleteOneOffWindow(CAL, W1, TODAY, NOW, check)).toEqual({ result: { ok: true, value: null }, attempts: 1 });
    expect(check).toHaveBeenCalledTimes(1);
    expect(queries().filter((q) => q.ExpressionAttributeValues![':pk'] === 'CAL#00000000000000000000000000#WINDOW')).toEqual([rangeQuery('CAL#00000000000000000000000000#WINDOW', TODAY)]);
    const items = transactions()[0]!.TransactItems!;
    expect(items).toHaveLength(2);
    expect(items[0]!.Update!.Key).toEqual({ PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' });
    expect(items[1]).toEqual({ Delete: { TableName: TABLE, Key: { PK: 'CAL#00000000000000000000000000#WINDOW', SK: `2026-11-16#${W1}` } } });
  });

  it('accepts a window dated today', async () => {
    onPartition('CAL#00000000000000000000000000#WINDOW', windowItem(W1, TODAY));
    expect((await db.deleteOneOffWindow(CAL, W1, TODAY, NOW, () => null)).result).toEqual({ ok: true, value: null });
  });

  it('answers date_in_past for a window dated before today, found in the whole partition', async () => {
    ddb
      .on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#WINDOW', ':from': TODAY } })
      .resolves({ Items: [windowItem(W2, '2026-11-16')] });
    ddb.on(QueryCommand, { KeyConditionExpression: 'PK = :pk', ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#WINDOW' } }).resolves({
      Items: [windowItem(W1, '2026-11-11'), windowItem(W2, '2026-11-16')],
    });
    const check = vi.fn(() => null);
    expect(await db.deleteOneOffWindow(CAL, W1, TODAY, NOW, check)).toEqual({ result: { ok: false, error: 'date_in_past' }, attempts: 1 });
    expect(queries().filter((q) => q.ExpressionAttributeValues![':pk'] === 'CAL#00000000000000000000000000#WINDOW')).toEqual([rangeQuery('CAL#00000000000000000000000000#WINDOW', TODAY), partitionQuery('CAL#00000000000000000000000000#WINDOW')]);
    expect(check).not.toHaveBeenCalled();
    expect(transactions()).toHaveLength(0);
  });

  it('answers window_not_found for an id that is nowhere', async () => {
    onPartition('CAL#00000000000000000000000000#WINDOW', windowItem(W2, '2026-11-16'));
    const check = vi.fn(() => null);
    expect(await db.deleteOneOffWindow(CAL, W1, TODAY, NOW, check)).toEqual({ result: { ok: false, error: 'window_not_found' }, attempts: 1 });
    expect(check).not.toHaveBeenCalled();
    expect(transactions()).toHaveLength(0);
  });

  it('writes nothing when the check refuses', async () => {
    onPartition('CAL#00000000000000000000000000#WINDOW', windowItem(W1, '2026-11-16'));
    const refusal = { error: 'availability_conflict' as const, message: '1 appointment would fall outside the availability', conflicts: [] };
    expect(await db.deleteOneOffWindow(CAL, W1, TODAY, NOW, () => refusal)).toEqual({ result: { ok: false, ...refusal }, attempts: 1 });
    expect(transactions()).toHaveLength(0);
  });

  it('re-reads and re-checks on a retry', async () => {
    vi.useFakeTimers();
    onPartition('CAL#00000000000000000000000000#WINDOW', windowItem(W1, '2026-11-16'));
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});
    ddb
      .on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#APPT' } })
      .resolvesOnce({ Items: [] })
      .resolves({ Items: [{ PK: 'CAL#00000000000000000000000000#APPT', SK: 'x#A1', status: 'booked' }] });
    const check = vi.fn((state: { appointments: readonly unknown[] }) =>
      state.appointments.length > 0 ? { error: 'availability_conflict' as const, conflicts: [] } : null,
    );
    const pending = db.deleteOneOffWindow(CAL, W1, TODAY, NOW, check);
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ result: { ok: false, error: 'availability_conflict', conflicts: [] }, attempts: 2 });
    expect(check).toHaveBeenCalledTimes(2);
  });
});

// ── The calendar view's reads ──────────────────────────────────────────────────────────────────

// Test names: section numbers are those of docs/SHARED_CALENDAR_SPEC.md.
describe('readCalendarRange', () => {
  const between = (pk: string, from: string, to: string) => ({
    TableName: TABLE,
    KeyConditionExpression: 'PK = :pk AND SK BETWEEN :from AND :to',
    ExpressionAttributeValues: { ':pk': pk, ':from': from, ':to': to },
    ConsistentRead: true,
    ExclusiveStartKey: undefined,
  });
  const ALICE = { id: 'sub-alice', role: 'user' } as const;
  /** Every attribute of the appointment item (docs/ARCHITECTURE.md section 5.3), as a booking writes it. */
  const apptItem = (more: Record<string, unknown> = {}) => ({
    PK: 'CAL#00000000000000000000000000#APPT',
    SK: '2026-11-16T08:00:00.000Z#01M70NR5E0Q7R2C9T5XH3KD8MV',
    userId: 'sub-alice',
    start: '2026-11-16T08:00:00.000Z',
    end: '2026-11-16T09:00:00.000Z',
    date: '2026-11-16',
    typeId: STUDIO,
    typeNameAtBooking: 'Old studio name',
    note: 'my note',
    status: 'booked',
    createdAt: EARLIER,
    createdBy: ALICE,
    updatedAt: EARLIER,
    updatedBy: ALICE,
    cancelledAt: null,
    cancelledBy: null,
    cancelReason: null,
    replaces: null,
    replacedBy: null,
    version: 1,
    ...more,
  });
  const onAppts = (...items: object[]) => ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#APPT' } }).resolves({ Items: items });

  it('reads the settings and five consistent queries, the range bounded exactly (November, UTC+1)', async () => {
    await db.readCalendarRange(CAL, '2026-11-16', '2026-11-22');
    expect(ddb.commandCalls(GetCommand).map((call) => call.args[0].input)).toEqual([
      { TableName: TABLE, Key: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' }, ConsistentRead: true },
    ]);
    expect(queries()).toEqual([
      partitionQuery('CAL#00000000000000000000000000#TYPE'),
      partitionQuery('CAL#00000000000000000000000000#PATTERN'),
      between('CAL#00000000000000000000000000#OVERRIDE', '2026-11-16', '2026-11-22'),
      // A window's SK is <date>#<windowId>; '~' sorts after every id character.
      between('CAL#00000000000000000000000000#WINDOW', '2026-11-16', '2026-11-22#~'),
      // Local midnight of from, and the local midnight after to: exclusive, since every SK is
      // `<start>#<id>` and so sorts after the bare instant.
      between('CAL#00000000000000000000000000#APPT', '2026-11-15T23:00:00.000Z', '2026-11-22T23:00:00.000Z'),
    ]);
    expect(ddb.commandCalls(TransactWriteCommand)).toHaveLength(0);
  });

  it('bounds a range across the spring-forward night by its local midnights (UTC+1 at the start, UTC+2 at the end)', async () => {
    await db.readCalendarRange(CAL, '2027-03-22', '2027-03-28');
    expect(queries().at(-1)).toEqual(between('CAL#00000000000000000000000000#APPT', '2027-03-21T23:00:00.000Z', '2027-03-28T22:00:00.000Z'));
  });

  it('answers the settings (defaults until saved), the types and patterns, overrides and one-off windows as the rules read them', async () => {
    onTypes(typeItem(STUDIO, 'Studio'));
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#PATTERN' } }).resolves({
      Items: [{ PK: 'CAL#00000000000000000000000000#PATTERN', SK: 'P1', weekday: 1, start: '08:00', end: '12:00', typeId: STUDIO, validFrom: '2026-11-01', validUntil: null, createdAt: EARLIER, updatedAt: EARLIER }],
    });
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#OVERRIDE' } }).resolves({
      Items: [{ PK: 'CAL#00000000000000000000000000#OVERRIDE', SK: '2026-11-17', windows: [], updatedAt: EARLIER }],
    });
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#WINDOW' } }).resolves({
      Items: [{ PK: 'CAL#00000000000000000000000000#WINDOW', SK: '2026-11-18#W1', date: '2026-11-18', start: '12:00', end: '13:00', typeId: STUDIO, createdAt: EARLIER }],
    });
    const range = await db.readCalendarRange(CAL, '2026-11-16', '2026-11-22');
    expect(range).toEqual({
      settings: {
        timeZone: 'Europe/Rome',
        cancellationNoticeHours: 24,
        minBookingNoticeHours: 0,
        bookingHorizonDays: 56,
        maxFutureAppointmentsPerUser: null,
        updatedAt: null,
        updatedBy: null,
      },
      types: [{ typeId: STUDIO, name: 'Studio', capacity: 1, createdAt: EARLIER, updatedAt: EARLIER }],
      patterns: [{ patternId: 'P1', weekday: 1, start: '08:00', end: '12:00', typeId: STUDIO, validFrom: '2026-11-01', validUntil: null, createdAt: EARLIER, updatedAt: EARLIER }],
      overrides: [{ date: '2026-11-17', windows: [] }],
      oneOffs: [{ windowId: 'W1', date: '2026-11-18', start: '12:00', end: '13:00', typeId: STUDIO }],
      appointments: [],
    });
  });

  it('maps every field of the appointment (8.1): the type’s current name, the owner’s identifier, nothing internal', async () => {
    onTypes(typeItem(STUDIO, 'Studio'));
    onAppts(apptItem());
    const { appointments } = await db.readCalendarRange(CAL, '2026-11-16', '2026-11-16');
    expect(appointments).toEqual([
      {
        userId: 'sub-alice',
        appointment: {
          appointmentId: '01M70NR5E0Q7R2C9T5XH3KD8MV',
          userId: 'sub-alice',
          start: '2026-11-16T08:00:00.000Z',
          end: '2026-11-16T09:00:00.000Z',
          date: '2026-11-16',
          typeId: STUDIO,
          typeName: 'Studio',
          note: 'my note',
          status: 'booked',
          createdAt: EARLIER,
          createdBy: ALICE,
          updatedAt: EARLIER,
          updatedBy: ALICE,
          cancelledAt: null,
          cancelledBy: null,
          cancelReason: null,
          replaces: null,
          replacedBy: null,
        },
      },
    ]);
    // No username, snapshot, version, PK or SK in what becomes the response.
    for (const key of ['username', 'typeNameAtBooking', 'version', 'PK', 'SK']) expect(appointments[0]!.appointment).not.toHaveProperty(key);
  });

  it('takes the snapshot name once the type is gone, and maps a cancelled appointment’s fields', async () => {
    const cancelledBy = { id: 'sub-admin', role: 'admin', extra: 'dropped' };
    onAppts(
      apptItem({
        status: 'cancelled',
        cancelledAt: NOW,
        cancelledBy,
        cancelReason: 'changed',
        replaces: '01M70NR5E0Q7R2C9T5XH3KD8M0',
        replacedBy: '01M70NR5E0Q7R2C9T5XH3KD8M1',
        updatedBy: cancelledBy,
      }),
    );
    const { appointment } = (await db.readCalendarRange(CAL, '2026-11-16', '2026-11-16')).appointments[0]!;
    expect(appointment).toEqual(
      expect.objectContaining({
        typeName: 'Old studio name',
        status: 'cancelled',
        cancelledAt: NOW,
        cancelledBy: ADMIN,
        updatedBy: ADMIN,
        cancelReason: 'changed',
        replaces: '01M70NR5E0Q7R2C9T5XH3KD8M0',
        replacedBy: '01M70NR5E0Q7R2C9T5XH3KD8M1',
      }),
    );
  });

  it('reads a missing optional attribute as null', async () => {
    const item: Record<string, unknown> = apptItem();
    for (const key of ['note', 'cancelledAt', 'cancelledBy', 'cancelReason', 'replaces', 'replacedBy']) delete item[key];
    onAppts(item);
    const { appointment } = (await db.readCalendarRange(CAL, '2026-11-16', '2026-11-16')).appointments[0]!;
    expect(appointment).toEqual(
      expect.objectContaining({ note: null, cancelledAt: null, cancelledBy: null, cancelReason: null, replaces: null, replacedBy: null }),
    );
  });

  it('follows LastEvaluatedKey on the bounded query', async () => {
    ddb
      .on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#APPT' } })
      .resolvesOnce({ Items: [apptItem({ SK: 'a#1' })], LastEvaluatedKey: { PK: 'CAL#00000000000000000000000000#APPT', SK: 'a#1' } })
      .resolvesOnce({ Items: [apptItem({ SK: 'b#2' })] });
    const { appointments } = await db.readCalendarRange(CAL, '2026-11-16', '2026-11-16');
    expect(appointments.map((a) => a.appointment.appointmentId)).toEqual(['1', '2']);
    const appt = queries().filter((q) => q.ExpressionAttributeValues![':pk'] === 'CAL#00000000000000000000000000#APPT');
    expect(appt.map((q) => q.ExclusiveStartKey)).toEqual([undefined, { PK: 'CAL#00000000000000000000000000#APPT', SK: 'a#1' }]);
    expect(appt.every((q) => q.KeyConditionExpression === 'PK = :pk AND SK BETWEEN :from AND :to' && q.ConsistentRead)).toBe(true);
  });

  it('propagates a DynamoDB failure and throws CalendarConfigError when the zone is broken', async () => {
    ddb.on(QueryCommand).rejects(new Error('network down'));
    await expect(db.readCalendarRange(CAL, '2026-11-16', '2026-11-16')).rejects.toThrow('network down');
    const broken = await load({ CALENDAR_TIME_ZONE: 'Not/AZone' });
    await expect(broken.readCalendarRange(CAL, '2026-11-16', '2026-11-16')).rejects.toThrow(broken.CalendarConfigError);
  });
});

// Test names: R-… rules and AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in
// its section 18.3).
describe('bookAppointment', () => {
  // The scenario of docs/SHARED_CALENDAR_SPEC.md AC-10: now 2026-11-10T09:00Z; alice books Monday
  // 2026-11-16 09:00 local (08:00Z) at the Studio.
  const BOOK_NOW = '2026-11-10T09:00:00.000Z';
  const BOOK_TODAY = '2026-11-10';
  const STUDIO = '01JC0000000000000000000001';
  const APPT_ID = '01M70NR5E0Q7R2C9T5XH3KD8MV';
  const EVENT_ID = '01M70NR5E0Q7R2C9T5XH3KD8EV';
  const ALICE = { id: 'sub-alice', role: 'user' } as const;
  const START = '2026-11-16T08:00:00.000Z';
  const END = '2026-11-16T09:00:00.000Z';
  const booking = {
    appointmentId: APPT_ID,
    eventId: EVENT_ID,
    userId: 'sub-alice',
    start: START,
    end: END,
    note: 'First lesson',
    by: ALICE,
  };
  const studioWindow = { window: { start: '2026-11-16T07:00:00.000Z', end: '2026-11-16T11:00:00.000Z', typeId: STUDIO } };
  const queries = () => ddb.commandCalls(QueryCommand).map((call) => call.args[0].input);
  const stored = {
    userId: 'sub-alice',
    start: START,
    end: END,
    date: '2026-11-16',
    typeId: STUDIO,
    typeNameAtBooking: 'Studio',
    note: 'First lesson',
    status: 'booked',
    createdAt: BOOK_NOW,
    createdBy: ALICE,
    updatedAt: BOOK_NOW,
    updatedBy: ALICE,
    cancelledAt: null,
    cancelledBy: null,
    cancelReason: null,
    replaces: null,
    replacedBy: null,
    version: 1,
  };

  beforeEach(() => {
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#TYPE' } }).resolves({
      Items: [{ PK: 'CAL#00000000000000000000000000#TYPE', SK: STUDIO, name: 'Studio', nameKey: 'studio', createdAt: NOW, updatedAt: NOW }],
    });
  });

  it('writes the exact seven-item transaction: the calendar’s lock, the person’s lock, APPT, APPTID, EVENT, the booked time, the check of the link', async () => {
    ddb.on(GetCommand, { Key: { PK: 'PERSON#sub-alice#LOCK', SK: 'LOCK' } }).resolves({ Item: { PK: 'PERSON#sub-alice#LOCK', SK: 'LOCK', version: 4 } });
    await db.bookAppointment(CAL, booking, BOOK_TODAY, BOOK_NOW, () => studioWindow);
    expect(transactions()).toHaveLength(1);
    const [lock, personLock, appt, pointer, event, busy, link, ...rest] = transactions()[0]!.TransactItems!;
    expect(rest).toEqual([]);
    expect(lock!.Update).toMatchObject({ Key: { PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' }, ConditionExpression: 'attribute_not_exists(PK)' });
    expect(personLock!.Update).toMatchObject({
      Key: { PK: 'PERSON#sub-alice#LOCK', SK: 'LOCK' },
      ConditionExpression: '#version = :current',
      ExpressionAttributeValues: { ':current': 4, ':next': 5 },
    });
    expect(appt).toEqual({ Put: { TableName: TABLE, Item: { PK: 'CAL#00000000000000000000000000#APPT', SK: `${START}#${APPT_ID}`, ...stored } } });
    expect(pointer).toEqual({ Put: { TableName: TABLE, Item: { PK: `CAL#00000000000000000000000000#APPTID#${APPT_ID}`, SK: 'APPTID', sk: `${START}#${APPT_ID}` } } });
    expect(event).toEqual({
      Put: {
        TableName: TABLE,
        Item: {
          PK: 'CAL#00000000000000000000000000#EVENT',
          SK: `${BOOK_NOW}#${EVENT_ID}`,
          eventId: EVENT_ID,
          type: 'appointment.booked',
          occurredAt: BOOK_NOW,
          actor: ALICE,
          recipients: { userId: 'sub-alice', administrator: true },
          appointment: { appointmentId: APPT_ID, ...stored },
          schemaVersion: 1,
        },
      },
    });
    expect(busy).toEqual({ Put: { TableName: TABLE, Item: { PK: 'PERSON#sub-alice#BUSY', SK: `${START}#${APPT_ID}`, end: END, calendarId: CAL } } });
    expect(link).toEqual({
      ConditionCheck: {
        TableName: TABLE,
        Key: { PK: 'CAL#00000000000000000000000000#LINK', SK: 'sub-alice' },
        ConditionExpression: '#state = :accepted AND #role = :user',
        ExpressionAttributeNames: { '#state': 'state', '#role': 'role' },
        ExpressionAttributeValues: { ':accepted': 'accepted', ':user': 'user' },
      },
    });
  });

  it('the Administrator’s booking takes the lock, the booked time and the link of the User it is for, not the caller’s', async () => {
    await db.bookAppointment(CAL, { ...booking, userId: 'sub-dave', by: ADMIN }, BOOK_TODAY, BOOK_NOW, () => studioWindow);
    const items = transactions()[0]!.TransactItems!;
    expect(items[1]!.Update!.Key).toEqual({ PK: 'PERSON#sub-dave#LOCK', SK: 'LOCK' });
    expect(items[5]!.Put!.Item!.PK).toBe('PERSON#sub-dave#BUSY');
    expect(items[6]!.ConditionCheck!.Key).toEqual({ PK: 'CAL#00000000000000000000000000#LINK', SK: 'sub-dave' });
  });

  it('answers the stored appointment as response fields with the owner’s identifier (no username, no version) and the settings it read', async () => {
    ddb.on(GetCommand, { Key: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' } }).resolves({ Item: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS', ...VALUES, updatedAt: NOW, updatedBy: ADMIN } });
    const { result, attempts } = await db.bookAppointment(CAL, booking, BOOK_TODAY, BOOK_NOW, () => studioWindow);
    expect(attempts).toBe(1);
    expect(result).toEqual({
      ok: true,
      value: {
        appointment: {
          appointmentId: APPT_ID,
          userId: 'sub-alice',
          start: START,
          end: END,
          date: '2026-11-16',
          typeId: STUDIO,
          typeName: 'Studio',
          note: 'First lesson',
          status: 'booked',
          createdAt: BOOK_NOW,
          createdBy: ALICE,
          updatedAt: BOOK_NOW,
          updatedBy: ALICE,
          cancelledAt: null,
          cancelledBy: null,
          cancelReason: null,
          replaces: null,
          replacedBy: null,
        },
        settings: { timeZone: 'Europe/Rome', ...VALUES, updatedAt: NOW, updatedBy: ADMIN },
      },
    });
  });

  it('stores the date as the local date of start (a 00:30 local start is the next UTC day’s date)', async () => {
    const late = { ...booking, start: '2026-11-15T23:30:00.000Z', end: '2026-11-16T00:30:00.000Z' };
    await db.bookAppointment(CAL, late, BOOK_TODAY, BOOK_NOW, () => studioWindow);
    expect(transactions()[0]!.TransactItems![2]!.Put!.Item!.date).toBe('2026-11-16');
  });

  it('copies the actor field by field and stores a null note as null', async () => {
    const by = { id: 'sub-admin', role: 'admin', extra: 'x' } as unknown as typeof ALICE;
    await db.bookAppointment(CAL, { ...booking, note: null, by }, BOOK_TODAY, BOOK_NOW, () => studioWindow);
    const item = transactions()[0]!.TransactItems![2]!.Put!.Item!;
    expect(item.note).toBeNull();
    expect(item.createdBy).toEqual(ADMIN);
    expect(item.updatedBy).toEqual(ADMIN);
  });

  it('reads the two locks, then the settings, the state and the person’s booked times inside the attempt, consistently, appointments and booked times from now − 24 h', async () => {
    const other = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'PERSON#sub-alice#BUSY' } }).resolves({
      Items: [{ PK: 'PERSON#sub-alice#BUSY', SK: '2026-11-17T08:00:00.000Z#B7', end: '2026-11-17T09:00:00.000Z', calendarId: other }],
    });
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#APPT' } }).resolves({
      Items: [{ PK: 'CAL#00000000000000000000000000#APPT', SK: `${START}#A9`, userId: 'sub-bob', start: START, end: END, date: '2026-11-16', typeId: STUDIO, status: 'booked', note: 'private' }],
    });
    const check = vi.fn(() => studioWindow);
    await db.bookAppointment(CAL, booking, BOOK_TODAY, BOOK_NOW, check);
    expect(ddb.commandCalls(GetCommand).map((c) => c.args[0].input)).toEqual([
      { TableName: TABLE, Key: { PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' }, ConsistentRead: true },
      { TableName: TABLE, Key: { PK: 'PERSON#sub-alice#LOCK', SK: 'LOCK' }, ConsistentRead: true },
      { TableName: TABLE, Key: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' }, ConsistentRead: true },
    ]);
    const conditions = Object.fromEntries(queries().map((q) => [q.ExpressionAttributeValues![':pk'], [q.KeyConditionExpression, q.ExpressionAttributeValues![':from']]]));
    expect(conditions).toEqual({
      'CAL#00000000000000000000000000#TYPE': ['PK = :pk', undefined],
      'CAL#00000000000000000000000000#PATTERN': ['PK = :pk', undefined],
      'CAL#00000000000000000000000000#OVERRIDE': ['PK = :pk AND SK >= :from', BOOK_TODAY],
      'CAL#00000000000000000000000000#WINDOW': ['PK = :pk AND SK >= :from', BOOK_TODAY],
      'CAL#00000000000000000000000000#APPT': ['PK = :pk AND SK >= :from', '2026-11-09T09:00:00.000Z'],
      'PERSON#sub-alice#BUSY': ['PK = :pk AND SK >= :from', '2026-11-09T09:00:00.000Z'],
    });
    expect(queries().every((q) => q.ConsistentRead)).toBe(true);
    // The check gets the state with the owner's userId, never the note, the default settings, and
    // the person's booked times, those of another calendar among them.
    expect(check).toHaveBeenCalledWith(
      expect.objectContaining({
        appointments: [{ appointmentId: 'A9', userId: 'sub-bob', start: START, end: END, date: '2026-11-16', typeId: STUDIO, status: 'booked' }],
      }),
      { timeZone: 'Europe/Rome', cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null, updatedAt: null, updatedBy: null },
      [{ start: '2026-11-17T08:00:00.000Z', end: '2026-11-17T09:00:00.000Z', calendarId: other, appointmentId: 'B7' }],
    );
  });

  it('writes nothing and answers the refusal when the check fails', async () => {
    const { result } = await db.bookAppointment(CAL, booking, BOOK_TODAY, BOOK_NOW, () => ({ error: 'slot_taken' as const, message: 'The time is already booked' }));
    expect(result).toEqual({ ok: false, error: 'slot_taken', message: 'The time is already booked' });
    expect(transactions()).toHaveLength(0);
  });

  it('AC-34: after a lost lock it re-reads and re-checks; the slot is now taken, so nothing is written', async () => {
    vi.useFakeTimers();
    ddb
      .on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#APPT' } })
      .resolvesOnce({ Items: [] })
      .resolves({ Items: [{ PK: 'CAL#00000000000000000000000000#APPT', SK: `${START}#B1`, userId: 'sub-bob', start: START, end: END, date: '2026-11-16', typeId: STUDIO, status: 'booked' }] });
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy());
    const check = vi.fn((state: { appointments: readonly unknown[] }) =>
      state.appointments.length === 0 ? studioWindow : { error: 'slot_taken' as const, message: 'The time is already booked' },
    );
    const pending = db.bookAppointment(CAL, booking, BOOK_TODAY, BOOK_NOW, check);
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ result: { ok: false, error: 'slot_taken', message: 'The time is already booked' }, attempts: 2 });
    expect(check).toHaveBeenCalledTimes(2);
    expect(transactions()).toHaveLength(1);
  });

  it('keeps the same ids across a retry', async () => {
    vi.useFakeTimers();
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy()).resolves({});
    const pending = db.bookAppointment(CAL, booking, BOOK_TODAY, BOOK_NOW, () => studioWindow);
    await vi.runAllTimersAsync();
    expect((await pending).attempts).toBe(2);
    expect(transactions().map((t) => [t.TransactItems![2]!.Put!.Item!.SK, t.TransactItems![4]!.Put!.Item!.SK])).toEqual([
      [`${START}#${APPT_ID}`, `${BOOK_NOW}#${EVENT_ID}`],
      [`${START}#${APPT_ID}`, `${BOOK_NOW}#${EVENT_ID}`],
    ]);
  });

  it('a failed check of the link (no accepted link with the role user at the write) answers user_not_found without a retry', async () => {
    ddb.on(TransactWriteCommand).rejects(cancelled('None', 'None', 'None', 'None', 'None', 'None', 'ConditionalCheckFailed'));
    expect(await db.bookAppointment(CAL, booking, BOOK_TODAY, BOOK_NOW, () => studioWindow)).toEqual({
      result: { ok: false, error: 'user_not_found' },
      attempts: 1,
    });
    expect(transactions()).toHaveLength(1);
  });

  it('a failed condition of any other item is thrown: only the link’s check has an answer', async () => {
    ddb.on(TransactWriteCommand).rejects(cancelled('None', 'None', 'ConditionalCheckFailed', 'None', 'None', 'None', 'None'));
    await expect(db.bookAppointment(CAL, booking, BOOK_TODAY, BOOK_NOW, () => studioWindow)).rejects.toThrow('Transaction cancelled');
    expect(transactions()).toHaveLength(1);
  });

  it.each([
    ['the person’s lock lost', ['None', 'ConditionalCheckFailed', 'None', 'None', 'None', 'None', 'None']],
    ['the person’s lock being written by another transaction', ['None', 'TransactionConflict', 'None', 'None', 'None', 'None', 'None']],
    ['the person’s lock lost and the link’s check failed in the same answer', ['None', 'ConditionalCheckFailed', 'None', 'None', 'None', 'None', 'ConditionalCheckFailed']],
  ])('%s is a retry: the booked times are read and checked again', async (_name, codes) => {
    vi.useFakeTimers();
    ddb.on(TransactWriteCommand).rejectsOnce(cancelled(...codes)).resolves({});
    const check = vi.fn(() => studioWindow);
    const pending = db.bookAppointment(CAL, booking, BOOK_TODAY, BOOK_NOW, check);
    await vi.runAllTimersAsync();
    expect((await pending).attempts).toBe(2);
    expect(check).toHaveBeenCalledTimes(2);
    expect(queries().filter((q) => q.ExpressionAttributeValues![':pk'] === 'PERSON#sub-alice#BUSY')).toHaveLength(2);
    expect(ddb.commandCalls(GetCommand).filter((c) => c.args[0].input.Key!.PK === 'PERSON#sub-alice#LOCK')).toHaveLength(2);
  });

  it('the two locks lost in turn count together: three attempts in total, then ConcurrentUpdateError', async () => {
    vi.useFakeTimers();
    ddb
      .on(TransactWriteCommand)
      .rejectsOnce(lockBusy())
      .rejectsOnce(cancelled('None', 'ConditionalCheckFailed'))
      .rejectsOnce(lockBusy());
    const pending = db.bookAppointment(CAL, booking, BOOK_TODAY, BOOK_NOW, () => studioWindow);
    const failed = expect(pending).rejects.toEqual(expect.objectContaining({ name: 'ConcurrentUpdateError', attempts: 3 }));
    await vi.runAllTimersAsync();
    await failed;
    expect(transactions()).toHaveLength(3);
  });

  it('three lost attempts throw ConcurrentUpdateError', async () => {
    vi.useFakeTimers();
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = db.bookAppointment(CAL, booking, BOOK_TODAY, BOOK_NOW, () => studioWindow);
    const failed = expect(pending).rejects.toEqual(expect.objectContaining({ name: 'ConcurrentUpdateError', attempts: 3 }));
    await vi.runAllTimersAsync();
    await failed;
    expect(transactions()).toHaveLength(3);
  });
});
