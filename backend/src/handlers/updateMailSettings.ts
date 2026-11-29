import { MailSettingsBody } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { mailConfig, putMailSettings } from '../lib/mailDb';
import { validate } from '../lib/validation';
import { INTERIM_CALENDAR_ID } from '../lib/interimCalendar';

// PUT /mail/settings (docs/EMAIL_ARCHITECTURE.md section 9.1): the calendar's Administrator or a
// super-user only. Saves the daily mail's settings, both values together: whether it is sent, and
// the whole hour, 0 to 23, in the calendar's time zone. The checks run in this order, the first
// failure deciding: the identity; the gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1), `404
// calendar_not_found` for a person who is nothing on the calendar, then `403 forbidden` for a User
// of it; the stage, `503 mail_unavailable` unless MAIL_STAGE is `on`, before anything of the mail
// is read or written; the table's configuration; the body. One log line per request
// (docs/ARCHITECTURE.md section 11), with the two values saved: they are no personal data.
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
  const asker = { userId: claims.value.sub, calendarId: INTERIM_CALENDAR_ID };

  // The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): what the caller is on this calendar.
  const entered = await enterCalendar(INTERIM_CALENDAR_ID, claims.value);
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
    const saved = await putMailSettings(INTERIM_CALENDAR_ID, body.value, caller.userId, now);
    return done('updated', ok(200, saved), { ...caller, ...saved });
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not save the mail settings'), { ...caller, reason: err });
  }
};
