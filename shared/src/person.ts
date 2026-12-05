import { z } from 'zod';
import type { CalendarId, LinkRole } from './calendar/calendars';
import { PersonName, PostalAddress } from './user';

// A person: one account, whatever calendars it is linked to (docs/MULTI_CALENDAR_ARCHITECTURE.md
// sections 4.2 and 9.2). A person signs in with their e-mail address and is named everywhere else
// by an identifier Cognito makes, the `sub` of their token.

/** A person's identifier: the `sub` Cognito gives the account, a UUID in lower case. */
export const PersonId = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, 'expected a person identifier');
export type PersonId = z.infer<typeof PersonId>;

/**
 * PUT /me: the three details a person types about themself, all of them, which replace the stored
 * ones. The postal address is optional: `null` stores none, and takes away the one held. No e-mail
 * address, which is the sign-in name and is never changed, and no language, which the person
 * writes straight at Cognito: either is an unknown field, a 400.
 */
export const UpdateMeBody = z.object({ givenName: PersonName, familyName: PersonName, address: PostalAddress.nullable() }).strict();
export type UpdateMeBody = z.infer<typeof UpdateMeBody>;

/**
 * A calendar the person holds an accepted link to, with their role in it. `assistant` says whether
 * the calendar has the assistant, and `assistantOwnKey` whether it has an Anthropic API key of its
 * own, under whose account its people's conversations are then processed; nothing else of a key
 * (docs/CALENDAR_KEYS_ARCHITECTURE.md section 8.2).
 */
export type MyCalendar = { calendarId: CalendarId; name: string; role: LinkRole; assistant: boolean; assistantOwnKey: boolean };
/** An invitation waiting for the person's Accept or Decline: a pending link. */
export type MyInvitation = { calendarId: CalendarId; name: string; role: LinkRole; invitedAt: string };

/**
 * The person as the routes under /me answer them: 200 of GET /me, of PUT /me, of accepting and
 * declining an invitation and of leaving a calendar. A detail not typed yet is null, and the
 * postal address of a person who gave none stays null. `superuser`
 * says whether the account is in the group of that name; a super-user is linked to no calendar, so
 * both lists are empty for one. `assistantPayer` is the calendar that pays a message the person
 * writes to the assistant with no calendar on the screen: the first they joined among those that
 * have the assistant, or null when none has it, and for a super-user, whom the platform pays for.
 */
export type PersonResponse = {
  id: PersonId;
  email: string;
  givenName: string | null;
  familyName: string | null;
  address: string | null;
  superuser: boolean;
  calendars: MyCalendar[];
  invitations: MyInvitation[];
  assistantPayer: CalendarId | null;
};
