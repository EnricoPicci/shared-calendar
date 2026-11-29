import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { AdminGetUserCommand } from '@aws-sdk/client-cognito-identity-provider';
import { GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import {
  accessReads,
  admin,
  bodyOf,
  CALENDAR_KEY,
  callsPastTheGate,
  claimsOf,
  cleanUp,
  eventAt,
  failAccess,
  harness,
  LINK_PARTITION,
  linkListings,
  lockBusy,
  NO_CALENDAR,
  NOW,
  P1,
  patternItem,
  PENDING,
  stubAccess,
  STUDIO,
  SUPERUSER,
  type TestLink,
  ULID,
} from './availabilityFixtures';
import { typeItems } from './patternFixtures';
import { account, directory, USER_POOL } from './peopleFixtures';
import { CALENDAR_ID, calendarItem, linkItem } from './accessFixtures';

type Handler = typeof import('../../../src/handlers/bookAppointment').handler;
let handler: Handler;

// The dates of docs/SHARED_CALENDAR_SPEC.md section 18.3: now 2026-11-10T09:00Z (Tuesday),
// Europe/Rome; the pattern of docs/SHARED_CALENDAR_SPEC.md AC-04, Mon 08:00–12:00 Studio, so Monday
// 2026-11-16 09:00 local is 08:00Z. claimsOf gives `sub-<who>`; the identifiers a body names
// are checked as lower-case UUIDs, so alice and the people the Administrator names have one each.
const ROUTE = 'POST /calendars/{calendarId}/appointments';
const { ddb, reset, onPartition, logLines, transactions, output } = harness();

// The event as API Gateway delivers it for this route: the calendar of the path beside the route's
// own path parameters (`calendarId` null: a path that names no calendar), and the path itself.
function event(claims: Record<string, string> | undefined, params: Record<string, string> = {}, body?: string, calendarId: string | null = CALENDAR_ID) {
  const pathParameters: Record<string, string> = { ...(calendarId !== null && { calendarId }), ...params };
  const rawPath = ROUTE.split(' ')[1]!.replace(/\{(\w+)\}/g, (_, name: string) => pathParameters[name] ?? '');
  return { ...eventAt(ROUTE, claims, pathParameters, body), rawPath };
}

// A second calendar beside the one of ./accessFixtures, with people of its own: what the gate
// reads there, items moved into its partitions, and what a request sent to the table.
const OTHER = '01M6DMBE008N3QKX5R2D7W9VT4';
const other = (kind: string) => `CAL#${OTHER}#${kind}`;
const inOther = (kind: string, items: object[]) => items.map((item) => ({ ...item, PK: other(kind) }));
function stubOther(links: Record<string, TestLink>) {
  const items = Object.entries(links).map(([personId, link]) => ({ ...linkItem(personId, link), PK: other('LINK'), calendarId: OTHER }));
  ddb.on(GetCommand, { Key: { PK: 'CALENDARS', SK: OTHER } }).resolves({ Item: calendarItem({ SK: OTHER, name: 'Studio Bruno', nameKey: 'studio bruno', administratorId: 'sub-bruno' }) });
  for (const item of items) ddb.on(GetCommand, { Key: { PK: other('LINK'), SK: item.SK } }).resolves({ Item: item });
  ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': other('LINK') } }).resolves({ Items: items });
}
/** The gate's two reads in the second calendar, for a caller who is no super-user. */
const otherGate = (personId: string) => [{ PK: 'CALENDARS', SK: OTHER }, { PK: other('LINK'), SK: personId }];
/** The key of every call a request made, in order; a call that is not a read by key gives none. */
const keysRead = () => ddb.calls().map((call) => (call.args[0].input as { Key?: unknown }).Key);
type Sent = { Key?: { PK?: unknown }; Item?: { PK?: unknown }; ExpressionAttributeValues?: Record<string, unknown> };
/**
 * The partition keys a request sent (of a key, of an item, of a query, of each item of a
 * transaction) that belong neither to the second calendar nor to the list of the calendars: of a
 * booking, the partitions of the person it is for and no other.
 */
const strayPartitions = () =>
  ddb
    .calls()
    .flatMap((call) => {
      const input = call.args[0].input as unknown as Sent & { TransactItems?: Record<string, Sent>[] };
      return [input, ...(input.TransactItems ?? []).flatMap((item) => Object.values(item))];
    })
    .flatMap((sent) => [sent.Key?.PK, sent.Item?.PK, sent.ExpressionAttributeValues?.[':pk']])
    .filter((pk) => typeof pk === 'string' && pk !== 'CALENDARS' && !pk.startsWith(`CAL#${OTHER}#`));
/** The partitions of a person a booking for them reads and writes: their lock and their booked times. */
const ownPartitions = (personId: string) => [`PERSON#${personId}#BUSY`, `PERSON#${personId}#LOCK`];
const sorted = (values: unknown[]) => [...new Set(values.map(String))].sort();
const people = directory();
const { cognito } = people;
const ALICE_ID = '11111111-1111-4111-8111-111111111111';
const BOB_ID = '22222222-2222-4222-8222-222222222222';
const DAVE_ID = '44444444-4444-4444-8444-444444444444';
const OTHER_ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const INVITED_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const DECLINED_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const GHOST_ID = '99999999-9999-4999-8999-999999999999';
const alice = { ...claimsOf('alice'), sub: ALICE_ID };
const DAVE_USER = { userId: DAVE_ID, givenName: 'Dave', familyName: 'Verdi' };
// The people of the calendar: alice and dave are its Users; one person holds a link as
// Administrator, one is invited and has not accepted, one declined; the ghost has no link.
const LINKS: Record<string, TestLink> = {
  [ALICE_ID]: { role: 'user' },
  [DAVE_ID]: { role: 'user' },
  'sub-admin': { role: 'admin' },
  [OTHER_ADMIN_ID]: { role: 'admin' },
  [INVITED_ID]: { role: 'user', state: 'pending' },
  [DECLINED_ID]: { role: 'user', state: 'declined' },
  'sub-pending': { role: 'user', state: 'pending' },
};
const ACCOUNTS = [account(ALICE_ID, 'Alice', 'Rossi', 'alice@example.com'), account(DAVE_ID, 'Dave', 'Verdi', 'dave@example.com')];

const START = '2026-11-16T08:00:00.000Z';
const END = '2026-11-16T09:00:00.000Z';
const NOTE = 'First lesson, do not log';

async function load(timeZone = 'Europe/Rome'): Promise<Handler> {
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', timeZone);
  vi.resetModules();
  return (await import('../../../src/handlers/bookAppointment')).handler;
}

const post = (body: unknown, claims: Record<string, string> = alice, calendarId: string | null = CALENDAR_ID) =>
  handler(event(claims, undefined, typeof body === 'string' ? body : JSON.stringify(body), calendarId));

/** A stored appointment item of another User on the Monday of docs/SHARED_CALENDAR_SPEC.md AC-04. */
const apptItem = (start: string, end: string, more: object = {}) => ({
  PK: 'CAL#00000000000000000000000000#APPT',
  SK: `${start}#01M70NR5E0Q7R2C9T5XH3KD8B0`,
  userId: 'sub-bob',
  start,
  end,
  date: '2026-11-16',
  typeId: STUDIO,
  status: 'booked',
  ...more,
});

/** A booked time of a person as stored (PERSON#<id>#BUSY), in this calendar unless another is given. */
const busyItem = (personId: string, start: string, end: string, calendarId: string = CALENDAR_ID) => ({
  PK: `PERSON#${personId}#BUSY`,
  SK: `${start}#01M70NR5E0Q7R2C9T5XH3KD8B0`,
  end,
  calendarId,
});
/** Puts a person's booked times in the mocked table. */
const holds = (personId: string, ...items: object[]) => onPartition(`PERSON#${personId}#BUSY`, items);

const cancelled = (...codes: string[]) =>
  new TransactionCanceledException({ message: 'Transaction cancelled', $metadata: {}, CancellationReasons: codes.map((Code) => ({ Code })) });

beforeEach(async () => {
  reset();
  stubAccess(ddb, LINKS);
  people.reset(ACCOUNTS);
  onPartition('CAL#00000000000000000000000000#PATTERN', [patternItem(P1)]);
  handler = await load();
});
afterEach(cleanUp);

// Test names: R-… rules and AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in
// its section 18.3).
describe('bookAppointment handler', () => {
  describe('a User books for themself', () => {
    it('AC-10: 201 with the Appointment: end + 60 min, typeName, cancellableUntil, no userId and no user', async () => {
      const response = await post({ start: START, note: `  ${NOTE}  ` });
      expect(response.statusCode).toBe(201);
      const booked = bodyOf(response);
      expect(booked).toEqual({
        appointmentId: expect.stringMatching(ULID),
        start: START,
        end: END,
        date: '2026-11-16',
        typeId: STUDIO,
        typeName: 'Studio',
        note: NOTE,
        status: 'booked',
        createdAt: NOW,
        createdBy: { id: ALICE_ID, role: 'user' },
        updatedAt: NOW,
        updatedBy: { id: ALICE_ID, role: 'user' },
        cancelledAt: null,
        cancelledBy: null,
        cancelReason: null,
        replaces: null,
        replacedBy: null,
        cancellableUntil: '2026-11-15T08:00:00.000Z',
      });
      expect(Object.keys(booked)).not.toContain('userId');
      expect(Object.keys(booked)).not.toContain('version');
      // The token's sub is the owner, whose two locks are taken, whose time is booked and whose
      // link is checked; Cognito is not called.
      const items = transactions()[0]!.TransactItems!;
      expect(items.slice(0, 2).map((item) => item.Update!.Key)).toEqual([{ PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' }, { PK: `PERSON#${ALICE_ID}#LOCK`, SK: 'LOCK' }]);
      expect(items[2]!.Put!.Item!.userId).toBe(ALICE_ID);
      expect(items[2]!.Put!.Item).not.toHaveProperty('username');
      expect(items[2]!.Put!.Item!.createdBy).toEqual({ id: ALICE_ID, role: 'user' });
      expect(items[4]!.Put!.Item!.type).toBe('appointment.booked');
      expect(items[4]!.Put!.Item!.recipients).toEqual({ userId: ALICE_ID, administrator: true });
      expect(items[5]!.Put!.Item).toEqual({ PK: `PERSON#${ALICE_ID}#BUSY`, SK: `${START}#${String(booked.appointmentId)}`, end: END, calendarId: CALENDAR_ID });
      expect(items[6]!.ConditionCheck).toMatchObject({ Key: { PK: LINK_PARTITION, SK: ALICE_ID }, ConditionExpression: '#state = :accepted AND #role = :user' });
      expect(items).toHaveLength(7);
      expect(cognito.calls()).toHaveLength(0);
    });

    it('cancellableUntil follows the saved cancellation notice', async () => {
      ddb.on(GetCommand, { Key: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' } }).resolves({
        Item: { cancellationNoticeHours: 48, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null, updatedAt: NOW, updatedBy: admin },
      });
      expect(bodyOf(await post({ start: START })).cancellableUntil).toBe('2026-11-14T08:00:00.000Z');
    });

    it('accepts its own userId, and end = start + 60 min, still without reading Cognito', async () => {
      const response = await post({ start: START, end: END, userId: ALICE_ID });
      expect(response.statusCode).toBe(201);
      expect(bodyOf(response)).not.toHaveProperty('user');
      expect(cognito.calls()).toHaveLength(0);
    });

    it.each([
      ['an empty note', ''],
      ['a note of spaces', '   '],
      ['a null note', null],
    ])('stores %s as null', async (_name, note) => {
      expect(bodyOf(await post({ start: START, note })).note).toBeNull();
      expect(transactions()[0]!.TransactItems![2]!.Put!.Item!.note).toBeNull();
    });

    it('stores an absent note as null', async () => {
      expect(bodyOf(await post({ start: START })).note).toBeNull();
    });

    it('403 forbidden for a User naming someone else, before the grid and with nothing touched', async () => {
      const response = await post({ start: '2026-11-16T08:30:00.000Z', userId: BOB_ID });
      expect(response.statusCode).toBe(403);
      expect(bodyOf(response)).toEqual({ error: 'forbidden', message: 'A User can book only for themself' });
      expect(callsPastTheGate(ddb)).toHaveLength(0);
      expect(cognito.calls()).toHaveLength(0);
    });

    it('400 for 09:07 local, off the 5-minute step, with nothing touched', async () => {
      const response = await post({ start: '2026-11-16T08:07:00.000Z' });
      expect(response.statusCode).toBe(400);
      expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: start must be on a 5-minute step' });
      expect(callsPastTheGate(ddb)).toHaveLength(0);
    });

    it('AC-13: 409 outside_availability for 09:30 local, on the step but not a slot, with nothing written', async () => {
      const response = await post({ start: '2026-11-16T08:30:00.000Z' });
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'outside_availability', message: 'The time is not inside the availability' });
      expect(transactions()).toHaveLength(0);
    });

    it('400 for an end other than start + 60 min', async () => {
      expect(bodyOf(await post({ start: START, end: '2026-11-16T08:30:00.000Z' })).message).toBe('Invalid input: end must be one hour after start');
    });
  });

  describe('the Administrator books for a User', () => {
    it('AC-14: 201 for dave 09:15–10:00 local, cancellableUntil null, dave named in the answer and stored by identifier', async () => {
      const response = await post({ userId: DAVE_ID, start: '2026-11-16T08:15:00.000Z', end: END }, admin);
      expect(response.statusCode).toBe(201);
      expect(bodyOf(response)).toEqual(
        expect.objectContaining({
          user: DAVE_USER,
          start: '2026-11-16T08:15:00.000Z',
          end: END,
          createdBy: { id: 'sub-admin', role: 'admin' },
          cancellableUntil: null,
        }),
      );
      expect(Object.keys(bodyOf(response))).not.toContain('userId');
      expect(Object.keys(bodyOf(response))).not.toContain('username');
      expect(response.body).not.toContain('@example.com');
      const items = transactions()[0]!.TransactItems!;
      expect(items[2]!.Put!.Item!.userId).toBe(DAVE_ID);
      expect(items[2]!.Put!.Item).not.toHaveProperty('username');
      expect(JSON.stringify(items)).not.toContain('Verdi');
      expect(items[4]!.Put!.Item!.actor).toEqual({ id: 'sub-admin', role: 'admin' });
      expect(items[4]!.Put!.Item!.recipients).toEqual({ userId: DAVE_ID, administrator: true });
      expect(items[5]!.Put!.Item).toMatchObject({ PK: `PERSON#${DAVE_ID}#BUSY`, end: END, calendarId: CALENDAR_ID });
      expect(items[6]!.ConditionCheck!.Key).toEqual({ PK: LINK_PARTITION, SK: DAVE_ID });
    });

    it('checks the target by its link, one read after the gate’s and no call to Cognito for it; the names are read once', async () => {
      await post({ userId: DAVE_ID, start: START }, admin);
      // The gate's two reads, then the target's link.
      expect(accessReads(ddb)).toEqual([CALENDAR_KEY, { PK: LINK_PARTITION, SK: 'sub-admin' }, { PK: LINK_PARTITION, SK: DAVE_ID }]);
      expect(linkListings(ddb)).toBe(1);
      // One read of each User of the calendar, for the names of the answer.
      expect(people.reads().sort()).toEqual([ALICE_ID, DAVE_ID]);
      expect(cognito.commandCalls(AdminGetUserCommand).every((call) => call.args[0].input.UserPoolId === USER_POOL)).toBe(true);
    });

    it('a super-user books for a User as the Administrator does, and is stored as superuser, with no link of their own read', async () => {
      const response = await post({ userId: DAVE_ID, start: '2026-11-16T08:15:00.000Z', end: END }, SUPERUSER);
      expect(response.statusCode).toBe(201);
      const ROOT_ACTOR = { id: 'sub-root', role: 'superuser' };
      expect(bodyOf(response)).toEqual(expect.objectContaining({ user: DAVE_USER, createdBy: ROOT_ACTOR, updatedBy: ROOT_ACTOR, cancellableUntil: null }));
      const items = transactions()[0]!.TransactItems!;
      expect(items[2]!.Put!.Item).toMatchObject({ userId: DAVE_ID, createdBy: ROOT_ACTOR });
      expect(items[4]!.Put!.Item!.actor).toEqual(ROOT_ACTOR);
      expect(accessReads(ddb)).toEqual([CALENDAR_KEY, { PK: LINK_PARTITION, SK: DAVE_ID }]);
      expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', role: 'superuser', target: DAVE_ID, outcome: 'created', status: 201 })]);
    });

    it('a super-user has no link and so cannot book for themself: 400 without a userId', async () => {
      const response = await post({ start: START }, SUPERUSER);
      expect(response.statusCode).toBe(400);
      expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: userId' });
    });

    it('AC-46 and AC-47: 201 for dave 10:10–10:35 local, and for five minutes', async () => {
      const custom = await post({ userId: DAVE_ID, start: '2026-11-16T09:10:00.000Z', end: '2026-11-16T09:35:00.000Z' }, admin);
      expect(custom.statusCode).toBe(201);
      expect(bodyOf(custom)).toEqual(expect.objectContaining({ start: '2026-11-16T09:10:00.000Z', end: '2026-11-16T09:35:00.000Z' }));
      const shortest = await post({ userId: DAVE_ID, start: '2026-11-16T10:00:00.000Z', end: '2026-11-16T10:05:00.000Z' }, admin);
      expect(shortest.statusCode).toBe(201);
      expect(bodyOf(shortest)).toEqual(expect.objectContaining({ start: '2026-11-16T10:00:00.000Z', end: '2026-11-16T10:05:00.000Z' }));
    });

    it('400 when userId is absent, before the target is read', async () => {
      const response = await post({ start: START }, admin);
      expect(response.statusCode).toBe(400);
      expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: userId' });
      expect(cognito.calls()).toHaveLength(0);
      expect(callsPastTheGate(ddb)).toHaveLength(0);
    });

    it('400 for a start off the 5-minute grid, before the target is read', async () => {
      const response = await post({ userId: DAVE_ID, start: '2026-11-16T08:07:00.000Z' }, admin);
      expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: start must be on a 5-minute step' });
      expect(accessReads(ddb)).toHaveLength(2);
      expect(cognito.calls()).toHaveLength(0);
    });

    it.each([
      ['with no link to the calendar', GHOST_ID],
      ['whose link is the Administrator’s', OTHER_ADMIN_ID],
      ['invited, who has not accepted', INVITED_ID],
      ['who declined', DECLINED_ID],
    ])('404 user_not_found for a target %s, before the lock and without Cognito', async (_name, userId) => {
      const response = await post({ userId, start: START }, admin);
      expect(response.statusCode).toBe(404);
      expect(bodyOf(response)).toEqual({ error: 'user_not_found', message: 'No user with this identifier' });
      expect(accessReads(ddb).at(-1)).toEqual({ PK: LINK_PARTITION, SK: userId });
      expect(callsPastTheGate(ddb)).toHaveLength(0);
      expect(cognito.calls()).toHaveLength(0);
    });

    it('500 when the target’s link cannot be read, with a generic body and nothing written', async () => {
      ddb.on(GetCommand, { Key: { PK: LINK_PARTITION, SK: DAVE_ID } }).rejects(new Error('secret detail'));
      const response = await post({ userId: DAVE_ID, start: START }, admin);
      expect(response.statusCode).toBe(500);
      expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not book the appointment' });
      expect(callsPastTheGate(ddb)).toHaveLength(0);
    });

    it('500 when the names cannot be read, with a generic body and nothing booked', async () => {
      cognito.on(AdminGetUserCommand).rejects(new Error('secret detail'));
      const response = await post({ userId: DAVE_ID, start: START }, admin);
      expect(response.statusCode).toBe(500);
      expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not book the appointment' });
      expect(transactions()).toHaveLength(0);
    });

    it('AC-17, AC-18, AC-19: exempt from horizon, notice and limit', async () => {
      ddb.on(GetCommand, { Key: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' } }).resolves({
        Item: { cancellationNoticeHours: 24, minBookingNoticeHours: 720, bookingHorizonDays: 1, maxFutureAppointmentsPerUser: 1, updatedAt: NOW, updatedBy: admin },
      });
      onPartition('CAL#00000000000000000000000000#APPT', [apptItem('2026-11-16T10:00:00.000Z', '2026-11-16T11:00:00.000Z', { userId: DAVE_ID })]);
      expect((await post({ userId: DAVE_ID, start: START }, admin)).statusCode).toBe(201);
    });
  });

  describe('the rules under the lock, mapped to 409', () => {
    it('AC-11: slot_taken', async () => {
      onPartition('CAL#00000000000000000000000000#APPT', [apptItem(START, END)]);
      const response = await post({ start: START });
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'slot_taken', message: 'The time is already booked' });
      expect(transactions()).toHaveLength(0);
    });

    it('AC-15: slot_taken by the Administrator’s 09:15–10:00', async () => {
      onPartition('CAL#00000000000000000000000000#APPT', [apptItem('2026-11-16T08:15:00.000Z', END)]);
      expect(bodyOf(await post({ start: START })).error).toBe('slot_taken');
    });

    it('AC-16: outside_availability at 12:00 local', async () => {
      expect(bodyOf(await post({ start: '2026-11-16T11:00:00.000Z' }))).toEqual({ error: 'outside_availability', message: 'The time is not inside the availability' });
    });

    it('AC-17: booking_beyond_horizon with a horizon of 7', async () => {
      ddb.on(GetCommand, { Key: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' } }).resolves({
        Item: { cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 7, maxFutureAppointmentsPerUser: null, updatedAt: NOW, updatedBy: admin },
      });
      const response = await post({ start: '2026-11-23T08:00:00.000Z' });
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response).error).toBe('booking_beyond_horizon');
    });

    it('AC-18: booking_notice_too_short with a notice of 48 h at 2026-11-15T10:00 local', async () => {
      vi.setSystemTime(new Date('2026-11-15T09:00:00.000Z'));
      ddb.on(GetCommand, { Key: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' } }).resolves({
        Item: { cancellationNoticeHours: 24, minBookingNoticeHours: 48, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null, updatedAt: NOW, updatedBy: admin },
      });
      expect(bodyOf(await post({ start: START }))).toEqual({ error: 'booking_notice_too_short', message: 'Not enough notice before the start' });
    });

    it('AC-19: appointment_limit_reached with a limit of 1', async () => {
      ddb.on(GetCommand, { Key: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' } }).resolves({
        Item: { cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: 1, updatedAt: NOW, updatedBy: admin },
      });
      onPartition('CAL#00000000000000000000000000#APPT', [apptItem('2026-11-16T10:00:00.000Z', '2026-11-16T11:00:00.000Z', { userId: ALICE_ID })]);
      expect(bodyOf(await post({ start: START })).error).toBe('appointment_limit_reached');
    });

    it('R-BOOK-03: a start in the past is booking_in_past, also for the Administrator', async () => {
      const response = await post({ userId: DAVE_ID, start: '2026-11-09T08:00:00.000Z' }, admin);
      expect(bodyOf(response)).toEqual({ error: 'booking_in_past', message: 'The start is not in the future' });
    });

    it('AC-34: the first transaction loses the lock, the re-read finds the slot taken: 409 slot_taken', async () => {
      ddb
        .on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CAL#00000000000000000000000000#APPT' } })
        .resolvesOnce({ Items: [] })
        .resolves({ Items: [apptItem(START, END)] });
      ddb.on(TransactWriteCommand).rejectsOnce(lockBusy());
      const pending = post({ start: START });
      await vi.runAllTimersAsync();
      const response = await pending;
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response).error).toBe('slot_taken');
      expect(transactions()).toHaveLength(1);
      expect(logLines()).toEqual([expect.objectContaining({ outcome: 'conflict', status: 409, lockAttempts: 2 })]);
    });

    it('a User removed between the reads and the write: the link’s check answers 404 user_not_found, without a retry', async () => {
      ddb.on(TransactWriteCommand).rejects(cancelled('None', 'None', 'None', 'None', 'None', 'None', 'ConditionalCheckFailed'));
      const response = await post({ start: START });
      expect(response.statusCode).toBe(404);
      expect(bodyOf(response)).toEqual({ error: 'user_not_found', message: 'No user with this identifier' });
      expect(transactions()).toHaveLength(1);
      // The same answer as the Administrator's target found missing before the lock.
      ddb.on(TransactWriteCommand).resolves({});
      expect((await post({ userId: GHOST_ID, start: START }, admin)).body).toBe(response.body);
    });

    it('the person’s lock lost once: the booking is tried again and written', async () => {
      ddb.on(TransactWriteCommand).rejectsOnce(cancelled('None', 'ConditionalCheckFailed')).resolves({});
      const pending = post({ start: START });
      await vi.runAllTimersAsync();
      expect((await pending).statusCode).toBe(201);
      expect(logLines()).toEqual([expect.objectContaining({ outcome: 'created', lockAttempts: 2 })]);
    });

    it('409 concurrent_update when the lock stays busy', async () => {
      ddb.on(TransactWriteCommand).rejects(lockBusy());
      const pending = post({ start: START });
      await vi.runAllTimersAsync();
      const response = await pending;
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'concurrent_update', message: 'The calendar is busy; try again' });
    });

    it('500 with a generic body when DynamoDB fails', async () => {
      ddb.on(TransactWriteCommand).rejects(new Error('secret detail'));
      const response = await post({ start: START });
      expect(response.statusCode).toBe(500);
      expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not book the appointment' });
    });
  });

  describe('the body (400)', () => {
    it.each([
      { name: 'no body', raw: undefined, code: 'invalid_json', fields: undefined },
      { name: 'malformed JSON', raw: '{"start":', code: 'invalid_json', fields: undefined },
      { name: 'an unknown field (.strict())', raw: JSON.stringify({ start: START, typeId: STUDIO }), code: 'invalid_request', fields: 'typeId' },
      { name: 'a missing start', raw: JSON.stringify({ note: 'x' }), code: 'invalid_request', fields: 'start' },
      { name: 'an instant not in the exact form', raw: JSON.stringify({ start: '2026-11-16T08:00:00Z' }), code: 'invalid_request', fields: 'start' },
      { name: 'an instant with seconds', raw: JSON.stringify({ start: '2026-11-16T08:00:30.000Z' }), code: 'invalid_request', fields: 'start' },
      { name: 'end not after start', raw: JSON.stringify({ start: START, end: START }), code: 'invalid_request', fields: 'end' },
      { name: 'a note of 501 UTF-16 units', raw: JSON.stringify({ start: START, note: 'a'.repeat(499) + '😀' }), code: 'invalid_request', fields: 'note' },
      { name: 'a control character in the note', raw: JSON.stringify({ start: START, note: 'tab\there' }), code: 'invalid_request', fields: 'note' },
      { name: 'a userId that is not a UUID', raw: JSON.stringify({ start: START, userId: 'sub-alice' }), code: 'invalid_request', fields: 'userId' },
      { name: 'a userId in upper case', raw: JSON.stringify({ start: START, userId: DAVE_ID.replace(/4/g, 'A') }), code: 'invalid_request', fields: 'userId' },
      { name: 'a username, which the body does not take', raw: JSON.stringify({ start: START, username: 'alice' }), code: 'invalid_request', fields: 'username' },
    ])('answers 400 $code and touches nothing for $name', async ({ raw, code, fields }) => {
      const response = await handler(event(alice, undefined, raw));
      expect(response.statusCode).toBe(400);
      expect(bodyOf(response).error).toBe(code);
      if (fields) expect(bodyOf(response).message).toBe(`Invalid input: ${fields}`);
      expect(callsPastTheGate(ddb)).toHaveLength(0);
    });

    it('accepts a note of exactly 500 UTF-16 units, with a line feed', async () => {
      const note = 'a'.repeat(497) + '\n😀';
      expect(note.length).toBe(500);
      expect(bodyOf(await post({ start: START, note })).note).toBe(note);
    });
  });

  describe('role and configuration', () => {
    it('404 calendar_not_found for somebody with no link, or with a link not accepted, with nothing touched', async () => {
      for (const claims of [claimsOf('carol'), PENDING]) {
        const response = await post({ start: START }, claims);
        expect(response.statusCode).toBe(404);
        expect(bodyOf(response)).toEqual(NO_CALENDAR);
      }
      expect(callsPastTheGate(ddb)).toHaveLength(0);
      expect(cognito.calls()).toHaveLength(0);
      expect(logLines()[0]).toMatchObject({ userId: 'sub-carol', calendarId: '00000000000000000000000000', outcome: 'not_found', status: 404 });
      expect(logLines()[0]).not.toHaveProperty('role');
    });

    it('the gate comes before the body: a bad body from somebody with no link is 404, not 400', async () => {
      expect((await post('{bad', claimsOf('carol'))).statusCode).toBe(404);
    });

    it('500 internal_error, with nothing touched, when the gate cannot read the calendar', async () => {
      failAccess(ddb, new Error('gate down'));
      const response = await post({ start: START });
      expect(response.statusCode).toBe(500);
      expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
      expect(callsPastTheGate(ddb)).toHaveLength(0);
      expect(logLines()[0]).toMatchObject({ level: 'error', userId: ALICE_ID, outcome: 'error', reason: { name: 'Error', message: 'gate down' } });
    });

    it('401 without an authorizer context', async () => {
      expect((await handler(event(undefined, undefined, JSON.stringify({ start: START })))).statusCode).toBe(401);
      expect(ddb.calls()).toHaveLength(0);
    });

    it.each(['admin', 'alice', 'carol'])('500 to every caller (%s) when the time zone is invalid', async (who) => {
      handler = await load('Not/AZone');
      const response = await post({ start: START }, claimsOf(who));
      expect(response.statusCode).toBe(500);
      expect(bodyOf(response).message).toBe('The calendar is not configured');
      expect(ddb.calls()).toHaveLength(0);
    });
  });
});

// Test names: AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in its section
// 18.3).
describe('bookAppointment handler logging (AC-36)', () => {
  it('a User’s booking: one info line with their identifier, the appointmentId and the lock attempts; no note or body', async () => {
    const response = await post({ start: START, note: NOTE });
    expect(logLines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'info',
        requestId: 'req-1',
        route: ROUTE,
        userId: ALICE_ID,
        calendarId: '00000000000000000000000000',
        role: 'user',
        lockAttempts: 1,
        appointmentId: bodyOf(response).appointmentId,
        outcome: 'created',
        status: 201,
        durationMs: expect.any(Number),
      },
    ]);
    const all = output.join('');
    expect(all).not.toContain(NOTE);
    expect(all).not.toContain(START);
  });

  it('the Administrator’s booking names the target by identifier, never by name or address', async () => {
    await post({ userId: DAVE_ID, start: START, note: NOTE }, admin);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-admin', role: 'admin', target: DAVE_ID, outcome: 'created', status: 201 })]);
    for (const secret of [NOTE, 'dave', 'Dave', 'Verdi', '@example.com']) expect(output.join('')).not.toContain(secret);
  });

  it('a refusal is logged as a conflict, without its message, and without an appointmentId', async () => {
    onPartition('CAL#00000000000000000000000000#APPT', [apptItem(START, END)]);
    await post({ start: START, note: NOTE });
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'conflict', status: 409, lockAttempts: 1 })]);
    expect(logLines()[0]).not.toHaveProperty('appointmentId');
    expect(output.join('')).not.toContain('already booked');
  });

  it('a rejected body is not echoed', async () => {
    await post({ start: START, secretField: 'do-not-log-me', note: NOTE });
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'invalid_request', status: 400 })]);
    expect(output.join('')).not.toContain('do-not-log-me');
    expect(output.join('')).not.toContain(NOTE);
  });

  it('a busy lock with 3 attempts, a DynamoDB failure, a Cognito failure and a failed read of the target at error level', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    const pending = post({ start: START });
    await vi.runAllTimersAsync();
    await pending;
    ddb.on(TransactWriteCommand).rejects(new Error('network down'));
    await post({ start: START });
    cognito.on(AdminGetUserCommand).rejects(new Error('cognito down'));
    await post({ userId: DAVE_ID, start: START }, admin);
    ddb.on(GetCommand, { Key: { PK: LINK_PARTITION, SK: DAVE_ID } }).rejects(new Error('table down'));
    await post({ userId: DAVE_ID, start: START }, admin);
    expect(logLines()).toEqual([
      expect.objectContaining({ outcome: 'conflict', status: 409, lockAttempts: 3 }),
      expect.objectContaining({ level: 'error', status: 500, reason: { name: 'Error', message: 'network down' } }),
      expect.objectContaining({ level: 'error', status: 500, target: DAVE_ID, reason: { name: 'Error', message: 'cognito down' } }),
      expect.objectContaining({ level: 'error', status: 500, target: DAVE_ID, reason: { name: 'Error', message: 'table down' } }),
    ]);
  });

  it('the 404 of the link’s check and the target’s 404 are logged with their outcome', async () => {
    ddb.on(TransactWriteCommand).rejects(cancelled('None', 'None', 'None', 'None', 'None', 'None', 'ConditionalCheckFailed'));
    await post({ start: START });
    await post({ userId: GHOST_ID, start: START }, admin);
    await post({ userId: OTHER_ADMIN_ID, start: START }, admin);
    expect(logLines()).toEqual([
      expect.objectContaining({ outcome: 'not_found', status: 404, lockAttempts: 1 }),
      expect.objectContaining({ outcome: 'not_found', status: 404, target: GHOST_ID }),
      expect.objectContaining({ outcome: 'not_found', status: 404, target: OTHER_ADMIN_ID }),
    ]);
  });
});

// The Studio of docs/SHARED_CALENDAR_SPEC.md AC-04 with a capacity of 2; bob and carol hold
// 09:00 local in it.
const studioHolds = (capacity: number) => onPartition('CAL#00000000000000000000000000#TYPE', [{ ...typeItems[0]!, capacity }, typeItems[1]!]);
const carolItem = (start: string, end: string) => apptItem(start, end, { SK: `${start}#01M70NR5E0Q7R2C9T5XH3KD8C0`, userId: 'sub-carol' });

// Test names: R-… rules and AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in
// its section 18.3).
describe('bookAppointment handler: the capacity (R-BOOK-07, R-BOOK-12, R-BOOK-13)', () => {
  it('AC-37: a User books a slot that holds another person, in a capacity of 2: 201', async () => {
    studioHolds(2);
    onPartition('CAL#00000000000000000000000000#APPT', [apptItem(START, END)]);
    expect((await post({ start: START })).statusCode).toBe(201);
  });

  it('AC-38: the slot full: 409 slot_taken, nothing written', async () => {
    studioHolds(2);
    onPartition('CAL#00000000000000000000000000#APPT', [apptItem(START, END), carolItem(START, END)]);
    const response = await post({ start: START });
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({ error: 'slot_taken', message: 'The time is already booked' });
    expect(transactions()).toHaveLength(0);
  });

  it('AC-39: the Administrator: 409 slot_taken without overbook, 201 with overbook: true; nothing about the force is stored (D31)', async () => {
    studioHolds(2);
    onPartition('CAL#00000000000000000000000000#APPT', [apptItem(START, END), carolItem(START, END)]);
    expect(bodyOf(await post({ userId: DAVE_ID, start: START }, admin)).error).toBe('slot_taken');
    expect(bodyOf(await post({ userId: DAVE_ID, start: START, overbook: false }, admin)).error).toBe('slot_taken');
    const forced = await post({ userId: DAVE_ID, start: START, overbook: true }, admin);
    expect(forced.statusCode).toBe(201);
    expect(bodyOf(forced)).not.toHaveProperty('overbook');
    const items = transactions()[0]!.TransactItems!;
    expect(items[2]!.Put!.Item).not.toHaveProperty('overbook');
    expect(items[4]!.Put!.Item!.type).toBe('appointment.booked');
  });

  it('AC-40: the Administrator booking a User at a time the User holds: 409 user_busy, also with overbook: true', async () => {
    studioHolds(2);
    onPartition('CAL#00000000000000000000000000#APPT', [apptItem(START, END, { userId: DAVE_ID })]);
    holds(DAVE_ID, busyItem(DAVE_ID, START, END));
    for (const overbook of [undefined, true]) {
      const response = await post({ userId: DAVE_ID, start: START, overbook }, admin);
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'user_busy', message: 'The User already has an appointment at this time' });
    }
    expect(transactions()).toHaveLength(0);
  });

  it('R-BOOK-12: a User booking over their own appointment: 409 user_busy', async () => {
    onPartition('CAL#00000000000000000000000000#APPT', [apptItem('2026-11-16T08:30:00.000Z', END, { userId: ALICE_ID })]);
    holds(ALICE_ID, busyItem(ALICE_ID, '2026-11-16T08:30:00.000Z', END));
    expect(bodyOf(await post({ start: START }))).toEqual({ error: 'user_busy', message: 'The User already has an appointment at this time' });
  });

  // docs/MULTI_CALENDAR_ARCHITECTURE.md section 6.2: the refusal tells nothing of another calendar.
  it.each([
    ['a User booking for themself', () => post({ start: START })],
    ['the Administrator booking the User', () => post({ userId: ALICE_ID, start: START }, admin)],
    ['the Administrator forcing the booking', () => post({ userId: ALICE_ID, start: START, overbook: true }, admin)],
  ])('user_busy answers the same, byte for byte, whether the appointment in the way is in this calendar or in another (%s)', async (_name, ask) => {
    // In this calendar: the appointment and its booked time.
    onPartition('CAL#00000000000000000000000000#APPT', [apptItem(START, END, { userId: ALICE_ID })]);
    holds(ALICE_ID, busyItem(ALICE_ID, START, END));
    const here = await ask();
    // In another calendar: this one holds nothing at that time, the person's booked time alone.
    onPartition('CAL#00000000000000000000000000#APPT', []);
    holds(ALICE_ID, busyItem(ALICE_ID, START, END, OTHER));
    const elsewhere = await ask();
    expect(here.statusCode).toBe(409);
    expect(here.body).toBe(JSON.stringify({ error: 'user_busy', message: 'The User already has an appointment at this time' }));
    expect(elsewhere.statusCode).toBe(here.statusCode);
    expect(elsewhere.headers).toEqual(here.headers);
    expect(elsewhere.body).toBe(here.body);
    expect(elsewhere.body).not.toContain(OTHER);
    expect(transactions()).toHaveLength(0);
    // The log lines of the two differ in nothing but the time taken.
    const lines = logLines().map(({ timestamp: _t, durationMs: _d, ...rest }) => rest);
    expect(lines[1]).toEqual(lines[0]);
    expect(output.join('')).not.toContain(OTHER);
  });

  it('reads the booked times of the person the appointment is for, from 24 h before now, with a consistent read', async () => {
    await post({ userId: DAVE_ID, start: START }, admin);
    const reads = ddb.commandCalls(QueryCommand).map((call) => call.args[0].input).filter((input) => String(input.ExpressionAttributeValues?.[':pk']).startsWith('PERSON#'));
    expect(reads).toHaveLength(1);
    expect(reads[0]).toMatchObject({ ConsistentRead: true, ExpressionAttributeValues: { ':pk': `PERSON#${DAVE_ID}#BUSY`, ':from': '2026-11-09T09:00:00.000Z' } });
  });

  it('AC-41: a User sending overbook: true is 403 forbidden, before the grid and with nothing touched', async () => {
    const response = await post({ start: '2026-11-16T08:30:00.000Z', overbook: true });
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual({ error: 'forbidden', message: 'Only the Administrator can book over the capacity' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'forbidden', status: 403, userId: ALICE_ID })]);
  });

  it('R-BOOK-13 after R-BOOK-01: a User naming someone else with overbook: true gets the naming’s 403', async () => {
    expect(bodyOf(await post({ start: START, userId: BOB_ID, overbook: true }))).toEqual({ error: 'forbidden', message: 'A User can book only for themself' });
  });

  it('a User sending overbook: false books as without it', async () => {
    expect((await post({ start: START, overbook: false })).statusCode).toBe(201);
  });

  it('400 for an overbook that is not a boolean', async () => {
    const response = await post({ start: START, overbook: 'true' });
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toBe('invalid_request');
  });
});

describe('bookAppointment handler, the calendar of the path', () => {
  // The second calendar: bruno its Administrator, carla its User. Alice and dave are Users of the
  // first calendar only.
  const CARLA_ID = '33333333-3333-4333-8333-333333333333';
  const bruno = claimsOf('bruno');
  const carla = { ...claimsOf('carla'), sub: CARLA_ID };
  beforeEach(() => {
    stubOther({ 'sub-bruno': { role: 'admin' }, [CARLA_ID]: { role: 'user' } });
    people.reset([...ACCOUNTS, account(CARLA_ID, 'Carla', 'Neri', 'carla@example.com')]);
    onPartition(other('TYPE'), inOther('TYPE', typeItems));
    onPartition(other('PATTERN'), inOther('PATTERN', [patternItem(P1)]));
  });

  it.each([
    ['a path that names no calendar', null],
    ['a calendar that is not an identifier', 'not-a-calendar'],
  ])('answers 400 invalid_request for %s, reading nothing', async (_case, calendarId) => {
    const response = await post({ start: START }, alice, calendarId);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
    expect(ddb.calls()).toHaveLength(0);
    expect(cognito.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: ALICE_ID, outcome: 'invalid_request', status: 400 })]);
    expect(logLines()[0]).not.toHaveProperty('calendarId');
  });

  it('asks the gate for the calendar of the path: 404 calendar_not_found to a User of another calendar, before the body is read', async () => {
    const response = await post('not json', alice, OTHER);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(keysRead()).toEqual(otherGate(ALICE_ID));
    expect(cognito.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ userId: ALICE_ID, calendarId: OTHER, outcome: 'not_found', status: 404 })]);

    ddb.resetHistory();
    expect(bodyOf(await post('not json', carla))).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('a User books on the calendar of the path: only its partitions are read and written, and the log line names it', async () => {
    const response = await post({ start: START }, carla, OTHER);
    expect(response.statusCode).toBe(201);
    const { appointmentId } = bodyOf(response);
    const items = transactions()[0]!.TransactItems!;
    expect(items[2]!.Put!.Item).toMatchObject({ PK: other('APPT'), SK: `${START}#${String(appointmentId)}`, userId: CARLA_ID });
    expect(items[3]!.Put!.Item).toMatchObject({ PK: other(`APPTID#${String(appointmentId)}`) });
    expect(sorted(strayPartitions())).toEqual(ownPartitions(CARLA_ID));
    expect(logLines()).toEqual([expect.objectContaining({ userId: CARLA_ID, calendarId: OTHER, role: 'user', appointmentId, outcome: 'created', status: 201 })]);
  });

  it('the Administrator’s target is looked for in the calendar of the path: an accepted User of another calendar only is 404 user_not_found', async () => {
    const response = await post({ userId: ALICE_ID, start: START }, bruno, OTHER);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual({ error: 'user_not_found', message: 'No user with this identifier' });
    expect(keysRead()).toEqual([...otherGate('sub-bruno'), { PK: other('LINK'), SK: ALICE_ID }]);
    expect(cognito.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-bruno', calendarId: OTHER, role: 'admin', target: ALICE_ID, outcome: 'not_found', status: 404 })]);
  });

  it('the Administrator books for a User of the calendar of the path, and the names read are those of its Users alone', async () => {
    const response = await post({ userId: CARLA_ID, start: START }, bruno, OTHER);
    expect(response.statusCode).toBe(201);
    expect(bodyOf(response)).toMatchObject({ user: { userId: CARLA_ID, givenName: 'Carla', familyName: 'Neri' } });
    expect(people.reads()).toEqual([CARLA_ID]);
    expect(transactions()[0]!.TransactItems![2]!.Put!.Item).toMatchObject({ PK: other('APPT'), userId: CARLA_ID, createdBy: { id: 'sub-bruno', role: 'admin' } });
    expect(sorted(strayPartitions())).toEqual(ownPartitions(CARLA_ID));
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-bruno', calendarId: OTHER, role: 'admin', target: CARLA_ID, outcome: 'created', status: 201 })]);
  });
});
