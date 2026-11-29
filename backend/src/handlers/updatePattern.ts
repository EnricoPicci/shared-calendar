import { CalendarIdParam, localDateOf, PatternBody, PatternIdParam } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, ConcurrentUpdateError, updatePattern, type CalendarConfig } from '../lib/calendarDb';
import { checkAvailabilityWrite } from '../lib/calendarRules';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// The status and default text of each refusal (docs/SHARED_CALENDAR_SPEC.md section 11.3): the
// pattern in the path is a 404, and a refusal's own message (overlap, conflict) replaces the
// default text. An update adds no pattern, so limit_reached cannot happen; it is listed because
// the shared check's type names it.
const REFUSALS = {
  pattern_not_found: [404, 'No weekly pattern with this id'],
  type_not_found: [409, 'No availability type with this id'],
  limit_reached: [409, 'The calendar already has the maximum number of weekly patterns'],
  availability_overlap: [409, 'The pattern would overlap other availability'],
  availability_conflict: [409, 'Appointments would fall outside the availability'],
} as const;

// PUT /calendars/{calendarId}/patterns/{patternId} (docs/SHARED_CALENDAR_SPEC.md section 11.1,
// route 9): the Administrator of the calendar the path names, or a super-user. Replaces every field
// of a pattern of that calendar (docs/SHARED_CALENDAR_SPEC.md R-PAT-03) under the calendar lock,
// checked against the calendar as it would be after the write (docs/SHARED_CALENDAR_SPEC.md
// R-AV-01..05). The checks, in this order: the caller's identity (401); the configuration (500);
// the calendar of the path, which must be a calendar's identifier (400 `invalid_request`); the
// gate, which answers a calendar that is not the caller's `404 calendar_not_found` before anything
// else of the request is read; the role (403 `forbidden` for a User); the pattern's identifier in
// the path (400); the body (400). One log line with `calendarId`, the patternId and the lock
// attempts, never the body or the conflicts (docs/SHARED_CALENDAR_SPEC.md section 14.5).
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

  const param = validate(PatternIdParam, { patternId: event.pathParameters?.patternId });
  if (!param.ok) return done('invalid_request', param.response, caller);
  const { patternId } = param.value;

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, { ...caller, patternId });
  const body = validate(PatternBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, { ...caller, patternId });

  const pattern = { patternId, ...body.value };
  try {
    const { result, attempts } = await updatePattern(calendarId, pattern, today, now, (state) =>
      checkAvailabilityWrite({ kind: 'pattern', patternId, pattern }, state, today, now, timeZone),
    );
    const fields = { ...caller, patternId, lockAttempts: attempts };
    if (!result.ok) {
      const [status, message] = REFUSALS[result.error];
      return done(status === 404 ? 'not_found' : 'conflict', error(status, result.error, result.message ?? message, result.conflicts), {
        ...fields,
        ...(result.conflicts && { conflictCount: result.conflicts.length }),
      });
    }
    return done('updated', ok(200, result.value), fields);
  } catch (err) {
    if (err instanceof ConcurrentUpdateError) {
      return done('conflict', error(409, 'concurrent_update', 'The calendar is busy; try again'), {
        ...caller,
        patternId,
        lockAttempts: err.attempts,
      });
    }
    return done('error', error(500, 'internal_error', 'Could not update the pattern'), { ...caller, patternId, reason: err });
  }
};
