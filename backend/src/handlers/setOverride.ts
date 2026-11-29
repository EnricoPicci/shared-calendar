import { CalendarIdParam, DateParam, localDateOf, OverrideBody } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, ConcurrentUpdateError, setOverride, type CalendarConfig } from '../lib/calendarDb';
import { checkAvailabilityWrite } from '../lib/calendarRules';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// The default text of each refusal (docs/SHARED_CALENDAR_SPEC.md section 11.3); a refusal's own
// message (an overlap names the date and both windows, a conflict counts the appointments)
// replaces it. An override is not counted against a limit (at most 10 windows is the body's 400);
// the code is listed because the shared check's type names it.
const REFUSALS = {
  type_not_found: 'No availability type with this id',
  limit_reached: 'A count limit was reached',
  availability_overlap: 'The override would overlap other availability',
  availability_conflict: 'Appointments would fall outside the availability',
} as const;

// PUT /calendars/{calendarId}/overrides/{date} (docs/SHARED_CALENDAR_SPEC.md section 11.1, route
// 11): the Administrator of the calendar the path names, or a super-user, only. Sets or replaces
// the override of a date under that calendar's lock (docs/SHARED_CALENDAR_SPEC.md R-OVR-01,
// R-OVR-02), checked against the rest of the calendar (docs/SHARED_CALENDAR_SPEC.md R-AV-01..05).
// The checks run in this order, the first failure deciding: the identity (401); the calendar's
// configuration (500); the calendar of the path, `400 invalid_request` when it is missing or is
// not a calendar's identifier; the gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1), `404
// calendar_not_found` for a caller with no access to that calendar, before anything else of the
// request is read; `403 forbidden` for a User of it; the date of the path (400); the body (400);
// `date_in_past` (409); then the checks under the lock (409). One log line with the calendar, the
// date and the lock attempts, never the windows or the conflicts (docs/SHARED_CALENDAR_SPEC.md
// section 14.5).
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

  const param = validate(DateParam, { date: event.pathParameters?.date });
  if (!param.ok) return done('invalid_request', param.response, caller);
  const { date } = param.value;

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, { ...caller, date });
  const body = validate(OverrideBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, { ...caller, date });

  // Needs only the path and the clock, so it is answered before the lock: an override cannot be
  // set on a date before today, and today is accepted (docs/SHARED_CALENDAR_SPEC.md R-AV-02).
  if (date < today) {
    return done('conflict', error(409, 'date_in_past', 'The date is in the past'), { ...caller, date });
  }

  const { windows } = body.value;
  const by = entered.actor;
  try {
    const { result, attempts } = await setOverride(calendarId, date, windows, by, today, now, (state) =>
      checkAvailabilityWrite({ kind: 'override', date, windows }, state, today, now, timeZone),
    );
    const fields = { ...caller, date, lockAttempts: attempts };
    if (!result.ok) {
      return done('conflict', error(409, result.error, result.message ?? REFUSALS[result.error], result.conflicts), {
        ...fields,
        ...(result.conflicts && { conflictCount: result.conflicts.length }),
      });
    }
    return done('updated', ok(200, result.value), fields);
  } catch (err) {
    if (err instanceof ConcurrentUpdateError) {
      return done('conflict', error(409, 'concurrent_update', 'The calendar is busy; try again'), {
        ...caller,
        date,
        lockAttempts: err.attempts,
      });
    }
    return done('error', error(500, 'internal_error', 'Could not set the override'), { ...caller, date, reason: err });
  }
};
