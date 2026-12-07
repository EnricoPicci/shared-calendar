import { z } from 'zod';
import type { CalendarId } from '../calendar/calendars';

// The assistant of one calendar (docs/CALENDAR_KEYS_ARCHITECTURE.md sections 3, 7 and 8): whether
// it may use the platform's Anthropic API key ("the switch"), its own key, the bodies of the
// routes that set them and what those routes answer. A key is never answered: all a route says of
// one is its last characters.

/** The length of an Anthropic API key as typed, in characters, and how many of its last ones are ever shown. */
export const ASSISTANT_KEY_LIMITS = { minLength: 20, maxLength: 300, shownLength: 4 } as const;

/**
 * An Anthropic API key as a person types it: it starts with `sk-ant-` and holds letters, digits,
 * `-` and `_`, 20 to 300 characters in all. The space a copy leaves around it is dropped. Whether
 * Anthropic accepts it is asked by the route, not here.
 */
export const AssistantKey = z
  .string()
  .trim()
  .refine((s) => s.length >= ASSISTANT_KEY_LIMITS.minLength && s.length <= ASSISTANT_KEY_LIMITS.maxLength, `${ASSISTANT_KEY_LIMITS.minLength} to ${ASSISTANT_KEY_LIMITS.maxLength} characters`)
  .refine((s) => /^sk-ant-[A-Za-z0-9_-]+$/.test(s), 'expected an Anthropic API key');
export type AssistantKey = z.infer<typeof AssistantKey>;

/** The last characters of a key: all that is stored of it beside the key itself, and all a page shows. */
export function assistantKeyEnding(key: string): string {
  return key.slice(-ASSISTANT_KEY_LIMITS.shownLength);
}

// Every body is .strict(): an unknown field is a 400.

/**
 * PUT /calendars/{calendarId}/assistant/key: the key, and `responsible`, which is `true` and
 * nothing else: the person ticked the box that says the key's Anthropic account is theirs to
 * answer for.
 */
export const SetAssistantKeyBody = z.object({ key: AssistantKey, responsible: z.literal(true) }).strict();
export type SetAssistantKeyBody = z.infer<typeof SetAssistantKeyBody>;

/** PUT /calendars/{calendarId}/assistant/global-key: the switch, on or off. */
export const SetGlobalKeyAllowedBody = z.object({ allowed: z.boolean() }).strict();
export type SetGlobalKeyAllowedBody = z.infer<typeof SetGlobalKeyAllowedBody>;

/** Whether a calendar has the assistant: it has an own key, or it may use the platform's, or both. */
export function hasAssistant(assistant: { ownKey: boolean; globalKeyAllowed: boolean }): boolean {
  return assistant.ownKey || assistant.globalKeyAllowed;
}

/**
 * The assistant of a calendar as its Administrator and a super-user are answered it: 200 of GET
 * /calendars/{calendarId}/assistant and of the routes that set the key, remove it and set the
 * switch. `ownKey` is null when the calendar has no key of its own; `available` says whether the
 * calendar has the assistant.
 */
export type CalendarAssistant = {
  calendarId: CalendarId;
  globalKeyAllowed: boolean;
  ownKey: null | { endsWith: string; setAt: string };
  available: boolean;
};

/**
 * What asking Anthropic about a calendar's own key answers: `accepted`, `refused`, `unknown` when
 * Anthropic could not be asked, `none` when the calendar has no key of its own.
 */
export const ASSISTANT_KEY_STATES = ['accepted', 'refused', 'unknown', 'none'] as const;
export type AssistantKeyState = (typeof ASSISTANT_KEY_STATES)[number];
/** 200 of POST /calendars/{calendarId}/assistant/key/check. */
export type AssistantKeyCheckResponse = { state: AssistantKeyState };
