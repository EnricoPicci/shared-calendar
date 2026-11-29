import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import type { AppointmentSnapshot } from '../../../src/lib/calendarEvents';
import type { CalendarState } from '../../../src/lib/calendarRules';

// The calendar every call of these tests names.
const CAL = '00000000000000000000000000';

// calendarDb.changeAppointment (docs/SHARED_CALENDAR_SPEC.md section 8.4): the reads inside the
// locked attempt, the nine-item transaction under the calendar's lock and the person's
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 10.3 and 10.4), the check of the link, the event's
// `previous` (docs/SHARED_CALENDAR_SPEC.md section 15.2), the retry. The scenario of
// docs/SHARED_CALENDAR_SPEC.md AC-22: now 2026-11-10T09:00Z; alice moves Monday 2026-11-16 09:00
// local (08:00Z) to 10:00 local (09:00Z). The module reads its configuration once per container, so
// every test imports a fresh copy.
type CalendarDb = typeof import('../../../src/lib/calendarDb');
let db: CalendarDb;

const ddb = mockClient(DynamoDBDocumentClient);
const TABLE = 'calendar-test';
const STUDIO = '01JC0000000000000000000001';
const POOL = '01JC0000000000000000000002';
const OLD_ID = '01M70NR5E0Q7R2C9T5XH3KD8MV';
const NEW_ID = '01M70NR5E0Q7R2C9T5XH3KD8NW';
const EVENT_ID = '01M70NR5E0Q7R2C9T5XH3KD8EV';
const BOOKED_AT = '2026-11-01T09:00:00.000Z';
const NOW = '2026-11-10T09:00:00.000Z';
const TODAY = '2026-11-10';
const OLD_START = '2026-11-16T08:00:00.000Z';
const OLD_END = '2026-11-16T09:00:00.000Z';
const NEW_START = '2026-11-16T09:00:00.000Z';
const NEW_END = '2026-11-16T10:00:00.000Z';
const OLD_SK = `${OLD_START}#${OLD_ID}`;
const NEW_SK = `${NEW_START}#${NEW_ID}`;
const ALICE = { id: 'sub-alice', role: 'user' } as const;
const ADMIN = { id: 'sub-admin', role: 'admin' } as const;
const VALUES = { cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null };
const SETTINGS = { timeZone: 'Europe/Rome', ...VALUES, updatedAt: null, updatedBy: null };

const transactionCancelled = (...codes: string[]) =>
  new TransactionCanceledException({
    message: `Transaction cancelled [${codes.join(', ')}]`,
    $metadata: {},
    CancellationReasons: codes.map((Code) => (Code === 'None' ? { Code } : { Code, Message: 'The conditional request failed' })),
  });
const NONE = Array.from({ length: 9 }, () => 'None');
const lockBusy = () => transactionCancelled('ConditionalCheckFailed', ...NONE.slice(1));
const personLockBusy = () => transactionCancelled('None', 'ConditionalCheckFailed', ...NONE.slice(2));
const CAL_LOCK = { PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' };
const PERSON_LOCK = { PK: 'PERSON#sub-alice#LOCK', SK: 'LOCK' };
const LINK = { PK: 'CAL#00000000000000000000000000#LINK', SK: 'sub-alice' };
const OLD_BUSY = { PK: 'PERSON#sub-alice#BUSY', SK: OLD_SK };

async function load(): Promise<CalendarDb> {
  vi.stubEnv('CALENDAR_TABLE', TABLE);
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.resetModules();
  return import('../../../src/lib/calendarDb');
}

const apptItem = (more: Record<string, unknown> = {}) => ({
  PK: 'CAL#00000000000000000000000000#APPT',
  SK: OLD_SK,
  userId: 'sub-alice',
  start: OLD_START,
  end: OLD_END,
  date: '2026-11-16',
  typeId: STUDIO,
  typeNameAtBooking: 'Old studio name',
  note: 'my note',
  status: 'booked',
  createdAt: BOOKED_AT,
  createdBy: ALICE,
  updatedAt: BOOKED_AT,
  updatedBy: ALICE,
  cancelledAt: null,
  cancelledBy: null,
  cancelReason: null,
  replaces: null,
  replacedBy: null,
  version: 3,
  ...more,
});
const oldSnapshot = (more: Partial<AppointmentSnapshot> = {}): AppointmentSnapshot => {
  const { PK, SK, ...attributes } = apptItem();
  void PK;
  void SK;
  return { appointmentId: OLD_ID, ...(attributes as Omit<AppointmentSnapshot, 'appointmentId'>), ...more };
};
// The old appointment as stored after the change by `by`.
const oldAfter = (by: typeof ALICE | typeof ADMIN = ALICE) =>
  oldSnapshot({ status: 'cancelled', cancelledAt: NOW, cancelledBy: by, cancelReason: 'changed', replacedBy: NEW_ID, updatedAt: NOW, updatedBy: by, version: 4 });
// The new appointment as stored.
const newStored = (more: Partial<AppointmentSnapshot> = {}): AppointmentSnapshot => ({
  appointmentId: NEW_ID,
  userId: 'sub-alice',
  start: NEW_START,
  end: NEW_END,
  date: '2026-11-16',
  typeId: STUDIO,
  typeNameAtBooking: 'Studio',
  note: 'my note',
  status: 'booked',
  createdAt: NOW,
  createdBy: ALICE,
  updatedAt: NOW,
  updatedBy: ALICE,
  cancelledAt: null,
  cancelledBy: null,
  cancelReason: null,
  replaces: OLD_ID,
  replacedBy: null,
  version: 1,
  ...more,
});
const withoutVersion = ({ version, typeNameAtBooking, ...rest }: AppointmentSnapshot, typeName: string) => {
  void version;
  void typeNameAtBooking;
  return { ...rest, typeName };
};

const gets = () => ddb.commandCalls(GetCommand).map((call) => call.args[0].input);
const queries = () => ddb.commandCalls(QueryCommand).map((call) => call.args[0].input);
const transactions = () => ddb.commandCalls(TransactWriteCommand).map((call) => call.args[0].input);
const onPointer = () => ddb.on(GetCommand, { Key: { PK: `CAL#00000000000000000000000000#APPTID#${OLD_ID}`, SK: 'APPTID' } });
const onAppt = () => ddb.on(GetCommand, { Key: { PK: 'CAL#00000000000000000000000000#APPT', SK: OLD_SK } });
const onTypes = () => ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#TYPE' } });
const onAppts = () => ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#APPT' } });
const onBusy = () => ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'PERSON#sub-alice#BUSY' } });
const typeItem = (typeId: string, name: string) => ({ PK: 'CAL#00000000000000000000000000#TYPE', SK: typeId, name, nameKey: name.toLowerCase(), createdAt: BOOKED_AT, updatedAt: BOOKED_AT });

const change = (more: Partial<Parameters<CalendarDb['changeAppointment']>[1]> = {}) => ({
  appointmentId: OLD_ID,
  newAppointmentId: NEW_ID,
  eventId: EVENT_ID,
  start: NEW_START,
  end: NEW_END,
  note: undefined,
  by: ALICE,
  ...more,
});
const studio = () => ({ window: { typeId: STUDIO } });

beforeEach(async () => {
  ddb.reset();
  ddb.on(GetCommand).resolves({});
  ddb.on(QueryCommand).resolves({ Items: [] });
  ddb.on(TransactWriteCommand).resolves({});
  onPointer().resolves({ Item: { PK: `CAL#00000000000000000000000000#APPTID#${OLD_ID}`, SK: 'APPTID', sk: OLD_SK } });
  onAppt().resolves({ Item: apptItem() });
  onTypes().resolves({ Items: [typeItem(STUDIO, 'Studio'), typeItem(POOL, 'Pool')] });
  onAppts().resolves({ Items: [apptItem()] });
  onBusy().resolves({ Items: [{ ...OLD_BUSY, end: OLD_END, calendarId: CAL }] });
  db = await load();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// Test names: section numbers and R-… rules are those of docs/SHARED_CALENDAR_SPEC.md.
describe('changeAppointment (8.4, 13.4)', () => {
  it('reads the old appointment to learn whose lock to take, then, consistently: the two locks and, inside the attempt, the settings, the pointer, the old APPT, the state and the person’s booked times', async () => {
    await db.changeAppointment(CAL, change(), TODAY, NOW, studio);
    expect(gets().map((g) => [g.Key, g.ConsistentRead])).toEqual([
      [{ PK: `CAL#00000000000000000000000000#APPTID#${OLD_ID}`, SK: 'APPTID' }, true],
      [{ PK: 'CAL#00000000000000000000000000#APPT', SK: OLD_SK }, true],
      [CAL_LOCK, true],
      [PERSON_LOCK, true],
      [{ PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' }, true],
      [{ PK: `CAL#00000000000000000000000000#APPTID#${OLD_ID}`, SK: 'APPTID' }, true],
      [{ PK: 'CAL#00000000000000000000000000#APPT', SK: OLD_SK }, true],
    ]);
    // The availability state (docs/SHARED_CALENDAR_SPEC.md section 13.2): TYPE, PATTERN whole;
    // OVERRIDE, WINDOW from today; APPT from now − 24 h.
    expect(queries().map((q) => [q.ExpressionAttributeValues, q.ConsistentRead])).toEqual([
      [{ ':pk': 'CAL#00000000000000000000000000#TYPE' }, true],
      [{ ':pk': 'CAL#00000000000000000000000000#PATTERN' }, true],
      [{ ':pk': 'CAL#00000000000000000000000000#OVERRIDE', ':from': TODAY }, true],
      [{ ':pk': 'CAL#00000000000000000000000000#WINDOW', ':from': TODAY }, true],
      [{ ':pk': 'CAL#00000000000000000000000000#APPT', ':from': '2026-11-09T09:00:00.000Z' }, true],
      [{ ':pk': 'PERSON#sub-alice#BUSY', ':from': '2026-11-09T09:00:00.000Z' }, true],
    ]);
  });

  it('hands the check the old appointment as stored, the state, the settings and the person’s booked times in every calendar', async () => {
    const other = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
    onBusy().resolves({ Items: [{ ...OLD_BUSY, end: OLD_END, calendarId: CAL }, { PK: OLD_BUSY.PK, SK: `${NEW_START}#B7`, end: NEW_END, calendarId: other }] });
    const check = vi.fn(studio);
    await db.changeAppointment(CAL, change(), TODAY, NOW, check);
    const [appointment, state, settings, personBusy] = check.mock.calls[0]! as unknown as [AppointmentSnapshot, CalendarState, unknown, unknown];
    expect(personBusy).toEqual([
      { start: OLD_START, end: OLD_END, calendarId: CAL, appointmentId: OLD_ID },
      { start: NEW_START, end: NEW_END, calendarId: other, appointmentId: 'B7' },
    ]);
    expect(appointment).toEqual(oldSnapshot());
    expect(state.appointments).toEqual([
      { appointmentId: OLD_ID, userId: 'sub-alice', start: OLD_START, end: OLD_END, date: '2026-11-16', typeId: STUDIO, status: 'booked' },
    ]);
    expect(state.types.map((t) => t.typeId)).toEqual([STUDIO, POOL]);
    expect(settings).toEqual(SETTINGS);
  });

  it('no pointer hands the check null and no booked time, under the calendar’s lock alone; a refusal is answered as is and nothing is written', async () => {
    onPointer().resolves({});
    const check = vi.fn((_a: AppointmentSnapshot | null) => ({ error: 'appointment_not_found' as const, message: 'No appointment with this id' }));
    const { result } = await db.changeAppointment(CAL, change(), TODAY, NOW, check);
    expect(check.mock.calls[0]![0]).toBeNull();
    expect((check.mock.calls[0]! as unknown[])[3]).toEqual([]);
    expect(result).toEqual({ ok: false, error: 'appointment_not_found', message: 'No appointment with this id' });
    expect(transactions()).toHaveLength(0);
    expect(gets().map((g) => g.Key!.PK)).toEqual([`CAL#00000000000000000000000000#APPTID#${OLD_ID}`, CAL_LOCK.PK, 'CAL#00000000000000000000000000#SETTINGS']);
    expect(queries().some((q) => String(q.ExpressionAttributeValues![':pk']).startsWith('PERSON#'))).toBe(false);
  });

  it('writes the exact nine-item transaction: the two locks, Update old APPT, Put new APPT, Put APPTID, Put EVENT, Delete old booked time, Put new booked time, the check of the link', async () => {
    ddb.on(GetCommand, { Key: CAL_LOCK }).resolves({ Item: { ...CAL_LOCK, version: 7 } });
    await db.changeAppointment(CAL, change(), TODAY, NOW, studio);
    expect(transactions()).toHaveLength(1);
    const [lock, personLock, update, put, pointer, event, oldBusy, newBusy, link, ...rest] = transactions()[0]!.TransactItems!;
    expect(rest).toEqual([]);
    expect(lock!.Update).toMatchObject({ Key: CAL_LOCK, ConditionExpression: '#version = :current', ExpressionAttributeValues: { ':current': 7, ':next': 8 } });
    expect(personLock!.Update).toMatchObject({ Key: PERSON_LOCK, ConditionExpression: 'attribute_not_exists(PK)', ExpressionAttributeValues: { ':next': 1 } });
    expect(update).toEqual({
      Update: {
        TableName: TABLE,
        Key: { PK: 'CAL#00000000000000000000000000#APPT', SK: OLD_SK },
        UpdateExpression:
          'SET #status = :status, #cancelledAt = :cancelledAt, #cancelledBy = :cancelledBy, #cancelReason = :cancelReason, #replacedBy = :replacedBy, #updatedAt = :updatedAt, #updatedBy = :updatedBy, #version = :version',
        ExpressionAttributeNames: {
          '#status': 'status',
          '#cancelledAt': 'cancelledAt',
          '#cancelledBy': 'cancelledBy',
          '#cancelReason': 'cancelReason',
          '#replacedBy': 'replacedBy',
          '#updatedAt': 'updatedAt',
          '#updatedBy': 'updatedBy',
          '#version': 'version',
        },
        ExpressionAttributeValues: {
          ':status': 'cancelled',
          ':cancelledAt': NOW,
          ':cancelledBy': ALICE,
          ':cancelReason': 'changed',
          ':replacedBy': NEW_ID,
          ':updatedAt': NOW,
          ':updatedBy': ALICE,
          ':version': 4,
        },
      },
    });
    expect(update!.Update!.ConditionExpression).toBeUndefined();
    const { appointmentId, ...attributes } = newStored();
    void appointmentId;
    expect(put).toEqual({ Put: { TableName: TABLE, Item: { PK: 'CAL#00000000000000000000000000#APPT', SK: NEW_SK, ...attributes } } });
    expect(pointer).toEqual({ Put: { TableName: TABLE, Item: { PK: `CAL#00000000000000000000000000#APPTID#${NEW_ID}`, SK: 'APPTID', sk: NEW_SK } } });
    expect(event).toEqual({
      Put: {
        TableName: TABLE,
        Item: {
          PK: 'CAL#00000000000000000000000000#EVENT',
          SK: `${NOW}#${EVENT_ID}`,
          eventId: EVENT_ID,
          type: 'appointment.changed',
          occurredAt: NOW,
          actor: ALICE,
          recipients: { userId: 'sub-alice', administrator: true },
          appointment: newStored(),
          previous: oldAfter(),
          schemaVersion: 1,
        },
      },
    });
    expect(oldBusy).toEqual({ Delete: { TableName: TABLE, Key: OLD_BUSY } });
    expect(newBusy).toEqual({ Put: { TableName: TABLE, Item: { PK: 'PERSON#sub-alice#BUSY', SK: NEW_SK, end: NEW_END, calendarId: CAL } } });
    expect(link).toEqual({
      ConditionCheck: {
        TableName: TABLE,
        Key: LINK,
        ConditionExpression: '#state = :accepted AND #role = :user',
        ExpressionAttributeNames: { '#state': 'state', '#role': 'role' },
        ExpressionAttributeValues: { ':accepted': 'accepted', ':user': 'user' },
      },
    });
  });

  it('answers both appointments as stored, each with the current name of its type, and the settings', async () => {
    const { result, attempts } = await db.changeAppointment(CAL, change(), TODAY, NOW, studio);
    expect(attempts).toBe(1);
    expect(result).toEqual({
      ok: true,
      value: {
        cancelled: withoutVersion(oldAfter(), 'Studio'),
        booked: withoutVersion(newStored(), 'Studio'),
        settings: SETTINGS,
      },
    });
  });

  it('the new one takes the window’s type and its current name; the old one’s gone type answers its snapshot', async () => {
    onTypes().resolves({ Items: [typeItem(POOL, 'Pool')] });
    const { result } = await db.changeAppointment(CAL, change(), TODAY, NOW, () => ({ window: { typeId: POOL } }));
    expect(result.ok && result.value.cancelled.typeName).toBe('Old studio name');
    expect(result.ok && result.value.booked).toMatchObject({ typeId: POOL, typeName: 'Pool' });
    expect(transactions()[0]!.TransactItems![3]!.Put!.Item).toMatchObject({ typeId: POOL, typeNameAtBooking: 'Pool' });
  });

  it('R-CHG-03: the note absent is kept, null clears it, a string replaces it', async () => {
    const notes: unknown[] = [];
    for (const note of [undefined, null, 'new note']) {
      ddb.resetHistory();
      const { result } = await db.changeAppointment(CAL, change({ note }), TODAY, NOW, studio);
      notes.push([result.ok && result.value.booked.note, transactions()[0]!.TransactItems![3]!.Put!.Item!.note]);
    }
    expect(notes).toEqual([
      ['my note', 'my note'],
      [null, null],
      ['new note', 'new note'],
    ]);
  });

  it('the Administrator’s change: the caller is the actor, the User stays the old one’s; the actor copied field by field', async () => {
    const by = { id: 'sub-admin', role: 'admin', extra: 'x' } as unknown as typeof ADMIN;
    await db.changeAppointment(CAL, change({ by }), TODAY, NOW, studio);
    const items = transactions()[0]!.TransactItems!;
    expect(items[2]!.Update!.ExpressionAttributeValues![':cancelledBy']).toEqual(ADMIN);
    expect(items[3]!.Put!.Item).toMatchObject({ userId: 'sub-alice', createdBy: ADMIN, updatedBy: ADMIN });
    expect(items[5]!.Put!.Item).toMatchObject({ actor: ADMIN, previous: oldAfter(ADMIN) });
    // The lock, the booked times and the link are the old appointment's User's, not the caller's.
    expect(items[1]!.Update!.Key).toEqual(PERSON_LOCK);
    expect(items[7]!.Put!.Item!.PK).toBe('PERSON#sub-alice#BUSY');
    expect(items[8]!.ConditionCheck!.Key).toEqual(LINK);
  });

  it('a failed check of the link (the User removed between the reads and the write) answers user_not_found without a retry', async () => {
    ddb.on(TransactWriteCommand).rejects(transactionCancelled(...NONE.slice(0, 8), 'ConditionalCheckFailed'));
    const { result, attempts } = await db.changeAppointment(CAL, change(), TODAY, NOW, studio);
    expect(result).toEqual({ ok: false, error: 'user_not_found' });
    expect(attempts).toBe(1);
    expect(transactions()).toHaveLength(1);
  });

  it('the person’s lock lost is a retry as the calendar’s is, also when the link’s check failed in the same answer: the booked times are read again', async () => {
    ddb.on(TransactWriteCommand).rejectsOnce(transactionCancelled('None', 'ConditionalCheckFailed', ...NONE.slice(2, 8), 'ConditionalCheckFailed')).rejectsOnce(personLockBusy()).resolves({});
    vi.spyOn(Math, 'random').mockReturnValue(0);
    vi.useFakeTimers();
    try {
      const check = vi.fn(studio);
      const pending = db.changeAppointment(CAL, change(), TODAY, NOW, check);
      await vi.runAllTimersAsync();
      const { result, attempts } = await pending;
      expect(attempts).toBe(3);
      expect(result.ok).toBe(true);
      expect(check).toHaveBeenCalledTimes(3);
      expect(queries().filter((q) => q.ExpressionAttributeValues![':pk'] === 'PERSON#sub-alice#BUSY')).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a retry re-reads and re-checks: the old one cancelled by someone else meanwhile answers what the check says', async () => {
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy());
    // The read before the locks, the first attempt's, then the retry's.
    onAppt().resolvesOnce({ Item: apptItem() }).resolvesOnce({ Item: apptItem() }).resolves({ Item: apptItem({ status: 'cancelled', version: 4 }) });
    vi.spyOn(Math, 'random').mockReturnValue(0);
    vi.useFakeTimers();
    try {
      const check = vi.fn((a: AppointmentSnapshot | null) => (a!.status === 'booked' ? studio() : { error: 'appointment_not_active' as const }));
      const pending = db.changeAppointment(CAL, change(), TODAY, NOW, check);
      await vi.runAllTimersAsync();
      const { result, attempts } = await pending;
      expect(attempts).toBe(2);
      expect(check).toHaveBeenCalledTimes(2);
      expect(result).toEqual({ ok: false, error: 'appointment_not_active' });
      expect(transactions()).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a retry re-reads the state: the new slot taken meanwhile answers slot_taken, nothing more written', async () => {
    const taken = { ...apptItem(), SK: `${NEW_START}#X`, userId: 'sub-bob', start: NEW_START, end: NEW_END };
    ddb.on(TransactWriteCommand).rejectsOnce(lockBusy());
    onAppts().resolvesOnce({ Items: [apptItem()] }).resolves({ Items: [apptItem(), taken] });
    vi.spyOn(Math, 'random').mockReturnValue(0);
    vi.useFakeTimers();
    try {
      const check = vi.fn((_a: AppointmentSnapshot | null, state: CalendarState) =>
        state.appointments.some((a) => a.userId === 'sub-bob') ? { error: 'slot_taken' as const } : studio(),
      );
      const pending = db.changeAppointment(CAL, change(), TODAY, NOW, check);
      await vi.runAllTimersAsync();
      const { result, attempts } = await pending;
      expect(attempts).toBe(2);
      expect(result).toEqual({ ok: false, error: 'slot_taken' });
      expect(transactions()).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('three lost attempts answer ConcurrentUpdateError', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    vi.spyOn(Math, 'random').mockReturnValue(0);
    vi.useFakeTimers();
    try {
      const pending = db.changeAppointment(CAL, change(), TODAY, NOW, studio).catch((err: unknown) => err);
      await vi.runAllTimersAsync();
      const err = await pending;
      expect(err).toBeInstanceOf(db.ConcurrentUpdateError);
      expect((err as InstanceType<CalendarDb['ConcurrentUpdateError']>).attempts).toBe(3);
      expect(transactions()).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
