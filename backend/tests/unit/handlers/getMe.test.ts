import { AdminGetUserCommand } from '@aws-sdk/client-cognito-identity-provider';
import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../src/handlers/getMe';
import { tableFake } from '../lib/tableFake';
import { ADA, BOB, calendarItem, directory, eventOf, linkItems, LINK_TIMES, logCapture, ROOT, USER_POOL } from './personFixtures';

// GET /me (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2).
const table = tableFake();
const people = directory();
const log = logCapture();

const ROUTE = 'GET /me';
const STUDIO = '01M6DMBE008N3QKX5R2D7W9VT4';
const ATELIER = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const BOTTEGA = '01M70NR5E0Q7R2C9T5XH3KD8MV';
const CLOSING = '01M70P0000Q7R2C9T5XH3KD8MV';
const GONE = '01M70Q0000Q7R2C9T5XH3KD8MV';
const DETAILS = { givenName: 'Ada', familyName: 'Verdi', address: 'Piazza Duomo 1\n20100 Milano' };
const ada = eventOf(ROUTE, { sub: ADA });

const seed = (...items: Record<string, unknown>[]) => items.forEach((item) => table.put(item));
const body = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;

beforeEach(() => {
  table.reset();
  people.reset();
  people.add(ADA, 'ada@example.com', DETAILS);
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  log.start();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('getMe handler', () => {
  it('answers a person with no link: the address, the three details, no calendar and no invitation', async () => {
    const response = await handler(ada);
    expect(response.statusCode).toBe(200);
    expect(body(response)).toEqual({ id: ADA, email: 'ada@example.com', ...DETAILS, superuser: false, calendars: [], invitations: [] });
    expect(people.cognito.commandCalls(AdminGetUserCommand)[0]!.args[0].input).toEqual({ UserPoolId: USER_POOL, Username: ADA });
  });

  it('answers null for each detail not typed yet, and no language, username or role', async () => {
    people.add(ADA, 'ada@example.com', { locale: 'it' });
    const me = body(await handler(ada));
    expect(me).toEqual({ id: ADA, email: 'ada@example.com', givenName: null, familyName: null, address: null, superuser: false, calendars: [], invitations: [] });
  });

  it('the accepted links are calendars, the pending ones invitations, each sorted by name without case; a declined link is in neither', async () => {
    seed(
      calendarItem(STUDIO, 'studio', BOB),
      calendarItem(ATELIER, 'Atelier', ADA),
      calendarItem(BOTTEGA, 'Bottega', BOB),
      calendarItem(CLOSING, 'Zeta', BOB),
      calendarItem(GONE, 'Declined', BOB),
      ...linkItems(STUDIO, ADA, 'user', 'accepted'),
      ...linkItems(ATELIER, ADA, 'admin', 'accepted'),
      ...linkItems(BOTTEGA, ADA, 'user', 'pending'),
      ...linkItems(CLOSING, ADA, 'user', 'pending'),
      ...linkItems(GONE, ADA, 'user', 'declined'),
      // Another person's link is never read.
      ...linkItems(BOTTEGA, BOB, 'admin', 'accepted'),
    );
    const me = body(await handler(ada));
    expect(me.calendars).toEqual([
      { calendarId: ATELIER, name: 'Atelier', role: 'admin' },
      { calendarId: STUDIO, name: 'studio', role: 'user' },
    ]);
    expect(me.invitations).toEqual([
      { calendarId: BOTTEGA, name: 'Bottega', role: 'user', invitedAt: LINK_TIMES.invitedAt },
      { calendarId: CLOSING, name: 'Zeta', role: 'user', invitedAt: LINK_TIMES.invitedAt },
    ]);
    expect(table.ddb.commandCalls(QueryCommand).map((call) => call.args[0].input.ExpressionAttributeValues![':pk'])).toEqual([`PERSON#${ADA}#LINK`]);
  });

  it('a link whose calendar is missing or being deleted is left out', async () => {
    seed(
      calendarItem(STUDIO, 'Studio', BOB),
      calendarItem(CLOSING, 'Closing', BOB, 'deleting'),
      ...linkItems(STUDIO, ADA, 'user', 'accepted'),
      ...linkItems(CLOSING, ADA, 'user', 'accepted'),
      ...linkItems(GONE, ADA, 'user', 'pending'),
    );
    const me = body(await handler(ada));
    expect(me.calendars).toEqual([{ calendarId: STUDIO, name: 'Studio', role: 'user' }]);
    expect(me.invitations).toEqual([]);
  });

  it('a super-user: superuser true, both lists empty, no link read', async () => {
    people.add(ROOT, 'root@example.com');
    seed(calendarItem(STUDIO, 'Studio', BOB), ...linkItems(STUDIO, ROOT, 'user', 'accepted'));
    const me = body(await handler(eventOf(ROUTE, { sub: ROOT, groups: ['superuser'] })));
    expect(me).toMatchObject({ id: ROOT, email: 'root@example.com', superuser: true, calendars: [], invitations: [] });
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('answers 401 without an authorizer context', async () => {
    expect((await handler(eventOf(ROUTE))).statusCode).toBe(401);
  });

  it('answers 404 user_not_found for an account that is gone while its token lives', async () => {
    people.reset();
    const response = await handler(ada);
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual({ error: 'user_not_found', message: 'No account with this identifier' });
  });

  it('answers 500 on any other failure, of Cognito or of the table, and logs it at error level', async () => {
    people.cognito.on(AdminGetUserCommand).rejects(new Error('boom'));
    const response = await handler(ada);
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the details' });
    expect(log.lines()[0]).toMatchObject({ level: 'error', outcome: 'error', reason: { message: 'boom' } });

    people.add(ADA, 'ada@example.com');
    table.ddb.on(QueryCommand).rejects(new Error('down'));
    expect((await handler(ada)).statusCode).toBe(500);
  });

  it('writes one log line with the identifier and the counts, never a detail', async () => {
    seed(calendarItem(STUDIO, 'Studio', BOB), ...linkItems(STUDIO, ADA, 'user', 'accepted'));
    await handler(ada);
    expect(log.lines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ADA, superuser: false, calendarCount: 1, invitationCount: 0, outcome: 'ok', status: 200, durationMs: expect.any(Number) },
    ]);
    for (const value of ['Verdi', 'example.com', 'Duomo', 'Studio']) expect(log.text()).not.toContain(value);
  });
});
