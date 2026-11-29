# The "the Users, invited and removed by the Administrator" journey, in simple words

| | |
|---|---|
| Test file | `frontend/tests/integration/journeys.test.ts` |
| `describe` | `the Users, invited and removed by the Administrator` |
| Tests | 4. "4. admin invites fe-journey: success, pending, with no password; the list shows the address pending and no Administrator; the journey sets a password"<br>5. "5. fe-journey signs in with that password and says hello, a person with no name yet"<br>6. "6. inviting fe-journey again, the address typed in capitals: already_invited"<br>7. "7. inviting an address that is not one: invalid_request, no request sent"<br>8. "8. admin sends the invitation of fe-journey again: success, still pending; not to alice, who has accepted: not_pending"<br>9. "9. alice invites, and removes fe-journey: forbidden both times, her session stays"<br>10. "10. admin removes fe-journey: success; the list no longer shows it, and it can no longer sign in"<br>11. "11. removing fe-journey again: user_not_found" |
| Runs against | the local stack: cognito-local on port 9229, the API on port 3000 and, started by the API for the invitation sent again, the mailer through the functions' invoke on port 3001 (`RUN_INTEGRATION=1`) |

The tests keep the numbers their names carry, 4 to 11: the file's tests 1 to 3 run before the
block and tests 12 to 14 after it, outside any `describe`.

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the details of a person](../concepts.md#the-details-of-a-person),
[a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[invitations in the journeys](../concepts.md#invitations-in-the-journeys),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving),
[an account with no link](../concepts.md#an-account-with-no-link),
[mail in the journeys](../concepts.md#mail-in-the-journeys),
[the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys),
[refused before sending, or by the API](../concepts.md#refused-before-sending-or-by-the-api).

## What this block proves

- `UsersService` (`docs/FRONTEND_SERVICES.md` section 13) carries the four routes of a calendar's
  Users, each on its own stream: the list, the invitation, the invitation sent again and the
  removal (`docs/ARCHITECTURE.md` section 4, the four rows of `/calendars/{calendarId}/users…`).
- An invitation answers the person's identifier, the address and `pending`, and no password; the
  invited person is in the Administrator's list as `pending`, with the address and nothing else
  of theirs (`docs/ARCHITECTURE.md` section 4, "Inviting a User" and "The Users of a calendar").
- The refusals arrive as the reasons of the contract: `already_invited`, `not_pending`,
  `forbidden` for a User of the calendar, `user_not_found`; and an address that is not one is
  refused by the service itself, with no request.
- Removing a person whose only link is this one ends their account: they can not sign in any
  more (`docs/ARCHITECTURE.md` section 4, "Removing a User, leaving a calendar" and "An account
  with no link").

## Who takes part

- **`admin`** (`admin@example.com`): the Administrator of the first seeded calendar, "Studio Ada",
  the file's `CALENDAR`. Every call that must succeed is made with their store.
- **`alice`** (`alice@example.com`): a User of that calendar, whose link is accepted. Test 8 sends
  them an invitation again, which is refused; in test 9 they try the Administrator's calls.
- **`fe-journey`**: the throw-away person of the block, the address `fe-journey@example.com`
  (`THROWAWAY_ADDRESS`). Test 4 invites them, test 5 signs them in, test 10 removes them. They
  never accept: their link stays `pending` for as long as it exists.
- **`UsersService`**: a new one for every call, built by the file's helper `users(store)` with
  the store of the caller and `CALENDAR.id`. The helpers `invite()`, `resend()`, `remove()` and
  `listed()` each make one call and wait for its result with the file's own `outcome()`, which
  works as the one of `frontend/tests/integration/local.ts` does. `listed()` fails the test when
  the list is not a success, and returns the rows.
- **`HelloService`** and **`LoginService`**: test 5 signs `fe-journey` in (`signIn()` of
  `frontend/tests/integration/local.ts`) and calls `POST /hello` (the file's helper `hello()`).
- **cognito-local**: makes the account of the invitation, and mails nothing
  (`docs/ARCHITECTURE.md` section 8, "The invitation, locally").
- **The mailer and the fake mail**: the invitation sent again in test 8 starts the mailer, whose
  mail goes to the fake mail. No test of the block reads it.
- **`bruno`**, the Administrator of the second seeded calendar, takes part only inside the helper
  `removePerson()`.

## Before the block starts

The file's tests 1 and 3 leave two stores the block uses:

- **`alice`**: test 1 signs `alice@example.com` in (`signedIn('alice')`) and keeps the store;
- **`admin`**: test 3 signs `admin@example.com` in and keeps the store.

Tests 2 and 3 also call `POST /hello` once each; that changes nothing the block reads.

The block's `beforeAll` calls `removePerson('fe-journey')`
([the front end's throw-away people](../concepts.md#the-people-of-the-local-stack)). When no
account has the address `fe-journey@example.com`, which is the case after a run that ended, the
helper does nothing. When an interrupted run left one, the helper removes the person from each of
the two seeded calendars through `DELETE /calendars/{calendarId}/users/{userId}`, as that
calendar's Administrator, and deletes at cognito-local an account that is still there. Without
it, test 4's invitation would be answered `already_invited`.

So the block starts with no account for `fe-journey@example.com`. The first calendar's count of
the day's invitations is whatever the day left: the front end's journeys never delete it
([invitations in the journeys](../concepts.md#invitations-in-the-journeys)).

## Test 4: the invitation, the list and a password

1. `admin` invites the address: `inviteUser('fe-journey@example.com')`, answered on
   `inviteUserResult$`. The service checks the address with the shared `InviteUserBody` and sends
   `POST /calendars/{calendarId}/users`. The API finds no account for the address, counts the
   invitation in the calendar's 20 of the day, has cognito-local make an account with no detail,
   and writes the link `pending`. cognito-local mails nothing, so the temporary password it made
   reaches nobody.
2. `admin` lists the calendar's Users: `listUsers()`, answered on `listUsersResult$`
   (`GET /calendars/{calendarId}/users`).
3. The test gives the account a permanent password with `setPermanentPassword()` of
   `frontend/tests/integration/local.ts`, by the identifier the invitation answered: Cognito's
   `AdminSetUserPassword` with `Permanent: true`, sent straight to cognito-local. It stands for
   the end of the person's own first sign-in. The password is the helper's `THROWAWAY_PASSWORD`;
   the test keeps it in a variable for tests 5 and 10 and checks nothing about it.

The test checks that:

- the invitation is a success (the test fails with the reason when it is not), and its `user` is
  exactly `{ userId, email: 'fe-journey@example.com', status: 'pending' }`, `userId` any text: no
  password and no other field;
- the list has a row with that `userId`, and the row is exactly
  `{ userId, email: 'fe-journey@example.com', status: 'pending', invitedAt }`, `invitedAt` any
  text: of a person who has not accepted, the Administrator is given the address and the state
  and no detail ([the details of a person](../concepts.md#the-details-of-a-person));
- no row of the list has the address `admin@example.com`: the Administrator's own link is not in
  the list of the Users.

The server lists every link of the calendar with the role `user`, whatever its state, so the
list also holds the seeded Users and whoever another journey left there. The test looks only at
the row of `fe-journey`, found by its `userId`, and at the addresses.

The password matters twice. `fe-journey` can sign in (test 5). And the account counts from here
on as one that has signed in, which decides the mail of test 8.

## Test 5: `fe-journey` signs in and says hello

`signIn()` signs in with the address and the password of test 4, through a `LoginService` and a
store of its own. Then `HelloService.hello()` calls `POST /hello` with that store. The test checks
that:

- the sign-in is a `success` for the address `fe-journey@example.com`;
- the hello is a `success` with `role: 'person'` and the message
  `Hello World, I am a new person`.

`POST /hello` names no calendar and asks no gate: a valid token is enough, so a person whose only
link is `pending` is answered too. The handler (`backend/src/handlers/hello.ts`) reads the
person's first name in Cognito; the account of an invitation holds none, and the answer says "a
new person" in its place (`docs/ARCHITECTURE.md` section 4, the paragraph under the examples of
`POST /hello`).

## Test 6: invited again, in capitals

`admin` invites `FE-JOURNEY@EXAMPLE.COM`. The test checks that the result is a failure with the
reason `already_invited`.

The service sends the output of `InviteUserBody`, which is the address trimmed and in lower case
(`EmailAddress` in `shared/src/user.ts`), so the request carries `fe-journey@example.com`. The API
finds the account of test 4 and its `pending` link to this calendar: `409 already_invited`
(`docs/ARCHITECTURE.md` section 4, "Inviting a User"). On the local stack the lower case is what
finds the account: cognito-local compares an address letter by letter
(`docs/ARCHITECTURE.md` section 8, "Note on Cognito emulation").

In the order of the route's refusals (`docs/ARCHITECTURE.md` section 4, the row of
`POST /calendars/{calendarId}/users`), `already_invited` comes before the day's count: this
refused invitation is not counted.

## Test 7: an address that is not one

The test puts a spy on `fetch`, then `admin` invites `not-an-address`. The test checks that:

- the result is a failure with the reason `invalid_request`;
- `fetch` was never called.

`InviteUserBody` refuses the text, and the service answers with `invalidRequest()` of
`frontend/src/services/api.ts` without sending anything
([refused before sending, or by the API](../concepts.md#refused-before-sending-or-by-the-api);
here the schema is the one of `shared/src/calendar/calendars.ts`). The spy is removed in a
`finally`, whatever the checks say.

## Test 8: the invitation sent again, and one that can not be

1. `admin` calls `resendInvitation(userId)` with the identifier of `fe-journey`, answered on
   `resendInvitationResult$`. The service checks the identifier with `PersonId`
   (`shared/src/person.ts`) and sends `POST /calendars/{calendarId}/users/{userId}/invitation`,
   with no body.
2. The API reads the link, which is `pending`, then the account in Cognito, then counts the
   resend in the calendar's 20 of the day. The account has a password of its own since test 4, so
   the API starts the mailer with the kind `invitation` and answers `202` without waiting for
   the mail ([mail in the journeys](../concepts.md#mail-in-the-journeys)).
3. The test reads the identifier of `alice` at cognito-local (`idOf()` of
   `frontend/tests/integration/local.ts`; the test fails if there is no such account) and `admin`
   calls `resendInvitation()` with it.

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    autonumber
    box rgb(250, 250, 247)
        participant S as UsersService (admin)
        participant A as API
        participant C as cognito-local
        participant M as Mailer
        participant F as Fake mail
    end
    S->>A: POST invitation of fe-journey
    Note over A,C: the link is pending
    A->>C: read the account
    C-->>A: it has signed in
    Note over A,C: the resend is counted, 20 a day
    A->>M: start, kind invitation
    A-->>S: 202 pending
    M->>C: read the address
    M->>F: an invitation is waiting
    S->>A: POST invitation of alice
    Note over A,C: the link is accepted
    A-->>S: 409 not_pending
```

The test checks that:

- the first result is exactly
  `{ status: 'success', user: { userId, email: 'fe-journey@example.com', status: 'pending' } }`,
  with the `userId` of test 4: the link is still `pending`;
- the second result is a failure with the reason `not_pending`.

There are two mails for an invitation sent again, and the account's state chooses
(`docs/ARCHITECTURE.md` section 4, "Sending an invitation again"): Cognito's own invitation for a
person who has never signed in, the mailer's for anybody else. cognito-local can not send
Cognito's again, and the route would answer `500 internal_error`
(`docs/ARCHITECTURE.md` section 8, "The invitation, locally"). That is why test 4 sets a
permanent password: on the local stack the resend succeeds only by the mailer's mail. The answer
does not say which mail went, and the test does not read the fake mail.

The link of `alice` to the calendar is `accepted`, and the route refuses it with
`409 not_pending` before it counts anything (`docs/ARCHITECTURE.md` section 4, the row of
`POST /calendars/{calendarId}/users/{userId}/invitation`). So test 8 counts one invitation, and
with the one of test 4 the block spends two of the first calendar's 20 of the day.

## Test 9: a User tries the Administrator's calls

The test reads the session in the store of `alice`, then makes two calls with that store:
`inviteUser('fe-journey-other@example.com')` and `removeUser(userId)` with the identifier of
`fe-journey` (answered on `removeUserResult$`, `DELETE /calendars/{calendarId}/users/{userId}`).
The test checks that:

- the invitation is a failure with the reason `forbidden`;
- the removal is a failure with the reason `forbidden`;
- the store of `alice` still holds the very same session object as before the two calls.

Both inputs pass the service's checks, so both requests leave. [The gate](../concepts.md#the-gate-of-a-calendar)
lets `alice` in as a User, and each of the two routes then answers `403 forbidden` before it
reads anything else (`docs/ARCHITECTURE.md` section 4, the rows of the two routes): no account is
made for `fe-journey-other@example.com`, nothing is counted, and `fe-journey` keeps their link.

The session stays because this `403` is a handler's, with an `error` code. `apiCall()` of
`frontend/src/services/api.ts` clears the store only for `session_rejected`: a `401`, or a `403`
with no `error` field, which is the answer to a token the API does not take
(`docs/FRONTEND_SERVICES.md` section 9.4).

## Test 10: the removal

1. `admin` calls `removeUser(userId)` with the identifier of `fe-journey`. The API deletes the
   link. `fe-journey` has no appointment, so nothing is cancelled. The link was their last one,
   so the same request ends their account
   ([an account with no link](../concepts.md#an-account-with-no-link)); on the local stack the
   sign-out everywhere is skipped and the account is deleted. The route answers `204` with no
   body, and the service makes the result from the identifier it was given.
2. `admin` lists the Users again.
3. `signIn()` tries the address and the password of test 4 once more.

The test checks that:

- the removal is exactly `{ status: 'success', userId }`;
- no row of the list has that `userId`;
- the sign-in is a failure with the reason `invalid_credentials`: cognito-local has no account
  for the address, and `LoginService` tells that as it tells a wrong password.

## Test 11: removed twice

`admin` calls `removeUser()` with the same identifier. The test checks that the result is a
failure with the reason `user_not_found`.

The identifier still has the form of one, so the request leaves. The person has no link to the
calendar any more, and the route answers `404 user_not_found`, as it does for a person who never
had one ([removing a User, and leaving](../concepts.md#removing-a-user-and-leaving)).

## What the block leaves

Nothing of `fe-journey` that a later test needs: tests 12 to 14 use the store of `alice` and the
session test 1 kept of it (`aliceAtLogin`), and nothing of the throw-away person. Test 9 is the
one place where the block could harm them, and it checks that the session of `alice` is untouched.

The block's `afterAll` calls `removePerson('fe-journey')` again. After test 10 there is no
account for the address, so the helper does nothing.

| Where | What stays |
|---|---|
| cognito-local | no account for `fe-journey@example.com`, and none for `fe-journey-other@example.com`, which was never made |
| the `calendar` table | no link of `fe-journey`; the links of `admin` and `alice` as they were |
| the table `mail` | the first calendar's count of the day's invitations, two higher than before the block ([invitations in the journeys](../concepts.md#invitations-in-the-journeys)) |
| the table of the hello messages | the message of test 5, "Hello World, I am a new person", under the identifier of the account that is gone |
| the fake mail | the mailer's mail of test 8, if the mailer ran while the account was still there; it goes when the container stops |

The stores of the block (the one of `fe-journey` from test 5) are cleared by the file's own
`afterAll`, after test 14, with those of `alice` and `admin`.

## If the block fails halfway

A failed test does not stop the block, and most tests need what test 4 made.

- **Test 4 fails at the invitation.** The identifier and the password stay empty. Test 5 fails at
  its sign-in. Test 6 finds no link to refuse: if its invitation succeeds, it makes the account
  and spends an invitation, and the test fails. Test 7 does not depend on anything. In tests 8,
  10 and 11, and in the removal of test 9, the service refuses the empty identifier with
  `invalid_request` and sends nothing, so they fail.
- **Test 4 fails after the invitation**, before the password is set. The person is there with
  the temporary password only cognito-local knows. Test 5 fails. In test 8 the resend takes the
  way of Cognito's own invitation, which cognito-local refuses: `500 internal_error`, after the
  resend is counted. Tests 6, 9 and 11 do not need the password.
- **Test 10 fails at the removal**, with the person still there: test 11 then removes them, and
  fails because its removal succeeds.

Whatever happened, the block's `afterAll` runs `removePerson('fe-journey')`: through the route,
as each seeded calendar's Administrator, which deletes the link and ends the account; a calendar
where the person has no link answers `user_not_found`, which the helper accepts. Should the run
be killed first, the next run's `beforeAll` does the same. So the block is repeated without a
step by hand.

What a failed run spent stays spent: the day's count of invitations only grows, and after 20 the
invitation of test 4 is answered `invitation_limit_reached` until the next local day, or until
the back end's journeys delete the count at their start
([invitations in the journeys](../concepts.md#invitations-in-the-journeys)).

## Where in the code

| What | Where |
|---|---|
| The list | `UsersService.listUsers()` (`frontend/src/services/users.service.ts`) on `listUsersResult$` → `GET /calendars/{calendarId}/users` (`backend/src/handlers/listCalendarUsers.ts`) |
| The invitation | `UsersService.inviteUser(email)` on `inviteUserResult$` → `POST /calendars/{calendarId}/users` (`backend/src/handlers/inviteUser.ts`); checked first with `InviteUserBody` of `shared/src/calendar/calendars.ts` |
| The invitation sent again | `UsersService.resendInvitation(userId)` on `resendInvitationResult$` → `POST /calendars/{calendarId}/users/{userId}/invitation` (`backend/src/handlers/resendInvitation.ts`); checked first with `PersonId` of `shared/src/person.ts` |
| The removal | `UsersService.removeUser(userId)` on `removeUserResult$` → `DELETE /calendars/{calendarId}/users/{userId}` (`backend/src/handlers/removeUser.ts`); checked first with `PersonId` |
| The results | `ListUsersResult`, `InviteUserResult`, `ResendInvitationResult`, `RemoveUserResult` in `frontend/src/services/users.types.ts`; `CalendarUser` and `InvitationResponse` in `shared/src/calendar/calendars.ts` |
| Hello | `HelloService.hello()` (`frontend/src/services/hello.service.ts`) on `helloResult$` → `POST /hello` (`backend/src/handlers/hello.ts`) |
| How an answer becomes a result | `apiCall()` and `invalidRequest()` in `frontend/src/services/api.ts` |
| The helpers of the file | `outcome()`, `hello()`, `users()`, `invite()`, `resend()`, `remove()`, `listed()`, `track()` |
| The helpers of `frontend/tests/integration/local.ts` | `removePerson()`, `signedIn()`, `signIn()`, `current()`, `idOf()`, `setPermanentPassword()`, `addressOf()` |
| The constants | in the file: `THROWAWAY` (`fe-journey`), `THROWAWAY_ADDRESS`; in `frontend/tests/integration/local.ts`: `CALENDAR`, `ADDRESSES`, `API`, `THROWAWAY_PASSWORD` |
