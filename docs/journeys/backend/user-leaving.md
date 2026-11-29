# The "a User leaving a calendar" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/journeys.test.ts` |
| `describe` | `a User leaving a calendar` |
| Tests | 1. "a User of both calendars leaves the first: 200, the person as GET /me answers them, without that calendar; their appointment there cancelled as user_removed by themself; the second calendar untouched"<br>2. "a User of one calendar alone leaves it: 204 with no body, the appointment cancelled, the link gone, and the account gone"<br>3. "who cannot leave: the Administrator 403; a person with no link, a person of the other calendar alone, the super-user and a calendar that does not exist 404 calendar_not_found; a malformed identifier 400" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT` (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[the details of a person](../concepts.md#the-details-of-a-person),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving),
[an account with no link](../concepts.md#an-account-with-no-link),
[a person's booked times](../concepts.md#a-persons-booked-times),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[the `calendar` table and its items](../concepts.md#the-calendar-table-and-its-items),
[the event log](../concepts.md#the-event-log).

## What this block proves

- A User leaves a calendar themself with `DELETE /me/calendars/{calendarId}`: their link is
  deleted and their appointments not yet ended in that calendar are cancelled with the reason
  `user_removed`, by themself; their other calendar is untouched
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 6.3 and 9.2).
- While the account stays, the answer is the person as `GET /me` answers them. A person who
  leaves their only calendar loses their account, and the answer is `204` with no body
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 4.4).
- The Administrator of a calendar cannot leave it, and nobody leaves a calendar they are not in.

## Who takes part

- **`leave-both`**: a throw-away User of both calendars, with one appointment in each.
- **`leave-only`**: a throw-away User of the first calendar alone, with one appointment.
- **The two Administrators** (`admin@example.com`, `bruno@example.com`): each opens an
  afternoon and books the people; the first also tries to leave their own calendar.
- **The people who have nothing to leave**, in test 3: `hello-new` (the file's person with no
  link), `dario@example.com` (a User of the second calendar alone), the super-user, and
  `alice@example.com` for the calendars that do not exist.

## Before the block starts

The block before, [a User removed from a calendar](user-removed.md), deleted its own type and
windows; nothing of it is used here.

The block's `beforeAll` signs in `bruno@example.com`, takes away what an interrupted run left
(`cleanUp()`: in both calendars the booked appointments and the windows of the type `Leaving
journey` with the type itself; then the two people), and opens in each calendar a window
16:00–20:00 on `DAY`, 46 days after today, under a type `Leaving journey` (`openAfternoons()`).
Every appointment is booked by an Administrator for the person (`bookFor()`).

## Test 1: a User of both calendars leaves the first

1. The test makes `leave-both`, writes their accepted link to the second calendar, and signs
   them in. The first calendar's Administrator books them at 16:00 on `DAY`, the second's at
   17:00. The test keeps the second calendar's link items and appointment item, and checks that
   `GET /me` lists both calendars.
2. `leave-both` calls `DELETE /me/calendars/{calendarId}` for the first calendar. The request
   has no body: the person is the one of the token. The test checks:
   - `200`, and the body exactly: their identifier, address and three details, `superuser`
     false, `calendars` holding the second calendar alone (role `user`), no invitation;
   - `GET /me` then answers the very same status and body.
3. The test checks that:
   - the first calendar's settings are `404 calendar_not_found` to their token, at once;
   - the first Administrator's list of Users has no row of them;
   - the second calendar's settings are `200` to their token, and the second Administrator's
     list still has their row, `accepted`;
   - leaving the first calendar again is exactly `404 calendar_not_found`: they have no link to
     it any more;
   - the account stays: the address has the same identifier.

In the table, the test checks that:

- the first calendar's appointment is `cancelled` with `cancelReason` `user_removed` and
  `cancelledBy` the person themself (`{ id, role: 'user' }`), with two events:
  `appointment.booked`, then `appointment.cancelled`;
- both items of the link to the first calendar are gone;
- the second calendar's link items and appointment item are equal to what they were;
- the person's booked times are one item: the second calendar's appointment.

The reason is `user_removed` here too: a leaving and a removal are one operation, begun by two
different people ([removing a User, and leaving](../concepts.md#removing-a-user-and-leaving)).
Who began it is in `cancelledBy`.

## Test 2: a User of one calendar alone leaves it

The test makes `leave-only`, signs them in, and the Administrator books them at 18:00 on `DAY`.
They leave the first calendar. The test checks exactly `204` with no body: the account is
ended, and there is nobody left to describe. It then checks that the account is gone
(`accountIsGone()`: no account for the address, the sign-in fails, no link of any state), that
their token, still a valid one, gets `404 calendar_not_found` from the calendar's settings, and
that the Administrator's list has no row of them. In the table, the appointment is `cancelled`
as `user_removed` by the person, they have no booked time, and both items of the link are gone.

The local stack skips the sign-out that comes before the deletion in the cloud
([an account with no link](../concepts.md#an-account-with-no-link)); it is run by no journey.

## Test 3: who cannot leave

The test reads the Administrator's link to the first calendar, then checks each answer exactly:

| Who asks to leave | Which calendar | The answer checked |
|---|---|---|
| the Administrator | their own, the first | `403 { error: 'forbidden', message: 'The Administrator of a calendar cannot leave it' }` |
| `hello-new`, who has no link | the first | `404 { error: 'calendar_not_found', message: 'No calendar with this identifier' }` |
| dario, a User of the second alone | the first | the same `404` |
| the super-user | the first | the same `404` |
| alice | a well-formed identifier no calendar has | the same `404` |
| alice | `not-a-calendar` | `400 { error: 'invalid_request', message: 'Invalid input: calendarId' }` |
| nobody (no token) | the first | `401` (the status only) |

A calendar the caller is not in and a calendar that does not exist answer the same: the route
cannot be used to learn which calendars exist.

In the table, the test checks that the Administrator's link is what it was, right after the
`403`. At the end it checks that `hello-new` and dario still have their account, and that
alice's link to the first calendar is still `accepted`. `hello-new` has no link at all: a
refusal that ended the account of whoever has no link would have deleted it, and the test shows
it did not.

## What the block leaves

The `afterAll` runs `cleanUp()` again: in both calendars the type `Leaving journey` and its
window are deleted, after the one appointment still booked (`leave-both`'s in the second
calendar) is cancelled by its Administrator; `leave-both`, who still has an account, is removed
straight in the local stack. Left as history, under identifiers no account has: in the first
calendar the two appointments cancelled as `user_removed`, in the second the one cancelled by
its Administrator. It is the last block of the file; the file's `afterAll` then removes
`hello-new`.

## If the block fails halfway

- **The three tests do not depend on each other.**
- **A person who did not manage to leave** stays with their link and their booked appointment:
  the `afterAll` cancels the appointments of the block's type and removes the person straight
  in the local stack.
- **A run that is killed** leaves the people, the windows and the appointments; the next run's
  `beforeAll` removes them first.
- **If test 3 let somebody leave**, a seeded link would be gone, and the other files, which
  count on the seeded people, would fail until the local stack is seeded again (`local:up`
  writes the links again; the back end's calendar journeys do too, `resetCalendarTable()`).

## Where in the code

| What | Where |
|---|---|
| The route | `DELETE /me/calendars/{calendarId}`: `backend/src/handlers/leaveCalendar.ts`. It asks no gate: it acts on the link and the appointments of the token's person only. In order: the identity, the path (`400`), a super-user (`404`), the removal (`403` for the Administrator's link, `404` for no link), then the account, then the answer |
| The removal | `removeUser()` in `backend/src/lib/calendarDb.ts`, called with the person as the one removed and as the actor, role `user` |
| The account | `endAccountIfUnlinked()` in `backend/src/lib/accountEnd.ts` |
| The answer | `readMe()` in `backend/src/lib/me.ts`, what `GET /me` answers |
| Test helpers | in the file: `openAfternoons()`, `bookFor()`, `appointmentItem()`, `busyItem()`, `busyOf()`, `eventTypesOf()`, `removedBy()`, `accountIsGone()`, `leavePath()`, `linkItems()`, `listedRow()`, `calendarAs()`; in the block: `cleanUp()`, `at()`; in `backend/tests/integration/setup.ts`: `api()`, `signIn()`, `subOf()`, `idOf()`, `createPerson()`, `detailsOf()`, `putLink()`, `removePersonIfPresent()`, `removeTypesAndTheirs()`, `calendarPath()` |
| Constants | `FIRST_CALENDAR`, `SECOND_CALENDAR`, `BRUNO`, `DARIO` of `backend/tests/integration/setup.ts`; `NO_CONTENT`, `CALENDAR_NOT_FOUND`, `ZONE` of the file; `BOTH`, `ONLY`, `TYPE`, `DAY` of the block |
