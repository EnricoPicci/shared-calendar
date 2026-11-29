# The "an invitation accepted in the page, one declined, and a calendar left" journey, in simple words

| | |
|---|---|
| Test file | `frontend/tests/integration/invitations.test.ts` |
| `describe` | `an invitation accepted in the page, one declined, and a calendar left` |
| Tests | 1. "invited by both calendars, the person reads two invitations, by name, and no calendar; the answer to each Administrator is the same"<br>2. "the second calendar's invitation declined: it is gone from the person's read, the calendar does not answer them, and its Administrator sees it declined"<br>3. "an invitation answered cannot be answered again: invitation_not_found, the session kept"<br>4. "the first calendar's invitation accepted: the calendar is the person's, its routes answer, and its Administrator sees them accepted, with their name"<br>5. "a person who declined is invited again and accepts: two calendars"<br>6. "the person leaves the first calendar: the answer is the person with the second alone; the account stays, the first calendar no longer answers and no longer lists them"<br>7. "a calendar that is not theirs cannot be left: calendar_not_found; an identifier that is not one is refused before any request"<br>8. "the person leaves their last calendar: success with no person, the account is ended, and the sign-in is refused" |
| Runs against | the local stack: the API on port 3000 and cognito-local on port 9229 (`RUN_INTEGRATION=1`); e-mail is on there (`MAIL_STAGE` `on` in `env.local.json`), which the invitations need |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the details of a person](../concepts.md#the-details-of-a-person),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[invitations in the journeys](../concepts.md#invitations-in-the-journeys),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving),
[an account with no link](../concepts.md#an-account-with-no-link),
[the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys),
[refused before sending, or by the API](../concepts.md#refused-before-sending-or-by-the-api).

## What this block proves

The block follows one person's links to two calendars through every state a link has
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 3.2), with the person acting through `MeService`
(`docs/FRONTEND_SERVICES.md` section 23), as the screen "Calendars" does.

- A person reads the invitations that wait for them with `GET /me`, sorted by the calendar's
  name, and answers each one: accepted, the calendar is theirs; declined, it is not, and its
  Administrator sees the decline (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.2;
  `docs/ARCHITECTURE.md` section 4, "The person" and "Accepting and declining").
- An Administrator who invites an address is answered the same whatever the person is elsewhere,
  and a person who declined may be invited again (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section
  5.4; `docs/ARCHITECTURE.md` section 4, "Inviting a User").
- A User leaves a calendar by themself. While another link is left the account stays; with the
  last link the account is ended, and the route answers with no person at all
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 6.3 and 4.4; `docs/ARCHITECTURE.md` section 4,
  "Removing a User, leaving a calendar" and "An account with no link").
- A calendar a person has no accepted link to answers them `404 calendar_not_found`, before and
  after (`docs/ARCHITECTURE.md` section 3).

## Who takes part

- **`fe-answer`**: the throw-away person of the block, the account of the address
  `fe-answer@example.com`, with the three details (first name `Throw`, last name `Away
  fe-answer`, a made-up postal address) and, at the start, no link to any calendar. They are
  invited, decline, accept, leave one calendar, then the other. Each of their calls builds a new
  `MeService`, or a new `CalendarService` for a calendar's week, over the one store that holds
  their session (the file's helpers `me()`, `answer()`, `leave()` and `week()`).
- **The Administrator of the first calendar**, "Studio Ada" (`admin@example.com`, the store
  `admin`), and **the Administrator of the second**, "Studio Bruno" (`bruno@example.com`, the
  store `bruno`). Each invites `fe-answer` to their own calendar and reads their own calendar's
  list of Users, through a `UsersService` built for that calendar (the helpers `invite()` and
  `listed()`). `listed()` fails the test when the list cannot be read, and returns the one row
  whose `userId` is the person's, or `undefined`.
- **cognito-local** holds the account, signs the three people in, and is where the API ends the
  account in test 8.

No seeded person is changed: the two Administrators only invite and read.

## Before the block starts

The file holds this block alone. The integration files run one at a time, and no other file
names `fe-answer`.

The block's `beforeAll`, with the helpers of `frontend/tests/integration/local.ts`:

1. `removePerson('fe-answer')` removes what an interrupted run left: the person's link to each
   seeded calendar, through the API, then the account. When there is no account, it does nothing.
2. `signedIn('admin')` and `signedIn('bruno')` sign the two Administrators in.
3. `createPerson('fe-answer', null)` makes the account straight in cognito-local, with the three
   details and a permanent password. The `null` means that no link is written
   ([the front end's throw-away people](../concepts.md#the-people-of-the-local-stack)). The block
   keeps the account's identifier (`personId`) and its password.
4. `signIn()` signs `fe-answer` in; the block stops there if that fails.

So the person is somebody the two calendars do not know: an account, and no link.

**The day's invitations.** The block sends three invitations: one of the first calendar's 20 of
the local day, and two of the second's (tests 1 and 5). The count outlives a run and the front
end's journeys never delete it ([invitations in the journeys](../concepts.md#invitations-in-the-journeys)):
when a calendar has none left, its invitation is answered `429 invitation_limit_reached` and
test 1 or test 5 fails.

## The story

The person's two links after each test. "none" means that no link is stored.

| After | Link to "Studio Ada" | Link to "Studio Bruno" | The account |
|---|---|---|---|
| the `beforeAll` | none | none | there |
| test 1 | `pending` | `pending` | there |
| test 2 | `pending` | `declined` | there |
| test 3 | `pending` | `declined` | there |
| test 4 | `accepted` | `declined` | there |
| test 5 | `accepted` | `accepted` | there |
| test 6 | none | `accepted` | there |
| test 7 | none | `accepted` | there |
| test 8 | none | none | ended |

### Test 1: two invitations

1. The first calendar's Administrator invites `fe-answer@example.com`:
   `UsersService.inviteUser()`, `POST /calendars/{calendarId}/users` on "Studio Ada".
2. The second calendar's Administrator does the same on "Studio Bruno".
3. `fe-answer` reads themself: `MeService.getMe()`, `GET /me`.

The test checks that:

- each Administrator's result is exactly `{ status: 'success', user: { userId, email, status:
  'pending' } }`, with the identifier and the address of `fe-answer`: the two answers are equal,
  and neither says that the address had an account, nor that another calendar invited it
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.4);
- the person's read is a success with their own `id`, an empty list `calendars`, and two
  `invitations` in this order: "Studio Ada", then "Studio Bruno", each with the calendar's
  identifier, its name, the role `user` and a text `invitedAt`. The order is the server's: by
  the calendar's name (`docs/ARCHITECTURE.md` section 4, "The person").

The address has an account, so the server makes none and touches nothing in Cognito: it writes
each link `pending` and starts the mailer for its short mail, which names no calendar
(`docs/ARCHITECTURE.md` section 4, "Inviting a User"). No test reads that mail.

### Test 2: the second calendar declined

`fe-answer` declines the invitation of "Studio Bruno": `MeService.answerInvitation(calendarId,
'decline')`, `POST /me/invitations/{calendarId}/decline`. The test checks that:

- the result is a success that names the calendar and the answer `decline`, and carries the
  person as they are afterwards: no calendar, and one invitation left, that of "Studio Ada";
- a week of "Studio Bruno", asked by the person through `CalendarService.load()`, fails with
  `calendar_not_found`: a declined link gives no access, and [the gate](../concepts.md#the-gate-of-a-calendar)
  answers as for a calendar that does not exist;
- in the second Administrator's list of Users, the person's row is exactly `{ userId, email,
  status: 'declined', invitedAt }`. The account holds a name and a postal address, and the row
  has none of them: an Administrator reads the details of the Users who accepted only
  (`docs/ARCHITECTURE.md` section 4, "The Users of a calendar").

Declining ends no account: a declined link is still a link
([an account with no link](../concepts.md#an-account-with-no-link)).

### Test 3: no second answer

`fe-answer` tries to accept the invitation they declined: `answerInvitation(calendarId,
'accept')` for "Studio Bruno". The request leaves, and the API refuses it: the link is not
`pending`, which is `404 invitation_not_found`, the same answer as for a calendar that never
invited the person (`docs/ARCHITECTURE.md` section 4, "Accepting and declining"). The test checks
that the result is a failure with the reason `invitation_not_found`, and that the person's store
still holds a session: a refusal with a code of the API signs nobody out.

### Test 4: the first calendar accepted

`fe-answer` accepts the invitation of "Studio Ada": `answerInvitation(calendarId, 'accept')`,
`POST /me/invitations/{calendarId}/accept`. Accepting needs the three details, which the account
holds since it was made. The test checks that:

- the result is a success that names the calendar and the answer `accept`, with the person as
  they are afterwards: one calendar, "Studio Ada" with the role `user`, and no invitation;
- a week of "Studio Ada", asked by the person, is a success: from the next request the calendar
  is theirs;
- in the first Administrator's list, the person's row has the status `accepted`, the address,
  the first name `Throw` and the last name `Away fe-answer`.

### Test 5: invited again, and two calendars

The second calendar's Administrator invites the same address again, and `fe-answer` accepts.
The test checks that:

- the invitation is a success, `pending`, with the same identifier as in test 1: the account is
  the same, and the declined link becomes `pending` anew
  (`docs/ARCHITECTURE.md` section 4, "Inviting a User");
- the acceptance is a success, and the person has two calendars, "Studio Ada" then "Studio
  Bruno", by name, and no invitation;
- a week of "Studio Bruno", refused in test 2, is a success.

This invitation counts as any other: it is the second of "Studio Bruno" in this block.

### Test 6: the first calendar left

`fe-answer` leaves "Studio Ada": `MeService.leaveCalendar(calendarId)`,
`DELETE /me/calendars/{calendarId}`. The person holds no appointment, so nothing is cancelled:
the link is deleted, and the link to "Studio Bruno" is left. The API answers `200` with the
person. The test checks that:

- the result is a success that names the calendar left, with the person: their own `id`, one
  calendar, "Studio Bruno", and no invitation;
- a week of "Studio Ada" fails with `calendar_not_found`, and a week of "Studio Bruno" is a
  success: the other calendar is untouched;
- the first Administrator's list holds no row of the person;
- a new sign-in with the person's address and password succeeds, for that address: the account
  stays.

### Test 7: a calendar that cannot be left

Two calls of `leaveCalendar()`, refused on two sides
([refused before sending, or by the API](../concepts.md#refused-before-sending-or-by-the-api)):

- for "Studio Ada", which the person left in test 6. The identifier is a calendar's, so the
  request leaves, and the API finds no link: `404 calendar_not_found`, the same answer as for a
  calendar that does not exist. The test checks the failure and its reason `calendar_not_found`;
- for `not-a-calendar`, with a spy on `fetch`. The service checks the identifier with the shared
  schema `CalendarIdParam` before it sends anything. The test checks that the result is a
  failure with the reason `invalid_request`, and that `fetch` was never called.

The spy is removed in a `finally`, whatever the test finds.

### Test 8: the last calendar left

1. `fe-answer` leaves "Studio Bruno", their last link. The API deletes the link, finds that the
   person has none left, of any state, and ends the account at cognito-local. On the local
   stack the sign-out everywhere that comes first is skipped
   ([an account with no link](../concepts.md#an-account-with-no-link)). The answer is `204`
   with no body: there is nobody left to describe. `MeService` turns it into a success whose
   `me` is `null`.
2. The second Administrator reads their list of Users.
3. A new `LoginService` signs in with the person's address and password (`signIn()`).
4. `fe-answer` reads themself with `getMe()`, over the store that still holds the session of
   the `beforeAll`.

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
    participant T as The test
    participant M as MeService
    participant U as UsersService (Bruno)
    participant L as LoginService
    participant A as The API
    participant C as cognito-local
    end
    T->>M: leaveCalendar(second)
    M->>A: DELETE /me/calendars/…
    Note over A,C: the link is deleted, and none is left
    A->>C: delete the account
    A-->>M: 204, no body
    M-->>T: success, me null
    T->>U: listUsers()
    U->>A: GET …/users
    A-->>U: 200, no row of the person
    U-->>T: success
    T->>L: login(address, password)
    L->>C: sign-in
    C-->>L: refused
    L-->>T: invalid_credentials
    T->>M: getMe(), old token
    M->>A: GET /me
    A->>C: read the account
    C-->>A: no account
    A-->>M: 404 user_not_found
    M-->>T: failure
```

The test checks that:

- the result of the leaving is exactly `{ status: 'success', calendarId, me: null }`, for the
  second calendar;
- the second Administrator's list holds no row of the person;
- the sign-in fails with `invalid_credentials`;
- the person's read fails with `user_not_found`: the token they still hold is accepted, and
  `GET /me` finds no account behind it (`docs/ARCHITECTURE.md` section 4, the row `GET /me`).

## What the block leaves

Test 8 ends the account and its last link, so the `afterAll` finds nothing to remove:
`removePerson('fe-answer')` looks the address up at cognito-local, finds no account and
returns. The `afterAll` then clears the four stores of the block (the two Administrators', the
person's, and the one of the sign-in of test 6), which stops their expiry timers.

Nothing of `fe-answer` stays in Cognito or in the `calendar` table. What stays:

- the day's count of invitations, in the table `mail`: one more for "Studio Ada", two more for
  "Studio Bruno";
- the mailer's mails to `fe-answer@example.com`, one for each invitation the mailer was started
  for, in the fake mail until its container stops. The block does not look at them.

The seeded people, their links and their passwords are as before.

## If the block fails halfway

A failed test does not stop the block, and each test starts from the links the tests before it
left (the table of "The story"):

- without the invitations of test 1, tests 2 and 4 find nothing to answer
  (`invitation_not_found`), and the tests after them fail in turn;
- test 3 needs the decline of test 2, test 5 the declined link and the first calendar accepted,
  test 6 the two calendars of test 5, test 8 the leaving of test 6: with the first calendar
  still there, test 8's leaving answers the person and not `me: null`;
- the first half of test 7 needs the leaving of test 6; its second half needs nothing.

Whatever is left, the `afterAll` removes it: `removePerson()` signs in as each seeded calendar's
Administrator and calls `DELETE /calendars/{calendarId}/users/{userId}`, which deletes the
person's link there, whatever its state, and ends the account with its last link; a calendar
with no link of the person answers `user_not_found`, which the helper accepts; an account still
there afterwards is deleted at cognito-local
([the front end's throw-away people](../concepts.md#the-people-of-the-local-stack)). Should the
run be killed first, the next run's `beforeAll` does the same before it makes the person anew.
The invitations already sent stay counted for the day.

## Where in the code

| What | Where |
|---|---|
| The person's read | `MeService.getMe()` (`frontend/src/services/me.service.ts`) on `meResult$` → `GET /me` |
| An invitation answered | `MeService.answerInvitation(calendarId, answer)` on `answerInvitationResult$` → `POST /me/invitations/{calendarId}/accept` or `…/decline` |
| A calendar left | `MeService.leaveCalendar(calendarId)` on `leaveCalendarResult$` → `DELETE /me/calendars/{calendarId}`; a `204` with no body becomes `me: null` |
| The invitation | `UsersService.inviteUser(email)` (`frontend/src/services/users.service.ts`) on `inviteUserResult$` → `POST /calendars/{calendarId}/users` |
| A calendar's Users | `UsersService.listUsers()` on `listUsersResult$` → `GET /calendars/{calendarId}/users` |
| A week of a calendar | `CalendarService.load(from, to)` (`frontend/src/services/calendar.service.ts`) on `calendarResult$` → `GET /calendars/{calendarId}/view` |
| The sign-in | `LoginService.login(email, password)` (`frontend/src/services/login.service.ts`) on `loginResult$`, through `signIn()` |
| The results | `MeResult`, `AnswerInvitationResult`, `LeaveCalendarResult` and `InvitationAnswer` in `frontend/src/services/me.types.ts`; the person, `PersonResponse` of `shared/src/person.ts`, read by `toPerson()` of `frontend/src/services/me.service.ts` |
| The identifier's check | `CalendarIdParam` in `shared/src/calendar/calendars.ts`; the refusal, `invalidRequest()` of `frontend/src/services/api.ts` |
| The routes' handlers | `getMe.ts`, `acceptInvitation.ts`, `declineInvitation.ts`, `leaveCalendar.ts`, `inviteUser.ts`, `listCalendarUsers.ts` and `removeUser.ts` in `backend/src/handlers/` |
| Helpers and constants | in the file: `invite()`, `listed()`, `me()`, `answer()`, `leave()`, `week()`, `PERSON`, `EMAIL`, `FIRST`, `SECOND`; in `frontend/tests/integration/local.ts`: `createPerson()`, `removePerson()`, `signedIn()`, `signIn()`, `current()`, `outcome()`, `addressOf()`, `API`, `CALENDAR`, `SECOND_CALENDAR` |
