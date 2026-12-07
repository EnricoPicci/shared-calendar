import { z } from 'zod';
import type { PersonId } from '../person';
import type { Role } from '../roles';
import { EmailAddress } from '../user';
import { Ulid } from './schemas';

// Calendars and the links between people and calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md
// sections 3, 7 and 9.1 to 9.3): the words of a role and of a state, the rule of a calendar's
// name, and the bodies and answers of the routes that create, rename and delete a calendar and
// that invite, list and remove its Users.

/** The role a link gives a person on its calendar: its one Administrator, or a User. */
export const LINK_ROLES = ['admin', 'user'] as const;
export type LinkRole = (typeof LINK_ROLES)[number];

/**
 * What a caller is on one calendar, the highest first: a super-user, who holds no link and has the
 * Administrator's powers on every calendar, then the two roles of a link.
 */
export const ACCESS_ROLES = ['superuser', ...LINK_ROLES] as const;
export type AccessRole = (typeof ACCESS_ROLES)[number];

/**
 * The role the calendar's own rules check a caller by: a super-user who acts in a calendar is
 * checked as its Administrator is (no notice, no horizon, no limit, custom times, `overbook`).
 */
export function calendarRole(access: AccessRole): Role {
  return access === 'user' ? 'user' : 'admin';
}

/**
 * The states of a link: `pending` is an invitation waiting, `accepted` gives the calendar to the
 * person, `declined` gives nothing and is shown to whoever invited.
 */
export const LINK_STATES = ['pending', 'accepted', 'declined'] as const;
export type LinkState = (typeof LINK_STATES)[number];

/** The states of a calendar: `deleting` from the moment its deletion is asked until nothing of it is left. */
export const CALENDAR_STATES = ['active', 'deleting'] as const;
export type CalendarState = (typeof CALENDAR_STATES)[number];

/** A calendar's identifier: a ULID the server makes. */
export const CalendarId = Ulid;
export type CalendarId = z.infer<typeof CalendarId>;

/** The path of every route that names a calendar. */
export const CalendarIdParam = z.object({ calendarId: CalendarId }).strict();
export type CalendarIdParam = z.infer<typeof CalendarIdParam>;

// The limits of calendars and invitations: the length of a name in JavaScript string length, after
// trimming, and the invitations one calendar may send in one local day, the resends included
// (docs/MULTI_CALENDAR_ARCHITECTURE.md decision K24).
export const CALENDARS_LIMITS = { nameLength: 60, invitationsPerDay: 20 } as const;

/** A calendar's name: 1 to 60 characters after trimming, on one line, no control characters. */
export const CalendarName = z
  .string()
  .trim()
  .refine((s) => s.length >= 1 && s.length <= CALENDARS_LIMITS.nameLength, `1 to ${CALENDARS_LIMITS.nameLength} characters`)
  .refine((s) => !/\p{Cc}/u.test(s), 'no control characters');
export type CalendarName = z.infer<typeof CalendarName>;

/** The form of a name that two calendars may not share: the name in lower case. */
export function calendarNameKey(name: string): string {
  return name.toLowerCase();
}

// Every body is .strict(): an unknown field is a 400.

/** POST /calendars: the new calendar's name and the e-mail address of the person invited as its Administrator. */
export const CreateCalendarBody = z.object({ name: CalendarName, administratorEmail: EmailAddress }).strict();
export type CreateCalendarBody = z.infer<typeof CreateCalendarBody>;

/** PUT /calendars/{calendarId}: the calendar's new name. */
export const RenameCalendarBody = z.object({ name: CalendarName }).strict();
export type RenameCalendarBody = z.infer<typeof RenameCalendarBody>;

/**
 * DELETE /calendars/{calendarId}: the calendar's name, typed by hand as the confirmation. It is
 * compared with the stored name without case, as two calendars' names are, so the only rule here
 * is that it is a name.
 */
export const DeleteCalendarBody = z.object({ name: CalendarName }).strict();
export type DeleteCalendarBody = z.infer<typeof DeleteCalendarBody>;

/** POST /calendars/{calendarId}/users: the e-mail address of the person invited as a User, and nothing else. */
export const InviteUserBody = z.object({ email: EmailAddress }).strict();
export type InviteUserBody = z.infer<typeof InviteUserBody>;

/**
 * One calendar as a super-user is answered it: 201 of POST /calendars and each item of GET
 * /calendars. `administrator` is the address the Administrator was invited at and the state of
 * that invitation; `userCount` is the number of the calendar's links with the role `user`;
 * `assistant` says whether the calendar has a key of its own for the assistant and whether it may
 * use the platform's, never anything of the key (docs/CALENDAR_KEYS_ARCHITECTURE.md section 8.2).
 */
export type CalendarSummary = {
  calendarId: CalendarId;
  name: string;
  state: CalendarState;
  createdAt: string;
  administrator: { email: string; status: LinkState };
  userCount: number;
  assistant: { ownKey: boolean; globalKeyAllowed: boolean };
};
/** 200 of GET /calendars, sorted by name. */
export type ListCalendarsResponse = { calendars: CalendarSummary[] };
/** 200 of PUT /calendars/{calendarId}. */
export type RenameCalendarResponse = { calendarId: CalendarId; name: string };
/** 202 of DELETE /calendars/{calendarId}: the deletion goes on in the background. */
export type DeleteCalendarResponse = { state: 'deleting' };

// What every link of a calendar's list of Users says: the person, the address they were invited
// at, and when.
type CalendarUserLink = { userId: PersonId; email: string; invitedAt: string };

/**
 * One User of GET /calendars/{calendarId}/users, by the state of their link. A person's details
 * are answered only once they have accepted: until then the Administrator sees the address they
 * typed and the state, nothing else (docs/MULTI_CALENDAR_ARCHITECTURE.md decision K12). The
 * postal address is null for a person who gave none.
 */
export type CalendarUser =
  | (CalendarUserLink & { status: 'pending' | 'declined' })
  | (CalendarUserLink & { status: 'accepted'; givenName: string; familyName: string; address: string | null; acceptedAt: string });
/** 200 of GET /calendars/{calendarId}/users, sorted by e-mail address. */
export type ListCalendarUsersResponse = { users: CalendarUser[] };

/**
 * 202 of an invitation and of its resend, the same whether the address had an account or not
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.4).
 */
export type InvitationResponse = { userId: PersonId; email: string; status: 'pending' };
