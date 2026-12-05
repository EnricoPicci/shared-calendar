import type { Observable } from 'rxjs';
import { MeService } from '../../../src/services/me.service';
import { SessionStore } from '../../../src/services/session.store';
import { json, personOf, session } from './fixtures';
import { CONFIG, describeMethod, type MethodSpec } from './suite';

// docs/FRONTEND_SERVICES.md section 23: the four calls of the person's own routes through the
// per-method suite, the shape of their answers, and the person each success hands on.

const CALENDAR = '01M6DMBE00CA1ENDAR00000001';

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
    ['200 with a calendar that does not say whether it has the assistant', () => json(200, { ...ME, calendars: [{ ...ME.calendars[0], assistant: undefined }] })],
    ['200 with a calendar whose assistant is no yes or no', () => json(200, { ...ME, calendars: [{ ...ME.calendars[0], assistant: 'yes' }] })],
    ['200 with a calendar that does not say whether it has a key of its own', () => json(200, { ...ME, calendars: [{ ...ME.calendars[0], assistantOwnKey: undefined }] })],
    ['200 without the calendar that pays outside a calendar', () => json(200, { ...ME, assistantPayer: undefined })],
    ['200 with a calendar that pays which is no identifier', () => json(200, { ...ME, assistantPayer: 3 })],
    ['200 with an invitation without its date', () => json(200, { ...ME, invitations: [{ ...INVITATION, invitedAt: undefined }] })],
    ['201', () => json(201, ME)],
  ],
  codes: ['forbidden', 'user_not_found', 'internal_error'],
  notCodes: ['details_required'],
};

const DETAILS = { givenName: '  Alice ', familyName: 'Liddell', address: 'Via Po 2\r\n10100 Torino' };
const saveDetails: MethodSpec<MeService> = {
  name: 'saveDetails',
  result$: (s) => s.saveDetailsResult$,
  state$: (s) => s.saveDetailsState$,
  call: (s) => s.saveDetails(DETAILS),
  pending: { status: 'pending' },
  // The schema's output: each detail trimmed, the address's line ends made one line feed.
  request: { method: 'PUT', path: '/me', body: { givenName: 'Alice', familyName: 'Liddell', address: 'Via Po 2\n10100 Torino' } },
  ok: () => json(200, ME),
  success: { status: 'success', me: ME },
  wrong: [
    ['200 without the identifier', () => json(200, { ...ME, id: undefined })],
    ['204', () => new Response(null, { status: 204 })],
  ],
  codes: ['invalid_json', 'invalid_request', 'user_not_found', 'internal_error'],
  notCodes: ['forbidden'],
  invalid: [
    ['an empty first name', (s) => s.saveDetails({ ...DETAILS, givenName: ' ' }), 'givenName: 1 to 100 characters'],
    ['an address of 301 characters', (s) => s.saveDetails({ ...DETAILS, address: 'x'.repeat(301) }), 'address: 1 to 300 characters'],
  ],
};

const accept: MethodSpec<MeService> = {
  name: 'answerInvitation (accept)',
  result$: (s) => s.answerInvitationResult$,
  state$: (s) => s.answerInvitationState$,
  call: (s) => s.answerInvitation(CALENDAR, 'accept'),
  pending: { status: 'pending', calendarId: CALENDAR, answer: 'accept' },
  request: { method: 'POST', path: `/me/invitations/${CALENDAR}/accept` },
  ok: () => json(200, ME),
  success: { status: 'success', calendarId: CALENDAR, answer: 'accept', me: ME },
  wrong: [
    ['200 without the calendars', () => json(200, { ...ME, calendars: undefined })],
    ['204', () => new Response(null, { status: 204 })],
  ],
  codes: ['invalid_request', 'invitation_not_found', 'user_not_found', 'details_required', 'concurrent_update', 'internal_error'],
  notCodes: ['calendar_not_found'],
  invalid: [['a calendar that is no identifier', (s) => s.answerInvitation('studio', 'accept'), 'calendarId: expected a ULID']],
};

const decline: MethodSpec<MeService> = {
  ...accept,
  name: 'answerInvitation (decline)',
  call: (s) => s.answerInvitation(CALENDAR, 'decline'),
  pending: { status: 'pending', calendarId: CALENDAR, answer: 'decline' },
  request: { method: 'POST', path: `/me/invitations/${CALENDAR}/decline` },
  success: { status: 'success', calendarId: CALENDAR, answer: 'decline', me: ME },
  invalid: [['a calendar that is no identifier', (s) => s.answerInvitation('studio', 'decline'), 'calendarId: expected a ULID']],
};

const leaveCalendar: MethodSpec<MeService> = {
  name: 'leaveCalendar',
  result$: (s) => s.leaveCalendarResult$,
  state$: (s) => s.leaveCalendarState$,
  call: (s) => s.leaveCalendar(CALENDAR),
  pending: { status: 'pending', calendarId: CALENDAR },
  request: { method: 'DELETE', path: `/me/calendars/${CALENDAR}` },
  ok: () => json(200, ME),
  success: { status: 'success', calendarId: CALENDAR, me: ME },
  wrong: [
    ['200 without the invitations', () => json(200, { ...ME, invitations: undefined })],
    ['202 with no body', () => new Response(null, { status: 202 })],
  ],
  codes: ['invalid_request', 'calendar_not_found', 'forbidden', 'concurrent_update', 'internal_error'],
  notCodes: ['invitation_not_found'],
  invalid: [['a calendar that is no identifier', (s) => s.leaveCalendar('studio'), 'calendarId: expected a ULID']],
};

const make = (store: SessionStore) => new MeService(CONFIG, store);
describeMethod(make, getMe, saveDetails);
describeMethod(make, saveDetails, accept);
describeMethod(make, accept, leaveCalendar);
describeMethod(make, decline, leaveCalendar);
describeMethod(make, leaveCalendar, getMe);

describe('MeService, the person handed on', () => {
  let store: SessionStore;
  let service: MeService;
  let fetchMock: ReturnType<typeof vi.fn>;
  let people: unknown[];
  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    store = new SessionStore();
    store.set(session());
    service = new MeService(CONFIG, store);
    people = [];
    service.person$.subscribe((person) => people.push(person));
  });
  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
  });
  // Waits for the next result of a stream.
  const answered = async (count: () => number, press: () => void) => {
    const before = count();
    press();
    await vi.waitFor(() => expect(count()).toBe(before + 1));
  };

  it('every success that carries a person hands it on, as it comes; a failure hands on nothing, and nothing is replayed', async () => {
    const results: unknown[] = [];
    const streams: Observable<unknown>[] = [service.meResult$, service.saveDetailsResult$, service.answerInvitationResult$, service.leaveCalendarResult$];
    for (const stream of streams) stream.subscribe((r) => results.push(r));
    const SECOND = { ...ME, givenName: 'Second' };
    const THIRD = { ...ME, givenName: 'Third' };
    const FOURTH = { ...ME, givenName: 'Fourth' };
    fetchMock
      .mockResolvedValueOnce(json(200, ME))
      .mockResolvedValueOnce(json(200, SECOND))
      .mockResolvedValueOnce(json(200, THIRD))
      .mockResolvedValueOnce(json(200, FOURTH))
      .mockResolvedValueOnce(json(404, { error: 'user_not_found', message: 'm' }));
    await answered(() => results.length, () => service.getMe());
    await answered(() => results.length, () => service.saveDetails({ givenName: 'A', familyName: 'B', address: 'C' }));
    await answered(() => results.length, () => service.answerInvitation(CALENDAR, 'decline'));
    await answered(() => results.length, () => service.leaveCalendar(CALENDAR));
    await answered(() => results.length, () => service.getMe());
    expect(people).toEqual([ME, SECOND, THIRD, FOURTH]);

    const late: unknown[] = [];
    service.person$.subscribe((person) => late.push(person));
    expect(late).toEqual([]);
  });

  it('a calendar left with a 204 and no body: the account was ended, the person is null and nobody is handed on', async () => {
    const results: unknown[] = [];
    service.leaveCalendarResult$.subscribe((r) => results.push(r));
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await answered(() => results.length, () => service.leaveCalendar(CALENDAR));
    expect(results).toEqual([{ status: 'success', calendarId: CALENDAR, me: null }]);
    expect(people).toEqual([]);
  });
});

describe('MeService.getMe, the details not typed yet', () => {
  it('a super-user without details: each one null, no calendar, the rest as it is', async () => {
    const ROOT = personOf('admin', { superuser: true, calendars: [] });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json(200, ROOT)));
    const store = new SessionStore();
    store.set(session({ email: 'admin@example.com', accessToken: 'access-token-admin' }));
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
