import { CalendarIdParam, AppointmentsQuery, type ListAppointmentsResponse } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, listAppointments, type AppointmentFilter, type AppointmentSelection } from '../lib/calendarDb';
import { usersOfCalendar } from '../lib/calendarPeople';
import { cancellableUntilFor, toResponse } from '../lib/calendarRules';
import { error, ok, parseQuery, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// GET /calendars/{calendarId}/appointments (docs/SHARED_CALENDAR_SPEC.md section 11.1, route 16,
// and section 8.6): the Administrator and the Users of the calendar the path names, and a
// super-user. Exactly one selection, `from` and `to` (at most 92 days, by the local date of the
// start) or `upcoming=true` (`end > now`), then `status` (default `booked`) filters it. A User
// gets their own appointments only, by the `sub` of their token; a `userId` other than their own
// is 403, their own changes nothing. The Administrator's `userId` filters on the stored
// identifier: that one account's appointments. The Administrator's answer names each
// appointment's User, read in Cognito once for the whole answer. A read: no lock, no write.
// The checks run in this order, the first failure deciding: the identity (401); the calendar's
// configuration (500); the calendar of the path, `400 invalid_request` when it is missing or is
// not a calendar's identifier; the gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1), `404
// calendar_not_found` for a caller with no access to that calendar, before the query is read; the
// query (400); a User naming someone else (403). One log line with the calendar, the selection,
// the status, the Administrator's filter and the count; never an appointment, a note or the
// identifier of an appointment's User (docs/SHARED_CALENDAR_SPEC.md section 14.5).
export const handler = async (event: APIGatewayProxyEventV2): Promise<HttpResponse> => {
  const started = Date.now();
  // "Now" is read once per request (docs/SHARED_CALENDAR_SPEC.md R-TIME-04): what `upcoming`
  // compares with.
  const now = new Date(started).toISOString();
  const requestId = event.requestContext?.requestId ?? 'unknown';
  const route = event.routeKey;
  const done = (outcome: string, response: HttpResponse, fields: Record<string, unknown> = {}): HttpResponse => {
    const level = (response.statusCode ?? 500) >= 500 ? 'error' : 'info';
    log(level, { requestId, route, ...fields, outcome, status: response.statusCode, durationMs: Date.now() - started });
    return response;
  };

  const claims = getClaims(event);
  if (!claims.ok) return done('unauthorized', claims.response);
  const person = { userId: claims.value.sub };

  // A broken CalendarTimeZone answers 500 to every request, whoever asks
  // (docs/SHARED_CALENDAR_SPEC.md R-TIME-01).
  try {
    calendarConfig();
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The calendar is not configured'), { ...person, reason: err });
  }

  // The calendar is the one the path names (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.4).
  const inPath = validate(CalendarIdParam, { calendarId: event.pathParameters?.calendarId });
  if (!inPath.ok) return done('invalid_request', inPath.response, person);
  const { calendarId } = inPath.value;
  const asker = { ...person, calendarId };

  // The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): what the caller is on this calendar.
  const entered = await enterCalendar(calendarId, claims.value);
  if (!entered.ok) return done(entered.outcome, entered.response, { ...asker, ...entered.fields });
  // The role the calendar's rules check the caller by: a super-user as the Administrator.
  const { role } = entered;
  const caller = { ...asker, role: entered.access.role };

  const query = validate(AppointmentsQuery, parseQuery(event));
  if (!query.ok) return done('invalid_request', query.response, caller);
  const { from, to, upcoming, userId, status } = query.value;
  const selection: AppointmentSelection = upcoming ? { upcoming: true } : { from: from!, to: to! };
  const fields = { ...caller, ...selection, listStatus: status };

  if (role === 'user' && userId !== undefined && userId !== claims.value.sub) {
    return done('forbidden', error(403, 'forbidden', 'A User can list only their own appointments'), fields);
  }
  const filter: AppointmentFilter = {
    owner: role === 'user' ? { userId: claims.value.sub } : userId !== undefined ? { userId } : null,
    status,
  };
  const target = role === 'admin' && userId !== undefined ? { target: userId } : {};

  let body: ListAppointmentsResponse;
  try {
    const [{ appointments, settings }, names] = await Promise.all([
      listAppointments(calendarId, selection, filter, now),
      role === 'admin' ? usersOfCalendar(calendarId) : null,
    ]);
    body = { appointments: appointments.map((a) => toResponse(a.appointment, cancellableUntilFor(a.appointment, role, settings), names)) };
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not list the appointments'), { ...fields, ...target, reason: err });
  }
  return done('ok', ok(200, body), { ...fields, ...target, count: body.appointments.length });
};
