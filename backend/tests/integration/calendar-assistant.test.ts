import {
  ADMIN,
  ADMIN_PASSWORD,
  ALICE,
  ALICE_PASSWORD,
  BRUNO,
  BRUNO_PASSWORD,
  DARIO,
  DARIO_PASSWORD,
  FIRST_CALENDAR,
  SECOND_CALENDAR,
  SUPERUSER,
  SUPERUSER_PASSWORD,
  api,
  calendarPath,
  forgetStoredKey,
  getCalendarItem,
  keyIsStored,
  signIn,
} from './setup';

// The assistant of one calendar (docs/CALENDAR_KEYS_ARCHITECTURE.md section 8), end to end through
// sam local: who may read it, who may say whether the calendar may use the platform's Anthropic
// API key, who may save, replace, remove and check a key of the calendar's own, and where each
// shows.
//
// The file empties no table. It works on the second seeded calendar, "Studio Bruno", whose
// setting it turns off and on again and to which it gives a key and takes it away; before the
// tests and after them, also after a failed run, the setting is on and the calendar has no key,
// as the seed writes it.
//
// The keys are made up: the fake Claude of the local stack accepts any key but one that ends in
// "refused" or in "unreachable" (backend/docker/fake-claude.mjs), and the fake Parameter Store
// keeps them. No key is printed.
//
// Secrets: tokens and passwords stay in variables and are never printed.

const FORBIDDEN = { status: 403, body: { error: 'forbidden', message: 'Not allowed for this account' } };
const NO_CALENDAR = { status: 404, body: { error: 'calendar_not_found', message: 'No calendar with this identifier' } };
const ASSISTANT = calendarPath('/assistant', SECOND_CALENDAR);
const GLOBAL_KEY = calendarPath('/assistant/global-key', SECOND_CALENDAR);
const B = SECOND_CALENDAR.id;
const withPlatformKey = { status: 200, body: { calendarId: B, globalKeyAllowed: true, ownKey: null, available: true } };
const withNothing = { status: 200, body: { calendarId: B, globalKeyAllowed: false, ownKey: null, available: false } };

let superToken: string;
let adminToken: string;
let brunoToken: string;
let aliceToken: string;
let darioToken: string;

const allow = (allowed: boolean) => api('PUT', GLOBAL_KEY, superToken, { allowed });
const storedSetting = async () => (await getCalendarItem('CALENDARS', B))?.globalKeyAllowed;
const calendarsOfMe = async (token: string) => (await api('GET', '/me', token)).body?.calendars;
const listedAssistant = async () => {
  const all = (await api('GET', '/calendars', superToken)).body?.calendars as { calendarId: string; assistant: unknown }[];
  return all.find((calendar) => calendar.calendarId === B)?.assistant;
};

// Explained in simple words in docs/journeys/backend/calendar-assistant.md.
describe.skipIf(process.env.RUN_INTEGRATION !== '1')('the assistant of a calendar: who reads it, who sets the platform’s key', () => {
  beforeAll(async () => {
    [superToken, adminToken, brunoToken, aliceToken, darioToken] = await Promise.all([
      signIn(SUPERUSER, SUPERUSER_PASSWORD),
      signIn(ADMIN, ADMIN_PASSWORD),
      signIn(BRUNO, BRUNO_PASSWORD),
      signIn(ALICE, ALICE_PASSWORD),
      signIn(DARIO, DARIO_PASSWORD),
    ]);
    await allow(true);
  });

  afterAll(async () => {
    await allow(true);
  });

  it('1. the calendar’s Administrator and the super-user read its assistant: the platform’s key allowed, no key of its own; a User is 403, the Administrator of the other calendar 404', async () => {
    expect(await api('GET', ASSISTANT, brunoToken)).toEqual(withPlatformKey);
    expect(await api('GET', ASSISTANT, superToken)).toEqual(withPlatformKey);
    expect(await api('GET', ASSISTANT, darioToken)).toEqual(FORBIDDEN);
    expect(await api('GET', ASSISTANT, adminToken)).toEqual(NO_CALENDAR);
  });

  it('2. only a super-user sets the platform’s key: the calendar’s Administrator and its User are 403, the other calendar’s Administrator 404, a body that is not a yes or a no 400, and nothing changes', async () => {
    expect(await api('PUT', GLOBAL_KEY, brunoToken, { allowed: false })).toEqual(FORBIDDEN);
    expect(await api('PUT', GLOBAL_KEY, darioToken, { allowed: false })).toEqual(FORBIDDEN);
    expect(await api('PUT', GLOBAL_KEY, adminToken, { allowed: false })).toEqual(NO_CALENDAR);
    for (const body of [{}, { allowed: 'no' }, { allowed: false, key: 'sk-ant-something-long-enough' }]) {
      expect(await api('PUT', GLOBAL_KEY, superToken, body)).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    }
    expect(await api('GET', ASSISTANT, brunoToken)).toEqual(withPlatformKey);
    expect(await storedSetting()).toBe(true);
  });

  it('3. the super-user turns it off: the calendar no longer has the assistant, and its Administrator, its people’s GET /me and the super-user’s list all say so; the other calendar is untouched', async () => {
    expect(await allow(false)).toEqual(withNothing);
    expect(await api('GET', ASSISTANT, brunoToken)).toEqual(withNothing);
    expect(await storedSetting()).toBe(false);

    expect(await calendarsOfMe(brunoToken)).toEqual([{ calendarId: B, name: SECOND_CALENDAR.name, role: 'admin', assistant: false }]);
    // alice is a User of both calendars: the first still has the assistant.
    expect(await calendarsOfMe(aliceToken)).toEqual([
      { calendarId: FIRST_CALENDAR.id, name: FIRST_CALENDAR.name, role: 'user', assistant: true },
      { calendarId: B, name: SECOND_CALENDAR.name, role: 'user', assistant: false },
    ]);
    expect(await listedAssistant()).toEqual({ ownKey: false, globalKeyAllowed: false });
    expect(await api('GET', calendarPath('/assistant', FIRST_CALENDAR), adminToken)).toEqual({
      status: 200,
      body: { calendarId: FIRST_CALENDAR.id, globalKeyAllowed: true, ownKey: null, available: true },
    });
  });

  it('4. turned on again, the calendar is as it was', async () => {
    expect(await allow(true)).toEqual(withPlatformKey);
    expect(await api('GET', ASSISTANT, brunoToken)).toEqual(withPlatformKey);
    expect(await storedSetting()).toBe(true);
    expect(await calendarsOfMe(brunoToken)).toEqual([{ calendarId: B, name: SECOND_CALENDAR.name, role: 'admin', assistant: true }]);
    expect(await listedAssistant()).toEqual({ ownKey: false, globalKeyAllowed: true });
  });
});

// ── A key of the calendar's own ─────────────────────────────────────────────────────────────────

const KEY = calendarPath('/assistant/key', SECOND_CALENDAR);
const CHECK = calendarPath('/assistant/key/check', SECOND_CALENDAR);
const FIRST_KEY = 'sk-ant-fake-key-of-studio-bruno-Ab12';
const SECOND_KEY = 'sk-ant-fake-key-of-studio-bruno-Cd34';
const REFUSED_KEY = 'sk-ant-fake-key-anthropic-finds-refused';
const UNREACHABLE_KEY = 'sk-ant-fake-key-anthropic-is-unreachable';
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const KEY_REFUSED = { status: 400, body: { error: 'assistant_key_refused', message: 'Anthropic does not accept this key' } };
const withKey = (endsWith: string, globalKeyAllowed = true) => ({
  status: 200,
  body: { calendarId: B, globalKeyAllowed, ownKey: { endsWith, setAt: expect.stringMatching(INSTANT) as unknown }, available: true },
});
const save = (token: string, key: string, box: { responsible?: unknown } = { responsible: true }) => api('PUT', KEY, token, { key, ...box });
const storedKey = async () => (await getCalendarItem('CALENDARS', B))?.assistantKey as Record<string, unknown> | undefined;
const stateOf = async (token: string) => (await api('POST', CHECK, token)).body;

// Explained in simple words in docs/journeys/backend/calendar-assistant.md.
describe.skipIf(process.env.RUN_INTEGRATION !== '1')('a key of the calendar’s own: saved, refused by Anthropic, replaced, checked, removed', () => {
  let brunoId: string;

  // The calendar as the seed writes it: the platform's key allowed, no key of its own.
  const asSeeded = async () => {
    await allow(true);
    await api('DELETE', KEY, superToken);
    await forgetStoredKey(B);
  };

  beforeAll(async () => {
    [superToken, adminToken, brunoToken, darioToken] = await Promise.all([
      signIn(SUPERUSER, SUPERUSER_PASSWORD),
      signIn(ADMIN, ADMIN_PASSWORD),
      signIn(BRUNO, BRUNO_PASSWORD),
      signIn(DARIO, DARIO_PASSWORD),
    ]);
    brunoId = (await api('GET', '/me', brunoToken)).body?.id as string;
    await asSeeded();
  });

  afterAll(asSeeded);

  it('1. a calendar with no key: the check answers "none" to its Administrator and to the super-user, and nothing is kept for it', async () => {
    expect(await stateOf(brunoToken)).toEqual({ state: 'none' });
    expect(await stateOf(superToken)).toEqual({ state: 'none' });
    expect(await keyIsStored(B)).toBe(false);
    expect(await storedKey()).toBeUndefined();
  });

  it('2. a User of the calendar is 403 on the three routes and the Administrator of the other calendar 404; nothing is kept', async () => {
    for (const [token, refusal] of [[darioToken, FORBIDDEN], [adminToken, NO_CALENDAR]] as const) {
      expect(await save(token, FIRST_KEY)).toEqual(refusal);
      expect(await api('POST', CHECK, token)).toEqual(refusal);
      expect(await api('DELETE', KEY, token)).toEqual(refusal);
    }
    expect(await keyIsStored(B)).toBe(false);
    expect(await storedKey()).toBeUndefined();
  });

  it('3. what is not a key, and a key without the box ticked, is 400 invalid_request, and the answer does not repeat what was typed; a key Anthropic refuses is 400 assistant_key_refused; when Anthropic cannot be asked, 503; nothing is kept', async () => {
    for (const [key, box] of [['sk-proj-0123456789abcdefghij', { responsible: true }], ['sk-ant-short', { responsible: true }], [FIRST_KEY, { responsible: false }], [FIRST_KEY, {}]] as const) {
      const res = await save(brunoToken, key, box);
      expect(res).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
      expect(JSON.stringify(res.body)).not.toContain(key);
    }
    expect(await save(brunoToken, REFUSED_KEY)).toEqual(KEY_REFUSED);
    expect(await save(brunoToken, UNREACHABLE_KEY)).toMatchObject({ status: 503, body: { error: 'assistant_unavailable' } });
    expect(await keyIsStored(B)).toBe(false);
    expect(await storedKey()).toBeUndefined();
    expect(await api('GET', ASSISTANT, brunoToken)).toEqual(withPlatformKey);
  });

  it('4. the Administrator saves a key: the answer and GET …/assistant show its last four characters and the moment, never the key; the table keeps who saved it and no key; the check answers "accepted"; the super-user’s list says the calendar has a key', async () => {
    const saved = await save(brunoToken, FIRST_KEY);
    expect(saved).toEqual(withKey('Ab12'));
    expect(JSON.stringify(saved.body)).not.toContain(FIRST_KEY);
    expect(await api('GET', ASSISTANT, brunoToken)).toEqual(saved);
    expect(await api('GET', ASSISTANT, superToken)).toEqual(saved);

    expect(await keyIsStored(B)).toBe(true);
    const setAt = (saved.body?.ownKey as { setAt: string }).setAt;
    expect(await storedKey()).toEqual({ endsWith: 'Ab12', setAt, setBy: { id: brunoId, role: 'admin' }, responsibleAt: setAt });
    expect(JSON.stringify(await getCalendarItem('CALENDARS', B))).not.toContain(FIRST_KEY);

    expect(await stateOf(brunoToken)).toEqual({ state: 'accepted' });
    expect(await listedAssistant()).toEqual({ ownKey: true, globalKeyAllowed: true });
  });

  it('5. with a key of its own the calendar keeps the assistant when the super-user turns the platform’s key off', async () => {
    expect(await allow(false)).toEqual(withKey('Ab12', false));
    expect(await calendarsOfMe(brunoToken)).toEqual([{ calendarId: B, name: SECOND_CALENDAR.name, role: 'admin', assistant: true }]);
    expect(await listedAssistant()).toEqual({ ownKey: true, globalKeyAllowed: false });
  });

  it('6. the super-user puts another key in its place: the last characters and who saved it change; a key Anthropic refuses, tried after, leaves the saved one', async () => {
    const replaced = await save(superToken, SECOND_KEY);
    expect(replaced).toEqual(withKey('Cd34', false));
    expect(await storedKey()).toMatchObject({ endsWith: 'Cd34', setBy: { role: 'superuser' } });
    expect(await save(brunoToken, REFUSED_KEY)).toEqual(KEY_REFUSED);
    expect(await api('GET', ASSISTANT, brunoToken)).toEqual(replaced);
    expect(await stateOf(superToken)).toEqual({ state: 'accepted' });
  });

  it('7. a key the table names and Parameter Store no longer holds is checked as "refused"', async () => {
    await forgetStoredKey(B);
    expect(await stateOf(brunoToken)).toEqual({ state: 'refused' });
    expect(await save(brunoToken, SECOND_KEY)).toEqual(withKey('Cd34', false));
    expect(await stateOf(brunoToken)).toEqual({ state: 'accepted' });
  });

  it('8. the Administrator removes the key: with the platform’s key off the calendar has the assistant no more; nothing is kept; removing again answers the same', async () => {
    const removed = await api('DELETE', KEY, brunoToken);
    expect(removed).toEqual(withNothing);
    expect(await keyIsStored(B)).toBe(false);
    expect(await storedKey()).toBeUndefined();
    expect(await stateOf(brunoToken)).toEqual({ state: 'none' });
    expect(await calendarsOfMe(brunoToken)).toEqual([{ calendarId: B, name: SECOND_CALENDAR.name, role: 'admin', assistant: false }]);
    expect(await api('DELETE', KEY, superToken)).toEqual(withNothing);
  });

  it('9. the platform’s key turned on again, the calendar is as the seed left it', async () => {
    expect(await allow(true)).toEqual(withPlatformKey);
    expect(await listedAssistant()).toEqual({ ownKey: false, globalKeyAllowed: true });
  });
});
