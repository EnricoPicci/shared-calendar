import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { showConversation, type Identity } from '../assistant/conversation';
import { isSuperuser } from '../lib/access';
import { getClaims } from '../lib/auth';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { widestRole } from '../lib/me';

// GET /assistant/conversation (docs/ARCHITECTURE.md section 4): every person with a valid token.
// The caller's own conversation with the assistant as a person reads it, or an empty answer when
// there is none. It only reads. One log line per request, never a text of the conversation.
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

  const claims = getClaims(event);
  if (!claims.ok) return done('unauthorized', claims.response);
  const superuser = isSuperuser(claims.value);

  // The route names no calendar and asks no gate: a conversation is its person's, over all their
  // calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.1). The person's links say which
  // tools they are offered: the Administrator's too for the Administrator of at least one calendar
  // and for a super-user, the User's alone for anyone else. What a tool may do in a calendar is
  // decided by that calendar's own route, at every call.
  let identity: Identity;
  try {
    identity = { sub: claims.value.sub, role: await widestRole(claims.value), superuser };
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not read the calendars'), { userId: claims.value.sub, superuser, reason: err });
  }
  const caller = { userId: identity.sub, superuser, offered: identity.role };

  try {
    const result = await showConversation(identity, now);
    return done(result.log.outcome, ok(200, result.reply), { ...caller, ...result.log });
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not read the conversation'), { ...caller, reason: err });
  }
};
