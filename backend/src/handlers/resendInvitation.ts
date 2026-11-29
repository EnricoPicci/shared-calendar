import { CalendarIdParam, localDateOf, PersonId, type InvitationResponse } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, readLink } from '../lib/calendarDb';
import { getPerson, PersonNotFoundError, resendCognitoInvitation } from '../lib/cognito';
import { error, ok, type HttpResponse } from '../lib/http';
import { startMailer } from '../lib/lambdaInvoke';
import { log } from '../lib/logger';
import { countInvitation, mailConfig } from '../lib/mailDb';
import { validate } from '../lib/validation';

// The path: the calendar's identifier and the invited person's.
const Path = CalendarIdParam.extend({ userId: PersonId });

// The name of a failure only, for the log line: a message of Cognito's or of Lambda's could quote
// the person's address.
const nameOf = (err: unknown) => {
  const name = (err as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? name : 'Error';
};

// POST /calendars/{calendarId}/users/{userId}/invitation (docs/MULTI_CALENDAR_ARCHITECTURE.md
// sections 5.3 and 9.3): the calendar's Administrator or a super-user sends a pending invitation
// again. A person who has never signed in gets Cognito's invitation again, with a new temporary
// password; any other gets the mailer's mail again. The answer is `202` with the address and
// `pending` in both cases: the caller cannot learn which mail went
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.4).
//
// The checks, the first failure deciding: the identity; the configuration of the calendar and of
// the mail; the path, a calendar's identifier and a person's; the gate on the calendar of the
// path, `404 calendar_not_found` for a calendar that does not exist or is not the caller's; `403
// forbidden` for a User of it; the stage, `503 mail_unavailable` unless MAIL_STAGE is `on`; the
// person's link to the calendar, `404 user_not_found` when there is none or it is not a User's,
// `409 not_pending` when it is accepted or declined; the account, `404 user_not_found` when it is
// gone; the count in the calendar's 20 invitations of the local day, `429
// invitation_limit_reached` past them; then the mail. An invitation counted whose mail then fails
// stays counted, and the caller sees the 500.
//
// One log line per request (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.5): the caller's
// identifier, the calendar, the role, the invited person's identifier and the outcome; never the
// address, and never which of the two mails went.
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
  const userId = claims.value.sub;

  // A broken CalendarTimeZone, or no table for the mail's counts, answers 500 to every request,
  // whoever asks (docs/SHARED_CALENDAR_SPEC.md R-TIME-01).
  let timeZone: string;
  try {
    calendarConfig();
    timeZone = mailConfig().timeZone;
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The calendar is not configured'), { userId, reason: err });
  }

  const param = validate(Path, { calendarId: event.pathParameters?.calendarId, userId: event.pathParameters?.userId });
  if (!param.ok) return done('invalid_request', param.response, { userId });
  const { calendarId, userId: invitedId } = param.value;
  const asker = { userId, calendarId };

  // The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): what the caller is on this calendar.
  const entered = await enterCalendar(calendarId, claims.value);
  if (!entered.ok) return done(entered.outcome, entered.response, { ...asker, ...entered.fields });
  const caller = { ...asker, role: entered.access.role, invitedId };

  if (entered.role !== 'admin') return done('forbidden', error(403, 'forbidden', 'Not allowed for this account'), caller);

  if (process.env.MAIL_STAGE !== 'on') return done('mail_unavailable', error(503, 'mail_unavailable', 'E-mail is not available yet'), caller);

  const noUser = () => done('not_found', error(404, 'user_not_found', 'No user of this calendar with this identifier'), caller);
  try {
    const link = await readLink(calendarId, invitedId);
    if (!link || link.role !== 'user') return noUser();
    if (link.state !== 'pending') return done('not_pending', error(409, 'not_pending', 'The invitation is not pending'), caller);

    const person = await getPerson(invitedId);

    if (!(await countInvitation(calendarId, localDateOf(now, timeZone), now))) {
      return done('limit_reached', error(429, 'invitation_limit_reached', 'No more invitations can be sent today'), caller);
    }

    // Cognito's invitation carries the temporary password a person who has never signed in needs;
    // anybody else has a password of their own and gets the mailer's mail.
    if (person.signedIn) await startMailer({ kind: 'invitation', sub: invitedId, requestId });
    else await resendCognitoInvitation(person.email);

    return done('sent_again', ok(202, { userId: invitedId, email: person.email, status: 'pending' } satisfies InvitationResponse), caller);
  } catch (err) {
    if (err instanceof PersonNotFoundError) return noUser();
    return done('error', error(500, 'internal_error', 'Could not send the invitation again'), { ...caller, reason: nameOf(err) });
  }
};
