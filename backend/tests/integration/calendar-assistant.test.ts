import { addDays, localDateOf } from '@shared-calendar/shared';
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
  createPerson,
  forgetDailyUse,
  forgetStoredKey,
  getCalendarItem,
  keyIsStored,
  queryAssistantPartition,
  quietKeyAlerts,
  removePersonIfPresent,
  removeTypesAndTheirs,
  signIn,
  subOf,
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
// "refused" or in "unreachable", answers a message asked with a key that ends in "spendlimit",
// "nocredit", "ratelimit" or "down" with that failure, and says on request the last four characters of
// the key a message came with (backend/docker/fake-claude.mjs); the fake Parameter Store keeps
// the keys. No key is printed.
//
// The last block sends messages to the assistant as seeded people, whose conversation it ends
// and whose count of the day it forgets, before and after, and as a throw-away person with no
// calendar, whom it makes and removes. For one confirmation it opens three hours in the second
// calendar under a type of its own name, thirteen days ahead, and takes them away with what was
// booked in them.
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

    expect(await calendarsOfMe(brunoToken)).toEqual([{ calendarId: B, name: SECOND_CALENDAR.name, role: 'admin', assistant: false, assistantOwnKey: false }]);
    // alice is a User of both calendars: the first still has the assistant.
    expect(await calendarsOfMe(aliceToken)).toEqual([
      { calendarId: FIRST_CALENDAR.id, name: FIRST_CALENDAR.name, role: 'user', assistant: true, assistantOwnKey: false },
      { calendarId: B, name: SECOND_CALENDAR.name, role: 'user', assistant: false, assistantOwnKey: false },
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
    expect(await calendarsOfMe(brunoToken)).toEqual([{ calendarId: B, name: SECOND_CALENDAR.name, role: 'admin', assistant: true, assistantOwnKey: false }]);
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
    expect(await calendarsOfMe(brunoToken)).toEqual([{ calendarId: B, name: SECOND_CALENDAR.name, role: 'admin', assistant: true, assistantOwnKey: true }]);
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
    expect(await calendarsOfMe(brunoToken)).toEqual([{ calendarId: B, name: SECOND_CALENDAR.name, role: 'admin', assistant: false, assistantOwnKey: false }]);
    expect(await api('DELETE', KEY, superToken)).toEqual(withNothing);
  });

  it('9. the platform’s key turned on again, the calendar is as the seed left it', async () => {
    expect(await allow(true)).toEqual(withPlatformKey);
    expect(await listedAssistant()).toEqual({ ownKey: false, globalKeyAllowed: true });
  });
});

// ── Who pays a conversation ─────────────────────────────────────────────────────────────────────

const A = FIRST_CALENDAR.id;
const WHICH_KEY = 'fake: which key were you asked with?';
// The last four characters of the platform's key of the local stack, as the fake Claude says them.
const PLATFORM = 'none';
const OWN_KEY = 'sk-ant-fake-key-that-pays-for-studio-bruno-Ef56';
const RATE_LIMITED_KEY = 'sk-ant-fake-key-of-studio-bruno-over-its-ratelimit';
const SPENT_KEY = 'sk-ant-fake-key-of-studio-bruno-at-its-spendlimit';
const NO_CREDIT_KEY = 'sk-ant-fake-key-of-studio-bruno-with-nocredit';
const DOWN_KEY = 'sk-ant-fake-key-of-studio-bruno-when-anthropic-is-down';
const LATER_KEY = 'sk-ant-fake-key-that-pays-for-studio-bruno-Gh78';
const OUTAGE_THEN_KEY = 'fake: an outage, then which key were you asked with?';
const BOOK_THEN_KEY = 'fake: book me a slot of the second calendar, then which key were you asked with?';
const NOBODY = 'keys-nobody';
const TYPE = 'Journey of the keys';
const OFF = { status: 403, error: 'assistant_off' };
const UNAVAILABLE = { status: 503, error: 'assistant_unavailable' };
const BUDGET = { status: 503, error: 'assistant_budget_reached' };

// Explained in simple words in docs/journeys/backend/calendar-assistant.md.
describe.skipIf(process.env.RUN_INTEGRATION !== '1')('who pays a conversation: the calendar on the screen, its own key first, the platform’s when that key fails', () => {
  const startAgain = (token: string) => api('DELETE', '/assistant/conversation', token);
  const lastAnswer = (body: Record<string, unknown> | undefined) => (body?.messages as { from: string; text: string }[]).filter((message) => message.from === 'assistant').at(-1)?.text;
  const say = (token: string, text: string, calendarId?: string) => api('POST', '/assistant/messages', token, { text, ...(calendarId !== undefined && { calendarId }) });
  // A first message of a new conversation that asks the fake Claude which key it came with: the
  // last four characters of that key, or the status and the code of the refusal.
  const keyFor = async (token: string, calendarId?: string) => {
    await startAgain(token);
    await forgetDailyUse(subOf(token));
    const res = await say(token, WHICH_KEY, calendarId);
    if (res.status !== 200) return { status: res.status, error: res.body?.error };
    return lastAnswer(res.body);
  };
  // The calendar the person's conversation says pays: undefined when the person has no conversation.
  const storedPayer = async (token: string) => {
    const meta = (await queryAssistantPartition(`CONV#${subOf(token)}`)).find((item) => item.SK === 'META');
    return meta?.conversationId ? meta.payerCalendarId : undefined;
  };
  const people = () => [superToken, brunoToken, aliceToken, darioToken];
  const asSeeded = async () => {
    await allow(true);
    await api('DELETE', KEY, superToken);
    await forgetStoredKey(B);
    for (const token of people()) {
      await startAgain(token);
      await forgetDailyUse(subOf(token));
    }
    await removePersonIfPresent(NOBODY);
    await removeTypesAndTheirs(SECOND_CALENDAR, brunoToken, [TYPE], today, addDays(today, 28));
  };
  let today: string;

  beforeAll(async () => {
    [superToken, brunoToken, aliceToken, darioToken] = await Promise.all([
      signIn(SUPERUSER, SUPERUSER_PASSWORD),
      signIn(BRUNO, BRUNO_PASSWORD),
      signIn(ALICE, ALICE_PASSWORD),
      signIn(DARIO, DARIO_PASSWORD),
    ]);
    const settings = await api('GET', calendarPath('/settings', SECOND_CALENDAR), brunoToken);
    today = localDateOf(new Date().toISOString(), settings.body?.timeZone as string);
    // The keys of this block fail on purpose, which mails the calendar's Administrator and the
    // super-user once a day (docs/CALENDAR_KEYS_ARCHITECTURE.md section 6.4): the day's marks are
    // written first, so that no such mail leaves from here. The mail's own journeys are in mail.test.ts.
    await quietKeyAlerts([B, null]);
    await asSeeded();
  });

  afterAll(asSeeded);

  it('1. a calendar with no key of its own, allowed the platform’s: its people are answered with the platform’s key, and the conversation names the calendar as the one that pays', async () => {
    expect(await keyFor(darioToken, B)).toBe(PLATFORM);
    expect(await storedPayer(darioToken)).toBe(B);
  });

  it('2. the Administrator saves a key: the calendar’s people are answered with it, with the calendar on the screen and, for a person of that calendar alone, without', async () => {
    expect((await save(brunoToken, OWN_KEY)).status).toBe(200);
    expect(await keyFor(darioToken, B)).toBe('Ef56');
    expect(await keyFor(darioToken)).toBe('Ef56');
    expect(await keyFor(brunoToken, B)).toBe('Ef56');
  });

  it('3. a super-user is answered with the platform’s key, whatever calendar is on the screen, and their conversation names no calendar', async () => {
    expect(await keyFor(superToken, B)).toBe(PLATFORM);
    expect(await storedPayer(superToken)).toBeNull();
  });

  it('4. a person of both calendars: the calendar on the screen pays; with none, or with one that is not theirs, the calendar they joined first', async () => {
    expect(await keyFor(aliceToken, B)).toBe('Ef56');
    expect(await storedPayer(aliceToken)).toBe(B);
    expect(await keyFor(aliceToken, A)).toBe(PLATFORM);
    expect(await storedPayer(aliceToken)).toBe(A);
    expect(await keyFor(aliceToken)).toBe(PLATFORM);
    expect(await storedPayer(aliceToken)).toBe(A);
    expect(await keyFor(aliceToken, '0000000000000000000000ZZZZ')).toBe(PLATFORM);
    expect(await storedPayer(aliceToken)).toBe(A);
  });

  it.each([
    ['over its rate limit', RATE_LIMITED_KEY, UNAVAILABLE],
    ['at its spending limit', SPENT_KEY, BUDGET],
    ['out of credit', NO_CREDIT_KEY, BUDGET],
  ])('5. an own key %s: the platform’s key answers in its place while the calendar may use it, and nobody answers when it may not', async (_what, key, refusal) => {
    expect((await save(brunoToken, key)).status).toBe(200);
    expect(await keyFor(darioToken, B)).toBe(PLATFORM);
    // The calendar still pays: the platform's key stepped in for it.
    expect(await storedPayer(darioToken)).toBe(B);

    await allow(false);
    expect(await keyFor(darioToken, B)).toEqual(refusal);
    // The key of one calendar is no matter of another: the person of both is answered in the first.
    expect(await keyFor(aliceToken, A)).toBe(PLATFORM);
    await allow(true);
  });

  it('6. an own key that Parameter Store no longer holds counts as refused: the platform’s key answers while allowed, nobody when not', async () => {
    expect((await save(brunoToken, OWN_KEY)).status).toBe(200);
    await forgetStoredKey(B);
    expect(await keyFor(darioToken, B)).toBe(PLATFORM);
    await allow(false);
    expect(await keyFor(darioToken, B)).toEqual(UNAVAILABLE);
    await allow(true);
  });

  it('7. Anthropic down while the own key is asked is no failure of the key: the platform’s key is not tried, though the calendar may use it, and the message waits', async () => {
    expect((await save(brunoToken, DOWN_KEY)).status).toBe(200);
    expect(await keyFor(darioToken, B)).toEqual(UNAVAILABLE);
  });

  it('8. `continue` is asked with the keys its calendar has by then: after an outage, the key saved meanwhile answers', async () => {
    expect((await save(brunoToken, OWN_KEY)).status).toBe(200);
    await startAgain(darioToken);
    expect(await say(darioToken, OUTAGE_THEN_KEY, B)).toMatchObject({ status: 503, body: { error: 'assistant_unavailable' } });

    expect((await save(brunoToken, LATER_KEY)).status).toBe(200);
    const went = await api('POST', '/assistant/continue', darioToken);
    expect(went.status).toBe(200);
    expect(lastAnswer(went.body)).toBe('Gh78');
  });

  it('9. the closing words of a confirmation are asked with the key of the calendar the message chose', async () => {
    // The hour the fake Claude asks to book: 05:00, thirteen days ahead, in the second calendar.
    const type = await api('POST', calendarPath('/types', SECOND_CALENDAR), brunoToken, { name: TYPE });
    expect(type.status).toBe(201);
    const window = await api('POST', calendarPath('/windows', SECOND_CALENDAR), brunoToken, { date: addDays(today, 13), start: '04:00', end: '07:00', typeId: type.body?.typeId });
    expect(window.status, `the window was refused with ${String(window.body?.error)}`).toBe(201);
    await startAgain(darioToken);
    await forgetDailyUse(subOf(darioToken));
    const proposed = await say(darioToken, BOOK_THEN_KEY, B);
    expect(proposed).toMatchObject({ status: 200, body: { status: 'awaiting_confirmation' } });
    const { proposalId } = proposed.body?.proposal as { proposalId: string };

    const confirmed = await api('POST', `/assistant/proposals/${proposalId}/confirm`, darioToken);

    expect(confirmed).toMatchObject({ status: 200, body: { status: 'idle', proposal: { actions: [{ outcome: 'done' }] } } });
    expect(lastAnswer(confirmed.body)).toBe('Gh78');
  });

  it('10. a person with no calendar has no assistant: 403 assistant_off, with nothing on the screen and with a calendar that is not theirs', async () => {
    const nobody = await createPerson(NOBODY, { calendarId: null });
    const token = await signIn(nobody.email, nobody.password);
    expect(await keyFor(token)).toEqual(OFF);
    expect(await keyFor(token, B)).toEqual(OFF);
  });

  it('11. a calendar with neither key has no assistant: 403 assistant_off for its people and nothing kept, also for a person who has another calendar; that person is answered in the other, and a super-user everywhere', async () => {
    expect((await api('DELETE', KEY, brunoToken)).status).toBe(200);
    await allow(false);

    expect(await keyFor(darioToken, B)).toEqual(OFF);
    expect(await keyFor(darioToken)).toEqual(OFF);
    expect(await storedPayer(darioToken)).toBeUndefined();
    expect(await keyFor(aliceToken, B)).toEqual(OFF);
    expect(await keyFor(aliceToken, A)).toBe(PLATFORM);
    expect(await keyFor(aliceToken)).toBe(PLATFORM);
    expect(await keyFor(superToken, B)).toBe(PLATFORM);
    await allow(true);
  });

  it('12. a step that waits when its calendar loses the assistant: `continue` answers 403 assistant_off and the conversation is ended', async () => {
    await startAgain(darioToken);
    expect(await say(darioToken, 'fake: overloaded', B)).toMatchObject({ status: 503, body: { error: 'assistant_unavailable' } });
    expect((await api('GET', '/assistant/conversation', darioToken)).body).toMatchObject({ status: 'working' });

    await allow(false);
    expect(await api('POST', '/assistant/continue', darioToken)).toEqual({ status: 403, body: { error: 'assistant_off', message: 'The assistant is not available for this calendar' } });
    expect((await api('GET', '/assistant/conversation', darioToken)).body).toMatchObject({ conversationId: null, messages: [] });

    await allow(true);
    expect(await keyFor(darioToken, B)).toBe(PLATFORM);
  });
});

// ── Which calendars the assistant works on ──────────────────────────────────────────────────────

// Explained in simple words in docs/journeys/backend/calendar-assistant.md.
describe.skipIf(process.env.RUN_INTEGRATION !== '1')('which calendars the assistant works on: a calendar without the assistant is neither read nor changed', () => {
  // alice is a User of both seeded calendars. She writes with the first on her screen, which has
  // the assistant and pays; the second, "Studio Bruno", has no key of its own and, for most of
  // the block, may not use the platform's: it does not have the assistant. The fake Claude asks
  // for that calendar all the same, and says back, word for word, the result it was given.
  const LIST = 'fake: which calendars do I have?';
  const SETTINGS = 'fake: what are the settings of the second calendar?';
  const BOOK = 'fake: book me a slot of the second calendar';
  const NOT_AVAILABLE = { error: 'assistant_off', message: expect.stringContaining('The assistant is not available for this calendar') };
  type Reply = { status: number; body: Record<string, unknown> | undefined };
  const startAgain = (token: string) => api('DELETE', '/assistant/conversation', token);
  const lastAnswer = (body: Record<string, unknown> | undefined) => (body?.messages as { from: string; text: string }[]).filter((message) => message.from === 'assistant').at(-1)?.text ?? '';
  // A first message of a new conversation, with the first calendar on the screen, and the steps
  // that follow it, until the exchange ends or waits for the person.
  const ask = async (token: string, text: string): Promise<Reply> => {
    await startAgain(token);
    await forgetDailyUse(subOf(token));
    let res: Reply = await api('POST', '/assistant/messages', token, { text, calendarId: A });
    while (res.status === 200 && res.body?.status === 'working') res = await api('POST', '/assistant/continue', token);
    return res;
  };
  // What alice holds, booked, on the day the fake Claude books, in the second calendar.
  const bookedInSecond = async () => {
    const res = await api('GET', calendarPath(`/appointments?from=${day}&to=${day}&status=booked`, SECOND_CALENDAR), brunoToken);
    return (res.body?.appointments as { typeName: string }[]).filter((appointment) => appointment.typeName === TYPE);
  };
  const asSeeded = async () => {
    await allow(true);
    await api('DELETE', KEY, superToken);
    await forgetStoredKey(B);
    for (const token of [superToken, aliceToken]) {
      await startAgain(token);
      await forgetDailyUse(subOf(token));
    }
    await removeTypesAndTheirs(SECOND_CALENDAR, brunoToken, [TYPE], today, addDays(today, 28));
  };
  let today: string;
  let day: string;

  beforeAll(async () => {
    [superToken, brunoToken, aliceToken] = await Promise.all([signIn(SUPERUSER, SUPERUSER_PASSWORD), signIn(BRUNO, BRUNO_PASSWORD), signIn(ALICE, ALICE_PASSWORD)]);
    const settings = await api('GET', calendarPath('/settings', SECOND_CALENDAR), brunoToken);
    today = localDateOf(new Date().toISOString(), settings.body?.timeZone as string);
    // The hour the fake Claude asks to book: 05:00, thirteen days ahead, in the second calendar.
    day = addDays(today, 13);
    await asSeeded();
    const type = await api('POST', calendarPath('/types', SECOND_CALENDAR), brunoToken, { name: TYPE });
    expect(type.status).toBe(201);
    const window = await api('POST', calendarPath('/windows', SECOND_CALENDAR), brunoToken, { date: day, start: '04:00', end: '07:00', typeId: type.body?.typeId });
    expect(window.status, `the window was refused with ${String(window.body?.error)}`).toBe(201);
    await allow(false);
  });

  afterAll(async () => {
    await asSeeded();
  });

  it('1. the list of the person’s calendars names the calendar without the assistant, with its role and the mark; the other carries none', async () => {
    const res = await ask(aliceToken, LIST);
    expect(res).toMatchObject({ status: 200, body: { status: 'idle' } });
    const { calendars } = JSON.parse(lastAnswer(res.body)) as { calendars: { calendarId: string }[] };
    expect(calendars).toHaveLength(2);
    expect(calendars).toEqual(
      expect.arrayContaining([
        { calendarId: A, name: FIRST_CALENDAR.name, role: 'user' },
        { calendarId: B, name: SECOND_CALENDAR.name, role: 'user', assistant: false },
      ]),
    );
  });

  it('2. a read of that calendar is answered to Claude in words: the assistant is not available for it, and nothing of the calendar', async () => {
    const res = await ask(aliceToken, SETTINGS);
    expect(res).toMatchObject({ status: 200, body: { status: 'idle', proposal: null } });
    expect(JSON.parse(lastAnswer(res.body))).toEqual(NOT_AVAILABLE);
    for (const hidden of ['timeZone', SECOND_CALENDAR.name]) expect(lastAnswer(res.body)).not.toContain(hidden);
  });

  it('3. a change there is not proposed: the same answer, and nothing is booked', async () => {
    const res = await ask(aliceToken, BOOK);
    expect(res).toMatchObject({ status: 200, body: { status: 'idle', proposal: null } });
    expect(JSON.parse(lastAnswer(res.body))).toEqual(NOT_AVAILABLE);
    expect(await bookedInSecond()).toEqual([]);
  });

  it('4. a super-user is not limited: the same read of the same calendar is answered with its settings', async () => {
    const res = await ask(superToken, SETTINGS);
    expect(res).toMatchObject({ status: 200, body: { status: 'idle' } });
    expect(JSON.parse(lastAnswer(res.body))).toMatchObject({ timeZone: expect.any(String), cancellationNoticeHours: expect.any(Number) });
  });

  it('5. a proposal made while the calendar had the assistant, confirmed after it lost it: the change is refused with assistant_off, nothing is booked, and Claude is told in words', async () => {
    await allow(true);
    const proposed = await ask(aliceToken, BOOK);
    expect(proposed).toMatchObject({ status: 200, body: { status: 'awaiting_confirmation', proposal: { actions: [{ outcome: null }] } } });
    const { proposalId } = proposed.body?.proposal as { proposalId: string };

    await allow(false);
    const confirmed = await api('POST', `/assistant/proposals/${proposalId}/confirm`, aliceToken);

    expect(confirmed).toMatchObject({ status: 200, body: { status: 'idle', proposal: { actions: [{ outcome: 'refused', error: 'assistant_off' }] } } });
    expect(JSON.parse(lastAnswer(confirmed.body))).toEqual(NOT_AVAILABLE);
    expect(await bookedInSecond()).toEqual([]);
  });

  it('6. with the platform’s key allowed again the same change is proposed, confirmed and made', async () => {
    await allow(true);
    const proposed = await ask(aliceToken, BOOK);
    const { proposalId } = proposed.body?.proposal as { proposalId: string };
    const confirmed = await api('POST', `/assistant/proposals/${proposalId}/confirm`, aliceToken);
    expect(confirmed).toMatchObject({ status: 200, body: { status: 'idle', proposal: { actions: [{ outcome: 'done', error: null }] } } });
    expect(await bookedInSecond()).toHaveLength(1);
  });
});
