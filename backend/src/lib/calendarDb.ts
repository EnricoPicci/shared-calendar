import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  type QueryCommandInput,
  type TransactWriteCommandInput,
} from '@aws-sdk/lib-dynamodb';
import {
  DEFAULT_SETTINGS,
  TYPE_CAPACITY,
  addDays,
  isValidTimeZone,
  localDateOf,
  calendarNameKey,
  toInstant,
  type AccessRole,
  type Actor,
  type ApiErrorCode,
  type AppointmentStatus,
  type CancelReason,
  type OneOffInput,
  type OverrideInput,
  type PatternInput,
  type WeeklyPattern,
  type AvailabilityType,
  type CalendarSettings,
  type CalendarState as CalendarLifeState,
  type DateOverride,
  type LinkRole,
  type LinkState,
  type OneOffWindow,
  type UpdateSettingsBody,
  type WindowBody,
} from '@shared-calendar/shared';
import { appointmentEvent, EVENT_KIND, type AppointmentSnapshot, type EventInput } from './calendarEvents';
import { CALENDARS_PARTITION, calendarNamePartition, calendarPartition, personPartition } from './calendarKeys';
import type { CalendarState, NoteRefusal, Refusal, StateAppointment, StoredFields, ViewAppointment } from './calendarRules';
import { documentClient } from './db';

// The calendar table (docs/SHARED_CALENDAR_SPEC.md section 13). This is the only module that knows
// its item layout (docs/SHARED_CALENDAR_SPEC.md section 13.2) and the lock
// (docs/SHARED_CALENDAR_SPEC.md section 13.4). Every read is strongly consistent: the lock relies
// on it. Every exported function that works inside one calendar takes the calendar's identifier
// first, and every item of a calendar it reads or writes lies in a partition of that calendar
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.1). What lies outside any one calendar
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.2) is a person's: their lock, their booked times
// in every calendar, which a booking, a change and a cancellation keep in step with the
// appointments; and, in the last part of the module, the list of the calendars, their names, and
// the links between people and calendars.

// ── Configuration ──────────────────────────────────────────────────────────────────────────────

export type CalendarConfig = { table: string; timeZone: string };

// A broken deployment parameter. The handlers answer 500 internal_error for every request
// (docs/SHARED_CALENDAR_SPEC.md R-TIME-01), which the 5xx alarm counts. It is thrown on use, never
// at import: a module that fails to load makes the Lambda crash instead of answering.
export class CalendarConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CalendarConfigError';
  }
}

let config: CalendarConfig | CalendarConfigError | undefined;

function readConfig(): CalendarConfig | CalendarConfigError {
  const table = process.env.CALENDAR_TABLE;
  const timeZone = process.env.CALENDAR_TIME_ZONE;
  if (!table) return new CalendarConfigError('CALENDAR_TABLE is not set');
  if (!isValidTimeZone(timeZone)) {
    return new CalendarConfigError(`CALENDAR_TIME_ZONE is not a valid time zone: ${JSON.stringify(timeZone ?? null)}`);
  }
  return { table, timeZone: timeZone as string };
}

// Read once per container, on first use; a failure is kept too, so every request fails alike.
export function calendarConfig(): CalendarConfig {
  config ??= readConfig();
  if (config instanceof CalendarConfigError) throw config;
  return config;
}

// ── One calendar's place in the table ──────────────────────────────────────────────────────────

// The table and the calendar a function works on. Every key below is built from a scope, through
// `pk`, so no function can read or write another calendar's items.
type Scope = { table: string; calendarId: string };

const scopeOf = (calendarId: string): Scope => ({ table: calendarConfig().table, calendarId });

// The partition key of one kind of item of the scope's calendar.
const pk = (scope: Scope, kind: string) => calendarPartition(scope.calendarId, kind);

// ── The locks (docs/SHARED_CALENDAR_SPEC.md section 13.4) ──────────────────────────────────────

export type TransactItem = NonNullable<TransactWriteCommandInput['TransactItems']>[number];

// What one attempt of a locked operation decided, after its reads and checks:
// - write: the operation's items, written in one transaction after the lock updates. When one of
//   them carries a condition the checks cannot see beforehand (a booking's check of the User's
//   link, docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.3), `onConditionFailed` names it (its
//   index in `write`) and the result to answer if that condition fails: the transaction is
//   cancelled, nothing is written, and there is no retry;
// - stop: a check failed; nothing is written and the result goes back to the caller as is.
export type LockedPlan<T> =
  | { write: TransactItem[]; result: T; onConditionFailed?: { item: number; result: T } }
  | { write: null; result: T };

export type Locked<T> = { result: T; attempts: number };

// A lock was busy on every attempt. The handlers answer 409 concurrent_update.
export class ConcurrentUpdateError extends Error {
  constructor(readonly attempts: number) {
    super(`The lock was busy ${attempts} times in a row`);
    this.name = 'ConcurrentUpdateError';
  }
}

export const LOCK_MAX_ATTEMPTS = 3;
export const LOCK_WAIT_MS = { min: 50, max: 150 } as const;

// A lock is one item with a version: the calendar's, or a person's
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.4).
type LockKey = { PK: string; SK: 'LOCK' };
const lockKey = (scope: Scope): LockKey => ({ PK: pk(scope, 'LOCK'), SK: 'LOCK' });
const personLockKey = (personId: string): LockKey => ({ PK: personPartition(personId, 'LOCK'), SK: 'LOCK' });

// Codes of a lock update's cancellation reason that mean "another write took the lock first": the
// version condition failed, or (real DynamoDB, two transactions at once) the item was being
// written.
const LOCK_BUSY = new Set(['ConditionalCheckFailed', 'TransactionConflict']);

async function readLockVersion(table: string, key: LockKey): Promise<number> {
  const { Item } = await documentClient.send(new GetCommand({ TableName: table, Key: key, ConsistentRead: true }));
  return (Item?.version as number | undefined) ?? 0;
}

// SET version = v + 1, if the version is still v. Version 0 means "no lock item yet".
function lockUpdate(table: string, key: LockKey, version: number): TransactItem {
  const update = {
    TableName: table,
    Key: key,
    UpdateExpression: 'SET #version = :next',
    ExpressionAttributeNames: { '#version': 'version' },
  };
  return version === 0
    ? { Update: { ...update, ConditionExpression: 'attribute_not_exists(PK)', ExpressionAttributeValues: { ':next': 1 } } }
    : {
        Update: {
          ...update,
          ConditionExpression: '#version = :current',
          ExpressionAttributeValues: { ':current': version, ':next': version + 1 },
        },
      };
}

// The lock updates are the first `locks` items of the transaction, so theirs are the first `locks`
// reasons: one of them busy is enough.
function lockWasBusy(err: unknown, locks: number): boolean {
  return err instanceof TransactionCanceledException && (err.CancellationReasons ?? []).slice(0, locks).some((reason) => LOCK_BUSY.has(reason.Code ?? ''));
}

// Whether the transaction was cancelled because the condition of item `index` failed.
function conditionFailedAt(err: unknown, index: number): boolean {
  return err instanceof TransactionCanceledException && err.CancellationReasons?.[index]?.Code === 'ConditionalCheckFailed';
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// 50 to 150 ms inclusive, so that two writers that collided do not collide again.
export function lockWaitMs(random: () => number = Math.random): number {
  return LOCK_WAIT_MS.min + Math.floor(random() * (LOCK_WAIT_MS.max - LOCK_WAIT_MS.min + 1));
}

// Runs one write under one lock or several (docs/SHARED_CALENDAR_SPEC.md section 13.4,
// docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.4): read the version of every lock, let `attempt`
// read what its rules need and check them, then write every lock's update and the attempt's items
// in one transaction, the locks first. If another write took any of the locks in between, wait and
// start again from the reads, at most LOCK_MAX_ATTEMPTS times in total. The locks are looked at
// first: when one was lost, any other reason in the same answer is stale and the retry re-reads.
// Otherwise a failed condition the plan named answers its result (`onConditionFailed`), and any
// other failure is thrown at once.
async function withLock<T>(table: string, keys: readonly LockKey[], attempt: () => Promise<LockedPlan<T>>): Promise<Locked<T>> {
  for (let attempts = 1; ; attempts++) {
    const versions = await Promise.all(keys.map((key) => readLockVersion(table, key)));
    const plan = await attempt();
    if (plan.write === null) return { result: plan.result, attempts };
    try {
      const locks = keys.map((key, i) => lockUpdate(table, key, versions[i]!));
      await documentClient.send(new TransactWriteCommand({ TransactItems: [...locks, ...plan.write] }));
      return { result: plan.result, attempts };
    } catch (err) {
      if (lockWasBusy(err, keys.length)) {
        if (attempts === LOCK_MAX_ATTEMPTS) throw new ConcurrentUpdateError(attempts);
        await wait(lockWaitMs());
        continue;
      }
      // The plan's items follow the lock updates, so item i of `write` is reason i + the locks.
      const failed = plan.onConditionFailed;
      if (failed && conditionFailedAt(err, failed.item + keys.length)) return { result: failed.result, attempts };
      throw err;
    }
  }
}

// One calendar's writes take turns under the calendar's lock.
export function withCalendarLock<T>(calendarId: string, attempt: () => Promise<LockedPlan<T>>): Promise<Locked<T>> {
  const scope = scopeOf(calendarId);
  return withLock(scope.table, [lockKey(scope)], attempt);
}

// A write that takes a person's time, a booking or a change, holds two locks: the calendar's, and
// the person's, which makes the writes of one person in two calendars take turns
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.4).
function withCalendarAndPersonLock<T>(scope: Scope, personId: string, attempt: () => Promise<LockedPlan<T>>): Promise<Locked<T>> {
  return withLock(scope.table, [lockKey(scope), personLockKey(personId)], attempt);
}

// ── Settings (docs/SHARED_CALENDAR_SPEC.md section 9) ──────────────────────────────────────────

const settingsKey = (scope: Scope) => ({ PK: pk(scope, 'SETTINGS'), SK: 'SETTINGS' });

type SettingsValues = Omit<CalendarSettings, 'timeZone'>;

// The item's own fields, picked one by one so that PK and SK never reach a response, and nothing
// but these fields reaches the item.
function pickValues(values: SettingsValues): SettingsValues {
  return {
    cancellationNoticeHours: values.cancellationNoticeHours,
    minBookingNoticeHours: values.minBookingNoticeHours,
    bookingHorizonDays: values.bookingHorizonDays,
    maxFutureAppointmentsPerUser: values.maxFutureAppointmentsPerUser,
    updatedAt: values.updatedAt,
    updatedBy: values.updatedBy,
  };
}

async function readSettings(scope: Scope, timeZone: string): Promise<CalendarSettings> {
  const { Item } = await documentClient.send(new GetCommand({ TableName: scope.table, Key: settingsKey(scope), ConsistentRead: true }));
  const values = (Item as SettingsValues | undefined) ?? { ...DEFAULT_SETTINGS, updatedAt: null, updatedBy: null };
  return { timeZone, ...pickValues(values) };
}

// The saved settings, or the defaults until the first save (docs/SHARED_CALENDAR_SPEC.md R-SET-01).
export async function getSettings(calendarId: string): Promise<CalendarSettings> {
  const { timeZone } = calendarConfig();
  const scope = scopeOf(calendarId);
  return readSettings(scope, timeZone);
}

// Replaces the four editable values together (docs/SHARED_CALENDAR_SPEC.md R-SET-02), under the
// lock. The time zone is a deployment parameter and is never stored.
export async function putSettings(calendarId: string, values: UpdateSettingsBody, by: Actor, now: string): Promise<Locked<CalendarSettings>> {
  const { timeZone } = calendarConfig();
  const scope = scopeOf(calendarId);
  const stored = pickValues({ ...values, updatedAt: now, updatedBy: by });
  return withCalendarLock(calendarId, async () => ({
    write: [{ Put: { TableName: scope.table, Item: { ...settingsKey(scope), ...stored } } }],
    result: { timeZone, ...stored },
  }));
}

// ── Reads ──────────────────────────────────────────────────────────────────────────────────────

type Item = Record<string, unknown>;

// The key condition of queryPartition: the whole partition, SK ≥ from, or SK BETWEEN from AND to
// (both inclusive, as DynamoDB defines BETWEEN).
function keyCondition(partition: string, fromSk?: string, toSk?: string): Pick<QueryCommandInput, 'KeyConditionExpression' | 'ExpressionAttributeValues'> {
  if (fromSk === undefined) return { KeyConditionExpression: 'PK = :pk', ExpressionAttributeValues: { ':pk': partition } };
  if (toSk === undefined) return { KeyConditionExpression: 'PK = :pk AND SK >= :from', ExpressionAttributeValues: { ':pk': partition, ':from': fromSk } };
  return {
    KeyConditionExpression: 'PK = :pk AND SK BETWEEN :from AND :to',
    ExpressionAttributeValues: { ':pk': partition, ':from': fromSk, ':to': toSk },
  };
}

// Every item of one partition of the calendar, named by its kind, or of its part from `fromSk` on (SK ≥ fromSk), or between `fromSk`
// and `toSk` (both inclusive), in SK order: a consistent Query that follows LastEvaluatedKey to the
// end. Every query of this module uses it.
function queryPartition(scope: Scope, kind: string, fromSk?: string, toSk?: string): Promise<Item[]> {
  return queryKey(scope.table, pk(scope, kind), fromSk, toSk);
}

// The same for a partition named by its whole key.
async function queryKey(table: string, partition: string, fromSk?: string, toSk?: string): Promise<Item[]> {
  const items: Item[] = [];
  let startKey: Item | undefined;
  do {
    const page = await documentClient.send(
      new QueryCommand({
        TableName: table,
        ...keyCondition(partition, fromSk, toSk),
        ConsistentRead: true,
        ExclusiveStartKey: startKey,
      }),
    );
    items.push(...(page.Items ?? []));
    startKey = page.LastEvaluatedKey;
  } while (startKey);
  return items;
}

// The first items of a partition, `limit` at most, in SK order, and whether more follow: one
// consistent Query. The erasing of a calendar reads this way, a page at a time, always from the
// start of what is left.
async function queryFirst(table: string, partition: string, limit: number): Promise<{ items: Item[]; more: boolean }> {
  const page = await documentClient.send(new QueryCommand({ TableName: table, ...keyCondition(partition), ConsistentRead: true, Limit: limit }));
  return { items: page.Items ?? [], more: page.LastEvaluatedKey !== undefined };
}

// What a locked write that checks rules answers: the stored object, or the refusal of a check
// (nothing written). `T` is the stored object; `C` the error codes the operation can answer.
export type Checked<T, C extends ApiErrorCode> = { ok: true; value: T } | ({ ok: false } & Refusal<C>);

// A refusal as the caller gets it: the check's code, and its message and conflicts if it gave any.
const refused = <C extends ApiErrorCode>(refusal: Refusal<C>) => ({ ok: false as const, ...refusal });
const notFound = <C extends ApiErrorCode>(error: C) => refused({ error });

// ── Availability types (docs/SHARED_CALENDAR_SPEC.md section 6.1) ────────────────────────────────
// Item TYPE / <typeId> of docs/SHARED_CALENDAR_SPEC.md section 13.2.

const TYPE_PK = 'TYPE';

/** A type as stored: the response fields plus `nameKey`, the key uniqueness is checked on. */
export type TypeRecord = AvailabilityType & { nameKey: string };

// An item written before the capacity existed has no `capacity` and holds one person, the
// default, so nothing is migrated (docs/SHARED_CALENDAR_SPEC.md section 13.2).
function toTypeRecord(item: Item): TypeRecord {
  return {
    typeId: item.SK as string,
    name: item.name as string,
    nameKey: item.nameKey as string,
    capacity: (item.capacity as number | undefined) ?? TYPE_CAPACITY.default,
    createdAt: item.createdAt as string,
    updatedAt: item.updatedAt as string,
  };
}

// The response shape: no PK, SK or nameKey.
function toAvailabilityType(type: TypeRecord): AvailabilityType {
  return { typeId: type.typeId, name: type.name, capacity: type.capacity, createdAt: type.createdAt, updatedAt: type.updatedAt };
}

// The whole item, for create and edit alike: the id is the SK and is not repeated. `capacity` is
// left off when `withCapacity` is false: an edit without one of an item that has none keeps it so.
function putType(scope: Scope, type: TypeRecord, withCapacity = true): TransactItem {
  return {
    Put: {
      TableName: scope.table,
      Item: {
        PK: pk(scope, TYPE_PK),
        SK: type.typeId,
        name: type.name,
        nameKey: type.nameKey,
        ...(withCapacity && { capacity: type.capacity }),
        createdAt: type.createdAt,
        updatedAt: type.updatedAt,
      },
    },
  };
}

async function readTypes(scope: Scope): Promise<TypeRecord[]> {
  return (await queryPartition(scope, TYPE_PK)).map(toTypeRecord);
}

/** Every type, sorted by `nameKey` (so `alpha` comes before `Beta`). */
export async function listTypes(calendarId: string): Promise<AvailabilityType[]> {
  const scope = scopeOf(calendarId);
  const types = await readTypes(scope);
  return types.sort((a, b) => (a.nameKey < b.nameKey ? -1 : a.nameKey > b.nameKey ? 1 : 0)).map(toAvailabilityType);
}

// The check of a create or rename: given every type read inside the locked attempt.
export type TypeNameCheck<C extends ApiErrorCode> = (types: TypeRecord[]) => Refusal<C> | null;

/**
 * Creates a type under the lock (docs/SHARED_CALENDAR_SPEC.md R-TYPE-01). `check` sees every type
 * read inside the attempt, so a name taken by a write that came first is seen on the retry.
 * `typeId` is generated by the caller once per request, so a retry does not change it. A capacity
 * left out is the default, 1 (docs/SHARED_CALENDAR_SPEC.md R-TYPE-05).
 */
export async function createType<C extends ApiErrorCode>(
  calendarId: string,
  type: { typeId: string; name: string; nameKey: string; capacity?: number },
  now: string,
  check: TypeNameCheck<C>,
): Promise<Locked<Checked<AvailabilityType, C>>> {
  const scope = scopeOf(calendarId);
  const { capacity = TYPE_CAPACITY.default, ...named } = type;
  const created: TypeRecord = { ...named, capacity, createdAt: now, updatedAt: now };
  return withCalendarLock<Checked<AvailabilityType, C>>(calendarId, async () => {
    const refusal = check(await readTypes(scope));
    if (refusal) return { write: null, result: refused(refusal) };
    return { write: [putType(scope, created)], result: { ok: true, value: toAvailabilityType(created) } };
  });
}

/**
 * Edits a type under the lock (docs/SHARED_CALENDAR_SPEC.md R-TYPE-02): `type_not_found` if it is
 * not there at the time of the attempt, otherwise `check` decides. The whole item is written again
 * (Put), from the one read inside the attempt, which the lock keeps current. A capacity left out
 * keeps the stored one (docs/SHARED_CALENDAR_SPEC.md section 11.4); a capacity lowered touches no
 * appointment (docs/SHARED_CALENDAR_SPEC.md decision D28).
 */
export async function renameType<C extends ApiErrorCode>(
  calendarId: string,
  typeId: string,
  rename: { name: string; nameKey: string; capacity?: number },
  now: string,
  check: TypeNameCheck<C>,
): Promise<Locked<Checked<AvailabilityType, C | 'type_not_found'>>> {
  const scope = scopeOf(calendarId);
  return withCalendarLock<Checked<AvailabilityType, C | 'type_not_found'>>(calendarId, async () => {
    const items = await queryPartition(scope, TYPE_PK);
    const types = items.map(toTypeRecord);
    const current = types.find((t) => t.typeId === typeId);
    if (!current) return { write: null, result: notFound('type_not_found') };
    const refusal = check(types);
    if (refusal) return { write: null, result: refused(refusal) };
    const { capacity = current.capacity, ...named } = rename;
    const renamed: TypeRecord = { ...current, ...named, capacity, updatedAt: now };
    const stored = items.find((item) => item.SK === typeId)!.capacity !== undefined;
    return {
      write: [putType(scope, renamed, stored || rename.capacity !== undefined)],
      result: { ok: true, value: toAvailabilityType(renamed) },
    };
  });
}

// One day in milliseconds: an appointment lasts at most this long (docs/SHARED_CALENDAR_SPEC.md
// section 13.2).
const DAY_MS = 24 * 60 * 60 * 1000;

const PATTERN_PK = 'PATTERN';
const OVERRIDE_PK = 'OVERRIDE';
const WINDOW_PK = 'WINDOW';

function toPattern(item: Item): WeeklyPattern {
  return {
    patternId: item.SK as string,
    weekday: item.weekday as number,
    start: item.start as string,
    end: item.end as string,
    typeId: item.typeId as string,
    validFrom: item.validFrom as string,
    validUntil: (item.validUntil as string | null | undefined) ?? null,
    createdAt: item.createdAt as string,
    updatedAt: item.updatedAt as string,
  };
}

// The id after the first '#' of an SK `<date or instant>#<id>`.
const idOf = (sk: string) => sk.slice(sk.indexOf('#') + 1);

// An override item (OVERRIDE / <date>): its date and windows, as the rules read them.
function toOverride(item: Item): OverrideInput {
  return {
    date: item.SK as string,
    windows: ((item.windows as Item[] | undefined) ?? []).map((w) => ({
      start: w.start as string,
      end: w.end as string,
      typeId: w.typeId as string,
    })),
  };
}

// A one-off window item (WINDOW / <date>#<windowId>), as the rules read it.
function toOneOff(item: Item): OneOffInput {
  return {
    windowId: idOf(item.SK as string),
    date: item.date as string,
    start: item.start as string,
    end: item.end as string,
    typeId: item.typeId as string,
  };
}

/**
 * The availability state of a locked attempt (the access patterns of docs/SHARED_CALENDAR_SPEC.md
 * section 13.2, all consistent): every type
 * and every pattern; the overrides and one-off windows dated `today` or later (a window's SK is
 * `<date>#<windowId>`, so it sorts at or after `today`); the appointments that started at most
 * 24 h before `now` (none lasts longer), so every one not yet ended. Filtering on status and end is
 * the rules'. Only the fields the rules read are mapped.
 */
type ReadState = Omit<CalendarState, 'types' | 'patterns'> & { types: TypeRecord[]; patterns: WeeklyPattern[] };

async function readState(scope: Scope, today: string, now: string): Promise<ReadState> {
  const since = new Date(Date.parse(now) - DAY_MS).toISOString();
  const [types, patterns, overrides, oneOffs, appointments] = await Promise.all([
    queryPartition(scope, TYPE_PK),
    queryPartition(scope, PATTERN_PK),
    queryPartition(scope, OVERRIDE_PK, today),
    queryPartition(scope, WINDOW_PK, today),
    queryPartition(scope, 'APPT', since),
  ]);
  return {
    types: types.map(toTypeRecord),
    patterns: patterns.map(toPattern),
    overrides: overrides.map(toOverride),
    oneOffs: oneOffs.map(toOneOff),
    appointments: appointments.map(
      (a): StateAppointment => ({
        appointmentId: idOf(a.SK as string),
        userId: a.userId as string,
        start: a.start as string,
        end: a.end as string,
        date: a.date as string,
        typeId: a.typeId as string,
        status: a.status as AppointmentStatus,
      }),
    ),
  };
}

/** The check of a write that compares it with the rest of the calendar, read inside the locked attempt. */
export type StateCheck<C extends ApiErrorCode> = (state: CalendarState) => Refusal<C> | null;

/**
 * Deletes a type under the lock (docs/SHARED_CALENDAR_SPEC.md R-TYPE-03): `type_not_found` if it is
 * not there at the time of the attempt, otherwise `check` decides on the state read inside the
 * attempt. The lock serializes every calendar write, so the delete needs no condition of its own.
 */
export async function deleteType<C extends ApiErrorCode>(
  calendarId: string,
  typeId: string,
  today: string,
  now: string,
  check: StateCheck<C>,
): Promise<Locked<Checked<null, C | 'type_not_found'>>> {
  const scope = scopeOf(calendarId);
  return withCalendarLock<Checked<null, C | 'type_not_found'>>(calendarId, async () => {
    const state = await readState(scope, today, now);
    if (!state.types.some((t) => t.typeId === typeId)) return { write: null, result: notFound('type_not_found') };
    const refusal = check(state);
    if (refusal) return { write: null, result: refused(refusal) };
    return { write: [{ Delete: { TableName: scope.table, Key: { PK: pk(scope, TYPE_PK), SK: typeId } } }], result: { ok: true, value: null } };
  });
}

// ── Weekly patterns (docs/SHARED_CALENDAR_SPEC.md section 6.2) ───────────────────────────────────
// Item PATTERN / <patternId> of docs/SHARED_CALENDAR_SPEC.md section 13.2.

const byWeekdayThenStart = (a: WeeklyPattern, b: WeeklyPattern) =>
  a.weekday - b.weekday || cmp(a.start, b.start) || cmp(a.validFrom, b.validFrom) || cmp(a.patternId, b.patternId);
function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Every pattern, by weekday, then start (docs/SHARED_CALENDAR_SPEC.md section 11.1, route 7); then
 * validity and id, so the order is stable.
 */
export async function listPatterns(calendarId: string): Promise<WeeklyPattern[]> {
  const scope = scopeOf(calendarId);
  return (await queryPartition(scope, PATTERN_PK)).map(toPattern).sort(byWeekdayThenStart);
}

// The whole item, for create and update alike: the id is the SK and is not repeated.
function putPattern(scope: Scope, p: WeeklyPattern): TransactItem {
  return {
    Put: {
      TableName: scope.table,
      Item: {
        PK: pk(scope, PATTERN_PK),
        SK: p.patternId,
        weekday: p.weekday,
        start: p.start,
        end: p.end,
        typeId: p.typeId,
        validFrom: p.validFrom,
        validUntil: p.validUntil,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      },
    },
  };
}

/**
 * Creates a pattern under the lock (docs/SHARED_CALENDAR_SPEC.md R-PAT-03, R-PAT-04 and R-AV-01 to
 * R-AV-05). `check` sees the state read inside the attempt, before the write. `pattern.patternId`
 * is generated by the caller once per request.
 */
export async function createPattern<C extends ApiErrorCode>(
  calendarId: string,
  pattern: PatternInput,
  today: string,
  now: string,
  check: StateCheck<C>,
): Promise<Locked<Checked<WeeklyPattern, C>>> {
  const scope = scopeOf(calendarId);
  const created: WeeklyPattern = { ...pattern, createdAt: now, updatedAt: now };
  return withCalendarLock<Checked<WeeklyPattern, C>>(calendarId, async () => {
    const refusal = check(await readState(scope, today, now));
    if (refusal) return { write: null, result: refused(refusal) };
    return { write: [putPattern(scope, created)], result: { ok: true, value: created } };
  });
}

/**
 * Replaces a pattern (full replacement, docs/SHARED_CALENDAR_SPEC.md R-PAT-03) under the lock:
 * `pattern_not_found` if it is not there at the time of the attempt, otherwise `check` decides.
 * `createdAt` is kept.
 */
export async function updatePattern<C extends ApiErrorCode>(
  calendarId: string,
  pattern: PatternInput,
  today: string,
  now: string,
  check: StateCheck<C>,
): Promise<Locked<Checked<WeeklyPattern, C | 'pattern_not_found'>>> {
  const scope = scopeOf(calendarId);
  return withCalendarLock<Checked<WeeklyPattern, C | 'pattern_not_found'>>(calendarId, async () => {
    const state = await readState(scope, today, now);
    const current = state.patterns.find((p) => p.patternId === pattern.patternId);
    if (!current) return { write: null, result: notFound('pattern_not_found') };
    const refusal = check(state);
    if (refusal) return { write: null, result: refused(refusal) };
    const updated: WeeklyPattern = { ...pattern, createdAt: current.createdAt, updatedAt: now };
    return { write: [putPattern(scope, updated)], result: { ok: true, value: updated } };
  });
}

/**
 * Deletes a pattern under the lock: `pattern_not_found` if it is not there, otherwise `check`
 * decides (docs/SHARED_CALENDAR_SPEC.md R-AV-03).
 */
export async function deletePattern<C extends ApiErrorCode>(
  calendarId: string,
  patternId: string,
  today: string,
  now: string,
  check: StateCheck<C>,
): Promise<Locked<Checked<null, C | 'pattern_not_found'>>> {
  const scope = scopeOf(calendarId);
  return withCalendarLock<Checked<null, C | 'pattern_not_found'>>(calendarId, async () => {
    const state = await readState(scope, today, now);
    if (!state.patterns.some((p) => p.patternId === patternId)) return { write: null, result: notFound('pattern_not_found') };
    const refusal = check(state);
    if (refusal) return { write: null, result: refused(refusal) };
    return { write: [{ Delete: { TableName: scope.table, Key: { PK: pk(scope, PATTERN_PK), SK: patternId } } }], result: { ok: true, value: null } };
  });
}

// ── Date overrides (docs/SHARED_CALENDAR_SPEC.md section 6.3) ────────────────────────────────────
// Item OVERRIDE / <date> of docs/SHARED_CALENDAR_SPEC.md section 13.2.


// An actor map as stored (updatedBy, createdBy): picked field by field.
const actorItem = (by: Actor): Actor => ({ id: by.id, role: by.role });

/**
 * Sets the override of `date` under the lock (docs/SHARED_CALENDAR_SPEC.md R-OVR-01 and R-OVR-02):
 * a `Put` of the whole item, so a date that already has one gets it replaced. The windows are
 * stored and answered sorted by start (docs/SHARED_CALENDAR_SPEC.md section 6.3); each one picked
 * field by field. `updatedBy` is stored, never answered. `date` is
 * today or later (the handler answers date_in_past before the lock), so the state read inside the
 * attempt holds the date's current override and one-off windows.
 */
export async function setOverride<C extends ApiErrorCode>(
  calendarId: string,
  date: string,
  windows: readonly WindowBody[],
  by: Actor,
  today: string,
  now: string,
  check: StateCheck<C>,
): Promise<Locked<Checked<DateOverride, C>>> {
  const scope = scopeOf(calendarId);
  const sorted = windows.map((w) => ({ start: w.start, end: w.end, typeId: w.typeId })).sort((a, b) => cmp(a.start, b.start));
  const stored: DateOverride = { date, windows: sorted, updatedAt: now };
  return withCalendarLock<Checked<DateOverride, C>>(calendarId, async () => {
    const refusal = check(await readState(scope, today, now));
    if (refusal) return { write: null, result: refused(refusal) };
    return {
      write: [{ Put: { TableName: scope.table, Item: { PK: pk(scope, OVERRIDE_PK), SK: date, windows: sorted, updatedAt: now, updatedBy: actorItem(by) } } }],
      result: { ok: true, value: stored },
    };
  });
}

/**
 * Deletes the override of `date` under the lock, so the patterns apply again
 * (docs/SHARED_CALENDAR_SPEC.md R-OVR-02):
 * `override_not_found` if the date has none at the time of the attempt, otherwise `check` decides.
 * `date` is today or later (date_in_past is the handler's, before the lock).
 */
export async function deleteOverride<C extends ApiErrorCode>(
  calendarId: string,
  date: string,
  today: string,
  now: string,
  check: StateCheck<C>,
): Promise<Locked<Checked<null, C | 'override_not_found'>>> {
  const scope = scopeOf(calendarId);
  return withCalendarLock<Checked<null, C | 'override_not_found'>>(calendarId, async () => {
    const state = await readState(scope, today, now);
    if (!state.overrides.some((o) => o.date === date)) return { write: null, result: notFound('override_not_found') };
    const refusal = check(state);
    if (refusal) return { write: null, result: refused(refusal) };
    return { write: [{ Delete: { TableName: scope.table, Key: { PK: pk(scope, OVERRIDE_PK), SK: date } } }], result: { ok: true, value: null } };
  });
}

// ── One-off windows (docs/SHARED_CALENDAR_SPEC.md section 6.4) ───────────────────────────────────
// Item WINDOW / <date>#<windowId> of docs/SHARED_CALENDAR_SPEC.md section 13.2.


/**
 * Creates a one-off window under the lock (docs/SHARED_CALENDAR_SPEC.md R-ONE-01 and R-ONE-03): a
 * `Put` of the item with SK
 * `<date>#<windowId>`. `window.windowId` is generated by the caller once per request, so a retry
 * writes the same id. `createdBy` is stored, never answered. `window.date` is today or later (the
 * handler answers date_in_past before the lock).
 */
export async function createOneOffWindow<C extends ApiErrorCode>(
  calendarId: string,
  window: OneOffInput,
  by: Actor,
  today: string,
  now: string,
  check: StateCheck<C>,
): Promise<Locked<Checked<OneOffWindow, C>>> {
  const scope = scopeOf(calendarId);
  const created: OneOffWindow = {
    windowId: window.windowId,
    date: window.date,
    start: window.start,
    end: window.end,
    typeId: window.typeId,
    createdAt: now,
  };
  return withCalendarLock<Checked<OneOffWindow, C>>(calendarId, async () => {
    const refusal = check(await readState(scope, today, now));
    if (refusal) return { write: null, result: refused(refusal) };
    const { windowId, ...item } = created;
    return {
      write: [{ Put: { TableName: scope.table, Item: { PK: pk(scope, WINDOW_PK), SK: `${created.date}#${windowId}`, ...item, createdBy: actorItem(by) } } }],
      result: { ok: true, value: created },
    };
  });
}

/**
 * Deletes a one-off window under the lock. The path names only its id and the SK starts with its
 * date, so it is looked for in the state read inside the attempt (the windows dated today or
 * later). On a miss the whole WINDOW partition is read in the same attempt: a window found there
 * is dated before today and answers `date_in_past` (docs/SHARED_CALENDAR_SPEC.md R-ONE-02: past
 * availability is not edited); otherwise `window_not_found`. Only then does `check` decide.
 */
export async function deleteOneOffWindow<C extends ApiErrorCode>(
  calendarId: string,
  windowId: string,
  today: string,
  now: string,
  check: StateCheck<C>,
): Promise<Locked<Checked<null, C | 'window_not_found' | 'date_in_past'>>> {
  const scope = scopeOf(calendarId);
  return withCalendarLock<Checked<null, C | 'window_not_found' | 'date_in_past'>>(calendarId, async () => {
    const state = await readState(scope, today, now);
    const current = state.oneOffs.find((w) => w.windowId === windowId);
    if (!current) {
      const past = (await queryPartition(scope, WINDOW_PK)).some((item) => idOf(item.SK as string) === windowId);
      return { write: null, result: refused({ error: past ? ('date_in_past' as const) : ('window_not_found' as const) }) };
    }
    const refusal = check(state);
    if (refusal) return { write: null, result: refused(refusal) };
    return {
      write: [{ Delete: { TableName: scope.table, Key: { PK: pk(scope, WINDOW_PK), SK: `${current.date}#${windowId}` } } }],
      result: { ok: true, value: null },
    };
  });
}

// ── The calendar view (docs/SHARED_CALENDAR_SPEC.md section 11.6) ────────────────────────────────
// Reads of docs/SHARED_CALENDAR_SPEC.md section 13.2, no lock.

const APPT_PK = 'APPT';

// The appointment item (APPT / <start instant>#<appointmentId>, docs/SHARED_CALENDAR_SPEC.md
// sections 8.1 and 13.2; attribute names in docs/ARCHITECTURE.md section 5.3). The booking writes
// it; the view reads it. The id is the SK after '#' and is not repeated. `note`, `cancelledAt`,
// `cancelledBy`, `cancelReason`, `replaces` and `replacedBy` are null (stored as NULL) until set; a
// missing attribute reads as null too. `version` is internal.
function toViewAppointment(item: Item, typeNames: ReadonlyMap<string, string>): ViewAppointment {
  const typeId = item.typeId as string;
  return {
    userId: item.userId as string,
    appointment: {
      appointmentId: idOf(item.SK as string),
      userId: item.userId as string,
      start: item.start as string,
      end: item.end as string,
      date: item.date as string,
      typeId,
      // The type's current name; the snapshot taken at booking once the type is gone
      // (docs/SHARED_CALENDAR_SPEC.md R-TYPE-03).
      typeName: typeNames.get(typeId) ?? (item.typeNameAtBooking as string),
      note: (item.note as string | null | undefined) ?? null,
      status: item.status as AppointmentStatus,
      createdAt: item.createdAt as string,
      createdBy: toActor(item.createdBy as Item),
      updatedAt: item.updatedAt as string,
      updatedBy: toActor(item.updatedBy as Item),
      cancelledAt: (item.cancelledAt as string | null | undefined) ?? null,
      cancelledBy: item.cancelledBy ? toActor(item.cancelledBy as Item) : null,
      cancelReason: (item.cancelReason as CancelReason | null | undefined) ?? null,
      replaces: (item.replaces as string | null | undefined) ?? null,
      replacedBy: (item.replacedBy as string | null | undefined) ?? null,
    },
  };
}

// An actor map, picked field by field so nothing else stored with it reaches a response.
function toActor(item: Item): Actor {
  return { id: item.id as string, role: item.role as Actor['role'] };
}

/**
 * What one calendar view reads (docs/SHARED_CALENDAR_SPEC.md section 11.6): the inputs of
 * calendarView, except the request's own.
 */
export type CalendarRange = {
  settings: CalendarSettings;
  types: AvailabilityType[];
  patterns: WeeklyPattern[];
  overrides: OverrideInput[];
  oneOffs: OneOffInput[];
  appointments: ViewAppointment[];
};

/**
 * The reads of the calendar view of `from`..`to` (local dates, inclusive), consistent and without
 * the lock (a read): the settings, every type, every pattern, the overrides `SK BETWEEN from AND
 * to`, the one-off windows `SK BETWEEN from AND to#~`, and the appointments that start in the
 * range, every status. The range starts at the local midnight of `from` and ends, exclusive, at
 * the local midnight after `to`. An appointment's SK is `<start>#<id>` and instants have one
 * length, so `SK BETWEEN <rangeStart> AND <rangeEnd>` takes exactly the starts with
 * rangeStart ≤ start < rangeEnd: one starting at rangeEnd has the SK `<rangeEnd>#…`, which sorts
 * after `<rangeEnd>` (docs/SHARED_CALENDAR_SPEC.md section 13.2).
 */
export async function readCalendarRange(calendarId: string, from: string, to: string): Promise<CalendarRange> {
  const { timeZone } = calendarConfig();
  const scope = scopeOf(calendarId);
  const rangeStart = toInstant(from, '00:00', timeZone);
  const rangeEnd = toInstant(addDays(to, 1), '00:00', timeZone);
  const [settings, types, patterns, overrides, oneOffs, appointments] = await Promise.all([
    readSettings(scope, timeZone),
    readTypes(scope),
    queryPartition(scope, PATTERN_PK),
    queryPartition(scope, OVERRIDE_PK, from, to),
    queryPartition(scope, WINDOW_PK, from, `${to}#~`),
    queryPartition(scope, APPT_PK, rangeStart, rangeEnd),
  ]);
  const typeNames = new Map(types.map((t) => [t.typeId, t.name]));
  return {
    settings,
    types: types.map(toAvailabilityType),
    patterns: patterns.map(toPattern),
    overrides: overrides.map(toOverride),
    oneOffs: oneOffs.map(toOneOff),
    appointments: appointments.map((a) => toViewAppointment(a, typeNames)),
  };
}

// ── A person's booked times (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 10.2 and 10.3) ───────
// Item PERSON#<userId>#BUSY / <start>#<appointmentId>: one for every appointment in the status
// `booked`, in whatever calendar, and none for any other. It is written in the transaction that
// books the appointment and deleted in the one that cancels it, so the two never disagree.

/** A booked time of a person: its times, the calendar it is in and its appointment there. */
export type BusyInterval = { start: string; end: string; calendarId: string; appointmentId: string };

const BUSY_KIND = 'BUSY';
const busyKey = (a: { userId: string; start: string; appointmentId: string }) => ({
  PK: personPartition(a.userId, BUSY_KIND),
  SK: `${a.start}#${a.appointmentId}`,
});

// The booked time of an appointment of the scope's calendar: the start and the id are in the key.
const putBusy = (scope: Scope, a: AppointmentSnapshot): TransactItem => ({
  Put: { TableName: scope.table, Item: { ...busyKey(a), end: a.end, calendarId: scope.calendarId } },
});

// The booked time of an appointment that stops being `booked`.
const deleteBusy = (scope: Scope, a: AppointmentSnapshot): TransactItem => ({ Delete: { TableName: scope.table, Key: busyKey(a) } });

function toBusy(item: Item): BusyInterval {
  const sk = item.SK as string;
  return { start: sk.slice(0, sk.indexOf('#')), end: item.end as string, calendarId: item.calendarId as string, appointmentId: idOf(sk) };
}

// A person's booked times that started at most 24 h before `now` (none lasts longer), so every one
// not yet ended, in every calendar: what a booking and a change check `user_busy` on
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.4). A consistent read, in the order of the starts.
async function readBusySince(table: string, personId: string, now: string): Promise<BusyInterval[]> {
  const since = new Date(Date.parse(now) - DAY_MS).toISOString();
  return (await queryKey(table, personPartition(personId, BUSY_KIND), since)).map(toBusy);
}

/**
 * A person's booked times that overlap `[from, to)` (instants), in every calendar, sorted by start:
 * what a User's view shows of the other calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md section
 * 6.2), once the caller has left out the calendar of the view. The read starts 24 h before `from`
 * (no appointment lasts longer) and ends before `to`: the key is `<start>#<appointmentId>`, so one
 * that starts at `to` sorts after it. Consistent, without a lock (a read).
 */
export async function readPersonBusy(personId: string, from: string, to: string): Promise<BusyInterval[]> {
  const since = new Date(Date.parse(from) - DAY_MS).toISOString();
  const items = await queryKey(calendarConfig().table, personPartition(personId, BUSY_KIND), since, to);
  return items.map(toBusy).filter((busy) => busy.end > from);
}

// The last item of a booking and of a change (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.3):
// the person the appointment is for holds an accepted link to the calendar with the role `user`.
// A link that is not there fails it too.
const linkIsAcceptedUser = (scope: Scope, userId: string): TransactItem => ({
  ConditionCheck: {
    TableName: scope.table,
    Key: linkByCalendarKey(scope.calendarId, userId),
    ConditionExpression: '#state = :accepted AND #role = :user',
    ExpressionAttributeNames: { '#state': 'state', '#role': 'role' },
    ExpressionAttributeValues: { ':accepted': 'accepted' satisfies LinkState, ':user': 'user' satisfies LinkRole },
  },
});

// ── Booking (docs/SHARED_CALENDAR_SPEC.md section 8.2) ───────────────────────────────────────────
// The APPT, APPTID and EVENT items of docs/SHARED_CALENDAR_SPEC.md section 13.2, and the person's
// booked time.

/** What the handler decided before the lock: the ids (made once per request), the User, the times. */
export type NewBooking = {
  appointmentId: string;
  eventId: string;
  /** The identifier of the User the appointment is for, the `sub` of their token. */
  userId: string;
  /** The times docs/SHARED_CALENDAR_SPEC.md R-BOOK-02 accepted, `end` filled in. */
  start: string;
  end: string;
  /** Trimmed; an empty note is null (docs/SHARED_CALENDAR_SPEC.md R-BOOK-11). */
  note: string | null;
  by: Actor;
};

/**
 * The booking check (calendarRules.checkBooking), on the settings, the state and the User's booked
 * times in every calendar, all read inside the locked attempt: a refusal, or the effective window
 * that holds the appointment.
 */
export type BookingCheck<C extends ApiErrorCode> = (
  state: CalendarState,
  settings: CalendarSettings,
  personBusy: BusyInterval[],
) => Refusal<C> | { window: { typeId: string } };

/**
 * A stored appointment as the handler answers it: the response fields but `cancellableUntil`, and
 * the settings read with it (the handler works `cancellableUntil` out from them).
 */
export type StoredAppointment = { appointment: StoredFields; settings: CalendarSettings };

/**
 * Books an appointment under the calendar's lock and the person's (docs/SHARED_CALENDAR_SPEC.md
 * sections 8.2 and 13.4, docs/MULTI_CALENDAR_ARCHITECTURE.md sections 10.3 and 10.4). Inside each
 * attempt it reads the settings, the availability state (types, patterns, overrides and one-off
 * windows from today, appointments from now − 24 h) and the person's booked times from now − 24 h
 * in every calendar, and `check` decides on them, so a retry re-reads and re-checks. Then one
 * transaction of seven items: the two lock updates; `Put APPT` (`SK` `<start>#<appointmentId>`, the
 * attributes of docs/ARCHITECTURE.md section 5.3, `version` 1, `updatedAt`/`updatedBy` =
 * `createdAt`/`createdBy`); `Put APPTID` (the pointer, `sk`); `Put EVENT` (`appointment.booked`,
 * calendarEvents); `Put` of the person's booked time; and a `ConditionCheck` that the person's
 * link to the calendar is accepted with the role `user`, whose failure answers `user_not_found`
 * without a retry: a User removed between the reads and the write is not booked. The type's name
 * is the appointment's `typeName` and its snapshot.
 */
export async function bookAppointment<C extends ApiErrorCode>(
  calendarId: string,
  booking: NewBooking,
  today: string,
  now: string,
  check: BookingCheck<C>,
): Promise<Locked<Checked<StoredAppointment, C | 'user_not_found'>>> {
  const { timeZone } = calendarConfig();
  const scope = scopeOf(calendarId);
  const { appointmentId, eventId, userId, start, end, note, by } = booking;
  const date = localDateOf(start, timeZone);
  return withCalendarAndPersonLock<Checked<StoredAppointment, C | 'user_not_found'>>(scope, userId, async () => {
    const [settings, state, personBusy] = await Promise.all([
      readSettings(scope, timeZone),
      readState(scope, today, now),
      readBusySince(scope.table, userId, now),
    ]);
    const outcome = check(state, settings, personBusy);
    if ('error' in outcome) return { write: null, result: refused(outcome) };
    // The check found the window among the existing types only, so the type is there.
    const type = state.types.find((t) => t.typeId === outcome.window.typeId)!;
    const stored = newAppointment({ appointmentId, userId, start, end, date, type, note, by, now, replaces: null });
    const write = [
      ...putAppointment(scope, stored),
      eventPut(scope, { type: 'appointment.booked', eventId, occurredAt: now, actor: by, appointment: stored }),
      putBusy(scope, stored),
      linkIsAcceptedUser(scope, userId),
    ];
    return {
      write,
      onConditionFailed: { item: write.length - 1, result: notFound('user_not_found') },
      result: { ok: true, value: { appointment: toResponseFields(stored, type.name), settings } },
    };
  });
}

// A new appointment as stored (docs/SHARED_CALENDAR_SPEC.md sections 8.1 and 13.2): `booked`,
// `version` 1, created and updated now by `by`, the cancellation fields null; `replaces` the old id
// in a change, else null. The booking and the change both build it here, so the attribute list is
// written once.
function newAppointment(a: {
  appointmentId: string;
  userId: string;
  start: string;
  end: string;
  date: string;
  type: { typeId: string; name: string };
  note: string | null;
  by: Actor;
  now: string;
  replaces: string | null;
}): AppointmentSnapshot {
  return {
    appointmentId: a.appointmentId,
    userId: a.userId,
    start: a.start,
    end: a.end,
    date: a.date,
    typeId: a.type.typeId,
    typeNameAtBooking: a.type.name,
    note: a.note,
    status: 'booked',
    createdAt: a.now,
    createdBy: actorItem(a.by),
    updatedAt: a.now,
    updatedBy: actorItem(a.by),
    cancelledAt: null,
    cancelledBy: null,
    cancelReason: null,
    replaces: a.replaces,
    replacedBy: null,
    version: 1,
  };
}

// `Put APPT` (`SK` `<start>#<appointmentId>`, the id not repeated) and `Put APPTID` (the pointer).
function putAppointment(scope: Scope, stored: AppointmentSnapshot): TransactItem[] {
  const sk = `${stored.start}#${stored.appointmentId}`;
  const { appointmentId, ...attributes } = stored;
  return [
    { Put: { TableName: scope.table, Item: { PK: pk(scope, APPT_PK), SK: sk, ...attributes } } },
    { Put: { TableName: scope.table, Item: { PK: pk(scope, `APPTID#${appointmentId}`), SK: 'APPTID', sk } } },
  ];
}

const eventPut = (scope: Scope, event: EventInput): TransactItem => ({ Put: { TableName: scope.table, Item: appointmentEvent(scope.calendarId, event) } });

// The response fields of a stored appointment (docs/SHARED_CALENDAR_SPEC.md section 11.5) but
// `cancellableUntil`: no userId, no version.
function toResponseFields(a: AppointmentSnapshot, typeName: string): StoredFields {
  return {
    appointmentId: a.appointmentId,
    userId: a.userId,
    start: a.start,
    end: a.end,
    date: a.date,
    typeId: a.typeId,
    typeName,
    note: a.note,
    status: a.status,
    createdAt: a.createdAt,
    createdBy: a.createdBy,
    updatedAt: a.updatedAt,
    updatedBy: a.updatedBy,
    cancelledAt: a.cancelledAt,
    cancelledBy: a.cancelledBy,
    cancelReason: a.cancelReason,
    replaces: a.replaces,
    replacedBy: a.replacedBy,
  };
}

// ── Listing (docs/SHARED_CALENDAR_SPEC.md section 11.1, route 16) ────────────────────────────────
// Reads of docs/SHARED_CALENDAR_SPEC.md section 13.2, no lock.

/**
 * Which appointments docs/SHARED_CALENDAR_SPEC.md section 11.1, route 16 selects: those dated
 * `from`..`to` (local dates, inclusive), or the upcoming ones. `all` is no route's: every
 * appointment the calendar holds, of any date, for the file of the closing mail
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2).
 */
export type AppointmentSelection = { from: string; to: string } | { upcoming: true } | { all: true };

/**
 * The filters of docs/SHARED_CALENDAR_SPEC.md section 11.1, route 16: the owner by `userId` (a
 * User caller: the token's `sub`; the Administrator's filter: the person named), or none (the
 * Administrator, everything); and the status.
 */
export type AppointmentFilter = {
  owner: { userId: string } | null;
  status: AppointmentStatus | 'all';
};

/**
 * What docs/SHARED_CALENDAR_SPEC.md section 11.1, route 16 answers before `cancellableUntil`: the
 * appointments, sorted by start, and the settings.
 */
export type AppointmentList = { appointments: ViewAppointment[]; settings: CalendarSettings };

/**
 * The appointments of docs/SHARED_CALENDAR_SPEC.md section 11.1, route 16, consistent and without
 * the lock (a read), with the settings and every type (for `typeName`):
 * - a range: `Query PK = APPT, SK BETWEEN <local midnight of from> AND <local midnight after to>`,
 *   the upper bound exclusive as in the view (readCalendarRange). An appointment never crosses
 *   midnight, so these are also the ones that overlap the range;
 * - upcoming: `Query PK = APPT, SK ≥ now − 24 h` (none lasts longer), keeping those with
 *   `end > now` (a time selection only; `status` filters it as it filters a range);
 * - all: `Query PK = APPT`, the whole partition.
 * Then the owner and the status filter, in code; sorted by start, then id (the SK order).
 */
export async function listAppointments(calendarId: string, selection: AppointmentSelection, filter: AppointmentFilter, now: string): Promise<AppointmentList> {
  const { timeZone } = calendarConfig();
  const scope = scopeOf(calendarId);
  const query =
    'all' in selection
      ? queryPartition(scope, APPT_PK)
      : 'upcoming' in selection
        ? queryPartition(scope, APPT_PK, new Date(Date.parse(now) - DAY_MS).toISOString())
        : queryPartition(scope, APPT_PK, toInstant(selection.from, '00:00', timeZone), toInstant(addDays(selection.to, 1), '00:00', timeZone));
  const [settings, types, items] = await Promise.all([readSettings(scope, timeZone), readTypes(scope), query]);
  const { owner, status } = filter;
  const kept = items
    .filter((item) => !('upcoming' in selection) || (item.end as string) > now)
    .filter((item) => owner === null || item.userId === owner.userId)
    .filter((item) => status === 'all' || item.status === status)
    .sort((a, b) => cmp(a.SK as string, b.SK as string));
  const typeNames = new Map(types.map((t) => [t.typeId, t.name]));
  return { appointments: kept.map((item) => toViewAppointment(item, typeNames)), settings };
}

// ── Cancelling and the note (docs/SHARED_CALENDAR_SPEC.md sections 8.3 and 8.5) ──────────────────
// Items APPTID, APPT, EVENT of docs/SHARED_CALENDAR_SPEC.md section 13.2, and the person's booked
// time, which a cancellation deletes.

/** An appointment write by id: the ids the handler made once per request, and who writes. */
export type AppointmentChange = { appointmentId: string; eventId: string; by: Actor };

// The APPT item as stored, every attribute but the keys, picked one by one through the view's
// mapper (the event snapshot); the response-only `typeName` it adds is left out.
function toSnapshot(item: Item): AppointmentSnapshot {
  const { userId, appointment } = toViewAppointment(item, new Map());
  const { appointmentId, start, end, date, typeId, note, status, createdAt, createdBy, updatedAt, updatedBy } = appointment;
  const { cancelledAt, cancelledBy, cancelReason, replaces, replacedBy } = appointment;
  return {
    appointmentId, userId, start, end, date, typeId,
    typeNameAtBooking: item.typeNameAtBooking as string,
    note, status, createdAt, createdBy, updatedAt, updatedBy,
    cancelledAt, cancelledBy, cancelReason, replaces, replacedBy,
    version: item.version as number,
  };
}

/**
 * An appointment by id (docs/SHARED_CALENDAR_SPEC.md sections 13.2 and 13.3): `GetItem APPTID#<id>`
 * for the pointer, then `GetItem APPT / <sk>`, both consistent. `null` when there is no pointer,
 * and also when the pointer names no item: that cannot happen through the API (the two are written
 * in one transaction and an appointment is never deleted), so it is treated as absent rather than
 * as an error.
 */
async function readAppointment(scope: Scope, appointmentId: string): Promise<AppointmentSnapshot | null> {
  const pointer = await documentClient.send(
    new GetCommand({ TableName: scope.table, Key: { PK: pk(scope, `APPTID#${appointmentId}`), SK: 'APPTID' }, ConsistentRead: true }),
  );
  if (!pointer.Item) return null;
  const { Item } = await documentClient.send(
    new GetCommand({ TableName: scope.table, Key: { PK: pk(scope, APPT_PK), SK: pointer.Item.sk as string }, ConsistentRead: true }),
  );
  return Item ? toSnapshot(Item) : null;
}

// The type's current name, or the snapshot once the type is gone (docs/SHARED_CALENDAR_SPEC.md
// R-TYPE-03 and section 8.1).
async function typeNameOf(scope: Scope, a: AppointmentSnapshot): Promise<string> {
  const { Item } = await documentClient.send(new GetCommand({ TableName: scope.table, Key: { PK: pk(scope, TYPE_PK), SK: a.typeId }, ConsistentRead: true }));
  return (Item?.name as string | undefined) ?? a.typeNameAtBooking;
}

// `Update APPT` with SET on the changed attributes only (an attribute this code does not know is
// kept), no condition of its own (every appointment write takes the lock).
function appointmentUpdate(scope: Scope, after: AppointmentSnapshot, set: Record<string, unknown>): TransactItem {
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = {};
  const parts = Object.entries(set).map(([attribute, value]) => {
    names[`#${attribute}`] = attribute;
    values[`:${attribute}`] = value;
    return `#${attribute} = :${attribute}`;
  });
  return {
    Update: {
      TableName: scope.table,
      Key: { PK: pk(scope, APPT_PK), SK: `${after.start}#${after.appointmentId}` },
      UpdateExpression: `SET ${parts.join(', ')}`,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
    },
  };
}

// The two items of a cancel or a note (docs/SHARED_CALENDAR_SPEC.md section 13.4) after the lock
// update: the `Update APPT`, and `Put
// EVENT` with the snapshot after the change.
function appointmentWrite(scope: Scope, after: AppointmentSnapshot, set: Record<string, unknown>, event: EventInput): TransactItem[] {
  return [appointmentUpdate(scope, after, set), eventPut(scope, event)];
}

// The old appointment of a cancel or a change, or one cancelled by the removal of its User, as
// stored after it (docs/SHARED_CALENDAR_SPEC.md sections 8.3 and 8.4,
// docs/MULTI_CALENDAR_ARCHITECTURE.md section 6.3): `cancelled` now by `by` with `reason`,
// `version` + 1; `replacedBy` the new id in a change. `set` is what the `Update` writes: exactly
// the attributes that changed.
function cancelled(
  before: AppointmentSnapshot,
  by: Actor,
  now: string,
  reason: CancelReason,
  replacedBy?: string,
): { after: AppointmentSnapshot; set: Record<string, unknown> } {
  const set: Record<string, unknown> = {
    status: 'cancelled',
    cancelledAt: now,
    cancelledBy: by,
    cancelReason: reason,
    ...(replacedBy === undefined ? {} : { replacedBy }),
    updatedAt: now,
    updatedBy: by,
    version: before.version + 1,
  };
  return { after: { ...before, ...set } as AppointmentSnapshot, set };
}

/** The cancel check (calendarRules.checkCancel) on the appointment read inside the attempt, or null. */
export type CancelCheck<C extends ApiErrorCode> = (appointment: AppointmentSnapshot | null, settings: CalendarSettings) => Refusal<C> | null;

/**
 * Cancels an appointment under the calendar's lock (docs/SHARED_CALENDAR_SPEC.md section 8.3).
 * Inside each attempt: the pointer and the settings, then the `APPT` item; `check` decides on them,
 * so a retry re-reads and re-checks (an appointment cancelled meanwhile answers what the check
 * says of it). Then one transaction of four items: the lock update; `Update APPT` SET `status`
 * `cancelled`, `cancelledAt` and `updatedAt` now, `cancelledBy` and `updatedBy` the caller,
 * `cancelReason` `cancelled`, `version` + 1; `Put EVENT` `appointment.cancelled`; `Delete` of the
 * person's booked time. A cancellation frees time, so it takes no person's lock
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.3). Answers the appointment as stored after the
 * cancel.
 */
export async function cancelAppointment<C extends ApiErrorCode>(
  calendarId: string,
  change: AppointmentChange,
  now: string,
  check: CancelCheck<C>,
): Promise<Locked<Checked<StoredAppointment, C>>> {
  const { timeZone } = calendarConfig();
  const scope = scopeOf(calendarId);
  return withCalendarLock<Checked<StoredAppointment, C>>(calendarId, async () => {
    const [settings, before] = await Promise.all([readSettings(scope, timeZone), readAppointment(scope, change.appointmentId)]);
    const refusal = check(before, settings);
    if (refusal) return { write: null, result: refused(refusal) };
    const by = actorItem(change.by);
    // The check refuses a missing appointment, so it is there.
    const { after, set } = cancelled(before!, by, now, 'cancelled');
    const event: EventInput = { type: 'appointment.cancelled', eventId: change.eventId, occurredAt: now, actor: by, appointment: after };
    return {
      write: [...appointmentWrite(scope, after, set, event), deleteBusy(scope, after)],
      result: { ok: true, value: { appointment: toResponseFields(after, await typeNameOf(scope, after)), settings } },
    };
  });
}

/** The note check (calendarRules.checkNote) on the appointment read inside the attempt, or null. */
export type NoteCheck = (appointment: AppointmentSnapshot | null) => NoteRefusal | { unchanged: boolean };

/** What a note write answers: the appointment, and whether it was written (`unchanged`: nothing was). */
export type NotedAppointment = StoredAppointment & { unchanged: boolean };

/**
 * Sets or clears the note of an appointment under the lock (docs/SHARED_CALENDAR_SPEC.md section
 * 8.5). Inside each attempt: the pointer and the settings, then the `APPT` item; `check` decides. A
 * note equal to the stored one writes nothing, not even the lock: the stored appointment is
 * answered as it is. Otherwise one transaction of three items: the lock update; `Update APPT` SET
 * `note`, `updatedAt` now, `updatedBy` the caller, `version` + 1; `Put EVENT`
 * `appointment.note_updated`. `note` is already trimmed, an empty one `null`
 * (docs/SHARED_CALENDAR_SPEC.md R-BOOK-11).
 */
export async function updateAppointmentNote(
  calendarId: string,
  change: AppointmentChange & { note: string | null },
  now: string,
  check: NoteCheck,
): Promise<Locked<Checked<NotedAppointment, NoteRefusal['error']>>> {
  const { timeZone } = calendarConfig();
  const scope = scopeOf(calendarId);
  return withCalendarLock<Checked<NotedAppointment, NoteRefusal['error']>>(calendarId, async () => {
    const [settings, before] = await Promise.all([readSettings(scope, timeZone), readAppointment(scope, change.appointmentId)]);
    const outcome = check(before);
    if ('error' in outcome) return { write: null, result: refused(outcome) };
    // The check refuses a missing appointment, so it is there.
    const stored = before!;
    const typeName = await typeNameOf(scope, stored);
    if (outcome.unchanged) {
      return { write: null, result: { ok: true, value: { appointment: toResponseFields(stored, typeName), settings, unchanged: true } } };
    }
    const by = actorItem(change.by);
    const after: AppointmentSnapshot = { ...stored, note: change.note, updatedAt: now, updatedBy: by, version: stored.version + 1 };
    const set = { note: change.note, updatedAt: now, updatedBy: by, version: after.version };
    return {
      write: appointmentWrite(scope, after, set, { type: 'appointment.note_updated', eventId: change.eventId, occurredAt: now, actor: by, appointment: after }),
      result: { ok: true, value: { appointment: toResponseFields(after, typeName), settings, unchanged: false } },
    };
  });
}

// ── Changing (docs/SHARED_CALENDAR_SPEC.md section 8.4) ──────────────────────────────────────────
// The APPTID, APPT and EVENT items of docs/SHARED_CALENDAR_SPEC.md section 13.2, and the person's
// booked times.

/** What the handler decided before the lock: the ids (made once per request), the new times, the note. */
export type NewChange = {
  /** The old appointment, from the path. */
  appointmentId: string;
  newAppointmentId: string;
  eventId: string;
  /** The times docs/SHARED_CALENDAR_SPEC.md R-BOOK-02 accepted, `end` filled in. */
  start: string;
  end: string;
  /**
   * As docs/SHARED_CALENDAR_SPEC.md R-CHG-03 says: `undefined` keeps the old note; otherwise the
   * new one, trimmed, an empty one null.
   */
  note: string | null | undefined;
  by: Actor;
};

/**
 * The change check (calendarRules.checkChange), on the old appointment (or null), the state, the
 * settings and the booked times of the old appointment's User in every calendar (none when there
 * is no old appointment), all read inside the locked attempt: a refusal, or the effective window
 * of the new appointment.
 */
export type ChangeCheck<C extends ApiErrorCode> = (
  appointment: AppointmentSnapshot | null,
  state: CalendarState,
  settings: CalendarSettings,
  personBusy: BusyInterval[],
) => Refusal<C> | { window: { typeId: string } };

/** What a change answers before `cancellableUntil`: both appointments as stored, and the settings. */
export type ChangedAppointments = {
  cancelled: StoredFields;
  booked: StoredFields;
  settings: CalendarSettings;
};

/**
 * Changes an appointment under the calendar's lock and the person's (docs/SHARED_CALENDAR_SPEC.md
 * sections 8.4 and 13.4, docs/MULTI_CALENDAR_ARCHITECTURE.md sections 10.3 and 10.4). The person
 * is the old appointment's User, who never changes, so the appointment is read once before the
 * locks to learn whose lock to take; an appointment not there at that read is absent for the
 * whole request, which then takes the calendar's lock alone and writes nothing. Inside each
 * attempt it reads the settings, the availability state, the old appointment by id (pointer, then
 * `APPT`) and the person's booked times from now − 24 h in every calendar, and `check` decides on
 * them, so a retry re-reads and re-checks. Then one transaction of nine items: the two lock
 * updates; `Update` of the old `APPT` (cancelled, `cancelReason` `changed`, `replacedBy` the new
 * id, `version` + 1); `Put` of the new `APPT` (`replaces` the old id, the old one's User, the note
 * of docs/SHARED_CALENDAR_SPEC.md R-CHG-03, the window's type) and its `APPTID`; `Put EVENT`
 * `appointment.changed` with `previous`, the old one as stored after the change; `Delete` of the
 * old booked time and `Put` of the new one; the `ConditionCheck` that the User's link to the
 * calendar is accepted with the role `user`, whose failure answers `user_not_found` without a
 * retry. Each `typeName` is the current name from the state's types, or the snapshot once the
 * type is gone.
 */
export async function changeAppointment<C extends ApiErrorCode>(
  calendarId: string,
  change: NewChange,
  today: string,
  now: string,
  check: ChangeCheck<C>,
): Promise<Locked<Checked<ChangedAppointments, C | 'user_not_found'>>> {
  const { timeZone } = calendarConfig();
  const scope = scopeOf(calendarId);
  const { newAppointmentId, eventId, start, end } = change;
  const by = actorItem(change.by);
  const owner = (await readAppointment(scope, change.appointmentId))?.userId;
  const locks = owner === undefined ? [lockKey(scope)] : [lockKey(scope), personLockKey(owner)];
  return withLock<Checked<ChangedAppointments, C | 'user_not_found'>>(scope.table, locks, async () => {
    const [settings, state, before, personBusy] = await Promise.all([
      readSettings(scope, timeZone),
      readState(scope, today, now),
      owner === undefined ? null : readAppointment(scope, change.appointmentId),
      owner === undefined ? [] : readBusySince(scope.table, owner, now),
    ]);
    const outcome = check(before, state, settings, personBusy);
    if ('error' in outcome) return { write: null, result: refused(outcome) };
    // The check refuses a missing appointment and finds the window among the existing types only.
    const old = before!;
    const type = state.types.find((t) => t.typeId === outcome.window.typeId)!;
    const booked = newAppointment({
      appointmentId: newAppointmentId,
      userId: old.userId,
      start,
      end,
      date: localDateOf(start, timeZone),
      type,
      note: change.note === undefined ? old.note : change.note,
      by,
      now,
      replaces: old.appointmentId,
    });
    const { after, set } = cancelled(old, by, now, 'changed', newAppointmentId);
    const oldTypeName = state.types.find((t) => t.typeId === after.typeId)?.name ?? after.typeNameAtBooking;
    const write = [
      appointmentUpdate(scope, after, set),
      ...putAppointment(scope, booked),
      eventPut(scope, { type: 'appointment.changed', eventId, occurredAt: now, actor: by, appointment: booked, previous: after }),
      deleteBusy(scope, after),
      putBusy(scope, booked),
      linkIsAcceptedUser(scope, old.userId),
    ];
    return {
      write,
      onConditionFailed: { item: write.length - 1, result: notFound('user_not_found') },
      result: {
        ok: true,
        value: { cancelled: toResponseFields(after, oldTypeName), booked: toResponseFields(booked, type.name), settings },
      },
    };
  });
}

// ── Removing a User from a calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md section 6.3) ───────────
// The link's two items, and the APPT and EVENT items and the booked times of the person's
// appointments in the calendar.

/**
 * What a removal did. `removed`: the link, of a User in whatever state, was deleted, or there was
 * no link and appointments of the person were still there to cancel, left by a removal that
 * failed after its first chunk. `not_found`: no link and nothing to cancel. `administrator`: the
 * link is the calendar's Administrator's, and nothing was done. `cancelledCount` counts the
 * appointments cancelled, `attempts` the lock attempts over every chunk.
 */
export type UserRemoval = { outcome: 'removed' | 'not_found' | 'administrator'; cancelledCount: number; attempts: number };

/**
 * Appointments cancelled per transaction: three items each, plus two locks and the link's two
 * items in the first one, 94, inside DynamoDB's limit of 100 items a transaction
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.3).
 */
export const REMOVAL_CHUNK = 30;

/**
 * Removes a User from a calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md section 6.3): deletes the
 * link and cancels the person's appointments of this calendar that are `booked` and not yet ended
 * (`end > now`, one in progress included), in chunks, each its own transaction. No other calendar
 * of the person is read or written.
 *
 * The first chunk runs under the calendar's lock and the person's. Inside the attempt it reads the
 * link and `APPT` from now − 24 h, kept in code by `userId`. An Administrator's link stops the
 * removal. Otherwise it writes the two lock updates, the `Delete` of the link's two items, and up
 * to 30 × (`Update APPT` cancelled with `cancelReason` `user_removed`, `Put EVENT`
 * `appointment.cancelled`, `Delete` of the booked time): with the link gone in this transaction, a
 * booking for the person that races with it fails its check of the link. Each later chunk runs
 * under the calendar's lock alone, a cancellation freeing time, and writes the next 30. A chunk
 * re-reads, so a retry or the next chunk skips what is already cancelled.
 *
 * `newEventId` is called once per appointment, on first sight: a retry writes the same event id.
 * A failure in any chunk is thrown (ConcurrentUpdateError after three lost locks); the chunks
 * already written stay written, and a repeated removal, which finds no link, cancels the rest.
 */
export async function removeUser(calendarId: string, userId: string, by: Actor, now: string, newEventId: () => string): Promise<UserRemoval> {
  const scope = scopeOf(calendarId);
  const actor = actorItem(by);
  const since = new Date(Date.parse(now) - DAY_MS).toISOString();
  const eventIds = new Map<string, string>();
  const eventIdOf = (appointmentId: string) => {
    if (!eventIds.has(appointmentId)) eventIds.set(appointmentId, newEventId());
    return eventIds.get(appointmentId)!;
  };
  // The next appointments to cancel, read inside an attempt, with the items that cancel them.
  const nextChunk = async () => {
    const items = await queryPartition(scope, APPT_PK, since);
    const active = items.filter((item) => item.userId === userId && item.status === 'booked' && (item.end as string) > now).map(toSnapshot);
    const taken = active.slice(0, REMOVAL_CHUNK);
    const writes = taken.flatMap((before) => {
      const { after, set } = cancelled(before, actor, now, 'user_removed');
      const event: EventInput = { type: 'appointment.cancelled', eventId: eventIdOf(after.appointmentId), occurredAt: now, actor, appointment: after };
      return [...appointmentWrite(scope, after, set, event), deleteBusy(scope, after)];
    });
    return { writes, count: taken.length, more: active.length > taken.length };
  };

  type Chunk = { outcome: UserRemoval['outcome']; count: number; more: boolean };
  const first = await withCalendarAndPersonLock<Chunk>(scope, userId, async () => {
    const [link, chunk] = await Promise.all([readLink(calendarId, userId), nextChunk()]);
    if (link?.role === 'admin') return { write: null, result: { outcome: 'administrator', count: 0, more: false } };
    if (!link && chunk.count === 0) return { write: null, result: { outcome: 'not_found', count: 0, more: false } };
    return {
      write: [...(link ? deleteLinkItems(scope.table, calendarId, userId) : []), ...chunk.writes],
      result: { outcome: 'removed', count: chunk.count, more: chunk.more },
    };
  });
  let cancelledCount = first.result.count;
  let attempts = first.attempts;
  for (let more = first.result.more; more; ) {
    const chunk = await withCalendarLock(calendarId, async () => {
      const next = await nextChunk();
      return { write: next.count === 0 ? null : next.writes, result: next };
    });
    cancelledCount += chunk.result.count;
    attempts += chunk.attempts;
    more = chunk.result.more;
  }
  return { outcome: first.result.outcome, cancelledCount, attempts };
}

// ── Calendars and links (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.2) ──────────────────────
// What lies outside any one calendar: the calendars there are, the name each one holds alone, and
// the links that say who is what in which calendar. No name of a person and no address is stored.

/** Who made a calendar or sent an invitation: a super-user, or a calendar's Administrator. */
export type LinkActor = { id: string; role: AccessRole };

/** What a calendar's item keeps of its own Anthropic API key: never the key. */
export type AssistantKeyRecord = { endsWith: string; setAt: string; setBy: LinkActor; responsibleAt: string };

/** A calendar as it is stored: item CALENDARS / <calendarId>. */
export type CalendarRecord = {
  calendarId: string;
  name: string;
  nameKey: string;
  state: CalendarLifeState;
  administratorId: string;
  createdAt: string;
  createdBy: LinkActor;
  /** The calendar's own privacy notice, a text its Administrator typed; absent while it has none. */
  privacyNotice?: string;
  /**
   * Whether the assistant may answer in this calendar with the platform's Anthropic API key
   * (docs/CALENDAR_KEYS_ARCHITECTURE.md section 9). An item that holds no such attribute reads as
   * true: a calendar made before the attribute existed keeps the assistant it had.
   */
  globalKeyAllowed: boolean;
  /**
   * What is kept of the calendar's own Anthropic API key, which is itself in Parameter Store: its
   * last characters, when it was saved and by whom, and when that person ticked the box that
   * says the key's account is theirs to answer for. Absent while the calendar has no key.
   */
  assistantKey?: AssistantKeyRecord;
  /** When the closing mail of a calendar being deleted was handed to SES for every recipient; absent until then. */
  closingMailAt?: string;
  /**
   * The identifiers of the people whose closing mail was handed to SES, in the order of the
   * identifiers; absent until the first one.
   */
  closingMailedTo?: string[];
};

/**
 * A link between a person and a calendar: one fact stored as two items, by calendar
 * (CAL#<calendarId>#LINK / <personId>) and by person (PERSON#<personId>#LINK / <calendarId>), which
 * are written, changed and deleted in one transaction and so never disagree.
 */
export type LinkRecord = {
  calendarId: string;
  personId: string;
  role: LinkRole;
  state: LinkState;
  invitedAt: string;
  invitedBy: LinkActor;
  acceptedAt: string | null;
  declinedAt: string | null;
};

const calendarKey = (calendarId: string) => ({ PK: CALENDARS_PARTITION, SK: calendarId });
const linkByCalendarKey = (calendarId: string, personId: string) => ({ PK: calendarPartition(calendarId, 'LINK'), SK: personId });
const linkByPersonKey = (calendarId: string, personId: string) => ({ PK: personPartition(personId, 'LINK'), SK: calendarId });

const linkActor = (item: unknown): LinkActor => {
  const { id, role } = item as LinkActor;
  return { id, role };
};

// Whether an attribute is what a calendar's item keeps of a key: its three texts and who saved it.
function isAssistantKey(value: unknown): value is AssistantKeyRecord {
  const key = value as Partial<AssistantKeyRecord> | null | undefined;
  return typeof key?.endsWith === 'string' && typeof key.setAt === 'string' && typeof key.responsibleAt === 'string' && typeof key.setBy?.id === 'string';
}

const toAssistantKey = ({ endsWith, setAt, setBy, responsibleAt }: AssistantKeyRecord): AssistantKeyRecord => ({ endsWith, setAt, setBy: linkActor(setBy), responsibleAt });

function toCalendar(item: Item): CalendarRecord {
  return {
    calendarId: item.SK as string,
    name: item.name as string,
    nameKey: item.nameKey as string,
    state: item.state as CalendarLifeState,
    administratorId: item.administratorId as string,
    createdAt: item.createdAt as string,
    createdBy: linkActor(item.createdBy),
    ...(typeof item.privacyNotice === 'string' && { privacyNotice: item.privacyNotice }),
    globalKeyAllowed: item.globalKeyAllowed !== false,
    ...(isAssistantKey(item.assistantKey) && { assistantKey: toAssistantKey(item.assistantKey) }),
    ...(typeof item.closingMailAt === 'string' && { closingMailAt: item.closingMailAt }),
    // Stored as a set of strings, which holds each identifier once.
    ...(item.closingMailedTo instanceof Set && { closingMailedTo: [...(item.closingMailedTo as Set<string>)].sort() }),
  };
}

function toLink(item: Item): LinkRecord {
  return {
    calendarId: item.calendarId as string,
    personId: item.personId as string,
    role: item.role as LinkRole,
    state: item.state as LinkState,
    invitedAt: item.invitedAt as string,
    invitedBy: linkActor(item.invitedBy),
    acceptedAt: (item.acceptedAt as string | null | undefined) ?? null,
    declinedAt: (item.declinedAt as string | null | undefined) ?? null,
  };
}

// The two items of one link, each a whole Put: the same attributes under the two keys.
function putLink(table: string, link: LinkRecord): TransactItem[] {
  return [linkByCalendarKey(link.calendarId, link.personId), linkByPersonKey(link.calendarId, link.personId)].map((key) => ({
    Put: { TableName: table, Item: { ...key, ...link } },
  }));
}

// The two items of one link, deleted together.
function deleteLinkItems(table: string, calendarId: string, personId: string): TransactItem[] {
  return [linkByCalendarKey(calendarId, personId), linkByPersonKey(calendarId, personId)].map((key) => ({ Delete: { TableName: table, Key: key } }));
}

// The condition every write of a link carries: its calendar exists and is not being deleted.
const calendarIsActive = (table: string, calendarId: string): TransactItem => ({
  ConditionCheck: {
    TableName: table,
    Key: calendarKey(calendarId),
    ConditionExpression: '#state = :active',
    ExpressionAttributeNames: { '#state': 'state' },
    ExpressionAttributeValues: { ':active': 'active' satisfies CalendarLifeState },
  },
});

/** One calendar, or null when none has the identifier. A consistent read. */
export async function readCalendar(calendarId: string): Promise<CalendarRecord | null> {
  const { Item } = await documentClient.send(new GetCommand({ TableName: calendarConfig().table, Key: calendarKey(calendarId), ConsistentRead: true }));
  return Item ? toCalendar(Item) : null;
}

/** Every calendar, in the order of the identifiers, which is the order they were made in. */
export async function listCalendars(): Promise<CalendarRecord[]> {
  return (await queryKey(calendarConfig().table, CALENDARS_PARTITION)).map(toCalendar);
}

export type NewCalendar = { calendarId: string; name: string; administratorId: string; by: LinkActor };

/**
 * Makes a calendar with the pending link of the person invited as its Administrator
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.1), in one transaction under that person's lock:
 * the calendar, its name and the link's two items. The name's item is written only if no calendar
 * holds the name, compared without case: otherwise nothing is written and the answer is
 * `calendar_name_taken`. The new calendar may not use the platform's Anthropic API key: it has the
 * assistant once a key of its own is saved or a super-user allows the platform's
 * (docs/CALENDAR_KEYS_ARCHITECTURE.md decision D4).
 */
export async function createCalendar(calendar: NewCalendar, now: string): Promise<Locked<Checked<CalendarRecord, 'calendar_name_taken'>>> {
  const table = calendarConfig().table;
  const { calendarId, name, administratorId, by } = calendar;
  const record: CalendarRecord = { calendarId, name, nameKey: calendarNameKey(name), state: 'active', administratorId, createdAt: now, createdBy: { id: by.id, role: by.role }, globalKeyAllowed: false };
  const link: LinkRecord = { calendarId, personId: administratorId, role: 'admin', state: 'pending', invitedAt: now, invitedBy: record.createdBy, acceptedAt: null, declinedAt: null };
  const unused = 'attribute_not_exists(PK)';
  return withLock<Checked<CalendarRecord, 'calendar_name_taken'>>(table, [personLockKey(administratorId)], async () => ({
    write: [
      { Put: { TableName: table, Item: { PK: calendarNamePartition(record.nameKey), SK: 'CALNAME', calendarId }, ConditionExpression: unused } },
      { Put: { TableName: table, Item: { ...calendarKey(calendarId), name, nameKey: record.nameKey, state: record.state, administratorId, createdAt: now, createdBy: record.createdBy, globalKeyAllowed: false }, ConditionExpression: unused } },
      ...putLink(table, link),
    ],
    result: { ok: true as const, value: record },
    onConditionFailed: { item: 0, result: refused({ error: 'calendar_name_taken' as const }) },
  }));
}

/** A person's link to a calendar, or null. One consistent read, of the item by calendar. */
export async function readLink(calendarId: string, personId: string): Promise<LinkRecord | null> {
  const { Item } = await documentClient.send(
    new GetCommand({ TableName: calendarConfig().table, Key: linkByCalendarKey(calendarId, personId), ConsistentRead: true }),
  );
  return Item ? toLink(Item) : null;
}

/** Every link of a calendar, whatever its state, in the order of the people's identifiers. */
export async function linksOfCalendar(calendarId: string): Promise<LinkRecord[]> {
  return (await queryKey(calendarConfig().table, calendarPartition(calendarId, 'LINK'))).map(toLink);
}

/** Every link of a person, whatever its state, in the order of the calendars' identifiers. */
export async function linksOfPerson(personId: string): Promise<LinkRecord[]> {
  return (await queryKey(calendarConfig().table, personPartition(personId, 'LINK'))).map(toLink);
}

/**
 * What a write of a link answers: the link as it is after the write, or why nothing was written.
 * `calendar_not_found`: the calendar does not exist or is being deleted. `no_link`: the person has
 * no link to the calendar. `wrong_state`: the link is not in the state the write starts from, and
 * `link` is the link as it is. `administrator`: the link is the calendar's Administrator's, which
 * ends only with the calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md decision K9).
 */
export type LinkWrite =
  | { ok: true; link: LinkRecord }
  | { ok: false; reason: 'calendar_not_found' | 'no_link' | 'administrator' }
  | { ok: false; reason: 'wrong_state'; link: LinkRecord };

// A write of one link, under its person's lock (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.4):
// the link is read inside the attempt, `decide` answers a refusal or the items to write with the
// link they leave, and the calendar's condition goes first among them.
function writeLinkLocked(
  calendarId: string,
  personId: string,
  decide: (table: string, link: LinkRecord | null) => Extract<LinkWrite, { ok: false }> | { write: TransactItem[]; link: LinkRecord },
): Promise<Locked<LinkWrite>> {
  const table = calendarConfig().table;
  return withLock<LinkWrite>(table, [personLockKey(personId)], async () => {
    const decided = decide(table, await readLink(calendarId, personId));
    if ('ok' in decided) return { write: null, result: decided };
    return {
      write: [calendarIsActive(table, calendarId), ...decided.write],
      result: { ok: true, link: decided.link },
      onConditionFailed: { item: 0, result: { ok: false, reason: 'calendar_not_found' } },
    };
  });
}

/**
 * Invites a person as a User of a calendar: writes the link `pending`
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 3.2, arrows 1 and 4). A person with no link, or
 * with a declined one, is invited; a pending or an accepted link is left as it is (`wrong_state`).
 */
export function inviteUser(calendarId: string, personId: string, by: LinkActor, now: string): Promise<Locked<LinkWrite>> {
  return writeLinkLocked(calendarId, personId, (table, link) => {
    if (link && link.state !== 'declined') return { ok: false, reason: 'wrong_state', link };
    const invited: LinkRecord = { calendarId, personId, role: 'user', state: 'pending', invitedAt: now, invitedBy: { id: by.id, role: by.role }, acceptedAt: null, declinedAt: null };
    return { write: putLink(table, invited), link: invited };
  });
}

// The invited person's answer: a pending link becomes `accepted` or `declined`, with its instant.
function answerLink(calendarId: string, personId: string, state: 'accepted' | 'declined', now: string): Promise<Locked<LinkWrite>> {
  return writeLinkLocked(calendarId, personId, (table, link) => {
    if (!link) return { ok: false, reason: 'no_link' };
    if (link.state !== 'pending') return { ok: false, reason: 'wrong_state', link };
    const answered: LinkRecord = { ...link, state, ...(state === 'accepted' ? { acceptedAt: now } : { declinedAt: now }) };
    return { write: putLink(table, answered), link: answered };
  });
}

/** The invited person accepts: from the next request the calendar is theirs, with the link's role. */
export function acceptLink(calendarId: string, personId: string, now: string): Promise<Locked<LinkWrite>> {
  return answerLink(calendarId, personId, 'accepted', now);
}

/** The invited person declines: the link stays, shown to whoever invited, and gives no access. */
export function declineLink(calendarId: string, personId: string, now: string): Promise<Locked<LinkWrite>> {
  return answerLink(calendarId, personId, 'declined', now);
}

/**
 * Deletes a User's link, whatever its state: both items, in one transaction. The answer's link is
 * the one deleted. The Administrator's link is never deleted here.
 */
export function deleteLink(calendarId: string, personId: string): Promise<Locked<LinkWrite>> {
  return writeLinkLocked(calendarId, personId, (table, link) => {
    if (!link) return { ok: false, reason: 'no_link' };
    if (link.role === 'admin') return { ok: false, reason: 'administrator' };
    return { write: deleteLinkItems(table, calendarId, personId), link };
  });
}

/**
 * Whether a person has no link left, of any state, to any calendar: the question asked before
 * their account is deleted (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.4). The links are read
 * under the person's lock, and a "none" moves the lock on in a transaction of its own: a link
 * written for the person at the same moment takes the same lock, so one of the two loses it and
 * tries again, and this one then sees the link. With a link left nothing is written.
 */
export async function personHasNoLink(personId: string): Promise<boolean> {
  const { result } = await withLock<boolean>(calendarConfig().table, [personLockKey(personId)], async () => {
    const none = (await linksOfPerson(personId)).length === 0;
    return none ? { write: [], result: true } : { write: null, result: false };
  });
  return result;
}

// ── A calendar's life (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7) ───────────────────────────
// The name changed, the deletion asked, and the erasing of everything the calendar holds.

const calendarNameKeyOf = (nameKey: string) => ({ PK: calendarNamePartition(nameKey), SK: 'CALNAME' });

/**
 * Gives a calendar a new name (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.1), in one
 * transaction: the calendar's item, only while it is `active` and still holds the name read, and,
 * when the name differs by more than its case, the new name's item, written only if no calendar
 * holds that name, with the old name's item deleted. The same name in another case is the
 * calendar's own and moves nothing; the very same name writes nothing.
 *
 * `calendar_not_found`: no calendar has the identifier, or it is being deleted, whose name nobody
 * may change. `calendar_name_taken`: another calendar holds the name, compared without case. A
 * calendar renamed by somebody else between the read and the write throws ConcurrentUpdateError.
 */
export async function renameCalendar(calendarId: string, name: string): Promise<Checked<CalendarRecord, 'calendar_not_found' | 'calendar_name_taken'>> {
  const table = calendarConfig().table;
  const calendar = await readCalendar(calendarId);
  if (!calendar || calendar.state !== 'active') return notFound('calendar_not_found');
  if (calendar.name === name) return { ok: true, value: calendar };
  const nameKey = calendarNameKey(name);
  const moved = nameKey !== calendar.nameKey;
  const write: TransactItem[] = [
    {
      Update: {
        TableName: table,
        Key: calendarKey(calendarId),
        UpdateExpression: 'SET #name = :name, #nameKey = :nameKey',
        ConditionExpression: '#state = :active AND #nameKey = :held',
        ExpressionAttributeNames: { '#name': 'name', '#nameKey': 'nameKey', '#state': 'state' },
        ExpressionAttributeValues: { ':name': name, ':nameKey': nameKey, ':active': 'active' satisfies CalendarLifeState, ':held': calendar.nameKey },
      },
    },
    ...(moved
      ? [
          { Put: { TableName: table, Item: { ...calendarNameKeyOf(nameKey), calendarId }, ConditionExpression: 'attribute_not_exists(PK)' } },
          { Delete: { TableName: table, Key: calendarNameKeyOf(calendar.nameKey) } },
        ]
      : []),
  ];
  try {
    await documentClient.send(new TransactWriteCommand({ TransactItems: write }));
  } catch (err) {
    // The calendar's own condition is looked at first: a calendar that is gone or being deleted
    // is not found, whatever its new name.
    if (conditionFailedAt(err, 0)) {
      const again = await readCalendar(calendarId);
      if (!again || again.state !== 'active') return notFound('calendar_not_found');
      throw new ConcurrentUpdateError(1);
    }
    if (moved && conditionFailedAt(err, 1)) return refused({ error: 'calendar_name_taken' as const });
    throw err;
  }
  return { ok: true, value: { ...calendar, name, nameKey } };
}

/**
 * Writes a calendar's own privacy notice, or takes it away with null
 * (docs/GDPR_ANALYSIS.md section 6, G1): one conditional write of the calendar's item, only while
 * it is `active`. Answers false when no calendar has the identifier or it is being deleted.
 */
export async function setPrivacyNotice(calendarId: string, notice: string | null): Promise<boolean> {
  const update: TransactItem = {
    Update: {
      TableName: calendarConfig().table,
      Key: calendarKey(calendarId),
      UpdateExpression: notice === null ? 'REMOVE #notice' : 'SET #notice = :notice',
      ConditionExpression: '#state = :active',
      ExpressionAttributeNames: { '#notice': 'privacyNotice', '#state': 'state' },
      ExpressionAttributeValues: { ':active': 'active' satisfies CalendarLifeState, ...(notice !== null && { ':notice': notice }) },
    },
  };
  try {
    await documentClient.send(new TransactWriteCommand({ TransactItems: [update] }));
  } catch (err) {
    if (conditionFailedAt(err, 0)) return false;
    throw err;
  }
  return true;
}

/**
 * Writes whether the assistant may answer in a calendar with the platform's Anthropic API key
 * (docs/CALENDAR_KEYS_ARCHITECTURE.md section 9): one conditional write of the calendar's item,
 * only while it is `active`. Answers false when no calendar has the identifier or it is being
 * deleted.
 */
export async function setGlobalKeyAllowed(calendarId: string, allowed: boolean): Promise<boolean> {
  return updateActiveCalendar(calendarId, 'SET #allowed = :allowed', { '#allowed': 'globalKeyAllowed' }, { ':allowed': allowed });
}

// One conditional write of the calendar's item, only while it is `active`: false when no calendar
// has the identifier or it is being deleted.
async function updateActiveCalendar(calendarId: string, expression: string, names: Record<string, string>, values: Record<string, unknown> = {}): Promise<boolean> {
  const update: TransactItem = {
    Update: {
      TableName: calendarConfig().table,
      Key: calendarKey(calendarId),
      UpdateExpression: expression,
      ConditionExpression: '#state = :active',
      ExpressionAttributeNames: { ...names, '#state': 'state' },
      ExpressionAttributeValues: { ...values, ':active': 'active' satisfies CalendarLifeState },
    },
  };
  try {
    await documentClient.send(new TransactWriteCommand({ TransactItems: [update] }));
  } catch (err) {
    if (conditionFailedAt(err, 0)) return false;
    throw err;
  }
  return true;
}

/**
 * Writes what a calendar's item keeps of its own Anthropic API key, in the place of what it kept
 * (docs/CALENDAR_KEYS_ARCHITECTURE.md section 7): never the key, which is in Parameter Store.
 * Answers false when no calendar has the identifier or it is being deleted.
 */
export async function setAssistantKey(calendarId: string, key: AssistantKeyRecord): Promise<boolean> {
  return updateActiveCalendar(calendarId, 'SET #key = :key', { '#key': 'assistantKey' }, { ':key': toAssistantKey(key) });
}

/**
 * Removes what a calendar's item keeps of its own Anthropic API key; a calendar that keeps none
 * is written all the same, so the call can be repeated. Answers false when no calendar has the
 * identifier or it is being deleted.
 */
export async function removeAssistantKey(calendarId: string): Promise<boolean> {
  return updateActiveCalendar(calendarId, 'REMOVE #key', { '#key': 'assistantKey' });
}

/**
 * Marks a calendar as being deleted (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2, step 1): one
 * conditional write of its state, under no lock. From that write on no link of the calendar can be
 * written, since every write of a link carries the condition that its calendar is `active`.
 * Answers the calendar as it is stored after the call, or null when none has the identifier. A
 * calendar already `deleting` is answered as it is, with nothing written, so the call can be
 * repeated.
 */
export async function markCalendarDeleting(calendarId: string): Promise<CalendarRecord | null> {
  const table = calendarConfig().table;
  const calendar = await readCalendar(calendarId);
  if (!calendar || calendar.state === 'deleting') return calendar;
  try {
    await documentClient.send(new TransactWriteCommand({ TransactItems: [calendarStateUpdate(table, calendarId, '#state', 'deleting', 'active')] }));
  } catch (err) {
    // Somebody else marked it, or erased it, a moment ago: the answer is what is stored.
    if (conditionFailedAt(err, 0)) return readCalendar(calendarId);
    throw err;
  }
  return { ...calendar, state: 'deleting' };
}

// One attribute of the calendar's item set, only while the calendar is in the state given.
function calendarStateUpdate(table: string, calendarId: string, name: '#state' | '#closingMailAt', value: string, state: CalendarLifeState): TransactItem {
  return {
    Update: {
      TableName: table,
      Key: calendarKey(calendarId),
      UpdateExpression: `SET ${name} = :value`,
      ConditionExpression: state === 'active' ? '#state = :active' : '#state = :deleting',
      ExpressionAttributeNames: { '#state': 'state', ...(name === '#closingMailAt' && { '#closingMailAt': 'closingMailAt' }) },
      ExpressionAttributeValues: { ':value': value, [`:${state}`]: state },
    },
  };
}

/**
 * Remembers on a calendar being deleted that one person's closing mail was handed to SES
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2, step 2), so that a later run of the closing
 * mail writes to that person no second time: the identifier is added to a set on the calendar's
 * own item, which goes with the calendar when it is erased. One conditional write, which can be
 * repeated: false, writing nothing, when the calendar is not `deleting` or is gone.
 */
export async function markClosingMailRecipient(calendarId: string, personId: string): Promise<boolean> {
  const table = calendarConfig().table;
  try {
    await documentClient.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Update: {
              TableName: table,
              Key: calendarKey(calendarId),
              UpdateExpression: 'ADD #closingMailedTo :person',
              ConditionExpression: '#state = :deleting',
              ExpressionAttributeNames: { '#state': 'state', '#closingMailedTo': 'closingMailedTo' },
              ExpressionAttributeValues: { ':person': new Set([personId]), ':deleting': 'deleting' satisfies CalendarLifeState },
            },
          },
        ],
      }),
    );
    return true;
  } catch (err) {
    if (conditionFailedAt(err, 0)) return false;
    throw err;
  }
}

/**
 * Writes on a calendar being deleted that its closing mail was handed to SES for every recipient
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2, step 3), so that a second closing event sends
 * no second mail. One conditional write: false, writing nothing, when the calendar is not
 * `deleting` or is gone.
 */
export async function markClosingMailSent(calendarId: string, now: string): Promise<boolean> {
  const table = calendarConfig().table;
  try {
    await documentClient.send(new TransactWriteCommand({ TransactItems: [calendarStateUpdate(table, calendarId, '#closingMailAt', now, 'deleting')] }));
    return true;
  } catch (err) {
    if (conditionFailedAt(err, 0)) return false;
    throw err;
  }
}

// ── Erasing a calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2, steps 3 and 4) ─────────
// Everything a calendar being deleted holds in this table, deleted a page at a time by the eraser,
// which only loops over the functions below: they know where the items are. Each of them refuses
// a calendar that is not `deleting`, deletes only what it has just read, and can be called again
// after a run that stopped anywhere: what is left is found again from the start. The calendar's
// own item goes last (`eraseCalendarItself`), so a run that stopped finds the calendar still
// `deleting`.
//
// The pages are written under the calendar's lock: a write of the calendar that read before a
// page and writes after it (a removal that cancels an appointment just erased, which would write
// a part of it back) loses the lock and reads again.

/** The kinds of item the eraser deletes in pages, in the order it goes through them. */
export const ERASE_KINDS = ['appointments', 'events', 'types', 'patterns', 'overrides', 'windows', 'settings'] as const;
export type EraseKind = (typeof ERASE_KINDS)[number];

const ERASE_PARTITION: Record<EraseKind, string> = {
  appointments: APPT_PK,
  events: EVENT_KIND,
  types: TYPE_PK,
  patterns: PATTERN_PK,
  overrides: OVERRIDE_PK,
  windows: WINDOW_PK,
  settings: 'SETTINGS',
};

/**
 * Items read per page. An appointment is deleted with its pointer and, when it is `booked`, with
 * its person's booked time: 30 of them and the lock's update are 91 items, inside DynamoDB's limit
 * of 100 items a transaction (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.3). Any other item is
 * deleted alone: 90 and the lock's update are 91.
 */
export const ERASE_PAGE = { appointments: 30, others: 90 } as const;

/** What one page deleted: how many items of its kind, and whether more of that kind were left. */
export type ErasedPage = { deleted: number; more: boolean };

const isDeleting = async (calendarId: string) => (await readCalendar(calendarId))?.state === 'deleting';

const deleteItem = (table: string, key: { PK: unknown; SK: unknown }): TransactItem => ({ Delete: { TableName: table, Key: { PK: key.PK, SK: key.SK } } });

// The appointment, its pointer and, for one that is `booked`, the booked time under its person:
// without the last a person would stay busy for ever at a time of a calendar that is gone.
function appointmentDeletes(scope: Scope, item: Item): TransactItem[] {
  const sk = item.SK as string;
  const appointmentId = idOf(sk);
  return [
    deleteItem(scope.table, { PK: item.PK, SK: sk }),
    deleteItem(scope.table, { PK: pk(scope, `APPTID#${appointmentId}`), SK: 'APPTID' }),
    ...(item.status === 'booked' ? [deleteItem(scope.table, busyKey({ userId: item.userId as string, start: item.start as string, appointmentId }))] : []),
  ];
}

/**
 * Deletes one page of one kind of item of a calendar being deleted: the first items of the kind's
 * partition, in one transaction under the calendar's lock. `deleted` counts the items of the kind
 * (an appointment once, its pointer and its booked time not counted). Null, with nothing deleted,
 * when the calendar is not `deleting` or is gone. A lock lost three times throws
 * ConcurrentUpdateError; what earlier pages deleted stays deleted.
 */
export async function eraseCalendarPage(calendarId: string, kind: EraseKind): Promise<ErasedPage | null> {
  const scope = scopeOf(calendarId);
  if (!(await isDeleting(calendarId))) return null;
  const size = kind === 'appointments' ? ERASE_PAGE.appointments : ERASE_PAGE.others;
  const { result } = await withCalendarLock<ErasedPage>(calendarId, async () => {
    const { items, more } = await queryFirst(scope.table, pk(scope, ERASE_PARTITION[kind]), size);
    if (items.length === 0) return { write: null, result: { deleted: 0, more: false } };
    const write = items.flatMap((item) => (kind === 'appointments' ? appointmentDeletes(scope, item) : [deleteItem(scope.table, { PK: item.PK, SK: item.SK })]));
    return { write, result: { deleted: items.length, more } };
  });
  return result;
}

// ── Retention (docs/GDPR_ANALYSIS.md section 6, G2) ─────────────────────────────────────────────
// What is deleted because it is old, a page at a time, by the daily run of
// handlers/retention.ts, which only loops. Both kinds are sorted by an instant, the appointments
// by their start and the events by the moment they were written, so "older than the cut" is the
// start of the partition: one query, no scan.

/** The kinds of item the retention deletes in pages, in the order it goes through them. */
export const RETENTION_KINDS = ['appointments', 'events'] as const;
export type RetentionKind = (typeof RETENTION_KINDS)[number];

/**
 * Deletes one page of a calendar's appointments, or of its events, that are older than `before`,
 * an instant: the first of them, in one transaction under the calendar's lock, as every write of
 * the calendar is. An appointment goes with its pointer and, when it is still `booked`, with its
 * person's booked time, as in the erasing of a calendar; `deleted` counts the appointments, or the
 * events. An item whose instant is `before` itself is kept. Null, with nothing deleted, when the
 * calendar is not `active` or is gone: one being deleted is the eraser's. A lock lost three times
 * throws ConcurrentUpdateError; what earlier pages deleted stays deleted.
 */
export async function deleteOldPage(calendarId: string, kind: RetentionKind, before: string): Promise<ErasedPage | null> {
  const scope = scopeOf(calendarId);
  if ((await readCalendar(calendarId))?.state !== 'active') return null;
  const size = kind === 'appointments' ? ERASE_PAGE.appointments : ERASE_PAGE.others;
  const { result } = await withCalendarLock<ErasedPage>(calendarId, async () => {
    const page = await documentClient.send(
      new QueryCommand({
        TableName: scope.table,
        KeyConditionExpression: 'PK = :pk AND SK < :before',
        ExpressionAttributeValues: { ':pk': pk(scope, ERASE_PARTITION[kind]), ':before': before },
        ConsistentRead: true,
        Limit: size,
      })
    );
    const items = page.Items ?? [];
    if (items.length === 0) return { write: null, result: { deleted: 0, more: false } };
    const write = items.flatMap((item) => (kind === 'appointments' ? appointmentDeletes(scope, item) : [deleteItem(scope.table, { PK: item.PK, SK: item.SK })]));
    return { write, result: { deleted: items.length, more: page.LastEvaluatedKey !== undefined } };
  });
  return result;
}

/**
 * The first half of the erasing of one link of a calendar being deleted: the item under the
 * person (PERSON#<personId>#LINK / <calendarId>) is deleted, under the person's lock, as every
 * write of a link is. The item under the calendar stays until `eraseLink`, and between the two
 * the eraser ends the person's account if this was their last link
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.4): a run that stops in between finds the person
 * again in the calendar's links, where one that had deleted both items at once would have
 * forgotten whose account was left to end. False, with nothing deleted, when the calendar is not
 * `deleting` or is gone.
 */
export async function eraseLinkUnderPerson(calendarId: string, personId: string): Promise<boolean> {
  const table = calendarConfig().table;
  if (!(await isDeleting(calendarId))) return false;
  await withLock(table, [personLockKey(personId)], async () => ({ write: [deleteItem(table, linkByPersonKey(calendarId, personId))], result: null }));
  return true;
}

/**
 * The second half: the link's item under the calendar (CAL#<calendarId>#LINK / <personId>) is
 * deleted, under the calendar's lock, so that a booking for the person that read before it fails
 * its check of the link. False, with nothing deleted, when the calendar is not `deleting` or is
 * gone.
 */
export async function eraseLink(calendarId: string, personId: string): Promise<boolean> {
  const table = calendarConfig().table;
  if (!(await isDeleting(calendarId))) return false;
  await withCalendarLock(calendarId, async () => ({ write: [deleteItem(table, linkByCalendarKey(calendarId, personId))], result: null }));
  return true;
}

/**
 * The last write of the erasing: the calendar's own item, only while it is `deleting`, its name's
 * item, which frees the name for a new calendar, and its lock, in one transaction. The eraser
 * calls it once a whole pass over the calendar's kinds and links found nothing left. False, with
 * nothing deleted, when the calendar is not `deleting` or is gone.
 */
export async function eraseCalendarItself(calendarId: string): Promise<boolean> {
  const scope = scopeOf(calendarId);
  const calendar = await readCalendar(calendarId);
  if (calendar?.state !== 'deleting') return false;
  const itself: TransactItem = {
    Delete: {
      TableName: scope.table,
      Key: calendarKey(calendarId),
      ConditionExpression: '#state = :deleting',
      ExpressionAttributeNames: { '#state': 'state' },
      ExpressionAttributeValues: { ':deleting': 'deleting' satisfies CalendarLifeState },
    },
  };
  try {
    await documentClient.send(new TransactWriteCommand({ TransactItems: [itself, deleteItem(scope.table, calendarNameKeyOf(calendar.nameKey)), deleteItem(scope.table, lockKey(scope))] }));
    return true;
  } catch (err) {
    if (conditionFailedAt(err, 0)) return false;
    throw err;
  }
}
