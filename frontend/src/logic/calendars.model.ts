import type { PersonResponse, Role } from '@shared-calendar/shared';
import type { PageTexts } from '../texts/texts';

// "Calendars" (docs/FRONTEND_ARCHITECTURE.md section 5.1): the person as GET /me answers them
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2) turned into the rows of the screen's two
// lists, ready to draw. Pure: the words are the page texts', handed in first.

// A calendar of the person: its identifier, which the way in and the leaving name; its name; the
// person's role in it, and that role in words; the names a screen reader says for its buttons.
// `leaveLabel` is null for the calendar's Administrator, who cannot leave it
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 3.2) and is offered no "Leave this calendar".
export type CalendarRow = { calendarId: string; name: string; role: Role; roleText: string; openLabel: string; leaveLabel: string | null };

// An invitation that waits: the calendar's identifier and name, the role the person is invited
// with, in words, and the names a screen reader says for its two buttons.
export type InvitationRow = { calendarId: string; name: string; roleText: string; acceptLabel: string; declineLabel: string; privacyLabel: string };

// The two lists, each in the order the server gives: by the calendar's name.
export type CalendarLists = { calendars: CalendarRow[]; invitations: InvitationRow[] };

export function calendarLists(texts: PageTexts, me: PersonResponse): CalendarLists {
  const words = texts.calendars;
  return {
    calendars: me.calendars.map(({ calendarId, name, role }) => ({
      calendarId,
      name,
      role,
      roleText: texts.frame.roles[role],
      openLabel: words.openLabel(name),
      leaveLabel: role === 'user' ? words.leaveLabel(name) : null,
    })),
    invitations: me.invitations.map(({ calendarId, name, role }) => ({
      calendarId,
      name,
      roleText: texts.frame.roles[role],
      acceptLabel: words.acceptLabel(name),
      declineLabel: words.declineLabel(name),
      privacyLabel: words.privacyLabel(name),
    })),
  };
}

// Whether two lists of rows show and hold the same.
export function sameRows(a: readonly object[], b: readonly object[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
