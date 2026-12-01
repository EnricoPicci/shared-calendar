import { CalendarIdParam } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { isSuperuser } from '../lib/access';
import { getClaims } from '../lib/auth';
import { acceptLink, calendarConfig, ConcurrentUpdateError, readCalendar, readLink } from '../lib/calendarDb';
import { getPerson, PersonNotFoundError } from '../lib/cognito';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { readMe } from '../lib/me';
import { validate } from '../lib/validation';

// POST /me/invitations/{calendarId}/accept (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 5.2 and
// 9.2): the invited person accepts, and their pending link to the calendar becomes `accepted`.
//
// This handler asks no gate: the caller has no access to the calendar yet. Everything it reads and
// writes is the caller's own link and account, named by the identifier of the token and never by
// anything in the request but the calendar's identifier in the path. The request has no body.
//
// The checks, the first failure deciding: the identity; the calendar's configuration; the path, a
// calendar's identifier (400); a super-user is linked to no calendar and has no invitation to
// answer, and a person with no link to this calendar, or with one that is not pending, or to a
// calendar that is gone or being deleted, has none either: 404 invitation_not_found, said before anything about the details, so that nobody learns
// "details required" about a calendar that never invited them; the account, 404 user_not_found
// when it is gone while its token lives; the first and the last name, 409 details_required while
// one is missing (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.2; the postal address is
// optional and is not asked for), checked before the link is touched, so
// that no Administrator ever sees a person without a name. Then the write, under the person's lock:
// a link that is gone or answered in the meantime, or a calendar that is gone or being deleted, is
// 404 invitation_not_found; a busy lock is 409 concurrent_update. The answer is the person as GET
// /me answers them, the calendar among `calendars` at once. One log line per request
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.5): the caller's identifier, the calendar and the
// outcome, never a detail.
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
  const noInvitation = () => error(404, 'invitation_not_found', 'No invitation to this calendar');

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
  const caller = { userId, calendarId };

  if (isSuperuser(claims.value)) return done('not_found', noInvitation(), caller);

  try {
    const [link, calendar] = await Promise.all([readLink(calendarId, userId), readCalendar(calendarId)]);
    if (link?.state !== 'pending' || calendar?.state !== 'active') return done('not_found', noInvitation(), caller);

    const person = await getPerson(userId);
    if (person.givenName === null || person.familyName === null) {
      return done('details_required', error(409, 'details_required', 'Type your first name and last name before accepting'), caller);
    }

    const { result, attempts } = await acceptLink(calendarId, userId, now);
    if (!result.ok) return done('not_found', noInvitation(), { ...caller, lockAttempts: attempts });
    return done('ok', ok(200, await readMe(claims.value)), { ...caller, lockAttempts: attempts });
  } catch (err) {
    if (err instanceof PersonNotFoundError) return done('not_found', error(404, 'user_not_found', 'No account with this identifier'), caller);
    if (err instanceof ConcurrentUpdateError) {
      return done('conflict', error(409, 'concurrent_update', 'Another change is in progress; try again'), { ...caller, lockAttempts: err.attempts });
    }
    return done('error', error(500, 'internal_error', 'Could not accept the invitation'), { ...caller, reason: err });
  }
};
