import { CalendarIdParam, MailSettingsBody } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { mailConfig, putMailSettings } from '../lib/mailDb';
import { validate } from '../lib/validation';

// PUT /calendars/{calendarId}/mail/settings (docs/EMAIL_ARCHITECTURE.md section 9.1): the
// Administrator of the calendar the path names, or a super-user, only. Saves that calendar's
// settings of the daily mail, both values together: whether it is sent, and the whole hour, 0 to
// 23, in the calendar's time zone. The checks run in this order, the first failure deciding: the
// identity (401); the calendar of the path, `400 invalid_request` when it is missing or is not a
// calendar's identifier; the gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1), `404
// calendar_not_found` for a person who is nothing on that calendar, then `403 forbidden` for a
// User of it; the stage, `503 mail_unavailable` unless MAIL_STAGE is `on`, before anything of the
// mail is read or written; the table's configuration (500); the body (400). One log line per
// request (docs/ARCHITECTURE.md section 11), with the calendar and the two values saved: they are
// no personal data.
export const handler = async (event: APIGatewayProxyEventV2): Promise<HttpResponse> => {
  const started = Date.now();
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

  try {
    mailConfig();
  } catch (err) {
    return done('error', error(500, 'internal_error', 'E-mail is not configured'), { ...caller, reason: err });
  }

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, caller);
  const body = validate(MailSettingsBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, caller);

  try {
    const saved = await putMailSettings(calendarId, body.value, caller.userId, now);
    return done('updated', ok(200, saved), { ...caller, ...saved });
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not save the mail settings'), { ...caller, reason: err });
  }
};
