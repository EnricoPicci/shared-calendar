import { CalendarQuery, type CalendarView } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, readCalendarRange, type CalendarConfig } from '../lib/calendarDb';
import { usersOfCalendar } from '../lib/calendarPeople';
import { calendarView } from '../lib/calendarRules';
import { error, ok, parseQuery, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';
import { INTERIM_CALENDAR_ID } from '../lib/interimCalendar';

// GET /calendar?from&to (docs/SHARED_CALENDAR_SPEC.md section 11.1, route 15): the calendar's Administrator
// and Users, and a super-user. The calendar view of a date range of at most 31 days, built for the caller's role
// (docs/SHARED_CALENDAR_SPEC.md section 11.6). A read: no lock, no write. One log line with `from`
// and `to`, never the appointments, another User's name or a note (docs/SHARED_CALENDAR_SPEC.md
// sections 14.5 and 17).
export const handler = async (event: APIGatewayProxyEventV2): Promise<HttpResponse> => {
  const started = Date.now();
  // "Now" is read once per request (docs/SHARED_CALENDAR_SPEC.md R-TIME-04): the view's
  // generatedAt, and what its slots compare with.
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
  const asker = { userId: claims.value.sub, calendarId: INTERIM_CALENDAR_ID };

  // A broken CalendarTimeZone answers 500 to every request, whoever asks
  // (docs/SHARED_CALENDAR_SPEC.md R-TIME-01).
  let config: CalendarConfig;
  try {
    config = calendarConfig();
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The calendar is not configured'), { ...asker, reason: err });
  }

  // The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): what the caller is on this calendar.
  const entered = await enterCalendar(INTERIM_CALENDAR_ID, claims.value);
  if (!entered.ok) return done(entered.outcome, entered.response, { ...asker, ...entered.fields });
  // The role the calendar's rules check the caller by: a super-user as the Administrator.
  const { role } = entered;
  const caller = { ...asker, role: entered.access.role };

  const query = validate(CalendarQuery, parseQuery(event));
  if (!query.ok) return done('invalid_request', query.response, caller);
  const { from, to } = query.value;

  let view: CalendarView;
  try {
    const [range, names] = await Promise.all([readCalendarRange(INTERIM_CALENDAR_ID, from, to), role === 'admin' ? usersOfCalendar(INTERIM_CALENDAR_ID) : null]);
    view = calendarView({ from, to, now, zone: config.timeZone, role, callerSub: claims.value.sub, names, ...range });
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not read the calendar'), { ...caller, from, to, reason: err });
  }
  return done('ok', ok(200, view), { ...caller, from, to });
};
