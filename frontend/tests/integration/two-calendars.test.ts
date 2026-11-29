import { addDays, localDateOf, toInstant, type CalendarView } from '@shared-calendar/shared';
import { AppointmentsService } from '../../src/services/appointments.service';
import { AvailabilityRulesService } from '../../src/services/availability-rules.service';
import { AvailabilityTypesService } from '../../src/services/availability-types.service';
import { CalendarService } from '../../src/services/calendar.service';
import { CalendarSettingsService } from '../../src/services/calendar-settings.service';
import { MeService } from '../../src/services/me.service';
import { SessionStore } from '../../src/services/session.store';
import { UsersService } from '../../src/services/users.service';
import { ADDRESSES, addressOf, API, CALENDAR, createPerson, current, outcome, putLink, removePerson, SECOND_CALENDAR, signedIn, signIn } from './local';

// A person who is a User of two calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 6.2 and
// 12.1), through the services, each built with the calendar it works in, as the page builds them
// with the calendar on screen (docs/FRONTEND_SERVICES.md section 14.13). Runs only with
// RUN_INTEGRATION=1, never at the same time as the back end's journeys.
//
// It plays a throw-away person of its own, `fe-two`, made a User of both seeded calendars straight
// in the emulators, with no invitation. The local calendars are shared, so this file:
// - never resets the `calendar` table and never deletes or changes what it did not create;
// - opens, as the first calendar's Administrator, one extra window 05:00 to 07:00 on the 19th day
//   from today, under a type of its own name, and books one hour of it for `fe-two`;
// - writes nothing in the second calendar but the person's link;
// - removes what it made before it starts and after it ends: first the person (removing a User
//   cancels their appointments to come, which would otherwise keep the window from being
//   deleted), then the extra windows of its type, then the type.
// What stays in the table is history: the appointment, cancelled when its User was removed, with
// its events.
//
// Secrets: tokens and passwords stay in the stores and in variables; no assertion prints one.

const PERSON = 'fe-two';
const EMAIL = addressOf(PERSON);
const TYPE = 'fe-two-calendars';
const DAYS_AHEAD = 19;
// The seeded Users who are in one of the two calendars only: carla in the first, dario in the second.
const ONLY_FIRST = 'carla@example.com';
const ONLY_SECOND = 'dario@example.com';

let admin: SessionStore; // the first calendar's Administrator
let bruno: SessionStore; // the second calendar's Administrator
let person: SessionStore;
let personId: string;
let day: string;
let zone: string; // the first calendar's time zone, from its settings
let appointmentId: string;
const stores: SessionStore[] = [];

// Fails the test with the reason when a call did not succeed; returns the success.
function ok<T extends { status: string }>(result: T, what: string): Extract<T, { status: 'success' }> {
  if (result.status !== 'success') throw new Error(`${what}: ${JSON.stringify(result)}`);
  return result as Extract<T, { status: 'success' }>;
}

// The block's day as the given person sees it in the given calendar.
async function dayOf(store: SessionStore, calendarId: string): Promise<CalendarView> {
  const service = new CalendarService(API, store, calendarId);
  return ok(await outcome(service.calendarResult$, () => service.load(day, day)), `load ${day}`).calendar;
}

// The booked appointments of the given calendar, as the given person is answered them.
async function booked(store: SessionStore, calendarId: string) {
  const service = new AppointmentsService(API, store, calendarId);
  return ok(await outcome(service.appointmentsResult$, () => service.list({ from: day, to: day })), 'list the appointments').appointments;
}

// The addresses in an Administrator's list of their calendar's Users.
async function addresses(store: SessionStore, calendarId: string): Promise<string[]> {
  const service = new UsersService(API, store, calendarId);
  return ok(await outcome(service.listUsersResult$, () => service.listUsers()), 'list the Users').users.map((user) => user.email);
}

// Removes the extra windows of the journey's type in the first calendar, from today to 30 days
// ahead, then the type. Nothing to do when the type does not exist.
async function removeFromCalendar(): Promise<void> {
  const types = new AvailabilityTypesService(API, admin, CALENDAR.id);
  const mine = ok(await outcome(types.typesResult$, () => types.load()), 'load types').types.filter((type) => type.name === TYPE);
  if (mine.length === 0) return;
  const ids = new Set(mine.map((type) => type.typeId));
  const rules = new AvailabilityRulesService(API, admin, CALENDAR.id);
  // An earlier, interrupted run may have been made on an earlier day: its window is on a day
  // between today and this run's.
  const service = new CalendarService(API, admin, CALENDAR.id);
  const view = ok(await outcome(service.calendarResult$, () => service.load(addDays(day, -DAYS_AHEAD), addDays(day, 30 - DAYS_AHEAD))), 'load the days of the journey').calendar;
  for (const window of view.days.flatMap((d) => d.windows).filter((w) => w.source === 'one_off' && ids.has(w.typeId))) {
    ok(await outcome(rules.deleteWindowResult$, () => rules.deleteWindow(window.sourceId as string)), `delete window ${window.sourceId}`);
  }
  for (const type of mine) ok(await outcome(types.removeResult$, () => types.remove(type.typeId)), `remove type ${type.name}`);
}

async function cleanUp(): Promise<void> {
  await removePerson(PERSON);
  await removeFromCalendar();
}

// Explained in simple words in docs/journeys/frontend/two-calendars.md.
describe('a person with two calendars', () => {
  beforeAll(async () => {
    admin = await signedIn('admin');
    bruno = await signedIn('bruno');
    stores.push(admin, bruno);
    const settings = new CalendarSettingsService(API, admin, CALENDAR.id);
    zone = ok(await outcome(settings.settingsResult$, () => settings.load()), 'load the settings').settings.timeZone;
    day = addDays(localDateOf(new Date().toISOString(), zone), DAYS_AHEAD);
    await cleanUp();

    const made = await createPerson(PERSON);
    personId = made.id;
    await putLink(SECOND_CALENDAR.id, personId);
    const signed = await signIn(EMAIL, made.password);
    ok(signed.result, `${PERSON} signs in`);
    stores.push(signed.store);
    person = signed.store;

    const types = new AvailabilityTypesService(API, admin, CALENDAR.id);
    const typeId = ok(await outcome(types.createResult$, () => types.create(TYPE)), `create type ${TYPE}`).type.typeId;
    const rules = new AvailabilityRulesService(API, admin, CALENDAR.id);
    ok(await outcome(rules.createWindowResult$, () => rules.createWindow({ date: day, start: '05:00', end: '07:00', typeId })), `open 05:00 to 07:00 on ${day}`);
  }, 180_000);

  afterAll(async () => {
    await cleanUp();
    for (const store of stores) store.clear(); // stops the expiry timers
  }, 180_000);

  it("1. the person's own read names both calendars, by name, each with the role user, and no invitation", async () => {
    const me = new MeService(API, person);
    expect(await outcome(me.meResult$, () => me.getMe())).toMatchObject({
      status: 'success',
      me: {
        id: personId,
        email: EMAIL,
        superuser: false,
        calendars: [
          { calendarId: CALENDAR.id, name: CALENDAR.name, role: 'user' },
          { calendarId: SECOND_CALENDAR.id, name: SECOND_CALENDAR.name, role: 'user' },
        ],
        invitations: [],
      },
    });
  });

  it('2. each calendar answers its own view through its own service: the hours opened in the first are not in the second', async () => {
    const first = await dayOf(person, CALENDAR.id);
    const second = await dayOf(person, SECOND_CALENDAR.id);
    const fiveToSeven = [toInstant(day, '05:00', zone), toInstant(day, '06:00', zone)];
    expect(first.days).toHaveLength(1);
    expect(second.days).toHaveLength(1);
    expect(first.days[0]?.slots.map((slot) => slot.start)).toEqual(expect.arrayContaining(fiveToSeven));
    expect(second.days[0]?.slots.map((slot) => slot.start)).not.toContain(fiveToSeven[0]);
    expect(second.days[0]?.windows.map((window) => window.typeName)).not.toContain(TYPE);
    expect(first.busyElsewhere).toEqual([]);
    expect(second.busyElsewhere).toEqual([]);
  });

  it('3. an hour booked in the first calendar is an appointment there, and in the second a bare time busy elsewhere', async () => {
    const start = toInstant(day, '05:00', zone);
    const end = toInstant(day, '06:00', zone);
    const appointments = new AppointmentsService(API, admin, CALENDAR.id);
    appointmentId = ok(await outcome(appointments.bookResult$, () => appointments.book({ start, userId: personId })), `book for ${PERSON}`).appointment.appointmentId;

    const first = await dayOf(person, CALENDAR.id);
    expect(first.appointments.map((appointment) => appointment.appointmentId)).toEqual([appointmentId]);
    expect(first.busyElsewhere).toEqual([]);

    const second = await dayOf(person, SECOND_CALENDAR.id);
    expect(second.busyElsewhere).toEqual([{ start, end }]);
    expect(second.appointments).toEqual([]);
  });

  it("4. the second calendar's Administrator learns nothing of it: no appointment, nothing busy elsewhere, in the view and in the list", async () => {
    const view = await dayOf(bruno, SECOND_CALENDAR.id);
    expect(view.busyElsewhere).toEqual([]);
    expect(view.appointments.map((appointment) => appointment.appointmentId)).not.toContain(appointmentId);
    expect((await booked(bruno, SECOND_CALENDAR.id)).map((appointment) => appointment.appointmentId)).not.toContain(appointmentId);
    expect((await booked(person, SECOND_CALENDAR.id)).map((appointment) => appointment.appointmentId)).not.toContain(appointmentId);
    // The first calendar's own Administrator and the person see it in the first calendar's list.
    expect((await booked(admin, CALENDAR.id)).map((appointment) => appointment.appointmentId)).toContain(appointmentId);
    expect((await booked(person, CALENDAR.id)).map((appointment) => appointment.appointmentId)).toEqual([appointmentId]);
  });

  it("5. each Administrator's list holds the person and that calendar's own Users, nobody of the other calendar alone", async () => {
    const ofFirst = await addresses(admin, CALENDAR.id);
    expect(ofFirst).toEqual(expect.arrayContaining([EMAIL, ADDRESSES.alice, ONLY_FIRST]));
    expect(ofFirst).not.toContain(ONLY_SECOND);
    const ofSecond = await addresses(bruno, SECOND_CALENDAR.id);
    expect(ofSecond).toEqual(expect.arrayContaining([EMAIL, ADDRESSES.alice, ONLY_SECOND]));
    expect(ofSecond).not.toContain(ONLY_FIRST);
  });

  it('6. an Administrator is answered calendar_not_found by the other calendar, and keeps the session', async () => {
    const service = new UsersService(API, admin, SECOND_CALENDAR.id);
    expect(await outcome(service.listUsersResult$, () => service.listUsers())).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
    const view = new CalendarService(API, bruno, CALENDAR.id);
    expect(await outcome(view.calendarResult$, () => view.load(day, day))).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
    expect(await current(admin)).not.toBeNull();
    expect(await current(bruno)).not.toBeNull();
  });
});
