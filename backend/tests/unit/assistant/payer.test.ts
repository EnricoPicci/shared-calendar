import { payerOfConversation, payerOfMessage } from '../../../src/assistant/payer';
import type { PayerCalendar } from '../../../src/lib/calendarAssistant';

// The person's calendars, the one joined first coming first, as the handlers give them.
const calendar = (calendarId: string, ownKey: boolean, globalKeyAllowed: boolean): PayerCalendar => ({
  calendarId,
  acceptedAt: `2026-01-0${calendarId.at(-1)}T00:00:00.000Z`,
  ownKey: ownKey ? { setAt: `set-${calendarId}` } : null,
  globalKeyAllowed,
});
const OFF = calendar('cal-1', false, false);
const GLOBAL = calendar('cal-2', false, true);
const OWN = calendar('cal-3', true, false);
const BOTH = calendar('cal-4', true, true);
const JOINED = [OFF, GLOBAL, OWN, BOTH];

const PERSON = { superuser: false };
const ROOT = { superuser: true };
const PLATFORM = { calendarId: null, keys: { own: null, global: true } };

// Test names: section numbers are those of docs/CALENDAR_KEYS_ARCHITECTURE.md.
describe('who pays a new message (4.1)', () => {
  it.each([[null], ['cal-1'], ['cal-3'], ['cal-nowhere']])("a super-user pays with the platform's key, whatever is on the screen (%s)", (screen) => {
    expect(payerOfMessage(ROOT, screen, [])).toEqual(PLATFORM);
    expect(payerOfMessage(ROOT, screen, JOINED)).toEqual(PLATFORM);
  });

  it.each([
    ["may use the platform's key", 'cal-2', { own: null, global: true }],
    ['has a key of its own', 'cal-3', { own: { calendarId: 'cal-3', setAt: 'set-cal-3' }, global: false }],
    ['has both', 'cal-4', { own: { calendarId: 'cal-4', setAt: 'set-cal-4' }, global: true }],
  ])('the calendar on the screen pays when it is the person’s and %s', (_what, screen, keys) => {
    expect(payerOfMessage(PERSON, screen, JOINED)).toEqual({ calendarId: screen, keys });
  });

  it('the calendar on the screen without the assistant: nobody pays, though another calendar of the person has it', () => {
    expect(payerOfMessage(PERSON, 'cal-1', JOINED)).toBeNull();
  });

  it.each([[null], ['cal-nowhere']])('with no calendar on the screen, or one that is not the person’s (%s), the first joined that has the assistant pays', (screen) => {
    expect(payerOfMessage(PERSON, screen, JOINED)).toEqual({ calendarId: 'cal-2', keys: { own: null, global: true } });
    expect(payerOfMessage(PERSON, screen, [OFF, OWN, GLOBAL])?.calendarId).toBe('cal-3');
  });

  it.each([[null], ['cal-nowhere']])('nobody pays when no calendar of the person has the assistant, or the person has none (%s)', (screen) => {
    expect(payerOfMessage(PERSON, screen, [OFF])).toBeNull();
    expect(payerOfMessage(PERSON, screen, [])).toBeNull();
  });
});

// Test names: section numbers are those of docs/CALENDAR_KEYS_ARCHITECTURE.md.
describe('who pays a step that follows (4.3)', () => {
  it.each([[undefined], [null], ['cal-1'], ['cal-gone']])("a super-user pays with the platform's key, whatever the conversation holds (%s)", (stored) => {
    expect(payerOfConversation(ROOT, stored, [])).toEqual(PLATFORM);
  });

  it('the calendar the message chose pays, with its keys as they are now', () => {
    expect(payerOfConversation(PERSON, 'cal-4', JOINED)).toEqual({ calendarId: 'cal-4', keys: { own: { calendarId: 'cal-4', setAt: 'set-cal-4' }, global: true } });
    // The key was removed meanwhile: the platform's alone.
    expect(payerOfConversation(PERSON, 'cal-4', [calendar('cal-4', false, true)])).toEqual({ calendarId: 'cal-4', keys: { own: null, global: true } });
  });

  it.each([
    ['it no longer has the assistant', [calendar('cal-4', false, false), GLOBAL]],
    ['the person is no longer in it, or it is being deleted', [GLOBAL, OWN]],
  ])('nobody pays when %s, though another calendar could', (_what, joined) => {
    expect(payerOfConversation(PERSON, 'cal-4', joined)).toBeNull();
  });

  it.each([[undefined], [null]])('a conversation that names no payer (%s) is given the first joined calendar that has the assistant', (stored) => {
    expect(payerOfConversation(PERSON, stored, JOINED)).toEqual({ calendarId: 'cal-2', keys: { own: null, global: true } });
    expect(payerOfConversation(PERSON, stored, [OFF])).toBeNull();
  });
});
