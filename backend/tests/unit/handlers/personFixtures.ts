import { AdminGetUserCommand, CognitoIdentityProviderClient, UserNotFoundException } from '@aws-sdk/client-cognito-identity-provider';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { mockClient } from 'aws-sdk-client-mock';

// Shared by the tests of the handlers of a person's own routes, of the list of a calendar's Users
// and of the mail (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 9.2, 9.3 and 11.2): people as
// Cognito holds them, by identifier, and calendars and links as the table stores them
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.2).

export const USER_POOL = 'eu-west-1_TEST';
/**
 * The first calendar of these tests: the lowest identifier a calendar can have, so the first of
 * any list of calendars; the same identifier as `INTERIM_CALENDAR_ID` of src/lib/interimCalendar.ts.
 */
export const INTERIM = '00000000000000000000000000';
export const ADA = '11111111-1111-4111-8111-111111111111';
export const BOB = '22222222-2222-4222-8222-222222222222';
export const CARL = '33333333-3333-4333-8333-333333333333';
export const DORA = '44444444-4444-4444-8444-444444444444';
export const ROOT = '99999999-9999-4999-8999-999999999999';
const INVITED_AT = '2026-11-20T08:00:00.000Z';
const ACCEPTED_AT = '2026-11-21T09:30:00.000Z';

type Item = Record<string, unknown>;

/** A calendar as stored: item CALENDARS / <calendarId>. */
export const calendarItem = (calendarId: string, name: string, administratorId: string, state: 'active' | 'deleting' = 'active'): Item => ({
  PK: 'CALENDARS',
  SK: calendarId,
  name,
  nameKey: name.toLowerCase(),
  state,
  administratorId,
  createdAt: INVITED_AT,
  createdBy: { id: ROOT, role: 'superuser' },
});

/** A link as stored, its two items: by calendar and by person. */
export function linkItems(calendarId: string, personId: string, role: 'admin' | 'user', state: 'pending' | 'accepted' | 'declined', invitedAt = INVITED_AT): Item[] {
  const link = {
    calendarId,
    personId,
    role,
    state,
    invitedAt,
    invitedBy: { id: ROOT, role: 'superuser' },
    acceptedAt: state === 'accepted' ? ACCEPTED_AT : null,
    declinedAt: state === 'declined' ? ACCEPTED_AT : null,
  };
  return [
    { PK: `CAL#${calendarId}#LINK`, SK: personId, ...link },
    { PK: `PERSON#${personId}#LINK`, SK: calendarId, ...link },
  ];
}

/** The moments the links of `linkItems` carry. */
export const LINK_TIMES = { invitedAt: INVITED_AT, acceptedAt: ACCEPTED_AT };

/** What an account holds beside its address: each detail and the language only once typed. */
export type Details = { givenName?: string; familyName?: string; address?: string; locale?: string };

/** An account as AdminGetUser answers it. */
export const account = (id: string, email: string, details: Details = {}) => ({
  Username: id,
  UserCreateDate: new Date('2026-11-01T08:00:00.000Z'),
  UserStatus: 'CONFIRMED' as const,
  UserAttributes: [
    { Name: 'sub', Value: id },
    { Name: 'email', Value: email },
    { Name: 'email_verified', Value: 'true' },
    ...(details.givenName === undefined ? [] : [{ Name: 'given_name', Value: details.givenName }]),
    ...(details.familyName === undefined ? [] : [{ Name: 'family_name', Value: details.familyName }]),
    ...(details.address === undefined ? [] : [{ Name: 'address', Value: details.address }]),
    ...(details.locale === undefined ? [] : [{ Name: 'locale', Value: details.locale }]),
  ],
});

/**
 * The mocked Cognito, read by identifier. `reset` empties it, so that every identifier is an
 * account that does not exist, and sets the pool's variable; `add` puts one account in; `reads`
 * lists the identifiers read, in order.
 */
export function directory() {
  const cognito = mockClient(CognitoIdentityProviderClient);
  const reset = () => {
    cognito.reset();
    cognito.on(AdminGetUserCommand).rejects(new UserNotFoundException({ message: 'User does not exist.', $metadata: {} }));
    vi.stubEnv('USER_POOL_ID', USER_POOL);
  };
  const add = (id: string, email: string, details: Details = {}) => void cognito.on(AdminGetUserCommand, { Username: id }).resolves(account(id, email, details));
  const reads = () => cognito.commandCalls(AdminGetUserCommand).map((call) => call.args[0].input.Username);
  return { cognito, reset, add, reads };
}

/** The event as API Gateway delivers it once the authorizer allowed the request; no caller, no identity. */
export function eventOf(routeKey: string, caller?: { sub: string; groups?: string[] }, rest: { body?: unknown; pathParameters?: Record<string, string> } = {}): APIGatewayProxyEventV2 {
  return {
    routeKey,
    requestContext: { requestId: 'req-1', ...(caller && { authorizer: { lambda: { sub: caller.sub, groups: JSON.stringify(caller.groups ?? []) } } }) },
    ...(rest.pathParameters && { pathParameters: rest.pathParameters }),
    ...(rest.body !== undefined && { body: typeof rest.body === 'string' ? rest.body : JSON.stringify(rest.body), isBase64Encoded: false }),
  } as unknown as APIGatewayProxyEventV2;
}

/** Catches what the handler writes to its log, one parsed line each. */
export function logCapture() {
  let output: string[] = [];
  return {
    start: () => {
      output = [];
      vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
        output.push(String(chunk));
        return true;
      });
    },
    lines: () => output.map((line) => JSON.parse(line) as Record<string, unknown>),
    text: () => output.join(''),
  };
}
