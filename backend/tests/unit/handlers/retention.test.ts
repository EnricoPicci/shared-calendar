import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { A, ALICE, appointmentsOf, B, book, busyOf, eventsOf, expectBookedTimesInStep, hour, twoCalendars } from '../lib/calendarFake';
import { tableFake } from '../lib/tableFake';
import { logCapture } from './personFixtures';

type Handler = typeof import('../../../src/handlers/retention').handler;
let handler: Handler;
let db: typeof import('../../../src/lib/calendarDb');

// The retention (docs/GDPR_ANALYSIS.md section 6, G2), against the table in memory with the two
// calendars of ../lib/calendarFake: A is "Studio", B is "Piscina", alice a User of both. The
// run's day is 1 December 2026 in Rome: an appointment goes when it starts before the midnight
// of 1 December 2024, an event when it was written before 2 October 2026 at the run's time.
const table = tableFake();
const log = logCapture();
const RUN = '2026-12-01T11:00:00.000Z';
const LAST_OLD = '2024-11-30T22:00:00.000Z';
const FIRST_KEPT = '2024-11-30T23:00:00.000Z';

// An appointment of a calendar as stored, moved to another start: its item, its pointer and, when
// booked, alice's booked time. The model is the calendar's appointment of the fixture.
const old = (calendarId: string, model: string, appointmentId: string, start: string, status: 'booked' | 'cancelled') => {
  const item = appointmentsOf(table, calendarId).find((stored) => String(stored.SK).endsWith(`#${model}`))!;
  const pointer = table.get(`CAL#${calendarId}#APPTID#${model}`, 'APPTID')!;
  const busy = busyOf(table, ALICE).find((stored) => String(stored.SK).endsWith(`#${model}`))!;
  table.put({ ...item, SK: `${start}#${appointmentId}`, appointmentId, start, status });
  table.put({ ...pointer, PK: `CAL#${calendarId}#APPTID#${appointmentId}`, start });
  if (status === 'booked') table.put({ ...busy, SK: `${start}#${appointmentId}` });
};
const oldEvent = (calendarId: string, eventId: string, at: string) => table.put({ ...eventsOf(table, calendarId)[0]!, SK: `${at}#${eventId}` });
const idsOf = (calendarId: string) => appointmentsOf(table, calendarId).map((item) => String(item.SK).split('#')[1]);
const eventIdsOf = (calendarId: string) => eventsOf(table, calendarId).map((item) => String(item.SK).split('#')[1]);
const context = (left?: () => number) => ({ awsRequestId: 'inv-1', ...(left && { getRemainingTimeInMillis: left }) });

beforeEach(async () => {
  table.reset();
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(RUN) });
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.resetModules();
  db = await import('../../../src/lib/calendarDb');
  handler = (await import('../../../src/handlers/retention')).handler;
  await twoCalendars(db);
  await book(db, A, 'A-YOUNG', ALICE, hour(0), hour(1));
  await book(db, B, 'B-YOUNG', ALICE, hour(2), hour(3));
  old(A, 'A-YOUNG', 'A-OLD-BOOKED', LAST_OLD, 'booked');
  old(A, 'A-YOUNG', 'A-OLD-CANCELLED', '2023-05-01T08:00:00.000Z', 'cancelled');
  old(A, 'A-YOUNG', 'A-FIRST-KEPT', FIRST_KEPT, 'booked');
  old(B, 'B-YOUNG', 'B-OLD', '2022-01-10T08:00:00.000Z', 'booked');
  oldEvent(A, 'E-OLD', '2026-10-02T10:59:59.000Z');
  oldEvent(A, 'E-KEPT', '2026-10-02T11:00:00.000Z');
  log.start();
});

afterEach(() => {
  // Whatever the outcome, no log line holds a calendar's name, a person or an appointment.
  for (const word of ['Studio', 'Piscina', ALICE, 'A-OLD', 'B-OLD', 'E-OLD']) expect(log.text()).not.toContain(word);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('retention handler', () => {
  it('in every active calendar: the appointments of more than 24 months ago go, with their pointers and booked times, and the events of more than 60 days ago; the rest stays', async () => {
    await expect(handler(undefined, context())).resolves.toEqual({ outcome: 'done', calendarCount: 2, doneCount: 2, deleted: { appointments: 3, events: 1 } });

    expect(idsOf(A)).toEqual(['A-FIRST-KEPT', 'A-YOUNG']);
    expect(idsOf(B)).toEqual(['B-YOUNG']);
    for (const [calendarId, gone] of [[A, 'A-OLD-BOOKED'], [A, 'A-OLD-CANCELLED'], [B, 'B-OLD']] as const) expect(table.get(`CAL#${calendarId}#APPTID#${gone}`, 'APPTID')).toBeUndefined();
    expect(busyOf(table, ALICE).map((item) => String(item.SK).split('#')[1]).sort()).toEqual(['A-FIRST-KEPT', 'A-YOUNG', 'B-YOUNG']);
    expectBookedTimesInStep(table);
    expect(eventIdsOf(A)).toHaveLength(2);
    expect(eventIdsOf(A)).toContain('E-KEPT');
    expect(eventIdsOf(A)).not.toContain('E-OLD');
    expect(eventsOf(table, B)).toHaveLength(1);

    // One line per calendar, with its counts, and one for the run.
    expect(log.lines().map((line) => [line.level, line.outcome, line.calendarId, line.deleted])).toEqual([
      ['info', 'calendar_done', A, { appointments: 2, events: 1 }],
      ['info', 'calendar_done', B, { appointments: 1, events: 0 }],
      ['info', 'done', undefined, { appointments: 3, events: 1 }],
    ]);
    expect(log.lines().at(-1)).toMatchObject({ kind: 'retention', invocationId: 'inv-1', calendarCount: 2, activeCount: 2, failedCount: 0 });
  });

  it('a second run finds nothing and writes nothing; with no context it runs all the same', async () => {
    await handler();
    const sent = table.transactions().length;
    await expect(handler()).resolves.toEqual({ outcome: 'done', calendarCount: 2, doneCount: 2, deleted: { appointments: 0, events: 0 } });
    expect(table.transactions()).toHaveLength(sent);
    expect(log.lines().at(-1)).toMatchObject({ invocationId: 'unknown' });
  });

  it('more than a page: every page of a calendar in one run', async () => {
    for (let n = 0; n < 65; n++) old(A, 'A-YOUNG', `A-OLD-X${String(n).padStart(2, '0')}`, '2020-01-01T08:00:00.000Z', 'cancelled');
    await expect(handler(undefined, context(() => 60_000))).resolves.toMatchObject({ deleted: { appointments: 68, events: 1 } });
    expect(idsOf(A)).toEqual(['A-FIRST-KEPT', 'A-YOUNG']);
  });

  it('a calendar being deleted is left to the eraser, also when it becomes so under the run', async () => {
    await db.markCalendarDeleting(B);
    await expect(handler(undefined, context())).resolves.toEqual({ outcome: 'done', calendarCount: 2, doneCount: 1, deleted: { appointments: 2, events: 1 } });
    expect(idsOf(B)).toEqual(['B-OLD', 'B-YOUNG']);

    // A is marked between the run's list of the calendars and its first page of A.
    old(A, 'A-YOUNG', 'A-OLD-LATER', LAST_OLD, 'cancelled');
    const state = table.get('CALENDARS', A)!;
    table.put({ ...state, state: 'deleting' });
    const listed = [{ ...state, state: 'active' }, table.get('CALENDARS', B)!];
    table.ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CALENDARS' } }).resolves({ Items: listed });
    await expect(handler(undefined, context())).resolves.toEqual({ outcome: 'done', calendarCount: 2, doneCount: 1, deleted: { appointments: 0, events: 0 } });
    expect(idsOf(A)).toContain('A-OLD-LATER');
  });

  it('a calendar that fails is counted and the others go on; the run throws at its end', async () => {
    // No write goes through.
    table.stopWritesAfter(0);
    await expect(handler(undefined, context())).rejects.toThrow('The retention failed for 2 of 2 calendars');
    expect(log.lines().map((line) => [line.level, line.outcome, line.reason ?? line.reasons])).toEqual([
      ['error', 'calendar_failed', 'Error'],
      ['error', 'calendar_failed', 'Error'],
      ['error', 'error', ['Error']],
    ]);

    // One write goes through, the first page of A, and then they stop: A is done as far as that.
    table.stopWritesAfter(1);
    log.start();
    await expect(handler(undefined, context())).rejects.toThrow('The retention failed for 2 of 2 calendars');
    expect(log.lines()[0]).toMatchObject({ calendarId: A, outcome: 'calendar_failed', deleted: { appointments: 2, events: 0 } });
    expect(log.lines().at(-1)).toMatchObject({ failedCount: 2, deleted: { appointments: 2, events: 0 } });

    table.stopWritesAfter(null);
    await expect(handler(undefined, context())).resolves.toMatchObject({ deleted: { appointments: 1, events: 1 } });
  });

  it('with too little time left the run stops where it is and throws, and the next one goes on', async () => {
    // Enough time for the first two looks at the clock (the two kinds of A), not for the third.
    const left = vi.fn().mockReturnValueOnce(60_000).mockReturnValueOnce(60_000).mockReturnValue(19_999);
    await expect(handler(undefined, context(left))).rejects.toThrow('The retention ran out of time');
    expect(idsOf(A)).toEqual(['A-FIRST-KEPT', 'A-YOUNG']);
    expect(idsOf(B)).toEqual(['B-OLD', 'B-YOUNG']);
    expect(log.lines().map((line) => [line.outcome, line.reason ?? line.reasons])).toEqual([
      ['calendar_done', undefined],
      ['calendar_failed', 'OutOfTimeError'],
      ['error', ['OutOfTimeError']],
    ]);

    await expect(handler(undefined, context(() => 20_000))).resolves.toMatchObject({ deleted: { appointments: 1, events: 0 } });
  });

  it('the calendars cannot be read, or the configuration is broken: nothing is deleted and the run throws the error\'s name alone', async () => {
    table.ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CALENDARS' } }).rejects(Object.assign(new Error('alice@example.com'), { name: 'ProvisionedThroughputExceededException' }));
    await expect(handler(undefined, context())).rejects.toThrow('The retention did not run: ProvisionedThroughputExceededException');
    expect(log.text()).not.toContain('alice@example.com');
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', reason: 'ProvisionedThroughputExceededException' })]);

    table.ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CALENDARS' } }).rejects('no name');
    vi.stubEnv('CALENDAR_TIME_ZONE', 'Nowhere/None');
    vi.resetModules();
    handler = (await import('../../../src/handlers/retention')).handler;
    await expect(handler(undefined, context())).rejects.toThrow('The retention did not run: CalendarConfigError');
    expect(idsOf(A)).toHaveLength(4);
  });
});
