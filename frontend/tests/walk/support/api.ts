import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { toInstant } from '@shared-calendar/shared';
import { TAG, ZONE } from './days';
import { PASSWORDS, addressOf, type Who } from './stack';

// What a file of the walk sets up straight in the local stack, where the setting up is not what
// a check walks: a person of the run, a type, a window on a date. The API and cognito-local are
// called as the journeys call them (frontend/tests/integration/local.ts); no token leaves here.

const REPO = resolve(import.meta.dirname, '..', '..', '..', '..');
const API = 'http://127.0.0.1:3000';
const COGNITO = 'http://localhost:9229/';
const DYNAMODB = `http://localhost:${process.env.DYNAMODB_PORT ?? '8000'}/`;

type LocalEnv = { USER_POOL_ID: string; CLIENT_ID: string; CALENDAR_TABLE?: string };
const env = (): LocalEnv => (JSON.parse(readFileSync(resolve(REPO, 'backend', 'env.local.json'), 'utf8')) as { AuthorizerFunction: LocalEnv }).AuthorizerFunction;

async function cognito(action: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const answer = await fetch(COGNITO, {
    method: 'POST',
    headers: { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': `AWSCognitoIdentityProviderService.${action}` },
    body: JSON.stringify(body),
  });
  const json = (await answer.json().catch(() => ({}))) as Record<string, unknown>;
  if (!answer.ok) throw new Error(`cognito-local refused ${action}: ${answer.status} ${String(json.__type ?? '')}`);
  return json;
}

// One call of the API as a person: the answer's body, or an error with the status and the code.
export type Call = (method: string, path: string, body?: unknown) => Promise<Record<string, unknown>>;

// Signs a person in at cognito-local and answers the function that calls the API as them.
export async function apiAs(who: Who | { email: string; password: string }): Promise<Call> {
  const email = typeof who === 'string' ? addressOf(who) : who.email;
  const password = typeof who === 'string' ? PASSWORDS[who] : who.password;
  const signedIn = await cognito('InitiateAuth', { AuthFlow: 'USER_PASSWORD_AUTH', ClientId: env().CLIENT_ID, AuthParameters: { USERNAME: email, PASSWORD: password } });
  const token = (signedIn.AuthenticationResult as { AccessToken?: string } | undefined)?.AccessToken;
  if (!token) throw new Error('The sign-in at cognito-local gave no token.');
  return async (method, path, body) => {
    const answer = await fetch(API + path, {
      method,
      headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await answer.json().catch(() => ({}))) as Record<string, unknown>;
    if (!answer.ok) throw new Error(`${method} ${path}: ${answer.status} ${String(json.error ?? '')}`);
    return json;
  };
}

// A person of the run, as docs/FRONTEND_WALK.md section 1 names them: the address
// `walk-<tag>-<letter>@example.com`, the password `Walk-<tag>-User-2?`, the name "Walk
// <tag>-<letter>". `shownAs` is how the Administrator's screens show them.
export type Person = { email: string; password: string; id: string; shownAs: string };
// The one without a letter is `walk-<tag>@example.com`, "Walk <tag>".
export const personOfTheRun = (letter: string): Omit<Person, 'id'> => {
  const name = letter === '' ? TAG : `${TAG}-${letter}`;
  return { email: `walk-${name}@example.com`, password: `Walk-${TAG}-User-2?`, shownAs: `Walk ${name}` };
};

// Gives an invited account a temporary password of the walk's own, as an invitation does: its
// next sign-in is asked for a new one. The invitation's own password is in cognito-local's log,
// which two invitations close together can cross.
export async function setTemporaryPassword(email: string, password: string): Promise<void> {
  await cognito('AdminSetUserPassword', { UserPoolId: env().USER_POOL_ID, Username: email, Password: password, Permanent: false });
}

// Makes a person of the run straight in the stack, as the journeys make theirs: the account
// with its three details and its password, and the accepted link of a User in a calendar, or in
// several. Not for a check that walks the invitation or the first sign-in.
export async function makePerson(letter: string, calendarId: string, ...otherCalendars: string[]): Promise<Person> {
  const person = personOfTheRun(letter);
  const made = await cognito('AdminCreateUser', {
    UserPoolId: env().USER_POOL_ID,
    Username: person.email,
    MessageAction: 'SUPPRESS',
    UserAttributes: [
      { Name: 'email', Value: person.email },
      { Name: 'email_verified', Value: 'true' },
      { Name: 'given_name', Value: 'Walk' },
      { Name: 'family_name', Value: letter === '' ? TAG : `${TAG}-${letter}` },
      { Name: 'address', Value: 'Via di Prova 1\n00100 Roma' },
    ],
  });
  const id = (made.User as { Username?: string } | undefined)?.Username;
  if (!id) throw new Error(`cognito-local made no account for ${letter}.`);
  await cognito('AdminSetUserPassword', { UserPoolId: env().USER_POOL_ID, Username: id, Password: person.password, Permanent: true });
  // The link is written as the journeys write theirs, by their own helper.
  const { putLink } = await import('../../integration/local');
  for (const calendar of [calendarId, ...otherCalendars]) await putLink(calendar, id);
  return { ...person, id };
}

// As a calendar's Administrator: creates a type, and opens an extra window of it on a date.
export async function createType(admin: Call, calendarId: string, name: string): Promise<string> {
  return String((await admin('POST', `/calendars/${calendarId}/types`, { name })).typeId);
}
export async function addWindow(admin: Call, calendarId: string, window: { date: string; start: string; end: string; typeId: string }): Promise<void> {
  await admin('POST', `/calendars/${calendarId}/windows`, window);
}

// One item put in the local table `calendar`. DynamoDB Local checks no signature, but wants the
// header in the shape of one.
async function putCalendarItem(item: Record<string, unknown>): Promise<void> {
  const answer = await fetch(DYNAMODB, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-amz-json-1.0',
      'x-amz-target': 'DynamoDB_20120810.PutItem',
      authorization: 'AWS4-HMAC-SHA256 Credential=local/20260101/eu-west-1/dynamodb/aws4_request, SignedHeaders=host, Signature=0',
    },
    body: JSON.stringify({ TableName: 'calendar', Item: item }),
  });
  if (!answer.ok) throw new Error(`DynamoDB Local answered ${answer.status}: is DYNAMODB_PORT the port of the local stack?`);
}

// The account's identifier of an address at cognito-local.
export async function idOf(email: string): Promise<string> {
  return String((await cognito('AdminGetUser', { UserPoolId: env().USER_POOL_ID, Username: email })).Username);
}

// An appointment that has ended, which no route can make: written straight in the table as a
// booking stores it, as the back end's journeys write theirs: the appointment, its pointer and
// the person's booked time. One hour of a type of the calendar, on a date that is past.
export async function writeEndedAppointment(calendarId: string, personId: string, appointment: { date: string; time: string; typeName: string; note: string }): Promise<void> {
  const admin = await apiAs(calendarId.endsWith('1') ? 'bruno' : 'admin');
  const types = (await admin('GET', `/calendars/${calendarId}/types`)).types as { typeId: string; name: string }[];
  const typeId = types.find((type) => type.name === appointment.typeName)?.typeId;
  if (!typeId) throw new Error(`The calendar has no type "${appointment.typeName}".`);
  const letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const id = `01${Array.from({ length: 24 }, () => letters[Math.floor(Math.random() * letters.length)]).join('')}`;
  const start = toInstant(appointment.date, appointment.time, ZONE);
  const end = new Date(Date.parse(start) + 3_600_000).toISOString();
  const made = new Date(Date.parse(start) - 7 * 86_400_000).toISOString();
  const by = { M: { id: { S: personId }, role: { S: 'user' } } };
  const nothing = { NULL: true };
  await putCalendarItem({
    PK: { S: `CAL#${calendarId}#APPT` }, SK: { S: `${start}#${id}` }, userId: { S: personId }, start: { S: start }, end: { S: end }, date: { S: appointment.date },
    typeId: { S: typeId }, typeNameAtBooking: { S: appointment.typeName }, note: { S: appointment.note }, status: { S: 'booked' },
    createdAt: { S: made }, createdBy: by, updatedAt: { S: made }, updatedBy: by,
    cancelledAt: nothing, cancelledBy: nothing, cancelReason: nothing, replaces: nothing, replacedBy: nothing, version: { N: '1' },
  });
  await putCalendarItem({ PK: { S: `CAL#${calendarId}#APPTID#${id}` }, SK: { S: 'APPTID' }, sk: { S: `${start}#${id}` } });
  await putCalendarItem({ PK: { S: `PERSON#${personId}#BUSY` }, SK: { S: `${start}#${id}` }, end: { S: end }, calendarId: { S: calendarId } });
}

// As the calendar's Administrator, through the API: removes a person from the calendar, which
// ends an account that has no other calendar.
export async function removePerson(admin: Call, calendarId: string, personId: string): Promise<void> {
  await admin('DELETE', `/calendars/${calendarId}/users/${personId}`);
}

// The operator's command that starts the daily mail by hand, `npm run mail:daily -w backend`:
// what it printed. The mailer then works on its own: its mails are awaited at the fake mail.
// With an instant (`2026-12-01T06:00:00.000Z`) the mail is started as if the hour were that one.
export function startDailyMail(instant?: string): string {
  const run = spawnSync('npm', ['run', 'mail:daily', '-w', 'backend', ...(instant === undefined ? [] : ['--', instant])], { cwd: REPO, encoding: 'utf8' });
  if (run.status !== 0) throw new Error(`npm run mail:daily -w backend ended in failure: ${run.stderr.trim().split('\n').at(-1) ?? ''}`);
  return run.stdout;
}

// The operator's command that makes a User with a temporary password, `npm run test-user -w
// backend -- local <address> <calendar>` (docs/COMMANDS.md section 6): the name "Test User", the
// link to the calendar accepted already, the temporary password typed twice as the command asks.
export function makeTestUser(email: string, calendarId: string, temporary: string): void {
  const run = spawnSync('npm', ['run', 'test-user', '-w', 'backend', '--', 'local', email, calendarId], { cwd: REPO, encoding: 'utf8', input: `${temporary}\n${temporary}\n` });
  if (run.status !== 0) throw new Error(`npm run test-user -w backend ended in failure: ${run.stderr.trim().split('\n').at(-1) ?? ''}`);
}

// After a restart of the API each route's function starts anew at its first call, which can
// take longer than a check waits: the routes a file is about to use are called once here,
// whatever they answer, and each is given the time it needs.
export async function wakeRoutes(who: Who, routes: [method: string, path: string, body?: unknown][]): Promise<void> {
  const call = await apiAs(who);
  for (const [method, path, body] of routes) await call(method, path, body).then(() => undefined, () => undefined);
}
