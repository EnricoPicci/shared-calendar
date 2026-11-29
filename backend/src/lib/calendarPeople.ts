import { linksOfCalendar } from './calendarDb';
import { peopleByIds } from './cognito';

// The people of one calendar, with what Cognito says of each
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 9.5 and 10.2): the table holds the links by
// identifier, and no name and no address; the names are read in Cognito when an answer needs them.

/** What an answer says of the person of an appointment, and the Administrator's Excel file beside it. */
export type CalendarUser = { givenName: string; familyName: string; email: string };

/**
 * The Users of a calendar by identifier: the people whose link to it is accepted with the role
 * `user`. One read of the calendar's links and one read of each User's account, once for a whole
 * answer, never one per appointment. An appointment whose person is not among them is answered
 * with no person (`user: null`): somebody no longer linked to the calendar
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md decision K25). Nobody of another calendar can be in it. A
 * detail not typed is empty: a person accepts only after typing the three.
 */
export async function usersOfCalendar(calendarId: string): Promise<Map<string, CalendarUser>> {
  const users = (await linksOfCalendar(calendarId)).filter((link) => link.role === 'user' && link.state === 'accepted');
  const people = await peopleByIds(users.map((link) => link.personId));
  return new Map([...people].map(([id, person]) => [id, { givenName: person.givenName ?? '', familyName: person.familyName ?? '', email: person.email }]));
}
