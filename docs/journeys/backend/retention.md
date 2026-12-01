# The "retention" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/retention.test.ts` |
| `describe` | `the retention: what is old enough is deleted, the rest stays` |
| Tests | 1. "1. an appointment is booked, and copies of it are written at old dates: the list holds the old ones as any other appointment"<br>2. "2. the retention runs: the appointments before the cut are gone from the list and from the table, with their pointers and the booked time; the one at the cut and the young one are there"<br>3. "3. the calendar events: the one written more than 60 days ago is gone, the one written less than 60 days ago and the booking’s own are there"<br>4. "4. a second run deletes nothing of this calendar: the appointments and the events are as the first run left them" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT` and the functions' invoke on port 3001 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[the `calendar` table and its items](../concepts.md#the-calendar-table-and-its-items),
[the appointment item](../concepts.md#the-appointment-item),
[why a pointer item](../concepts.md#why-a-pointer-item),
[a person's booked times](../concepts.md#a-persons-booked-times),
[the event log](../concepts.md#the-event-log).

## What this block proves

The application does not keep what it stores about people for ever
(`docs/GDPR_ANALYSIS.md` section 6, G2; `docs/ARCHITECTURE.md` section 4, "Retention"): an
appointment is deleted 24 months after its day, a calendar event 60 days after it was written.
The block proves that the function that does it, `retention`, deletes exactly what is old
enough, with everything that belongs to it, and leaves the rest, the item at the very edge
included.

## Who takes part

- **The Administrator** of the first seeded calendar ("Studio Ada"): opens a type and a window,
  books, and reads the list of appointments.
- **alice**, a seeded User of that calendar: the person every appointment of the block is for.
- **The retention**, the function `RetentionFunction`: it has no route. In the cloud a timer
  starts it once a day; here the helper `runRetention()` of `setup.ts` starts it through the
  functions' invoke, as `npm run retention:run -w backend` does, and waits for its answer.

## Before the block starts

The file's `beforeAll` signs the Administrator in, reads alice's identifier and calls
`cleanUp()`, which takes away what an interrupted run may have left (see "What the block
leaves"). The file empties no table.

Three moments matter, all worked out from the clock when the file starts:

| Name | When | Why |
|---|---|---|
| the young day | 53 days from today, 04:00 in Rome | an hour at which no other file opens anything |
| the cut | the midnight in Rome that starts the day 24 months before today (`retentionCuts` of `shared/src/retention.ts`) | an appointment that starts before it is old enough |
| 60 days ago | the run's moment less 60 days | an event written before it is old enough |

## Test 1: old appointments, written by hand

No route books in the past, so the old appointments cannot be made through the API.

1. The Administrator creates the type "Retention journey visit", opens a window from 04:00 to
   05:00 on the young day and books alice there. This is **the young appointment**.
2. The test reads from the table what the booking stored: the appointment's item, its pointer,
   alice's booked time and the event of the booking.
3. It writes copies of them, straight in DynamoDB Local, each under a fixed identifier of this
   file and at another start. Every attribute that held the start, the end, the date or the
   identifier is changed to match.

| Copy | Starts | Status | Items written |
|---|---|---|---|
| old, booked | one hour before the cut | `booked` | appointment, pointer, booked time |
| old, cancelled | 366 days before the cut | `cancelled` | appointment, pointer |
| first kept | at the cut itself | `booked` | appointment, pointer, booked time |

4. It writes two copies of the event: one written 61 days ago, one 59 days ago.

The test checks that:

- the type, the window and the booking each answer `201`;
- the Administrator's list (`GET /calendars/{calendarId}/appointments` with `status=all`), asked
  for the day of each of the four appointments, holds that appointment: the copies are
  appointments like any other.

## Test 2: the run, and the appointments

The test starts the retention and waits for its answer.

The test checks that:

- the answer's `outcome` is `done`, with at least two appointments and at least one event
  deleted ("at least": the function goes through every active calendar of the local stack);
- the list no longer holds the two old appointments, and still holds the first kept one and the
  young one.

In the table, the test checks that:

- the items of the two old appointments are gone, and so are their pointers;
- the items and the pointers of the first kept one and of the young one are there;
- alice's booked times no longer hold the hour of the old booked appointment, and still hold
  the two others: a person does not stay busy at the time of an appointment that is gone.

The first kept appointment starts exactly at the cut: the rule is "before the cut", so an
appointment of the first day that is kept stays until the next day's run.

## Test 3: the events

A short test, on the table alone: among the events of the calendar, the one written 61 days
ago is gone, the one written 59 days ago is there, and so is the event of the young
appointment's booking.

## Test 4: a second run

The test reads the calendar's appointments, its events and alice's booked times, starts the
retention again and reads them again. It checks that the answer is `done` with nothing
deleted, and that the three readings are the same as before: a run that finds nothing old
writes nothing.

## What the block leaves

Nothing. The file's `afterAll` calls `cleanUp()` again: `removeTypesAndTheirs` cancels the
young appointment and deletes the window and the type through the API; the items written by
hand that the retention kept (the first kept appointment with its pointer and booked time, the
event of 59 days ago) are deleted straight in the table, found by this file's fixed
identifiers. The cancelled young appointment stays, as any cancelled appointment does.

## If the block fails halfway

Run the file again: its `beforeAll` calls the same `cleanUp()` first. Because the copies have
fixed identifiers, a run of another day, whose cut is a day later, still finds and deletes the
copies of the day before.

## Where in the code

- The function: `backend/src/handlers/retention.ts`; the page it deletes at a time:
  `deleteOldPage` in `backend/src/lib/calendarDb.ts`; the cut: `retentionCuts` in
  `shared/src/retention.ts`.
- Its timer, role and alarm: `RetentionSchedule`, `RetentionRole` and `RetentionErrorsAlarm`
  in `backend/template.yaml`.
- The helper that starts it: `runRetention()` in `backend/tests/integration/setup.ts`.
