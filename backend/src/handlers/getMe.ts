import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { isSuperuser } from '../lib/access';
import { getClaims } from '../lib/auth';
import { PersonNotFoundError } from '../lib/cognito';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { readMe } from '../lib/me';

// GET /me (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2): every person, about themself. It
// names no calendar, so it asks no gate and answers only what is the caller's own, as `readMe`
// reads it: the address, the three details (each null until typed), whether they are a super-user,
// `calendars` (the accepted links) and `invitations` (the pending ones). No language is answered:
// the page reads it at Cognito (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.2). An account that
// is gone while its token lives is 404 user_not_found. One log line (docs/ARCHITECTURE.md section
// 11) with the caller's identifier and the two counts, never a detail.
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
  const { sub } = claims.value;
  const superuser = isSuperuser(claims.value);
  const caller = { userId: sub, superuser };

  try {
    const me = await readMe(claims.value);
    return done('ok', ok(200, me), { ...caller, calendarCount: me.calendars.length, invitationCount: me.invitations.length });
  } catch (err) {
    if (err instanceof PersonNotFoundError) return done('not_found', error(404, 'user_not_found', 'No account with this identifier'), caller);
    return done('error', error(500, 'internal_error', 'Could not read the details'), { ...caller, reason: err });
  }
};
