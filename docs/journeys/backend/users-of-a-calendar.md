# The "the users of a calendar" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/journeys.test.ts` |
| `describe` | `the users of a calendar` |
| Tests | 1. "the Administrator reads the Users of their calendar, sorted by address: an accepted User with their details, a pending person with the address only"<br>2. "a User is 403 forbidden, on each calendar they are a User of"<br>3. "a calendar that is not the caller's, or that does not exist, is 404 calendar_not_found: an Administrator learns nothing of another calendar"<br>4. "the Administrator of the second calendar reads its Users, and none of the first alone"<br>5. "the super-user reads the list of both calendars, each as its Administrator reads it"<br>6. "a malformed identifier is 400 naming the field; no token is 401" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229 and DynamoDB Local on `DYNAMODB_PORT` (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar).

## What this block proves

- `GET /calendars/{calendarId}/users` answers the calendar's Administrator, or a super-user, the
  people linked to the calendar as Users, sorted by e-mail address
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.3).
- An Administrator sees a person's first name, last name and postal address only once that person
  has accepted; before, the address of the invitation alone
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` decision K12).
- A User of the calendar is `403 forbidden`. A calendar that is not the caller's answers
  `404 calendar_not_found`, exactly as one that does not exist: an Administrator learns nothing
  of another calendar (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 8.1 and decision K17).

## Who takes part

| Person | What they are | In the block |
|---|---|---|
| `admin@example.com` (seeded) | the Administrator of the first calendar | reads its list; is refused the second |
| `bruno@example.com` (seeded) | the Administrator of the second calendar | reads its list; is refused the first |
| `alice@example.com` (seeded) | a User of both calendars | is in both lists; is refused both |
| `carla@example.com` (seeded) | a User of the first calendar only | is in the first list only |
| `dario@example.com` (seeded) | a User of the second calendar only | is in the second list only; is refused both, each in its way |
| `superuser@example.com` (seeded) | the super-user | reads both lists |
| `list-pending` (`PENDING`) | a throw-away person with a `pending` link to the first calendar, as a User | is in the first list with the address only; is refused it |

## Before the block starts

The file's test 1 signed in `alice@example.com`, `admin@example.com` and the super-user; the
block uses those tokens. The block before, `profiles`, removed its throw-away person and left the
seeded links as they were.

The block's `beforeAll` removes `list-pending` if an earlier run left it
(`removePersonIfPresent()`), makes it again with `createPerson()` and a `pending` link to the
first calendar (the account `list-pending@example.com` with its three details, straight in
cognito-local and in the `calendar` table: no route is called), and signs in `bruno@example.com`
and `dario@example.com`.

**Why no list is checked by its length.** The `calendar` table is not emptied by this file. A run
of another file that was interrupted may have left a throw-away User linked to the first
calendar. So the block's helper `listOf()` checks the status `200` and that the addresses are in
order, and each test then looks at the rows of the people of this block (`rowOf()`), and at the
absence of those who must not be there.

## Test 1: the Administrator's list of the first calendar

`admin@example.com` calls `GET /calendars/<first calendar>/users`. The test checks that:

- the answer is `200` and the addresses of `users` are sorted (`listOf()`);
- the row of `alice@example.com` is exactly their identifier (`idOf()`), the address, an
  `invitedAt`, `status: 'accepted'`, Alice, Liddell, the seed's postal address, and an
  `acceptedAt`; the row of `carla@example.com` the same way, with Carla, Fracci and their
  address;
- the row of `list-pending` is exactly `{ userId, email, invitedAt, status: 'pending' }`: no
  first name, no last name, no postal address and no `acceptedAt`, although the account holds
  the three details;
- of those three, `alice@example.com` comes first, then `carla@example.com`, then
  `list-pending@example.com`;
- there is no row for `admin@example.com` (the Administrator is not a User), nor for
  `bruno@example.com` and `dario@example.com` (people of the second calendar only), nor for the
  super-user.

The handler reads every link of the calendar, keeps those with the role `user` whatever their
state, and reads each person's account in Cognito once.

## Test 2: a User may not read the list

The test checks that the answer is exactly `403 { error: 'forbidden', message: 'Not allowed for
this account' }` for `alice@example.com` on the first calendar and on the second, and for
`dario@example.com` on the second. Each of them is through the gate, as a User of that calendar;
the route is the Administrator's.

## Test 3: a calendar that is not the caller's

The test checks that each of these is exactly `404 { error: 'calendar_not_found', message: 'No
calendar with this identifier' }`:

| Who asks | For which calendar | Why |
|---|---|---|
| `admin@example.com` | the second | an Administrator of another calendar has no link to this one |
| `bruno@example.com` | the first | the same, the other way round |
| `dario@example.com` | the first | a User of the second calendar only |
| `list-pending`, who signs in here | the first | a `pending` link gives no access yet |
| `admin@example.com` | `0000000000000000000000000Z`, a well-formed identifier no calendar has | the calendar does not exist |
| the super-user | the same identifier | the same: the gate looks for the calendar first |

The first four and the last two get the same answer, word for word: nothing tells a calendar that
exists from one that does not.

## Test 4: the second calendar's list

`bruno@example.com` calls the route for the second calendar. The test checks that the answer is
`200` and sorted, that the rows of `alice@example.com` and of `dario@example.com` (Dario, Fo,
their address) are exactly as an accepted User's, and that there is no row for
`admin@example.com`, `bruno@example.com`, `carla@example.com` or `list-pending`: nobody of the
first calendar alone. `alice@example.com` has the same `userId` in both lists: a person has one
identifier, whatever the calendar.

## Test 5: the super-user reads both

The test asks for the first calendar's list as the super-user and as `admin@example.com`, and
checks that the two answers are equal; then the same for the second calendar, with
`bruno@example.com`. Each of the four answers is also checked to be `200` and sorted. A
super-user passes the gate of every calendar that exists, and the route treats them as its
Administrator.

## Test 6: a malformed identifier, no token

`admin@example.com` calls `GET /calendars/not-a-calendar/users`. The test checks that the answer
is exactly `400 { error: 'invalid_request', message: 'Invalid input: calendarId' }`: an
identifier of a calendar is 26 characters of a fixed alphabet, and the path is checked before the
gate. Then the test checks that the route for the first calendar without a token is `401`.

## What the block leaves

The `afterAll` removes `list-pending`: its link, then the account. The block wrote nothing else;
the seeded people, calendars and links are as they were. The file's `afterAll` then removes
`hello-new`.

## If the block fails halfway

A failed test does not stop the block, and no test needs another one of the block: each reads.
All need `list-pending` and the tokens of the block's `beforeAll`, and tests 1, 2, 3, 5 and 6 the
tokens of the file's test 1. The `afterAll` removes `list-pending` whatever happens; should the
run be killed first, the next run's `beforeAll` removes it before making it again.

## Where in the code

| What | Where |
|---|---|
| The route | `GET /calendars/{calendarId}/users`: `backend/src/handlers/listCalendarUsers.ts`, its checks in this order: the token, the calendar's configuration, the path (`CalendarIdParam`), the gate, the role |
| The answer | `ListCalendarUsersResponse` and `CalendarUser` in `shared/src/calendar/calendars.ts` |
| The gate | `enterCalendar()` and `resolveAccess()` in `backend/src/lib/access.ts` |
| The links and the people | `linksOfCalendar()` in `backend/src/lib/calendarDb.ts`; `peopleByIds()` in `backend/src/lib/cognito.ts` |
| Helpers | in the block: `usersPath()`, `listOf()`, `rowOf()`, `accepted()`, `alice()`, `carla()`, `dario()`; in `backend/tests/integration/setup.ts`: `createPerson()`, `removePersonIfPresent()`, `idOf()`, `signIn()`, `api()` |
| Constants | `PENDING` (`list-pending`), the block's `notFound`; `FIRST_CALENDAR`, `SECOND_CALENDAR` and the seeded people's addresses and passwords in `backend/tests/integration/setup.ts` |
