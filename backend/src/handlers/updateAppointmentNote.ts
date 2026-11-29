import { CalendarIdParam, AppointmentIdParam, NoteBody } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { ulid } from 'ulid';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, ConcurrentUpdateError, updateAppointmentNote } from '../lib/calendarDb';
import { usersOfCalendar } from '../lib/calendarPeople';
import { cancellableUntilFor, checkNote, toResponse } from '../lib/calendarRules';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// The status of each refusal (docs/SHARED_CALENDAR_SPEC.md section 11.3); the message is the
// check's.
const STATUS = { appointment_not_found: 404, appointment_not_active: 409 } as const;

// PATCH /calendars/{calendarId}/appointments/{appointmentId} (docs/SHARED_CALENDAR_SPEC.md section
// 11.1, route 18): the Administrator of the calendar the path names, a super-user and the
// appointment's User. The checks run in the order of docs/SHARED_CALENDAR_SPEC.md section 8.5,
// after the identity, the configuration, the path's calendar and the gate, and the first failure
// decides:
//   1. the identity (401), the calendar's configuration (500), the calendar of the path (400 when
//      it is missing or is not a calendar's identifier), the gate
//      (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1: 404 calendar_not_found for a caller with
//      no access to that calendar, before anything else of the request is read);
//   2. the appointment's id in the path, a ULID (400);
//   3. the body: JSON, then NoteBody with the note of docs/SHARED_CALENDAR_SPEC.md R-BOOK-11
//      (trimmed, empty → null) (400);
//   4. under the calendar's lock, on the appointment read inside the attempt, in the path's
//      calendar (checkNote): docs/SHARED_CALENDAR_SPEC.md R-PERM-01 (404, also for someone
//      else's), active and not ended (409). No notice applies.
// A note equal to the stored one writes nothing and no event (outcome `unchanged`). One log line
// with the calendar, the appointmentId, the outcome and the lock attempts; never the note, the
// body or the identifier of the appointment's User (docs/SHARED_CALENDAR_SPEC.md R-NOTE-02 and
// section 14.5).
export const handler = async (event: APIGatewayProxyEventV2): Promise<HttpResponse> => {
  const started = Date.now();
  // "Now" is read once per request (docs/SHARED_CALENDAR_SPEC.md R-TIME-04): "not ended" compares
  // with it.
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

  const param = validate(AppointmentIdParam, { appointmentId: event.pathParameters?.appointmentId });
  if (!param.ok) return done('invalid_request', param.response, caller);
  const { appointmentId } = param.value;

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, { ...caller, appointmentId });
  const body = validate(NoteBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, { ...caller, appointmentId });
  const { note } = body.value;
  const who = { role, sub: claims.value.sub };

  try {
    // The names of the Administrator's answer are read before the write: a failure of the
    // directory then refuses the request with nothing stored, never after the change is made.
    const names = role === 'admin' ? await usersOfCalendar(calendarId) : null;
    // The event id is made once, outside the lock loop: a retry writes the same one.
    const change = { appointmentId, eventId: ulid(), note, by: entered.actor };
    const { result, attempts } = await updateAppointmentNote(calendarId, change, now, (appointment) => checkNote(appointment, note, who, now));
    const fields = { ...caller, appointmentId, lockAttempts: attempts };
    if (!result.ok) {
      const status = STATUS[result.error];
      return done(status === 404 ? 'not_found' : 'conflict', error(status, result.error, result.message!), fields);
    }
    const { appointment, settings, unchanged } = result.value;
    return done(unchanged ? 'unchanged' : 'updated', ok(200, toResponse(appointment, cancellableUntilFor(appointment, role, settings), names)), fields);
  } catch (err) {
    if (err instanceof ConcurrentUpdateError) {
      return done('conflict', error(409, 'concurrent_update', 'The calendar is busy; try again'), { ...caller, appointmentId, lockAttempts: err.attempts });
    }
    return done('error', error(500, 'internal_error', 'Could not update the note'), { ...caller, appointmentId, reason: err });
  }
};
