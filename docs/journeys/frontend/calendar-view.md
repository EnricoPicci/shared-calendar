# The "calendar view" journey, in simple words

| | |
|---|---|
| Test file | `frontend/tests/integration/calendar.test.ts` |
| `describe` | `calendar view` |
| Tests | 1. "a week: the Administrator sees sources and names; fe-calendar its own appointment and fe-calendar-b's as busy"<br>2. "a range of 32 days: invalid_request with the field, no request sent"<br>3. "reload before any load: invalid_request, no request sent" |
| Runs against | the local stack: the API on port 3000, cognito-local on port 9229, and DynamoDB Local on `DYNAMODB_PORT`, where the links of the two throw-away Users are written (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier),
[the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys),
[refused before sending, or by the API](../concepts.md#refused-before-sending-or-by-the-api),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[the settings](../concepts.md#the-settings),
[availability types](../concepts.md#availability-types),
[where a window comes from](../concepts.md#where-a-window-comes-from),
[windows and slots](../concepts.md#windows-and-slots),
[places in a slot](../concepts.md#places-in-a-slot),
[`busy` and `appointments`](../concepts.md#busy-and-appointments-in-the-calendar-view),
[booked appointments keep their window](../concepts.md#booked-appointments-keep-their-window),
[the event log](../concepts.md#the-event-log),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving).

## What this block proves

- `CalendarService`, built for one calendar, loads that calendar's view, and the server shapes it
  by what the caller is on the calendar: the Administrator sees where each window comes from and
  every appointment with the identifier of its User. A User sees their own appointments and other
  people's only as anonymous busy time (`docs/SHARED_CALENDAR_SPEC.md` sections 11.6 and 17).
- `reload()` asks again for the range loaded last and gets the fresh state
  (`docs/SHARED_CALENDAR_SPEC.md` section 16.3).
- The service refuses a range of more than 31 days, or a reload with nothing loaded, without
  sending a request (`docs/SHARED_CALENDAR_SPEC.md` section 16.4).

## Who takes part

- **The Administrator**: the seeded `admin@example.com`, the Administrator of the first seeded
  calendar, "Studio Ada" (`CALENDAR` in `frontend/tests/integration/local.ts`). They make the
  window, book both appointments and cancel them.
- **`fe-calendar`**: a throw-away User of that calendar, made by the test file. They sign in, as
  `fe-calendar@example.com`, so the test can look at the calendar through their eyes.
- **`fe-calendar-b`**: a second throw-away User of the calendar, made by the test file. They never
  sign in. They only exist so that `fe-calendar` has *somebody else's* appointment to see.

Every service of the block is built with the calendar's identifier, `CALENDAR.id`, so every
request goes to a route under `/calendars/{calendarId}` of the first calendar.

## Before the block starts

- **The file's `beforeAll`** signs the Administrator in (`signedIn('admin')`, by e-mail address)
  and writes back settings an earlier killed run may have left changed. It removes what an earlier
  run left: first the two Users (the file's `removeUsers()`, which calls `removePerson()` of
  `frontend/tests/integration/local.ts` for each), then the `fe-calendar …` types and their
  windows (`cleanUp()`). Then it makes both Users again with `createPerson()`: an account in
  cognito-local with a permanent password, and an accepted link as a User of the first calendar,
  written straight in DynamoDB Local. No invitation is sent. Last, `fe-calendar` signs in. Each run
  has new accounts, so new identifiers.
- **A person is named by their identifier**, the `sub` of the account. The file's helper
  `idOf(name)` reads it from cognito-local by the address `<name>@example.com` (through `idOf()`
  and `addressOf()` of `local.ts`). The pages write "the identifier of `fe-calendar`" for
  `await idOf(USER)`.
- **The block's `beforeAll`** (the helper `bookingSettings()`) changes three settings of the
  calendar, so that a User can book about a year ahead, and its `afterAll` writes back the values
  it read:

  | Setting | Set to | Why |
  |---|---|---|
  | `bookingHorizonDays` | 365 | the test's dates lie about a year ahead (from today + 330 days) |
  | `minBookingNoticeHours` | 0 | no notice can get in the way |
  | `maxFutureAppointmentsPerUser` | `null` (no limit) | a limit left by the back end's journeys (say 3) must not make a User's own booking fail |
  | `cancellationNoticeHours` | kept as read | the update needs all four values; at most 720 hours cannot block a cancel 330 days ahead |

  In this block the Administrator makes every booking, and the Administrator is exempt from all
  four settings. The values matter in the "appointments" block, where `fe-calendar` books for
  themself. The blocks share the same helper.

  Before writing, the helper keeps the values it read in
  `frontend/tests/integration/fe-calendar-settings.local.json` (git-ignored). If a run is killed
  before the write-back, the next run finds the file and writes the values back first.

## Test 1: a week, as the Administrator and as a User

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
    participant A as Administrator
    participant U as fe-calendar
    participant API as API (local)
    end
    A->>API: 1 open a day
    A->>API: 2 book twice
    A->>API: 3 load the week
    API-->>A: 3 the full view
    U->>API: 4 load the week
    API-->>U: 4 a User's view
    A->>API: 5 cancel one
    U->>API: 6 reload
    API-->>U: 6 no busy time
    A->>API: 7 tidy up
```

| Number | What it stands for |
|---|---|
| 1 | the type `fe-calendar View` and a pattern 08:00–12:00 valid on the date `D` only |
| 2 | 08:00 for `fe-calendar`, 10:00 for `fe-calendar-b` with the note "private note" |
| 3 | `GET /calendars/{calendarId}/view` for `D` to `D` + 6: the window with `source` and `sourceId`, both appointments with their Users, `busy` empty |
| 4 | the same route and range: the window, the free slots 09:00 and 11:00, `busy` 10:00–11:00, only `fe-calendar`'s own appointment |
| 5 | the Administrator cancels `fe-calendar-b`'s appointment |
| 6 | `reload()` on the same service: no `busy`, the free slots 09:00, 10:00 and 11:00 |
| 7 | the Administrator cancels `fe-calendar`'s appointment and deletes the pattern and the type |

The numbers are those of the steps below.

### 1. Prepare a bookable day

The helper `bookableDate('View')` creates the test's own availability type, named
`fe-calendar View`. It then picks a date about a year ahead that has no window and no override
yet (the helper `freeDate()`), so that nobody else's data is in the way. On that date it opens one
window, **08:00–12:00**, of the new type, through a weekly pattern valid on that date only (see
"Background: the helper `bookableDate()`" below). Call that date `D`.

That gives four one-hour slots: 08:00, 09:00, 10:00 and 11:00.

### 2. The Administrator books two appointments

The Administrator names the User of each booking by `userId`, the identifier `idOf()` gives.

- **08:00–09:00** for `fe-calendar`.
- **10:00–11:00** for `fe-calendar-b`, with the note "private note".

Both must succeed (the helper `ok()`). The day looks like this:

| Time | State |
|---|---|
| 08:00 | `fe-calendar`'s appointment |
| 09:00 | free |
| 10:00 | `fe-calendar-b`'s appointment |
| 11:00 | free |

### 3. The Administrator looks at the week

The Administrator loads the view for seven days, `D` to `D` + 6. The test checks that:

- the answer covers exactly those seven days, in the calendar's time zone;
- the first day is `D`, with its weekday, no date override (`hasOverride: false`) and an empty
  `busy` list;
- that day has the 08:00–12:00 window and nothing else, and the Administrator can also see
  **where it comes from**: `source: 'pattern'`, and `sourceId` is the id of the pattern the test
  created;
- the view's appointments on `D` are exactly the two of step 2, by start, each with the
  identifier of its User (`user.userId`): `fe-calendar`'s, then `fe-calendar-b`'s. The
  Administrator gets the full appointments, not anonymous busy intervals;
- neither appointment carries a cancellation deadline (`cancellableUntil` is `null`): the
  Administrator has no notice to respect.

The count can be trusted: the view lists booked appointments only, and `D` had no window before
step 1, so nobody else can hold a booked appointment there
([booked appointments keep their window](../concepts.md#booked-appointments-keep-their-window)).

The server also puts each User's first and last name in `user`, read in Cognito
([a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier)).
The test looks at the identifier only.

### 4. `fe-calendar` looks at the same week

The test loads the same week as `fe-calendar`. It keeps this `CalendarService` for step 6. The
test checks that:

- the window is there, but **without** the Administrator-only details: no `source` and no
  `sourceId` on the window, no `hasOverride` on the day;
- the **free slots** are 09:00 and 11:00 only, each with `capacity` 1 and `placesLeft` 1 (the
  type was made without a capacity, so it holds one person). The User's own 08:00 appointment
  and the other User's 10:00 appointment are not free;
- **10:00–11:00 shows as `busy`**: the hour is full, and `busy` gives just a start time and an
  end time, nothing else;
- the only appointment listed is **their own** 08:00 one, with the deadline until which they may
  still cancel or change it (a string). Their own appointment is not in `busy`: it is already in
  `appointments`;
- three texts appear nowhere in the whole answer: `fe-calendar-b` (the account's last name,
  "Away fe-calendar-b", and its address hold it), the id of the other appointment, and
  "private note".

This is the privacy rule: a User sees other people's appointments only as anonymous busy time.
The test does not look for the identifier of `fe-calendar-b` in the answer.

### 5. The Administrator cancels `fe-calendar-b`'s appointment

10:00 becomes free again.

### 6. `fe-calendar` reloads their view

The test calls `reload()` on the same service. It does not repeat the dates: the service remembers
the range it loaded last. The test checks that, on `D`:

- there is no `busy` time any more;
- the free slots start at 09:00, 10:00 and 11:00.

### 7. Tidy up

- The Administrator cancels `fe-calendar`'s 08:00 appointment.
- The helper `release()` deletes the pattern, then the type. This works only at this point. While
  a booked appointment lies in the window, deleting the pattern is refused with
  `availability_conflict`
  ([booked appointments keep their window](../concepts.md#booked-appointments-keep-their-window)).
  The type cannot be deleted while a pattern or a booked appointment still uses it (`type_in_use`).

The two cancelled appointments stay in the local table as history.

## Test 2: a range of 32 days

`fe-calendar` asks `CalendarService.load()` for 32 days, from today + 330 days. The test checks that
the service answers `invalid_request` with the message `to: the range spans more than 31 days`,
and that **no request leaves**: a spy on `fetch` stays uncalled (the helper `noRequest()`). The
service checks its input with the shared schema `CalendarQuery` before sending, so the server
never sees a range it would refuse anyway.

## Test 3: reload before any load

A brand-new `CalendarService` for `fe-calendar` is asked to `reload()`. It has no range to repeat.
The test checks the answer `invalid_request` with the message `nothing loaded yet`, again with no
request sent.

## What the block leaves

Nothing for the blocks after it. The type and the pattern are deleted in test 1, and the block's
`afterAll` writes the settings back to the values it read, then removes
`fe-calendar-settings.local.json`. The two Users stay until the file's `afterAll`. Only history
remains in the local `calendar` table, on `D`: the two cancelled appointments, both booked and
cancelled by the Administrator, each with its `appointment.booked` and `appointment.cancelled`
events ([the event log](../concepts.md#the-event-log)).

| Time | User | `cancelReason` |
|---|---|---|
| 08:00–09:00 | `fe-calendar` | `cancelled` |
| 10:00–11:00 | `fe-calendar-b`, with the note | `cancelled` |

They are stored under the identifiers of this run's two accounts. Once the file's `afterAll` has
removed the Users, no account has those identifiers, and the Administrator is answered such an
appointment with `user: null`.

## If the block fails halfway

A failed check in test 1 skips the rest of it: the cancels and `release()`. Tests 2 and 3 still
run and need nothing from test 1. The block's `afterAll` writes the settings back whatever
happened. The file's `afterAll` (and the next run's `beforeAll`) clean up whatever is left:

1. they write the saved settings back, if the file is still there;
2. they remove both Users from the calendar (`removePerson()`): signed in as the Administrator,
   the helper calls `DELETE /calendars/{calendarId}/users/{userId}`, which cancels the person's
   appointments that have not ended with `cancelReason` `user_removed`, deletes their link and,
   the link being their only one, ends their account
   ([removing a User, and leaving](../concepts.md#removing-a-user-and-leaving));
3. they delete the one-off windows, overrides and patterns of the `fe-calendar …` types, then the
   types (the helper `cleanUp()`). This comes after step 2: a pattern cannot be deleted while a
   booked appointment lies in its window.

So a failed run leaves nothing booked behind, and the test can simply be run again. What stays is
history: the cancelled appointments and their events.

## Where in the code

| What | Where |
|---|---|
| The view | `CalendarService` (`frontend/src/services/calendar.service.ts`): built with `(API, store, CALENDAR.id)`; `load(from, to)`, `reload()`, the stream `calendarResult$`; route `GET /calendars/{calendarId}/view`, its path built by `calendarPath()` in `frontend/src/services/api.ts` |
| Bookings and cancels | `AppointmentsService`: `book`, `cancel`, through the test helpers `book()` and `cancel()` |
| The window | `AvailabilityTypesService` and `AvailabilityRulesService`, through the helpers `bookableDate()` and `release()` |
| Settings | `bookingSettings()`, `saveSettings()`, `restoreSettings()`, the file `fe-calendar-settings.local.json` |
| The people | in the test file: `removeUsers()`, `idOf()`; in `frontend/tests/integration/local.ts`: `signedIn()`, `signIn()`, `createPerson()`, `removePerson()`, `addressOf()`, `idOf()`, `ADDRESSES`, `PASSWORDS`, `THROWAWAY_PASSWORD` |
| Constants | in the test file: `USER` (`fe-calendar`), `USER_B` (`fe-calendar-b`), `PREFIX` (`fe-calendar `), `BAND_OFFSET` (330 days); in `local.ts`: `API`, `CALENDAR` (the first seeded calendar, "Studio Ada") |

## Background: the helper `bookableDate()`

It is shared by this block, "appointments" and "availability conflict". It creates a type and a
pattern:

| Field | Value |
|---|---|
| `weekday` | the weekday of the chosen date |
| `start`, `end` | `08:00`, `12:00` (local time, in the calendar's time zone) |
| `typeId` | the new type, `fe-calendar <label>` |
| `validFrom`, `validUntil` | both the chosen date |

Because `validFrom` and `validUntil` are the same day, this "weekly" pattern produces a window on
that one date only. The chosen date had no window and no override before, so this pattern is the
only thing open there. That is why the test expects exactly one window, 08:00–12:00.

**Why a pattern and not a one-off window?** For this block either would do. The "availability
conflict" block needs a pattern: it sets an override that would strand a booked appointment and
expects `availability_conflict`. An override replaces a pattern's window, but not a one-off window,
so with a one-off window the server would answer `availability_overlap` instead
([booked appointments keep their window](../concepts.md#booked-appointments-keep-their-window)).
