import { CalendarIdParam, CalendarPrivacyBody, type CalendarPrivacyResponse } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, setPrivacyNotice } from '../lib/calendarDb';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// The name of a failure only, for the log line: a message of DynamoDB's could quote the text the
// request carries.
const nameOf = (err: unknown) => {
  const name = (err as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? name : 'Error';
};

// PUT /calendars/{calendarId}/privacy (docs/GDPR_ANALYSIS.md section 6, G1): the calendar's
// Administrator or a super-user writes the calendar's own privacy notice, a plain text, or takes
// it away with null.
//
// The checks, the first failure deciding: the identity; the calendar's configuration; the path, a
// calendar's identifier; the gate on the calendar of the path, `404 calendar_not_found` for a
// calendar that does not exist, is not the caller's, or is being deleted; `403 forbidden` for a
// User of it; the body, whose text comes out trimmed. Then the write: `404 calendar_not_found`
// for a calendar whose deletion was asked since the gate.
//
// One log line per request: the caller's identifier, the calendar, the role and the outcome;
// never the notice's text.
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
  // (docs/SHARED_CALENDAR_SPEC.md R-TIME-01).
  try {
    calendarConfig();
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

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, caller);
  const body = validate(CalendarPrivacyBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, caller);
  const { privacyNotice } = body.value;

  try {
    const written = await setPrivacyNotice(calendarId, privacyNotice);
    if (!written) return done('not_found', error(404, 'calendar_not_found', 'No calendar with this identifier'), caller);
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not save the privacy notice'), { ...caller, reason: nameOf(err) });
  }
  return done(privacyNotice === null ? 'removed' : 'saved', ok(200, { calendarId, privacyNotice } satisfies CalendarPrivacyResponse), caller);
};
