import { CalendarPrivacyService } from '../../../src/services/calendar-privacy.service';
import { json } from './fixtures';
import { CONFIG, describeMethod, type MethodSpec } from './suite';

// docs/FRONTEND_SERVICES.md section 29: the per-method suite of suite.ts for both methods, the
// calendar and the notice checked with the shared rules before a request is sent.

const CALENDAR = '01M6DMBE00CA1ENDAR00000001';
const NOTICE = 'Studio Ada keeps your appointments.\nWrite to the desk.';

type S = CalendarPrivacyService;
const make = (store: ConstructorParameters<typeof CalendarPrivacyService>[1]) => new CalendarPrivacyService(CONFIG, store);

const getPrivacy: MethodSpec<S> = {
  name: 'getPrivacy',
  result$: (s) => s.privacyResult$,
  state$: (s) => s.privacyState$,
  call: (s) => s.getPrivacy(CALENDAR),
  pending: { status: 'pending', calendarId: CALENDAR },
  request: { method: 'GET', path: `/calendars/${CALENDAR}/privacy` },
  ok: () => json(200, { calendarId: CALENDAR, privacyNotice: NOTICE, extra: 'ignored' }),
  success: { status: 'success', calendarId: CALENDAR, privacyNotice: NOTICE },
  wrong: [
    ['200 without the notice', () => json(200, { calendarId: CALENDAR })],
    ['200 with a notice that is no text', () => json(200, { calendarId: CALENDAR, privacyNotice: 5 })],
    ['200 for another calendar', () => json(200, { calendarId: '01M6DMBE00CA1ENDAR00000002', privacyNotice: NOTICE })],
    ['201 with the notice', () => json(201, { calendarId: CALENDAR, privacyNotice: NOTICE })],
    ['200 empty', () => new Response(null, { status: 200 })],
  ],
  codes: ['calendar_not_found', 'invalid_request', 'internal_error'],
  notCodes: ['forbidden', 'calendar_name_taken'],
  invalid: [['an identifier that is no calendar\'s', (s) => s.getPrivacy('studio'), 'calendarId: expected a ULID']],
};

const savePrivacy: MethodSpec<S> = {
  name: 'savePrivacy',
  result$: (s) => s.saveResult$,
  state$: (s) => s.saveState$,
  call: (s) => s.savePrivacy(CALENDAR, `  ${NOTICE.replace('\n', '\r\n')} `),
  pending: { status: 'pending', calendarId: CALENDAR },
  // The text goes trimmed, its line ends made line feeds.
  request: { method: 'PUT', path: `/calendars/${CALENDAR}/privacy`, body: { privacyNotice: NOTICE } },
  ok: () => json(200, { calendarId: CALENDAR, privacyNotice: NOTICE }),
  success: { status: 'success', calendarId: CALENDAR, privacyNotice: NOTICE },
  wrong: [
    ['200 without the identifier', () => json(200, { privacyNotice: NOTICE })],
    ['204', () => new Response(null, { status: 204 })],
  ],
  codes: ['forbidden', 'calendar_not_found', 'invalid_json', 'invalid_request', 'internal_error'],
  notCodes: ['concurrent_update', 'calendar_name_taken'],
  invalid: [
    ['an identifier that is no calendar\'s', (s) => s.savePrivacy('studio', NOTICE), 'calendarId: expected a ULID'],
    ['a notice that is too long', (s) => s.savePrivacy(CALENDAR, 'x'.repeat(5001)), 'privacyNotice: 1 to 5000 characters'],
    ['an empty notice, which is said with null', (s) => s.savePrivacy(CALENDAR, '  '), 'privacyNotice: 1 to 5000 characters'],
  ],
};

describe('CalendarPrivacyService', () => {
  describeMethod(make, getPrivacy, savePrivacy);
  describeMethod(make, savePrivacy, getPrivacy);

  it('null takes the notice away: the body carries null, and the answer\'s null is a success', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { calendarId: CALENDAR, privacyNotice: null }));
    vi.stubGlobal('fetch', fetchMock);
    const { SessionStore } = await import('../../../src/services/session.store');
    const { session } = await import('./fixtures');
    const store = new SessionStore();
    store.set(session({ email: 'admin@example.com', accessToken: 'access-token-admin' }));
    const service = make(store);
    const results: unknown[] = [];
    service.saveResult$.subscribe((result) => results.push(result));
    service.savePrivacy(CALENDAR, null);
    await vi.waitFor(() => expect(results).toHaveLength(1));
    expect(results[0]).toEqual({ status: 'success', calendarId: CALENDAR, privacyNotice: null });
    expect(JSON.parse((fetchMock.mock.calls[0]![1] as { body: string }).body)).toEqual({ privacyNotice: null });
    vi.unstubAllGlobals();
  });
});
