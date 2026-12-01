import { UsersService } from '../../../src/services/users.service';
import type { SessionStore } from '../../../src/services/session.store';
import { json } from './fixtures';
import { CONFIG, describeMethod, type MethodSpec } from './suite';

// docs/FRONTEND_SERVICES.md section 13: the four calls of a calendar's Users through the
// per-method suite. A real SessionStore; fetch stubbed with real Responses; every test subscribes
// first, then calls.

const CALENDAR = '01M6DMBE00CA1ENDAR00000001';

// The Users of the calendar as the route answers them, sorted by address: one who accepted, one
// who declined and one whose invitation waits.
const NO_ADDRESS = '00000000-0000-4000-8000-00000000000e';
const ALICE = { userId: '00000000-0000-4000-8000-00000000000a', email: 'alice@example.com', invitedAt: '2026-11-01T09:00:00.000Z', status: 'accepted', givenName: 'Alice', familyName: 'Rossi', address: 'Via Po 1', acceptedAt: '2026-11-02T09:00:00.000Z' };
const DECLINED = { userId: '00000000-0000-4000-8000-00000000000d', email: 'dario@example.com', invitedAt: '2026-11-03T09:00:00.000Z', status: 'declined' };
const PENDING = { userId: '00000000-0000-4000-8000-00000000000f', email: 'fe-calendar@example.com', invitedAt: '2026-11-15T09:00:00.000Z', status: 'pending' };
const INVITED = { userId: PENDING.userId, email: PENDING.email, status: 'pending' };

const listUsers: MethodSpec<UsersService> = {
  name: 'listUsers',
  result$: (s) => s.listUsersResult$,
  state$: (s) => s.listUsersState$,
  call: (s) => s.listUsers(),
  pending: { status: 'pending' },
  request: { method: 'GET', path: `/calendars/${CALENDAR}/users` },
  // A field the contract does not have is not kept, for a person who accepted or for one who did not.
  // A person who accepted and gave no postal address is answered with null in its place.
  ok: () => json(200, { users: [{ ...ALICE, locale: 'not-kept' }, { ...ALICE, userId: NO_ADDRESS, address: null }, DECLINED, { ...PENDING, givenName: 'not-kept' }] }),
  success: { status: 'success', users: [ALICE, { ...ALICE, userId: NO_ADDRESS, address: null }, DECLINED, PENDING] },
  wrong: [
    ['200 without users', () => json(200, {})],
    ['an element that is no object', () => json(200, { users: ['alice'] })],
    ['an element without its identifier', () => json(200, { users: [{ ...ALICE, userId: undefined }] })],
    ['an element without its e-mail', () => json(200, { users: [{ ...PENDING, email: undefined }] })],
    ['an element without the day of its invitation', () => json(200, { users: [{ ...PENDING, invitedAt: undefined }] })],
    ['an element in a state that is none', () => json(200, { users: [{ ...PENDING, status: 'invited' }] })],
    ['an accepted element with a name that is no text', () => json(200, { users: [{ ...ALICE, familyName: 7 }] })],
    ['an accepted element with a postal address that is neither a text nor null', () => json(200, { users: [{ ...ALICE, address: 7 }] })],
    ['an accepted element without the field of its postal address', () => json(200, { users: [{ ...ALICE, address: undefined }] })],
    ['an accepted element without the day it accepted', () => json(200, { users: [{ ...ALICE, acceptedAt: undefined }] })],
    ['201', () => json(201, { users: [ALICE] })],
  ],
  codes: ['forbidden', 'calendar_not_found', 'internal_error'],
  notCodes: ['user_not_found'],
};

const inviteUser: MethodSpec<UsersService> = {
  name: 'inviteUser',
  result$: (s) => s.inviteUserResult$,
  state$: (s) => s.inviteUserState$,
  call: (s) => s.inviteUser('  FE-Calendar@Example.com '),
  pending: { status: 'pending', email: '  FE-Calendar@Example.com ' },
  request: { method: 'POST', path: `/calendars/${CALENDAR}/users`, body: { email: 'fe-calendar@example.com' } }, // the schema's output
  ok: () => json(202, { ...INVITED, account: 'not-kept' }),
  success: { status: 'success', user: INVITED },
  wrong: [
    ['201 instead of 202', () => json(201, INVITED)],
    ['202 without the identifier', () => json(202, { ...INVITED, userId: undefined })],
    ['202 without the address', () => json(202, { ...INVITED, email: undefined })],
    ['202 in another state', () => json(202, { ...INVITED, status: 'accepted' })],
    ['202 with nothing', () => new Response(null, { status: 202 })],
  ],
  codes: ['forbidden', 'calendar_not_found', 'invalid_json', 'invalid_request', 'mail_unavailable', 'already_invited', 'invitation_limit_reached', 'concurrent_update', 'internal_error'],
  notCodes: ['not_pending', 'user_not_found'],
  invalid: [['a text that is no address', (s) => s.inviteUser('carol'), 'email: not an e-mail address']],
};

const resendInvitation: MethodSpec<UsersService> = {
  name: 'resendInvitation',
  result$: (s) => s.resendInvitationResult$,
  state$: (s) => s.resendInvitationState$,
  call: (s) => s.resendInvitation(PENDING.userId),
  pending: { status: 'pending', userId: PENDING.userId },
  request: { method: 'POST', path: `/calendars/${CALENDAR}/users/${PENDING.userId}/invitation` },
  ok: () => json(202, INVITED),
  success: { status: 'success', user: INVITED },
  wrong: [
    ['200 instead of 202', () => json(200, INVITED)],
    ['202 without the identifier', () => json(202, { email: PENDING.email, status: 'pending' })],
  ],
  codes: ['forbidden', 'calendar_not_found', 'invalid_request', 'mail_unavailable', 'user_not_found', 'not_pending', 'invitation_limit_reached', 'internal_error'],
  notCodes: ['already_invited'],
  invalid: [['an identifier that is no person\'s', (s) => s.resendInvitation('carol'), 'userId: expected a person identifier']],
};

const removeUser: MethodSpec<UsersService> = {
  name: 'removeUser',
  result$: (s) => s.removeUserResult$,
  state$: (s) => s.removeUserState$,
  call: (s) => s.removeUser(ALICE.userId),
  pending: { status: 'pending', userId: ALICE.userId },
  request: { method: 'DELETE', path: `/calendars/${CALENDAR}/users/${ALICE.userId}` },
  ok: () => new Response(null, { status: 204 }),
  success: { status: 'success', userId: ALICE.userId },
  wrong: [['200 instead of 204', () => json(200, {})]],
  codes: ['forbidden', 'calendar_not_found', 'invalid_request', 'user_not_found', 'concurrent_update', 'internal_error'],
  notCodes: ['not_pending'],
  invalid: [['an identifier that is no person\'s', (s) => s.removeUser('carol'), 'userId: expected a person identifier']],
};

const make = (store: SessionStore) => new UsersService(CONFIG, store, CALENDAR);
describeMethod(make, listUsers, inviteUser);
describeMethod(make, inviteUser, resendInvitation);
describeMethod(make, resendInvitation, removeUser);
describeMethod(make, removeUser, listUsers);
