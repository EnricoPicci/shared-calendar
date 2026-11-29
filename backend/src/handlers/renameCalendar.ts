import { CalendarIdParam, RenameCalendarBody, type RenameCalendarResponse } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, ConcurrentUpdateError, renameCalendar } from '../lib/calendarDb';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// The name of a failure only, for the log line: a message of DynamoDB's could quote the name the
// request carries.
const nameOf = (err: unknown) => {
  const name = (err as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? name : 'Error';
};

// PUT /calendars/{calendarId} (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 7.1 and 9.1): the
// calendar's Administrator or a super-user gives the calendar a new name, which no other calendar
// may hold, compared without case.
//
// The checks, the first failure deciding: the identity; the calendar's configuration; the path, a
// calendar's identifier; the gate on the calendar of the path, `404 calendar_not_found` for a
// calendar that does not exist, is not the caller's, or is being deleted, whose name nobody may
// change; `403 forbidden` for a User of it; the body, whose name comes out trimmed. Then the
// write: `409 calendar_name_taken` when another calendar holds the name, which tells an
// Administrator that such a calendar exists and nothing else of it; `404 calendar_not_found` for a
// calendar whose deletion was asked since the gate; `409 concurrent_update` when somebody else
// renamed it at the same moment. The same name again answers `200` and writes nothing.
//
// One log line per request (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.5): the caller's
// identifier, the calendar, the role and the outcome; never the name, the old one or the new.
export const handler = async (event: APIGatewayProxyEventV2): Promise<HttpResponse> => {
  const started = Date.now();
  const requestId = event.requestContext?.requestId ?? 'unknown';
  const route = event.routeKey;
  const done = (outcome: string, response: HttpResponse, fields: Record<string, unknown> = {}): HttpResponse => {
    const level = (response.statusCode ?? 500) >= 500 ? 'error' : 'info';
    log(level, { requestId, route, ...fields, outcome, status: response.statusCode, durationMs: Date.now() - started });
    return response;
  };

  const claims = getClaims(event);
  if (!claims.ok) return done('unauthorized', claims.response);
  const userId = claims.value.sub;

  // A broken CalendarTimeZone answers 500 to every request, whoever asks
  // (docs/SHARED_CALENDAR_SPEC.md R-TIME-01).
  try {
    calendarConfig();
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The calendar is not configured'), { userId, reason: err });
  }

  const param = validate(CalendarIdParam, { calendarId: event.pathParameters?.calendarId });
  if (!param.ok) return done('invalid_request', param.response, { userId });
  const { calendarId } = param.value;
  const asker = { userId, calendarId };

  // The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): what the caller is on this calendar.
  const entered = await enterCalendar(calendarId, claims.value);
  if (!entered.ok) return done(entered.outcome, entered.response, { ...asker, ...entered.fields });
  const caller = { ...asker, role: entered.access.role };

  if (entered.role !== 'admin') return done('forbidden', error(403, 'forbidden', 'Not allowed for this account'), caller);

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, caller);
  const body = validate(RenameCalendarBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, caller);

  try {
    const renamed = await renameCalendar(calendarId, body.value.name);
    if (!renamed.ok) {
      if (renamed.error === 'calendar_name_taken') return done('name_taken', error(409, 'calendar_name_taken', 'Another calendar has this name'), caller);
      return done('not_found', error(404, 'calendar_not_found', 'No calendar with this identifier'), caller);
    }
    return done('renamed', ok(200, { calendarId, name: renamed.value.name } satisfies RenameCalendarResponse), caller);
  } catch (err) {
    if (err instanceof ConcurrentUpdateError) return done('conflict', error(409, 'concurrent_update', 'The calendar is busy; try again'), { ...caller, lockAttempts: err.attempts });
    return done('error', error(500, 'internal_error', 'Could not rename the calendar'), { ...caller, reason: nameOf(err) });
  }
};
