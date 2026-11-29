import { CalendarIdParam, localDateOf, TypeIdParam } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, ConcurrentUpdateError, deleteType, type CalendarConfig } from '../lib/calendarDb';
import { checkTypeDelete } from '../lib/calendarRules';
import { error, noContent, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// The status of each refusal (docs/SHARED_CALENDAR_SPEC.md section 11.3): the type in the path is
// a 404.
const REFUSALS = {
  type_not_found: [404, 'No availability type with this id'],
  type_in_use: [409, 'The type is still used by availability or by appointments that have not ended'],
} as const;

// DELETE /calendars/{calendarId}/types/{typeId} (docs/SHARED_CALENDAR_SPEC.md section 11.1, route
// 6): the Administrator of the calendar the path names, or a super-user. Deletes a type of that
// calendar under the calendar lock unless something current refers to it
// (docs/SHARED_CALENDAR_SPEC.md R-TYPE-03). The checks, in this order: the caller's identity (401);
// the configuration (500); the calendar of the path, which must be a calendar's identifier (400
// `invalid_request`); the gate, which answers a calendar that is not the caller's `404
// calendar_not_found` before anything else of the request is read; the role (403 `forbidden` for a
// User); the type's identifier in the path (400). One log line with `calendarId`, the typeId and
// the lock attempts (docs/SHARED_CALENDAR_SPEC.md section 14.5).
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
  const today = localDateOf(now, config.timeZone);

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

  const param = validate(TypeIdParam, { typeId: event.pathParameters?.typeId });
  if (!param.ok) return done('invalid_request', param.response, caller);
  const { typeId } = param.value;

  try {
    const { result, attempts } = await deleteType(calendarId, typeId, today, now, (refs) => checkTypeDelete(typeId, refs, today, now));
    const fields = { ...caller, typeId, lockAttempts: attempts };
    if (!result.ok) {
      const [status, message] = REFUSALS[result.error];
      return done(status === 404 ? 'not_found' : 'conflict', error(status, result.error, message), fields);
    }
    return done('deleted', noContent(), fields);
  } catch (err) {
    if (err instanceof ConcurrentUpdateError) {
      return done('conflict', error(409, 'concurrent_update', 'The calendar is busy; try again'), {
        ...caller,
        typeId,
        lockAttempts: err.attempts,
      });
    }
    return done('error', error(500, 'internal_error', 'Could not delete the type'), { ...caller, typeId, reason: err });
  }
};
