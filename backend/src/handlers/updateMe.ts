import { UpdateMeBody } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { isSuperuser } from '../lib/access';
import { getClaims } from '../lib/auth';
import { PersonNotFoundError, updatePersonDetails } from '../lib/cognito';
import { error, ok, parseJsonBody, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { readMe } from '../lib/me';
import { validate } from '../lib/validation';

// PUT /me (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 4.2 and 9.2): every person, a super-user
// too, stores their own three details: the first name, the last name and the postal address, all
// three, which replace the stored ones. Any other field is refused, so nobody changes an e-mail
// address or a language here. The account written is the one of the token's identifier: nothing in
// the request names a person. The route names no calendar, so it asks no gate.
//
// The checks, the first failure deciding: the identity; the body, a JSON document (400
// invalid_json) with exactly the three details, each by its rule (400 invalid_request); the
// account, 404 user_not_found when it is gone while its token lives. The answer is the person as
// GET /me answers them, read after the write. One log line per request (docs/ARCHITECTURE.md
// section 11): the caller's identifier and the outcome, never a detail.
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
  const caller = { userId: claims.value.sub, superuser: isSuperuser(claims.value) };

  const json = parseJsonBody(event);
  if (!json.ok) return done('invalid_json', json.response, caller);
  const body = validate(UpdateMeBody, json.value);
  if (!body.ok) return done('invalid_request', body.response, caller);

  try {
    await updatePersonDetails(claims.value.sub, body.value);
    return done('ok', ok(200, await readMe(claims.value)), caller);
  } catch (err) {
    if (err instanceof PersonNotFoundError) return done('not_found', error(404, 'user_not_found', 'No account with this identifier'), caller);
    return done('error', error(500, 'internal_error', 'Could not store the details'), { ...caller, reason: err });
  }
};
