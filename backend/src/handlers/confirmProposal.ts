import { Ulid } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2, Context } from 'aws-lambda';
import { confirmProposal } from '../assistant/confirm';
import { REFUSALS } from '../assistant/conversation';
import { assistantCalendar } from '../assistant/tools/calendarPath';
import { enterCalendar, isSuperuser } from '../lib/access';
import { getClaims } from '../lib/auth';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';
import { validate } from '../lib/validation';
import { z } from 'zod';

const ProposalIdParam = z.object({ proposalId: Ulid }).strict();

// POST /assistant/proposals/{proposalId}/confirm (docs/ARCHITECTURE.md section 4): the
// calendar's Administrator and Users, and a super-user. The person pressed the button to confirm the proposal the
// assistant showed: its changes are run, each by the handler of its calendar route with the
// identity of this request, their outcomes are saved, and Claude is asked for the closing words.
// It takes no body and whatever is sent is not read. This is the only function of the assistant
// that can change the calendar (docs/CONVERSATIONAL_ARCHITECTURE.md section 5.5, rule 1). One log
// line per request with the conversation, the proposal's id, the tool, the route's status and the
// duration of each change, the token counts and the durations: never what a change was sent, a
// note, the wording of the proposal or any other text
// (docs/CONVERSATIONAL_ARCHITECTURE.md section 10.1).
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
  // The route names no calendar: the conversation runs on the calendar the assistant works on.
  const asker = { userId: claims.value.sub, calendarId: assistantCalendar() };

  // The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): what the caller is on the calendar.
  // Somebody with no accepted link to it is answered as for a calendar that does not exist.
  const entered = await enterCalendar(asker.calendarId, claims.value);
  if (!entered.ok) return done(entered.outcome, entered.response, { ...asker, ...entered.fields });
  const caller = { ...asker, role: entered.access.role };
  // Who the core works for: a super-user converses as the Administrator.
  const identity = { sub: claims.value.sub, role: entered.role, superuser: isSuperuser(claims.value) };

  const param = validate(ProposalIdParam, { proposalId: event.pathParameters?.proposalId });
  if (!param.ok) return done('invalid_request', param.response, caller);

  try {
    // How long the function may still run: with too little left, the closing words are left to
    // POST /assistant/continue.
    const remainingMs = context ? () => context.getRemainingTimeInMillis() : null;
    const result = await confirmProposal(identity, param.value.proposalId, now, { requestId, remainingMs });
    if (result.ok) return done(result.log.outcome, ok(200, result.reply), { ...caller, ...result.log });
    const { status, message } = REFUSALS[result.refusal];
    return done(result.log.outcome, error(status, result.refusal, message), { ...caller, ...result.log });
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The assistant could not confirm'), { ...caller, reason: err });
  }
};
