import { addDays, localDateOf, toInstant, weekdayOf } from '@shared-calendar/shared';
import { ulid } from 'ulid';
import {
  ADMIN,
  ADMIN_PASSWORD,
  ALICE,
  ALICE_PASSWORD,
  api,
  BRUNO,
  BRUNO_PASSWORD,
  calendarPath,
  createPerson,
  DARIO,
  DARIO_PASSWORD,
  detailsOf,
  FIRST_CALENDAR,
  getCalendarItem,
  putCalendarItem,
  putLink,
  queryCalendarPartition,
  removeLink,
  removePersonIfPresent,
  resetCalendarTable,
  SECOND_CALENDAR,
  signIn,
  subOf,
  SUPERUSER,
  SUPERUSER_PASSWORD,
} from './setup';

// The shared calendar's journeys (docs/SHARED_CALENDAR_SPEC.md 18.2), end to end through sam
// local. Each route step adds its own. Every route names its calendar in its path, built by
// calendarPath(): the first seeded calendar, whose Administrator is the seeded ADMIN and one of
// whose Users is the seeded ALICE, in every block but the last, which plays the two seeded calendars. This file owns the
// local calendar table: it empties it first, which leaves the seeded calendars and links alone,
// and never relies on another file having run.
//
// Secrets: tokens stay in variables; assertions look at their length only.

const DEFAULTS = {
  timeZone: 'Europe/Rome',
  cancellationNoticeHours: 24,
  minBookingNoticeHours: 0,
  bookingHorizonDays: 56,
  maxFutureAppointmentsPerUser: null,
  updatedAt: null,
  updatedBy: null,
};
const NEW_VALUES = { cancellationNoticeHours: 48, minBookingNoticeHours: 2, bookingHorizonDays: 30, maxFutureAppointmentsPerUser: 3 };

let adminToken: string;
let aliceToken: string;

// Who did something, as an answer and a stored item name them: the identifier of the account, the
// `sub` of its token, and its role. Never a name or an address.
const actor = (token: string, role: 'superuser' | 'admin' | 'user') => ({ id: subOf(token), role });
const adminActor = () => actor(adminToken, 'admin');
// Whose an appointment is, as the Administrator is answered it: the identifier and the first and
// last name of a throw-away User, which detailsOf() makes from the short name. A User's own
// answers have no `user`.
const person = (token: string, name: string) => {
  const { givenName, familyName } = detailsOf(name);
  return { userId: subOf(token), givenName, familyName };
};
// A well-formed identifier that no account has.
const NOBODY = '00000000-0000-4000-8000-000000000000';
// A throw-away User of the first calendar, made straight in the local stack under the short name
// and signed in: the account an earlier run or block left is removed first, so the new one has an
// identifier of its own. Gives the access token.
const freshUser = async (name: string): Promise<string> => {
  await removePersonIfPresent(name);
  const made = await createPerson(name);
  return signIn(made.email, made.password);
};

beforeAll(async () => {
  await resetCalendarTable();
  adminToken = await signIn(ADMIN, ADMIN_PASSWORD);
  aliceToken = await signIn(ALICE, ALICE_PASSWORD);
  expect(adminToken.length).toBeGreaterThan(100);
  expect(aliceToken.length).toBeGreaterThan(100);
});

// Test names: AC-… scenarios and route numbers are those of docs/SHARED_CALENDAR_SPEC.md (scenarios
// in its section 18.3, routes in its section 11.1).
describe('calendar settings (routes 1 and 2)', () => {
  it('AC-01: before any save, everyone reads the defaults in Europe/Rome with updatedAt null', async () => {
    for (const token of [aliceToken, adminToken]) {
      const res = await api('GET', calendarPath('/settings'), token);
      expect(res.status).toBe(200);
      expect(res.body).toEqual(DEFAULTS);
    }
    // The defaults are not written anywhere (docs/SHARED_CALENDAR_SPEC.md R-SET-01).
    expect(await getCalendarItem('CAL#00000000000000000000000000#SETTINGS', 'SETTINGS')).toBeUndefined();
  });

  it('AC-02: a User PUT is 403 forbidden and changes nothing', async () => {
    const res = await api('PUT', calendarPath('/settings'), aliceToken, NEW_VALUES);
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: 'forbidden' });
    expect(await getCalendarItem('CAL#00000000000000000000000000#SETTINGS', 'SETTINGS')).toBeUndefined();
    expect(await getCalendarItem('CAL#00000000000000000000000000#LOCK', 'LOCK')).toBeUndefined();
  });

  it('an invalid body is 400 invalid_request and changes nothing', async () => {
    const res = await api('PUT', calendarPath('/settings'), adminToken, { ...NEW_VALUES, timeZone: 'Asia/Tokyo' });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: 'invalid_request' });
    expect(await getCalendarItem('CAL#00000000000000000000000000#SETTINGS', 'SETTINGS')).toBeUndefined();
  });

  it('the Administrator saves the settings, and everyone reads them back', async () => {
    const before = Date.now();
    const put = await api('PUT', calendarPath('/settings'), adminToken, NEW_VALUES);
    expect(put.status).toBe(200);
    expect(put.body).toEqual({
      timeZone: 'Europe/Rome',
      ...NEW_VALUES,
      updatedAt: expect.any(String),
      updatedBy: adminActor(),
    });
    const updatedAt = Date.parse(put.body?.updatedAt as string);
    expect(updatedAt).toBeGreaterThanOrEqual(before - 5_000);
    expect(updatedAt).toBeLessThanOrEqual(Date.now() + 5_000);

    for (const token of [aliceToken, adminToken]) {
      const get = await api('GET', calendarPath('/settings'), token);
      expect(get.status).toBe(200);
      expect(get.body).toEqual(put.body);
    }
    // First use of the lock: the transaction created it at version 1 (docs/SHARED_CALENDAR_SPEC.md
    // section 13.4).
    expect(await getCalendarItem('CAL#00000000000000000000000000#LOCK', 'LOCK')).toEqual({ PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK', version: 1 });
  });

  it('a second save replaces all four values and moves the lock on to version 2', async () => {
    const unlimited = { ...NEW_VALUES, maxFutureAppointmentsPerUser: null };
    const put = await api('PUT', calendarPath('/settings'), adminToken, unlimited);
    expect(put.status).toBe(200);
    expect(put.body).toMatchObject(unlimited);

    const get = await api('GET', calendarPath('/settings'), aliceToken);
    expect(get.body).toEqual(put.body);
    expect(await getCalendarItem('CAL#00000000000000000000000000#LOCK', 'LOCK')).toEqual({ PK: 'CAL#00000000000000000000000000#LOCK', SK: 'LOCK', version: 2 });
  });
});

// The ids the API gave each type, filled by the type journeys and used by the pattern journeys.
const ids: Record<string, string> = {};

// Test names: AC-… scenarios and route numbers are those of docs/SHARED_CALENDAR_SPEC.md (scenarios
// in its section 18.3, routes in its section 11.1).
describe('availability types (routes 3–6)', () => {
  const listNames = async (token: string) => {
    const res = await api('GET', calendarPath('/types'), token);
    expect(res.status).toBe(200);
    return (res.body?.types as { name: string }[]).map((t) => t.name);
  };

  it('starts with no type', async () => {
    expect(await listNames(adminToken)).toEqual([]);
  });

  it('the Administrator creates two types (201), stored with their nameKey and the default capacity of 1', async () => {
    for (const name of ['Studio', 'pool']) {
      const res = await api('POST', calendarPath('/types'), adminToken, { name: `  ${name} ` });
      expect(res.status).toBe(201);
      expect(res.body).toEqual({ typeId: expect.stringMatching(/^[0-9A-HJKMNP-TV-Z]{26}$/), name, capacity: 1, createdAt: expect.any(String), updatedAt: expect.any(String) });
      expect(res.body?.createdAt).toBe(res.body?.updatedAt);
      ids[name] = res.body?.typeId as string;
    }
    expect(await getCalendarItem('CAL#00000000000000000000000000#TYPE', ids.Studio!)).toEqual({
      PK: 'CAL#00000000000000000000000000#TYPE',
      SK: ids.Studio,
      name: 'Studio',
      nameKey: 'studio',
      capacity: 1,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
  });

  it('AC-03: "studio" while "Studio" exists is 409 type_name_exists', async () => {
    const res = await api('POST', calendarPath('/types'), adminToken, { name: 'studio' });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: 'type_name_exists' });
    expect(await listNames(adminToken)).toHaveLength(2);
  });

  it('the list is sorted by name, case-insensitively, and the same for the Administrator and a User', async () => {
    expect(await listNames(adminToken)).toEqual(['pool', 'Studio']);
    const asAdmin = await api('GET', calendarPath('/types'), adminToken);
    const asAlice = await api('GET', calendarPath('/types'), aliceToken);
    expect(asAlice.status).toBe(200);
    expect(asAlice.body).toEqual(asAdmin.body);
  });

  it('a User cannot create, rename or delete a type (403)', async () => {
    const post = await api('POST', calendarPath('/types'), aliceToken, { name: 'Gym' });
    expect(post.status).toBe(403);
    expect(post.body).toMatchObject({ error: 'forbidden' });
    expect((await api('PUT', calendarPath(`/types/${ids.pool}`), aliceToken, { name: 'Gym' })).status).toBe(403);
    expect((await api('DELETE', calendarPath(`/types/${ids.pool}`), aliceToken)).status).toBe(403);
    expect(await listNames(adminToken)).toEqual(['pool', 'Studio']);
  });

  it('renames a type (200), also to its own name in another case; another type’s name is 409', async () => {
    const gym = await api('PUT', calendarPath(`/types/${ids.pool}`), adminToken, { name: 'Gym' });
    expect(gym.status).toBe(200);
    expect(gym.body).toMatchObject({ typeId: ids.pool, name: 'Gym' });
    expect(Date.parse(gym.body?.updatedAt as string)).toBeGreaterThanOrEqual(Date.parse(gym.body?.createdAt as string));

    const recased = await api('PUT', calendarPath(`/types/${ids.pool}`), adminToken, { name: 'GYM' });
    expect(recased.status).toBe(200);
    expect(recased.body?.name).toBe('GYM');

    const taken = await api('PUT', calendarPath(`/types/${ids.pool}`), adminToken, { name: 'studio' });
    expect(taken.status).toBe(409);
    expect(taken.body).toMatchObject({ error: 'type_name_exists' });

    expect(await listNames(aliceToken)).toEqual(['GYM', 'Studio']);
  });

  it('an unknown id is 404 type_not_found; a malformed one is 400', async () => {
    const unknown = ulid();
    for (const res of [
      await api('PUT', calendarPath(`/types/${unknown}`), adminToken, { name: 'Nowhere' }),
      await api('DELETE', calendarPath(`/types/${unknown}`), adminToken),
    ]) {
      expect(res.status).toBe(404);
      expect(res.body).toMatchObject({ error: 'type_not_found' });
    }
    const malformed = await api('DELETE', calendarPath('/types/not-a-ulid'), adminToken);
    expect(malformed.status).toBe(400);
    expect(malformed.body).toMatchObject({ error: 'invalid_request' });
  });

  it('deletes an unused type (204), which is then gone', async () => {
    const created = await api('POST', calendarPath('/types'), adminToken, { name: 'Temporary' });
    expect(created.status).toBe(201);
    const typeId = created.body?.typeId as string;

    const res = await api('DELETE', calendarPath(`/types/${typeId}`), adminToken);
    expect(res.status).toBe(204);
    expect(res.body).toBeUndefined();
    expect(await listNames(adminToken)).toEqual(['GYM', 'Studio']);
    expect(await getCalendarItem('CAL#00000000000000000000000000#TYPE', typeId)).toBeUndefined();
    expect((await api('DELETE', calendarPath(`/types/${typeId}`), adminToken)).status).toBe(404);
  });
});

// Test names: section numbers, AC-… scenarios and route numbers are those of
// docs/SHARED_CALENDAR_SPEC.md (scenarios in its section 18.3, routes in its section 11.1).
describe('weekly patterns (routes 7–10)', () => {
  // The scenario's pattern (docs/SHARED_CALENDAR_SPEC.md AC-04): Monday 08:00–12:00 at Studio from
  // 2026-11-01, no end. A pattern may start in the past (docs/SHARED_CALENDAR_SPEC.md section 22,
  // assumption A4), and no appointment exists yet when these journeys run, so fixed dates work.
  const ac04 = () => ({ weekday: 1, start: '08:00', end: '12:00', typeId: ids.Studio, validFrom: '2026-11-01', validUntil: null });
  const created: Record<string, string> = {};
  const listed = async () => {
    const res = await api('GET', calendarPath('/patterns'), adminToken);
    expect(res.status).toBe(200);
    return res.body?.patterns as { patternId: string; weekday: number; start: string; end: string }[];
  };

  it('starts with no pattern; a User can neither list nor create (403)', async () => {
    expect(await listed()).toEqual([]);
    expect((await api('GET', calendarPath('/patterns'), aliceToken)).status).toBe(403);
    const post = await api('POST', calendarPath('/patterns'), aliceToken, ac04());
    expect(post.status).toBe(403);
    expect(post.body).toMatchObject({ error: 'forbidden' });
  });

  it('creates the AC-04 pattern (201), stored with every field of 13.2', async () => {
    const res = await api('POST', calendarPath('/patterns'), adminToken, ac04());
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ patternId: expect.stringMatching(/^[0-9A-HJKMNP-TV-Z]{26}$/), ...ac04(), createdAt: expect.any(String), updatedAt: expect.any(String) });
    created.ac04 = res.body?.patternId as string;
    expect(await getCalendarItem('CAL#00000000000000000000000000#PATTERN', created.ac04)).toEqual({
      PK: 'CAL#00000000000000000000000000#PATTERN',
      SK: created.ac04,
      ...ac04(),
      createdAt: res.body?.createdAt,
      updatedAt: res.body?.updatedAt,
    });
  });

  it('AC-05: Mon 11:00–13:00 at the other type, same validity, is 409 availability_overlap', async () => {
    const res = await api('POST', calendarPath('/patterns'), adminToken, { ...ac04(), start: '11:00', end: '13:00', typeId: ids.pool });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'availability_overlap',
      message: 'On 2026-11-02 the window 11:00–13:00 would overlap the window 08:00–12:00',
    });
    expect(await listed()).toHaveLength(1);
  });

  it('allows a touching window, and lists by weekday, then start', async () => {
    for (const [name, body] of [
      ['touching', { ...ac04(), start: '12:00', end: '13:00', typeId: ids.pool }],
      ['tuesday', { ...ac04(), weekday: 2, start: '09:00', end: '10:00' }],
      ['early', { ...ac04(), start: '07:00', end: '08:00', typeId: ids.pool }],
    ] as const) {
      const res = await api('POST', calendarPath('/patterns'), adminToken, body);
      expect(res.status).toBe(201);
      created[name] = res.body?.patternId as string;
    }
    expect((await listed()).map((p) => p.patternId)).toEqual([created.early, created.ac04, created.touching, created.tuesday]);
  });

  it('an unknown typeId in the body is 409 type_not_found', async () => {
    const res = await api('POST', calendarPath('/patterns'), adminToken, { ...ac04(), weekday: 3, typeId: ulid() });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: 'type_not_found' });
  });

  it('updates as a full replacement (200, createdAt kept); a field left out is 400; an overlap is 409', async () => {
    const before = await getCalendarItem('CAL#00000000000000000000000000#PATTERN', created.touching!);
    const res = await api('PUT', calendarPath(`/patterns/${created.touching}`), adminToken, { ...ac04(), start: '12:00', end: '14:00', validUntil: '2026-12-31' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ patternId: created.touching, start: '12:00', end: '14:00', typeId: ids.Studio, validUntil: '2026-12-31' });
    expect(res.body?.createdAt).toBe(before?.createdAt);

    // Every field is required: one left out is refused, never "kept" from the stored pattern.
    const missing: Record<string, unknown> = { ...ac04(), start: '12:00', end: '14:00' };
    delete missing.validUntil;
    const partial = await api('PUT', calendarPath(`/patterns/${created.touching}`), adminToken, missing);
    expect(partial.status).toBe(400);
    expect(partial.body).toMatchObject({ error: 'invalid_request' });

    const clash = await api('PUT', calendarPath(`/patterns/${created.touching}`), adminToken, { ...ac04(), start: '11:00', end: '14:00' });
    expect(clash.status).toBe(409);
    expect(clash.body).toMatchObject({ error: 'availability_overlap' });
    expect(await getCalendarItem('CAL#00000000000000000000000000#PATTERN', created.touching!)).toMatchObject({ start: '12:00', end: '14:00', validUntil: '2026-12-31' });
  });

  it('a pattern may end at 24:00: created (201), changed to it (200), stored, listed and shown in the view as written; then deleted', async () => {
    // Thursday, which no other pattern of these journeys touches. The end of the day is written
    // 24:00, the one time past 23:55 that a window may name.
    const evening = { ...ac04(), weekday: 4, start: '20:00', end: '24:00' };
    const res = await api('POST', calendarPath('/patterns'), adminToken, evening);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ start: '20:00', end: '24:00' });
    const id = res.body?.patternId as string;
    expect(await getCalendarItem('CAL#00000000000000000000000000#PATTERN', id)).toMatchObject({ start: '20:00', end: '24:00' });
    expect((await listed()).find((p) => p.patternId === id)).toMatchObject({ weekday: 4, start: '20:00', end: '24:00' });

    // The view of the next Thursday after today: the window ends where the next day starts, and
    // its last slot is 23:00.
    let thursday = addDays(localDateOf(new Date().toISOString(), 'Europe/Rome'), 1);
    while (weekdayOf(thursday) !== 4) thursday = addDays(thursday, 1);
    const view = await api('GET', calendarPath(`/view?from=${thursday}&to=${thursday}`), adminToken);
    const day = (view.body?.days as { windows: { start: string; end: string }[]; slots: { start: string; end: string }[] }[])[0]!;
    const midnight = toInstant(addDays(thursday, 1), '00:00', 'Europe/Rome');
    expect(day.windows).toMatchObject([{ start: toInstant(thursday, '20:00', 'Europe/Rome'), end: midnight }]);
    expect(day.slots.map((s) => s.start)).toEqual(['20:00', '21:00', '22:00', '23:00'].map((t) => toInstant(thursday, t, 'Europe/Rome')));
    expect(day.slots.at(-1)?.end).toBe(midnight);

    // A change away from the end of the day and back to it, as the page's "Change" does.
    const shorter = await api('PUT', calendarPath(`/patterns/${id}`), adminToken, { ...evening, end: '22:00' });
    expect(shorter.status).toBe(200);
    const back = await api('PUT', calendarPath(`/patterns/${id}`), adminToken, evening);
    expect(back.status).toBe(200);
    expect(back.body).toMatchObject({ start: '20:00', end: '24:00' });
    expect(await getCalendarItem('CAL#00000000000000000000000000#PATTERN', id)).toMatchObject({ start: '20:00', end: '24:00' });

    expect((await api('DELETE', calendarPath(`/patterns/${id}`), adminToken)).status).toBe(204);
    expect((await listed()).map((p) => p.patternId)).not.toContain(id);
  });

  it('an unknown pattern id is 404 pattern_not_found; a malformed one is 400', async () => {
    const unknown = ulid();
    for (const res of [
      await api('PUT', calendarPath(`/patterns/${unknown}`), adminToken, ac04()),
      await api('DELETE', calendarPath(`/patterns/${unknown}`), adminToken),
    ]) {
      expect(res.status).toBe(404);
      expect(res.body).toMatchObject({ error: 'pattern_not_found' });
    }
    expect((await api('DELETE', calendarPath('/patterns/not-a-ulid'), adminToken)).status).toBe(400);
  });

  it('AC-28: a type used by patterns is 409 type_in_use; once they are deleted (204) the type deletes (204)', async () => {
    const inUse = await api('DELETE', calendarPath(`/types/${ids.Studio}`), adminToken);
    expect(inUse.status).toBe(409);
    expect(inUse.body).toMatchObject({ error: 'type_in_use' });

    for (const name of ['ac04', 'touching', 'tuesday']) {
      const res = await api('DELETE', calendarPath(`/patterns/${created[name]}`), adminToken);
      expect(res.status).toBe(204);
      expect(res.body).toBeUndefined();
    }
    expect((await listed()).map((p) => p.patternId)).toEqual([created.early]);

    const gone = await api('DELETE', calendarPath(`/types/${ids.Studio}`), adminToken);
    expect(gone.status).toBe(204);
    expect(await getCalendarItem('CAL#00000000000000000000000000#TYPE', ids.Studio!)).toBeUndefined();
  });
});

// Test names: AC-… scenarios and route numbers are those of docs/SHARED_CALENDAR_SPEC.md (scenarios
// in its section 18.3, routes in its section 11.1).
describe('calendar view (route 15)', () => {
  // Dates come from the real today in the calendar zone, computed with the shared helpers, never
  // with fixed offsets. The settings journeys left minBookingNoticeHours 2 and bookingHorizonDays 30;
  // the type journeys left GYM (ids.pool) with the pattern Monday 07:00–08:00 from 2026-11-01.
  const ZONE = 'Europe/Rome';
  const HOUR_MS = 60 * 60 * 1000;
  const today = () => localDateOf(new Date().toISOString(), ZONE);
  const firstOnOrAfter = (date: string, weekday: number) => {
    let d = date;
    while (weekdayOf(d) !== weekday) d = addDays(d, 1);
    return d;
  };
  const at = (date: string, time: string) => toInstant(date, time, ZONE);
  const view = async (token: string, from: string, to: string) => {
    const res = await api('GET', calendarPath(`/view?from=${from}&to=${to}`), token);
    expect(res.status).toBe(200);
    return res.body as { timeZone: string; from: string; to: string; generatedAt: string; days: Record<string, unknown>[]; appointments: unknown[] };
  };
  type Window = { start: string; end: string; typeId: string; typeName: string; source?: string; sourceId?: string };
  type Slot = { start: string; end: string; typeId: string };
  const patternIds: Record<string, string> = {};

  it('prepares a fresh Studio type and the AC-04 pattern, from a past Monday, no end', async () => {
    const type = await api('POST', calendarPath('/types'), adminToken, { name: 'Studio' });
    expect(type.status).toBe(201);
    ids.viewStudio = type.body?.typeId as string;

    const pastMonday = addDays(firstOnOrAfter(today(), 1), -14);
    const res = await api('POST', calendarPath('/patterns'), adminToken, {
      weekday: 1, start: '08:00', end: '12:00', typeId: ids.viewStudio, validFrom: pastMonday, validUntil: null,
    });
    expect(res.status).toBe(201);
    patternIds.ac04 = res.body?.patternId as string;

    const patterns = await api('GET', calendarPath('/patterns'), adminToken);
    const gym = (patterns.body?.patterns as { patternId: string; typeId: string }[]).find((p) => p.typeId === ids.pool);
    expect(gym).toBeDefined();
    patternIds.gym = gym!.patternId;
  });

  it('AC-04: alice sees the next Monday at least 8 days ahead: the window 08:00–12:00 and slots at 08, 09, 10, 11; no admin-only field', async () => {
    const D = firstOnOrAfter(addDays(today(), 8), 1);
    const before = Date.now();
    const body = await view(aliceToken, D, D);
    expect(body).toMatchObject({ timeZone: ZONE, from: D, to: D, appointments: [] });
    expect(Date.parse(body.generatedAt)).toBeGreaterThanOrEqual(before - 5_000);
    expect(body.days).toHaveLength(1);

    const day = body.days[0]!;
    expect(day).toEqual({
      date: D,
      weekday: 1,
      // The leftover GYM window touches the Studio window and stays apart: another type.
      windows: [
        { start: at(D, '07:00'), end: at(D, '08:00'), typeId: ids.pool, typeName: 'GYM' },
        { start: at(D, '08:00'), end: at(D, '12:00'), typeId: ids.viewStudio, typeName: 'Studio' },
      ],
      // Each slot with its type's capacity, the default 1, and that one place left.
      slots: [
        { start: at(D, '07:00'), end: at(D, '08:00'), typeId: ids.pool, capacity: 1, placesLeft: 1 },
        ...['08:00', '09:00', '10:00', '11:00'].map((t, i) => ({
          start: at(D, t),
          end: at(D, ['09:00', '10:00', '11:00', '12:00'][i]!),
          typeId: ids.viewStudio,
          capacity: 1,
          placesLeft: 1,
        })),
      ],
      busy: [],
    });
    // Absent for a User, not null or false.
    expect('hasOverride' in day).toBe(false);
    for (const w of day.windows as Window[]) {
      expect('source' in w).toBe(false);
      expect('sourceId' in w).toBe(false);
    }
  });

  it('AC-04: the Administrator’s view of the same day carries source, sourceId and hasOverride', async () => {
    const D = firstOnOrAfter(addDays(today(), 8), 1);
    const day = (await view(adminToken, D, D)).days[0]!;
    expect(day.hasOverride).toBe(false);
    expect(day.busy).toEqual([]);
    expect(day.windows).toEqual([
      { start: at(D, '07:00'), end: at(D, '08:00'), typeId: ids.pool, typeName: 'GYM', source: 'pattern', sourceId: patternIds.gym },
      { start: at(D, '08:00'), end: at(D, '12:00'), typeId: ids.viewStudio, typeName: 'Studio', source: 'pattern', sourceId: patternIds.ac04 },
    ]);
    expect((day.slots as Slot[]).map((s) => s.start)).toEqual(['07:00', '08:00', '09:00', '10:00', '11:00'].map((t) => at(D, t)));
  });

  it('AC-33: a range of more than 31 days, from after to, a missing to and an unknown parameter are 400 invalid_request, for both roles', async () => {
    for (const token of [aliceToken, adminToken]) {
      for (const query of [
        'from=2026-11-01&to=2026-12-15',
        'from=2026-11-17&to=2026-11-16',
        'from=2026-11-16',
        'from=2026-11-16&to=2026-11-16&username=bob',
        'from=2026-02-30&to=2026-03-01',
      ]) {
        const res = await api('GET', calendarPath(`/view?${query}`), token);
        expect(res.status, query).toBe(400);
        expect(res.body).toMatchObject({ error: 'invalid_request' });
      }
      // 31 days is allowed, to both roles.
      const from = today();
      expect((await view(token, from, addDays(from, 30))).days).toHaveLength(31);
    }
  });

  it('AC-35: on the next spring-forward Sunday, 01:00–04:00 gives the Administrator slots at 01:00 and 03:00 local, each 60 real minutes', async () => {
    // The next Sunday on which local 01:00 and 03:00 are one real hour apart.
    let S = firstOnOrAfter(today(), 7);
    for (let i = 0; i < 60 && Date.parse(at(S, '03:00')) - Date.parse(at(S, '01:00')) !== HOUR_MS; i++) S = addDays(S, 7);
    expect(Date.parse(at(S, '03:00')) - Date.parse(at(S, '01:00'))).toBe(HOUR_MS);

    const res = await api('POST', calendarPath('/patterns'), adminToken, {
      weekday: 7, start: '01:00', end: '04:00', typeId: ids.viewStudio, validFrom: S, validUntil: S,
    });
    expect(res.status).toBe(201);

    const admin = (await view(adminToken, S, S)).days[0]!;
    expect(admin.windows).toEqual([
      { start: at(S, '01:00'), end: at(S, '04:00'), typeId: ids.viewStudio, typeName: 'Studio', source: 'pattern', sourceId: res.body?.patternId },
    ]);
    const slots = admin.slots as Slot[];
    expect(slots).toEqual([
      { start: at(S, '01:00'), end: at(S, '03:00'), typeId: ids.viewStudio, capacity: 1, placesLeft: 1 },
      { start: at(S, '03:00'), end: at(S, '04:00'), typeId: ids.viewStudio, capacity: 1, placesLeft: 1 },
    ]);
    for (const s of slots) expect(Date.parse(s.end) - Date.parse(s.start)).toBe(HOUR_MS);

    // alice: the same window; slots only if S lies within the 30-day horizon
    // (docs/SHARED_CALENDAR_SPEC.md R-SLOT-03).
    const alice = (await view(aliceToken, S, S)).days[0]!;
    expect(alice.windows).toEqual([{ start: at(S, '01:00'), end: at(S, '04:00'), typeId: ids.viewStudio, typeName: 'Studio' }]);
    expect(alice.slots).toEqual(S > addDays(today(), 30) ? [] : slots);
  });
});

// Test names: section numbers, AC-… scenarios and route numbers are those of
// docs/SHARED_CALENDAR_SPEC.md (scenarios in its section 18.3, routes in its section 11.1).
describe('date overrides and one-off windows (routes 11–14)', () => {
  // Builds on what the earlier journeys leave: GYM (ids.pool) with the pattern Monday 07:00–08:00
  // from 2026-11-01, Studio (ids.viewStudio) with the pattern Monday 08:00–12:00 from a past Monday
  // (both open-ended), and settings minBookingNoticeHours 2, bookingHorizonDays 30. No override, no
  // one-off window and no appointment yet. Dates come from the real today in the calendar zone,
  // computed with the shared helpers; D is the next Monday at least 8 days ahead, as in the view.
  const ZONE = 'Europe/Rome';
  const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;
  const today = () => localDateOf(new Date().toISOString(), ZONE);
  const nextMonday = (from: string) => {
    let d = from;
    while (weekdayOf(d) !== 1) d = addDays(d, 1);
    return d;
  };
  const D = () => nextMonday(addDays(today(), 8));
  const at = (date: string, time: string) => toInstant(date, time, ZONE);
  type Window = { start: string; end: string; typeId: string; typeName: string; source?: string; sourceId?: string };
  type Day = { date: string; windows: Window[]; slots: { start: string }[]; hasOverride?: boolean };
  const dayOf = async (token: string, date: string): Promise<Day> => {
    const res = await api('GET', calendarPath(`/view?from=${date}&to=${date}`), token);
    expect(res.status).toBe(200);
    return (res.body?.days as Day[])[0]!;
  };
  // The two pattern windows every Monday has without an override.
  const mondayWindows = (date: string) => [
    { start: at(date, '07:00'), end: at(date, '08:00'), typeId: ids.pool, typeName: 'GYM', source: 'pattern', sourceId: expect.any(String) },
    { start: at(date, '08:00'), end: at(date, '12:00'), typeId: ids.viewStudio, typeName: 'Studio', source: 'pattern', sourceId: expect.any(String) },
  ];
  const windowIds: Record<string, string> = {};

  it('AC-06: an override on D [09:00–12:00 Studio] is 200; D shows that one window, D + 7 is unchanged', async () => {
    const date = D();
    const studio = { start: '09:00', end: '12:00', typeId: ids.viewStudio };
    const res = await api('PUT', calendarPath(`/overrides/${date}`), adminToken, { windows: [studio] });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ date, windows: [studio], updatedAt: expect.any(String) });
    // Stored with updatedBy, which the answer leaves out (docs/ARCHITECTURE.md section 5.3).
    expect(await getCalendarItem('CAL#00000000000000000000000000#OVERRIDE', date)).toEqual({
      PK: 'CAL#00000000000000000000000000#OVERRIDE',
      SK: date,
      windows: [studio],
      updatedAt: res.body?.updatedAt,
      updatedBy: adminActor(),
    });

    const day = await dayOf(adminToken, date);
    expect(day.hasOverride).toBe(true);
    // No GYM window: the override replaces every pattern window of its date
    // (docs/SHARED_CALENDAR_SPEC.md R-OVR-01).
    expect(day.windows).toEqual([
      { start: at(date, '09:00'), end: at(date, '12:00'), typeId: ids.viewStudio, typeName: 'Studio', source: 'override', sourceId: date },
    ]);
    const next = await dayOf(adminToken, addDays(date, 7));
    expect(next.hasOverride).toBe(false);
    expect(next.windows).toEqual(mondayWindows(addDays(date, 7)));
  });

  it('AC-07: an empty override on D + 7 closes that Monday; hasOverride for the Administrator only', async () => {
    const date = addDays(D(), 7);
    const res = await api('PUT', calendarPath(`/overrides/${date}`), adminToken, { windows: [] });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ date, windows: [], updatedAt: expect.any(String) });

    const admin = await dayOf(adminToken, date);
    expect(admin).toMatchObject({ windows: [], slots: [], hasOverride: true });
    const alice = await dayOf(aliceToken, date);
    expect(alice).toMatchObject({ windows: [], slots: [] });
    expect('hasOverride' in alice).toBe(false);
  });

  it('AC-08: a one-off window 12:00–13:00 Studio on D + 14 shows as its own window, and the merged window offers 11:00 and 12:00', async () => {
    const date = addDays(D(), 14);
    const body = { date, start: '12:00', end: '13:00', typeId: ids.viewStudio };
    const res = await api('POST', calendarPath('/windows'), adminToken, body);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ windowId: expect.stringMatching(ULID), ...body, createdAt: expect.any(String) });
    windowIds.ac08 = res.body?.windowId as string;
    expect(await getCalendarItem('CAL#00000000000000000000000000#WINDOW', `${date}#${windowIds.ac08}`)).toEqual({
      PK: 'CAL#00000000000000000000000000#WINDOW',
      SK: `${date}#${windowIds.ac08}`,
      ...body,
      createdAt: res.body?.createdAt,
      createdBy: adminActor(),
    });

    const day = await dayOf(adminToken, date);
    // Not merged in `windows` (docs/SHARED_CALENDAR_SPEC.md decision T11).
    expect(day.windows).toEqual([
      ...mondayWindows(date),
      { start: at(date, '12:00'), end: at(date, '13:00'), typeId: ids.viewStudio, typeName: 'Studio', source: 'one_off', sourceId: windowIds.ac08 },
    ]);
    // The effective window 08:00–13:00 Studio: 11:00–12:00 and 12:00–13:00 are both slots.
    expect(day.slots.map((s) => s.start)).toEqual(['07:00', '08:00', '09:00', '10:00', '11:00', '12:00'].map((t) => at(date, t)));
  });

  it('AC-09: a one-off window 11:00–13:00 on a Monday with the patterns is 409 availability_overlap', async () => {
    const date = addDays(D(), 14);
    const res = await api('POST', calendarPath('/windows'), adminToken, { date, start: '11:00', end: '13:00', typeId: ids.pool });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'availability_overlap',
      message: `On ${date} the window 08:00–12:00 would overlap the window 11:00–13:00`,
    });
    expect((await dayOf(adminToken, date)).windows).toHaveLength(3);
  });

  it('deleting the AC-06 override (204) brings the patterns back on D; deleting it again is 404 override_not_found', async () => {
    const date = D();
    const res = await api('DELETE', calendarPath(`/overrides/${date}`), adminToken);
    expect(res.status).toBe(204);
    expect(res.body).toBeUndefined();
    expect(await getCalendarItem('CAL#00000000000000000000000000#OVERRIDE', date)).toBeUndefined();
    const day = await dayOf(adminToken, date);
    expect(day.hasOverride).toBe(false);
    expect(day.windows).toEqual(mondayWindows(date));

    const again = await api('DELETE', calendarPath(`/overrides/${date}`), adminToken);
    expect(again.status).toBe(404);
    expect(again.body).toMatchObject({ error: 'override_not_found' });
  });

  it('deleting an override whose returning pattern window overlaps a one-off window of the date is 409 availability_overlap (6.5)', async () => {
    const date = addDays(D(), 21);
    expect((await api('PUT', calendarPath(`/overrides/${date}`), adminToken, { windows: [] })).status).toBe(200);
    // Allowed: the base of the date is empty.
    const added = await api('POST', calendarPath('/windows'), adminToken, { date, start: '09:00', end: '10:00', typeId: ids.pool });
    expect(added.status).toBe(201);

    const res = await api('DELETE', calendarPath(`/overrides/${date}`), adminToken);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'availability_overlap',
      message: `On ${date} the window 08:00–12:00 would overlap the window 09:00–10:00`,
    });
    const day = await dayOf(adminToken, date);
    expect(day.hasOverride).toBe(true);
    // The one-off window applies on the closed day (docs/SHARED_CALENDAR_SPEC.md R-ONE-01 and R-OVR-03).
    expect(day.windows).toEqual([
      { start: at(date, '09:00'), end: at(date, '10:00'), typeId: ids.pool, typeName: 'GYM', source: 'one_off', sourceId: added.body?.windowId },
    ]);

    // Clean up: the window, then the override.
    expect((await api('DELETE', calendarPath(`/windows/${added.body?.windowId}`), adminToken)).status).toBe(204);
    expect((await api('DELETE', calendarPath(`/overrides/${date}`), adminToken)).status).toBe(204);
  });

  it('a one-off window deleted (204) leaves the view; an unknown id is 404 window_not_found, a malformed one 400', async () => {
    const date = addDays(D(), 14);
    const res = await api('DELETE', calendarPath(`/windows/${windowIds.ac08}`), adminToken);
    expect(res.status).toBe(204);
    expect(res.body).toBeUndefined();
    expect((await dayOf(adminToken, date)).windows).toEqual(mondayWindows(date));

    for (const id of [windowIds.ac08, ulid()]) {
      const missing = await api('DELETE', calendarPath(`/windows/${id}`), adminToken);
      expect(missing.status).toBe(404);
      expect(missing.body).toMatchObject({ error: 'window_not_found' });
    }
    expect((await api('DELETE', calendarPath('/windows/not-a-ulid'), adminToken)).status).toBe(400);
  });

  it('date_in_past: yesterday is 409 on all four routes; today is accepted', async () => {
    const yesterday = addDays(today(), -1);
    const window = { start: '22:00', end: '23:00', typeId: ids.pool };
    // A one-off window dated yesterday cannot come from the API, which refuses a past date
    // (docs/SHARED_CALENDAR_SPEC.md R-AV-02): written directly.
    const pastId = ulid();
    await putCalendarItem({ PK: 'CAL#00000000000000000000000000#WINDOW', SK: `${yesterday}#${pastId}`, date: yesterday, ...window, createdAt: new Date().toISOString(), createdBy: adminActor() });
    for (const res of [
      await api('PUT', calendarPath(`/overrides/${yesterday}`), adminToken, { windows: [window] }),
      await api('DELETE', calendarPath(`/overrides/${yesterday}`), adminToken),
      await api('POST', calendarPath('/windows'), adminToken, { date: yesterday, ...window }),
      await api('DELETE', calendarPath(`/windows/${pastId}`), adminToken),
    ]) {
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ error: 'date_in_past' });
    }
    expect(await getCalendarItem('CAL#00000000000000000000000000#WINDOW', `${yesterday}#${pastId}`)).toBeDefined();

    // Today, late in the evening, where no pattern of the journeys lies: accepted, then cleaned up.
    const date = today();
    const set = await api('PUT', calendarPath(`/overrides/${date}`), adminToken, { windows: [window] });
    expect(set.status).toBe(200);
    const added = await api('POST', calendarPath('/windows'), adminToken, { date, start: '23:00', end: '24:00', typeId: ids.pool });
    expect(added.status).toBe(201);
    expect((await api('DELETE', calendarPath(`/windows/${added.body?.windowId}`), adminToken)).status).toBe(204);
    expect((await api('DELETE', calendarPath(`/overrides/${date}`), adminToken)).status).toBe(204);
  });

  it('a User calling any of the four routes is 403 forbidden', async () => {
    const date = D();
    for (const res of [
      await api('PUT', calendarPath(`/overrides/${date}`), aliceToken, { windows: [] }),
      await api('DELETE', calendarPath(`/overrides/${addDays(date, 7)}`), aliceToken),
      await api('POST', calendarPath('/windows'), aliceToken, { date, start: '13:00', end: '14:00', typeId: ids.pool }),
      await api('DELETE', calendarPath(`/windows/${ulid()}`), aliceToken),
    ]) {
      expect(res.status).toBe(403);
      expect(res.body).toMatchObject({ error: 'forbidden' });
    }
    // Nothing changed: D has no override, D + 7 keeps its empty one.
    expect((await dayOf(adminToken, date)).hasOverride).toBe(false);
    expect((await dayOf(adminToken, addDays(date, 7))).hasOverride).toBe(true);
  });
});

// Explained in simple words in docs/journeys/backend/calendar-booking.md.
// Test names: R-… rules, AC-… scenarios and route numbers are those of docs/SHARED_CALENDAR_SPEC.md
// (scenarios in its section 18.3, routes in its section 11.1).
describe('booking (route 17)', () => {
  // What the earlier journeys leave behind (read from the override and one-off window journeys above):
  // - settings cancellationNoticeHours 48, minBookingNoticeHours 2, bookingHorizonDays 30,
  //   maxFutureAppointmentsPerUser null;
  // - types GYM (ids.pool) and Studio (ids.viewStudio);
  // - patterns Monday 07:00–08:00 GYM from 2026-11-01 and Monday 08:00–12:00 Studio from a past
  //   Monday (both open-ended), and Sunday 01:00–04:00 Studio on the next spring-forward Sunday only;
  // - an empty override on D + 7 (D = the next Monday at least 8 days ahead); one one-off window
  //   dated yesterday (written directly); no other override or window; no appointment.
  // These journeys rely on none of it. They save their own settings first (and restore the
  // leftover ones at the end), and book on Wednesdays, which no earlier journey touches, at their
  // own two types with their own Wednesday pattern. W is the next Wednesday at least 8 days ahead,
  // W2 = W + 7; dates come from the real today, computed with the shared helpers. In the
  // scenarios of docs/SHARED_CALENDAR_SPEC.md section 18.3, dave plays alice and erin plays bob
  // (throw-away Users, as docs/SHARED_CALENDAR_SPEC.md section 18.2 explains).
  const ZONE = 'Europe/Rome';
  const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;
  const HOUR_MS = 60 * 60 * 1000;
  const today = () => localDateOf(new Date().toISOString(), ZONE);
  const nextWednesday = (from: string) => {
    let d = from;
    while (weekdayOf(d) !== 3) d = addDays(d, 1);
    return d;
  };
  const W = () => nextWednesday(addDays(today(), 8));
  const W2 = () => addDays(W(), 7);
  const at = (date: string, time: string) => toInstant(date, time, ZONE);
  const plus = (instant: string, minutes: number) => new Date(Date.parse(instant) + minutes * 60_000).toISOString();
  const book = (token: string, body: Record<string, unknown>) => api('POST', calendarPath('/appointments'), token, body);
  const BOOKING_SETTINGS = { cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null };
  const setSettings = async (values: Record<string, unknown>) => {
    expect((await api('PUT', calendarPath('/settings'), adminToken, { ...BOOKING_SETTINGS, ...values })).status).toBe(200);
  };

  let daveToken: string;
  let erinToken: string;
  let leftover: Record<string, unknown>;
  const room: Record<string, string> = {};
  const booked: Record<string, Record<string, unknown>> = {};
  let patternId: string;
  const pattern = (more: object = {}) => ({ weekday: 3, start: '08:00', end: '12:00', typeId: room.main, validFrom: addDays(W(), -21), validUntil: null, ...more });

  beforeAll(async () => {
    daveToken = await freshUser('dave');
    erinToken = await freshUser('erin');
  });

  afterAll(async () => {
    await removePersonIfPresent('dave');
    await removePersonIfPresent('erin');
  });

  it('prepares the settings, two types and the Wednesday pattern 08:00–12:00 from a past Wednesday', async () => {
    leftover = (await api('GET', calendarPath('/settings'), adminToken)).body!;
    await setSettings({});
    for (const [key, name] of [['main', 'Booking room'], ['other', 'Booking pool']] as const) {
      const res = await api('POST', calendarPath('/types'), adminToken, { name });
      expect(res.status).toBe(201);
      room[key] = res.body?.typeId as string;
    }
    const res = await api('POST', calendarPath('/patterns'), adminToken, pattern());
    expect(res.status).toBe(201);
    patternId = res.body?.patternId as string;
  });

  it('AC-10: dave books W 09:00: 201, end + 60 min, the type, cancellableUntil; APPT, APPTID and EVENT items written', async () => {
    const start = at(W(), '09:00');
    const res = await book(daveToken, { start, note: '  First lesson ' });
    expect(res.status).toBe(201);
    const id = res.body?.appointmentId as string;
    const createdAt = res.body?.createdAt as string;
    const dave = actor(daveToken, 'user');
    // A User's own answer names nobody: no `user`, no username.
    expect(res.body).toEqual({
      appointmentId: expect.stringMatching(ULID),
      start,
      end: plus(start, 60),
      date: W(),
      typeId: room.main,
      typeName: 'Booking room',
      note: 'First lesson',
      status: 'booked',
      createdAt: expect.any(String),
      createdBy: dave,
      updatedAt: createdAt,
      updatedBy: dave,
      cancelledAt: null,
      cancelledBy: null,
      cancelReason: null,
      replaces: null,
      replacedBy: null,
      cancellableUntil: new Date(Date.parse(start) - 24 * HOUR_MS).toISOString(),
    });
    booked.ac10 = res.body!;

    const sk = `${start}#${id}`;
    const stored = {
      userId: subOf(daveToken),
      start,
      end: plus(start, 60),
      date: W(),
      typeId: room.main,
      typeNameAtBooking: 'Booking room',
      note: 'First lesson',
      status: 'booked',
      createdAt,
      createdBy: dave,
      updatedAt: createdAt,
      updatedBy: dave,
      cancelledAt: null,
      cancelledBy: null,
      cancelReason: null,
      replaces: null,
      replacedBy: null,
      version: 1,
    };
    expect(await getCalendarItem('CAL#00000000000000000000000000#APPT', sk)).toEqual({ PK: 'CAL#00000000000000000000000000#APPT', SK: sk, ...stored });
    expect(await getCalendarItem(`CAL#00000000000000000000000000#APPTID#${id}`, 'APPTID')).toEqual({ PK: `CAL#00000000000000000000000000#APPTID#${id}`, SK: 'APPTID', sk });
    const events = (await queryCalendarPartition('CAL#00000000000000000000000000#EVENT')).filter((e) => (e.appointment as { appointmentId?: string }).appointmentId === id);
    expect(events).toEqual([
      {
        PK: 'CAL#00000000000000000000000000#EVENT',
        SK: `${createdAt}#${events[0]?.eventId}`,
        eventId: expect.stringMatching(ULID),
        type: 'appointment.booked',
        occurredAt: createdAt,
        actor: dave,
        recipients: { userId: subOf(daveToken), administrator: true },
        appointment: { appointmentId: id, ...stored },
        schemaVersion: 1,
      },
    ]);
  });

  it('AC-11: erin books the same slot: 409 slot_taken', async () => {
    const res = await book(erinToken, { start: at(W(), '09:00') });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: 'slot_taken' });
  });

  it('AC-12: erin’s view of W has the busy interval and no slot at 09:00, and nothing of dave’s', async () => {
    const res = await api('GET', calendarPath(`/view?from=${W()}&to=${W()}`), erinToken);
    expect(res.status).toBe(200);
    const day = (res.body?.days as { busy: unknown[]; slots: { start: string }[] }[])[0]!;
    expect(day.busy).toEqual([{ start: at(W(), '09:00'), end: at(W(), '10:00') }]);
    expect(day.slots.map((s) => s.start)).toEqual(['08:00', '10:00', '11:00'].map((t) => at(W(), t)));
    expect(res.body?.appointments).toEqual([]);
    const text = JSON.stringify(res.body);
    expect(text).not.toContain('dave');
    expect(text).not.toContain(subOf(daveToken));
    expect(text).not.toContain(booked.ac10!.appointmentId as string);
    // dave sees his own, with cancellableUntil.
    const own = await api('GET', calendarPath(`/view?from=${W()}&to=${W()}`), daveToken);
    expect(own.body?.appointments).toEqual([booked.ac10]);
  });

  it('AC-13: dave books 09:30, on the step but not a slot: 409 outside_availability', async () => {
    const res = await book(daveToken, { start: at(W(), '09:30') });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'outside_availability', message: 'The time is not inside the availability' });
  });

  it('AC-14: the Administrator books dave W2 09:15–10:00: 201, cancellableUntil null', async () => {
    const res = await book(adminToken, { userId: subOf(daveToken), start: at(W2(), '09:15'), end: at(W2(), '10:00') });
    expect(res.status).toBe(201);
    // The Administrator's answer says whose it is, by identifier and name.
    expect(res.body).toMatchObject({ user: person(daveToken, 'dave'), createdBy: adminActor(), cancellableUntil: null });
    expect(res.body).not.toHaveProperty('username');
    booked.ac14 = res.body!;
    expect((await getCalendarItem('CAL#00000000000000000000000000#APPT', `${at(W2(), '09:15')}#${res.body?.appointmentId}`))?.userId).toBe(subOf(daveToken));
  });

  it('AC-15: dave then books W2 09:00: 409 user_busy, the hour overlaps dave’s own 09:15 in part; erin is refused slot_taken', async () => {
    const res = await book(daveToken, { start: at(W2(), '09:00') });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'user_busy', message: 'The User already has an appointment at this time' });
    const erin = await book(erinToken, { start: at(W2(), '09:00') });
    expect(erin.status).toBe(409);
    expect(erin.body).toMatchObject({ error: 'slot_taken' });
  });

  it('AC-16: dave books 12:00, outside the window: 409 outside_availability', async () => {
    const res = await book(daveToken, { start: at(W(), '12:00') });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: 'outside_availability' });
  });

  it('AC-17: horizon 7, W 11:00 (8 or more days ahead): dave 409 booking_beyond_horizon; the Administrator books it for dave: 201', async () => {
    await setSettings({ bookingHorizonDays: 7 });
    const start = at(W(), '11:00');
    const res = await book(daveToken, { start });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: 'booking_beyond_horizon' });
    const admin = await book(adminToken, { userId: subOf(daveToken), start });
    expect(admin.status).toBe(201);
    booked.ac17 = admin.body!;
    await setSettings({});
  });

  it('AC-18: notice 720 h: dave books W 10:00: 409 booking_notice_too_short', async () => {
    await setSettings({ minBookingNoticeHours: 720 });
    const res = await book(daveToken, { start: at(W(), '10:00') });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: 'booking_notice_too_short' });
    await setSettings({});
  });

  it('AC-19: limit 1 while dave holds future appointments: dave 409 appointment_limit_reached; the Administrator books for dave: 201', async () => {
    await setSettings({ maxFutureAppointmentsPerUser: 1 });
    const start = at(W2(), '10:00');
    const res = await book(daveToken, { start });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: 'appointment_limit_reached' });
    // erin holds none, so the limit does not stop her (counted per User).
    expect((await book(erinToken, { start: at(W2(), '08:00') })).status).toBe(201);
    const admin = await book(adminToken, { userId: subOf(daveToken), start });
    expect(admin.status).toBe(201);
    await setSettings({});
  });

  it('a User naming someone else is 403; the Administrator booking without a userId is 400, for the Administrator’s own identifier or one no account has 404 user_not_found; a userId that is not an identifier, or a username, is 400', async () => {
    const start = at(W2(), '11:00');
    const other = await book(daveToken, { userId: subOf(erinToken), start });
    expect(other.status).toBe(403);
    expect(other.body).toMatchObject({ error: 'forbidden' });
    const missing = await book(adminToken, { start });
    expect(missing.status).toBe(400);
    expect(missing.body).toEqual({ error: 'invalid_request', message: 'Invalid input: userId' });
    // The target must be a User of the calendar: the Administrator's own link has the role
    // `admin`, and nobody has the other identifier.
    for (const userId of [subOf(adminToken), NOBODY]) {
      const res = await book(adminToken, { userId, start });
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'user_not_found', message: 'No user with this identifier' });
    }
    const notAnId = await book(adminToken, { userId: 'dave', start });
    expect(notAnId.status).toBe(400);
    expect(notAnId.body).toEqual({ error: 'invalid_request', message: 'Invalid input: userId' });
    const byName = await book(adminToken, { username: 'dave', start });
    expect(byName.status).toBe(400);
    expect(byName.body).toEqual({ error: 'invalid_request', message: 'Invalid input: username' });
  });

  it('AC-25: an empty override on W is 409 availability_conflict listing dave’s appointments; a User gets 403 and no conflicts', async () => {
    const res = await api('PUT', calendarPath(`/overrides/${W()}`), adminToken, { windows: [] });
    expect(res.status).toBe(409);
    const conflict = (a: Record<string, unknown>) => ({ appointmentId: a.appointmentId, userId: subOf(daveToken), start: a.start, end: a.end });
    expect(res.body).toEqual({
      error: 'availability_conflict',
      message: '2 appointments would fall outside the availability',
      conflicts: [conflict(booked.ac10!), conflict(booked.ac17!)],
    });
    expect(await getCalendarItem('CAL#00000000000000000000000000#OVERRIDE', W())).toBeUndefined();
    const asUser = await api('PUT', calendarPath(`/overrides/${W()}`), daveToken, { windows: [] });
    expect(asUser.status).toBe(403);
    expect(asUser.body).not.toHaveProperty('conflicts');
  });

  it('AC-26: changing the pattern’s type is 409 availability_conflict; AC-27: extending it to 07:00–12:00 is 200', async () => {
    const changed = await api('PUT', calendarPath(`/patterns/${patternId}`), adminToken, pattern({ typeId: room.other }));
    expect(changed.status).toBe(409);
    expect(changed.body).toMatchObject({ error: 'availability_conflict' });
    expect((changed.body?.conflicts as { appointmentId: string }[]).map((c) => c.appointmentId)).toContain(booked.ac10!.appointmentId);
    expect(await getCalendarItem('CAL#00000000000000000000000000#PATTERN', patternId)).toMatchObject({ typeId: room.main });

    const extended = await api('PUT', calendarPath(`/patterns/${patternId}`), adminToken, pattern({ start: '07:00' }));
    expect(extended.status).toBe(200);
    expect(extended.body).toMatchObject({ start: '07:00', end: '12:00', typeId: room.main });
  });

  it('AC-34: two bookings of the same slot at the same moment: exactly one 201, the other 409 slot_taken', async () => {
    const start = at(W2(), '11:00');
    const answers = await Promise.all([book(daveToken, { start }), book(erinToken, { start })]);
    expect(answers.map((a) => a.status).sort()).toEqual([201, 409]);
    expect(answers.find((a) => a.status === 409)?.body).toMatchObject({ error: 'slot_taken' });
    expect((await queryCalendarPartition('CAL#00000000000000000000000000#APPT')).filter((a) => a.start === start)).toHaveLength(1);
  });

  it('R-BOOK-10: with dave’s link to the calendar removed, the Administrator’s booking for dave is 404 user_not_found, dave’s own 404 calendar_not_found, and nothing is written', async () => {
    const dave = subOf(daveToken);
    const before = (await queryCalendarPartition('CAL#00000000000000000000000000#APPT')).length;
    const events = (await queryCalendarPartition('CAL#00000000000000000000000000#EVENT')).length;
    const busy = (await queryCalendarPartition(`PERSON#${dave}#BUSY`)).length;
    // The link is deleted straight in the table, both items, as a removal's first write does; the
    // account and the token stay.
    await removeLink(FIRST_CALENDAR.id, dave);
    try {
      const start = at(W2(), '07:00');
      // The Administrator names a person who is no User of the calendar: the booking's check of the link.
      const forDave = await book(adminToken, { userId: dave, start });
      expect(forDave.status).toBe(404);
      expect(forDave.body).toEqual({ error: 'user_not_found', message: 'No user with this identifier' });
      // dave's token is still valid, and opens nothing: the gate reads the link at every request.
      const own = await book(daveToken, { start });
      expect(own.status).toBe(404);
      expect(own.body).toEqual({ error: 'calendar_not_found', message: 'No calendar with this identifier' });
      expect(await queryCalendarPartition('CAL#00000000000000000000000000#APPT')).toHaveLength(before);
      expect(await queryCalendarPartition('CAL#00000000000000000000000000#EVENT')).toHaveLength(events);
      expect(await queryCalendarPartition(`PERSON#${dave}#BUSY`)).toHaveLength(busy);
      // erin is not affected.
      expect((await book(erinToken, { start })).status).toBe(201);
    } finally {
      await putLink(FIRST_CALENDAR.id, dave);
    }
    // The link is back: dave is a User of the calendar again.
    expect((await api('GET', calendarPath('/settings'), daveToken)).status).toBe(200);
  });

  it('the Administrator is refused too: for dave over a part of dave’s own hour 409 user_busy, and before or after the window 409 outside_availability; nothing is written', async () => {
    const before = (await queryCalendarPartition('CAL#00000000000000000000000000#APPT')).length;
    // dave holds W 09:00–10:00. The Administrator's 09:30–10:30 lies half in that hour and half in
    // the slot after it: refused for dave's own time, whichever slot it started from.
    const busy = await book(adminToken, { userId: subOf(daveToken), start: at(W(), '09:30'), end: at(W(), '10:30') });
    expect(busy.status).toBe(409);
    expect(busy.body).toEqual({ error: 'user_busy', message: 'The User already has an appointment at this time' });
    // The window is 07:00–12:00: a time that starts before it, one that ends after it and one
    // wholly outside are refused to the Administrator as to a User.
    for (const [start, end] of [['06:30', '07:30'], ['11:30', '12:30'], ['13:00', '14:00']] as const) {
      const outside = await book(adminToken, { userId: subOf(erinToken), start: at(W(), start), end: at(W(), end) });
      expect(outside.status).toBe(409);
      expect(outside.body).toEqual({ error: 'outside_availability', message: 'The time is not inside the availability' });
    }
    expect(await queryCalendarPartition('CAL#00000000000000000000000000#APPT')).toHaveLength(before);
  });

  it('what the view offers follows the settings: with a notice of 720 h erin is offered no slot, with a horizon of 7 days none later than that; the Administrator is offered them all', async () => {
    type Day = { date: string; slots: { start: string }[] };
    const range = `from=${today()}&to=${W2()}`;
    const slotDates = async (token: string) => {
      const res = await api('GET', calendarPath(`/view?${range}`), token);
      expect(res.status).toBe(200);
      return (res.body?.days as Day[]).filter((d) => d.slots.length > 0).map((d) => d.date);
    };
    // The Wednesday before W lies one to seven days ahead, and nobody has booked on it.
    const near = addDays(W(), -7);
    expect(await slotDates(erinToken)).toEqual(expect.arrayContaining([near, W()]));
    const forAdmin = await slotDates(adminToken);

    await setSettings({ minBookingNoticeHours: 720 });
    try {
      // 720 hours are 30 days, and W2 is at most 21 days ahead: nothing is left to offer.
      expect(await slotDates(erinToken)).toEqual([]);
      expect(await slotDates(adminToken)).toEqual(forAdmin);
    } finally {
      await setSettings({});
    }

    await setSettings({ bookingHorizonDays: 7 });
    try {
      const dates = await slotDates(erinToken);
      expect(dates).toContain(near);
      expect(dates.every((date) => date <= addDays(today(), 7))).toBe(true);
      expect(await slotDates(adminToken)).toEqual(forAdmin);
    } finally {
      await setSettings({});
    }
    expect(await slotDates(erinToken)).toEqual(expect.arrayContaining([near, W()]));
  });

  it('the pattern’s hours changed to start at 10:00, and the pattern deleted, are each 409 availability_conflict naming dave’s W 09:00; the pattern stays', async () => {
    for (const res of [
      await api('PUT', calendarPath(`/patterns/${patternId}`), adminToken, pattern({ start: '10:00' })),
      await api('DELETE', calendarPath(`/patterns/${patternId}`), adminToken),
    ]) {
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ error: 'availability_conflict' });
      const conflicts = res.body?.conflicts as { appointmentId: string; userId: string; start: string; end: string }[];
      expect(conflicts).toContainEqual({ appointmentId: booked.ac10!.appointmentId, userId: subOf(daveToken), start: at(W(), '09:00'), end: at(W(), '10:00') });
    }
    // The later start leaves dave's 11:00 inside the hours, so the change does not name it; the
    // deletion would leave it outside, and names it.
    const named = (res: { body?: Record<string, unknown> }) => (res.body?.conflicts as { appointmentId: string }[]).map((c) => c.appointmentId);
    expect(named(await api('PUT', calendarPath(`/patterns/${patternId}`), adminToken, pattern({ start: '10:00' })))).not.toContain(booked.ac17!.appointmentId);
    expect(named(await api('DELETE', calendarPath(`/patterns/${patternId}`), adminToken))).toContain(booked.ac17!.appointmentId);
    expect(await getCalendarItem('CAL#00000000000000000000000000#PATTERN', patternId)).toMatchObject({ start: '07:00', end: '12:00', typeId: room.main });
  });

  it('every booking wrote exactly one event; the settings are restored to what the earlier journeys left', async () => {
    const appointments = await queryCalendarPartition('CAL#00000000000000000000000000#APPT');
    const events = await queryCalendarPartition('CAL#00000000000000000000000000#EVENT');
    expect(events).toHaveLength(appointments.length);
    expect(events.every((e) => e.type === 'appointment.booked' && e.schemaVersion === 1)).toBe(true);

    const { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser } = leftover;
    const values = { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser };
    const res = await api('PUT', calendarPath('/settings'), adminToken, values);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject(values);
  });
});

// Test names: AC-… scenarios and route numbers are those of docs/SHARED_CALENDAR_SPEC.md (scenarios
// in its section 18.3, routes in its section 11.1).
describe('listing, note and cancel (routes 16, 18, 19)', () => {
  // What the earlier journeys leave behind (read from the booking journeys above):
  // - settings cancellationNoticeHours 48, minBookingNoticeHours 2, bookingHorizonDays 30,
  //   maxFutureAppointmentsPerUser null (restored by the booking journeys);
  // - types GYM, Studio, "Booking room" and "Booking pool"; the Monday patterns, the Sunday
  //   spring-forward pattern and the Wednesday 07:00–12:00 "Booking room" pattern; an empty
  //   override on a Monday; a one-off window dated yesterday;
  // - booked appointments on the Wednesdays W and W2 (W the next Wednesday at least 8 days ahead):
  //   five or four of the earlier `dave` (a deleted account, its own `sub`), two or three of the
  //   earlier `erin` (the concurrent booking of docs/SHARED_CALENDAR_SPEC.md AC-34 goes to
  //   whichever won). Both accounts were removed; their appointments stay as history under the
  //   identifiers of those accounts, which no account has any more.
  // These journeys rely on one part only: the earlier accounts have booked appointments, which
  // the Administrator's unfiltered list answers with `user: null`, and which neither the
  // Administrator's filter on the new `dave`'s identifier nor the new `dave`'s own list returns.
  // They save their own
  // settings (restoring the leftover ones at the end), create a new `dave` and `erin` (new
  // `sub`s), and book on Thursdays, which no earlier journey touches, at their own type with
  // their own Thursday pattern. T is the next Thursday at least 8 days ahead, and the second
  // date is T + 7. The ended appointment that docs/SHARED_CALENDAR_SPEC.md AC-31 needs is
  // written directly, dated yesterday. Dates come from the real today, computed with the shared
  // helpers. In the scenarios of docs/SHARED_CALENDAR_SPEC.md section 18.3, dave plays alice and
  // erin plays bob.
  const ZONE = 'Europe/Rome';
  const HOUR_MS = 60 * 60 * 1000;
  const today = () => localDateOf(new Date().toISOString(), ZONE);
  const nextThursday = (from: string) => {
    let d = from;
    while (weekdayOf(d) !== 4) d = addDays(d, 1);
    return d;
  };
  const T = () => nextThursday(addDays(today(), 8));
  const T2 = () => addDays(T(), 7);
  const at = (date: string, time: string) => toInstant(date, time, ZONE);
  const plus = (instant: string, minutes: number) => new Date(Date.parse(instant) + minutes * 60_000).toISOString();
  const SETTINGS = { cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null };
  const setSettings = async (values: Record<string, unknown>) => {
    expect((await api('PUT', calendarPath('/settings'), adminToken, { ...SETTINGS, ...values })).status).toBe(200);
  };
  const book = (token: string, body: Record<string, unknown>) => api('POST', calendarPath('/appointments'), token, body);
  const cancel = (token: string, id: string) => api('POST', calendarPath(`/appointments/${id}/cancel`), token);
  const note = (token: string, id: string, value: unknown) => api('PATCH', calendarPath(`/appointments/${id}`), token, { note: value });
  const list = async (token: string, query: string) => {
    const res = await api('GET', calendarPath(`/appointments?${query}`), token);
    expect(res.status).toBe(200);
    return res.body?.appointments as Record<string, unknown>[];
  };
  const eventsOf = async (id: string) =>
    (await queryCalendarPartition('CAL#00000000000000000000000000#EVENT')).filter((e) => (e.appointment as { appointmentId?: string }).appointmentId === id);
  const sk = (a: Record<string, unknown>) => `${a.start}#${a.appointmentId}`;

  let daveToken: string;
  let erinToken: string;
  let leftover: Record<string, unknown>;
  let typeId: string;
  const ids: Record<string, string> = {};
  const appts: Record<string, Record<string, unknown>> = {};

  beforeAll(async () => {
    daveToken = await freshUser('dave');
    erinToken = await freshUser('erin');
  });

  afterAll(async () => {
    await removePersonIfPresent('dave');
    await removePersonIfPresent('erin');
  });

  it('prepares the settings, a type, the Thursday pattern 08:00–12:00, and three bookings of dave and one of erin', async () => {
    leftover = (await api('GET', calendarPath('/settings'), adminToken)).body!;
    await setSettings({});
    const type = await api('POST', calendarPath('/types'), adminToken, { name: 'Listing room' });
    expect(type.status).toBe(201);
    typeId = type.body?.typeId as string;
    const pattern = await api('POST', calendarPath('/patterns'), adminToken, {
      weekday: 4, start: '08:00', end: '12:00', typeId, validFrom: addDays(T(), -21), validUntil: null,
    });
    expect(pattern.status).toBe(201);
    for (const [key, token, date, time] of [
      ['t9', daveToken, T(), '09:00'],
      ['t10', daveToken, T(), '10:00'],
      ['t2', daveToken, T2(), '09:00'],
      ['erin', erinToken, T(), '11:00'],
    ] as const) {
      const res = await book(token, { start: at(date, time) });
      expect(res.status).toBe(201);
      appts[key] = res.body!;
      ids[key] = res.body?.appointmentId as string;
    }
  });

  it('AC-20: dave cancels T 09:00 with enough notice: 200, cancelled; the APPT item and one appointment.cancelled event; the slot is free again', async () => {
    const slotsOfT = async () => {
      const res = await api('GET', calendarPath(`/view?from=${T()}&to=${T()}`), erinToken);
      const day = (res.body?.days as { slots: { start: string }[]; busy: { start: string; end: string }[] }[])[0]!;
      return { slots: day.slots.map((s) => s.start), busy: day.busy.map((b) => [b.start, b.end]) };
    };
    // dave's 09:00 and 10:00 touch: erin sees them as one busy time, full from 09:00 to 11:00
    // (docs/SHARED_CALENDAR_SPEC.md R-SLOT-06); her own 11:00 is not busy.
    expect(await slotsOfT()).toEqual({ slots: [at(T(), '08:00')], busy: [[at(T(), '09:00'), at(T(), '11:00')]] });

    const res = await cancel(daveToken, ids.t9!);
    expect(res.status).toBe(200);
    const dave = actor(daveToken, 'user');
    const cancelledAt = res.body?.cancelledAt as string;
    expect(res.body).toEqual({
      ...appts.t9,
      status: 'cancelled',
      cancelledAt: expect.any(String),
      cancelledBy: dave,
      cancelReason: 'cancelled',
      updatedAt: cancelledAt,
      updatedBy: dave,
      cancellableUntil: null,
    });
    const item = await getCalendarItem('CAL#00000000000000000000000000#APPT', sk(appts.t9!));
    expect(item).toMatchObject({ status: 'cancelled', cancelledAt, cancelledBy: dave, cancelReason: 'cancelled', updatedAt: cancelledAt, updatedBy: dave, version: 2, userId: subOf(daveToken) });
    const events = await eventsOf(ids.t9!);
    expect(events.map((e) => e.type)).toEqual(['appointment.booked', 'appointment.cancelled']);
    expect(events[1]).toMatchObject({ occurredAt: cancelledAt, actor: dave, recipients: { userId: subOf(daveToken), administrator: true } });
    const stored = Object.fromEntries(Object.entries(item!).filter(([key]) => key !== 'PK' && key !== 'SK'));
    expect(events[1]!.appointment).toEqual({ appointmentId: ids.t9, ...stored });

    expect(await slotsOfT()).toEqual({ slots: [at(T(), '08:00'), at(T(), '09:00')], busy: [[at(T(), '10:00'), at(T(), '11:00')]] });
    // Cancelling it again: no longer active.
    expect((await cancel(daveToken, ids.t9!)).body).toMatchObject({ error: 'appointment_not_active' });
  });

  it('AC-21: notice 720 h: dave cancelling T 10:00 is 403 cancellation_notice_too_short; the Administrator cancels it: 200', async () => {
    await setSettings({ cancellationNoticeHours: 720 });
    try {
      const res = await cancel(daveToken, ids.t10!);
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: 'cancellation_notice_too_short', message: 'Too late to cancel this appointment' });
      expect(await getCalendarItem('CAL#00000000000000000000000000#APPT', sk(appts.t10!))).toMatchObject({ status: 'booked', version: 1 });
      const admin = await cancel(adminToken, ids.t10!);
      expect(admin.status).toBe(200);
      expect(admin.body).toMatchObject({ user: person(daveToken, 'dave'), status: 'cancelled', cancelledBy: adminActor(), cancelReason: 'cancelled', cancellableUntil: null });
    } finally {
      await setSettings({});
    }
  });

  it('until when dave may cancel follows the setting: with a notice of 720 h his view answers an instant already past for T2 09:00, and the note’s route still answers him 200; back at 24 h, the day before', async () => {
    const start = at(T2(), '09:00');
    const untilInView = async () => {
      const res = await api('GET', calendarPath(`/view?from=${T2()}&to=${T2()}`), daveToken);
      expect(res.status).toBe(200);
      const own = res.body?.appointments as { appointmentId: string; cancellableUntil: string }[];
      expect(own.map((a) => a.appointmentId)).toEqual([ids.t2]);
      return own[0]!.cancellableUntil;
    };
    expect(await untilInView()).toBe(new Date(Date.parse(start) - 24 * HOUR_MS).toISOString());
    await setSettings({ cancellationNoticeHours: 720 });
    try {
      // The appointment is at most three weeks ahead and the notice is 30 days: the last moment
      // to cancel or change it has passed, and the view says so by the instant alone.
      const until = await untilInView();
      expect(until).toBe(new Date(Date.parse(start) - 720 * HOUR_MS).toISOString());
      expect(Date.parse(until)).toBeLessThan(Date.now());
      // The note has no notice (docs/SHARED_CALENDAR_SPEC.md R-NOTE-01): the same note again is
      // answered 200 and writes nothing, so the appointment stays as the next journeys expect it.
      const same = await note(daveToken, ids.t2!, null);
      expect(same.status).toBe(200);
      expect(same.body).toMatchObject({ note: null, cancellableUntil: until });
    } finally {
      await setSettings({});
    }
    expect(await untilInView()).toBe(new Date(Date.parse(start) - 24 * HOUR_MS).toISOString());
    expect(await getCalendarItem('CAL#00000000000000000000000000#APPT', sk(appts.t2!))).toMatchObject({ status: 'booked', note: null, version: 1 });
  });


  it('AC-30: erin cancelling or editing dave’s appointment is 404 appointment_not_found; an unknown id too; a malformed one 400', async () => {
    for (const res of [await cancel(erinToken, ids.t2!), await note(erinToken, ids.t2!, 'mine now')]) {
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'appointment_not_found', message: 'No appointment with this id' });
    }
    expect(await getCalendarItem('CAL#00000000000000000000000000#APPT', sk(appts.t2!))).toMatchObject({ status: 'booked', note: null, version: 1 });
    const unknown = ulid();
    for (const token of [daveToken, adminToken]) {
      expect((await cancel(token, unknown)).status).toBe(404);
      expect((await note(token, unknown, 'x')).status).toBe(404);
    }
    expect((await cancel(daveToken, 'not-a-ulid')).status).toBe(400);
  });

  it('AC-31: an ended appointment (written directly): the Administrator’s cancel and note are 409 appointment_not_active', async () => {
    const yesterday = addDays(today(), -1);
    const start = at(yesterday, '09:00');
    const id = ulid();
    const by = actor(daveToken, 'user');
    const created = new Date(Date.parse(start) - 7 * 24 * HOUR_MS).toISOString();
    await putCalendarItem({
      PK: 'CAL#00000000000000000000000000#APPT', SK: `${start}#${id}`, userId: subOf(daveToken), start, end: plus(start, 60), date: yesterday,
      typeId, typeNameAtBooking: 'Listing room', note: null, status: 'booked', createdAt: created, createdBy: by, updatedAt: created,
      updatedBy: by, cancelledAt: null, cancelledBy: null, cancelReason: null, replaces: null, replacedBy: null, version: 1,
    });
    await putCalendarItem({ PK: `CAL#00000000000000000000000000#APPTID#${id}`, SK: 'APPTID', sk: `${start}#${id}` });
    ids.ended = id;
    for (const res of [await cancel(adminToken, id), await note(adminToken, id, 'late'), await cancel(daveToken, id)]) {
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: 'appointment_not_active', message: 'The appointment is cancelled or has ended' });
    }
    expect(await getCalendarItem('CAL#00000000000000000000000000#APPT', `${start}#${id}`)).toMatchObject({ status: 'booked', note: null, version: 1 });
    expect(await eventsOf(id)).toEqual([]);
  });

  it('the note: dave sets it (200, one appointment.note_updated event), the same note writes nothing, the Administrator clears it with null', async () => {
    const set = await note(daveToken, ids.t2!, '  Bring the music  ');
    expect(set.status).toBe(200);
    expect(set.body).toMatchObject({ note: 'Bring the music', status: 'booked', updatedBy: actor(daveToken, 'user') });
    expect(set.body).not.toHaveProperty('user');
    expect(set.body?.cancellableUntil).toBe(new Date(Date.parse(at(T2(), '09:00')) - 24 * HOUR_MS).toISOString());
    expect(await getCalendarItem('CAL#00000000000000000000000000#APPT', sk(appts.t2!))).toMatchObject({ note: 'Bring the music', version: 2 });
    let events = await eventsOf(ids.t2!);
    expect(events.map((e) => e.type)).toEqual(['appointment.booked', 'appointment.note_updated']);
    expect((events[1]!.appointment as { note: string }).note).toBe('Bring the music');

    const same = await note(daveToken, ids.t2!, 'Bring the music');
    expect(same.status).toBe(200);
    expect(same.body?.updatedAt).toBe(set.body?.updatedAt);
    expect(await eventsOf(ids.t2!)).toHaveLength(2);

    const cleared = await note(adminToken, ids.t2!, null);
    expect(cleared.status).toBe(200);
    expect(cleared.body).toMatchObject({ user: person(daveToken, 'dave'), note: null, updatedBy: adminActor(), cancellableUntil: null });
    events = await eventsOf(ids.t2!);
    expect(events.map((e) => e.type)).toEqual(['appointment.booked', 'appointment.note_updated', 'appointment.note_updated']);
    expect(await getCalendarItem('CAL#00000000000000000000000000#APPT', sk(appts.t2!))).toMatchObject({ note: null, version: 3 });

    const tooLong = await note(daveToken, ids.t2!, 'a'.repeat(501));
    expect(tooLong.status).toBe(400);
    // A cancelled appointment's note cannot change.
    expect((await note(daveToken, ids.t9!, 'x')).body).toMatchObject({ error: 'appointment_not_active' });
  });

  it('A6: dave’s history with status=all has his booked, cancelled and ended appointments and nobody else’s; upcoming only the future booked one', async () => {
    const range = `from=${addDays(today(), -1)}&to=${addDays(today(), 28)}`;
    const history = await list(daveToken, `${range}&status=all`);
    expect(history.map((a) => a.appointmentId)).toEqual([ids.ended, ids.t9, ids.t10, ids.t2]);
    expect(history.map((a) => [a.status, a.cancellableUntil === null])).toEqual([
      ['booked', false], // ended: an instant in the past
      ['cancelled', true],
      ['cancelled', true],
      ['booked', false],
    ]);
    // dave's own answers name nobody: no `user`, no username, no identifier.
    expect(history.every((a) => !('user' in a) && !('username' in a) && !('userId' in a) && a.typeName === 'Listing room')).toBe(true);
    expect((await list(daveToken, range)).map((a) => a.appointmentId)).toEqual([ids.ended, ids.t2]);
    expect((await list(daveToken, `${range}&status=cancelled`)).map((a) => a.appointmentId)).toEqual([ids.t9, ids.t10]);
    expect((await list(daveToken, 'upcoming=true')).map((a) => a.appointmentId)).toEqual([ids.t2]);
    expect((await list(daveToken, 'upcoming=true&status=all')).map((a) => a.appointmentId)).toEqual([ids.t9, ids.t10, ids.t2]);
    // Naming themself by identifier changes nothing; naming erin is 403.
    expect((await list(daveToken, `${range}&status=all&userId=${subOf(daveToken)}`)).map((a) => a.appointmentId)).toEqual(history.map((a) => a.appointmentId));
    const other = await api('GET', calendarPath(`/appointments?${range}&userId=${subOf(erinToken)}`), daveToken);
    expect(other.status).toBe(403);
    expect(other.body).toMatchObject({ error: 'forbidden' });
    expect((await list(erinToken, `${range}&status=all`)).map((a) => a.appointmentId)).toEqual([ids.erin]);
  });

  it('the Administrator’s list: everything without userId, each with its user, null for the accounts that are gone; userId of dave gives only that account’s; an identifier nobody has is empty; a username is 400', async () => {
    const range = `from=${addDays(today(), -1)}&to=${addDays(today(), 28)}`;
    const inRange = (date: string) => date >= addDays(today(), -1) && date <= addDays(today(), 28);
    const stored = (await queryCalendarPartition('CAL#00000000000000000000000000#APPT')).filter((a) => inRange(a.date as string));
    const idOf = (a: Record<string, unknown>) => (a.SK as string).split('#')[1];
    // The appointments of the accounts the booking journeys removed: stored under identifiers
    // that neither the new dave nor the new erin has.
    const earlier = stored.filter((a) => a.userId !== subOf(daveToken) && a.userId !== subOf(erinToken));
    expect(earlier.length).toBeGreaterThan(0);

    const all = await list(adminToken, `${range}&status=all`);
    expect(all.map((a) => a.appointmentId)).toEqual(stored.map(idOf));
    expect(all.every((a) => a.cancellableUntil === null && !('username' in a) && !('userId' in a))).toBe(true);
    // Whose each one is: the person with their name as it is today, or null when no account
    // has the stored identifier any more.
    const people = new Map([
      [subOf(daveToken), person(daveToken, 'dave')],
      [subOf(erinToken), person(erinToken, 'erin')],
    ]);
    expect(all.map((a) => a.user)).toEqual(stored.map((a) => people.get(a.userId as string) ?? null));
    expect(all.filter((a) => a.user === null).map((a) => a.appointmentId)).toEqual(earlier.map(idOf));

    // The filter is on the stored identifier: this account's appointments, and none of an
    // earlier account that had the same address.
    const named = await list(adminToken, `${range}&status=all&userId=${subOf(daveToken)}`);
    expect(named.map((a) => a.appointmentId)).toEqual(stored.filter((a) => a.userId === subOf(daveToken)).map(idOf));
    expect(named.map((a) => a.appointmentId)).toEqual([ids.ended, ids.t9, ids.t10, ids.t2]);
    expect(named.every((a) => JSON.stringify(a.user) === JSON.stringify(person(daveToken, 'dave')))).toBe(true);
    // The new dave's own list is the same four, and holds none of the earlier accounts'.
    const own = (await list(daveToken, `${range}&status=all`)).map((a) => a.appointmentId);
    expect(own).toEqual(named.map((a) => a.appointmentId));
    for (const a of earlier) expect(own).not.toContain(idOf(a));

    expect(await list(adminToken, `${range}&userId=${NOBODY}`)).toEqual([]);
    for (const query of ['username=dave', 'userId=dave']) {
      const refused = await api('GET', calendarPath(`/appointments?${range}&${query}`), adminToken);
      expect(refused.status).toBe(400);
      expect(refused.body).toMatchObject({ error: 'invalid_request' });
    }
    const tooLong = await api('GET', calendarPath(`/appointments?from=${today()}&to=${addDays(today(), 92)}`), adminToken);
    expect(tooLong.status).toBe(400);
    const neither = await api('GET', calendarPath('/appointments'), adminToken);
    expect(neither.status).toBe(400);
  });

  it('the settings are restored to what the earlier journeys left', async () => {
    const { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser } = leftover;
    const values = { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser };
    const res = await api('PUT', calendarPath('/settings'), adminToken, values);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject(values);
  });
});

// Test names: R-… rules, AC-… scenarios and route numbers are those of docs/SHARED_CALENDAR_SPEC.md
// (scenarios in its section 18.3, routes in its section 11.1).
describe('change (route 20)', () => {
  // What the earlier journeys leave behind (read from the listing journeys above):
  // - settings cancellationNoticeHours 48, minBookingNoticeHours 2, bookingHorizonDays 30,
  //   maxFutureAppointmentsPerUser null (restored by the listing journeys);
  // - types GYM, Studio, "Booking room", "Booking pool" and "Listing room"; the Monday, Sunday,
  //   Wednesday and Thursday patterns; an empty override on a Monday; a one-off window dated
  //   yesterday;
  // - appointments on Wednesdays and Thursdays and one ended yesterday, booked or cancelled, all
  //   under earlier `dave` and `erin` accounts (removed; their own `sub`s).
  // These journeys rely on none of it. They save their own settings first (restoring the leftover
  // ones at the end), create a new `dave` and `erin`, and book on Fridays, which no earlier journey
  // touches, at their own type with their own Friday pattern 08:00–12:00. F is the next Friday at
  // least 8 days ahead. One appointment of dave is changed step by step (d1 → c1 → … → c5); the
  // limit counts only booked appointments of the new dave with start > now, so the earlier
  // accounts' appointments do not matter. Dates come from the real today, computed with the shared
  // helpers. In the scenarios of docs/SHARED_CALENDAR_SPEC.md section 18.3, dave plays alice and erin bob.
  const ZONE = 'Europe/Rome';
  const today = () => localDateOf(new Date().toISOString(), ZONE);
  const nextFriday = (from: string) => {
    let d = from;
    while (weekdayOf(d) !== 5) d = addDays(d, 1);
    return d;
  };
  const F = () => nextFriday(addDays(today(), 8));
  const at = (time: string) => toInstant(F(), time, ZONE);
  const SETTINGS = { cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null };
  const setSettings = async (values: Record<string, unknown>) => {
    expect((await api('PUT', calendarPath('/settings'), adminToken, { ...SETTINGS, ...values })).status).toBe(200);
  };
  const changeOf = (token: string, id: string, body: Record<string, unknown>) => api('POST', calendarPath(`/appointments/${id}/change`), token, body);
  const sk = (a: Record<string, unknown>) => `${a.start}#${a.appointmentId}`;
  const stored = async (a: Record<string, unknown>) => {
    const item = await getCalendarItem('CAL#00000000000000000000000000#APPT', sk(a));
    return item && { appointmentId: a.appointmentId, ...Object.fromEntries(Object.entries(item).filter(([key]) => key !== 'PK' && key !== 'SK')) };
  };
  const changedEvents = async (oldId: string) =>
    (await queryCalendarPartition('CAL#00000000000000000000000000#EVENT')).filter((e) => e.type === 'appointment.changed' && (e.previous as { appointmentId: string }).appointmentId === oldId);
  const viewOfF = async (token: string) => {
    const res = await api('GET', calendarPath(`/view?from=${F()}&to=${F()}`), token);
    const day = (res.body?.days as { slots: { start: string }[]; busy: { start: string }[] }[])[0]!;
    return { slots: day.slots.map((s) => s.start), busy: day.busy.map((b) => b.start) };
  };
  const DAVE = () => actor(daveToken, 'user');
  let daveToken: string;
  let erinToken: string;
  let leftover: Record<string, unknown>;
  // dave's appointment as it is changed: d1, then the new one of each change.
  const appts: Record<string, Record<string, unknown>> = {};

  beforeAll(async () => {
    daveToken = await freshUser('dave');
    erinToken = await freshUser('erin');
  });

  afterAll(async () => {
    await removePersonIfPresent('dave');
    await removePersonIfPresent('erin');
  });

  it('prepares the settings, a type, the Friday pattern 08:00–12:00, and dave’s F 09:00 with a note', async () => {
    leftover = (await api('GET', calendarPath('/settings'), adminToken)).body!;
    await setSettings({});
    const type = await api('POST', calendarPath('/types'), adminToken, { name: 'Change room' });
    expect(type.status).toBe(201);
    const pattern = await api('POST', calendarPath('/patterns'), adminToken, {
      weekday: 5, start: '08:00', end: '12:00', typeId: type.body?.typeId, validFrom: addDays(F(), -21), validUntil: null,
    });
    expect(pattern.status).toBe(201);
    const res = await api('POST', calendarPath('/appointments'), daveToken, { start: at('09:00'), note: 'Warm-up first' });
    expect(res.status).toBe(201);
    appts.d1 = res.body!;
  });

  it('AC-22: dave changes 09:00 to 10:00: 201; old cancelled/changed with replacedBy, new with replaces and its pointer, one appointment.changed event; the view moves', async () => {
    expect(await viewOfF(erinToken)).toEqual({ slots: [at('08:00'), at('10:00'), at('11:00')], busy: [at('09:00')] });
    const res = await changeOf(daveToken, appts.d1!.appointmentId as string, { start: at('10:00') });
    expect(res.status).toBe(201);
    const { cancelled, booked } = res.body as Record<string, Record<string, unknown>>;
    const changedAt = booked!.createdAt as string;
    expect(cancelled).toEqual({
      ...appts.d1,
      status: 'cancelled',
      cancelledAt: changedAt,
      cancelledBy: DAVE(),
      cancelReason: 'changed',
      replacedBy: booked!.appointmentId,
      updatedAt: changedAt,
      updatedBy: DAVE(),
      cancellableUntil: null,
    });
    expect(booked).toMatchObject({
      start: at('10:00'), end: at('11:00'), typeName: 'Change room', note: 'Warm-up first', status: 'booked',
      createdBy: DAVE(), replaces: appts.d1!.appointmentId, replacedBy: null,
      cancellableUntil: new Date(Date.parse(at('10:00')) - 24 * 3_600_000).toISOString(),
    });
    for (const key of ['user', 'username', 'userId']) expect(booked).not.toHaveProperty(key);
    appts.c1 = booked!;

    const oldItem = await stored(appts.d1!);
    const newItem = await stored(booked!);
    expect(oldItem).toMatchObject({ status: 'cancelled', cancelReason: 'changed', replacedBy: booked!.appointmentId, version: 2 });
    expect(newItem).toMatchObject({ status: 'booked', replaces: appts.d1!.appointmentId, userId: subOf(daveToken), version: 1 });
    expect(await getCalendarItem(`CAL#00000000000000000000000000#APPTID#${booked!.appointmentId as string}`, 'APPTID')).toMatchObject({ sk: sk(booked!) });
    const events = await changedEvents(appts.d1!.appointmentId as string);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ occurredAt: changedAt, actor: DAVE(), recipients: { userId: subOf(daveToken), administrator: true } });
    expect(events[0]!.appointment).toEqual(newItem);
    expect(events[0]!.previous).toEqual(oldItem);

    expect(await viewOfF(erinToken)).toEqual({ slots: [at('08:00'), at('09:00'), at('11:00')], busy: [at('10:00')] });
  });

  it('AC-23: erin holds 11:00; dave changing 10:00 to 11:00 is 409 slot_taken, and nothing is written', async () => {
    expect((await api('POST', calendarPath('/appointments'), erinToken, { start: at('11:00') })).status).toBe(201);
    const counts = async () => [(await queryCalendarPartition('CAL#00000000000000000000000000#APPT')).length, (await queryCalendarPartition('CAL#00000000000000000000000000#EVENT')).length];
    const before = await counts();
    const res = await changeOf(daveToken, appts.c1!.appointmentId as string, { start: at('11:00') });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'slot_taken', message: 'The time is already booked' });
    expect(await stored(appts.c1!)).toMatchObject({ status: 'booked', replacedBy: null, version: 1 });
    expect(await counts()).toEqual(before);
    expect(await changedEvents(appts.c1!.appointmentId as string)).toEqual([]);
  });

  it('R-CHG-03: a change with note null clears the note (dave moves back to 09:00)', async () => {
    const res = await changeOf(daveToken, appts.c1!.appointmentId as string, { start: at('09:00'), note: null });
    expect(res.status).toBe(201);
    const { booked } = res.body as Record<string, Record<string, unknown>>;
    expect(booked).toMatchObject({ start: at('09:00'), note: null, replaces: appts.c1!.appointmentId });
    expect(await stored(booked!)).toMatchObject({ note: null });
    appts.c2 = booked!;
  });

  it('AC-24: the Administrator changes dave’s 09:00–10:00 to 09:00–10:30 over its own old time: 201', async () => {
    const res = await changeOf(adminToken, appts.c2!.appointmentId as string, { start: at('09:00'), end: toInstant(F(), '10:30', ZONE) });
    expect(res.status).toBe(201);
    const { cancelled, booked } = res.body as Record<string, Record<string, unknown>>;
    expect(cancelled).toMatchObject({ user: person(daveToken, 'dave'), status: 'cancelled', cancelledBy: adminActor(), cancelReason: 'changed', cancellableUntil: null });
    expect(booked).toMatchObject({ user: person(daveToken, 'dave'), start: at('09:00'), end: toInstant(F(), '10:30', ZONE), createdBy: adminActor(), cancellableUntil: null });
    expect(await stored(booked!)).toMatchObject({ userId: subOf(daveToken), createdBy: adminActor() });
    appts.c3 = booked!;
  });

  it('someone else’s appointment is 404; an already changed one is 409 appointment_not_active; a malformed id 400', async () => {
    const other = await changeOf(erinToken, appts.c3!.appointmentId as string, { start: at('08:00') });
    expect(other.status).toBe(404);
    expect(other.body).toEqual({ error: 'appointment_not_found', message: 'No appointment with this id' });
    for (const token of [daveToken, adminToken]) {
      const again = await changeOf(token, appts.d1!.appointmentId as string, { start: at('08:00') });
      expect(again.status).toBe(409);
      expect(again.body).toMatchObject({ error: 'appointment_not_active' });
    }
    expect((await changeOf(adminToken, ulid(), { start: at('08:00') })).status).toBe(404);
    expect((await changeOf(daveToken, 'not-a-ulid', { start: at('08:00') })).status).toBe(400);
    expect((await changeOf(daveToken, appts.c3!.appointmentId as string, { start: at('08:00'), userId: subOf(daveToken) })).status).toBe(400);
    expect(await stored(appts.c3!)).toMatchObject({ status: 'booked', version: 1 });
  });

  it('the notice: with 720 h dave’s change is 403 cancellation_notice_too_short; the Administrator’s is 201', async () => {
    await setSettings({ cancellationNoticeHours: 720 });
    try {
      const res = await changeOf(daveToken, appts.c3!.appointmentId as string, { start: at('09:00') });
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: 'cancellation_notice_too_short', message: 'Too late to change this appointment' });
      expect(await stored(appts.c3!)).toMatchObject({ status: 'booked', version: 1 });
      const admin = await changeOf(adminToken, appts.c3!.appointmentId as string, { start: at('09:00') });
      expect(admin.status).toBe(201);
      appts.c4 = (admin.body as Record<string, Record<string, unknown>>).booked!;
      expect(appts.c4).toMatchObject({ start: at('09:00'), end: at('10:00') });
    } finally {
      await setSettings({});
    }
  });

  it('the limit: with maxFutureAppointmentsPerUser 1 dave cannot book another, but moves his only future appointment', async () => {
    await setSettings({ maxFutureAppointmentsPerUser: 1 });
    try {
      const another = await api('POST', calendarPath('/appointments'), daveToken, { start: at('08:00') });
      expect(another.status).toBe(409);
      expect(another.body).toMatchObject({ error: 'appointment_limit_reached' });
      const res = await changeOf(daveToken, appts.c4!.appointmentId as string, { start: at('10:00') });
      expect(res.status).toBe(201);
      appts.c5 = (res.body as Record<string, Record<string, unknown>>).booked!;
      expect(appts.c5).toMatchObject({ start: at('10:00'), replaces: appts.c4!.appointmentId, status: 'booked' });
    } finally {
      await setSettings({});
    }
    // One appointment.changed event per change, each naming the one before: five changes, d1 → c5.
    for (const [from, to] of [['d1', 'c1'], ['c1', 'c2'], ['c2', 'c3'], ['c3', 'c4'], ['c4', 'c5']] as const) {
      const events = await changedEvents(appts[from]!.appointmentId as string);
      expect(events.map((e) => (e.appointment as { appointmentId: string }).appointmentId)).toEqual([appts[to]!.appointmentId]);
    }
  });

  it('dave’s own change is refused as a booking would be: onto an hour the Administrator booked for him 409 user_busy, with a booking notice of 720 h 409 booking_notice_too_short, with a limit of 1 while he holds two 409 appointment_limit_reached; nothing is written', async () => {
    // dave holds F 10:00 (c5). The Administrator books him F 08:00 as well, a free slot.
    const second = await api('POST', calendarPath('/appointments'), adminToken, { userId: subOf(daveToken), start: at('08:00') });
    expect(second.status).toBe(201);
    const counts = async () => [(await queryCalendarPartition('CAL#00000000000000000000000000#APPT')).length, (await queryCalendarPartition('CAL#00000000000000000000000000#EVENT')).length];
    const before = await counts();
    const refused = async (start: string, error: string) => {
      const res = await changeOf(daveToken, appts.c5!.appointmentId as string, { start: at(start) });
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ error });
    };
    try {
      // The hour of his other appointment: his own time, not a full slot.
      await refused('08:00', 'user_busy');
      // A free slot, too soon by the notice: F is at most two weeks ahead, 720 hours are 30 days.
      await setSettings({ minBookingNoticeHours: 720 });
      await refused('09:00', 'booking_notice_too_short');
      // A free slot, with one upcoming appointment allowed: the one being moved is not counted,
      // the other is, and that is already as many as the limit.
      await setSettings({ maxFutureAppointmentsPerUser: 1 });
      await refused('09:00', 'appointment_limit_reached');
    } finally {
      await setSettings({});
    }
    expect(await counts()).toEqual(before);
    expect(await stored(appts.c5!)).toMatchObject({ status: 'booked', start: at('10:00'), replacedBy: null, version: 1 });
    expect(await changedEvents(appts.c5!.appointmentId as string)).toEqual([]);
    // With the settings back the same change goes through, and is undone by the Administrator
    // cancelling the second appointment: dave is left with one, at 09:00.
    const moved = await changeOf(daveToken, appts.c5!.appointmentId as string, { start: at('09:00') });
    expect(moved.status).toBe(201);
    expect((await api('POST', calendarPath(`/appointments/${second.body?.appointmentId}/cancel`), adminToken)).status).toBe(200);
  });

  it('the settings are restored to what the earlier journeys left', async () => {
    const { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser } = leftover;
    const values = { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser };
    const res = await api('PUT', calendarPath('/settings'), adminToken, values);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject(values);
  });
});

// Explained in simple words in docs/journeys/backend/calendar-gate.md.
describe('who may enter the calendar (the gate)', () => {
  // What a caller is on the calendar comes from their link to it, read at every request
  // (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): a person with no accepted link is answered
  // 404 calendar_not_found, as if the calendar did not exist, and a super-user acts as the
  // Administrator and is stored as `superuser`. What the earlier journeys leave behind does not
  // matter here: these journeys save their own settings first (restoring the leftover ones at the
  // end), create two throw-away people, `gate-user` (a User of the calendar) and `gate-pending`
  // (invited, the link not accepted yet), and book on a Tuesday, where no earlier journey books,
  // at their own type with their own Tuesday pattern 08:00–12:00. U is the next Tuesday at least 8
  // days ahead. The seeded DARIO and BRUNO, a User and the Administrator of the second calendar,
  // play the people with no link to the first one.
  const ZONE = 'Europe/Rome';
  const today = () => localDateOf(new Date().toISOString(), ZONE);
  const nextTuesday = (from: string) => {
    let d = from;
    while (weekdayOf(d) !== 2) d = addDays(d, 1);
    return d;
  };
  const U = () => nextTuesday(addDays(today(), 8));
  const at = (time: string) => toInstant(U(), time, ZONE);
  const SETTINGS = { cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null };
  const NOT_FOUND = { error: 'calendar_not_found', message: 'No calendar with this identifier' };
  const LOCK = () => getCalendarItem('CAL#00000000000000000000000000#LOCK', 'LOCK');
  // Reads and writes of the calendar's routes, none of which would be refused for its path or
  // body: the gate alone decides. Sent one after the other.
  const requests = (): [string, string, unknown?][] => [
    ['GET', calendarPath('/settings')],
    ['GET', calendarPath(`/view?from=${U()}&to=${U()}`)],
    ['GET', calendarPath('/types')],
    ['GET', calendarPath('/patterns')],
    ['GET', calendarPath('/appointments?upcoming=true')],
    ['PUT', calendarPath('/settings'), { ...SETTINGS, bookingHorizonDays: 10 }],
    ['POST', calendarPath('/types'), { name: 'Gate intruder' }],
    ['PUT', calendarPath(`/overrides/${U()}`), { windows: [] }],
    ['POST', calendarPath('/appointments'), { start: at('09:00') }],
  ];
  const refusedEverywhere = async (token: string) => {
    for (const [method, path, body] of requests()) {
      const res = await api(method, path, token, body);
      expect(res.status, `${method} ${path}`).toBe(404);
      expect(res.body).toEqual(NOT_FOUND);
    }
  };

  let superToken: string;
  let darioToken: string;
  let brunoToken: string;
  let userToken: string;
  let pendingToken: string;
  let typeId: string;
  let leftover: Record<string, unknown>;

  beforeAll(async () => {
    superToken = await signIn(SUPERUSER, SUPERUSER_PASSWORD);
    darioToken = await signIn(DARIO, DARIO_PASSWORD);
    brunoToken = await signIn(BRUNO, BRUNO_PASSWORD);
    userToken = await freshUser('gate-user');
    await removePersonIfPresent('gate-pending');
    const pending = await createPerson('gate-pending', { link: { state: 'pending' } });
    pendingToken = await signIn(pending.email, pending.password);
  });

  afterAll(async () => {
    await removePersonIfPresent('gate-user');
    await removePersonIfPresent('gate-pending');
  });

  it('prepares the settings, a type and the Tuesday pattern 08:00–12:00', async () => {
    leftover = (await api('GET', calendarPath('/settings'), adminToken)).body!;
    expect((await api('PUT', calendarPath('/settings'), adminToken, SETTINGS)).status).toBe(200);
    const type = await api('POST', calendarPath('/types'), adminToken, { name: 'Gate room' });
    expect(type.status).toBe(201);
    typeId = type.body?.typeId as string;
    const pattern = await api('POST', calendarPath('/patterns'), adminToken, {
      weekday: 2, start: '08:00', end: '12:00', typeId, validFrom: addDays(U(), -21), validUntil: null,
    });
    expect(pattern.status).toBe(201);
  });

  it('a person with no link to the calendar, a User or the Administrator of another one, is 404 calendar_not_found on every read and write, and nothing is written', async () => {
    const lock = await LOCK();
    const settings = await getCalendarItem('CAL#00000000000000000000000000#SETTINGS', 'SETTINGS');
    for (const token of [darioToken, brunoToken]) await refusedEverywhere(token);
    // Every write of the calendar moves its lock on: the same version means none happened.
    expect(await LOCK()).toEqual(lock);
    expect(await getCalendarItem('CAL#00000000000000000000000000#SETTINGS', 'SETTINGS')).toEqual(settings);
    expect((await queryCalendarPartition('CAL#00000000000000000000000000#TYPE')).map((t) => t.name)).not.toContain('Gate intruder');
    expect(await getCalendarItem('CAL#00000000000000000000000000#OVERRIDE', U())).toBeUndefined();
    expect((await queryCalendarPartition('CAL#00000000000000000000000000#APPT')).filter((a) => a.date === U())).toEqual([]);
  });

  it('a pending link is 404 calendar_not_found too, and so is a declined one; the Administrator cannot book for them, nor for a User of another calendar: 404 user_not_found', async () => {
    const lock = await LOCK();
    await refusedEverywhere(pendingToken);
    await putLink(FIRST_CALENDAR.id, subOf(pendingToken), { state: 'declined' });
    await refusedEverywhere(pendingToken);
    await putLink(FIRST_CALENDAR.id, subOf(pendingToken), { state: 'pending' });
    // A booking's target must hold an accepted link with the role `user` to this calendar.
    for (const userId of [subOf(pendingToken), subOf(darioToken)]) {
      const res = await api('POST', calendarPath('/appointments'), adminToken, { userId, start: at('09:00') });
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'user_not_found', message: 'No user with this identifier' });
    }
    expect(await LOCK()).toEqual(lock);
  });

  it('the link is read at every request: once accepted, the same token is a User of the calendar; once removed, it is 404 again', async () => {
    await putLink(FIRST_CALENDAR.id, subOf(pendingToken), { state: 'accepted' });
    const view = await api('GET', calendarPath(`/view?from=${U()}&to=${U()}`), pendingToken);
    expect(view.status).toBe(200);
    const day = (view.body?.days as Record<string, unknown>[])[0]!;
    expect((day.slots as { start: string }[]).map((s) => s.start)).toEqual(['08:00', '09:00', '10:00', '11:00'].map(at));
    // A User, not the Administrator: no admin-only field, and the Administrator's write is refused.
    expect('hasOverride' in day).toBe(false);
    const put = await api('PUT', calendarPath('/settings'), pendingToken, SETTINGS);
    expect(put.status).toBe(403);
    expect(put.body).toMatchObject({ error: 'forbidden' });

    await removeLink(FIRST_CALENDAR.id, subOf(pendingToken));
    await refusedEverywhere(pendingToken);
  });

  it('the super-user reads as the Administrator: the admin-only fields of the view, the patterns and everybody’s appointments', async () => {
    const view = await api('GET', calendarPath(`/view?from=${U()}&to=${U()}`), superToken);
    expect(view.status).toBe(200);
    const day = (view.body?.days as Record<string, unknown>[])[0]!;
    expect(day.hasOverride).toBe(false);
    expect(day.windows).toEqual([{ start: at('08:00'), end: at('12:00'), typeId, typeName: 'Gate room', source: 'pattern', sourceId: expect.any(String) }]);

    const patterns = await api('GET', calendarPath('/patterns'), superToken);
    expect(patterns.status).toBe(200);
    expect(patterns.body).toEqual((await api('GET', calendarPath('/patterns'), adminToken)).body);

    const range = `from=${addDays(today(), -1)}&to=${addDays(today(), 28)}&status=all`;
    const appointments = await api('GET', calendarPath(`/appointments?${range}`), superToken);
    expect(appointments.status).toBe(200);
    expect((appointments.body?.appointments as unknown[]).length).toBeGreaterThan(0);
    expect(appointments.body).toEqual((await api('GET', calendarPath(`/appointments?${range}`), adminToken)).body);
  });

  it('the super-user writes as the Administrator, and every write stores them with the role superuser: the settings, an appointment and its events', async () => {
    const superuser = actor(superToken, 'superuser');
    const saved = await api('PUT', calendarPath('/settings'), superToken, SETTINGS);
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ ...SETTINGS, updatedBy: superuser });
    expect(await getCalendarItem('CAL#00000000000000000000000000#SETTINGS', 'SETTINGS')).toMatchObject({ updatedBy: superuser });

    // As the Administrator, the super-user must name the User, and may book any 5-minute steps.
    const nobody = await api('POST', calendarPath('/appointments'), superToken, { start: at('09:15') });
    expect(nobody.status).toBe(400);
    expect(nobody.body).toEqual({ error: 'invalid_request', message: 'Invalid input: userId' });
    const res = await api('POST', calendarPath('/appointments'), superToken, { userId: subOf(userToken), start: at('09:15'), end: at('10:00') });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      user: person(userToken, 'gate-user'), start: at('09:15'), end: at('10:00'), status: 'booked', createdBy: superuser, updatedBy: superuser, cancellableUntil: null,
    });
    const id = res.body?.appointmentId as string;
    const sk = `${at('09:15')}#${id}`;
    expect(await getCalendarItem('CAL#00000000000000000000000000#APPT', sk)).toMatchObject({ userId: subOf(userToken), createdBy: superuser, updatedBy: superuser });
    const eventsOf = async () =>
      (await queryCalendarPartition('CAL#00000000000000000000000000#EVENT')).filter((e) => (e.appointment as { appointmentId?: string }).appointmentId === id);
    expect((await eventsOf()).map((e) => [e.type, e.actor])).toEqual([['appointment.booked', superuser]]);

    // The User sees it as their own; the super-user cancels it, a User's appointment, as the
    // Administrator may.
    const own = await api('GET', calendarPath(`/view?from=${U()}&to=${U()}`), userToken);
    expect((own.body?.appointments as { appointmentId: string }[]).map((a) => a.appointmentId)).toEqual([id]);
    const cancelled = await api('POST', calendarPath(`/appointments/${id}/cancel`), superToken);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body).toMatchObject({ status: 'cancelled', cancelledBy: superuser, cancelReason: 'cancelled' });
    expect(await getCalendarItem('CAL#00000000000000000000000000#APPT', sk)).toMatchObject({ status: 'cancelled', cancelledBy: superuser, version: 2 });
    expect((await eventsOf()).map((e) => [e.type, e.actor])).toEqual([
      ['appointment.booked', superuser],
      ['appointment.cancelled', superuser],
    ]);
  });

  it('the settings are restored to what the earlier journeys left', async () => {
    const { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser } = leftover;
    const values = { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser };
    const res = await api('PUT', calendarPath('/settings'), adminToken, values);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject(values);
  });
});

// Explained in simple words in docs/journeys/backend/calendar-capacity.md.
// Test names: R-… rules, decisions D… and AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md
// (scenarios in its section 18.3).
describe('the capacity of a type (AC-37 to AC-44)', () => {
  // What the earlier journeys leave behind does not matter here: these journeys save their own
  // settings first (restoring the leftover ones at the end), create four Users of their own and
  // two types of their own, and book on a Saturday, where no earlier journey books. S is the next
  // Saturday at least 8 days ahead; both patterns are valid on S alone. In the scenarios of
  // docs/SHARED_CALENDAR_SPEC.md section 18.3, cap-alice, cap-bob, cap-carol and cap-dan play
  // alice, bob, carol and dan. At the end every appointment of S is cancelled and the patterns and
  // types deleted, so S is empty again: the assistant's journeys hold their own Saturdays empty.
  const ZONE = 'Europe/Rome';
  const today = () => localDateOf(new Date().toISOString(), ZONE);
  const nextSaturday = (from: string) => {
    let d = from;
    while (weekdayOf(d) !== 6) d = addDays(d, 1);
    return d;
  };
  const S = () => nextSaturday(addDays(today(), 8));
  const at = (time: string) => toInstant(S(), time, ZONE);
  const SETTINGS = { cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null };
  const PEOPLE = ['cap-alice', 'cap-bob', 'cap-carol', 'cap-dan'] as const;
  type Person = (typeof PEOPLE)[number];
  type ViewSlot = { start: string; end: string; typeId: string; capacity: number; placesLeft: number };
  type ViewDay = { slots: ViewSlot[]; busy: { start: string; end: string }[]; windows: unknown[] };

  const tokens = {} as Record<Person, string>;
  const types: Record<string, string> = {};
  const patterns: string[] = [];
  const appts: Record<string, Record<string, unknown>> = {};
  let leftover: Record<string, unknown>;

  const book = (token: string, body: Record<string, unknown>) => api('POST', calendarPath('/appointments'), token, body);
  // The identifier of one of the four, which is how the Administrator names them in a booking.
  const idOf = (who: Person) => subOf(tokens[who]);
  // Which of the four a stored appointment is of: the item holds the identifier, never a name.
  const whose = (userId: unknown) => PEOPLE.find((who) => idOf(who) === userId);
  const dayOf = async (token: string): Promise<ViewDay> => {
    const res = await api('GET', calendarPath(`/view?from=${S()}&to=${S()}`), token);
    expect(res.status).toBe(200);
    return (res.body?.days as ViewDay[])[0]!;
  };
  const slotAt = (day: ViewDay, time: string) => day.slots.find((s) => s.start === at(time));
  const bookedAt = async (time: string) =>
    (await queryCalendarPartition('CAL#00000000000000000000000000#APPT')).filter((a) => a.start === at(time) && a.status === 'booked').map((a) => whose(a.userId)).sort();

  beforeAll(async () => {
    for (const who of PEOPLE) tokens[who] = await freshUser(who);
  });

  afterAll(async () => {
    for (const who of PEOPLE) await removePersonIfPresent(who);
  });

  it('prepares the settings, the Pool with a capacity of 3 (14:00–18:00) and the Pair with a capacity of 2 (09:00–12:00) on S', async () => {
    leftover = (await api('GET', calendarPath('/settings'), adminToken)).body!;
    expect((await api('PUT', calendarPath('/settings'), adminToken, SETTINGS)).status).toBe(200);
    for (const [name, capacity, start, end] of [
      ['Capacity pool', 3, '14:00', '18:00'],
      ['Capacity pair', 2, '09:00', '12:00'],
    ] as const) {
      const type = await api('POST', calendarPath('/types'), adminToken, { name, capacity });
      expect(type.status).toBe(201);
      expect(type.body).toMatchObject({ name, capacity });
      types[name] = type.body?.typeId as string;
      expect(await getCalendarItem('CAL#00000000000000000000000000#TYPE', types[name]!)).toMatchObject({ name, capacity });
      const pattern = await api('POST', calendarPath('/patterns'), adminToken, { weekday: 6, start, end, typeId: types[name], validFrom: S(), validUntil: S() });
      expect(pattern.status).toBe(201);
      patterns.push(pattern.body?.patternId as string);
    }
  });

  it('AC-37: cap-alice and cap-bob book the Pool at 14:00: 201 both; cap-carol sees the slot with capacity 3 and 1 place left, nothing busy', async () => {
    for (const who of ['cap-alice', 'cap-bob'] as const) {
      const res = await book(tokens[who], { start: at('14:00') });
      expect(res.status).toBe(201);
      appts[`${who} 14:00`] = res.body!;
    }
    const carol = await dayOf(tokens['cap-carol']);
    expect(slotAt(carol, '14:00')).toEqual({ start: at('14:00'), end: at('15:00'), typeId: types['Capacity pool'], capacity: 3, placesLeft: 1 });
    expect(slotAt(carol, '15:00')).toMatchObject({ capacity: 3, placesLeft: 3 });
    expect(carol.busy).toEqual([]);
    // cap-alice does not get the slot they hold, even with a place left (docs/SHARED_CALENDAR_SPEC.md
    // R-SLOT-03).
    expect(slotAt(await dayOf(tokens['cap-alice']), '14:00')).toBeUndefined();
  });

  it('AC-38: cap-carol books 14:00 too; cap-dan is refused 409 slot_taken, and sees 14:00–15:00 busy with no slot there', async () => {
    const carol = await book(tokens['cap-carol'], { start: at('14:00') });
    expect(carol.status).toBe(201);
    appts['cap-carol 14:00'] = carol.body!;
    const dan = await book(tokens['cap-dan'], { start: at('14:00') });
    expect(dan.status).toBe(409);
    expect(dan.body).toEqual({ error: 'slot_taken', message: 'The time is already booked' });
    const day = await dayOf(tokens['cap-dan']);
    expect(slotAt(day, '14:00')).toBeUndefined();
    expect(day.busy).toEqual([{ start: at('14:00'), end: at('15:00') }]);
    expect(JSON.stringify(day)).not.toContain('cap-');
  });

  it('AC-39: the Administrator booking cap-dan is 409 slot_taken, then 201 with overbook: true; the Administrator sees the slot with no place left', async () => {
    const plain = await book(adminToken, { userId: idOf('cap-dan'), start: at('14:00') });
    expect(plain.status).toBe(409);
    expect(plain.body).toMatchObject({ error: 'slot_taken' });
    const forced = await book(adminToken, { userId: idOf('cap-dan'), start: at('14:00'), overbook: true });
    expect(forced.status).toBe(201);
    appts['cap-dan 14:00'] = forced.body!;
    expect(await bookedAt('14:00')).toEqual(['cap-alice', 'cap-bob', 'cap-carol', 'cap-dan']);
    expect(slotAt(await dayOf(adminToken), '14:00')).toMatchObject({ capacity: 3, placesLeft: 0 });
    // Nothing about the force is stored, on the appointment or on its event
    // (docs/SHARED_CALENDAR_SPEC.md decision D31).
    const item = await getCalendarItem('CAL#00000000000000000000000000#APPT', `${forced.body?.start}#${forced.body?.appointmentId}`);
    expect(item).toMatchObject({ userId: idOf('cap-dan'), createdBy: adminActor() });
    expect(item).not.toHaveProperty('username');
    expect(item).not.toHaveProperty('overbook');
    const events = (await queryCalendarPartition('CAL#00000000000000000000000000#EVENT')).filter((e) => (e.appointment as { appointmentId: string }).appointmentId === forced.body?.appointmentId);
    expect(events.map((e) => e.type)).toEqual(['appointment.booked']);
    expect(JSON.stringify(events)).not.toContain('overbook');
  });

  it('AC-40: the Administrator booking cap-alice at 14:00 again is 409 user_busy, forced or not', async () => {
    for (const overbook of [false, true]) {
      const res = await book(adminToken, { userId: idOf('cap-alice'), start: at('14:00'), overbook });
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: 'user_busy', message: 'The User already has an appointment at this time' });
    }
    expect(await bookedAt('14:00')).toHaveLength(4);
  });

  it('AC-41: a User sending overbook: true is 403 forbidden, in a booking and in a change, and nothing is written', async () => {
    const before = (await queryCalendarPartition('CAL#00000000000000000000000000#APPT')).length;
    const booking = await book(tokens['cap-alice'], { start: at('15:00'), overbook: true });
    expect(booking.status).toBe(403);
    expect(booking.body).toEqual({ error: 'forbidden', message: 'Only the Administrator can book over the capacity' });
    const id = appts['cap-alice 14:00']!.appointmentId as string;
    const change = await api('POST', calendarPath(`/appointments/${id}/change`), tokens['cap-alice'], { start: at('15:00'), overbook: true });
    expect(change.status).toBe(403);
    expect(change.body).toMatchObject({ error: 'forbidden' });
    expect((await queryCalendarPartition('CAL#00000000000000000000000000#APPT')).length).toBe(before);
  });

  it('AC-42: in the Pair (capacity 2), cap-alice 09:00–09:30 and cap-bob 09:30–10:00 are never there together: cap-carol books 09:00, then cap-dan is refused', async () => {
    for (const [who, start, end] of [
      ['cap-alice', '09:00', '09:30'],
      ['cap-bob', '09:30', '10:00'],
    ] as const) {
      const res = await book(adminToken, { userId: idOf(who), start: at(start), end: at(end) });
      expect(res.status).toBe(201);
      appts[`${who} ${start}`] = res.body!;
    }
    expect(slotAt(await dayOf(tokens['cap-carol']), '09:00')).toMatchObject({ capacity: 2, placesLeft: 1 });
    const carol = await book(tokens['cap-carol'], { start: at('09:00') });
    expect(carol.status).toBe(201);
    appts['cap-carol 09:00'] = carol.body!;
    const dan = await book(tokens['cap-dan'], { start: at('09:00') });
    expect(dan.status).toBe(409);
    expect(dan.body).toMatchObject({ error: 'slot_taken' });
    expect(slotAt(await dayOf(adminToken), '09:00')).toMatchObject({ capacity: 2, placesLeft: 0 });
  });

  it('R-CHG-01: the Administrator moving cap-dan into the full Pair is 409 slot_taken, then 201 with overbook: true; moving cap-alice onto cap-alice’s own Pool hour is 409 user_busy, forced or not', async () => {
    const dan = appts['cap-dan 14:00']!.appointmentId as string;
    const plain = await api('POST', calendarPath(`/appointments/${dan}/change`), adminToken, { start: at('09:00') });
    expect(plain.status).toBe(409);
    expect(plain.body).toMatchObject({ error: 'slot_taken' });
    const forced = await api('POST', calendarPath(`/appointments/${dan}/change`), adminToken, { start: at('09:00'), overbook: true });
    expect(forced.status).toBe(201);
    appts['cap-dan 09:00'] = (forced.body as Record<string, Record<string, unknown>>).booked!;
    expect(appts['cap-dan 09:00']).toMatchObject({ user: person(tokens['cap-dan'], 'cap-dan'), typeId: types['Capacity pair'] });
    expect(await bookedAt('14:00')).toEqual(['cap-alice', 'cap-bob', 'cap-carol']);

    const alice = appts['cap-alice 09:00']!.appointmentId as string;
    for (const overbook of [false, true]) {
      const res = await api('POST', calendarPath(`/appointments/${alice}/change`), adminToken, { start: at('14:00'), overbook });
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ error: 'user_busy' });
    }
  });

  it('AC-43: the Administrator edits the Pool to a capacity of 1: 200; the three appointments stay booked; 14:00 has no place left, 15:00 has 1', async () => {
    const res = await api('PUT', calendarPath(`/types/${types['Capacity pool']}`), adminToken, { name: 'Capacity pool', capacity: 1 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Capacity pool', capacity: 1 });
    expect(await bookedAt('14:00')).toEqual(['cap-alice', 'cap-bob', 'cap-carol']);
    const day = await dayOf(adminToken);
    expect(slotAt(day, '14:00')).toMatchObject({ capacity: 1, placesLeft: 0 });
    expect(slotAt(day, '15:00')).toMatchObject({ capacity: 1, placesLeft: 1 });
    expect((await dayOf(tokens['cap-dan'])).busy).toContainEqual({ start: at('14:00'), end: at('15:00') });
  });

  it('AC-44: a type created without capacity has 1; a rename with the name only keeps it; after an edit to 3, a rename with the name only keeps 3', async () => {
    const created = await api('POST', calendarPath('/types'), adminToken, { name: 'Capacity plain' });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: 'Capacity plain', capacity: 1 });
    const id = created.body?.typeId as string;
    expect(await getCalendarItem('CAL#00000000000000000000000000#TYPE', id)).toMatchObject({ capacity: 1 });
    const steps: [Record<string, unknown>, string, number][] = [
      [{ name: 'Capacity plain 2' }, 'Capacity plain 2', 1],
      [{ name: 'Capacity plain 2', capacity: 3 }, 'Capacity plain 2', 3],
      [{ name: 'Capacity plain 3' }, 'Capacity plain 3', 3],
    ];
    for (const [body, name, capacity] of steps) {
      const res = await api('PUT', calendarPath(`/types/${id}`), adminToken, body);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ typeId: id, name, capacity });
    }
    expect(await getCalendarItem('CAL#00000000000000000000000000#TYPE', id)).toMatchObject({ name: 'Capacity plain 3', capacity: 3 });
    expect((await api('DELETE', calendarPath(`/types/${id}`), adminToken)).status).toBe(204);
  });

  it('leaves S empty: every appointment cancelled, the patterns and the types deleted, the settings restored', async () => {
    const listed = await api('GET', calendarPath(`/appointments?from=${S()}&to=${S()}`), adminToken);
    const booked = listed.body?.appointments as { appointmentId: string }[];
    expect(booked).toHaveLength(7);
    for (const a of booked) expect((await api('POST', calendarPath(`/appointments/${a.appointmentId}/cancel`), adminToken)).status).toBe(200);
    for (const id of patterns) expect((await api('DELETE', calendarPath(`/patterns/${id}`), adminToken)).status).toBe(204);
    for (const id of Object.values(types)) expect((await api('DELETE', calendarPath(`/types/${id}`), adminToken)).status).toBe(204);
    const day = await dayOf(adminToken);
    expect(day).toMatchObject({ windows: [], slots: [], busy: [] });

    const { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser } = leftover;
    const values = { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser };
    const res = await api('PUT', calendarPath('/settings'), adminToken, values);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject(values);
  });
});

// Explained in simple words in docs/journeys/backend/calendar-time-step.md.
// Test names: R-… rules, decisions D… and AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md
// (scenarios in its section 18.3).
describe('times on 5-minute steps and windows of whole hours (AC-45 to AC-52)', () => {
  // The Administrator's times lie on 5-minute steps (docs/SHARED_CALENDAR_SPEC.md decision D32); a
  // window lasts a whole number of hours, and a User's slots are the hours counted from its start
  // (docs/SHARED_CALENDAR_SPEC.md decision D33). These journeys save their own settings first
  // (restoring the leftover ones at the end), create a User and a type of their own, and work on
  // S, the next Saturday at least 8 days ahead, which the journeys of the capacity left empty; the
  // pattern is valid on S alone. In the scenarios of docs/SHARED_CALENDAR_SPEC.md section 18.3,
  // step-alice plays alice. At the end every appointment of S is cancelled and the windows, the
  // pattern and the type deleted, so S is empty again: the assistant's journeys hold their own
  // Saturdays empty. The nights the clocks change (docs/SHARED_CALENDAR_SPEC.md AC-52) are left to
  // the unit tests: the local stack cannot move its clock.
  const ZONE = 'Europe/Rome';
  const today = () => localDateOf(new Date().toISOString(), ZONE);
  const nextSaturday = (from: string) => {
    let d = from;
    while (weekdayOf(d) !== 6) d = addDays(d, 1);
    return d;
  };
  const S = () => nextSaturday(addDays(today(), 8));
  const at = (time: string) => toInstant(S(), time, ZONE);
  const SETTINGS = { cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null };
  const USER = 'step-alice';
  type ViewSlot = { start: string; end: string; placesLeft: number };
  type ViewDay = { slots: ViewSlot[]; busy: unknown[]; windows: { start: string; end: string }[] };

  let userToken: string;
  let typeId: string;
  let patternId: string;
  let windowId: string;
  let joinedId: string;
  let leftover: Record<string, unknown>;

  const book = (token: string, body: Record<string, unknown>) => api('POST', calendarPath('/appointments'), token, body);
  const dayOf = async (token: string): Promise<ViewDay> => {
    const res = await api('GET', calendarPath(`/view?from=${S()}&to=${S()}`), token);
    expect(res.status).toBe(200);
    return (res.body?.days as ViewDay[])[0]!;
  };
  const bookedOnS = async () =>
    (await queryCalendarPartition('CAL#00000000000000000000000000#APPT'))
      .filter((a) => a.userId === subOf(userToken) && a.status === 'booked')
      .map((a) => [a.start, a.end])
      .sort();

  beforeAll(async () => {
    userToken = await freshUser(USER);
  });

  afterAll(async () => {
    await removePersonIfPresent(USER);
  });

  it('prepares the settings and the type; a pattern off the step (08:07) or not whole hours (08:05–12:00) is 400, the pattern 08:05–12:05 on S is 201', async () => {
    leftover = (await api('GET', calendarPath('/settings'), adminToken)).body!;
    expect((await api('PUT', calendarPath('/settings'), adminToken, SETTINGS)).status).toBe(200);
    const type = await api('POST', calendarPath('/types'), adminToken, { name: 'Step studio' });
    expect(type.status).toBe(201);
    typeId = type.body?.typeId as string;

    const pattern = { weekday: 6, start: '08:05', end: '12:05', typeId, validFrom: S(), validUntil: S() };
    const off = await api('POST', calendarPath('/patterns'), adminToken, { ...pattern, start: '08:07' });
    expect(off.status).toBe(400);
    expect(off.body).toMatchObject({ error: 'invalid_request' });
    // A pattern not whole hours (docs/SHARED_CALENDAR_SPEC.md AC-49): refused on its end, which the
    // answer names, and nothing stored.
    const notWhole = await api('POST', calendarPath('/patterns'), adminToken, { ...pattern, end: '12:00' });
    expect(notWhole.status).toBe(400);
    expect(notWhole.body).toEqual({ error: 'invalid_request', message: 'Invalid input: end' });
    expect(await queryCalendarPartition('CAL#00000000000000000000000000#PATTERN')).not.toContainEqual(expect.objectContaining({ typeId }));
    const created = await api('POST', calendarPath('/patterns'), adminToken, pattern);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ start: '08:05', end: '12:05' });
    patternId = created.body?.patternId as string;
    expect(await getCalendarItem('CAL#00000000000000000000000000#PATTERN', patternId)).toMatchObject({ start: '08:05', end: '12:05' });
  });

  it('AC-45: step-alice and the Administrator see the window 08:05–12:05 and the slots 08:05, 09:05, 10:05 and 11:05, counted from its start', async () => {
    for (const token of [userToken, adminToken]) {
      const day = await dayOf(token);
      expect(day.windows).toMatchObject([{ start: at('08:05'), end: at('12:05') }]);
      expect(day.slots.map((s) => [s.start, s.end])).toEqual([
        [at('08:05'), at('09:05')],
        [at('09:05'), at('10:05')],
        [at('10:05'), at('11:05')],
        [at('11:05'), at('12:05')],
      ]);
    }
  });

  it('AC-49: a one-off window 13:05–14:10 and a day’s own hours 08:05–10:30 are 400, nothing stored; times off the step are 400 too', async () => {
    const window = await api('POST', calendarPath('/windows'), adminToken, { date: S(), start: '13:05', end: '14:10', typeId });
    expect(window.status).toBe(400);
    expect(window.body).toEqual({ error: 'invalid_request', message: 'Invalid input: end' });
    const override = await api('PUT', calendarPath(`/overrides/${S()}`), adminToken, { windows: [{ start: '08:05', end: '10:30', typeId }] });
    expect(override.status).toBe(400);
    expect(override.body).toEqual({ error: 'invalid_request', message: 'Invalid input: windows.0.end' });

    const offWindow = await api('POST', calendarPath('/windows'), adminToken, { date: S(), start: '15:00', end: '16:02', typeId });
    expect(offWindow.status).toBe(400);
    expect(offWindow.body).toMatchObject({ error: 'invalid_request' });
    const offOverride = await api('PUT', calendarPath(`/overrides/${S()}`), adminToken, { windows: [{ start: '08:05', end: '12:03', typeId }] });
    expect(offOverride.status).toBe(400);
    expect(offOverride.body).toMatchObject({ error: 'invalid_request' });

    expect(await getCalendarItem('CAL#00000000000000000000000000#OVERRIDE', S())).toBeUndefined();
    expect((await queryCalendarPartition('CAL#00000000000000000000000000#WINDOW')).filter((w) => w.SK.startsWith(S()))).toEqual([]);
    expect((await dayOf(userToken)).windows).toHaveLength(1);
  });

  it('AC-50: a one-off window 12:05–13:05 joins the pattern, and a second one 14:05–15:05 stands apart: slots 08:05 to 12:05, then 14:05', async () => {
    const joined = await api('POST', calendarPath('/windows'), adminToken, { date: S(), start: '12:05', end: '13:05', typeId });
    expect(joined.status).toBe(201);
    joinedId = joined.body?.windowId as string;
    const apart = await api('POST', calendarPath('/windows'), adminToken, { date: S(), start: '14:05', end: '15:05', typeId });
    expect(apart.status).toBe(201);
    expect(apart.body).toMatchObject({ start: '14:05', end: '15:05' });
    windowId = apart.body?.windowId as string;
    const day = await dayOf(userToken);
    expect(day.windows).toMatchObject([
      { start: at('08:05'), end: at('12:05') },
      { start: at('12:05'), end: at('13:05') },
      { start: at('14:05'), end: at('15:05') },
    ]);
    expect(day.slots.map((s) => s.start)).toEqual(['08:05', '09:05', '10:05', '11:05', '12:05', '14:05'].map(at));
  });

  it('AC-46: the Administrator books step-alice 10:10–10:35: 201; the slot 10:05 has no place left, and step-alice is not offered it', async () => {
    const res = await book(adminToken, { userId: subOf(userToken), start: at('10:10'), end: at('10:35') });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ user: person(userToken, USER), start: at('10:10'), end: at('10:35') });
    expect(await getCalendarItem('CAL#00000000000000000000000000#APPT', `${at('10:10')}#${res.body?.appointmentId}`)).toMatchObject({ start: at('10:10'), end: at('10:35') });
    // The 25 minutes count one person in the hour that holds them (docs/SHARED_CALENDAR_SPEC.md
    // R-SLOT-05).
    const admin = await dayOf(adminToken);
    expect(admin.slots.find((s) => s.start === at('10:05'))).toMatchObject({ placesLeft: 0 });
    expect((await dayOf(userToken)).slots.map((s) => s.start)).toEqual(['08:05', '09:05', '11:05', '12:05', '14:05'].map(at));
  });

  it('AC-47: five minutes are enough, 11:00–11:05: 201, touching the slot 11:05 without taking it', async () => {
    const shortest = await book(adminToken, { userId: subOf(userToken), start: at('11:00'), end: at('11:05') });
    expect(shortest.status).toBe(201);
    expect(shortest.body).toMatchObject({ start: at('11:00'), end: at('11:05') });
    expect((await dayOf(adminToken)).slots.find((s) => s.start === at('11:05'))).toMatchObject({ placesLeft: 1 });
  });

  it('AC-51: step-alice books 09:05, a slot: 201, one hour; 09:10 inside the window is 409 outside_availability', async () => {
    const slot = await book(userToken, { start: at('09:05') });
    expect(slot.status).toBe(201);
    expect(slot.body).toMatchObject({ start: at('09:05'), end: at('10:05') });
    expect(slot.body).not.toHaveProperty('user');
    const inside = await book(userToken, { start: at('09:10') });
    expect(inside.status).toBe(409);
    expect(inside.body).toEqual({ error: 'outside_availability', message: 'The time is not inside the availability' });
    expect(await bookedOnS()).toEqual([
      [at('09:05'), at('10:05')],
      [at('10:10'), at('10:35')],
      [at('11:00'), at('11:05')],
    ]);
  });

  it('AC-48: the Administrator at 09:07, or until 09:52, is 400; step-alice at 10:10 is 409 outside_availability, not a slot; nothing is stored', async () => {
    const offStart = await book(adminToken, { userId: subOf(userToken), start: at('09:07') });
    expect(offStart.status).toBe(400);
    expect(offStart.body).toEqual({ error: 'invalid_request', message: 'Invalid input: start must be on a 5-minute step' });
    const offEnd = await book(adminToken, { userId: subOf(userToken), start: at('09:00'), end: at('09:52') });
    expect(offEnd.status).toBe(400);
    expect(offEnd.body).toEqual({ error: 'invalid_request', message: 'Invalid input: end must be on a 5-minute step' });
    const user = await book(userToken, { start: at('10:10') });
    expect(user.status).toBe(409);
    expect(user.body).toEqual({ error: 'outside_availability', message: 'The time is not inside the availability' });
    expect(await bookedOnS()).toHaveLength(3);
  });

  it('leaves S empty: every appointment cancelled, the windows, the pattern and the type deleted, the settings restored', async () => {
    const listed = await api('GET', calendarPath(`/appointments?from=${S()}&to=${S()}`), adminToken);
    const booked = listed.body?.appointments as { appointmentId: string }[];
    expect(booked).toHaveLength(3);
    for (const a of booked) expect((await api('POST', calendarPath(`/appointments/${a.appointmentId}/cancel`), adminToken)).status).toBe(200);
    expect((await api('DELETE', calendarPath(`/windows/${windowId}`), adminToken)).status).toBe(204);
    expect((await api('DELETE', calendarPath(`/windows/${joinedId}`), adminToken)).status).toBe(204);
    expect((await api('DELETE', calendarPath(`/patterns/${patternId}`), adminToken)).status).toBe(204);
    expect((await api('DELETE', calendarPath(`/types/${typeId}`), adminToken)).status).toBe(204);
    const day = await dayOf(adminToken);
    expect(day).toMatchObject({ windows: [], slots: [], busy: [] });

    const { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser } = leftover;
    const values = { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser };
    const res = await api('PUT', calendarPath('/settings'), adminToken, values);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject(values);
  });
});

// Explained in simple words in docs/journeys/backend/calendar-in-the-way.md.
// Test names: AC-… scenarios are those of docs/SHARED_CALENDAR_SPEC.md (in its section 18.3).
describe('an appointment in the way of a change to one date (AC-25 on the other routes of a date)', () => {
  // The Administrator may not change the hours of one date so that a booked appointment falls
  // outside them (docs/SHARED_CALENDAR_SPEC.md AC-25 plays the day closed whole). These journeys
  // play the other three ways: the day's own hours saved shorter, the day's own hours given up
  // for the weekly patterns, and an extra window deleted. They save their own settings first
  // (restoring the leftover ones at the end), create a User and a type of their own, and work on
  // S, the next Saturday at least 8 days ahead, which the journeys before left empty; the pattern
  // is valid on S alone. At the end S is empty again.
  const ZONE = 'Europe/Rome';
  const today = () => localDateOf(new Date().toISOString(), ZONE);
  const S = () => {
    let d = addDays(today(), 8);
    while (weekdayOf(d) !== 6) d = addDays(d, 1);
    return d;
  };
  const at = (time: string) => toInstant(S(), time, ZONE);
  const SETTINGS = { cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null };
  const USER = 'way-alice';
  type Conflict = { appointmentId: string; userId: string; start: string; end: string };

  let userToken: string;
  let typeId: string;
  let patternId: string;
  let windowId: string;
  let leftover: Record<string, unknown>;
  // The three appointments, by the hours that hold them: the pattern's, the day's own, the extra window's.
  const held: Record<'pattern' | 'own' | 'extra', Conflict> = {} as never;

  const window = (start: string, end: string) => ({ start, end, typeId });
  const OWN_HOURS = () => [window('09:00', '13:00'), window('14:00', '15:00')];
  const windowsOfS = async () => {
    const res = await api('GET', calendarPath(`/view?from=${S()}&to=${S()}`), adminToken);
    expect(res.status).toBe(200);
    const day = (res.body?.days as { windows: { start: string; end: string; source: string }[]; hasOverride: boolean }[])[0]!;
    return { hasOverride: day.hasOverride, windows: day.windows.map((w) => [w.source, w.start, w.end]) };
  };
  const refusedFor = (res: { status: number; body?: Record<string, unknown> }, conflicts: Conflict[]) => {
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'availability_conflict',
      message: conflicts.length === 1 ? '1 appointment would fall outside the availability' : `${conflicts.length} appointments would fall outside the availability`,
      conflicts,
    });
  };

  beforeAll(async () => {
    userToken = await freshUser(USER);
  });

  afterAll(async () => {
    await removePersonIfPresent(USER);
  });

  it('prepares the settings, a type, the pattern 09:00–13:00 on S, the day’s own hours 09:00–13:00 and 14:00–15:00, an extra window 16:00–17:00, and an appointment of way-alice in each: 09:00, 14:00 and 16:00', async () => {
    leftover = (await api('GET', calendarPath('/settings'), adminToken)).body!;
    expect((await api('PUT', calendarPath('/settings'), adminToken, SETTINGS)).status).toBe(200);
    const type = await api('POST', calendarPath('/types'), adminToken, { name: 'Way studio' });
    expect(type.status).toBe(201);
    typeId = type.body?.typeId as string;
    const pattern = await api('POST', calendarPath('/patterns'), adminToken, { weekday: 6, start: '09:00', end: '13:00', typeId, validFrom: S(), validUntil: S() });
    expect(pattern.status).toBe(201);
    patternId = pattern.body?.patternId as string;
    expect((await api('PUT', calendarPath(`/overrides/${S()}`), adminToken, { windows: OWN_HOURS() })).status).toBe(200);
    const extra = await api('POST', calendarPath('/windows'), adminToken, { date: S(), ...window('16:00', '17:00') });
    expect(extra.status).toBe(201);
    windowId = extra.body?.windowId as string;

    for (const [key, time] of [['pattern', '09:00'], ['own', '14:00'], ['extra', '16:00']] as const) {
      const res = await api('POST', calendarPath('/appointments'), userToken, { start: at(time) });
      expect(res.status).toBe(201);
      held[key] = { appointmentId: res.body?.appointmentId as string, userId: subOf(userToken), start: res.body?.start as string, end: res.body?.end as string };
    }
    expect(await windowsOfS()).toEqual({
      hasOverride: true,
      windows: [['override', at('09:00'), at('13:00')], ['override', at('14:00'), at('15:00')], ['one_off', at('16:00'), at('17:00')]],
    });
  });

  it('the day’s own hours saved without 14:00–15:00 are 409 availability_conflict naming the appointment of 14:00 alone; saved from 10:00, the one of 09:00 too; the stored hours stay', async () => {
    const withoutRow = await api('PUT', calendarPath(`/overrides/${S()}`), adminToken, { windows: [window('09:00', '13:00')] });
    refusedFor(withoutRow, [held.own]);
    const later = await api('PUT', calendarPath(`/overrides/${S()}`), adminToken, { windows: [window('10:00', '13:00')] });
    refusedFor(later, [held.pattern, held.own]);
    expect(await getCalendarItem('CAL#00000000000000000000000000#OVERRIDE', S())).toMatchObject({ windows: OWN_HOURS() });
  });

  it('giving the day back to the weekly patterns (DELETE of its own hours) is 409 availability_conflict naming the appointment of 14:00, which the pattern does not hold; the day keeps its own hours', async () => {
    refusedFor(await api('DELETE', calendarPath(`/overrides/${S()}`), adminToken), [held.own]);
    expect((await windowsOfS()).hasOverride).toBe(true);
  });

  it('deleting the extra window is 409 availability_conflict naming the appointment of 16:00; the window stays, and a User is answered 403 with no list', async () => {
    refusedFor(await api('DELETE', calendarPath(`/windows/${windowId}`), adminToken), [held.extra]);
    expect(await getCalendarItem('CAL#00000000000000000000000000#WINDOW', `${S()}#${windowId}`)).toBeDefined();
    for (const res of [
      await api('DELETE', calendarPath(`/windows/${windowId}`), userToken),
      await api('DELETE', calendarPath(`/overrides/${S()}`), userToken),
    ]) {
      expect(res.status).toBe(403);
      expect(res.body).not.toHaveProperty('conflicts');
    }
  });

  it('once the appointments of 14:00 and 16:00 are cancelled the same two deletions are 204, and the day has the pattern’s hours alone', async () => {
    for (const key of ['own', 'extra'] as const) {
      expect((await api('POST', calendarPath(`/appointments/${held[key].appointmentId}/cancel`), adminToken)).status).toBe(200);
    }
    expect((await api('DELETE', calendarPath(`/windows/${windowId}`), adminToken)).status).toBe(204);
    expect((await api('DELETE', calendarPath(`/overrides/${S()}`), adminToken)).status).toBe(204);
    expect(await windowsOfS()).toEqual({ hasOverride: false, windows: [['pattern', at('09:00'), at('13:00')]] });
  });

  it('leaves S empty: the last appointment cancelled, the pattern and the type deleted, the settings restored', async () => {
    expect((await api('POST', calendarPath(`/appointments/${held.pattern.appointmentId}/cancel`), adminToken)).status).toBe(200);
    expect((await api('DELETE', calendarPath(`/patterns/${patternId}`), adminToken)).status).toBe(204);
    expect((await api('DELETE', calendarPath(`/types/${typeId}`), adminToken)).status).toBe(204);
    expect(await windowsOfS()).toEqual({ hasOverride: false, windows: [] });

    const { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser } = leftover;
    const values = { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser };
    const res = await api('PUT', calendarPath('/settings'), adminToken, values);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject(values);
  });
});

// Explained in simple words in docs/journeys/backend/calendar-two-calendars.md.
describe('two calendars, each with its own data (the calendar in the path)', () => {
  // A route of the calendar works on the calendar its path names, and on no other
  // (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.4). The two seeded calendars play it: the first,
  // with its Administrator ADMIN, and the second, with its Administrator BRUNO and its User DARIO;
  // ALICE is a User of both. Each Administrator saves settings of their own and opens, under a type
  // of their own, one extra window 20:00–22:00 on X, 50 days ahead: an evening, clear of the
  // morning patterns the journeys before leave on some weekdays. ALICE books 20:00 in the first calendar and 21:00 in the second: two times, since
  // one person in two places at once is not this block's subject. Every answer of a path is then
  // that calendar's own, an identifier of one calendar in the path of the other is that route's
  // plain not-found (docs/MULTI_CALENDAR_ARCHITECTURE.md section 12.3), and a path whose calendar
  // is malformed, unknown or missing never reaches a calendar. At the end the appointments are
  // cancelled, the windows and the types deleted and the settings' values put back.
  const ZONE = 'Europe/Rome';
  const today = () => localDateOf(new Date().toISOString(), ZONE);
  const X = () => addDays(today(), 50);
  const at = (time: string) => toInstant(X(), time, ZONE);
  const SETTINGS = { cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null };
  const CALENDAR_NOT_FOUND = { status: 404, body: { error: 'calendar_not_found', message: 'No calendar with this identifier' } };
  type Calendar = { id: string };
  const pk = (calendar: Calendar, kind: string) => `CAL#${calendar.id}#${kind}`;
  const LOCK = (calendar: Calendar) => getCalendarItem(pk(calendar, 'LOCK'), 'LOCK');
  // What each calendar gets in this block: its settings, the name of its type, the note and the
  // hour of alice's appointment in it; then, as they are made, the identifiers.
  type Side = {
    calendar: Calendar;
    settings: typeof SETTINGS;
    typeName: string;
    note: string;
    hour: string;
    found: Record<string, unknown>;
    typeId: string;
    windowId: string;
    appointmentId: string;
  };
  const side = (calendar: Calendar, bookingHorizonDays: number, typeName: string, note: string, hour: string): Side => ({
    calendar, settings: { ...SETTINGS, bookingHorizonDays }, typeName, note, hour, found: {}, typeId: '', windowId: '', appointmentId: '',
  });
  const first = side(FIRST_CALENDAR, 56, 'Ada evening', 'two calendars: in the first', '20:00');
  const second = side(SECOND_CALENDAR, 55, 'Bruno evening', 'two calendars: in the second', '21:00');

  let brunoToken: string;
  let darioToken: string;
  let superToken: string;
  // The Administrator of a side's calendar.
  const administratorOf = (s: Side) => (s === first ? adminToken : brunoToken);

  type ViewWindow = { start: string; end: string; typeId: string; typeName: string; source?: string; sourceId?: string };
  type ViewDay = { windows: ViewWindow[]; slots: { start: string; typeId: string }[] };
  const viewOf = async (s: Side, token: string) => {
    const res = await api('GET', calendarPath(`/view?from=${X()}&to=${X()}`, s.calendar), token);
    expect(res.status).toBe(200);
    return res.body!;
  };
  const typeNamesOf = async (s: Side, token: string) => {
    const res = await api('GET', calendarPath('/types', s.calendar), token);
    expect(res.status).toBe(200);
    return (res.body?.types as { name: string }[]).map((t) => t.name);
  };
  // The appointments of X a calendar lists to a caller, every status: each identifier with its note.
  const listedOnX = async (s: Side, token: string) => {
    const res = await api('GET', calendarPath(`/appointments?from=${X()}&to=${X()}&status=all`, s.calendar), token);
    expect(res.status).toBe(200);
    return (res.body?.appointments as { appointmentId: string; note: string | null }[]).map((a) => [a.appointmentId, a.note]);
  };

  beforeAll(async () => {
    brunoToken = await signIn(BRUNO, BRUNO_PASSWORD);
    darioToken = await signIn(DARIO, DARIO_PASSWORD);
    superToken = await signIn(SUPERUSER, SUPERUSER_PASSWORD);
  });

  it('prepares each calendar: its Administrator saves the settings, creates a type and opens the window 20:00–22:00 on X', async () => {
    for (const s of [first, second]) {
      const token = administratorOf(s);
      s.found = (await api('GET', calendarPath('/settings', s.calendar), token)).body!;
      expect((await api('PUT', calendarPath('/settings', s.calendar), token, s.settings)).status).toBe(200);
      const type = await api('POST', calendarPath('/types', s.calendar), token, { name: s.typeName });
      expect(type.status).toBe(201);
      s.typeId = type.body?.typeId as string;
      const window = await api('POST', calendarPath('/windows', s.calendar), token, { date: X(), start: '20:00', end: '22:00', typeId: s.typeId });
      expect(window.status).toBe(201);
      s.windowId = window.body?.windowId as string;
    }
  });

  it('the settings, the types and the view of a path are that calendar’s own, for its Administrator and for alice, a User of both; a horizon of 7 days saved in the first takes alice’s slots of X there and leaves the second’s', async () => {
    for (const [s, other] of [[first, second], [second, first]] as const) {
      const admin = administratorOf(s);
      const settings = await api('GET', calendarPath('/settings', s.calendar), admin);
      expect(settings.status).toBe(200);
      expect(settings.body).toMatchObject({ ...s.settings, updatedBy: actor(admin, 'admin') });
      expect((await api('GET', calendarPath('/settings', s.calendar), aliceToken)).body).toEqual(settings.body);

      for (const token of [admin, aliceToken]) {
        const names = await typeNamesOf(s, token);
        expect(names).toContain(s.typeName);
        expect(names).not.toContain(other.typeName);
      }

      const adminView = await viewOf(s, admin);
      expect((adminView.days as ViewDay[])[0]!.windows).toContainEqual({
        start: at('20:00'), end: at('22:00'), typeId: s.typeId, typeName: s.typeName, source: 'one_off', sourceId: s.windowId,
      });
      const aliceView = await viewOf(s, aliceToken);
      expect((aliceView.days as ViewDay[])[0]!.slots.filter((slot) => slot.typeId === s.typeId).map((slot) => slot.start)).toEqual([at('20:00'), at('21:00')]);
      // Nothing of the other calendar is in either answer: not its type's identifier, not its name.
      for (const view of [adminView, aliceView]) {
        expect(JSON.stringify(view)).not.toContain(other.typeId);
        expect(JSON.stringify(view)).not.toContain(other.typeName);
      }

      // In the table, each calendar's items lie under its own keys.
      expect(await getCalendarItem(pk(s.calendar, 'SETTINGS'), 'SETTINGS')).toMatchObject({ ...s.settings, updatedBy: actor(admin, 'admin') });
      expect(await getCalendarItem(pk(s.calendar, 'TYPE'), s.typeId)).toMatchObject({ name: s.typeName });
      expect(await getCalendarItem(pk(s.calendar, 'TYPE'), other.typeId)).toBeUndefined();
    }
    // The second calendar holds nothing but what this block made in it.
    expect(await typeNamesOf(second, brunoToken)).toEqual([second.typeName]);
    expect(((await viewOf(second, brunoToken)).days as ViewDay[])[0]!.windows).toHaveLength(1);

    // The horizon cuts a User's slots in the calendar it was saved in alone: with 7 days in the
    // first, X, 50 days ahead, offers alice nothing there and still its two hours in the second.
    const offered = async (s: Side) =>
      ((await viewOf(s, aliceToken)).days as ViewDay[])[0]!.slots.filter((slot) => slot.typeId === s.typeId).map((slot) => slot.start);
    try {
      expect((await api('PUT', calendarPath('/settings', first.calendar), adminToken, { ...first.settings, bookingHorizonDays: 7 })).status).toBe(200);
      expect(await offered(first)).toEqual([]);
      expect(await offered(second)).toEqual([at('20:00'), at('21:00')]);
    } finally {
      expect((await api('PUT', calendarPath('/settings', first.calendar), adminToken, first.settings)).status).toBe(200);
    }
    expect(await offered(first)).toEqual([at('20:00'), at('21:00')]);
  });

  it('alice books 20:00 in the first calendar and 21:00 in the second: each list and each view holds that calendar’s appointment only', async () => {
    for (const s of [first, second]) {
      const res = await api('POST', calendarPath('/appointments', s.calendar), aliceToken, { start: at(s.hour), note: s.note });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ start: at(s.hour), typeId: s.typeId, typeName: s.typeName, note: s.note, status: 'booked' });
      s.appointmentId = res.body?.appointmentId as string;
    }
    for (const [s, other] of [[first, second], [second, first]] as const) {
      const own = [[s.appointmentId, s.note]];
      // The same token, alice's, is answered by each path its own calendar's appointment.
      expect(await listedOnX(s, aliceToken)).toEqual(own);
      expect(await listedOnX(s, administratorOf(s))).toEqual(own);
      const upcoming = await api('GET', calendarPath('/appointments?upcoming=true', s.calendar), aliceToken);
      expect(upcoming.status).toBe(200);
      expect(JSON.stringify(upcoming.body)).toContain(s.appointmentId);
      expect(JSON.stringify(upcoming.body)).not.toContain(other.appointmentId);

      const aliceView = await viewOf(s, aliceToken);
      expect((aliceView.appointments as { appointmentId: string }[]).map((a) => a.appointmentId)).toEqual([s.appointmentId]);
      // The hour alice took in this calendar is no slot for her here, and neither is the hour she
      // took in the other calendar: that one is her time busy elsewhere, a start and an end.
      expect((aliceView.days as ViewDay[])[0]!.slots.filter((slot) => slot.typeId === s.typeId).map((slot) => slot.start)).toEqual([]);
      expect(aliceView.busyElsewhere).toEqual([{ start: at(other.hour), end: at(String(Number(other.hour.slice(0, 2)) + 1) + ':00') }]);
      // The Administrator of this calendar is told nothing of it.
      expect((await viewOf(s, administratorOf(s))).busyElsewhere).toEqual([]);
      for (const view of [aliceView, await viewOf(s, administratorOf(s))]) {
        const text = JSON.stringify(view);
        expect(text).toContain(s.appointmentId);
        for (const word of [other.appointmentId, other.note, other.typeId, other.typeName]) expect(text).not.toContain(word);
      }

      // In the table, the appointment lies under its calendar's key, and under no key of the other.
      const sk = `${at(s.hour)}#${s.appointmentId}`;
      expect(await getCalendarItem(pk(s.calendar, 'APPT'), sk)).toMatchObject({ userId: subOf(aliceToken), status: 'booked', note: s.note });
      expect(await getCalendarItem(pk(other.calendar, 'APPT'), sk)).toBeUndefined();
    }
    expect((await queryCalendarPartition(pk(SECOND_CALENDAR, 'APPT'))).map((a) => a.SK)).toEqual([`${at(second.hour)}#${second.appointmentId}`]);
    // dario, a User of the second calendar alone, sees the hour taken there and nothing of alice.
    const darioView = await viewOf(second, darioToken);
    expect((darioView.days as ViewDay[])[0]!.slots.map((slot) => slot.start)).toEqual([at('20:00')]);
    expect(darioView.appointments).toEqual([]);
    for (const word of [first.appointmentId, second.appointmentId, first.note, second.note]) expect(JSON.stringify(darioView)).not.toContain(word);
  });

  it('an identifier of one calendar in the path of the other is the route’s plain not-found, the very answer of an identifier nobody has', async () => {
    const locks = [await LOCK(FIRST_CALENDAR), await LOCK(SECOND_CALENDAR)];
    const unknown = ulid();
    for (const [s, other] of [[first, second], [second, first]] as const) {
      const admin = administratorOf(s);
      // Each request twice on this calendar's path: with the other calendar's identifier, then
      // with one that exists nowhere. `rest` builds what follows the calendar from the identifier.
      const requests: [string, (id: string) => string, string, string, unknown?][] = [
        ['PATCH', (id) => `/appointments/${id}`, other.appointmentId, 'appointment_not_found', { note: 'seen from the other calendar' }],
        ['POST', (id) => `/appointments/${id}/cancel`, other.appointmentId, 'appointment_not_found'],
        ['POST', (id) => `/appointments/${id}/change`, other.appointmentId, 'appointment_not_found', { start: at(other.hour) }],
        ['PUT', (id) => `/types/${id}`, other.typeId, 'type_not_found', { name: 'Taken over' }],
        ['DELETE', (id) => `/types/${id}`, other.typeId, 'type_not_found'],
        ['DELETE', (id) => `/windows/${id}`, other.windowId, 'window_not_found'],
      ];
      for (const [method, rest, foreign, code, body] of requests) {
        const res = await api(method, calendarPath(rest(foreign), s.calendar), admin, body);
        expect(res.status, `${method} ${rest('…')}`).toBe(404);
        expect(res.body).toMatchObject({ error: code });
        expect(res).toEqual(await api(method, calendarPath(rest(unknown), s.calendar), admin, body));
      }
      // alice holds the appointment, in the other calendar: on this one's path it is not hers either.
      for (const [method, rest, body] of [['PATCH', `/appointments/${other.appointmentId}`, { note: 'mine' }], ['POST', `/appointments/${other.appointmentId}/cancel`, undefined]] as const) {
        const res = await api(method, calendarPath(rest, s.calendar), aliceToken, body);
        expect(res).toEqual({ status: 404, body: { error: 'appointment_not_found', message: 'No appointment with this id' } });
      }
      // A window under the other calendar's type: that type does not exist here.
      const window = { date: X(), start: '22:00', end: '23:00' };
      const foreignType = await api('POST', calendarPath('/windows', s.calendar), admin, { ...window, typeId: other.typeId });
      expect(foreignType.status).toBe(409);
      expect(foreignType.body).toMatchObject({ error: 'type_not_found' });
      expect(foreignType).toEqual(await api('POST', calendarPath('/windows', s.calendar), admin, { ...window, typeId: unknown }));
    }
    // Nothing was written in either calendar, and what the identifiers name is as it was.
    expect([await LOCK(FIRST_CALENDAR), await LOCK(SECOND_CALENDAR)]).toEqual(locks);
    for (const s of [first, second]) {
      expect(await getCalendarItem(pk(s.calendar, 'APPT'), `${at(s.hour)}#${s.appointmentId}`)).toMatchObject({ status: 'booked', note: s.note, version: 1 });
      expect(await getCalendarItem(pk(s.calendar, 'TYPE'), s.typeId)).toMatchObject({ name: s.typeName });
      expect(((await viewOf(s, administratorOf(s))).days as ViewDay[])[0]!.windows.map((w) => w.sourceId)).toContain(s.windowId);
    }
  });

  it('the people of one calendar alone are 404 calendar_not_found on the other’s paths, whatever identifier the rest of the path names', async () => {
    const locks = [await LOCK(FIRST_CALENDAR), await LOCK(SECOND_CALENDAR)];
    // The callers with no link to a calendar, and the calendar's own identifiers in the paths.
    for (const [s, strangers] of [[first, [brunoToken, darioToken]], [second, [adminToken]]] as const) {
      const requests: [string, string, unknown?][] = [
        ['GET', '/settings'],
        ['GET', `/view?from=${X()}&to=${X()}`],
        ['GET', '/types'],
        ['GET', `/appointments?from=${X()}&to=${X()}`],
        ['PATCH', `/appointments/${s.appointmentId}`, { note: 'from outside' }],
        ['POST', `/appointments/${s.appointmentId}/cancel`],
        ['POST', `/appointments/${s.appointmentId}/change`, { start: at('20:00') }],
        ['PUT', `/types/${s.typeId}`, { name: 'Taken over' }],
        ['DELETE', `/types/${s.typeId}`],
        ['DELETE', `/windows/${s.windowId}`],
      ];
      for (const token of strangers) {
        for (const [method, rest, body] of requests) {
          expect(await api(method, calendarPath(rest, s.calendar), token, body), `${method} ${rest}`).toEqual(CALENDAR_NOT_FOUND);
        }
      }
    }
    expect([await LOCK(FIRST_CALENDAR), await LOCK(SECOND_CALENDAR)]).toEqual(locks);
    for (const s of [first, second]) {
      expect(await getCalendarItem(pk(s.calendar, 'APPT'), `${at(s.hour)}#${s.appointmentId}`)).toMatchObject({ status: 'booked', note: s.note, version: 1 });
    }
  });

  it('a calendar identifier that is malformed is 400 invalid_request, and a well-formed one no calendar has is 404 calendar_not_found, for every caller', async () => {
    const invalid = { status: 400, body: { error: 'invalid_request', message: 'Invalid input: calendarId' } };
    const nowhere = ulid();
    const requests: [string, string, unknown?][] = [
      ['GET', '/settings'],
      ['GET', `/view?from=${X()}&to=${X()}`],
      ['POST', '/appointments', { start: at('20:00') }],
      ['DELETE', `/types/${first.typeId}`],
    ];
    for (const token of [adminToken, aliceToken, superToken]) {
      for (const [method, rest, body] of requests) {
        // Not an identifier at all, and the first calendar's with one character too many.
        for (const malformed of ['not-a-calendar', `${FIRST_CALENDAR.id}0`]) {
          expect(await api(method, calendarPath(rest, malformed), token, body), `${method} ${rest}`).toEqual(invalid);
        }
        expect(await api(method, calendarPath(rest, nowhere), token, body), `${method} ${rest}`).toEqual(CALENDAR_NOT_FOUND);
      }
    }
    expect(await getCalendarItem(pk({ id: nowhere }, 'LOCK'), 'LOCK')).toBeUndefined();
  });

  it('a path that names no calendar is no route: the local API answers 403 "Missing Authentication Token" before any function runs', async () => {
    const lock = await LOCK(FIRST_CALENDAR);
    // What `sam local` answers for a path no route has, with a valid token too.
    const noRoute = { status: 403, body: { message: 'Missing Authentication Token' } };
    const requests: [string, string, unknown?][] = [
      ['GET', '/calendar/settings'],
      ['PUT', '/calendar/settings', { ...SETTINGS, bookingHorizonDays: 10 }],
      ['GET', `/calendar?from=${X()}&to=${X()}`],
      ['GET', '/calendar/types'],
      ['GET', '/calendar/appointments?upcoming=true'],
      ['POST', '/calendar/appointments', { userId: subOf(aliceToken), start: at('21:00') }],
    ];
    for (const [method, path, body] of requests) {
      expect(await api(method, path, adminToken, body), `${method} ${path}`).toEqual(noRoute);
    }
    expect(await LOCK(FIRST_CALENDAR)).toEqual(lock);
    expect(await getCalendarItem(pk(FIRST_CALENDAR, 'SETTINGS'), 'SETTINGS')).toMatchObject(first.settings);
  });

  it('leaves nothing of its own on X in either calendar: the appointments cancelled, the windows and the types deleted, the values of the settings put back', async () => {
    for (const s of [first, second]) {
      const token = administratorOf(s);
      expect((await api('POST', calendarPath(`/appointments/${s.appointmentId}/cancel`, s.calendar), aliceToken)).status).toBe(200);
      expect((await api('DELETE', calendarPath(`/windows/${s.windowId}`, s.calendar), token)).status).toBe(204);
      expect((await api('DELETE', calendarPath(`/types/${s.typeId}`, s.calendar), token)).status).toBe(204);
      // The first calendar may hold on X the weekly patterns of the journeys before: only this
      // block's type is looked for.
      const day = ((await viewOf(s, token)).days as ViewDay[])[0]!;
      expect([...day.windows, ...day.slots].filter((w) => w.typeId === s.typeId)).toEqual([]);

      const { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser } = s.found;
      const values = { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser };
      const res = await api('PUT', calendarPath('/settings', s.calendar), token, values);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject(values);
    }
  });
});
