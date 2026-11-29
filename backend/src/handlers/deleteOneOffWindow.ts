import { CalendarIdParam, localDateOf, WindowIdParam } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, ConcurrentUpdateError, deleteOneOffWindow, type CalendarConfig } from '../lib/calendarDb';
import { checkAvailabilityWrite } from '../lib/calendarRules';
import { error, noContent, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// The status and default text of each refusal (docs/SHARED_CALENDAR_SPEC.md section 11.3). A
// delete brings in no type, adds no window and cannot create an overlap: only window_not_found,
// date_in_past and availability_conflict happen here; the others are listed because the shared
// check's type names them.
const REFUSALS = {
  window_not_found: [404, 'No one-off window with this id'],
  date_in_past: [409, 'The window is dated in the past'],
  type_not_found: [409, 'No availability type with this id'],
  limit_reached: [409, 'A count limit was reached'],
  availability_overlap: [409, 'The change would overlap other availability'],
  availability_conflict: [409, 'Appointments would fall outside the availability'],
} as const;

// DELETE /calendars/{calendarId}/windows/{windowId} (docs/SHARED_CALENDAR_SPEC.md section 11.1,
// route 14): the Administrator of the calendar the path names, or a super-user, only. Removes a
// one-off window under that calendar's lock unless an appointment that has not ended would fall
// outside the availability (docs/SHARED_CALENDAR_SPEC.md R-AV-03). The path names only the
// window's id, so date_in_past (a window dated before today) is known only once the window is
// found, inside the locked attempt. The checks run in this order, the first failure deciding: the
// identity (401); the calendar's configuration (500); the calendar of the path, `400
// invalid_request` when it is missing or is not a calendar's identifier; the gate
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1), `404 calendar_not_found` for a caller with no
// access to that calendar, before anything else of the request is read; `403 forbidden` for a
// User of it; the window's id (400); then the checks under the lock (404, 409). One log line with
// the calendar, the windowId and the lock attempts, never the conflicts
// (docs/SHARED_CALENDAR_SPEC.md section 14.5).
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
  const caller = { ...asker, role: entered.access.role };

  if (entered.role !== 'admin') return done('forbidden', error(403, 'forbidden', 'Not allowed for this account'), caller);

  const param = validate(WindowIdParam, { windowId: event.pathParameters?.windowId });
  if (!param.ok) return done('invalid_request', param.response, caller);
  const { windowId } = param.value;

  try {
    const { result, attempts } = await deleteOneOffWindow(calendarId, windowId, today, now, (state) =>
      checkAvailabilityWrite({ kind: 'one_off', windowId, window: null }, state, today, now, timeZone),
    );
    const fields = { ...caller, windowId, lockAttempts: attempts };
    if (!result.ok) {
      const [status, message] = REFUSALS[result.error];
      return done(status === 404 ? 'not_found' : 'conflict', error(status, result.error, result.message ?? message, result.conflicts), {
        ...fields,
        ...(result.conflicts && { conflictCount: result.conflicts.length }),
      });
    }
    return done('deleted', noContent(), fields);
  } catch (err) {
    if (err instanceof ConcurrentUpdateError) {
      return done('conflict', error(409, 'concurrent_update', 'The calendar is busy; try again'), {
        ...caller,
        windowId,
        lockAttempts: err.attempts,
      });
    }
    return done('error', error(500, 'internal_error', 'Could not delete the window'), { ...caller, windowId, reason: err });
  }
};
