import { CalendarIdParam, TypeBody } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { ulid } from 'ulid';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, ConcurrentUpdateError, createType } from '../lib/calendarDb';
import { checkTypeName, typeNameKey } from '../lib/calendarRules';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

const REFUSALS = {
  type_name_exists: 'A type with this name already exists',
  limit_reached: 'The calendar already has the maximum number of types',
} as const;

// POST /calendars/{calendarId}/types (docs/SHARED_CALENDAR_SPEC.md section 11.1, route 4): the
// Administrator of the calendar the path names, or a super-user. Creates a type in that calendar,
// under the calendar lock, with a unique name, at most 20 types (docs/SHARED_CALENDAR_SPEC.md
// R-TYPE-01), and the capacity of the body, 1 when it has none (docs/SHARED_CALENDAR_SPEC.md
// R-TYPE-05). The checks, in this order: the caller's identity (401); the configuration (500); the
// calendar of the path, which must be a calendar's identifier (400 `invalid_request`); the gate,
// which answers a calendar that is not the caller's `404 calendar_not_found` before anything else
// of the request is read; the role (403 `forbidden` for a User); the body (400). One log line with
// `calendarId`, the new typeId and the lock attempts, never the body or the name
// (docs/SHARED_CALENDAR_SPEC.md section 14.5).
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

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, caller);
  const body = validate(TypeBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, caller);
  const { name, capacity } = body.value;

  // Generated once, outside the lock loop: a retry writes the same id.
  const typeId = ulid();
  try {
    const { result, attempts } = await createType(calendarId, { typeId, name, nameKey: typeNameKey(name), capacity }, now, (types) =>
      checkTypeName(name, types),
    );
    const fields = { ...caller, typeId, lockAttempts: attempts };
    if (!result.ok) return done('conflict', error(409, result.error, REFUSALS[result.error]), fields);
    return done('created', ok(201, result.value), fields);
  } catch (err) {
    if (err instanceof ConcurrentUpdateError) {
      return done('conflict', error(409, 'concurrent_update', 'The calendar is busy; try again'), {
        ...caller,
        typeId,
        lockAttempts: err.attempts,
      });
    }
    return done('error', error(500, 'internal_error', 'Could not create the type'), { ...caller, typeId, reason: err });
  }
};
