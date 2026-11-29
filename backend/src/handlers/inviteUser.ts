import { CalendarIdParam, InviteUserBody, localDateOf, type InvitationResponse } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { endAccountIfUnlinked } from '../lib/accountEnd';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, ConcurrentUpdateError, inviteUser, readLink } from '../lib/calendarDb';
import { createInvitedPerson, findPersonByEmail } from '../lib/cognito';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { startMailer } from '../lib/lambdaInvoke';
import { log, type LogLevel } from '../lib/logger';
import { countInvitation, mailConfig } from '../lib/mailDb';
import { validate } from '../lib/validation';

// The name of a failure only, for the log line: a message of Cognito's or of Lambda's could quote
// the address the request carries.
const nameOf = (err: unknown) => {
  const name = (err as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? name : 'Error';
};

// POST /calendars/{calendarId}/users (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 5.1 and 9.3):
// the calendar's Administrator or a super-user invites a person, by e-mail address, as a User of
// the calendar. One procedure for a person with no account and for one who has one, and one
// answer, `202` with the address and `pending`: the caller cannot learn which it was
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.4).
//
// The checks, the first failure deciding: the identity; the configuration of the calendar and of
// the mail; the path, a calendar's identifier; the gate on the calendar of the path, `404
// calendar_not_found` for a calendar that does not exist or is not the caller's; `403 forbidden`
// for a User of it; the stage, `503 mail_unavailable` unless MAIL_STAGE is `on`, before anything
// is read or counted; the body, whose address comes out trimmed and in lower case. Then:
// 1. the address is looked up in Cognito; an account that has a pending or an accepted link to
//    this calendar, whatever its role, is `409 already_invited`, which reveals nothing: the
//    calendar is the caller's own. A person who declined may be invited again
//    (docs/MULTI_CALENDAR_ARCHITECTURE.md section 3.2);
// 2. the invitation is counted in the calendar's 20 of the local day, `429
//    invitation_limit_reached` past them. An invitation counted that then fails stays counted;
// 3. with no account, Cognito makes one and e-mails its own invitation; a failure here answers
//    500 and writes no link. An account that exists is not touched;
// 4. the link is written, `pending`. One written a moment ago by another request is `409
//    already_invited`; a calendar deleted meanwhile `404`; the person's lock busy `409
//    concurrent_update`; any other failure `500`. Whenever the link was not written, an account
//    made at the third step is ended again before the answer, so that no account is left with no
//    calendar: `endAccountIfUnlinked`, which ends nothing while the person holds a link, written
//    meanwhile by another request, and never a super-user's account. An account that could not
//    be ended is a second log line, a warning with the outcome `account_not_ended` and the
//    identifier, and the answer stays what it was;
// 5. for an account that existed, the mailer is started with the kind `invitation`. Should the
//    start fail, the link stands and the answer is `202` all the same, with a warning in the log:
//    the Administrator can send the invitation again.
//
// One log line per request (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.5): the caller's
// identifier, the calendar, the role, the invited person's identifier and the outcome; never the
// address.
export const handler = async (event: APIGatewayProxyEventV2): Promise<HttpResponse> => {
  const started = Date.now();
  const now = new Date(started).toISOString();
  const requestId = event.requestContext?.requestId ?? 'unknown';
  const route = event.routeKey;
  const done = (outcome: string, response: HttpResponse, fields: Record<string, unknown> = {}, level?: LogLevel): HttpResponse => {
    log(level ?? ((response.statusCode ?? 500) >= 500 ? 'error' : 'info'), { requestId, route, ...fields, outcome, status: response.statusCode, durationMs: Date.now() - started });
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

  const param = validate(CalendarIdParam, { calendarId: event.pathParameters?.calendarId });
  if (!param.ok) return done('invalid_request', param.response, { userId });
  const { calendarId } = param.value;
  const asker = { userId, calendarId };

  // The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): what the caller is on this calendar.
  const entered = await enterCalendar(calendarId, claims.value);
  if (!entered.ok) return done(entered.outcome, entered.response, { ...asker, ...entered.fields });
  const caller = { ...asker, role: entered.access.role };

  if (entered.role !== 'admin') return done('forbidden', error(403, 'forbidden', 'Not allowed for this account'), caller);

  if (process.env.MAIL_STAGE !== 'on') return done('mail_unavailable', error(503, 'mail_unavailable', 'E-mail is not available yet'), caller);

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, caller);
  const body = validate(InviteUserBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, caller);
  const email = body.value.email;

  let fields: Record<string, unknown> = caller;
  // The identifier of the account this request made, once it has made one.
  let madeId: string | null = null;
  // Ends the account this request made, when the link was not written after all.
  const endMadeAccount = async (): Promise<void> => {
    if (madeId === null) return;
    try {
      await endAccountIfUnlinked(madeId);
    } catch (err) {
      log('warn', { requestId, route, ...caller, invitedId: madeId, outcome: 'account_not_ended', reason: nameOf(err) });
    }
  };
  try {
    const known = await findPersonByEmail(email);
    if (known) {
      fields = { ...caller, invitedId: known.id };
      const link = await readLink(calendarId, known.id);
      if (link && link.state !== 'declined') return done('already_invited', error(409, 'already_invited', 'This calendar already has an invitation for this address'), fields);
    }

    if (!(await countInvitation(calendarId, localDateOf(now, timeZone), now))) {
      return done('limit_reached', error(429, 'invitation_limit_reached', 'No more invitations can be sent today'), fields);
    }

    const invitedId = known?.id ?? (madeId = await createInvitedPerson(email));
    fields = { ...caller, invitedId };

    const { result } = await inviteUser(calendarId, invitedId, entered.actor, now);
    if (!result.ok) {
      await endMadeAccount();
      if (result.reason === 'calendar_not_found') return done('not_found', error(404, 'calendar_not_found', 'No calendar with this identifier'), fields);
      // Any other refusal is a link that another request wrote since the read above.
      return done('already_invited', error(409, 'already_invited', 'This calendar already has an invitation for this address'), fields);
    }

    // The link is written: the account made for it stays, whatever follows.
    madeId = null;
    const answer = ok(202, { userId: invitedId, email, status: 'pending' } satisfies InvitationResponse);
    if (known) {
      try {
        await startMailer({ kind: 'invitation', sub: invitedId, requestId });
      } catch (err) {
        return done('mail_not_started', answer, { ...fields, reason: nameOf(err) }, 'warn');
      }
    }
    return done('invited', answer, fields);
  } catch (err) {
    await endMadeAccount();
    if (err instanceof ConcurrentUpdateError) return done('conflict', error(409, 'concurrent_update', 'The calendar is busy; try again'), { ...fields, lockAttempts: err.attempts });
    return done('error', error(500, 'internal_error', 'Could not send the invitation'), { ...fields, reason: nameOf(err) });
  }
};
