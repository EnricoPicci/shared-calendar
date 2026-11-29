import { CalendarIdParam, calendarNameKey, DeleteCalendarBody, type DeleteCalendarResponse } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, markCalendarDeleting } from '../lib/calendarDb';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { startMailer } from '../lib/lambdaInvoke';
import { log, type LogLevel } from '../lib/logger';
import { validate } from '../lib/validation';

// The name of a failure only, for the log line: a message of DynamoDB's or of Lambda's could quote
// what the request carries.
const nameOf = (err: unknown) => {
  const name = (err as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? name : 'Error';
};

// DELETE /calendars/{calendarId} (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 7.2 and 9.1): a
// super-user asks for the deletion of a calendar, with the calendar's name in the body as a
// confirmation typed by hand. The route marks the calendar `deleting` and starts the mailer with
// the kind `closing`; the mailer sends the calendar's appointments to its Administrator and to the
// super-users and then starts the eraser, which deletes what the calendar holds. The route itself
// deletes nothing, and answers `202` at once.
//
// The checks, the first failure deciding: the identity; the calendar's configuration; the path, a
// calendar's identifier; the gate on the calendar of the path, which this handler alone asks to
// let a super-user into a calendar already being deleted: `404 calendar_not_found` for a calendar
// that does not exist or is not the caller's; `403 forbidden` for anybody who is not a super-user,
// the calendar's Administrator too; the stage, `503 mail_unavailable` unless MAIL_STAGE is `on`,
// since without the closing mail there is no deletion; the body, `400 invalid_request` unless it is
// a name; the name, compared with the calendar's without case, as two calendars' names are: `409
// name_mismatch`. Then:
// 1. the calendar is marked `deleting`, in one conditional write; from that write on every other
//    route of the calendar answers `404` to everybody. A calendar erased since the gate is `404`;
// 2. the mailer is started. Should the start fail, the calendar stays `deleting` and the answer is
//    `202` all the same, with a warning in the log, `mail_not_started`: the super-user sees the
//    state in the list of the calendars and asks again.
//
// The request can be repeated: on a calendar already `deleting` it writes nothing and starts the
// mailer again, which sends no second mail and starts the eraser again
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2, step 4).
//
// One log line per request (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.5): the caller's
// identifier, the calendar, the role, whether the calendar was already being deleted, and the
// outcome; never the calendar's name.
export const handler = async (event: APIGatewayProxyEventV2): Promise<HttpResponse> => {
  const started = Date.now();
  const requestId = event.requestContext?.requestId ?? 'unknown';
  const route = event.routeKey;
  const done = (outcome: string, response: HttpResponse, fields: Record<string, unknown> = {}, level?: LogLevel): HttpResponse => {
    log(level ?? ((response.statusCode ?? 500) >= 500 ? 'error' : 'info'), { requestId, route, ...fields, outcome, status: response.statusCode, durationMs: Date.now() - started });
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

  // The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): what the caller is on this
  // calendar, a super-user also on one being deleted.
  const entered = await enterCalendar(calendarId, claims.value, { deleting: true });
  if (!entered.ok) return done(entered.outcome, entered.response, { ...asker, ...entered.fields });
  const caller = { ...asker, role: entered.access.role };

  if (entered.access.role !== 'superuser') return done('forbidden', error(403, 'forbidden', 'Not allowed for this account'), caller);

  if (process.env.MAIL_STAGE !== 'on') return done('mail_unavailable', error(503, 'mail_unavailable', 'E-mail is not available yet'), caller);

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, caller);
  const body = validate(DeleteCalendarBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, caller);

  if (calendarNameKey(body.value.name) !== entered.access.calendar.nameKey) {
    return done('name_mismatch', error(409, 'name_mismatch', 'The name is not the name of this calendar'), caller);
  }

  const fields = { ...caller, alreadyDeleting: entered.access.calendar.state === 'deleting' };
  try {
    if (!(await markCalendarDeleting(calendarId))) return done('not_found', error(404, 'calendar_not_found', 'No calendar with this identifier'), fields);
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not delete the calendar'), { ...fields, reason: nameOf(err) });
  }

  const answer = ok(202, { state: 'deleting' } satisfies DeleteCalendarResponse);
  try {
    await startMailer({ kind: 'closing', calendarId, requestId });
  } catch (err) {
    return done('mail_not_started', answer, { ...fields, reason: nameOf(err) }, 'warn');
  }
  return done('deleting', answer, fields);
};
