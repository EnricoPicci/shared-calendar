import type { MyCalendar, MyInvitation, PersonResponse } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { isSuperuser } from '../lib/access';
import { getClaims } from '../lib/auth';
import { linksOfPerson, readCalendar } from '../lib/calendarDb';
import { getPerson, PersonNotFoundError } from '../lib/cognito';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';

// GET /me (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2): every person, about themself. It
// names no calendar, so it asks no gate and reads only what is the caller's own: their account in
// Cognito (the address, and the three details, each null until typed) and their links, each with
// its calendar's name. `calendars` are the accepted links and `invitations` the pending ones, each
// sorted by the calendar's name without case, then by its identifier; a declined link is in
// neither, and a link whose calendar is missing or being deleted is left out. A super-user is
// linked to no calendar: both lists are empty and no link is read. No language is answered: the
// page reads it at Cognito (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.2). An account that is
// gone while its token lives is 404 user_not_found. One log line (docs/ARCHITECTURE.md section 11)
// with the caller's identifier and the two counts, never a detail.
export const handler = async (event: APIGatewayProxyEventV2): Promise<HttpResponse> => {
  const started = Date.now();
  const requestId = event.requestContext?.requestId ?? 'unknown';
  const route = event.routeKey;
  const done = (outcome: string, response: HttpResponse, fields: Record<string, unknown> = {}): HttpResponse => {
    const level = (response.statusCode ?? 500) >= 500 ? 'error' : 'info';
    log(level, { requestId, route, ...fields, outcome, status: response.statusCode, durationMs: Date.now() - started });
    return response;
  };

  const claims = getClaims(event);
  if (!claims.ok) return done('unauthorized', claims.response);
  const { sub } = claims.value;
  const superuser = isSuperuser(claims.value);
  const caller = { userId: sub, superuser };

  try {
    const [person, links] = await Promise.all([getPerson(sub), superuser ? [] : linksOfPerson(sub)]);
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
    const me: PersonResponse = { id: person.id, email: person.email, givenName: person.givenName, familyName: person.familyName, address: person.address, superuser, calendars, invitations };
    return done('ok', ok(200, me), { ...caller, calendarCount: calendars.length, invitationCount: invitations.length });
  } catch (err) {
    if (err instanceof PersonNotFoundError) return done('not_found', error(404, 'user_not_found', 'No account with this identifier'), caller);
    return done('error', error(500, 'internal_error', 'Could not read the details'), { ...caller, reason: err });
  }
};
