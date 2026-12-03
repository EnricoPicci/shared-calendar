import { DeleteParameterCommand, ParameterNotFound, SSMClient } from '@aws-sdk/client-ssm';
import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { handler } from '../../../src/handlers/removeAssistantKey';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, CARL, DORA, eventOf, linkItems, logCapture, ROOT } from './personFixtures';

// Anthropic is never asked: the door's check of a key is replaced.
const checkKey = vi.hoisted(() => vi.fn<(key: string) => Promise<'accepted' | 'refused' | 'unknown'>>());
vi.mock('../../../src/lib/anthropic', () => ({ checkKey }));

// DELETE /calendars/{calendarId}/assistant/key (docs/CALENDAR_KEYS_ARCHITECTURE.md sections 7 and 8.1).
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

const ROUTE = 'DELETE /calendars/{calendarId}/assistant/key';
const remove = (sub: string, calendarId: string = Y) => handler(eventOf(ROUTE, { sub, groups: groupsOf(sub) }, { pathParameters: { calendarId } }));
const deleted = () => ssm.commandCalls(DeleteParameterCommand).map((call) => call.args[0].input);
// Nothing went to Parameter Store, the table was not written, and Anthropic is never asked.
const nothingDone = () => {
  expect(checkKey).not.toHaveBeenCalled();
  expect(ssm.calls()).toHaveLength(0);
  expect(table.transactions()).toEqual([]);
};

beforeEach(() => {
  ssm.on(DeleteParameterCommand).resolves({});
  // bob is also a User of X, as in the fixtures; here ada is made a User of Y.
  linkItems(Y, ADA, 'user', 'accepted').forEach((item) => table.put(item));
});

afterEach(() => {
  // Whatever the outcome, no log line holds the last characters of a key or a calendar's name.
  for (const word of ['wxyz', 'Studio', 'Piscina', KEYS_PATH]) expect(log.text()).not.toContain(word);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('removeAssistantKey handler', () => {
  it('the Administrator removes the calendar\'s key: the item forgets it first, then the parameter is deleted, and the calendar, whose switch is off, has the assistant no more', async () => {
    let itemWhenDeleted: unknown;
    ssm.on(DeleteParameterCommand).callsFake(() => {
      itemWhenDeleted = table.get('CALENDARS', Y)?.assistantKey;
      return {};
    });
    const response = await remove(BOB);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ calendarId: Y, globalKeyAllowed: false, ownKey: null, available: false });
    expect(deleted()).toEqual([{ Name: `${KEYS_PATH}/${Y}` }]);
    expect(itemWhenDeleted).toBeUndefined();
    expect(table.get('CALENDARS', Y)).toMatchObject({ name: 'Piscina', state: 'active', administratorId: BOB, globalKeyAllowed: false });
    expect('assistantKey' in table.get('CALENDARS', Y)!).toBe(false);
    expect(log.lines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: BOB, calendarId: Y, role: 'admin', outcome: 'removed', status: 200, durationMs: expect.any(Number) },
    ]);
  });

  it('a super-user removes it too; and a calendar with no key answers 200 all the same, the platform\'s key still its assistant', async () => {
    expect((await remove(ROOT)).statusCode).toBe(200);
    ssm.on(DeleteParameterCommand).rejects(new ParameterNotFound({ message: 'Parameter not found', $metadata: {} }));
    const again = await remove(ROOT, X);
    expect(again.statusCode).toBe(200);
    expect(bodyOf(again)).toEqual({ calendarId: X, globalKeyAllowed: true, ownKey: null, available: true });
    expect(deleted()).toEqual([{ Name: `${KEYS_PATH}/${Y}` }, { Name: `${KEYS_PATH}/${X}` }]);
  });

  it('answers 403 forbidden to a User of the calendar, with nothing removed', async () => {
    const response = await remove(ADA);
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
  ])('answers 404 calendar_not_found to %s, with nothing removed', async (_case, sub, calendarId) => {
    const response = await remove(sub, calendarId);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    nothingDone();
  });

  it('answers 400 for a path that is not a calendar, 401 without an identity, and 500 while the calendar or the place of the keys is not configured, reading nothing', async () => {
    expect((await remove(ROOT, 'studio')).statusCode).toBe(400);
    expect((await handler(eventOf(ROUTE, undefined, { pathParameters: { calendarId: X } }))).statusCode).toBe(401);
    for (const variable of ['CALENDAR_TABLE', 'CALENDAR_KEYS_PATH']) {
      vi.resetModules();
      vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
      vi.stubEnv('CALENDAR_KEYS_PATH', KEYS_PATH);
      vi.stubEnv(variable, '');
      const fresh = (await import('../../../src/handlers/removeAssistantKey')).handler;
      const response = await fresh(eventOf(ROUTE, { sub: ROOT, groups: ['superuser'] }, { pathParameters: { calendarId: X } }));
      expect(response.statusCode).toBe(500);
      expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    }
    expect(table.ddb.calls()).toHaveLength(0);
    nothingDone();
  });

  it('answers 500 when the item cannot be written, with the failure\'s name alone in the log, and the parameter is not deleted', async () => {
    table.ddb.on(TransactWriteCommand).rejects(Object.assign(new Error('the key could not be removed'), { name: 'InternalServerError' }));
    const response = await remove(BOB);
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not remove the key' });
    expect(ssm.calls()).toHaveLength(0);
    expect(table.get('CALENDARS', Y)).toMatchObject({ assistantKey: OLD_KEY });
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', reason: 'InternalServerError' })]);
  });

  it('answers 500 when Parameter Store will not delete: the item names no key any more, and the call repeated deletes the parameter nobody reads', async () => {
    ssm.on(DeleteParameterCommand).rejects(denied());
    const response = await remove(BOB);
    expect(response.statusCode).toBe(500);
    expect('assistantKey' in table.get('CALENDARS', Y)!).toBe(false);
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', outcome: 'error', reason: 'AccessDeniedException' })]);

    ssm.on(DeleteParameterCommand).resolves({});
    expect((await remove(BOB)).statusCode).toBe(200);
    expect(deleted()).toHaveLength(2);
  });

  it('a calendar whose deletion is asked while the key is removed is 404 calendar_not_found: its parameter is the eraser\'s to delete', async () => {
    table.meanwhile(() => table.put({ ...calendarItem(Y, 'Piscina', BOB, 'deleting'), assistantKey: OLD_KEY }));
    const response = await remove(BOB);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(ssm.calls()).toHaveLength(0);
  });
});
