import { CalendarIdParam } from '@shared-calendar/shared';
import type { MailSettings } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';
import { getMailSettings, mailConfig } from '../lib/mailDb';

// GET /calendars/{calendarId}/mail/settings (docs/EMAIL_ARCHITECTURE.md section 9.1): the
// Administrator of the calendar the path names, or a super-user, only. That calendar's settings of
// the daily mail, whether it is sent and at which hour, or the defaults (switched on, 07:00) until
// the first save. The checks run in this order, the first failure deciding: the identity (401);
// the calendar of the path, `400 invalid_request` when it is missing or is not a calendar's
// identifier; the gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1), `404
// calendar_not_found` for a person who is nothing on that calendar, then `403 forbidden` for a
// User of it; the stage, `503 mail_unavailable` unless MAIL_STAGE is `on`, before anything of the
// mail is read; the table's configuration (500). One log line per request, with the calendar
// (docs/ARCHITECTURE.md section 11).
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

  if (process.env.MAIL_STAGE !== 'on') return done('mail_unavailable', error(503, 'mail_unavailable', 'E-mail is not available yet'), caller);

  let settings: MailSettings;
  try {
    mailConfig();
    settings = await getMailSettings(calendarId);
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not read the mail settings'), { ...caller, reason: err });
  }
  return done('ok', ok(200, settings), caller);
};
