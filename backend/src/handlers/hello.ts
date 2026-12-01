import { RETENTION, type HelloResponse } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { ulid } from 'ulid';
import { isSuperuser } from '../lib/access';
import { getClaims } from '../lib/auth';
import { getPerson, PersonNotFoundError } from '../lib/cognito';
import { putMessage } from '../lib/db';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';

// POST /hello (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.4): the proof that the chain API,
// authorizer, Lambda, DynamoDB works. It names no calendar and is open to every valid token, so it
// asks no gate. A super-user is answered as the super-user; any other person by their first name,
// read in Cognito, or as a new person while the account holds none. The message is in English for
// everyone. The stored message carries the moment after which the table deletes it, a week after
// it was written (docs/ARCHITECTURE.md section 5.2). An account that is gone while its token lives
// is 404 user_not_found, and nothing is stored. The authorizer logs nothing when it allows a request, so this handler writes the one log
// line per request (docs/ARCHITECTURE.md section 11): the caller's identifier, never the name.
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
  const role: HelloResponse['role'] = isSuperuser(claims.value) ? 'superuser' : 'person';
  const caller = { userId: claims.value.sub, role };

  let message = 'Hello World, the super-user is speaking';
  if (role === 'person') {
    try {
      const { givenName } = await getPerson(claims.value.sub);
      message = givenName === null ? 'Hello World, I am a new person' : `Hello World, I am ${givenName}`;
    } catch (err) {
      if (err instanceof PersonNotFoundError) return done('not_found', error(404, 'user_not_found', 'No account with this identifier'), caller);
      return done('error', error(500, 'internal_error', 'Could not read the details'), { ...caller, reason: err });
    }
  }

  const messageId = ulid();
  const written = new Date();
  const createdAt = written.toISOString();
  const expiresAt = Math.floor(written.getTime() / 1000) + RETENTION.helloDays * 24 * 60 * 60;
  try {
    await putMessage({ messageId, userId: claims.value.sub, role, message, createdAt, expiresAt });
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not store the message'), { ...caller, reason: err });
  }

  return done('created', ok(201, { messageId, role, message, createdAt } satisfies HelloResponse), caller);
};
