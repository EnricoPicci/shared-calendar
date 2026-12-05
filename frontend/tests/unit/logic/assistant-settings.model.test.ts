import type { CalendarAssistant } from '@shared-calendar/shared';
import { assistantKeyFor, assistantKeys, assistantShown, checkShown } from '../../../src/logic/assistant-settings.model';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';
import { PAGE_TEXTS_IT } from '../../../src/texts/texts.it';
import { useFarBrowserZone } from './zone';

const KEY = `sk-ant-${'a1B2_c3-'.repeat(4)}abcd`;
const assistant = (ownKey: boolean, globalKeyAllowed: boolean, setAt = '2026-12-03T09:00:00.000Z'): CalendarAssistant => ({
  calendarId: 'calendar-1',
  globalKeyAllowed,
  ownKey: ownKey ? { endsWith: 'abcd', setAt } : null,
  available: ownKey || globalKeyAllowed,
});

// Test names: section numbers are those of docs/CALENDAR_KEYS_ARCHITECTURE.md.
describe('the settings\' part "Assistant", in words', () => {
  useFarBrowserZone();

  it('assistantKeys: the four states of a calendar (3.2)', () => {
    expect([[true, false], [true, true], [false, true], [false, false]].map(([ownKey, globalKeyAllowed]) => assistantKeys({ ownKey: ownKey!, globalKeyAllowed: globalKeyAllowed! }))).toEqual(['own', 'both', 'platform', 'off']);
  });

  it('assistantShown: one sentence per state, a warning only without the assistant; the key by its ending and its day; the switch in a word', () => {
    expect(assistantShown(PAGE_TEXTS_EN, assistant(false, true), 'Europe/Rome')).toEqual({
      meaning: "The assistant answers in this calendar with the platform's key.",
      off: false,
      keySet: null,
      allowed: true,
      allowedWords: 'yes',
    });
    expect(assistantShown(PAGE_TEXTS_EN, assistant(true, true), 'Europe/Rome')).toEqual({
      meaning: "The assistant answers with this calendar's own key and, if that key fails, with the platform's.",
      off: false,
      keySet: 'A key is set, ending in …abcd, since 3 December 2026.',
      allowed: true,
      allowedWords: 'yes',
    });
    expect(assistantShown(PAGE_TEXTS_EN, assistant(true, false), 'Europe/Rome')).toMatchObject({ meaning: "The assistant answers with this calendar's own key.", off: false, allowed: false, allowedWords: 'no' });
    expect(assistantShown(PAGE_TEXTS_EN, assistant(false, false), 'Europe/Rome')).toEqual({
      meaning: "The assistant is not available in this calendar: save a key, or ask the platform's operator.",
      off: true,
      keySet: null,
      allowed: false,
      allowedWords: 'no',
    });
  });

  it('assistantShown: the day a key was saved is the calendar\'s, not the browser\'s nor UTC\'s; in Italian, its words', () => {
    const late = assistant(true, false, '2026-12-03T23:30:00.000Z');
    expect(assistantShown(PAGE_TEXTS_EN, late, 'Europe/Rome').keySet).toBe('A key is set, ending in …abcd, since 4 December 2026.');
    expect(assistantShown(PAGE_TEXTS_EN, late, 'UTC').keySet).toBe('A key is set, ending in …abcd, since 3 December 2026.');
    expect(assistantShown(PAGE_TEXTS_IT, late, 'Europe/Rome')).toEqual({
      meaning: 'L’assistente risponde con la chiave di questo calendario.',
      off: false,
      keySet: 'È impostata una chiave che termina con …abcd, dal 4 dicembre 2026.',
      allowed: false,
      allowedWords: 'no',
    });
    expect(assistantShown(PAGE_TEXTS_IT, assistant(false, true), 'Europe/Rome').allowedWords).toBe('sì');
  });

  it('checkShown: what Anthropic said (6.3), and how it reads; nothing for a calendar without a key', () => {
    expect(checkShown(PAGE_TEXTS_EN, 'accepted')).toEqual({ words: 'Anthropic accepts this key.', tone: 'good' });
    expect(checkShown(PAGE_TEXTS_EN, 'refused')).toEqual({ words: 'Anthropic refuses this key: replace it.', tone: 'bad' });
    expect(checkShown(PAGE_TEXTS_EN, 'unknown')).toEqual({ words: 'The key could not be checked now.', tone: 'unknown' });
    expect(checkShown(PAGE_TEXTS_EN, 'none')).toBeNull();
  });

  it('assistantKeyFor: a key as the shared rule makes it (7), without the space of a copy; anything else is refused in the words of the rule', () => {
    expect(assistantKeyFor(PAGE_TEXTS_EN, `  ${KEY}\n`)).toEqual({ key: KEY });
    const refusal = { refusal: 'An Anthropic API key starts with sk-ant- and has 20 to 300 letters, digits, hyphens and underscores.' };
    for (const wrong of ['', 'sk-ant-short', `sk-${'a'.repeat(30)}`, `${KEY} ${KEY}`, `sk-ant-${'a'.repeat(300)}`]) expect(assistantKeyFor(PAGE_TEXTS_EN, wrong), wrong).toEqual(refusal);
  });
});
