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
  getCalendarItem,
  signIn,
} from './setup';

// The assistant of one calendar (docs/CALENDAR_KEYS_ARCHITECTURE.md section 8), end to end through
// sam local: who may read it, who may say whether the calendar may use the platform's Anthropic
// API key, and where that shows.
//
// The file empties no table. It works on the second seeded calendar, "Studio Bruno", whose
// setting it turns off and on again; before the tests and after them, also after a failed run,
// the setting is on, as the seed writes it.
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
