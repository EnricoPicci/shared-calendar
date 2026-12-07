# The "the life of a calendar" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/calendar-life.test.ts` |
| `describe` | `the life of a calendar: created, renamed, deleted, and nothing of it left` |
| Tests | 1. "1. the super-user lists the calendars: the two seeded, each with its Administrator’s address, the state of that invitation and its count of Users; an Administrator and a User get 403"<br>2. "2. a calendar created for an address that has no account: 201 with the calendar, an account, a pending link of the role admin; a name already taken, typed in another case, is 409 calendar_name_taken and makes no account"<br>3. "3. the Administrator’s invitation sent again, then answered: locally 500 for an account that never signed in, 202 and the mailer’s mail once it has, the person accepts and the calendar’s settings answer them, then 409 not_pending"<br>4. "4. a calendar created for an address that has an account, a User of a seeded calendar: the same 201 with the same fields, the mailer’s invitation, and the invitation sent again is a second mail"<br>5. "5. the first calendar is filled a little: a type, a window, a pattern, its settings, a key of its own for the assistant, two Users invited who accept, two appointments booked and one cancelled"<br>6. "6. renamed by its Administrator and by the super-user; a User is 403, the Administrator of another calendar 404, a name another calendar holds 409 calendar_name_taken"<br>7. "7. deleted: the Administrator and a User are 403, a stranger 404, a wrong name 409 name_mismatch, then 202 deleting; from then on every route of the calendar answers 404 to its Administrator, to its User and to the super-user"<br>8. "8. the closing mail: one to the Administrator and one to the super-user, the subject with the calendar’s name, one Excel file with the three appointments, booked and cancelled, and the names; nothing of another calendar in it"<br>9. "9. the eraser is done: GET /calendars no longer lists the calendar, neither table holds an item of it, its key is gone, and its name is free"<br>10. "10. the people: the Administrator and the User who had no other calendar have no account; alice keeps hers and her two seeded links; the super-user’s account stands; the seeded calendars hold what they held"<br>11. "11. alice is no longer busy at the hour of her appointment in the deleted calendar: her view of the first seeded calendar holds no such time, and that calendar books her there"<br>12. "12. a calendar whose Administrator never answered is deleted: the closing mail goes to the super-user alone, nothing of the calendar is left, and the invited person keeps the account and the calendar they had"<br>13. "13. a calendar written by hand as deleting, its closing mail marked as sent: every route of it answers 404 to the super-user and to its Administrator, and a second DELETE sends no second mail and starts the eraser, which erases it"<br>14. "14. a calendar asked for with the super-user’s own address as its Administrator: 409 administrator_not_allowed, and no calendar, no name, no link, no invitation counted and no mail"<br>15. "15. a calendar written by hand as deleting, its closing mail marked as sent to the super-user alone: a DELETE sends the closing mail to its Administrator, no second one to the super-user, and the calendar is erased" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake mail on port 8025, the fake Parameter Store on port 9231, the fake Claude on port 9230 and the functions' invoke on port 3001 (`RUN_INTEGRATION=1`) |

The number at the start of a test's name is its place in the block: "test N" on this page is
the N-th test of the table.

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[the calendar in the path](../concepts.md#the-calendar-in-the-path),
[the life of a calendar](../concepts.md#the-life-of-a-calendar),
[a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier),
[the details of a person](../concepts.md#the-details-of-a-person),
[invitations in the journeys](../concepts.md#invitations-in-the-journeys),
[an account with no link](../concepts.md#an-account-with-no-link),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[the `calendar` table and its items](../concepts.md#the-calendar-table-and-its-items),
[a person's booked times](../concepts.md#a-persons-booked-times),
[busy in another calendar](../concepts.md#busy-in-another-calendar),
[mail in the journeys](../concepts.md#mail-in-the-journeys).

## What this block proves

- The five routes of the calendars (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.1): a
  super-user lists every calendar, creates one for an address with or without an account, and
  sends its Administrator's invitation again; the Administrator or a super-user renames it; a
  super-user deletes it, with its name typed as a confirmation. A super-user cannot be made a
  calendar's Administrator: `409 administrator_not_allowed`, and nothing is written, counted or
  mailed (`docs/ARCHITECTURE.md` section 4, "A calendar's life").
- The deletion (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7.2, decision K10): the calendar
  is marked `deleting` and closes to everybody; the closing mail carries every appointment to
  the Administrator and to the super-user; the eraser then deletes everything the calendar
  holds, in both tables, and nothing of any other calendar. A closing mail started again writes
  only to the people it has not written to yet (`docs/EMAIL_ARCHITECTURE.md` section 6.1).
- The accounts (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 4.4): a person whose last link
  went with the calendar loses their account; a person with another calendar keeps theirs, and
  is no longer busy at the hours they had in the deleted one; a super-user's account is never
  ended.

## Who takes part

- **The super-user**, `superuser@example.com`: lists, creates, renames, deletes.
- **`life-admin@example.com`**: an address with no account, invited as the Administrator of the
  first calendar the block makes ("calendar One").
- **`carla@example.com`**: a seeded User of the first seeded calendar, invited as the
  Administrator of the second calendar the block makes ("calendar Two"). carla never answers.
- **`life-only@example.com`**: an address with no account, invited as a User of calendar One.
  It is their only calendar.
- **`alice@example.com`**: a seeded User of both seeded calendars, invited as a User of
  calendar One too.
- **`life-ghost`**: a throw-away person made in test 13 as the Administrator of a third
  calendar, which the test writes by hand ("calendar Three"), and made again in test 15 as the
  Administrator of another written by hand ("calendar Five", `Life journey Cinque`). The eraser
  ends the account each time.
- **`admin@example.com` and `bruno@example.com`**, the seeded Administrators: strangers to the
  block's calendars. The first also opens one hour in their own calendar in test 11.
- **`life-nobody@example.com`**: an address named only in refused requests. It never gets an
  account.

The three calendars are named `Life journey Uno` (renamed twice, at the end `Life journey Uno
ter`), `Life journey Due` and `Life journey Tre`.

## Before the block starts

The file empties no table ([one local calendar, shared](../concepts.md#one-local-calendar-shared)).
Its `beforeAll`, which is the file's:

1. signs in the super-user, the two seeded Administrators, alice and carla;
2. runs `cleanUp()`: every calendar whose name starts with `Life journey` is taken out of both
   tables item by item, straight in DynamoDB Local (`wipe()`, which deletes what
   `itemsNaming()` finds for the calendar's identifier), and so is any item of such a name;
   the type `Life journey check` of the first seeded calendar is removed through the API
   (`removeTypesAndTheirs()`); the four throw-away people are removed with their mails; the
   fake mail forgets the mails of the super-user, carla and alice;
3. reads everything the two tables hold of each seeded calendar (`itemsNaming()`), for test 10.

`itemsNaming(text)` is one whole scan of the table `calendar` and one of the table `mail`. It
keeps each item whose partition key or sort key holds the text, or whose attribute `calendarId`
is the text. Given a calendar's identifier, that is the calendar's own partitions, its item in
the list of the calendars, the item of its name, each link's second item under its person and
each [booked time](../concepts.md#a-persons-booked-times) a person has in it.

The tests share state and run in order: each needs what the ones before it made.

## Test 1: the super-user lists the calendars

The super-user calls `GET /calendars`. The test checks:

- `200`, a body with the one field `calendars`, sorted by name without case;
- the two seeded calendars, each exactly `{ calendarId, name, state: 'active', createdAt,
  administrator: { email, status: 'accepted' }, userCount, assistant }`, with the address of its
  Administrator (`admin@example.com`, `bruno@example.com`). `userCount` is compared with the
  number of links of the role `user` the test reads in the calendar's `LINK` partition, at
  least two. `assistant` is `{ ownKey: false, globalKeyAllowed: true }`: a seeded calendar has
  no Anthropic key of its own and may use the platform's;
- no calendar whose name starts with `Life journey`.

Then `admin@example.com`, `bruno@example.com` and alice each call `GET /calendars` and
`POST /calendars`: the test checks `403 { error: 'forbidden', message: 'Not allowed for this
account' }` every time, and that no account was made for `life-admin@example.com`.

Neither route names a calendar, so neither asks the gate: the handler looks for the group
`superuser` in the token (`isSuperuser()`), before anything is read.

## Test 2: a calendar for an address that has no account

1. The super-user calls `POST /calendars` with the name `  Life journey Uno ` (spaces around
   it) and the address of `life-admin` in upper case with a space before it. The test checks
   `201` and exactly `{ calendarId, name: 'Life journey Uno', state: 'active', createdAt,
   administrator: { email: 'life-admin@example.com', status: 'pending' }, userCount: 0,
   assistant: { ownKey: false, globalKeyAllowed: false } }`: the
   name trimmed, the address trimmed and in lower case, the identifier a ULID the server made. A
   new calendar has no key and may not use the platform's: it has no assistant yet.
   `GET /calendars` then lists the calendar with the same object.
2. The test checks that the address has an account from this moment, and that the fake mail
   holds no mail for it: the invitation of a new account is Cognito's own, which the local
   stack mails nowhere ([invitations in the journeys](../concepts.md#invitations-in-the-journeys)).

In the table, the test checks that:

- the table `calendar` holds exactly four items of the calendar: its item in the list
  (`CALENDARS`), the item of its name (`CALNAME#life journey uno`), and the Administrator's
  link twice, under the calendar and under the person;
- the calendar's item has the name, the name's key in lower case, `state: 'active'`, the
  Administrator's identifier and `createdBy` the super-user;
- the link has the role `admin`, the state `pending`, `invitedBy` the super-user;
- the table `mail` holds one item of it: today's count of invitations (`INVITES#<calendarId>`),
  at 1. The creation counts as the first of the calendar's 20 invitations of the day.

3. The super-user switches the calendar's daily mail off (`PUT …/mail/settings`, `200`): a
   super-user is let into every calendar as its Administrator. A new calendar has the daily mail
   on, and the block wants none of its calendars in another file's daily run.
4. Four refused creations, all for `life-nobody@example.com` or a bad address. The test checks
   `409 { error: 'calendar_name_taken', message: 'Another calendar has this name' }` for
   `LIFE JOURNEY UNO` and for `studio ada`, the first seeded calendar's name in lower case;
   `400 invalid_request` for an empty name and for an address that is not one. It then checks
   that `life-nobody` has no account and that one calendar of the block exists.

The handler looks the name up before it asks Cognito for an account, so a name that is taken
makes no account (`createCalendar.ts`).

## Test 3: the Administrator's invitation, sent again and answered

1. `admin@example.com` asks to send the invitation of calendar One again
   (`POST /calendars/{calendarId}/administrator/invitation`): the test checks
   `404 calendar_not_found`, since they are nothing on that calendar.
2. The super-user asks. The account has never signed in, so the route asks Cognito to send its
   invitation again, which cognito-local cannot do: the test checks `500 { error:
   'internal_error', message: 'Could not send the invitation again' }`, a limit of the local
   stack, and in the table `mail` the count at 2: an invitation is counted before its mail.
3. The test gives the account a permanent password straight in cognito-local
   (`setPasswordOf()`), as the first sign-in would end, and signs the person in. The super-user
   asks again: the test checks `202 { userId, email, status: 'pending' }`, one mail to the
   address in the fake mail with the subject `An invitation is waiting for you`, and the count
   at 3. A person who has signed in is written to by the mailer.
4. The invited person reads `GET /me`: the test checks no calendar and one invitation, to
   calendar One with the role `admin`. The calendar's settings answer them `404
   calendar_not_found`, and so does the route of step 1: a pending link opens nothing.
5. They type their three details (`PUT /me`, `200`) and accept
   (`POST /me/invitations/{calendarId}/accept`): the test checks `200` with calendar One among
   `calendars`, role `admin`, and no invitation left.
6. The calendar now answers its Administrator: the test checks `200` for the settings, `200 {
   users: [] }` for the list of Users, and in `GET /calendars` the Administrator's status
   `accepted`.
7. The super-user asks to send the invitation again: the test checks `409 { error:
   'not_pending', message: 'The invitation is not pending' }`. The Administrator asks: `403
   forbidden`, the route is a super-user's. The test checks still one mail to the address, and
   the count still at 3.

## Test 4: a calendar for an address that has an account

1. The super-user creates `Life journey Due` for `carla@example.com`. The test checks `201`
   with the same object as in test 2 (the address carla's, `pending`), and that its fields, and
   those of `administrator`, are the fields of calendar One's row in the same order: the answer
   does not say whether the address had an account
   (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.4). The daily mail is switched off as before.
2. The test checks that carla's account is the one carla had, that the link (role `admin`,
   state `pending`) names it, and that the fake mail holds one mail to carla, `An invitation is
   waiting for you`, whose text does not name the calendar. carla's `GET /me` shows the first
   seeded calendar as a User and the invitation to calendar Two as `admin`.
3. The super-user sends the invitation again: the test checks `202 { userId, email, status:
   'pending' }`, a second mail to carla, and the count of the calendar's invitations at 2.
4. carla asks the settings of calendar Two: `404 calendar_not_found`.

## Test 5: calendar One is filled a little

Everything here must succeed (the helper `call()` checks each status). As the Administrator of
calendar One:

1. a type `Life journey visit`; a one-off window 04:00–07:00 on `DAY`, 50 days after today; a
   weekly pattern 09:00–10:00 valid on one date, `PATTERN_DAY`, the day after; the calendar's
   settings; the mail settings again, the daily mail still off; a key of the calendar's own for
   the assistant (`PUT …/assistant/key`), a made-up one that the fake Claude accepts. The test
   checks the fake Parameter Store holds a key under the calendar's identifier;
2. two invitations (`POST …/users`): `life-only@example.com`, which has no account (the test
   checks that first), and alice. The test checks each `202 { userId, email, status: 'pending'
   }` and one mail to alice. `life-only` gets a password as in test 3 and types their details;
   both accept. The test checks `userCount: 2` in `GET /calendars`;
3. three appointments on `DAY`, each booked by the Administrator with the note `life journey:
   typed in the calendar`: alice at 04:00, `life-only` at 05:00, `life-only` at 06:00. The last
   is then cancelled.

In the table, the test checks what the two tables hold of the calendar, so that "nothing left"
later means something:

| Where | Items |
|---|---|
| `CAL#<id>#APPT` and the pointers `CAL#<id>#APPTID#…` | 3 and 3 |
| `CAL#<id>#EVENT` | 4: three bookings and one cancellation |
| `CAL#<id>#TYPE`, `WINDOW`, `PATTERN`, `SETTINGS`, `LOCK` | 1 each |
| `CAL#<id>#LINK` | 3: the Administrator and the two Users |
| under the persons, `PERSON#…#LINK` | 3, one per link |
| under the persons, `PERSON#…#BUSY` | 2: alice's and `life-only`'s booked appointments; the cancelled one has none |
| the table `mail` | the calendar's mail settings and its count of invitations |

It also checks that alice has one booked time in calendar One, and that alice's view of the
first seeded calendar on `DAY` holds 04:00–05:00 in `busyElsewhere`
([busy in another calendar](../concepts.md#busy-in-another-calendar)).

## Test 6: renamed

`PUT /calendars/{calendarId}` with `{ name }`, on calendar One. The test checks:

| Who | Name sent | Answer |
|---|---|---|
| its Administrator | `Life journey Uno bis` | `200 { calendarId, name }` |
| the super-user | `Life journey Uno ter` | `200 { calendarId, name }` |
| alice, a User of it | any | `403 forbidden` |
| `admin@example.com`, and carla | any | `404 calendar_not_found` |
| its Administrator | `STUDIO ADA` | `409 calendar_name_taken` |
| the super-user | `life journey due` | `409 calendar_name_taken` |
| its Administrator | three spaces | `400 invalid_request` |
| its Administrator | `LIFE JOURNEY UNO`, the name it left | `200` |
| its Administrator | `Life journey Uno ter` | `200` |

After the first rename `GET /calendars` shows the new name; after the second, alice's `GET /me`
does.

In the table, the test checks that after the first rename the item of the old name is gone and
the item of the new name points at the calendar; at the end, that the calendar's item has the
last name, its key in lower case and `state: 'active'`, that the only two name items of the
block are calendar Two's and `life journey uno ter`, and that the second seeded calendar still
has its name.

A name is compared without case (`calendarNameKey()` in `shared/src/calendar/calendars.ts`).
The refusal tells an Administrator that some calendar has the name and nothing else of it,
which the design accepts (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.1).

## Test 7: deleted

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
    participant SU as super-user
    participant API as API
    participant T as tables
    participant M as mailer
    participant F as fake mail
    participant E as eraser
    end
    SU->>API: DELETE calendar One, its name
    API->>T: state becomes deleting
    API->>M: start, kind closing
    API-->>SU: 202 deleting
    M->>T: every appointment, the names
    M->>F: one mail each, with the file
    M->>T: closing mail marked as sent
    M->>E: start
    E->>T: delete every item, page by page
    E->>T: last, the calendar and its name
    SU->>API: GET /calendars, every second
    API-->>SU: 200, at last without calendar One
```

1. The fake mail forgets the mails of the super-user and of `life-admin`.
2. **Who may not, and what is refused.** `DELETE /calendars/{calendarId}` with `{ name }`. The
   test checks:

   | Who | Name sent | Answer |
   |---|---|---|
   | its Administrator | the right one | `403 forbidden` |
   | alice, a User of it | the right one | `403 forbidden` |
   | `admin@example.com` | the right one | `404 calendar_not_found` |
   | the super-user | `Life journey Uno`, a name it had | `409 { error: 'name_mismatch', message: 'The name is not the name of this calendar' }` |
   | the super-user | `Life journey Due`, another calendar's | `409 name_mismatch` |
   | the super-user | no name | `400 invalid_request` |

   The calendar is still `active` with two Users in `GET /calendars`, and no mail went to the
   super-user.
3. **The deletion.** The super-user sends the name in upper case, `LIFE JOURNEY UNO TER`: the
   test checks `202 { state: 'deleting' }`. The typed name is compared without case, as two
   calendars' names are.
4. From here the test asks `GET /calendars` every second, in the background
   (`waitUntilErased()`), until the calendar is no longer listed, three minutes at most.
5. `GET /calendars` once, at once: when the calendar is still listed, the test checks its state
   is `deleting`.
6. **Every route of the calendar** (`everyRouteAnswersNotFound()`): each route of
   `backend/template.yaml` under `/calendars/{calendarId}` but the deletion itself, at least 29
   of them, is sent to calendar One by the super-user, by its Administrator and by alice, with
   the calendar's true identifiers in the path (its type, window, pattern, an appointment,
   alice as the User) and an empty body where the method has one. The test checks every answer
   is exactly `404 calendar_not_found`.
7. The Administrator sends the deletion again, and alice tries to leave the calendar
   (`DELETE /me/calendars/{calendarId}`): `404 calendar_not_found` both.
8. The test waits for the background check of step 4, and prints how long the erasing took.

**What the timing lets this test show.** On the local stack the eraser was done about two
seconds after the `202`, so most answers of step 6 are those of a calendar that is already
gone, not of one being deleted. The answer is the same in both states, which is what the test
asserts. The rule itself, "a calendar being deleted answers `404` on every route, to a
super-user too", is checked on a calendar that stays `deleting` in test 13.

## Test 8: the closing mail

The eraser is started by the mailer after the mails, so once the calendar is gone no mail can
follow. The test checks that:

- the fake mail holds exactly one mail to the super-user and one to `life-admin@example.com`;
- none to `life-only`, and alice and carla have only their invitations (one and two): the Users
  are not told;
- each of the two mails is addressed to its one recipient, has the subject `Calendar "Life
  journey Uno ter": deleted, last backup`, a text that holds `its 3 appointments, booked and
  cancelled`, and one file, `calendar-last-backup-<today>.xlsx`;
- the file has three rows, in this order:

  | Date | Start | End | Type | E-mail | First name | Last name | Status | Cancelled because | Note |
  |---|---|---|---|---|---|---|---|---|---|
  | `DAY` | 04:00 | 05:00 | Life journey visit | alice@example.com | Alice | Liddell | booked | | the note |
  | `DAY` | 05:00 | 06:00 | Life journey visit | life-only@example.com | Olmo | Solo | booked | | the note |
  | `DAY` | 06:00 | 07:00 | Life journey visit | life-only@example.com | Olmo | Solo | cancelled | cancelled | the note |

- the subject, the text, the HTML and every cell hold none of: the names of the two seeded
  calendars, `Life journey Due`, the addresses of `admin`, `bruno`, `carla` and `dario`, and
  the last names Lovelace, Munari, Fracci.

Both recipients have no language of their own, so both mails are in the installation's
language, English, and the file is built once.

## Test 9: nothing of the calendar is left

The test checks `GET /calendars` does not list calendar One. In the table, the test checks that:

- `itemsNaming()` for the calendar's identifier finds nothing in the table `calendar` and
  nothing in the table `mail`;
- each of its partitions is empty when queried by name: `APPT`, `EVENT`, `TYPE`, `PATTERN`,
  `OVERRIDE`, `WINDOW`, `SETTINGS`, `LINK`, `LOCK`, and the three pointers `APPTID#…`;
- its item in `CALENDARS` is gone, and the only name item of the block is calendar Two's: the
  name is free;
- the fake Parameter Store holds no key under the calendar's identifier: the key went with
  the calendar;
- under `life-admin`, `life-only` and alice there is no link to it and no booked time in it.

Then the settings of calendar One, asked by the super-user, and one more deletion: `404
calendar_not_found` both. A calendar that is gone is a calendar that does not exist.

## Test 10: the people, and the other calendars

The test checks that:

- `life-admin@example.com` and `life-only@example.com` have no account, cannot sign in, and
  have no link of any kind: the calendar was their only one
  ([an account with no link](../concepts.md#an-account-with-no-link));
- alice has the account alice had, exactly two links, to the two seeded calendars, `user` and
  `accepted`, and a `GET /me` with those two calendars and no invitation;
- the super-user has their account and signs in: `GET /me` answers `superuser: true`;
- everything the two tables hold of each seeded calendar (`itemsNaming()`) equals what the
  `beforeAll` read. Nothing in the tests before this one writes in a seeded calendar.

## Test 11: alice is free again at that hour

alice's view of the first seeded calendar on `DAY` no longer holds 04:00–05:00 in
`busyElsewhere`. Then `admin@example.com` creates a type `Life journey check`, opens 04:00–05:00
on `DAY` under it and books alice at 04:00: the test checks `201` each. A booked time left
behind by the eraser would have answered `409 user_busy`.

In the table, the test checks that alice's one booked time starting then is the first seeded
calendar's. The appointment is then cancelled (`200`) and the type and window removed
(`removeTypesAndTheirs()`).

## Test 12: a calendar whose Administrator never answered

Calendar Two holds only carla's pending link, its mail settings and its count of invitations
(the test checks the two items of the table `mail` first).

1. carla sends the deletion: `404 calendar_not_found`. The super-user sends it: `202 { state:
   'deleting' }`. The test waits until the calendar is no longer listed.
2. The test checks one mail to the super-user, `Calendar "Life journey Due": deleted, last
   backup`, whose file has no row, and no mail to carla: the closing mail goes to an
   Administrator only if they accepted.

In the table, the test checks that `itemsNaming()` finds nothing of the calendar in either
table and that no name item of the block is left. carla keeps the account carla had, with one
link, to the first seeded calendar; carla's `GET /me` shows that calendar and no invitation;
`GET /calendars` lists no calendar of the block.

## Test 13: a second `DELETE`, on a calendar that stays `deleting`

A deletion whose eraser stopped half way leaves a calendar `deleting` with its closing mail
already sent. No route leaves it there for long enough to look at, so the test writes one:

1. `createPerson()` makes `life-ghost` with an accepted link, role `admin`, to a new
   identifier. `putCalendarItem()` writes the name item of `Life journey Tre`, the calendar's
   item with `state: 'deleting'` and `closingMailAt` (the mark of a closing mail that went),
   and one type.
2. `GET /calendars` lists it: the test checks its name, `state: 'deleting'`, and the
   Administrator's address with `accepted`.
3. **The rule of a calendar being deleted.** Every route of the calendar but the deletion is
   sent by the super-user and by `life-ghost`, its Administrator: the test checks `404
   calendar_not_found` every time (`everyRouteAnswersNotFound()`). `life-ghost` sends the
   deletion, and tries to leave: `404` both. In the table, the test checks that everything of
   the calendar is as it was before these requests.
4. The super-user sends the deletion with a wrong name, `409 name_mismatch`, then with the
   right one: `202 { state: 'deleting' }`. The deletion's own route is the one route that lets
   a super-user into a calendar being deleted.
5. The test waits until the calendar is no longer listed.

In the table, the test checks that nothing of the calendar is left in either table and that its
name item is gone. It checks that `life-ghost` has no account, and that the fake mail holds no
mail to the super-user and none to `life-ghost`: the mailer found the mark, sent nothing and
started the eraser.

## Test 14: the super-user as an Administrator

A calendar's Administrator is invited and must accept; a super-user cannot accept an
invitation, so a calendar made for a super-user's address would wait for its Administrator for
ever. The route refuses it.

The fake mail forgets the super-user's mails, and the test keeps every count of invitations the
table `mail` holds (`itemsNaming('INVITES#')`) and the super-user's links, none. Then the
super-user sends `POST /calendars` with the name `Life journey Quattro` and
`administratorEmail` the super-user's own address, and again with that address in capitals with
spaces around it. The test checks both answers are exactly `409 { error:
"administrator_not_allowed", message: "A super-user cannot be the Administrator of a calendar" }`.

The route looks the address up in Cognito and asks whether that account is in the group
`superuser` (`isSuperuserAccount()`), before it counts the invitation, makes an account or
writes anything. The test checks that:

- `GET /calendars` lists no calendar of the block;
- the super-user's account has the identifier it had, and `GET /me` answers it as a super-user
  with no invitation;
- after three seconds, the fake mail holds no mail to the super-user: the mailer was not
  started.

In the table, the test checks that no calendar has the name, that the name's item does not
exist, that the super-user has the links they had, and that the counts of invitations are
exactly what they were: none was added, none grew.

## Test 15: a closing mail that stopped half way

The closing mail goes to several people, one after the other. When it fails after the first,
the calendar stays `deleting`, with the identifiers of those already written to in
`closingMailedTo` on its item and no `closingMailAt`
([the life of a calendar](../concepts.md#the-life-of-a-calendar)). A journey cannot make a mail
fail, so the test writes that state:

1. `removePersonIfPresent()`, then `createPerson()` makes `life-ghost` again, with an accepted
   link, role `admin`, to a new identifier; the fake mail forgets the mails of the super-user
   and of `life-ghost`.
2. `putCalendarItem()` writes the name item of `Life journey Cinque` and the calendar's item:
   `state: 'deleting'`, `closingMailedTo` a set holding the super-user's identifier, and no
   `closingMailAt`.
3. `GET /calendars` lists it: the test checks its name, `state: 'deleting'`, and the
   Administrator's address with `accepted`.
4. The super-user sends the deletion with its name. The test checks `202 { state: 'deleting' }`,
   then waits until the calendar is no longer listed.

The mailer finds two recipients, the Administrator and the super-user, leaves out the one
`closingMailedTo` names, and writes to the other. The test checks that:

- `life-ghost` holds exactly one mail, to that address alone, with the subject
  `Calendar "Life journey Cinque": deleted, last backup` and a file with no row;
- the fake mail holds no mail to the super-user: the mail they had, in the story the test
  wrote, is not sent a second time;
- `life-ghost` has no account any more, and `GET /calendars` lists no calendar of the block.

In the table, the test checks that nothing of the calendar is left in either table and that its
name item is gone.

## What the block leaves

No calendar of the block, no item of one in either table, no throw-away person.

| What | Where |
|---|---|
| alice's appointment of test 11, `cancelled` by its Administrator, with its two events | the first seeded calendar, on `DAY` at 04:00 |
| carla's and alice's links | as seeded |

The file's `afterAll` runs `cleanUp()` again, so the fake mail holds none of the block's mails
either: those of the super-user, carla, alice and the throw-away addresses are forgotten.

## If the block fails halfway

- **The tests depend on each other.** A failure in tests 2 to 5 leaves the later ones without
  what they need, and they fail too. Test 12 needs only calendar Two; tests 13 and 15 need
  nothing; test 14 needs only that no calendar of the block is left, which a failure of test
  12, 13 or of the deletion in test 7 breaks.
- **The `afterAll` cleans whatever is left**, and so does the next run's `beforeAll`: a
  calendar of the block that is still there, `active` or `deleting`, is taken out of both
  tables straight in DynamoDB Local, with the links and booked times it left under alice and
  carla. The throw-away accounts are deleted straight in cognito-local.
- **A run that is killed** leaves the block's calendars in place until the next run of this
  file. Until then `GET /calendars` lists them, alice is busy on `DAY` at 04:00, and carla has
  an invitation waiting. Their daily mail is off, so the starter of the daily mail counts
  them and starts the mailer for those that are `active`, and each such run answers
  `switched_off`. Calendars Three and Five, written by hand with no settings and `deleting`, are
  not started.
- **A failure after the `202`** can meet an eraser still at work: `wipe()` deletes what it
  finds at that moment. An item the eraser's last pass writes after it is not expected, since
  the eraser only deletes.

## Where in the code

| What | Where |
|---|---|
| The five routes | `backend/src/handlers/listCalendars.ts`, `createCalendar.ts`, `renameCalendar.ts`, `deleteCalendar.ts`, `inviteAdministrator.ts` |
| The gate, and its rule for a calendar being deleted | `resolveAccess()` and `enterCalendar()` in `backend/src/lib/access.ts`; `deleteCalendar.ts` alone passes `{ deleting: true }` |
| The calendar written, renamed, marked | `createCalendar()`, `renameCalendar()`, `markCalendarDeleting()`, `markClosingMailRecipient()`, `markClosingMailSent()` in `backend/src/lib/calendarDb.ts` |
| A super-user's address refused | `isSuperuserAccount()` in `backend/src/lib/cognito.ts`, asked by `backend/src/handlers/createCalendar.ts`; the code `administrator_not_allowed` in `shared/src/api.ts` |
| The closing mail | `closing()` in `backend/src/handlers/mailer.ts`; `listSuperusers()` in `backend/src/lib/cognito.ts`; the texts `closing` and `files.closing` in `shared/src/mail/texts.en.ts` |
| The eraser | `backend/src/handlers/eraser.ts`; `eraseCalendarPage()`, `eraseLinkUnderPerson()`, `eraseLink()`, `eraseCalendarItself()` in `backend/src/lib/calendarDb.ts`; `eraseCalendarMailPage()` in `backend/src/lib/mailDb.ts`; `endAccountIfUnlinked()` in `backend/src/lib/accountEnd.ts` |
| The two starts | `startMailer()` and `startEraser()` in `backend/src/lib/lambdaInvoke.ts` |
| Leaving a calendar being deleted | `backend/src/handlers/leaveCalendar.ts` |
| Test helpers | in the file: `calendars()`, `listed()`, `invitationPath()`, `deletion()`, `linksOf()`, `busyOf()`, `busyElsewhere()`, `waitUntilErased()`, `wipe()`, `cleanUp()`, `rowsOf()`, `routesOfCalendar()`, `everyRouteAnswersNotFound()`; in `backend/tests/integration/setup.ts`: `itemsNaming()`, `api()`, `signIn()`, `subOf()`, `idOf()`, `calendarPath()`, `createPerson()`, `removePersonIfPresent()`, `setPasswordOf()`, `putCalendarItem()`, `getCalendarItem()`, `deleteCalendarItem()`, `deleteMailItem()`, `queryCalendarPartition()`, `removeTypesAndTheirs()`, `mailsTo()`, `waitForMails()`, `forgetMailsTo()` |
| Constants | `SUPERUSER`, `ADMIN`, `BRUNO`, `ALICE`, `CARLA`, `DARIO`, `FIRST_CALENDAR`, `SECOND_CALENDAR`, `THROWAWAY_PASSWORD` of `backend/tests/integration/setup.ts`; `DAY`, `PATTERN_DAY`, `PREFIX`, `NAME_ONE`, `NAME_ONE_BY_ADMIN`, `NAME_ONE_BY_SUPERUSER`, `NAME_TWO`, `NAME_THREE`, `NAME_FOUR`, `NAME_FIVE`, `TYPE`, `TYPE_CHECK`, `NOTE`, `LIFE_ADMIN`, `LIFE_ONLY`, `LIFE_GHOST`, `LIFE_NOBODY` of the file |

## Background: what the local stack cannot show here

| What | Why | Where it is proved instead |
|---|---|---|
| Cognito's invitation to a new Administrator, and its being sent again | cognito-local mails nothing and cannot resend | nowhere locally; test 3 shows the `500` the local stack answers |
| Every route answering `404` during the seconds a real deletion lasts | the eraser is done in about two seconds | test 13, on a calendar that stays `deleting` |
| A second `DELETE` racing the first closing mail | the two mailer runs would have to overlap | the unit tests of `backend/src/handlers/mailer.ts`; test 13 shows the case where the mail already went |
| A closing mail that fails after the first recipient | a journey cannot make a mail fail | the unit tests of `backend/src/handlers/mailer.ts`; test 15 starts from the state such a failure leaves |
| An account made for an invitation that is then not written, ended again | the calendar or the link fails to be written only when another request wins a race in the same moment | the unit tests of `backend/src/handlers/createCalendar.ts` and `backend/src/handlers/inviteUser.ts` |
| An eraser stopped half way and started again | a journey cannot stop a function | the unit tests of `backend/src/handlers/eraser.ts`; test 13 starts from the state such a stop leaves |
| The sign-out of an account before its deletion | cognito-local does not implement it | no journey ([an account with no link](../concepts.md#an-account-with-no-link)) |
