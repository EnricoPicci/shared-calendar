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
  api,
  createPerson,
  idOf,
  putLink,
  removePersonIfPresent,
  scanMessages,
  signIn,
  subOf,
  type MadePerson,
} from './setup';

// The Hello World journeys (docs/IMPLEMENTATION_PLAN.md step 9), end to end through sam local: the
// sign-in, the route POST /hello for each kind of caller, and what API Gateway answers a request
// with no token or a wrong one. Then two blocks: what a person reads about themself, and the list
// of a calendar's Users. The tests run in order and share tokens.
//
// The people are the seeded ones, who sign in with their e-mail address, and throw-away people made
// straight in the local stack (createPerson), removed before and after: no route creates a person.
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

beforeAll(async () => {
  // A run that was interrupted leaves the throw-away person behind; making it again would fail.
  await removePersonIfPresent(NEW_PERSON);
  newPerson = await createPerson(NEW_PERSON, { details: false, calendarId: null });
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
    expect(await api('GET', '/calendar/settings', newPersonToken)).toEqual(notFound);
    // The same for a person of the second calendar only: the route works on the first.
    expect(await api('GET', '/calendar/settings', await signIn(DARIO, DARIO_PASSWORD))).toEqual(notFound);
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
