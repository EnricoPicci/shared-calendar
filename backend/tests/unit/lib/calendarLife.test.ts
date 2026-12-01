import { A, ADA, ALICE, appointmentsOf, B, BEA, BOB, book, busyOf, cancel, eventsOf, expectBookedTimesInStep, hour, NOW, ROOT, twoCalendars } from './calendarFake';
import { tableFake } from './tableFake';

// A calendar's life in the table (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7): its name
// changed, its deletion asked, the mark of its closing mail, and the erasing of everything it
// holds, a page at a time, against the table in memory with the two calendars of ./calendarFake:
// A is "Studio", B is "Piscina", alice and bob are Users of both.
type CalendarDb = typeof import('../../../src/lib/calendarDb');
let db: CalendarDb;

const table = tableFake();
const LATER = '2026-11-10T10:00:00.000Z';
const NONE = '01M70NR5E0Q7R2C9T5XH3KD8MV';

beforeEach(async () => {
  table.reset();
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.resetModules();
  db = await import('../../../src/lib/calendarDb');
  await twoCalendars(db);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const nameItem = (nameKey: string) => table.get(`CALNAME#${nameKey}`, 'CALNAME');
const setState = (calendarId: string, state: 'active' | 'deleting') => table.put({ ...table.get('CALENDARS', calendarId)!, state });
// Everything stored, in one order, to compare a before with an after.
const everything = () => JSON.stringify([...table.all()].sort((x, y) => (`${String(x.PK)}|${String(x.SK)}` < `${String(y.PK)}|${String(y.SK)}` ? -1 : 1)));
// Everything stored that names a calendar: in its key, or in an attribute.
const naming = (calendarId: string) => table.all().filter((item) => JSON.stringify(item).includes(calendarId));

describe('renameCalendar', () => {
  it('a new name: the calendar holds it, its item of the name is moved, in one transaction, and the old name is free', async () => {
    const sent = table.transactions().length;
    await expect(db.renameCalendar(A, 'Studio Rossi')).resolves.toEqual({ ok: true, value: expect.objectContaining({ calendarId: A, name: 'Studio Rossi', nameKey: 'studio rossi', state: 'active', administratorId: ADA }) });

    expect(table.transactions()).toHaveLength(sent + 1);
    expect(table.get('CALENDARS', A)).toMatchObject({ name: 'Studio Rossi', nameKey: 'studio rossi', state: 'active', administratorId: ADA, createdAt: NOW });
    expect(nameItem('studio rossi')).toEqual({ PK: 'CALNAME#studio rossi', SK: 'CALNAME', calendarId: A });
    expect(nameItem('studio')).toBeUndefined();
    await expect(db.renameCalendar(B, 'Studio')).resolves.toMatchObject({ ok: true, value: { name: 'Studio' } });
  });

  it("the same name in another case is the calendar's own: the name changes, its item stays", async () => {
    await expect(db.renameCalendar(A, 'STUDIO')).resolves.toMatchObject({ ok: true, value: { name: 'STUDIO', nameKey: 'studio' } });
    expect(table.get('CALENDARS', A)).toMatchObject({ name: 'STUDIO', nameKey: 'studio' });
    expect(nameItem('studio')).toMatchObject({ calendarId: A });
    expect(table.transactions().at(-1)).toHaveLength(1);
  });

  it('the very same name writes nothing', async () => {
    const sent = table.transactions().length;
    await expect(db.renameCalendar(A, 'Studio')).resolves.toMatchObject({ ok: true, value: { name: 'Studio' } });
    expect(table.transactions()).toHaveLength(sent);
  });

  it.each(['Piscina', 'PISCINA', 'piscina'])('the name of another calendar, as %j, is calendar_name_taken, and nothing is written', async (name) => {
    const before = everything();
    await expect(db.renameCalendar(A, name)).resolves.toEqual({ ok: false, error: 'calendar_name_taken' });
    expect(everything()).toBe(before);
  });

  it('a calendar that does not exist, or is being deleted, is calendar_not_found, and nothing is written', async () => {
    await expect(db.renameCalendar(NONE, 'Nuovo')).resolves.toEqual({ ok: false, error: 'calendar_not_found' });
    setState(A, 'deleting');
    const before = everything();
    await expect(db.renameCalendar(A, 'Nuovo')).resolves.toEqual({ ok: false, error: 'calendar_not_found' });
    expect(everything()).toBe(before);
  });

  it('a calendar marked deleting between the read and the write is calendar_not_found, even for a name that is taken', async () => {
    table.meanwhile(() => setState(A, 'deleting'));
    await expect(db.renameCalendar(A, 'Piscina')).resolves.toEqual({ ok: false, error: 'calendar_not_found' });
    expect(table.get('CALENDARS', A)).toMatchObject({ name: 'Studio' });
    expect(nameItem('studio')).toBeDefined();
  });

  it('a calendar renamed by somebody else between the read and the write: ConcurrentUpdateError, and the other name stays', async () => {
    table.meanwhile(() => table.put({ ...table.get('CALENDARS', A)!, name: 'Altro', nameKey: 'altro' }));
    await expect(db.renameCalendar(A, 'Nuovo')).rejects.toBeInstanceOf(db.ConcurrentUpdateError);
    expect(table.get('CALENDARS', A)).toMatchObject({ name: 'Altro' });
    expect(nameItem('nuovo')).toBeUndefined();
  });

  it('any other failure is thrown', async () => {
    table.stopWritesAfter(0);
    await expect(db.renameCalendar(A, 'Nuovo')).rejects.toThrow('the writes are stopped');
  });
});

describe('markCalendarDeleting', () => {
  it('writes the state deleting, in one conditional write, and answers the calendar as stored', async () => {
    const sent = table.transactions().length;
    await expect(db.markCalendarDeleting(A)).resolves.toMatchObject({ calendarId: A, name: 'Studio', state: 'deleting' });
    expect(table.transactions()).toHaveLength(sent + 1);
    expect(table.transactions().at(-1)).toHaveLength(1);
    expect(table.get('CALENDARS', A)).toMatchObject({ state: 'deleting', name: 'Studio', nameKey: 'studio', administratorId: ADA });
    expect(table.get('CALENDARS', B)).toMatchObject({ state: 'active' });
  });

  it('a second call answers the same and writes nothing; a calendar that does not exist is null', async () => {
    await db.markCalendarDeleting(A);
    const sent = table.transactions().length;
    await expect(db.markCalendarDeleting(A)).resolves.toMatchObject({ calendarId: A, state: 'deleting' });
    await expect(db.markCalendarDeleting(NONE)).resolves.toBeNull();
    expect(table.transactions()).toHaveLength(sent);
  });

  it('marked by somebody else, or erased, between the read and the write: the answer is what is stored', async () => {
    table.meanwhile(() => setState(A, 'deleting'));
    await expect(db.markCalendarDeleting(A)).resolves.toMatchObject({ state: 'deleting' });
    table.meanwhile(() => table.remove('CALENDARS', B));
    await expect(db.markCalendarDeleting(B)).resolves.toBeNull();
  });

  it('from that write on no link of the calendar is written', async () => {
    await db.markCalendarDeleting(A);
    expect((await db.inviteUser(A, '77777777-7777-4777-8777-777777777777', { id: ADA, role: 'admin' }, NOW)).result).toEqual({ ok: false, reason: 'calendar_not_found' });
  });

  it('any other failure is thrown', async () => {
    table.stopWritesAfter(0);
    await expect(db.markCalendarDeleting(A)).rejects.toThrow('the writes are stopped');
  });
});

describe('markClosingMailRecipient', () => {
  it("adds the person to those the calendar's item remembers, each once, in the order of the identifiers; a calendar without any has none", async () => {
    await db.markCalendarDeleting(A);
    expect(await db.readCalendar(A)).not.toHaveProperty('closingMailedTo');
    await expect(db.markClosingMailRecipient(A, ROOT.id)).resolves.toBe(true);
    await expect(db.markClosingMailRecipient(A, ADA)).resolves.toBe(true);
    await expect(db.markClosingMailRecipient(A, ROOT.id)).resolves.toBe(true);
    expect(await db.readCalendar(A)).toMatchObject({ state: 'deleting', closingMailedTo: [ADA, ROOT.id].sort() });
    expect((await db.listCalendars()).find((calendar) => calendar.calendarId === A)).toMatchObject({ closingMailedTo: [ADA, ROOT.id].sort() });
    expect(table.get('CALENDARS', B)).not.toHaveProperty('closingMailedTo');
  });

  it('is one conditional update of the calendar\'s own item, a set of strings added to', async () => {
    await db.markCalendarDeleting(A);
    await db.markClosingMailRecipient(A, ADA);
    expect(table.transactions().at(-1)).toEqual([
      {
        Update: {
          TableName: 'calendar-test',
          Key: { PK: 'CALENDARS', SK: A },
          UpdateExpression: 'ADD #closingMailedTo :person',
          ConditionExpression: '#state = :deleting',
          ExpressionAttributeNames: { '#state': 'state', '#closingMailedTo': 'closingMailedTo' },
          ExpressionAttributeValues: { ':person': new Set([ADA]), ':deleting': 'deleting' },
        },
      },
    ]);
  });

  it('the mark that every mail went leaves the people remembered, and the erasing takes them with the item', async () => {
    await db.markCalendarDeleting(A);
    await db.markClosingMailRecipient(A, ADA);
    await db.markClosingMailSent(A, LATER);
    expect(await db.readCalendar(A)).toMatchObject({ closingMailAt: LATER, closingMailedTo: [ADA] });
  });

  it('an active calendar, or one that is gone, is false, with nothing written', async () => {
    const before = everything();
    await expect(db.markClosingMailRecipient(A, ADA)).resolves.toBe(false);
    await expect(db.markClosingMailRecipient(NONE, ADA)).resolves.toBe(false);
    expect(everything()).toBe(before);
  });

  it('any other failure is thrown', async () => {
    table.stopWritesAfter(0);
    await expect(db.markClosingMailRecipient(A, ADA)).rejects.toThrow('the writes are stopped');
  });
});

describe('markClosingMailSent', () => {
  it('writes the moment on a calendar being deleted, which readCalendar then answers; a calendar without it has none', async () => {
    await db.markCalendarDeleting(A);
    expect(await db.readCalendar(A)).not.toHaveProperty('closingMailAt');
    await expect(db.markClosingMailSent(A, LATER)).resolves.toBe(true);
    expect(await db.readCalendar(A)).toMatchObject({ state: 'deleting', closingMailAt: LATER });
    expect(table.get('CALENDARS', B)).not.toHaveProperty('closingMailAt');
  });

  it('an active calendar, or one that is gone, is false, with nothing written', async () => {
    const before = everything();
    await expect(db.markClosingMailSent(A, LATER)).resolves.toBe(false);
    await expect(db.markClosingMailSent(NONE, LATER)).resolves.toBe(false);
    expect(everything()).toBe(before);
  });

  it('any other failure is thrown', async () => {
    table.stopWritesAfter(0);
    await expect(db.markClosingMailSent(A, LATER)).rejects.toThrow('the writes are stopped');
  });
});

describe('listAppointments, all', () => {
  it('every appointment of the calendar, of any date and status, by start, and none of the other calendar', async () => {
    await book(db, A, 'A-ALICE-1', ALICE, hour(1), hour(2));
    await book(db, A, 'A-BOB-0', BOB, hour(0), hour(1));
    await book(db, B, 'B-ALICE-2', ALICE, hour(2), hour(3));
    await cancel(db, A, 'A-BOB-0');
    // An appointment of years ago, as stored.
    table.put({ ...appointmentsOf(table, A)[0]!, SK: '2019-01-07T08:00:00.000Z#OLD', start: '2019-01-07T08:00:00.000Z', end: '2019-01-07T09:00:00.000Z', date: '2019-01-07' });

    const { appointments } = await db.listAppointments(A, { all: true }, { owner: null, status: 'all' }, NOW);
    expect(appointments.map(({ appointment: a }) => [a.appointmentId, a.status])).toEqual([['OLD', 'cancelled'], ['A-BOB-0', 'cancelled'], ['A-ALICE-1', 'booked']]);
  });
});

describe('erasing a calendar', () => {
  // A holds three appointments, one cancelled, with their events; B one of alice's.
  beforeEach(async () => {
    await book(db, A, 'A-ALICE-0', ALICE, hour(0), hour(1));
    await book(db, A, 'A-ALICE-1', ALICE, hour(1), hour(2));
    await book(db, A, 'A-BOB-0', BOB, hour(0), hour(1));
    await cancel(db, A, 'A-BOB-0');
    await book(db, B, 'B-ALICE-2', ALICE, hour(2), hour(3));
  });

  it('every function refuses a calendar that is not being deleted, or is gone, and deletes nothing', async () => {
    const before = everything();
    for (const calendarId of [A, NONE]) {
      for (const kind of db.ERASE_KINDS) await expect(db.eraseCalendarPage(calendarId, kind)).resolves.toBeNull();
      await expect(db.eraseLinkUnderPerson(calendarId, ALICE)).resolves.toBe(false);
      await expect(db.eraseLink(calendarId, ALICE)).resolves.toBe(false);
      await expect(db.eraseCalendarItself(calendarId)).resolves.toBe(false);
    }
    expect(everything()).toBe(before);
  });

  it('a page of appointments: each with its pointer and, when booked, its booked time, in one transaction under the calendar\'s lock', async () => {
    await db.markCalendarDeleting(A);
    const lock = table.get(`CAL#${A}#LOCK`, 'LOCK')!.version as number;

    await expect(db.eraseCalendarPage(A, 'appointments')).resolves.toEqual({ deleted: 3, more: false });

    const write = table.transactions().at(-1)!;
    // The lock, then three appointments with their pointers, and the booked times of the two booked.
    expect(write.map((item) => Object.keys(item)[0])).toEqual(['Update', ...Array<string>(8).fill('Delete')]);
    expect(table.get(`CAL#${A}#LOCK`, 'LOCK')).toMatchObject({ version: lock + 1 });
    expect(appointmentsOf(table, A)).toEqual([]);
    expect(table.all().filter((item) => String(item.PK).startsWith(`CAL#${A}#APPTID#`))).toEqual([]);
    expect(busyOf(table, ALICE).map((item) => item.calendarId)).toEqual([B]);
    expect(busyOf(table, BOB)).toEqual([]);
    expectBookedTimesInStep(table);
    // Calendar B keeps its appointment, its pointer and its event.
    expect(appointmentsOf(table, B)).toHaveLength(1);
    expect(table.get(`CAL#${B}#APPTID#B-ALICE-2`, 'APPTID')).toBeDefined();
    expect(eventsOf(table, B)).toHaveLength(1);
    await expect(db.eraseCalendarPage(A, 'appointments')).resolves.toEqual({ deleted: 0, more: false });
  });

  it('more appointments than a page: 30 at a time, more until the last page', async () => {
    const first = appointmentsOf(table, A)[0]!;
    for (let n = 0; n < 40; n++) table.put({ ...first, SK: `2020-01-01T08:00:00.000Z#X${String(n).padStart(2, '0')}`, status: 'cancelled' });
    await db.markCalendarDeleting(A);
    await expect(db.eraseCalendarPage(A, 'appointments')).resolves.toEqual({ deleted: 30, more: true });
    expect(table.transactions().at(-1)!.length).toBeLessThanOrEqual(100);
    await expect(db.eraseCalendarPage(A, 'appointments')).resolves.toEqual({ deleted: 13, more: false });
    expect(appointmentsOf(table, A)).toEqual([]);
  });

  it('the other kinds, a page of 90 each: the events, the types, the patterns, the overrides, the windows, the settings', async () => {
    await db.setOverride(A, '2026-11-17', [], { id: ADA, role: 'admin' }, '2026-11-10', NOW, () => null);
    await db.createOneOffWindow(A, { windowId: 'W1', date: '2026-11-18', start: '09:00', end: '10:00', typeId: '01JC0000000000000000000001' }, { id: ADA, role: 'admin' }, '2026-11-10', NOW, () => null);
    await db.putSettings(A, { cancellationNoticeHours: 1, minBookingNoticeHours: 0, bookingHorizonDays: 7, maxFutureAppointmentsPerUser: null }, { id: ADA, role: 'admin' }, NOW);
    const event = eventsOf(table, A)[0]!;
    for (let n = 0; n < 100; n++) table.put({ ...event, SK: `2020-01-01T08:00:00.000Z#E${String(n).padStart(3, '0')}` });
    await db.markCalendarDeleting(A);
    const ofB = JSON.stringify(naming(B));

    await expect(db.eraseCalendarPage(A, 'events')).resolves.toEqual({ deleted: 90, more: true });
    expect(table.transactions().at(-1)).toHaveLength(91);
    await expect(db.eraseCalendarPage(A, 'events')).resolves.toEqual({ deleted: 14, more: false });
    for (const kind of ['types', 'patterns', 'overrides', 'windows', 'settings'] as const) await expect(db.eraseCalendarPage(A, kind), kind).resolves.toEqual({ deleted: 1, more: false });

    const left = table.all().map((item) => String(item.PK)).filter((pk) => pk.startsWith(`CAL#${A}#`));
    expect([...new Set(left.map((pk) => pk.split('#')[2]))].sort()).toEqual(['APPT', 'APPTID', 'LINK', 'LOCK']);
    expect(JSON.stringify(naming(B))).toBe(ofB);
  });

  it('a write of the calendar that read before a page and writes after it loses the lock and reads again', async () => {
    await db.markCalendarDeleting(A);
    // A cancellation of bob's other appointment reads it, then the page erases it: the cancellation
    // would write a part of the appointment back.
    await book(db, A, 'A-BOB-3', BOB, hour(3), hour(4));
    let erased = false;
    table.meanwhile(async () => {
      if (erased) return;
      erased = true;
      table.meanwhile(null);
      await db.eraseCalendarPage(A, 'appointments');
    });
    const refusals: unknown[] = [];
    await db.cancelAppointment(A, { appointmentId: 'A-BOB-3', eventId: 'EV-LATE', by: { id: ADA, role: 'admin' } }, NOW, (appointment) => {
      refusals.push(appointment);
      return appointment ? null : { error: 'appointment_not_found' as const };
    });
    expect(refusals.at(-1)).toBeNull();
    expect(appointmentsOf(table, A)).toEqual([]);
    expect(eventsOf(table, A).map((event) => event.SK)).not.toContain(`${NOW}#EV-LATE`);
  });

  it('a link in two halves: the item under the person, under the person\'s lock, then the item under the calendar, under the calendar\'s', async () => {
    await db.markCalendarDeleting(A);
    const personLock = table.get(`PERSON#${ALICE}#LOCK`, 'LOCK')!.version as number;
    const calendarLock = table.get(`CAL#${A}#LOCK`, 'LOCK')!.version as number;

    await expect(db.eraseLinkUnderPerson(A, ALICE)).resolves.toBe(true);
    expect(table.get(`PERSON#${ALICE}#LINK`, A)).toBeUndefined();
    expect(table.get(`CAL#${A}#LINK`, ALICE)).toBeDefined();
    expect(table.get(`PERSON#${ALICE}#LOCK`, 'LOCK')).toMatchObject({ version: personLock + 1 });
    // The person's links, read from their side, no longer hold the calendar; the calendar's still hold the person.
    expect((await db.linksOfPerson(ALICE)).map((link) => link.calendarId)).toEqual([B]);
    expect((await db.linksOfCalendar(A)).map((link) => link.personId)).toContain(ALICE);

    await expect(db.eraseLink(A, ALICE)).resolves.toBe(true);
    expect(table.get(`CAL#${A}#LINK`, ALICE)).toBeUndefined();
    expect(table.get(`CAL#${A}#LOCK`, 'LOCK')).toMatchObject({ version: calendarLock + 1 });
    // Both can be done again, and alice's link to B is whole.
    await expect(db.eraseLinkUnderPerson(A, ALICE)).resolves.toBe(true);
    await expect(db.eraseLink(A, ALICE)).resolves.toBe(true);
    expect([table.get(`CAL#${B}#LINK`, ALICE), table.get(`PERSON#${ALICE}#LINK`, B)].map((item) => item?.state)).toEqual(['accepted', 'accepted']);
  });

  it('the calendar itself: its item, its name and its lock, in one transaction; the name is free for a new calendar', async () => {
    await db.markCalendarDeleting(A);
    await expect(db.eraseCalendarItself(A)).resolves.toBe(true);

    expect(table.transactions().at(-1)!.map((item) => item.Delete?.Key)).toEqual([{ PK: 'CALENDARS', SK: A }, { PK: 'CALNAME#studio', SK: 'CALNAME' }, { PK: `CAL#${A}#LOCK`, SK: 'LOCK' }]);
    expect(await db.readCalendar(A)).toBeNull();
    expect((await db.listCalendars()).map((calendar) => calendar.calendarId)).toEqual([B]);
    expect(nameItem('piscina')).toMatchObject({ calendarId: B });
    expect(table.get(`CAL#${B}#LOCK`, 'LOCK')).toBeDefined();
    await expect(db.eraseCalendarItself(A)).resolves.toBe(false);
    expect((await db.createCalendar({ calendarId: NONE, name: 'Studio', administratorId: BEA, by: ROOT }, LATER)).result).toMatchObject({ ok: true });
  });

  it('two calendars full: every step of the erasing, for A, deletes nothing of B, and a person linked to both keeps link and booked times in B', async () => {
    await db.putSettings(B, { cancellationNoticeHours: 1, minBookingNoticeHours: 0, bookingHorizonDays: 7, maxFutureAppointmentsPerUser: null }, { id: BEA, role: 'admin' }, NOW);
    // Everything that does not name A, the locks apart: calendar B, the list and the names, the people's partitions.
    const others = () => JSON.stringify(table.all().filter((item) => item.SK !== 'LOCK' && !JSON.stringify(item).includes(A)).sort((x, y) => (`${String(x.PK)}|${String(x.SK)}` < `${String(y.PK)}|${String(y.SK)}` ? -1 : 1)));
    const before = others();
    await db.markCalendarDeleting(A);

    for (const kind of db.ERASE_KINDS) while ((await db.eraseCalendarPage(A, kind))!.more);
    for (const { personId } of await db.linksOfCalendar(A)) {
      await db.eraseLinkUnderPerson(A, personId);
      await db.eraseLink(A, personId);
    }
    await db.eraseCalendarItself(A);

    expect(naming(A)).toEqual([]);
    expect(others()).toBe(before);
    expect((await db.linksOfPerson(ALICE)).map((link) => [link.calendarId, link.state])).toEqual([[B, 'accepted']]);
    expect(busyOf(table, ALICE).map((item) => [item.calendarId, item.SK])).toEqual([[B, `${hour(2)}#B-ALICE-2`]]);
    expect(await db.personHasNoLink(ALICE)).toBe(false);
    expectBookedTimesInStep(table);
  });

  it('the calendar itself, gone between the read and the write: false; any other failure is thrown', async () => {
    await db.markCalendarDeleting(A);
    table.meanwhile(() => table.remove('CALENDARS', A));
    await expect(db.eraseCalendarItself(A)).resolves.toBe(false);
    expect(nameItem('studio')).toBeDefined();
    table.meanwhile(null);
    table.put({ PK: 'CALENDARS', SK: A, name: 'Studio', nameKey: 'studio', state: 'deleting', administratorId: ADA, createdAt: NOW, createdBy: ROOT });
    table.stopWritesAfter(0);
    await expect(db.eraseCalendarItself(A)).rejects.toThrow('the writes are stopped');
  });
});

describe('deleting what is old', () => {
  // The cut: midnight in Rome of 1 December 2024.
  const CUT = '2024-11-30T23:00:00.000Z';
  // An appointment of calendar A as stored, moved to another start: its item, its pointer and,
  // when booked, alice's booked time.
  const old = (appointmentId: string, start: string, status: 'booked' | 'cancelled') => {
    const model = appointmentsOf(table, A).find((item) => String(item.SK).endsWith('#A-ALICE-0'))!;
    const pointer = table.get(`CAL#${A}#APPTID#A-ALICE-0`, 'APPTID')!;
    const busy = busyOf(table, ALICE).find((item) => String(item.SK).endsWith('#A-ALICE-0'))!;
    table.put({ ...model, SK: `${start}#${appointmentId}`, appointmentId, start, status });
    table.put({ ...pointer, PK: `CAL#${A}#APPTID#${appointmentId}`, start });
    if (status === 'booked') table.put({ ...busy, SK: `${start}#${appointmentId}` });
  };
  const idsOf = (calendarId: string) => appointmentsOf(table, calendarId).map((item) => String(item.SK).split('#')[1]);

  beforeEach(async () => {
    await book(db, A, 'A-ALICE-0', ALICE, hour(0), hour(1));
    await book(db, B, 'B-ALICE-2', ALICE, hour(2), hour(3));
  });

  it('appointments before the cut go, each with its pointer and, when booked, its booked time; one at the cut and the young ones stay', async () => {
    old('OLD-BOOKED', '2024-11-30T22:00:00.000Z', 'booked');
    old('OLD-CANCELLED', '2023-05-01T08:00:00.000Z', 'cancelled');
    old('AT-THE-CUT', CUT, 'booked');
    const lock = table.get(`CAL#${A}#LOCK`, 'LOCK')!.version as number;

    await expect(db.deleteOldPage(A, 'appointments', CUT)).resolves.toEqual({ deleted: 2, more: false });

    // The lock, two appointments with their pointers, and the booked time of the one still booked.
    expect(table.transactions().at(-1)!.map((item) => Object.keys(item)[0])).toEqual(['Update', ...Array<string>(5).fill('Delete')]);
    expect(table.get(`CAL#${A}#LOCK`, 'LOCK')).toMatchObject({ version: lock + 1 });
    expect(idsOf(A)).toEqual(['AT-THE-CUT', 'A-ALICE-0']);
    expect(table.get(`CAL#${A}#APPTID#OLD-BOOKED`, 'APPTID')).toBeUndefined();
    expect(table.get(`CAL#${A}#APPTID#OLD-CANCELLED`, 'APPTID')).toBeUndefined();
    expect(table.get(`CAL#${A}#APPTID#AT-THE-CUT`, 'APPTID')).toBeDefined();
    expect(busyOf(table, ALICE).map((item) => String(item.SK).split('#')[1]).sort()).toEqual(['A-ALICE-0', 'AT-THE-CUT', 'B-ALICE-2']);
    expectBookedTimesInStep(table);
    // Nothing of the other calendar, and no event, was touched.
    expect(idsOf(B)).toEqual(['B-ALICE-2']);
    expect(eventsOf(table, A)).toHaveLength(1);
    // Nothing old is left: nothing is written.
    const sent = table.transactions().length;
    await expect(db.deleteOldPage(A, 'appointments', CUT)).resolves.toEqual({ deleted: 0, more: false });
    expect(table.transactions()).toHaveLength(sent);
  });

  it('more old appointments than a page: 30 at a time, more until the last page', async () => {
    for (let n = 0; n < 40; n++) old(`X${String(n).padStart(2, '0')}`, '2020-01-01T08:00:00.000Z', 'booked');
    await expect(db.deleteOldPage(A, 'appointments', CUT)).resolves.toEqual({ deleted: 30, more: true });
    expect(table.transactions().at(-1)!.length).toBeLessThanOrEqual(100);
    await expect(db.deleteOldPage(A, 'appointments', CUT)).resolves.toEqual({ deleted: 10, more: false });
    expect(idsOf(A)).toEqual(['A-ALICE-0']);
    expectBookedTimesInStep(table);
  });

  it('events before the cut go, a page of 90, alone; the young ones and the appointments stay', async () => {
    const event = eventsOf(table, A)[0]!;
    for (let n = 0; n < 100; n++) table.put({ ...event, SK: `2020-01-01T08:00:00.000Z#E${String(n).padStart(3, '0')}` });
    const cut = '2026-01-01T00:00:00.000Z';
    await expect(db.deleteOldPage(A, 'events', cut)).resolves.toEqual({ deleted: 90, more: true });
    await expect(db.deleteOldPage(A, 'events', cut)).resolves.toEqual({ deleted: 10, more: false });
    expect(eventsOf(table, A)).toEqual([event]);
    expect(idsOf(A)).toEqual(['A-ALICE-0']);
    expect(eventsOf(table, B)).toHaveLength(1);
  });

  it('a calendar being deleted, or gone, is not touched: null, nothing deleted', async () => {
    old('OLD-BOOKED', '2020-01-01T08:00:00.000Z', 'booked');
    await db.markCalendarDeleting(A);
    const before = everything();
    for (const calendarId of [A, NONE]) for (const kind of db.RETENTION_KINDS) await expect(db.deleteOldPage(calendarId, kind, CUT)).resolves.toBeNull();
    expect(everything()).toBe(before);
  });
});
