# The "two calendars: a mail, the daily settings and the daily mail are each calendar's own" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/mail.test.ts` |
| `describe` | `two calendars: a mail, the daily settings and the daily mail are each calendar's own` |
| Tests | 1. "the second calendar's Administrator asks on its path: the file holds the second calendar's appointment with alice's name, and no word of the first calendar"<br>2. "the first calendar's Administrator asks on its path: the file holds the first calendar's three appointments, and no word of the second calendar"<br>3. "alice, a User of both, asks on each path: her appointments in that calendar, listed and in the file, and none of the other"<br>4. "the settings of the daily mail are each calendar's own: saved on one path, read unchanged on the other"<br>5. "the people of one calendar alone are 404 calendar_not_found on the other's mail routes: nothing is saved and no mail comes"<br>6. "the daily mail at two hours: at each calendar's hour one mail, to that calendar's Administrator, named after it and holding its appointments alone; between the two hours none"<br>7. "the daily mail in its Administrator's language: Italian for the second calendar, whose Administrator chose it, English for the first"<br>8. "a calendar whose Administrator has not accepted gets no daily mail, while the other calendars get theirs" |
| Runs against | the local stack: the API on port 3000 (`sam local start-api`), the functions' invoke on port 3001 (`npm run local:lambda`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake mail on port 8025 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[the calendar in the path](../concepts.md#the-calendar-in-the-path),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[mail in the journeys](../concepts.md#mail-in-the-journeys),
[the daily mail in the journeys](../concepts.md#the-daily-mail-in-the-journeys).

## What this block proves

- `POST /calendars/{calendarId}/mail` sends the appointments of the calendar its path names:
  the whole of that calendar to its Administrator, the person's own appointments in that
  calendar to a User, and nothing of another calendar
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 9.4 and 11.2).
- The subject of an Administrator's mail on demand names their calendar; a User's names none
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.2).
- `GET` and `PUT /calendars/{calendarId}/mail/settings` read and save the settings of the daily
  mail of that calendar alone (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.2).
- The daily mail is per calendar: one run goes over every calendar, and each gets its mail at
  the hour of its own settings, to its own Administrator, in that person's language, with the
  calendar's name in the subject and that calendar's appointments alone in the two files. A
  calendar whose Administrator has not accepted gets none, and the others still get theirs
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.2, `docs/EMAIL_ARCHITECTURE.md` section
  6.2, `docs/MULTILANGUAGE_ARCHITECTURE.md` section 8).
- A person with no accepted link to a calendar is `404 calendar_not_found` on its three mail
  routes (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 8.1).

## Who takes part

- **The Administrator of the first calendar** (the seeded `admin@example.com`, `ADMIN`) and
  **the Administrator of the second** (the seeded `bruno@example.com`, `BRUNO`).
- **`alice@example.com`** (seeded, `ALICE`): a User of both calendars, with appointments in both.
- **`dario@example.com`** (seeded, `DARIO`): a User of the second calendar only, in test 5.
- **`mail-eva`** (`EVA`): a throw-away person of test 8, invited as the Administrator of a third
  calendar, `Studio Terzo` (`THIRD`, the identifier `00000000000000000000000002`), which the test
  writes straight in the table; their link stays `pending`.
- **The routes**, the mailer they start through `npm run local:lambda`, the mailer's daily run,
  invoked by `runDaily()` in tests 6 to 8, and **the fake mail**.

What tells the two calendars apart in a mail:

| | The first calendar | The second calendar |
|---|---|---|
| Type | `mail journey` (`TYPE`) | `second calendar journey` (`SECOND_TYPE`) |
| Notes | `mail journey <a number>` (`MARK`) | `second calendar <a number>` (`SECOND_MARK`) |
| Appointments on `D` | the file's three: alice's booked one at 20:00, the first `mail-bob`'s at 21:00, alice's cancelled one at 22:00 | alice's booked one at 22:00 (`inSecond`) |
| The words looked for | `mail journey` (`OF_FIRST`) | `second calendar` (`OF_SECOND`) |

The words `OF_FIRST` and `OF_SECOND` start the type's name and every note of their calendar, of
this run and of any earlier one. A mail that holds one of them holds something of that calendar.

The daily mails are checked against a longer list of what one calendar alone has
(`holdsNone()`):

| List | What it holds |
|---|---|
| `ONLY_FIRST` | `mail journey`, the name `Studio Ada`, `admin@example.com`, `carla@example.com` (a User of the first calendar only), `mail-bob`'s address and last name |
| `ONLY_SECOND` | `second calendar`, the name `Studio Bruno`, `bruno@example.com`, `dario@example.com` (a User of the second calendar only) |

alice is in neither list: a User of both calendars, in the files of both.

## Before the block starts

The file's `beforeAll` made, in the first calendar, the journey's day `D` (45 days ahead), the
type, the window 20:00–23:00 and the three appointments
([the page of the first block](mail-mailer.md), "Before the block starts"). The blocks before
left them as they were; the daily block wrote the mail settings of both calendars back.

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
   five of the day would run out), and makes the fake mail forget the mails of the four people;
7. removes the third calendar, should an interrupted run have left it (`removeThird()`:
   `mail-eva` with their link, the calendar item, its name item and its daily settings), and
   the daily marks of the three calendars on `D`, `D + 1` and `D + 2` (`removeMarks()`), the
   dates of tests 6 to 8.

`everyWordOf()` gives everything a person reads in a mail as one text: the subject, the plain
text, the HTML, the name of each file and every cell of each file.

## Test 1: the second calendar's Administrator

`bruno@example.com` asks for `{ from: D, to: D }` on the second calendar's path. The test checks
the answer is exactly `202 { status: 'queued' }`, then that exactly one mail comes, to
`bruno@example.com` alone, with a subject starting `Calendar "Studio Bruno", `. In its file, the
test checks that:

- the rows with the note `SECOND_MARK` are exactly one: alice's appointment at 22:00, of the
  type `second calendar journey`, `booked`, with alice's address, first name and last name;
- no row has the note `MARK`;
- the whole mail (`everyWordOf()`) holds nowhere the words `mail journey`, nor
  `admin@example.com`, nor `mail-bob`'s address or last name.

## Test 2: the first calendar's Administrator

`admin@example.com` asks on the first calendar's path. The test checks `202 queued`, then
exactly one mail to `admin@example.com` alone, its subject starting `Calendar "Studio Ada", `;
in its file three rows with the note `MARK` and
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
3. The test checks that neither subject holds `Studio Ada` or `Studio Bruno`: a User's subject
   names no calendar.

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

## Tests 6 to 8: the daily mail of each calendar

The three tests run the mailer's daily run, which takes no calendar: each run goes over every
calendar of the table. Each test wraps its runs in `atTwoHours()`, which reads the daily settings
of both calendars as their Administrators (`200` checked), saves the first calendar's on at 6
(`FIRST_HOUR`) and the second's on at 9 (`SECOND_HOUR`), each save `200` checked, runs the test's
steps, and in a `finally` writes back what it read, `200` checked. What a run answers for one
calendar is read with `dailyOf()` and compared with `sentDaily()` or `passedOver()`
([the page of the daily mail](mail-daily.md), "Before the block starts"). Each test first makes
the fake mail forget the four people's mails.

## Test 6: two hours, two mails

The date is `D`, so the next 7 days of both mails begin with the appointments of `D`.

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
  box rgb(250, 250, 247)
  participant T as the test
  participant L as local:lambda, the mailer
  participant F as the fake mail
  end
  T->>L: 1 daily, D at 6
  L->>F: 2 a mail to admin
  L-->>T: 3 first sent
  T->>L: 4 daily, D at 8
  L-->>T: 5 nothing sent
  T->>L: 6 daily, D at 9
  L->>F: 7 a mail to bruno
  L-->>T: 8 second sent
```

| Step | What happens |
|---|---|
| 1 to 3 | at 6 the first calendar's hour has come and the second's has not: the mailer sends the first calendar's mail and passes the second over |
| 4, 5 | at 8 the first calendar's mark of `D` is `sent`, and 9 has not come: no mail |
| 6 to 8 | at 9 the first calendar is still done, and the second calendar gets its mail |

The run at 6. The test checks that:

- the run is `done` with the date `D`, the hour 6 and `sentCount` 1; the first calendar's result
  is `sent` with one mail, the second's exactly `{ calendarId, outcome: not_the_hour }`;
- exactly one mail came to `admin@example.com`, to that address alone, its subject starting
  `Calendar "Studio Ada": next 7 days and backup, `, with two files;
- the first file, the next 7 days, has two rows with the note `MARK` (the booked two) and the
  backup three; neither file has a row with the note `SECOND_MARK`;
- the whole mail (`everyWordOf()`, both files) holds none of `ONLY_SECOND`;
- `bruno@example.com` holds no mail.

The run at 8. The test checks it is `done` with `sentCount` 0, the first calendar's result
exactly `{ calendarId, outcome: already_sent }` and the second's `not_the_hour`. In the table,
the test checks here that the second calendar has no mark of `D`.

The run at 9. The test checks that:

- the run is `done` with the hour 9 and `sentCount` 1; the first calendar's result is
  `already_sent`, the second's `sent` with one mail;
- exactly one mail came to `bruno@example.com`, to that address alone, its subject starting
  `Calendar "Studio Bruno": next 7 days and backup, `, with two files;
- in each of the two files the rows with the note `SECOND_MARK` are exactly one, alice's
  appointment at 22:00 with alice's address, first name and last name; neither file has a row
  with the note `MARK`;
- the whole mail holds none of `ONLY_FIRST`;
- `admin@example.com` still holds exactly one mail.

In the table, after the settings are written back, the test checks that each calendar's mark of
`D` is `sent`, the first with `startedAt` 06:00 of `D` and the second with 09:00.

## Test 7: each mail in its Administrator's language

The date is `D + 1`. `setLanguageOf()` sets the language of `bruno@example.com` to Italian,
straight in cognito-local. Inside `atTwoHours()` the test runs at 6 and checks the first
calendar's result is `sent`, then at 9 and checks the second's is `sent`. A `finally` takes
bruno's language away again (`clearLanguageOf()`): the account is as the seed made it, with no
language of its own.

In the one mail of `bruno@example.com`, the test checks:

- a subject starting `Calendario «Studio Bruno»: prossimi 7 giorni e copia di sicurezza, `;
- in the plain text, `Nei prossimi 7 giorni` and the footer `Questa è un'e-mail automatica.`; in
  the HTML, the block marked `lang="it"`;
- the two files' names, `calendario-prossimi-7-giorni-<D + 1>.xlsx` and
  `calendario-copia-dal-<a 1st of a month>.xlsx`;
- the backup's headings in Italian (`Data`, `Inizio`, `Fine`, `Tipo`, `E-mail`, `Nome`,
  `Cognome`, `Stato`, `Motivo dell'annullamento`, `Nota`, `Prenotato il`), and its rows with the
  note `SECOND_MARK`: exactly one, on `D` at 22:00, of `alice@example.com`, `Alice`, with the
  status `prenotato`;
- none of `ONLY_FIRST` anywhere in the mail.

In the one mail of `admin@example.com`, whose account holds no language, the test checks the
English subject starting `Calendar "Studio Ada": next 7 days and backup, `, the first file's
name `calendar-next-7-days-<D + 1>.xlsx`, and none of `ONLY_SECOND` anywhere in the mail.

The next 7 days of `D + 1` do not hold `D`, so the first file of each mail has none of this run's
rows; the test looks at the backups.

## Test 8: a calendar whose Administrator has not accepted

The test writes a third calendar straight in the table, in the state a new calendar is in until
its Administrator accepts. The date is `D + 2`.

1. `removeThird()`, then `createPerson()` makes `mail-eva` with a link to the third calendar of
   the role `admin` and the state `pending`; the fake mail forgets their mails.
2. `putCalendarItem()` writes the calendar's name item and the calendar itself: `Studio Terzo`,
   `active`, `mail-eva` as its Administrator. `putMailItem()` writes its daily settings: on, at
   6, the first calendar's hour.
3. Inside `atTwoHours()`, a run at 6. The test checks it is `done` with `sentCount` 1; the first
   calendar's result `sent`, the second's `not_the_hour`, and the third's exactly
   `{ calendarId, outcome: no_recipient, mailCount: 0 }`; and that `admin@example.com` holds one
   mail. The mailer took the third calendar's mark, read its Administrator's link, found it not
   accepted, and finished the mark with no mail; the first calendar, gone through before it, had
   its mail all the same.
4. A run at 9. The test checks it is `done` with `sentCount` 1; the second calendar's result
   `sent`, the first's and the third's exactly `already_sent`; and that `bruno@example.com`
   holds one mail.
5. After a second's wait, the test checks that `mail-eva@example.com` holds no mail; that
   `admin@example.com` holds exactly one, whose subject holds `Studio Ada`, and
   `bruno@example.com` exactly one, whose subject holds `Studio Bruno`; and that neither mail
   holds `Studio Terzo` or `mail-eva@example.com` anywhere.
6. A `finally` removes the third calendar (`removeThird()`).

In the table, the test checks, before that removal, that the third calendar's mark of `D + 2` is
`sent`, with `startedAt` 06:00 of that date and an empty list of SES message ids.

## What the block leaves

- **The second calendar**: alice's appointment at 22:00 on `D`, cancelled by its Administrator,
  with its events; the type and the window deleted; the four values of the settings as found
  (the block's `afterAll`: `removeFromCalendar()`, then the settings written back).
- **The table `mail`**: the settings of both calendars as test 4 found them (a calendar with
  none saved before now has an item with the same values; tests 6 to 8 write back what they
  read); no daily mark of the three calendars on `D`, `D + 1` and `D + 2`, and no settings of
  the third (`removeMarks()` and `removeThird()` in the `afterAll`); no count of today for the
  two Administrators and alice (`forgetCounts()` in the `afterAll`).
- **The third calendar**: gone, with `mail-eva`'s account and link.
- **Cognito**: `bruno@example.com` with no language of their own, as seeded.
- **The fake mail**: nothing for the four people. `mail-eva@example.com` never got a mail.
- **The first calendar**: unchanged by this block; the file's `afterAll` then removes its type,
  window and appointments.

## If the block fails halfway

A failed check skips the rest of its test; the later tests still run, and none depends on
another's mails but test 3 on itself (its second mail is the second of alice's). Test 4's
`finally` writes both settings back even when a check failed, and so does `atTwoHours()` in
tests 6 to 8. Each of those three runs on a date of its own, so none meets another's marks. Test
7's `finally` takes bruno's language away even when a run failed; test 8's `finally` removes the
third calendar. The `afterAll` runs whatever happens, and removes the third calendar and the
marks again. A run killed inside test 7 leaves `bruno@example.com` Italian, which nothing puts
back but `npm run local:down -w backend` and `local:up`: the seed does not touch an account that
exists. A run killed inside test 8 leaves the third calendar, which every daily run then goes
through, until the next run's `beforeAll` removes it. A run killed before it leaves the second calendar's type, window and booked
appointment: the next run's `beforeAll` cancels and deletes them first, and the file `calendar.test.ts`
empties the whole table when it runs.

## Where in the code

| What | Where |
|---|---|
| The mail route | `POST /calendars/{calendarId}/mail`: `backend/src/handlers/sendCalendarMail.ts`; the calendar of the path, then the gate for it, and the mailer started with that `calendarId` in its event (`MailerEvent` in `backend/src/lib/mailerEvent.ts`) |
| The mailer | `backend/src/handlers/mailer.ts`: `listAppointments()` and `usersOfCalendar()` for the event's calendar; `daily()` and `dailyOfCalendar()` for the daily run, the calendars from `listCalendars()` in `backend/src/lib/calendarDb.ts` |
| The subjects and the languages | `dailyMailText()` and `calendarMailText()` of `shared/src/mail/texts.ts`, with `texts.en.ts` and `texts.it.ts` |
| The settings routes | `backend/src/handlers/getMailSettings.ts`, `backend/src/handlers/updateMailSettings.ts`; the item by `backend/src/lib/mailDb.ts` |
| Test helpers | in the block: `ask()`, `forgetCounts()`, `forgetMails()`, `everyWordOf()`, `holdsNone()`, `secondRows()`, `secondRow()`, `dailySettings()`, `saveDaily()`, `atTwoHours()`, `firstRowsOf()`, `secondRowsOf()`, `removeMarks()`, `removeThird()`; in the file: `removeFromCalendar()`, `rowsOf()`, `sheetOf()`, `journeyRows()`, `rowOf()`, `at()`, `runDaily()`, `dailyOf()`, `sentDaily()`, `passedOver()`, `marksOf()`, `settingsOf()`; in `backend/tests/integration/setup.ts`: `calendarPath()`, `api()`, `signIn()`, `subOf()`, `waitForMails()`, `forgetMailsTo()`, `deleteMailItem()`, `getMailItem()`, `putMailItem()`, `putCalendarItem()`, `deleteCalendarItem()`, `createPerson()`, `removePersonIfPresent()`, `setLanguageOf()`, `clearLanguageOf()`, `runMailer()` |
| Constants | `SECOND_TYPE`, `SECOND_MARK`, `OF_FIRST`, `OF_SECOND`, `ONLY_FIRST`, `ONLY_SECOND`, `FIRST_HOUR`, `BETWEEN`, `SECOND_HOUR`, `THIRD`, `EVA` of the block; `TYPE`, `MARK`, `SETTINGS`, `OF_ALICE`, `BOB_ADDRESS`, `BOB_DETAILS` of the file; `FIRST_CALENDAR`, `SECOND_CALENDAR`, `ADMIN`, `BRUNO`, `ALICE`, `CARLA`, `DARIO` of `backend/tests/integration/setup.ts` |
