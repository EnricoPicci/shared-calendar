import { addDays, localDateOf, toInstant, weekdayOf } from '@shared-calendar/shared';
import { readFileSync } from 'node:fs';
import readXlsxFile from 'read-excel-file/node';
import { ulid } from 'ulid';
import {
  ADMIN,
  ADMIN_PASSWORD,
  ALICE,
  ALICE_PASSWORD,
  BRUNO,
  BRUNO_PASSWORD,
  CARLA,
  CARLA_PASSWORD,
  DARIO,
  FIRST_CALENDAR,
  SECOND_CALENDAR,
  SUPERUSER,
  SUPERUSER_PASSWORD,
  THROWAWAY_PASSWORD,
  addressOf,
  api,
  calendarPath,
  createPerson,
  deleteCalendarItem,
  deleteMailItem,
  forgetMailsTo,
  getCalendarItem,
  idOf,
  itemsNaming,
  mailsTo,
  putCalendarItem,
  queryCalendarPartition,
  removePersonIfPresent,
  removeTypesAndTheirs,
  setPasswordOf,
  signIn,
  subOf,
  keyIsStored,
  waitForMails,
  type ApiResponse,
  type FakeMail,
} from './setup';

// The life of a calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 7 and 9.1), end to end
// through sam local: the super-user lists the calendars, creates two, sends an Administrator's
// invitation again, a calendar is renamed, filled a little and deleted; the closing mail is read in
// the fake mail and the two local tables are searched for anything the eraser left.
//
// The file empties no table. Every calendar it makes has a name that starts with "Life journey",
// and none is left at the end: before the tests and after them, also after a failed run, every
// calendar of such a name is taken out of both tables item by item, straight in DynamoDB Local,
// with the throw-away people and the mails of this file. Each calendar it makes has its daily mail
// switched off at once, so that no daily run of another file would write to it.
//
// The people: the seeded super-user; `life-admin`, an address with no account, invited as the
// Administrator of the first calendar made; carla, a seeded User, invited as the Administrator of
// the second; `life-only`, invited as a User of the first and of no other calendar; alice, a
// seeded User of both seeded calendars, invited as a User of the first; `life-ghost`, made
// straight in the local stack as the Administrator of a calendar written by hand, twice: each
// time the eraser ends the account with the calendar.
//
// cognito-local mails nothing and cannot send an invitation again, so the invitation Cognito sends
// to an address with no account is not in the fake mail, and each invited account is given a
// permanent password straight in cognito-local (setPasswordOf), as its first sign-in would end.
//
// Secrets: tokens and passwords stay in variables and are never printed.

const ZONE = 'Europe/Rome';
const today = () => localDateOf(new Date().toISOString(), ZONE);
// The date of this file's appointments, from 04:00 to 07:00, an hour at which the other files open
// nothing, and the date of its weekly pattern.
const DAY = () => addDays(today(), 50);
const PATTERN_DAY = () => addDays(today(), 51);
const at = (time: string) => toInstant(DAY(), time, ZONE);

// The names this file gives its calendars: all start with PREFIX, which the clean-up looks for.
const PREFIX = 'Life journey';
const NAME_ONE = `${PREFIX} Uno`;
const NAME_ONE_BY_ADMIN = `${PREFIX} Uno bis`;
const NAME_ONE_BY_SUPERUSER = `${PREFIX} Uno ter`;
const NAME_TWO = `${PREFIX} Due`;
const NAME_THREE = `${PREFIX} Tre`;
const NAME_FOUR = `${PREFIX} Quattro`;
const NAME_FIVE = `${PREFIX} Cinque`;
const TYPE = 'Life journey visit';
// The type the Administrator of the first seeded calendar opens at the end, to book alice.
const TYPE_CHECK = 'Life journey check';
const NOTE = 'life journey: typed in the calendar';

const LIFE_ADMIN = 'life-admin';
const LIFE_ONLY = 'life-only';
const LIFE_GHOST = 'life-ghost';
// An address a refused request names: no account is ever made for it.
const LIFE_NOBODY = 'life-nobody';
const adminEmail = addressOf(LIFE_ADMIN);
const onlyEmail = addressOf(LIFE_ONLY);
const ADMIN_DETAILS = { givenName: 'Livia', familyName: 'Vita', address: 'Via della Vita 1\n50100 Firenze' };
const ONLY_DETAILS = { givenName: 'Olmo', familyName: 'Solo', address: 'Via Unica 2\n50100 Firenze' };

const FORBIDDEN = { status: 403, body: { error: 'forbidden', message: 'Not allowed for this account' } };
const CALENDAR_NOT_FOUND = { status: 404, body: { error: 'calendar_not_found', message: 'No calendar with this identifier' } };
const NAME_TAKEN = { status: 409, body: { error: 'calendar_name_taken', message: 'Another calendar has this name' } };
const NOT_PENDING = { status: 409, body: { error: 'not_pending', message: 'The invitation is not pending' } };
const NOT_ALLOWED = { status: 409, body: { error: 'administrator_not_allowed', message: 'A super-user cannot be the Administrator of a calendar' } };
const NAME_MISMATCH = { status: 409, body: { error: 'name_mismatch', message: 'The name is not the name of this calendar' } };
const DELETING = { status: 202, body: { state: 'deleting' } };

/** One calendar as GET /calendars and the 201 of POST /calendars answer it. */
type Summary = { calendarId: string; name: string; state: string; createdAt: string; administrator: { email: string; status: string }; userCount: number; assistant: { ownKey: boolean; globalKeyAllowed: boolean } };

let superToken: string;
let adminToken: string;
let brunoToken: string;
let aliceToken: string;
let carlaToken: string;
let superId: string;
let aliceId: string;
let carlaId: string;

// The first calendar made, with its Administrator, its other User and what it is filled with.
const one = { id: '', adminId: '', adminToken: '', onlyId: '', onlyToken: '', typeId: '', windowId: '', patternId: '', appointmentIds: [] as string[] };
// The second calendar made, whose Administrator, carla, never answers.
const two = { id: '' };
// Everything the two tables held of each seeded calendar before the tests.
let seededBefore: unknown[];

const calendars = async (): Promise<Summary[]> => {
  const res = await api('GET', '/calendars', superToken);
  expect(res.status).toBe(200);
  return res.body?.calendars as Summary[];
};
const listed = async (calendarId: string) => (await calendars()).find((calendar) => calendar.calendarId === calendarId);
const invitationPath = (calendarId: string) => `/calendars/${calendarId}/administrator/invitation`;
// A key the fake Claude accepts: it is no key of Anthropic's.
const OWN_KEY = 'sk-ant-fake-key-of-a-calendar-to-delete';
const deletion = (calendarId: string, token: string, name: string) => api('DELETE', `/calendars/${calendarId}`, token, { name });
const linksOf = (personId: string) => queryCalendarPartition(`PERSON#${personId}#LINK`);
const busyOf = (personId: string) => queryCalendarPartition(`PERSON#${personId}#BUSY`);
// The times alice's view of the first seeded calendar says she is busy in other calendars, on DAY.
const busyElsewhere = async () => (await api('GET', calendarPath(`/view?from=${DAY()}&to=${DAY()}`), aliceToken)).body?.busyElsewhere as { start: string; end: string }[];
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Waits until GET /calendars no longer lists the calendar, three minutes at most, and gives the
// time it took; a calendar still listed after that fails the test.
async function waitUntilErased(calendarId: string): Promise<number> {
  const started = Date.now();
  while (Date.now() - started < 180_000) {
    if (!(await listed(calendarId))) return Date.now() - started;
    await pause(1000);
  }
  throw new Error('The calendar is still listed three minutes after its deletion was asked');
}

// Everything the two tables hold of a calendar, deleted item by item, straight in DynamoDB Local.
async function wipe(calendarId: string): Promise<void> {
  const found = await itemsNaming(calendarId);
  for (const item of found.calendar) await deleteCalendarItem(item.PK, item.SK);
  for (const item of found.mail) await deleteMailItem(item.PK, item.SK);
}

// Takes away what this file made, or what an interrupted run of it left: every calendar whose name
// starts with PREFIX, with everything of it in both tables, the items of such names, the type
// opened in the first seeded calendar, the throw-away people and this file's mails.
async function cleanUp(): Promise<void> {
  const key = PREFIX.toLowerCase();
  const mine = (await queryCalendarPartition('CALENDARS')).filter((calendar) => (calendar.nameKey as string).startsWith(key));
  for (const calendar of mine) await wipe(calendar.SK);
  for (const name of (await itemsNaming(`CALNAME#${key}`)).calendar) {
    await wipe(name.calendarId as string);
    await deleteCalendarItem(name.PK, name.SK);
  }
  await removeTypesAndTheirs(FIRST_CALENDAR, adminToken, [TYPE_CHECK], DAY(), DAY());
  for (const name of [LIFE_ADMIN, LIFE_ONLY, LIFE_GHOST, LIFE_NOBODY]) {
    await removePersonIfPresent(name);
    await forgetMailsTo(addressOf(name));
  }
  for (const address of [SUPERUSER, CARLA, ALICE]) await forgetMailsTo(address);
}

// A mail's one file, read back as objects by heading, one per row.
async function rowsOf(mail: FakeMail): Promise<Record<string, string | null>[]> {
  expect(mail.attachments).toHaveLength(1);
  const sheets = await readXlsxFile(Buffer.from(mail.attachments[0]!.content, 'base64'));
  const [headings, ...rows] = sheets[0]!.data as (string | null)[][];
  return rows.map((row) => Object.fromEntries(headings!.map((heading, index) => [heading as string, row[index] ?? null])));
}

// Every route of the API under a calendar's path: the `Method` and `Path` of each `HttpApi` event
// of backend/template.yaml, read as text (the tests run in backend/).
function routesOfCalendar(): { method: string; path: string }[] {
  const lines = readFileSync('template.yaml', 'utf8').split('\n');
  const routes: { method: string; path: string }[] = [];
  lines.forEach((line, index) => {
    if (!/^\s*Type:\s*HttpApi\s*$/.test(line)) return;
    const event = lines.slice(index + 1, index + 8).join('\n');
    const method = /^\s*Method:\s*['"]?([A-Za-z]+)['"]?\s*$/m.exec(event)?.[1];
    const path = /^\s*Path:\s*['"]?(\/\S*?)['"]?\s*$/m.exec(event)?.[1];
    if (!method || !path) throw new Error(`template.yaml line ${index + 1}: an HttpApi event whose Method or Path cannot be read`);
    if (path.startsWith('/calendars/{calendarId}')) routes.push({ method: method.toUpperCase(), path });
  });
  return routes;
}

// Sends every route under a calendar's path but the deletion itself to the calendar, as each
// caller, with the path's other parameters filled from `values` and an empty body where the method
// carries one: every answer must be `404 calendar_not_found`. Gives the number of routes.
async function everyRouteAnswersNotFound(calendarId: string, values: Record<string, string>, callers: [string, string][]): Promise<number> {
  const routes = routesOfCalendar().filter((route) => !(route.method === 'DELETE' && route.path === '/calendars/{calendarId}'));
  for (const route of routes) {
    const path = route.path.replace(/\{([^}]+)\}/g, (_, name: string) => {
      const value = name === 'calendarId' ? calendarId : values[name];
      if (value === undefined) throw new Error(`${route.method} ${route.path}: no value for {${name}}`);
      return value;
    });
    for (const [who, token] of callers) {
      const res: ApiResponse = await api(route.method, path, token, route.method === 'GET' || route.method === 'DELETE' ? undefined : {});
      expect(res, `${route.method} ${route.path} as ${who}`).toEqual(CALENDAR_NOT_FOUND);
    }
  }
  return routes.length;
}

beforeAll(async () => {
  superToken = await signIn(SUPERUSER, SUPERUSER_PASSWORD);
  adminToken = await signIn(ADMIN, ADMIN_PASSWORD);
  brunoToken = await signIn(BRUNO, BRUNO_PASSWORD);
  aliceToken = await signIn(ALICE, ALICE_PASSWORD);
  carlaToken = await signIn(CARLA, CARLA_PASSWORD);
  superId = subOf(superToken);
  aliceId = subOf(aliceToken);
  carlaId = subOf(carlaToken);
  await cleanUp();
  seededBefore = [await itemsNaming(FIRST_CALENDAR.id), await itemsNaming(SECOND_CALENDAR.id)];
}, 120_000);

afterAll(async () => {
  await cleanUp();
}, 120_000);

// Explained in simple words in docs/journeys/backend/calendar-life.md.
describe('the life of a calendar: created, renamed, deleted, and nothing of it left', () => {
  it('1. the super-user lists the calendars: the two seeded, each with its Administrator’s address, the state of that invitation and its count of Users; an Administrator and a User get 403', async () => {
    const res = await api('GET', '/calendars', superToken);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body ?? {})).toEqual(['calendars']);
    const all = res.body?.calendars as Summary[];
    // Sorted by name, compared without case.
    const names = all.map((calendar) => calendar.name.toLowerCase());
    expect(names).toEqual([...names].sort());

    for (const [seeded, administrator] of [[FIRST_CALENDAR, ADMIN], [SECOND_CALENDAR, BRUNO]] as const) {
      // The count is of the links with the role `user`, as the table holds them.
      const users = (await queryCalendarPartition(`CAL#${seeded.id}#LINK`)).filter((link) => link.role === 'user');
      expect(users.length).toBeGreaterThanOrEqual(2);
      expect(all.find((calendar) => calendar.calendarId === seeded.id)).toEqual({
        calendarId: seeded.id,
        name: seeded.name,
        state: 'active',
        createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) as unknown,
        administrator: { email: administrator, status: 'accepted' },
        userCount: users.length,
        // The seeded calendars may use the platform's key and have none of their own.
        assistant: { ownKey: false, globalKeyAllowed: true },
      });
    }
    // No calendar of this file is there yet.
    expect(all.filter((calendar) => calendar.name.startsWith(PREFIX))).toEqual([]);

    for (const token of [adminToken, brunoToken, aliceToken]) {
      expect(await api('GET', '/calendars', token)).toEqual(FORBIDDEN);
      expect(await api('POST', '/calendars', token, { name: NAME_ONE, administratorEmail: adminEmail })).toEqual(FORBIDDEN);
    }
    expect(await idOf(adminEmail)).toBeUndefined();
  });

  it('2. a calendar created for an address that has no account: 201 with the calendar, an account, a pending link of the role admin; a name already taken, typed in another case, is 409 calendar_name_taken and makes no account', async () => {
    expect(await idOf(adminEmail)).toBeUndefined();
    const res = await api('POST', '/calendars', superToken, { name: `  ${NAME_ONE} `, administratorEmail: ` ${adminEmail.toUpperCase()}` });
    expect(res.status).toBe(201);
    one.id = res.body?.calendarId as string;
    expect(one.id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    // The name comes back trimmed, the address trimmed and in lower case.
    expect(res.body).toEqual({
      calendarId: one.id,
      name: NAME_ONE,
      state: 'active',
      createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) as unknown,
      administrator: { email: adminEmail, status: 'pending' },
      userCount: 0,
      // A new calendar has no key and may not use the platform's: it has no assistant yet.
      assistant: { ownKey: false, globalKeyAllowed: false },
    });
    expect(await listed(one.id)).toEqual(res.body);

    // The account exists from this moment; locally Cognito's invitation is mailed nowhere.
    one.adminId = (await idOf(adminEmail)) as string;
    expect(one.adminId).toEqual(expect.any(String));
    expect(await mailsTo(adminEmail)).toEqual([]);

    // In the table: the calendar, its name, the link twice, and nothing else of it; in the table
    // `mail`, the first of the calendar's invitations of the day.
    const stored = await itemsNaming(one.id);
    expect(stored.calendar.map((item) => `${item.PK} / ${item.SK}`)).toEqual([
      `CAL#${one.id}#LINK / ${one.adminId}`,
      `CALENDARS / ${one.id}`,
      `CALNAME#${NAME_ONE.toLowerCase()} / CALNAME`,
      `PERSON#${one.adminId}#LINK / ${one.id}`,
    ]);
    expect(await getCalendarItem('CALENDARS', one.id)).toMatchObject({ name: NAME_ONE, nameKey: NAME_ONE.toLowerCase(), state: 'active', administratorId: one.adminId, createdBy: { id: superId, role: 'superuser' } });
    expect(await getCalendarItem(`CAL#${one.id}#LINK`, one.adminId)).toMatchObject({ role: 'admin', state: 'pending', invitedBy: { id: superId, role: 'superuser' }, acceptedAt: null });
    expect(stored.mail).toEqual([expect.objectContaining({ PK: `INVITES#${one.id}`, SK: today(), count: 1 })]);

    // The super-user switches the new calendar's daily mail off, acting as its Administrator.
    expect((await api('PUT', calendarPath('/mail/settings', one.id), superToken, { dailyEnabled: false, dailyHour: 5 })).status).toBe(200);

    // The same name in another case, and a seeded calendar's name: taken, and no account is made.
    const nobody = addressOf(LIFE_NOBODY);
    expect(await api('POST', '/calendars', superToken, { name: NAME_ONE.toUpperCase(), administratorEmail: nobody })).toEqual(NAME_TAKEN);
    expect(await api('POST', '/calendars', superToken, { name: FIRST_CALENDAR.name.toLowerCase(), administratorEmail: nobody })).toEqual(NAME_TAKEN);
    expect(await api('POST', '/calendars', superToken, { name: '', administratorEmail: nobody })).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    expect(await api('POST', '/calendars', superToken, { name: NAME_TWO, administratorEmail: 'not-an-address' })).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    expect(await idOf(nobody)).toBeUndefined();
    expect((await calendars()).filter((calendar) => calendar.name.startsWith(PREFIX))).toHaveLength(1);
  });

  it('3. the Administrator’s invitation sent again, then answered: locally 500 for an account that never signed in, 202 and the mailer’s mail once it has, the person accepts and the calendar’s settings answer them, then 409 not_pending', async () => {
    // Nobody but a super-user sends it again: the invited person is nothing on the calendar yet,
    // and another calendar's Administrator neither.
    expect(await api('POST', invitationPath(one.id), adminToken)).toEqual(CALENDAR_NOT_FOUND);

    // For an account that never signed in the route asks Cognito to send its invitation again,
    // which cognito-local cannot do: 500 here, the invitation counted all the same.
    expect(await api('POST', invitationPath(one.id), superToken)).toEqual({ status: 500, body: { error: 'internal_error', message: 'Could not send the invitation again' } });
    expect((await itemsNaming(one.id)).mail.find((item) => item.PK === `INVITES#${one.id}`)).toMatchObject({ count: 2 });

    // The person chooses a password, as the first sign-in ends: from now on the mailer writes to them.
    await setPasswordOf(one.adminId, THROWAWAY_PASSWORD);
    one.adminToken = await signIn(adminEmail, THROWAWAY_PASSWORD);
    expect(subOf(one.adminToken)).toBe(one.adminId);
    expect(await api('POST', invitationPath(one.id), superToken)).toEqual({ status: 202, body: { userId: one.adminId, email: adminEmail, status: 'pending' } });
    const mails = await waitForMails(adminEmail, 1);
    expect(mails).toHaveLength(1);
    expect(mails[0]?.to).toEqual([adminEmail]);
    expect(mails[0]?.subject).toBe('An invitation is waiting for you');
    expect((await itemsNaming(one.id)).mail.find((item) => item.PK === `INVITES#${one.id}`)).toMatchObject({ count: 3 });

    // The invited person: the invitation in GET /me, with the role admin; the calendar still 404.
    const me = await api('GET', '/me', one.adminToken);
    expect(me.body).toMatchObject({ id: one.adminId, email: adminEmail, superuser: false, calendars: [], invitations: [{ calendarId: one.id, name: NAME_ONE, role: 'admin' }] });
    expect(await api('GET', calendarPath('/settings', one.id), one.adminToken)).toEqual(CALENDAR_NOT_FOUND);
    expect(await api('POST', invitationPath(one.id), one.adminToken)).toEqual(CALENDAR_NOT_FOUND);

    expect((await api('PUT', '/me', one.adminToken, ADMIN_DETAILS)).status).toBe(200);
    const accepted = await api('POST', `/me/invitations/${one.id}/accept`, one.adminToken);
    expect(accepted.status).toBe(200);
    expect(accepted.body).toMatchObject({ calendars: [{ calendarId: one.id, name: NAME_ONE, role: 'admin' }], invitations: [] });

    // The calendar answers its Administrator: the settings, and an Administrator's own route.
    expect((await api('GET', calendarPath('/settings', one.id), one.adminToken)).status).toBe(200);
    expect(await api('GET', calendarPath('/users', one.id), one.adminToken)).toEqual({ status: 200, body: { users: [] } });
    expect(await listed(one.id)).toMatchObject({ administrator: { email: adminEmail, status: 'accepted' }, userCount: 0 });

    // An accepted invitation is not sent again, by the super-user or by the Administrator, who is 403.
    expect(await api('POST', invitationPath(one.id), superToken)).toEqual(NOT_PENDING);
    expect(await api('POST', invitationPath(one.id), one.adminToken)).toEqual(FORBIDDEN);
    expect(await mailsTo(adminEmail)).toHaveLength(1);
    expect((await itemsNaming(one.id)).mail.find((item) => item.PK === `INVITES#${one.id}`)).toMatchObject({ count: 3 });
  });

  it('4. a calendar created for an address that has an account, a User of a seeded calendar: the same 201 with the same fields, the mailer’s invitation, and the invitation sent again is a second mail', async () => {
    const res = await api('POST', '/calendars', superToken, { name: NAME_TWO, administratorEmail: CARLA });
    expect(res.status).toBe(201);
    two.id = res.body?.calendarId as string;
    expect(res.body).toEqual({
      calendarId: two.id,
      name: NAME_TWO,
      state: 'active',
      createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) as unknown,
      administrator: { email: CARLA, status: 'pending' },
      userCount: 0,
      assistant: { ownKey: false, globalKeyAllowed: false },
    });
    // The answer has the fields of the first calendar's, in the same order: it does not say
    // whether the address had an account.
    const first = (await listed(one.id)) as Summary;
    expect(Object.keys(res.body ?? {})).toEqual(Object.keys(first));
    expect(Object.keys((res.body as unknown as Summary).administrator)).toEqual(Object.keys(first.administrator));
    expect((await api('PUT', calendarPath('/mail/settings', two.id), superToken, { dailyEnabled: false, dailyHour: 5 })).status).toBe(200);

    // carla's account is the one she had: the link names it, and the mailer told her.
    expect(await idOf(CARLA)).toBe(carlaId);
    expect(await getCalendarItem(`CAL#${two.id}#LINK`, carlaId)).toMatchObject({ role: 'admin', state: 'pending' });
    const mails = await waitForMails(CARLA, 1);
    expect(mails).toHaveLength(1);
    expect(mails[0]?.subject).toBe('An invitation is waiting for you');
    // The mail names no calendar.
    expect(mails[0]?.text).not.toContain(NAME_TWO);
    expect((await api('GET', '/me', carlaToken)).body).toMatchObject({ calendars: [{ calendarId: FIRST_CALENDAR.id, role: 'user' }], invitations: [{ calendarId: two.id, name: NAME_TWO, role: 'admin' }] });

    // Sent again while pending: 202, and a second mail.
    expect(await api('POST', invitationPath(two.id), superToken)).toEqual({ status: 202, body: { userId: carlaId, email: CARLA, status: 'pending' } });
    expect(await waitForMails(CARLA, 2)).toHaveLength(2);
    expect((await itemsNaming(two.id)).mail.find((item) => item.PK === `INVITES#${two.id}`)).toMatchObject({ count: 2 });
    // A pending Administrator is nothing on the calendar.
    expect(await api('GET', calendarPath('/settings', two.id), carlaToken)).toEqual(CALENDAR_NOT_FOUND);
  });

  it('5. the first calendar is filled a little: a type, a window, a pattern, its settings, a key of its own for the assistant, two Users invited who accept, two appointments booked and one cancelled', async () => {
    const call = async (method: string, rest: string, token: string, body: unknown, expected: number): Promise<Record<string, unknown>> => {
      const res = await api(method, calendarPath(rest, one.id), token, body);
      expect(res.status, `${method} ${rest}`).toBe(expected);
      return res.body ?? {};
    };
    one.typeId = (await call('POST', '/types', one.adminToken, { name: TYPE }, 201)).typeId as string;
    one.windowId = (await call('POST', '/windows', one.adminToken, { date: DAY(), start: '04:00', end: '07:00', typeId: one.typeId }, 201)).windowId as string;
    const pattern = { weekday: weekdayOf(PATTERN_DAY()), start: '09:00', end: '10:00', typeId: one.typeId, validFrom: PATTERN_DAY(), validUntil: PATTERN_DAY() };
    one.patternId = (await call('POST', '/patterns', one.adminToken, pattern, 201)).patternId as string;
    await call('PUT', '/settings', one.adminToken, { cancellationNoticeHours: 1, minBookingNoticeHours: 1, bookingHorizonDays: 90, maxFutureAppointmentsPerUser: 5 }, 200);
    await call('PUT', '/mail/settings', one.adminToken, { dailyEnabled: false, dailyHour: 6 }, 200);
    // A key of its own, which the fake Claude accepts: kept in the fake Parameter Store.
    await call('PUT', '/assistant/key', one.adminToken, { key: OWN_KEY, responsible: true }, 200);
    expect(await keyIsStored(one.id)).toBe(true);

    // Two Users: a person with no account, so with no other calendar, and alice, who has two.
    expect(await idOf(onlyEmail)).toBeUndefined();
    const invitedOnly = await call('POST', '/users', one.adminToken, { email: onlyEmail }, 202);
    one.onlyId = (await idOf(onlyEmail)) as string;
    expect(invitedOnly).toEqual({ userId: one.onlyId, email: onlyEmail, status: 'pending' });
    expect(await call('POST', '/users', one.adminToken, { email: ALICE }, 202)).toEqual({ userId: aliceId, email: ALICE, status: 'pending' });
    expect(await waitForMails(ALICE, 1)).toHaveLength(1);

    await setPasswordOf(one.onlyId, THROWAWAY_PASSWORD);
    one.onlyToken = await signIn(onlyEmail, THROWAWAY_PASSWORD);
    expect((await api('PUT', '/me', one.onlyToken, ONLY_DETAILS)).status).toBe(200);
    for (const token of [one.onlyToken, aliceToken]) expect((await api('POST', `/me/invitations/${one.id}/accept`, token)).status).toBe(200);
    expect(await listed(one.id)).toMatchObject({ userCount: 2 });

    // The Administrator books for each of them, and a third hour that is then cancelled.
    const book = async (userId: string, time: string) => (await call('POST', '/appointments', one.adminToken, { userId, start: at(time), note: NOTE }, 201)).appointmentId as string;
    const ofAlice = await book(aliceId, '04:00');
    const ofOnly = await book(one.onlyId, '05:00');
    const cancelled = await book(one.onlyId, '06:00');
    await call('POST', `/appointments/${cancelled}/cancel`, one.adminToken, undefined, 200);
    one.appointmentIds = [ofAlice, ofOnly, cancelled];

    // What the tables hold of the calendar now, kind by kind: something of each.
    const stored = await itemsNaming(one.id);
    const count = (prefix: string) => stored.calendar.filter((item) => item.PK.startsWith(prefix)).length;
    expect(count(`CAL#${one.id}#APPT`)).toBe(3 + 3);
    expect(count(`CAL#${one.id}#EVENT`)).toBe(4);
    for (const kind of ['TYPE', 'WINDOW', 'PATTERN', 'SETTINGS', 'LOCK']) expect(count(`CAL#${one.id}#${kind}`), kind).toBe(1);
    expect(count(`CAL#${one.id}#LINK`)).toBe(3);
    // Under the persons: three mirrors of the links, and the two booked times.
    expect(stored.calendar.filter((item) => item.PK.endsWith('#LINK') && item.SK === one.id)).toHaveLength(3);
    expect(stored.calendar.filter((item) => item.PK.endsWith('#BUSY')).map((item) => item.PK).sort()).toEqual([`PERSON#${aliceId}#BUSY`, `PERSON#${one.onlyId}#BUSY`].sort());
    expect(stored.mail.map((item) => item.PK).sort()).toEqual([`CAL#${one.id}#SETTINGS`, `INVITES#${one.id}`]);
    // alice is busy at the hour in every calendar: her view of the first seeded one says so.
    expect((await busyOf(aliceId)).filter((item) => item.calendarId === one.id)).toHaveLength(1);
    expect(await busyElsewhere()).toContainEqual({ start: at('04:00'), end: at('05:00') });
  }, 120_000);

  it('6. renamed by its Administrator and by the super-user; a User is 403, the Administrator of another calendar 404, a name another calendar holds 409 calendar_name_taken', async () => {
    const rename = (token: string, name: string) => api('PUT', `/calendars/${one.id}`, token, { name });

    expect(await rename(one.adminToken, NAME_ONE_BY_ADMIN)).toEqual({ status: 200, body: { calendarId: one.id, name: NAME_ONE_BY_ADMIN } });
    expect(await listed(one.id)).toMatchObject({ name: NAME_ONE_BY_ADMIN });
    // The old name's item is gone and the new one points at the calendar.
    expect(await getCalendarItem(`CALNAME#${NAME_ONE.toLowerCase()}`, 'CALNAME')).toBeUndefined();
    expect(await getCalendarItem(`CALNAME#${NAME_ONE_BY_ADMIN.toLowerCase()}`, 'CALNAME')).toMatchObject({ calendarId: one.id });

    expect(await rename(superToken, NAME_ONE_BY_SUPERUSER)).toEqual({ status: 200, body: { calendarId: one.id, name: NAME_ONE_BY_SUPERUSER } });
    // Its Users read the new name in GET /me.
    expect(((await api('GET', '/me', aliceToken)).body?.calendars as { calendarId: string; name: string }[]).find((calendar) => calendar.calendarId === one.id)?.name).toBe(NAME_ONE_BY_SUPERUSER);

    expect(await rename(aliceToken, 'Life journey by a User')).toEqual(FORBIDDEN);
    expect(await rename(adminToken, 'Life journey by a stranger')).toEqual(CALENDAR_NOT_FOUND);
    expect(await rename(carlaToken, 'Life journey by a stranger')).toEqual(CALENDAR_NOT_FOUND);
    // A seeded calendar's name and the second calendar's, in another case.
    expect(await rename(one.adminToken, FIRST_CALENDAR.name.toUpperCase())).toEqual(NAME_TAKEN);
    expect(await rename(superToken, NAME_TWO.toLowerCase())).toEqual(NAME_TAKEN);
    expect(await rename(one.adminToken, '   ')).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    // The name left free can be taken again; the calendar's own name in another case is its own.
    expect(await rename(one.adminToken, NAME_ONE.toUpperCase())).toEqual({ status: 200, body: { calendarId: one.id, name: NAME_ONE.toUpperCase() } });
    expect(await rename(one.adminToken, NAME_ONE_BY_SUPERUSER)).toEqual({ status: 200, body: { calendarId: one.id, name: NAME_ONE_BY_SUPERUSER } });

    expect(await getCalendarItem('CALENDARS', one.id)).toMatchObject({ name: NAME_ONE_BY_SUPERUSER, nameKey: NAME_ONE_BY_SUPERUSER.toLowerCase(), state: 'active' });
    expect((await itemsNaming(`CALNAME#${PREFIX.toLowerCase()}`)).calendar.map((item) => item.PK).sort()).toEqual([`CALNAME#${NAME_TWO.toLowerCase()}`, `CALNAME#${NAME_ONE_BY_SUPERUSER.toLowerCase()}`].sort());
    expect(await getCalendarItem('CALENDARS', SECOND_CALENDAR.id)).toMatchObject({ name: SECOND_CALENDAR.name });
  });

  it('7. deleted: the Administrator and a User are 403, a stranger 404, a wrong name 409 name_mismatch, then 202 deleting; from then on every route of the calendar answers 404 to its Administrator, to its User and to the super-user', async () => {
    await forgetMailsTo(SUPERUSER);
    await forgetMailsTo(adminEmail);
    expect(await deletion(one.id, one.adminToken, NAME_ONE_BY_SUPERUSER)).toEqual(FORBIDDEN);
    expect(await deletion(one.id, aliceToken, NAME_ONE_BY_SUPERUSER)).toEqual(FORBIDDEN);
    expect(await deletion(one.id, adminToken, NAME_ONE_BY_SUPERUSER)).toEqual(CALENDAR_NOT_FOUND);
    expect(await deletion(one.id, superToken, NAME_ONE)).toEqual(NAME_MISMATCH);
    expect(await deletion(one.id, superToken, NAME_TWO)).toEqual(NAME_MISMATCH);
    expect(await api('DELETE', `/calendars/${one.id}`, superToken, {})).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    expect(await listed(one.id)).toMatchObject({ state: 'active', userCount: 2 });
    expect(await mailsTo(SUPERUSER)).toEqual([]);

    // The name, typed in another case: it is compared as two calendars' names are.
    expect(await deletion(one.id, superToken, NAME_ONE_BY_SUPERUSER.toUpperCase())).toEqual(DELETING);
    // The list is asked every second from now, while the requests below go on, to time the erasing.
    const erased = waitUntilErased(one.id).catch((err: unknown) => err as Error);

    // From here the eraser may finish at any moment: every answer below holds while the calendar
    // is being deleted and once it is gone.
    const still = await listed(one.id);
    if (still) expect(still).toMatchObject({ calendarId: one.id, name: NAME_ONE_BY_SUPERUSER, state: 'deleting' });

    const values = { typeId: one.typeId, windowId: one.windowId, patternId: one.patternId, appointmentId: one.appointmentIds[1]!, userId: aliceId, date: DAY() };
    const routeCount = await everyRouteAnswersNotFound(one.id, values, [['the super-user', superToken], ['its Administrator', one.adminToken], ['its User', aliceToken]]);
    expect(routeCount).toBeGreaterThanOrEqual(29);
    // Nobody but a super-user is let in by the deletion's own route either, and a User cannot leave.
    expect(await deletion(one.id, one.adminToken, NAME_ONE_BY_SUPERUSER)).toEqual(CALENDAR_NOT_FOUND);
    expect(await api('DELETE', `/me/calendars/${one.id}`, aliceToken)).toEqual(CALENDAR_NOT_FOUND);

    const took = await erased;
    if (took instanceof Error) throw took;
    console.log(`the life of a calendar: the first calendar was gone from GET /calendars ${took} ms after the 202 of its deletion`);
  }, 400_000);

  it('8. the closing mail: one to the Administrator and one to the super-user, the subject with the calendar’s name, one Excel file with the three appointments, booked and cancelled, and the names; nothing of another calendar in it', async () => {
    const toSuperuser = await waitForMails(SUPERUSER, 1);
    const toAdministrator = await waitForMails(adminEmail, 1);
    // The eraser is done, so the mailer is: no second mail can follow.
    expect(toSuperuser).toHaveLength(1);
    expect(toAdministrator).toHaveLength(1);
    // Nobody else was written to: not the Users, not the other calendars' people.
    expect(await mailsTo(onlyEmail)).toEqual([]);
    expect(await mailsTo(ALICE)).toHaveLength(1);
    expect(await mailsTo(CARLA)).toHaveLength(2);

    const expected = [
      { Date: DAY(), Start: '04:00', End: '05:00', Type: TYPE, 'E-mail': ALICE, 'First name': 'Alice', 'Last name': 'Liddell', Status: 'booked', 'Cancelled because': null, Note: NOTE },
      { Date: DAY(), Start: '05:00', End: '06:00', Type: TYPE, 'E-mail': onlyEmail, 'First name': ONLY_DETAILS.givenName, 'Last name': ONLY_DETAILS.familyName, Status: 'booked', 'Cancelled because': null, Note: NOTE },
      { Date: DAY(), Start: '06:00', End: '07:00', Type: TYPE, 'E-mail': onlyEmail, 'First name': ONLY_DETAILS.givenName, 'Last name': ONLY_DETAILS.familyName, Status: 'cancelled', 'Cancelled because': 'cancelled', Note: NOTE },
    ];
    for (const [mail, address] of [[toSuperuser[0]!, SUPERUSER], [toAdministrator[0]!, adminEmail]] as const) {
      expect(mail.to).toEqual([address]);
      expect(mail.subject).toBe(`Calendar "${NAME_ONE_BY_SUPERUSER}": deleted, last backup`);
      expect(mail.text).toContain('its 3 appointments, booked and cancelled');
      expect(mail.attachments.map((file) => file.fileName)).toEqual([`calendar-last-backup-${today()}.xlsx`]);
      const rows = await rowsOf(mail);
      expect(rows).toHaveLength(3);
      rows.forEach((row, index) => expect(row).toMatchObject(expected[index]!));
      // Nothing of the seeded calendars or of the second calendar of this file, in the mail or in a cell.
      const everything = [mail.subject, mail.text, mail.html, ...rows.flatMap((row) => Object.values(row))].join('\n');
      for (const word of [FIRST_CALENDAR.name, SECOND_CALENDAR.name, NAME_TWO, ADMIN, BRUNO, CARLA, DARIO, 'Lovelace', 'Munari', 'Fracci']) expect(everything, word).not.toContain(word);
    }
  });

  it('9. the eraser is done: GET /calendars no longer lists the calendar, neither table holds an item of it, its key is gone, and its name is free', async () => {
    expect(await listed(one.id)).toBeUndefined();
    // One scan of each table for the identifier in a key or as an item's calendar.
    expect(await itemsNaming(one.id)).toEqual({ calendar: [], mail: [] });
    // And partition by partition, as backend/src/lib/calendarDb.ts lays the calendar out.
    for (const kind of ['APPT', 'EVENT', 'TYPE', 'PATTERN', 'OVERRIDE', 'WINDOW', 'SETTINGS', 'LINK', 'LOCK']) {
      expect(await queryCalendarPartition(`CAL#${one.id}#${kind}`), kind).toEqual([]);
    }
    for (const appointmentId of one.appointmentIds) expect(await queryCalendarPartition(`CAL#${one.id}#APPTID#${appointmentId}`)).toEqual([]);
    expect(await getCalendarItem('CALENDARS', one.id)).toBeUndefined();
    expect((await itemsNaming(`CALNAME#${PREFIX.toLowerCase()}`)).calendar.map((item) => item.PK)).toEqual([`CALNAME#${NAME_TWO.toLowerCase()}`]);
    // The calendar's own Anthropic API key went with it.
    expect(await keyIsStored(one.id)).toBe(false);
    // Under the persons: no mirror of a link, no booked time.
    for (const personId of [one.adminId, one.onlyId, aliceId]) {
      expect((await linksOf(personId)).filter((link) => link.SK === one.id)).toEqual([]);
      expect((await busyOf(personId)).filter((item) => item.calendarId === one.id)).toEqual([]);
    }
    // Every route still answers 404, to the super-user too.
    expect(await api('GET', calendarPath('/settings', one.id), superToken)).toEqual(CALENDAR_NOT_FOUND);
    expect(await deletion(one.id, superToken, NAME_ONE_BY_SUPERUSER)).toEqual(CALENDAR_NOT_FOUND);
  });

  it('10. the people: the Administrator and the User who had no other calendar have no account; alice keeps hers and her two seeded links; the super-user’s account stands; the seeded calendars hold what they held', async () => {
    for (const [email, id] of [[adminEmail, one.adminId], [onlyEmail, one.onlyId]] as const) {
      expect(await idOf(email), email).toBeUndefined();
      await expect(signIn(email, THROWAWAY_PASSWORD)).rejects.toThrow();
      expect(await linksOf(id)).toEqual([]);
    }
    expect(await idOf(ALICE)).toBe(aliceId);
    expect((await linksOf(aliceId)).map((link) => [link.SK, link.role, link.state])).toEqual([[FIRST_CALENDAR.id, 'user', 'accepted'], [SECOND_CALENDAR.id, 'user', 'accepted']]);
    expect((await api('GET', '/me', await signIn(ALICE, ALICE_PASSWORD))).body).toMatchObject({
      calendars: [{ calendarId: FIRST_CALENDAR.id, role: 'user' }, { calendarId: SECOND_CALENDAR.id, role: 'user' }],
      invitations: [],
    });
    expect(await idOf(SUPERUSER)).toBe(superId);
    expect((await api('GET', '/me', await signIn(SUPERUSER, SUPERUSER_PASSWORD))).body).toMatchObject({ id: superId, superuser: true });

    // Everything the two tables hold of each seeded calendar is what it was before the tests.
    expect([await itemsNaming(FIRST_CALENDAR.id), await itemsNaming(SECOND_CALENDAR.id)]).toEqual(seededBefore);
  });

  it('11. alice is no longer busy at the hour of her appointment in the deleted calendar: her view of the first seeded calendar holds no such time, and that calendar books her there', async () => {
    expect(await busyElsewhere()).not.toContainEqual({ start: at('04:00'), end: at('05:00') });
    const type = await api('POST', calendarPath('/types'), adminToken, { name: TYPE_CHECK });
    expect(type.status).toBe(201);
    expect((await api('POST', calendarPath('/windows'), adminToken, { date: DAY(), start: '04:00', end: '05:00', typeId: type.body?.typeId })).status).toBe(201);
    const booked = await api('POST', calendarPath('/appointments'), adminToken, { userId: aliceId, start: at('04:00') });
    expect(booked.status).toBe(201);
    expect((await busyOf(aliceId)).filter((item) => item.SK.startsWith(at('04:00'))).map((item) => item.calendarId)).toEqual([FIRST_CALENDAR.id]);
    expect((await api('POST', calendarPath(`/appointments/${String(booked.body?.appointmentId)}/cancel`), adminToken)).status).toBe(200);
    await removeTypesAndTheirs(FIRST_CALENDAR, adminToken, [TYPE_CHECK], DAY(), DAY());
  });

  it('12. a calendar whose Administrator never answered is deleted: the closing mail goes to the super-user alone, nothing of the calendar is left, and the invited person keeps the account and the calendar they had', async () => {
    await forgetMailsTo(SUPERUSER);
    await forgetMailsTo(CARLA);
    expect((await itemsNaming(two.id)).mail.map((item) => item.PK).sort()).toEqual([`CAL#${two.id}#SETTINGS`, `INVITES#${two.id}`]);
    // The invited person is nothing on it, and no other Administrator is.
    expect(await deletion(two.id, carlaToken, NAME_TWO)).toEqual(CALENDAR_NOT_FOUND);
    expect(await deletion(two.id, superToken, NAME_TWO)).toEqual(DELETING);
    await waitUntilErased(two.id);

    const mails = await waitForMails(SUPERUSER, 1);
    expect(mails).toHaveLength(1);
    expect(mails[0]?.subject).toBe(`Calendar "${NAME_TWO}": deleted, last backup`);
    expect(await rowsOf(mails[0]!)).toEqual([]);
    expect(await mailsTo(CARLA)).toEqual([]);

    expect(await itemsNaming(two.id)).toEqual({ calendar: [], mail: [] });
    expect((await itemsNaming(`CALNAME#${PREFIX.toLowerCase()}`)).calendar).toEqual([]);
    expect(await idOf(CARLA)).toBe(carlaId);
    expect((await linksOf(carlaId)).map((link) => [link.SK, link.role, link.state])).toEqual([[FIRST_CALENDAR.id, 'user', 'accepted']]);
    expect((await api('GET', '/me', carlaToken)).body).toMatchObject({ calendars: [{ calendarId: FIRST_CALENDAR.id }], invitations: [] });
    expect((await calendars()).filter((calendar) => calendar.name.startsWith(PREFIX))).toEqual([]);
  }, 240_000);

  it('13. a calendar written by hand as deleting, its closing mail marked as sent: every route of it answers 404 to the super-user and to its Administrator, and a second DELETE sends no second mail and starts the eraser, which erases it', async () => {
    await forgetMailsTo(SUPERUSER);
    // The state a deletion leaves when its eraser stopped half way: the calendar `deleting`, the
    // mark of the closing mail, its name, its Administrator's link and one type still there.
    const id = ulid();
    const ghost = await createPerson(LIFE_GHOST, { calendarId: id, link: { role: 'admin' } });
    const now = new Date().toISOString();
    await putCalendarItem({ PK: `CALNAME#${NAME_THREE.toLowerCase()}`, SK: 'CALNAME', calendarId: id });
    await putCalendarItem({
      PK: 'CALENDARS',
      SK: id,
      name: NAME_THREE,
      nameKey: NAME_THREE.toLowerCase(),
      state: 'deleting',
      closingMailAt: now,
      administratorId: ghost.id,
      createdAt: now,
      createdBy: { id: superId, role: 'superuser' },
    });
    const typeId = ulid();
    await putCalendarItem({ PK: `CAL#${id}#TYPE`, SK: typeId, typeId, name: 'Left behind', nameKey: 'left behind', createdAt: now });
    expect(await listed(id)).toMatchObject({ name: NAME_THREE, state: 'deleting', administrator: { email: ghost.email, status: 'accepted' } });
    // Its Administrator is let in nowhere, the deletion's route included.
    const ghostToken = await signIn(ghost.email, ghost.password);
    // While it is being deleted, every route of it answers 404, to the super-user too, and nothing
    // of it is touched; its Administrator is not let into the deletion's route either.
    const before = await itemsNaming(id);
    const values = { typeId, windowId: ulid(), patternId: ulid(), appointmentId: ulid(), userId: ghost.id, date: DAY() };
    expect(await everyRouteAnswersNotFound(id, values, [['the super-user', superToken], ['its Administrator', ghostToken]])).toBeGreaterThanOrEqual(29);
    expect(await deletion(id, ghostToken, NAME_THREE)).toEqual(CALENDAR_NOT_FOUND);
    expect(await api('DELETE', `/me/calendars/${id}`, ghostToken)).toEqual(CALENDAR_NOT_FOUND);
    expect(await itemsNaming(id)).toEqual(before);

    expect(await deletion(id, superToken, 'not its name')).toEqual(NAME_MISMATCH);
    expect(await deletion(id, superToken, NAME_THREE)).toEqual(DELETING);
    await waitUntilErased(id);

    expect(await itemsNaming(id)).toEqual({ calendar: [], mail: [] });
    expect(await getCalendarItem(`CALNAME#${NAME_THREE.toLowerCase()}`, 'CALNAME')).toBeUndefined();
    // The Administrator's last link went with it, and so did the account.
    expect(await idOf(ghost.email)).toBeUndefined();
    // The mailer ran before the eraser and sent nothing: nobody got a closing mail.
    expect(await mailsTo(SUPERUSER)).toEqual([]);
    expect(await mailsTo(ghost.email)).toEqual([]);
  }, 240_000);

  it('14. a calendar asked for with the super-user’s own address as its Administrator: 409 administrator_not_allowed, and no calendar, no name, no link, no invitation counted and no mail', async () => {
    await forgetMailsTo(SUPERUSER);
    // Every count of invitations the table `mail` holds, of any calendar, before the requests.
    const countsBefore = (await itemsNaming('INVITES#')).mail;
    const linksBefore = await linksOf(superId);

    expect(await api('POST', '/calendars', superToken, { name: NAME_FOUR, administratorEmail: SUPERUSER })).toEqual(NOT_ALLOWED);
    // The address is compared as every address is: trimmed, in lower case.
    expect(await api('POST', '/calendars', superToken, { name: NAME_FOUR, administratorEmail: ` ${SUPERUSER.toUpperCase()} ` })).toEqual(NOT_ALLOWED);

    expect((await calendars()).filter((calendar) => calendar.name.startsWith(PREFIX))).toEqual([]);
    // In the tables: no calendar and no name of it, no link of the super-user, no count of invitations.
    expect((await queryCalendarPartition('CALENDARS')).filter((calendar) => calendar.name === NAME_FOUR)).toEqual([]);
    expect(await getCalendarItem(`CALNAME#${NAME_FOUR.toLowerCase()}`, 'CALNAME')).toBeUndefined();
    expect(await linksOf(superId)).toEqual(linksBefore);
    expect((await itemsNaming('INVITES#')).mail).toEqual(countsBefore);
    // The account is the one it was, a super-user's, and the mailer was not started for it.
    expect(await idOf(SUPERUSER)).toBe(superId);
    expect((await api('GET', '/me', superToken)).body).toMatchObject({ id: superId, superuser: true, invitations: [] });
    await pause(3000);
    expect(await mailsTo(SUPERUSER)).toEqual([]);
  });

  it('15. a calendar written by hand as deleting, its closing mail marked as sent to the super-user alone: a DELETE sends the closing mail to its Administrator, no second one to the super-user, and the calendar is erased', async () => {
    await forgetMailsTo(SUPERUSER);
    // The state a deletion leaves when its closing mail failed half way: the calendar `deleting`,
    // the super-user named as already written to, no mark that every mail went, and the
    // Administrator, whose link is accepted, still to write to.
    const id = ulid();
    await removePersonIfPresent(LIFE_GHOST);
    const ghost = await createPerson(LIFE_GHOST, { calendarId: id, link: { role: 'admin' } });
    await forgetMailsTo(ghost.email);
    const now = new Date().toISOString();
    await putCalendarItem({ PK: `CALNAME#${NAME_FIVE.toLowerCase()}`, SK: 'CALNAME', calendarId: id });
    await putCalendarItem({
      PK: 'CALENDARS',
      SK: id,
      name: NAME_FIVE,
      nameKey: NAME_FIVE.toLowerCase(),
      state: 'deleting',
      // A set of strings, as backend/src/lib/calendarDb.ts stores it.
      closingMailedTo: new Set([superId]),
      administratorId: ghost.id,
      createdAt: now,
      createdBy: { id: superId, role: 'superuser' },
    });
    expect(await listed(id)).toMatchObject({ name: NAME_FIVE, state: 'deleting', administrator: { email: ghost.email, status: 'accepted' } });

    expect(await deletion(id, superToken, NAME_FIVE)).toEqual(DELETING);
    await waitUntilErased(id);

    // The eraser is done, so the mailer is: the Administrator has the one mail, the super-user none.
    const mails = await waitForMails(ghost.email, 1);
    expect(mails).toHaveLength(1);
    expect(mails[0]?.to).toEqual([ghost.email]);
    expect(mails[0]?.subject).toBe(`Calendar "${NAME_FIVE}": deleted, last backup`);
    expect(await rowsOf(mails[0]!)).toEqual([]);
    expect(await mailsTo(SUPERUSER)).toEqual([]);

    expect(await itemsNaming(id)).toEqual({ calendar: [], mail: [] });
    expect(await getCalendarItem(`CALNAME#${NAME_FIVE.toLowerCase()}`, 'CALNAME')).toBeUndefined();
    // The Administrator's last link went with the calendar, and so did the account.
    expect(await idOf(ghost.email)).toBeUndefined();
    expect((await calendars()).filter((calendar) => calendar.name.startsWith(PREFIX))).toEqual([]);
  }, 240_000);
});
