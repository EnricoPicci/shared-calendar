# The "two calendars, each with its own data (the calendar in the path)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/calendar.test.ts` |
| `describe` | `two calendars, each with its own data (the calendar in the path)` |
| Tests | 1. "prepares each calendar: its Administrator saves the settings, creates a type and opens the window 20:00–22:00 on X"<br>2. "the settings, the types and the view of a path are that calendar’s own, for its Administrator and for alice, a User of both; a horizon of 7 days saved in the first takes alice’s slots of X there and leaves the second’s"<br>3. "alice books 20:00 in the first calendar and 21:00 in the second: each list and each view holds that calendar’s appointment only"<br>4. "an identifier of one calendar in the path of the other is the route’s plain not-found, the very answer of an identifier nobody has"<br>5. "the people of one calendar alone are 404 calendar_not_found on the other’s paths, whatever identifier the rest of the path names"<br>6. "a calendar identifier that is malformed is 400 invalid_request, and a well-formed one no calendar has is 404 calendar_not_found, for every caller"<br>7. "a path that names no calendar is no route: the local API answers 403 "Missing Authentication Token" before any function runs"<br>8. "leaves nothing of its own on X in either calendar: the appointments cancelled, the windows and the types deleted, the values of the settings put back" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT` (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[the calendar in the path](../concepts.md#the-calendar-in-the-path),
[a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier),
[the settings](../concepts.md#the-settings),
[availability types](../concepts.md#availability-types),
[windows and slots](../concepts.md#windows-and-slots),
[the `calendar` table and its items](../concepts.md#the-calendar-table-and-its-items),
[busy in another calendar](../concepts.md#busy-in-another-calendar),
[the calendar lock](../concepts.md#the-calendar-lock).

## What this block proves

- A route of the calendar works on the calendar its path names, and on no other: the settings,
  the types, the view and the appointments of one path are that calendar's own
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.4).
- An identifier of one calendar used in a route of the other answers that route's own `404`, the
  answer of an identifier nobody has (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12.3, check 4).
- A person with no accepted link to a calendar is `404 calendar_not_found` on its paths, also
  when the path names something that exists in it (`docs/MULTI_CALENDAR_ARCHITECTURE.md`
  section 8.1 and decision K17).
- A User's time in one calendar is, in the other, a time busy elsewhere: a start and an end in
  that User's own view, no slot offered over it, and nothing in the Administrator's view
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 6.2).
- A calendar identifier that is malformed is `400 invalid_request`; a well-formed one that no
  calendar has is `404 calendar_not_found`; a path with no calendar is no route at all.

## Who takes part

- **The Administrator of the first calendar** (the seeded `admin@example.com`, `ADMIN`) and
  **the Administrator of the second** (the seeded `bruno@example.com`, `BRUNO`): each prepares
  their own calendar, reads it, and tries the other's paths.
- **`alice@example.com`** (seeded, `ALICE`): a User of **both** calendars. One token, two
  calendars: alice books in each.
- **`dario@example.com`** (seeded, `DARIO`): a User of the second calendar only.
- **The super-user** (`SUPERUSER`): one of the callers of test 6.

In the test each calendar is a `Side`: the calendar, the settings saved in it, its type's name,
and the note and the hour of alice's appointment in it.

| | The first calendar (`first`) | The second calendar (`second`) |
|---|---|---|
| Administrator | `admin@example.com` | `bruno@example.com` |
| `bookingHorizonDays` saved | 56 | 55 |
| Type | `Ada evening` | `Bruno evening` |
| Window on `X` | 20:00–22:00 | 20:00–22:00 |
| alice books | 20:00, note `two calendars: in the first` | 21:00, note `two calendars: in the second` |

`X` is the date 50 days after today. alice books two different hours on purpose: the same hour
in both would be refused `409 user_busy`, which is the subject of
[the journey of two Administrators](two-administrators.md), not of this block.

## Before the block starts

The file's `beforeAll` emptied the `calendar` table and wrote the seeded calendars and links
again (`resetCalendarTable()`), and signed in the Administrator of the first calendar and alice.
The blocks before worked on the first calendar only: it holds their types, weekly patterns and
cancelled appointments, and the settings the block before put back. The second calendar holds
nothing but its own item and its links: no settings saved, no type.

The block's `beforeAll` signs in `bruno@example.com`, `dario@example.com` and the super-user.

## Test 1: each calendar is prepared

For each calendar, its Administrator reads the settings (kept in `found`, for test 8), saves the
side's settings (`PUT /calendars/{calendarId}/settings`), creates the side's type
(`POST …/types`) and opens the window 20:00–22:00 on `X` under it (`POST …/windows`). The test
checks `200`, `201` and `201`, and keeps the type's and the window's identifiers.

## Test 2: what a path answers is its calendar's own

The test goes through the two calendars, each time with "this" calendar and "the other". It
checks that:

- `GET …/settings`, as this calendar's Administrator, is `200` with this side's settings (so 56
  days on the first, 55 on the second) and `updatedBy` naming that Administrator with the role
  `admin`; alice is answered the same body on the same path;
- `GET …/types`, for the Administrator and for alice, lists this calendar's type name and not
  the other's;
- the Administrator's view of `X` (`GET …/view`) holds the window 20:00–22:00 with this
  calendar's type, its name, the source `one_off` and this calendar's window identifier;
- alice's view of `X` offers, for this calendar's type, the slots 20:00 and 21:00;
- neither view holds the other calendar's type identifier or type name anywhere in its text.

In the table, the test checks that:

- this calendar's `SETTINGS` item (`CAL#<calendarId>#SETTINGS`) holds this side's settings and
  its Administrator as `updatedBy`;
- this calendar's `TYPE` partition holds its type, and has no item under the other type's
  identifier.

Last, for the second calendar, which nothing else wrote to: its Administrator's list of types is
exactly `['Bruno evening']`, and their view of `X` has exactly one window.

Then the horizon. The first calendar's Administrator saves a booking horizon of 7 days
(`PUT …/settings`, `200`). The test checks that alice's view of `X` in the first calendar now
offers no slot of its type, since `X` is 50 days ahead, and that her view of `X` in the second
still offers 20:00 and 21:00: a view cuts a User's slots by its own calendar's horizon
(`docs/SHARED_CALENDAR_SPEC.md` R-SLOT-03). The first side's settings are saved again in a
`finally`, and the test checks that the first calendar offers alice its two slots again.

## Test 3: alice books in both calendars

1. alice books 20:00 in the first calendar and 21:00 in the second
   (`POST …/appointments`, each with its side's note). The test checks `201` both times, with
   the start, this calendar's type and its name, the note and the status `booked`.
2. For each calendar, the test checks that:
   - the appointments of `X`, every status (`GET …/appointments?from=X&to=X&status=all`), are
     exactly this calendar's one, by identifier and note, for alice and for the Administrator;
   - alice's upcoming appointments (`?upcoming=true`) hold this calendar's identifier and not
     the other's;
   - alice's view of `X` lists exactly this calendar's appointment, and offers no slot of this
     calendar's type: the hour alice booked here is taken, and the hour alice booked in the
     *other* calendar is not offered either;
   - `busyElsewhere` in alice's view is exactly that other hour, as `{ start, end }`, and in the
     Administrator's view of this calendar it is empty;
   - alice's view and the Administrator's view hold this calendar's appointment identifier, and
     nowhere the other calendar's appointment identifier, note, type identifier or type name.
3. `dario@example.com` reads the view of `X` on the second calendar. The test checks that the
   only slot offered is 20:00, that `appointments` is empty, and that the text of the answer
   holds neither appointment's identifier or note: a User sees a taken hour as not offered, and
   nothing of whose it is.

In the table, the test checks that:

- each appointment lies in its own calendar's `APPT` partition, with alice's identifier as
  `userId`, the status `booked` and the note, and that the other calendar's partition has no
  item under the same sort key;
- the second calendar's `APPT` partition holds exactly one item, alice's.

| Hour on `X` | The first calendar | The second calendar |
|---|---|---|
| 20:00 | alice, booked | free |
| 21:00 | free | alice, booked |

## Test 4: an identifier of the other calendar

The test first reads the lock item of each calendar. Then, for each calendar, as its
Administrator, it sends six requests on this calendar's path, each of them twice: once with the
identifier of the *other* calendar's item, once with an identifier nobody has (a new `ulid()`).

| Request | The identifier in the path | The code checked |
|---|---|---|
| `PATCH …/appointments/{id}` with a note | the other calendar's appointment | `appointment_not_found` |
| `POST …/appointments/{id}/cancel` | the same | `appointment_not_found` |
| `POST …/appointments/{id}/change` with a start | the same | `appointment_not_found` |
| `PUT …/types/{id}` with a name | the other calendar's type | `type_not_found` |
| `DELETE …/types/{id}` | the same | `type_not_found` |
| `DELETE …/windows/{id}` | the other calendar's window | `window_not_found` |

The test checks, for each, that the answer with the other calendar's identifier is `404` with
that code, and that it is equal, status and body, to the answer with the unknown identifier:
nothing tells an item of another calendar from one that does not exist.

Then alice, who holds the other calendar's appointment, edits its note and cancels it on this
calendar's path. The test checks both answers are exactly
`404 { error: 'appointment_not_found', message: 'No appointment with this id' }`: on this path
the appointment is not alice's either.

Then the Administrator opens a window 22:00–23:00 on `X` under the other calendar's type
(`POST …/windows`). The test checks `409` with `type_not_found`, equal to the answer for a type
identifier nobody has.

In the table, the test checks that the lock item of each calendar is what it was before the
test (every write of a calendar moves its lock on, so no write happened), that each appointment
is still `booked` with its note and `version` 1, and that each type still has its name. It also
checks, through the Administrator's view, that each calendar's window is still on `X`.

## Test 5: the people of the other calendar

The callers with no link: `bruno@example.com` and `dario@example.com` on the first calendar,
`admin@example.com` on the second. Each sends ten requests on that calendar's path, naming that
calendar's *own* appointment, type and window where the path has an identifier:

`GET …/settings`, `GET …/view`, `GET …/types`, `GET …/appointments`, `PATCH
…/appointments/{id}`, `POST …/appointments/{id}/cancel`, `POST …/appointments/{id}/change`,
`PUT …/types/{id}`, `DELETE …/types/{id}`, `DELETE …/windows/{id}`.

The test checks every answer is exactly
`404 { error: 'calendar_not_found', message: 'No calendar with this identifier' }`: the gate
answers before the rest of the path is looked at, so an identifier that exists gives nothing
away. [The block of the gate](calendar-gate.md) shows the same for the routes with no
identifier.

In the table, the test checks that both lock items are unchanged and both appointments still
`booked`, with their notes and `version` 1.

## Test 6: a calendar identifier that is malformed, or that no calendar has

Four requests (`GET …/settings`, `GET …/view`, `POST …/appointments`, `DELETE …/types/{id}`
with the first calendar's type), each sent by the first calendar's Administrator, by alice and
by the super-user, with three calendar identifiers in the path:

- `not-a-calendar`, and the first calendar's identifier with one more `0`: the test checks
  exactly `400 { error: 'invalid_request', message: 'Invalid input: calendarId' }`;
- a new `ulid()`, well-formed, that no calendar has: the test checks exactly
  `404 calendar_not_found`, the super-user included (the gate looks for the calendar first).

In the table, the test checks that no lock item exists under the unknown identifier.

## Test 7: a path with no calendar

The first calendar's Administrator, with a valid token, calls six paths that name no calendar:
`GET` and `PUT /calendar/settings`, `GET /calendar?from=X&to=X`, `GET /calendar/types`,
`GET /calendar/appointments?upcoming=true`, `POST /calendar/appointments`. The test checks every
answer is exactly `403 { message: 'Missing Authentication Token' }`.

That answer is the local API's own (`sam local`), for a path no route has: no function runs.
In the table, the test checks that the first calendar's lock item is unchanged and its settings
still this block's.

## Test 8: the block's own data goes

For each calendar: alice cancels the appointment (`200`), the Administrator deletes the window
and the type (`204` twice). The test checks that the Administrator's view of `X` has no window
and no slot of this block's type; on the first calendar `X` may still show the weekly patterns
of the blocks before, which the test does not look at. Then the Administrator writes back the
four values of the settings read in test 1; the test checks `200` and the values in the answer.

## What the block leaves

| | The first calendar | The second calendar |
|---|---|---|
| Appointment on `X` | alice's at 20:00, `cancelled` by alice, with its two events | alice's at 21:00, `cancelled` by alice, with its two events |
| Window and type of the block | deleted | deleted |
| Settings | the values the block before left | the default values, now saved as an item, `updatedBy` `bruno@example.com`'s identifier |

No account is made or removed. It is the last block of the file.

## If the block fails halfway

- **Later tests still run**, and depend on the identifiers tests 1 and 3 keep: after a failure
  there, read the first failure first.
- **Test 8 alone cleans up.** A failure before it leaves the appointments booked, the windows and
  the types in place and the block's settings saved, in both calendars.
- **The next run starts clean**: the file empties the `calendar` table first, the second
  calendar's items included, and writes the seeded calendars and links again.

## Where in the code

| What | Where |
|---|---|
| The calendar of a path | each handler of a calendar route reads `calendarId` from its path (`CalendarIdParam` in `shared/src/calendar/calendars.ts`), then asks the gate about that calendar (`enterCalendar()` in `backend/src/lib/access.ts`), then passes it to `backend/src/lib/calendarDb.ts`, whose functions all take the calendar first |
| The keys | `calendarPartition()` in `backend/src/lib/calendarKeys.ts`: `CAL#<calendarId>#<kind>` |
| The handlers called | `getCalendarSettings.ts`, `updateCalendarSettings.ts`, `listAvailabilityTypes.ts`, `createAvailabilityType.ts`, `renameAvailabilityType.ts`, `deleteAvailabilityType.ts`, `createOneOffWindow.ts`, `deleteOneOffWindow.ts`, `getCalendar.ts`, `listAppointments.ts`, `bookAppointment.ts`, `updateAppointmentNote.ts`, `cancelAppointment.ts`, `changeAppointment.ts`, all in `backend/src/handlers/` |
| The routes | `backend/template.yaml`: every path of the calendar starts with `/calendars/{calendarId}` |
| Test helpers | in the block: `side()`, `administratorOf()`, `viewOf()`, `typeNamesOf()`, `listedOnX()`, `pk()`, `LOCK()`; in the file: `actor()`; in `backend/tests/integration/setup.ts`: `calendarPath()`, `api()`, `signIn()`, `subOf()`, `getCalendarItem()`, `queryCalendarPartition()` |
| Constants | `FIRST_CALENDAR`, `SECOND_CALENDAR`, `ADMIN`, `BRUNO`, `ALICE`, `DARIO`, `SUPERUSER` of `backend/tests/integration/setup.ts`; `X`, `SETTINGS`, `CALENDAR_NOT_FOUND` of the block |
