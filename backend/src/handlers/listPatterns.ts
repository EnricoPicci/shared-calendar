import type { ListPatternsResponse } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, listPatterns } from '../lib/calendarDb';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { INTERIM_CALENDAR_ID } from '../lib/interimCalendar';

// GET /calendar/patterns (docs/SHARED_CALENDAR_SPEC.md section 11.1, route 7): the calendar's
// Administrator or a super-user only. Every weekly pattern, by weekday, then start. One log line (docs/SHARED_CALENDAR_SPEC.md
// section 14.5).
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

  if (entered.role !== 'admin') return done('forbidden', error(403, 'forbidden', 'Not allowed for this account'), caller);

  let patterns: ListPatternsResponse['patterns'];
  try {
    patterns = await listPatterns(INTERIM_CALENDAR_ID);
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not read the patterns'), { ...caller, reason: err });
  }
  return done('ok', ok(200, { patterns } satisfies ListPatternsResponse), caller);
};
