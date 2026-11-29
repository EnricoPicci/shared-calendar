import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { tableFake } from './tableFake';

// The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): what a caller is on a calendar.
type CalendarDb = typeof import('../../../src/lib/calendarDb');
type AccessModule = typeof import('../../../src/lib/access');
let db: CalendarDb;
let access: AccessModule;

const table = tableFake();
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const Y = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const ADA = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';
const CARL = '33333333-3333-4333-8333-333333333333';
const ROOT_ID = '99999999-9999-4999-8999-999999999999';
const ROOT = { id: ROOT_ID, role: 'superuser' } as const;
const NOW = '2026-11-29T09:00:00.000Z';

const person = (sub: string) => ({ sub, groups: [] });
const superuser = { sub: ROOT_ID, groups: ['superuser'] };
const roleOf = async (calendarId: string, caller: { sub: string; groups: string[] }) => (await access.resolveAccess(calendarId, caller))?.role ?? null;
const reads = () => table.ddb.commandCalls(GetCommand).map((call) => call.args[0].input);

// Calendar X: ada its Administrator (accepted), bob a User (accepted), carl invited (pending).
// Calendar Y: bob its Administrator (accepted), ada invited as a User and declined.
beforeEach(async () => {
  table.reset();
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.resetModules();
  db = await import('../../../src/lib/calendarDb');
  access = await import('../../../src/lib/access');
  await db.createCalendar({ calendarId: X, name: 'X', administratorId: ADA, by: ROOT }, NOW);
  await db.acceptLink(X, ADA, NOW);
  await db.inviteUser(X, BOB, { id: ADA, role: 'admin' }, NOW);
  await db.acceptLink(X, BOB, NOW);
  await db.inviteUser(X, CARL, { id: ADA, role: 'admin' }, NOW);
  await db.createCalendar({ calendarId: Y, name: 'Y', administratorId: BOB, by: ROOT }, NOW);
  await db.acceptLink(Y, BOB, NOW);
  await db.inviteUser(Y, ADA, { id: BOB, role: 'admin' }, NOW);
  await db.declineLink(Y, ADA, NOW);
  table.ddb.resetHistory();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// Test names: the rows and the numbered steps are those of
// docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1.
describe('resolveAccess', () => {
  it('row "in the group superuser": superuser on every calendar, with no read of a link', async () => {
    expect(await roleOf(X, superuser)).toBe('superuser');
    expect(await roleOf(Y, superuser)).toBe('superuser');
    expect(reads().every((read) => read.Key?.PK === 'CALENDARS')).toBe(true);
  });

  it('row "accepted link, role admin": admin on that calendar', async () => {
    expect(await roleOf(X, person(ADA))).toBe('admin');
    expect(await roleOf(Y, person(BOB))).toBe('admin');
  });

  it('row "accepted link, role user": user; the same person is the Administrator of another calendar', async () => {
    expect(await roleOf(X, person(BOB))).toBe('user');
    expect(await roleOf(Y, person(BOB))).toBe('admin');
  });

  it('row "pending or declined link, or none": null', async () => {
    expect(await roleOf(X, person(CARL))).toBeNull();
    expect(await roleOf(Y, person(ADA))).toBeNull();
    expect(await roleOf(Y, person(CARL))).toBeNull();
  });

  it('an Administrator whose own link is still pending has no access yet', async () => {
    const Z = '01M70NR5E0Q7R2C9T5XH3KD8MV';
    await db.createCalendar({ calendarId: Z, name: 'Z', administratorId: CARL, by: ROOT }, NOW);
    expect(await roleOf(Z, person(CARL))).toBeNull();
    expect(await roleOf(Z, superuser)).toBe('superuser');
  });

  it('step 1: a calendar that does not exist is null for everybody, the super-user too, after one read', async () => {
    const NONE = '01M70NR5E0Q7R2C9T5XH3KD8MV';
    expect(await roleOf(NONE, superuser)).toBeNull();
    expect(await roleOf(NONE, person(ADA))).toBeNull();
    expect(reads()).toHaveLength(2);
  });

  it('step 2: a calendar being deleted is nobody\'s, a super-user\'s neither, whatever the link, after the one read of the calendar', async () => {
    table.put({ ...table.get('CALENDARS', X)!, state: 'deleting' });
    expect(await roleOf(X, superuser)).toBeNull();
    expect(await roleOf(X, person(ADA))).toBeNull();
    expect(await roleOf(X, person(BOB))).toBeNull();
    expect(reads().every((read) => read.Key?.PK === 'CALENDARS')).toBe(true);
  });

  it('step 2, for the deletion asked again: with the option a super-user enters a calendar being deleted, and nobody else does', async () => {
    table.put({ ...table.get('CALENDARS', X)!, state: 'deleting' });
    expect(await access.resolveAccess(X, superuser, { deleting: true })).toEqual({ role: 'superuser', calendar: await db.readCalendar(X) });
    expect(await access.resolveAccess(X, person(ADA), { deleting: true })).toBeNull();
    expect(await access.resolveAccess(X, person(BOB), { deleting: true })).toBeNull();
    expect(await access.resolveAccess(X, superuser, { deleting: false })).toBeNull();
  });

  it('the option changes nothing on a calendar that is active', async () => {
    expect((await access.resolveAccess(X, superuser, { deleting: true }))?.role).toBe('superuser');
    expect((await access.resolveAccess(X, person(ADA), { deleting: true }))?.role).toBe('admin');
    expect(await access.resolveAccess(X, person(CARL), { deleting: true })).toBeNull();
  });

  it('step 4: the link is one consistent read of the item by calendar, and a link removed stops working at once', async () => {
    expect(await roleOf(X, person(BOB))).toBe('user');
    expect(reads()).toEqual([
      { TableName: 'calendar-test', Key: { PK: 'CALENDARS', SK: X }, ConsistentRead: true },
      { TableName: 'calendar-test', Key: { PK: `CAL#${X}#LINK`, SK: BOB }, ConsistentRead: true },
    ]);
    await db.deleteLink(X, BOB);
    expect(await roleOf(X, person(BOB))).toBeNull();
  });

  it('a group of the old kind gives nothing: only the group superuser and the links count', async () => {
    expect(await roleOf(X, { sub: CARL, groups: ['admin', 'user'] })).toBeNull();
    expect(await roleOf(Y, { sub: ADA, groups: ['admin'] })).toBeNull();
  });

  it('the answer carries the calendar as stored', async () => {
    expect(await access.resolveAccess(X, person(ADA))).toEqual({ role: 'admin', calendar: await db.readCalendar(X) });
  });
});

// What a handler gets from the gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1).
describe('enterCalendar', () => {
  const body = (response: { body?: string }) => JSON.parse(response.body ?? '') as Record<string, unknown>;

  it('the Administrator: checked as admin, stored as the actor admin, with the calendar as stored', async () => {
    expect(await access.enterCalendar(X, person(ADA))).toEqual({
      ok: true,
      access: { role: 'admin', calendar: await db.readCalendar(X) },
      role: 'admin',
      actor: { id: ADA, role: 'admin' },
    });
  });

  it('a User: checked as user, stored as the actor user', async () => {
    expect(await access.enterCalendar(X, person(BOB))).toMatchObject({ ok: true, access: { role: 'user' }, role: 'user', actor: { id: BOB, role: 'user' } });
  });

  it('a super-user: checked as the Administrator is, stored as the actor superuser', async () => {
    expect(await access.enterCalendar(Y, superuser)).toMatchObject({ ok: true, access: { role: 'superuser' }, role: 'admin', actor: { id: ROOT_ID, role: 'superuser' } });
  });

  it('a calendar being deleted: everybody gets the 404 of a calendar that does not exist, a super-user too', async () => {
    table.put({ ...table.get('CALENDARS', X)!, state: 'deleting' });
    const none = await access.enterCalendar('01M70NR5E0Q7R2C9T5XH3KD8MV', person(ADA));
    for (const caller of [superuser, person(ADA), person(BOB)]) expect(await access.enterCalendar(X, caller)).toEqual(none);
  });

  it('a calendar being deleted, for the handler that asks: a super-user enters and is told the state; its Administrator and its Users get the same 404', async () => {
    table.put({ ...table.get('CALENDARS', X)!, state: 'deleting' });
    expect(await access.enterCalendar(X, superuser, { deleting: true })).toMatchObject({
      ok: true,
      access: { role: 'superuser', calendar: { calendarId: X, state: 'deleting' } },
      role: 'admin',
      actor: { id: ROOT_ID, role: 'superuser' },
    });
    const none = await access.enterCalendar('01M70NR5E0Q7R2C9T5XH3KD8MV', person(ADA));
    for (const caller of [person(ADA), person(BOB)]) expect(await access.enterCalendar(X, caller, { deleting: true })).toEqual(none);
  });

  it('no access is 404 calendar_not_found, the same for a calendar that does not exist and for one that is not the caller\'s', async () => {
    const notMine = await access.enterCalendar(X, person(CARL));
    const none = await access.enterCalendar('01M70NR5E0Q7R2C9T5XH3KD8MV', person(ADA));
    for (const refused of [notMine, none]) {
      expect(refused).toMatchObject({ ok: false, outcome: 'not_found', fields: {} });
      if (refused.ok) throw new Error('expected a refusal');
      expect(refused.response.statusCode).toBe(404);
      expect(body(refused.response)).toEqual({ error: 'calendar_not_found', message: 'No calendar with this identifier' });
    }
    expect(notMine).toEqual(none);
  });

  it('a read that fails is 500, with the failure for the log line', async () => {
    const failure = new Error('down');
    table.ddb.on(GetCommand).rejects(failure);
    const refused = await access.enterCalendar(X, person(ADA));
    expect(refused).toMatchObject({ ok: false, outcome: 'error', fields: { reason: failure } });
    if (refused.ok) throw new Error('expected a refusal');
    expect(refused.response.statusCode).toBe(500);
    expect(body(refused.response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
  });
});

describe('isSuperuser', () => {
  it('is the group superuser in the token, and nothing else', () => {
    expect(access.isSuperuser({ groups: ['superuser'] })).toBe(true);
    expect(access.isSuperuser({ groups: ['admin', 'superuser'] })).toBe(true);
    expect(access.isSuperuser({ groups: ['admin', 'user'] })).toBe(false);
    expect(access.isSuperuser({ groups: [] })).toBe(false);
  });
});
