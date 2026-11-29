import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import {
  AC20_NOW,
  accessReads,
  bodyOf,
  CALENDAR_KEY,
  callsPastTheGate,
  claimsOf,
  cleanUp,
  failAccess,
  harness,
  linkListings,
  linksWithout,
  NO_CALENDAR,
  NOTE,
  PENDING,
  queryEvent,
  storedItem,
  stubAccess,
  SUPERUSER,
  type TestLink,
} from './appointmentFixtures';
import { account, directory } from './peopleFixtures';

type Handler = typeof import('../../../src/handlers/listAppointments').handler;
let handler: Handler;

// Listing appointments: docs/SHARED_CALENDAR_SPEC.md section 11.1, route 16, with its parameters
// (docs/SHARED_CALENDAR_SPEC.md section 11.2), who sees what (docs/SHARED_CALENDAR_SPEC.md section
// 8.6) and the reads (docs/SHARED_CALENDAR_SPEC.md section 13.2). Now is the now of
// docs/SHARED_CALENDAR_SPEC.md AC-20, 2026-11-15T08:00Z (09:00 local).
const ROUTE = 'GET /calendar/appointments';
const { ddb, reset, onPartition, logLines, output } = harness();
const people = directory();
// The identifiers a query names are checked as lower-case UUIDs, so alice and bob have one each.
const ALICE_ID = '11111111-1111-4111-8111-111111111111';
const BOB_ID = '22222222-2222-4222-8222-222222222222';
const NOBODY_ID = '99999999-9999-4999-8999-999999999999';
const alice = { ...claimsOf('alice'), sub: ALICE_ID };
const admin = claimsOf('admin');
const ALICE_USER = { userId: ALICE_ID, givenName: 'Alice', familyName: 'Rossi' };
const BOB_USER = { userId: BOB_ID, givenName: 'Bob', familyName: 'Bianchi' };
// The people of the calendar: alice and bob its Users, the Administrator, and somebody invited
// who has not accepted.
const LINKS: Record<string, TestLink> = { [ALICE_ID]: { role: 'user' }, [BOB_ID]: { role: 'user' }, 'sub-admin': { role: 'admin' }, 'sub-pending': { role: 'user', state: 'pending' } };

async function load(timeZone = 'Europe/Rome'): Promise<Handler> {
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', timeZone);
  vi.resetModules();
  return (await import('../../../src/handlers/listAppointments')).handler;
}
const list = (query: Record<string, string> | undefined, claims: Record<string, string> | undefined = alice) => handler(queryEvent(ROUTE, claims, query));
const RANGE = { from: '2026-11-14', to: '2026-11-16' };

// One APPT item per case, each an hour long.
const appt = (id: string, start: string, more: Record<string, unknown> = {}) =>
  storedItem({ SK: `${start}#${id}`, userId: ALICE_ID, start, end: new Date(Date.parse(start) + 3_600_000).toISOString(), ...more });
const items = [
  appt('A0ENDED', '2026-11-14T09:00:00.000Z', { date: '2026-11-14' }), // alice, ended yesterday
  // Alice, the appointment of docs/SHARED_CALENDAR_SPEC.md AC-20.
  appt('A1BOOKED', '2026-11-16T08:00:00.000Z'),
  appt('A2CANCELLED', '2026-11-16T10:00:00.000Z', { status: 'cancelled', cancelReason: 'cancelled' }),
  appt('B1', '2026-11-16T09:00:00.000Z', { userId: BOB_ID, note: 'bob private' }),
  // An earlier, deleted account: another identifier, which no account holds any more
  // (docs/SHARED_CALENDAR_SPEC.md R-DEL-02).
  appt('OLDALICE', '2026-11-16T12:00:00.000Z', { userId: 'sub-old-alice' }),
];
const idsOf = (response: { body?: string }) => (bodyOf(response).appointments as { appointmentId: string }[]).map((a) => a.appointmentId);

beforeEach(async () => {
  reset();
  stubAccess(ddb, LINKS);
  people.reset([account(ALICE_ID, 'Alice', 'Rossi', 'alice@example.com'), account(BOB_ID, 'Bob', 'Bianchi', 'bob@example.com')]);
  vi.setSystemTime(new Date(AC20_NOW));
  onPartition('CAL#00000000000000000000000000#APPT', items);
  handler = await load();
});
afterEach(cleanUp);

// Test names: section numbers and AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md
// (scenarios in its section 18.3).
describe('listAppointments handler', () => {
  describe('a User: their own appointments, by the sub of the token', () => {
    it('a range with the default status booked: their booked ones, an ended one included, by start', async () => {
      const response = await list(RANGE);
      expect(response.statusCode).toBe(200);
      expect(idsOf(response)).toEqual(['A0ENDED', 'A1BOOKED']);
    });

    it('status=all (A6, their history): booked, ended and cancelled; nothing of bob’s, nor of the earlier alice', async () => {
      expect(idsOf(await list({ ...RANGE, status: 'all' }))).toEqual(['A0ENDED', 'A1BOOKED', 'A2CANCELLED']);
      expect(idsOf(await list({ ...RANGE, status: 'cancelled' }))).toEqual(['A2CANCELLED']);
    });

    it('upcoming: only those not yet ended; with status=all the cancelled future one too', async () => {
      expect(idsOf(await list({ upcoming: 'true' }))).toEqual(['A1BOOKED']);
      expect(idsOf(await list({ upcoming: 'true', status: 'all' }))).toEqual(['A1BOOKED', 'A2CANCELLED']);
      const appt = ddb.commandCalls(QueryCommand).map((c) => c.args[0].input).find((q) => q.ExpressionAttributeValues![':pk'] === 'CAL#00000000000000000000000000#APPT')!;
      expect(appt.KeyConditionExpression).toBe('PK = :pk AND SK >= :from');
      expect(appt.ExpressionAttributeValues![':from']).toBe('2026-11-14T08:00:00.000Z');
    });

    it('their own userId changes nothing; another one is 403 forbidden, with nothing read', async () => {
      expect(idsOf(await list({ ...RANGE, userId: ALICE_ID, status: 'all' }))).toEqual(['A0ENDED', 'A1BOOKED', 'A2CANCELLED']);
      ddb.resetHistory();
      const response = await list({ ...RANGE, userId: BOB_ID });
      expect(response.statusCode).toBe(403);
      expect(bodyOf(response)).toEqual({ error: 'forbidden', message: 'A User can list only their own appointments' });
      expect(callsPastTheGate(ddb)).toHaveLength(0);
    });

    it('the response: cancellableUntil start − notice on booked ones (in the past once passed), null on a cancelled one; typeName; no userId, no user, and Cognito never read', async () => {
      const body = bodyOf(await list({ ...RANGE, status: 'all' })).appointments as Record<string, unknown>[];
      expect(body.map((a) => a.cancellableUntil)).toEqual(['2026-11-13T09:00:00.000Z', '2026-11-15T08:00:00.000Z', null]);
      expect(body[1]).toMatchObject({ typeName: 'Studio', note: NOTE, status: 'booked' });
      for (const a of body) {
        expect(Object.keys(a)).not.toContain('userId');
        expect(Object.keys(a)).not.toContain('username');
        expect(Object.keys(a)).not.toContain('user');
        expect(Object.keys(a)).not.toContain('version');
      }
      expect(people.cognito.calls()).toHaveLength(0);
    });
  });

  describe('the Administrator', () => {
    it('without userId: every appointment, every owner, cancellableUntil null', async () => {
      const response = await list({ ...RANGE, status: 'all' }, admin);
      expect(idsOf(response)).toEqual(['A0ENDED', 'A1BOOKED', 'B1', 'A2CANCELLED', 'OLDALICE']);
      expect((bodyOf(response).appointments as { cancellableUntil: unknown }[]).every((a) => a.cancellableUntil === null)).toBe(true);
    });

    it('each appointment with its User, the names read once for the whole answer; `user: null` for the account that is gone', async () => {
      const response = await list({ ...RANGE, status: 'all' }, admin);
      const body = bodyOf(response).appointments as Record<string, unknown>[];
      expect(body.map((a) => a.user)).toEqual([ALICE_USER, ALICE_USER, BOB_USER, ALICE_USER, null]);
      for (const a of body) {
        expect(Object.keys(a)).not.toContain('userId');
        expect(Object.keys(a)).not.toContain('username');
      }
      expect(response.body).not.toContain('@example.com');
      expect(response.body).not.toContain('sub-old-alice');
      expect(linkListings(ddb)).toBe(1);
      expect(people.reads().sort()).toEqual([ALICE_ID, BOB_ID]);
    });

    it('`user: null` for the appointments of somebody no longer a User of the calendar', async () => {
      stubAccess(ddb, linksWithout(BOB_ID, LINKS));
      const body = bodyOf(await list({ ...RANGE, userId: BOB_ID }, admin)).appointments as Record<string, unknown>[];
      expect(body.map((a) => a.user)).toEqual([null]);
      expect(people.reads()).toEqual([ALICE_ID]);
    });

    it('a super-user lists as the Administrator does: every appointment, each with its User, and no link read', async () => {
      const response = await list({ ...RANGE, status: 'all' }, SUPERUSER);
      expect(idsOf(response)).toEqual(['A0ENDED', 'A1BOOKED', 'B1', 'A2CANCELLED', 'OLDALICE']);
      expect((bodyOf(response).appointments as { user: unknown }[]).map((a) => a.user)).toEqual([ALICE_USER, ALICE_USER, BOB_USER, ALICE_USER, null]);
      expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
      expect(idsOf(await list({ ...RANGE, userId: BOB_ID }, SUPERUSER))).toEqual(['B1']);
      expect(logLines()[1]).toMatchObject({ userId: 'sub-root', role: 'superuser', target: BOB_ID, count: 1 });
    });

    it('userId filters on the identifier: one person’s appointments, never those of another identifier', async () => {
      expect(idsOf(await list({ ...RANGE, status: 'all', userId: ALICE_ID }, admin))).toEqual(['A0ENDED', 'A1BOOKED', 'A2CANCELLED']);
      expect(idsOf(await list({ ...RANGE, userId: BOB_ID }, admin))).toEqual(['B1']);
    });

    it('an unknown userId is 200 with an empty list', async () => {
      const response = await list({ ...RANGE, userId: NOBODY_ID }, admin);
      expect(response.statusCode).toBe(200);
      expect(bodyOf(response)).toEqual({ appointments: [] });
    });
  });

  describe('the query (11.2)', () => {
    it('accepts a range of exactly 92 days', async () => {
      expect((await list({ from: '2026-11-01', to: '2027-01-31' })).statusCode).toBe(200);
    });

    it.each([
      ['93 days', { from: '2026-11-01', to: '2027-02-01' }],
      ['from after to', { from: '2026-11-16', to: '2026-11-15' }],
      ['neither a range nor upcoming', {}],
      ['no query string at all', undefined],
      ['from without to', { from: '2026-11-16' }],
      ['both a range and upcoming', { ...RANGE, upcoming: 'true' }],
      ['upcoming=false', { upcoming: 'false' }],
      ['an unknown status', { ...RANGE, status: 'ended' }],
      ['a userId that is not a lower-case UUID', { ...RANGE, userId: 'sub-alice' }],
      ['a userId in upper case', { ...RANGE, userId: ALICE_ID.replace(/1/g, 'A') }],
      ['a username, which the query does not take', { ...RANGE, username: 'alice' }],
      ['an unknown field', { ...RANGE, limit: '5' }],
      ['a date that does not exist', { from: '2026-02-30', to: '2026-03-01' }],
    ])('400 invalid_request for %s, nothing read', async (_name, query) => {
      for (const claims of [alice, admin]) {
        const response = await list(query, claims);
        expect(response.statusCode).toBe(400);
        expect(bodyOf(response)).toMatchObject({ error: 'invalid_request' });
      }
      expect(callsPastTheGate(ddb)).toHaveLength(0);
    });
  });

  describe('roles, configuration, errors', () => {
    it('404 calendar_not_found for somebody with no link, or with a link not accepted, with nothing read; 401 without claims', async () => {
      for (const claims of [claimsOf('carol'), PENDING]) {
        const response = await list(RANGE, claims);
        expect(response.statusCode).toBe(404);
        expect(bodyOf(response)).toEqual(NO_CALENDAR);
      }
      expect(callsPastTheGate(ddb)).toHaveLength(0);
      expect(logLines()[0]).toMatchObject({ userId: 'sub-carol', calendarId: '00000000000000000000000000', outcome: 'not_found', status: 404 });
      expect(logLines()[0]).not.toHaveProperty('role');
      ddb.resetHistory();
      expect((await handler(queryEvent(ROUTE, undefined, RANGE))).statusCode).toBe(401);
      expect(ddb.calls()).toHaveLength(0);
    });

    it('500 internal_error, with nothing more read, when the gate cannot read the calendar', async () => {
      failAccess(ddb, new Error('gate down'));
      const response = await list(RANGE, admin);
      expect(response.statusCode).toBe(500);
      expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
      expect(callsPastTheGate(ddb)).toHaveLength(0);
      expect(people.cognito.calls()).toHaveLength(0);
      expect(logLines()[0]).toMatchObject({ level: 'error', userId: 'sub-admin', outcome: 'error', reason: { name: 'Error', message: 'gate down' } });
    });

    it('500 for every caller when the time zone is broken, before the gate and the query', async () => {
      handler = await load('Not/AZone');
      for (const claims of [alice, admin, claimsOf('carol')]) {
        const response = await list({ bad: 'x' }, claims);
        expect(response.statusCode).toBe(500);
        expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
      }
      expect(ddb.calls()).toHaveLength(0);
    });

    it('500 internal_error when DynamoDB fails', async () => {
      ddb.on(QueryCommand).rejects(new Error('boom'));
      const response = await list(RANGE);
      expect(response.statusCode).toBe(500);
      expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not list the appointments' });
      expect(logLines()[0]).toMatchObject({ level: 'error', outcome: 'error' });
    });

    it('500 internal_error for the Administrator when the names cannot be read', async () => {
      people.cognito.rejects(new Error('directory down'));
      const response = await list(RANGE, admin);
      expect(response.statusCode).toBe(500);
      expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not list the appointments' });
    });
  });

  describe('the log line (14.5, AC-36)', () => {
    it('the selection, the status and the count; never a note, a name or another User’s data', async () => {
      await list({ ...RANGE, status: 'all' });
      expect(logLines()).toEqual([
        {
          level: 'info',
          requestId: 'req-1',
          route: ROUTE,
          userId: ALICE_ID,
          calendarId: '00000000000000000000000000',
          role: 'user',
          from: RANGE.from,
          to: RANGE.to,
          listStatus: 'all',
          count: 3,
          outcome: 'ok',
          status: 200,
          durationMs: expect.any(Number),
          timestamp: AC20_NOW,
        },
      ]);
      const all = output.join('');
      for (const secret of [NOTE, 'bob private', BOB_ID, 'sub-old-alice']) expect(all).not.toContain(secret);
    });

    it('the Administrator’s filter is logged as target, an identifier; upcoming as upcoming; never a name or an address', async () => {
      await list({ upcoming: 'true', userId: BOB_ID }, admin);
      expect(logLines()[0]).toMatchObject({ userId: 'sub-admin', role: 'admin', upcoming: true, listStatus: 'booked', target: BOB_ID, count: 1 });
      const all = output.join('');
      for (const secret of ['Bob', 'Bianchi', '@example.com', 'bob private']) expect(all).not.toContain(secret);
    });
  });
});
