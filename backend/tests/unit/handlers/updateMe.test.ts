import { AdminGetUserCommand, AdminUpdateUserAttributesCommand, UserNotFoundException } from '@aws-sdk/client-cognito-identity-provider';
import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../src/handlers/updateMe';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, directory, eventOf, linkItems, LINK_TIMES, logCapture, ROOT, USER_POOL } from './personFixtures';

// PUT /me (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 4.2 and 9.2).
const table = tableFake();
const people = directory();
const log = logCapture();

const ROUTE = 'PUT /me';
const STUDIO = '01M6DMBE008N3QKX5R2D7W9VT4';
const BOTTEGA = '01M70NR5E0Q7R2C9T5XH3KD8MV';
const DETAILS = { givenName: 'Ada', familyName: 'Verdi', address: 'Piazza Duomo 1\n20100 Milano' };
const put = (body: unknown, caller: { sub: string; groups?: string[] } = { sub: ADA }) => handler(eventOf(ROUTE, caller, { body }));

const seed = (...items: Record<string, unknown>[]) => items.forEach((item) => table.put(item));
const body = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
const writes = () => people.cognito.commandCalls(AdminUpdateUserAttributesCommand).map((call) => call.args[0].input);
const attributesOf = (details: typeof DETAILS) => [
  { Name: 'given_name', Value: details.givenName },
  { Name: 'family_name', Value: details.familyName },
  { Name: 'address', Value: details.address ?? '' },
];

// The mocked Cognito stores what is written, so that the read after the write answers it.
const EMAILS: Record<string, string> = { [ADA]: 'ada@example.com', [ROOT]: 'root@example.com' };
function storeWrites(): void {
  people.cognito.on(AdminUpdateUserAttributesCommand).callsFake((input: { Username: string; UserAttributes: { Name: string; Value: string }[] }) => {
    const value = (name: string) => input.UserAttributes.find((attribute) => attribute.Name === name)?.Value;
    people.add(input.Username, EMAILS[input.Username]!, { givenName: value('given_name'), familyName: value('family_name'), address: value('address') });
    return {};
  });
}

beforeEach(() => {
  table.reset();
  people.reset();
  people.add(ADA, 'ada@example.com');
  storeWrites();
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  log.start();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('updateMe handler', () => {
  it('stores the three details on the account of the token and answers the person as GET /me', async () => {
    seed(
      calendarItem(STUDIO, 'Studio', BOB),
      calendarItem(BOTTEGA, 'Bottega', BOB),
      ...linkItems(STUDIO, ADA, 'user', 'accepted'),
      ...linkItems(BOTTEGA, ADA, 'user', 'pending'),
    );
    const response = await put(DETAILS);
    expect(response.statusCode).toBe(200);
    expect(writes()).toEqual([{ UserPoolId: USER_POOL, Username: ADA, UserAttributes: attributesOf(DETAILS) }]);
    expect(body(response)).toEqual({
      id: ADA,
      email: 'ada@example.com',
      ...DETAILS,
      superuser: false,
      calendars: [{ calendarId: STUDIO, name: 'Studio', role: 'user', assistant: true, assistantOwnKey: false }],
      invitations: [{ calendarId: BOTTEGA, name: 'Bottega', role: 'user', invitedAt: LINK_TIMES.invitedAt }],
      assistantPayer: STUDIO,
    });
  });

  it('replaces the stored details, trimmed, with the line ends of the address made one kind', async () => {
    people.add(ADA, 'ada@example.com', { givenName: 'Old', familyName: 'Name', address: 'Old street 1' });
    const response = await put({ givenName: '  Ada ', familyName: ' Verdi', address: ' Piazza Duomo 1\r\n20100 Milano\n' });
    expect(response.statusCode).toBe(200);
    expect(writes()[0]!.UserAttributes).toEqual(attributesOf(DETAILS));
    expect(body(response)).toMatchObject(DETAILS);
  });

  it('stores no postal address when none is given, taking away the one held', async () => {
    people.add(ADA, 'ada@example.com', { givenName: 'Ada', familyName: 'Verdi', address: 'Old street 1' });
    const response = await put({ givenName: 'Ada', familyName: 'Verdi', address: null });
    expect(response.statusCode).toBe(200);
    expect(writes()[0]!.UserAttributes).toEqual([
      { Name: 'given_name', Value: 'Ada' },
      { Name: 'family_name', Value: 'Verdi' },
      { Name: 'address', Value: '' },
    ]);
    expect(body(response)).toMatchObject({ givenName: 'Ada', familyName: 'Verdi', address: null });
  });

  it('refuses an empty postal address: none is said with null', async () => {
    people.add(ADA, 'ada@example.com');
    const response = await put({ givenName: 'Ada', familyName: 'Verdi', address: '  ' });
    expect(response.statusCode).toBe(400);
    expect(writes()).toEqual([]);
  });

  it('a super-user stores their details too, and no link is read', async () => {
    people.add(ROOT, 'root@example.com');
    const response = await put(DETAILS, { sub: ROOT, groups: ['superuser'] });
    expect(response.statusCode).toBe(200);
    expect(body(response)).toEqual({ id: ROOT, email: 'root@example.com', ...DETAILS, superuser: true, calendars: [], invitations: [], assistantPayer: null });
    expect(writes()[0]!.Username).toBe(ROOT);
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('answers 401 without an authorizer context, and writes nothing', async () => {
    expect((await handler(eventOf(ROUTE, undefined, { body: DETAILS }))).statusCode).toBe(401);
    expect(writes()).toEqual([]);
  });

  it('answers 400 invalid_json for no body or one that is not JSON', async () => {
    for (const event of [eventOf(ROUTE, { sub: ADA }), eventOf(ROUTE, { sub: ADA }, { body: '{not json' })]) {
      const response = await handler(event);
      expect(response.statusCode).toBe(400);
      expect(body(response).error).toBe('invalid_json');
    }
    expect(writes()).toEqual([]);
  });

  it.each([
    ['a missing detail', { givenName: 'Ada', familyName: 'Verdi' }, 'address'],
    ['an empty name', { ...DETAILS, givenName: '   ' }, 'givenName'],
    ['a name too long', { ...DETAILS, familyName: 'x'.repeat(101) }, 'familyName'],
    ['a name on two lines', { ...DETAILS, givenName: 'Ada\nB' }, 'givenName'],
    ['a detail that is not a text', { ...DETAILS, address: 7 }, 'address'],
    ['an e-mail address', { ...DETAILS, email: 'other@example.com' }, 'email'],
    ['a language', { ...DETAILS, language: 'it' }, 'language'],
    ['an identifier of another person', { ...DETAILS, id: BOB }, 'id'],
    ['a userId of another person', { ...DETAILS, userId: BOB }, 'userId'],
    ['a role', { ...DETAILS, superuser: true }, 'superuser'],
  ])('answers 400 invalid_request for %s, naming the field and writing nothing', async (_name, sent, field) => {
    const response = await put(sent);
    expect(response.statusCode).toBe(400);
    expect(body(response)).toEqual({ error: 'invalid_request', message: `Invalid input: ${field}` });
    expect(people.cognito.calls()).toHaveLength(0);
  });

  it('the account written is the one of the token, whatever the query names', async () => {
    people.add(BOB, 'bob@example.com');
    const event = { ...eventOf(ROUTE, { sub: ADA }, { body: DETAILS, pathParameters: { userId: BOB } }), queryStringParameters: { userId: BOB, sub: BOB } };
    expect((await handler(event)).statusCode).toBe(200);
    expect(writes().map((write) => write.Username)).toEqual([ADA]);
    expect(people.reads()).toEqual([ADA]);
  });

  it('answers 404 user_not_found for an account that is gone while its token lives', async () => {
    people.reset();
    people.cognito.on(AdminUpdateUserAttributesCommand).rejects(new UserNotFoundException({ message: 'User does not exist.', $metadata: {} }));
    const response = await put(DETAILS);
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual({ error: 'user_not_found', message: 'No account with this identifier' });
  });

  it('answers 500 when the write fails, and when the read after it fails', async () => {
    people.cognito.on(AdminUpdateUserAttributesCommand).rejects(new Error('boom'));
    const response = await put(DETAILS);
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not store the details' });
    expect(log.lines()[0]).toMatchObject({ level: 'error', outcome: 'error', reason: { message: 'boom' } });
    expect(people.cognito.commandCalls(AdminGetUserCommand)).toHaveLength(0);

    storeWrites();
    table.ddb.on(QueryCommand).rejects(new Error('down'));
    expect((await put(DETAILS)).statusCode).toBe(500);
  });

  it('writes one log line with the identifier and the outcome, never a detail or an address', async () => {
    seed(calendarItem(STUDIO, 'Studio', BOB), ...linkItems(STUDIO, ADA, 'user', 'accepted'));
    await put(DETAILS);
    await put({ ...DETAILS, email: 'other@example.com' });
    await put({ ...DETAILS, givenName: 'Ada\nSecret' });
    expect(log.lines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ADA, superuser: false, outcome: 'ok', status: 200, durationMs: expect.any(Number) },
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ADA, superuser: false, outcome: 'invalid_request', status: 400, durationMs: expect.any(Number) },
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ADA, superuser: false, outcome: 'invalid_request', status: 400, durationMs: expect.any(Number) },
    ]);
    for (const value of ['Ada', 'Verdi', 'Duomo', 'Milano', 'example.com', 'Secret', 'Studio']) expect(log.text()).not.toContain(value);
  });
});
