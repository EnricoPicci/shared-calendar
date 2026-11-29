import type { Observable } from 'rxjs';
import type { Session } from '../../../src/services/login.types';
import { SessionStore } from '../../../src/services/session.store';
import { UsersService } from '../../../src/services/users.service';
import { json, session } from './fixtures';
import { CONFIG, describeMethod, type MethodSpec } from './suite';

// docs/FRONTEND_SERVICES.md section 13. A real SessionStore; fetch stubbed with real Responses;
// every test subscribes first, then calls.

const CALENDAR = '01M6DMBE00CA1ENDAR00000001';
// A person's four facts, as a form holds them.
const FACTS = { givenName: 'Carol', familyName: 'Conti', email: 'carol@example.com', address: 'Via Roma 1\n00100 Roma' };
const NOT_AVAILABLE = { status: 'failure', reason: 'not_available', message: expect.any(String) };

// The Users of the calendar as the route answers them, sorted by address: one who accepted, one
// who accepted and holds no name, one who declined and one whose invitation waits.
const ALICE = { userId: '00000000-0000-4000-8000-00000000000a', email: 'alice@example.com', invitedAt: '2026-11-01T09:00:00.000Z', status: 'accepted', givenName: 'Alice', familyName: 'Rossi', address: 'Via Po 1', acceptedAt: '2026-11-02T09:00:00.000Z' };
const BLANK = { ...ALICE, userId: '00000000-0000-4000-8000-00000000000b', email: 'blank@example.com', givenName: '', familyName: '', address: '' };
const DECLINED = { userId: '00000000-0000-4000-8000-00000000000d', email: 'dario@example.com', invitedAt: '2026-11-03T09:00:00.000Z', status: 'declined' };
const PENDING = { userId: '00000000-0000-4000-8000-00000000000f', email: 'fe-calendar@example.com', invitedAt: '2026-11-15T09:00:00.000Z', status: 'pending' };
// The same people as the page reads them: shown by name, or by address without one; `active` once
// accepted, `invited` while the invitation waits; nobody who declined.
const LISTED = [
  { userId: ALICE.userId, username: 'Alice Rossi', createdAt: ALICE.invitedAt, status: 'active', givenName: 'Alice', familyName: 'Rossi', email: ALICE.email, address: 'Via Po 1' },
  { userId: BLANK.userId, username: BLANK.email, createdAt: BLANK.invitedAt, status: 'active', givenName: '', familyName: '', email: BLANK.email, address: '' },
  { userId: PENDING.userId, username: PENDING.email, createdAt: PENDING.invitedAt, status: 'invited', givenName: '', familyName: '', email: PENDING.email, address: '' },
];

const listUsers: MethodSpec<UsersService> = {
  name: 'listUsers',
  result$: (s) => s.listUsersResult$,
  state$: (s) => s.listUsersState$,
  call: (s) => s.listUsers(),
  pending: { status: 'pending' },
  request: { method: 'GET', path: `/calendars/${CALENDAR}/users` },
  ok: () => json(200, { users: [ALICE, BLANK, DECLINED, PENDING] }),
  success: { status: 'success', users: LISTED },
  wrong: [
    ['200 without users', () => json(200, {})],
    ['an element that is no object', () => json(200, { users: ['alice'] })],
    ['an element without its identifier', () => json(200, { users: [{ ...ALICE, userId: undefined }] })],
    ['an element without its e-mail', () => json(200, { users: [{ ...PENDING, email: undefined }] })],
    ['an element without the day of its invitation', () => json(200, { users: [{ ...PENDING, invitedAt: undefined }] })],
    ['an element in a state that is none', () => json(200, { users: [{ ...PENDING, status: 'invited' }] })],
    ['an accepted element with a name that is no text', () => json(200, { users: [{ ...ALICE, familyName: 7 }] })],
    ['201', () => json(201, { users: [ALICE] })],
  ],
  codes: ['forbidden', 'calendar_not_found', 'internal_error'],
  notCodes: ['user_not_found'],
};

describeMethod((store) => new UsersService(CONFIG, store, CALENDAR), listUsers);

// The four calls the service has no route for: each says `pending` with the account named, then
// `not_available`, and sends nothing, so that no answer of the API can end the session.
describe('UsersService, the four calls that send nothing', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let store: SessionStore;
  let service: UsersService;
  let admin: Session;
  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    store = new SessionStore();
    service = new UsersService(CONFIG, store, CALENDAR);
    admin = session({ email: 'admin@example.com', accessToken: 'access-token-admin' });
    store.set(admin);
  });
  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
  });

  it.each([
    ['createUser', (s: UsersService): Observable<unknown>[] => [s.createUserResult$, s.createUserState$], (s: UsersService) => s.createUser({ username: 'carol', ...FACTS })],
    ['deleteUser', (s: UsersService): Observable<unknown>[] => [s.deleteUserResult$, s.deleteUserState$], (s: UsersService) => s.deleteUser('carol')],
    ['updateUser', (s: UsersService): Observable<unknown>[] => [s.updateUserResult$, s.updateUserState$], (s: UsersService) => s.updateUser('carol', FACTS)],
    ['resendInvitation', (s: UsersService): Observable<unknown>[] => [s.resendInvitationResult$, s.resendInvitationState$], (s: UsersService) => s.resendInvitation('carol')],
  ])('%s: idle → pending carol → not_available, twice over, no request, the session stays', (_name, streams, press) => {
    const results: unknown[] = [];
    const states: unknown[] = [];
    const sessions: (Session | null)[] = [];
    const [result$, state$] = streams(service);
    result$!.subscribe((r) => results.push(r));
    state$!.subscribe((s) => states.push(s));
    store.session$.subscribe((s) => sessions.push(s));

    press(service);
    press(service);

    expect(results).toEqual([NOT_AVAILABLE, NOT_AVAILABLE]);
    expect(states).toEqual([{ status: 'idle' }, { status: 'pending', username: 'carol' }, NOT_AVAILABLE, { status: 'pending', username: 'carol' }, NOT_AVAILABLE]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sessions).toEqual([admin]);
    expect(JSON.stringify([results, states])).not.toContain(admin.accessToken);
  });
});
