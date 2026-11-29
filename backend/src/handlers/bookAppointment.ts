import { CalendarIdParam, BookBody, localDateOf } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { ulid } from 'ulid';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { bookAppointment, calendarConfig, ConcurrentUpdateError, readLink, type CalendarConfig } from '../lib/calendarDb';
import { usersOfCalendar } from '../lib/calendarPeople';
import { cancellableUntilFor, checkBooking, checkBookingTimes, toResponse } from '../lib/calendarRules';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// POST /calendars/{calendarId}/appointments (docs/SHARED_CALENDAR_SPEC.md section 11.1, route
// 17): the Administrator and the Users of the calendar the path names, and a super-user. The
// checks run in the order of docs/SHARED_CALENDAR_SPEC.md section 8.2, after the identity, the
// configuration, the path's calendar and the gate, and the first failure decides:
//   1. the identity (401), the calendar's configuration (500), the calendar of the path (400 when
//      it is missing or is not a calendar's identifier), the gate
//      (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1: 404 calendar_not_found for a caller with
//      no access to that calendar, before anything else of the request is read);
//   2. the body: JSON, BookBody with the note (docs/SHARED_CALENDAR_SPEC.md R-BOOK-11) and the
//      exact instant form (400);
//   3. docs/SHARED_CALENDAR_SPEC.md R-BOOK-01 from the body: a User naming someone else (403), the
//      Administrator without a `userId` (400); then docs/SHARED_CALENDAR_SPEC.md R-BOOK-13, a User
//      sending `overbook: true` (403);
//   4. docs/SHARED_CALENDAR_SPEC.md R-BOOK-02, the times for the role (400);
//   5. the Administrator's target, before the lock: the person must hold an accepted link to the
//      path's calendar with the role `user` (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.5),
//      else 404 user_not_found, also for a User of another calendar only. A User books for
//      themself, on the `sub` of their token, whose link the gate has just read;
//   6. under two locks, the calendar's and the one of the person the appointment is for
//      (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.4), on the data read inside the attempt:
//      docs/SHARED_CALENDAR_SPEC.md R-BOOK-03 to R-BOOK-06, R-BOOK-12, R-BOOK-07 (which the
//      Administrator's `overbook` lifts) and R-BOOK-09 (409). The refusal `user_busy` is checked
//      over the person's booked times in every calendar, and answers the same body whether the
//      appointment in the way is in this calendar or in another
//      (docs/MULTI_CALENDAR_ARCHITECTURE.md section 6.2);
//   7. in the transaction (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.3), which writes the two
//      locks, the appointment, its pointer, its event and the person's booked time: a check that
//      the person's link to the calendar is accepted with the role `user`, so that a User removed
//      between the reads and the write is not booked (404 user_not_found, the same answer as 5).
// One log line with the calendar, the appointmentId on success, the lock attempts and, for the
// Administrator, the identifier of the User the appointment is for. Never the note, the body or a
// name (docs/SHARED_CALENDAR_SPEC.md section 14.5 and AC-36). The Administrator's answer names the
// User (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.5): the names of the calendar's Users are
// read once, before the booking is written.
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

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, caller);
  const body = validate(BookBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, caller);

  // The part of docs/SHARED_CALENDAR_SPEC.md R-BOOK-01 that the body and the caller decide: a User
  // books for themself only, and the Administrator names the User.
  const named = body.value.userId;
  if (role === 'user' && named !== undefined && named !== claims.value.sub) {
    return done('forbidden', error(403, 'forbidden', 'A User can book only for themself'), caller);
  }
  if (role === 'admin' && named === undefined) {
    return done('invalid_request', error(400, 'invalid_request', 'Invalid input: userId'), caller);
  }
  // Only the Administrator may go over a type's capacity (docs/SHARED_CALENDAR_SPEC.md R-BOOK-13);
  // `overbook: false` from a User is the same as leaving it out.
  const overbook = body.value.overbook === true;
  if (role === 'user' && overbook) {
    return done('forbidden', error(403, 'forbidden', 'Only the Administrator can book over the capacity'), caller);
  }

  // The times for the role (docs/SHARED_CALENDAR_SPEC.md R-BOOK-02): needs only the body and
  // the zone.
  const times = checkBookingTimes(body.value.start, body.value.end, role, timeZone);
  if ('error' in times) return done('invalid_request', error(400, times.error, times.message!), caller);

  // The User the appointment is for. The Administrator's target must be a User of this calendar:
  // their link is read once, before the lock, so a lock retry need not repeat it.
  const target = { sub: role === 'admin' ? named! : claims.value.sub };
  const targetField = role === 'admin' ? { target: named } : {};
  if (role === 'admin') {
    try {
      const link = await readLink(calendarId, target.sub);
      if (link?.state !== 'accepted' || link.role !== 'user') {
        return done('not_found', error(404, 'user_not_found', 'No user with this identifier'), { ...caller, ...targetField });
      }
    } catch (err) {
      return done('error', error(500, 'internal_error', 'Could not book the appointment'), { ...caller, ...targetField, reason: err });
    }
  }

  // Generated once, outside the lock loop: a retry writes the same ids.
  const booking = {
    appointmentId: ulid(),
    eventId: ulid(),
    userId: target.sub,
    start: times.start,
    end: times.end,
    note: body.value.note ?? null,
    by: entered.actor,
  };
  try {
    // The names of the Administrator's answer are read before the write: a failure of the
    // directory then refuses the request with nothing stored, never after the change is made.
    const names = role === 'admin' ? await usersOfCalendar(calendarId) : null;
    const { result, attempts } = await bookAppointment(calendarId, booking, today, now, (state, settings, personBusy) =>
      checkBooking({ start: times.start, end: times.end, role, userId: target.sub, overbook, settings, state, personBusy, now, today, zone: timeZone }),
    );
    const fields = { ...caller, ...targetField, lockAttempts: attempts };
    if (!result.ok) {
      if (result.error === 'user_not_found') {
        return done('not_found', error(404, 'user_not_found', 'No user with this identifier'), fields);
      }
      return done('conflict', error(409, result.error, result.message!), fields);
    }
    const { appointment, settings } = result.value;
    return done('created', ok(201, toResponse(appointment, cancellableUntilFor(appointment, role, settings), names)), { ...fields, appointmentId: appointment.appointmentId });
  } catch (err) {
    if (err instanceof ConcurrentUpdateError) {
      return done('conflict', error(409, 'concurrent_update', 'The calendar is busy; try again'), {
        ...caller,
        ...targetField,
        lockAttempts: err.attempts,
      });
    }
    return done('error', error(500, 'internal_error', 'Could not book the appointment'), { ...caller, ...targetField, reason: err });
  }
};
