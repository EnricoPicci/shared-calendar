import { AdminGetUserCommand, CognitoIdentityProviderClient, UserNotFoundException } from '@aws-sdk/client-cognito-identity-provider';
import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { tableFake } from './tableFake';

// The Users of one calendar with their names (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.5).
// Calendar X: ada its Administrator, bob and dora accepted Users, carl invited. Calendar Y: bob
// its Administrator, carl an accepted User.
type CalendarDb = typeof import('../../../src/lib/calendarDb');
let db: CalendarDb;
let usersOfCalendar: typeof import('../../../src/lib/calendarPeople').usersOfCalendar;

const table = tableFake();
const cognito = mockClient(CognitoIdentityProviderClient);
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const ADA = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';
const CARL = '33333333-3333-4333-8333-333333333333';
const DORA = '44444444-4444-4444-8444-444444444444';
const ROOT = { id: '99999999-9999-4999-8999-999999999999', role: 'superuser' } as const;
const NOW = '2026-11-29T09:00:00.000Z';

const account = (id: string, email: string, names: Record<string, string> = {}) =>
  void cognito.on(AdminGetUserCommand, { Username: id }).resolves({ UserAttributes: [{ Name: 'email', Value: email }, ...Object.entries(names).map(([Name, Value]) => ({ Name, Value }))] });
const reads = () => cognito.commandCalls(AdminGetUserCommand).map((call) => call.args[0].input.Username);

beforeEach(async () => {
  table.reset();
  cognito.reset();
  cognito.on(AdminGetUserCommand).rejects(new UserNotFoundException({ message: 'User does not exist.', $metadata: {} }));
  account(ADA, 'ada@example.com', { given_name: 'Ada', family_name: 'Verdi' });
  account(BOB, 'bob@example.com', { given_name: 'Bob', family_name: 'Bianchi' });
  account(CARL, 'carl@example.com', { given_name: 'Carl', family_name: 'Neri' });
  account(DORA, 'dora@example.com');
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.stubEnv('USER_POOL_ID', 'eu-west-1_TEST');
  vi.resetModules();
  db = await import('../../../src/lib/calendarDb');
  usersOfCalendar = (await import('../../../src/lib/calendarPeople')).usersOfCalendar;
  await db.createCalendar({ calendarId: X, name: 'X', administratorId: ADA, by: ROOT }, NOW);
  await db.acceptLink(X, ADA, NOW);
  for (const user of [BOB, DORA, CARL]) await db.inviteUser(X, user, { id: ADA, role: 'admin' }, NOW);
  await db.acceptLink(X, BOB, NOW);
  await db.acceptLink(X, DORA, NOW);
  await db.createCalendar({ calendarId: Y, name: 'Y', administratorId: BOB, by: ROOT }, NOW);
  await db.acceptLink(Y, BOB, NOW);
  await db.inviteUser(Y, CARL, { id: BOB, role: 'admin' }, NOW);
  await db.acceptLink(Y, CARL, NOW);
  table.ddb.resetHistory();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('usersOfCalendar', () => {
  it('answers the accepted Users of the calendar by identifier, with their names and address; a detail not typed is empty', async () => {
    const users = await usersOfCalendar(X);
    expect(Object.fromEntries(users)).toEqual({
      [BOB]: { givenName: 'Bob', familyName: 'Bianchi', email: 'bob@example.com' },
      [DORA]: { givenName: '', familyName: '', email: 'dora@example.com' },
    });
  });

  it('reads the links of that calendar once, and only the accounts of its accepted Users: not its Administrator, not who is invited', async () => {
    await usersOfCalendar(X);
    expect(table.ddb.commandCalls(QueryCommand).map((call) => call.args[0].input.ExpressionAttributeValues![':pk'])).toEqual([`CAL#${X}#LINK`]);
    expect(reads().sort()).toEqual([BOB, DORA].sort());
  });

  it('nobody of another calendar is in it: the same person is a User of one and the Administrator of another', async () => {
    expect([...(await usersOfCalendar(Y)).keys()]).toEqual([CARL]);
  });

  it('a User whose account is gone is left out; a calendar with no link has nobody', async () => {
    cognito.on(AdminGetUserCommand, { Username: DORA }).rejects(new UserNotFoundException({ message: 'User does not exist.', $metadata: {} }));
    expect([...(await usersOfCalendar(X)).keys()]).toEqual([BOB]);
    expect((await usersOfCalendar('01M70NR5E0Q7R2C9T5XH3KD8MV')).size).toBe(0);
  });

  it('throws a failure of the table or of Cognito', async () => {
    cognito.on(AdminGetUserCommand, { Username: BOB }).rejects(new Error('boom'));
    await expect(usersOfCalendar(X)).rejects.toThrow('boom');
    table.ddb.on(QueryCommand).rejects(new Error('down'));
    await expect(usersOfCalendar(X)).rejects.toThrow('down');
  });
});
