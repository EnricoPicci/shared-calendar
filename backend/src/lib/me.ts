import type { MyCalendar, MyInvitation, PersonResponse } from '@shared-calendar/shared';
import { isSuperuser, type Caller } from './access';
import { linksOfPerson, readCalendar } from './calendarDb';
import { getPerson } from './cognito';

// The person as the routes under /me answer them (docs/MULTI_CALENDAR_ARCHITECTURE.md section
// 9.2). Everything read here is the caller's own: their account in Cognito and their links, each
// with its calendar's name. No calendar is named by the caller, so no gate is asked.

/**
 * What the person is answered about themself: the identifier, the address, the three details
 * (each null until typed), whether they are a super-user, `calendars` (the accepted links) and
 * `invitations` (the pending ones), each sorted by the calendar's name without case, then by its
 * identifier. A declined link is in neither list, and a link whose calendar is missing or being
 * deleted is left out. A super-user is linked to no calendar: both lists are empty and no link is
 * read. PersonNotFoundError when the account is gone while its token lives.
 */
export async function readMe(caller: Caller): Promise<PersonResponse> {
  const superuser = isSuperuser(caller);
  const [person, links] = await Promise.all([getPerson(caller.sub), superuser ? [] : linksOfPerson(caller.sub)]);
  const open = links.filter((link) => link.state !== 'declined');
  const named = await Promise.all(open.map(async (link) => ({ link, calendar: await readCalendar(link.calendarId) })));
  const mine = named
    .flatMap(({ link, calendar }) => (calendar && calendar.state === 'active' ? [{ link, calendar }] : []))
    .sort((a, b) => (a.calendar.nameKey < b.calendar.nameKey ? -1 : a.calendar.nameKey > b.calendar.nameKey ? 1 : a.link.calendarId < b.link.calendarId ? -1 : 1));
  const calendars: MyCalendar[] = mine
    .filter(({ link }) => link.state === 'accepted')
    .map(({ link, calendar }) => ({ calendarId: link.calendarId, name: calendar.name, role: link.role }));
  const invitations: MyInvitation[] = mine
    .filter(({ link }) => link.state === 'pending')
    .map(({ link, calendar }) => ({ calendarId: link.calendarId, name: calendar.name, role: link.role, invitedAt: link.invitedAt }));
  return { id: person.id, email: person.email, givenName: person.givenName, familyName: person.familyName, address: person.address, superuser, calendars, invitations };
}
