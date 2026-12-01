import { CalendarIdParam, type CalendarUser, type ListCalendarUsersResponse } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, linksOfCalendar } from '../lib/calendarDb';
import { peopleByIds } from '../lib/cognito';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// GET /calendars/{calendarId}/users (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.3): the
// calendar's Administrator or a super-user only. Every link of the calendar with the role `user`,
// whatever its state, with what Cognito says of its person: the address for every state; the first
// and last name, the postal address and the moment of the acceptance only once the person has
// accepted (docs/MULTI_CALENDAR_ARCHITECTURE.md decision K12). A link whose account is gone is
// left out. Sorted by e-mail address, in code units.
//
// The checks, the first failure deciding: the identity; the calendar's configuration; the path, a
// calendar's identifier; the gate on the calendar of the path, `404 calendar_not_found` for a
// calendar that does not exist or is not the caller's; `403 forbidden` for a User of it. One log
// line per request (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.5): the caller's identifier, the
// calendar, the role and the count, never an address or a name.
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
  const userId = claims.value.sub;

  // A broken CalendarTimeZone answers 500 to every request, whoever asks
  // (docs/SHARED_CALENDAR_SPEC.md R-TIME-01).
  try {
    calendarConfig();
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The calendar is not configured'), { userId, reason: err });
  }

  const param = validate(CalendarIdParam, { calendarId: event.pathParameters?.calendarId });
  if (!param.ok) return done('invalid_request', param.response, { userId });
  const { calendarId } = param.value;
  const asker = { userId, calendarId };

  // The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): what the caller is on this calendar.
  const entered = await enterCalendar(calendarId, claims.value);
  if (!entered.ok) return done(entered.outcome, entered.response, { ...asker, ...entered.fields });
  const caller = { ...asker, role: entered.access.role };

  if (entered.role !== 'admin') return done('forbidden', error(403, 'forbidden', 'Not allowed for this account'), caller);

  try {
    const links = (await linksOfCalendar(calendarId)).filter((link) => link.role === 'user');
    const people = await peopleByIds(links.map((link) => link.personId));
    const users = links
      .flatMap((link): CalendarUser[] => {
        const person = people.get(link.personId);
        if (!person) return [];
        const base = { userId: link.personId, email: person.email, invitedAt: link.invitedAt };
        if (link.state !== 'accepted') return [{ ...base, status: link.state }];
        // A person accepts only after typing their two names, and an accepted link holds the
        // moment it was accepted: the empty text stands for what should never be missing. The
        // postal address is optional, and null for a person who gave none.
        return [{ ...base, status: 'accepted', givenName: person.givenName ?? '', familyName: person.familyName ?? '', address: person.address, acceptedAt: link.acceptedAt ?? '' }];
      })
      .sort((a, b) => (a.email < b.email ? -1 : a.email > b.email ? 1 : 0));
    return done('ok', ok(200, { users } satisfies ListCalendarUsersResponse), { ...caller, userCount: users.length });
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not read the users'), { ...caller, reason: err });
  }
};
