import { CalendarIdParam, type AssistantKeyCheckResponse, type AssistantKeyState } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { enterCalendar } from '../lib/access';
import { checkKey } from '../lib/anthropic';
import { assistantKeyStoreConfig, readStoredAssistantKey } from '../lib/assistantKeyStore';
import { getClaims } from '../lib/auth';
import { calendarConfig } from '../lib/calendarDb';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';

// The name of a failure only, for the log line: a message of AWS's or of Anthropic's could quote
// what the request carries.
const nameOf = (err: unknown) => {
  const name = (err as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? name : 'Error';
};

// POST /calendars/{calendarId}/assistant/key/check (docs/CALENDAR_KEYS_ARCHITECTURE.md sections
// 6.3 and 8.1): the calendar's Administrator or a super-user asks whether Anthropic accepts the
// calendar's own key, as the page does when the part "Assistant" of the settings is opened.
// `200 { state }`: `none` when the calendar has no key of its own; `accepted`; `refused`, also
// when the calendar's item names a key that Parameter Store does not hold or will not give;
// `unknown` when Anthropic could not be asked. The check is the list of models, which is not a
// paid request: it says the key is accepted, not that its account has credit. Nothing is written.
//
// The checks, the first failure deciding: the identity; the configuration; the path, a
// calendar's identifier; the gate on the calendar of the path, `404 calendar_not_found` for a
// calendar that does not exist, is not the caller's, or is being deleted; `403 forbidden` for a
// User of it.
//
// One log line per request: the caller's identifier, the calendar, the role, the outcome `ok`
// and the state; when the key could not be read, the failure's name.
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

  if (!entered.access.calendar.assistantKey) return done('ok', ok(200, { state: 'none' } satisfies AssistantKeyCheckResponse), { ...caller, state: 'none' });

  let key: string | null;
  let reason: string | undefined;
  try {
    key = await readStoredAssistantKey(calendarId);
  } catch (err) {
    key = null;
    reason = nameOf(err);
  }
  const state: AssistantKeyState = key === null ? 'refused' : await checkKey(key);
  return done('ok', ok(200, { state } satisfies AssistantKeyCheckResponse), { ...caller, state, ...(key === null && { reason: reason ?? 'key_missing' }) });
};
