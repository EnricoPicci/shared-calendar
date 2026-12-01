# The "booking (route 17)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/calendar.test.ts` |
| `describe` | `booking (route 17)` |
| Tests | 1. "prepares the settings, two types and the Wednesday pattern 08:00–12:00 from a past Wednesday"<br>2. "AC-10: dave books W 09:00: 201, end + 60 min, the type, cancellableUntil; APPT, APPTID and EVENT items written"<br>3. "AC-11: erin books the same slot: 409 slot_taken"<br>4. "AC-12: erin’s view of W has the busy interval and no slot at 09:00, and nothing of dave’s"<br>5. "AC-13: dave books 09:30, on the step but not a slot: 409 outside_availability"<br>6. "AC-14: the Administrator books dave W2 09:15–10:00: 201, cancellableUntil null"<br>7. "AC-15: dave then books W2 09:00: 409 user_busy, the hour overlaps dave’s own 09:15 in part; erin is refused slot_taken"<br>8. "AC-16: dave books 12:00, outside the window: 409 outside_availability"<br>9. "AC-17: horizon 7, W 11:00 (8 or more days ahead): dave 409 booking_beyond_horizon; the Administrator books it for dave: 201"<br>10. "AC-18: notice 720 h: dave books W 10:00: 409 booking_notice_too_short"<br>11. "AC-19: limit 1 while dave holds future appointments: dave 409 appointment_limit_reached; the Administrator books for dave: 201"<br>12. "a User naming someone else is 403; the Administrator booking without a userId is 400, for the Administrator’s own identifier or one no account has 404 user_not_found; a userId that is not an identifier, or a username, is 400"<br>13. "AC-25: an empty override on W is 409 availability_conflict listing dave’s appointments; a User gets 403 and no conflicts"<br>14. "AC-26: changing the pattern’s type is 409 availability_conflict; AC-27: extending it to 07:00–12:00 is 200"<br>15. "AC-34: two bookings of the same slot at the same moment: exactly one 201, the other 409 slot_taken"<br>16. "R-BOOK-10: with dave’s link to the calendar removed, the Administrator’s booking for dave is 404 user_not_found, dave’s own 404 calendar_not_found, and nothing is written"<br>17. "the Administrator is refused too: for dave over a part of dave’s own hour 409 user_busy, and before or after the window 409 outside_availability; nothing is written"<br>18. "what the view offers follows the settings: with a notice of 720 h erin is offered no slot, with a horizon of 7 days none later than that; the Administrator is offered them all"<br>19. "the pattern’s hours changed to start at 10:00, and the pattern deleted, are each 409 availability_conflict naming dave’s W 09:00; the pattern stays"<br>20. "every booking wrote exactly one event; the settings are restored to what the earlier journeys left" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT` (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys: [the settings](../concepts.md#the-settings),
[a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[availability types](../concepts.md#availability-types),
[where a window comes from](../concepts.md#where-a-window-comes-from),
[windows and slots](../concepts.md#windows-and-slots),
[places in a slot](../concepts.md#places-in-a-slot),
[booked appointments keep their window](../concepts.md#booked-appointments-keep-their-window),
[`busy` and `appointments`](../concepts.md#busy-and-appointments-in-the-calendar-view),
[the `calendar` table and its items](../concepts.md#the-calendar-table-and-its-items),
[the calendar lock](../concepts.md#the-calendar-lock),
[the event log](../concepts.md#the-event-log),
[the calendar in the path](../concepts.md#the-calendar-in-the-path).

## What this block proves

- Booking (`POST /calendars/{calendarId}/appointments`) applies the rules R-BOOK-01, 02, 04 to 07, 09, 10 and 12
  of `docs/SHARED_CALENDAR_SPEC.md` section 8.2, for a User and for the Administrator, with the error
  code of each (scenarios AC-10 to AC-19 of `docs/SHARED_CALENDAR_SPEC.md` section 18.3).
- A successful booking stores the appointment, its pointer and one `appointment.booked` event
  (`docs/SHARED_CALENDAR_SPEC.md` sections 13.2, 13.4 and 15.2), in one transaction with the
  updates of the two locks, [the person's booked time](../concepts.md#a-persons-booked-times) and
  the check of the person's link (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 10.3).
- Once appointments exist, the Administrator cannot take their window away, shorten it past
  them or change its type, but can extend it (`docs/SHARED_CALENDAR_SPEC.md` AC-25 to AC-27,
  R-AV-03 and R-AV-04).
- The view offers a User no slot that the booking notice or the horizon would refuse, and
  offers the Administrator all of them (`docs/SHARED_CALENDAR_SPEC.md` R-SLOT-03, R-SLOT-04).
- Two bookings of the same slot at the same moment give exactly one appointment
  (`docs/SHARED_CALENDAR_SPEC.md` AC-34), and a person whose link to the calendar is gone is
  booked by nobody, themself included (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-10,
  `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 6.3).

## Who takes part

The scenarios of `docs/SHARED_CALENDAR_SPEC.md` section 18.3 speak of `alice` and `bob`. The seeded
`alice` must never be deleted, so here two throw-away Users play them
(`docs/SHARED_CALENDAR_SPEC.md` section 18.2): **`dave` plays `alice`**, **`erin` plays `bob`**.

- **The Administrator** (the seeded `admin@example.com`, the Administrator of the first seeded
  calendar, the one every route of this block is called on): saves the settings, makes the types and the pattern, books for
  `dave` where a User may not, and tries the availability changes.
- **`dave`**: a User of the calendar. Books for themself, gets most of the refusals, and owns most of the
  appointments.
- **`erin`**: a second User of the calendar. Tries the slot `dave` took, looks at the calendar through
  other eyes, and shows that the limit and the link are each User's own.
- **The test itself**, reading and writing the `calendar` table directly in DynamoDB Local (the
  helpers `getCalendarItem()`, `queryCalendarPartition()`, `removeLink()`, `putLink()`).

## Before the block starts

**The file's `beforeAll`** empties the local `calendar` table (`resetCalendarTable()`, which then
writes the two seeded calendars and their links again) and signs in `admin@example.com` and
`alice@example.com`. So the file knows the table's exact contents: besides the seeded calendars
and links, everything in it was made by the blocks above.

**What the blocks above leave**, as the block's opening comment lists it: the settings 48 / 2 / 30 /
no limit, the types `GYM` and `Studio`, two Monday patterns and one Sunday pattern, an empty override
on a Monday, a one-off window dated yesterday, and **no appointment**. This block relies on none of
it. It books on **Wednesdays**, which no block above touches, with its own types and pattern.

**The block's `beforeAll`** makes `dave` and `erin` with the file's helper `freshUser()`. For
each, it removes the person an earlier run left (`removePersonIfPresent()`: their links, then the
account), makes the person again with `createPerson()`, and signs them in. `createPerson()` calls
no route: it makes the account `dave@example.com` straight in cognito-local, with a password and
the three details of `detailsOf()` (Throw, Away + the short name, an address), and writes an
accepted link with the role `user` to the first calendar straight in the table. The tokens stay
in variables.

**The two dates.** Everything happens on two Wednesdays, counted from the real today in
`Europe/Rome` with the shared date helpers:

| Name | What it is | How far ahead |
|---|---|---|
| `W` | the first Wednesday on or after today + 8 days | 8 to 14 days |
| `W2` | `W` + 7 | 15 to 21 days |

"At least 8 days ahead" is what makes the timing rules decidable on a real clock: a horizon of 7
days puts `W` out of reach (test 9), a notice of 720 hours (30 days) is longer than the wait for
either date (test 10), and the default horizon of 56 days reaches both.

## Test 1: settings, two types and a Wednesday pattern

1. The Administrator reads the settings and keeps them as `leftover`, to put back in test 20.
2. It saves the block's own settings, `BOOKING_SETTINGS` (the helper `setSettings({})`). They
   happen to equal the defaults:

   | Setting | Value | What it means here |
   |---|---|---|
   | `cancellationNoticeHours` | 24 | a User's `cancellableUntil` is 24 hours before the start |
   | `minBookingNoticeHours` | 0 | no notice needed |
   | `bookingHorizonDays` | 56 | `W` and `W2` are both within reach |
   | `maxFutureAppointmentsPerUser` | `null` | no limit |

   Tests 9, 10 and 11 change one value for their own check and then call `setSettings({})` again.
3. It creates two types: **"Booking room"** (`room.main`) and **"Booking pool"** (`room.other`),
   each `201`. "Booking pool" is used only in test 14, as the type to change to.
4. It creates one weekly pattern, `201`: **Wednesday 08:00–12:00, "Booking room"**, from `W` − 21
   days (a past Wednesday) with no end. So every Wednesday from then on, `W` and `W2` included,
   has one window with four slots: 08:00, 09:00, 10:00 and 11:00.

## Test 2 (AC-10): `dave` books `W` 09:00

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
    participant D as dave
    participant API as API (local)
    participant T as calendar table
    participant J as the test
    end
    D->>API: POST …/appointments, start W 09:00 and a note
    API->>T: read the two locks, the settings, the calendar, dave's booked times
    API->>T: one transaction (the table under the diagram)
    API-->>D: 201 the appointment
    J->>T: GetItem APPT, GetItem APPTID, Query EVENT
```

The one transaction holds: the calendar's lock and `dave`'s own, each moved on by one; `Put
APPT`; `Put APPTID`; `Put EVENT`; `dave`'s booked time; and a check that `dave`'s link to the
calendar is still an accepted User's.

`dave` sends only `start` and a note with spaces around it. A User's booking is always one hour, so
`end` may be left out. The test checks the answer, exactly:

- `201`, with an `appointmentId` that is a ULID;
- no `user` and no `username`: the answer is compared whole, and a User's own answer names nobody
  ([a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier));
- `start` as sent, `end` = `start` + 60 minutes, `date` = `W`;
- `typeId` and `typeName` of "Booking room": the appointment takes the type of the window it lies
  in;
- `note` `First lesson`: trimmed (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-11);
- `status` `booked`; `createdBy` and `updatedBy` `{ id: dave's sub, role: 'user' }`, the `sub` read
  from `dave`'s token; `updatedAt` equal to `createdAt`;
- every cancellation and change field `null` (`cancelledAt`, `cancelledBy`, `cancelReason`,
  `replaces`, `replacedBy`);
- `cancellableUntil` = `start` − 24 hours: `dave` is a User, so the answer says until when `dave`
  may still cancel or change it.

The test keeps the answer as `booked.ac10`. In the table, the test checks that:

- **the appointment item** `APPT` / `<start>#<appointmentId>` holds, besides its keys, exactly the
  answer's fields minus `appointmentId`, `typeName` and `cancellableUntil`,
  plus `userId` (`dave`'s `sub`, read from the token), `typeNameAtBooking` "Booking room" and `version` 1;
  the comparison is exact, so the item holds no username
  ([the appointment item](../concepts.md#the-appointment-item));
- **the pointer** `APPTID#<appointmentId>` / `APPTID` holds `sk`, the appointment's `SK`, and
  nothing else ([why a pointer item](../concepts.md#why-a-pointer-item));
- **exactly one event** names this appointment: `SK` `<createdAt>#<eventId>`, `type`
  `appointment.booked`, `occurredAt` = `createdAt`, `actor` `dave` (`{ id: dave's sub, role: 'user' }`),
  `recipients` exactly `{ userId: dave's sub, administrator: true }`, `appointment` the same fields as
  the `APPT` item with the `appointmentId`, and `schemaVersion` 1
  ([the event log](../concepts.md#the-event-log)).

## Test 3 (AC-11): `erin` tries the same slot

`erin` books `W` 09:00. The test checks `409 slot_taken`: `dave`'s appointment overlaps it
(`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-07).

## Test 4 (AC-12): what `erin` and `dave` see on `W`

`erin` loads the calendar view for `W` alone. The test checks that:

- the day's `busy` list is exactly one interval, 09:00–10:00;
- the free `slots` are 08:00, 10:00 and 11:00: 09:00 is gone;
- `appointments` is empty: `erin` has none;
- the whole answer contains neither the text `dave`, nor `dave`'s `sub`, nor the id of `dave`'s
  appointment.

Then `dave` loads the same day. The test checks that the `appointments` are exactly `[booked.ac10]`,
the answer of test 2, `cancellableUntil` included. This is the privacy rule of
[`busy` and `appointments`](../concepts.md#busy-and-appointments-in-the-calendar-view).

## Test 5 (AC-13): `dave` books 09:30

The test checks `409` with exactly `{ error: 'outside_availability', message: 'The time is not
inside the availability' }`. 09:30 is on the 5-minute step, so it passes the check of the body
(`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-02). Under the lock the server finds the window 08:00–12:00,
whose slots are 08:00, 09:00, 10:00 and 11:00; a User's start must be one of them, and 09:30 is
not (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-06, R-SLOT-01). The hour would also overlap `dave`'s own
09:00 of test 2, but `docs/SHARED_CALENDAR_SPEC.md` section 8.2 checks R-BOOK-06 before R-BOOK-12,
so `outside_availability` answers.

## Test 6 (AC-14): the Administrator books `dave` a custom time on `W2`

The Administrator books `{ userId: dave's sub, start: W2 09:15, end: W2 10:00 }`: the
Administrator names the User by identifier, which the test reads from `dave`'s token and a page
gets from `GET /calendars/{calendarId}/users`. A User could not:
the Administrator may book any 5-minute steps inside a window (`docs/SHARED_CALENDAR_SPEC.md`
R-BOOK-08). It goes on `W2` because on `W` it would overlap `dave`'s 09:00–10:00. The test checks
that:

- the answer is `201`, with `user` `{ userId: dave's sub, givenName: 'Throw', familyName: 'Away dave' }`
  (the Administrator's answer says whose the appointment is, with the first and last name the
  account holds at that moment), `createdBy` `{ id: the Administrator's sub, role: 'admin' }`
  and `cancellableUntil` `null` (the Administrator has no notice to respect);
- the answer has no `username`.

In the table, the test checks that:

- the `APPT` item's `userId` is **`dave`'s `sub`**, the identifier the Administrator sent. Before
  the lock the handler read that person's link to the calendar: accepted, with the role `user`.
  It read the names of the calendar's Users once, in Cognito, for the answer. The names are never
  stored with the appointment.

## Test 7 (AC-15): `dave` books `W2` 09:00, then `erin`

`W2` 09:00–10:00 overlaps the 09:15–10:00 of test 6 for three quarters of an hour. That 09:15 is
`dave`'s own appointment, so the test checks `409` with exactly `{ error: 'user_busy', message: 'The
User already has an appointment at this time' }`: one person is never in two places
(`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-12). The server checks this before the places, so the answer
is `user_busy`, not `slot_taken`. To move the 09:15 to 09:00, `dave` would change that appointment
instead (`docs/SHARED_CALENDAR_SPEC.md` section 8.4).

Then `erin` books the same `W2` 09:00. The test checks `409 slot_taken`: the type holds one person,
and the 09:15–10:00 fills the hour although part of it is free (`docs/SHARED_CALENDAR_SPEC.md`
R-BOOK-07, R-SLOT-05). The server refuses both under the lock and writes nothing.

## Test 8 (AC-16): `dave` books 12:00

The window ends at 12:00, so 12:00–13:00 lies outside it. The test checks
`409 outside_availability` (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-06).

## Test 9 (AC-17): a horizon of 7 days

1. The Administrator sets `bookingHorizonDays` to 7.
2. `dave` books `W` 11:00. `W` is at least 8 days ahead, beyond today + 7. The test checks
   `409 booking_beyond_horizon` (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-05).
3. The Administrator books the same time for `dave`. It is exempt from the horizon. The test checks
   `201` and keeps the answer as `booked.ac17`.
4. The settings go back to `BOOKING_SETTINGS`.

## Test 10 (AC-18): a notice of 720 hours

1. The Administrator sets `minBookingNoticeHours` to 720 (30 days).
2. `dave` books `W` 10:00, which is free but at most 15 days away. The test checks
   `409 booking_notice_too_short` (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-04).
3. The settings go back.

The scenario in `docs/SHARED_CALENDAR_SPEC.md` section 18.3 uses 48 hours and a fixed "now". The
journey runs on the real clock, so it picks a notice long enough to be decided whatever today is,
as that section explains under "How a fixed now is proven".

## Test 11 (AC-19): a limit of one future appointment

At this point `dave` holds three future appointments (tests 2, 6 and 9) and `erin` none.

1. The Administrator sets `maxFutureAppointmentsPerUser` to 1.
2. `dave` books `W2` 10:00. The slot is free (it only touches the 09:15–10:00 of test 6), so the
   limit decides. The test checks `409 appointment_limit_reached`
   (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-09).
3. `erin` books `W2` 08:00. The test checks `201`: the limit counts each User's own appointments,
   by `userId`.
4. The Administrator books `W2` 10:00 for `dave`. It is exempt from the limit. The test checks
   `201`.
5. The settings go back.

The scenario says `alice` holds one future appointment; here `dave` holds three. Any number at or
above the limit gives the same answer.

## Test 12: who may book for whom

All six requests aim at `W2` 11:00, which stays free: none of them is booked. A person is named by
`userId`, the `sub` of their account.

| Who | Body | The test checks | Why (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-01) |
|---|---|---|---|
| `dave` | `userId`: `erin`'s `sub` | `403 forbidden` | a User books only for themself |
| the Administrator | no `userId` | `400`, exactly `{ error: 'invalid_request', message: 'Invalid input: userId' }` | the Administrator must name the User |
| the Administrator | `userId`: the Administrator's own `sub` | `404`, exactly `{ error: 'user_not_found', message: 'No user with this identifier' }` | the account exists, but its link to the calendar has the role `admin`, not `user` |
| the Administrator | `userId`: a well-formed identifier no account has (`NOBODY`) | the same `404`, exactly | nobody with that identifier has a link to the calendar |
| the Administrator | `userId: 'dave'` | `400`, exactly `{ error: 'invalid_request', message: 'Invalid input: userId' }` | a username is not an identifier: the body's schema wants a UUID in lower case |
| the Administrator | `username: 'dave'`, no `userId` | `400`, exactly `{ error: 'invalid_request', message: 'Invalid input: username' }` | the body is strict, and `username` is not one of its fields |

The first two and the last two are decided from the body alone, the last two by its schema
(`BookBody` in `shared/src/calendar/schemas.ts`); the third and fourth by the target's link to the
calendar, read before the lock (`readLink()` of `backend/src/lib/calendarDb.ts`): a booking is for
a person whose link is accepted with the role `user`, and for nobody else
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.5). The two answers are the same on purpose.
[The gate journey](calendar-gate.md), test 3, tries a pending link and a User of another calendar.

## Test 13 (AC-25): the Administrator tries to close `W`

The Administrator sets an empty override on `W`, which would close the day. Two booked
appointments lie on `W`, both `dave`'s: 09:00 (test 2) and 11:00 (test 9). The test checks:

- `409`, exactly `{ error: 'availability_conflict', message: '2 appointments would fall outside the
  availability', conflicts: [...] }`, the two listed by start, each with `appointmentId`,
  `userId` (`dave`'s `sub`), `start` and `end`;
- `dave` sending the same request gets `403`, and the answer has no `conflicts`: only the
  Administrator ever sees that list.

In the table, the test checks that:

- there is no `OVERRIDE` item for `W`: nothing was written.

See [booked appointments keep their window](../concepts.md#booked-appointments-keep-their-window).

## Test 14 (AC-26, AC-27): changing the pattern

1. The Administrator updates the pattern to the type "Booking pool". Every booked appointment on a
   Wednesday would then lie in a window of another type: the place would change under the User's
   feet (`docs/SHARED_CALENDAR_SPEC.md` R-AV-04). The test checks `409 availability_conflict` and
   that `conflicts` includes `dave`'s appointment of test 2. In the table, the test checks that the
   `PATTERN` item still has the type "Booking room".
2. The Administrator updates the pattern to 07:00–12:00, same type. Extending never conflicts. The
   test checks `200` and the answer `start` `07:00`, `end` `12:00`, type "Booking room".

From now on, every Wednesday has a fifth slot, 07:00. Test 16 uses it.

## Test 15 (AC-34): two bookings at the same moment

`dave` and `erin` both book `W2` 11:00, sent together (`Promise.all`). The test checks that:

- the two status codes are one `201` and one `409`;
- the `409` is `slot_taken`.

In the table, the test checks that:

- exactly one `APPT` item starts at `W2` 11:00.

**Why exactly one wins.** Each booking checks the slot and then writes, and between the two steps
the other booking may write. Without a guard, both could see a free slot and both be stored. The
[calendar lock](../concepts.md#the-calendar-lock) is the guard. If the two requests really run at
the same time:

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
    participant D as dave's request
    participant E as erin's request
    participant T as calendar table
    end
    D->>T: read the lock at version v, and the calendar, 11:00 free
    E->>T: read the lock at version v, and the calendar, 11:00 free
    D->>T: transaction, the lock v to v+1 if still v, APPT, APPTID, EVENT
    T-->>D: written
    E->>T: transaction, the lock v to v+1 if still v, APPT, APPTID, EVENT
    T-->>E: cancelled, the version is v+1
    Note over E,T: erin's request waits 50–150 ms and starts again
    E->>T: read the lock at version v+1, and the calendar, 11:00 taken
    Note over E,T: 409 slot_taken, nothing written
```

`sam local` may also serve the two requests one after the other. Then the second one reads the
first one's appointment at once and answers `slot_taken` without a retry. The test cannot tell the
two paths apart, and either User may win. The retry itself is proven by the unit tests of
`withCalendarLock()` (`docs/SHARED_CALENDAR_SPEC.md` AC-34).

## Test 16 (R-BOOK-10): a person whose link is gone

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
    participant J as the test
    participant D as dave
    participant A as admin
    participant API as API (local)
    participant T as calendar table
    end
    J->>T: delete dave's link, both items
    A->>API: book W2 07:00 for dave
    API->>T: read dave's link to the calendar
    API-->>A: 404 user_not_found
    D->>API: book W2 07:00
    API->>T: the gate reads dave's link
    API-->>D: 404 calendar_not_found
    J->>T: count APPT, EVENT, dave's booked times, unchanged
    J->>T: write dave's link back
```

A removal deletes the person's link in its first write
([removing a User, and leaving](../concepts.md#removing-a-user-and-leaving)); the account, and a
token already given, may live a little longer. This test plays that moment by hand: it deletes
`dave`'s link straight in the table (`removeLink()`, both items) and leaves the account and the
token alone. It first counts the `APPT` items, the `EVENT` items and `dave`'s booked times. Then:

1. The Administrator books `W2` 07:00, the slot test 14 opened, for `dave`, by `userId`. The
   test checks `404` with exactly `{ error: 'user_not_found', message: 'No user with this
   identifier' }`: the person named is no User of the calendar.
2. `dave` books the same slot with their own token, which is still valid. The test checks `404`
   with exactly `{ error: 'calendar_not_found', message: 'No calendar with this identifier' }`:
   [the gate](../concepts.md#the-gate-of-a-calendar) reads the link at every request, so the
   calendar is closed to `dave` at once.
3. In the table, the test checks that the numbers of `APPT` items, of `EVENT` items and of
   `dave`'s booked times are unchanged.
4. `erin` books `W2` 07:00. The test checks `201`: only `dave`'s link was removed.
5. In a `finally`, so even if a check failed, the test writes `dave`'s link back (`putLink()`).
   It then checks that `dave` reads the settings again, `200`.

Both refusals come before the lock: the Administrator's from the handler's own read of the
target's link, `dave`'s from the gate. The booking's transaction checks the link once more, for
a removal that lands between that read and the write; that check needs two requests at the same
moment and is proved by the unit tests of `bookAppointment()`
(`backend/tests/unit/lib/calendarDb.test.ts`), not here.

## Test 17: the Administrator is refused too

Four bookings by the Administrator, each with a `start` and an `end` of its own. The test first
counts the `APPT` items.

| For | Time on `W` | Answer |
|---|---|---|
| `dave` | 09:30–10:30 | `409`, exactly `{ error: 'user_busy', message: 'The User already has an appointment at this time' }` |
| `erin` | 06:30–07:30 | `409`, exactly `{ error: 'outside_availability', message: 'The time is not inside the availability' }` |
| `erin` | 11:30–12:30 | the same `409 outside_availability` |
| `erin` | 13:00–14:00 | the same `409 outside_availability` |

`dave` holds `W` 09:00–10:00 (test 2). The Administrator's hour lies half in it and half in the
slot after it: it is refused for `dave`'s own time (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-12),
which the Administrator cannot lift. The window is 07:00–12:00 since test 14: a time that starts
before it, one that ends after it and one wholly outside are refused to the Administrator as to
a User, since the Administrator's free choice of times stays inside one window
(`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-06, R-BOOK-08).

In the table, the test checks that the number of `APPT` items is the same as before.

## Test 18: what the view offers follows the settings

The helper `slotDates()` of the test reads the view from today to `W2`
(`GET /calendars/{calendarId}/view`) and gives the dates that have at least one slot.

1. With the block's settings, the test checks that `erin`'s dates hold `W` and the Wednesday
   before it, `W` − 7, which lies one to seven days ahead and on which nobody has booked. It
   keeps the Administrator's dates as `forAdmin`.
2. The Administrator saves a booking notice of 720 hours. The test checks that `erin` is
   offered no slot on any date: 720 hours are 30 days, and `W2` is at most 21 days ahead
   (`docs/SHARED_CALENDAR_SPEC.md` R-SLOT-03). The Administrator's dates are still `forAdmin`:
   the notice is a User's (`docs/SHARED_CALENDAR_SPEC.md` R-SLOT-04). The settings are put back
   in a `finally`.
3. The Administrator saves a horizon of 7 days. The test checks that `erin`'s dates still hold
   `W` − 7, that none is later than today + 7, and that the Administrator's are still
   `forAdmin`. The settings are put back in a `finally`.
4. The test checks that `erin` is offered `W` and `W` − 7 again.

Tests 9 and 10 prove that the server refuses such a booking; this test proves that the view does
not offer it in the first place.

## Test 19: the pattern's hours cannot leave an appointment outside

1. The Administrator changes the Wednesday pattern to start at 10:00
   (`PUT /calendars/{calendarId}/patterns/{patternId}`), then asks to delete it (`DELETE` on the
   same path). For each, the test checks `409` with the code `availability_conflict`, and that
   `conflicts` holds the entry of `dave`'s appointment of test 2: its id, `dave`'s `sub` and
   `W` 09:00–10:00 (`docs/SHARED_CALENDAR_SPEC.md` R-AV-03).
2. The test asks both again and looks at whose appointments are named. The later start leaves
   `dave`'s `W` 11:00 (test 9) inside the hours, so the change does not name it; the deletion
   would leave it outside, and names it.

In the table, the test checks that the `PATTERN` item still holds 07:00–12:00 and "Booking room".

## Test 20: one event per booking, and the settings put back

1. The test reads the `APPT` and `EVENT` partitions. In the table, the test checks that:
   - there are as many `EVENT` items as `APPT` items;
   - every event is `appointment.booked` with `schemaVersion` 1.

   This holds for the whole table because the file emptied it and no block above booked anything:
   every appointment in it was booked here, and nothing was cancelled or changed yet.
2. The Administrator writes back the four values kept in test 1 (48 / 2 / 30 / no limit). The test
   checks `200` and those values in the answer.

## What the block leaves

The settings are back at 48 / 2 / 30 / no limit. The types "Booking room" and "Booking pool" stay,
and so does the Wednesday pattern, now 07:00–12:00 "Booking room". On the two Wednesdays:

| Date | Time | Whose | Booked by | Test |
|---|---|---|---|---|
| `W` | 09:00 | `dave` | `dave` | 2 |
| `W` | 11:00 | `dave` | the Administrator | 9 |
| `W2` | 07:00 | `erin` | `erin` | 16 |
| `W2` | 08:00 | `erin` | `erin` | 11 |
| `W2` | 09:15–10:00 | `dave` | the Administrator | 6 |
| `W2` | 10:00 | `dave` | the Administrator | 11 |
| `W2` | 11:00 | `dave` or `erin` | whoever won | 15 |

Seven appointments, seven events, all booked. The `afterAll` then removes `dave` and `erin`
with `removePersonIfPresent()`: their links and their accounts, straight in the table and in
cognito-local, through no route. So nothing is
cancelled: the seven appointments stay booked, as history under the `sub`s of the two removed accounts,
which no account has any more. The next block, "listing, note and cancel", makes a new `dave`
and `erin` (new `sub`s) and books on Thursdays; it relies on these seven: the Administrator's list
answers them with `user: null`.

## If the block fails halfway

- **Later tests still run.** vitest does not stop a block at its first failure, and these tests
  share state, so one failure often makes the next ones fail too. Read the first failure first.
- **Settings may stay changed.** Tests 9, 10 and 11 put the settings back at their end, and
  test 20 restores the leftover values; a failed check before those lines skips them. The blocks
  after this one then run with whatever was left. The link test 16 removes is the exception: it is
  written back in a `finally`.
- **The Users go.** The `afterAll` removes `dave` and `erin` whatever happened, and the next run's
  `beforeAll` removes them again before creating them.
- **The table starts empty next time.** The next run of the file empties the `calendar` table
  first (and writes the seeded calendars and links again), so leftover appointments, types, the pattern, changed settings are all
  gone, and the run starts from the defaults.

## Where in the code

| What | Where |
|---|---|
| The route | `POST /calendars/{calendarId}/appointments`: `backend/src/handlers/bookAppointment.ts`. The checks in the order of `docs/SHARED_CALENDAR_SPEC.md` section 8.2: the gate (the caller's own link to the calendar), the body, who books for whom, the times, the link of the Administrator's target, then under the two locks, the calendar's and the person's, the calendar rules, and last, in the transaction, the link of the person booked |
| Times, before the lock | `checkBookingTimes()` in `backend/src/lib/calendarRules.ts` (tests 5, 6: both pass it) |
| Rules under the lock | `checkBooking()` in `backend/src/lib/calendarRules.ts` (tests 3, 5, 7–11, 15) |
| `cancellableUntil` | `cancellableUntilFor()` in `backend/src/lib/calendarRules.ts` (tests 2, 6) |
| The transaction | `bookAppointment()` and `withCalendarLock()` in `backend/src/lib/calendarDb.ts`; the event item from `appointmentEvent()` in `backend/src/lib/calendarEvents.ts` |
| The Administrator's target, and the names in the Administrator's answer | `readLink()` in `backend/src/lib/calendarDb.ts` and `usersOfCalendar()` in `backend/src/lib/calendarPeople.ts` (tests 6, 12); `toResponse()` in `backend/src/lib/calendarRules.ts` puts `user` in the answer |
| Availability writes | `PUT /calendars/{calendarId}/overrides/{date}`, `PUT /calendars/{calendarId}/patterns/{patternId}`, `DELETE /calendars/{calendarId}/patterns/{patternId}`, checked by `checkAvailabilityWrite()` (tests 13, 14, 19) |
| Test helpers | in the block: `W()`, `W2()`, `at()`, `plus()`, `book()`, `setSettings()`, `pattern()`, and `slotDates()` inside test 18; at the top of the file: `actor()`, `adminActor()`, `person()`, `freshUser()` and `NOBODY`; in `backend/tests/integration/setup.ts`: `subOf()`, `detailsOf()`, `api()`, `createPerson()`, `signIn()`, `removePersonIfPresent()`, `resetCalendarTable()`, `getCalendarItem()`, `queryCalendarPartition()`, `removeLink()`, `putLink()` |
| Constants | `BOOKING_SETTINGS`, `ZONE` (`Europe/Rome`), `ULID` (the id pattern); the state `room`, `booked`, `patternId`, `leftover` |

## Background: which test proves which rule

The booking rules of `docs/SHARED_CALENDAR_SPEC.md` section 8.2, in the order the server checks
them. The first that fails decides the answer. Before all of them comes
[the gate](../concepts.md#the-gate-of-a-calendar): a caller with no accepted link to the calendar
is answered `404 calendar_not_found` ([the gate journey](calendar-gate.md)).

| Order | Rule | Error | Test |
|---|---|---|---|
| 1 | the body's shape, the note (R-BOOK-11) | `400 invalid_request` | 2 (the note is trimmed); 12 (a `userId` that is not an identifier, a `username`) |
| 2 | R-BOOK-01 from the body: a User naming someone else; the Administrator naming nobody; then R-BOOK-13, a User sending `overbook: true` | `403 forbidden`, `400 invalid_request` | 12; R-BOOK-13 in [the capacity journey](calendar-capacity.md) |
| 3 | R-BOOK-02 times | `400 invalid_request` | 6 (the Administrator's custom times, R-BOOK-08); a time off the step in [the time-step journey](calendar-time-step.md) |
| 4 | the Administrator's target: a person who is not a User of the calendar | `404 user_not_found` | 12; a pending link and a User of another calendar in [the gate journey](calendar-gate.md) |
| 5 | under the lock: R-BOOK-03 in the future | `409 booking_in_past` | not in this block |
| | R-BOOK-04 notice (User only) | `409 booking_notice_too_short` | 10 |
| | R-BOOK-05 horizon (User only) | `409 booking_beyond_horizon` | 9 |
| | R-BOOK-06 inside one window, and for a User a slot's start | `409 outside_availability` | 8; 5 (on the step, not a slot); 17 (the Administrator) |
| | R-BOOK-12 no appointment of the same User overlapping, in this calendar or another | `409 user_busy` | 7; 17 (the Administrator, over a part of the hour); another calendar in [the journey of two Administrators](two-administrators.md) |
| | R-BOOK-07 a place left (the types here hold one person) | `409 slot_taken` | 3, 7, 15 |
| | R-BOOK-09 limit (User only) | `409 appointment_limit_reached` | 11 |
| 6 | R-BOOK-10 the person booked still holds an accepted link as a User, checked in the transaction | `404 user_not_found` | 16 meets the same answer at order 4, before the lock; the check in the transaction is proved by the unit tests |

`409 concurrent_update` (the lock busy three times in a row) is not reached here: two requests are
not enough.
