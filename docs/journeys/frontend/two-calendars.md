# The "a person with two calendars" journey, in simple words

| | |
|---|---|
| Test file | `frontend/tests/integration/two-calendars.test.ts` |
| `describe` | `a person with two calendars` |
| Tests | 1. "the person's own read names both calendars, by name, each with the role user, and no invitation"<br>2. "each calendar answers its own view through its own service: the hours opened in the first are not in the second"<br>3. "an hour booked in the first calendar is an appointment there, and in the second a bare time busy elsewhere"<br>4. "the second calendar's Administrator learns nothing of it: no appointment, nothing busy elsewhere, in the view and in the list"<br>5. "each Administrator's list holds the person and that calendar's own Users, nobody of the other calendar alone"<br>6. "an Administrator is answered calendar_not_found by the other calendar, and keeps the session" |
| Runs against | the local stack: the API on port 3000, cognito-local on port 9229, and DynamoDB Local on `DYNAMODB_PORT`, where the two links of the throw-away person are written (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[the calendar in the path](../concepts.md#the-calendar-in-the-path),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[a person's booked times](../concepts.md#a-persons-booked-times),
[the event log](../concepts.md#the-event-log),
[the settings](../concepts.md#the-settings),
[availability types](../concepts.md#availability-types),
[where a window comes from](../concepts.md#where-a-window-comes-from),
[windows and slots](../concepts.md#windows-and-slots),
[booked appointments keep their window](../concepts.md#booked-appointments-keep-their-window),
[`busy` and `appointments`](../concepts.md#busy-and-appointments-in-the-calendar-view),
[busy in another calendar](../concepts.md#busy-in-another-calendar),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving),
[an account with no link](../concepts.md#an-account-with-no-link),
[the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys).

## What this block proves

- A service built with a calendar's identifier reads and writes that calendar and no other: a
  person who is a User of two calendars gets each calendar's own view, list and Users from the
  service built for it (`docs/ARCHITECTURE.md` section 3, "The calendar is in the path"; the
  journeys in several calendars are the subject of `docs/FRONTEND_SERVICES.md` section 14.13).
- `GET /me` names the person's calendars, each with its name and the person's role in it
  (`docs/ARCHITECTURE.md` section 4, "The person").
- One thing crosses from a calendar to the other: the time the person is taken. A User's view of
  the other calendar holds it in `busyElsewhere`, as a bare start and end
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 6.2; `docs/ARCHITECTURE.md` section 4, the
  bullet on `busyElsewhere` under `CalendarView`).
- An Administrator reads nothing of a calendar that is not theirs: the other calendar's
  appointment is in none of their answers, their `busyElsewhere` is empty, their list of Users
  holds their own calendar's, and the other calendar answers them `404 calendar_not_found`
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 8.1 and 12.1).

## Who takes part

- **`fe-two`**: the throw-away person of the file, `fe-two@example.com`, a User of both seeded
  calendars. They sign in, and the test reads each calendar through their eyes. They never write
  anything.
- **The first calendar's Administrator**: the seeded `admin@example.com`, of "Studio Ada"
  (`CALENDAR` in `frontend/tests/integration/local.ts`). They open the window, book the hour for
  `fe-two`, and read their own calendar's list and Users.
- **The second calendar's Administrator**: the seeded `bruno@example.com`, of "Studio Bruno"
  (`SECOND_CALENDAR`). They only read: the test looks for what they must not find.
- **`alice`, `carla` and `dario`**: three seeded Users, who never sign in here. `alice` is a
  User of both calendars, `carla` of the first only, `dario` of the second only
  ([the gate of a calendar](../concepts.md#the-gate-of-a-calendar)). Test 5 looks for their
  addresses in the two lists of Users.

Every service of a calendar is built with the identifier of the calendar it works in,
`CALENDAR.id` or `SECOND_CALENDAR.id`
([the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys)).
The file writes one thing in the second calendar, the link of `fe-two`; every other write goes to
the first.

## Before the block starts

The file is this one block, so its `beforeAll` is the whole preparation:

1. **The two Administrators sign in** (`signedIn('admin')`, `signedIn('bruno')`).
2. **The day is chosen.** The first calendar's Administrator loads the settings of the first
   calendar (`CalendarSettingsService`) for its time zone. The day is the 19th from today in
   that zone (`DAYS_AHEAD`). Call it `D`. The two seeded calendars have the same time zone, the
   one of the local stack.
3. **What an earlier run left is removed** (the file's `cleanUp()`): first the person
   (`removePerson('fe-two')`), then the windows of the type `fe-two-calendars` and the type
   (`removeFromCalendar()`). After a run that ended well there is nothing to remove. The order
   matters, and "If the block fails halfway" says why.
4. **The person is made**, straight in the local stack and with no invitation
   ([the people of the local stack](../concepts.md#the-people-of-the-local-stack)):
   `createPerson('fe-two')` makes the account, with a permanent password and the three details,
   and writes an accepted link as a User of the first calendar. `putLink(SECOND_CALENDAR.id, …)`
   writes the same link to the second calendar. Each run has a new account, so a new identifier
   ([a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier)).
5. **`fe-two` signs in** (`signIn()`), and the sign-in must succeed (`ok()`).
6. **The first calendar gets two extra hours on `D`.** Its Administrator creates the type
   `fe-two-calendars` ([availability types](../concepts.md#availability-types)), with no
   capacity given, so it holds one person. Then they open a one-off window of that type on `D`,
   **05:00 to 07:00** ([where a window comes from](../concepts.md#where-a-window-comes-from)).
   Both calls must succeed. That gives two one-hour slots, 05:00 and 06:00
   ([windows and slots](../concepts.md#windows-and-slots)).

Nothing is opened in the second calendar. It may still hold hours and appointments of its own on
`D`: the page's seed script (`frontend/scripts/seed-local.mjs`) opens hours there, and the table
is never reset ([one local calendar, shared](../concepts.md#one-local-calendar-shared)). That is
why the checks on the second calendar say what must **not** be there, and never count what is.

The block changes no setting. It relies on the first calendar's settings as it finds them: for
test 2, `D` must lie inside the booking horizon and beyond the minimum notice
([the settings](../concepts.md#the-settings)); with the default values, 56 days and no notice,
it does.

## Test 1: the person's own read

`fe-two` calls `MeService.getMe()`, which sends `GET /me`. `MeService` is built with no calendar:
the route is the person's own. The test checks that the result is a success and that the person
in it has:

- `id`: the identifier `createPerson()` returned, and `email`: `fe-two@example.com`;
- `superuser: false`;
- `calendars`: two entries and no other, in this order: the first calendar, with its identifier,
  the name "Studio Ada" and the role `user`. Then the second, with its identifier, the name
  "Studio Bruno" and the role `user`;
- `invitations`: an empty list.

The order is the server's: `calendars` is sorted by the calendar's name, then by its identifier
(`docs/ARCHITECTURE.md` section 4, "The person"). The page gets from this answer the calendars a
person may open and what the person is in each.

## Test 2: each calendar's own view

`fe-two` loads the day `D` twice, through two `CalendarService` objects: one built with the
first calendar's identifier, one with the second's (the file's helper `dayOf()`). Each sends
`GET /calendars/{calendarId}/view` for its own calendar, and each load must succeed. Nothing is
booked yet. The test checks that:

- each view holds exactly one day;
- in the first calendar, the free slots of `D` hold the two that start at 05:00 and at 06:00.
  The day may hold other slots too, from hours the first calendar opens by itself;
- in the second calendar, no free slot of `D` starts at 05:00;
- in the second calendar, no window of `D` carries the type name `fe-two-calendars`;
- `busyElsewhere` is an empty list in both views: the person has no booked time anywhere.

The times are compared as instants: `toInstant(D, '05:00', zone)` is 05:00 on `D` in the
calendar's time zone.

## Test 3: an hour booked in the first calendar, seen from both

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
    participant A as Administrator of the first
    participant P as fe-two
    participant C1 as First calendar
    participant C2 as Second calendar
    end
    A->>C1: 1 book 05:00
    C1-->>A: 1 the appointment
    P->>C1: 2 load the day
    C1-->>P: 2 own appointment
    P->>C2: 3 load the day
    C2-->>P: 3 one busy time
```

| Number | What it stands for |
|---|---|
| 1 | `AppointmentsService` built with the first calendar: `book({ start, userId })`, 05:00 on `D` for `fe-two`, sent as `POST /calendars/{calendarId}/appointments` |
| 2 | a `CalendarService` built with the first calendar: the view of `D` holds the appointment in `appointments`, and `busyElsewhere` is empty |
| 3 | a `CalendarService` built with the second calendar: the view of `D` holds no appointment, and `busyElsewhere` is the one interval 05:00 to 06:00 |

The numbers are those of the steps below. "First calendar" and "Second calendar" are the routes
of the local API under each calendar's identifier.

### 1. The Administrator books for the person

The first calendar's Administrator books 05:00 on `D` and names the User by `userId`, the
identifier of `fe-two`. No `end` is sent, so the appointment lasts one hour, to 06:00. The
booking must succeed (`ok()`), and the test keeps the appointment's identifier for the rest of
the block.

An Administrator's booking for a User is held to no notice, no horizon and no limit of the
settings (`docs/ARCHITECTURE.md` section 3, the Administrator's row), so the settings cannot
refuse this one. It is held to the person's own time: a person who already had an appointment at
that hour, in either calendar, would be refused with `user_busy`
([busy in another calendar](../concepts.md#busy-in-another-calendar)). `fe-two` has none.

With the appointment, the server writes the person's booked time, an item outside any calendar
([a person's booked times](../concepts.md#a-persons-booked-times)). Step 3 reads it.

### 2. The person looks at the first calendar

`fe-two` loads `D` in the first calendar. The test checks that:

- `appointments` holds exactly one appointment, the one just booked, by its identifier;
- `busyElsewhere` is an empty list.

A User's view lists the User's own appointments only
([`busy` and `appointments`](../concepts.md#busy-and-appointments-in-the-calendar-view)), and
this run's account is new, so the one appointment is the whole list whatever else the day holds.
`busyElsewhere` leaves out the times of the view's own calendar: they are already in
`appointments`.

### 3. The person looks at the second calendar

`fe-two` loads `D` in the second calendar. The test checks that:

- `busyElsewhere` is exactly one interval, `{ start, end }`, from 05:00 to 06:00 on `D`, and
  nothing more in it: no identifier, no calendar, no type;
- `appointments` is an empty list: the appointment is not the second calendar's, and `fe-two`
  has none there.

So the same hour reaches the person in two shapes: an appointment in the calendar where it was
booked, a bare time in the other. The server reads those times by the identifier in the caller's
token, never by anything in the request (`docs/ARCHITECTURE.md` section 4, the bullet on
`busyElsewhere` under `CalendarView`). It also offers the person no slot over such a time; the
test does not look at that, since the second calendar has no window of the test's at that hour.

## Test 4: the second calendar's Administrator learns nothing

The appointment of test 3 is still booked. The test reads four lists and one view. Each list is
`AppointmentsService.list({ from: D, to: D })` (the file's helper `booked()`), which sends
`GET /calendars/{calendarId}/appointments`; with no `status` given, the service asks for the
booked ones. The server answers an Administrator every such appointment of the calendar, and a
User their own.

The test checks that:

- the view of `D` the second calendar's Administrator loads in the second calendar has an empty
  `busyElsewhere`;
- that view's `appointments` do not hold the appointment's identifier;
- the second calendar's list, read by its Administrator, does not hold it;
- the second calendar's list, read by `fe-two`, does not hold it;
- the first calendar's list, read by its own Administrator, holds it. That list may hold other
  appointments of `D` too;
- the first calendar's list, read by `fe-two`, is exactly that one appointment.

An Administrator's `busyElsewhere` is always empty: the server does not read anybody's booked
times for an Administrator's view
([busy in another calendar](../concepts.md#busy-in-another-calendar)). So the second calendar's
Administrator cannot tell from any of these answers that one of their Users is taken at 05:00,
nor that the User has another calendar (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12.1).

## Test 5: each Administrator's list of Users

Each Administrator calls `UsersService.listUsers()` on a service built with their own calendar
(the file's helper `addresses()`), which sends `GET /calendars/{calendarId}/users`. The helper
keeps the e-mail address of each person in the answer. The test checks that:

- the first calendar's list holds `fe-two@example.com`, `alice@example.com` and
  `carla@example.com`, and does not hold `dario@example.com`;
- the second calendar's list holds `fe-two@example.com`, `alice@example.com` and
  `dario@example.com`, and does not hold `carla@example.com`.

Each list may hold other people: the route answers every link of the calendar with the role
`user`, whatever its state (`docs/ARCHITECTURE.md` section 4, "The Users of a calendar"), and
other journeys leave theirs. A person of both calendars, `fe-two` or `alice`, is in both lists,
and nothing in a list says that they are in the other.

## Test 6: the other calendar answers `calendar_not_found`

Two calls go to a calendar that is not the caller's:

- the first calendar's Administrator asks for the Users of the **second** calendar
  (`UsersService` built with `SECOND_CALENDAR.id`, `listUsers()`);
- the second calendar's Administrator loads `D` in the **first** calendar (`CalendarService`
  built with `CALENDAR.id`, `load(D, D)`).

The test checks that each result is a failure with the reason `calendar_not_found`, and that
each Administrator's `SessionStore` still holds a session afterwards (`current()` is not `null`).

A person with no link to a calendar is answered `404 calendar_not_found` by every route of it,
the very answer of a calendar that does not exist
([the gate of a calendar](../concepts.md#the-gate-of-a-calendar);
`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 8.1). The request leaves and the API decides: a
service cannot know whose a calendar is. An answer of the API clears the session when it rejects
the token itself (`session_rejected` in `frontend/src/services/api.ts`); a `404` with an error
code is an ordinary failure, and the person stays signed in.

## What the block leaves

The block's `afterAll` runs `cleanUp()` again, then clears the three session stores, which stops
their timers.

- **The person is gone.** `removePerson('fe-two')` removes them from each seeded calendar, as
  that calendar's Administrator, through `DELETE /calendars/{calendarId}/users/{userId}`
  ([removing a User, and leaving](../concepts.md#removing-a-user-and-leaving)): the first
  calendar first, which cancels the appointment and deletes the link. Then the second, whose
  link is the person's last, so the same request ends the account
  ([an account with no link](../concepts.md#an-account-with-no-link)).
- **The window and the type are gone**: `removeFromCalendar()` deletes the one-off windows of
  the type `fe-two-calendars` it finds from `D` − 7 to `D` + 7 in the first calendar, then the
  type.
- **History stays** in the local `calendar` table, in the first calendar:

  | Time | User | Booked by | `cancelReason` |
  |---|---|---|---|
  | 05:00–06:00 on `D` | `fe-two` (this run's identifier) | the first calendar's Administrator | `user_removed` |

  with its `appointment.booked` and `appointment.cancelled` events
  ([the event log](../concepts.md#the-event-log)). The person's booked time goes with the
  cancellation. Nothing of the block stays in the second calendar.

A second run on the same day finds the same two free hours: a cancelled appointment keeps no
slot busy.

## If the block fails halfway

- **A failed check skips the rest of its own test.** The later tests still run. Tests 1, 2, 5
  and 6 need nothing from another test. Test 4 needs the appointment of test 3: when the booking
  of test 3 fails, no identifier is kept, and test 4 fails at its check on the first calendar's
  list.
- **`afterAll` runs `cleanUp()` whatever the tests did**, and the next run's `beforeAll` runs it
  again before it makes anything, so a run that was killed is cleaned up by the next one.
- **Why the person goes first.** While the appointment is booked, its window cannot be deleted
  (`availability_conflict`,
  [booked appointments keep their window](../concepts.md#booked-appointments-keep-their-window)),
  and the type cannot be deleted while a window or a booked appointment uses it (`type_in_use`,
  [availability types](../concepts.md#availability-types)). Removing the person cancels the
  appointment; then the window can go, then the type.
- **How the person is removed.** `removePerson()` finds the account by its address. With no
  account it does nothing. Otherwise it calls the removal route in each of the two seeded
  calendars and accepts `user_not_found` from a calendar the person has no link to. An account
  that is still there afterwards, because it had no link at all, is deleted at cognito-local.
- **What `removeFromCalendar()` looks at.** It works in the first calendar alone, and only when a
  type named `fe-two-calendars` exists. It looks at the 31 days from today, since an earlier,
  interrupted run had an earlier `D`, and deletes only one-off windows of that type. Every
  call must succeed (`ok()`).

What stays is history: the cancelled appointment and its events.

## Where in the code

The services, each with the method the block calls, the stream its result arrives on and the
route:

| Service (in `frontend/src/services/`) | Method | Stream | Route |
|---|---|---|---|
| `MeService` (`me.service.ts`) | `getMe()` | `meResult$` | `GET /me` |
| `CalendarService` (`calendar.service.ts`) | `load(from, to)` | `calendarResult$` | `GET /calendars/{calendarId}/view` |
| `AppointmentsService` (`appointments.service.ts`) | `book(booking)` | `bookResult$` | `POST /calendars/{calendarId}/appointments` |
| | `list(query)` | `appointmentsResult$` | `GET /calendars/{calendarId}/appointments` |
| `UsersService` (`users.service.ts`) | `listUsers()` | `listUsersResult$` | `GET /calendars/{calendarId}/users` |
| `CalendarSettingsService` (`calendar-settings.service.ts`) | `load()` | `settingsResult$` | `GET /calendars/{calendarId}/settings` |
| `AvailabilityTypesService` (`availability-types.service.ts`) | `load()` | `typesResult$` | `GET /calendars/{calendarId}/types` |
| | `create(name)` | `createResult$` | `POST /calendars/{calendarId}/types` |
| | `remove(typeId)` | `removeResult$` | `DELETE /calendars/{calendarId}/types/{typeId}` |
| `AvailabilityRulesService` (`availability-rules.service.ts`) | `createWindow(window)` | `createWindowResult$` | `POST /calendars/{calendarId}/windows` |
| | `deleteWindow(windowId)` | `deleteWindowResult$` | `DELETE /calendars/{calendarId}/windows/{windowId}` |

| What | Where |
|---|---|
| The path of a calendar's route | `calendarPath()` in `frontend/src/services/api.ts` |
| The view's type | `CalendarView` in `shared/src/calendar/types.ts`, with `busyElsewhere` |
| The helpers of the file | `ok()`, `dayOf()`, `booked()`, `addresses()`, `removeFromCalendar()`, `cleanUp()` |
| The helpers of `frontend/tests/integration/local.ts` | `createPerson()`, `putLink()`, `removePerson()`, `signedIn()`, `signIn()`, `current()`, `outcome()`, `addressOf()` |
| Constants | in the test file: `PERSON` (`fe-two`), `EMAIL`, `TYPE` (`fe-two-calendars`), `DAYS_AHEAD` (19), `ONLY_FIRST` (`carla@example.com`), `ONLY_SECOND` (`dario@example.com`); in `local.ts`: `API`, `CALENDAR` ("Studio Ada"), `SECOND_CALENDAR` ("Studio Bruno"), `ADDRESSES` |
| The server's side | the gate `enterCalendar()` in `backend/src/lib/access.ts`; the view in `backend/src/handlers/getCalendar.ts`, which reads the person's booked times with `readPersonBusy()` of `backend/src/lib/calendarDb.ts` for a User only |
