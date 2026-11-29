# The "two calendars: a mail and the daily settings are those of the calendar in the path" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/mail.test.ts` |
| `describe` | `two calendars: a mail and the daily settings are those of the calendar in the path` |
| Tests | 1. "the second calendar's Administrator asks on its path: the file holds the second calendar's appointment with alice's name, and no word of the first calendar"<br>2. "the first calendar's Administrator asks on its path: the file holds the first calendar's three appointments, and no word of the second calendar"<br>3. "alice, a User of both, asks on each path: her appointments in that calendar, listed and in the file, and none of the other"<br>4. "the settings of the daily mail are each calendar's own: saved on one path, read unchanged on the other"<br>5. "the people of one calendar alone are 404 calendar_not_found on the other's mail routes: nothing is saved and no mail comes" |
| Runs against | the local stack: the API on port 3000 (`sam local start-api`), the functions' invoke on port 3001 (`npm run local:lambda`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake mail on port 8025 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[the calendar in the path](../concepts.md#the-calendar-in-the-path),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[mail in the journeys](../concepts.md#mail-in-the-journeys).

## What this block proves

- `POST /calendars/{calendarId}/mail` sends the appointments of the calendar its path names:
  the whole of that calendar to its Administrator, the person's own appointments in that
  calendar to a User, and nothing of another calendar
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 9.4 and 11.2).
- `GET` and `PUT /calendars/{calendarId}/mail/settings` read and save the settings of the daily
  mail of that calendar alone (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.2).
- A person with no accepted link to a calendar is `404 calendar_not_found` on its three mail
  routes (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 8.1).

## Who takes part

- **The Administrator of the first calendar** (the seeded `admin@example.com`, `ADMIN`) and
  **the Administrator of the second** (the seeded `bruno@example.com`, `BRUNO`).
- **`alice@example.com`** (seeded, `ALICE`): a User of both calendars, with appointments in both.
- **`dario@example.com`** (seeded, `DARIO`): a User of the second calendar only, in test 5.
- **The routes**, the mailer they start through `npm run local:lambda`, and **the fake mail**.

What tells the two calendars apart in a mail:

| | The first calendar | The second calendar |
|---|---|---|
| Type | `mail journey` (`TYPE`) | `second calendar journey` (`SECOND_TYPE`) |
| Notes | `mail journey <a number>` (`MARK`) | `second calendar <a number>` (`SECOND_MARK`) |
| Appointments on `D` | the file's three: alice's booked one at 20:00, the first `mail-bob`'s at 21:00, alice's cancelled one at 22:00 | alice's booked one at 22:00 (`inSecond`) |
| The words looked for | `mail journey` (`OF_FIRST`) | `second calendar` (`OF_SECOND`) |

The words `OF_FIRST` and `OF_SECOND` start the type's name and every note of their calendar, of
this run and of any earlier one. A mail that holds one of them holds something of that calendar.

## Before the block starts

The file's `beforeAll` made, in the first calendar, the journey's day `D` (45 days ahead), the
type, the window 20:00–23:00 and the three appointments
([the page of the first block](mail-mailer.md), "Before the block starts"). The blocks before
left them as they were; the daily block wrote the first calendar's mail settings back.

The block's `beforeAll`, in the second calendar:

1. signs in `bruno@example.com` and `dario@example.com`;
2. as `bruno@example.com`, reads the calendar settings, keeps their four values
   (`secondLeftover`) and saves the file's `SETTINGS` (a horizon of 56 days, no notice, no
   limit);
3. removes what an interrupted run left there (`removeFromCalendar()` for the second calendar
   and `SECOND_TYPE`);
4. creates the type `second calendar journey` and opens the window 20:00–23:00 on `D` under it;
5. as alice, books 22:00 with the note `SECOND_MARK`: an hour at which alice holds no *booked*
   appointment in the first calendar;
6. deletes today's count of mails on demand of the two Administrators and of alice
   (`forgetCounts()`, straight in DynamoDB Local: seeded people keep their identifier, so the
   five of the day would run out), and makes the fake mail forget the mails of the four people.

`everyWordOf()` gives everything a person reads in a mail as one text: the subject, the plain
text, the HTML, the file's name and every cell of the file.

## Test 1: the second calendar's Administrator

`bruno@example.com` asks for `{ from: D, to: D }` on the second calendar's path. The test checks
the answer is exactly `202 { status: 'queued' }`, then that exactly one mail comes, to
`bruno@example.com` alone, with a subject starting `Calendar, `. In its file, the test checks
that:

- the rows with the note `SECOND_MARK` are exactly one: alice's appointment at 22:00, of the
  type `second calendar journey`, `booked`, with alice's address, first name and last name;
- no row has the note `MARK`;
- the whole mail (`everyWordOf()`) holds nowhere the words `mail journey`, nor
  `admin@example.com`, nor `mail-bob`'s address or last name.

## Test 2: the first calendar's Administrator

`admin@example.com` asks on the first calendar's path. The test checks `202 queued`, then
exactly one mail to `admin@example.com` alone; in its file three rows with the note `MARK` and
none with `SECOND_MARK`; and nowhere in the whole mail the words `second calendar`, nor
`bruno@example.com`.

## Test 3: alice, on each path

1. alice asks on the first calendar's path. The test checks `202 queued`, exactly one mail, its
   subject starting `Your appointments, `; in its file the rows marked `MARK` are exactly her
   two of the first calendar (the booked one and the cancelled one), in the order of their start;
   nowhere in the mail the words `second calendar`.
2. alice asks on the second calendar's path. The test checks `202 queued`, then waits for a
   second mail to `alice@example.com` and checks there are exactly two. In the second one: the
   recipient, the subject starting `Your appointments, `, a line of the plain text with the hour,
   `second calendar journey` and `booked`, the rows marked `SECOND_MARK` exactly one (with no
   column about a person: it is a User's file), and nowhere the words `mail journey`.

The same person, the same token, the same dates: the path alone decides which appointments the
mail holds.

## Test 4: the settings of the daily mail

The test reads each calendar's settings as its Administrator (`200` checked) and picks two
hours: `hourFirst`, one hour after the first calendar's, and `hourSecond`, different from
`hourFirst` and from the second calendar's own. Then:

1. `bruno@example.com` saves `{ dailyEnabled: false, dailyHour: hourSecond }` on the second
   calendar. The test checks `200` with that body, and that the first calendar's settings, read
   by its Administrator, are exactly what they were.
2. `admin@example.com` saves `{ dailyEnabled: false, dailyHour: hourFirst }` on the first
   calendar. The test checks `200` with that body, that the second calendar still answers its
   own, and the first its own.

In the table `mail`, the test checks that each calendar's item (`CAL#<calendarId>#SETTINGS`,
`SETTINGS`) holds the values saved on its path.

A `finally` writes back to each calendar what the test read first, and checks `200`.

## Test 5: the people of the other calendar

The fake mail forgets the four people's mails. Then `bruno@example.com` and `dario@example.com`
on the first calendar, and `admin@example.com` on the second, each call the three routes:
`GET …/mail/settings`, `PUT …/mail/settings` with `{ dailyEnabled: true, dailyHour: 3 }`, and
`POST …/mail`. The test checks every answer is exactly
`404 { error: 'calendar_not_found', message: 'No calendar with this identifier' }`, and that the
calendar's settings, read by its own Administrator before and after, are equal. After three
seconds, the test checks that `admin@example.com`, `bruno@example.com` and `dario@example.com`
hold no mail: nothing was started.

## What the block leaves

- **The second calendar**: alice's appointment at 22:00 on `D`, cancelled by its Administrator,
  with its events; the type and the window deleted; the four values of the settings as found
  (the block's `afterAll`: `removeFromCalendar()`, then the settings written back).
- **The table `mail`**: the settings of both calendars as test 4 found them (a calendar with
  none saved before now has an item with the same values); no count of today for the two
  Administrators and alice (`forgetCounts()` in the `afterAll`).
- **The fake mail**: nothing for the four people.
- **The first calendar**: unchanged by this block; the file's `afterAll` then removes its type,
  window and appointments.

## If the block fails halfway

A failed check skips the rest of its test; the later tests still run, and none depends on
another's mails but test 3 on itself (its second mail is the second of alice's). Test 4's
`finally` writes both settings back even when a check failed. The `afterAll` runs whatever
happens. A run killed before it leaves the second calendar's type, window and booked
appointment: the next run's `beforeAll` cancels and deletes them first, and the file `calendar.test.ts`
empties the whole table when it runs.

## Where in the code

| What | Where |
|---|---|
| The mail route | `POST /calendars/{calendarId}/mail`: `backend/src/handlers/sendCalendarMail.ts`; the calendar of the path, then the gate for it, and the mailer started with that `calendarId` in its event (`MailerEvent` in `backend/src/lib/mailerEvent.ts`) |
| The mailer | `backend/src/handlers/mailer.ts`: `listAppointments()` and `usersOfCalendar()` for the event's calendar |
| The settings routes | `backend/src/handlers/getMailSettings.ts`, `backend/src/handlers/updateMailSettings.ts`; the item by `backend/src/lib/mailDb.ts` |
| Test helpers | in the block: `ask()`, `forgetCounts()`, `forgetMails()`, `everyWordOf()`, `secondRows()`, `secondRow()`; in the file: `removeFromCalendar()`, `rowsOf()`, `journeyRows()`, `rowOf()`; in `backend/tests/integration/setup.ts`: `calendarPath()`, `api()`, `signIn()`, `subOf()`, `waitForMails()`, `forgetMailsTo()`, `deleteMailItem()`, `getMailItem()` |
| Constants | `SECOND_TYPE`, `SECOND_MARK`, `OF_FIRST`, `OF_SECOND` of the block; `TYPE`, `MARK`, `SETTINGS`, `OF_ALICE` of the file; `FIRST_CALENDAR`, `SECOND_CALENDAR`, `ADMIN`, `BRUNO`, `ALICE`, `DARIO` of `backend/tests/integration/setup.ts` |
