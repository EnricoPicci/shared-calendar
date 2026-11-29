import { readFileSync } from 'node:fs';
import { firstValueFrom, type Observable } from 'rxjs';
import { filter, skip } from 'rxjs/operators';
import { calendarPath, type ApiConfig } from '../../src/services/api';
import type { ChangePasswordConfig } from '../../src/services/change-password.types';
import type { CognitoConfig } from '../../src/services/cognito';
import { LoginService } from '../../src/services/login.service';
import type { LoginResult, Session } from '../../src/services/login.types';
import { SessionStore } from '../../src/services/session.store';

// The back end's local stack (docs/FRONTEND_SERVICES.md section 14): cognito-local on 9229, the
// API of `npm run local:api -w backend` on 3000, and DynamoDB Local on DYNAMODB_PORT (8000 unless
// set), where a throw-away person's link to a calendar is written. A helper, not a test file.
// Tests may use Node's fs; the services may not (they receive the client id by injection).

const ENV_FILE = new URL('../../../backend/env.local.json', import.meta.url);
const DYNAMODB_URL = `http://localhost:${process.env.DYNAMODB_PORT ?? '8000'}/`;

export const API: ApiConfig = { apiUrl: 'http://127.0.0.1:3000' };

// The first of the two calendars the local stack seeds (backend/scripts/local-seed.sh): its
// Administrator is `admin`, and `alice` is one of its Users. Most journeys of the page work in it alone.
export const CALENDAR = { id: '00000000000000000000000000', name: 'Studio Ada' };
// The second seeded calendar: its Administrator is `bruno`, and `alice` is one of its Users too.
// The journeys of a person in two calendars reach it.
export const SECOND_CALENDAR = { id: '00000000000000000000000001', name: 'Studio Bruno' };

function localEnv(): { CLIENT_ID: string; USER_POOL_ID: string } {
  return (JSON.parse(readFileSync(ENV_FILE, 'utf8')) as { AuthorizerFunction: { CLIENT_ID: string; USER_POOL_ID: string } }).AuthorizerFunction;
}

export function cognito(): CognitoConfig {
  return { cognitoUrl: 'http://localhost:9229/', clientId: localEnv().CLIENT_ID };
}

// The change of one's own password against the local stack: the sign-out everywhere is skipped,
// since the Cognito emulator does not implement GlobalSignOut (docs/ARCHITECTURE.md section 8).
export function changePasswordConfig(): ChangePasswordConfig {
  return { cognitoUrl: cognito().cognitoUrl, skipGlobalSignOut: true };
}

// The seeded people the journeys sign in as, each by their e-mail address: a User of both
// calendars, the Administrator of each, and the super-user, who is linked to no calendar.
export const ADDRESSES = { alice: 'alice@example.com', admin: 'admin@example.com', bruno: 'bruno@example.com', superuser: 'superuser@example.com' };
export const PASSWORDS = { alice: 'Alice-Local-Pass-1!', admin: 'Admin-Local-Pass-1!', bruno: 'Bruno-Local-Pass-1!', superuser: 'Super-Local-Pass-1!' };
// The Administrator of each seeded calendar, by the key of ADDRESSES.
const ADMINISTRATORS = [
  { who: 'admin', calendar: CALENDAR },
  { who: 'bruno', calendar: SECOND_CALENDAR },
] as const;

// One of the administrator's calls on cognito-local, which takes them unsigned, so a plain request
// does it. Returns the HTTP status and the body; a password goes into the body and nowhere else.
async function cognitoAdmin(action: string, body: Record<string, unknown>): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await fetch(cognito().cognitoUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-amz-json-1.1', 'X-Amz-Target': `AWSCognitoIdentityProviderService.${action}` },
    body: JSON.stringify({ UserPoolId: localEnv().USER_POOL_ID, ...body }),
  });
  return { status: response.status, body: (await response.json().catch(() => ({}))) as Record<string, unknown> };
}

async function setPassword(username: string, password: string, permanent: boolean): Promise<void> {
  const { status } = await cognitoAdmin('AdminSetUserPassword', { Username: username, Password: password, Permanent: permanent });
  if (status !== 200) throw new Error(`could not give ${username} a password: ${status}`);
}

// Gives an account a temporary password, as an invitation does (docs/EMAIL_ARCHITECTURE.md
// section 14.1): Permanent false, so that its next sign-in gets the challenge
// NEW_PASSWORD_REQUIRED. The invitation's own temporary password is printed in cognito-local's
// log, which a journey does not read. `username` is the account's address or its identifier.
export async function setTemporaryPassword(username: string, password: string): Promise<void> {
  await setPassword(username, password, false);
}

// The password the journeys give a throw-away person, a test value of the project.
export const THROWAWAY_PASSWORD = 'Throwaway-Local-Pass-1!';

// Sets the permanent password of an account, as the person's own first sign-in would end, and the
// account becomes active. Returns the password, for signIn.
export async function setPermanentPassword(username: string, password: string = THROWAWAY_PASSWORD): Promise<string> {
  await setPassword(username, password, true);
  return password;
}

// ── Throw-away people ─────────────────────────────────────────────────────────────────────────
// A journey that needs a person of its own makes one straight in the emulators, as the back end's
// journeys do: an invitation through the API would count among the 20 a calendar sends in a day
// (docs/ARCHITECTURE.md section 4, "Inviting a User"), and a few runs would use them up. Only the
// journeys whose story is an invitation send one.

// The address of a throw-away person: at example.com, a domain kept for examples, so no mail
// could ever reach a real person.
export function addressOf(name: string): string {
  return `${name.toLowerCase()}@example.com`;
}

// The identifier of the account of an address, the `sub` of its tokens; undefined when there is none.
export async function idOf(email: string): Promise<string | undefined> {
  const { status, body } = await cognitoAdmin('AdminGetUser', { Username: email });
  if (status === 200 && typeof body.Username === 'string') return body.Username;
  if (body.__type === 'UserNotFoundException') return undefined;
  throw new Error(`could not look ${email} up: ${status}`);
}

// One PutItem on the local `calendar` table. DynamoDB Local checks no signature, but wants the
// header in the shape of one. The address is this machine's by construction.
async function putCalendarItem(item: Record<string, unknown>): Promise<void> {
  const response = await fetch(DYNAMODB_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.0',
      'X-Amz-Target': 'DynamoDB_20120810.PutItem',
      Authorization: 'AWS4-HMAC-SHA256 Credential=local/20260101/eu-west-1/dynamodb/aws4_request, SignedHeaders=host, Signature=0',
    },
    body: JSON.stringify({ TableName: 'calendar', Item: item }),
  });
  if (response.status !== 200) throw new Error(`DynamoDB Local answered ${response.status} on ${DYNAMODB_URL}: is DYNAMODB_PORT the port of npm run local:up -w backend?`);
}

// Writes a person's accepted link, of the role `user`, to a calendar, as
// backend/src/lib/calendarDb.ts stores it: twice, by calendar and by person. For a throw-away
// person only.
export async function putLink(calendarId: string, personId: string): Promise<void> {
  const at = { S: '2026-01-01T00:00:00.000Z' };
  const link = {
    calendarId: { S: calendarId },
    personId: { S: personId },
    role: { S: 'user' },
    state: { S: 'accepted' },
    invitedAt: at,
    invitedBy: { M: { id: { S: (await idOf(ADDRESSES.admin)) ?? 'nobody' }, role: { S: 'admin' } } },
    acceptedAt: at,
    declinedAt: { NULL: true },
  };
  await putCalendarItem({ PK: { S: `CAL#${calendarId}#LINK` }, SK: { S: personId }, ...link });
  await putCalendarItem({ PK: { S: `PERSON#${personId}#LINK` }, SK: { S: calendarId }, ...link });
}

export type MadePerson = { id: string; email: string; password: string };

// Makes a throw-away person straight in the emulators: an account at cognito-local, with its
// address verified, the three details and a permanent password, and an accepted link as a User
// of the calendar given (the first seeded one unless said; `null` for an account in no
// calendar). Returns the identifier, the address and the password, for signIn.
export async function createPerson(name: string, calendarId: string | null = CALENDAR.id): Promise<MadePerson> {
  const email = addressOf(name);
  const made = await cognitoAdmin('AdminCreateUser', {
    Username: email,
    MessageAction: 'SUPPRESS',
    UserAttributes: [
      { Name: 'email', Value: email },
      { Name: 'email_verified', Value: 'true' },
      { Name: 'given_name', Value: 'Throw' },
      { Name: 'family_name', Value: `Away ${name}` },
      { Name: 'address', Value: 'Via di Prova 1\n00100 Roma' },
    ],
  });
  const id = (made.body.User as { Username?: unknown } | undefined)?.Username;
  if (made.status !== 200 || typeof id !== 'string') throw new Error(`could not make the throw-away person ${name}: ${made.status}`);
  const password = await setPermanentPassword(id);
  if (calendarId !== null) await putLink(calendarId, id);
  return { id, email, password };
}

// Removes a throw-away person, what an earlier, interrupted run left included. First from each of
// the two seeded calendars, as that calendar's Administrator, through
// DELETE /calendars/{calendarId}/users/{userId}: the route cancels the person's appointments to
// come in that calendar, deletes the link, whatever its state, and ends an account left with no
// link (docs/ARCHITECTURE.md section 4, "Removing a User, leaving a calendar"). Then an account
// that is still there, having been in no calendar, is deleted at cognito-local. Never call it for
// a seeded person.
export async function removePerson(name: string): Promise<void> {
  const id = await idOf(addressOf(name));
  if (id === undefined) return;
  for (const { who, calendar } of ADMINISTRATORS) {
    const administrator = await signedIn(who);
    const session = await current(administrator);
    administrator.clear(); // stops the expiry timer
    const response = await fetch(`${API.apiUrl}${calendarPath(calendar.id, `/users/${id}`)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${session?.accessToken}` } });
    const error = response.status === 204 ? undefined : ((await response.json().catch(() => ({}))) as { error?: unknown }).error;
    if (response.status !== 204 && error !== 'user_not_found') throw new Error(`could not remove ${name} from ${calendar.name}: ${response.status} ${String(error)}`);
  }
  if ((await idOf(addressOf(name))) === undefined) return;
  const { status } = await cognitoAdmin('AdminDeleteUser', { Username: id });
  if (status !== 200) throw new Error(`could not delete the account of ${name}: ${status}`);
}

// A real LoginService fills the given store, signing in by e-mail address; subscribe first, then call, then wait for the one
// outcome. Checks that the state machine ends on the same object as the result stream.
export async function signIn(email: string, password: string, store = new SessionStore()): Promise<{ result: LoginResult; store: SessionStore }> {
  const service = new LoginService({ ...cognito(), ...API }, store);
  const outcome = firstValueFrom(service.loginResult$);
  const state = firstValueFrom(service.loginState$.pipe(skip(1), filter((s) => s.status !== 'pending')));
  service.login(email, password);
  const [result, finalState] = await Promise.all([outcome, state]);
  expect(finalState).toBe(result);
  return { result, store };
}

// The store's current value (BehaviorSubject: emits at once).
export function current(store: SessionStore): Promise<Session | null> {
  return firstValueFrom(store.session$);
}

// Signs a seeded person in and returns the store, failing the test if the login did not succeed.
export async function signedIn(who: keyof typeof PASSWORDS): Promise<SessionStore> {
  const { result, store } = await signIn(ADDRESSES[who], PASSWORDS[who]);
  if (result.status !== 'success') throw new Error(`${who} could not sign in: ${result.status === 'failure' ? result.reason : ''}`);
  return store;
}

// Subscribe first, then call, then wait for the one new outcome (the ReplaySubject replays the
// previous one at once, which is counted before the call). Used by most of the journeys' files.
export async function outcome<T>(result$: Observable<T>, trigger: () => void): Promise<T> {
  const values: T[] = [];
  const subscription = result$.subscribe((v) => values.push(v));
  const before = values.length;
  trigger();
  await vi.waitFor(() => expect(values).toHaveLength(before + 1), { timeout: 30_000, interval: 50 });
  subscription.unsubscribe();
  return values.at(-1) as T;
}
