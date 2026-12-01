import { CalendarIdParam, type CalendarPrivacyResponse } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { resolveNoticeReader } from '../lib/access';
import { getClaims } from '../lib/auth';
import { calendarConfig, type CalendarRecord } from '../lib/calendarDb';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// GET /calendars/{calendarId}/privacy (docs/GDPR_ANALYSIS.md section 6, G1): the calendar's own
// privacy notice, the text its Administrator typed, or null when it has none. It is read by
// whoever is in the calendar, by a person invited to it who has not answered yet, so that they
// read it before they accept, and by a super-user.
//
// The checks, the first failure deciding: the identity; the calendar's configuration; the path, a
// calendar's identifier; then who asks: `404 calendar_not_found` for a calendar that does not
// exist or is being deleted, and for a person whose invitation was declined or withdrawn or who
// was never invited, so that the answer says nothing of a calendar to who is outside it.
//
// One log line per request: the caller's identifier, the calendar and the outcome; never the
// notice's text.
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

  let calendar: CalendarRecord | null;
  try {
    calendar = await resolveNoticeReader(calendarId, claims.value);
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not read the calendar'), { ...asker, reason: err });
  }
  if (!calendar) return done('not_found', error(404, 'calendar_not_found', 'No calendar with this identifier'), asker);

  return done('ok', ok(200, { calendarId, privacyNotice: calendar.privacyNotice ?? null } satisfies CalendarPrivacyResponse), asker);
};
