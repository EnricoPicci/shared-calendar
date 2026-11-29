import { CalendarIdParam } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { ulid } from 'ulid';
import { endAccountIfUnlinked } from '../lib/accountEnd';
import { isSuperuser } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, ConcurrentUpdateError, readCalendar, removeUser } from '../lib/calendarDb';
import { PersonNotFoundError } from '../lib/cognito';
import { error, noContent, ok, type HttpResponse } from '../lib/http';
import { log, type LogLevel } from '../lib/logger';
import { readMe } from '../lib/me';
import { validate } from '../lib/validation';

// The name of a failure only, for the log line: a message of Cognito's could quote the person's
// address.
const nameOf = (err: unknown) => {
  const name = (err as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? name : 'Error';
};

// DELETE /me/calendars/{calendarId} (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 6.3 and 9.2): a
// User leaves a calendar. Their link is deleted and their appointments not yet ended in that
// calendar are cancelled with the reason `user_removed`; their other calendars are untouched. A
// link of theirs that is pending or declined is removed by this route too: it is their own.
//
// This handler asks no gate, as the two routes of an invitation: it acts only on the link and the
// appointments of the caller, named by the identifier of the token and never by anything in the
// request but the calendar's identifier in the path. The request has no body.
//
// The checks, the first failure deciding: the identity; the calendar's configuration; the path, a
// calendar's identifier (400); a super-user is linked to no calendar and has none to leave: `404
// calendar_not_found`, the gate's answer; a calendar that does not exist or is being deleted
// answers the same, with nothing removed: what a calendar being deleted holds is the eraser's to
// remove (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2). Then the removal, under the calendar's
// lock and the person's: `403 forbidden` when the caller is the calendar's Administrator, whose link is never
// removed; `404 calendar_not_found` when the caller has no link to the calendar, the same for a
// calendar that does not exist; a lock busy three times is `409 concurrent_update`, what was
// written stays and a repeated request does the rest.
//
// Then, when the person has no link left to any calendar, their account is ended
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.4). While the account stays the answer is `200`,
// the person as GET /me answers them, the calendar gone from their lists. Once the account is
// ended there is nobody left to describe, and the answer is `204` with no body. When the account
// could not be ended, the leaving stands and the answer is the `200`, with a warning in the log:
// outcome `account_not_ended` and the failure's name.
//
// One log line per request (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.5): the caller's
// identifier, the calendar, the appointments cancelled, the lock attempts and the outcome; never
// an address or a name.
export const handler = async (event: APIGatewayProxyEventV2): Promise<HttpResponse> => {
  const started = Date.now();
  const now = new Date(started).toISOString();
  const requestId = event.requestContext?.requestId ?? 'unknown';
  const route = event.routeKey;
  const line = (level: LogLevel, outcome: string, response: HttpResponse, fields: Record<string, unknown>): HttpResponse => {
    log(level, { requestId, route, ...fields, outcome, status: response.statusCode, durationMs: Date.now() - started });
    return response;
  };
  const done = (outcome: string, response: HttpResponse, fields: Record<string, unknown> = {}): HttpResponse =>
    line((response.statusCode ?? 500) >= 500 ? 'error' : 'info', outcome, response, fields);
  // The gate's answer to a caller with no access (src/lib/access.ts), word for word.
  const noCalendar = () => error(404, 'calendar_not_found', 'No calendar with this identifier');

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

  if (isSuperuser(claims.value)) return done('not_found', noCalendar(), caller);

  let fields: Record<string, unknown>;
  try {
    if ((await readCalendar(calendarId))?.state !== 'active') return done('not_found', noCalendar(), { ...caller, cancelledCount: 0 });
    // The person removed is the caller, and so is who removes: both are the token's identifier.
    const removal = await removeUser(calendarId, userId, { id: userId, role: 'user' }, now, ulid);
    fields = { ...caller, cancelledCount: removal.cancelledCount, lockAttempts: removal.attempts };
    if (removal.outcome === 'administrator') {
      return done('forbidden', error(403, 'forbidden', 'The Administrator of a calendar cannot leave it'), fields);
    }
    if (removal.outcome === 'not_found') return done('not_found', noCalendar(), fields);
  } catch (err) {
    if (err instanceof ConcurrentUpdateError) {
      return done('conflict', error(409, 'concurrent_update', 'The calendar is busy; try again'), { ...caller, lockAttempts: err.attempts });
    }
    return done('error', error(500, 'internal_error', 'Could not leave the calendar'), { ...caller, reason: nameOf(err) });
  }

  // The caller is out of the calendar. An account that could not be ended stays, and is answered.
  let level: LogLevel = 'info';
  let outcome = 'left';
  try {
    const account = await endAccountIfUnlinked(userId);
    if (account === 'deleted' || account === 'gone') return done(outcome, noContent(), fields);
  } catch (err) {
    level = 'warn';
    outcome = 'account_not_ended';
    fields = { ...fields, reason: nameOf(err) };
  }

  try {
    return line(level, outcome, ok(200, await readMe(claims.value)), fields);
  } catch (err) {
    // An account that went in the meantime: as one ended here, there is nobody to describe.
    if (err instanceof PersonNotFoundError) return line(level, outcome, noContent(), fields);
    return done('error', error(500, 'internal_error', 'Could not read the account'), { ...fields, reason: nameOf(err) });
  }
};
