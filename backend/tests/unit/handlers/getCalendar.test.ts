import { DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { ALICE_11, ALICE_SUB, BOB_09, NOW, PATTERNS, POOL, STUDIO, specExample } from '../lib/calendarView.fixtures';
import { accessReads, CALENDAR_ID, CALENDAR_KEY, calendarItem, callsPastTheGate, claimsOf, failAccess, LINK_PARTITION, linkItem, linkListings, linksWithout, NO_CALENDAR, stubAccess, type TestLink } from './accessFixtures';
import { account, BOB_USER, directory } from './peopleFixtures';

// calendarDb reads its configuration once per container: each test loads a fresh handler.
type Handler = typeof import('../../../src/handlers/getCalendar').handler;
let handler: Handler;

const ddb = mockClient(DynamoDBDocumentClient);
const people = directory();
const ALICE_USER = { userId: ALICE_SUB, givenName: 'Alice', familyName: 'Rossi' };
const USERS = [account(ALICE_SUB, 'Alice', 'Rossi', 'alice@example.com'), account('sub-bob', 'Bob', 'Bianchi')];
// The people of the calendar: alice under the identifier of the example, bob, the Administrator
// and somebody invited who has not accepted.
const LINKS: Record<string, TestLink> = { [ALICE_SUB]: { role: 'user' }, 'sub-bob': { role: 'user' }, 'sub-admin': { role: 'admin' }, 'sub-pending': { role: 'user', state: 'pending' } };
const ROUTE = 'GET /calendars/{calendarId}/view';
const EARLIER = '2026-11-02T08:00:00.000Z';

async function load(timeZone = 'Europe/Rome'): Promise<Handler> {
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', timeZone);
  vi.resetModules();
  return (await import('../../../src/handlers/getCalendar')).handler;
}

function eventWith(lambda: Record<string, string> | undefined, query: Record<string, string | undefined> | undefined): APIGatewayProxyEventV2 {
  return {
    routeKey: ROUTE,
    requestContext: { requestId: 'req-1', ...(lambda && { authorizer: { lambda } }) },
    pathParameters: { calendarId: CALENDAR_ID },
    queryStringParameters: query,
  } as unknown as APIGatewayProxyEventV2;
}
const DAY = { from: '2026-11-16', to: '2026-11-16' };
// `query` null: the request has no query string at all.
const caller = (who: string, query: Record<string, string | undefined> | null = DAY) =>
  eventWith({ ...claimsOf(who), ...(who === 'alice' && { sub: ALICE_SUB }) }, query ?? undefined);

// The example of docs/SHARED_CALENDAR_SPEC.md section 11.6 as stored: the items calendarDb maps
// back into the view's input.
const { appointment: a } = ALICE_11;
const apptItem = ({ userId, appointment }: typeof ALICE_11) => {
  const { appointmentId, typeName, ...fields } = appointment;
  return { PK: 'CAL#00000000000000000000000000#APPT', SK: `${appointment.start}#${appointmentId}`, ...fields, userId, typeNameAtBooking: typeName, version: 1 };
};
const items = {
  'CAL#00000000000000000000000000#TYPE': [
    { PK: 'CAL#00000000000000000000000000#TYPE', SK: STUDIO, name: 'Studio', nameKey: 'studio', createdAt: EARLIER, updatedAt: EARLIER },
    { PK: 'CAL#00000000000000000000000000#TYPE', SK: POOL, name: 'Swimming Pool', nameKey: 'swimming pool', createdAt: EARLIER, updatedAt: EARLIER },
  ],
  'CAL#00000000000000000000000000#PATTERN': PATTERNS.map(({ patternId, ...p }) => ({ PK: 'CAL#00000000000000000000000000#PATTERN', SK: patternId, ...p, createdAt: EARLIER, updatedAt: EARLIER })),
  'CAL#00000000000000000000000000#APPT': [apptItem(BOB_09), apptItem(ALICE_11)],
};

// A second calendar, for the tests of the path: `sub-olga` is its Administrator and `sub-ugo` a
// User of it, and nobody of the first calendar has a link to it.
const OTHER_ID = '01M6DMBE008N3QKX5R2D7W9VT4';
const OTHER_KEY = { PK: 'CALENDARS', SK: OTHER_ID };
const OTHER_LINKS = `CAL#${OTHER_ID}#LINK`;
function stubOtherCalendar(): void {
  ddb.on(GetCommand, { Key: OTHER_KEY }).resolves({ Item: calendarItem({ ...OTHER_KEY, administratorId: 'sub-olga' }) });
  ddb.on(GetCommand, { Key: { PK: OTHER_LINKS } }).resolves({});
  for (const [personId, role] of [['sub-olga', 'admin'], ['sub-ugo', 'user']] as const) {
    ddb.on(GetCommand, { Key: { PK: OTHER_LINKS, SK: personId } }).resolves({ Item: { ...linkItem(personId, { role }), PK: OTHER_LINKS, calendarId: OTHER_ID } });
  }
}
// The same request with another calendar in its path, or with none (`undefined`).
const inCalendar = (event: APIGatewayProxyEventV2, calendarId: string | undefined): APIGatewayProxyEventV2 => ({ ...event, pathParameters: { ...event.pathParameters, calendarId } });
// The key of every call of the table a request made, in order: a read of one item has one, any
// other call stands as `undefined`.
const keysRead = () => ddb.calls().map((call) => (call.args[0].input as { Key?: unknown }).Key);
// The calendars whose partitions (`CAL#<calendarId>#…`) a request read or wrote.
const calendarsTouched = () => [...new Set(Array.from(JSON.stringify(ddb.calls().map((call) => call.args[0].input)).matchAll(/CAL#([^#"]+)#/g), (match) => match[1]))];

let output: string[];
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(NOW));
  ddb.reset();
  ddb.on(GetCommand).resolves({});
  ddb.on(QueryCommand).resolves({ Items: [] });
  people.reset(USERS);
  stubAccess(ddb, LINKS);
  for (const [pk, list] of Object.entries(items)) ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': pk } }).resolves({ Items: list });
  output = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
  handler = await load();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const logLines = () => output.map((line) => JSON.parse(line) as Record<string, unknown>);
const body = (response: Awaited<ReturnType<Handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;

// Test names: section numbers are those of docs/SHARED_CALENDAR_SPEC.md.
describe('getCalendar handler', () => {
  it('answers alice the 11.6 example byte for byte', async () => {
    const response = await handler(caller('alice'));
    expect(response.statusCode).toBe(200);
    expect(response.headers).toEqual({ 'content-type': 'application/json' });
    expect(response.body).toBe(specExample());
  });

  it.each(['admin', 'root'])('answers the Administrator, and a super-user as the Administrator (%s), every appointment with its User, sources and hasOverride', async (who) => {
    const response = await handler(caller(who));
    expect(response.statusCode).toBe(200);
    const view = body(response) as { days: { hasOverride: boolean; busy: unknown[]; windows: { source: string }[] }[]; appointments: { user: unknown; cancellableUntil: null }[] };
    expect(view.days[0]!.hasOverride).toBe(false);
    expect(view.days[0]!.busy).toEqual([]);
    expect(view.days[0]!.windows.map((w) => w.source)).toEqual(['pattern', 'pattern']);
    expect(view.appointments.map((x) => [x.user, x.cancellableUntil])).toEqual([
      [BOB_USER, null],
      [ALICE_USER, null],
    ]);
    expect(response.body).not.toContain('@example.com');
  });

  it('reads the names once for the Administrator’s whole answer, whatever the number of appointments, and never for a User', async () => {
    await handler(caller('admin'));
    expect(linkListings(ddb)).toBe(1);
    // One read of each User of the calendar: not of the Administrator, not of somebody invited.
    expect(people.reads().sort()).toEqual([ALICE_SUB, 'sub-bob']);

    people.cognito.resetHistory();
    ddb.resetHistory();
    await handler(caller('alice'));
    expect(linkListings(ddb)).toBe(0);
    expect(people.cognito.calls()).toHaveLength(0);
  });

  it('answers the Administrator `user: null` for the appointment of an account that is gone', async () => {
    people.reset([USERS[0]!]);
    const view = body(await handler(caller('admin'))) as { appointments: { appointmentId: string; user: unknown }[] };
    expect(view.appointments.map((x) => [x.appointmentId, x.user])).toEqual([
      [BOB_09.appointment.appointmentId, null],
      [a.appointmentId, ALICE_USER],
    ]);
  });

  it('answers the Administrator `user: null` for the appointment of somebody no longer a User of the calendar', async () => {
    stubAccess(ddb, linksWithout('sub-bob', LINKS));
    const view = body(await handler(caller('admin'))) as { appointments: { appointmentId: string; user: unknown }[] };
    expect(view.appointments.map((x) => [x.appointmentId, x.user])).toEqual([
      [BOB_09.appointment.appointmentId, null],
      [a.appointmentId, ALICE_USER],
    ]);
    expect(people.reads()).toEqual([ALICE_SUB]);
  });

  it('answers the Administrator 500 when the names cannot be read', async () => {
    people.cognito.rejects(new Error('directory down'));
    const response = await handler(caller('admin'));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
  });

  it('reads with consistent queries only, and writes nothing', async () => {
    await handler(caller('alice'));
    expect(ddb.commandCalls(QueryCommand).every((call) => call.args[0].input.ConsistentRead === true)).toBe(true);
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY, { PK: LINK_PARTITION, SK: ALICE_SUB }]);
    expect(ddb.commandCalls(GetCommand).map((call) => call.args[0].input.Key).slice(2)).toEqual([{ PK: 'CAL#00000000000000000000000000#SETTINGS', SK: 'SETTINGS' }]);
    expect(ddb.commandCalls(GetCommand).every((call) => call.args[0].input.ConsistentRead === true)).toBe(true);
    expect(ddb.calls().every((call) => ['GetCommand', 'QueryCommand'].includes(call.args[0].constructor.name))).toBe(true);
    expect(people.cognito.calls()).toHaveLength(0);
  });

  it.each(['nobody', 'pending'])('answers 404 calendar_not_found and reads nothing for %s, who has no accepted link', async (who) => {
    const response = await handler(caller(who));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: `sub-${who}`, calendarId: '00000000000000000000000000', outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('lets a super-user in without reading a link', async () => {
    expect((await handler(caller('root'))).statusCode).toBe(200);
    expect(accessReads(ddb)).toEqual([CALENDAR_KEY]);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-root', role: 'superuser', status: 200 })]);
  });

  it('answers 500 and reads nothing more when the gate cannot read the calendar', async () => {
    failAccess(ddb, new Error('gate down'));
    const response = await handler(caller('admin'));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(callsPastTheGate(ddb)).toHaveLength(0);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', userId: 'sub-admin', outcome: 'error', status: 500, reason: { name: 'Error', message: 'gate down' } })]);
  });

  it('answers 401 without an authorizer context', async () => {
    const response = await handler(eventWith(undefined, DAY));
    expect(response.statusCode).toBe(401);
    expect(ddb.calls()).toHaveLength(0);
  });

  it.each([
    { name: 'AC-33: a span of more than 31 days', query: { from: '2026-11-01', to: '2026-12-15' }, field: 'to' },
    { name: 'from after to', query: { from: '2026-11-17', to: '2026-11-16' }, field: 'to' },
    { name: 'an invalid date', query: { from: '2026-02-30', to: '2026-03-01' }, field: 'from' },
    { name: 'a missing to', query: { from: '2026-11-16' }, field: 'to' },
    { name: 'no query string', query: null, field: 'from, to' },
    { name: 'an unknown parameter', query: { ...DAY, username: 'bob' }, field: 'username' },
    { name: 'a repeated parameter (joined with a comma)', query: { from: '2026-11-16,2026-11-17', to: '2026-11-17' }, field: 'from' },
  ])('answers 400 invalid_request for $name, to both roles, and reads nothing', async ({ query, field }) => {
    for (const who of ['alice', 'admin']) {
      ddb.resetHistory();
      const response = await handler(caller(who, query));
      expect(response.statusCode).toBe(400);
      expect(body(response)).toEqual({ error: 'invalid_request', message: `Invalid input: ${field}` });
      expect(callsPastTheGate(ddb)).toHaveLength(0);
    }
  });

  it('accepts exactly 31 days', async () => {
    const response = await handler(caller('alice', { from: '2026-11-01', to: '2026-12-01' }));
    expect(response.statusCode).toBe(200);
    expect((body(response).days as unknown[]).length).toBe(31);
  });

  it('answers 500 with a generic body when DynamoDB fails', async () => {
    ddb.on(QueryCommand).rejects(new Error('secret detail'));
    const response = await handler(caller('alice'));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
  });

  it.each(['admin', 'alice', 'nobody'])('answers 500 to every caller (%s) when the time zone is invalid', async (who) => {
    handler = await load('Not/AZone');
    const response = await handler(caller(who));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'The calendar is not configured' });
    expect(ddb.calls()).toHaveLength(0);
  });
});

describe('getCalendar handler logging', () => {
  it.each([
    { who: 'alice', userId: ALICE_SUB, role: 'user' },
    { who: 'admin', userId: 'sub-admin', role: 'admin' },
  ])('writes one info line with from and to, and no appointment data ($who)', async ({ who, userId, role }) => {
    await handler(caller(who, { from: '2026-11-16', to: '2026-11-22' }));
    expect(logLines()).toEqual([
      {
        timestamp: expect.any(String),
        level: 'info',
        requestId: 'req-1',
        route: ROUTE,
        userId,
        calendarId: '00000000000000000000000000',
        role,
        from: '2026-11-16',
        to: '2026-11-22',
        outcome: 'ok',
        status: 200,
        durationMs: expect.any(Number),
      },
    ]);
    const log = output.join('');
    for (const secret of ['bob', 'Bob', 'Bianchi', 'Rossi', '@example.com', 'First lesson', 'bob secret note', a.appointmentId, BOB_09.appointment.appointmentId, 'Studio']) {
      expect(log).not.toContain(secret);
    }
  });

  it('never sends a User another User’s identifier, name, appointment id or note', async () => {
    const response = await handler(caller('alice'));
    for (const secret of ['bob', 'Bob', 'Bianchi', 'bob secret note', BOB_09.appointment.appointmentId, '"user":', '"userId"', 'typeNameAtBooking', 'version']) {
      expect(response.body).not.toContain(secret);
    }
  });

  it('logs a refused query without the parameters’ values beyond from and to', async () => {
    await handler(caller('alice', { from: '2026-11-16', to: '2026-11-16', note: 'xyz' }));
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', outcome: 'invalid_request', status: 400 })]);
    expect(output.join('')).not.toContain('xyz');
  });

  it('logs a failure at error level with the reason, from and to', async () => {
    ddb.on(QueryCommand).rejects(new Error('network down'));
    await handler(caller('alice'));
    expect(logLines()).toEqual([
      expect.objectContaining({ level: 'error', outcome: 'error', status: 500, ...DAY, reason: { name: 'Error', message: 'network down' } }),
    ]);
  });
});

// A User's own booked times in other calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md section 6.2).
describe('getCalendar handler, busy in another calendar', () => {
  // A third calendar, whose identifier is nowhere else in these tests.
  const ELSEWHERE = '01M70Q0000Q7R2C9T5XH3KD8MV';
  const ELSEWHERE_APPT = '01M70NR5E0Q7R2C9T5XH3KD8ZZ';
  const busyPartition = (personId: string) => `PERSON#${personId}#BUSY`;
  const busyItem = (personId: string, start: string, end: string, calendarId: string, appointmentId: string) => ({ PK: busyPartition(personId), SK: `${start}#${appointmentId}`, end, calendarId });
  // What a person holds: 10:00–11:00 local in the other calendar, and alice's own 11:00 of this one.
  const holds = (personId: string) =>
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': busyPartition(personId) } }).resolves({
      Items: [
        busyItem(personId, '2026-11-16T09:00:00.000Z', '2026-11-16T10:00:00.000Z', ELSEWHERE, ELSEWHERE_APPT),
        busyItem(personId, a.start, a.end, CALENDAR_ID, a.appointmentId),
      ],
    });
  const personReads = () => ddb.commandCalls(QueryCommand).map((call) => call.args[0].input).filter((input) => String(input.ExpressionAttributeValues?.[':pk']).startsWith('PERSON#'));

  it('a User’s view holds the other calendar’s time as a start and an end alone, and offers no slot over it', async () => {
    holds(ALICE_SUB);
    const response = await handler(caller('alice'));
    expect(response.statusCode).toBe(200);
    const view = body(response) as { busyElsewhere: unknown; days: { slots: { start: string }[] }[] };
    // This calendar's own appointment is not among them: it is in `appointments`.
    expect(view.busyElsewhere).toEqual([{ start: '2026-11-16T09:00:00.000Z', end: '2026-11-16T10:00:00.000Z' }]);
    expect(response.body).toContain('"busyElsewhere":[{"start":"2026-11-16T09:00:00.000Z","end":"2026-11-16T10:00:00.000Z"}]}');
    // Nothing in the whole body says where: no calendar, and no appointment of the other calendar.
    for (const secret of ['calendarId', ELSEWHERE, ELSEWHERE_APPT, 'PERSON#']) expect(response.body).not.toContain(secret);
    expect(response.body!.match(/appointmentId/g)).toHaveLength(1);
    // The slot of 10:00 local, free in the example, is not offered.
    expect(view.days[0]!.slots.map((slot) => slot.start)).not.toContain('2026-11-16T09:00:00.000Z');
    expect(view.days[0]!.slots).toHaveLength(5);
    expect(output.join('')).not.toContain(ELSEWHERE);
    expect(output.join('')).not.toContain(ELSEWHERE_APPT);
  });

  it('reads the caller’s own booked times, by the token’s identifier, over the instants the view covers', async () => {
    await handler({ ...caller('alice', { from: '2026-11-16', to: '2026-11-22' }), body: JSON.stringify({ userId: 'sub-bob' }) });
    // From the local midnight of `from`, less the 24 h an appointment may last, to the local
    // midnight after `to`: Europe/Rome is one hour ahead of UTC in November.
    expect(personReads()).toEqual([
      expect.objectContaining({ ConsistentRead: true, ExpressionAttributeValues: { ':pk': busyPartition(ALICE_SUB), ':from': '2026-11-14T23:00:00.000Z', ':to': '2026-11-22T23:00:00.000Z' } }),
    ]);
  });

  it.each(['admin', 'root'])('the view of %s of the same range holds `busyElsewhere: []`, and the person’s partition is not read', async (who) => {
    // Whatever the Administrator, or anybody, holds elsewhere.
    for (const personId of [`sub-${who}`, ALICE_SUB, 'sub-bob']) holds(personId);
    const response = await handler(caller(who));
    expect(response.statusCode).toBe(200);
    expect(body(response).busyElsewhere).toEqual([]);
    expect(response.body!.endsWith(',"busyElsewhere":[]}')).toBe(true);
    expect(personReads()).toEqual([]);
    expect(JSON.stringify(ddb.calls().map((call) => call.args[0].input))).not.toContain('PERSON#');
    for (const secret of [ELSEWHERE, ELSEWHERE_APPT]) expect(response.body).not.toContain(secret);
  });

  it('answers a User 500 when the booked times cannot be read', async () => {
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': busyPartition(ALICE_SUB) } }).rejects(new Error('table down'));
    const response = await handler(caller('alice'));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
  });
});

// The calendar is the one the path names, and the gate is asked for that one
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 8.1 and 9.4).
describe('getCalendar handler, the calendar of the path', () => {
  beforeEach(() => stubOtherCalendar());

  it.each([
    { name: 'no calendarId in the path', event: () => inCalendar(caller('admin'), undefined) },
    { name: 'no path parameter at all', event: () => ({ ...caller('admin'), pathParameters: undefined }) },
    { name: 'a calendarId that is not a calendar’s identifier', event: () => inCalendar(caller('admin'), 'studio-rossi') },
    { name: 'a calendarId in lower case', event: () => inCalendar(caller('admin'), OTHER_ID.toLowerCase()) },
  ])('answers 400 invalid_request and reads nothing for $name', async ({ event }) => {
    const response = await handler(event());
    expect(response.statusCode).toBe(400);
    expect(body(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
    expect(ddb.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-admin', outcome: 'invalid_request', status: 400 })]);
    expect(logLines()[0]).not.toHaveProperty('calendarId');
    expect(logLines()[0]).not.toHaveProperty('role');
  });

  it('asks the gate for the calendar of the path: 404 calendar_not_found to the Administrator of another calendar, before the query is looked at', async () => {
    const response = await handler(inCalendar(caller('admin', { from: 'never', username: 'bob' }), OTHER_ID));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual(NO_CALENDAR);
    // The gate's two reads, of the path's calendar and of the caller's link to it, and no call past them.
    expect(keysRead()).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-admin' }]);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', userId: 'sub-admin', calendarId: OTHER_ID, outcome: 'not_found', status: 404 })]);
    expect(logLines()[0]).not.toHaveProperty('role');
    // The other way round: the second calendar's Administrator is nobody on the first.
    ddb.resetHistory();
    expect((await handler(eventWith(claimsOf('olga'), DAY))).statusCode).toBe(404);
    expect(callsPastTheGate(ddb)).toHaveLength(0);
  });

  it('reads the partitions of the calendar of the path, and answers nothing of another calendar', async () => {
    const response = await handler(inCalendar(eventWith(claimsOf('olga'), DAY), OTHER_ID));
    expect(response.statusCode).toBe(200);
    expect(keysRead().slice(0, 2)).toEqual([OTHER_KEY, { PK: OTHER_LINKS, SK: 'sub-olga' }]);
    expect(calendarsTouched()).toEqual([OTHER_ID]);
    expect(keysRead()).toContainEqual({ PK: `CAL#${OTHER_ID}#SETTINGS`, SK: 'SETTINGS' });
    // The appointments in the mocked table are the first calendar's.
    expect(body(response).appointments).toEqual([]);
    expect(people.cognito.calls()).toHaveLength(0);
    expect(logLines()).toEqual([expect.objectContaining({ userId: 'sub-olga', calendarId: OTHER_ID, role: 'admin', status: 200 })]);
  });
});
