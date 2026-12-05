import { ASSISTANT_KEY_LIMITS, AssistantKey, localDateOf, type AssistantKeyState, type CalendarAssistant } from '@shared-calendar/shared';
import type { AssistantKeys, PageTexts } from '../texts/texts';

// The settings' part "Assistant" (docs/CALENDAR_KEYS_ARCHITECTURE.md section 11): from what the
// server says of a calendar's assistant to the words the part shows, and from what the key's field
// holds to the key to send or to why not. Pure: the words are the page texts', handed in first.

// Which of the four states a calendar is in (docs/CALENDAR_KEYS_ARCHITECTURE.md section 3.2), from
// whether it has a key of its own and whether it may use the platform's.
export function assistantKeys(assistant: { ownKey: boolean; globalKeyAllowed: boolean }): AssistantKeys {
  if (assistant.ownKey) return assistant.globalKeyAllowed ? 'both' : 'own';
  return assistant.globalKeyAllowed ? 'platform' : 'off';
}

// What the part says of a calendar's assistant.
// - `meaning` is the one sentence for the calendar's state, and `off` whether that state is the
//   one without the assistant, which the part says as a warning.
// - `keySet` says that a key is set, by its last characters and the day it was saved, in the
//   calendar's time zone; null without a key.
// - `allowed` is whether the platform's key may be used, and `allowedWords` that in a word.
export type ShownAssistant = { meaning: string; off: boolean; keySet: string | null; allowed: boolean; allowedWords: string };

export function assistantShown(texts: PageTexts, assistant: CalendarAssistant, timeZone: string): ShownAssistant {
  const words = texts.settings.assistant;
  const state = assistantKeys({ ownKey: assistant.ownKey !== null, globalKeyAllowed: assistant.globalKeyAllowed });
  return {
    meaning: words.states[state],
    off: state === 'off',
    keySet: assistant.ownKey === null ? null : words.keySet(assistant.ownKey.endsWith, texts.dates.longDate(localDateOf(assistant.ownKey.setAt, timeZone))),
    allowed: assistant.globalKeyAllowed,
    allowedWords: assistant.globalKeyAllowed ? words.allowed.yes : words.allowed.no,
  };
}

// What Anthropic said of the key that is set, in words, and how it is to be read: good news, bad
// news or neither. Null for a calendar without a key, which has nothing to check.
export type ShownCheck = { words: string; tone: 'good' | 'bad' | 'unknown' };

export function checkShown(texts: PageTexts, state: AssistantKeyState): ShownCheck | null {
  const words = texts.settings.assistant.checks;
  switch (state) {
    case 'accepted':
      return { words: words.accepted, tone: 'good' };
    case 'refused':
      return { words: words.refused, tone: 'bad' };
    case 'unknown':
      return { words: words.unknown, tone: 'unknown' };
    case 'none':
      return null;
  }
}

// From what the key's field holds to the key, as the shared rule makes it, without the space a
// copy leaves around it; or to the refusal of the field, the words of that rule. Whether Anthropic
// accepts the key is the server's to ask.
export function assistantKeyFor(texts: PageTexts, text: string): { key: string } | { refusal: string } {
  const checked = AssistantKey.safeParse(text);
  return checked.success ? { key: checked.data } : { refusal: texts.settings.assistant.keyRefusal(ASSISTANT_KEY_LIMITS.minLength, ASSISTANT_KEY_LIMITS.maxLength) };
}
