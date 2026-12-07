import type { CalendarUser, PersonResponse } from '@shared-calendar/shared';
import { MeService, type PersonDetails } from '../../src/services/me.service';
import { SessionStore } from '../../src/services/session.store';
import { UsersService } from '../../src/services/users.service';
import { addressOf, API, CALENDAR, outcome, removePerson, setPermanentPassword, signedIn, signIn } from './local';

// The three details of a person (docs/ARCHITECTURE.md section 4, "The four facts of a person"):
// MeService and UsersService against the back end's local stack (docs/FRONTEND_SERVICES.md
// sections 13 and 23). Runs only with RUN_INTEGRATION=1.
//
// It plays a throw-away person of its own, `fe-profile`, invited by the Administrator of the first
// seeded calendar, so that the account holds no detail, as an invited person's does; removed
// before and after. The invitation is one of the 20 the calendar sends in a day
// (docs/ARCHITECTURE.md section 4, "Inviting a User"). The Administrator's own details are saved
// once with the values the seed gives them (backend/scripts/local-seed.sh), so the local stack is
// left as it was found.
//
// Secrets: the password stays in a variable; no assertion prints it.

const THROWAWAY = 'fe-profile';
const EMAIL = addressOf(THROWAWAY);
// The Administrator's details as the seed sets them.
const ADMIN_DETAILS = { givenName: 'Ada', familyName: 'Lovelace', address: 'Via dei Calcoli 1\n00100 Roma' };
const DETAILS = { givenName: 'Throw', familyName: 'Away fe-profile', address: 'Via di Prova 1\n00100 Roma' };
const CHANGED = { givenName: 'Changed', familyName: 'Person', address: 'Corso Nuovo 9\n10100 Torino' };

let admin: SessionStore;
let user: SessionStore;
let userId: string;
const stores: SessionStore[] = [];

function me(store: SessionStore) {
  const service = new MeService(API, store);
  return outcome(service.meResult$, () => service.getMe());
}
function save(store: SessionStore, details: PersonDetails) {
  const service = new MeService(API, store);
  return outcome(service.saveDetailsResult$, () => service.saveDetails(details));
}
function accept(store: SessionStore) {
  const service = new MeService(API, store);
  return outcome(service.answerInvitationResult$, () => service.answerInvitation(CALENDAR.id, 'accept'));
}
// The throw-away person's row in the Administrator's list of the calendar's Users.
async function listed(): Promise<CalendarUser | undefined> {
  const users = new UsersService(API, admin, CALENDAR.id);
  const list = await outcome(users.listUsersResult$, () => users.listUsers());
  if (list.status !== 'success') throw new Error(`could not list: ${list.reason}`);
  return list.users.find((one) => one.userId === userId);
}

// Explained in simple words in docs/journeys/frontend/profiles.md.
describe('profiles', () => {
  beforeAll(async () => {
    await removePerson(THROWAWAY);
    admin = await signedIn('admin');
    stores.push(admin);
    const users = new UsersService(API, admin, CALENDAR.id);
    const invited = await outcome(users.inviteUserResult$, () => users.inviteUser(EMAIL));
    if (invited.status !== 'success') throw new Error(`could not invite ${THROWAWAY}: ${invited.reason}`);
    userId = invited.user.userId;
    const signed = await signIn(EMAIL, await setPermanentPassword(userId));
    if (signed.result.status !== 'success') throw new Error(`${THROWAWAY} could not sign in`);
    stores.push(signed.store);
    user = signed.store;
  });
  afterAll(async () => {
    await removePerson(THROWAWAY);
    for (const store of stores) store.clear(); // stops the expiry timers
  });

  it(`${THROWAWAY}, just invited, reads themself: the address, no detail yet, the invitation waiting`, async () => {
    expect(await me(user)).toEqual({
      status: 'success',
      me: {
        id: userId,
        email: EMAIL,
        givenName: null,
        familyName: null,
        address: null,
        superuser: false,
        calendars: [],
        invitations: [{ calendarId: CALENDAR.id, name: CALENDAR.name, role: 'user', invitedAt: expect.any(String) }],
        // No calendar would pay a message of theirs to the assistant: they have none yet.
        assistantPayer: null,
      },
    });
  });

  it('the invitation is not accepted while a detail is missing: details_required, and it still waits', async () => {
    expect(await accept(user)).toMatchObject({ status: 'failure', reason: 'details_required' });
    expect(await me(user)).toMatchObject({ status: 'success', me: { calendars: [], invitations: [{ calendarId: CALENDAR.id }] } });
    expect(await listed()).toMatchObject({ status: 'pending' });
  });

  it('a detail that is not one is refused before any request', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    try {
      expect(await save(user, { ...DETAILS, familyName: '   ' })).toMatchObject({ status: 'failure', reason: 'invalid_request' });
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('the three details saved: the answer says them trimmed, person$ gives the same person, and the own read agrees', async () => {
    const service = new MeService(API, user);
    const people: PersonResponse[] = [];
    const subscription = service.person$.subscribe((person) => people.push(person));
    const saved = await outcome(service.saveDetailsResult$, () => service.saveDetails({ givenName: `  ${DETAILS.givenName} `, familyName: DETAILS.familyName, address: 'Via di Prova 1\r\n00100 Roma\n' }));
    subscription.unsubscribe();
    expect(saved).toMatchObject({ status: 'success', me: { id: userId, email: EMAIL, ...DETAILS } });
    if (saved.status !== 'success') return;
    expect(people).toEqual([saved.me]);
    expect(await me(user)).toEqual({ status: 'success', me: saved.me });
  });

  it("with the details the invitation is accepted, and the Administrator's list shows the name and the postal address", async () => {
    expect(await listed()).toEqual({ userId, email: EMAIL, status: 'pending', invitedAt: expect.any(String) });
    expect(await accept(user)).toMatchObject({ status: 'success', me: { calendars: [{ calendarId: CALENDAR.id, name: CALENDAR.name, role: 'user' }], invitations: [] } });
    expect(await listed()).toEqual({ userId, email: EMAIL, status: 'accepted', invitedAt: expect.any(String), acceptedAt: expect.any(String), ...DETAILS });
  });

  it(`${THROWAWAY} changes their details: the Administrator's list follows`, async () => {
    expect(await save(user, CHANGED)).toMatchObject({ status: 'success', me: CHANGED });
    expect(await listed()).toMatchObject({ status: 'accepted', email: EMAIL, ...CHANGED });
  });

  it('the Administrator reads themself: the details of the seed, and the calendar with the role admin', async () => {
    expect(await me(admin)).toMatchObject({ status: 'success', me: { email: 'admin@example.com', ...ADMIN_DETAILS, superuser: false, calendars: [{ calendarId: CALENDAR.id, name: CALENDAR.name, role: 'admin' }] } });
  });

  it('the Administrator saves their own details, with the same values', async () => {
    expect(await save(admin, ADMIN_DETAILS)).toMatchObject({ status: 'success', me: { email: 'admin@example.com', ...ADMIN_DETAILS } });
  });
});
