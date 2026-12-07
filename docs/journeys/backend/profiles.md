# The "profiles" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/journeys.test.ts` |
| `describe` | `profiles` |
| Tests | 1. "GET /me as a User of both calendars: the address, the three details, and the two calendars sorted by name"<br>2. "GET /me as an Administrator: their one calendar, with the role admin"<br>3. "GET /me as the super-user: superuser true, and both lists empty"<br>4. "GET /me as a person with a pending link: the calendar is under invitations, not under calendars; a declined link is in neither"<br>5. "a person with no link: GET /me answers them with no calendar, and a route of the calendar is 404 calendar_not_found"<br>6. "GET /me without a token is 401, with a garbage token 403 (API Gateway answers)" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229 and DynamoDB Local on `DYNAMODB_PORT` (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[the calendar in the path](../concepts.md#the-calendar-in-the-path).

## What this block proves

- `GET /me` answers every person about themself: the identifier, the e-mail address, the three
  details (`null` for one not typed yet), whether they are a super-user, their calendars and their
  invitations (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.2).
- The two lists come from the person's links: an accepted link is a calendar, with the role of the
  link; a pending link is an invitation; a declined link is in neither. Each list is sorted by the
  calendar's name (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 3.2 and 9.2).
- Both lists are empty for a super-user (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.2).
- A person with no accepted link to a calendar is answered `404 calendar_not_found` by its
  routes (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 8.1); `GET /me`, which names no calendar,
  still answers them.

## Who takes part

- **`alice@example.com`** (seeded): a User of both seeded calendars.
- **`admin@example.com`** and **`bruno@example.com`** (seeded): the Administrators of the first
  and of the second calendar.
- **`superuser@example.com`** (seeded): the super-user.
- **`profile-invited`**: a throw-away person the block makes in test 4, with no detail, a
  `pending` link to the first calendar and a `declined` link to the second.
- **`hello-new`** (`NEW_PERSON`): the file's throw-away person, with no detail and no link.
- **`dario@example.com`** (seeded): a User of the second calendar only, in test 5.

## Before the block starts

The file's `beforeAll` removes `hello-new` if an earlier run left it (`removePersonIfPresent()`)
and makes it again (`createPerson()` with `details: false` and `calendarId: null`): an account
`hello-new@example.com` with a password, no first name, last name or postal address, and no link.
`createPerson()` calls no route: it writes straight in cognito-local and in the `calendar` table.

The file's test 1, above the block, signs in `alice@example.com`, `admin@example.com`, the
super-user and `hello-new`, each with their e-mail address; the block uses those four tokens
(`aliceToken`, `adminToken`, `superuserToken`, `newPersonToken`). The file's tests 3 to 6 each
stored one Hello World message, which this block does not read.

The block's `beforeAll` removes `profile-invited` if an earlier run left it.

The two seeded calendars are `Studio Ada` (`FIRST_CALENDAR`) and `Studio Bruno`
(`SECOND_CALENDAR`). The block's helpers `first(role)` and `second(role)` give a calendar as
`GET /me` answers it: `{ calendarId, name, role }`.

## Test 1: a User of both calendars

`GET /me` with the token of `alice@example.com`. The test checks that the answer is `200` and
exactly: `id`, the `sub` of the token (`subOf()`); `email` `alice@example.com`; the three details
the seed gives (`backend/scripts/local-seed.sh`): Alice, Liddell, a postal address on two lines;
`superuser: false`; `calendars` the first calendar then the second, each with the role `user`
`assistant: true`, since both seeded calendars have the assistant, and `assistantOwnKey: false`,
since neither has a key of its own; `invitations` empty; `assistantPayer` the first calendar, the
one that pays a message she sends with no calendar on her screen (the first she joined that has
the assistant; the seed links her to both at the same instant, so the identifier decides). `Studio Ada` comes before `Studio Bruno`: the handler sorts by the
calendar's name without case, then by its identifier.

## Test 2: an Administrator

`GET /me` with the token of `admin@example.com`. The test checks that the answer is `200` and
exactly the identifier, the address, Ada, Lovelace and the seed's postal address,
`superuser: false`, `calendars` the first calendar alone with the role `admin` and
`assistant: true` and `assistantOwnKey: false`, no
invitation, and `assistantPayer` that calendar. Then `bruno@example.com` signs in and asks; the test checks that the answer holds
their address, `superuser: false`, `calendars` the second calendar alone with the role `admin`,
and no invitation. Each Administrator is answered their own calendar and nothing of the other.

## Test 3: the super-user

`GET /me` with the super-user's token. The test checks that the answer is `200` and exactly the
identifier, `superuser@example.com`, Grace, Hopper and the seed's postal address,
`superuser: true`, and both lists empty. The handler reads no link for a super-user: the group
`superuser` of the token decides (`isSuperuser()`).

## Test 4: a pending link, and a declined one

1. `createPerson('profile-invited', { details: false, link: { state: 'pending' } })` makes the
   person with a `pending` link to the first calendar, with the role `user`.
2. `putLink()` writes a second link for them, to the second calendar, `declined`.
3. The person signs in and calls `GET /me`. The test checks that the answer is `200` and exactly:
   their identifier and address; `null` for the first name, the last name and the postal address;
   `superuser: false`; `calendars` empty; `invitations` one entry, the first calendar with the
   role `user` and an `invitedAt` that is an instant. The second calendar is in neither list.

## Test 5: a person with no link

`GET /me` with the token of `hello-new`. The test checks that the answer is `200` and exactly the
identifier, the address, `null` for the three details, `superuser: false` and both lists empty.

Then `GET /calendars/{calendarId}/settings`, a route of the calendar, called on the first
calendar (`calendarPath()`). The test checks that the answer is exactly `404 { error: 'calendar_not_found', message: 'No calendar
with this identifier' }` for `hello-new`, and the same for `dario@example.com`, who signs in
here: a User of the second calendar is nothing on the first.

## Test 6: no token, a wrong token

The test checks that `GET /me` without a token is `401` and with the token `garbage` is `403`.
API Gateway and the authorizer answer; the handler is not reached.

## What the block leaves

The `afterAll` removes `profile-invited`: its two links, then the account
(`removePersonIfPresent()`). The file's `afterAll` removes `hello-new`. Nothing else was written:
the seeded people, calendars and links are as they were.

## If the block fails halfway

A failed test does not stop the block, and no test of the block needs another one of it. All
need the tokens of the file's test 1: when that test fails, each request goes out without a
usable token and its test fails. A failure in test 4 after its first step leaves
`profile-invited` and its links; the block's `afterAll` removes them all the same, and should the
run be killed first, the next run's `beforeAll` does. The same holds for `hello-new` and the
file's `beforeAll` and `afterAll`.

## Where in the code

| What | Where |
|---|---|
| The route | `GET /me`: `backend/src/handlers/getMe.ts`; its answer `PersonResponse` in `shared/src/person.ts` |
| The account | `getPerson()` in `backend/src/lib/cognito.ts` |
| The links and the calendars' names | `linksOfPerson()` and `readCalendar()` in `backend/src/lib/calendarDb.ts` |
| The super-user and the gate | `isSuperuser()` and `enterCalendar()` in `backend/src/lib/access.ts`; `GET /calendars/{calendarId}/settings`: `backend/src/handlers/getCalendarSettings.ts` |
| Helpers | `createPerson()`, `removePersonIfPresent()`, `putLink()`, `signIn()`, `subOf()`, `api()` in `backend/tests/integration/setup.ts`; in the block: `first()`, `second()` |
| Constants | `INVITED` (`profile-invited`); the file's `NEW_PERSON` (`hello-new`); `FIRST_CALENDAR`, `SECOND_CALENDAR` and the seeded people's addresses and passwords in `backend/tests/integration/setup.ts` |
