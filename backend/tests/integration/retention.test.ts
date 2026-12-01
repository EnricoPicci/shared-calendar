import { addDays, localDateOf, RETENTION, retentionCuts, toInstant } from '@shared-calendar/shared';
import {
  ADMIN,
  ADMIN_PASSWORD,
  ALICE,
  FIRST_CALENDAR,
  api,
  calendarPath,
  deleteCalendarItem,
  getCalendarItem,
  idOf,
  putCalendarItem,
  queryCalendarPartition,
  removeTypesAndTheirs,
  runRetention,
  signIn,
  type CalendarItem,
} from './setup';

// The retention (docs/GDPR_ANALYSIS.md section 6, G2), end to end through sam local: appointments
// and calendar events are written at old dates straight in DynamoDB Local, since no route books in
// the past, the function is run as its daily timer runs it, and the list and the table are read
// for what is gone and what is still there.
//
// The file empties no table. It works in the first seeded calendar, with its Administrator and
// alice, a seeded User. It opens one type, "Retention journey visit", with one window at 04:00, an
// hour at which the other files open nothing, and books alice there; the old items are copies of
// that appointment's, each with a fixed identifier of this file. Before the tests and after them,
// also after a failed run, the type with its window and appointment and the items of those
// identifiers are taken away. The function goes through every active calendar: the seed and the
// other files write nothing old enough for it to delete.
//
// Secrets: tokens and passwords stay in variables and are never printed.

const ZONE = 'Europe/Rome';
const TYPE = 'Retention journey visit';
const now = new Date().toISOString();
const DAY = addDays(localDateOf(now, ZONE), 53);
const YOUNG = toInstant(DAY, '04:00', ZONE);
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const later = (instant: string, ms: number) => new Date(Date.parse(instant) + ms).toISOString();

// The cut of this run's day: the midnight in Rome that starts the day 24 months before today.
const CUT = retentionCuts(now, ZONE).appointmentsBefore;
// The appointments written by hand: the last hour before the cut, booked; three years ago,
// cancelled; and the first hour of the first day that is kept, booked.
const OLD_BOOKED = { id: '01RETENT10N0000000000000B1', start: later(CUT, -HOUR_MS), status: 'booked' };
const OLD_CANCELLED = { id: '01RETENT10N0000000000000C1', start: later(CUT, -366 * DAY_MS), status: 'cancelled' };
const FIRST_KEPT = { id: '01RETENT10N0000000000000K1', start: CUT, status: 'booked' };
const BY_HAND = [OLD_BOOKED, OLD_CANCELLED, FIRST_KEPT];
// The events written by hand: one written a day more than 60 days ago, one a day less.
const OLD_EVENT = { id: '01RETENT10N0000000000000E1', at: later(now, -(RETENTION.eventDays + 1) * DAY_MS) };
const KEPT_EVENT = { id: '01RETENT10N0000000000000E2', at: later(now, -(RETENTION.eventDays - 1) * DAY_MS) };

const APPT = `CAL#${FIRST_CALENDAR.id}#APPT`;
const EVENT = `CAL#${FIRST_CALENDAR.id}#EVENT`;
const pointerOf = (appointmentId: string) => getCalendarItem(`CAL#${FIRST_CALENDAR.id}#APPTID#${appointmentId}`, 'APPTID');

let adminToken: string;
let aliceId: string;
let youngId: string;

const stored = async (partition: string, sk: string) => (await queryCalendarPartition(partition)).find((item) => item.SK === sk);
const busyOfAlice = async () => (await queryCalendarPartition(`PERSON#${aliceId}#BUSY`)).map((item) => item.SK);
// The identifiers of the appointments the Administrator's list holds on the local day of an instant.
const listedOn = async (instant: string): Promise<string[]> => {
  const day = localDateOf(instant, ZONE);
  const res = await api('GET', calendarPath(`/appointments?from=${day}&to=${day}&status=all`), adminToken);
  expect(res.status).toBe(200);
  return (res.body?.appointments as { appointmentId: string }[]).map((appointment) => appointment.appointmentId);
};

// Takes away what this file made, or what an interrupted run of it left.
async function cleanUp(): Promise<void> {
  await removeTypesAndTheirs(FIRST_CALENDAR, adminToken, [TYPE], DAY, DAY);
  for (const { id, start } of BY_HAND) {
    await deleteCalendarItem(APPT, `${start}#${id}`);
    await deleteCalendarItem(`CAL#${FIRST_CALENDAR.id}#APPTID#${id}`, 'APPTID');
    await deleteCalendarItem(`PERSON#${aliceId}#BUSY`, `${start}#${id}`);
  }
  // A run of another day wrote the same identifiers at other starts.
  for (const item of await queryCalendarPartition(APPT)) if (BY_HAND.some(({ id }) => item.SK.endsWith(`#${id}`))) await deleteCalendarItem(item.PK, item.SK);
  for (const item of await queryCalendarPartition(`PERSON#${aliceId}#BUSY`)) if (BY_HAND.some(({ id }) => item.SK.endsWith(`#${id}`))) await deleteCalendarItem(item.PK, item.SK);
  for (const item of await queryCalendarPartition(EVENT)) if ([OLD_EVENT, KEPT_EVENT].some(({ id }) => item.SK.endsWith(`#${id}`))) await deleteCalendarItem(item.PK, item.SK);
}

beforeAll(async () => {
  adminToken = await signIn(ADMIN, ADMIN_PASSWORD);
  aliceId = (await idOf(ALICE))!;
  await cleanUp();
});

afterAll(async () => {
  await cleanUp();
});

// Explained in simple words in docs/journeys/backend/retention.md.
describe('the retention: what is old enough is deleted, the rest stays', () => {
  it('1. an appointment is booked, and copies of it are written at old dates: the list holds the old ones as any other appointment', async () => {
    const type = await api('POST', calendarPath('/types'), adminToken, { name: TYPE });
    expect(type.status).toBe(201);
    expect((await api('POST', calendarPath('/windows'), adminToken, { date: DAY, start: '04:00', end: '05:00', typeId: type.body?.typeId })).status).toBe(201);
    const booked = await api('POST', calendarPath('/appointments'), adminToken, { userId: aliceId, start: YOUNG });
    expect(booked.status).toBe(201);
    youngId = String(booked.body?.appointmentId);

    // The three items of the appointment, as the booking stored them.
    const item = (await stored(APPT, `${YOUNG}#${youngId}`))!;
    const pointer = (await pointerOf(youngId))!;
    const busy = (await stored(`PERSON#${aliceId}#BUSY`, `${YOUNG}#${youngId}`))!;
    const event = (await queryCalendarPartition(EVENT)).find((written) => JSON.stringify(written).includes(youngId))!;
    for (const found of [item, pointer, busy, event]) expect(found).toBeDefined();

    // The same items at another start, under another identifier: every attribute that holds the
    // start, the end, the date or the identifier follows.
    const moved = (source: CalendarItem, start: string, id: string): CalendarItem => {
      const swaps: [string, string][] = [
        [YOUNG, start],
        [String(item.end), later(start, HOUR_MS)],
        [DAY, localDateOf(start, ZONE)],
        [youngId, id],
      ];
      return JSON.parse(swaps.reduce((text, [from, to]) => text.split(from).join(to), JSON.stringify(source))) as CalendarItem;
    };
    for (const { id, start, status } of BY_HAND) {
      await putCalendarItem({ ...moved(item, start, id), status });
      await putCalendarItem(moved(pointer, start, id));
      if (status === 'booked') await putCalendarItem(moved(busy, start, id));
    }
    for (const { id, at } of [OLD_EVENT, KEPT_EVENT]) await putCalendarItem({ ...event, SK: `${at}#${id}`, eventId: id, occurredAt: at });

    expect(await listedOn(OLD_BOOKED.start)).toContain(OLD_BOOKED.id);
    expect(await listedOn(OLD_CANCELLED.start)).toContain(OLD_CANCELLED.id);
    expect(await listedOn(FIRST_KEPT.start)).toContain(FIRST_KEPT.id);
    expect(await listedOn(YOUNG)).toContain(youngId);
  });

  it('2. the retention runs: the appointments before the cut are gone from the list and from the table, with their pointers and the booked time; the one at the cut and the young one are there', async () => {
    const result = await runRetention();
    expect(result).toMatchObject({ outcome: 'done' });
    expect((result.deleted as { appointments: number }).appointments).toBeGreaterThanOrEqual(2);
    expect((result.deleted as { events: number }).events).toBeGreaterThanOrEqual(1);

    expect(await listedOn(OLD_BOOKED.start)).not.toContain(OLD_BOOKED.id);
    expect(await listedOn(OLD_CANCELLED.start)).not.toContain(OLD_CANCELLED.id);
    expect(await listedOn(FIRST_KEPT.start)).toContain(FIRST_KEPT.id);
    expect(await listedOn(YOUNG)).toContain(youngId);

    for (const { id, start } of [OLD_BOOKED, OLD_CANCELLED]) {
      expect(await stored(APPT, `${start}#${id}`)).toBeUndefined();
      expect(await pointerOf(id)).toBeUndefined();
    }
    for (const { id, start } of [FIRST_KEPT, { id: youngId, start: YOUNG }]) {
      expect(await stored(APPT, `${start}#${id}`)).toBeDefined();
      expect(await pointerOf(id)).toBeDefined();
    }
    // alice is no longer busy at the hour of the old booked appointment, and still is at the others.
    const busy = await busyOfAlice();
    expect(busy).not.toContain(`${OLD_BOOKED.start}#${OLD_BOOKED.id}`);
    expect(busy).toContain(`${FIRST_KEPT.start}#${FIRST_KEPT.id}`);
    expect(busy).toContain(`${YOUNG}#${youngId}`);
  });

  it('3. the calendar events: the one written more than 60 days ago is gone, the one written less than 60 days ago and the booking’s own are there', async () => {
    const events = (await queryCalendarPartition(EVENT)).map((item) => item.SK);
    expect(events).not.toContain(`${OLD_EVENT.at}#${OLD_EVENT.id}`);
    expect(events).toContain(`${KEPT_EVENT.at}#${KEPT_EVENT.id}`);
    expect((await queryCalendarPartition(EVENT)).some((item) => item.SK !== `${KEPT_EVENT.at}#${KEPT_EVENT.id}` && JSON.stringify(item).includes(youngId))).toBe(true);
  });

  it('4. a second run deletes nothing of this calendar: the appointments and the events are as the first run left them', async () => {
    const before = [await queryCalendarPartition(APPT), await queryCalendarPartition(EVENT), await busyOfAlice()];
    expect(await runRetention()).toMatchObject({ outcome: 'done', deleted: { appointments: 0, events: 0 } });
    expect([await queryCalendarPartition(APPT), await queryCalendarPartition(EVENT), await busyOfAlice()]).toEqual(before);
  });
});
