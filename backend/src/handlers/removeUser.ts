import { CalendarIdParam, PersonId } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { ulid } from 'ulid';
import { endAccountIfUnlinked } from '../lib/accountEnd';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, ConcurrentUpdateError, removeUser } from '../lib/calendarDb';
import { error, noContent, type HttpResponse } from '../lib/http';
import { log, type LogLevel } from '../lib/logger';
import { validate } from '../lib/validation';

// The path: the calendar's identifier and the identifier of the person to remove.
const Path = CalendarIdParam.extend({ userId: PersonId });

// The name of a failure only, for the log line: a message of Cognito's could quote the person's
// address.
const nameOf = (err: unknown) => {
  const name = (err as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? name : 'Error';
};

// DELETE /calendars/{calendarId}/users/{userId} (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 6.3
// and 9.3): the calendar's Administrator or a super-user removes a User from the calendar. The
// person's link is deleted, whatever its state (an invitation not yet answered is withdrawn this
// way), and their appointments not yet ended in this calendar are cancelled with the reason
// `user_removed`. Nothing of the person's other calendars is read or written. Then, when the person
// has no link left to any calendar, their account is ended
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.4); a super-user's never is.
//
// The checks, the first failure deciding: the identity; the calendar's configuration; the path, a
// calendar's identifier and a person's (400); the gate on the calendar of the path, `404
// calendar_not_found` for a calendar that does not exist or is not the caller's; `403 forbidden`
// for a User of it. Then the removal, under the calendar's lock and the person's: `403 forbidden`
// when the link is the Administrator's own, which is never removed; `404 user_not_found` when the
// person has no link to this calendar, the same for a person of another calendar and for nobody; a
// lock busy three times is `409 concurrent_update`, what was written stays and a repeated request
// does the rest.
//
// The answer is `204` with no body, and says nothing of the account: the caller cannot learn
// whether the person had another calendar. For the same reason the log line holds no field about
// the account. One line per request (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.5): the
// caller's identifier, the calendar, the role, the removed person's identifier, the appointments
// cancelled, the lock attempts and the outcome; never an address or a name. When the account could
// not be ended after the removal, the removal stands and the answer is still `204`: the line is
// then a warning with the outcome `account_not_ended` and the failure's name.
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

  const param = validate(Path, { calendarId: event.pathParameters?.calendarId, userId: event.pathParameters?.userId });
  if (!param.ok) return done('invalid_request', param.response, { userId });
  const { calendarId, userId: removedId } = param.value;
  const asker = { userId, calendarId };

  // The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): what the caller is on this calendar.
  const entered = await enterCalendar(calendarId, claims.value);
  if (!entered.ok) return done(entered.outcome, entered.response, { ...asker, ...entered.fields });
  const caller = { ...asker, role: entered.access.role, removedId };

  if (entered.role !== 'admin') return done('forbidden', error(403, 'forbidden', 'Not allowed for this account'), caller);

  let fields: Record<string, unknown>;
  try {
    // The event ids are made by the removal, once per appointment: a lock retry writes the same.
    const removal = await removeUser(calendarId, removedId, entered.actor, now, ulid);
    fields = { ...caller, cancelledCount: removal.cancelledCount, lockAttempts: removal.attempts };
    if (removal.outcome === 'administrator') {
      return done('forbidden', error(403, 'forbidden', 'The Administrator of a calendar cannot be removed from it'), fields);
    }
    if (removal.outcome === 'not_found') {
      return done('not_found', error(404, 'user_not_found', 'No user of this calendar with this identifier'), fields);
    }
  } catch (err) {
    if (err instanceof ConcurrentUpdateError) {
      return done('conflict', error(409, 'concurrent_update', 'The calendar is busy; try again'), { ...caller, lockAttempts: err.attempts });
    }
    return done('error', error(500, 'internal_error', 'Could not remove the user'), { ...caller, reason: nameOf(err) });
  }

  // The person is out of the calendar. What becomes of the account is neither answered nor logged.
  try {
    await endAccountIfUnlinked(removedId);
  } catch (err) {
    return line('warn', 'account_not_ended', noContent(), { ...fields, reason: nameOf(err) });
  }
  return done('removed', noContent(), fields);
};
