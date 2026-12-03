import { calendarNameKey, CreateCalendarBody, localDateOf, type CalendarSummary } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { ulid } from 'ulid';
import { endAccountIfUnlinked } from '../lib/accountEnd';
import { isSuperuser } from '../lib/access';
import { getClaims } from '../lib/auth';
import { assistantOf } from '../lib/calendarAssistant';
import { calendarConfig, ConcurrentUpdateError, createCalendar, listCalendars } from '../lib/calendarDb';
import { createInvitedPerson, findPersonByEmail, isSuperuserAccount } from '../lib/cognito';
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

// POST /calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 7.1 and 9.1): a super-user makes a
// calendar, with its name and the e-mail address of the person invited as its Administrator. The
// calendar's identifier is made here. The person is invited as a User is
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.1): one procedure for an address with no account
// and for one that has one, and one answer, `201` with the calendar, the address and `pending`,
// which does not say which it was (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.4).
//
// The route names no calendar and asks no gate. The checks, the first failure deciding: the
// identity; the configuration of the calendar and of the mail; the group `superuser` in the token,
// `403 forbidden` for anybody else; the stage, `503 mail_unavailable` unless MAIL_STAGE is `on`,
// before anything is read; the body, whose name comes out trimmed and whose address trimmed and in
// lower case. Then:
// 1. the name is looked for among the calendars, compared without case: `409
//    calendar_name_taken`, before any account is made for a calendar that will not be;
// 2. the address is looked up in Cognito. An account that is a super-user's, a member of the group
//    `superuser`, is `409 administrator_not_allowed`: a super-user cannot accept an invitation, so
//    the calendar would wait for its Administrator for ever. Nothing is counted, made or written,
//    and nobody is mailed. The answer tells the caller, a super-user, nothing they could not read;
// 3. the invitation is counted, the first of the new calendar's 20 of the local day, so that
//    sending it again is bounded by the same count;
// 4. with no account, Cognito makes one and e-mails its own invitation; a failure here answers
//    500 and writes nothing. An account that exists is not touched;
// 5. the calendar, its name and the Administrator's pending link are written in one transaction.
//    A name taken by another request since the first step is `409 calendar_name_taken`; the
//    person's lock busy is `409 concurrent_update`; any other failure `500`. Whenever the calendar
//    was not written, an account made at the fourth step is ended again before the answer, so
//    that no account is left with no calendar: `endAccountIfUnlinked`, which ends nothing while
//    the person holds a link, written meanwhile by another request, and never a super-user's
//    account. An account that could not be ended is a second log line, a warning with the
//    outcome `account_not_ended` and the identifier, and the answer stays what it was;
// 6. for an account that existed, the mailer is started with the kind `invitation`. Should the
//    start fail, the calendar stands and the answer is `201` all the same, with a warning in the
//    log: the super-user can send the invitation again.
//
// One log line per request (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.5): the caller's
// identifier, the new calendar's, the invited person's and the outcome; never the calendar's name
// or the address.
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
  const caller = { userId };

  // A broken CalendarTimeZone, or no table for the mail's counts, answers 500 to every request,
  // whoever asks (docs/SHARED_CALENDAR_SPEC.md R-TIME-01).
  let timeZone: string;
  try {
    calendarConfig();
    timeZone = mailConfig().timeZone;
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The calendar is not configured'), { ...caller, reason: err });
  }

  if (!isSuperuser(claims.value)) return done('forbidden', error(403, 'forbidden', 'Not allowed for this account'), caller);

  if (process.env.MAIL_STAGE !== 'on') return done('mail_unavailable', error(503, 'mail_unavailable', 'E-mail is not available yet'), caller);

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, caller);
  const body = validate(CreateCalendarBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, caller);
  const { name, administratorEmail: email } = body.value;

  const nameTaken = () => error(409, 'calendar_name_taken', 'Another calendar has this name');
  let fields: Record<string, unknown> = caller;
  // The identifier of the account this request made, once it has made one.
  let madeId: string | null = null;
  // Ends the account this request made, when the calendar was not written after all.
  const endMadeAccount = async (): Promise<void> => {
    if (madeId === null) return;
    try {
      await endAccountIfUnlinked(madeId);
    } catch (err) {
      log('warn', { requestId, route, ...caller, invitedId: madeId, outcome: 'account_not_ended', reason: nameOf(err) });
    }
  };
  try {
    const nameKey = calendarNameKey(name);
    if ((await listCalendars()).some((calendar) => calendar.nameKey === nameKey)) return done('name_taken', nameTaken(), fields);

    const known = await findPersonByEmail(email);
    if (known && (await isSuperuserAccount(known.id))) {
      return done('administrator_not_allowed', error(409, 'administrator_not_allowed', 'A super-user cannot be the Administrator of a calendar'), { ...caller, invitedId: known.id });
    }
    const calendarId = ulid();
    fields = { ...caller, calendarId, ...(known && { invitedId: known.id }) };

    // The count of a calendar made a moment ago starts here: it cannot be past its limit.
    await countInvitation(calendarId, localDateOf(now, timeZone), now);

    const invitedId = known?.id ?? (madeId = await createInvitedPerson(email));
    fields = { ...caller, calendarId, invitedId };

    const { result } = await createCalendar({ calendarId, name, administratorId: invitedId, by: { id: userId, role: 'superuser' } }, now);
    if (!result.ok) {
      await endMadeAccount();
      return done('name_taken', nameTaken(), fields);
    }
    // The calendar is written: the account made for it stays, whatever follows.
    madeId = null;
    const calendar = result.value;

    const answer = ok(201, {
      calendarId,
      name: calendar.name,
      state: calendar.state,
      createdAt: calendar.createdAt,
      administrator: { email, status: 'pending' },
      userCount: 0,
      assistant: assistantOf(calendar),
    } satisfies CalendarSummary);
    if (known) {
      try {
        await startMailer({ kind: 'invitation', sub: invitedId, requestId });
      } catch (err) {
        return done('mail_not_started', answer, { ...fields, reason: nameOf(err) }, 'warn');
      }
    }
    return done('created', answer, fields);
  } catch (err) {
    await endMadeAccount();
    if (err instanceof ConcurrentUpdateError) return done('conflict', error(409, 'concurrent_update', 'Another change is in progress; try again'), { ...fields, lockAttempts: err.attempts });
    return done('error', error(500, 'internal_error', 'Could not create the calendar'), { ...fields, reason: nameOf(err) });
  }
};
