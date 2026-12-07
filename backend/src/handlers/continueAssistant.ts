import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { REFUSALS, type Identity } from '../assistant/conversation';
import { continueExchange } from '../assistant/exchange';
import type { PayerCalendar } from '../lib/calendarAssistant';
import { isSuperuser } from '../lib/access';
import { getClaims } from '../lib/auth';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { assistantPerson } from '../lib/me';

// POST /assistant/continue (docs/ARCHITECTURE.md section 4): every person with a valid token. The next step of the person's conversation when one is waiting: after a read, and after a step that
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
  const superuser = isSuperuser(claims.value);

  // The route names no calendar and asks no gate: a conversation is its person's, over all their
  // calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.1). The person's links say which
  // tools they are offered: the Administrator's too for the Administrator of at least one calendar
  // and for a super-user, the User's alone for anyone else. What a tool may do in a calendar is
  // decided by that calendar's own route, at every call.
  // The same read gives the calendars the person joined, among which who pays is chosen
  // (docs/CALENDAR_KEYS_ARCHITECTURE.md section 4).
  let identity: Identity;
  let joined: PayerCalendar[];
  try {
    const person = await assistantPerson(claims.value);
    identity = { sub: claims.value.sub, role: person.role, superuser };
    joined = person.payers;
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not read the calendars'), { userId: claims.value.sub, superuser, reason: err });
  }
  const caller = { userId: identity.sub, superuser, offered: identity.role };

  try {
    const result = await continueExchange(identity, now, { requestId, remainingMs: null, joined });
    if (result.ok) return done(result.log.outcome, ok(200, result.reply), { ...caller, ...result.log });
    const { status, message } = REFUSALS[result.refusal];
    return done(result.log.outcome, error(status, result.refusal, message), { ...caller, ...result.log });
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The assistant could not go on'), { ...caller, reason: err });
  }
};
