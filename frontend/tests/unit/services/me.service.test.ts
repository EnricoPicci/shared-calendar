import { MeService } from '../../../src/services/me.service';
import { SessionStore } from '../../../src/services/session.store';
import { json, personOf, session } from './fixtures';
import { CONFIG, describeMethod, type MethodSpec } from './suite';

// docs/FRONTEND_SERVICES.md section 23: GET /me through the per-method suite, and the shape of
// its answer.

const INVITATION = { calendarId: 'calendar-2', name: 'Other', role: 'admin', invitedAt: '2026-11-20T10:00:00.000Z' } as const;
const ME = personOf('alice', { givenName: 'Alice', familyName: 'Liddell', address: 'Via Po 2\n10100 Torino', invitations: [INVITATION] });

const getMe: MethodSpec<MeService> = {
  name: 'getMe',
  result$: (s) => s.meResult$,
  state$: (s) => s.meState$,
  call: (s) => s.getMe(),
  pending: { status: 'pending' },
  request: { method: 'GET', path: '/me' },
  // A field the contract does not have is not kept, in the person, a calendar or an invitation.
  ok: () => json(200, { ...ME, sub: 'not-kept', calendars: [{ ...ME.calendars[0], owner: 'not-kept' }], invitations: [{ ...INVITATION, by: 'not-kept' }] }),
  success: { status: 'success', me: ME },
  wrong: [
    ['200 without the identifier', () => json(200, { ...ME, id: undefined })],
    ['200 without the address', () => json(200, { ...ME, email: null })],
    ['200 without a detail', () => json(200, { ...ME, givenName: undefined })],
    ['200 with a detail that is no text', () => json(200, { ...ME, address: 3 })],
    ['200 without saying whether a super-user', () => json(200, { ...ME, superuser: undefined })],
    ['200 without the calendars', () => json(200, { ...ME, calendars: undefined })],
    ['200 with a calendar of another role', () => json(200, { ...ME, calendars: [{ ...ME.calendars[0], role: 'owner' }] })],
    ['200 with a calendar that is none', () => json(200, { ...ME, calendars: [null] })],
    ['200 without the invitations', () => json(200, { ...ME, invitations: undefined })],
    ['200 with an invitation without its date', () => json(200, { ...ME, invitations: [{ ...INVITATION, invitedAt: undefined }] })],
    ['201', () => json(201, ME)],
  ],
  codes: ['forbidden', 'user_not_found', 'internal_error'],
  notCodes: ['cannot_edit_admin'],
};

describeMethod((store) => new MeService(CONFIG, store), getMe);

describe('MeService.getMe, the details not typed yet', () => {
  it('a super-user without details: each one null, no calendar, the rest as it is', async () => {
    const ROOT = personOf('admin', { superuser: true, calendars: [] });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json(200, ROOT)));
    const store = new SessionStore();
    store.set(session({ email: 'admin@example.com', role: 'admin', accessToken: 'access-token-admin' }));
    const service = new MeService(CONFIG, store);
    const results: unknown[] = [];
    service.meResult$.subscribe((r) => results.push(r));
    service.getMe();
    await vi.waitFor(() => expect(results).toHaveLength(1));
    expect(results[0]).toEqual({ status: 'success', me: ROOT });
    store.clear();
    vi.unstubAllGlobals();
  });
});
