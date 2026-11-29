import { A, ADA, ALICE, B, BEA, BOB, NOW, TYPE, appointmentsOf, book, busyOf, counter, eventsOf, expectBookedTimesInStep, hour, twoCalendars } from './calendarFake';
import { tableFake } from './tableFake';

// calendarDb.removeUser (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 6.3 and 10.3): the link
// deleted and the person's appointments of one calendar cancelled in chunks of 30, on a table in
// memory whose transactions are all or nothing. alice and bob are Users of the calendars A and B.
type CalendarDb = typeof import('../../../src/lib/calendarDb');
let db: CalendarDb;

const table = tableFake();
const TABLE = 'calendar-test';
const ADMIN = { id: ADA, role: 'admin' } as const;
let newEventId: ReturnType<typeof vi.fn<() => string>>;

beforeEach(async () => {
  table.reset();
  vi.stubEnv('CALENDAR_TABLE', TABLE);
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.spyOn(Math, 'random').mockReturnValue(0);
  vi.resetModules();
  db = await import('../../../src/lib/calendarDb');
  await twoCalendars(db);
  newEventId = vi.fn(counter('RM'));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const idOf = (n: number) => `AP${String(n).padStart(4, '0')}`;
// The n-th appointment of a person in a calendar, one hour long, n hours after Monday 07:00Z,
// booked with no rule in its way.
const seed = (calendarId: string, userId: string, n: number, prefix = '') =>
  db.bookAppointment(calendarId, { appointmentId: `${prefix}${idOf(n)}`, eventId: `EV-${prefix}${idOf(n)}`, userId, start: hour(n), end: hour(n + 1), note: 'my note', by: { id: userId, role: 'user' } }, '2026-11-10', NOW, () => ({
    window: { typeId: TYPE },
  }));
async function seedMany(count: number): Promise<void> {
  for (let n = 0; n < count; n++) await seed(A, ALICE, n);
}
const remove = (calendarId = A, userId = ALICE, by: { id: string; role: 'admin' | 'superuser' | 'user' } = ADMIN, now = NOW) => db.removeUser(calendarId, userId, by, now, newEventId);

// The transactions a call sent, counted from `from`, each as the number of its items.
const sizes = (from: number) => table.transactions().slice(from).map((items) => items.length);
const kinds = (items: ReturnType<typeof table.transactions>[number]) => items.map((item) => Object.keys(item)[0]);
const linkOf = (calendarId: string, personId: string) => [table.get(`CAL#${calendarId}#LINK`, personId), table.get(`PERSON#${personId}#LINK`, calendarId)];
const statuses = (calendarId: string) => appointmentsOf(table, calendarId).map((item) => item.status);
const cancelledEvents = (calendarId: string) => eventsOf(table, calendarId).filter((item) => item.type === 'appointment.cancelled');
const everythingOf = (calendarId: string) => JSON.stringify(table.all().filter((item) => String(item.PK).startsWith(`CAL#${calendarId}#`)));
const moveCalendarLockOn = () => {
  const lock = table.get(`CAL#${A}#LOCK`, 'LOCK')!;
  table.put({ ...lock, version: (lock.version as number) + 1 });
};

describe('removeUser: the link', () => {
  it('a User with no appointment: one transaction of four items, the two locks and the link’s two items deleted', async () => {
    const sent = table.transactions().length;
    expect(await remove()).toEqual({ outcome: 'removed', cancelledCount: 0, attempts: 1 });
    const [items, ...rest] = table.transactions().slice(sent);
    expect(rest).toEqual([]);
    expect(kinds(items!)).toEqual(['Update', 'Update', 'Delete', 'Delete']);
    expect(items![0]!.Update!.Key).toEqual({ PK: `CAL#${A}#LOCK`, SK: 'LOCK' });
    expect(items![1]!.Update!.Key).toEqual({ PK: `PERSON#${ALICE}#LOCK`, SK: 'LOCK' });
    expect(items![2]).toEqual({ Delete: { TableName: TABLE, Key: { PK: `CAL#${A}#LINK`, SK: ALICE } } });
    expect(items![3]).toEqual({ Delete: { TableName: TABLE, Key: { PK: `PERSON#${ALICE}#LINK`, SK: A } } });
    expect(linkOf(A, ALICE)).toEqual([undefined, undefined]);
    expect(newEventId).not.toHaveBeenCalled();
  });

  it('the person’s link to another calendar, and everything of that calendar, is as it was; so is the other User of this one', async () => {
    await seed(B, ALICE, 0, 'B');
    await seed(A, BOB, 1, 'K');
    await seed(A, ALICE, 2);
    const ofB = everythingOf(B);
    const bobs = JSON.stringify([linkOf(A, BOB), busyOf(table, BOB)]);
    const sent = table.transactions().length;
    expect(await remove()).toEqual({ outcome: 'removed', cancelledCount: 1, attempts: 1 });
    expect(everythingOf(B)).toBe(ofB);
    expect(JSON.stringify([linkOf(A, BOB), busyOf(table, BOB)])).toBe(bobs);
    expect(linkOf(B, ALICE).map((item) => item?.state)).toEqual(['accepted', 'accepted']);
    expect(busyOf(table, ALICE).map((item) => [item.SK, item.calendarId])).toEqual([[`${hour(0)}#B${idOf(0)}`, B]]);
    expect(appointmentsOf(table, A).map((item) => [item.userId, item.status])).toEqual([[BOB, 'booked'], [ALICE, 'cancelled']]);
    const touched = table.transactions().slice(sent).flat().map((item) => String((item.Put?.Item ?? (item.Update ?? item.Delete)!.Key)!.PK));
    expect(touched.filter((pk) => pk.startsWith(`CAL#${B}#`))).toEqual([]);
    expect((await db.linksOfPerson(ALICE)).map((link) => link.calendarId)).toEqual([B]);
    expectBookedTimesInStep(table);
  });

  it.each(['pending', 'declined'])('a link that is %s is removed as an accepted one', async (state) => {
    for (const item of linkOf(A, ALICE)) table.put({ ...item!, state });
    expect(await remove()).toEqual({ outcome: 'removed', cancelledCount: 0, attempts: 1 });
    expect(linkOf(A, ALICE)).toEqual([undefined, undefined]);
  });

  it('the Administrator’s link is never removed: administrator, nothing written, their appointments untouched', async () => {
    const sent = table.transactions().length;
    expect(await remove(A, ADA)).toEqual({ outcome: 'administrator', cancelledCount: 0, attempts: 1 });
    expect(table.transactions()).toHaveLength(sent);
    expect(linkOf(A, ADA).map((item) => item?.role)).toEqual(['admin', 'admin']);
  });

  it('nobody of the calendar, with nothing to cancel: not_found, nothing written, not even a lock', async () => {
    const stored = JSON.stringify(table.all());
    expect(await remove(A, BEA)).toEqual({ outcome: 'not_found', cancelledCount: 0, attempts: 1 });
    expect(await remove(A, 'nobody')).toEqual({ outcome: 'not_found', cancelledCount: 0, attempts: 1 });
    expect(JSON.stringify(table.all())).toBe(stored);
    expect(newEventId).not.toHaveBeenCalled();
  });

  it('a removal done is not done twice: the second answers not_found', async () => {
    await seed(A, ALICE, 0);
    await remove();
    expect(await remove()).toEqual({ outcome: 'not_found', cancelledCount: 0, attempts: 1 });
    expect(cancelledEvents(A)).toHaveLength(1);
  });
});

describe('removeUser: the appointments', () => {
  it('cancels the booked ones not yet ended, one in progress included; an ended one, a cancelled one, another User’s and another calendar’s are left alone', async () => {
    await seed(A, ALICE, 0); // 07:00–08:00
    await seed(A, ALICE, 1); // 08:00–09:00
    await seed(A, ALICE, 2); // 09:00–10:00
    await seed(A, ALICE, 3);
    await seed(A, BOB, 3, 'K');
    await seed(B, ALICE, 5, 'B');
    await db.cancelAppointment(A, { appointmentId: idOf(3), eventId: 'EV-CANCEL', by: ADMIN }, NOW, () => null);
    // At 09:00 the first has ended an hour ago, the second ends exactly now, the third is starting.
    const result = await remove(A, ALICE, ADMIN, hour(2));
    expect(result).toEqual({ outcome: 'removed', cancelledCount: 1, attempts: 1 });
    expect(appointmentsOf(table, A).map((item) => [item.SK, item.status, item.cancelReason])).toEqual([
      [`${hour(0)}#${idOf(0)}`, 'booked', null],
      [`${hour(1)}#${idOf(1)}`, 'booked', null],
      [`${hour(2)}#${idOf(2)}`, 'cancelled', 'user_removed'],
      [`${hour(3)}#${idOf(3)}`, 'cancelled', 'cancelled'],
      [`${hour(3)}#K${idOf(3)}`, 'booked', null],
    ]);
    expect(statuses(B)).toEqual(['booked']);
  });

  it('reads, consistently: the two locks, the link by calendar and APPT from now − 24 h, and nothing else, no partition of the person’s other calendars', async () => {
    table.ddb.resetHistory();
    await remove();
    const reads = table.ddb.calls().map((call) => call.args[0].input as { Key?: unknown; ExpressionAttributeValues?: unknown; ConsistentRead?: boolean; TransactItems?: unknown });
    expect(reads.filter((input) => !input.TransactItems).map((input) => [input.Key ?? input.ExpressionAttributeValues, input.ConsistentRead])).toEqual([
      [{ PK: `CAL#${A}#LOCK`, SK: 'LOCK' }, true],
      [{ PK: `PERSON#${ALICE}#LOCK`, SK: 'LOCK' }, true],
      [{ PK: `CAL#${A}#LINK`, SK: ALICE }, true],
      [{ ':pk': `CAL#${A}#APPT`, ':from': '2026-11-09T09:00:00.000Z' }, true],
    ]);
  });

  it('writes, per appointment, Update APPT (user_removed, by the remover), Put EVENT appointment.cancelled and Delete of the booked time, after the locks and the link', async () => {
    await seed(A, ALICE, 4);
    const before = appointmentsOf(table, A)[0]!;
    const sent = table.transactions().length;
    await remove();
    const [items] = table.transactions().slice(sent);
    expect(kinds(items!)).toEqual(['Update', 'Update', 'Delete', 'Delete', 'Update', 'Put', 'Delete']);
    const [update, event, busy] = items!.slice(4);
    expect(update).toEqual({
      Update: {
        TableName: TABLE,
        Key: { PK: `CAL#${A}#APPT`, SK: `${hour(4)}#${idOf(4)}` },
        UpdateExpression:
          'SET #status = :status, #cancelledAt = :cancelledAt, #cancelledBy = :cancelledBy, #cancelReason = :cancelReason, #updatedAt = :updatedAt, #updatedBy = :updatedBy, #version = :version',
        ExpressionAttributeNames: {
          '#status': 'status',
          '#cancelledAt': 'cancelledAt',
          '#cancelledBy': 'cancelledBy',
          '#cancelReason': 'cancelReason',
          '#updatedAt': 'updatedAt',
          '#updatedBy': 'updatedBy',
          '#version': 'version',
        },
        ExpressionAttributeValues: {
          ':status': 'cancelled',
          ':cancelledAt': NOW,
          ':cancelledBy': ADMIN,
          ':cancelReason': 'user_removed',
          ':updatedAt': NOW,
          ':updatedBy': ADMIN,
          ':version': 2,
        },
      },
    });
    const { PK, SK, ...attributes } = before;
    void PK;
    void SK;
    const after = { appointmentId: idOf(4), ...attributes, status: 'cancelled', cancelledAt: NOW, cancelledBy: ADMIN, cancelReason: 'user_removed', updatedAt: NOW, updatedBy: ADMIN, version: 2 };
    expect(event).toEqual({
      Put: {
        TableName: TABLE,
        Item: {
          PK: `CAL#${A}#EVENT`,
          SK: `${NOW}#RM000000000000000000000001`,
          eventId: 'RM000000000000000000000001',
          type: 'appointment.cancelled',
          occurredAt: NOW,
          actor: ADMIN,
          recipients: { userId: ALICE, administrator: true },
          appointment: after,
          schemaVersion: 1,
        },
      },
    });
    expect(busy).toEqual({ Delete: { TableName: TABLE, Key: { PK: `PERSON#${ALICE}#BUSY`, SK: `${hour(4)}#${idOf(4)}` } } });
    // The stored appointment keeps what the removal did not change.
    expect(appointmentsOf(table, A)[0]).toEqual({ ...before, status: 'cancelled', cancelledAt: NOW, cancelledBy: ADMIN, cancelReason: 'user_removed', updatedAt: NOW, updatedBy: ADMIN, version: 2 });
  });

  it('the actor is who removes, copied field by field: a User who leaves, a super-user', async () => {
    await seed(A, ALICE, 0);
    await remove(A, ALICE, { id: ALICE, role: 'user', extra: 'x' } as never);
    expect(appointmentsOf(table, A)[0]!.cancelledBy).toEqual({ id: ALICE, role: 'user' });
    expect(cancelledEvents(A)[0]!.actor).toEqual({ id: ALICE, role: 'user' });
  });
});

describe('removeUser: the chunks', () => {
  it('30 appointments: one transaction of 94 items, the two locks, the link’s two items and 30 × 3, and no second read', async () => {
    await seedMany(30);
    const sent = table.transactions().length;
    table.ddb.resetHistory();
    expect(await remove()).toEqual({ outcome: 'removed', cancelledCount: 30, attempts: 1 });
    expect(sizes(0)).toEqual([94]);
    expect(sent).toBeGreaterThan(0);
    expectBookedTimesInStep(table);
  });

  it('65 appointments: three transactions of 94, 91 and 16 items, every one within DynamoDB’s 100; the later chunks under the calendar’s lock alone', async () => {
    await seedMany(65);
    const sent = table.transactions().length;
    const personLock = table.get(`PERSON#${ALICE}#LOCK`, 'LOCK')!.version as number;
    expect(await remove()).toEqual({ outcome: 'removed', cancelledCount: 65, attempts: 3 });
    const chunks = table.transactions().slice(sent);
    expect(chunks.map((items) => items.length)).toEqual([2 + 2 + 90, 1 + 90, 1 + 15]);
    for (const items of chunks) expect(items.length).toBeLessThanOrEqual(100);
    const lockKeys = (items: (typeof chunks)[number]) => items.filter((item) => item.Update?.Key!.SK === 'LOCK').map((item) => item.Update!.Key!.PK);
    expect(chunks.map(lockKeys)).toEqual([[`CAL#${A}#LOCK`, `PERSON#${ALICE}#LOCK`], [`CAL#${A}#LOCK`], [`CAL#${A}#LOCK`]]);
    expect(chunks.map((items) => items.filter((item) => item.Delete && String(item.Delete.Key!.PK).endsWith('#LINK')).length)).toEqual([2, 0, 0]);
    expect(table.get(`PERSON#${ALICE}#LOCK`, 'LOCK')!.version).toBe(personLock + 1);
    expect(statuses(A)).toEqual(Array.from({ length: 65 }, () => 'cancelled'));
    expect(busyOf(table, ALICE)).toEqual([]);
    // One event an appointment, each with its own identifier.
    expect(newEventId).toHaveBeenCalledTimes(65);
    expect(new Set(cancelledEvents(A).map((item) => item.eventId)).size).toBe(65);
    expect(new Set(cancelledEvents(A).map((item) => (item.appointment as { appointmentId: string }).appointmentId)).size).toBe(65);
    expectBookedTimesInStep(table);
  });

  it('a later chunk that finds nothing left (cancelled by someone else meanwhile) writes nothing', async () => {
    await seedMany(31);
    const sent = table.transactions().length;
    // While the first chunk is written, the 31st is cancelled by another request.
    table.meanwhile(() => {
      table.meanwhile(null);
      const last = appointmentsOf(table, A)[30]!;
      table.put({ ...last, status: 'cancelled', cancelReason: 'cancelled' });
      table.remove(`PERSON#${ALICE}#BUSY`, String(last.SK));
    });
    expect(await remove()).toEqual({ outcome: 'removed', cancelledCount: 30, attempts: 2 });
    expect(sizes(sent)).toEqual([94]);
  });

  it('a retry of the first chunk re-reads: one cancelled by someone else between the two attempts is not cancelled twice, and the same event ids are written', async () => {
    await seed(A, ALICE, 0);
    await seed(A, ALICE, 1);
    const sent = table.transactions().length;
    table.meanwhile(async () => {
      table.meanwhile(null);
      await db.cancelAppointment(A, { appointmentId: idOf(0), eventId: 'EV-CANCEL', by: ADMIN }, NOW, () => null);
    });
    expect(await remove()).toEqual({ outcome: 'removed', cancelledCount: 1, attempts: 2 });
    // The first attempt, the other request's cancellation, the second attempt.
    const [first, , second] = table.transactions().slice(sent);
    const eventIds = (items: typeof first) => items!.flatMap((item) => (item.Put?.Item?.PK === `CAL#${A}#EVENT` ? [item.Put.Item.eventId as string] : []));
    expect(eventIds(first)).toHaveLength(2);
    expect(eventIds(second)).toEqual([eventIds(first)[1]]);
    expect(newEventId).toHaveBeenCalledTimes(2);
    expect(second!.filter((item) => item.Delete && String(item.Delete.Key!.PK).endsWith('#LINK'))).toHaveLength(2);
    expect(appointmentsOf(table, A).map((item) => item.cancelReason)).toEqual(['cancelled', 'user_removed']);
  });

  it('the person’s lock lost by the first chunk is a retry too; three lost attempts are ConcurrentUpdateError and nothing is removed', async () => {
    await seed(A, ALICE, 0);
    table.meanwhile(() => {
      const lock = table.get(`PERSON#${ALICE}#LOCK`, 'LOCK')!;
      table.put({ ...lock, version: (lock.version as number) + 1 });
    });
    await expect(remove()).rejects.toMatchObject({ name: 'ConcurrentUpdateError', attempts: 3 });
    expect(linkOf(A, ALICE).map((item) => item?.state)).toEqual(['accepted', 'accepted']);
    expect(statuses(A)).toEqual(['booked']);
    expectBookedTimesInStep(table);
  });

  it('a removal whose second chunk is refused, then repeated: the first chunk stays written, the repeat finds no link and cancels the rest, and no event is written twice', async () => {
    await seedMany(40);
    let sent = table.transactions().length;
    // From the second transaction on, another writer of the calendar always gets there first.
    let transaction = 0;
    table.meanwhile(() => {
      if (++transaction >= 2) moveCalendarLockOn();
    });
    await expect(remove()).rejects.toMatchObject({ name: 'ConcurrentUpdateError', attempts: 3 });
    expect(sizes(sent)).toEqual([94, 31, 31, 31]);
    expect(linkOf(A, ALICE)).toEqual([undefined, undefined]);
    expect(statuses(A)).toEqual([...Array.from({ length: 30 }, () => 'cancelled'), ...Array.from({ length: 10 }, () => 'booked')]);
    expect(cancelledEvents(A)).toHaveLength(30);
    expect(busyOf(table, ALICE)).toHaveLength(10);
    expectBookedTimesInStep(table);

    table.meanwhile(null);
    // A booking for the person is refused from the first chunk on: the link is gone.
    expect((await book(db, A, 'NEW', ALICE, hour(1), new Date(Date.parse(hour(1)) + 60_000 * 30).toISOString(), 'admin')).result).toEqual({ ok: false, error: 'user_not_found' });
    sent = table.transactions().length;
    const firstIds = cancelledEvents(A).map((item) => item.eventId);
    newEventId = vi.fn(counter('RN'));
    expect(await remove()).toEqual({ outcome: 'removed', cancelledCount: 10, attempts: 1 });
    // No link to delete: the two locks and 10 × 3.
    expect(sizes(sent)).toEqual([2 + 30]);
    expect(statuses(A)).toEqual(Array.from({ length: 40 }, () => 'cancelled'));
    expect(busyOf(table, ALICE)).toEqual([]);
    const events = cancelledEvents(A);
    expect(events).toHaveLength(40);
    expect(new Set(events.map((item) => (item.appointment as { appointmentId: string }).appointmentId)).size).toBe(40);
    expect(events.filter((item) => firstIds.includes(item.eventId))).toHaveLength(30);
    expect(newEventId).toHaveBeenCalledTimes(10);
    expectBookedTimesInStep(table);
    expect(await remove()).toEqual({ outcome: 'not_found', cancelledCount: 0, attempts: 1 });
  });

  it('a failure of DynamoDB in the second chunk is thrown as it is; the first chunk stays written', async () => {
    await seedMany(31);
    let transaction = 0;
    table.meanwhile(() => {
      if (++transaction === 2) throw new Error('throttled');
    });
    await expect(remove()).rejects.toThrow('throttled');
    expect(statuses(A).filter((status) => status === 'cancelled')).toHaveLength(30);
    expect(linkOf(A, ALICE)).toEqual([undefined, undefined]);
  });
});
