# The "who may enter the calendar (the gate)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/calendar.test.ts` |
| `describe` | `who may enter the calendar (the gate)` |
| Tests | 1. "prepares the settings, a type and the Tuesday pattern 08:00–12:00"<br>2. "a person with no link to the calendar, a User or the Administrator of another one, is 404 calendar_not_found on every read and write, and nothing is written"<br>3. "a pending link is 404 calendar_not_found too, and so is a declined one; the Administrator cannot book for them, nor for a User of another calendar: 404 user_not_found"<br>4. "the link is read at every request: once accepted, the same token is a User of the calendar; once removed, it is 404 again"<br>5. "the super-user reads as the Administrator: the admin-only fields of the view, the patterns and everybody’s appointments"<br>6. "the super-user writes as the Administrator, and every write stores them with the role superuser: the settings, an appointment and its events"<br>7. "the settings are restored to what the earlier journeys left" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT` (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier),
[the settings](../concepts.md#the-settings),
[windows and slots](../concepts.md#windows-and-slots),
[the `calendar` table and its items](../concepts.md#the-calendar-table-and-its-items),
[the calendar lock](../concepts.md#the-calendar-lock),
[the event log](../concepts.md#the-event-log),
[the calendar in the path](../concepts.md#the-calendar-in-the-path).

## What this block proves

- A person with no accepted link to the calendar is answered `404 calendar_not_found` by its
  routes, reads and writes alike, as if the calendar did not exist
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 8.1 and decision K17). That holds for a User of
  another calendar, for the Administrator of another calendar, and for a link that is pending or
  declined.
- The link is read at every request: the same token gets in once the link is accepted and is
  refused again once the link is removed (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 8.1).
- The Administrator can book only for a User of the calendar: any other person is
  `404 user_not_found` (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.5).
- A super-user reads and writes as the Administrator, and what they write names them with the
  role `superuser` (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 4.3 and 8.1).

## Who takes part

Every route of this block is called on the **first** seeded calendar: `calendarPath()` puts its
identifier in each path.

- **The Administrator** (the seeded `admin@example.com`): prepares the settings, the type and the
  pattern, tries to book for people who are no Users of the calendar, and puts the settings back.
- **`dario@example.com`** and **`bruno@example.com`**, seeded: a User and the Administrator of the
  **second** calendar. Neither has a link to the first one. They play the people with no link.
- **`gate-pending`**: a throw-away person whose link to the first calendar is `pending`: invited,
  not accepted yet. The test moves that link through its states.
- **The super-user** (the seeded `superuser@example.com`): has no link to any calendar; the token
  carries the group `superuser`.
- **`gate-user`**: a throw-away User of the first calendar, the one the super-user books for.
- **The test itself**, reading the `calendar` table directly (`getCalendarItem()`,
  `queryCalendarPartition()`) and writing links straight into it (`putLink()`, `removeLink()`).

## Before the block starts

**The file's `beforeAll`** empties the local `calendar` table (`resetCalendarTable()`, which then
writes the two seeded calendars and their links again) and signs in the Administrator and
`alice@example.com`.

**What the blocks above leave** does not matter here: settings, types, patterns and appointments on
Wednesdays, Thursdays and Fridays. This block saves its own settings, makes its own type and works
on a **Tuesday**, where no block above books.

**The block's `beforeAll`** signs in the super-user, `dario@example.com` and `bruno@example.com`
with the seed's passwords. It makes `gate-user` again (the file's helper `freshUser()`: the account
an earlier run left is removed with `removePersonIfPresent()`, a new one is made with
`createPerson()`, straight in cognito-local and in the table, as an accepted User of the first
calendar, and signed in). It removes `gate-pending` if an earlier run left it, makes it again with
`createPerson('gate-pending', { link: { state: 'pending' } })` and signs it in. No route is called:
no route creates a person.

**The date.** `U` is the first Tuesday on or after today + 8 days, counted from the real today in
`Europe/Rome`.

**The requests of the refusals.** Tests 2, 3 and 4 send the same nine requests with one token, one
after the other (the block's helper `refusedEverywhere()`), and check each one: `404` with exactly
`{ error: 'calendar_not_found', message: 'No calendar with this identifier' }`.

| | Request | What it would do for someone let in |
|---|---|---|
| read | `GET /calendars/{calendarId}/settings` | the settings |
| read | `GET /calendars/{calendarId}/view?from=U&to=U` | the view of `U` |
| read | `GET /calendars/{calendarId}/types` | the types |
| read | `GET /calendars/{calendarId}/patterns` | the patterns (the Administrator's) |
| read | `GET /calendars/{calendarId}/appointments?upcoming=true` | the caller's appointments |
| write | `PUT /calendars/{calendarId}/settings` with a horizon of 10 days | save the settings (the Administrator's) |
| write | `POST /calendars/{calendarId}/types` with the name "Gate intruder" | create a type (the Administrator's) |
| write | `PUT /calendars/{calendarId}/overrides/U` with no window | close `U` (the Administrator's) |
| write | `POST /calendars/{calendarId}/appointments` at `U` 09:00 | book a free slot |

None of them is wrong in its path or body, so the gate alone decides. The gate comes before the
role: a route that is the Administrator's answers `404` here, not `403`.

## Test 1: settings, a type and a Tuesday pattern

The Administrator reads the settings and keeps them as `leftover`, saves the block's own `SETTINGS`
(24 / 0 / 56 / no limit; the test checks `200`), creates the type **"Gate room"** (`201`) and one
weekly pattern, **Tuesday 08:00–12:00, "Gate room"**, from `U` − 21 days with no end (`201`). So
`U` has one window with four slots: 08:00, 09:00, 10:00 and 11:00.

## Test 2: people of another calendar

1. The test reads the `LOCK` item and the `SETTINGS` item and keeps them.
2. `dario@example.com`, then `bruno@example.com`, send the nine requests. The test checks, for each
   of the eighteen, `404` with exactly the `calendar_not_found` answer. `bruno@example.com`
   administers the second calendar, and that gives nothing on the first.

In the table, the test checks that:

- the `LOCK` item is what it was: every write of the calendar moves its `version` on
  ([the calendar lock](../concepts.md#the-calendar-lock)), so the same version means no write
  happened;
- the `SETTINGS` item is what it was;
- no `TYPE` item is named "Gate intruder";
- there is no `OVERRIDE` item for `U`;
- no `APPT` item has the date `U`.

## Test 3: a pending link, a declined link, and who can be booked for

1. The test keeps the `LOCK` item.
2. `gate-pending`, whose link is `pending`, sends the nine requests. The test checks `404
   calendar_not_found` for each: an invitation not accepted gives no access.
3. The test writes the link again as `declined` (`putLink()`), and `gate-pending` sends the nine
   requests again. The test checks `404 calendar_not_found` for each.
4. The test writes the link back as `pending`.
5. The Administrator books `U` 09:00 for `gate-pending`, then for `dario@example.com`, each named by
   `userId` (the `sub` of their token). The test checks, for each, `404` with exactly `{ error:
   'user_not_found', message: 'No user with this identifier' }`: the target of a booking must hold
   an accepted link with the role `user` to this calendar. The answer is the same as for an
   identifier nobody has ([the booking journey](calendar-booking.md), test 12), so the
   Administrator learns nothing about people of other calendars.

In the table, the test checks that the `LOCK` item is what it was at step 1: nothing was written
through the API. The link items are not under the calendar lock.

## Test 4: the link is read at every request

`gate-pending` keeps the one token of the block's `beforeAll` throughout.

1. The test writes the link as `accepted` (`putLink()`), with the role `user`.
2. `gate-pending` loads the view of `U`. The test checks `200`, the four slots 08:00 to 11:00, and
   that the day has no `hasOverride`: the caller is a User, and that field is the Administrator's.
3. `gate-pending` saves the settings. The test checks `403 forbidden`: inside the calendar, and not
   its Administrator.
4. The test removes the link (`removeLink()`), and `gate-pending` sends the nine requests. The test
   checks `404 calendar_not_found` for each. The token is the same and still valid: what the
   caller is comes from the table, not from the token.

## Test 5: the super-user reads as the Administrator

The super-user has no link to the calendar. The test checks that:

- the view of `U` is `200`; the day has `hasOverride` `false`, and its one window carries `source`
  `pattern` and a `sourceId`: the fields only the Administrator is answered;
- `GET /calendars/{calendarId}/patterns`, an Administrator's route, is `200`, with the same body as the
  Administrator gets;
- `GET /calendars/{calendarId}/appointments` from yesterday to today + 28 days with `status=all` is `200`, holds
  at least one appointment, and has the same body as the Administrator gets: everybody's
  appointments, those of the blocks above.

## Test 6: the super-user writes, and is stored as `superuser`

`superuser` below is `{ id: the super-user's sub, role: 'superuser' }`.

1. The super-user saves the settings (`SETTINGS` again). The test checks `200`, the four values,
   and `updatedBy` `superuser`.
2. The super-user books `U` 09:15 with no `userId`. The test checks `400` with exactly `{ error:
   'invalid_request', message: 'Invalid input: userId' }`: like the Administrator, the super-user
   must name the User.
3. The super-user books `{ userId: gate-user's sub, start: U 09:15, end: U 10:00 }`, times only the
   Administrator may choose. The test checks `201`, with `user` `{ userId: gate-user's sub,
   givenName: 'Throw', familyName: 'Away gate-user' }`, the times, `status` `booked`, `createdBy`
   and `updatedBy` `superuser`, and `cancellableUntil` `null`.
4. `gate-user` loads the view of `U`. The test checks that its `appointments` are exactly this one.
5. The super-user cancels the appointment. The test checks `200`, `status` `cancelled`,
   `cancelledBy` `superuser` and `cancelReason` `cancelled`.

In the table, the test checks that:

- after step 1, the `SETTINGS` item has `updatedBy` `superuser`;
- after step 3, the `APPT` item has `gate-user`'s `sub` as `userId`, and `createdBy` and
  `updatedBy` `superuser`; exactly one event names the appointment, `appointment.booked`, with the
  `actor` `superuser`;
- after step 5, the `APPT` item is `cancelled`, with `cancelledBy` `superuser` and `version` 2, and
  two events name the appointment: `appointment.booked` and `appointment.cancelled`, both with the
  `actor` `superuser`.

The rules treat the super-user as the Administrator; only the stored role differs, so the history
says who really acted.

## Test 7: the settings put back

The Administrator writes back the four values kept in test 1. The test checks `200` and those
values in the answer.

## What the block leaves

The settings are what the blocks above left. The type "Gate room" and the Tuesday pattern
08:00–12:00 stay. On `U` there is one appointment, **cancelled**: 09:15–10:00, `gate-user`'s,
booked and cancelled by the super-user, with its two events. The seeded links are as the seed
wrote them: the test changed only `gate-pending`'s link. The `afterAll` removes `gate-user` and
`gate-pending` with `removePersonIfPresent()`: their links and their accounts, straight in the
table and in cognito-local. The cancelled appointment stays, under an identifier no account has.

## If the block fails halfway

- **Later tests still run**, and they share state: read the first failure first.
- **Settings may stay changed.** Test 7 restores the leftover values; if test 1 failed before
  reading them, test 7 fails too. The blocks after this one save their own settings first.
- **The link of `gate-pending`** may be left in any state. It does not matter: the `afterAll`
  removes the person with every link, and the next run's `beforeAll` removes it again.
- **If the gate let somebody in**, a type "Gate intruder", an empty override on `U`, an appointment
  on `U` at 09:00 or a horizon of 10 days may be left. The next run of the file empties the
  `calendar` table first.

## Where in the code

| What | Where |
|---|---|
| The gate | `enterCalendar()` and `resolveAccess()` in `backend/src/lib/access.ts`, called by every handler of a calendar route before anything else of the calendar is read; the link by `readLink()` in `backend/src/lib/calendarDb.ts` |
| The calendar of a path | each handler reads `calendarId` from its path (`CalendarIdParam` in `shared/src/calendar/calendars.ts`) and asks the gate about that calendar; the test builds the paths with `calendarPath()` of `backend/tests/integration/setup.ts`, for `FIRST_CALENDAR` |
| A super-user as the Administrator | `calendarRole()` in `shared/src/calendar/calendars.ts` |
| The booking's target | `backend/src/handlers/bookAppointment.ts`, with `readLink()` |
| The routes of the nine requests | `backend/src/handlers/getCalendarSettings.ts`, `getCalendar.ts`, `listAvailabilityTypes.ts`, `listPatterns.ts`, `listAppointments.ts`, `updateCalendarSettings.ts`, `createAvailabilityType.ts`, `setOverride.ts`, `bookAppointment.ts`; the cancel: `cancelAppointment.ts` |
| Test helpers | in the block: `U()`, `at()`, `requests()`, `refusedEverywhere()`, `LOCK()`; at the top of the file: `actor()`, `person()`, `freshUser()`; in `backend/tests/integration/setup.ts`: the seeded `SUPERUSER`, `DARIO`, `BRUNO` with their passwords, `FIRST_CALENDAR`, `createPerson()`, `removePersonIfPresent()`, `putLink()`, `removeLink()`, `signIn()`, `subOf()`, `api()`, `getCalendarItem()`, `queryCalendarPartition()` |
| Constants | `SETTINGS`, `NOT_FOUND`, `ZONE` (`Europe/Rome`); the state `typeId`, `leftover` and the five tokens |
