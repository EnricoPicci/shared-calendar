import type { CalendarSettings } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, getSettings } from '../lib/calendarDb';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { INTERIM_CALENDAR_ID } from '../lib/interimCalendar';

// GET /calendar/settings (docs/SHARED_CALENDAR_SPEC.md section 11.1, route 1): the calendar's
// Administrator and Users, and a super-user. The settings, or the defaults until the first save (docs/SHARED_CALENDAR_SPEC.md
// R-SET-01). One log line per request (docs/SHARED_CALENDAR_SPEC.md section 14.5).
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
  const asker = { userId: claims.value.sub, calendarId: INTERIM_CALENDAR_ID };

  // A broken CalendarTimeZone answers 500 to every request, whoever asks
  // (docs/SHARED_CALENDAR_SPEC.md R-TIME-01).
  try {
    calendarConfig();
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The calendar is not configured'), { ...asker, reason: err });
  }

  // The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): what the caller is on this calendar.
  const entered = await enterCalendar(INTERIM_CALENDAR_ID, claims.value);
  if (!entered.ok) return done(entered.outcome, entered.response, { ...asker, ...entered.fields });
  const caller = { ...asker, role: entered.access.role };

  let settings: CalendarSettings;
  try {
    settings = await getSettings(INTERIM_CALENDAR_ID);
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not read the settings'), { ...caller, reason: err });
  }
  return done('ok', ok(200, settings), caller);
};
