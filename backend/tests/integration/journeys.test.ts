import { CALENDARS_LIMITS, localDateOf } from '@shared-calendar/shared';
import {
  ADMIN,
  ADMIN_PASSWORD,
  ALICE,
  ALICE_PASSWORD,
  BRUNO,
  BRUNO_PASSWORD,
  CARLA,
  DARIO,
  DARIO_PASSWORD,
  FIRST_CALENDAR,
  SECOND_CALENDAR,
  SUPERUSER,
  SUPERUSER_PASSWORD,
  THROWAWAY_PASSWORD,
  addressOf,
  api,
  calendarPath,
  createPerson,
  deleteMailItem,
  forgetMailsTo,
  getCalendarItem,
  getMailItem,
  idOf,
  mailsTo,
  putLink,
  putMailItem,
  removePersonIfPresent,
  scanMessages,
  setPasswordOf,
  signIn,
  subOf,
  waitForMails,
  type MadePerson,
} from './setup';

// The Hello World journeys (docs/IMPLEMENTATION_PLAN.md step 9), end to end through sam local: the
// sign-in, the route POST /hello for each kind of caller, and what API Gateway answers a request
// with no token or a wrong one. Then the blocks of the people: what a person reads about themself,
// the list of a calendar's Users, and the invitations: one accepted and one declined, a person
// invited by two calendars, an invitation sent again, and the day's limit. The tests run in order
// and share tokens.
//
// The people are the seeded ones, who sign in with their e-mail address, throw-away people made
// straight in the local stack (createPerson), and throw-away people the invitation route makes; all
// the throw-away ones are removed before and after, straight in the local stack.
//
// Secrets: tokens and passwords stay in variables. Assertions look at a token's presence and length
// only, so a failure message never prints one.

// A person whose account holds only its address, and who is linked to no calendar.
const NEW_PERSON = 'hello-new';

let adminToken: string;
let aliceToken: string;
let superuserToken: string;
let newPerson: MadePerson;
let newPersonToken: string;

// Message rows are kept forever (history), so look up the row a journey just wrote by its id;
// never count rows.
async function messageRow(messageId: string) {
  return (await scanMessages()).find((row) => row.messageId === messageId);
}

// ── What the invitation journeys share ──────────────────────────────────────────────────────────

// Today's date in the calendar's time zone: the day a calendar's invitations are counted on.
let today: string;

const invitePath = (calendarId: string) => `/calendars/${calendarId}/users`;
const resendPath = (calendarId: string, userId: string) => `${invitePath(calendarId)}/${userId}/invitation`;
const acceptPath = (calendarId: string) => `/me/invitations/${calendarId}/accept`;
const declinePath = (calendarId: string) => `/me/invitations/${calendarId}/decline`;

// A calendar as GET /me answers it, under `calendars` or, with an `invitedAt`, under `invitations`.
const calendarAs = (calendar: { id: string; name: string }, role: 'admin' | 'user') => ({ calendarId: calendar.id, name: calendar.name, role });

// The invitations a calendar has counted today, read straight in the local table `mail`; 0 when it
// has counted none.
async function invitationsCounted(calendarId: string): Promise<number> {
  return ((await getMailItem(`INVITES#${calendarId}`, today))?.count as number | undefined) ?? 0;
}

// Forgets a calendar's count of today. The count outlives a run, and a calendar may count 20 a day
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.1): without this, a day of runs would use them up.
const forgetInvitationsCounted = (calendarId: string) => deleteMailItem(`INVITES#${calendarId}`, today);

// A person's link to a calendar as stored: its two items, the calendar's and the person's.
async function linkItems(calendarId: string, personId: string) {
  return [await getCalendarItem(`CAL#${calendarId}#LINK`, personId), await getCalendarItem(`PERSON#${personId}#LINK`, calendarId)];
}

// One row of a calendar's list of Users, by address, as the given caller is answered it.
async function listedRow(calendarId: string, token: string, email: string) {
  const res = await api('GET', invitePath(calendarId), token);
  expect(res.status).toBe(200);
  return (res.body?.users as { email: string }[]).find((user) => user.email === email);
}

// Invites the throw-away person of a short name to a calendar, which must answer 202 and the
// identifier of the account that holds the address; gives that identifier.
async function invite(calendarId: string, token: string, name: string): Promise<string> {
  const email = addressOf(name);
  const res = await api('POST', invitePath(calendarId), token, { email });
  expect(res.status).toBe(202);
  const id = await idOf(email);
  expect(res.body).toEqual({ userId: id, email, status: 'pending' });
  return id as string;
}

// The exact answers the invitation journeys meet more than once.
const FORBIDDEN = { status: 403, body: { error: 'forbidden', message: 'Not allowed for this account' } };
const CALENDAR_NOT_FOUND = { status: 404, body: { error: 'calendar_not_found', message: 'No calendar with this identifier' } };
const INVITATION_NOT_FOUND = { status: 404, body: { error: 'invitation_not_found', message: 'No invitation to this calendar' } };
const ALREADY_INVITED = { status: 409, body: { error: 'already_invited', message: 'This calendar already has an invitation for this address' } };
const LIMIT_REACHED = { status: 429, body: { error: 'invitation_limit_reached', message: 'No more invitations can be sent today' } };
const USER_NOT_FOUND = { status: 404, body: { error: 'user_not_found', message: 'No user of this calendar with this identifier' } };

beforeAll(async () => {
  // A run that was interrupted leaves the throw-away person behind; making it again would fail.
  await removePersonIfPresent(NEW_PERSON);
  newPerson = await createPerson(NEW_PERSON, { details: false, calendarId: null });
  // The invitations both calendars counted today, in earlier runs, are forgotten.
  const settings = await api('GET', calendarPath('/settings'), await signIn(ADMIN, ADMIN_PASSWORD));
  today = localDateOf(new Date().toISOString(), settings.body?.timeZone as string);
  await forgetInvitationsCounted(FIRST_CALENDAR.id);
  await forgetInvitationsCounted(SECOND_CALENDAR.id);
});

afterAll(async () => {
  await removePersonIfPresent(NEW_PERSON);
});

it('1. alice, admin, the super-user and a new person sign in with their e-mail address, without a challenge', async () => {
  aliceToken = await signIn(ALICE, ALICE_PASSWORD);
  adminToken = await signIn(ADMIN, ADMIN_PASSWORD);
  superuserToken = await signIn(SUPERUSER, SUPERUSER_PASSWORD);
  newPersonToken = await signIn(newPerson.email, newPerson.password);
  for (const token of [aliceToken, adminToken, superuserToken, newPersonToken]) expect(token.length).toBeGreaterThan(100);
  // The identifier of the account is the `sub` of its token.
  expect(subOf(aliceToken)).toBe(await idOf(ALICE));
  expect(subOf(newPersonToken)).toBe(newPerson.id);
});

it('2. /hello without a token is 401, with a garbage token 403 (API Gateway answers)', async () => {
  const missing = await api('POST', '/hello');
  expect(missing.status).toBe(401);
  expect(missing.body).toEqual({ message: expect.any(String) });

  const garbage = await api('POST', '/hello', 'garbage');
  expect(garbage.status).toBe(403);
  expect(garbage.body).toEqual({ message: expect.any(String) });
});

it('3. /hello as alice stores the message of a person, said with their first name', async () => {
  const res = await api('POST', '/hello', aliceToken);
  expect(res.status).toBe(201);
  expect(res.body).toEqual({
    messageId: expect.any(String),
    role: 'person',
    message: 'Hello World, I am Alice',
    createdAt: expect.any(String),
  });
  // The row is the answer and the person's identifier: no name of the account is stored.
  expect(await messageRow(res.body?.messageId as string)).toEqual({ ...res.body, userId: subOf(aliceToken) });
});

it('4. /hello as the Administrator of a calendar is a person\'s message too: the route knows no calendar', async () => {
  const res = await api('POST', '/hello', adminToken);
  expect(res.status).toBe(201);
  expect(res.body).toMatchObject({ role: 'person', message: 'Hello World, I am Ada' });
  expect(await messageRow(res.body?.messageId as string)).toEqual({ ...res.body, userId: subOf(adminToken) });
});

it('5. /hello as the super-user stores a super-user message', async () => {
  const res = await api('POST', '/hello', superuserToken);
  expect(res.status).toBe(201);
  expect(res.body).toEqual({
    messageId: expect.any(String),
    role: 'superuser',
    message: 'Hello World, the super-user is speaking',
    createdAt: expect.any(String),
  });
  expect(await messageRow(res.body?.messageId as string)).toEqual({ ...res.body, userId: subOf(superuserToken) });
});

it('6. /hello as a person with no first name and no calendar says a new person', async () => {
  const res = await api('POST', '/hello', newPersonToken);
  expect(res.status).toBe(201);
  expect(res.body).toEqual({
    messageId: expect.any(String),
    role: 'person',
    message: 'Hello World, I am a new person',
    createdAt: expect.any(String),
  });
  expect(await messageRow(res.body?.messageId as string)).toEqual({ ...res.body, userId: newPerson.id });
});

// What a person reads about themself, GET /me: the account's address and three details, whether
// they are a super-user, and their calendars and invitations, which come from their links. It plays
// the seeded people, the new person of the file, who has no link, and a throw-away person,
// `profile-invited`, made with a pending link to the first calendar and a declined one to the
// second; that person is removed before and after. Nothing is written but those two links.
//
// Explained in simple words in docs/journeys/backend/profiles.md.
describe('profiles', () => {
  const INVITED = 'profile-invited';
  const first = (role: 'admin' | 'user') => ({ calendarId: FIRST_CALENDAR.id, name: FIRST_CALENDAR.name, role });
  const second = (role: 'admin' | 'user') => ({ calendarId: SECOND_CALENDAR.id, name: SECOND_CALENDAR.name, role });

  beforeAll(() => removePersonIfPresent(INVITED));
  afterAll(() => removePersonIfPresent(INVITED));

  it('GET /me as a User of both calendars: the address, the three details, and the two calendars sorted by name', async () => {
    const res = await api('GET', '/me', aliceToken);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: subOf(aliceToken),
      email: ALICE,
      givenName: 'Alice',
      familyName: 'Liddell',
      address: 'Piazza delle Meraviglie 7\n20100 Milano',
      superuser: false,
      calendars: [first('user'), second('user')],
      invitations: [],
    });
  });

  it('GET /me as an Administrator: their one calendar, with the role admin', async () => {
    const asAdmin = await api('GET', '/me', adminToken);
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body).toEqual({
      id: subOf(adminToken),
      email: ADMIN,
      givenName: 'Ada',
      familyName: 'Lovelace',
      address: 'Via dei Calcoli 1\n00100 Roma',
      superuser: false,
      calendars: [first('admin')],
      invitations: [],
    });
    const asBruno = await api('GET', '/me', await signIn(BRUNO, BRUNO_PASSWORD));
    expect(asBruno.body).toMatchObject({ email: BRUNO, superuser: false, calendars: [second('admin')], invitations: [] });
  });

  it('GET /me as the super-user: superuser true, and both lists empty', async () => {
    const res = await api('GET', '/me', superuserToken);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: subOf(superuserToken),
      email: SUPERUSER,
      givenName: 'Grace',
      familyName: 'Hopper',
      address: 'Via del Compilatore 9\n10100 Torino',
      superuser: true,
      calendars: [],
      invitations: [],
    });
  });

  it('GET /me as a person with a pending link: the calendar is under invitations, not under calendars; a declined link is in neither', async () => {
    const invited = await createPerson(INVITED, { details: false, link: { state: 'pending' } });
    await putLink(SECOND_CALENDAR.id, invited.id, { state: 'declined' });
    const res = await api('GET', '/me', await signIn(invited.email, invited.password));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: invited.id,
      email: invited.email,
      givenName: null,
      familyName: null,
      address: null,
      superuser: false,
      calendars: [],
      invitations: [{ ...first('user'), invitedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) }],
    });
  });

  it('a person with no link: GET /me answers them with no calendar, and a route of the calendar is 404 calendar_not_found', async () => {
    const me = await api('GET', '/me', newPersonToken);
    expect(me.status).toBe(200);
    expect(me.body).toEqual({ id: newPerson.id, email: newPerson.email, givenName: null, familyName: null, address: null, superuser: false, calendars: [], invitations: [] });

    const notFound = { status: 404, body: { error: 'calendar_not_found', message: 'No calendar with this identifier' } };
    expect(await api('GET', calendarPath('/settings'), newPersonToken)).toEqual(notFound);
    // The same for a person of the second calendar only: the route works on the first.
    expect(await api('GET', calendarPath('/settings'), await signIn(DARIO, DARIO_PASSWORD))).toEqual(notFound);
  });

  it('GET /me without a token is 401, with a garbage token 403 (API Gateway answers)', async () => {
    expect((await api('GET', '/me')).status).toBe(401);
    expect((await api('GET', '/me', 'garbage')).status).toBe(403);
  });
});

// The list of a calendar's Users, GET /calendars/{calendarId}/users: the calendar's Administrator's
// and the super-user's. It plays the seeded people of the two calendars and a throw-away person,
// `list-pending`, made with a pending link to the first calendar and removed before and after.
// Other files' throw-away people may be linked to the first calendar when a run was interrupted, so
// a list is checked by its order and by the rows of the people of this block, never by its length.
//
// Explained in simple words in docs/journeys/backend/users-of-a-calendar.md.
describe('the users of a calendar', () => {
  const PENDING = 'list-pending';
  const usersPath = (calendarId: string) => `/calendars/${calendarId}/users`;
  const notFound = { status: 404, body: { error: 'calendar_not_found', message: 'No calendar with this identifier' } };
  type Listed = { userId: string; email: string } & Record<string, unknown>;
  let pending: MadePerson;
  let brunoToken: string;
  let darioToken: string;

  // A seeded User as the list answers them once they have accepted.
  const accepted = async (email: string, givenName: string, familyName: string, address: string) => ({
    userId: await idOf(email),
    email,
    invitedAt: expect.any(String) as unknown,
    status: 'accepted',
    givenName,
    familyName,
    address,
    acceptedAt: expect.any(String) as unknown,
  });
  const alice = () => accepted(ALICE, 'Alice', 'Liddell', 'Piazza delle Meraviglie 7\n20100 Milano');
  const carla = () => accepted(CARLA, 'Carla', 'Fracci', 'Via della Scala 2\n20100 Milano');
  const dario = () => accepted(DARIO, 'Dario', 'Fo', 'Via del Mistero 5\n21100 Varese');

  // The list of a calendar as a caller is answered it, checked to be sorted by address.
  async function listOf(calendarId: string, token: string): Promise<Listed[]> {
    const res = await api('GET', usersPath(calendarId), token);
    expect(res.status).toBe(200);
    const users = res.body?.users as Listed[];
    const emails = users.map((user) => user.email);
    expect(emails).toEqual([...emails].sort());
    return users;
  }
  const rowOf = (users: Listed[], email: string) => users.find((user) => user.email === email);

  beforeAll(async () => {
    await removePersonIfPresent(PENDING);
    pending = await createPerson(PENDING, { link: { state: 'pending' } });
    brunoToken = await signIn(BRUNO, BRUNO_PASSWORD);
    darioToken = await signIn(DARIO, DARIO_PASSWORD);
  });
  afterAll(() => removePersonIfPresent(PENDING));

  it('the Administrator reads the Users of their calendar, sorted by address: an accepted User with their details, a pending person with the address only', async () => {
    const users = await listOf(FIRST_CALENDAR.id, adminToken);
    expect(rowOf(users, ALICE)).toEqual(await alice());
    expect(rowOf(users, CARLA)).toEqual(await carla());
    // A person who has not accepted: no name, no postal address, no moment of acceptance.
    expect(rowOf(users, pending.email)).toEqual({ userId: pending.id, email: pending.email, invitedAt: expect.any(String), status: 'pending' });
    // Alice before Carla before the pending person, by address.
    expect(users.map((user) => user.email).filter((email) => [ALICE, CARLA, pending.email].includes(email))).toEqual([ALICE, CARLA, pending.email]);
    // The Administrator is not a User, and nobody of the second calendar alone is in the list.
    for (const email of [ADMIN, BRUNO, DARIO, SUPERUSER]) expect(rowOf(users, email)).toBeUndefined();
  });

  it('a User is 403 forbidden, on each calendar they are a User of', async () => {
    const forbidden = { status: 403, body: { error: 'forbidden', message: 'Not allowed for this account' } };
    expect(await api('GET', usersPath(FIRST_CALENDAR.id), aliceToken)).toEqual(forbidden);
    expect(await api('GET', usersPath(SECOND_CALENDAR.id), aliceToken)).toEqual(forbidden);
    expect(await api('GET', usersPath(SECOND_CALENDAR.id), darioToken)).toEqual(forbidden);
  });

  it('a calendar that is not the caller\'s, or that does not exist, is 404 calendar_not_found: an Administrator learns nothing of another calendar', async () => {
    expect(await api('GET', usersPath(SECOND_CALENDAR.id), adminToken)).toEqual(notFound);
    expect(await api('GET', usersPath(FIRST_CALENDAR.id), brunoToken)).toEqual(notFound);
    expect(await api('GET', usersPath(FIRST_CALENDAR.id), darioToken)).toEqual(notFound);
    // A person whose link is pending is nothing on the calendar yet.
    expect(await api('GET', usersPath(FIRST_CALENDAR.id), await signIn(pending.email, pending.password))).toEqual(notFound);
    // A well-formed identifier no calendar has: the same answer, for the super-user too.
    const nobodys = '0000000000000000000000000Z';
    expect(await api('GET', usersPath(nobodys), adminToken)).toEqual(notFound);
    expect(await api('GET', usersPath(nobodys), superuserToken)).toEqual(notFound);
  });

  it('the Administrator of the second calendar reads its Users, and none of the first alone', async () => {
    const users = await listOf(SECOND_CALENDAR.id, brunoToken);
    expect(rowOf(users, ALICE)).toEqual(await alice());
    expect(rowOf(users, DARIO)).toEqual(await dario());
    for (const email of [ADMIN, BRUNO, CARLA, pending.email]) expect(rowOf(users, email)).toBeUndefined();
  });

  it('the super-user reads the list of both calendars, each as its Administrator reads it', async () => {
    expect(await listOf(FIRST_CALENDAR.id, superuserToken)).toEqual(await listOf(FIRST_CALENDAR.id, adminToken));
    expect(await listOf(SECOND_CALENDAR.id, superuserToken)).toEqual(await listOf(SECOND_CALENDAR.id, brunoToken));
  });

  it('a malformed identifier is 400 naming the field; no token is 401', async () => {
    const res = await api('GET', usersPath('not-a-calendar'), adminToken);
    expect(res).toEqual({ status: 400, body: { error: 'invalid_request', message: 'Invalid input: calendarId' } });
    expect((await api('GET', usersPath(FIRST_CALENDAR.id))).status).toBe(401);
  });
});

// An invitation from its sending to the person's answer, through the five routes of the people of a
// calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 5.1, 5.2, 9.2 and 9.3). The Administrator
// of the first calendar invites two addresses that have no account, `invite-accept` and
// `invite-decline`. The first signs in, types their three details and accepts; the second declines,
// is invited again, which makes their declined link pending anew, and accepts.
// Cognito's own invitation is not mailed locally and its temporary password cannot be read, so each
// account is given a permanent password straight in cognito-local (setPasswordOf), as its first
// sign-in would end. The tests share state and run in order. The three throw-away people are
// removed before and after, and the fake mail forgets the mails of the second.
//
// Explained in simple words in docs/journeys/backend/invitation-answered.md.
describe('an invitation accepted, and one declined', () => {
  const ACCEPTS = 'invite-accept';
  const DECLINES = 'invite-decline';
  // An address that is refused every time it is invited, so no account is ever made for it.
  const NOBODY = 'invite-nobody';
  const acceptsEmail = addressOf(ACCEPTS);
  const declinesEmail = addressOf(DECLINES);
  const DETAILS = { givenName: 'Ines', familyName: 'Accetta', address: 'Via degli Inviti 4\n40100 Bologna' };
  const NO_DETAILS = { givenName: null, familyName: null, address: null };
  const DETAILS_REQUIRED = { status: 409, body: { error: 'details_required', message: 'Type your first name, last name and postal address before accepting' } };
  let acceptsId: string;
  let acceptsToken: string;
  let invitedAt: string;
  let declinesId: string;
  let declinesToken: string;

  const removePeople = async () => {
    for (const name of [ACCEPTS, DECLINES, NOBODY]) await removePersonIfPresent(name);
    await forgetMailsTo(declinesEmail);
  };
  beforeAll(removePeople);
  afterAll(removePeople);

  it('the Administrator invites an address that has no account: 202 pending, an account, a pending link, and a row of the list with the address only', async () => {
    expect(await idOf(acceptsEmail)).toBeUndefined();
    const counted = await invitationsCounted(FIRST_CALENDAR.id);

    const res = await api('POST', invitePath(FIRST_CALENDAR.id), adminToken, { email: acceptsEmail });
    expect(res.status).toBe(202);
    // The account exists from this moment, and the answer names it by its identifier.
    acceptsId = (await idOf(acceptsEmail)) as string;
    expect(acceptsId).toEqual(expect.any(String));
    expect(res.body).toEqual({ userId: acceptsId, email: acceptsEmail, status: 'pending' });
    expect(await invitationsCounted(FIRST_CALENDAR.id)).toBe(counted + 1);

    // The link, stored twice: by calendar and by person.
    const [ofCalendar, ofPerson] = await linkItems(FIRST_CALENDAR.id, acceptsId);
    const link = {
      calendarId: FIRST_CALENDAR.id,
      personId: acceptsId,
      role: 'user',
      state: 'pending',
      invitedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) as unknown,
      invitedBy: { id: subOf(adminToken), role: 'admin' },
      acceptedAt: null,
      declinedAt: null,
    };
    expect(ofCalendar).toMatchObject(link);
    expect(ofPerson).toMatchObject(link);
    invitedAt = ofCalendar?.invitedAt as string;

    expect(await listedRow(FIRST_CALENDAR.id, adminToken, acceptsEmail)).toEqual({ userId: acceptsId, email: acceptsEmail, invitedAt, status: 'pending' });
  });

  it('who may not invite, and what is refused: a User 403, a person of the second calendar alone 404, a bad address 400, the same address again and the Administrator\'s own 409 already_invited', async () => {
    const counted = await invitationsCounted(FIRST_CALENDAR.id);
    const nobody = { email: addressOf(NOBODY) };

    expect(await api('POST', invitePath(FIRST_CALENDAR.id), aliceToken, nobody)).toEqual(FORBIDDEN);
    // The second calendar's Administrator and its User are nothing on the first.
    expect(await api('POST', invitePath(FIRST_CALENDAR.id), await signIn(BRUNO, BRUNO_PASSWORD), nobody)).toEqual(CALENDAR_NOT_FOUND);
    expect(await api('POST', invitePath(FIRST_CALENDAR.id), await signIn(DARIO, DARIO_PASSWORD), nobody)).toEqual(CALENDAR_NOT_FOUND);
    expect(await api('POST', invitePath(SECOND_CALENDAR.id), adminToken, nobody)).toEqual(CALENDAR_NOT_FOUND);

    const invalid = { status: 400, body: { error: 'invalid_request', message: 'Invalid input: email' } };
    expect(await api('POST', invitePath(FIRST_CALENDAR.id), adminToken, { email: 'not-an-address' })).toEqual(invalid);
    expect(await api('POST', invitePath(FIRST_CALENDAR.id), adminToken, {})).toEqual(invalid);
    // Nothing but the address is taken: a role in the body is an unknown field.
    expect(await api('POST', invitePath(FIRST_CALENDAR.id), adminToken, { ...nobody, role: 'admin' })).toMatchObject({ status: 400, body: { error: 'invalid_request' } });

    expect(await api('POST', invitePath(FIRST_CALENDAR.id), adminToken, { email: acceptsEmail })).toEqual(ALREADY_INVITED);
    // The address is trimmed and put in lower case before it is looked up.
    expect(await api('POST', invitePath(FIRST_CALENDAR.id), adminToken, { email: `  ${acceptsEmail.toUpperCase()} ` })).toEqual(ALREADY_INVITED);
    // The Administrator has a link to their own calendar, and so has a User who accepted long ago.
    expect(await api('POST', invitePath(FIRST_CALENDAR.id), adminToken, { email: ADMIN })).toEqual(ALREADY_INVITED);
    expect(await api('POST', invitePath(FIRST_CALENDAR.id), adminToken, { email: ALICE })).toEqual(ALREADY_INVITED);

    // None of these made an account, counted an invitation or changed the link.
    expect(await idOf(nobody.email)).toBeUndefined();
    expect(await invitationsCounted(FIRST_CALENDAR.id)).toBe(counted);
    expect((await linkItems(FIRST_CALENDAR.id, acceptsId))[0]).toMatchObject({ state: 'pending', invitedAt });
  });

  it('the invited person signs in: GET /me shows the invitation and no detail, the calendar answers 404, and accepting answers 409 details_required', async () => {
    await setPasswordOf(acceptsId, THROWAWAY_PASSWORD);
    acceptsToken = await signIn(acceptsEmail, THROWAWAY_PASSWORD);
    expect(subOf(acceptsToken)).toBe(acceptsId);

    const me = await api('GET', '/me', acceptsToken);
    expect(me.status).toBe(200);
    expect(me.body).toEqual({
      id: acceptsId,
      email: acceptsEmail,
      ...NO_DETAILS,
      superuser: false,
      calendars: [],
      invitations: [{ ...calendarAs(FIRST_CALENDAR, 'user'), invitedAt }],
    });

    // A pending link opens nothing.
    expect(await api('GET', calendarPath('/settings'), acceptsToken)).toEqual(CALENDAR_NOT_FOUND);
    expect(await api('GET', invitePath(FIRST_CALENDAR.id), acceptsToken)).toEqual(CALENDAR_NOT_FOUND);

    expect(await api('POST', acceptPath(FIRST_CALENDAR.id), acceptsToken)).toEqual(DETAILS_REQUIRED);
    expect((await linkItems(FIRST_CALENDAR.id, acceptsId))[0]).toMatchObject({ state: 'pending', acceptedAt: null });
  });

  it('PUT /me stores the three details: a missing or empty detail, an email or a language field is 400 and stores nothing; the Administrator still sees the address only', async () => {
    const { givenName, familyName } = DETAILS;
    const refused = [{ givenName, familyName }, { ...DETAILS, address: '' }, { ...DETAILS, email: 'other@example.com' }, { ...DETAILS, language: 'it' }, {}];
    for (const body of refused) {
      expect(await api('PUT', '/me', acceptsToken, body)).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    }
    expect((await api('GET', '/me', acceptsToken)).body).toMatchObject({ email: acceptsEmail, ...NO_DETAILS });
    // Without all three, accepting is still refused.
    expect(await api('POST', acceptPath(FIRST_CALENDAR.id), acceptsToken)).toEqual(DETAILS_REQUIRED);

    const stored = await api('PUT', '/me', acceptsToken, DETAILS);
    expect(stored.status).toBe(200);
    const me = {
      id: acceptsId,
      email: acceptsEmail,
      ...DETAILS,
      superuser: false,
      calendars: [],
      invitations: [{ ...calendarAs(FIRST_CALENDAR, 'user'), invitedAt }],
    };
    expect(stored.body).toEqual(me);
    expect((await api('GET', '/me', acceptsToken)).body).toEqual(me);

    // The details are the person's until they accept: the row of the list has not changed.
    expect(await listedRow(FIRST_CALENDAR.id, adminToken, acceptsEmail)).toEqual({ userId: acceptsId, email: acceptsEmail, invitedAt, status: 'pending' });
  });

  it('accepting answers 200 with the calendar among calendars; the calendar opens to the person as a User; the Administrator\'s list shows the details and acceptedAt', async () => {
    const accepted = await api('POST', acceptPath(FIRST_CALENDAR.id), acceptsToken);
    expect(accepted.status).toBe(200);
    const me = { id: acceptsId, email: acceptsEmail, ...DETAILS, superuser: false, calendars: [calendarAs(FIRST_CALENDAR, 'user')], invitations: [] };
    expect(accepted.body).toEqual(me);
    expect((await api('GET', '/me', acceptsToken)).body).toEqual(me);

    // The same token, a moment later: a User's route answers, an Administrator's is forbidden.
    expect((await api('GET', calendarPath('/settings'), acceptsToken)).status).toBe(200);
    expect(await api('GET', invitePath(FIRST_CALENDAR.id), acceptsToken)).toEqual(FORBIDDEN);

    const [ofCalendar, ofPerson] = await linkItems(FIRST_CALENDAR.id, acceptsId);
    const link = { role: 'user', state: 'accepted', invitedAt, acceptedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) as unknown, declinedAt: null };
    expect(ofCalendar).toMatchObject(link);
    expect(ofPerson).toMatchObject(link);

    expect(await listedRow(FIRST_CALENDAR.id, adminToken, acceptsEmail)).toEqual({
      userId: acceptsId,
      email: acceptsEmail,
      invitedAt,
      status: 'accepted',
      ...DETAILS,
      acceptedAt: ofCalendar?.acceptedAt,
    });

    // An answer is given once.
    expect(await api('POST', acceptPath(FIRST_CALENDAR.id), acceptsToken)).toEqual(INVITATION_NOT_FOUND);
    expect(await api('POST', declinePath(FIRST_CALENDAR.id), acceptsToken)).toEqual(INVITATION_NOT_FOUND);
    expect((await linkItems(FIRST_CALENDAR.id, acceptsId))[0]).toMatchObject({ state: 'accepted', declinedAt: null });
  });

  it('a second person declines: 200, the invitation gone from GET /me, the link declined, a row with declined and no detail, the calendar still 404; a second answer is 404 invitation_not_found', async () => {
    declinesId = await invite(FIRST_CALENDAR.id, adminToken, DECLINES);
    const id = declinesId;
    await setPasswordOf(id, THROWAWAY_PASSWORD);
    declinesToken = await signIn(declinesEmail, THROWAWAY_PASSWORD);
    const token = declinesToken;
    // The person types their details, then declines: the details stay their own.
    expect((await api('PUT', '/me', token, DETAILS)).status).toBe(200);

    const declined = await api('POST', declinePath(FIRST_CALENDAR.id), token);
    expect(declined.status).toBe(200);
    const me = { id, email: declinesEmail, ...DETAILS, superuser: false, calendars: [], invitations: [] };
    expect(declined.body).toEqual(me);
    expect((await api('GET', '/me', token)).body).toEqual(me);

    const [ofCalendar, ofPerson] = await linkItems(FIRST_CALENDAR.id, id);
    const link = { role: 'user', state: 'declined', acceptedAt: null, declinedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) as unknown };
    expect(ofCalendar).toMatchObject(link);
    expect(ofPerson).toMatchObject(link);

    expect(await listedRow(FIRST_CALENDAR.id, adminToken, declinesEmail)).toEqual({ userId: id, email: declinesEmail, invitedAt: ofCalendar?.invitedAt, status: 'declined' });
    expect(await api('GET', calendarPath('/settings'), token)).toEqual(CALENDAR_NOT_FOUND);

    expect(await api('POST', acceptPath(FIRST_CALENDAR.id), token)).toEqual(INVITATION_NOT_FOUND);
    expect(await api('POST', declinePath(FIRST_CALENDAR.id), token)).toEqual(INVITATION_NOT_FOUND);
    expect((await linkItems(FIRST_CALENDAR.id, id))[0]).toMatchObject({ state: 'declined', acceptedAt: null });
  });

  it('the person who declined is invited again: 202 with the same userId, one more invitation counted, the link pending anew, the mailer\'s mail, the invitation back in GET /me; then they accept', async () => {
    const id = declinesId;
    const token = declinesToken;
    const declinedLink = (await linkItems(FIRST_CALENDAR.id, id))[0];
    expect(declinedLink).toMatchObject({ state: 'declined' });
    const counted = await invitationsCounted(FIRST_CALENDAR.id);
    // Cognito's invitation, the first time, put nothing in the fake mail.
    expect(await mailsTo(declinesEmail)).toEqual([]);

    const res = await api('POST', invitePath(FIRST_CALENDAR.id), adminToken, { email: declinesEmail });
    // The answer of any invitation, and the account is the one the address had.
    expect(res).toEqual({ status: 202, body: { userId: id, email: declinesEmail, status: 'pending' } });
    expect(await idOf(declinesEmail)).toBe(id);
    expect(await invitationsCounted(FIRST_CALENDAR.id)).toBe(counted + 1);

    // The link is pending anew in both items: a new instant, and no trace of the refusal.
    const [ofCalendar, ofPerson] = await linkItems(FIRST_CALENDAR.id, id);
    const link = {
      calendarId: FIRST_CALENDAR.id,
      personId: id,
      role: 'user',
      state: 'pending',
      invitedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) as unknown,
      invitedBy: { id: subOf(adminToken), role: 'admin' },
      acceptedAt: null,
      declinedAt: null,
    };
    expect(ofCalendar).toMatchObject(link);
    expect(ofPerson).toMatchObject(link);
    const invitedAgainAt = ofCalendar?.invitedAt as string;
    expect(ofPerson?.invitedAt).toBe(invitedAgainAt);
    expect(invitedAgainAt > (declinedLink?.invitedAt as string)).toBe(true);

    // The account existed, so the person is told by the mailer's mail.
    const mails = await waitForMails(declinesEmail, 1);
    expect(mails).toHaveLength(1);
    expect(mails[0]?.to).toEqual([declinesEmail]);
    expect(mails[0]?.subject).toBe('An invitation is waiting for you');

    // The Administrator sees a pending row again, with no detail; the person sees the invitation.
    expect(await listedRow(FIRST_CALENDAR.id, adminToken, declinesEmail)).toEqual({ userId: id, email: declinesEmail, invitedAt: invitedAgainAt, status: 'pending' });
    const waiting = { id, email: declinesEmail, ...DETAILS, superuser: false, calendars: [], invitations: [{ ...calendarAs(FIRST_CALENDAR, 'user'), invitedAt: invitedAgainAt }] };
    expect(await api('GET', '/me', token)).toEqual({ status: 200, body: waiting });
    expect(await api('GET', calendarPath('/settings'), token)).toEqual(CALENDAR_NOT_FOUND);

    // Pending again, the link refuses one more invitation, which is not counted.
    expect(await api('POST', invitePath(FIRST_CALENDAR.id), adminToken, { email: declinesEmail })).toEqual(ALREADY_INVITED);
    expect(await invitationsCounted(FIRST_CALENDAR.id)).toBe(counted + 1);

    // The person holds their three details since they typed them, so accepting goes through.
    const accepted = await api('POST', acceptPath(FIRST_CALENDAR.id), token);
    expect(accepted).toEqual({ status: 200, body: { ...waiting, calendars: [calendarAs(FIRST_CALENDAR, 'user')], invitations: [] } });
    expect((await api('GET', calendarPath('/settings'), token)).status).toBe(200);
    const acceptedLink = { state: 'accepted', invitedAt: invitedAgainAt, acceptedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) as unknown, declinedAt: null };
    const [calendarsItem, personsItem] = await linkItems(FIRST_CALENDAR.id, id);
    expect(calendarsItem).toMatchObject(acceptedLink);
    expect(personsItem).toMatchObject(acceptedLink);
    // Accepted, the link refuses an invitation as any accepted User's does.
    expect(await api('POST', invitePath(FIRST_CALENDAR.id), adminToken, { email: declinesEmail })).toEqual(ALREADY_INVITED);
  });

  it('a calendar that never invited the person is 404 invitation_not_found, for accepting and for declining, whoever asks', async () => {
    // The person who accepted the first calendar was never invited to the second.
    expect(await api('POST', acceptPath(SECOND_CALENDAR.id), acceptsToken)).toEqual(INVITATION_NOT_FOUND);
    expect(await api('POST', declinePath(SECOND_CALENDAR.id), acceptsToken)).toEqual(INVITATION_NOT_FOUND);
    expect(await linkItems(SECOND_CALENDAR.id, acceptsId)).toEqual([undefined, undefined]);
    // A person with no detail and no link is not told about details: there is no invitation.
    expect(await api('POST', acceptPath(FIRST_CALENDAR.id), newPersonToken)).toEqual(INVITATION_NOT_FOUND);
    expect(await api('POST', declinePath(FIRST_CALENDAR.id), newPersonToken)).toEqual(INVITATION_NOT_FOUND);
    // A calendar's Administrator and the super-user have no invitation to answer.
    expect(await api('POST', acceptPath(FIRST_CALENDAR.id), adminToken)).toEqual(INVITATION_NOT_FOUND);
    expect(await api('POST', declinePath(FIRST_CALENDAR.id), adminToken)).toEqual(INVITATION_NOT_FOUND);
    expect(await api('POST', acceptPath(FIRST_CALENDAR.id), superuserToken)).toEqual(INVITATION_NOT_FOUND);
    expect(await api('POST', declinePath(FIRST_CALENDAR.id), superuserToken)).toEqual(INVITATION_NOT_FOUND);
    // A calendar that does not exist answers the same.
    expect(await api('POST', acceptPath('0000000000000000000000000Z'), acceptsToken)).toEqual(INVITATION_NOT_FOUND);
    expect(await api('POST', declinePath('0000000000000000000000000Z'), acceptsToken)).toEqual(INVITATION_NOT_FOUND);
    // The Administrator's link is as it was.
    expect((await linkItems(FIRST_CALENDAR.id, subOf(adminToken)))[0]).toMatchObject({ role: 'admin', state: 'accepted' });
  });
});

// One address invited by the two calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 5.1, 5.4
// and 5.5): the first invitation makes the account, the second finds it, and the two Administrators
// are answered the same, so neither learns whether the address had an account. The person who has
// an account is told by the mailer's mail, which names no calendar and nobody; it is read in the
// fake mail. The throw-away person, `invite-both`, is removed before and after, and the fake mail
// forgets their mails. The tests share state and run in order.
//
// Explained in simple words in docs/journeys/backend/invitation-two-calendars.md.
describe('a person invited by two calendars has one account, and the two answers look the same', () => {
  const BOTH = 'invite-both';
  const email = addressOf(BOTH);
  const DETAILS = { givenName: 'Dora', familyName: 'Duecalendari', address: 'Via Doppia 2\n50100 Firenze' };
  let brunoToken: string;
  let id: string;
  let token: string;

  beforeAll(async () => {
    await removePersonIfPresent(BOTH);
    await forgetMailsTo(email);
    brunoToken = await signIn(BRUNO, BRUNO_PASSWORD);
  });
  afterAll(async () => {
    await removePersonIfPresent(BOTH);
    await forgetMailsTo(email);
  });

  it('the two Administrators invite the same address: 202 both times, the same body with the same userId, and one account', async () => {
    const first = await api('POST', invitePath(FIRST_CALENDAR.id), adminToken, { email });
    id = (await idOf(email)) as string;
    // Cognito's invitation, for an address with no account, is not mailed locally.
    expect(await mailsTo(email)).toEqual([]);

    const second = await api('POST', invitePath(SECOND_CALENDAR.id), brunoToken, { email });

    expect(first.status).toBe(202);
    expect(second.status).toBe(first.status);
    expect(first.body).toEqual({ userId: id, email, status: 'pending' });
    // The same fields and the same values: nothing tells the second Administrator of the account.
    expect(Object.keys(second.body ?? {}).sort()).toEqual(Object.keys(first.body ?? {}).sort());
    expect(second.body).toEqual(first.body);
    // One account for the address, linked to both calendars.
    expect(await idOf(email)).toBe(id);
    expect((await linkItems(FIRST_CALENDAR.id, id))[0]).toMatchObject({ state: 'pending', invitedBy: { id: subOf(adminToken), role: 'admin' } });
    expect((await linkItems(SECOND_CALENDAR.id, id))[0]).toMatchObject({ state: 'pending', invitedBy: { id: subOf(brunoToken), role: 'admin' } });
  });

  it('the second invitation is the mailer\'s mail, "An invitation is waiting for you", which names no calendar and no inviter; the first sent none', async () => {
    const mails = await waitForMails(email, 1);
    expect(mails).toHaveLength(1);
    const [mail] = mails;
    expect(mail?.to).toEqual([email]);
    expect(mail?.subject).toBe('An invitation is waiting for you');
    expect(mail?.text).toContain('Hello, you have been invited to a calendar. Sign in at https://example.com to accept or decline.');
    expect(mail?.attachments).toEqual([]);
    // Neither calendar's name, and nothing of either Administrator, anywhere in the mail.
    const whole = `${mail?.subject}\n${mail?.text}\n${mail?.html}`;
    for (const word of [FIRST_CALENDAR.name, SECOND_CALENDAR.name, 'Studio', 'Ada', 'Lovelace', ADMIN, 'Bruno', 'Munari', BRUNO, FIRST_CALENDAR.id, SECOND_CALENDAR.id]) {
      expect(whole).not.toContain(word);
    }
  });

  it('GET /me shows the two invitations sorted by the calendars\' names; accepting one leaves the other waiting', async () => {
    await setPasswordOf(id, THROWAWAY_PASSWORD);
    token = await signIn(email, THROWAWAY_PASSWORD);
    const invitation = (calendar: { id: string; name: string }) => ({ ...calendarAs(calendar, 'user'), invitedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) as unknown });

    const me = await api('GET', '/me', token);
    expect(me.status).toBe(200);
    expect(me.body).toEqual({
      id,
      email,
      givenName: null,
      familyName: null,
      address: null,
      superuser: false,
      calendars: [],
      invitations: [invitation(FIRST_CALENDAR), invitation(SECOND_CALENDAR)],
    });

    expect((await api('PUT', '/me', token, DETAILS)).status).toBe(200);
    const accepted = await api('POST', acceptPath(SECOND_CALENDAR.id), token);
    expect(accepted.status).toBe(200);
    expect(accepted.body).toEqual({ id, email, ...DETAILS, superuser: false, calendars: [calendarAs(SECOND_CALENDAR, 'user')], invitations: [invitation(FIRST_CALENDAR)] });
    expect((await linkItems(FIRST_CALENDAR.id, id))[0]).toMatchObject({ state: 'pending', acceptedAt: null });
    expect((await linkItems(SECOND_CALENDAR.id, id))[0]).toMatchObject({ state: 'accepted' });
  });

  it('each Administrator\'s list shows the state of their own link only, and neither answer holds anything of the other calendar', async () => {
    const ofFirst = await api('GET', invitePath(FIRST_CALENDAR.id), adminToken);
    const ofSecond = await api('GET', invitePath(SECOND_CALENDAR.id), brunoToken);
    const rowIn = (res: typeof ofFirst) => (res.body?.users as { email: string }[]).find((user) => user.email === email);

    // The first calendar's invitation still waits: no detail, though the account holds all three
    // and the person accepted the other calendar.
    expect(rowIn(ofFirst)).toEqual({ userId: id, email, invitedAt: expect.any(String), status: 'pending' });
    expect(rowIn(ofSecond)).toEqual({ userId: id, email, invitedAt: expect.any(String), status: 'accepted', ...DETAILS, acceptedAt: expect.any(String) });

    const firstText = JSON.stringify(ofFirst.body);
    const secondText = JSON.stringify(ofSecond.body);
    for (const word of [SECOND_CALENDAR.id, SECOND_CALENDAR.name, BRUNO, DARIO, DETAILS.familyName]) expect(firstText).not.toContain(word);
    for (const word of [FIRST_CALENDAR.id, FIRST_CALENDAR.name, ADMIN, CARLA]) expect(secondText).not.toContain(word);
    // Each invitation has its own instant: the second calendar's is not the first's.
    expect((rowIn(ofSecond) as { invitedAt?: string }).invitedAt).toBe((await linkItems(SECOND_CALENDAR.id, id))[0]?.invitedAt);
    expect((rowIn(ofFirst) as { invitedAt?: string }).invitedAt).toBe((await linkItems(FIRST_CALENDAR.id, id))[0]?.invitedAt);
  });
});

// A pending invitation sent again, POST /calendars/{calendarId}/users/{userId}/invitation
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 5.3 and 9.3). Two throw-away people are invited
// through the route by the first calendar's Administrator: `resend-pending`, who is then given a
// permanent password, as a person who has signed in, and `resend-new`, who never signs in. Both
// are removed before and after, and the fake mail forgets the first one's mails.
//
// Explained in simple words in docs/journeys/backend/invitation-sent-again.md.
describe('an invitation sent again', () => {
  const PENDING = 'resend-pending';
  const NEW = 'resend-new';
  const pendingEmail = addressOf(PENDING);
  let pendingId: string;
  let newId: string;

  const removePeople = async () => {
    for (const name of [PENDING, NEW]) await removePersonIfPresent(name);
    await forgetMailsTo(pendingEmail);
  };
  beforeAll(async () => {
    await removePeople();
    pendingId = await invite(FIRST_CALENDAR.id, adminToken, PENDING);
    await setPasswordOf(pendingId, THROWAWAY_PASSWORD);
    newId = await invite(FIRST_CALENDAR.id, adminToken, NEW);
  });
  afterAll(removePeople);

  it('for a pending person who has signed in: 202 with the address and pending, one more invitation counted, and the mailer\'s mail', async () => {
    // The invitation itself, to an address with no account, put nothing in the fake mail.
    expect(await mailsTo(pendingEmail)).toEqual([]);
    const counted = await invitationsCounted(FIRST_CALENDAR.id);

    const res = await api('POST', resendPath(FIRST_CALENDAR.id, pendingId), adminToken);
    expect(res).toEqual({ status: 202, body: { userId: pendingId, email: pendingEmail, status: 'pending' } });
    expect(await invitationsCounted(FIRST_CALENDAR.id)).toBe(counted + 1);

    const mails = await waitForMails(pendingEmail, 1);
    expect(mails).toHaveLength(1);
    expect(mails[0]?.to).toEqual([pendingEmail]);
    expect(mails[0]?.subject).toBe('An invitation is waiting for you');
    expect(mails[0]?.text).not.toContain(FIRST_CALENDAR.name);
    // The link is as the invitation wrote it.
    expect((await linkItems(FIRST_CALENDAR.id, pendingId))[0]).toMatchObject({ state: 'pending', acceptedAt: null, declinedAt: null });
  });

  it('for an accepted link: 409 not_pending, and nothing counted', async () => {
    const counted = await invitationsCounted(FIRST_CALENDAR.id);
    const res = await api('POST', resendPath(FIRST_CALENDAR.id, (await idOf(ALICE)) as string), adminToken);
    expect(res).toEqual({ status: 409, body: { error: 'not_pending', message: 'The invitation is not pending' } });
    expect(await invitationsCounted(FIRST_CALENDAR.id)).toBe(counted);
  });

  it('an identifier no account has, the Administrator\'s own, and a person of the second calendar alone: 404 user_not_found, the same answer', async () => {
    const counted = await invitationsCounted(FIRST_CALENDAR.id);
    expect(await api('POST', resendPath(FIRST_CALENDAR.id, '00000000-0000-4000-8000-000000000000'), adminToken)).toEqual(USER_NOT_FOUND);
    expect(await api('POST', resendPath(FIRST_CALENDAR.id, subOf(adminToken)), adminToken)).toEqual(USER_NOT_FOUND);
    // An account that exists and has no link to this calendar is answered as one that does not exist.
    expect(await api('POST', resendPath(FIRST_CALENDAR.id, (await idOf(DARIO)) as string), adminToken)).toEqual(USER_NOT_FOUND);
    expect(await invitationsCounted(FIRST_CALENDAR.id)).toBe(counted);
  });

  it('a User is 403; a person of the second calendar alone 404 calendar_not_found; a malformed identifier 400', async () => {
    expect(await api('POST', resendPath(FIRST_CALENDAR.id, pendingId), aliceToken)).toEqual(FORBIDDEN);
    expect(await api('POST', resendPath(FIRST_CALENDAR.id, pendingId), await signIn(BRUNO, BRUNO_PASSWORD))).toEqual(CALENDAR_NOT_FOUND);
    expect(await api('POST', resendPath(SECOND_CALENDAR.id, pendingId), adminToken)).toEqual(CALENDAR_NOT_FOUND);
    expect(await api('POST', resendPath(FIRST_CALENDAR.id, 'not-a-person'), adminToken)).toEqual({ status: 400, body: { error: 'invalid_request', message: 'Invalid input: userId' } });
    // None of them sent a second mail.
    expect(await mailsTo(pendingEmail)).toHaveLength(1);
  });

  it('for an account that never signed in the route asks Cognito to resend, which cognito-local cannot do: locally 500, the invitation counted all the same', async () => {
    const counted = await invitationsCounted(FIRST_CALENDAR.id);
    const res = await api('POST', resendPath(FIRST_CALENDAR.id, newId), adminToken);
    expect(res).toEqual({ status: 500, body: { error: 'internal_error', message: 'Could not send the invitation again' } });
    expect(await invitationsCounted(FIRST_CALENDAR.id)).toBe(counted + 1);
    // The link still waits, and the mailer was not started for this person.
    expect((await linkItems(FIRST_CALENDAR.id, newId))[0]).toMatchObject({ state: 'pending' });
    expect(await mailsTo(addressOf(NEW))).toEqual([]);
  });
});

// A calendar's invitations of one local day, CALENDARS_LIMITS.invitationsPerDay of them, the ones
// sent again included (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.1 and decision K24). The count
// of the first calendar is written one below the limit straight in the local table `mail`, so that
// one invitation reaches it. The counts of both calendars are removed before and after, and so are
// the three throw-away people: `limit-last`, `limit-over` and `limit-other`.
//
// Explained in simple words in docs/journeys/backend/invitation-daily-limit.md.
describe('the day\'s limit of invitations', () => {
  const LAST = 'limit-last';
  const OVER = 'limit-over';
  const OTHER = 'limit-other';
  const LIMIT = CALENDARS_LIMITS.invitationsPerDay;
  let lastId: string;

  const cleanUp = async () => {
    for (const name of [LAST, OVER, OTHER]) await removePersonIfPresent(name);
    await forgetInvitationsCounted(FIRST_CALENDAR.id);
    await forgetInvitationsCounted(SECOND_CALENDAR.id);
  };
  beforeAll(async () => {
    await cleanUp();
    await putMailItem({ PK: `INVITES#${FIRST_CALENDAR.id}`, SK: today, count: LIMIT - 1 });
  });
  afterAll(cleanUp);

  it('the last invitation of the day is sent: 202, and the count is at the limit', async () => {
    expect(LIMIT).toBe(20);
    lastId = await invite(FIRST_CALENDAR.id, adminToken, LAST);
    expect(await invitationsCounted(FIRST_CALENDAR.id)).toBe(LIMIT);
  });

  it('one more is 429 invitation_limit_reached and makes nothing: no account, no link, the count as it was; the same answer for an address that has an account', async () => {
    expect(await api('POST', invitePath(FIRST_CALENDAR.id), adminToken, { email: addressOf(OVER) })).toEqual(LIMIT_REACHED);
    expect(await idOf(addressOf(OVER))).toBeUndefined();
    expect(await listedRow(FIRST_CALENDAR.id, adminToken, addressOf(OVER))).toBeUndefined();

    // A person of the second calendar alone has an account and no link to the first.
    expect(await api('POST', invitePath(FIRST_CALENDAR.id), adminToken, { email: DARIO })).toEqual(LIMIT_REACHED);
    expect(await linkItems(FIRST_CALENDAR.id, (await idOf(DARIO)) as string)).toEqual([undefined, undefined]);
    expect(await listedRow(FIRST_CALENDAR.id, adminToken, DARIO)).toBeUndefined();

    expect(await invitationsCounted(FIRST_CALENDAR.id)).toBe(LIMIT);
  });

  it('an invitation sent again is refused the same', async () => {
    expect(await api('POST', resendPath(FIRST_CALENDAR.id, lastId), adminToken)).toEqual(LIMIT_REACHED);
    expect(await invitationsCounted(FIRST_CALENDAR.id)).toBe(LIMIT);
  });

  it('the second calendar is not affected: its Administrator invites, and its own count is 1', async () => {
    await invite(SECOND_CALENDAR.id, await signIn(BRUNO, BRUNO_PASSWORD), OTHER);
    expect(await invitationsCounted(SECOND_CALENDAR.id)).toBe(1);
    expect(await invitationsCounted(FIRST_CALENDAR.id)).toBe(LIMIT);
  });
});
