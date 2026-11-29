# The "the daily mail (6.2, 6.3, 9.1)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/mail.test.ts` |
| `describe` | `the daily mail (6.2, 6.3, 9.1)` |
| Tests | 1. "GET and PUT /calendars/{calendarId}/mail/settings: the Administrator and the super-user read and save, a User is refused, a person with no link finds no calendar, an hour out of range is 400"<br>2. "at the chosen hour: one mail to the Administrator's address with two files, the booked of the next 7 days and the backup of every status"<br>3. "a day whose next 7 days end before the journey's day: its rows only in the backup"<br>4. "the same hour twice sends once"<br>5. "an earlier hour, a later hour with no mark, or the mail switched off, send none"<br>6. "a mark left failed is taken again and sends, at the chosen hour and at a later hour of the same day"<br>7. "a mark sending younger than 10 minutes is not taken; older, at a later hour, it is"<br>8. "while the Administrator's link is not accepted: no_recipient, no mail, and the day's mark finished, so a later run sends none either" |
| Runs against | the local stack: the API on port 3000 (`sam local start-api`), the functions' invoke on port 3001 (`npm run local:lambda`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake mail on port 8025 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[the life of an appointment](../concepts.md#the-life-of-an-appointment),
[mail in the journeys](../concepts.md#mail-in-the-journeys),
[the daily mail in the journeys](../concepts.md#the-daily-mail-in-the-journeys),
[the calendar in the path](../concepts.md#the-calendar-in-the-path).

## What this block proves

- The calendar's Administrator, or a super-user, reads and saves the daily mail's settings; a
  User may not; a person with no accepted link to the calendar finds no calendar; an hour
  outside 0 to 23 is refused (`docs/EMAIL_ARCHITECTURE.md` section 9.1,
  `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 8.1).
- The daily mail goes to the calendar's Administrator, at their own address, and to nobody while
  their link is not accepted (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.2).
- At the chosen hour the daily mail goes once, with two files: the booked appointments of the
  next 7 days and a backup of every status from the 1st of last month
  (`docs/EMAIL_ARCHITECTURE.md` sections 6.2 and 6.3).
- At most once a day: a second run, an earlier hour, a later hour with nothing to retry, or the
  mail switched off send nothing; a mark left `failed`, or `sending` for more than 10 minutes, is
  taken again, also at a later hour of the same day (`docs/EMAIL_ARCHITECTURE.md` section 6.2).

## Who takes part

- **The Administrator** of the first calendar (the seeded `admin@example.com`, `ADMIN`): saves
  the settings, and is the one who receives the calendar's daily mail. In test 8 the test puts
  their link to the calendar to `pending`, then back.
- **The super-user** (the seeded `superuser@example.com`): reads and saves the settings, in test 1.
- **`alice@example.com`** (seeded), a User of the calendar: tries the settings' routes, and is
  refused.
- **`dario@example.com`** (seeded), a User of the second calendar only: tries them too, and
  finds no calendar.
- **The mailer**, run through `npm run local:lambda` by `runMailer()` with the event
  `{ kind: 'daily', now }` (`runDaily()`); **the fake mail**, which keeps the mails;
  **DynamoDB Local**, where the test writes, reads and removes the daily marks of the table `mail`.

## Before the block starts

The file's `beforeAll` (see [the mailer run by hand](mail-mailer.md#before-the-block-starts))
takes the journey's day `D`, today plus 45 days, and books three appointments on it under the
type `mail journey`, each with the note `MARK` of this run:

| Slot on `D` | Who | Status |
|---|---|---|
| 20:00–21:00 | `alice` | booked |
| 21:00–22:00 | `mail-bob` | booked |
| 22:00–23:00 | `alice` | cancelled |

The block before (`POST /calendars/{calendarId}/mail`) made a new `mail-bob`, with a new identifier; the old
one's appointment stays on `D`, still booked, under the old identifier, which is no User of the
calendar any more. An appointment holds only that identifier of its User, so the files of this
block have nothing to say about whose it is: its `E-mail`, `First name` and `Last name` are empty
([mail in the journeys](../concepts.md#mail-in-the-journeys)).

The block's own `beforeAll`:

1. Reads the settings (`GET /calendars/{calendarId}/mail/settings`) and keeps them as `found`, to write them back at the
   end.
2. Saves `{ dailyEnabled: true, dailyHour: 7 }` (`HOUR`).
3. Removes the daily marks of the eight dates before `D` (`removeMarks()`, straight in DynamoDB
   Local): the dates this block uses, one or two per test. The marks of the first calendar are
   the items of the partition `CAL#<the calendar's identifier>#DAILY` (`MARKS`), one per date.

Before each test the fake mail forgets the mails of `admin@example.com`.

Each run is given its "now" as `at(date, hour)`: that local date and whole hour in the calendar's
zone, as an instant. The test checks a file's rows by the date, start, `E-mail`, `First name` and status of the
rows marked `MARK` (`fileRows()`), never by a count of the file. What it expects
(`expectedRows()`): `alice@example.com` and `Alice` for alice's two; for the second appointment,
the address and first name of the accepted User who has the identifier it was booked under,
looked up in the Administrator's list of the calendar's Users,
`GET /calendars/{calendarId}/users` (`whoseSecond()`, which checks that answer is `200`), and two
empty cells when nobody has it, which is the case after the block before. So the block also
passes when it is run alone, with the first `mail-bob` still there.

## Test 1: the settings' routes

The test checks, in this order, that:

- `GET /calendars/{calendarId}/mail/settings` as the Administrator answers exactly `200 { dailyEnabled: true,
  dailyHour: 7 }`, the values the `beforeAll` saved;
- the super-user, who signs in here, is answered the same by `GET`, and by a `PUT` of those same
  values;
- `GET` and `PUT` as `alice@example.com` are `403`;
- `GET` as `dario@example.com`, who signs in here, is exactly `404 { error:
  "calendar_not_found", message: "No calendar with this identifier" }`, and so is their `PUT`
  with `dailyHour: 24`, a body that would be refused: the gate answers before the body is read;
- the Administrator's `PUT` with `dailyHour: 24` is exactly `400 { error: "invalid_request",
  message: "Invalid input: dailyHour" }`;
- a last `GET` still answers 7: no refused save changed anything.

Both routes check the gate first (no calendar for the caller is `404`, a User of it `403`), then
the stage, then the body.

## Test 2: at the chosen hour

The day is `D − 6`, so its next 7 days, `D − 6` to `D`, end on the journey's day.

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
  box rgb(250, 250, 247)
  participant T as the test
  participant L as local:lambda, the mailer
  participant M as DynamoDB Local
  participant C as cognito-local
  participant F as the fake mail
  end
  T->>L: 1 kind daily, now
  L->>M: 2 calendar, settings, mark
  L->>C: 3 the Administrator
  L->>M: 4 appointments and links
  L->>F: 5 SendEmail
  L->>M: 6 the mark sent
  L-->>T: 7 outcome sent
  T->>F: 8 the mails of admin
```

| Step | What happens |
|---|---|
| 1 | `runDaily(D − 6, 7)`: the event `{ kind: daily, now }`, `now` 07:00 of `D − 6` in the calendar's zone |
| 2 | the mailer reads the calendar, which names its Administrator by identifier, and the settings (on, 7: the hour), and takes the day's mark: no mark yet, so it writes one, `sending` |
| 3 | it reads the Administrator's link to the calendar, which is accepted, then their account in Cognito, for the address and the language: `admin@example.com` |
| 4 | one read of the appointments, every status, from the 1st of last month to a year ahead, and one of the calendar's Users with their e-mail addresses and names (`usersOfCalendar()`) |
| 5 | one mail to `admin@example.com` with the two files |
| 6 | the mark becomes `sent` |
| 7 | it answers `{ outcome: sent, date, hour, mailCount, … }` |
| 8 | the test reads the mails of `admin@example.com` |

The test checks:

- the result holds `outcome` `sent`, the `date` `D − 6`, the `hour` 7 and `mailCount` 1, and no
  field `skipped`;
- exactly one mail, to `['admin@example.com']`, its subject starting
  `Calendar: next 7 days and backup, `;
- its two files, in this order: `calendar-next-7-days-<D − 6>.xlsx` and a backup named
  `calendar-backup-from-<a 1st of a month>.xlsx`;
- the first file's rows marked `MARK` are alice's booked one, with `alice@example.com` and
  `Alice`, and the one the first mail-bob booked, with the two cells of the person empty, by
  start: not the cancelled one;
- the backup's rows marked `MARK` are all three, the cancelled one too, each with its person the
  same way.

In the table, the test checks that the mark of `D − 6` is `sent`, with `startedAt` the run's now.

## Test 3: a day whose next 7 days end before `D`

`runDaily(D − 7, 7)`. The test checks `outcome` `sent`; then that in the one mail the first file
has no row marked `MARK` (its days, `D − 7` to `D − 1`, do not reach `D`), and the backup has
all three, each with its person as in test 2.

## Test 4: the same hour twice

Two runs on `D − 5` at 7. The test checks the first is `sent` and the second exactly
`{ outcome: already_sent, date, hour }`: the mark of the day is `sent`, and the conditional write
that takes it fails. After a second's wait, the test checks the fake holds one mail.

## Test 5: no mail at the wrong moment

On `D − 4`, the test checks three runs, each answered exactly with its `date` and `hour`:

1. at 6, `not_the_hour`: an hour before the chosen one stops before the mark;
2. at 8, `not_the_hour`: a later hour may only retake a mark that is `failed` or `sending` too
   long, and there is none;
3. with the settings saved off (`dailyEnabled: false`), at 7, `switched_off`. A `finally` saves
   them on again, and the test checks that save answers `200`.

The test checks that no mail came. In the table, the test checks that `D − 4` has no mark: none of
the three wrote one.

## Test 6: a failed mark is taken again

The test writes, straight in DynamoDB Local, a mark `failed` on `D − 3` and on `D − 2`, as a run
that failed at 7 would leave it. It checks that a run on `D − 3` at 7 and a run on `D − 2` at 9
(`HOUR + 2`) are both `sent`, with their date and hour, and that two mails came. In the table, the
test checks that the mark of `D − 2` is `sent`, with `startedAt` the second run's now (09:00): the
run took it over.

## Test 7: a mark still sending

The test writes a mark `sending` on `D − 1` started at 06:55 (`at(D − 1, 7, −5)`), as a run under
way would leave it. A run at 7 is five minutes later: the test checks it is exactly
`{ outcome: in_progress, date, hour }`, and that no mail came. A run at 8 finds the mark 65
minutes old, a run cut off: the test checks it is `sent` at hour 8, and that one mail came.

## Test 8: the Administrator has not accepted

A calendar whose Administrator has not accepted their invitation yet gets no daily mail. No
route of this file can make that state, so the test writes it.

1. `putLink()` rewrites the Administrator's link to the first calendar, straight in the table,
   with the role `admin` and the state `pending`.
2. `runDaily(D − 8, 7)`. The test checks the result is exactly
   `{ outcome: no_recipient, date, hour: 7, mailCount: 0 }`. The mailer took the day's mark
   first, then read the link, found it not accepted, and finished the mark with no mail.
3. In a `finally`, `putLink()` writes the link again as the seed wrote it: `admin`, `accepted`.
4. A run on `D − 8` at 8, with the Administrator linked again: the test checks it is exactly
   `{ outcome: already_sent, date, hour: 8 }`. The day is done; its mail is not sent late.
5. After a second's wait, the test checks that `admin@example.com` holds no mail, and that
   `GET /calendars/{calendarId}/mail/settings` as the Administrator answers `200`: the link works again.

In the table, the test checks, after step 3, that the mark of `D − 8` is `sent`, with
`startedAt` the first run's now and an empty list of SES message ids (`sesMessageIds`).

While the link is `pending`, between steps 1 and 3, every route of the calendar would answer the
Administrator `404 calendar_not_found`; the test calls none then.

## What the block leaves

- **The table `mail`**: no daily mark on the eight dates before `D` (the `afterAll` removes
  them); the settings as the block found them (written back, `200` checked). A first run on a
  fresh stack found none saved and leaves them saved with the defaults' values.
- **The fake mail**: nothing for `admin@example.com` (the `afterAll` forgets it).
- **The calendar**: unchanged by this block; the Administrator's link is `accepted`, as the seed
  wrote it (test 8 rewrote it, with the seed's values). The file's `afterAll` then removes its
  type, window and appointments.

[The block after](mail-two-calendars.md) counts on the three appointments of `D` and reads the
mail settings this block wrote back.

## If the block fails halfway

A failed check skips the rest of its test; the next tests still run, each on dates of its own.
Test 5's `finally` switches the mail on again even when its check failed, and test 8's `finally`
writes the Administrator's link back even when its check failed. The `afterAll` runs
whatever happens: it removes the eight dates' marks, writes back the settings found and forgets
the mails; the next run's `beforeAll` removes the marks again first. A run killed between steps 1
and 3 of test 8 leaves the Administrator's link `pending`, and every later request of the
Administrator `404`: `npm run local:up -w backend` writes the seeded links again, and so does the
back end's calendar journeys' `resetCalendarTable()`.

## Where in the code

| What | Where |
|---|---|
| The settings' routes | `backend/src/handlers/getMailSettings.ts`, `backend/src/handlers/updateMailSettings.ts`; the gate `enterCalendar()` of `backend/src/lib/access.ts`; the body `MailSettingsBody` of `shared/src/mail/` |
| The daily run | `daily()` in `backend/src/handlers/mailer.ts`; its event `DailyEvent` in `backend/src/lib/mailerEvent.ts` |
| The settings and the mark | `getMailSettings()`, `putMailSettings()`, `takeDailyMark()`, `finishDailyMark()` in `backend/src/lib/mailDb.ts` |
| The recipient and the people of the files | `readCalendar()` and `readLink()` in `backend/src/lib/calendarDb.ts`, `getPerson()` in `backend/src/lib/cognito.ts`; `usersOfCalendar()` in `backend/src/lib/calendarPeople.ts` |
| The files and the text | `appointmentsFile()` in `backend/src/lib/excel.ts`; `dailyMailText()` of `shared/src/mail/texts.ts` |
| Test helpers | in the block: `at()`, `runDaily()`, `removeMarks()`, `putSettings()`, `fileRows()`, `expectedRows()`, `byStart()`; in the file: `journeyRows()`, `whoseSecond()`, `OF_ALICE`, `NOBODY`; in `backend/tests/integration/setup.ts`: `api()`, `signIn()`, `subOf()`, `putLink()`, `runMailer()`, `waitForMails()`, `forgetMailsTo()`, `putMailItem()`, `getMailItem()`, `deleteMailItem()` |
| Constants | `HOUR`, `MARKS`; the file's `DAYS_AHEAD`, `MARK`; `ADMIN`, `SUPERUSER`, `DARIO`, `FIRST_CALENDAR` of `backend/tests/integration/setup.ts` |
