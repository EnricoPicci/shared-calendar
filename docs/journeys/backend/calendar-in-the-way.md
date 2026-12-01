# The "an appointment in the way of a change to one date (AC-25 on the other routes of a date)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/calendar.test.ts` |
| `describe` | `an appointment in the way of a change to one date (AC-25 on the other routes of a date)` |
| Tests | 1. "prepares the settings, a type, the pattern 09:00–13:00 on S, the day’s own hours 09:00–13:00 and 14:00–15:00, an extra window 16:00–17:00, and an appointment of way-alice in each: 09:00, 14:00 and 16:00"<br>2. "the day’s own hours saved without 14:00–15:00 are 409 availability_conflict naming the appointment of 14:00 alone; saved from 10:00, the one of 09:00 too; the stored hours stay"<br>3. "giving the day back to the weekly patterns (DELETE of its own hours) is 409 availability_conflict naming the appointment of 14:00, which the pattern does not hold; the day keeps its own hours"<br>4. "deleting the extra window is 409 availability_conflict naming the appointment of 16:00; the window stays, and a User is answered 403 with no list"<br>5. "once the appointments of 14:00 and 16:00 are cancelled the same two deletions are 204, and the day has the pattern’s hours alone"<br>6. "leaves S empty: the last appointment cancelled, the pattern and the type deleted, the settings restored" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT` (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys: [the settings](../concepts.md#the-settings),
[availability types](../concepts.md#availability-types),
[where a window comes from](../concepts.md#where-a-window-comes-from),
[booked appointments keep their window](../concepts.md#booked-appointments-keep-their-window),
[the `calendar` table and its items](../concepts.md#the-calendar-table-and-its-items),
[the calendar in the path](../concepts.md#the-calendar-in-the-path).

## What this block proves

- A write to the hours of one date that would leave a booked appointment outside every window is
  `409 availability_conflict`, and the answer lists the appointments in the way
  (`docs/SHARED_CALENDAR_SPEC.md` R-AV-03). [The booking journey](calendar-booking.md) plays the
  day closed whole (`docs/SHARED_CALENDAR_SPEC.md` AC-25) and the weekly pattern changed; this
  block plays the three other ways to one date: the day's own hours saved shorter
  (`PUT /calendars/{calendarId}/overrides/{date}`), the day's own hours given up
  (`DELETE` on the same path) and an extra window deleted
  (`DELETE /calendars/{calendarId}/windows/{windowId}`).
- The list names only the appointments that would be left outside, and a User never gets it.
- Once the appointments in the way are cancelled, the same writes go through.

## Who takes part

- **The Administrator** (the seeded `admin@example.com`): saves the settings, makes the type, the
  pattern, the day's own hours and the extra window, asks for the three changes, cancels the
  appointments and cleans up.
- **`way-alice`**: a throw-away User of the first calendar. Books the three appointments, and
  asks for two of the deletions, which are not a User's.

## Before the block starts

**The file's `beforeAll`** empties the local `calendar` table, writes the seeded calendars and
links again, and signs in `admin@example.com` and `alice@example.com`. The blocks above leave
settings, types, patterns and appointments on other weekdays; this block relies on none of it.

**The block's `beforeAll`** removes `way-alice` if an earlier run left the account, makes it
again with `createPerson()` as an accepted User of the first calendar, and signs it in (the
file's helper `freshUser()`). No route is called.

**The date.** `S` is the first Saturday on or after today + 8 days in `Europe/Rome`: the same
Saturday as [the block before](calendar-time-step.md), which left it with no window and no
booked appointment. The pattern of this block is valid on `S` alone.

## Test 1: three kinds of hours on one day, and an appointment in each

1. The Administrator keeps the settings found (`leftover`) and saves the block's own: 24 hours
   to cancel, no booking notice, a horizon of 56 days, no limit. The test checks `200`.
2. The Administrator creates the type "Way studio" (`201`), and a Saturday pattern 09:00–13:00 of
   that type, valid on `S` only (`201`).
3. The Administrator gives `S` hours of its own: 09:00–13:00 and 14:00–15:00 (`PUT` of the
   override, `200`). They take the place of the pattern's window on that date.
4. The Administrator adds an extra window on `S`, 16:00–17:00 (`POST /calendars/{calendarId}/windows`,
   `201`); its id is kept as `windowId`.
5. `way-alice` books three slots: 09:00, 14:00 and 16:00. The test checks `201` for each and
   keeps, as `held`, what a conflict's entry will hold: the appointment's id, `way-alice`'s `sub`,
   the start and the end.

The test then checks the Administrator's view of `S`: `hasOverride` is true, and the windows
are, with their source:

| Window | `source` | Appointment of `way-alice` | Would the pattern alone hold it? |
|---|---|---|---|
| 09:00–13:00 | `override` | 09:00–10:00 (`held.pattern`) | yes: the pattern is 09:00–13:00 |
| 14:00–15:00 | `override` | 14:00–15:00 (`held.own`) | no |
| 16:00–17:00 | `one_off` | 16:00–17:00 (`held.extra`) | no, but the extra window stays whatever the day's own hours are |

## Test 2: the day's own hours saved shorter

The Administrator saves the hours of `S` twice more (`PUT` of the override), and the test checks
the status and the whole body of each answer:

| Hours asked for | Answer |
|---|---|
| 09:00–13:00 alone | `409`, `{ error: 'availability_conflict', message: '1 appointment would fall outside the availability', conflicts: [the appointment of 14:00] }` |
| 10:00–13:00 alone | `409`, the same code, "2 appointments would fall outside the availability", and the appointments of 09:00 and of 14:00, in that order |

The appointment of 16:00 is in neither list: its window is the extra one, which a day's own
hours do not replace (`docs/SHARED_CALENDAR_SPEC.md` R-OVR-03).

In the table, the test checks that the `OVERRIDE` item of `S` still holds the two windows of test 1.

## Test 3: the day given back to the weekly patterns

The Administrator deletes the day's own hours (`DELETE /calendars/{calendarId}/overrides/{date}`).
With them gone the pattern would apply again, 09:00–13:00: the appointment of 09:00 stays inside,
the one of 14:00 does not. The test checks `409 availability_conflict` with exactly that one
appointment in `conflicts`, and then that the Administrator's view of `S` still has
`hasOverride` true.

## Test 4: the extra window deleted

The Administrator deletes the extra window (`DELETE /calendars/{calendarId}/windows/{windowId}`).
The test checks `409 availability_conflict` with exactly the appointment of 16:00 in `conflicts`.
In the table, the test checks that the `WINDOW` item is still there.

Then `way-alice` asks for the same deletion and for the deletion of the day's own hours. The
test checks `403` for both, and that neither body has `conflicts`: the routes are the
Administrator's, and a User learns nothing of who is in the way.

## Test 5: with the appointments cancelled, the changes go through

1. The Administrator cancels the appointments of 14:00 and of 16:00
   (`POST /calendars/{calendarId}/appointments/{appointmentId}/cancel`). The test checks `200` for each.
2. The Administrator deletes the extra window, then the day's own hours. The test checks `204`
   for each.
3. The test checks the Administrator's view of `S`: `hasOverride` is false, and the one window
   is the pattern's, 09:00–13:00, with the source `pattern`.

The appointment of 09:00 is still booked: the pattern holds it.

## Test 6: `S` left empty

1. The Administrator cancels the appointment of 09:00 (`200`), deletes the pattern (`204`) and
   the type (`204`).
2. The test checks that the Administrator's view of `S` has no window and `hasOverride` false.
3. The Administrator writes back the four values kept in test 1. The test checks `200` and those
   values in the answer.

## What the block leaves

`S` has no window, no hours of its own and no booked appointment. In the table stay, as history,
the three cancelled appointments of `way-alice` and their events. The settings are what the
blocks above left. The `afterAll` removes `way-alice`, with its link, straight in the table and
in cognito-local. [The block after](calendar-two-calendars.md) needs nothing of it: it works in
the evening of a date 50 days ahead, in both seeded calendars, and looks only for its own types.

## If the block fails halfway

- **Later tests still run** and depend on the earlier ones: the type, the pattern and the window
  kept in `typeId`, `patternId` and `windowId`, and the three appointments in `held`. Read the
  first failure first.
- **`S` may stay open.** Tests 5 and 6 alone cancel the appointments and delete the window, the
  day's own hours, the pattern and the type; a failure before them leaves those on `S`, and the
  settings at the block's own values.
- **The User goes.** The `afterAll` removes the account whatever happened; the next run's
  `beforeAll` removes it again before creating it.
- **The table starts empty next time**: the file empties the `calendar` table first.

## Where in the code

| What | Where |
|---|---|
| The day's own hours | `PUT` and `DELETE /calendars/{calendarId}/overrides/{date}`: `backend/src/handlers/setOverride.ts` and `backend/src/handlers/deleteOverride.ts` |
| The extra window | `POST /calendars/{calendarId}/windows` and `DELETE /calendars/{calendarId}/windows/{windowId}`: `backend/src/handlers/createOneOffWindow.ts` and `backend/src/handlers/deleteOneOffWindow.ts` |
| The check | `checkAvailabilityWrite()` in `backend/src/lib/calendarRules.ts`, which each handler hands to `setOverride()`, `deleteOverride()` or `deleteOneOffWindow()` of `backend/src/lib/calendarDb.ts` as the check to run under the calendar's lock |
| Test helpers | in the block: `S()`, `at()`, `window()`, `OWN_HOURS()`, `windowsOfS()`, `refusedFor()`; at the top of the file: `freshUser()`; in `backend/tests/integration/setup.ts`: `subOf()`, `api()`, `calendarPath()`, `createPerson()`, `signIn()`, `removePersonIfPresent()`, `getCalendarItem()` |
| Constants | `ZONE` (`Europe/Rome`), `SETTINGS`, `USER`; the state `userToken`, `typeId`, `patternId`, `windowId`, `held`, `leftover` |
