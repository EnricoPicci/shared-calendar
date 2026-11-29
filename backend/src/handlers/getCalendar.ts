import { addDays, CalendarIdParam, CalendarQuery, toInstant, type CalendarView } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, readCalendarRange, readPersonBusy, type CalendarConfig } from '../lib/calendarDb';
import { usersOfCalendar } from '../lib/calendarPeople';
import { calendarView } from '../lib/calendarRules';
import { error, ok, parseQuery, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// GET /calendars/{calendarId}/view?from&to (docs/SHARED_CALENDAR_SPEC.md section 11.1, route 15):
// the Administrator and the Users of the calendar the path names, and a super-user. The calendar
// view of a date range of at most 31 days, built for the caller's role
// (docs/SHARED_CALENDAR_SPEC.md section 11.6). A read: no lock, no write. The checks, in this
// order: the caller's identity (401); the configuration (500); the calendar of the path, which must
// be a calendar's identifier (400 `invalid_request`); the gate, which answers a calendar that is
// not the caller's `404 calendar_not_found` before anything else of the request is read; the query
// (400). A User's view also holds `busyElsewhere`, the caller's own booked times in other calendars
// inside the range, as a start and an end and nothing else (docs/MULTI_CALENDAR_ARCHITECTURE.md
// section 6.2): they are read by the identifier of the token, never by anything in the request.
// For the Administrator and a super-user nothing of the person is read and the list is empty: an
// Administrator learns nothing of any other calendar. One log line with `calendarId`, `from` and `to`, never the appointments, another User's
// name or a note (docs/SHARED_CALENDAR_SPEC.md sections 14.5 and 17).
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
  const person = { userId: claims.value.sub };

  // A broken CalendarTimeZone answers 500 to every request, whoever asks
  // (docs/SHARED_CALENDAR_SPEC.md R-TIME-01).
  let config: CalendarConfig;
  try {
    config = calendarConfig();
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
  // The role the calendar's rules check the caller by: a super-user as the Administrator.
  const { role } = entered;
  const caller = { ...asker, role: entered.access.role };

  const query = validate(CalendarQuery, parseQuery(event));
  if (!query.ok) return done('invalid_request', query.response, caller);
  const { from, to } = query.value;

  let view: CalendarView;
  try {
    // The instants the view covers, as the range's own read takes them: from the local midnight of
    // `from` to the local midnight after `to`, the end left out.
    const rangeStart = toInstant(from, '00:00', config.timeZone);
    const rangeEnd = toInstant(addDays(to, 1), '00:00', config.timeZone);
    const [range, names, personBusy] = await Promise.all([
      readCalendarRange(calendarId, from, to),
      role === 'admin' ? usersOfCalendar(calendarId) : null,
      role === 'user' ? readPersonBusy(claims.value.sub, rangeStart, rangeEnd) : [],
    ]);
    // The booked times of this calendar are the view's own appointments: only the others go in.
    const busyElsewhere = personBusy.filter((busy) => busy.calendarId !== calendarId);
    view = calendarView({ from, to, now, zone: config.timeZone, role, callerSub: claims.value.sub, names, busyElsewhere, ...range });
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not read the calendar'), { ...caller, from, to, reason: err });
  }
  return done('ok', ok(200, view), { ...caller, from, to });
};
