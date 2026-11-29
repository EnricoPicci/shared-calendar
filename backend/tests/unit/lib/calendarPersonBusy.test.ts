import { A, ADA, ALICE, B, BOB, NOW, TYPE, appointmentsOf, book, busyOf, cancel, change, counter, eventsOf, expectBookedTimesInStep, hour, twoCalendars } from './calendarFake';
import { tableFake } from './tableFake';

// A person's booked times and the person's lock (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 10.2
// to 10.4), on a table in memory whose transactions are all or nothing: whole bookings, changes,
// cancellations and removals, through the real rules, in two calendars that share their Users.
type CalendarDb = typeof import('../../../src/lib/calendarDb');
let db: CalendarDb;

const table = tableFake();
const USER_BUSY = { ok: false, error: 'user_busy', message: 'The User already has an appointment at this time' };

beforeEach(async () => {
  table.reset();
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.spyOn(Math, 'random').mockReturnValue(0);
  vi.resetModules();
  db = await import('../../../src/lib/calendarDb');
  await twoCalendars(db);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// Everything stored in the partitions of one calendar, as one text.
const everythingOf = (calendarId: string) => JSON.stringify(table.all().filter((item) => String(item.PK).startsWith(`CAL#${calendarId}#`)));
const lockOf = (personId: string) => table.get(`PERSON#${personId}#LOCK`, 'LOCK')!.version as number;

describe('the booked times follow the appointments', () => {
  it('an appointment booked has exactly one booked time and any other none, after each step of: book, book elsewhere, change, cancel, remove', async () => {
    const newEventId = counter('RM');
    const steps: (() => Promise<unknown>)[] = [
      () => book(db, A, 'A1', ALICE, hour(0), hour(1)),
      () => book(db, B, 'B1', ALICE, hour(1), hour(2)),
      () => book(db, A, 'A2', BOB, hour(0), hour(1)),
      () => change(db, A, 'A1', 'A3', hour(2), hour(3)),
      () => cancel(db, B, 'B1'),
      () => book(db, B, 'B2', ALICE, hour(3), hour(4)),
      () => book(db, A, 'A4', ALICE, hour(0), hour(1), 'admin'),
      () => db.removeUser(A, ALICE, { id: ADA, role: 'admin' }, NOW, newEventId),
    ];
    const busy: string[][] = [];
    for (const step of steps) {
      await step();
      expectBookedTimesInStep(table);
      busy.push(busyOf(table, ALICE).map((item) => `${String(item.calendarId) === A ? 'A' : 'B'} ${String(item.SK)}`));
    }
    expect(busy).toEqual([
      [`A ${hour(0)}#A1`],
      [`A ${hour(0)}#A1`, `B ${hour(1)}#B1`],
      [`A ${hour(0)}#A1`, `B ${hour(1)}#B1`],
      [`B ${hour(1)}#B1`, `A ${hour(2)}#A3`],
      [`A ${hour(2)}#A3`],
      [`A ${hour(2)}#A3`, `B ${hour(3)}#B2`],
      [`A ${hour(0)}#A4`, `A ${hour(2)}#A3`, `B ${hour(3)}#B2`],
      [`B ${hour(3)}#B2`],
    ]);
    // bob's, in the calendar alice was removed from, is as it was.
    expect(busyOf(table, BOB)).toEqual([{ PK: `PERSON#${BOB}#BUSY`, SK: `${hour(0)}#A2`, end: hour(1), calendarId: A }]);
    expect(appointmentsOf(table, A).map((item) => [item.SK, item.status, item.cancelReason])).toEqual([
      [`${hour(0)}#A1`, 'cancelled', 'changed'],
      [`${hour(0)}#A2`, 'booked', null],
      [`${hour(0)}#A4`, 'cancelled', 'user_removed'],
      [`${hour(2)}#A3`, 'cancelled', 'user_removed'],
    ]);
  });

  it('a booked time holds its end and its calendar and nothing else; the start and the appointment are its key', async () => {
    await book(db, A, 'A1', ALICE, hour(0), hour(1));
    expect(busyOf(table, ALICE)).toEqual([{ PK: `PERSON#${ALICE}#BUSY`, SK: `${hour(0)}#A1`, end: hour(1), calendarId: A }]);
  });

  it('a booking, a change and a cancellation for calendar A leave every item of calendar B as it was', async () => {
    await book(db, B, 'B1', ALICE, hour(3), hour(4));
    const ofB = everythingOf(B);
    await book(db, A, 'A1', ALICE, hour(0), hour(1));
    await change(db, A, 'A1', 'A2', hour(1), hour(2));
    await cancel(db, A, 'A2');
    expect(everythingOf(B)).toBe(ofB);
    const keys = table.transactions().slice(-3).flat().map((item) => String((item.Put?.Item ?? (item.Update ?? item.Delete ?? item.ConditionCheck)!.Key)!.PK));
    expect(keys.filter((pk) => pk.startsWith('CAL#') && !pk.startsWith(`CAL#${A}#`))).toEqual([]);
    expect(keys.filter((pk) => !pk.startsWith('CAL#')).every((pk) => pk.startsWith(`PERSON#${ALICE}#`))).toBe(true);
  });
});

describe('user_busy over every calendar of the person', () => {
  it('a time booked in calendar B refuses the same person in calendar A, for the User and for A’s Administrator alike, and nobody else', async () => {
    await book(db, B, 'B1', ALICE, hour(1), hour(2));
    const stored = table.all().length;
    expect((await book(db, A, 'A1', ALICE, hour(1), hour(2))).result).toEqual(USER_BUSY);
    // A partial overlap, by the Administrator, who learns the same and no more.
    expect((await book(db, A, 'A2', ALICE, new Date(Date.parse(hour(1)) + 1_800_000).toISOString(), hour(3), 'admin')).result).toEqual(USER_BUSY);
    expect(table.all()).toHaveLength(stored);
    expect((await book(db, A, 'A3', BOB, hour(1), hour(2))).result.ok).toBe(true);
    expect((await book(db, A, 'A4', ALICE, hour(2), hour(3))).result.ok).toBe(true);
  });

  it('the same refusal, word for word, whether the appointment in the way is in this calendar or in another', async () => {
    await book(db, A, 'A1', ALICE, hour(0), hour(1));
    await book(db, B, 'B1', ALICE, hour(2), hour(3));
    const here = await book(db, A, 'A2', ALICE, hour(0), hour(1), 'admin');
    const elsewhere = await book(db, A, 'A3', ALICE, hour(2), hour(3), 'admin');
    expect(here.result).toEqual(USER_BUSY);
    expect(JSON.stringify(elsewhere)).toBe(JSON.stringify(here));
  });

  it('a change onto a time booked in another calendar is refused; onto its own old time it is not', async () => {
    await book(db, A, 'A1', ALICE, hour(0), hour(1));
    await book(db, B, 'B1', ALICE, hour(2), hour(3));
    expect((await change(db, A, 'A1', 'A2', hour(2), hour(3))).result).toEqual(USER_BUSY);
    expect(busyOf(table, ALICE).map((item) => item.SK)).toEqual([`${hour(0)}#A1`, `${hour(2)}#B1`]);
    const longer = await change(db, A, 'A1', 'A2', hour(0), new Date(Date.parse(hour(1)) + 1_800_000).toISOString());
    expect(longer.result.ok).toBe(true);
    expectBookedTimesInStep(table);
  });

  it('a time freed by a cancellation in calendar B can be booked in calendar A', async () => {
    await book(db, B, 'B1', ALICE, hour(1), hour(2));
    await cancel(db, B, 'B1');
    expect((await book(db, A, 'A1', ALICE, hour(1), hour(2))).result.ok).toBe(true);
  });
});

describe('two writes of one person at the same moment', () => {
  it('two bookings in two calendars for the same time: the second writer gets in between the first one’s reads and its write, exactly one is stored, and the first answers user_busy after its retry', async () => {
    let second: Awaited<ReturnType<typeof book>> | undefined;
    table.meanwhile(async () => {
      table.meanwhile(null);
      second = await book(db, B, 'B1', ALICE, hour(1), hour(2));
    });
    const before = lockOf(ALICE);
    const first = await book(db, A, 'A1', ALICE, hour(1), hour(2));
    expect(second).toMatchObject({ attempts: 1, result: { ok: true } });
    expect(first).toEqual({ attempts: 2, result: USER_BUSY });
    expect(appointmentsOf(table, B).map((item) => item.SK)).toEqual([`${hour(1)}#B1`]);
    expect(appointmentsOf(table, A)).toEqual([]);
    expect(eventsOf(table, A)).toEqual([]);
    expect(busyOf(table, ALICE).map((item) => [item.SK, item.calendarId])).toEqual([[`${hour(1)}#B1`, B]]);
    // The person's lock moved once: the write that was refused did not move it.
    expect(lockOf(ALICE)).toBe(before + 1);
    expectBookedTimesInStep(table);
  });

  it('the same with times that only overlap, the second by its Administrator: one stored, the other user_busy', async () => {
    table.meanwhile(async () => {
      table.meanwhile(null);
      await book(db, B, 'B1', ALICE, new Date(Date.parse(hour(1)) + 900_000).toISOString(), new Date(Date.parse(hour(1)) + 1_800_000).toISOString(), 'admin');
    });
    expect(await book(db, A, 'A1', ALICE, hour(1), hour(2))).toEqual({ attempts: 2, result: USER_BUSY });
    expect(busyOf(table, ALICE)).toHaveLength(1);
    expectBookedTimesInStep(table);
  });

  it('two bookings in two calendars for different times: the first loses the person’s lock, reads again and is stored too', async () => {
    table.meanwhile(async () => {
      table.meanwhile(null);
      await book(db, B, 'B1', ALICE, hour(2), hour(3));
    });
    expect(await book(db, A, 'A1', ALICE, hour(1), hour(2))).toMatchObject({ attempts: 2, result: { ok: true } });
    expect(busyOf(table, ALICE).map((item) => item.SK)).toEqual([`${hour(1)}#A1`, `${hour(2)}#B1`]);
    expectBookedTimesInStep(table);
  });

  it('a change in calendar A and a booking in calendar B for the new time: the change answers user_busy after its retry and the old appointment stays booked', async () => {
    await book(db, A, 'A1', ALICE, hour(0), hour(1));
    table.meanwhile(async () => {
      table.meanwhile(null);
      await book(db, B, 'B1', ALICE, hour(2), hour(3));
    });
    expect(await change(db, A, 'A1', 'A2', hour(2), hour(3))).toEqual({ attempts: 2, result: USER_BUSY });
    expect(appointmentsOf(table, A).map((item) => [item.SK, item.status])).toEqual([[`${hour(0)}#A1`, 'booked']]);
    expectBookedTimesInStep(table);
  });

  it('bookings of two different people in two calendars do not wait for each other', async () => {
    table.meanwhile(async () => {
      table.meanwhile(null);
      await book(db, B, 'B1', BOB, hour(1), hour(2));
    });
    expect(await book(db, A, 'A1', ALICE, hour(1), hour(2))).toMatchObject({ attempts: 1, result: { ok: true } });
  });

  it('a person’s lock busy three times is ConcurrentUpdateError, and nothing of the booking is stored', async () => {
    table.meanwhile(() => {
      const lock = table.get(`PERSON#${ALICE}#LOCK`, 'LOCK')!;
      table.put({ ...lock, version: (lock.version as number) + 1 });
    });
    await expect(book(db, A, 'A1', ALICE, hour(1), hour(2))).rejects.toMatchObject({ name: 'ConcurrentUpdateError', attempts: 3 });
    expect(appointmentsOf(table, A)).toEqual([]);
    expect(busyOf(table, ALICE)).toEqual([]);
  });
});

describe('the link at the moment of the write', () => {
  const removal = () => db.removeUser(A, ALICE, { id: ADA, role: 'admin' }, NOW, counter('RM'));

  it('a User removed between a booking’s reads and its write: the booking loses the locks, reads again, and answers user_not_found; nothing is stored', async () => {
    table.meanwhile(async () => {
      table.meanwhile(null);
      await removal();
    });
    const booked = await book(db, A, 'A1', ALICE, hour(1), hour(2));
    expect(booked).toEqual({ attempts: 2, result: { ok: false, error: 'user_not_found' } });
    expect(appointmentsOf(table, A)).toEqual([]);
    expect(eventsOf(table, A)).toEqual([]);
    expect(busyOf(table, ALICE)).toEqual([]);
    expect(table.get(`CAL#${A}#APPTID#A1`, 'APPTID')).toBeUndefined();
    // The other calendar is still theirs.
    expect((await book(db, B, 'B1', ALICE, hour(1), hour(2))).result.ok).toBe(true);
  });

  it('a link that is gone with no lock moved fails the transaction’s own check: user_not_found at the first attempt, nothing stored', async () => {
    table.meanwhile(() => table.remove(`CAL#${A}#LINK`, ALICE));
    expect(await book(db, A, 'A1', ALICE, hour(1), hour(2))).toEqual({ attempts: 1, result: { ok: false, error: 'user_not_found' } });
    expect(appointmentsOf(table, A)).toEqual([]);
    expect(busyOf(table, ALICE)).toEqual([]);
  });

  it.each([
    ['pending', { state: 'pending' }],
    ['declined', { state: 'declined' }],
    ['the Administrator’s', { role: 'admin' }],
  ])('a link that is %s is no User’s link: user_not_found', async (_name, more) => {
    table.put({ ...table.get(`CAL#${A}#LINK`, ALICE)!, ...more });
    expect((await book(db, A, 'A1', ALICE, hour(1), hour(2), 'admin')).result).toEqual({ ok: false, error: 'user_not_found' });
    expect(appointmentsOf(table, A)).toEqual([]);
  });

  it('a change for a User removed meanwhile answers user_not_found too, and writes nothing', async () => {
    await book(db, A, 'A1', ALICE, hour(0), hour(1));
    const stored = JSON.stringify(appointmentsOf(table, A));
    table.meanwhile(() => table.remove(`CAL#${A}#LINK`, ALICE));
    expect(await change(db, A, 'A1', 'A2', hour(1), hour(2))).toEqual({ attempts: 1, result: { ok: false, error: 'user_not_found' } });
    expect(JSON.stringify(appointmentsOf(table, A))).toBe(stored);
    expect(busyOf(table, ALICE).map((item) => item.SK)).toEqual([`${hour(0)}#A1`]);
  });
});

describe('readPersonBusy', () => {
  const at = (minutes: number) => new Date(Date.parse(hour(0)) + minutes * 60_000).toISOString();

  it('answers the person’s booked times that overlap [from, to), of every calendar, by start, each with its calendar and its appointment', async () => {
    await book(db, B, 'B1', ALICE, hour(2), hour(3));
    await book(db, A, 'A1', ALICE, hour(0), hour(1));
    await book(db, A, 'A2', BOB, hour(1), hour(2));
    expect(await db.readPersonBusy(ALICE, hour(0), hour(4))).toEqual([
      { start: hour(0), end: hour(1), calendarId: A, appointmentId: 'A1' },
      { start: hour(2), end: hour(3), calendarId: B, appointmentId: 'B1' },
    ]);
    expect(await db.readPersonBusy(BOB, hour(0), hour(4))).toEqual([{ start: hour(1), end: hour(2), calendarId: A, appointmentId: 'A2' }]);
    expect(await db.readPersonBusy(ADA, hour(0), hour(4))).toEqual([]);
  });

  it('the bounds: one that ends at from or starts at to is outside; one that began before from and has not ended is inside', async () => {
    await book(db, A, 'A1', ALICE, hour(0), hour(1));
    await book(db, B, 'B1', ALICE, hour(2), hour(3));
    const ids = async (from: string, to: string) => (await db.readPersonBusy(ALICE, from, to)).map((busy) => busy.appointmentId);
    expect(await ids(hour(1), hour(2))).toEqual([]);
    expect(await ids(at(59), at(121))).toEqual(['A1', 'B1']);
    expect(await ids(at(30), at(60))).toEqual(['A1']);
    expect(await ids(hour(3), hour(5))).toEqual([]);
  });

  it('reads one partition, the person’s, consistently, from 24 h before from to to, and takes no lock', async () => {
    table.ddb.resetHistory();
    await db.readPersonBusy(ALICE, hour(0), hour(4));
    expect(table.ddb.calls().map((call) => call.args[0].input)).toEqual([
      {
        TableName: 'calendar-test',
        KeyConditionExpression: 'PK = :pk AND SK BETWEEN :from AND :to',
        ExpressionAttributeValues: { ':pk': `PERSON#${ALICE}#BUSY`, ':from': '2026-11-15T07:00:00.000Z', ':to': hour(4) },
        ConsistentRead: true,
        ExclusiveStartKey: undefined,
      },
    ]);
  });

  it('the type of an appointment of another calendar is not in a booked time: nothing but its times, its calendar and its id', async () => {
    await book(db, B, 'B1', ALICE, hour(2), hour(3));
    expect(JSON.stringify(await db.readPersonBusy(ALICE, hour(0), hour(4)))).not.toContain(TYPE);
  });
});
