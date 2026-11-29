import { CalendarIdParam, localDateOf, MailCalendarBody, type MailCalendarResponse } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { getPerson, PersonNotFoundError } from '../lib/cognito';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { startMailer } from '../lib/lambdaInvoke';
import { log } from '../lib/logger';
import { countMailRequest, mailConfig } from '../lib/mailDb';
import { kindFor } from '../lib/mailerEvent';
import { validate } from '../lib/validation';

// POST /calendars/{calendarId}/mail (docs/EMAIL_ARCHITECTURE.md section 9.1; the Administrator and
// the Users of the calendar the path names, and a super-user): a mail with the appointments
// between two local dates, sent to the asker's own address by the mailer, started in the
// background. The caller's role on the path's calendar decides what is sent, never the body
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.2): the whole calendar for the Administrator or
// a super-user, their own appointments for a User. The mailer is started with the path's calendar,
// the person, the role and the range, and fills the mail with the appointments of that calendar.
//
// The checks, the first failure deciding: the identity (401); the calendar of the path, `400
// invalid_request` when it is missing or is not a calendar's identifier; the gate
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1), `404 calendar_not_found` for a person who is
// nothing on that calendar; the stage, `503 mail_unavailable` unless MAIL_STAGE is `on`, before
// anything of the mail is read or counted; the table's configuration (500); the body (400); the
// account, `404 user_not_found` when it is gone while its token lives, before the mail is counted;
// the count of the local day under a condition, `429 mail_limit_reached` past 5; then the mailer's
// start and `202`. A mail counted whose start then fails stays counted: the person sees the 500
// and has four more that day. One log line (docs/ARCHITECTURE.md section 11) with the caller, the
// calendar, the kind and the range; never an address.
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

  if (process.env.MAIL_STAGE !== 'on') return done('mail_unavailable', error(503, 'mail_unavailable', 'E-mail is not available yet'), caller);

  let timeZone: string;
  try {
    timeZone = mailConfig().timeZone;
  } catch (err) {
    return done('error', error(500, 'internal_error', 'E-mail is not configured'), { ...caller, reason: err });
  }

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, caller);
  const body = validate(MailCalendarBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, caller);
  const { from, to } = body.value;
  const kind = kindFor(entered.role);
  const fields = { ...caller, kind, from, to };

  try {
    // The account is read only to know that it exists: the mailer reads the address itself.
    await getPerson(claims.value.sub);

    const today = localDateOf(now, timeZone);
    if (!(await countMailRequest(claims.value.sub, today, now))) {
      return done('limit_reached', error(429, 'mail_limit_reached', 'No more e-mails can be asked for today'), fields);
    }

    await startMailer({ kind, calendarId, sub: claims.value.sub, role: entered.role, from, to, requestId });
  } catch (err) {
    if (err instanceof PersonNotFoundError) return done('not_found', error(404, 'user_not_found', 'No account with this identifier'), fields);
    return done('error', error(500, 'internal_error', 'Could not ask for the e-mail'), { ...fields, reason: err });
  }
  return done('queued', ok(202, { status: 'queued' } satisfies MailCalendarResponse), fields);
};
