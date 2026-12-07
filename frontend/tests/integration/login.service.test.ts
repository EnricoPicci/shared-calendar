import type { CalendarUser, HelloResponse, PersonResponse } from '@shared-calendar/shared';
import { firstValueFrom } from 'rxjs';
import { filter } from 'rxjs/operators';
import { CalendarService } from '../../src/services/calendar.service';
import { decodeClaims } from '../../src/services/jwt';
import { LoginService } from '../../src/services/login.service';
import type { LoginResult, Session } from '../../src/services/login.types';
import { MeService } from '../../src/services/me.service';
import { SessionStore } from '../../src/services/session.store';
import { UsersService } from '../../src/services/users.service';
import { CALENDAR, ADDRESSES, addressOf, API, cognito, createPerson, current, outcome, PASSWORDS, removePerson, setTemporaryPassword, signedIn, signIn } from './local';

// docs/FRONTEND_SERVICES.md sections 7 and 9.9, against the back end's local stack:
// `DYNAMODB_PORT=8002 npm run local:up -w backend` (cognito-local on 9229, writes env.local.json)
// and `npm run local:api -w backend` (the API on 3000). Runs only with RUN_INTEGRATION=1.
// The session, with its tokens, is read from the SessionStore; the outcome carries none.

let aliceSession: Session | null = null;

// cognito-local issues 24-hour access tokens and ignores the pool's 15-minute validity
// (docs/ARCHITECTURE.md section 8, note on Cognito emulation). The 15 minutes are a cloud property;
// here the check is that expiresAt is the token's own `exp`, in the future.
it('alice signs in by her address: success, no role and no token in the outcome; the store holds her session', async () => {
  const { result, store } = await signIn(ADDRESSES.alice, PASSWORDS.alice);
  if (result.status !== 'success') throw new Error(`expected success, got ${JSON.stringify(result)}`);
  expect(Object.keys(result).sort()).toEqual(['email', 'expiresAt', 'status']);
  expect(result.email).toBe(ADDRESSES.alice);

  const session = await current(store);
  if (!session) throw new Error('the store is empty after a successful login');
  expect(Object.keys(session).sort()).toEqual(['accessToken', 'email', 'expiresAt', 'idToken', 'refreshToken']);
  expect(session).toMatchObject({ email: ADDRESSES.alice, expiresAt: result.expiresAt });
  const exp = decodeClaims(session.accessToken).exp as number;
  expect(session.expiresAt.getTime()).toBe(exp * 1000);
  const minutesAhead = (session.expiresAt.getTime() - Date.now()) / 60_000;
  expect(minutesAhead).toBeGreaterThan(0);
  expect(minutesAhead).toBeLessThanOrEqual(24 * 60);
  expect(session.idToken).not.toBe('');
  expect(session.refreshToken).not.toBe('');
  aliceSession = session;
  store.clear(); // stops the expiry timer
});

it('the address is taken trimmed and in lower case: the Administrator signs in, and the outcome says no role', async () => {
  const { result, store } = await signIn('  Admin@Example.com ', PASSWORDS.admin);
  expect(result).toEqual({ status: 'success', email: ADDRESSES.admin, expiresAt: expect.any(Date) });
  store.clear();
});

// cognito-local answers InvalidPasswordException here (real Cognito: NotAuthorizedException);
// the service maps both to invalid_credentials.
it('alice with a wrong password: failure invalid_credentials, the store stays empty', async () => {
  const { result, store } = await signIn(ADDRESSES.alice, 'Wrong-Pass-1!');
  expect(result).toMatchObject({ status: 'failure', reason: 'invalid_credentials' });
  expect(await current(store)).toBeNull();
});

it('an unknown address: the same failure as a wrong password', async () => {
  const { result } = await signIn('nobody-here@example.com', 'Whatever-Pass-1!');
  expect(result).toMatchObject({ status: 'failure', reason: 'invalid_credentials' });
});

it("the store's access token is accepted by POST /hello: the session and the authorizer agree", async () => {
  if (!aliceSession) throw new Error('alice did not sign in');
  const res = await fetch(`${API.apiUrl}/hello`, { method: 'POST', headers: { Authorization: `Bearer ${aliceSession.accessToken}` } });
  expect(res.status).toBe(201);
  const body = (await res.json()) as HelloResponse;
  expect(body.message).toBe('Hello World, I am Alice');
  expect(body.role).toBe('person');
});

// The first sign-in of an account whose password is temporary (docs/FRONTEND_SERVICES.md section
// 4.9, docs/EMAIL_ARCHITECTURE.md section 5.1): the challenge NEW_PASSWORD_REQUIRED, a new password
// of the person's own, then signed in. It plays a throw-away person of its own, `fe-first`, an
// account in no calendar made straight in cognito-local and given a temporary password by a helper,
// removed before and after, so that a run that failed half-way is repeated without a step by hand.
// cognito-local checks neither the challenge's session nor the pool's rule for the new password
// (docs/EMAIL_ARCHITECTURE.md section 14.1): an expired session is only in the unit tests.
//
// Secrets: the passwords stay in constants and the session inside the service; no assertion
// prints one.
const FIRST = addressOf('fe-first');
const TEMPORARY = 'Fe-First-Temp-1!';
const CHOSEN = 'Fe-First-Chosen-2?';

// Explained in simple words in docs/journeys/frontend/first-sign-in.md.
describe('first sign-in with a temporary password', () => {
  const store = new SessionStore(); // the person's, filled when the new password is taken
  const service = new LoginService({ ...cognito(), ...API }, store); // one service: it holds the open challenge
  const stores: SessionStore[] = [store];

  // The next outcome of the shared service after `trigger`, when it is not a step on the way.
  function next(trigger: () => void): Promise<LoginResult> {
    return outcome(service.loginResult$, trigger);
  }

  beforeAll(async () => {
    await removePerson('fe-first');
    await createPerson('fe-first', null);
    await setTemporaryPassword(FIRST, TEMPORARY);
  });

  afterAll(async () => {
    await removePerson('fe-first');
    for (const each of stores) each.clear(); // stops the expiry timers
  });

  it('1. the temporary password gives the state "a new password is needed", the address only, and no token', async () => {
    const result = await next(() => service.login(FIRST, TEMPORARY));
    expect(result).toEqual({ status: 'new_password_required', username: FIRST });
    expect(await firstValueFrom(service.loginState$)).toBe(result);
    expect(await current(store)).toBeNull();
  });

  it('2. a too-weak new password is refused before any request, and the challenge stays open', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      const result = await next(() => service.choosePassword('weak'));
      expect(result).toEqual({
        status: 'new_password_required',
        username: FIRST,
        refusal: { reason: 'new_password_refused', problems: ['too_short', 'no_uppercase', 'no_digit', 'no_symbol'] },
      });
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
    expect(await current(store)).toBeNull();
  });

  it('3. a good new password signs the person in: the store holds the session, and GET /me answers the person, in no calendar', async () => {
    const result = await next(() => service.choosePassword(CHOSEN));
    expect(result).toEqual({ status: 'success', email: FIRST, expiresAt: expect.any(Date) });
    const session = await firstValueFrom(store.session$.pipe(filter((s): s is Session => s !== null)));
    expect(session).toMatchObject({ email: FIRST });
    const res = await fetch(`${API.apiUrl}/me`, { headers: { Authorization: `Bearer ${session.accessToken}` } });
    expect(res.status).toBe(200);
    expect((await res.json()) as PersonResponse).toMatchObject({ email: FIRST, superuser: false, calendars: [], invitations: [] });
  });

  it('4. the temporary password then no longer signs in, and the new one does', async () => {
    const old = await signIn(FIRST, TEMPORARY);
    stores.push(old.store);
    expect(old.result).toMatchObject({ status: 'failure', reason: 'invalid_credentials' });
    const chosen = await signIn(FIRST, CHOSEN);
    stores.push(chosen.store);
    expect(chosen.result).toMatchObject({ status: 'success', email: FIRST });
  });
});

// The invitation of a person who has no account (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 5.1
// and 5.2): the Administrator of the first seeded calendar types an address in UsersService and
// gets no password back; the person signs in for the first time, finds the invitation in their own
// read, types their three details and accepts, and from then on the calendar's routes answer them.
// cognito-local prints the invitation's temporary password in its log instead of mailing it
// (docs/ARCHITECTURE.md section 8), so the journey gives the account a temporary password of its
// own with setTemporaryPassword. It plays a throw-away person of its own, `fe-invited`, removed
// before and after. The invitation is one of the 20 the calendar sends in a day
// (docs/ARCHITECTURE.md section 4, "Inviting a User").
//
// Secrets: the passwords stay in constants and the session inside the service; no assertion
// prints one.
const INVITED = addressOf('fe-invited');
const INVITED_TEMPORARY = 'Fe-Invited-Temp-1!';
const INVITED_CHOSEN = 'Fe-Invited-Chosen-2?';
const INVITED_DETAILS = { givenName: 'Ines', familyName: 'Invited', address: 'Via degli Inviti 3\n00100 Roma' };

// Explained in simple words in docs/journeys/frontend/invitation.md.
describe('the invitation', () => {
  let admin: SessionStore;
  let users: UsersService;
  let invitedId: string;
  const invited = new SessionStore(); // the invited person's, filled at their first sign-in
  const stores: SessionStore[] = [invited];

  // The person's row in the Administrator's list of the calendar's Users.
  async function listed(): Promise<CalendarUser | undefined> {
    const list = await outcome(users.listUsersResult$, () => users.listUsers());
    if (list.status !== 'success') throw new Error(`could not list: ${list.reason}`);
    return list.users.find((user) => user.email === INVITED);
  }

  // The invited person's read of a week of the calendar, through the calendar's own service.
  function week() {
    const calendar = new CalendarService(API, invited, CALENDAR.id);
    return outcome(calendar.calendarResult$, () => calendar.load('2031-01-06', '2031-01-12'));
  }

  beforeAll(async () => {
    await removePerson('fe-invited');
    admin = await signedIn('admin');
    stores.push(admin);
    users = new UsersService(API, admin, CALENDAR.id);
  });

  afterAll(async () => {
    await removePerson('fe-invited');
    for (const each of stores) each.clear(); // stops the expiry timers
  });

  it('1. the Administrator invites the address: the answer is an identifier, the address in lower case and pending, no password; the list shows the address and the state, nothing else', async () => {
    const result = await outcome(users.inviteUserResult$, () => users.inviteUser('  Fe-Invited@Example.com '));
    expect(result).toEqual({ status: 'success', user: { userId: expect.any(String), email: INVITED, status: 'pending' } });
    if (result.status !== 'success') return;
    invitedId = result.user.userId;
    expect(await listed()).toEqual({ userId: invitedId, email: INVITED, status: 'pending', invitedAt: expect.any(String) });
  });

  it('2. with a temporary password, the first sign-in asks for a new one; the one chosen signs the person in', async () => {
    await setTemporaryPassword(invitedId, INVITED_TEMPORARY);
    const service = new LoginService({ ...cognito(), ...API }, invited);
    expect(await outcome(service.loginResult$, () => service.login(INVITED, INVITED_TEMPORARY))).toEqual({ status: 'new_password_required', username: INVITED });
    expect(await outcome(service.loginResult$, () => service.choosePassword(INVITED_CHOSEN))).toEqual({ status: 'success', email: INVITED, expiresAt: expect.any(Date) });
  });

  it("3. the person's own read shows the invitation waiting, no calendar and no detail; the calendar does not answer them yet", async () => {
    const me = new MeService(API, invited);
    expect(await outcome(me.meResult$, () => me.getMe())).toEqual({
      status: 'success',
      me: {
        id: invitedId,
        email: INVITED,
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
    expect(await week()).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
    // The refusal did not end the session.
    expect(await current(invited)).not.toBeNull();
  });

  it('4. the details saved and the invitation accepted: the calendar is theirs as a User, its routes answer, and the list shows them accepted, with their name', async () => {
    const me = new MeService(API, invited);
    expect(await outcome(me.saveDetailsResult$, () => me.saveDetails(INVITED_DETAILS))).toMatchObject({ status: 'success', me: { ...INVITED_DETAILS, calendars: [] } });
    expect(await outcome(me.answerInvitationResult$, () => me.answerInvitation(CALENDAR.id, 'accept'))).toMatchObject({
      status: 'success',
      calendarId: CALENDAR.id,
      answer: 'accept',
      me: { calendars: [{ calendarId: CALENDAR.id, name: CALENDAR.name, role: 'user' }], invitations: [] },
    });
    expect(await week()).toMatchObject({ status: 'success' });
    expect(await listed()).toEqual({ userId: invitedId, email: INVITED, status: 'accepted', invitedAt: expect.any(String), acceptedAt: expect.any(String), ...INVITED_DETAILS });
  });
});
