import { assistantOf, calendarAssistant, calendarHasAssistant, payerCalendar } from '../../../src/lib/calendarAssistant';

// What the routes answer of a calendar's assistant, from the calendar's item
// (docs/CALENDAR_KEYS_ARCHITECTURE.md sections 3.2 and 8).
const CALENDAR = '01M6DMBE008N3QKX5R2D7W9VT4';
const SET_AT = '2026-12-01T09:00:00.000Z';
const KEY = { endsWith: 'wxyz', setAt: SET_AT, setBy: { id: 'sub-admin', role: 'admin' as const }, responsibleAt: '2026-12-01T08:59:00.000Z' };

describe('a calendar\'s assistant', () => {
  it.each([
    ['no key, the platform\'s not allowed: no assistant', false, undefined, false],
    ['no key, the platform\'s allowed', true, undefined, true],
    ['a key of its own, the platform\'s not allowed', false, KEY, true],
    ['a key of its own and the platform\'s allowed', true, KEY, true],
  ])('%s', (_case, globalKeyAllowed, assistantKey, available) => {
    const calendar = { calendarId: CALENDAR, globalKeyAllowed, ...(assistantKey && { assistantKey }) };
    expect(calendarHasAssistant(calendar)).toBe(available);
    expect(assistantOf(calendar)).toEqual({ ownKey: assistantKey !== undefined, globalKeyAllowed });
    expect(calendarAssistant(calendar)).toEqual({ calendarId: CALENDAR, globalKeyAllowed, ownKey: assistantKey ? { endsWith: 'wxyz', setAt: SET_AT } : null, available });
  });

  it('as the choice of who pays reads it: when the person joined, the switch, and of a key only when it was saved', () => {
    expect(payerCalendar({ calendarId: CALENDAR, globalKeyAllowed: true, assistantKey: KEY }, '2026-11-01T10:00:00.000Z')).toEqual({ calendarId: CALENDAR, acceptedAt: '2026-11-01T10:00:00.000Z', ownKey: { setAt: SET_AT }, globalKeyAllowed: true });
    expect(payerCalendar({ calendarId: CALENDAR, globalKeyAllowed: false }, '2026-11-01T10:00:00.000Z')).toEqual({ calendarId: CALENDAR, acceptedAt: '2026-11-01T10:00:00.000Z', ownKey: null, globalKeyAllowed: false });
  });
});
