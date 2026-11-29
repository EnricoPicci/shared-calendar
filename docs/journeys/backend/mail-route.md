# The "POST /calendars/{calendarId}/mail (6.5, 9.1)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/mail.test.ts` |
| `describe` | `POST /calendars/{calendarId}/mail (6.5, 9.1)` |
| Tests | 1. "the Administrator: 202 queued, then the whole calendar of the dates in a mail to their own address"<br>2. "the super-user: 202 queued, then the whole calendar too, in a mail to their own address"<br>3. "a User: 202 queued, then their own appointments only, here none: the new account booked nothing"<br>4. "a range of 367 days is 400, and counts nothing"<br>5. "the sixth request of the day is 429 mail_limit_reached, and sends nothing"<br>6. "a person with no link to the calendar is 404 calendar_not_found, and gets no mail" |
| Runs against | the local stack: the API on port 3000 (`sam local start-api`), the functions' invoke on port 3001 (`npm run local:lambda`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake mail on port 8025 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[mail in the journeys](../concepts.md#mail-in-the-journeys),
[the calendar in the path](../concepts.md#the-calendar-in-the-path).

## What this block proves

- `POST /calendars/{calendarId}/mail` answers `202 { status: "queued" }` to the calendar's Administrator, to
  a super-user and to a User, and the mail follows; what the caller is on the calendar decides
  what it holds, never the body (`docs/EMAIL_ARCHITECTURE.md` section 9.1,
  `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.2).
- The subject of the Administrator's and of the super-user's mail names the calendar; a User's
  names none (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.2).
- The limits: a range longer than 366 days is `400 invalid_request`; the sixth request of a
  local day is `429 mail_limit_reached` (`docs/EMAIL_ARCHITECTURE.md` section 6.5).
- A person with no accepted link to the calendar is `404 calendar_not_found`
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 8.1).

## Who takes part

The route is asked on the first seeded calendar: `ask()` builds its path with `calendarPath()`.

- **The Administrator** (the seeded `admin@example.com`, `ADMIN`) and **the super-user** (the
  seeded `superuser@example.com`, `SUPERUSER`): each asks once. Their identifiers are the same
  from one run to the next, so their five mails of the day would run out: the block deletes
  their count of today first, and again at its end (`forgetCountOf()`, straight in DynamoDB
  Local).
- **`mail-bob`**, made again for this block (`newUser()`), address `mail-bob@example.com`
  (`BOB_ADDRESS`): a User of the calendar. The new account has a new identifier, so all five of
  the day, and no appointment: the one the first `mail-bob` booked stays in the calendar under
  the old identifier.
- **`dario@example.com`** (seeded, `DARIO`): a User of the second calendar only, in test 6.
- **The route**, the mailer it starts through `npm run local:lambda`, and **the fake mail**.

## Before the block starts

The file's `beforeAll` made the journey's day `D` (45 days ahead), the type `mail journey`, its
window 20:00–23:00 and three appointments with the note `MARK`; the block before changed none of
it ([the page of that block](mail-mailer.md), "Before the block starts"). The block's
`beforeAll` removes `mail-bob` and makes it again as above, signs it and the super-user in,
deletes the Administrator's and the super-user's count of today, and makes the fake mail forget
the mails of `mail-bob@example.com`, `admin@example.com`, `superuser@example.com` and
`dario@example.com`.

Removing the first `mail-bob` removes its link to the calendar and its account. Its appointment
on `D` stays booked, under an identifier that is no User of the calendar any more: from here on,
the Administrator's file has nothing to say about whose it is.

Each request of the block asks for `{ from: D, to: D }` unless a test says otherwise.

## Test 1: the Administrator's mail

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
  box rgb(250, 250, 247)
  participant T as the test
  participant A as the API, sendCalendarMail
  participant L as local:lambda, the mailer
  participant F as the fake mail
  end
  T->>A: 1 POST …/mail
  Note over A: 2 the checks, the count
  A->>L: 3 invoke in the background
  A-->>T: 4 202 queued
  L->>F: 5 SendEmail
  T->>F: 6 waits for the mail
```

| Step | What happens |
|---|---|
| 1 | the Administrator asks for `{ from: D, to: D }` |
| 2 | the route's checks, in order; the count becomes 1 of 5 |
| 3 | the route starts the mailer with the kind `calendar` (an `Event` invocation) |
| 4 | the route answers without waiting for the mailer |
| 5 | the mailer sends one mail to `admin@example.com` |
| 6 | the test reads the fake until the mail is there (`waitForMails()`) |

The Administrator asks. The test checks the answer is exactly `202 { status: "queued" }`. It
waits for the mail of `admin@example.com` (`waitForMails()`) and checks: exactly one, to that
address alone, a subject starting `Calendar "Studio Ada", ` (the kind `calendar`, which names
its calendar), and a file whose rows
marked `MARK` are three: the journey's appointments, whoever booked them.

## Test 2: the super-user's mail

The super-user asks. The test checks `202 { status: "queued" }`; then exactly one mail to
`superuser@example.com`, to that address alone, its subject starting
`Calendar "Studio Ada", `, and three
rows marked `MARK` in its file. The gate answers a super-user as `superuser`, which the route
treats as the Administrator: the kind is `calendar`, and the mail goes to the super-user's own
address, not to the Administrator's.

## Test 3: a User's mail, with nothing in it

`mail-bob` asks. The test checks `202 { status: "queued" }`; then, in the mail that comes to
`mail-bob@example.com`, that address as the recipient, a subject starting
`Your appointments, ` that does not hold the calendar's name, the plain text
`You have no appointments in this period.`, and a file of one row, the headings: the new account
owns no appointment, so even the one the first `mail-bob` booked on `D` is not there. `mail-bob`
has used one of the day's five.

## Test 4: a range too long, and a body with a recipient

`mail-bob` asks for `D` to `D` + 366 days, 367 days in all. The test checks the answer is exactly
`400 { error: "invalid_request", message: "Invalid input: to" }`. Then `mail-bob` asks for `D` to
`D` with an extra field `recipient: 'admin@example.com'`; the test checks `400`: the body takes
no address.

The route checks the body before it counts, so neither request is counted. The test does not
read the count; test 5 shows it, since its fifth request is still accepted.

## Test 5: the sixth request of the day

1. `mail-bob` asks four more times; the test checks `202` each time. With test 3's, that is five.
2. The sixth time, the test checks the answer is exactly
   `429 { error: "mail_limit_reached", message: "No more e-mails can be asked for today" }`.
3. It waits for five mails to `mail-bob@example.com`, then three seconds more, and checks that
   address holds exactly five (`MAIL_LIMITS.mailsPerDay`), every one to it: the refused request
   started no mailer.

The count is one item of the table `mail` per person and local day (`PK` `QUOTA#<sub>`, `SK` the
date), raised under a condition that fails at five; its item expires two days later.

## Test 6: a person with no link

`dario@example.com` signs in and asks. The test checks the answer is exactly
`404 { error: "calendar_not_found", message: "No calendar with this identifier" }`; then, after
three seconds, that `dario@example.com` holds no mail. The gate is the route's first check after
the token: nothing is counted and no mailer starts.

## What the block leaves

- **Cognito**: `mail-bob`, the second one; the file's `afterAll` removes it.
- **The fake mail**: the `afterAll` forgets the mails of the four addresses.
- **The table `mail`**: the count of the day of `mail-bob`, five, under an identifier that no
  account has once the file ends; it is marked to expire after two days, and nothing reads it
  again. The Administrator's and the super-user's counts of today are deleted by the `afterAll`:
  each has the whole five again.
- **The calendar**: unchanged by this block. The file's `afterAll` cancels the journey's
  appointments still booked (alice's and the first `mail-bob`'s) and deletes the window and the
  type ([the page of the block before](mail-mailer.md), "If the block fails halfway").

## If the block fails halfway

A failed check skips the rest of its test; the later tests still run. Test 5 counts on test 3
having used exactly one of `mail-bob`'s five and test 4 none: if test 3 failed before asking,
test 5's sixth request is still accepted and the test fails. The `afterAll` and the file's
`afterAll` run whatever happens, and the next run makes `mail-bob` again, with a new identifier
and so a fresh count, and deletes the two seeded people's counts before it asks.

## Where in the code

| What | Where |
|---|---|
| The route | `POST /calendars/{calendarId}/mail`: `backend/src/handlers/sendCalendarMail.ts`, its checks in this order: the token, the calendar of the path (`CalendarIdParam`), the gate (`enterCalendar()` of `backend/src/lib/access.ts`), the stage (`MAIL_STAGE`, `on` locally), the body (`MailCalendarBody` of `shared/src/mail/schemas.ts`), the account (`getPerson()`), the count (`countMailRequest()` of `backend/src/lib/mailDb.ts`), the start (`startMailer()` of `backend/src/lib/lambdaInvoke.ts`) |
| The kind | `kindFor()` in `backend/src/lib/mailerEvent.ts`: `calendar` for the Administrator and a super-user, `mine` for a User |
| The limits | `MAIL_LIMITS` in `shared/src/mail/` |
| The mailer and the fake mail | as in [the page of the block before](mail-mailer.md) |
| Test helpers | in the file: `newUser()`, `rowsOf()`, `journeyRows()`, the block's `ask()` and `forgetCountOf()`; in `backend/tests/integration/setup.ts`: `api()`, `signIn()`, `subOf()`, `deleteMailItem()`, `waitForMails()`, `forgetMailsTo()` |
| Constants | `BOB`, `BOB_ADDRESS`, `MAIL_LIMITS.rangeDays`, `MAIL_LIMITS.mailsPerDay`; `ADMIN`, `SUPERUSER`, `DARIO`, `FIRST_CALENDAR` of `backend/tests/integration/setup.ts` |
