# The "the mail of the calendar" journey, in simple words

| | |
|---|---|
| Test file | `frontend/tests/integration/mail.test.ts` |
| `describe` | `the mail of the calendar` |
| Tests | 1. "fe-mail asks for the mail of the week: success, then one mail to their own address, their appointments, none"<br>2. "two dates the wrong way round, or more than 366 days, are refused before any request, and no mail comes"<br>3. "the sixth request of the day is mail_limit_reached, and fe-mail has five mails" |
| Runs against | the local stack: the API on port 3000, cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the functions' invoke on port 3001 (`npm run local:lambda -w backend`) and the fake mail on port 8025 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys),
[refused before sending, or by the API](../concepts.md#refused-before-sending-or-by-the-api),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving),
[an account with no link](../concepts.md#an-account-with-no-link),
[mail in the journeys](../concepts.md#mail-in-the-journeys).

## What this block proves

- `MailService.sendCalendar()` asks for the mail of two dates of one calendar with
  `POST /calendars/{calendarId}/mail`; the mail goes to the User's own address and holds their
  own appointments (`docs/FRONTEND_SERVICES.md` section 24, `docs/ARCHITECTURE.md` section 4,
  `docs/EMAIL_ARCHITECTURE.md` section 9.1).
- Two dates the shared rule refuses never leave the browser; the sixth request of a day is
  `mail_limit_reached` (`docs/EMAIL_ARCHITECTURE.md` section 6.5).

## Who takes part

- **`fe-mail`**: a throw-away User of the first seeded calendar, "Studio Ada", the account of the
  address `fe-mail@example.com`. They ask for every mail of the block.
- **The Administrator of that calendar** (`admin@example.com`) asks for no mail: the count of a
  day is kept per `sub`, and theirs would outlive the run. They take part only inside the helper
  `removePerson()`, which removes `fe-mail` through the API as them.
- **The fake mail**, which keeps what the mailer sends; the test reads it with `fetch`, outside
  the services, since it is no part of the API.

## Before the block starts

The `beforeAll` uses the helpers of `frontend/tests/integration/local.ts`:

1. `removePerson('fe-mail')` removes the person if an earlier run left them; when there is no
   such account, the helper does nothing.
2. `createPerson('fe-mail')` makes the person straight in the emulators: the account at
   cognito-local, with the three details and a permanent password, and an accepted link as a
   User of the first calendar, written in DynamoDB Local
   ([the front end's throw-away people](../concepts.md#the-people-of-the-local-stack)).
3. `fe-mail` signs in, by their address and the password the helper returns, into the store
   `user`.
4. The fake mail forgets the mails of `fe-mail@example.com` (`forgetMails()`).

The new account has a new `sub`, so all of the day's five mails, and no appointment.

Each request of the block makes a new `MailService` with the store `user` and the identifier of
the first calendar, `CALENDAR.id` (the file's helper `send()`). `RANGE` is the week of today,
today to today + 6 days, in the default time zone: the dates the week page proposes.

## Test 1: the mail of the week

`fe-mail` calls `sendCalendar(RANGE)`; the result arrives on `sendCalendarResult$`. The test
checks `{ status: 'success' }`: the route answered `202 { status: "queued" }`. The mailer runs in
the background, so the test waits for the fake to hold a mail for the address
(`mailsOnceThere(1)`), then checks: exactly one mail, to `['fe-mail@example.com']`, a subject
starting `Your appointments, `, the text `You have no appointments in this period.` (the new
account booked nothing, whatever else the calendar holds), and one file,
`my-appointments-<from>-to-<to>.xlsx`.

## Test 2: two dates the shared rule refuses

`fe-mail` calls `sendCalendar()` with the week's dates the wrong way round, then with a range of
367 days. The test checks the two results, `invalid_request` with the messages
`` to: `from` must not be after `to` `` and `to: at most 366 days`: the service checked the range
with `MailCalendarBody` of `shared/src/mail/schemas.ts` and sent nothing. The test checks the fake
still holds one mail for the address. It does not count requests: that no request left is the
service's code (`invalidRequest()`), and that nothing was counted shows in test 3.

## Test 3: the sixth request of the day

1. `fe-mail` asks four more times for `RANGE`; the test checks `success` each time. With test 1's,
   that is five.
2. The sixth time, the test checks `failure` with the reason `mail_limit_reached`.
3. It waits for five mails, then three seconds more, and checks the fake holds exactly five for
   the address: the refused request started no mailer.

## What the block leaves

The `afterAll` removes `fe-mail` with `removePerson()`: signed in as the first calendar's
Administrator, the helper calls `DELETE /calendars/{calendarId}/users/{userId}`. The route
deletes the person's link; `fe-mail` has no appointment to cancel
([removing a User, and leaving](../concepts.md#removing-a-user-and-leaving)). The link was the
person's only one, so the same request ends the account
([an account with no link](../concepts.md#an-account-with-no-link)). The `afterAll` then makes
the fake mail forget the address's mails and clears the store. In the table `mail` the day's
count of five stays, under a `sub` no account has any more, marked to expire two days later.

## If the block fails halfway

A failed check skips the rest of its test; the later tests still run. Test 2 counts on test 1's
one mail, test 3 on test 1 having used one of the five: if test 1 failed before asking, test 3's
sixth request is accepted and the test fails. The `afterAll` runs whatever happens, and the next
run removes `fe-mail` again before making them anew, with a new `sub` and so a fresh count.

## Where in the code

| Method | Stream | Route |
|---|---|---|
| `MailService.sendCalendar(range)` | `sendCalendarResult$` | `POST /calendars/{calendarId}/mail` |

| What | Where |
|---|---|
| The service | `frontend/src/services/mail.service.ts`, its types `mail.types.ts`; the path built with `calendarPath()` of `frontend/src/services/api.ts` |
| The route and the mailer | `backend/src/handlers/sendCalendarMail.ts`, `backend/src/handlers/mailer.ts` |
| The person | `createPerson()` and `removePerson()` of `frontend/tests/integration/local.ts`; `DELETE /calendars/{calendarId}/users/{userId}` (`backend/src/handlers/removeUser.ts`) |
| Test helpers | in the file: `send()`, `mails()`, `mailsOnceThere()`, `forgetMails()`; in `frontend/tests/integration/local.ts`: `addressOf()`, `signIn()`, `outcome()` |
| Constants | in the file: `THROWAWAY`, `ADDRESS`, `FAKE_MAIL`, `RANGE`; in `frontend/tests/integration/local.ts`: `API`, `CALENDAR`; shared: `MAIL_LIMITS.rangeDays`, `MAIL_LIMITS.mailsPerDay` |
