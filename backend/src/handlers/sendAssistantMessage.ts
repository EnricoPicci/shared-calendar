import { AssistantMessageBody, calendarRole } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2, Context } from 'aws-lambda';
import { REFUSALS, type Identity } from '../assistant/conversation';
import { sendMessage } from '../assistant/exchange';
import type { PayerCalendar } from '../lib/calendarAssistant';
import { isSuperuser, resolveAccess } from '../lib/access';
import { getClaims } from '../lib/auth';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { assistantPerson } from '../lib/me';
import { validate } from '../lib/validation';

// POST /assistant/messages (docs/ARCHITECTURE.md section 4): every person with a valid token. A message of the person to the assistant: it is checked, added to the person's conversation, and
// Claude is asked once. One log line per request with the conversation, the outcome of the step,
// the tools it ran, the token counts and the durations, never a text
// (docs/CONVERSATIONAL_ARCHITECTURE.md section 10.1). The core is told how long the function may
// still run, as Lambda's context says it.
//
// The body may name the calendar on the person's screen (docs/MULTI_CALENDAR_ARCHITECTURE.md
// section 9.4). It is asked of the gate: when the calendar is the person's, the core is given its
// name and the person's role in it, for Claude to take when the person names no calendar. When it
// is not, the message is handled exactly as one that names none: the answer neither confirms nor
// denies that such a calendar exists, and nothing of it reaches Claude.
export const handler = async (event: APIGatewayProxyEventV2, context?: Context): Promise<HttpResponse> => {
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

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_request', json.response, caller);
  const body = validate(AssistantMessageBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, caller);

  try {
    // The core is given the message without the calendar: what it may know of the calendar on the
    // screen is in `screen`, and only when the calendar is the person's.
    const { calendarId, ...said } = body.value;
    const access = calendarId === undefined ? null : await resolveAccess(calendarId, claims.value);
    const screen = calendarId !== undefined && access ? { calendarId, name: access.calendar.name, role: calendarRole(access.role) } : null;
    const request = { requestId, remainingMs: context ? () => context.getRemainingTimeInMillis() : null, screen, joined };
    const result = await sendMessage(identity, said, now, request);
    if (result.ok) return done(result.log.outcome, ok(200, result.reply), { ...caller, ...result.log });
    const { status, message } = REFUSALS[result.refusal];
    return done(result.log.outcome, error(status, result.refusal, message), { ...caller, ...result.log });
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The assistant could not handle the message'), { ...caller, reason: err });
  }
};
