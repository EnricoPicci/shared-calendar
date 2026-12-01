# The "two Administrators who must not see each other" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/two-administrators.test.ts` |
| `describe` | `two Administrators who must not see each other` |
| Tests | 1. "1. the template names at least 30 routes under /calendars/{calendarId} and three under /me that name a calendar, and this file can build a request for each"<br>2. "1. every route that names a calendar, called on B by A’s Administrator, by A’s User and by a person with a pending invitation to B, answers the 404 of a calendar that does not exist, and B is as it was"<br>3. "1. the same routes with a query no route accepts and a body that is not JSON answer the same 404: the gate answers before the request is read"<br>4. "1. the routes under /me that name a calendar, called for B by A’s Administrator and A’s User, answer their own not-found and change no link"<br>5. "2. inviting an address that has an account and one that has none: the same status, the same headers, the same body but for the two values"<br>6. "3. A’s list of Users holds nothing of B, and the row of the person of two calendars has the fields of the row of the person of one"<br>7. "4. an identifier of B (an appointment, a type, a pattern, a window, a User) in a route of A answers that route’s own 404, the very answer of an identifier that exists nowhere"<br>8. "5. alice is booked in B: in A alice’s view holds the time in busyElsewhere as a start and an end, the Administrator’s view holds nothing of it and still offers that hour, and the Administrator’s booking of alice at that time is 409 user_busy with the very body of a User busy in A"<br>9. "6. two bookings of alice at the same time, one in A and one in B, sent together, six times at six hours, then four times as a booking in A and a change in B: each time exactly one is 201 and one appointment exists"<br>10. "7. GET /calendars and POST /calendars answer both Administrators 403 forbidden, the handler’s own answer; the super-user’s routes of a calendar are closed to a stranger and to the calendar’s own Administrator, and B is as it was"<br>11. "8. B’s own privacy notice: its Administrator writes it, its User and the person with a pending invitation read it, neither may write it, and to A’s people and to a person whose invitation was withdrawn it is the 404 of a calendar that does not exist; taken away, B is as it was" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake mail on port 8025 and the functions' invoke on port 3001 (`RUN_INTEGRATION=1`) |

The number at the start of a test's name is the check of
`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12.3 it plays: the first check takes four tests.
On this page "test N" is the N-th test of the table above, and "check N" the design's.

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[the calendar in the path](../concepts.md#the-calendar-in-the-path),
[a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier),
[invitations in the journeys](../concepts.md#invitations-in-the-journeys),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[the `calendar` table and its items](../concepts.md#the-calendar-table-and-its-items),
[a person's booked times](../concepts.md#a-persons-booked-times),
[busy in another calendar](../concepts.md#busy-in-another-calendar),
[the calendar lock](../concepts.md#the-calendar-lock),
[windows and slots](../concepts.md#windows-and-slots).

## What this block proves

The rule between Administrators (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12.1, decision
K2): no Administrator can read or change anything of a calendar that is not theirs, nor learn
that it exists, nor learn that a person of their calendar has another. The block plays the
eight checks of `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12.3:

- checks 1 to 4: a stranger to a calendar gets the answer of a calendar that does not exist from
  every route, an invitation answers the same whether the address had an account, a list of
  Users shows nothing of another calendar, and an identifier of another calendar is not found;
- checks 5 and 6: the one thing that crosses two calendars, a person's own time
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 6.2, decision K4). A User sees their time in
  the other calendar as a start and an end; their Administrator sees nothing, and is refused a
  booking over it with the same words as for a time busy in their own calendar;
- check 7: the list of the calendars, and the making of one, are a super-user's. An
  Administrator is refused both by the route itself, and the three routes a super-user has on
  one calendar are closed to a stranger as every other route is
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.1);
- check 8: the one thing of a calendar that a person not yet in it may read, its own privacy
  notice, by a person whose invitation waits (`docs/ARCHITECTURE.md` section 4, "A calendar's
  own privacy notice"). A person of another calendar is answered as for a calendar that does
  not exist.

One limit of what the local stack can show is said where it applies: test 9 (the local API
answers two requests of one route one after the other).

## Who takes part

The page calls the first seeded calendar **A** and the second **B**, as the design does.

| | Calendar A (`FIRST_CALENDAR`, "Studio Ada") | Calendar B (`SECOND_CALENDAR`, "Studio Bruno") |
|---|---|---|
| Administrator | `admin@example.com` (`ADMIN`) | `bruno@example.com` (`BRUNO`) |
| A User of both | `alice@example.com` (`ALICE`) | the same person |
| A User of this one alone | `carla@example.com` (`CARLA`) | `twoadm-b-user`, a throw-away person; the seeded `dario@example.com` is only named, never signed in |
| Invited, not answered | `twoadm-known` and `twoadm-fresh`, from test 5 on | `twoadm-pending`, a throw-away person with a `pending` link to B and nothing else |
| Type | `Two administrators A` | `Two administrators B` |

- **The three strangers to B**: A's Administrator, A's User `carla`, and `twoadm-pending`. None
  of them holds an accepted link to B.
- **`twoadm-known`** is made in test 5 as a User of B alone: the address that has an account.
  **`twoadm-fresh`** is an address with no account until A's Administrator invites it. The two
  addresses have the same number of letters.

## Before the block starts

The file empties no table: it works on top of what the other files left
([one local calendar, shared](../concepts.md#one-local-calendar-shared)). Its `beforeAll`, which
is the file's and not the block's:

1. signs in the two Administrators, alice and carla;
2. takes away what an interrupted run of this file left (`cleanUp()`): in each calendar, as its
   Administrator, the booked appointments, the one-off windows and the weekly patterns of the
   file's type, then the type (`removeTypesAndTheirs()`); the five throw-away people and their
   mails in the fake mail; the count of today's invitations of both calendars; and B's privacy
   notice, with a `null`;
3. makes `twoadm-pending` (signed in) and `twoadm-b-user`;
4. has each Administrator create their type and open a window 16:00–20:00 under it on three
   dates: `DAY`, 40 days after today, and the two `RACE_DAYS`, 41 and 42 days after today;
5. in B only: a weekly pattern 16:00–17:00 valid on one date, `PATTERN_DAY` (43 days after
   today), and alice's appointment on `DAY` from 17:00 to 18:00, booked by B's Administrator
   with the note `two administrators: typed in B`.

Every appointment of the file is booked by an Administrator, so that no setting of either
calendar (the horizon, the notice) decides an answer.

After this, B holds one thing of each kind that a route can name: a type, a pattern, a window,
an appointment and Users. The test keeps their identifiers in `b`.

## Test 1 (check 1): the routes are read from the template

Nothing is sent. The test reads `backend/template.yaml` as text (`routesOfTemplate()`): every
`HttpApi` event gives one route, its `Method` and its `Path`. The test checks that:

- as many routes were read as the template has `HttpApi` events, and no route twice;
- at least 30 of them start with `/calendars/{calendarId}`;
- for each of those, the file can build its two requests (`plausible()` and `invalid()`, below)
  with no `{…}` left in the path;
- no route names a calendar outside `/calendars/{calendarId}` and `/me/`, and at least three
  under `/me/` do.

**A route added later is tested without anybody remembering**, or the test fails:

- a path parameter the file has no value for (`PathValues`: a type, a pattern, a window, an
  appointment, a User, a date) makes `fill()` throw;
- a route that writes (`POST`, `PUT`, `PATCH`) and has no line in the file's `BODIES` makes
  `plausible()` throw. `BODIES` holds, per route, a body the calendar's own Administrator could
  send, or `null` for a route that takes none (a cancellation, an invitation sent again). A new
  `GET` or `DELETE` route needs no line.

Among the routes are the three of a calendar's life: `PUT /calendars/{calendarId}` (rename),
`DELETE /calendars/{calendarId}` and `POST /calendars/{calendarId}/administrator/invitation`
([the life of a calendar](../concepts.md#the-life-of-a-calendar)). Tests 2 and 3 send them to B
as every other route. So are the two of the calendar's privacy notice, `GET` and `PUT
/calendars/{calendarId}/privacy`; the write has its line in `BODIES`.

## Test 2 (check 1): every route of B, asked by a stranger

For each route under `/calendars/{calendarId}` (`everyRouteAnswersNotFound(plausible)`):

1. A's Administrator sends it to a calendar that does not exist (a new `ulid()`). The test
   checks `404` and the body `{ error: 'calendar_not_found', message: 'No calendar with this
   identifier' }`. This is the reference.
2. Each of the three strangers sends the same route to B. The path names B's **own**
   identifiers (B's type, pattern, window and appointment; `twoadm-pending` as the User; `DAY`
   as the date), the query and the body are ones B's Administrator could send. So a route that
   let a stranger in would have something to answer or to change.
3. The test checks that each answer has the status, the body's text and the content type of the
   reference (`shape()`), and the same `content-length` header.

One request is left out: the read of B's privacy notice (`NOTICE_READ`) by the person with the
pending invitation. That person may read it, and test 11 checks what they are answered. A's
Administrator and A's User send that route as every other.

In the table, the test checks that B is as it was before the requests: its lock, settings,
links, types, patterns, overrides, windows, appointments and events, its own item in the list
of the calendars (its name, its state `active`) and the item of its name (`stored()`, read
before and after). So no stranger renamed B or began its deletion. It also checks that B counted no invitation today, that B's mail settings, read by
its Administrator, are unchanged, and that no account exists for `twoadm-outside@example.com`,
the address the strangers asked B to invite.

## Test 3 (check 1): the same routes, with a request nobody could accept

The same as test 2, with other requests (`invalid()`): each route gets the query
`?from=not-a-date&bogus=1` and, unless it is a `GET`, the body `{not json`. The test checks the
same `404` for the three strangers, equal to the reference, and B unchanged in the table.

It then shows the request was a bad one: B's own Administrator sends two of them to B
(`GET …/view` and `PUT …/settings`) and the test checks `400`. So for a stranger the gate
answered before anything of the request was read: a stranger cannot tell a route's rules apart
from a missing calendar.

## Test 4 (check 1): the routes under `/me` that name a calendar

Three routes name a calendar and ask no gate, because the caller is not yet, or no longer wants
to be, a person of that calendar: accepting and declining an invitation, and leaving a calendar
([invitations in the journeys](../concepts.md#invitations-in-the-journeys),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving)). They act on the
caller's own link only. A's Administrator and carla call each of them for B. The test checks:

| Route | The answer checked |
|---|---|
| `POST /me/invitations/{calendarId}/accept` | `404 { error: 'invitation_not_found', message: 'No invitation to this calendar' }` |
| `POST /me/invitations/{calendarId}/decline` | the same |
| `DELETE /me/calendars/{calendarId}` | `404 calendar_not_found` |

and that each answer equals, in status, text and content type, the same caller's answer for a
calendar that does not exist. A route under `/me/` that names a calendar and is not in this
table of the test makes it fail.

In the table, the test checks that B's links are unchanged, and so are the two callers' own
links. It also checks that both callers still have their account: a leaving that finds no link
ends nothing.

`twoadm-pending` does not take part here: the invitation is theirs to answer.

## Test 5 (check 2): an address with an account, and one without

1. The test makes `twoadm-known`, a User of B alone, and checks that `twoadm-fresh@example.com`
   has no account.
2. A's Administrator invites both to A (`POST /calendars/{calendarId}/users`).
3. The test checks that both answers are `202`, with the bodies
   `{ userId, email, status: 'pending' }` of each address. Then that nothing but the two values
   tells them apart:
   - the same fields in the same order;
   - the two identifiers have the same length, and so have the two bodies;
   - the body for the new address, with its identifier and address replaced by the other's, is
     the other body, letter for letter;
   - the same `content-type` and `content-length` headers, and the same header names.
4. A's Administrator reads the list of Users. The test checks the row of `twoadm-known` is
   exactly `{ userId, email, invitedAt, status: 'pending' }`, and the row of `twoadm-fresh` has
   the same fields in the same order. The three details `twoadm-known`'s account holds are not
   there: they are shown only once a person accepts.
5. The test waits for one mail to `twoadm-known` in the fake mail: the person who had an
   account is told by the mailer. Waiting here lets the clean-up forget it afterwards.

What the two procedures do differently (Cognito makes an account and mails its own invitation,
or the mailer is started) is behind the answer. The time each answer takes is not compared.

## Test 6 (check 3): A's list of Users

A's Administrator reads `GET /calendars/{calendarId}/users` once. The test checks that:

- the rows of alice (two calendars) and carla (one) are `accepted`, with their identifiers;
- the two rows have the same fields in the same order: `userId`, `email`, `invitedAt`,
  `status`, `givenName`, `familyName`, `address`, `acceptedAt`, and each value is of the same
  kind (a text for a text);
- no row of the list has a field that is not one of those eight: nothing counts or names a
  person's calendars;
- the text of the answer holds none of B's words (`wordsOfB()`): B's identifier and name,
  `bruno@example.com`, their identifier and last name, `dario@example.com` and their
  identifier, the addresses and identifiers of `twoadm-pending` and `twoadm-b-user`, B's type
  name, the note typed in B, and the identifiers of B's type, window, pattern and appointment;
- the answer does hold `twoadm-known@example.com`: A invited them in test 5, and that is A's
  own invitation.

The seeded links of alice to A and to B carry the same `invitedAt`, so this test cannot tell
the two apart by it; the journey
[a person invited by two calendars](invitation-two-calendars.md) checks that each list shows
its own calendar's instant.

## Test 7 (check 4): an identifier of B in a route of A

The test first reads everything stored in A and in B. Then A's Administrator sends ten requests
on A's path, each twice: with B's identifier, then with one that exists nowhere (a new `ulid()`
for a thing of the calendar, a made-up UUID for a person).

| Request | The identifier | The code checked |
|---|---|---|
| `PATCH …/appointments/{id}` with a note | B's appointment | `appointment_not_found` |
| `POST …/appointments/{id}/cancel` | the same | `appointment_not_found` |
| `POST …/appointments/{id}/change` with a start | the same | `appointment_not_found` |
| `PUT …/types/{id}` with a name | B's type | `type_not_found` |
| `DELETE …/types/{id}` | the same | `type_not_found` |
| `PUT …/patterns/{id}` with a pattern of A's type | B's pattern | `pattern_not_found` |
| `DELETE …/patterns/{id}` | the same | `pattern_not_found` |
| `DELETE …/windows/{id}` | B's window | `window_not_found` |
| `DELETE …/users/{id}` | `twoadm-b-user` | `user_not_found` |
| `POST …/users/{id}/invitation` | the same | `user_not_found` |

The test checks each first answer is `404` with that code, and equal in status, text and
content type to the second. Then three more comparisons of the same kind:

- A's Administrator books `twoadm-b-user` in A: exactly
  `404 { error: 'user_not_found', message: 'No user with this identifier' }`, equal to the
  answer for the made-up UUID;
- alice, who holds B's appointment, edits its note and cancels it on A's path: `404`, equal to
  alice's own answers for an identifier that exists nowhere;
- A's Administrator opens a window, then creates a pattern, under B's type: `type_not_found`,
  equal to the answer for an unknown type.

In the table, the test checks that A and B both hold exactly what they held before, and that
`twoadm-b-user` still has their account: the removal that found no User of A ended nothing.

## Test 8 (check 5): alice is busy in B

alice has an appointment in B on `DAY` from 17:00 to 18:00
([busy in another calendar](../concepts.md#busy-in-another-calendar)).

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
    participant AL as alice
    participant AD as A's Administrator
    participant API as API
    participant T as calendar table
    end
    AL->>API: GET view of A on DAY
    API->>T: A's range, and alice's booked times
    API-->>AL: 200, busyElsewhere 17:00 to 18:00
    AD->>API: GET view of A on DAY
    API->>T: A's range only
    API-->>AD: 200, busyElsewhere empty
    AD->>API: POST appointment for alice at 17:00
    API->>T: alice's booked times, every calendar
    API-->>AD: 409 user_busy
    AD->>API: POST appointment for carla at 18:00, twice
    API-->>AD: 201, then 409 user_busy
    Note over AD,API: the two 409 answers are equal byte for byte
```

1. **alice's view of A** (`GET …/view` of `DAY`). The test checks that `busyElsewhere` is
   exactly `[{ start, end }]`, 17:00 to 18:00, with those two fields and no other; that alice's
   `appointments` in A are none; that no slot of the day starts at 17:00; and that the text of
   the answer holds none of B's words.
2. **The view of A's Administrator, and of carla**, on the same day. The test checks, for each,
   that `busyElsewhere` is empty, `appointments` is empty, the day has no `busy` interval, and
   the text holds none of B's words. For the Administrator the test also checks that the day's
   slots hold one that starts at 17:00: the hour alice is busy in B is offered like any other,
   since a slot left out would say that somebody of A is busy somewhere else.
3. **A's list of the appointments of `DAY`, every status**, read by its Administrator. The test
   checks that it holds no booked appointment and nothing but carla's (a cancelled appointment
   of carla's is what an earlier run of this file leaves there), and that its text holds none
   of B's words nor alice's identifier.
4. **A User busy in A, to compare with**: A's Administrator books carla in A at 18:00; the test
   checks `201`.
5. **The two refusals.** A's Administrator books alice at alice's busy time (17:00, busy in B)
   and carla at carla's (18:00, busy in A), four ways: the whole hour; the whole hour with
   `overbook: true`; fifteen minutes inside it; those with `overbook: true`. Each time the test
   checks that alice's answer is `409` with exactly
   `{ error: 'user_busy', message: 'The User already has an appointment at this time' }`, and
   that it equals carla's: the body's text letter for letter, the status, the content type, the
   `content-length`, and the names of the headers.

In the table, the test checks that A holds no appointment of alice on `DAY`, and that alice's
booked times starting at 17:00 are one item, B's.

`overbook` lets the Administrator go over a type's places, never over a person's time. The
refusal is the one thing an Administrator can learn of a User's life elsewhere, one time at a
time (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 6.2); the test shows it carries no more
than that.

## Test 9 (check 6): two bookings of alice at one time, sent together

**First part, six pairs.** For each of six hours (16:00, 17:00 and 18:00 on each of the two
`RACE_DAYS`), A's Administrator books alice in A and B's Administrator books alice in B, the
two requests sent together (`Promise.all`); the request sent first is A's in one round and B's
in the next. The test checks that:

- one answer is `201` and the other `409`;
- the refusal's code is `user_busy` or `concurrent_update`;
- in the table, alice has one `booked` appointment at that start over the two calendars, in the
  winner's partition, and one booked time at that start, with the winner's calendar.

**Second part, four pairs of two different routes.** B's Administrator first books alice ten
minutes in B (19:00 on the second race day). Then, four times, on ten minutes of the first race
day (19:00, 19:15, 19:30, 19:45): A's Administrator books alice in A for those minutes, and B's
Administrator moves alice's appointment of B onto the same minutes (`POST
…/appointments/{id}/change`), together. The test checks one `201` and one `409` with one of the
two codes, that alice's one booked time at that start is the winner's calendar's, and that the
appointment of B exists once, wherever it is. When the change wins, the appointment it booked
is the one moved in the next round.

At its end the test prints one line saying who lost each pair and with which code.

**What the local stack shows, and what it does not.** The test accepts either code from the
loser and cannot tell how the loser lost. The log of the local API can, by the lock attempts of
each request:

- the two bookings of the first part are one function, and `sam local` answers two requests of
  one function one after the other. The second then simply finds alice busy and answers
  `user_busy` at its first attempt: no lock is contested. These six pairs prove that one person
  is never booked twice through two calendars; they do not put the two locks under load;
- the booking and the change of the second part are two functions and can run at the same
  moment. The loser then loses the person's lock, waits, reads again, finds alice busy and
  answers `user_busy` at its second attempt
  ([the calendar lock](../concepts.md#the-calendar-lock),
  [a person's booked times](../concepts.md#a-persons-booked-times)).

`409 concurrent_update` needs a lock lost three times in a row, which two requests cannot make.

## Test 10 (check 7): the super-user's routes

The test first reads everything stored in A and in B (`stored()`), and checks that the template
has the routes `GET /calendars` and `POST /calendars`.

1. **The two routes that name no calendar.** A's Administrator, B's Administrator and carla
   each call `GET /calendars`, then `POST /calendars` with a name and the address
   `twoadm-outside@example.com`. The test checks each answer is exactly
   `403 { error: 'forbidden', message: 'Not allowed for this account' }`. For the list it also
   checks that the text does not hold `Missing Authentication Token`, the local API's answer
   for a path with no route ([the calendar in the path](../concepts.md#the-calendar-in-the-path)):
   the refusal is the handler's. The text names no calendar, neither A nor anything of B
   (`wordsOfB()`), and the two Administrators' answers are equal in status, text and content
   type.
2. **The three routes of one calendar, on B.** A rename (`PUT /calendars/{calendarId}`), a
   deletion with B's true name in the body (`DELETE /calendars/{calendarId}`) and the
   Administrator's invitation sent again. A's Administrator sends each to a calendar that does
   not exist: `404 calendar_not_found`, the reference. Each of the three strangers sends it to
   B: the test checks the status, the text and the content type of the reference. Knowing B's
   name opens nothing.
3. **B's own Administrator** sends the deletion and the invitation: the test checks `403
   forbidden` both. They are inside the calendar, and the two routes are a super-user's.
4. **The one thing a rename tells.** A's Administrator renames A to B's name in upper case: the
   test checks `409 { error: 'calendar_name_taken', message: 'Another calendar has this name'
   }`, and that the text does not hold B's identifier. An Administrator learns that some
   calendar has that name and nothing else, which the design accepts
   (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.1).

In the table, the test checks that A and B both hold exactly what they held before, their names
and states included; that no calendar named `Two administrators C` exists; and that
`twoadm-outside@example.com` has no account.

A super-user's own use of these routes is the journey [the life of a calendar](calendar-life.md).

## Test 11 (check 8): B's own privacy notice

The test first reads everything stored in B (`stored()`). The path is `GET` or `PUT
/calendars/{calendarId}/privacy` with B's identifier.

1. **No notice yet.** B's Administrator and the person with the pending invitation each read:
   the test checks `200 { calendarId, privacyNotice: null }`.
2. **Written.** B's Administrator sends `NOTICE_B` with two spaces before it and one after: the
   test checks `200` with the text trimmed. Three texts are then refused with `400`: 5 001
   letters, a text with a tab, and three spaces (an empty notice is said with `null`).
3. **Read by B's people.** B's Administrator, alice (a User of B) and the person with the pending
   invitation each read: the test checks all three get `200` with `NOTICE_B`.
4. **Not theirs to write.** alice's write is `403 { error: 'forbidden', … }`: a User is in the
   calendar, and the write is the Administrator's. The invited person's write is `404
   calendar_not_found`: the write asks [the gate](../concepts.md#the-gate-of-a-calendar), and
   they are not in the calendar.
5. **A's people.** A's Administrator reads the notice of a calendar that does not exist (a new
   `ulid()`): `404 calendar_not_found`, the reference. A's Administrator and carla each read B's:
   the test checks the status, the text and the content type of the reference, and that the
   text does not hold `NOTICE_B`. B's Administrator still reads the notice.
6. **Taken away.** B's Administrator sends `null`: `200` with `privacyNotice: null`, and the
   invited person reads `null` again.

In the table, the test checks that B is as it was before the test: the notice is an attribute
of the calendar's own item, absent again.

7. **An invitation withdrawn.** Last, the test makes the throw-away person `twoadm-withdrawn`
   with a pending invitation to B (`createPerson()`), who reads the notice: `200`, with `null`.
   B's Administrator removes them (`DELETE /calendars/{calendarId}/users/{userId}`, `204`), and
   the same read is then answered with the status, the text and the content type of the
   reference: the person has no link to B any more. This step comes after the comparison of B,
   because a removal writes B's lock.

## What the block leaves

The file's `afterAll` runs the same `cleanUp()` as its `beforeAll`. What stays is history:

| | Calendar A | Calendar B |
|---|---|---|
| Appointments | `cancelled` by A's Administrator, each with its events: carla's on `DAY`, and alice's on the race days where A won | `cancelled` by B's Administrator: alice's on `DAY`, alice's on the race days where B won, and the ones a change cancelled |
| Windows, pattern, type of the file | deleted | deleted |
| Links | as seeded: the links of `twoadm-known` and `twoadm-fresh` are removed with the people | as seeded |
| Settings | never touched | never touched |

The five throw-away people are removed straight in the local stack
(`removePersonIfPresent()`), their mails forgotten, and the count of today's invitations of
both calendars deleted from the table `mail`. B has no privacy notice: test 11 takes its own away,
and `cleanUp()` sends the `null` again, for a run that was killed in between.

## If the block fails halfway

- **Later tests still run.** Tests 6 to 11 need what the `beforeAll` made, not an earlier test,
  with one exception: test 6 expects `twoadm-known` in A's list, which test 5 invites.
- **A failure in the `beforeAll`** skips every test; the `afterAll` still cleans.
- **Test 8 or 9 stopped halfway** leaves booked appointments of alice or carla on the file's
  dates: the `afterAll` cancels them, and so does the next run's `beforeAll`.
- **A run that is killed** leaves the types, windows, pattern, appointments and people in
  place. The next run of this file removes them first. Until then alice stays booked on those
  dates, in B on `DAY` and wherever a race was won: another file that books alice at those
  hours, 16:00–20:00 from 40 to 42 days ahead, would be refused `user_busy`. The back end's
  calendar journeys empty the table and are not affected.
- **A privacy check that fails** names the route and the caller by a word ("A's Administrator"),
  never a token.

## Where in the code

| What | Where |
|---|---|
| The gate | `enterCalendar()` in `backend/src/lib/access.ts`, the first thing every handler of a route under `/calendars/{calendarId}` asks; the lint rule `local/calendar-gate` (`scripts/eslint-calendar-gate.mjs`) refuses a handler that does not |
| The routes | `backend/template.yaml`, read by the file's `routesOfTemplate()` |
| The routes under `/me` | `backend/src/handlers/acceptInvitation.ts`, `declineInvitation.ts`, `leaveCalendar.ts` |
| The invitation | `backend/src/handlers/inviteUser.ts`; the list: `listCalendarUsers.ts` |
| The privacy notice | `backend/src/handlers/getCalendarPrivacy.ts` (`resolveNoticeReader()` of `backend/src/lib/access.ts`, in place of the gate) and `setCalendarPrivacy.ts` (through the gate); `setPrivacyNotice()` of `backend/src/lib/calendarDb.ts`; the rule, `PrivacyNotice` of `shared/src/privacy.ts` |
| The super-user's routes | `backend/src/handlers/listCalendars.ts` and `createCalendar.ts` (`isSuperuser()` of `backend/src/lib/access.ts`, no gate); `renameCalendar.ts`, `deleteCalendar.ts` and `inviteAdministrator.ts` (through the gate) |
| Busy elsewhere | `backend/src/handlers/getCalendar.ts` (`readPersonBusy()` of `backend/src/lib/calendarDb.ts`, for a User only; `calendarView()` of `backend/src/lib/calendarRules.ts`) |
| `user_busy` | `checkBooking()` and `checkChange()` in `backend/src/lib/calendarRules.ts`, on the person's booked times of every calendar; `bookAppointment()` and `changeAppointment()` in `backend/src/lib/calendarDb.ts` take the two locks |
| Test helpers | in the file: `raw()`, `shape()`, `routesOfTemplate()`, `fill()`, `plausible()`, `invalid()`, `stored()`, `invitationsCounted()`, `wordsOfB()`, `open()`, `book()`, `cleanUp()`; in the block: `strangers()`, `valuesOfB()`, `everyRouteAnswersNotFound()`; in `backend/tests/integration/setup.ts`: `calendarPath()`, `api()`, `signIn()`, `subOf()`, `idOf()`, `createPerson()`, `removePersonIfPresent()`, `removeTypesAndTheirs()`, `queryCalendarPartition()`, `getCalendarItem()`, `getMailItem()`, `deleteMailItem()`, `waitForMails()`, `forgetMailsTo()` |
| Constants | `FIRST_CALENDAR`, `SECOND_CALENDAR`, `ADMIN`, `BRUNO`, `ALICE`, `CARLA`, `DARIO` of `backend/tests/integration/setup.ts`; `DAY`, `RACE_DAYS`, `PATTERN_DAY`, `TYPE_A`, `TYPE_B`, `NOTE_B`, `NOTICE_B`, `NOTICE_READ`, `PENDING`, `B_USER`, `WITHDRAWN`, `KNOWN`, `FRESH`, `NOBODY`, `BODIES`, `QUERIES`, `CALENDAR_PREFIX` of the file |

## Background: which test plays which check

| Check of `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12.3 | Tests | Weaker than the design asks? |
|---|---|---|
| 1. every route that names a calendar | 1 to 4 | no |
| 2. an invitation, with and without an account | 5 | the time an answer takes is not compared |
| 3. A's list of Users | 6 | no |
| 4. an identifier of B in a route of A | 7 | no |
| 5. busy in B, seen from A | 8 | no |
| 6. two bookings sent together | 9 | the pairs of one route are answered one after the other by the local API |
| 7. `GET /calendars` | 10 | no; the test adds `POST /calendars` and the three routes of one calendar |
| 8. B's own privacy notice | 11 | no |
