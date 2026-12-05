import type { MyCalendar, MyInvitation, PersonResponse, Role } from '@shared-calendar/shared';
import { isSuperuser, type Caller } from './access';
import { calendarHasAssistant, payerCalendar, type PayerCalendar } from './calendarAssistant';
import { linksOfPerson, readCalendar, type CalendarRecord, type LinkRecord } from './calendarDb';
import { getPerson } from './cognito';

// The person as the routes under /me answer them (docs/MULTI_CALENDAR_ARCHITECTURE.md section
// 9.2). Everything read here is the caller's own: their account in Cognito and their links, each
// with its calendar's name. No calendar is named by the caller, so no gate is asked.

// A person's links that give or offer them a calendar: the accepted and the pending ones whose
// calendar is there and not being deleted, each with its calendar, sorted by the calendar's name
// without case, then by its identifier. A declined link is left out.
async function openLinks(personId: string): Promise<{ link: LinkRecord; calendar: CalendarRecord }[]> {
  const open = (await linksOfPerson(personId)).filter((link) => link.state !== 'declined');
  const named = await Promise.all(open.map(async (link) => ({ link, calendar: await readCalendar(link.calendarId) })));
  return named
    .flatMap(({ link, calendar }) => (calendar && calendar.state === 'active' ? [{ link, calendar }] : []))
    .sort((a, b) => (a.calendar.nameKey < b.calendar.nameKey ? -1 : a.calendar.nameKey > b.calendar.nameKey ? 1 : a.link.calendarId < b.link.calendarId ? -1 : 1));
}

// Accepted links by the instant they were accepted, the first coming first, two of the same
// instant by their calendars' identifiers. An accepted link always holds that instant; one
// without sorts first.
function byAcceptance<T extends { link: LinkRecord }>(joined: readonly T[]): T[] {
  const at = (entry: T) => entry.link.acceptedAt ?? '';
  return [...joined].sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : a.link.calendarId < b.link.calendarId ? -1 : 1));
}

/**
 * What the person is answered about themself: the identifier, the address, the three details
 * (each null until typed), whether they are a super-user, `calendars` (the accepted links) and
 * `invitations` (the pending ones), each sorted by the calendar's name without case, then by its
 * identifier. A declined link is in neither list, and a link whose calendar is missing or being
 * deleted is left out. A super-user is linked to no calendar: both lists are empty and no link is
 * read. `assistantPayer` is the calendar that would pay a message written with no calendar on the
 * screen (docs/CALENDAR_KEYS_ARCHITECTURE.md section 4.1): of the accepted links, the one accepted
 * first whose calendar has the assistant, as `assistantPerson` orders them; null with none, and
 * for a super-user. PersonNotFoundError when the account is gone while its token lives.
 */
export async function readMe(caller: Caller): Promise<PersonResponse> {
  const superuser = isSuperuser(caller);
  const [person, mine] = await Promise.all([getPerson(caller.sub), superuser ? [] : openLinks(caller.sub)]);
  const joined = mine.filter(({ link }) => link.state === 'accepted');
  const calendars: MyCalendar[] = joined.map(({ link, calendar }) => ({
    calendarId: link.calendarId,
    name: calendar.name,
    role: link.role,
    assistant: calendarHasAssistant(calendar),
    assistantOwnKey: payerCalendar(calendar, '').ownKey !== null,
  }));
  const payer = byAcceptance(joined).find(({ calendar }) => calendarHasAssistant(calendar));
  const invitations: MyInvitation[] = mine
    .filter(({ link }) => link.state === 'pending')
    .map(({ link, calendar }) => ({ calendarId: link.calendarId, name: calendar.name, role: link.role, invitedAt: link.invitedAt }));
  return { id: person.id, email: person.email, givenName: person.givenName, familyName: person.familyName, address: person.address, superuser, calendars, invitations, assistantPayer: payer?.link.calendarId ?? null };
}

/**
 * The widest role a person holds over all their calendars, for the routes that name no calendar
 * and offer what a role may do (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.1, "The tools
 * offered"): `admin` for a super-user, with no read, and for a person who is the Administrator of
 * at least one calendar, by an accepted link to a calendar that is not being deleted; `user` for
 * anyone else, a person with no calendar among them. It says nothing of any one calendar: what a
 * person may do in a calendar is the gate's to say.
 */
export async function widestRole(caller: Caller): Promise<Role> {
  if (isSuperuser(caller)) return 'admin';
  const mine = await openLinks(caller.sub);
  return mine.some(({ link }) => link.state === 'accepted' && link.role === 'admin') ? 'admin' : 'user';
}

/**
 * What the routes that ask Claude read of the person, in one read of their links: the widest
 * role, as `widestRole` says it, and the calendars they joined that are not being deleted, each
 * as the choice of who pays reads it (docs/CALENDAR_KEYS_ARCHITECTURE.md section 4.1), the one
 * joined first coming first, two joined at the same instant by their identifiers. A link that is
 * pending or declined is no calendar of the person's. A super-user is linked to no calendar and
 * pays with the platform's key: no link is read and the list is empty.
 */
export async function assistantPerson(caller: Caller): Promise<{ role: Role; payers: PayerCalendar[] }> {
  if (isSuperuser(caller)) return { role: 'admin', payers: [] };
  const joined = (await openLinks(caller.sub)).filter(({ link }) => link.state === 'accepted');
  const payers = byAcceptance(joined).map(({ link, calendar }) => payerCalendar(calendar, link.acceptedAt ?? ''));
  return { role: joined.some(({ link }) => link.role === 'admin') ? 'admin' : 'user', payers };
}
