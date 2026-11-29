import { CalendarIdParam } from '@shared-calendar/shared';
import type { CalendarSettings } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, getSettings } from '../lib/calendarDb';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// GET /calendars/{calendarId}/settings (docs/SHARED_CALENDAR_SPEC.md section 11.1, route 1): the
// Administrator and the Users of the calendar the path names, and a super-user. That calendar's
// settings, or the defaults until the first save (docs/SHARED_CALENDAR_SPEC.md R-SET-01). The
// checks, in this order: the caller's identity (401); the configuration (500); the calendar of the
// path, which must be a calendar's identifier (400 `invalid_request`); the gate, which answers a
// calendar that is not the caller's `404 calendar_not_found` before anything else of the request is
// read. One log line per request, with `calendarId` (docs/SHARED_CALENDAR_SPEC.md section 14.5).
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

  let settings: CalendarSettings;
  try {
    settings = await getSettings(calendarId);
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not read the settings'), { ...caller, reason: err });
  }
  return done('ok', ok(200, settings), caller);
};
