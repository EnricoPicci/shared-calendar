import type { MailSettings } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { getMailSettings, mailConfig } from '../lib/mailDb';
import { INTERIM_CALENDAR_ID } from '../lib/interimCalendar';

// GET /mail/settings (docs/EMAIL_ARCHITECTURE.md section 9.1): the calendar's Administrator or a
// super-user only. The daily mail's settings, whether it is sent and at which hour, or the defaults
// (switched on, 07:00) until the first save. The checks run in this order, the first failure
// deciding: the identity; the gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1), `404
// calendar_not_found` for a person who is nothing on the calendar, then `403 forbidden` for a User
// of it; the stage, `503 mail_unavailable` unless MAIL_STAGE is `on`, before anything of the mail
// is read; the table's configuration. One log line per request (docs/ARCHITECTURE.md section 11).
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

  // The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): what the caller is on this calendar.
  const entered = await enterCalendar(INTERIM_CALENDAR_ID, claims.value);
  if (!entered.ok) return done(entered.outcome, entered.response, { ...asker, ...entered.fields });
  const caller = { ...asker, role: entered.access.role };

  if (entered.role !== 'admin') return done('forbidden', error(403, 'forbidden', 'Not allowed for this account'), caller);

  if (process.env.MAIL_STAGE !== 'on') return done('mail_unavailable', error(503, 'mail_unavailable', 'E-mail is not available yet'), caller);

  let settings: MailSettings;
  try {
    mailConfig();
    settings = await getMailSettings(INTERIM_CALENDAR_ID);
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not read the mail settings'), { ...caller, reason: err });
  }
  return done('ok', ok(200, settings), caller);
};
