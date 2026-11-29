import { AppointmentsQuery, resolveRole, type ListAppointmentsResponse } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { getClaims } from '../lib/auth';
import { calendarConfig, listAppointments, type AppointmentFilter, type AppointmentSelection } from '../lib/calendarDb';
import { cancellableUntilFor, toResponse } from '../lib/calendarRules';
import { peopleBySub } from '../lib/cognito';
import { error, ok, parseQuery, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';
import { INTERIM_CALENDAR_ID } from '../lib/interimCalendar';

// GET /calendar/appointments (docs/SHARED_CALENDAR_SPEC.md section 11.1, route 16, and section
// 8.6): the Administrator and Users. Exactly one selection, `from` and `to` (at most 92 days, by
// the local date of the start) or `upcoming=true` (`end > now`), then `status` (default `booked`)
// filters it. A User gets their own appointments only, by the `sub` of their token; a `userId`
// other than their own is 403, their own changes nothing. The Administrator's `userId` filters on
// the stored identifier: that one account's appointments. The Administrator's answer names each
// appointment's User, read in Cognito once for the whole answer. A read: no lock, no write. One log line with the selection, the status, the Administrator's filter and the
// count; never an appointment, a note or the identifier of an appointment's User (docs/SHARED_CALENDAR_SPEC.md section 14.5).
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
  const role = resolveRole(claims.value.groups);
  const caller = { userId: claims.value.sub, role };

  // A broken CalendarTimeZone answers 500 to every request, whatever the role
  // (docs/SHARED_CALENDAR_SPEC.md R-TIME-01).
  try {
    calendarConfig();
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The calendar is not configured'), { ...caller, reason: err });
  }

  if (!role) return done('forbidden', error(403, 'forbidden', 'Not allowed for this account'), caller);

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
      listAppointments(INTERIM_CALENDAR_ID, selection, filter, now),
      role === 'admin' ? peopleBySub() : null,
    ]);
    body = { appointments: appointments.map((a) => toResponse(a.appointment, cancellableUntilFor(a.appointment, role, settings), names)) };
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not list the appointments'), { ...fields, ...target, reason: err });
  }
  return done('ok', ok(200, body), { ...fields, ...target, count: body.appointments.length });
};
