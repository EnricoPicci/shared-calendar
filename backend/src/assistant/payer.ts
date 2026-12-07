import { hasAssistant } from '@shared-calendar/shared';
import type { KeyChoice } from '../lib/anthropic';
import type { PayerCalendar } from '../lib/calendarAssistant';
import type { Identity } from './conversation';

// Who pays a request to Claude (docs/CALENDAR_KEYS_ARCHITECTURE.md section 4): the calendar whose
// keys the request is asked with. The choice is made here from what the route's handler read of
// the person's calendars; this file reads nothing itself and knows no key, only whether a
// calendar has one and whether it may use the platform's.

// `calendarId` is the calendar that pays, or null when nobody does: a super-user's requests go
// with the platform's key, always. `keys` is what the door to Claude is given.
export type Payer = { calendarId: string | null; keys: Pick<KeyChoice, 'own' | 'global'> };

const SUPERUSER: Payer = { calendarId: null, keys: { own: null, global: true } };

/** Whether a calendar has the assistant: a key of its own, or the platform's allowed. */
export const calendarHasTheAssistant = (calendar: PayerCalendar): boolean => hasAssistant({ ownKey: calendar.ownKey !== null, globalKeyAllowed: calendar.globalKeyAllowed });

// A calendar as a payer, or null when it does not have the assistant.
function payerOf(calendar: PayerCalendar): Payer | null {
  if (!calendarHasTheAssistant(calendar)) return null;
  return {
    calendarId: calendar.calendarId,
    keys: { own: calendar.ownKey ? { calendarId: calendar.calendarId, setAt: calendar.ownKey.setAt } : null, global: calendar.globalKeyAllowed },
  };
}

/**
 * The payer of a new message, or null when the assistant is off for it
 * (docs/CALENDAR_KEYS_ARCHITECTURE.md section 4.1). In this order:
 *
 * 1. a super-user: the platform's key, whatever the screen;
 * 2. the calendar on the screen is one the person joined: that calendar, and nobody when it does
 *    not have the assistant, though another calendar of the person may;
 * 3. no calendar on the screen, or one that is not the person's: the first calendar they joined
 *    among those that have the assistant, and nobody when there is none.
 *
 * `joined` is the person's calendars, the one joined first coming first. A calendar that is not
 * the person's is treated exactly as no calendar, so the answer says nothing of whether it exists.
 */
export function payerOfMessage(identity: Pick<Identity, 'superuser'>, screenCalendarId: string | null, joined: readonly PayerCalendar[]): Payer | null {
  if (identity.superuser) return SUPERUSER;
  const onScreen = joined.find((calendar) => calendar.calendarId === screenCalendarId);
  if (onScreen) return payerOf(onScreen);
  for (const calendar of joined) {
    const payer = payerOf(calendar);
    if (payer) return payer;
  }
  return null;
}

/**
 * The payer of a step that follows a message, read from the conversation
 * (docs/CALENDAR_KEYS_ARCHITECTURE.md section 4.3): the calendar the message chose, with its keys
 * as they are now, or null when it can no longer pay: it no longer has the assistant, it is being
 * deleted, or the person is no longer in it. A super-user pays with the platform's key whatever
 * the conversation holds. A conversation that names no payer is given the one a message with no
 * calendar on the screen would get.
 */
export function payerOfConversation(identity: Pick<Identity, 'superuser'>, stored: string | null | undefined, joined: readonly PayerCalendar[]): Payer | null {
  if (identity.superuser) return SUPERUSER;
  if (stored === undefined || stored === null) return payerOfMessage(identity, null, joined);
  const calendar = joined.find((candidate) => candidate.calendarId === stored);
  return calendar ? payerOf(calendar) : null;
}
