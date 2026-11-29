import type { CalendarUser } from '@shared-calendar/shared';
import { CalendarService } from '../../src/services/calendar.service';
import { MeService } from '../../src/services/me.service';
import type { InvitationAnswer } from '../../src/services/me.types';
import { SessionStore } from '../../src/services/session.store';
import { UsersService } from '../../src/services/users.service';
import { addressOf, API, CALENDAR, createPerson, current, outcome, removePerson, SECOND_CALENDAR, signedIn, signIn } from './local';

// What a person does with their invitations and their calendars on the screen "Calendars"
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 5.2, 6.3 and 4.4), through MeService
// (docs/FRONTEND_SERVICES.md section 23): an invitation declined, one accepted, a calendar left
// while another is kept, and the last calendar left, which ends the account. Runs only with
// RUN_INTEGRATION=1, never at the same time as the back end's journeys.
//
// It plays a throw-away person of its own, `fe-answer`, an account with its three details and in
// no calendar, made straight in the emulators and removed before and after. Each seeded calendar's
// Administrator invites them through UsersService: the first calendar sends one of its 20
// invitations of the day, the second two (docs/ARCHITECTURE.md section 4, "Inviting a User").
// Nothing of a seeded person is touched.
//
// Secrets: tokens and passwords stay in the stores and in variables; no assertion prints one.

const PERSON = 'fe-answer';
const EMAIL = addressOf(PERSON);
const FIRST = { calendarId: CALENDAR.id, name: CALENDAR.name, role: 'user' };
const SECOND = { calendarId: SECOND_CALENDAR.id, name: SECOND_CALENDAR.name, role: 'user' };

let admin: SessionStore; // the first calendar's Administrator
let bruno: SessionStore; // the second calendar's Administrator
let person: SessionStore;
let personId: string;
let password: string;
const stores: SessionStore[] = [];

function invite(store: SessionStore, calendarId: string) {
  const service = new UsersService(API, store, calendarId);
  return outcome(service.inviteUserResult$, () => service.inviteUser(EMAIL));
}
// The person's row in an Administrator's list of their calendar's Users.
async function listed(store: SessionStore, calendarId: string): Promise<CalendarUser | undefined> {
  const service = new UsersService(API, store, calendarId);
  const list = await outcome(service.listUsersResult$, () => service.listUsers());
  if (list.status !== 'success') throw new Error(`could not list: ${list.reason}`);
  return list.users.find((user) => user.userId === personId);
}
function me() {
  const service = new MeService(API, person);
  return outcome(service.meResult$, () => service.getMe());
}
function answer(calendarId: string, answerGiven: InvitationAnswer) {
  const service = new MeService(API, person);
  return outcome(service.answerInvitationResult$, () => service.answerInvitation(calendarId, answerGiven));
}
function leave(calendarId: string) {
  const service = new MeService(API, person);
  return outcome(service.leaveCalendarResult$, () => service.leaveCalendar(calendarId));
}
// The person's read of a week of a calendar, through that calendar's own service.
function week(calendarId: string) {
  const service = new CalendarService(API, person, calendarId);
  return outcome(service.calendarResult$, () => service.load('2031-01-06', '2031-01-12'));
}

// Explained in simple words in docs/journeys/frontend/invitations-answered.md.
describe('an invitation accepted in the page, one declined, and a calendar left', () => {
  beforeAll(async () => {
    await removePerson(PERSON);
    admin = await signedIn('admin');
    bruno = await signedIn('bruno');
    stores.push(admin, bruno);
    const made = await createPerson(PERSON, null);
    personId = made.id;
    password = made.password;
    const signed = await signIn(EMAIL, password);
    if (signed.result.status !== 'success') throw new Error(`${PERSON} could not sign in`);
    stores.push(signed.store);
    person = signed.store;
  });

  afterAll(async () => {
    await removePerson(PERSON);
    for (const store of stores) store.clear(); // stops the expiry timers
  });

  it('1. invited by both calendars, the person reads two invitations, by name, and no calendar; the answer to each Administrator is the same', async () => {
    const pending = { status: 'success', user: { userId: personId, email: EMAIL, status: 'pending' } };
    expect(await invite(admin, CALENDAR.id)).toEqual(pending);
    expect(await invite(bruno, SECOND_CALENDAR.id)).toEqual(pending);
    const at = { invitedAt: expect.any(String) };
    expect(await me()).toMatchObject({ status: 'success', me: { id: personId, calendars: [], invitations: [{ ...FIRST, ...at }, { ...SECOND, ...at }] } });
  });

  it("2. the second calendar's invitation declined: it is gone from the person's read, the calendar does not answer them, and its Administrator sees it declined", async () => {
    const declined = await answer(SECOND_CALENDAR.id, 'decline');
    expect(declined).toMatchObject({ status: 'success', calendarId: SECOND_CALENDAR.id, answer: 'decline', me: { calendars: [], invitations: [FIRST] } });
    expect(await week(SECOND_CALENDAR.id)).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
    expect(await listed(bruno, SECOND_CALENDAR.id)).toEqual({ userId: personId, email: EMAIL, status: 'declined', invitedAt: expect.any(String) });
  });

  it('3. an invitation answered cannot be answered again: invitation_not_found, the session kept', async () => {
    expect(await answer(SECOND_CALENDAR.id, 'accept')).toMatchObject({ status: 'failure', reason: 'invitation_not_found' });
    expect(await current(person)).not.toBeNull();
  });

  it("4. the first calendar's invitation accepted: the calendar is the person's, its routes answer, and its Administrator sees them accepted, with their name", async () => {
    const accepted = await answer(CALENDAR.id, 'accept');
    expect(accepted).toMatchObject({ status: 'success', calendarId: CALENDAR.id, answer: 'accept', me: { calendars: [FIRST], invitations: [] } });
    expect(await week(CALENDAR.id)).toMatchObject({ status: 'success' });
    expect(await listed(admin, CALENDAR.id)).toMatchObject({ status: 'accepted', email: EMAIL, givenName: 'Throw', familyName: `Away ${PERSON}` });
  });

  it('5. a person who declined is invited again and accepts: two calendars', async () => {
    expect(await invite(bruno, SECOND_CALENDAR.id)).toMatchObject({ status: 'success', user: { userId: personId, status: 'pending' } });
    expect(await answer(SECOND_CALENDAR.id, 'accept')).toMatchObject({ status: 'success', me: { calendars: [FIRST, SECOND], invitations: [] } });
    expect(await week(SECOND_CALENDAR.id)).toMatchObject({ status: 'success' });
  });

  it('6. the person leaves the first calendar: the answer is the person with the second alone; the account stays, the first calendar no longer answers and no longer lists them', async () => {
    expect(await leave(CALENDAR.id)).toMatchObject({ status: 'success', calendarId: CALENDAR.id, me: { id: personId, calendars: [SECOND], invitations: [] } });
    expect(await week(CALENDAR.id)).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
    expect(await week(SECOND_CALENDAR.id)).toMatchObject({ status: 'success' });
    expect(await listed(admin, CALENDAR.id)).toBeUndefined();
    const again = await signIn(EMAIL, password);
    stores.push(again.store);
    expect(again.result).toMatchObject({ status: 'success', email: EMAIL });
  });

  it('7. a calendar that is not theirs cannot be left: calendar_not_found; an identifier that is not one is refused before any request', async () => {
    expect(await leave(CALENDAR.id)).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
    const spy = vi.spyOn(globalThis, 'fetch');
    try {
      expect(await leave('not-a-calendar')).toMatchObject({ status: 'failure', reason: 'invalid_request' });
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('8. the person leaves their last calendar: success with no person, the account is ended, and the sign-in is refused', async () => {
    expect(await leave(SECOND_CALENDAR.id)).toEqual({ status: 'success', calendarId: SECOND_CALENDAR.id, me: null });
    expect(await listed(bruno, SECOND_CALENDAR.id)).toBeUndefined();
    const { result } = await signIn(EMAIL, password);
    expect(result).toMatchObject({ status: 'failure', reason: 'invalid_credentials' });
    // The token the person still holds reads nobody.
    expect(await me()).toMatchObject({ status: 'failure', reason: 'user_not_found' });
  });
});
