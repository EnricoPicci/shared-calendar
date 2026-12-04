import { AssistantSettingsService } from '../../src/services/assistant-settings.service';
import { AssistantService } from '../../src/services/assistant.service';
import type { AssistantOutcome } from '../../src/services/assistant.types';
import { CalendarsService } from '../../src/services/calendars.service';
import { MeService } from '../../src/services/me.service';
import type { SessionStore } from '../../src/services/session.store';
import { API, CALENDAR, SECOND_CALENDAR, outcome, signedIn } from './local';

// The assistant of one calendar (docs/ARCHITECTURE.md section 4, "A calendar's assistant" and "A
// calendar's own key"): AssistantSettingsService against the back end's local stack
// (docs/FRONTEND_SERVICES.md section 30), with what MeService, CalendarsService and
// AssistantService say of a calendar that has, or has not, the assistant. Runs only with
// RUN_INTEGRATION=1.
//
// The file works on the second seeded calendar, "Studio Bruno", whose setting it turns off and
// on again and to which it gives a key and takes it away. Before the tests and after them, also
// after a failed run, the setting is on and the calendar has no key, as the seed writes it.
//
// The keys are made up: the fake Claude of the local stack accepts any key but one that ends in
// "refused" or in "unreachable" (backend/docker/fake-claude.mjs). No key is printed, and no
// message here is ever answered by Claude: the one message sent is refused before it is saved.

const B = SECOND_CALENDAR.id;
const KEY = 'sk-ant-api03-fe-journey-own-key-7Qx2';
const PLATFORM = { calendarId: B, globalKeyAllowed: true, ownKey: null, available: true };
const NOTHING = { calendarId: B, globalKeyAllowed: false, ownKey: null, available: false };
const answered = (assistant: unknown) => ({ status: 'success', assistant });

let superuser: SessionStore;
let bruno: SessionStore;
let admin: SessionStore;
let alice: SessionStore;

const settings = (store: SessionStore) => new AssistantSettingsService(API, store);
const read = (store: SessionStore) => {
  const service = settings(store);
  return outcome(service.assistantResult$, () => service.getAssistant(B));
};
const allow = (store: SessionStore, allowed: boolean) => {
  const service = settings(store);
  return outcome(service.globalKeyResult$, () => service.setGlobalKey(B, allowed));
};
const save = (store: SessionStore, key: string, responsible = true) => {
  const service = settings(store);
  return outcome(service.saveKeyResult$, () => service.saveKey(B, key, responsible));
};
const remove = (store: SessionStore) => {
  const service = settings(store);
  return outcome(service.removeKeyResult$, () => service.removeKey(B));
};
const check = (store: SessionStore) => {
  const service = settings(store);
  return outcome(service.checkKeyResult$, () => service.checkKey(B));
};
// Whether each of a person's calendars has the assistant, by the calendar's identifier.
const myAssistants = async (store: SessionStore) => {
  const service = new MeService(API, store);
  const result = await outcome(service.meResult$, () => service.getMe());
  if (result.status !== 'success') throw new Error(`could not read the person: ${JSON.stringify(result)}`);
  return Object.fromEntries(result.me.calendars.map((calendar) => [calendar.calendarId, calendar.assistant]));
};
// What the super-user's list says of the second calendar's assistant.
const listed = async () => {
  const service = new CalendarsService(API, superuser);
  const result = await outcome(service.listCalendarsResult$, () => service.listCalendars());
  if (result.status !== 'success') throw new Error(`could not list the calendars: ${JSON.stringify(result)}`);
  return result.calendars.find((calendar) => calendar.calendarId === B)?.assistant;
};
// A message of Alice's with the second calendar on her screen.
const aliceWrites = () => {
  const service = new AssistantService(API, alice, B);
  return outcome<AssistantOutcome>(service.outcome$, () => service.send('Hello, can you hear me?'));
};
const asSeeded = async () => {
  expect(await remove(superuser)).toMatchObject({ status: 'success' });
  expect(await allow(superuser, true)).toEqual(answered(PLATFORM));
};

// Explained in simple words in docs/journeys/frontend/calendar-assistant.md.
describe('the assistant of a calendar', () => {
  beforeAll(async () => {
    superuser = await signedIn('superuser');
    bruno = await signedIn('bruno');
    admin = await signedIn('admin');
    alice = await signedIn('alice');
    await asSeeded();
  });
  afterAll(async () => {
    await asSeeded();
    for (const store of [superuser, bruno, admin, alice]) store.clear(); // stops the expiry timers
  });

  it('the calendar\'s Administrator and a super-user read it; a User is refused, and the Administrator of another calendar is told there is no such calendar', async () => {
    expect(await read(bruno)).toEqual(answered(PLATFORM));
    expect(await read(superuser)).toEqual(answered(PLATFORM));
    expect(await read(alice)).toMatchObject({ status: 'failure', reason: 'forbidden' });
    expect(await read(admin)).toMatchObject({ status: 'failure', reason: 'calendar_not_found' });
  });

  it('the platform\'s key is a super-user\'s to allow: the Administrator is refused, and nothing changes', async () => {
    expect(await allow(bruno, false)).toMatchObject({ status: 'failure', reason: 'forbidden' });
    expect(await read(bruno)).toEqual(answered(PLATFORM));
  });

  it('a calendar without the platform\'s key and without its own has no assistant: the person\'s calendars and the super-user\'s list say so, and a message with it on the screen is refused as nobody\'s to pay', async () => {
    expect(await allow(superuser, false)).toEqual(answered(NOTHING));
    expect(await read(bruno)).toEqual(answered(NOTHING));
    expect(await myAssistants(alice)).toEqual({ [CALENDAR.id]: true, [B]: false });
    expect(await listed()).toEqual({ ownKey: false, globalKeyAllowed: false });
    expect(await aliceWrites()).toMatchObject({ call: 'send', status: 'failure', reason: 'assistant_off' });
  });

  it('a text that is no key, and a box not ticked, are refused before any request; a key Anthropic refuses, and Anthropic not reachable, by the API; nothing is saved', async () => {
    expect(await save(bruno, 'a-password-of-twenty-characters')).toMatchObject({ status: 'failure', reason: 'invalid_request' });
    expect(await save(bruno, KEY, false)).toMatchObject({ status: 'failure', reason: 'invalid_request' });
    expect(await save(bruno, 'sk-ant-api03-fe-journey-refused')).toMatchObject({ status: 'failure', reason: 'assistant_key_refused' });
    expect(await save(bruno, 'sk-ant-api03-fe-journey-unreachable')).toMatchObject({ status: 'failure', reason: 'assistant_unavailable' });
    expect(await check(bruno)).toEqual({ status: 'success', state: 'none' });
    expect(await read(bruno)).toEqual(answered(NOTHING));
  });

  it('the Administrator saves a key of the calendar\'s own: only its last four characters come back, the calendar has the assistant again, and the check says Anthropic accepts it', async () => {
    const saved = await save(bruno, `  ${KEY}\n`);
    expect(saved).toEqual(answered({ calendarId: B, globalKeyAllowed: false, ownKey: { endsWith: '7Qx2', setAt: expect.any(String) }, available: true }));
    expect(JSON.stringify(saved)).not.toContain('sk-ant');
    expect(await read(superuser)).toEqual(saved);
    expect(await check(bruno)).toEqual({ status: 'success', state: 'accepted' });
    expect(await myAssistants(alice)).toEqual({ [CALENDAR.id]: true, [B]: true });
    expect(await listed()).toEqual({ ownKey: true, globalKeyAllowed: false });
  });

  it('the key removed, twice: the calendar is without the assistant again, and the second removal is a success too; the super-user allows the platform\'s key and it is back', async () => {
    expect(await remove(bruno)).toEqual(answered(NOTHING));
    expect(await remove(bruno)).toEqual(answered(NOTHING));
    expect(await myAssistants(alice)).toEqual({ [CALENDAR.id]: true, [B]: false });
    expect(await allow(superuser, true)).toEqual(answered(PLATFORM));
    expect(await myAssistants(alice)).toEqual({ [CALENDAR.id]: true, [B]: true });
    expect(await listed()).toEqual({ ownKey: false, globalKeyAllowed: true });
  });
});
