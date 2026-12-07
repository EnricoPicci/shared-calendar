import type { PersonResponse } from '@shared-calendar/shared';
import type { Session } from '../../../src/services/login.types';

// Shared by the unit tests (not a test file: the unit project selects *.test.ts only).

function b64url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// An unsigned JWT with the given claims: the services decode, never verify
// (docs/FRONTEND_SERVICES.md section 4.5).
export function jwt(claims: Record<string, unknown>): string {
  return `${b64url('{"alg":"RS256"}')}.${b64url(JSON.stringify(claims))}.signature`;
}

export function json(status: number, body: unknown, contentType = 'application/json'): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': contentType } });
}

// A Cognito 200 with the given tokens (docs/FRONTEND_SERVICES.md section 4.1).
export function cognitoTokens(result: Record<string, unknown>): Response {
  return json(200, { AuthenticationResult: { ExpiresIn: 900, TokenType: 'Bearer', ...result }, ChallengeParameters: {} }, 'application/x-amz-json-1.1');
}

export function cognitoError(type: string, message: string): Response {
  return json(400, { __type: type, message }, 'application/x-amz-json-1.1');
}

// A session expiring `minutes` from the (possibly fake) clock.
export function session(over: Partial<Session> = {}, minutes = 15): Session {
  return {
    email: 'alice@example.com',
    accessToken: 'access-token-alice',
    idToken: 'id-token-alice',
    refreshToken: 'refresh-token-alice',
    expiresAt: new Date(Date.now() + minutes * 60_000),
    ...over,
  };
}

// A person as GET /me answers one (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2), named after
// `name`: no detail typed yet and a User of one calendar, unless `over` says otherwise. The
// calendar that pays the assistant outside a calendar is, unless given, the first of the person's
// that has the assistant, and none for a super-user.
export function personOf(name: string, over: Partial<PersonResponse> = {}): PersonResponse {
  const person: Omit<PersonResponse, 'assistantPayer'> = {
    id: `id-${name}`,
    email: `${name}@example.com`,
    givenName: null,
    familyName: null,
    address: null,
    superuser: false,
    calendars: [{ calendarId: 'calendar-1', name: 'Studio', role: 'user', assistant: true, assistantOwnKey: false }],
    invitations: [],
    ...over,
  };
  const payer = person.superuser ? undefined : person.calendars.find((calendar) => calendar.assistant);
  return { assistantPayer: payer?.calendarId ?? null, ...person };
}

// The fetch stub's call `i`: URL and init.
export function call(fetchMock: ReturnType<typeof vi.fn>, i = 0): [string, RequestInit] {
  return fetchMock.mock.calls[i] as [string, RequestInit];
}
