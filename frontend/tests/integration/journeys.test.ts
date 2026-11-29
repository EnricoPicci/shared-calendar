import type { Observable } from 'rxjs';
import { HelloService } from '../../src/services/hello.service';
import type { Session } from '../../src/services/login.types';
import { RefreshService } from '../../src/services/refresh.service';
import { SessionStore } from '../../src/services/session.store';
import { UsersService } from '../../src/services/users.service';
import { CALENDAR, ADDRESSES, addressOf, API, cognito, current, idOf, removePerson, setPermanentPassword, signedIn, signIn } from './local';

// docs/FRONTEND_SERVICES.md section 14.2: the services against the back end's local stack, in
// order. Every service gets its token from a real SessionStore that a real LoginService filled.
// Runs only with RUN_INTEGRATION=1. The throw-away person `fe-journey` of the Users' block is
// removed before and after it (docs/FRONTEND_SERVICES.md section 8, decision 26). The invitation
// answers no password and cognito-local mails none (docs/ARCHITECTURE.md section 8): the journey
// sets one with setPermanentPassword, as the person's first sign-in would. It stays in a variable;
// assertions look at its presence only. The block spends two of the 20 invitations the first
// seeded calendar sends in a day: the invitation and the one sent again.

const THROWAWAY = 'fe-journey';
const THROWAWAY_ADDRESS = addressOf(THROWAWAY);

let alice: SessionStore; // store A
let admin: SessionStore; // store B
let aliceAtLogin: Session;
let throwawayPassword = '';
let throwawayId = '';
const stores: SessionStore[] = [];

// Subscribe first, then call, then wait for the one new outcome (the ReplaySubject replays the
// previous one at once, which is counted before the call).
async function outcome<T>(result$: Observable<T>, trigger: () => void): Promise<T> {
  const values: T[] = [];
  const subscription = result$.subscribe((v) => values.push(v));
  const before = values.length;
  trigger();
  await vi.waitFor(() => expect(values).toHaveLength(before + 1), { timeout: 30_000, interval: 50 });
  subscription.unsubscribe();
  return values.at(-1) as T;
}

function hello(store: SessionStore) {
  const service = new HelloService(API, store);
  return outcome(service.helloResult$, () => service.hello());
}
function users(store: SessionStore) {
  return new UsersService(API, store, CALENDAR.id);
}
function invite(store: SessionStore, email: string) {
  const service = users(store);
  return outcome(service.inviteUserResult$, () => service.inviteUser(email));
}
function resend(store: SessionStore, userId: string) {
  const service = users(store);
  return outcome(service.resendInvitationResult$, () => service.resendInvitation(userId));
}
function remove(store: SessionStore, userId: string) {
  const service = users(store);
  return outcome(service.removeUserResult$, () => service.removeUser(userId));
}
// The rows of the Administrator's list of the calendar's Users.
async function listed(store: SessionStore) {
  const service = users(store);
  const list = await outcome(service.listUsersResult$, () => service.listUsers());
  if (list.status !== 'success') throw new Error(`could not list: ${list.reason}`);
  return list.users;
}
function track(store: SessionStore): SessionStore {
  stores.push(store);
  return store;
}

afterAll(() => {
  for (const store of stores) store.clear(); // stops the expiry timers
});

it('1. alice signs in: session$ gives her session', async () => {
  alice = track(await signedIn('alice'));
  const session = await current(alice);
  expect(session).toMatchObject({ email: ADDRESSES.alice });
  aliceAtLogin = session as Session;
});

it('2. hello as alice: 201, Hello World, I am Alice', async () => {
  const result = await hello(alice);
  expect(result).toMatchObject({ status: 'success', hello: { role: 'person', message: 'Hello World, I am Alice' } });
});

it("3. hello as admin: a calendar's Administrator is a person like any other, Hello World, I am Ada", async () => {
  admin = track(await signedIn('admin'));
  const result = await hello(admin);
  expect(result).toMatchObject({ status: 'success', hello: { role: 'person', message: 'Hello World, I am Ada' } });
});

// A run that failed half-way leaves fe-journey behind, and inviting it again would then answer
// already_invited (docs/FRONTEND_SERVICES.md section 14.2, journey 4): removePerson takes it away
// before the block and after it.
//
// Explained in simple words in docs/journeys/frontend/users.md.
describe('the Users, invited and removed by the Administrator', () => {
  beforeAll(() => removePerson(THROWAWAY));
  afterAll(() => removePerson(THROWAWAY));

  it(`4. admin invites ${THROWAWAY}: success, pending, with no password; the list shows the address pending and no Administrator; the journey sets a password`, async () => {
    const result = await invite(admin, THROWAWAY_ADDRESS);
    if (result.status !== 'success') throw new Error(`expected success, got ${result.reason}`);
    expect(result.user).toEqual({ userId: expect.any(String), email: THROWAWAY_ADDRESS, status: 'pending' });
    throwawayId = result.user.userId;
    const list = await listed(admin);
    expect(list.find((user) => user.userId === throwawayId)).toEqual({ userId: throwawayId, email: THROWAWAY_ADDRESS, status: 'pending', invitedAt: expect.any(String) });
    expect(list.map((user) => user.email)).not.toContain(ADDRESSES.admin);
    throwawayPassword = await setPermanentPassword(throwawayId);
  });

  it(`5. ${THROWAWAY} signs in with that password and says hello, a person with no name yet`, async () => {
    const { result, store } = await signIn(THROWAWAY_ADDRESS, throwawayPassword);
    track(store);
    expect(result).toMatchObject({ status: 'success', email: THROWAWAY_ADDRESS });
    expect(await hello(store)).toMatchObject({ status: 'success', hello: { role: 'person', message: 'Hello World, I am a new person' } });
  });

  it(`6. inviting ${THROWAWAY} again, the address typed in capitals: already_invited`, async () => {
    expect(await invite(admin, THROWAWAY_ADDRESS.toUpperCase())).toMatchObject({ status: 'failure', reason: 'already_invited' });
  });

  it('7. inviting an address that is not one: invalid_request, no request sent', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    try {
      expect(await invite(admin, 'not-an-address')).toMatchObject({ status: 'failure', reason: 'invalid_request' });
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it(`8. admin sends the invitation of ${THROWAWAY} again: success, still pending; not to alice, who has accepted: not_pending`, async () => {
    expect(await resend(admin, throwawayId)).toEqual({ status: 'success', user: { userId: throwawayId, email: THROWAWAY_ADDRESS, status: 'pending' } });
    const aliceId = await idOf(ADDRESSES.alice);
    if (aliceId === undefined) throw new Error('alice has no account');
    expect(await resend(admin, aliceId)).toMatchObject({ status: 'failure', reason: 'not_pending' });
  });

  it(`9. alice invites, and removes ${THROWAWAY}: forbidden both times, her session stays`, async () => {
    const before = await current(alice);
    expect(await invite(alice, addressOf('fe-journey-other'))).toMatchObject({ status: 'failure', reason: 'forbidden' });
    expect(await remove(alice, throwawayId)).toMatchObject({ status: 'failure', reason: 'forbidden' });
    expect(await current(alice)).toBe(before);
  });

  it(`10. admin removes ${THROWAWAY}: success; the list no longer shows it, and it can no longer sign in`, async () => {
    expect(await remove(admin, throwawayId)).toEqual({ status: 'success', userId: throwawayId });
    expect((await listed(admin)).map((user) => user.userId)).not.toContain(throwawayId);
    const { result } = await signIn(THROWAWAY_ADDRESS, throwawayPassword);
    expect(result).toMatchObject({ status: 'failure', reason: 'invalid_credentials' });
  });

  it(`11. removing ${THROWAWAY} again: user_not_found`, async () => {
    expect(await remove(admin, throwawayId)).toMatchObject({ status: 'failure', reason: 'user_not_found' });
  });
});

it('12. a garbage access token: session_rejected, and session$ gives null', async () => {
  const store = track(new SessionStore());
  store.set({ ...aliceAtLogin, accessToken: 'garbage', expiresAt: new Date(Date.now() + 10 * 60_000) });
  expect(await hello(store)).toMatchObject({ status: 'failure', reason: 'session_rejected' });
  expect(await current(store)).toBeNull();
});

it('13. alice refreshes: a new access token that /hello accepts; the refresh token is unchanged', async () => {
  const service = new RefreshService(cognito(), alice);
  const result = await outcome(service.refreshResult$, () => service.refresh());
  expect(result).toMatchObject({ status: 'success', email: ADDRESSES.alice });
  const session = (await current(alice)) as Session;
  expect(session.accessToken).not.toBe(aliceAtLogin.accessToken);
  expect(session.refreshToken).toBe(aliceAtLogin.refreshToken);
  expect(await hello(alice)).toMatchObject({ status: 'success', hello: { message: 'Hello World, I am Alice' } });
});

it('14. a garbage refresh token: session_rejected, and the store is cleared', async () => {
  const store = track(new SessionStore());
  store.set({ ...aliceAtLogin, refreshToken: 'garbage' });
  const service = new RefreshService(cognito(), store);
  expect(await outcome(service.refreshResult$, () => service.refresh())).toMatchObject({
    status: 'failure',
    reason: 'session_rejected',
  });
  expect(await current(store)).toBeNull();
});
