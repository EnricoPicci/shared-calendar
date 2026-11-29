import { GetCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import {
  AC20_NOW,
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
  PENDING,
  START,
  storeAppointment,
  storedItem,
  stubAccess,
  STUDIO,
  SUPERUSER,
} from './appointmentFixtures';
import { ALICE_USER, directory } from './peopleFixtures';
import { CALENDAR_ID, calendarItem, linkItem, type TestLink } from './accessFixtures';

type Handler = typeof import('../../../src/handlers/cancelAppointment').handler;
let handler: Handler;

// Cancelling an appointment (docs/SHARED_CALENDAR_SPEC.md section 8.3; docs/SHARED_CALENDAR_SPEC.md
// section 11.1, route 19): the scenarios docs/SHARED_CALENDAR_SPEC.md AC-20, AC-21, AC-30 and AC-31
// on the exact instants of docs/SHARED_CALENDAR_SPEC.md section 18.3.
const ROUTE = 'POST /calendars/{calendarId}/appointments/{appointmentId}/cancel';
const { ddb, reset, logLines, transactions, output } = harness();

// The event as API Gateway delivers it for this route: the calendar of the path beside the route's
// own path parameters (`calendarId` null: a path that names no calendar), and the path itself.
function event(claims: Record<string, string> | undefined, params: Record<string, string> = {}, body?: string, calendarId: string | null = CALENDAR_ID) {
  const pathParameters: Record<string, string> = { ...(calendarId !== null && { calendarId }), ...params };
  const rawPath = ROUTE.split(' ')[1]!.replace(/\{(\w+)\}/g, (_, name: string) => pathParameters[name] ?? '');
  return { ...eventAt(ROUTE, claims, pathParameters, body), rawPath };
}

// A second calendar beside the one of ./accessFixtures, with people of its own: what the gate
// reads there, and what a request sent to the table.
const OTHER = '01M6DMBE008N3QKX5R2D7W9VT4';
const other = (kind: string) => `CAL#${OTHER}#${kind}`;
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
 * cancellation, the booked times of the appointment's User and no other.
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

async function load(timeZone = 'Europe/Rome'): Promise<Handler> {
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', timeZone);
  vi.resetModules();
  return (await import('../../../src/handlers/cancelAppointment')).handler;
}
// `appointmentId` null: a path without the appointment's id.
const cancel = (claims: Record<string, string> | undefined = alice, appointmentId: string | null = APPT_ID, calendarId: string | null = CALENDAR_ID) =>
  handler(event(claims, appointmentId === null ? undefined : { appointmentId }, undefined, calendarId));
const at = (instant: string) => vi.setSystemTime(new Date(instant));

beforeEach(async () => {
  reset();
  people.reset();
  at(AC20_NOW);
  storeAppointment(ddb);
  handler = await load();
});
afterEach(cleanUp);

// Test names: AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (scenarios in its section
// 18.3).
describe('cancelAppointment handler', () => {
  it('AC-20: alice cancels exactly 24 h before: 200 with the cancelled appointment, cancellableUntil null, no user and no read of Cognito', async () => {
    const response = await cancel();
    expect(response.statusCode).toBe(200);
    const body = bodyOf(response);
    expect(body).toEqual({
      appointmentId: APPT_ID,
      start: START,
      end: END,
      date: '2026-11-16',
      typeId: STUDIO,
      typeName: 'Studio',
      note: NOTE,
      status: 'cancelled',
      createdAt: BOOKED_AT,
      createdBy: { id: 'sub-alice', role: 'user' },
      updatedAt: AC20_NOW,
      updatedBy: { id: 'sub-alice', role: 'user' },
      cancelledAt: AC20_NOW,
      cancelledBy: { id: 'sub-alice', role: 'user' },
      cancelReason: 'cancelled',
      replaces: null,
      replacedBy: null,
      cancellableUntil: null,
    });
    expect(Object.keys(body)).not.toContain('userId');
    expect(Object.keys(body)).not.toContain('version');
    expect(people.cognito.calls()).toHaveLength(0);
    const items = transactions()[0]!.TransactItems!;
    // The calendar's lock alone, the appointment, the event, and the User's booked time deleted.
    expect(items).toHaveLength(4);
    expect(items[0]!.Update!.Key).toEqual({ PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK' });
    expect(items[1]!.Update!.ExpressionAttributeValues).toMatchObject({ ':status': 'cancelled', ':cancelReason': 'cancelled', ':version': 2 });
    expect(items[2]!.Put!.Item).toMatchObject({ type: 'appointment.cancelled', eventId: expect.any(String), actor: { id: 'sub-alice', role: 'user' } });
    expect(items[3]!.Delete!.Key).toEqual({ PK: 'PERSON#sub-alice#BUSY', SK: `${START}#${APPT_ID}` });
    expect(JSON.stringify(items)).not.toContain('PERSON#sub-alice#LOCK');
  });

  it('the log line: the caller’s identifier, appointmentId, outcome, attempts; no note, no body, nothing of the owner', async () => {
    await cancel();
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
        outcome: 'cancelled',
        status: 200,
        durationMs: expect.any(Number),
        timestamp: AC20_NOW,
      },
    ]);
    expect(output.join('')).not.toContain(NOTE);

    output.length = 0;
    await cancel(admin);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-admin', role: 'admin', appointmentId: APPT_ID, outcome: 'cancelled' })]);
    for (const secret of [NOTE, 'sub-alice', 'Alice', 'Rossi', '@example.com']) expect(output.join('')).not.toContain(secret);
  });

  it('AC-21: one minute later alice is 403 cancellation_notice_too_short, nothing written; the Administrator cancels: 200', async () => {
    at(AC21_NOW);
    const response = await cancel();
    expect(response.statusCode).toBe(403);
    expect(bodyOf(response)).toEqual({ error: 'cancellation_notice_too_short', message: 'Too late to cancel this appointment' });
    expect(transactions()).toHaveLength(0);
    expect(logLines()[0]).toMatchObject({ outcome: 'too_late', status: 403, appointmentId: APPT_ID, lockAttempts: 1 });

    const byAdmin = await cancel(admin);
    expect(byAdmin.statusCode).toBe(200);
    expect(bodyOf(byAdmin)).toMatchObject({ status: 'cancelled', cancelledBy: { id: 'sub-admin', role: 'admin' }, cancellableUntil: null, user: ALICE_USER });
    expect(Object.keys(bodyOf(byAdmin)).slice(0, 2)).toEqual(['appointmentId', 'user']);
    expect(linkListings(ddb)).toBe(1);
    expect(people.reads().sort()).toEqual(['sub-alice', 'sub-bob']);
  });

  it('a super-user cancels as the Administrator does, also past the notice, and is stored as superuser, with no link read', async () => {
    at(AC21_NOW);
    const response = await cancel(SUPERUSER);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toMatchObject({ status: 'cancelled', cancelledBy: { id: 'sub-root', role: 'superuser' }, updatedBy: { id: 'sub-root', role: 'superuser' }, cancellableUntil: null, user: ALICE_USER });
    expect(transactions()[0]!.TransactItems![2]!.Put!.Item).toMatchObject({ type: 'appointment.cancelled', actor: { id: 'sub-root', role: 'superuser' } });
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', role: 'superuser', outcome: 'cancelled' })]);
  });

  it('the Administrator cancels the appointment of somebody no longer a User of the calendar: 200 with `user: null`', async () => {
    stubAccess(ddb, linksWithout('sub-alice'));
    const response = await cancel(admin);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toMatchObject({ status: 'cancelled', user: null });
    expect(people.reads()).toEqual(['sub-bob']);
  });

  it('the Administrator cancels the appointment of an account that is gone: 200 with `user: null`', async () => {
    people.reset([]);
    const response = await cancel(admin);
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toMatchObject({ status: 'cancelled', user: null });
  });

  it('a now one millisecond past the limit is refused', async () => {
    at('2026-11-15T08:00:00.001Z');
    expect((await cancel()).statusCode).toBe(403);
  });

  it('follows the saved notice: 720 h makes alice’s cancel too late', async () => {
    ddb.on(GetCommand, { Key: { PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' } }).resolves({
      Item: { cancellationNoticeHours: 720, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null, updatedAt: BOOKED_AT, updatedBy: admin },
    });
    expect((await cancel()).statusCode).toBe(403);
  });

  it('AC-30: bob cancelling alice’s appointment is 404 appointment_not_found, not 403', async () => {
    const response = await cancel(bob);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual({ error: 'appointment_not_found', message: 'No appointment with this id' });
    expect(transactions()).toHaveLength(0);
    expect(logLines()[0]).toMatchObject({ outcome: 'not_found', status: 404 });
  });

  it('the Administrator, when the names cannot be read: 500 and nothing is cancelled', async () => {
    people.cognito.rejects(new Error('directory down'));
    const response = await cancel(admin);
    expect(response.statusCode).toBe(500);
    expect(transactions()).toHaveLength(0);
  });

  it('an unknown id is 404 for both roles', async () => {
    ddb.on(GetCommand, { Key: { PK: `CAL#00000000000000000000000000#APPTID#${APPT_ID}`, SK: 'APPTID' } }).resolves({});
    for (const claims of [alice, admin]) expect((await cancel(claims)).statusCode).toBe(404);
  });

  it('AC-31: an ended appointment is 409 appointment_not_active for the Administrator', async () => {
    at('2026-11-16T09:00:00.000Z');
    const response = await cancel(admin);
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({ error: 'appointment_not_active', message: 'The appointment is cancelled or has ended' });
    expect(logLines()[0]).toMatchObject({ outcome: 'conflict', status: 409 });
    // The Administrator's names are read before the write, so a refusal has read them once.
    expect(linkListings(ddb)).toBe(1);
  });

  it('a cancelled appointment is 409 appointment_not_active', async () => {
    storeAppointment(ddb, storedItem({ status: 'cancelled', cancelReason: 'cancelled' }));
    expect(bodyOf(await cancel())).toMatchObject({ error: 'appointment_not_active' });
  });

  it('in progress: the Administrator cancels (200); alice is 403', async () => {
    at('2026-11-16T08:30:00.000Z');
    expect((await cancel()).statusCode).toBe(403);
    expect((await cancel(admin)).statusCode).toBe(200);
  });

  it('400 for an id that is not a ULID or is missing, with nothing touched', async () => {
    for (const id of ['not-a-ulid', '01m70nr5e0q7r2c9t5xh3kd8mv', `${APPT_ID}0`, null]) {
      const response = await cancel(alice, id);
      expect(response.statusCode).toBe(400);
      expect(bodyOf(response)).toMatchObject({ error: 'invalid_request' });
    }
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('404 calendar_not_found for somebody with no link, or with a link not accepted; 401 without claims; nothing touched', async () => {
    for (const claims of [claimsOf('carol'), PENDING]) {
      const refused = await cancel(claims);
      expect(refused.statusCode).toBe(404);
      expect(bodyOf(refused)).toEqual(NO_CALENDAR);
    }
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(logLines()[0]).toMatchObject({ userId: 'sub-carol', calendarId: '00000000000000000000000000', outcome: 'not_found', status: 404 });
    expect(logLines()[0]).not.toHaveProperty('role');
    ddb.resetHistory();
    expect((await handler(event(undefined, { appointmentId: APPT_ID }))).statusCode).toBe(401);
    expect(ddb.calls()).toHaveLength(0);
  });

  it('somebody whose link is gone no longer reaches their own appointment: 404 calendar_not_found', async () => {
    stubAccess(ddb, linksWithout('sub-alice'));
    const refused = await cancel(alice);
    expect(refused.statusCode).toBe(404);
    expect(bodyOf(refused)).toEqual(NO_CALENDAR);
    expect(transactions()).toHaveLength(0);
  });

  it('500 internal_error, with nothing touched, when the gate cannot read the calendar', async () => {
    failAccess(ddb, new Error('gate down'));
    const response = await cancel(admin);
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(logLines()[0]).toMatchObject({ level: 'error', userId: 'sub-admin', outcome: 'error', reason: { name: 'Error', message: 'gate down' } });
  });

  it('500 for every caller when the time zone is broken, before the gate and the path', async () => {
    handler = await load('Not/AZone');
    for (const claims of [alice, admin, claimsOf('carol')]) {
      const response = await cancel(claims, 'bad');
      expect(response.statusCode).toBe(500);
      expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    }
    expect(ddb.calls()).toHaveLength(0);
  });

  it('409 concurrent_update after three lost attempts, with the attempts logged', async () => {
    ddb.on(TransactWriteCommand).rejects(lockBusy());
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const pending = cancel();
    await vi.runAllTimersAsync();
    const response = await pending;
    expect(response.statusCode).toBe(409);
    expect(bodyOf(response)).toEqual({ error: 'concurrent_update', message: 'The calendar is busy; try again' });
    expect(logLines()[0]).toMatchObject({ outcome: 'conflict', appointmentId: APPT_ID, lockAttempts: 3 });
  });

  it('500 internal_error when DynamoDB fails', async () => {
    ddb.on(TransactWriteCommand).rejects(new Error('boom'));
    const response = await cancel();
    expect(response.statusCode).toBe(500);
    expect(bodyOf(response)).toEqual({ error: 'internal_error', message: 'Could not cancel the appointment' });
    expect(logLines()[0]).toMatchObject({ level: 'error', outcome: 'error', appointmentId: APPT_ID });
  });
});

describe('cancelAppointment handler, the calendar of the path', () => {
  // The second calendar: bruno its Administrator, carla its User, who holds there an appointment
  // with the identifier of alice's in the first calendar. Alice is a User of both.
  const carla = claimsOf('carla');
  const carlas = storedItem({ userId: 'sub-carla', createdBy: { id: 'sub-carla', role: 'user' }, updatedBy: { id: 'sub-carla', role: 'user' } });
  beforeEach(() => {
    stubOther({ 'sub-bruno': { role: 'admin' }, 'sub-carla': { role: 'user' }, 'sub-alice': { role: 'user' } });
    ddb.on(GetCommand, { Key: { PK: other(`APPTID#${APPT_ID}`), SK: 'APPTID' } }).resolves({ Item: { PK: other(`APPTID#${APPT_ID}`), SK: 'APPTID', sk: carlas.SK } });
    ddb.on(GetCommand, { Key: { PK: other('APPT'), SK: carlas.SK } }).resolves({ Item: { ...carlas, PK: other('APPT') } });
    ddb.on(GetCommand, { Key: { PK: other('TYPE'), SK: STUDIO } }).resolves({ Item: { PK: other('TYPE'), SK: STUDIO, name: 'Studio', nameKey: 'studio' } });
  });

  it.each([
    ['a path that names no calendar', null],
    ['a calendar that is not an identifier', 'not-a-calendar'],
  ])('answers 400 invalid_request for %s, reading nothing', async (_case, calendarId) => {
    const response = await cancel(alice, APPT_ID, calendarId);
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
    expect(ddb.calls()).toHaveLength(0);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-alice', outcome: 'invalid_request', status: 400 })]);
    expect(logLines()[0]).not.toHaveProperty('calendarId');
  });

  it('asks the gate for the calendar of the path: 404 calendar_not_found to a User of another calendar, before the appointment’s id is read', async () => {
    const response = await cancel(bob, 'not-an-id', OTHER);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response)).toEqual(NO_CALENDAR);
    expect(keysRead()).toEqual(otherGate('sub-bob'));
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-bob', calendarId: OTHER, outcome: 'not_found', status: 404 })]);

    ddb.resetHistory();
    expect(bodyOf(await cancel(carla, 'not-an-id'))).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('a User cancels the appointment of the calendar of the path: only its partitions are read and written, and the log line names it', async () => {
    const response = await cancel(carla, APPT_ID, OTHER);
    expect(response.statusCode).toBe(200);
    const items = transactions()[0]!.TransactItems!;
    expect(items[1]!.Update!.Key).toEqual({ PK: other('APPT'), SK: carlas.SK });
    expect(items[2]!.Put!.Item).toMatchObject({ PK: other('EVENT'), type: 'appointment.cancelled', actor: { id: 'sub-carla', role: 'user' } });
    expect(items[3]!.Delete!.Key).toEqual({ PK: 'PERSON#sub-carla#BUSY', SK: carlas.SK });
    expect(strayPartitions()).toEqual(['PERSON#sub-carla#BUSY']);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-carla', calendarId: OTHER, role: 'user', appointmentId: APPT_ID, outcome: 'cancelled', status: 200 })]);
  });

  it('an appointment is looked for in the calendar of the path alone: alice, a User of both, does not reach there her appointment of the other calendar', async () => {
    const response = await cancel(alice, APPT_ID, OTHER);
    expect(response.statusCode).toBe(404);
    expect(bodyOf(response).error).toBe('appointment_not_found');
    expect(transactions()).toHaveLength(0);
    expect(strayPartitions()).toEqual([]);
  });
});
