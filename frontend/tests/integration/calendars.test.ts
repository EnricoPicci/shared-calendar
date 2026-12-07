import type { CalendarSummary } from '@shared-calendar/shared';
import { CalendarSettingsService } from '../../src/services/calendar-settings.service';
import { CalendarsService } from '../../src/services/calendars.service';
import { MeService } from '../../src/services/me.service';
import type { SessionStore } from '../../src/services/session.store';
import { UsersService } from '../../src/services/users.service';
import { ADDRESSES, addressOf, API, CALENDAR, idOf, outcome, removePerson, SECOND_CALENDAR, setPermanentPassword, signedIn, signIn } from './local';

// The life of a calendar as the screen "All calendars" drives it
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 7 and 13), through CalendarsService and the page's
// other services: the super-user lists the calendars, creates one for an address with no account,
// has the invitation sent again, renames it; the invited person accepts and renames it too; the
// super-user enters it, then deletes it with its name, and it is gone, with its Administrator's
// account. Runs only with RUN_INTEGRATION=1, never at the same time as the back end's journeys,
// and needs `npm run local:lambda -w backend` beside the API: the deletion's closing mail is the
// mailer's, which then starts the function that erases the calendar.
//
// The one calendar it makes has a name that starts with PREFIX, and its Administrator is the
// throw-away person `fe-keeper`. Before the tests and after them, also after a failed run, every
// calendar of such a name is deleted through the service and waited for, the person removed and
// the mails to their address forgotten: the two seeded calendars alone remain. The invitations
// counted are the new calendar's own, never a seeded calendar's.
//
// Secrets: tokens and passwords stay in the stores and in variables; no assertion prints one.

const PREFIX = 'Page journey';
const NAME = `${PREFIX} Uno`;
const NAME_BY_SUPERUSER = `${PREFIX} Due`;
const NAME_BY_KEEPER = `${PREFIX} Tre`;
const KEEPER = 'fe-keeper';
const EMAIL = addressOf(KEEPER);
const FAKE_MAIL = 'http://127.0.0.1:8025';
// How long the deletion may take: the mailer writes the closing mail, then the eraser runs, each
// in a container that sam local may have to start.
const ERASED_WITHIN = 150_000;

let superuser: SessionStore;
let admin: SessionStore;
let alice: SessionStore;
let keeper: SessionStore; // the throw-away Administrator, once signed in
let password: string;
let calendarId: string;
let keeperId: string;
const stores: SessionStore[] = [];

function list(store: SessionStore = superuser) {
  const service = new CalendarsService(API, store);
  return outcome(service.listCalendarsResult$, () => service.listCalendars());
}
// Every calendar, as the super-user reads them; fails the test when the list cannot be read.
async function calendars(): Promise<CalendarSummary[]> {
  const read = await list();
  if (read.status !== 'success') throw new Error(`could not list the calendars: ${read.reason}`);
  return read.calendars;
}
function create(name: string, email: string, store: SessionStore = superuser) {
  const service = new CalendarsService(API, store);
  return outcome(service.createCalendarResult$, () => service.createCalendar(name, email));
}
function rename(store: SessionStore, id: string, name: string) {
  const service = new CalendarsService(API, store);
  return outcome(service.renameCalendarResult$, () => service.renameCalendar(id, name));
}
function remove(store: SessionStore, id: string, name: string) {
  const service = new CalendarsService(API, store);
  return outcome(service.deleteCalendarResult$, () => service.deleteCalendar(id, name));
}
function resend(store: SessionStore, id: string) {
  const service = new CalendarsService(API, store);
  return outcome(service.resendAdministratorResult$, () => service.resendAdministratorInvitation(id));
}
// The settings of a calendar, the read every screen of a calendar starts with.
function settings(store: SessionStore, id: string) {
  const service = new CalendarSettingsService(API, store, id);
  return outcome(service.settingsResult$, () => service.load());
}
function me(store: SessionStore) {
  const service = new MeService(API, store);
  return outcome(service.meResult$, () => service.getMe());
}
const ofThisFile = (calendar: CalendarSummary) => calendar.name.startsWith(PREFIX);
// Waits until the super-user's list holds no calendar of this file.
async function gone(): Promise<void> {
  await vi.waitFor(async () => expect((await calendars()).filter(ofThisFile)).toEqual([]), { timeout: ERASED_WITHIN, interval: 2_000 });
}
// Deletes every calendar of this file, one being deleted too, whose deletion is started again,
// waits for them to be gone, then removes the throw-away person and their mails.
async function clean(): Promise<void> {
  for (const calendar of (await calendars()).filter(ofThisFile)) {
    const deleted = await remove(superuser, calendar.calendarId, calendar.name);
    if (deleted.status !== 'success') throw new Error(`could not delete ${calendar.name}: ${deleted.reason}`);
  }
  await gone();
  await removePerson(KEEPER);
  const forgotten = await fetch(`${FAKE_MAIL}/mails?to=${encodeURIComponent(EMAIL)}`, { method: 'DELETE' });
  if (!forgotten.ok) throw new Error(`the fake mail answered ${forgotten.status}`);
}

// A seeded calendar as the list gives it: its Administrator accepted long ago; the number of its
// Users is whatever the other journeys left.
const seeded = (calendar: { id: string; name: string }, email: string) => ({
  calendarId: calendar.id,
  name: calendar.name,
  state: 'active',
  createdAt: expect.any(String),
  administrator: { email, status: 'accepted' },
  userCount: expect.any(Number),
  assistant: { ownKey: false, globalKeyAllowed: true },
});
const ADA = seeded(CALENDAR, ADDRESSES.admin);
const BRUNO = seeded(SECOND_CALENDAR, ADDRESSES.bruno);

// Explained in simple words in docs/journeys/frontend/calendars.md.
describe('a calendar created and deleted from the page', () => {
  beforeAll(async () => {
    superuser = await signedIn('superuser');
    admin = await signedIn('admin');
    alice = await signedIn('alice');
    stores.push(superuser, admin, alice);
    await clean();
  }, ERASED_WITHIN + 60_000);

  afterAll(async () => {
    await clean();
    for (const store of stores) store.clear(); // stops the expiry timers
  }, ERASED_WITHIN + 60_000);

  it('1. the super-user lists every calendar: the two seeded ones, by name, each with its Administrator and its number of Users', async () => {
    expect(await list()).toEqual({ status: 'success', calendars: [ADA, BRUNO] });
  });

  it('2. an Administrator and a User are refused the list, and an Administrator a new calendar: forbidden', async () => {
    expect(await list(admin)).toMatchObject({ status: 'failure', reason: 'forbidden' });
    expect(await list(alice)).toMatchObject({ status: 'failure', reason: 'forbidden' });
    expect(await create(NAME, EMAIL, admin)).toMatchObject({ status: 'failure', reason: 'forbidden' });
    expect(await calendars()).toHaveLength(2);
  });

  it("3. a name another calendar has, in another case, and the super-user's own address are refused, and nothing is kept: no calendar, no account", async () => {
    expect(await create(CALENDAR.name.toUpperCase(), EMAIL)).toMatchObject({ status: 'failure', reason: 'calendar_name_taken' });
    expect(await create(NAME, ADDRESSES.superuser)).toMatchObject({ status: 'failure', reason: 'administrator_not_allowed' });
    expect(await calendars()).toHaveLength(2);
    expect(await idOf(EMAIL)).toBeUndefined();
  });

  it('4. the super-user creates a calendar for an address with no account: it is listed, its Administrator pending, with no User', async () => {
    const created = await create(`  ${NAME} `, EMAIL.toUpperCase());
    const calendar = { calendarId: expect.stringMatching(/^[0-9A-HJKMNP-TV-Z]{26}$/), name: NAME, state: 'active', createdAt: expect.any(String), administrator: { email: EMAIL, status: 'pending' }, userCount: 0, assistant: { ownKey: false, globalKeyAllowed: false } };
    expect(created).toEqual({ status: 'success', calendar });
    if (created.status !== 'success') return;
    calendarId = created.calendar.calendarId;
    keeperId = (await idOf(EMAIL)) ?? '';
    expect(keeperId).not.toBe('');
    expect(await list()).toEqual({ status: 'success', calendars: [created.calendar, ADA, BRUNO] });
  });

  it('5. the invitation sent again: locally the general failure while the person never signed in, a success once they have a password of their own; an Administrator is refused', async () => {
    // For an account that waits for its first sign-in the route asks Cognito to send its
    // invitation again, which cognito-local cannot do (docs/COMMANDS.md section 3.1): the cloud
    // answers 202 here.
    expect(await resend(superuser, calendarId)).toMatchObject({ status: 'failure', reason: 'internal_error' });
    // As the person's first sign-in would end: a permanent password. From then on the mailer
    // sends "An invitation is waiting for you".
    password = await setPermanentPassword(EMAIL);
    expect(await resend(superuser, calendarId)).toEqual({ status: 'success', user: { userId: keeperId, email: EMAIL, status: 'pending' } });
    // The calendar is nothing of another calendar's Administrator.
    expect(await resend(admin, calendarId)).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
  });

  it('6. the super-user renames it; a name another calendar has is refused; the invited person, who has not accepted, cannot rename it', async () => {
    expect(await rename(superuser, calendarId, ` ${NAME_BY_SUPERUSER} `)).toEqual({ status: 'success', calendarId, name: NAME_BY_SUPERUSER });
    expect(await rename(superuser, calendarId, SECOND_CALENDAR.name.toLowerCase())).toMatchObject({ status: 'failure', reason: 'calendar_name_taken' });
    const signed = await signIn(EMAIL, password);
    if (signed.result.status !== 'success') throw new Error(`${KEEPER} could not sign in`);
    stores.push(signed.store);
    keeper = signed.store;
    expect(await rename(keeper, calendarId, NAME_BY_KEEPER)).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
    expect((await calendars()).map((calendar) => calendar.name)).toEqual([NAME_BY_SUPERUSER, CALENDAR.name, SECOND_CALENDAR.name]);
  });

  it("7. the person saves their details and accepts: the calendar is theirs as its Administrator; they rename it, and their own read and the super-user's list show the new name", async () => {
    const mine = new MeService(API, keeper);
    expect(await me(keeper)).toMatchObject({ status: 'success', me: { id: keeperId, superuser: false, calendars: [], invitations: [{ calendarId, name: NAME_BY_SUPERUSER, role: 'admin' }] } });
    expect(await outcome(mine.saveDetailsResult$, () => mine.saveDetails({ givenName: 'Throw', familyName: 'Away Keeper', address: 'Via di Prova 1\n00100 Roma' }))).toMatchObject({ status: 'success' });
    const accepted = await outcome(mine.answerInvitationResult$, () => mine.answerInvitation(calendarId, 'accept'));
    expect(accepted).toMatchObject({ status: 'success', me: { calendars: [{ calendarId, name: NAME_BY_SUPERUSER, role: 'admin' }], invitations: [] } });
    expect(await rename(keeper, calendarId, NAME_BY_KEEPER)).toEqual({ status: 'success', calendarId, name: NAME_BY_KEEPER });
    expect(await me(keeper)).toMatchObject({ status: 'success', me: { calendars: [{ calendarId, name: NAME_BY_KEEPER, role: 'admin' }] } });
    const listed = (await calendars()).find((calendar) => calendar.calendarId === calendarId);
    expect(listed).toMatchObject({ name: NAME_BY_KEEPER, state: 'active', administrator: { email: EMAIL, status: 'accepted' }, userCount: 0 });
    // An accepted invitation is not sent again.
    expect(await resend(superuser, calendarId)).toMatchObject({ status: 'failure', reason: 'not_pending' });
  });

  it("8. the super-user enters the calendar: its settings and its list of Users answer them as they answer its Administrator; another calendar's Administrator gets calendar_not_found", async () => {
    expect(await settings(superuser, calendarId)).toMatchObject({ status: 'success' });
    expect(await settings(keeper, calendarId)).toMatchObject({ status: 'success' });
    const users = new UsersService(API, superuser, calendarId);
    expect(await outcome(users.listUsersResult$, () => users.listUsers())).toEqual({ status: 'success', users: [] });
    expect(await settings(admin, calendarId)).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
  });

  it('9. the deletion: refused to its Administrator, refused with a wrong name, started with the right one; from then on its routes answer calendar_not_found, to the super-user too', async () => {
    expect(await remove(keeper, calendarId, NAME_BY_KEEPER)).toMatchObject({ status: 'failure', reason: 'forbidden' });
    expect(await remove(superuser, calendarId, NAME_BY_SUPERUSER)).toMatchObject({ status: 'failure', reason: 'name_mismatch' });
    expect(await settings(superuser, calendarId)).toMatchObject({ status: 'success' });
    expect(await remove(superuser, calendarId, NAME_BY_KEEPER)).toEqual({ status: 'success', calendarId, state: 'deleting' });
    expect(await settings(superuser, calendarId)).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
    expect(await settings(keeper, calendarId)).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
    expect(await rename(superuser, calendarId, NAME)).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
    // While it is erased the list still holds it, as being deleted; once erased, no longer.
    const listed = (await calendars()).find((calendar) => calendar.calendarId === calendarId);
    if (listed !== undefined) expect(listed).toMatchObject({ name: NAME_BY_KEEPER, state: 'deleting' });
  });

  it(
    '10. the calendar is erased: the list holds the two seeded calendars alone, a second deletion finds nothing, and its Administrator, whose only calendar it was, cannot sign in any more',
    async () => {
      await gone();
      expect(await list()).toEqual({ status: 'success', calendars: [ADA, BRUNO] });
      expect(await remove(superuser, calendarId, NAME_BY_KEEPER)).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
      expect(await settings(superuser, calendarId)).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
      // The account went with the person's last link, before the calendar's own item.
      expect(await idOf(EMAIL)).toBeUndefined();
      const { result } = await signIn(EMAIL, password);
      expect(result).toMatchObject({ status: 'failure', reason: 'invalid_credentials' });
    },
    ERASED_WITHIN + 60_000,
  );
});
