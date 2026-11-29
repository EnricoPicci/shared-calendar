import { CalendarIdParam, TypeBody, TypeIdParam } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, ConcurrentUpdateError, renameType } from '../lib/calendarDb';
import { checkTypeName, typeNameKey } from '../lib/calendarRules';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// The status of each refusal (docs/SHARED_CALENDAR_SPEC.md section 11.3): the type in the path is
// a 404.
const REFUSALS = {
  type_not_found: [404, 'No availability type with this id'],
  type_name_exists: [409, 'A type with this name already exists'],
} as const;

// PUT /calendars/{calendarId}/types/{typeId} (docs/SHARED_CALENDAR_SPEC.md section 11.1, route 5):
// the Administrator of the calendar the path names, or a super-user. Edits a type of that calendar
// under the calendar lock (docs/SHARED_CALENDAR_SPEC.md R-TYPE-02): the name, and the capacity when
// the body has one, else the stored one is kept (docs/SHARED_CALENDAR_SPEC.md R-TYPE-05). A
// capacity lowered below the people already booked cancels nothing (docs/SHARED_CALENDAR_SPEC.md
// decision D28). The checks, in this order: the caller's identity (401); the configuration (500);
// the calendar of the path, which must be a calendar's identifier (400 `invalid_request`); the
// gate, which answers a calendar that is not the caller's `404 calendar_not_found` before anything
// else of the request is read; the role (403 `forbidden` for a User); the type's identifier in the
// path (400); the body (400). One log line with `calendarId`, the typeId and the lock attempts,
// never the body or the name (docs/SHARED_CALENDAR_SPEC.md section 14.5).
export const handler = async (event: APIGatewayProxyEventV2): Promise<HttpResponse> => {
  const started = Date.now();
  // "Now" is read once per request (docs/SHARED_CALENDAR_SPEC.md R-TIME-04).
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
  const caller = { ...asker, role: entered.access.role };

  if (entered.role !== 'admin') return done('forbidden', error(403, 'forbidden', 'Not allowed for this account'), caller);

  const param = validate(TypeIdParam, { typeId: event.pathParameters?.typeId });
  if (!param.ok) return done('invalid_request', param.response, caller);
  const { typeId } = param.value;

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, { ...caller, typeId });
  const body = validate(TypeBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, { ...caller, typeId });
  const { name, capacity } = body.value;

  try {
    const { result, attempts } = await renameType(calendarId, typeId, { name, nameKey: typeNameKey(name), capacity }, now, (types) =>
      checkTypeName(name, types, typeId),
    );
    const fields = { ...caller, typeId, lockAttempts: attempts };
    if (!result.ok) {
      const [status, message] = REFUSALS[result.error];
      return done(status === 404 ? 'not_found' : 'conflict', error(status, result.error, message), fields);
    }
    return done('updated', ok(200, result.value), fields);
  } catch (err) {
    if (err instanceof ConcurrentUpdateError) {
      return done('conflict', error(409, 'concurrent_update', 'The calendar is busy; try again'), {
        ...caller,
        typeId,
        lockAttempts: err.attempts,
      });
    }
    return done('error', error(500, 'internal_error', 'Could not rename the type'), { ...caller, typeId, reason: err });
  }
};
