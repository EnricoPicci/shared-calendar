import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import {
  AC21_NOW,
  accessReads,
  admin,
  APPT_ID,
  bodyOf,
  BOOKED_AT,
  CALENDAR_KEY,
  callsPastTheGate,
  claimsOf,
  cleanUp,
  END,
  eventAt,
  failAccess,
  harness,
  linkListings,
  linksWithout,
  lockBusy,
  NO_CALENDAR,
  NOTE,
  NOW,
  P1,
  patternItem,
  PENDING,
  START,
  storeAppointment,
  storedItem,
  stubAccess,
  STUDIO,
  SUPERUSER,
  ULID,
} from './appointmentFixtures';
import { typeItems } from './patternFixtures';
import { ALICE_USER, directory } from './peopleFixtures';
import { CALENDAR_ID, calendarItem, LINK_PARTITION, linkItem, type TestLink } from './accessFixtures';

type Handler = typeof import('../../../src/handlers/changeAppointment').handler;
let handler: Handler;

// Changing an appointment (docs/SHARED_CALENDAR_SPEC.md section 8.4; docs/SHARED_CALENDAR_SPEC.md
// section 11.1, route 20): the scenarios docs/SHARED_CALENDAR_SPEC.md AC-22, AC-23 and AC-24 on the
// dates of docs/SHARED_CALENDAR_SPEC.md section 18.3: Europe/Rome, the pattern of
// docs/SHARED_CALENDAR_SPEC.md AC-04 (Mon 08:00–12:00 Studio), alice holds Monday 2026-11-16
// 09:00–10:00 local (08:00Z–09:00Z). Now is 2026-11-10T09:00Z (enough notice) unless a test says
// otherwise; the notice tests use the now of docs/SHARED_CALENDAR_SPEC.md AC-21.
const ROUTE = 'POST /calendars/{calendarId}/appointments/{appointmentId}/change';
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
 * change, the lock and the booked times of the appointment's User and no other.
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
const people = directory();
const alice = claimsOf('alice');
const bob = claimsOf('bob');
const H1000 = '2026-11-16T09:00:00.000Z';
const H1030 = '2026-11-16T09:30:00.000Z';
const H1100 = '2026-11-16T10:00:00.000Z';
const ALICE_ACTOR = { id: 'sub-alice', role: 'user' };
const ADMIN_ACTOR = { id: 'sub-admin', role: 'admin' };

async function load(timeZone = 'Europe/Rome'): Promise<Handler> {
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', timeZone);
  vi.resetModules();
  return (await import('../../../src/handlers/changeAppointment')).handler;
}
// `appointmentId` null: a path without the appointment's id.
const post = (body: unknown, claims: Record<string, string> | undefined = alice, appointmentId: string | null = APPT_ID, calendarId: string | null = CALENDAR_ID) =>
  handler(event(claims, appointmentId === null ? undefined : { appointmentId }, typeof body === 'string' ? body : JSON.stringify(body), calendarId));
const at = (instant: string) => vi.setSystemTime(new Date(instant));
const settingsItem = (more: object) => ({
  Item: { cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null, updatedAt: BOOKED_AT, updatedBy: ADMIN_ACTOR, ...more },
});
const withSettings = (more: object) => ddb.on(GetCommand, { Key: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' } }).resolves(settingsItem(more));
/** A booked time of a person as stored (PERSON#<id>#BUSY), in this calendar unless another is given. */
const busyItem = (personId: string, start: string, end: string, appointmentId: string, calendarId: string = CALENDAR_ID) => ({
  PK: `PERSON#${personId}#BUSY`,
  SK: `${start}#${appointmentId}`,
  end,
  calendarId,
});
/** Alice's booked time for the appointment the tests change. */
const ALICE_BUSY = busyItem('sub-alice', START, END, APPT_ID);
/** The identifier of another appointment of alice's, the one in the way. */
const OTHER_APPT = '01M70NR5E0Q7R2C9T5XH3KD8B0';
const sorted = (values: unknown[]) => [...new Set(values.map(String))].sort();
const bobAt = (start: string, end: string) => ({ ...storedItem(), SK: `${start}#01M70NR5E0Q7R2C9T5XH3KD8B0`, userId: 'sub-bob', start, end });

beforeEach(async () => {
  reset();
  people.reset();
  onPartition('CAL#00000000000000000000000000#PATTERN', [patternItem(P1)]);
  onPartition('CAL#00000000000000000000000000#APPT', [storedItem()]);
  onPartition('PERSON#sub-alice#BUSY', [ALICE_BUSY]);
  storeAppointment(ddb);
  handler = await load();
});
afterEach(cleanUp);

// Test names: R-… rules and AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in
// its section 18.3).
describe('changeAppointment handler', () => {
  it('AC-22: alice moves 09:00 to 10:00: 201 { cancelled, booked }, cancellableUntil per status, no userId, user or version, no read of Cognito', async () => {
    const response = await post({ start: H1000 });
    expect(response.statusCode).toBe(201);
    const body = bodyOf(response) as Record<string, Record<string, unknown>>;
    expect(Object.keys(body)).toEqual(['cancelled', 'booked']);
    const newId = body.booked!.appointmentId as string;
    expect(newId).toMatch(ULID);
    expect(body.cancelled).toEqual({
      appointmentId: APPT_ID,
      start: START,
      end: END,
      date: '2026-11-16',
      typeId: STUDIO,
      typeName: 'Studio',
      note: NOTE,
      status: 'cancelled',
      createdAt: BOOKED_AT,
      createdBy: ALICE_ACTOR,
      updatedAt: NOW,
      updatedBy: ALICE_ACTOR,
      cancelledAt: NOW,
      cancelledBy: ALICE_ACTOR,
      cancelReason: 'changed',
      replaces: null,
      replacedBy: newId,
      cancellableUntil: null,
    });
    expect(body.booked).toEqual({
      appointmentId: newId,
      start: H1000,
      end: H1100,
      date: '2026-11-16',
      typeId: STUDIO,
      typeName: 'Studio',
      note: NOTE,
      status: 'booked',
      createdAt: NOW,
      createdBy: ALICE_ACTOR,
      updatedAt: NOW,
      updatedBy: ALICE_ACTOR,
      cancelledAt: null,
      cancelledBy: null,
      cancelReason: null,
      replaces: APPT_ID,
      replacedBy: null,
      cancellableUntil: '2026-11-15T09:00:00.000Z',
    });
    for (const side of [body.cancelled!, body.booked!]) {
      expect(Object.keys(side)).not.toContain('userId');
      expect(Object.keys(side)).not.toContain('version');
    }
    expect(people.cognito.calls()).toHaveLength(0);
    const items = transactions()[0]!.TransactItems!;
    // The two locks, the old appointment, the new one and its pointer, the event, the old booked
    // time deleted and the new one put, and the check of the User's link.
    expect(items).toHaveLength(9);
    expect(items.slice(0, 2).map((item) => item.Update!.Key)).toEqual([{ PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' }, { PK: 'PERSON#sub-alice#LOCK', SK: 'LOCK' }]);
    expect(items[5]!.Put!.Item).toMatchObject({ type: 'appointment.changed', appointment: { appointmentId: newId }, previous: { appointmentId: APPT_ID, replacedBy: newId } });
    expect(items[6]!.Delete!.Key).toEqual({ PK: 'PERSON#sub-alice#BUSY', SK: `${START}#${APPT_ID}` });
    expect(items[7]!.Put!.Item).toEqual({ PK: 'PERSON#sub-alice#BUSY', SK: `${H1000}#${newId}`, end: H1100, calendarId: CALENDAR_ID });
    expect(items[8]!.ConditionCheck).toMatchObject({ Key: { PK: LINK_PARTITION, SK: 'sub-alice' }, ConditionExpression: '#state = :accepted AND #role = :user' });
  });

  it('the log line: the caller’s identifier, both ids, outcome, attempts; no note, no body, nothing of the owner', async () => {
    const response = await post({ start: H1000, note: 'a new private note' });
    const newId = (bodyOf(response).booked as Record<string, unknown>).appointmentId;
    expect(logLines()).toEqual([
      {
        level: 'info',
        requestId: 'req-1',
        route: ROUTE,
        userId: 'sub-alice',
        calendarId: '00000000000000000000000000',
        role: 'user',
        appointmentId: APPT_ID,
        lockAttempts: 1,
        newAppointmentId: newId,
        outcome: 'changed',
        status: 201,
        durationMs: expect.any(Number),
        timestamp: NOW,
      },
    ]);
    for (const secret of [NOTE, 'a new private note', H1000]) expect(output.join('')).not.toContain(secret);

    output.length = 0;
    await post({ start: H1000, note: 'a new private note' }, admin);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-admin', role: 'admin', appointmentId: APPT_ID, outcome: 'changed' })]);
    for (const secret of [NOTE, 'a new private note', 'sub-alice', 'Alice', 'Rossi', '@example.com', H1000]) expect(output.join('')).not.toContain(secret);
  });

  it('AC-23: 10:00 taken by bob: 409 slot_taken, nothing written', async () => {
    onPartition('CAL#00000000000000000000000000#APPT', [storedItem(), bobAt(H1000, H1100)]);
    const response = await post({ start: H1000 });
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({ error: 'slot_taken', message: 'The time is already booked' });
    expect(transactions()).toHaveLength(0);
    expect(logLines()[0]).toMatchObject({ outcome: 'conflict', status: 409, appointmentId: APPT_ID, lockAttempts: 1 });
    expect(logLines()[0]).not.toHaveProperty('newAppointmentId');
  });

  it('AC-24: the Administrator changes 09:00–10:00 to 09:00–10:30: 201, cancellableUntil null and the User on both, the names read once', async () => {
    const response = await post({ start: START, end: H1030 }, admin);
    expect(response.statusCode).toBe(201);
    const { cancelled, booked } = bodyOf(response) as Record<string, Record<string, unknown>>;
    expect(booked).toMatchObject({ user: ALICE_USER, start: START, end: H1030, createdBy: ADMIN_ACTOR, cancellableUntil: null });
    expect(cancelled).toMatchObject({ user: ALICE_USER, cancelledBy: ADMIN_ACTOR, cancelReason: 'changed', cancellableUntil: null });
    expect(linkListings(ddb)).toBe(1);
    expect(people.reads().sort()).toEqual(['sub-alice', 'sub-bob']);
  });

  it('a super-user changes it as the Administrator does, off the hourly grid, and is stored as superuser, with no link read', async () => {
    const response = await post({ start: START, end: H1030 }, SUPERUSER);
    expect(response.statusCode).toBe(201);
    const ROOT_ACTOR = { id: 'sub-root', role: 'superuser' };
    const { cancelled, booked } = bodyOf(response) as Record<string, Record<string, unknown>>;
    expect(booked).toMatchObject({ user: ALICE_USER, start: START, end: H1030, createdBy: ROOT_ACTOR, updatedBy: ROOT_ACTOR, cancellableUntil: null });
    expect(cancelled).toMatchObject({ user: ALICE_USER, cancelledBy: ROOT_ACTOR, cancelReason: 'changed', cancellableUntil: null });
    expect(transactions()[0]!.TransactItems![5]!.Put!.Item).toMatchObject({ type: 'appointment.changed', actor: ROOT_ACTOR });
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', role: 'superuser', outcome: 'changed' })]);
  });

  it('the Administrator changes the appointment of somebody no longer a User of the calendar: `user: null` on both', async () => {
    stubAccess(ddb, linksWithout('sub-alice'));
    const { cancelled, booked } = bodyOf(await post({ start: H1000 }, admin)) as Record<string, Record<string, unknown>>;
    expect(cancelled).toHaveProperty('user', null);
    expect(booked).toHaveProperty('user', null);
    expect(people.reads()).toEqual(['sub-bob']);
  });

  it('the Administrator changes the appointment of an account no longer in the directory: `user: null` on both', async () => {
    people.reset([]);
    const { cancelled, booked } = bodyOf(await post({ start: H1000 }, admin)) as Record<string, Record<string, unknown>>;
    expect(cancelled).toHaveProperty('user', null);
    expect(booked).toHaveProperty('user', null);
  });

  it('the Administrator’s end absent is start + 60 min, not the old duration', async () => {
    storeAppointment(ddb, storedItem({ end: H1030 }));
    const response = await post({ start: H1000 }, admin);
    expect((bodyOf(response).booked as Record<string, unknown>).end).toBe(H1100);
  });

  describe('R-CHG-03: the note', () => {
    const noteOf = async (body: object) => ((bodyOf(await post(body)).booked as Record<string, unknown>).note);

    it('absent keeps the old note', async () => {
      expect(await noteOf({ start: H1000 })).toBe(NOTE);
    });

    it('null clears it', async () => {
      expect(await noteOf({ start: H1000, note: null })).toBeNull();
    });

    it('a string is trimmed; an empty one is null', async () => {
      expect(await noteOf({ start: H1000, note: '  bring shoes  ' })).toBe('bring shoes');
      expect(await noteOf({ start: H1000, note: '   ' })).toBeNull();
    });
  });

  describe('the old appointment', () => {
    it('the notice: alice at 09:01 the day before is 403 cancellation_notice_too_short; the Administrator 201', async () => {
      at(AC21_NOW);
      const response = await post({ start: H1000 });
      expect(response.statusCode).toBe(403);
      expect(bodyOf(response)).toEqual({ error: 'cancellation_notice_too_short', message: 'Too late to change this appointment' });
      expect(logLines()[0]).toMatchObject({ outcome: 'too_late', status: 403 });
      expect(transactions()).toHaveLength(0);
      expect((await post({ start: H1000 }, admin)).statusCode).toBe(201);
    });

    it('bob changing alice’s appointment is 404 appointment_not_found; an unknown id too', async () => {
      const response = await post({ start: H1000 }, bob);
      expect(response.statusCode).toBe(404);
      expect(bodyOf(response)).toEqual({ error: 'appointment_not_found', message: 'No appointment with this id' });
      ddb.on(GetCommand, { Key: { PK: `CAL#00000000000000000000000000#APPTID#${APPT_ID}`, SK: 'APPTID' } }).resolves({});
      expect((await post({ start: H1000 }, admin)).statusCode).toBe(404);
    });

    it('an already changed appointment is 409 appointment_not_active', async () => {
      storeAppointment(ddb, storedItem({ status: 'cancelled', cancelReason: 'changed', replacedBy: '01M70NR5E0Q7R2C9T5XH3KD8NW' }));
      const response = await post({ start: H1000 });
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toEqual({ error: 'appointment_not_active', message: 'The appointment is cancelled or has ended' });
    });

    it('an ended appointment is 409 for the Administrator', async () => {
      at(END);
      expect(bodyOf(await post({ start: '2026-11-23T08:00:00.000Z' }, admin))).toMatchObject({ error: 'appointment_not_active' });
    });
  });

  describe('the new appointment: the booking rules', () => {
    it('booking_notice_too_short, booking_beyond_horizon, outside_availability as 409', async () => {
      withSettings({ minBookingNoticeHours: 200 });
      expect(bodyOf(await post({ start: H1000 }))).toMatchObject({ error: 'booking_notice_too_short' });
      withSettings({ bookingHorizonDays: 5 });
      expect(bodyOf(await post({ start: H1000 }))).toMatchObject({ error: 'booking_beyond_horizon' });
      withSettings({});
      const response = await post({ start: '2026-11-16T11:00:00.000Z' });
      expect(response.statusCode).toBe(409);
      expect(bodyOf(response)).toMatchObject({ error: 'outside_availability' });
      // A User's start on the step inside the window, but not one of its slots (docs/SHARED_CALENDAR_SPEC.md R-BOOK-06).
      expect(bodyOf(await post({ start: '2026-11-16T09:30:00.000Z' }))).toMatchObject({ error: 'outside_availability' });
    });

    it('the limit does not count the old one: at limit 1 alice moves her only future appointment', async () => {
      withSettings({ maxFutureAppointmentsPerUser: 1 });
      expect((await post({ start: H1000 })).statusCode).toBe(201);
    });

    it('the limit counts her other future ones: 409 appointment_limit_reached', async () => {
      withSettings({ maxFutureAppointmentsPerUser: 1 });
      onPartition('CAL#00000000000000000000000000#APPT', [storedItem(), { ...storedItem(), SK: '2026-11-23T08:00:00.000Z#X', start: '2026-11-23T08:00:00.000Z', end: '2026-11-23T09:00:00.000Z' }]);
      expect(bodyOf(await post({ start: H1000 }))).toMatchObject({ error: 'appointment_limit_reached' });
    });
  });

  it('the User removed between the reads and the write: the link’s check answers 404 user_not_found, no retry', async () => {
    const reasons = ['None', 'None', 'None', 'None', 'None', 'None', 'None', 'None', 'ConditionalCheckFailed'].map((Code) => ({ Code }));
    ddb.on(TransactWriteCommand).rejects(new TransactionCanceledException({ message: 'cancelled', $metadata: {}, CancellationReasons: reasons }));
    const response = await post({ start: H1000 }, admin);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual({ error: 'user_not_found', message: 'No user with this identifier' });
    expect(transactions()).toHaveLength(1);
    expect(logLines()[0]).toMatchObject({ outcome: 'not_found', status: 404, lockAttempts: 1 });
  });

  describe('the request, before the lock', () => {
    it('400 for an id that is not a ULID or is missing, with nothing touched', async () => {
      for (const id of ['not-a-ulid', `${APPT_ID}0`, null]) {
        const response = await post({ start: H1000 }, alice, id);
        expect(response.statusCode).toBe(400);
        expect(bodyOf(response)).toMatchObject({ error: 'invalid_request' });
      }
      expect(callsPastTheGate(ddb)).toHaveLength(0);
    });

    it('400 invalid_json for a body that is not JSON', async () => {
      const response = await post('{not json');
      expect(response.statusCode).toBe(400);
      expect(bodyOf(response)).toMatchObject({ error: 'invalid_json' });
      expect(logLines()[0]).toMatchObject({ outcome: 'invalid_request', appointmentId: APPT_ID });
    });

    it('400 invalid_request for invalid bodies: an unknown field, username, a malformed instant, a 501-unit note, end ≤ start', async () => {
      const bodies = [
        {},
        { start: H1000, extra: 1 },
        { start: H1000, username: 'alice' },
        { start: '2026-11-16T09:00:00Z' },
        { start: '2026-11-16T09:00:00.000+01:00' },
        { start: H1000, note: 'x'.repeat(501) },
        { start: H1000, note: '😀'.repeat(250) + 'x' },
        { start: H1000, end: H1000 },
      ];
      for (const body of bodies) {
        const response = await post(body, admin);
        expect(response.statusCode).toBe(400);
        expect(bodyOf(response)).toMatchObject({ error: 'invalid_request' });
      }
      expect(callsPastTheGate(ddb)).toHaveLength(0);
      expect(output.join('')).not.toContain('xxxx');
    });

    it('R-BOOK-02 per role: a User’s start off the 5-minute grid, or a custom end; the Administrator off the grid', async () => {
      for (const [body, claims] of [
        [{ start: '2026-11-16T09:07:00.000Z' }, alice],
        [{ start: H1000, end: H1030 }, alice],
        [{ start: '2026-11-16T09:07:00.000Z' }, admin],
        [{ start: H1000, end: '2026-11-16T09:03:00.000Z' }, admin],
      ] as const) {
        const response = await post(body, claims);
        expect(response.statusCode).toBe(400);
        expect(bodyOf(response)).toMatchObject({ error: 'invalid_request' });
      }
      expect(callsPastTheGate(ddb)).toHaveLength(0);
    });

    it('R-BOOK-02 comes before the lookup: an invalid time for someone else’s id is 400, not 404', async () => {
      expect((await post({ start: '2026-11-16T09:07:00.000Z' }, bob)).statusCode).toBe(400);
    });

    it('404 calendar_not_found for somebody with no link, or with a link not accepted; 401 without claims; nothing touched', async () => {
      for (const claims of [claimsOf('carol'), PENDING]) {
        const refused = await post({ start: H1000 }, claims);
        expect(refused.statusCode).toBe(404);
        expect(bodyOf(refused)).toEqual(NO_CALENDAR);
      }
      expect(callsPastTheGate(ddb)).toHaveLength(0);
      expect(people.cognito.calls()).toHaveLength(0);
      expect(logLines()[0]).toMatchObject({ userId: 'sub-carol', calendarId: '00000000000000000000000000', outcome: 'not_found', status: 404 });
      expect(logLines()[0]).not.toHaveProperty('role');
      ddb.resetHistory();
      expect((await handler(event(undefined, { appointmentId: APPT_ID }, JSON.stringify({ start: H1000 })))).statusCode).toBe(401);
      expect(ddb.calls()).toHaveLength(0);
    });

    it('somebody whose link is gone no longer reaches their own appointment: 404 calendar_not_found', async () => {
      stubAccess(ddb, linksWithout('sub-alice'));
      const refused = await post({ start: H1000 }, alice);
      expect(refused.statusCode).toBe(404);
      expect(bodyOf(refused)).toEqual(NO_CALENDAR);
      expect(transactions()).toHaveLength(0);
    });

    it('500 internal_error, with nothing touched, when the gate cannot read the calendar', async () => {
      failAccess(ddb, new Error('gate down'));
      const response = await post({ start: H1000 }, admin);
      expect(response.statusCode).toBe(500);
      expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
      expect(callsPastTheGate(ddb)).toHaveLength(0);
      expect(people.cognito.calls()).toHaveLength(0);
      expect(logLines()[0]).toMatchObject({ level: 'error', userId: 'sub-admin', outcome: 'error', reason: { name: 'Error', message: 'gate down' } });
    });

    it('500 for every caller when the time zone is broken, before the gate, the path and the body', async () => {
      handler = await load('Not/AZone');
      for (const claims of [alice, admin, claimsOf('carol')]) {
        const response = await post('{bad', claims, 'bad');
        expect(response.statusCode).toBe(500);
        expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
      }
      expect(ddb.calls()).toHaveLength(0);
    });
  });

  it('409 concurrent_update after three lost attempts, with the attempts logged', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const pending = post({ start: H1000 });
    await vi.runAllTimersAsync();
    const response = await pending;
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({ error: 'concurrent_update', message: 'The calendar is busy; try again' });
    expect(logLines()[0]).toMatchObject({ outcome: 'conflict', appointmentId: APPT_ID, lockAttempts: 3 });
  });

  it('500 internal_error when DynamoDB fails', async () => {
    ddb.on(TransactWriteCommand).rejects(new Error('boom'));
    const response = await post({ start: H1000 });
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not change the appointment' });
    expect(logLines()[0]).toMatchObject({ level: 'error', outcome: 'error', appointmentId: APPT_ID });
  });
});

// The Studio of docs/SHARED_CALENDAR_SPEC.md AC-04 with a capacity of 2: alice holds 09:00 local,
// bob and carol hold 10:00.
const studioHolds = (capacity: number) => onPartition('CAL#00000000000000000000000000#TYPE', [{ ...typeItems[0]!, capacity }, typeItems[1]!]);
const carolAt = (start: string, end: string) => ({ ...bobAt(start, end), SK: `${start}#01M70NR5E0Q7R2C9T5XH3KD8C0`, userId: 'sub-carol' });

// Test names: R-… rules and AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in
// its section 18.3).
describe('changeAppointment handler: the capacity (R-CHG-01, R-BOOK-07, R-BOOK-12, R-BOOK-13)', () => {
  it('into a slot with a place left: 201', async () => {
    studioHolds(2);
    onPartition('CAL#00000000000000000000000000#APPT', [storedItem(), bobAt(H1000, H1100)]);
    expect((await post({ start: H1000 })).statusCode).toBe(201);
  });

  it('into a full slot: 409 slot_taken; the Administrator with overbook: true: 201', async () => {
    studioHolds(2);
    onPartition('CAL#00000000000000000000000000#APPT', [storedItem(), bobAt(H1000, H1100), carolAt(H1000, H1100)]);
    const refused = await post({ start: H1000 });
    expect(refused.statusCode).toBe(409);
    expect(bodyOf(refused)).toEqual({ error: 'slot_taken', message: 'The time is already booked' });
    expect(bodyOf(await post({ start: H1000 }, admin)).error).toBe('slot_taken');
    expect(transactions()).toHaveLength(0);
    expect((await post({ start: H1000, overbook: true }, admin)).statusCode).toBe(201);
  });

  it('onto another appointment of the same User: 409 user_busy, also forced', async () => {
    studioHolds(2);
    onPartition('CAL#00000000000000000000000000#APPT', [storedItem(), { ...bobAt(H1000, H1100), userId: 'sub-alice' }]);
    onPartition('PERSON#sub-alice#BUSY', [ALICE_BUSY, busyItem('sub-alice', H1000, H1100, OTHER_APPT)]);
    expect(bodyOf(await post({ start: H1000 }))).toEqual({ error: 'user_busy', message: 'The User already has an appointment at this time' });
    const forced = await post({ start: H1000, overbook: true }, admin);
    expect(forced.statusCode).toBe(409);
    expect(bodyOf(forced).error).toBe('user_busy');
    expect(logLines().map((line) => line.outcome)).toEqual(['conflict', 'conflict']);
  });

  // docs/MULTI_CALENDAR_ARCHITECTURE.md section 6.2: the refusal tells nothing of another calendar.
  it.each([
    ['the User', () => post({ start: H1000 })],
    ['the Administrator', () => post({ start: H1000 }, admin)],
    ['the Administrator forcing it', () => post({ start: H1000, overbook: true }, admin)],
  ])('user_busy answers the same, byte for byte, whether the appointment in the way is in this calendar or in another (%s)', async (_name, ask) => {
    studioHolds(2);
    // In this calendar: the other appointment and its booked time.
    onPartition('CAL#00000000000000000000000000#APPT', [storedItem(), { ...bobAt(H1000, H1100), userId: 'sub-alice' }]);
    onPartition('PERSON#sub-alice#BUSY', [ALICE_BUSY, busyItem('sub-alice', H1000, H1100, OTHER_APPT)]);
    const here = await ask();
    // In another calendar: this one holds nothing at that time, the person's booked time alone.
    onPartition('CAL#00000000000000000000000000#APPT', [storedItem()]);
    onPartition('PERSON#sub-alice#BUSY', [ALICE_BUSY, busyItem('sub-alice', H1000, H1100, OTHER_APPT, OTHER)]);
    const elsewhere = await ask();
    expect(here.statusCode).toBe(409);
    expect(here.body).toBe(JSON.stringify({ error: 'user_busy', message: 'The User already has an appointment at this time' }));
    expect(elsewhere.statusCode).toBe(here.statusCode);
    expect(elsewhere.headers).toEqual(here.headers);
    expect(elsewhere.body).toBe(here.body);
    expect(transactions()).toHaveLength(0);
    // The log lines of the two differ in nothing but the time taken.
    const lines = logLines().map(({ timestamp: _t, durationMs: _d, ...rest }) => rest);
    expect(lines[1]).toEqual(lines[0]);
    for (const secret of [OTHER, OTHER_APPT]) expect(elsewhere.body + output.join('')).not.toContain(secret);
  });

  it('AC-41 in a change: a User sending overbook: true is 403 forbidden, before the grid and with nothing touched', async () => {
    const response = await post({ start: H1030, overbook: true });
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual({ error: 'forbidden', message: 'Only the Administrator can book over the capacity' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ outcome: 'forbidden', status: 403, appointmentId: APPT_ID })]);
  });

  it('R-BOOK-13 after the body: a body with an unknown field and overbook: true is 400', async () => {
    expect((await post({ start: H1000, overbook: true, extra: 1 })).statusCode).toBe(400);
  });
});

describe('changeAppointment handler, the calendar of the path', () => {
  // The second calendar: bruno its Administrator, carla its User, who holds there an appointment
  // with the identifier of alice's in the first calendar. Alice is a User of both.
  const carla = claimsOf('carla');
  const carlas = storedItem({ userId: 'sub-carla', createdBy: { id: 'sub-carla', role: 'user' }, updatedBy: { id: 'sub-carla', role: 'user' } });
  beforeEach(() => {
    stubOther({ 'sub-bruno': { role: 'admin' }, 'sub-carla': { role: 'user' }, 'sub-alice': { role: 'user' } });
    ddb.on(GetCommand, { Key: { PK: other(`APPTID#${APPT_ID}`), SK: 'APPTID' } }).resolves({ Item: { PK: other(`APPTID#${APPT_ID}`), SK: 'APPTID', sk: carlas.SK } });
    ddb.on(GetCommand, { Key: { PK: other('APPT'), SK: carlas.SK } }).resolves({ Item: { ...carlas, PK: other('APPT') } });
    ddb.on(GetCommand, { Key: { PK: other('TYPE'), SK: STUDIO } }).resolves({ Item: { PK: other('TYPE'), SK: STUDIO, name: 'Studio', nameKey: 'studio' } });
    onPartition(other('TYPE'), inOther('TYPE', typeItems));
    onPartition(other('PATTERN'), inOther('PATTERN', [patternItem(P1)]));
    onPartition(other('APPT'), inOther('APPT', [carlas]));
  });

  it.each([
    ['a path that names no calendar', null],
    ['a calendar that is not an identifier', 'not-a-calendar'],
  ])('answers 400 invalid_request for %s, reading nothing', async (_case, calendarId) => {
    const response = await post({ start: H1000 }, alice, APPT_ID, calendarId);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
    expect(ddb.calls()).toHaveLength(0);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-alice', outcome: 'invalid_request', status: 400 })]);
    expect(logLines()[0]).not.toHaveProperty('calendarId');
  });

  it('asks the gate for the calendar of the path: 404 calendar_not_found to a User of another calendar, before the appointment’s id and the body are read', async () => {
    const response = await post('not json', bob, 'not-an-id', OTHER);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(keysRead()).toEqual(otherGate('sub-bob'));
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-bob', calendarId: OTHER, outcome: 'not_found', status: 404 })]);

    ddb.resetHistory();
    expect(bodyOf(await post('not json', carla, 'not-an-id'))).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('a User changes the appointment of the calendar of the path: only its partitions are read and written, and the log line names it', async () => {
    const response = await post({ start: H1000 }, carla, APPT_ID, OTHER);
    expect(response.statusCode).toBe(201);
    const newId = String((bodyOf(response).booked as Record<string, unknown>).appointmentId);
    const items = transactions()[0]!.TransactItems!;
    expect(items[2]!.Update!.Key).toEqual({ PK: other('APPT'), SK: carlas.SK });
    expect(items[3]!.Put!.Item).toMatchObject({ PK: other('APPT'), SK: `${H1000}#${newId}`, userId: 'sub-carla' });
    expect(items[4]!.Put!.Item).toMatchObject({ PK: other(`APPTID#${newId}`) });
    expect(items[7]!.Put!.Item).toMatchObject({ PK: 'PERSON#sub-carla#BUSY', calendarId: OTHER });
    expect(items[8]!.ConditionCheck!.Key).toEqual({ PK: other('LINK'), SK: 'sub-carla' });
    expect(sorted(strayPartitions())).toEqual(['PERSON#sub-carla#BUSY', 'PERSON#sub-carla#LOCK']);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-carla', calendarId: OTHER, role: 'user', appointmentId: APPT_ID, outcome: 'changed', status: 201 })]);
  });

  it('an appointment is looked for in the calendar of the path alone: alice, a User of both, does not reach there her appointment of the other calendar', async () => {
    const response = await post({ start: H1000 }, alice, APPT_ID, OTHER);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response).error).toBe('appointment_not_found');
    expect(transactions()).toHaveLength(0);
    // The appointment with that id there is carla's: her lock and her booked times are read for the
    // check, which then refuses alice; nothing of alice's own in any calendar is read, and nothing
    // of carla's is answered.
    expect(sorted(strayPartitions())).toEqual(['PERSON#sub-carla#BUSY', 'PERSON#sub-carla#LOCK']);
    expect(response.body).not.toContain('carla');
  });
});
