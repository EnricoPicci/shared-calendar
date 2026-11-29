import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { z } from 'zod';
import { error, type HttpResponse, type Outcome } from './http';

// Who asks: the person's identifier, the `sub` of the verified token, and the token's groups, of
// which only `superuser` means something (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1).
export type Claims = {
  sub: string;
  groups: string[];
};

// The context the authorizer (src/handlers/authorizer.ts) attaches to every request it allows.
// API Gateway only carries strings, so the groups arrive as a JSON array string.
const AuthorizerContext = z.object({
  sub: z.string().min(1),
  groups: z.string(),
});
const Groups = z.array(z.string());

// With simple authorizer responses the context sits under requestContext.authorizer.lambda.
type EventWithAuthorizer = APIGatewayProxyEventV2 & {
  requestContext: { authorizer?: { lambda?: unknown } };
};

const unauthorized = (): HttpResponse => error(401, 'unauthorized', 'Missing or invalid identity');

export function getClaims(event: EventWithAuthorizer): Outcome<Claims> {
  const context = AuthorizerContext.safeParse(event.requestContext?.authorizer?.lambda);
  if (!context.success) {
    return { ok: false, response: unauthorized() };
  }
  let groups: unknown;
  try {
    groups = JSON.parse(context.data.groups);
  } catch {
    return { ok: false, response: unauthorized() };
  }
  const parsedGroups = Groups.safeParse(groups);
  if (!parsedGroups.success) {
    return { ok: false, response: unauthorized() };
  }
  return { ok: true, value: { sub: context.data.sub, groups: parsedGroups.data } };
}
