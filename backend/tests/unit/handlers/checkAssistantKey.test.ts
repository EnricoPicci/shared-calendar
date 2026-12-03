import { GetParameterCommand, ParameterNotFound, SSMClient } from '@aws-sdk/client-ssm';
import { mockClient } from 'aws-sdk-client-mock';
import { handler } from '../../../src/handlers/checkAssistantKey';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, DORA, eventOf, linkItems, logCapture, ROOT } from './personFixtures';

// Anthropic is never asked: the door's check of a key is replaced.
const checkKey = vi.hoisted(() => vi.fn<(key: string) => Promise<'accepted' | 'refused' | 'unknown'>>());
vi.mock('../../../src/lib/anthropic', () => ({ checkKey }));

// POST /calendars/{calendarId}/assistant/key/check (docs/CALENDAR_KEYS_ARCHITECTURE.md sections
// 6.3 and 8.1).
// Calendar X, "Studio Ada": ada its Administrator, bob an accepted User, carl a pending one, dora
// a declined one; no key of its own. Calendar Y, "Piscina": bob its Administrator, a key of its
// own saved, the platform's key not allowed. Root is the super-user. Parameter Store is mocked.
const table = tableFake();
const log = logCapture();
const ssm = mockClient(SSMClient);

const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const NONE = '01M71NR5E0Q7R2C9T5XH3KD8MV';
const NOBODY = ROOT.replace('9', '8');
const KEYS_PATH = '/shared-calendar-test/calendar-anthropic-keys';
const NO_CALENDAR = { error: 'calendar_not_found', message: 'No calendar with this identifier' };
const FORBIDDEN = { error: 'forbidden', message: 'Not allowed for this account' };
const SET_AT = '2026-12-01T09:00:00.000Z';
const OLD_KEY = { endsWith: 'wxyz', setAt: SET_AT, setBy: { id: BOB, role: 'admin' }, responsibleAt: SET_AT };
const groupsOf = (sub: string) => (sub === ROOT ? ['superuser'] : []);
const bodyOf = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
const denied = () => Object.assign(new Error(`not authorized on ${KEYS_PATH}/${X}`), { name: 'AccessDeniedException' });

beforeEach(() => {
  table.reset();
  ssm.reset();
  checkKey.mockReset();
  [
    calendarItem(X, 'Studio Ada', ADA),
    { ...calendarItem(Y, 'Piscina', BOB), globalKeyAllowed: false, assistantKey: OLD_KEY },
    ...linkItems(X, ADA, 'admin', 'accepted'),
    ...linkItems(X, BOB, 'user', 'accepted'),
    ...linkItems(X, CARL, 'user', 'pending'),
    ...linkItems(X, DORA, 'user', 'declined'),
    ...linkItems(Y, BOB, 'admin', 'accepted'),
  ].forEach((item) => table.put(item));
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.stubEnv('CALENDAR_KEYS_PATH', KEYS_PATH);
  log.start();
});

const ROUTE = 'POST /calendars/{calendarId}/assistant/key/check';
const KEY = 'sk-ant-test-key-of-piscina-wxyz';
const check = (sub: string, calendarId: string = Y) => handler(eventOf(ROUTE, { sub, groups: groupsOf(sub) }, { pathParameters: { calendarId } }));
const read = () => ssm.commandCalls(GetParameterCommand).map((call) => call.args[0].input);
// Nothing was read from Parameter Store and Anthropic was not asked.
const nothingDone = () => {
  expect(checkKey).not.toHaveBeenCalled();
  expect(ssm.calls()).toHaveLength(0);
};

beforeEach(() => {
  ssm.on(GetParameterCommand).resolves({ Parameter: { Value: KEY } });
  checkKey.mockResolvedValue('accepted');
  linkItems(Y, ADA, 'user', 'accepted').forEach((item) => table.put(item));
});

afterEach(() => {
  // The check writes nothing, whatever the outcome; and no log line holds the key, its last
  // characters or a calendar's name.
  expect(table.transactions()).toEqual([]);
  for (const word of [KEY, 'wxyz', 'sk-ant', 'Studio', 'Piscina', KEYS_PATH]) expect(log.text()).not.toContain(word);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('checkAssistantKey handler', () => {
  it.each(['accepted', 'refused', 'unknown'] as const)('the Administrator of a calendar with a key is answered what Anthropic says of it: %s', async (state) => {
    checkKey.mockResolvedValue(state);
    const response = await check(BOB);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ state });
    expect(read()).toEqual([{ Name: `${KEYS_PATH}/${Y}`, WithDecryption: true }]);
    expect(checkKey.mock.calls).toEqual([[KEY]]);
    expect(log.lines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: BOB, calendarId: Y, role: 'admin', outcome: 'ok', state, status: 200, durationMs: expect.any(Number) },
    ]);
  });

  it('a calendar with no key of its own is answered "none", to a super-user as to anybody: nothing is read and Anthropic is not asked', async () => {
    const response = await check(ROOT, X);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ state: 'none' });
    expect(log.lines()[0]).toMatchObject({ userId: ROOT, calendarId: X, role: 'superuser', outcome: 'ok', state: 'none' });
    nothingDone();
  });

  it.each([
    ['Parameter Store holds no such key', () => new ParameterNotFound({ message: 'Parameter not found', $metadata: {} }), 'key_missing'],
    ['Parameter Store will not give it', denied, 'AccessDeniedException'],
  ])('a key the item names and %s is answered "refused", with why in the log, and Anthropic is not asked', async (_case, failure, reason) => {
    ssm.on(GetParameterCommand).rejects(failure());
    const response = await check(ROOT);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ state: 'refused' });
    expect(checkKey).not.toHaveBeenCalled();
    expect(log.lines()[0]).toMatchObject({ outcome: 'ok', state: 'refused', reason });
  });

  it('answers 403 forbidden to a User of the calendar, with nothing read', async () => {
    const response = await check(ADA);
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual(FORBIDDEN);
    expect(log.lines()[0]).toMatchObject({ userId: ADA, calendarId: Y, role: 'user', outcome: 'forbidden' });
    nothingDone();
  });

  it.each([
    ['a pending User', CARL, X],
    ['a declined User', DORA, X],
    ['a person with no link', NOBODY, Y],
    ['a person with no link to the calendar', CARL, Y],
    ['a super-user on a calendar that does not exist', ROOT, NONE],
  ])('answers 404 calendar_not_found to %s, with nothing read', async (_case, sub, calendarId) => {
    const response = await check(sub, calendarId);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    nothingDone();
  });

  it('answers 400 for a path that is not a calendar, 401 without an identity, and 500 while the calendar or the place of the keys is not configured, reading nothing', async () => {
    expect((await check(ROOT, 'studio')).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, undefined, { pathParameters: { calendarId: X } }))).statusCode).toBe(401);
    for (const variable of ['CALENDAR_TABLE', 'CALENDAR_KEYS_PATH']) {
      vi.resetModules();
      vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
      vi.stubEnv('CALENDAR_KEYS_PATH', KEYS_PATH);
      vi.stubEnv(variable, '');
      const fresh = (await import('../../../src/handlers/checkAssistantKey')).handler;
      const response = await fresh(eventOf(ROUTE, { sub: ROOT, groups: ['superuser'] }, { pathParameters: { calendarId: X } }));
      expect(response.statusCode).toBe(500);
      expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    }
    expect(table.ddb.calls()).toHaveLength(0);
    nothingDone();
  });
});
