import { CalendarIdParam, AppointmentIdParam, ChangeBody, localDateOf } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { ulid } from 'ulid';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, changeAppointment, ConcurrentUpdateError, type CalendarConfig } from '../lib/calendarDb';
import { usersOfCalendar } from '../lib/calendarPeople';
import { cancellableUntilFor, checkBookingTimes, checkChange, toResponse } from '../lib/calendarRules';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// The status of each refusal (docs/SHARED_CALENDAR_SPEC.md section 11.3); the message is the
// check's.
const STATUS = {
  appointment_not_found: 404,
  user_not_found: 404,
  appointment_not_active: 409,
  cancellation_notice_too_short: 403,
  booking_in_past: 409,
  booking_notice_too_short: 409,
  booking_beyond_horizon: 409,
  outside_availability: 409,
  user_busy: 409,
  slot_taken: 409,
  appointment_limit_reached: 409,
} as const;
const OUTCOME = { 404: 'not_found', 409: 'conflict', 403: 'too_late' } as const;

// POST /calendars/{calendarId}/appointments/{appointmentId}/change (docs/SHARED_CALENDAR_SPEC.md
// section 11.1, route 20): the Administrator of the calendar the path names, a super-user and the
// appointment's User. The checks run in the order of docs/SHARED_CALENDAR_SPEC.md section 8.4,
// after the identity, the configuration, the path's calendar and the gate, and the first failure
// decides:
//   1. the identity (401), the calendar's configuration (500), the calendar of the path (400 when
//      it is missing or is not a calendar's identifier), the gate
//      (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1: 404 calendar_not_found for a caller with
//      no access to that calendar, before anything else of the request is read);
//   2. the appointment's id in the path, a ULID (400);
//   3. the body: JSON, ChangeBody with the note (docs/SHARED_CALENDAR_SPEC.md R-BOOK-11) and the
//      exact instant form (400);
//   4. docs/SHARED_CALENDAR_SPEC.md R-BOOK-13, a User sending `overbook: true` (403);
//   5. docs/SHARED_CALENDAR_SPEC.md R-BOOK-02, the new times for the role (400), before the lock;
//   6. under two locks, the calendar's and the one of the old appointment's User
//      (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.4), on the data read inside the attempt, in
//      the path's calendar (checkChange): the old appointment as a cancel (404, 409, 403 for a
//      User), then the new one as a booking for the old one's User (409), the old appointment
//      left out of the User's own times, the places and the limit (docs/SHARED_CALENDAR_SPEC.md
//      R-CHG-01), the Administrator's `overbook` passed on. `user_busy` is checked over the
//      User's booked times in every calendar, and answers the same body whether the appointment
//      in the way is in this calendar or in another (docs/MULTI_CALENDAR_ARCHITECTURE.md section
//      6.2);
//   7. in the transaction (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.3), which writes the two
//      locks, the old appointment cancelled, the new one, its pointer, the event, the old booked
//      time deleted and the new one: a check that the User's link to the calendar is accepted
//      with the role `user`, so that the appointment of a User removed between the reads and the
//      write is not moved (404 user_not_found).
// The User is not looked up: it is the old appointment's (docs/SHARED_CALENDAR_SPEC.md section
// 8.4); Cognito is read only for the names of the Administrator's answer, once, before the write.
// The note: absent keeps the old one, null clears it (docs/SHARED_CALENDAR_SPEC.md R-CHG-03). One
// log line with the calendar, `appointmentId` (the old one, from the path), `newAppointmentId` on
// success, the outcome and the lock attempts. Never the note, the body or the identifier of the
// appointment's User (docs/SHARED_CALENDAR_SPEC.md section 14.5 and AC-36).
export const handler = async (event: APIGatewayProxyEventV2): Promise<HttpResponse> => {
  const started = Date.now();
  // "Now" is read once per request; "today" is its local date in the calendar's zone
  // (docs/SHARED_CALENDAR_SPEC.md R-TIME-04).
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
  let config: CalendarConfig;
  try {
    config = calendarConfig();
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The calendar is not configured'), { ...person, reason: err });
  }
  const { timeZone } = config;
  const today = localDateOf(now, timeZone);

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
  const fields = { ...caller, appointmentId };

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, fields);
  const body = validate(ChangeBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, fields);

  // Only the Administrator may go over a type's capacity (docs/SHARED_CALENDAR_SPEC.md R-BOOK-13);
  // `overbook: false` from a User is the same as leaving it out.
  const overbook = body.value.overbook === true;
  if (role === 'user' && overbook) {
    return done('forbidden', error(403, 'forbidden', 'Only the Administrator can book over the capacity'), fields);
  }

  // The times for the role (docs/SHARED_CALENDAR_SPEC.md R-BOOK-02): needs only the body and
  // the zone.
  const times = checkBookingTimes(body.value.start, body.value.end, role, timeZone);
  if ('error' in times) return done('invalid_request', error(400, times.error, times.message!), fields);

  const who = { role, sub: claims.value.sub };
  // Generated once, outside the lock loop: a retry writes the same ids.
  const change = {
    appointmentId,
    newAppointmentId: ulid(),
    eventId: ulid(),
    start: times.start,
    end: times.end,
    note: body.value.note,
    by: entered.actor,
  };
  try {
    // The names of the Administrator's answer are read before the write: a failure of the
    // directory then refuses the request with nothing stored, never after the change is made.
    const names = role === 'admin' ? await usersOfCalendar(calendarId) : null;
    const { result, attempts } = await changeAppointment(calendarId, change, today, now, (appointment, state, settings, personBusy) =>
      checkChange({ appointment, caller: who, start: times.start, end: times.end, overbook, settings, state, personBusy, now, today, zone: timeZone }),
    );
    const logged = { ...fields, lockAttempts: attempts };
    if (!result.ok) {
      const status = STATUS[result.error];
      const message = result.error === 'user_not_found' ? 'No user with this identifier' : result.message!;
      return done(OUTCOME[status], error(status, result.error, message), logged);
    }
    const { cancelled, booked, settings } = result.value;
    const answer = {
      cancelled: toResponse(cancelled, cancellableUntilFor(cancelled, role, settings), names),
      booked: toResponse(booked, cancellableUntilFor(booked, role, settings), names),
    };
    return done('changed', ok(201, answer), { ...logged, newAppointmentId: booked.appointmentId });
  } catch (err) {
    if (err instanceof ConcurrentUpdateError) {
      return done('conflict', error(409, 'concurrent_update', 'The calendar is busy; try again'), { ...fields, lockAttempts: err.attempts });
    }
    return done('error', error(500, 'internal_error', 'Could not change the appointment'), { ...fields, reason: err });
  }
};
