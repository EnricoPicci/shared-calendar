import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { REFUSALS } from '../assistant/conversation';
import { continueExchange } from '../assistant/exchange';
import { assistantCalendar } from '../assistant/tools/calendarPath';
import { enterCalendar, isSuperuser } from '../lib/access';
import { getClaims } from '../lib/auth';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';

// POST /assistant/continue (docs/ARCHITECTURE.md section 4): the calendar's Administrator and
// Users, and a super-user. The next step of the person's conversation when one is waiting: after a read, and after a step that
// Claude could not be asked for. It takes no body and whatever is sent is not read. One log line
// per request with the conversation, the outcome of the step, the tools it ran, the token counts
// and the durations, never a text (docs/CONVERSATIONAL_ARCHITECTURE.md section 10.1).
export const handler = async (event: APIGatewayProxyEventV2): Promise<HttpResponse> => {
  const started = Date.now();
  // "Now" is read once per request.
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
  // The route names no calendar: the conversation runs on the calendar the assistant works on.
  const asker = { userId: claims.value.sub, calendarId: assistantCalendar() };

  // The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): what the caller is on the calendar.
  // Somebody with no accepted link to it is answered as for a calendar that does not exist.
  const entered = await enterCalendar(asker.calendarId, claims.value);
  if (!entered.ok) return done(entered.outcome, entered.response, { ...asker, ...entered.fields });
  const caller = { ...asker, role: entered.access.role };
  // Who the core works for: a super-user converses as the Administrator.
  const identity = { sub: claims.value.sub, role: entered.role, superuser: isSuperuser(claims.value) };

  try {
    const result = await continueExchange(identity, now, { requestId, remainingMs: null });
    if (result.ok) return done(result.log.outcome, ok(200, result.reply), { ...caller, ...result.log });
    const { status, message } = REFUSALS[result.refusal];
    return done(result.log.outcome, error(status, result.refusal, message), { ...caller, ...result.log });
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The assistant could not go on'), { ...caller, reason: err });
  }
};
