# The "a User removed from a calendar" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/journeys.test.ts` |
| `describe` | `a User removed from a calendar` |
| Tests | 1. "a User of this calendar alone, with two appointments to come and one ended: 204; the two cancelled as user_removed, the ended one untouched, their booked times and the link gone, the calendar 404 to their token, and the account gone"<br>2. "a User of both calendars removed from the first: the same 204 and the same list; the account stays, and in the second calendar the link, the appointment and the booked time are as they were"<br>3. "an invitation not answered and one declined are removed the same way: 204, the link and the row gone, and the account, which had no other link"<br>4. "who may not remove, and whom: a User 403; the Administrator themself 403; an identifier nobody has and a person of the second calendar alone the same 404 user_not_found; the other Administrator 404 calendar_not_found; a malformed identifier 400"<br>5. "a User with 33 appointments to come, more than the 30 one write cancels: one 204, every appointment cancelled as user_removed, no booked time left" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT` (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier),
[invitations in the journeys](../concepts.md#invitations-in-the-journeys),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving),
[an account with no link](../concepts.md#an-account-with-no-link),
[a person's booked times](../concepts.md#a-persons-booked-times),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[the `calendar` table and its items](../concepts.md#the-calendar-table-and-its-items),
[the life of an appointment](../concepts.md#the-life-of-an-appointment),
[the event log](../concepts.md#the-event-log).

## What this block proves

- The Administrator of a calendar removes a User from it with
  `DELETE /calendars/{calendarId}/users/{userId}`: the link is deleted and the person's
  appointments not yet ended in that calendar are cancelled with the reason `user_removed`;
  an appointment that has ended is left alone (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections
  6.3 and 9.3).
- The person's other calendar is untouched, and the Administrator who removes cannot learn that
  there is one: the answer and their own list are the same either way
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12.1).
- A person left with no link to any calendar loses their account
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 4.4, decision K23).
- An invitation not answered, or declined, is withdrawn by the same route.
- More appointments than one write can cancel are cancelled all the same, by one request.

## Who takes part

- **The Administrator of the first calendar** (`admin@example.com`): opens the afternoons, books
  the people, removes them.
- **The Administrator of the second calendar** (`bruno@example.com`): opens one afternoon and
  books `remove-both` there; in test 4, tries to remove a User of the first calendar.
- **`alice@example.com`**, a User of the first calendar: tries to remove another User, in test 4.
  **`carla@example.com`** and **`dario@example.com`** are the people nobody manages to remove.
- **Five throw-away people**, made straight in the local stack (`createPerson()`), one per case:

| Person | Their links | Their appointments |
|---|---|---|
| `remove-only` | a User of the first calendar | two to come in the first, one that ended yesterday |
| `remove-both` | a User of both calendars | one to come in each |
| `remove-pending` | invited to the first, not answered | none |
| `remove-declined` | invited to the first, declined | none |
| `remove-many` | a User of the first calendar | 33 to come in the first |

## Before the block starts

The file empties no table. The blocks before this one remove their own people and the counts
of invitations they made; this block needs nothing of theirs but the Administrator's and
alice's tokens, signed in by the file's first test.

The block's `beforeAll` signs in `bruno@example.com`, then takes away what an interrupted run
left (`cleanUp()`: in both calendars the booked appointments and the windows of the type
`Removal journey` with the type itself, `removeTypesAndTheirs()`; then the five people). It
then opens the calendars (`openAfternoons()`): in the first, the type `Removal journey` with a
window 16:00–20:00 on `DAY` (44 days after today) and on `MANY_DAY` (45 days after); in the
second, a type of the same name with the window on `DAY`.

Every appointment is booked by an Administrator for the person (`bookFor()`), so no setting of
a calendar decides anything.

## Test 1: a User of this calendar alone

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
    participant A as Administrator
    participant API as API (local)
    participant T as calendar table
    participant C as cognito-local
    end
    A->>API: DELETE users/remove-only
    API->>T: the gate, then the link and the appointments not ended
    API->>T: one transaction (1)
    API->>T: is any link of the person left
    T-->>API: none
    API->>C: delete the account
    API-->>A: 204, no body
```

| | What the transaction (1) writes |
|---|---|
| The locks | the calendar's and the person's, each moved on by one |
| The link | both items deleted |
| Each appointment not yet ended | the appointment set to `cancelled` with `cancelReason` `user_removed`, one event `appointment.cancelled`, the person's booked time deleted |

1. The test makes `remove-only` and signs them in. The Administrator books them at 16:00 and at
   17:00 on `DAY`.
2. The test writes, straight in the table, an appointment of theirs that ended yesterday
   (09:00–10:00), as a booking stores it: the appointment, its pointer and the person's booked
   time. The API cannot book in the past.
3. It checks that the person's booked times are those three, and that the Administrator's list
   of Users has their row, `accepted`.
4. The Administrator removes them. The test checks the answer is exactly `204` with no body.
5. The test checks that:
   - the Administrator's list has no row of the person any more;
   - the person's token, still a valid one, gets `404 calendar_not_found` from the calendar's
     settings;
   - the account is gone (`accountIsGone()`): no account holds the address, a sign-in with the
     address and the password fails, and the person has no link of any state.

In the table, the test checks that:

- each of the two appointments to come is `cancelled`, with `cancelReason` `user_removed`,
  `cancelledBy` the Administrator (`{ id, role: 'admin' }`) and a `cancelledAt`, and has two
  events: `appointment.booked`, then `appointment.cancelled`;
- the ended appointment is exactly the item the test wrote;
- the person's booked times are one item, the ended appointment's: a booked time goes when its
  appointment stops being `booked`, and that appointment still is;
- both items of the link are gone.

The test also keeps the Administrator's whole list of Users as it is now, for test 2.

**What the local stack skips.** In the cloud, ending an account is two calls: a sign-out of the
person everywhere, then the deletion. cognito-local does not implement the sign-out, so the
local stack is told to skip it ([an account with no link](../concepts.md#an-account-with-no-link)).
The deletion is what this block proves; the sign-out is run by no journey.

## Test 2: a User of both calendars

1. The test makes `remove-both`, a User of the first calendar, writes their accepted link to the
   second (`putLink()`), and signs them in. Each Administrator books them on `DAY`: 18:00 in the
   first calendar, 16:00 in the second.
2. It keeps what the second calendar holds of them: the two items of the link, the appointment
   item, and their row in the second Administrator's list (checked to be `accepted`).
3. The first calendar's Administrator removes them. The test checks:
   - the answer is exactly the `204` with no body of test 1;
   - the Administrator's list of Users is equal to the list kept at the end of test 1: one
     person gone, nothing else. **Nothing tells the Administrator that this person has another
     calendar and an account that stays.**
4. The test checks that the account stays (the address still has the same identifier) and that:
   - `GET /me` with their token shows the second calendar alone, and no invitation;
   - the first calendar's settings are `404 calendar_not_found` to the token, the second's `200`;
   - their row in the second Administrator's list is what it was;
   - a second removal from the first calendar is exactly
     `404 { error: 'user_not_found', message: 'No user of this calendar with this identifier' }`.

In the table, the test checks that:

- the first calendar's appointment is `cancelled` as `user_removed` by the Administrator, and
  both items of that link are gone;
- the second calendar's link items and appointment item are equal to what they were, the
  appointment `booked` with its one event, `appointment.booked`;
- the person's booked times are one item: the second calendar's appointment.

## Test 3: an invitation not answered, and one declined

For `remove-pending` and for `remove-declined`, each made with a link in that state: the test
checks their row is in the Administrator's list with that status, then the Administrator
removes them. The test checks exactly `204` with no body, that the row is gone from the list,
and that the account is gone (`accountIsGone()`): the invitation was their only link.

In the table, the test checks that both items of the link are gone.

This is how an Administrator withdraws an invitation
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.3).

## Test 4: who may not remove, and whom

The test first reads three links: carla's to the first calendar, dario's to the second, the
Administrator's own. Then it checks each answer exactly:

| Who asks | Whom, on which calendar | The answer checked |
|---|---|---|
| alice, a User | carla, the first | `403 { error: 'forbidden', message: 'Not allowed for this account' }` |
| the Administrator | themself, the first | `403 { error: 'forbidden', message: 'The Administrator of a calendar cannot be removed from it' }` |
| the Administrator | an identifier no account has | `404 user_not_found`, with the message of test 2 |
| the Administrator | dario, a User of the second calendar alone | the same `404 user_not_found` |
| the second calendar's Administrator | carla, the first | `404 calendar_not_found` |
| the first calendar's Administrator | dario, the second | `404 calendar_not_found` |
| the Administrator | `not-a-person`, the first | `400 { error: 'invalid_request', message: 'Invalid input: userId' }` |
| nobody (no token) | carla, the first | `401` (the status only) |

A person who exists, as a User of another calendar, is answered as a person who does not: the
Administrator cannot use the route to learn who has an account.

In the table, the test checks that the three links are what they were, each with both its
items. It also checks that carla, dario and the Administrator still have an account.

## Test 5: more appointments than one write cancels

1. The test makes `remove-many`. The Administrator books them 33 times on `MANY_DAY`, five
   minutes each, one after the other from 16:00 (the last ends at 18:45): only an Administrator
   may book times that are not a slot. The test checks the person has 33 booked times.
2. The Administrator removes them, with one request. The test checks exactly `204` with no
   body, and that the account is gone.

In the table, the test checks that all 33 appointments are `cancelled` with `user_removed`,
that the calendar's `appointment.cancelled` events about this person are exactly those 33
appointments', that the person has no booked time left, and that both items of the link are
gone.

A removal cancels at most 30 appointments in one transaction (`REMOVAL_CHUNK` in
`backend/src/lib/calendarDb.ts`), so this one took two: the first with the link and 30
appointments, the second with the last three
([removing a User, and leaving](../concepts.md#removing-a-user-and-leaving)). The test sees
only the result; that there were two is the code's doing, not a check.

## What the block leaves

The `afterAll` runs `cleanUp()` again: the windows and the type `Removal journey` are deleted in
both calendars, after the one appointment still booked (`remove-both`'s in the second calendar)
is cancelled by its Administrator. `remove-both`, the only one of the five who still has an
account, is removed straight in the local stack (`removePersonIfPresent()`).

What stays is history, under identifiers no account has any more:

| Calendar | Appointments left, all `cancelled` |
|---|---|
| the first | 2 of `remove-only`, 1 of `remove-both`, 33 of `remove-many`, reason `user_removed`, each with its two events |
| the first | the ended appointment of `remove-only`, still `booked`, dated yesterday, with its pointer and its booked time, and no event |
| the second | 1 of `remove-both`, reason `cancelled`, by the second Administrator |

## If the block fails halfway

- **The tests do not depend on each other**, but for one thing: test 2 compares the list with
  the one test 1 kept. When test 1 fails before keeping it, test 2 fails at that comparison.
- **A person not removed by the route** (a failed test) stays with their link and their booked
  appointments: the `afterAll` cancels the appointments of the block's type and removes the
  person straight in the local stack, where nothing more is cancelled.
- **A run that is killed** leaves people, windows and appointments. The next run's `beforeAll`
  removes them before anything else. Until then the first calendar's list of Users holds the
  leftover people, which is why the journey of that list checks rows and never a count
  ([the users of a calendar](users-of-a-calendar.md)).
- **A failed chunk of a removal** is not played: the code throws, what was written stays, and a
  repeated request does the rest (unit tests of `removeUser()`,
  `backend/tests/unit/lib/calendarUserRemoval.test.ts`).

## Where in the code

| What | Where |
|---|---|
| The route | `DELETE /calendars/{calendarId}/users/{userId}`: `backend/src/handlers/removeUser.ts`. In order: the identity, the path (`400`), the gate (`404 calendar_not_found`), the role (`403`), the removal (`403` for the Administrator's link, `404 user_not_found`), then the account |
| The removal | `removeUser()` in `backend/src/lib/calendarDb.ts`, in chunks of `REMOVAL_CHUNK` |
| The account | `endAccountIfUnlinked()` in `backend/src/lib/accountEnd.ts`: `personHasNoLink()` of `backend/src/lib/calendarDb.ts`, then `deletePerson()` of `backend/src/lib/cognito.ts` |
| The list | `GET /calendars/{calendarId}/users`: `backend/src/handlers/listCalendarUsers.ts` |
| Test helpers | in the file: `openAfternoons()`, `bookFor()`, `appointmentItem()`, `busyItem()`, `busyOf()`, `eventTypesOf()`, `removedBy()`, `accountIsGone()`, `removePath()`, `linkItems()`, `listedRow()`, `invitePath()`, `calendarAs()`; in the block: `cleanUp()`, `at()`; in `backend/tests/integration/setup.ts`: `api()`, `signIn()`, `subOf()`, `idOf()`, `createPerson()`, `putLink()`, `removePersonIfPresent()`, `removeTypesAndTheirs()`, `putCalendarItem()`, `getCalendarItem()`, `queryCalendarPartition()`, `calendarPath()` |
| Constants | `FIRST_CALENDAR`, `SECOND_CALENDAR`, `ADMIN`, `BRUNO`, `CARLA`, `DARIO` of `backend/tests/integration/setup.ts`; `NO_CONTENT`, `FORBIDDEN`, `CALENDAR_NOT_FOUND`, `USER_NOT_FOUND`, `ZONE` of the file; `ONLY`, `BOTH`, `PENDING`, `DECLINED`, `MANY`, `TYPE`, `DAY`, `MANY_DAY` of the block |
