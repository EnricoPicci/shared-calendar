# The "profiles" journey, in simple words

| | |
|---|---|
| Test file | `frontend/tests/integration/profiles.test.ts` |
| `describe` | `profiles` (the whole file) |
| Tests | 1. "fe-profile, just invited, reads themself: the address, no detail yet, the invitation waiting"<br>2. "the invitation is not accepted while a detail is missing: details_required, and it still waits"<br>3. "a detail that is not one is refused before any request"<br>4. "the three details saved: the answer says them trimmed, person$ gives the same person, and the own read agrees"<br>5. "with the details the invitation is accepted, and the Administrator's list shows the name and the postal address"<br>6. "fe-profile changes their details: the Administrator's list follows"<br>7. "the Administrator reads themself: the details of the seed, and the calendar with the role admin"<br>8. "the Administrator saves their own details, with the same values" |
| Runs against | the local stack: cognito-local on port 9229 and the API on port 3000 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the details of a person](../concepts.md#the-details-of-a-person),
[a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier),
[invitations in the journeys](../concepts.md#invitations-in-the-journeys),
[the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys),
[refused before sending, or by the API](../concepts.md#refused-before-sending-or-by-the-api),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving).

## What this block proves

- A person reads and writes their own three details through `MeService`: `GET /me` answers
  `null` for a detail the account does not hold, and `PUT /me` stores all three, each by its rule,
  and answers the person as `GET /me` does (`docs/ARCHITECTURE.md` section 4, "The person" and
  "The four facts of a person"; `docs/FRONTEND_SERVICES.md` section 23).
- An invitation is not accepted while the account lacks a detail: the answer is
  `409 details_required` and the invitation still waits (`docs/ARCHITECTURE.md` section 4,
  "Accepting and declining"; `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 4.2 and 5.2).
- The calendar's Administrator sees, through `UsersService`, only the address and the state of a
  person who has not accepted, and the three details once the person has accepted, as the person
  last saved them (`docs/ARCHITECTURE.md` section 4, "The Users of a calendar";
  `docs/FRONTEND_SERVICES.md` section 13).
- A detail that breaks its rule never leaves the browser: `MeService.saveDetails()` checks with
  the shared schema first (`UpdateMeBody` in `shared/src/person.ts`).

## Who takes part

- **`fe-profile`**: a throw-away person of this block, the address `fe-profile@example.com`. The
  first calendar's Administrator invites them, so that the account holds no detail, as an invited
  person's does. They read themself, type their details, accept the invitation and change the
  details. Every call of theirs goes through a `MeService`.
- **The Administrator of the first seeded calendar** (`admin@example.com`, the calendar "Studio
  Ada", the constant `CALENDAR`): invites `fe-profile` and lists the calendar's Users through
  `UsersService`, then reads and saves their own details through `MeService`, in tests 7 and 8.
- **The Administrator of the second seeded calendar** (`bruno@example.com`) takes part only
  inside the helper `removePerson()`.
- **cognito-local**, the local stand-in for Cognito, which keeps every account and its details.

## Before the block starts

The file is this one block, so nothing of the file runs before it. The block needs the seed of
the local stack: the two calendars, their Administrators, and the details the seed gives
`admin@example.com` (`backend/scripts/local-seed.sh`): Ada, Lovelace, and the postal address
"Via dei Calcoli 1", "00100 Roma" on two lines.

The block's `beforeAll` does four things:

1. `removePerson('fe-profile')` removes the person if an earlier run left them; when there is no
   account for the address, the helper does nothing
   ([the front end's throw-away people](../concepts.md#the-people-of-the-local-stack)).
2. `signedIn('admin')` signs the Administrator in. The store is kept for the whole block.
3. The Administrator invites the address: `UsersService.inviteUser('fe-profile@example.com')`,
   built for `CALENDAR`, sends `POST /calendars/{calendarId}/users`. The address has no account,
   so the route has Cognito make one, with no detail, and writes a `pending` link with the role
   `user`. The answer carries the new person's identifier, which the block keeps as `userId`. This
   is one of the 20 invitations the calendar sends in a local day
   ([invitations in the journeys](../concepts.md#invitations-in-the-journeys)). When the
   invitation does not succeed, the `beforeAll` throws.
4. cognito-local mails nothing, so the temporary password of the invitation cannot be read. The
   block gives the account a permanent password by its identifier (`setPermanentPassword(userId)`),
   as the person's first sign-in would end, and signs `fe-profile` in with `signIn()`. When the
   sign-in does not succeed, the `beforeAll` throws.

So the story starts with an account that holds an address and nothing else, a waiting invitation
to "Studio Ada", and two people signed in.

The file has four small helpers. Each builds a new service for the store it is given and waits
for one result with `outcome()`: `me(store)` calls `getMe()`, `save(store, details)` calls
`saveDetails()`, `accept(store)` calls `answerInvitation(CALENDAR.id, 'accept')`. `listed()` asks
`UsersService.listUsers()` as the Administrator, throws when the list is not a success, and
returns the row whose `userId` is `fe-profile`'s, or `undefined`. The server lists every person
invited to the calendar as a User, the seeded ones included; the helper's filter on the
identifier is why each check below is about `fe-profile` alone.

## Test 1: just invited

`fe-profile` reads themself: `MeService.getMe()` sends `GET /me`. The test checks that the result
is exactly a `success` whose person has:

- `id`: the identifier the invitation answered, and `email`: `fe-profile@example.com`;
- `givenName`, `familyName` and `address`: `null`, all three. An invitation makes an account with
  no detail, and only the person writes them
  ([the details of a person](../concepts.md#the-details-of-a-person));
- `superuser`: `false`;
- `calendars`: an empty list. A link that waits gives no calendar;
- `invitations`: one, with the identifier and the name of `CALENDAR`, the role `user` and an
  `invitedAt` that is a string.
- `assistantPayer`: `null`. No calendar would pay a message of theirs to the assistant: they
  have none yet.

## Test 2: no detail, no acceptance

A story in three calls.

1. `fe-profile` accepts: `MeService.answerInvitation(CALENDAR.id, 'accept')` sends
   `POST /me/invitations/{calendarId}/accept`. The route finds the pending link, reads the
   account at Cognito, finds a detail missing and answers `409 details_required` before it touches
   the link (`backend/src/handlers/acceptInvitation.ts`).
2. `fe-profile` reads themself again.
3. The Administrator lists the calendar's Users.

The test checks that:

- the acceptance is a `failure` with the reason `details_required`;
- `GET /me` still answers no calendar and exactly one invitation, the one of `CALENDAR`;
- the row of `fe-profile` in the Administrator's list has the status `pending`.

The rule behind it: no Administrator ever sees a User without a name
(`docs/ARCHITECTURE.md` section 4, "Accepting and declining").

## Test 3: a blank last name

The test puts a spy on `fetch`, then saves the details of the constant `DETAILS` with the last
name replaced by three blanks. `saveDetails()` checks its input with `UpdateMeBody` before
anything is sent. The rule of a name (`PersonName` in `shared/src/user.ts`) trims first, then
wants 1 to 100 characters: three blanks trimmed are none. The test checks that:

- the result is a `failure` with the reason `invalid_request`;
- `fetch` was never called: the service decided, not the API
  ([refused before sending, or by the API](../concepts.md#refused-before-sending-or-by-the-api)).

The spy is removed in a `finally`, whatever the checks say. Nothing is stored: the account still
holds no detail.

## Test 4: the three details saved

The test builds one `MeService` for `fe-profile` and subscribes to its `person$`, the stream that
gives the person of every success as it comes. Then it saves, through that service, three details
typed carelessly:

| Detail | Typed | Stored and answered |
|---|---|---|
| `givenName` | `Throw` with two blanks before and one after | `Throw` |
| `familyName` | `Away fe-profile` | `Away fe-profile` |
| `address` | `Via di Prova 1`, a carriage return and a line feed, `00100 Roma`, a line feed | `Via di Prova 1`, a line feed, `00100 Roma` |

`saveDetails()` sends the output of the schema, not what was typed: each name trimmed; in the
postal address the line ends made a line feed, then the whole trimmed (`PostalAddress` in
`shared/src/user.ts`). The request is `PUT /me`. The route checks the body with the same schema,
writes the three details in the account of the token and answers the person, read after the
write (`backend/src/handlers/updateMe.ts`).

The test checks that:

- the result is a `success` whose person has `fe-profile`'s identifier and address and the three
  details of `DETAILS`, the right-hand column above;
- `person$` gave exactly one person, equal to the one of the result;
- a `GET /me` afterwards, from a new service, answers exactly that same person.

The test has an early `return` should the save not be a success; the first check has failed by
then.

The invitation still waits: saving the details answers nothing for the person.

## Test 5: the invitation accepted

Three calls, by two people.

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
    participant F as fe-profile, MeService
    participant A as Administrator, UsersService
    participant API as the API
    participant C as cognito-local
    end
    A->>API: 1 GET users
    API->>C: reads the accounts
    API-->>A: pending, the address only
    F->>API: 2 POST accept
    API->>C: reads the three details
    Note over API,C: the link becomes accepted
    API-->>F: 200, the calendar among calendars
    A->>API: 3 GET users
    API->>C: reads the accounts
    API-->>A: accepted, with the three details
```

1. The Administrator lists the Users (`GET /calendars/{calendarId}/users`). The account of
   `fe-profile` holds the three details since test 4, but the link is still `pending`, and of a
   person who has not accepted the Administrator is answered the address and the state only.
2. `fe-profile` accepts (`POST /me/invitations/{calendarId}/accept`). The details are there, so
   the route makes the link `accepted` and answers the person as `GET /me` does.
3. The Administrator lists the Users again.

The test checks that:

- before the acceptance, the row of `fe-profile` is exactly `userId`, `email`, `status: 'pending'`
  and an `invitedAt` that is a string: no name and no postal address;
- the acceptance is a `success` whose person has exactly one calendar, `CALENDAR` by identifier
  and name with the role `user`, and no invitation;
- after it, the row is exactly `userId`, `email`, `status: 'accepted'`, `invitedAt` and
  `acceptedAt` as strings, and the three details of `DETAILS`.

## Test 6: the details changed

`fe-profile` saves three other details, the constant `CHANGED`: Changed, Person, and the postal
address "Corso Nuovo 9", "10100 Torino" on two lines. Then the Administrator lists the Users.
The test checks that:

- the save is a `success` whose person has the three details of `CHANGED`;
- the row of `fe-profile` in the Administrator's list is `accepted`, with the same address
  `fe-profile@example.com` and the three details of `CHANGED`.

The list follows because nothing of a person's details is stored with the calendar: the route
reads each person at Cognito when it answers
([the details of a person](../concepts.md#the-details-of-a-person)).

## Test 7: the Administrator reads themself

The Administrator calls `getMe()`. The test checks that the result is a `success` whose person
has the address `admin@example.com`, the three details of the seed (the file's `ADMIN_DETAILS`),
`superuser: false`, and exactly one calendar: `CALENDAR` by identifier and name, with the role
`admin`. An Administrator is a person like any other for `GET /me`; the role is the one of their
link to the calendar.

## Test 8: the Administrator saves their own details

The Administrator calls `saveDetails()` with `ADMIN_DETAILS`, the values the account already
holds. The test checks that the result is a `success` whose person has the address
`admin@example.com` and those three details. `PUT /me` is the same route for every person; the
same values are saved so that the seeded account is left as the seed made it.

## What the block leaves

The block's `afterAll` removes `fe-profile` with `removePerson()`, then clears the two stores,
which stops their expiry timers. The helper signs in as the first calendar's Administrator and
calls `DELETE /calendars/{calendarId}/users/{userId}`: `fe-profile` has an accepted link there and
no appointment, so the route deletes the link and, since it was the person's last, ends the
account ([an account with no link](../concepts.md#an-account-with-no-link)). The same call as the
second calendar's Administrator answers `404 user_not_found`, which the helper accepts. No
account is left for the address, so the helper stops there.

| What | State when the block ends |
|---|---|
| The account and the link of `fe-profile` | gone |
| The details of `admin@example.com` | those of the seed, saved once with the same values |
| The first calendar's count of invitations of the local day | one higher: the front end's journeys never delete it ([invitations in the journeys](../concepts.md#invitations-in-the-journeys)) |

## If the block fails halfway

A failed test does not stop the block. Which later tests need an earlier one:

- test 5 needs the details test 4 saved: without them the acceptance answers `details_required`
  again;
- test 6's check on the Administrator's list needs the acceptance of test 5: a `pending` row has
  no detail;
- tests 2 and 3 need nothing but the `beforeAll`; tests 7 and 8 need only the Administrator's
  store.

When the `beforeAll` throws, no test of the block can pass. One cause is the day's limit: when the
first calendar has sent its 20 invitations of the local day, the invitation fails with
`invitation_limit_reached`, until the next local day or until the back end's journeys delete the
count at their start.

Wherever the block stops, the `afterAll` removes `fe-profile`, whatever the state of their link,
and should the run be killed first, the next run's `beforeAll` removes them before it invites the
address anew; the new account has a new identifier. Test 8 writes only the values the seed gave,
so a failure there leaves the Administrator's details as they were. The block is repeated without
a step by hand.

## Where in the code

| Call | Result stream | Route |
|---|---|---|
| `MeService.getMe()` | `meResult$` | `GET /me` |
| `MeService.saveDetails(details)` | `saveDetailsResult$`, and `person$` | `PUT /me` |
| `MeService.answerInvitation(calendarId, 'accept')` | `answerInvitationResult$` | `POST /me/invitations/{calendarId}/accept` |
| `UsersService.inviteUser(email)` | `inviteUserResult$` | `POST /calendars/{calendarId}/users` |
| `UsersService.listUsers()` | `listUsersResult$` | `GET /calendars/{calendarId}/users` |

| What | Where |
|---|---|
| The services | `frontend/src/services/me.service.ts` and `me.types.ts`; `frontend/src/services/users.service.ts` and `users.types.ts`; `invalidRequest()` and `calendarPath()` in `frontend/src/services/api.ts` |
| The rules of the details | `UpdateMeBody` and `PersonResponse` in `shared/src/person.ts`; `PersonName` and `PostalAddress` in `shared/src/user.ts`; `CalendarUser` in `shared/src/calendar/calendars.ts` |
| The handlers | `getMe.ts`, `updateMe.ts`, `acceptInvitation.ts`, `inviteUser.ts`, `listCalendarUsers.ts` and `removeUser.ts` in `backend/src/handlers/` |
| Helpers of the file | `me()`, `save()`, `accept()`, `listed()` |
| Helpers of `frontend/tests/integration/local.ts` | `removePerson()`, `signedIn()`, `signIn()`, `setPermanentPassword()`, `outcome()`, `addressOf()` |
| Constants | in the file: `THROWAWAY` (`fe-profile`), `EMAIL`, `DETAILS`, `CHANGED`, `ADMIN_DETAILS`; in `frontend/tests/integration/local.ts`: `API`, `CALENDAR`, `THROWAWAY_PASSWORD` |
