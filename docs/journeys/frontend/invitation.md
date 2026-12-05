# The "invitation" journey, in simple words

| | |
|---|---|
| Test file | `frontend/tests/integration/login.service.test.ts` |
| `describe` | `the invitation` |
| Tests | 1. "the Administrator invites the address: the answer is an identifier, the address in lower case and pending, no password; the list shows the address and the state, nothing else"<br>2. "with a temporary password, the first sign-in asks for a new one; the one chosen signs the person in"<br>3. "the person's own read shows the invitation waiting, no calendar and no detail; the calendar does not answer them yet"<br>4. "the details saved and the invitation accepted: the calendar is theirs as a User, its routes answer, and the list shows them accepted, with their name" |
| Runs against | the local stack: the API on port 3000 for every call of `UsersService`, `MeService` and `CalendarService`, and cognito-local on port 9229 for the sign-ins and the temporary password (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the details of a person](../concepts.md#the-details-of-a-person),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[invitations in the journeys](../concepts.md#invitations-in-the-journeys),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving),
[an account with no link](../concepts.md#an-account-with-no-link),
[the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys).

## What this block proves

- A calendar's Administrator invites a person who has no account by typing an e-mail address,
  and gets back an identifier, the address and `pending`: no password, and nothing about the
  person (`docs/ARCHITECTURE.md` section 4, "Inviting a User";
  `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.1).
- Until the person accepts, the Administrator's list shows the address and the state of the
  invitation, nothing else; once they accept, it shows their three details too
  (`docs/ARCHITECTURE.md` section 4, "The Users of a calendar").
- The invited person signs in for the first time with a temporary password and chooses their own
  (`docs/FRONTEND_SERVICES.md` section 4.9). Their own read, `GET /me`, shows the invitation
  waiting; the calendar itself answers them `404 calendar_not_found` until they accept
  (`docs/ARCHITECTURE.md` section 4, "The person").
- The person types their three details, accepts, and from the next request the calendar is theirs
  as a User (`docs/ARCHITECTURE.md` section 4, "Accepting and declining";
  `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 4.2 and 5.2).

## Who takes part

- **The Administrator of the first calendar** (`admin@example.com`, the calendar "Studio Ada",
  the file's `CALENDAR`). They invite and read the list of the calendar's Users, through one
  `UsersService` built for that calendar (`docs/FRONTEND_SERVICES.md` section 13).
- **`fe-invited`**: the throw-away person of the block, the address `fe-invited@example.com`.
  The block does not make their account: the invitation does. They sign in with a `LoginService`
  and a store of their own (`invited`), read and write their own data through `MeService`
  (`docs/FRONTEND_SERVICES.md` section 23), and read a week of the calendar through
  `CalendarService`.
- **cognito-local**, the local stand-in for Cognito. It keeps the account, gives the challenge of
  a temporary password and takes the answer. It mails nothing: the invitation's own temporary
  password is only printed in its log (`docs/ARCHITECTURE.md` section 8, "The invitation,
  locally"), which the block does not read.
- **The Administrator of the second calendar** (`bruno@example.com`) takes part only inside the
  helper `removePerson()`.

## Before the block starts

The tests of the file before the block sign `alice@example.com` and `admin@example.com` in and
call `POST /hello`; the block before it, `first sign-in with a temporary password`, removes its
own person, `fe-first`. Neither leaves anything this block uses.

The block's `beforeAll` does two things:

1. `removePerson('fe-invited')` removes the person an earlier run left: their link to each of
   the two seeded calendars, through the API, and with the last link their account
   ([the front end's throw-away people](../concepts.md#the-people-of-the-local-stack)). When no
   account has the address, the helper does nothing and signs nobody in.
2. `signedIn('admin')` signs the first calendar's Administrator in, and the block builds its
   `UsersService` with that store and `CALENDAR.id`.

So when test 1 starts, no account has the address `fe-invited@example.com`, and the invitation
is one to "an address with no account".

## The four tests in one picture

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
        actor A as Administrator
        participant API as API
        participant C as cognito-local
        actor P as fe-invited
    end
    Note over A,P: Test 1
    A->>API: invite the address
    API->>C: make the account, no detail
    API-->>A: 202 pending, no password
    A->>API: list the Users
    API-->>A: the address, pending
    Note over A,P: Test 2
    Note over C,P: the test sets a temporary password
    P->>C: sign in, temporary password
    C-->>P: a new password is needed
    P->>C: the chosen password
    C-->>P: tokens
    Note over A,P: Test 3
    P->>API: GET /me
    API-->>P: one invitation, no calendar
    P->>API: a week of the calendar
    API-->>P: 404 calendar_not_found
    Note over A,P: Test 4
    P->>API: PUT /me, the three details
    API-->>P: the person, with the details
    P->>API: accept the invitation
    API-->>P: the calendar, as a User
    P->>API: a week of the calendar
    API-->>P: 200
    A->>API: list the Users
    API-->>A: accepted, with the details
```

## Test 1: the Administrator invites the address

1. The Administrator calls `inviteUser('  Fe-Invited@Example.com ')`, with blanks around the
   address and capital letters in it. The service checks the address with the shared schema
   `InviteUserBody` and sends what the schema made of it: `fe-invited@example.com`, trimmed and
   in lower case. That matters here more than in the cloud: cognito-local compares an address
   letter by letter (`docs/ARCHITECTURE.md` section 8, "Note on Cognito emulation").
2. `POST /calendars/{calendarId}/users` finds no account with the address, counts the
   invitation among the calendar's 20 of the day, has Cognito make the account, with the address
   and no detail, and writes the person's link to the calendar, `pending`
   ([invitations in the journeys](../concepts.md#invitations-in-the-journeys)).
3. The Administrator calls `listUsers()`, and the test picks from the list the row with the
   address `fe-invited@example.com` (the block's helper `listed()`).

The test checks that:

- the result of the invitation is exactly a `success` with
  `user: { userId, email: 'fe-invited@example.com', status: 'pending' }`, `userId` being any
  text: the address in lower case, and no password or other field. The test keeps the `userId`
  as `invitedId` for the tests that follow;
- the person's row in the list is exactly
  `{ userId: invitedId, email: 'fe-invited@example.com', status: 'pending', invitedAt }`, with
  `invitedAt` any text: the same identifier as the invitation answered, and no name and no
  postal address.

The server lists every link of the calendar with the role `user`, so the list also holds the
seeded Users and whatever people other journeys left; the test looks only at the row with this
address, and Cognito keeps an address for one account. "Nothing else" is true on both sides: the
route answers the three details only for a person who accepted
(`backend/src/handlers/listCalendarUsers.ts`), and the service keeps only the fields of the
contract (`toUser()` in `frontend/src/services/users.service.ts`).

## Test 2: the first sign-in

In the cloud the person would read the temporary password in Cognito's e-mail. Here no mail
leaves, so the test gives the account a temporary password it knows:
`setTemporaryPassword(invitedId, 'Fe-Invited-Temp-1!')`, Cognito's `AdminSetUserPassword` with
`Permanent: false`, naming the account by the identifier test 1 kept.

Then a `LoginService` built on the person's store `invited` signs in. The test checks that:

- `login('fe-invited@example.com', 'Fe-Invited-Temp-1!')` gives exactly
  `{ status: 'new_password_required', username: 'fe-invited@example.com' }`: no token, only the
  address typed;
- `choosePassword('Fe-Invited-Chosen-2?')` on the same service gives exactly a `success` with
  `email: 'fe-invited@example.com'` and a date `expiresAt`.

With the success the service writes the session into the store `invited` (`settle()` in
`frontend/src/services/login.service.ts`). Test 2 does not look at the store; tests 3 and 4 use
it for every call. The challenge and its answer are told step by step in
[the first sign-in journey](first-sign-in.md).

## Test 3: the invitation waits, and the calendar is closed

A `MeService` built on the store `invited` calls `getMe()`, then the block's helper `week()`
builds a `CalendarService` for the first calendar on the same store and calls
`load('2031-01-06', '2031-01-12')`. The test checks that:

- the person's read is exactly a `success` whose `me` is:

  | Field | Value |
  |---|---|
  | `id` | `invitedId`, the identifier the invitation answered |
  | `email` | `fe-invited@example.com` |
  | `givenName`, `familyName`, `address` | `null`, all three: an invitation makes an account with no detail |
  | `superuser` | `false` |
  | `calendars` | empty: the person has accepted nothing |
  | `invitations` | one: `{ calendarId, name: 'Studio Ada', role: 'user', invitedAt }`, the first calendar's identifier and name, and `invitedAt` any text |
  | `assistantPayer` | `null`: no calendar would pay a message of theirs to the assistant, they have none yet |

- the read of the week is a `failure` with the reason `calendar_not_found`;
- the store `invited` still holds a session.

`GET /me` asks no gate: it reads the caller's own account and links, so it answers a person who
is in no calendar. The calendar's view does ask
[the gate](../concepts.md#the-gate-of-a-calendar), and a pending link gets the same
`404 calendar_not_found` as a calendar that does not exist. That answer carries an `error` code,
so the service reports it as the route's failure and leaves the session alone: only a rejected
token clears the store (`apiCall()` in `frontend/src/services/api.ts`).

## Test 4: the details, then the acceptance

1. A `MeService` on the store `invited` calls `saveDetails()` with the file's `INVITED_DETAILS`:
   the first name `Ines`, the last name `Invited`, and a postal address of two lines.
2. The same service calls `answerInvitation(CALENDAR.id, 'accept')`.
3. `week()` reads the same week again.
4. The Administrator's `listed()` reads the person's row again.

The order of steps 1 and 2 is the rule: while an account lacks one of the three details,
accepting answers `409 details_required` and the link stays pending
(`docs/ARCHITECTURE.md` section 4, "Accepting and declining"). The block does not try that
refusal.

The test checks that:

- the save is a `success` whose `me` holds the three details as typed, and `calendars` still
  empty: the details alone open nothing;
- the answer to the invitation is a `success` with `calendarId` the first calendar's,
  `answer: 'accept'`, and a `me` whose `calendars` is exactly one,
  `{ calendarId, name: 'Studio Ada', role: 'user' }`, and whose `invitations` is empty;
- the read of the week is a `success`: the gate reads the link at every request and finds it
  accepted;
- the person's row in the Administrator's list is exactly `userId: invitedId`, the address,
  `status: 'accepted'`, `invitedAt` and `acceptedAt` (any text each), and the three details of
  `INVITED_DETAILS`.

## What the block leaves

The block's `afterAll` removes `fe-invited` with `removePerson()` and clears every store it
opened. After test 4 the helper finds the account and, signed in as the first calendar's
Administrator, calls `DELETE /calendars/{calendarId}/users/{userId}`: the route deletes the
person's link, and since it was their last, ends the account
([an account with no link](../concepts.md#an-account-with-no-link)). The person booked nothing,
so there is no appointment to cancel. The helper then asks the second calendar as its
Administrator, is answered `404 user_not_found`, which it accepts, and finds no account left to
delete at cognito-local.

So no link, no account and no appointment of the block stay. One thing does: the invitation
stays counted among the 20 the first calendar sends in that local day
([invitations in the journeys](../concepts.md#invitations-in-the-journeys)). The block is the
last of its file.

## If the block fails halfway

A failed test does not stop the block, and each test needs the one before it:

- test 2 needs the identifier test 1 kept, to give the account its temporary password;
- test 3 needs the session test 2 put in the store `invited`: with an empty store the services
  send nothing and answer `not_signed_in`;
- test 4 needs the pending invitation of test 1 and the session of test 2.

Whatever the failure, the `afterAll` runs: `removePerson()` deletes the link whatever its state,
pending or accepted, and the account ends with it. Should the run be killed first, the next
run's `beforeAll` does the same before test 1 invites the address anew. Nothing needs a step by
hand.

One failure comes from outside the block. Every run spends one of the first calendar's 20
invitations of the local day, and the front end's journeys never delete the count. When the
calendar has sent its 20, test 1 fails with the reason `invitation_limit_reached`, and the three
tests after it fail too. The back end's `backend/tests/integration/journeys.test.ts` deletes the
count of the day at its start; otherwise the next local day starts from none.

## Where in the code

| What | Where |
|---|---|
| The invitation | `UsersService.inviteUser(email)` (`frontend/src/services/users.service.ts`) on `inviteUserResult$` → `POST /calendars/{calendarId}/users` (`backend/src/handlers/inviteUser.ts`); the body `InviteUserBody` and the answer `InvitationResponse` of `shared/src/calendar/calendars.ts` |
| The list of the Users | `UsersService.listUsers()` on `listUsersResult$` → `GET /calendars/{calendarId}/users` (`backend/src/handlers/listCalendarUsers.ts`); a row is a `CalendarUser` of `shared/src/calendar/calendars.ts` |
| The first sign-in | `LoginService.login(email, password)` and `LoginService.choosePassword(newPassword)` (`frontend/src/services/login.service.ts`), both on `loginResult$` → Cognito's `InitiateAuth` and `RespondToAuthChallenge`; no route of the API |
| The person's own read | `MeService.getMe()` (`frontend/src/services/me.service.ts`) on `meResult$` → `GET /me` (`backend/src/handlers/getMe.ts`); the answer `PersonResponse` of `shared/src/person.ts` |
| The details | `MeService.saveDetails(details)` on `saveDetailsResult$` → `PUT /me` (`backend/src/handlers/updateMe.ts`); the body `UpdateMeBody` of `shared/src/person.ts` |
| The acceptance | `MeService.answerInvitation(calendarId, 'accept')` on `answerInvitationResult$` → `POST /me/invitations/{calendarId}/accept` (`backend/src/handlers/acceptInvitation.ts`) |
| The week | `CalendarService.load(from, to)` (`frontend/src/services/calendar.service.ts`) on `calendarResult$` → `GET /calendars/{calendarId}/view` (`backend/src/handlers/getCalendar.ts`); the gate is `enterCalendar()` in `backend/src/lib/access.ts` |
| The temporary password | `setTemporaryPassword()` of `frontend/tests/integration/local.ts` → Cognito's `AdminSetUserPassword`, `Permanent: false` |
| The removal | `removePerson()` of `frontend/tests/integration/local.ts` → `DELETE /calendars/{calendarId}/users/{userId}` (`backend/src/handlers/removeUser.ts`) in each seeded calendar, then Cognito's `AdminDeleteUser` for an account still there |
| Helpers and constants | in the block: `listed()`, `week()`; in `frontend/tests/integration/local.ts`: `outcome()`, `signedIn()`, `current()`, `addressOf()`, `cognito()`, `API`, `CALENDAR`; in the file: `INVITED` (the address of `fe-invited`), `INVITED_TEMPORARY`, `INVITED_CHOSEN`, `INVITED_DETAILS` |
