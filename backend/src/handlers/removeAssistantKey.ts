import { CalendarIdParam, type CalendarAssistant } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { assistantKeyStoreConfig, removeStoredAssistantKey } from '../lib/assistantKeyStore';
import { getClaims } from '../lib/auth';
import { calendarAssistant } from '../lib/calendarAssistant';
import { calendarConfig, removeAssistantKey } from '../lib/calendarDb';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// The name of a failure only, for the log line: a message of AWS's or of Anthropic's could quote
// what the request carries.
const nameOf = (err: unknown) => {
  const name = (err as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? name : 'Error';
};

// DELETE /calendars/{calendarId}/assistant/key (docs/CALENDAR_KEYS_ARCHITECTURE.md sections 7
// and 8.1): the calendar's Administrator or a super-user removes the calendar's own Anthropic API
// key. `200` with the calendar's assistant also when there was none: the call can be repeated.
//
// The checks, the first failure deciding: the identity; the configuration; the path, a
// calendar's identifier; the gate on the calendar of the path, `404 calendar_not_found` for a
// calendar that does not exist, is not the caller's, or is being deleted; `403 forbidden` for a
// User of it. Then the two writes, in this order, so that the item never names a key that is not
// kept: the item first, then the parameter. A parameter left behind by a failure of the second
// is read by nobody, and a repeated call deletes it.
//
// One log line per request: the caller's identifier, the calendar, the role and the outcome.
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
  const userId = claims.value.sub;

  // A broken CalendarTimeZone answers 500 to every request, whoever asks
  // (docs/SHARED_CALENDAR_SPEC.md R-TIME-01); so does a deployment that names no place for the keys.
  try {
    calendarConfig();
    assistantKeyStoreConfig();
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The calendar is not configured'), { userId, reason: nameOf(err) });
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

  try {
    const written = await removeAssistantKey(calendarId);
    if (!written) return done('not_found', error(404, 'calendar_not_found', 'No calendar with this identifier'), caller);
    await removeStoredAssistantKey(calendarId);
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not remove the key'), { ...caller, reason: nameOf(err) });
  }
  const { calendar } = entered.access;
  const answer = calendarAssistant({ calendarId, globalKeyAllowed: calendar.globalKeyAllowed });
  return done('removed', ok(200, answer satisfies CalendarAssistant), caller);
};
