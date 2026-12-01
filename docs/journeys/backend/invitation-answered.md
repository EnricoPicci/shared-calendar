# The "an invitation accepted, and one declined" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/journeys.test.ts` |
| `describe` | `an invitation accepted, and one declined` |
| Tests | 1. "the Administrator invites an address that has no account: 202 pending, an account, a pending link, and a row of the list with the address only"<br>2. "who may not invite, and what is refused: a User 403, a person of the second calendar alone 404, a bad address 400, the same address again and the Administrator's own 409 already_invited"<br>3. "the invited person signs in: GET /me shows the invitation and no detail, the calendar answers 404, and accepting answers 409 details_required"<br>4. "PUT /me stores the three details: a missing or empty detail, an email or a language field is 400 and stores nothing; the Administrator still sees the address only"<br>5. "accepting answers 200 with the calendar among calendars; the calendar opens to the person as a User; the Administrator's list shows the details and acceptedAt"<br>6. "a second person declines: 200, the invitation gone from GET /me, the link declined, a row with declined and no detail, the calendar still 404; a second answer is 404 invitation_not_found"<br>7. "the person who declined is invited again: 202 with the same userId, one more invitation counted, the link pending anew, the mailer's mail, the invitation back in GET /me; then they accept, with their two names and no postal address"<br>8. "a calendar that never invited the person is 404 invitation_not_found, for accepting and for declining, whoever asks" |
| Runs against | the local stack: the API on port 3000 (`sam local start-api`), the functions' invoke on port 3001 (`npm run local:lambda`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake mail on port 8025 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the details of a person](../concepts.md#the-details-of-a-person),
[a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[invitations in the journeys](../concepts.md#invitations-in-the-journeys),
[mail in the journeys](../concepts.md#mail-in-the-journeys),
[the calendar in the path](../concepts.md#the-calendar-in-the-path).

## What this block proves

- An Administrator invites a person as a User by their e-mail address, and an address with no
  account gets one at once, with no detail (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 5.1
  and 9.3).
- The invited person accepts or declines. Accepting needs the first and the last name, which
  the person types themself through `PUT /me`: until then it answers `409 details_required`.
  The postal address is optional: a person who gives none accepts all the same, and the
  Administrator reads `null` in its place (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 4.2,
  5.2 and 9.2).
- A `pending` or a `declined` link opens nothing, and shows the Administrator the address and the
  state only; the details appear once the person has accepted
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` decision K12 and section 8.1).
- A person who declined may be invited again: their link becomes `pending` anew, the invitation
  is counted, and the mailer's mail tells them, since they have an account. A `pending` or an
  `accepted` link is `409 already_invited` (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 3.2
  and 5.1).
- A person who has no pending invitation to a calendar is answered `404 invitation_not_found`,
  whatever else is true of them or of the calendar (`docs/MULTI_CALENDAR_ARCHITECTURE.md`
  section 9.2).

## Who takes part

| Person | What they are | In the block |
|---|---|---|
| `admin@example.com` (seeded) | the Administrator of the first calendar | invites, and reads the list of the calendar's Users |
| `invite-accept` (`ACCEPTS`) | an address with no account when the block starts | is invited, signs in, types their details and accepts |
| `invite-decline` (`DECLINES`) | another address with no account | is invited in test 6, types their details and declines; is invited again in test 7, and accepts |
| `invite-nobody` (`NOBODY`) | an address that is refused every time it is invited | never gets an account |
| `alice@example.com` (seeded) | a User of both calendars | may not invite; their address is already linked |
| `bruno@example.com`, `dario@example.com` (seeded) | the Administrator and a User of the second calendar | may not invite to the first |
| `hello-new` (`NEW_PERSON`) | the file's person with no detail and no link | has no invitation to answer |
| `superuser@example.com` (seeded) | the super-user | has no invitation to answer |

## Before the block starts

The file's `beforeAll` made `hello-new`, read the calendar's time zone from
`GET /calendars/{calendarId}/settings` to work out today's local date (`today`), and deleted the count of
today's invitations of both seeded calendars. The file's test 1 signed in `alice@example.com`,
`admin@example.com`, the super-user and `hello-new`; the block uses those four tokens. The
blocks before, `profiles` and `the users of a calendar`, removed their throw-away people and left
the seeded links as they were.

The block's `beforeAll` removes `invite-accept`, `invite-decline` and `invite-nobody` if an
earlier run left them (`removePersonIfPresent()`), and has the fake mail forget the mails to
`invite-decline@example.com` (`forgetMailsTo()`).

The tests run in order and share state: the identifier of `invite-accept` (`acceptsId`), the
instant of their invitation (`invitedAt`) and their token (`acceptsToken`); the identifier of
`invite-decline` (`declinesId`) and their token (`declinesToken`).

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
        actor A as admin
        participant API as the API
        participant C as cognito-local
        participant T as table calendar
        actor P as invite-accept
    end
    A->>API: invite the address to the first calendar
    API->>C: no account: make one
    API->>T: the link, pending
    API-->>A: 202 userId, email, pending
    Note over C,P: the test sets a permanent password (setPasswordOf)
    P->>API: accept the invitation
    API-->>P: 409 details_required
    P->>API: PUT /me, the three details
    API->>C: store them
    P->>API: accept the invitation
    API->>T: the link, accepted
    API-->>P: 200, the calendar among calendars
```

## Test 1: the invitation

1. The test checks that no account has the address `invite-accept@example.com` (`idOf()`), and
   reads the first calendar's count of today's invitations (`invitationsCounted()`).
2. `admin@example.com` calls `POST /calendars/<first calendar>/users` with
   `{ email: 'invite-accept@example.com' }`. The handler finds no account for the address, counts
   the invitation, has Cognito make the account, and writes the link.

The test checks that:

- the answer is `202`;
- an account now has the address, and the answer is exactly
  `{ userId, email, status: 'pending' }` with that account's identifier;
- the count of today's invitations is one more than before;
- the row of the person in `GET /calendars/<first calendar>/users`, asked by
  `admin@example.com` (`listedRow()`), is exactly `{ userId, email, invitedAt, status: 'pending' }`,
  with the `invitedAt` of the stored link.

In the table, the test checks that both items of the link (`linkItems()`) hold the first
calendar, the person's identifier, the role `user`, the state `pending`, an `invitedAt` that is
an instant, `invitedBy` `{ id, role: 'admin' }` with the identifier of `admin@example.com`, and
`null` for `acceptedAt` and `declinedAt`.

## Test 2: who may not invite, and what is refused

Each call is `POST /calendars/{calendarId}/users`. The test checks each answer exactly, but for
the unknown field, where it checks the status and the code:

| Who | Which calendar | Body | Answer |
|---|---|---|---|
| `alice@example.com` | the first | the address of `invite-nobody` | `403 forbidden`: a User of the calendar |
| `bruno@example.com`, who signs in here | the first | the same | `404 calendar_not_found` |
| `dario@example.com`, who signs in here | the first | the same | `404 calendar_not_found` |
| `admin@example.com` | the second | the same | `404 calendar_not_found` |
| `admin@example.com` | the first | `{ email: 'not-an-address' }` | `400 invalid_request`, "Invalid input: email" |
| `admin@example.com` | the first | `{}` | the same `400` |
| `admin@example.com` | the first | the address of `invite-nobody` and `role: 'admin'` | `400 invalid_request`: the body takes the address and nothing else |
| `admin@example.com` | the first | the address of `invite-accept` | `409 already_invited` |
| `admin@example.com` | the first | the same address in capital letters, with spaces around | `409 already_invited`: the address is trimmed and put in lower case before it is looked up (`EmailAddress` in `shared/src/user.ts`) |
| `admin@example.com` | the first | `admin@example.com` | `409 already_invited`: the Administrator has a link to their own calendar |
| `admin@example.com` | the first | `alice@example.com` | `409 already_invited`: an accepted User has a link too |

The handler answers `409 already_invited` for an account that has a `pending` or an `accepted`
link to the calendar of the path, whatever the link's role. It reveals nothing: the calendar is
the caller's own. A `declined` link is not refused: test 7.

Then the test checks that no account has the address of `invite-nobody`, that the count of
today's invitations is what it was when the test started, and, in the table, that the link of
`invite-accept` is still `pending` with the `invitedAt` of test 1.

## Test 3: the invited person signs in

1. `setPasswordOf()` gives the account of `invite-accept` the permanent password
   `THROWAWAY_PASSWORD`, straight in cognito-local: Cognito's invitation and its temporary
   password are not mailed locally.
2. The person signs in with their address. The test checks that the `sub` of their token is the
   `userId` of test 1.
3. `GET /me`. The test checks that the answer is `200` and exactly: the identifier, the address,
   `null` for the first name, the last name and the postal address, `superuser: false`,
   `calendars` empty, and `invitations` one entry: the first calendar with its name, the role
   `user` and the `invitedAt` of the link.
4. The test checks that `GET /calendars/{calendarId}/settings` and `GET /calendars/<first calendar>/users` are
   both exactly `404 calendar_not_found`: a pending link does not pass the gate.
5. `POST /me/invitations/<first calendar>/accept`. The test checks that the answer is exactly
   `409 { error: 'details_required', message: 'Type your first name and last name before
   accepting' }`.

In the table, the test checks that the link is still `pending`, with `acceptedAt` `null`.

## Test 4: the person types their details

1. Five bodies of `PUT /me` are refused. The test checks that each answer is `400` with the code
   `invalid_request`: the first and the last name without the field of the postal address (no
   address is said with `null`, never by leaving the field out); the three details with an
   empty postal address; the three details with an `email`; the three details with a
   `language`; an empty body. The body is checked by `UpdateMeBody` of `shared/src/person.ts`:
   exactly the three details, each by its rule, the postal address being a text or `null`.
2. The test checks that `GET /me` still answers the address and `null` for the three details,
   and that accepting is still exactly `409 details_required`.
3. `PUT /me` with `DETAILS` (Ines, Accetta, a postal address on two lines). The test checks that
   the answer is `200` and exactly the person as `GET /me` answers them, with the three details,
   no calendar and the invitation of test 3; and that `GET /me` then answers the same.
4. The test checks that the row of the person in the Administrator's list is still exactly
   `{ userId, email, invitedAt, status: 'pending' }`: the details are in the account, and the
   Administrator does not see them while the link is pending.

## Test 5: the person accepts

`POST /me/invitations/<first calendar>/accept`, with no body. The handler reads the caller's own
link and account, named by the identifier of the token, and writes the link `accepted`. It asks
no gate: the caller has no access to the calendar yet.

The test checks that:

- the answer is `200` and exactly the person with their details, `calendars` the first calendar
  with the role `user`, and `invitations` empty; `GET /me` then answers the same;
- with the same token, `GET /calendars/{calendarId}/settings` is `200`, and
  `GET /calendars/<first calendar>/users` is exactly `403 forbidden`: the person is a User of
  the calendar from this request on, with no new sign-in;
- the row of the person in the Administrator's list is exactly `userId`, `email`, the
  `invitedAt` of test 1, `status: 'accepted'`, the three details, and the `acceptedAt` of the
  stored link;
- accepting again and declining are both exactly `404 { error: 'invitation_not_found',
  message: 'No invitation to this calendar' }`.

In the table, the test checks that both items of the link hold the role `user`, the state
`accepted`, the `invitedAt` of test 1, an `acceptedAt` that is an instant and `declinedAt`
`null`; and, after the two refused answers, that the link is still `accepted` with `declinedAt`
`null`.

## Test 6: a second person declines

1. `admin@example.com` invites `invite-decline@example.com` (`invite()`, which checks the `202`
   and its body as in test 1). `setPasswordOf()` gives the account a password and the person
   signs in.
2. The person stores the same `DETAILS` with `PUT /me`; the test checks the `200`.
3. `POST /me/invitations/<first calendar>/decline`. The handler asks for no detail: the test
   gives the person their details first so that the next checks show they stay the person's own.

The test checks that:

- the answer is `200` and exactly the person with their details, and both `calendars` and
  `invitations` empty; `GET /me` then answers the same;
- the row of the person in the Administrator's list is exactly
  `{ userId, email, invitedAt, status: 'declined' }`: no detail, although the account holds all
  three;
- `GET /calendars/{calendarId}/settings` with the person's token is exactly `404 calendar_not_found`;
- accepting and declining again are both exactly `404 invitation_not_found`.

In the table, the test checks that both items of the link hold the role `user`, the state
`declined`, `acceptedAt` `null` and a `declinedAt` that is an instant; and, after the two
refused answers, that the link is still `declined` with `acceptedAt` `null`.

## Test 7: the person who declined is invited again

`invite-decline` starts with the `declined` link, the details and the token of test 6.

1. The test reads the link as it is (`linkItems()`) and checks that it is `declined`; reads the
   first calendar's count of today's invitations; and checks that the fake mail holds no mail
   for `invite-decline@example.com` (`mailsTo()`): the invitation of test 6 was Cognito's, which
   is not mailed locally.
2. `admin@example.com` calls `POST /calendars/<first calendar>/users` with the address of
   `invite-decline`. The handler finds the account and its link; a `declined` link is not
   refused. It counts the invitation, leaves the account as it is, writes the link `pending`
   in the place of the declined one (`inviteUser()`) and starts the mailer with the kind
   `invitation`, as for any address that has an account.

The test checks that:

- the answer is exactly `202 { userId, email, status: 'pending' }`, with the `userId` of test 6,
  and the address still has that same account (`idOf()`);
- the count of today's invitations is one more than before;
- after a wait (`waitForMails()`), the fake mail holds exactly one mail for the address,
  addressed to it alone, with the subject "An invitation is waiting for you";
- the row of the person in the Administrator's list is exactly
  `{ userId, email, invitedAt, status: 'pending' }`, with the new `invitedAt` and no detail;
- `GET /me` with the person's token is `200` and exactly the person with their details,
  `calendars` empty, and `invitations` one entry: the first calendar with its name, the role
  `user` and the new `invitedAt`;
- `GET /calendars/{calendarId}/settings` with the person's token is exactly `404 calendar_not_found`: the
  link is pending.

In the table, the test checks that both items of the link hold the first calendar, the person's
identifier, the role `user`, the state `pending`, an `invitedAt` that is an instant, `invitedBy`
`{ id, role: 'admin' }` with the identifier of `admin@example.com`, and `null` for `acceptedAt`
and `declinedAt`; that the two items hold the same `invitedAt`; and that it is later than the
`invitedAt` of the declined link.

3. `admin@example.com` invites the same address once more. The test checks that the answer is
   exactly `409 already_invited`, and that the count has not moved: the link is pending again.
4. The person calls `PUT /me` with their two names and `address: null`: the postal address is
   optional, and `null` takes away the one typed in test 6. The test checks that the answer is
   `200` and exactly the person with the two names, `address` `null` and the invitation
   waiting.
5. The person calls `POST /me/invitations/<first calendar>/accept`. Their account holds the two
   names, so nothing more is asked.

The test checks that:

- the answer is `200` and exactly the person with their two names and `address` `null`,
  `calendars` the first calendar with the role `user`, and `invitations` empty;
- the row of the person in the Administrator's list has the status `accepted`, the two names
  and `address` `null`;
- `GET /calendars/{calendarId}/settings` with the same token is `200`;
- one more invitation of the address is exactly `409 already_invited`, as for any accepted User.

In the table, the test checks that both items of the link hold the state `accepted`, the
`invitedAt` of the second invitation, an `acceptedAt` that is an instant and `declinedAt`
`null`.

## Test 8: no invitation to answer

The test checks that each of these, for `…/accept` and for `…/decline`, is exactly
`404 invitation_not_found`:

| Who | Which calendar | Why |
|---|---|---|
| `invite-accept` | the second | that calendar never invited them |
| `hello-new` | the first | no link; they have no detail either, and are not told `details_required`: the handler looks for the invitation first |
| `admin@example.com` | the first | their link is accepted, not pending |
| the super-user | the first | a super-user is linked to no calendar |
| `invite-accept` | `0000000000000000000000000Z`, a well-formed identifier no calendar has | the calendar does not exist |

In the table, the test checks that `invite-accept` has no link to the second calendar (neither
item), and that the link of `admin@example.com` to the first calendar still has the role `admin`
and the state `accepted`.

## What the block leaves

The `afterAll` removes `invite-accept`, `invite-decline` and `invite-nobody`: their links, then
their accounts (`removePersonIfPresent()`), and has the fake mail forget the mail of test 7.
What stays is the first calendar's count of today's invitations, 3 after this block when the
file ran from its start: one for each of the two people invited, and one for the second
invitation of `invite-decline`. The block after counts from whatever it finds. The seeded people, calendars and links
are as they were.

## If the block fails halfway

A failed test does not stop the block. Tests 2 to 5 and 8 need the invitation of test 1
(`acceptsId`, `invitedAt`); tests 4, 5 and 8 the token of test 3; test 5 the details of test 4.
Test 6 needs nothing of the other tests of the block. Test 7 needs all of test 6: the account
and its identifier, the token, the details and the declined link; if test 6 stops before the
person declines, test 7 fails at its first check. All need the tokens of the file's test 1.

The `afterAll` removes the three people and the mail whatever happens, straight in the local stack; should
the run be killed first, the next run's `beforeAll` of the block removes them before test 1
invites again. The count of invitations is deleted by the next run's file `beforeAll`.

## Where in the code

| What | Where |
|---|---|
| The routes | `POST /calendars/{calendarId}/users`: `backend/src/handlers/inviteUser.ts`; `PUT /me`: `backend/src/handlers/updateMe.ts`; `POST /me/invitations/{calendarId}/accept`: `backend/src/handlers/acceptInvitation.ts`; `POST /me/invitations/{calendarId}/decline`: `backend/src/handlers/declineInvitation.ts`; `GET /me`: `backend/src/handlers/getMe.ts`; `GET /calendars/{calendarId}/users`: `backend/src/handlers/listCalendarUsers.ts` |
| The bodies and the answers | `InviteUserBody`, `InvitationResponse` in `shared/src/calendar/calendars.ts`; `UpdateMeBody`, `PersonResponse` in `shared/src/person.ts`; `EmailAddress` in `shared/src/user.ts` |
| The account | `findPersonByEmail()`, `createInvitedPerson()`, `getPerson()`, `updatePersonDetails()` in `backend/src/lib/cognito.ts` |
| The link | `readLink()`, `inviteUser()`, `acceptLink()`, `declineLink()` in `backend/src/lib/calendarDb.ts` |
| The count | `countInvitation()` in `backend/src/lib/mailDb.ts` |
| The mailer's mail | `startMailer()` in `backend/src/lib/lambdaInvoke.ts`; the kind `invitation` in `backend/src/handlers/mailer.ts` |
| The answer of the routes under `/me` | `readMe()` in `backend/src/lib/me.ts` |
| Helpers | in the file: `invitePath()`, `acceptPath()`, `declinePath()`, `calendarAs()`, `invitationsCounted()`, `linkItems()`, `listedRow()`, `invite()`; in `backend/tests/integration/setup.ts`: `setPasswordOf()`, `addressOf()`, `idOf()`, `removePersonIfPresent()`, `signIn()`, `subOf()`, `api()`, `mailsTo()`, `waitForMails()`, `forgetMailsTo()` |
| Constants | `ACCEPTS`, `DECLINES`, `NOBODY`, `DETAILS`, `NO_DETAILS`, `DETAILS_REQUIRED`, and the variables `declinesId`, `declinesToken`, in the block; the file's `FORBIDDEN`, `CALENDAR_NOT_FOUND`, `INVITATION_NOT_FOUND`, `ALREADY_INVITED`, `NEW_PERSON`; `THROWAWAY_PASSWORD`, `FIRST_CALENDAR`, `SECOND_CALENDAR` and the seeded people's addresses and passwords in `backend/tests/integration/setup.ts` |
