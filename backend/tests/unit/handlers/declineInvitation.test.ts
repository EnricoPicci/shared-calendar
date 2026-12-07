import { AdminGetUserCommand } from '@aws-sdk/client-cognito-identity-provider';
import { GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../src/handlers/declineInvitation';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, directory, eventOf, linkItems, LINK_TIMES, logCapture, ROOT } from './personFixtures';

// POST /me/invitations/{calendarId}/decline (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 5.2 and 9.2).
const table = tableFake();
const people = directory();
const log = logCapture();

const ROUTE = 'POST /me/invitations/{calendarId}/decline';
const STUDIO = '01M6DMBE008N3QKX5R2D7W9VT4';
const BOTTEGA = '01M70NR5E0Q7R2C9T5XH3KD8MV';
const NOW = '2026-11-29T09:00:00.000Z';
const DETAILS = { givenName: 'Ada', familyName: 'Verdi', address: 'Piazza Duomo 1\n20100 Milano' };
const answer = (calendarId: string = STUDIO, caller: { sub: string; groups?: string[] } = { sub: ADA }) => handler(eventOf(ROUTE, caller, { pathParameters: { calendarId } }));

const seed = (...items: Record<string, unknown>[]) => items.forEach((item) => table.put(item));
const body = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
// The two items of one link, as stored: by calendar and by person.
const stored = (calendarId: string, personId: string) => [table.get(`CAL#${calendarId}#LINK`, personId), table.get(`PERSON#${personId}#LINK`, calendarId)];
const NO_INVITATION = { error: 'invitation_not_found', message: 'No invitation to this calendar' };
// Every partition the handler read or wrote a link in.
const linkKeysTouched = () => [
  ...table.ddb.commandCalls(GetCommand).map((call) => String((call.args[0].input.Key as { PK: string }).PK)),
  ...table.ddb.commandCalls(QueryCommand).map((call) => String(call.args[0].input.ExpressionAttributeValues![':pk'])),
  ...table.transactions().flatMap((writes) => writes.map((write) => String(((write.Put?.Item ?? write.Update?.Key ?? write.ConditionCheck?.Key) as { PK: string }).PK))),
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(NOW) });
  table.reset();
  people.reset();
  people.add(ADA, 'ada@example.com', DETAILS);
  people.add(BOB, 'bob@example.com', { givenName: 'Bob', familyName: 'Bianchi', address: 'Via Po 2' });
  seed(calendarItem(STUDIO, 'Studio', BOB), calendarItem(BOTTEGA, 'Bottega', BOB), ...linkItems(STUDIO, ADA, 'user', 'pending'), ...linkItems(STUDIO, BOB, 'admin', 'accepted'));
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  log.start();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('declineInvitation handler', () => {
  it('declines the pending invitation: the link is declined at this moment and is in neither list', async () => {
    seed(...linkItems(BOTTEGA, ADA, 'user', 'pending'));
    const response = await answer();
    expect(response.statusCode).toBe(200);
    expect(body(response)).toEqual({
      id: ADA,
      email: 'ada@example.com',
      ...DETAILS,
      superuser: false,
      calendars: [],
      invitations: [{ calendarId: BOTTEGA, name: 'Bottega', role: 'user', invitedAt: LINK_TIMES.invitedAt }],
      assistantPayer: null,
    });
    for (const item of stored(STUDIO, ADA)) expect(item).toMatchObject({ state: 'declined', declinedAt: NOW, acceptedAt: null, invitedAt: LINK_TIMES.invitedAt, role: 'user' });
  });

  it('needs no detail: a person who typed nothing declines, and the account is read once, for the answer', async () => {
    people.add(ADA, 'ada@example.com');
    const response = await answer();
    expect(response.statusCode).toBe(200);
    expect(body(response)).toMatchObject({ givenName: null, familyName: null, address: null, calendars: [], invitations: [], assistantPayer: null });
    expect(people.reads()).toEqual([ADA]);
  });

  it('writes the link and nothing else: the account stays, also when this was the only link of the person', async () => {
    await answer();
    expect(people.cognito.calls().every((call) => call.args[0] instanceof AdminGetUserCommand)).toBe(true);
    expect(table.transactions()).toHaveLength(1);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(eventOf(ROUTE, undefined, { pathParameters: { calendarId: STUDIO } }))).statusCode).toBe(401);
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('answers 500 when the calendar is not configured', async () => {
    vi.resetModules();
    vi.stubEnv('CALENDAR_TIME_ZONE', 'Mars/Olympus');
    const fresh = (await import('../../../src/handlers/declineInvitation')).handler;
    const response = await fresh(eventOf(ROUTE, { sub: ADA }, { pathParameters: { calendarId: STUDIO } }));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
  });

  it.each([['no identifier', undefined], ['a word that is no identifier', 'studio'], ['a person identifier', BOB]])('answers 400 invalid_request for %s in the path', async (_name, calendarId) => {
    const response = await handler(eventOf(ROUTE, { sub: ADA }, calendarId === undefined ? {} : { pathParameters: { calendarId } }));
    expect(response.statusCode).toBe(400);
    expect(body(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('a super-user has no invitation to answer: 404, with nothing read', async () => {
    people.add(ROOT, 'root@example.com', DETAILS);
    seed(...linkItems(STUDIO, ROOT, 'user', 'pending'));
    const response = await answer(STUDIO, { sub: ROOT, groups: ['superuser'] });
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_INVITATION);
    expect(table.ddb.calls()).toHaveLength(0);
    expect(stored(STUDIO, ROOT).map((item) => item?.state)).toEqual(['pending', 'pending']);
  });

  it.each([
    ['a calendar that never invited the person', () => undefined, BOTTEGA],
    ['a calendar that does not exist', () => undefined, '01M70Q0000Q7R2C9T5XH3KD8MV'],
    ['an invitation already accepted', () => seed(...linkItems(STUDIO, ADA, 'user', 'accepted')), STUDIO],
    ['an invitation already declined', () => seed(...linkItems(STUDIO, ADA, 'user', 'declined')), STUDIO],
    ['a calendar being deleted', () => seed(calendarItem(STUDIO, 'Studio', BOB, 'deleting')), STUDIO],
  ])('answers 404 invitation_not_found for %s, and writes nothing', async (_name, arrange, calendarId) => {
    arrange();
    const before = JSON.stringify(table.all());
    const response = await answer(calendarId);
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_INVITATION);
    expect(JSON.stringify(table.all().filter((item) => item.SK !== 'LOCK'))).toBe(before);
  });

  it('the link answered is the one of the token: a body, a query or another path field naming another person changes nothing', async () => {
    seed(...linkItems(BOTTEGA, BOB, 'user', 'pending'));
    const event = {
      ...eventOf(ROUTE, { sub: ADA }, { pathParameters: { calendarId: STUDIO, userId: BOB }, body: { userId: BOB, personId: BOB, sub: BOB, calendarId: BOTTEGA } }),
      queryStringParameters: { userId: BOB, calendarId: BOTTEGA },
    };
    const response = await handler(event);
    expect(response.statusCode).toBe(200);
    expect(body(response).id).toBe(ADA);
    expect(stored(STUDIO, ADA).map((item) => item?.state)).toEqual(['declined', 'declined']);
    // Bob's links are as they were, and no partition of his was read or written.
    expect(stored(BOTTEGA, BOB).map((item) => item?.state)).toEqual(['pending', 'pending']);
    expect(stored(STUDIO, BOB).map((item) => item?.state)).toEqual(['accepted', 'accepted']);
    expect(linkKeysTouched().filter((key) => key.includes(BOB) || key.includes(BOTTEGA))).toEqual([]);
    expect(people.reads().filter((id) => id !== ADA)).toEqual([]);
  });

  it('a person cannot answer the invitation of another: 404, the other link untouched', async () => {
    people.add(ROOT, 'carl@example.com', DETAILS);
    const response = await answer(STUDIO, { sub: ROOT });
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_INVITATION);
    expect(stored(STUDIO, ADA).map((item) => item?.state)).toEqual(['pending', 'pending']);
  });

  it('answers 409 concurrent_update when the lock of the person stays busy', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    let version = 100;
    table.meanwhile(() => table.put({ PK: `PERSON#${ADA}#LOCK`, SK: 'LOCK', version: version++ }));
    const response = await answer();
    expect(response.statusCode).toBe(409);
    expect(body(response)).toEqual({ error: 'concurrent_update', message: 'Another change is in progress; try again' });
    expect(stored(STUDIO, ADA).map((item) => item?.state)).toEqual(['pending', 'pending']);
    expect(log.lines()[0]).toMatchObject({ outcome: 'conflict', lockAttempts: 3 });
  });

  it('answers 404 user_not_found for an account that is gone while its token lives', async () => {
    people.reset();
    const response = await answer();
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual({ error: 'user_not_found', message: 'No account with this identifier' });
  });

  it('answers 500 when a read fails: of the link, or of the answer after the write', async () => {
    table.ddb.on(GetCommand).rejects(new Error('down'));
    const first = await answer();
    expect(first.statusCode).toBe(500);
    expect(body(first)).toEqual({ error: 'internal_error', message: 'Could not decline the invitation' });
    expect(log.lines()[0]).toMatchObject({ level: 'error', outcome: 'error', reason: { message: 'down' } });

    table.reset();
    seed(calendarItem(STUDIO, 'Studio', BOB), ...linkItems(STUDIO, ADA, 'user', 'pending'));
    people.cognito.on(AdminGetUserCommand).rejects(new Error('boom'));
    expect((await answer()).statusCode).toBe(500);
  });

  it('writes one log line with the identifier, the calendar and the outcome, never a detail, an address or a name', async () => {
    await answer();
    await answer();
    const line = { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, durationMs: expect.any(Number) };
    expect(log.lines()).toEqual([
      { ...line, userId: ADA, calendarId: STUDIO, lockAttempts: 1, outcome: 'ok', status: 200 },
      { ...line, userId: ADA, calendarId: STUDIO, lockAttempts: 1, outcome: 'not_found', status: 404 },
    ]);
    for (const value of ['Ada', 'Verdi', 'Duomo', 'Milano', 'example.com', 'Studio', 'Bottega']) expect(log.text()).not.toContain(value);
  });
});
