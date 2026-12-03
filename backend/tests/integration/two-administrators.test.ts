import { addDays, localDateOf, toInstant, weekdayOf } from '@shared-calendar/shared';
import { readFileSync } from 'node:fs';
import { ulid } from 'ulid';
import {
  ADMIN,
  ADMIN_PASSWORD,
  ALICE,
  ALICE_PASSWORD,
  API_URL,
  BRUNO,
  BRUNO_PASSWORD,
  CARLA,
  CARLA_PASSWORD,
  DARIO,
  FIRST_CALENDAR,
  SECOND_CALENDAR,
  addressOf,
  api,
  calendarPath,
  createPerson,
  deleteMailItem,
  forgetMailsTo,
  getCalendarItem,
  getMailItem,
  idOf,
  queryCalendarPartition,
  removePersonIfPresent,
  removeTypesAndTheirs,
  signIn,
  subOf,
  waitForMails,
  type MadePerson,
} from './setup';

// The journey of two Administrators who must not see each other
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 12.3): its seven checks, end to end through sam
// local. Calendar A is the first seeded calendar, with its Administrator ADMIN; calendar B is the
// second, with its Administrator BRUNO. ALICE is a User of both, CARLA of A only. Three throw-away
// people are made straight in the local stack: one with a pending invitation to B and nothing
// else, one who is a User of B only, and one who is a User of B only and is then invited to A; a
// fourth address, which has no account, is invited to A.
//
// The file empties no table. Each Administrator creates one availability type of this file's own
// name and opens windows under it from 16:00 to 20:00 on four dates of its own, 40 to 43 days
// ahead; every appointment is booked by an Administrator, so that no setting of either calendar
// decides an answer. Before the tests and after them, the file takes away what it made, or what an
// interrupted run of it left: the appointments, the windows, the pattern, the types, the throw-away
// people, their mails, and the invitations the two calendars counted today.
//
// Secrets: tokens and passwords stay in variables. A failure message names the caller by a word
// ("A's Administrator") and the route, never a token.

const ZONE = 'Europe/Rome';
const today = () => localDateOf(new Date().toISOString(), ZONE);
// The four dates of this file: the day of the appointment in B and of the comparisons, two days of
// bookings sent together, and the day of B's weekly pattern.
const DAY = () => addDays(today(), 40);
const RACE_DAYS = () => [addDays(today(), 41), addDays(today(), 42)];
const PATTERN_DAY = () => addDays(today(), 43);
const at = (date: string, time: string) => toInstant(date, time, ZONE);

const TYPE_A = 'Two administrators A';
const TYPE_B = 'Two administrators B';
const NOTE_B = 'two administrators: typed in B';
const PENDING = 'twoadm-pending';
const B_USER = 'twoadm-b-user';
// A person invited to B whose invitation B's Administrator then withdraws.
const WITHDRAWN = 'twoadm-withdrawn';
// Two addresses of the same length, so that the two answers of an invitation can be compared to
// the byte count: the first has an account, the second has none.
const KNOWN = 'twoadm-known';
const FRESH = 'twoadm-fresh';

// A well-formed identifier that no account has, and the answers this file meets more than once.
const NOBODY = '00000000-0000-4000-8000-000000000000';
const CALENDAR_NOT_FOUND = { error: 'calendar_not_found', message: 'No calendar with this identifier' };
const INVITATION_NOT_FOUND = { error: 'invitation_not_found', message: 'No invitation to this calendar' };
const USER_BUSY = { error: 'user_busy', message: 'The User already has an appointment at this time' };

// ── A request with its answer as sent ───────────────────────────────────────────────────────────

/** An answer as it came: the status, the body's text untouched, and the headers. */
type Raw = { status: number; text: string; headers: Record<string, string> };

// One request whose body is sent as the text given (so a body that is not JSON can be sent), and
// whose answer is kept as text: two answers can then be compared byte for byte.
async function raw(method: string, path: string, token: string, body?: string): Promise<Raw> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body,
  });
  return { status: res.status, text: await res.text(), headers: Object.fromEntries(res.headers.entries()) };
}
const json = (body: unknown) => (body === undefined ? undefined : JSON.stringify(body));
// What of an answer may not differ between two callers: the status, the body's bytes, its type.
const shape = (res: Raw) => ({ status: res.status, text: res.text, contentType: res.headers['content-type'] });

// ── The routes, read from the template ──────────────────────────────────────────────────────────

type Route = { method: string; path: string };

// Every route of the API: the `Method` and `Path` of each `HttpApi` event of backend/template.yaml,
// read as text (the tests run in backend/). An event that has not both is an error, so that no
// route is left out silently.
function routesOfTemplate(): Route[] {
  const lines = readFileSync('template.yaml', 'utf8').split('\n');
  const routes: Route[] = [];
  lines.forEach((line, index) => {
    if (!/^\s*Type:\s*HttpApi\s*$/.test(line)) return;
    const event = lines.slice(index + 1, index + 8).join('\n');
    const method = /^\s*Method:\s*['"]?([A-Za-z]+)['"]?\s*$/m.exec(event)?.[1];
    const path = /^\s*Path:\s*['"]?(\/\S*?)['"]?\s*$/m.exec(event)?.[1];
    if (!method || !path) throw new Error(`template.yaml line ${index + 1}: an HttpApi event whose Method or Path cannot be read`);
    routes.push({ method: method.toUpperCase(), path });
  });
  return routes;
}

const CALENDAR_PREFIX = '/calendars/{calendarId}';
const key = (route: Route) => `${route.method} ${route.path}`;

/** What fills the path parameters of a route: an identifier of the right shape for each, and a date. */
type PathValues = { typeId: string; patternId: string; windowId: string; appointmentId: string; userId: string; date: string };

// A route's path with every parameter filled. A parameter this file does not know is an error: the
// route is then not tested, and the test must say so by failing.
function fill(route: Route, calendarId: string, values: PathValues): string {
  return route.path.replace(/\{([^}]+)\}/g, (_, name: string) => {
    if (name === 'calendarId') return calendarId;
    const value = (values as Record<string, string | undefined>)[name];
    if (value === undefined) throw new Error(`${key(route)}: no value for the path parameter {${name}}; give it one in PathValues`);
    return value;
  });
}

// A body each route that takes one would accept from the calendar's own Administrator, by route;
// `null` for a route that takes none. A route that writes (POST, PUT, PATCH) and is not listed is
// an error: whoever adds the route adds its line.
const BODIES: Record<string, ((values: PathValues) => unknown) | null> = {
  'PUT /calendars/{calendarId}/settings': () => ({ cancellationNoticeHours: 1, minBookingNoticeHours: 1, bookingHorizonDays: 3, maxFutureAppointmentsPerUser: 1 }),
  'POST /calendars/{calendarId}/types': () => ({ name: 'Made from outside' }),
  'PUT /calendars/{calendarId}/types/{typeId}': () => ({ name: 'Taken over' }),
  'POST /calendars/{calendarId}/patterns': (v) => ({ weekday: weekdayOf(v.date), start: '04:00', end: '05:00', typeId: v.typeId, validFrom: v.date, validUntil: v.date }),
  'PUT /calendars/{calendarId}/patterns/{patternId}': (v) => ({ weekday: weekdayOf(v.date), start: '04:00', end: '05:00', typeId: v.typeId, validFrom: v.date, validUntil: v.date }),
  'PUT /calendars/{calendarId}/overrides/{date}': () => ({ windows: [] }),
  'POST /calendars/{calendarId}/windows': (v) => ({ date: v.date, start: '04:00', end: '05:00', typeId: v.typeId }),
  'POST /calendars/{calendarId}/appointments': (v) => ({ userId: v.userId, start: at(v.date, '16:00') }),
  'PATCH /calendars/{calendarId}/appointments/{appointmentId}': () => ({ note: 'written from outside' }),
  'POST /calendars/{calendarId}/appointments/{appointmentId}/cancel': null,
  'POST /calendars/{calendarId}/appointments/{appointmentId}/change': (v) => ({ start: at(v.date, '19:00') }),
  'POST /calendars/{calendarId}/mail': (v) => ({ from: v.date, to: v.date }),
  'PUT /calendars/{calendarId}/mail/settings': () => ({ dailyEnabled: true, dailyHour: 3 }),
  'POST /calendars/{calendarId}/users': () => ({ email: addressOf('twoadm-outside') }),
  'POST /calendars/{calendarId}/users/{userId}/invitation': null,
  'PUT /calendars/{calendarId}': () => ({ name: 'Taken over' }),
  'POST /calendars/{calendarId}/administrator/invitation': null,
  'PUT /calendars/{calendarId}/privacy': () => ({ privacyNotice: 'Written from outside' }),
  'PUT /calendars/{calendarId}/assistant/global-key': () => ({ allowed: false }),
  'PUT /calendars/{calendarId}/assistant/key': () => ({ key: 'sk-ant-fake-key-typed-from-outside', responsible: true }),
  'POST /calendars/{calendarId}/assistant/key/check': null,
};
// The one route of a calendar that a person with a pending invitation is let into: the calendar's
// own privacy notice, which they read before they answer (docs/GDPR_ANALYSIS.md section 6, G1).
const NOTICE_READ = 'GET /calendars/{calendarId}/privacy';
const NOTICE_B = 'two administrators: the notice of B';
// The query of the routes that need one to answer their own caller.
const QUERIES: Record<string, (values: PathValues) => string> = {
  'GET /calendars/{calendarId}/view': (v) => `?from=${v.date}&to=${v.date}`,
  'GET /calendars/{calendarId}/appointments': (v) => `?from=${v.date}&to=${v.date}&status=all`,
};

/** A request ready to send but for the caller: the method, the path with its query, the body's text. */
type Built = { method: string; path: string; body: string | undefined };

// The request an Administrator of the calendar could have sent.
function plausible(route: Route, calendarId: string, values: PathValues): Built {
  const writes = ['POST', 'PUT', 'PATCH'].includes(route.method);
  if (writes && !(key(route) in BODIES)) throw new Error(`${key(route)}: no body in BODIES; add the body the route takes, or null when it takes none`);
  const body = writes ? BODIES[key(route)]?.(values) : undefined;
  return { method: route.method, path: fill(route, calendarId, values) + (QUERIES[key(route)]?.(values) ?? ''), body: json(body) };
}

// The same route with a query no route accepts and, where the method carries a body, one that is
// not JSON: a request each handler refuses with 400 once the caller is inside the calendar.
function invalid(route: Route, calendarId: string, values: PathValues): Built {
  return { method: route.method, path: `${fill(route, calendarId, values)}?from=not-a-date&bogus=1`, body: route.method === 'GET' ? undefined : '{not json' };
}

// ── The two calendars ───────────────────────────────────────────────────────────────────────────

type Calendar = { id: string; name: string };
const pk = (calendar: Calendar, kind: string) => `CAL#${calendar.id}#${kind}`;

// Everything a calendar holds in the table, partition by partition, with the calendar's own item
// (its name, its state) and the item of its name: read before and after the requests of a
// stranger, the two must be equal.
async function stored(calendar: Calendar): Promise<Record<string, unknown>> {
  const kinds = ['LOCK', 'SETTINGS', 'LINK', 'TYPE', 'PATTERN', 'OVERRIDE', 'WINDOW', 'APPT', 'EVENT'];
  const partitions = await Promise.all(kinds.map((kind) => queryCalendarPartition(pk(calendar, kind))));
  const itself = await getCalendarItem('CALENDARS', calendar.id);
  const name = await getCalendarItem(`CALNAME#${calendar.name.toLowerCase()}`, 'CALNAME');
  return { ...Object.fromEntries(kinds.map((kind, index) => [kind, partitions[index]])), itself, name };
}

// The invitations a calendar counted today, in the local table `mail`: 0 when it counted none.
const invitationsCounted = async (calendar: Calendar) => ((await getMailItem(`INVITES#${calendar.id}`, today()))?.count as number | undefined) ?? 0;

let adminToken: string;
let brunoToken: string;
let aliceToken: string;
let carlaToken: string;
let pending: MadePerson;
let pendingToken: string;
let bUser: MadePerson;
let aliceId: string;
let carlaId: string;

// What each Administrator made in their calendar, by identifier.
const a = { typeId: '', windowId: '' };
const b = { typeId: '', windowId: '', patternId: '', appointmentId: '' };
// alice's appointment in B: 17:00 to 18:00 on DAY.
const BUSY_START = () => at(DAY(), '17:00');
const BUSY_END = () => at(DAY(), '18:00');

// Everything of B that must never be answered to a person of A alone: identifiers, names, the
// words B's Administrator typed, and the people of B alone.
const wordsOfB = async () => [
  SECOND_CALENDAR.id,
  SECOND_CALENDAR.name,
  BRUNO,
  subOf(brunoToken),
  'Munari',
  DARIO,
  (await idOf(DARIO)) as string,
  pending.email,
  pending.id,
  bUser.email,
  bUser.id,
  TYPE_B,
  NOTE_B,
  NOTICE_B,
  b.typeId,
  b.windowId,
  b.patternId,
  b.appointmentId,
];

async function cleanUp(): Promise<void> {
  const [from, to] = [DAY(), PATTERN_DAY()];
  await removeTypesAndTheirs(FIRST_CALENDAR, adminToken, [TYPE_A], from, to);
  await removeTypesAndTheirs(SECOND_CALENDAR, brunoToken, [TYPE_B], from, to);
  for (const name of [PENDING, B_USER, KNOWN, FRESH, WITHDRAWN]) {
    await removePersonIfPresent(name);
    await forgetMailsTo(addressOf(name));
  }
  for (const calendar of [FIRST_CALENDAR, SECOND_CALENDAR]) await deleteMailItem(`INVITES#${calendar.id}`, today());
  // The notice the last test gives B, when a run was interrupted before it took it away.
  await api('PUT', calendarPath('/privacy', SECOND_CALENDAR), brunoToken, { privacyNotice: null });
}

// One type and its windows 16:00–20:00 on the given dates, made by the calendar's Administrator.
async function open(calendar: Calendar, token: string, name: string, dates: string[]): Promise<{ typeId: string; windowId: string }> {
  const type = await api('POST', calendarPath('/types', calendar), token, { name });
  expect(type.status).toBe(201);
  const typeId = type.body?.typeId as string;
  const windowIds: string[] = [];
  for (const date of dates) {
    const window = await api('POST', calendarPath('/windows', calendar), token, { date, start: '16:00', end: '20:00', typeId });
    expect(window.status, `the window of ${date}`).toBe(201);
    windowIds.push(window.body?.windowId as string);
  }
  return { typeId, windowId: windowIds[0]! };
}

// An Administrator's booking for a User of their calendar, one hour unless an end is given.
const book = (calendar: Calendar, token: string, body: Record<string, unknown>) => raw('POST', calendarPath('/appointments', calendar), token, JSON.stringify(body));

beforeAll(async () => {
  adminToken = await signIn(ADMIN, ADMIN_PASSWORD);
  brunoToken = await signIn(BRUNO, BRUNO_PASSWORD);
  aliceToken = await signIn(ALICE, ALICE_PASSWORD);
  carlaToken = await signIn(CARLA, CARLA_PASSWORD);
  aliceId = subOf(aliceToken);
  carlaId = subOf(carlaToken);
  await cleanUp();

  pending = await createPerson(PENDING, { calendarId: SECOND_CALENDAR.id, link: { state: 'pending' } });
  pendingToken = await signIn(pending.email, pending.password);
  bUser = await createPerson(B_USER, { calendarId: SECOND_CALENDAR.id });

  const dates = [DAY(), ...RACE_DAYS()];
  Object.assign(a, await open(FIRST_CALENDAR, adminToken, TYPE_A, dates));
  Object.assign(b, await open(SECOND_CALENDAR, brunoToken, TYPE_B, dates));
  // B also holds a weekly pattern, of one day, and alice's appointment with a note.
  const pattern = await api('POST', calendarPath('/patterns', SECOND_CALENDAR), brunoToken, {
    weekday: weekdayOf(PATTERN_DAY()), start: '16:00', end: '17:00', typeId: b.typeId, validFrom: PATTERN_DAY(), validUntil: PATTERN_DAY(),
  });
  expect(pattern.status).toBe(201);
  b.patternId = pattern.body?.patternId as string;
  const booked = await api('POST', calendarPath('/appointments', SECOND_CALENDAR), brunoToken, { userId: aliceId, start: BUSY_START(), note: NOTE_B });
  expect(booked.status).toBe(201);
  b.appointmentId = booked.body?.appointmentId as string;
}, 120_000);

afterAll(async () => {
  await cleanUp();
}, 120_000);

// Explained in simple words in docs/journeys/backend/two-administrators.md.
describe('two Administrators who must not see each other', () => {
  // The three callers who are nothing on B: A's Administrator, A's User, and the person B invited
  // who has not answered. The word is what a failure message names them by.
  const strangers = (): [string, string][] => [
    ["A's Administrator", adminToken],
    ["A's User", carlaToken],
    ['the person with a pending invitation to B', pendingToken],
  ];
  // The path parameters of the requests on B: B's own identifiers, so that a route that let a
  // stranger in would find something to answer or to change.
  const valuesOfB = (): PathValues => ({ typeId: b.typeId, patternId: b.patternId, windowId: b.windowId, appointmentId: b.appointmentId, userId: pending.id, date: DAY() });

  // Sends every route of a calendar's path to B as each stranger, built by `build`, and to a
  // calendar that does not exist as A's Administrator: every answer must be that one, to the byte.
  async function everyRouteAnswersNotFound(build: (route: Route, calendarId: string, values: PathValues) => Built): Promise<number> {
    const routes = routesOfTemplate().filter((route) => route.path.startsWith(CALENDAR_PREFIX));
    const nowhere = ulid();
    for (const route of routes) {
      const absent = build(route, nowhere, valuesOfB());
      const reference = await raw(absent.method, absent.path, adminToken, absent.body);
      expect(reference.status, `${key(route)} on a calendar that does not exist`).toBe(404);
      expect(JSON.parse(reference.text), `${key(route)} on a calendar that does not exist`).toEqual(CALENDAR_NOT_FOUND);
      const onB = build(route, SECOND_CALENDAR.id, valuesOfB());
      for (const [who, token] of strangers()) {
        // The invited person may read B's notice: the last test says what they are answered.
        if (key(route) === NOTICE_READ && token === pendingToken) continue;
        const res = await raw(onB.method, onB.path, token, onB.body);
        expect(shape(res), `${key(route)} on B as ${who}`).toEqual(shape(reference));
        expect(res.headers['content-length'], `${key(route)} on B as ${who}`).toBe(reference.headers['content-length']);
      }
    }
    return routes.length;
  }

  it('1. the template names at least 30 routes under /calendars/{calendarId} and three under /me that name a calendar, and this file can build a request for each', () => {
    const routes = routesOfTemplate();
    // Every HttpApi event of the template was read: none was passed over by the reading.
    expect(routes).toHaveLength(readFileSync('template.yaml', 'utf8').split('\n').filter((line) => /^\s*Type:\s*HttpApi\s*$/.test(line)).length);
    expect(new Set(routes.map(key)).size).toBe(routes.length);
    const ofCalendar = routes.filter((route) => route.path.startsWith(CALENDAR_PREFIX));
    expect(ofCalendar.length).toBeGreaterThanOrEqual(30);
    // Building throws for a path parameter or a body this file does not know.
    for (const route of ofCalendar) {
      expect(plausible(route, SECOND_CALENDAR.id, valuesOfB()).path).not.toMatch(/[{}]/);
      expect(invalid(route, SECOND_CALENDAR.id, valuesOfB()).path).not.toMatch(/[{}]/);
    }
    // No route names a calendar anywhere but under /calendars/{calendarId} or /me.
    const naming = routes.filter((route) => route.path.includes('{calendarId}'));
    expect(naming.filter((route) => !route.path.startsWith(CALENDAR_PREFIX) && !route.path.startsWith('/me/'))).toEqual([]);
    expect(naming.filter((route) => route.path.startsWith('/me/')).length).toBeGreaterThanOrEqual(3);
  });

  it('1. every route that names a calendar, called on B by A’s Administrator, by A’s User and by a person with a pending invitation to B, answers the 404 of a calendar that does not exist, and B is as it was', async () => {
    const before = await stored(SECOND_CALENDAR);
    const counted = await invitationsCounted(SECOND_CALENDAR);
    const mailSettings = await api('GET', calendarPath('/mail/settings', SECOND_CALENDAR), brunoToken);
    expect(mailSettings.status).toBe(200);

    expect(await everyRouteAnswersNotFound(plausible)).toBeGreaterThanOrEqual(30);

    expect(await stored(SECOND_CALENDAR)).toEqual(before);
    expect(await invitationsCounted(SECOND_CALENDAR)).toBe(counted);
    expect(await api('GET', calendarPath('/mail/settings', SECOND_CALENDAR), brunoToken)).toEqual(mailSettings);
    // No account was made for the address a stranger asked B to invite.
    expect(await idOf(addressOf('twoadm-outside'))).toBeUndefined();
  }, 300_000);

  it('1. the same routes with a query no route accepts and a body that is not JSON answer the same 404: the gate answers before the request is read', async () => {
    const before = await stored(SECOND_CALENDAR);
    expect(await everyRouteAnswersNotFound(invalid)).toBeGreaterThanOrEqual(30);
    expect(await stored(SECOND_CALENDAR)).toEqual(before);
    // The same request from B's own Administrator is read, and refused for what it holds.
    const read = invalid({ method: 'GET', path: `${CALENDAR_PREFIX}/view` }, SECOND_CALENDAR.id, valuesOfB());
    expect((await raw(read.method, read.path, brunoToken)).status).toBe(400);
    const written = invalid({ method: 'PUT', path: `${CALENDAR_PREFIX}/settings` }, SECOND_CALENDAR.id, valuesOfB());
    expect((await raw(written.method, written.path, brunoToken, written.body)).status).toBe(400);
  }, 300_000);

  it('1. the routes under /me that name a calendar, called for B by A’s Administrator and A’s User, answer their own not-found and change no link', async () => {
    // What each of these routes answers a person who has no link to the calendar. A route under
    // /me that names a calendar and is not listed here is an error.
    const expected: Record<string, { error: string; message: string }> = {
      'POST /me/invitations/{calendarId}/accept': INVITATION_NOT_FOUND,
      'POST /me/invitations/{calendarId}/decline': INVITATION_NOT_FOUND,
      'DELETE /me/calendars/{calendarId}': CALENDAR_NOT_FOUND,
    };
    const routes = routesOfTemplate().filter((route) => route.path.startsWith('/me/') && route.path.includes('{calendarId}'));
    expect(routes.length).toBeGreaterThanOrEqual(3);
    const linksOfB = await queryCalendarPartition(pk(SECOND_CALENDAR, 'LINK'));
    const linksOf = async (id: string) => queryCalendarPartition(`PERSON#${id}#LINK`);
    const own = [await linksOf(subOf(adminToken)), await linksOf(carlaId)];
    const nowhere = ulid();

    for (const route of routes) {
      if (!(key(route) in expected)) throw new Error(`${key(route)}: say in this test what it answers a person with no link to the calendar`);
      for (const [who, token] of strangers().slice(0, 2)) {
        const res = await raw(route.method, fill(route, SECOND_CALENDAR.id, valuesOfB()), token);
        expect(res.status, `${key(route)} for B as ${who}`).toBe(404);
        expect(JSON.parse(res.text), `${key(route)} for B as ${who}`).toEqual(expected[key(route)]);
        // The very answer of a calendar that does not exist.
        expect(shape(res), `${key(route)} for B as ${who}`).toEqual(shape(await raw(route.method, fill(route, nowhere, valuesOfB()), token)));
      }
    }

    expect(await queryCalendarPartition(pk(SECOND_CALENDAR, 'LINK'))).toEqual(linksOfB);
    expect([await linksOf(subOf(adminToken)), await linksOf(carlaId)]).toEqual(own);
    // Both callers still have their account: leaving a calendar one is not in ends nothing.
    expect(await idOf(ADMIN)).toBe(subOf(adminToken));
    expect(await idOf(CARLA)).toBe(carlaId);
  });

  it('2. inviting an address that has an account and one that has none: the same status, the same headers, the same body but for the two values', async () => {
    // The address with an account is a User of B alone: A's Administrator must not learn it.
    const known = await createPerson(KNOWN, { calendarId: SECOND_CALENDAR.id });
    const knownEmail = addressOf(KNOWN);
    const freshEmail = addressOf(FRESH);
    expect(freshEmail).toHaveLength(knownEmail.length);
    expect(await idOf(freshEmail)).toBeUndefined();

    const invite = (email: string) => raw('POST', calendarPath('/users', FIRST_CALENDAR), adminToken, JSON.stringify({ email }));
    const withAccount = await invite(knownEmail);
    const without = await invite(freshEmail);
    const freshId = (await idOf(freshEmail)) as string;

    expect(withAccount.status).toBe(202);
    expect(without.status).toBe(withAccount.status);
    const bodyWith = JSON.parse(withAccount.text) as Record<string, unknown>;
    const bodyWithout = JSON.parse(without.text) as Record<string, unknown>;
    expect(bodyWith).toEqual({ userId: known.id, email: knownEmail, status: 'pending' });
    expect(bodyWithout).toEqual({ userId: freshId, email: freshEmail, status: 'pending' });
    // The same fields in the same order, and the two identifiers of one length: the bodies have
    // the same number of bytes, and the answers the same headers.
    expect(Object.keys(bodyWithout)).toEqual(Object.keys(bodyWith));
    expect(freshId).toHaveLength(known.id.length);
    expect(without.text).toHaveLength(withAccount.text.length);
    expect(without.text.replace(freshId, known.id).replace(freshEmail, knownEmail)).toBe(withAccount.text);
    expect(without.headers['content-type']).toBe(withAccount.headers['content-type']);
    expect(without.headers['content-length']).toBe(withAccount.headers['content-length']);
    expect(Object.keys(without.headers).sort()).toEqual(Object.keys(withAccount.headers).sort());

    // The two rows of A's list look the same too: a pending person, the address only.
    const users = (await api('GET', calendarPath('/users', FIRST_CALENDAR), adminToken)).body?.users as ({ email: string } & Record<string, unknown>)[];
    const rowWith = users.find((user) => user.email === knownEmail);
    const rowWithout = users.find((user) => user.email === freshEmail);
    expect(rowWith).toEqual({ userId: known.id, email: knownEmail, invitedAt: expect.any(String), status: 'pending' });
    expect(Object.keys(rowWithout ?? {})).toEqual(Object.keys(rowWith ?? {}));
    // The person who had an account is told by the mailer's mail; it waits here so that the mail
    // is in the fake before the file forgets it.
    expect(await waitForMails(knownEmail, 1)).toHaveLength(1);
  });

  it('3. A’s list of Users holds nothing of B, and the row of the person of two calendars has the fields of the row of the person of one', async () => {
    const res = await raw('GET', calendarPath('/users', FIRST_CALENDAR), adminToken);
    expect(res.status).toBe(200);
    const users = (JSON.parse(res.text) as { users: ({ email: string } & Record<string, unknown>)[] }).users;
    const alice = users.find((user) => user.email === ALICE)!;
    const carla = users.find((user) => user.email === CARLA)!;
    expect(alice).toMatchObject({ userId: aliceId, status: 'accepted' });
    expect(carla).toMatchObject({ userId: carlaId, status: 'accepted' });
    // The same fields, in the same order, each of the same kind of value.
    expect(Object.keys(alice)).toEqual(Object.keys(carla));
    expect(Object.keys(alice).sort()).toEqual(['acceptedAt', 'address', 'email', 'familyName', 'givenName', 'invitedAt', 'status', 'userId']);
    expect(Object.values(alice).map((value) => typeof value)).toEqual(Object.values(carla).map((value) => typeof value));
    // Every row holds only the fields a row may hold: none counts or names a person's calendars.
    for (const user of users) {
      expect(Object.keys(user).filter((field) => !Object.keys(alice).includes(field)), user.status as string).toEqual([]);
    }
    // Nothing of B anywhere in the answer: no identifier, no name, nothing its Administrator typed,
    // nobody of B alone.
    for (const word of await wordsOfB()) expect(res.text).not.toContain(word);
    // The person B invited who is also invited to A is in the list as A's own invitation only.
    expect(res.text).toContain(addressOf(KNOWN));
  });

  it('4. an identifier of B (an appointment, a type, a pattern, a window, a User) in a route of A answers that route’s own 404, the very answer of an identifier that exists nowhere', async () => {
    const before = [await stored(FIRST_CALENDAR), await stored(SECOND_CALENDAR)];
    const unknown = ulid();
    const pattern = { weekday: weekdayOf(PATTERN_DAY()), start: '16:00', end: '17:00', typeId: a.typeId, validFrom: PATTERN_DAY(), validUntil: PATTERN_DAY() };
    // Each request is sent twice on A's path by A's Administrator: with B's identifier, then with
    // one that exists nowhere. `rest` builds what follows the calendar from the identifier.
    const requests: [string, (id: string) => string, string, string, string, unknown?][] = [
      ['PATCH', (id) => `/appointments/${id}`, b.appointmentId, unknown, 'appointment_not_found', { note: 'seen from A' }],
      ['POST', (id) => `/appointments/${id}/cancel`, b.appointmentId, unknown, 'appointment_not_found'],
      ['POST', (id) => `/appointments/${id}/change`, b.appointmentId, unknown, 'appointment_not_found', { start: at(DAY(), '19:00') }],
      ['PUT', (id) => `/types/${id}`, b.typeId, unknown, 'type_not_found', { name: 'Taken over' }],
      ['DELETE', (id) => `/types/${id}`, b.typeId, unknown, 'type_not_found'],
      ['PUT', (id) => `/patterns/${id}`, b.patternId, unknown, 'pattern_not_found', pattern],
      ['DELETE', (id) => `/patterns/${id}`, b.patternId, unknown, 'pattern_not_found'],
      ['DELETE', (id) => `/windows/${id}`, b.windowId, unknown, 'window_not_found'],
      ['DELETE', (id) => `/users/${id}`, bUser.id, NOBODY, 'user_not_found'],
      ['POST', (id) => `/users/${id}/invitation`, bUser.id, NOBODY, 'user_not_found'],
    ];
    for (const [method, rest, ofB, nowhere, code, body] of requests) {
      const res = await raw(method, calendarPath(rest(ofB), FIRST_CALENDAR), adminToken, json(body));
      expect(res.status, `${method} ${rest('…')}`).toBe(404);
      expect(JSON.parse(res.text), `${method} ${rest('…')}`).toMatchObject({ error: code });
      expect(shape(res), `${method} ${rest('…')}`).toEqual(shape(await raw(method, calendarPath(rest(nowhere), FIRST_CALENDAR), adminToken, json(body))));
    }
    // A booking in A for a User of B alone: the person is no User here, as nobody is.
    const start = at(DAY(), '19:00');
    const forBUser = await book(FIRST_CALENDAR, adminToken, { userId: bUser.id, start });
    expect(forBUser.status).toBe(404);
    expect(JSON.parse(forBUser.text)).toEqual({ error: 'user_not_found', message: 'No user with this identifier' });
    expect(shape(forBUser)).toEqual(shape(await book(FIRST_CALENDAR, adminToken, { userId: NOBODY, start })));
    // alice holds the appointment, in B: on A's path it is not hers either.
    for (const [method, rest, body] of [['PATCH', `/appointments/${b.appointmentId}`, { note: 'mine' }], ['POST', `/appointments/${b.appointmentId}/cancel`, undefined]] as const) {
      const res = await raw(method, calendarPath(rest, FIRST_CALENDAR), aliceToken, json(body));
      expect(res.status).toBe(404);
      expect(shape(res)).toEqual(shape(await raw(method, calendarPath(rest.replace(b.appointmentId, unknown), FIRST_CALENDAR), aliceToken, json(body))));
    }
    // A window and a pattern of A under B's type: that type does not exist in A.
    for (const [rest, body] of [['/windows', { date: PATTERN_DAY(), start: '16:00', end: '17:00' }], ['/patterns', pattern]] as const) {
      const res = await raw('POST', calendarPath(rest, FIRST_CALENDAR), adminToken, json({ ...body, typeId: b.typeId }));
      expect(JSON.parse(res.text), `POST ${rest}`).toMatchObject({ error: 'type_not_found' });
      expect(shape(res), `POST ${rest}`).toEqual(shape(await raw('POST', calendarPath(rest, FIRST_CALENDAR), adminToken, json({ ...body, typeId: unknown }))));
    }

    // Nothing was written in either calendar; B's User is still B's User, with their account.
    expect([await stored(FIRST_CALENDAR), await stored(SECOND_CALENDAR)]).toEqual(before);
    expect(await idOf(bUser.email)).toBe(bUser.id);
  });

  it('5. alice is booked in B: in A alice’s view holds the time in busyElsewhere as a start and an end, the Administrator’s view holds nothing of it and still offers that hour, and the Administrator’s booking of alice at that time is 409 user_busy with the very body of a User busy in A', async () => {
    const view = `/view?from=${DAY()}&to=${DAY()}`;
    type View = { busyElsewhere: Record<string, unknown>[]; appointments: { start: string; user?: { userId: string } }[]; days: { slots: { start: string }[]; busy?: { start: string }[] }[] };

    // alice's view of A: her time in B, a start and an end, and nothing else of B.
    const own = await raw('GET', calendarPath(view, FIRST_CALENDAR), aliceToken);
    expect(own.status).toBe(200);
    const ownView = JSON.parse(own.text) as View;
    expect(ownView.busyElsewhere).toEqual([{ start: BUSY_START(), end: BUSY_END() }]);
    expect(Object.keys(ownView.busyElsewhere[0]!).sort()).toEqual(['end', 'start']);
    expect(ownView.appointments).toEqual([]);
    expect(ownView.days[0]!.slots.map((slot) => slot.start)).not.toContain(BUSY_START());
    for (const word of await wordsOfB()) expect(own.text).not.toContain(word);

    // The view of A's Administrator, and of carla, over the same day: nothing of it.
    for (const token of [adminToken, carlaToken]) {
      const res = await raw('GET', calendarPath(view, FIRST_CALENDAR), token);
      expect(res.status).toBe(200);
      const other = JSON.parse(res.text) as View;
      expect(other.busyElsewhere).toEqual([]);
      expect(other.appointments).toEqual([]);
      expect(other.days[0]!.busy ?? []).toEqual([]);
      for (const word of await wordsOfB()) expect(res.text).not.toContain(word);
      // The Administrator is offered the hour as a free slot like any other: a slot left out
      // would say that somebody of A is busy somewhere else.
      if (token === adminToken) expect(other.days[0]!.slots.map((slot) => slot.start)).toContain(BUSY_START());
    }
    // Nor does A's list of appointments of that day, of every status, hold anything of alice or of
    // B. What it may hold is carla's appointment of an earlier run of this file, cancelled.
    const listed = await raw('GET', calendarPath(`/appointments?from=${DAY()}&to=${DAY()}&status=all`, FIRST_CALENDAR), adminToken);
    expect(listed.status).toBe(200);
    const appointments = (JSON.parse(listed.text) as { appointments: { status: string; user: { userId: string } }[] }).appointments;
    expect(appointments.filter((appointment) => appointment.status === 'booked' || appointment.user.userId !== carlaId)).toEqual([]);
    for (const word of [...(await wordsOfB()), aliceId]) expect(listed.text).not.toContain(word);

    // A User busy in A, for the comparison: carla, booked in A at 18:00.
    const carlaStart = at(DAY(), '18:00');
    expect((await book(FIRST_CALENDAR, adminToken, { userId: carlaId, start: carlaStart })).status).toBe(201);

    // A's Administrator books each of them at the time they are busy: alice in B, carla in A.
    // The whole hour, a part of it, and each with `overbook`, which lifts the capacity and never this.
    const part = (start: string) => ({ start: new Date(Date.parse(start) + 15 * 60_000).toISOString(), end: new Date(Date.parse(start) + 30 * 60_000).toISOString() });
    const tries: ((start: string) => Record<string, unknown>)[] = [
      (start) => ({ start }),
      (start) => ({ start, overbook: true }),
      (start) => part(start),
      (start) => ({ ...part(start), overbook: true }),
    ];
    for (const body of tries) {
      const busyInB = await book(FIRST_CALENDAR, adminToken, { userId: aliceId, ...body(BUSY_START()) });
      const busyInA = await book(FIRST_CALENDAR, adminToken, { userId: carlaId, ...body(carlaStart) });
      expect(busyInB.status).toBe(409);
      expect(JSON.parse(busyInB.text)).toEqual(USER_BUSY);
      // Byte for byte, and the same headers of the body.
      expect(busyInB.text).toBe(busyInA.text);
      expect(shape(busyInB)).toEqual(shape(busyInA));
      expect(busyInB.headers['content-length']).toBe(busyInA.headers['content-length']);
      expect(Object.keys(busyInB.headers).sort()).toEqual(Object.keys(busyInA.headers).sort());
    }
    // Nothing was booked for alice in A, and her booked times are the one of B.
    expect((await queryCalendarPartition(pk(FIRST_CALENDAR, 'APPT'))).filter((item) => item.userId === aliceId && item.date === DAY())).toEqual([]);
    expect((await queryCalendarPartition(`PERSON#${aliceId}#BUSY`)).filter((item) => item.SK.startsWith(BUSY_START()))).toEqual([
      { PK: `PERSON#${aliceId}#BUSY`, SK: `${BUSY_START()}#${b.appointmentId}`, end: BUSY_END(), calendarId: SECOND_CALENDAR.id },
    ]);
  });

  it('6. two bookings of alice at the same time, one in A and one in B, sent together, six times at six hours, then four times as a booking in A and a change in B: each time exactly one is 201 and one appointment exists', async () => {
    const starts = RACE_DAYS().flatMap((date) => ['16:00', '17:00', '18:00'].map((time) => at(date, time)));
    const losers: string[] = [];
    for (const [round, start] of starts.entries()) {
      const toA = () => book(FIRST_CALENDAR, adminToken, { userId: aliceId, start });
      const toB = () => book(SECOND_CALENDAR, brunoToken, { userId: aliceId, start });
      // Both leave before either is answered; which one is written first changes from round to round.
      const [inA, inB] = round % 2 === 0 ? await Promise.all([toA(), toB()]) : (await Promise.all([toB(), toA()])).reverse() as [Raw, Raw];
      expect([inA.status, inB.status].sort(), start).toEqual([201, 409]);
      const [winner, loser] = inA.status === 201 ? [FIRST_CALENDAR, inB] : [SECOND_CALENDAR, inA];
      const refusal = JSON.parse(loser.text) as { error: string };
      // The loser was refused for the person's time, or for a lock it lost three times.
      expect(['user_busy', 'concurrent_update'], start).toContain(refusal.error);
      losers.push(`${winner === FIRST_CALENDAR ? 'B' : 'A'} ${refusal.error}`);

      // One appointment over the two calendars, and one booked time of the person, the winner's.
      const appointments = [
        ...(await queryCalendarPartition(pk(FIRST_CALENDAR, 'APPT'))),
        ...(await queryCalendarPartition(pk(SECOND_CALENDAR, 'APPT'))),
      ].filter((item) => item.userId === aliceId && item.start === start && item.status === 'booked');
      expect(appointments.map((item) => item.PK), start).toEqual([pk(winner, 'APPT')]);
      const busy = (await queryCalendarPartition(`PERSON#${aliceId}#BUSY`)).filter((item) => item.SK.startsWith(`${start}#`));
      expect(busy.map((item) => item.calendarId), start).toEqual([winner.id]);
    }

    // Four more pairs, of two different routes: a booking of alice in A, and a change that moves
    // her appointment of B onto the same ten minutes. A change is refused as a booking is.
    const minutes = (date: string, from: number) => ({ start: at(date, `19:${String(from).padStart(2, '0')}`), end: at(date, `19:${from + 10}`) });
    const [first, second] = RACE_DAYS() as [string, string];
    const moved = await book(SECOND_CALENDAR, brunoToken, { userId: aliceId, ...minutes(second, 0) });
    expect(moved.status).toBe(201);
    let inB = (JSON.parse(moved.text) as { appointmentId: string }).appointmentId;
    for (const [round, from] of [0, 15, 30, 45].entries()) {
      const times = minutes(first, from);
      const toA = () => book(FIRST_CALENDAR, adminToken, { userId: aliceId, ...times });
      const toB = () => raw('POST', calendarPath(`/appointments/${inB}/change`, SECOND_CALENDAR), brunoToken, JSON.stringify(times));
      const [booking, change] = round % 2 === 0 ? await Promise.all([toA(), toB()]) : (await Promise.all([toB(), toA()])).reverse() as [Raw, Raw];
      expect([booking.status, change.status].sort(), times.start).toEqual([201, 409]);
      const refusal = JSON.parse((booking.status === 201 ? change : booking).text) as { error: string };
      expect(['user_busy', 'concurrent_update'], times.start).toContain(refusal.error);
      losers.push(`${booking.status === 201 ? 'the change in B' : 'the booking in A'} ${refusal.error}`);
      // A change that went through cancelled the appointment and booked another, which is the one to move next.
      if (change.status === 201) inB = (JSON.parse(change.text) as { booked: { appointmentId: string } }).booked.appointmentId;

      const busy = (await queryCalendarPartition(`PERSON#${aliceId}#BUSY`)).filter((item) => item.SK.startsWith(`${times.start}#`));
      expect(busy.map((item) => item.calendarId), times.start).toEqual([booking.status === 201 ? FIRST_CALENDAR.id : SECOND_CALENDAR.id]);
      // And she holds one appointment of B's own, wherever it is.
      expect((await queryCalendarPartition(`PERSON#${aliceId}#BUSY`)).filter((item) => item.SK.endsWith(`#${inB}`))).toHaveLength(1);
    }
    // Which request lost each pair, and what it was answered: for whoever reads the run.
    console.log(`two Administrators, check 6: the loser of each pair: ${losers.join(', ')}`);
  }, 120_000);

  it('7. GET /calendars and POST /calendars answer both Administrators 403 forbidden, the handler’s own answer; the super-user’s routes of a calendar are closed to a stranger and to the calendar’s own Administrator, and B is as it was', async () => {
    // The routes exist: the 403 is the handler's, with its body, not the answer `sam local` gives
    // for a path that has no route.
    const routes = routesOfTemplate().map(key);
    expect(routes).toContain('GET /calendars');
    expect(routes).toContain('POST /calendars');
    const forbidden = { status: 403, body: { error: 'forbidden', message: 'Not allowed for this account' } };
    const before = [await stored(FIRST_CALENDAR), await stored(SECOND_CALENDAR)];
    const listedByAdministrators: Raw[] = [];
    for (const [who, token] of [["A's Administrator", adminToken], ["B's Administrator", brunoToken], ["A's User", carlaToken]] as const) {
      const listed = await raw('GET', '/calendars', token);
      expect({ status: listed.status, body: JSON.parse(listed.text) as unknown }, `GET /calendars as ${who}`).toEqual(forbidden);
      expect(listed.text, `GET /calendars as ${who}`).not.toContain('Missing Authentication Token');
      // The refusal names no calendar, the caller's own neither.
      for (const word of [FIRST_CALENDAR.id, FIRST_CALENDAR.name, ...(await wordsOfB())]) expect(listed.text).not.toContain(word);
      listedByAdministrators.push(listed);
      expect(await api('POST', '/calendars', token, { name: 'Two administrators C', administratorEmail: addressOf('twoadm-outside') }), `POST /calendars as ${who}`).toEqual(forbidden);
    }
    // The two Administrators are answered the same bytes.
    expect(shape(listedByAdministrators[1]!)).toEqual(shape(listedByAdministrators[0]!));

    // The three routes of one calendar that the step of a calendar's life added, on B: a stranger
    // is answered the 404 of a calendar that does not exist, with B's true name in the body too;
    // B's own Administrator may rename B and nothing else.
    const nowhere = ulid();
    const onB: [string, string, unknown][] = [
      ['PUT', `/calendars/${SECOND_CALENDAR.id}`, { name: 'Taken over' }],
      ['DELETE', `/calendars/${SECOND_CALENDAR.id}`, { name: SECOND_CALENDAR.name }],
      ['POST', `/calendars/${SECOND_CALENDAR.id}/administrator/invitation`, undefined],
    ];
    for (const [method, path, body] of onB) {
      const reference = await raw(method, path.replace(SECOND_CALENDAR.id, nowhere), adminToken, json(body));
      expect(JSON.parse(reference.text), `${method} ${path}`).toEqual(CALENDAR_NOT_FOUND);
      for (const [who, token] of strangers()) expect(shape(await raw(method, path, token, json(body))), `${method} ${path} as ${who}`).toEqual(shape(reference));
    }
    expect(await api('DELETE', `/calendars/${SECOND_CALENDAR.id}`, brunoToken, { name: SECOND_CALENDAR.name })).toEqual(forbidden);
    expect(await api('POST', `/calendars/${SECOND_CALENDAR.id}/administrator/invitation`, brunoToken)).toEqual(forbidden);
    // A's Administrator learns from a rename that some calendar holds B's name, and nothing else
    // of it (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.1).
    const taken = await raw('PUT', `/calendars/${FIRST_CALENDAR.id}`, adminToken, json({ name: SECOND_CALENDAR.name.toUpperCase() }));
    expect({ status: taken.status, body: JSON.parse(taken.text) as unknown }).toEqual({ status: 409, body: { error: 'calendar_name_taken', message: 'Another calendar has this name' } });
    expect(taken.text).not.toContain(SECOND_CALENDAR.id);

    // Neither calendar changed: its name, its state, its links, what it holds; and no calendar and
    // no account was made.
    expect([await stored(FIRST_CALENDAR), await stored(SECOND_CALENDAR)]).toEqual(before);
    expect((await queryCalendarPartition('CALENDARS')).filter((calendar) => calendar.name === 'Two administrators C')).toEqual([]);
    expect(await idOf(addressOf('twoadm-outside'))).toBeUndefined();
  });

  it('8. B’s own privacy notice: its Administrator writes it, its User and the person with a pending invitation read it, neither may write it, and to A’s people and to a person whose invitation was withdrawn it is the 404 of a calendar that does not exist; taken away, B is as it was', async () => {
    const before = await stored(SECOND_CALENDAR);
    const path = calendarPath('/privacy', SECOND_CALENDAR);
    const none = { status: 200, body: { calendarId: SECOND_CALENDAR.id, privacyNotice: null } };
    const written = { status: 200, body: { calendarId: SECOND_CALENDAR.id, privacyNotice: NOTICE_B } };
    expect(await api('GET', path, brunoToken)).toEqual(none);
    expect(await api('GET', path, pendingToken)).toEqual(none);

    // Written with spaces around it and a Windows line end inside a longer text, it is stored
    // trimmed; a text over the limit, and one with a tab, are refused.
    expect(await api('PUT', path, brunoToken, { privacyNotice: `  ${NOTICE_B} ` })).toEqual(written);
    for (const wrong of ['x'.repeat(5001), 'a\tb', '   ']) expect((await api('PUT', path, brunoToken, { privacyNotice: wrong })).status).toBe(400);
    for (const [who, token] of [["B's Administrator", brunoToken], ["B's User", aliceToken], ['the person with a pending invitation to B', pendingToken]] as const) {
      expect(await api('GET', path, token), `GET as ${who}`).toEqual(written);
    }

    // Neither reader may write it: a User is refused, the invited person is not in the calendar.
    expect(await api('PUT', path, aliceToken, { privacyNotice: 'Taken over' })).toEqual({ status: 403, body: { error: 'forbidden', message: 'Not allowed for this account' } });
    expect(await api('PUT', path, pendingToken, { privacyNotice: 'Taken over' })).toEqual({ status: 404, body: CALENDAR_NOT_FOUND });

    // A's people are answered what a calendar that does not exist answers, to the byte, and
    // nothing of the notice.
    const reference = await raw('GET', calendarPath('/privacy', ulid()), adminToken);
    expect(JSON.parse(reference.text)).toEqual(CALENDAR_NOT_FOUND);
    for (const [who, token] of [["A's Administrator", adminToken], ["A's User", carlaToken]] as const) {
      const res = await raw('GET', path, token);
      expect(shape(res), `GET as ${who}`).toEqual(shape(reference));
      expect(res.text).not.toContain(NOTICE_B);
    }
    expect(await api('GET', path, brunoToken)).toEqual(written);

    // Taken away with null, by B's Administrator.
    expect(await api('PUT', path, brunoToken, { privacyNotice: null })).toEqual(none);
    expect(await api('GET', path, pendingToken)).toEqual(none);
    expect(await stored(SECOND_CALENDAR)).toEqual(before);

    // A person whose invitation B's Administrator withdraws is answered until then, and from
    // then on as A's people are. (The removal moves B's lock: B was compared before it.)
    const withdrawn = await createPerson(WITHDRAWN, { calendarId: SECOND_CALENDAR.id, link: { state: 'pending' } });
    const withdrawnToken = await signIn(withdrawn.email, withdrawn.password);
    expect(await api('GET', path, withdrawnToken)).toEqual(none);
    expect((await api('DELETE', calendarPath(`/users/${withdrawn.id}`, SECOND_CALENDAR), brunoToken)).status).toBe(204);
    expect(shape(await raw('GET', path, withdrawnToken))).toEqual(shape(reference));
  });
});
