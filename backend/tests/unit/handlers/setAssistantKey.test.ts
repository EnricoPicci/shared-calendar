import { PutParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { handler } from '../../../src/handlers/setAssistantKey';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, DORA, eventOf, linkItems, logCapture, ROOT } from './personFixtures';

// Anthropic is never asked: the door's check of a key is replaced.
const checkKey = vi.hoisted(() => vi.fn<(key: string) => Promise<'accepted' | 'refused' | 'unknown'>>());
vi.mock('../../../src/lib/anthropic', () => ({ checkKey }));

// PUT /calendars/{calendarId}/assistant/key (docs/CALENDAR_KEYS_ARCHITECTURE.md sections 7 and 8.1).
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

const ROUTE = 'PUT /calendars/{calendarId}/assistant/key';
const KEY = 'sk-ant-test-key-of-studio-ada-Q7pZ';
const BODY = { key: KEY, responsible: true };
const NOW = '2026-12-03T10:00:00.000Z';
const put = (sub: string, body: unknown = BODY, calendarId: string = X) =>
  handler(eventOf(ROUTE, { sub, groups: groupsOf(sub) }, { body, pathParameters: { calendarId } }));
const written = () => ssm.commandCalls(PutParameterCommand).map((call) => call.args[0].input);
// Anthropic was not asked, nothing went to Parameter Store and the table was not written.
const nothingDone = () => {
  expect(checkKey).not.toHaveBeenCalled();
  expect(ssm.calls()).toHaveLength(0);
  expect(table.transactions()).toEqual([]);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(NOW) });
  checkKey.mockResolvedValue('accepted');
  ssm.on(PutParameterCommand).resolves({ Version: 1 });
});

afterEach(() => {
  // Whatever the outcome, no log line holds the key, its last characters, or a calendar's name.
  for (const word of [KEY, 'Q7pZ', 'wxyz', 'sk-ant', 'Studio', 'Piscina', KEYS_PATH]) expect(log.text()).not.toContain(word);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('setAssistantKey handler', () => {
  it('the Administrator saves a key Anthropic accepts: the key goes to the calendar\'s parameter as a secret, the item keeps its last four characters, the moment and who, and the answer is the calendar\'s assistant', async () => {
    const response = await put(ADA);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ calendarId: X, globalKeyAllowed: true, ownKey: { endsWith: 'Q7pZ', setAt: NOW }, available: true });
    expect(response.body).not.toContain(KEY);
    expect(checkKey.mock.calls).toEqual([[KEY]]);
    expect(written()).toEqual([{ Name: `${KEYS_PATH}/${X}`, Value: KEY, Type: 'SecureString', Overwrite: true }]);
    expect(table.get('CALENDARS', X)).toMatchObject({
      name: 'Studio Ada',
      state: 'active',
      administratorId: ADA,
      assistantKey: { endsWith: 'Q7pZ', setAt: NOW, setBy: { id: ADA, role: 'admin' }, responsibleAt: NOW },
    });
    expect(JSON.stringify(table.all())).not.toContain(KEY);
    expect(log.lines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ADA, calendarId: X, role: 'admin', outcome: 'saved', status: 200, durationMs: expect.any(Number) },
    ]);
  });

  it('a super-user puts a key in the place of another: the parameter is overwritten, the item rewritten with the super-user\'s name on it, the switch untouched', async () => {
    const response = await put(ROOT, { key: `  ${KEY}  `, responsible: true }, Y);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ calendarId: Y, globalKeyAllowed: false, ownKey: { endsWith: 'Q7pZ', setAt: NOW }, available: true });
    // The key is kept as typed but for the spaces around it.
    expect(written()).toEqual([{ Name: `${KEYS_PATH}/${Y}`, Value: KEY, Type: 'SecureString', Overwrite: true }]);
    expect(table.get('CALENDARS', Y)).toMatchObject({ globalKeyAllowed: false, assistantKey: { endsWith: 'Q7pZ', setAt: NOW, setBy: { id: ROOT, role: 'superuser' }, responsibleAt: NOW } });
    expect('assistantKey' in table.get('CALENDARS', X)!).toBe(false);
  });

  it('the order: Anthropic is asked, then the parameter is written, then the item', async () => {
    const order: string[] = [];
    checkKey.mockImplementation(() => {
      order.push('check');
      return Promise.resolve('accepted');
    });
    ssm.on(PutParameterCommand).callsFake(() => {
      order.push(`parameter, the item ${'assistantKey' in table.get('CALENDARS', X)! ? 'written' : 'not yet written'}`);
      return {};
    });
    await put(ADA);
    expect(order).toEqual(['check', 'parameter, the item not yet written']);
    expect('assistantKey' in table.get('CALENDARS', X)!).toBe(true);
  });

  it('a key Anthropic refuses is 400 assistant_key_refused and is not saved', async () => {
    checkKey.mockResolvedValue('refused');
    const response = await put(ADA);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response)).toEqual({ error: 'assistant_key_refused', message: 'Anthropic does not accept this key' });
    expect(ssm.calls()).toHaveLength(0);
    expect(table.transactions()).toEqual([]);
    expect(log.lines()[0]).toMatchObject({ level: 'info', outcome: 'key_refused', status: 400 });
  });

  it('when Anthropic cannot be asked the answer is 503 assistant_unavailable and nothing is saved: the old key stays', async () => {
    checkKey.mockResolvedValue('unknown');
    const response = await put(BOB, BODY, Y);
    expect(response.statusCode).toBe(503);
    expect(bodyOf(response)).toEqual({ error: 'assistant_unavailable', message: 'Anthropic could not be asked about the key' });
    expect(ssm.calls()).toHaveLength(0);
    expect(table.get('CALENDARS', Y)).toMatchObject({ assistantKey: OLD_KEY });
    expect(log.lines()[0]).toMatchObject({ level: 'error', outcome: 'unavailable', status: 503 });
  });

  it('answers 403 forbidden to a User of the calendar, before the body is read', async () => {
    const response = await put(BOB, { nonsense: true });
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual(FORBIDDEN);
    expect(log.lines()[0]).toMatchObject({ userId: BOB, calendarId: X, role: 'user', outcome: 'forbidden' });
    nothingDone();
  });

  it.each([
    ['a pending User', CARL, X],
    ['a declined User', DORA, X],
    ['a person with no link', NOBODY, X],
    ['the Administrator of another calendar', ADA, Y],
    ['a super-user on a calendar that does not exist', ROOT, NONE],
  ])('answers 404 calendar_not_found to %s, before the body is read', async (_case, sub, calendarId) => {
    const response = await put(sub, { nonsense: true }, calendarId);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    nothingDone();
  });

  it('answers 400 for a path that is not a calendar, 401 without an identity, and 500 while the calendar or the place of the keys is not configured, reading nothing', async () => {
    expect((await put(ROOT, BODY, 'studio')).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, undefined, { body: BODY, pathParameters: { calendarId: X } }))).statusCode).toBe(401);
    for (const variable of ['CALENDAR_TABLE', 'CALENDAR_KEYS_PATH']) {
      vi.resetModules();
      vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
      vi.stubEnv('CALENDAR_KEYS_PATH', KEYS_PATH);
      vi.stubEnv(variable, '');
      const fresh = (await import('../../../src/handlers/setAssistantKey')).handler;
      const response = await fresh(eventOf(ROUTE, { sub: ROOT, groups: ['superuser'] }, { body: BODY, pathParameters: { calendarId: X } }));
      expect(response.statusCode).toBe(500);
      expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    }
    expect(table.ddb.calls()).toHaveLength(0);
    nothingDone();
  });

  it.each([
    ['no key', { responsible: true }],
    ['a key that does not start as Anthropic\'s do', { key: 'sk-proj-0123456789abcdefghij', responsible: true }],
    ['a key too short', { key: 'sk-ant-short', responsible: true }],
    ['a key with a space inside', { key: 'sk-ant-test key of studio ada', responsible: true }],
    ['a key too long', { key: `sk-ant-${'a'.repeat(300)}`, responsible: true }],
    ['the box not ticked', { key: KEY, responsible: false }],
    ['no box', { key: KEY }],
    ['an unknown field', { ...BODY, allowed: true }],
  ])('answers 400 invalid_request for %s, before Anthropic is asked, and the answer does not repeat the key', async (_case, body) => {
    const response = await put(ADA, body);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toBe('invalid_request');
    for (const typed of Object.values(body).filter((value) => typeof value === 'string')) expect(response.body).not.toContain(typed);
    nothingDone();
  });

  it('answers 400 for a request with no body, and for a body that is not JSON', async () => {
    const none = await handler(eventOf(ROUTE, { sub: ADA }, { pathParameters: { calendarId: X } }));
    expect(none.statusCode).toBe(400);
    const broken = await put(ADA, '{');
    expect(broken.statusCode).toBe(400);
    expect(bodyOf(broken).error).toBe('invalid_json');
    nothingDone();
  });

  it('answers 500 when Parameter Store refuses the key, with the failure\'s name alone in the log, and the item is not written', async () => {
    ssm.on(PutParameterCommand).rejects(denied());
    const response = await put(ADA);
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not save the key' });
    expect(table.transactions()).toEqual([]);
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', reason: 'AccessDeniedException' })]);
  });

  it('answers 500 when the item cannot be written: the parameter holds the new key, the item still tells of the old one, and the person saves again', async () => {
    table.ddb.on(TransactWriteCommand).rejects(Object.assign(new Error('the key could not be written'), { name: 'InternalServerError' }));
    const response = await put(BOB, BODY, Y);
    expect(response.statusCode).toBe(500);
    expect(written()).toHaveLength(1);
    expect(table.get('CALENDARS', Y)).toMatchObject({ assistantKey: OLD_KEY });
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', reason: 'InternalServerError' })]);
  });

  it('a calendar whose deletion is asked while the key is saved is 404 calendar_not_found: the item is not written', async () => {
    table.meanwhile(() => table.put(calendarItem(X, 'Studio Ada', ADA, 'deleting')));
    const response = await put(ADA);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect('assistantKey' in table.get('CALENDARS', X)!).toBe(false);
  });
});
