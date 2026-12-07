import { AssistantSettingsService } from '../../../src/services/assistant-settings.service';
import { SessionStore } from '../../../src/services/session.store';
import { call, json, session } from './fixtures';
import { CONFIG, describeMethod, type MethodSpec } from './suite';

// docs/FRONTEND_SERVICES.md section 30: the per-method suite of suite.ts for the five methods,
// the answers checked field by field, and the key a person types, which goes in one request's
// body and nowhere else.

const CALENDAR = '01M6DMBE00CA1ENDAR00000001';
const OTHER = '01M6DMBE00CA1ENDAR00000002';
const KEY = 'sk-ant-api03-a-key-of-the-calendar-1234';
const SET_AT = '2026-12-01T09:00:00.000Z';
const PLATFORM = { calendarId: CALENDAR, globalKeyAllowed: true, ownKey: null, available: true };
const OWN = { calendarId: CALENDAR, globalKeyAllowed: false, ownKey: { endsWith: '1234', setAt: SET_AT }, available: true };
const OFF = { calendarId: CALENDAR, globalKeyAllowed: false, ownKey: null, available: false };

type S = AssistantSettingsService;
const make = (store: SessionStore) => new AssistantSettingsService(CONFIG, store);
const NOT_A_CALENDAR = 'calendarId: expected a ULID';

// The answers that are not a calendar's assistant, whatever the route.
const notAnAssistant = (status = 200): [string, () => Response][] => [
  ['another status', () => json(status === 200 ? 201 : 200, PLATFORM)],
  ['the assistant of another calendar', () => json(status, { ...PLATFORM, calendarId: OTHER })],
  ['no switch', () => json(status, { ...PLATFORM, globalKeyAllowed: undefined })],
  ['a switch that is no yes or no', () => json(status, { ...PLATFORM, globalKeyAllowed: 'on' })],
  ['nothing on whether the calendar has the assistant', () => json(status, { ...PLATFORM, available: undefined })],
  ['nothing on the own key', () => json(status, { ...PLATFORM, ownKey: undefined })],
  ['an own key without its last characters', () => json(status, { ...OWN, ownKey: { setAt: SET_AT } })],
  ['an own key without its moment', () => json(status, { ...OWN, ownKey: { endsWith: '1234' } })],
  ['an own key that is a text', () => json(status, { ...OWN, ownKey: '1234' })],
  ['an empty answer', () => new Response(null, { status })],
];

const getAssistant: MethodSpec<S> = {
  name: 'getAssistant',
  result$: (s) => s.assistantResult$,
  state$: (s) => s.assistantState$,
  call: (s) => s.getAssistant(CALENDAR),
  pending: { status: 'pending', calendarId: CALENDAR },
  request: { method: 'GET', path: `/calendars/${CALENDAR}/assistant` },
  // A field the contract does not have is not kept, in the answer or in the own key.
  ok: () => json(200, { ...OWN, ownKey: { ...OWN.ownKey, setBy: 'not-kept' }, extra: 'not-kept' }),
  success: { status: 'success', assistant: OWN },
  wrong: notAnAssistant(),
  codes: ['forbidden', 'calendar_not_found', 'invalid_request', 'internal_error'],
  notCodes: ['assistant_key_refused', 'assistant_unavailable', 'assistant_off', 'invalid_json'],
  invalid: [['an identifier that is no calendar\'s', (s) => s.getAssistant('studio'), NOT_A_CALENDAR]],
};

const saveKey: MethodSpec<S> = {
  name: 'saveKey',
  result$: (s) => s.saveKeyResult$,
  state$: (s) => s.saveKeyState$,
  // The space a copy leaves around the key is dropped.
  call: (s) => s.saveKey(CALENDAR, `  ${KEY}\n`, true),
  pending: { status: 'pending', calendarId: CALENDAR },
  request: { method: 'PUT', path: `/calendars/${CALENDAR}/assistant/key`, body: { key: KEY, responsible: true } },
  ok: () => json(200, OWN),
  success: { status: 'success', assistant: OWN },
  wrong: notAnAssistant(),
  codes: ['forbidden', 'calendar_not_found', 'invalid_request', 'invalid_json', 'assistant_key_refused', 'assistant_unavailable', 'internal_error'],
  notCodes: ['assistant_off', 'assistant_budget_reached', 'concurrent_update'],
  invalid: [
    ['an identifier that is no calendar\'s', (s) => s.saveKey('studio', KEY, true), NOT_A_CALENDAR],
    ['a key that is too short', (s) => s.saveKey(CALENDAR, 'sk-ant-1', true), 'key: 20 to 300 characters'],
    ['a text that is no key of Anthropic', (s) => s.saveKey(CALENDAR, 'a-password-of-twenty-characters', true), 'key: expected an Anthropic API key'],
    ['the box not ticked', (s) => s.saveKey(CALENDAR, KEY, false), 'responsible: Invalid input: expected true'],
  ],
};

const removeKey: MethodSpec<S> = {
  name: 'removeKey',
  result$: (s) => s.removeKeyResult$,
  state$: (s) => s.removeKeyState$,
  call: (s) => s.removeKey(CALENDAR),
  pending: { status: 'pending', calendarId: CALENDAR },
  request: { method: 'DELETE', path: `/calendars/${CALENDAR}/assistant/key` },
  ok: () => json(200, OFF),
  success: { status: 'success', assistant: OFF },
  wrong: notAnAssistant(),
  codes: ['forbidden', 'calendar_not_found', 'invalid_request', 'internal_error'],
  notCodes: ['assistant_key_refused', 'assistant_unavailable', 'invalid_json'],
  invalid: [['an identifier that is no calendar\'s', (s) => s.removeKey('studio'), NOT_A_CALENDAR]],
};

const checkKey: MethodSpec<S> = {
  name: 'checkKey',
  result$: (s) => s.checkKeyResult$,
  state$: (s) => s.checkKeyState$,
  call: (s) => s.checkKey(CALENDAR),
  pending: { status: 'pending', calendarId: CALENDAR },
  request: { method: 'POST', path: `/calendars/${CALENDAR}/assistant/key/check` },
  ok: () => json(200, { state: 'accepted', extra: 'not-kept' }),
  success: { status: 'success', state: 'accepted' },
  wrong: [
    ['201', () => json(201, { state: 'accepted' })],
    ['a state that is none of the four', () => json(200, { state: 'valid' })],
    ['no state', () => json(200, {})],
    ['200 empty', () => new Response(null, { status: 200 })],
  ],
  codes: ['forbidden', 'calendar_not_found', 'invalid_request', 'internal_error'],
  notCodes: ['assistant_key_refused', 'assistant_unavailable', 'invalid_json'],
  invalid: [['an identifier that is no calendar\'s', (s) => s.checkKey('studio'), NOT_A_CALENDAR]],
};

const setGlobalKey: MethodSpec<S> = {
  name: 'setGlobalKey',
  result$: (s) => s.globalKeyResult$,
  state$: (s) => s.globalKeyState$,
  call: (s) => s.setGlobalKey(CALENDAR, false),
  pending: { status: 'pending', calendarId: CALENDAR, allowed: false },
  request: { method: 'PUT', path: `/calendars/${CALENDAR}/assistant/global-key`, body: { allowed: false } },
  ok: () => json(200, OFF),
  success: { status: 'success', assistant: OFF },
  wrong: notAnAssistant(),
  codes: ['forbidden', 'calendar_not_found', 'invalid_request', 'invalid_json', 'internal_error'],
  notCodes: ['assistant_key_refused', 'assistant_unavailable', 'assistant_off'],
  invalid: [
    ['an identifier that is no calendar\'s', (s) => s.setGlobalKey('studio', true), NOT_A_CALENDAR],
    ['a value that is no yes or no', (s) => s.setGlobalKey(CALENDAR, 'on' as never), 'allowed: Invalid input: expected boolean, received string'],
  ],
};

describe('AssistantSettingsService', () => {
  describeMethod(make, getAssistant, saveKey);
  describeMethod(make, saveKey, removeKey);
  describeMethod(make, removeKey, checkKey);
  describeMethod(make, checkKey, setGlobalKey);
  describeMethod(make, setGlobalKey, getAssistant);

  describe('what the five answer', () => {
    let fetchMock: ReturnType<typeof vi.fn>;
    let store: SessionStore;
    let service: S;
    beforeEach(() => {
      fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      store = new SessionStore();
      store.set(session({ email: 'admin@example.com', accessToken: 'access-token-admin' }));
      service = make(store);
    });
    afterEach(() => {
      store.clear();
      vi.unstubAllGlobals();
    });

    it.each(['accepted', 'refused', 'unknown', 'none'] as const)('the check answers %s as a success: Anthropic not reachable is a state, not a failure', async (state) => {
      fetchMock.mockResolvedValueOnce(json(200, { state }));
      const results: unknown[] = [];
      service.checkKeyResult$.subscribe((result) => results.push(result));
      service.checkKey(CALENDAR);
      await vi.waitFor(() => expect(results).toHaveLength(1));
      expect(results[0]).toEqual({ status: 'success', state });
    });

    it('a calendar on the platform\'s key, on its own, on both and on neither are four successes', async () => {
      const results: unknown[] = [];
      service.assistantResult$.subscribe((result) => results.push(result));
      const both = { ...OWN, globalKeyAllowed: true };
      for (const [index, answer] of [PLATFORM, OWN, both, OFF].entries()) {
        fetchMock.mockResolvedValueOnce(json(200, answer));
        service.getAssistant(CALENDAR);
        await vi.waitFor(() => expect(results).toHaveLength(index + 1));
        expect(results[index]).toEqual({ status: 'success', assistant: answer });
      }
    });

    it('the key typed is in the request\'s body and in nothing the service says: no state, no result, on a success and on a refusal', async () => {
      const said: unknown[] = [];
      service.saveKeyState$.subscribe((state) => said.push(state));
      service.saveKeyResult$.subscribe((result) => said.push(result));
      fetchMock.mockResolvedValueOnce(json(200, OWN));
      service.saveKey(CALENDAR, KEY, true);
      await vi.waitFor(() => expect(said).toHaveLength(4));
      fetchMock.mockResolvedValueOnce(json(400, { error: 'assistant_key_refused', message: 'Anthropic does not accept this key' }));
      service.saveKey(CALENDAR, KEY, true);
      await vi.waitFor(() => expect(said).toHaveLength(7));
      expect(said.at(-1)).toEqual({ status: 'failure', reason: 'assistant_key_refused', message: 'Anthropic does not accept this key' });
      service.saveKey(CALENDAR, 'sk-ant-short', true);
      expect(JSON.stringify(said)).not.toContain('sk-ant');
      expect(JSON.parse(call(fetchMock)[1].body as string)).toEqual({ key: KEY, responsible: true });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });
});
