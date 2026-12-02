# The "a proposal over two calendars (5.4, 5.5)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/assistant.test.ts` |
| `describe` | `a proposal over two calendars (5.4, 5.5)` |
| Tests | 1. "two bookings in one answer, one in each calendar: one proposal holds both, each after the name of its calendar, and nothing is booked"<br>2. "confirm makes both, each in its own calendar, and Claude is given one result for each"<br>3. "each calendar's own route shows its one appointment, booked by the User themself"<br>4. "a second proposal over both waits, and the person stops being of the second calendar before they confirm: that change is refused as for a calendar that does not exist, and the other is made"<br>5. "Claude is given the appointment booked in the first calendar and, for the second, the answer of a calendar that does not exist"<br>6. "the first calendar holds the two appointments, and the second only the one booked while the person was its User" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake Claude on port 9230 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[the calendar in the path](../concepts.md#the-calendar-in-the-path),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[a person's booked times](../concepts.md#a-persons-booked-times),
[availability types](../concepts.md#availability-types),
[where a window comes from](../concepts.md#where-a-window-comes-from),
[windows and slots](../concepts.md#windows-and-slots),
[the life of an appointment](../concepts.md#the-life-of-an-appointment),
[busy in another calendar](../concepts.md#busy-in-another-calendar),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving),
[the assistant in the journeys](../concepts.md#the-assistant-in-the-journeys),
[the fake Claude](../concepts.md#the-fake-claude),
[the language of a conversation](../concepts.md#the-language-of-a-conversation),
[steps, `continue` and the tools](../concepts.md#steps-continue-and-the-tools),
[a proposal, and its two buttons](../concepts.md#a-proposal-and-its-two-buttons),
[several calendars in one conversation](../concepts.md#several-calendars-in-one-conversation),
[the `assistant` table](../concepts.md#the-assistant-table).

## What this block proves

- One proposal may hold changes in several calendars. Each change is worded after the name of
  its calendar, in the server's own words, so the person sees which calendar a change is for
  before they confirm (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1, the row "A proposal";
  `docs/CONVERSATIONAL_ARCHITECTURE.md` section 5.5).
- At the confirmation each change runs through the route of its own calendar and has its own
  outcome (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 5.4).
- That route asks the gate again at the confirmation. A calendar that is no longer the person's
  is answered `calendar_not_found`, as a calendar that does not exist: that change is refused,
  and the change in the other calendar is made all the same
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1, the rows "The other tools" and "A
  proposal").

## Who takes part

- **`chat-two`**: a throw-away person, a User of both calendars for the first three tests. In
  test 4 the test deletes their link to the second calendar.
- **The Administrator of the first calendar** (`admin@example.com`, `admin` on this page) and
  **the Administrator of the second** (`bruno@example.com`, `bruno` on this page): each prepares
  and removes the piece of their own calendar the block books in. `bruno` also lists the
  appointments of the second calendar, in tests 3 and 6.
- **The fake Claude**: for each of the block's two sentences it first asks, in one answer, for
  `book_appointment` twice, once with the `calendarId` of the first calendar and once with that
  of the second; then it answers with the last result of a tool it was given, word for word.

## Before the block starts

The file's `beforeAll` signs in `admin` and `bruno` and removes what an interrupted run left: in
the first calendar under each name of `JOURNEY_TYPES`, in the second under each name of
`SECOND_CALENDAR_TYPES` (`removeFromCalendar()`). The block's type name,
`assistant two calendars journey`, is in both lists. The block's `beforeAll`:

1. works out **the day** (`saturdayOfJourney(14)`): the first Saturday on or after the date 14
   days after today's date in the calendar's time zone. It is the day the fake asks to book on,
   `{{saturday+14}}` in its script, counted from the date the server tells Claude. The two agree
   unless local midnight falls between the `beforeAll` and a message. A Saturday, because the
   block's hours run to 08:00 and the calendar's own journeys
   (`backend/tests/integration/calendar.test.ts`) leave weekly patterns of the first calendar
   on the working days, among them Monday 07:00–08:00 and Wednesday 07:00–12:00: on such a day
   the window would overlap one and be refused;
2. makes `chat-two` again, an accepted User of the first calendar, and signs them in
   (`newUser()`); then writes their link to the second calendar straight in the table, accepted,
   of the role `user` (`putLink()`);
3. removes what its own earlier run may have left, in each calendar as that calendar's
   Administrator (`removeFromCalendar()`);
4. creates the type and, on the day, a one-off window 04:00–08:00 of that type, in each calendar
   as its Administrator (`openWindow()`), and checks `201` for each.

Each calendar now has four free slots of one hour on the day. The fake asks for four different
hours, since a person holds one place at a time over all their calendars:

| Hour | The first calendar, "Studio Ada" | The second calendar, "Studio Bruno" |
|---|---|---|
| 04:00–05:00 | asked for in test 1 | |
| 05:00–06:00 | | asked for in test 1 |
| 06:00–07:00 | asked for in test 4 | |
| 07:00–08:00 | | asked for in test 4 |

## Test 1: two bookings, one proposal

`chat-two` sends `fake: book me a slot in each of my calendars` with `POST /assistant/messages`.

1. There is no conversation yet, so the server asks the language: English. Then it asks Claude
   for the step. The fake answers with two requests for `book_appointment`: the first calendar
   at 04:00, the second at 05:00.
2. The server books nothing. For each request it checks that the calendar named is one of the
   person's (`checkRequest()`): it reads the person's calendars through the code of `GET /me`,
   once for the step. Then it reads the facts through the code of
   `GET /calendars/{calendarId}/view` for that calendar, as `chat-two`: the free slot at the hour
   asked for, its end, the name of its type (`freeSlotAt()`).
3. It words each booking with the fixed text, and puts the name of the calendar before it
   (`inCalendar` of the shared texts). The name is the one `GET /me` answered, never a text of
   Claude's. It saves one proposal with the two changes.

The test checks:

- `200`, `status` `awaiting_confirmation`, `activity` `null`;
- the proposal (`proposalAs()`): a `proposalId` that is a ULID, `question` "Make these 2
  changes?", `confirmLabel` "Confirm", `declineLabel` "Don't", and two actions, each with
  `outcome` and `error` `null`. The first `summary` is the booking of the day from 04:00 to 05:00
  after the first calendar's name (`inAda()`), the second the booking from 05:00 to 06:00 after
  the second calendar's name (`inBrunos()`), both of the type
  `assistant two calendars journey`. The test builds them with the functions of `shared/` the
  server uses, so it checks the facts in them;
- the wording itself, once: the first summary starts
  `In the calendar "Studio Ada": Book an appointment on `, the second
  `In the calendar "Studio Bruno": Book an appointment on `;
- `chat-two` has no booked appointment in the first calendar and none in the second
  (`appointmentsOf()`, on each calendar).

The test keeps the `proposalId`.

## Test 2: confirm makes both

`chat-two` calls `POST /assistant/proposals/{proposalId}/confirm`. The server takes the
proposal, then runs the two changes in order: each by calling the code of
`POST /calendars/{calendarId}/appointments` with the path of its own calendar, as `chat-two`. It
saves the two outcomes and the two results in one entry, then asks Claude for the closing words.

The test checks:

- `200`, `status` `idle`;
- the same proposal, same id, question, labels and summaries, both actions now with `outcome`
  `done` and `error` `null`.

In the table, the test checks that the conversation holds exactly two results of tools
(`storedToolResults()`), in the order Claude asked: each has `outcome` `done` and an
`appointment` of the day and the type, `status` `booked`, the first from `04:00` to `05:00`, the
second from `05:00` to `06:00`.

## Test 3: each calendar's own route

No call to the assistant. The test checks:

- `GET /calendars/{calendarId}/appointments?upcoming=true` on the first calendar, as `chat-two`:
  exactly one appointment, of the block's type, `booked`, with `createdBy` the identifier of
  `chat-two` and the role `user`;
- the same route on the second calendar, as `chat-two`: the same;
- the second calendar's appointments of the day, listed by `bruno` (`bookedInSecond()`: the
  booked ones of the block's type, each as its local start and its `createdBy`): exactly one, at
  `05:00`, made by `chat-two` as a `user`.

`chat-two` is a new account, so each of their lists holds only what this block booked.

## Test 4: no longer of the second calendar at Confirm

1. `chat-two` sends `fake: book me a later slot in each of my calendars`. The fake asks for
   `book_appointment` twice: the first calendar at 06:00, the second at 07:00. Both hours are
   free for the person: in the view of each calendar, the hour they hold in the other one is a
   time they are busy elsewhere, and neither request asks for it. The server saves a second
   proposal.
2. The test deletes the link of `chat-two` to the second calendar, both items, straight in the
   table (`removeLink()`). No route is called.
3. `chat-two` confirms. The server runs the two changes in order. The booking route of the
   first calendar answers `201`. The booking route of the second calendar asks its gate, finds
   no link and answers `404 calendar_not_found`: the server stores that change as `refused`
   with the route's code, and still asks Claude for the closing words.

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    autonumber
    box rgb(250, 250, 247)
        actor U as chat-two
        participant T as the test
        participant S as the assistant's routes
        participant A as first calendar
        participant B as second calendar
        participant C as fake Claude
    end

    U->>S: POST …/messages
    S->>C: the conversation
    C-->>S: two bookings asked
    S->>A: GET …/view, as chat-two
    S->>B: GET …/view, as chat-two
    S-->>U: 200, one proposal, two changes
    T->>B: the link deleted in the table
    U->>S: POST …/confirm
    S->>A: POST …/appointments
    A-->>S: 201 the appointment
    S->>B: POST …/appointments
    B-->>S: 404 calendar_not_found
    S->>C: the conversation, two results
    C-->>S: the closing words
    S-->>U: 200, done and refused
```

Before arrow 4 the server reads the person's calendars through the code of `GET /me`; the
diagram leaves that read out. Arrow 7 is not a request: the test writes to the `calendar` table.

The test checks:

- for the message: `200`, `status` `awaiting_confirmation`, and the proposal with the two
  summaries, 06:00 to 07:00 after the first calendar's name and 07:00 to 08:00 after the
  second's, both waiting;
- for the confirmation: `200`, `status` `idle`, and the same proposal, same id: the first
  action with `outcome` `done` and `error` `null`, the second with `outcome` `refused` and
  `error` `calendar_not_found`;
- exactly one new message, from `assistant`. The test does not read its text.

The summary of the refused change still names "Studio Bruno": the proposal was made while the
calendar was the person's, and it is shown as it was made.

## Test 5: what Claude was given

No call to the API. In the table, the test checks that the conversation now holds four results
of tools (`storedToolResults()`), and that:

- the third has `outcome` `done` and an `appointment` of the day and the type, from `06:00` to
  `07:00`, `status` `booked`;
- the fourth is exactly `{ error: "calendar_not_found", message: "No calendar with this
  identifier" }` (`NO_CALENDAR`): the code and the sentence of the gate, and nothing of the
  calendar.

The first two are those of test 2.

## Test 6: the two calendars at the end

No call to the assistant. The test checks:

- the booked appointments of `chat-two` in the first calendar (`appointmentsOf()`), by their
  local start: `04:00` and `06:00`, in that order;
- the second calendar's booked appointments of the block's type on the day, as `bruno` lists
  them: still the one at `05:00`, made by `chat-two`. Nothing was booked at 07:00;
- `GET /calendars/{calendarId}/appointments?upcoming=true` on the second calendar, as
  `chat-two`: exactly `404` with the body `NO_CALENDAR`.

The appointment at 05:00 stays booked: deleting a link straight in the table cancels nothing,
unlike the route that removes a User
([removing a User, and leaving](../concepts.md#removing-a-user-and-leaving)).

## What the block leaves

The `afterAll` cancels the booked appointments of the block's type, then deletes the window and
the type, in each calendar as its Administrator (`removeFromCalendar()`); then it removes
`chat-two` from the local stack: the link to the first calendar and the account
(`removePersonIfPresent()`).

| In the `calendar` table | State |
|---|---|
| the first calendar, the day, 04:00–05:00 and 06:00–07:00 | `cancelled`, booked by `chat-two`, cancelled by `admin` in the `afterAll` |
| the second calendar, the day, 05:00–06:00 | `cancelled`, booked by `chat-two`, cancelled by `bruno` in the `afterAll` |
| events | three for the bookings, three for the cancellations, each in its calendar |
| the booked times of `chat-two` | none: each cancellation deletes its own |
| the windows and the types | deleted for good, in both calendars |
| the links of `chat-two` | none |

In the `assistant` table the items of `chat-two` stay, under a `sub` no account has any more: a
`META` with the conversation open and its second proposal settled, the entries of the two
exchanges, and one item of daily use with `messages` 2.

## If the block fails halfway

- The `beforeAll` fails, and every test with it, when a window cannot be created: something
  else already opens hours between 04:00 and 08:00 on the day, in either calendar. The failure
  names the error code the route answered, `availability_overlap` for such hours. The blocks
  that change the hours of `{{saturday+12}}` and `{{saturday+19}}` often fall on the same
  Saturday and open 04:00–07:00 on it; each removes its own hours at its end, but a run stopped
  before that leaves them, and this block then fails until the local tables are fresh
  (`local:down`, `local:up`).
- The tests build on one another: test 2 needs the proposal of test 1, test 3 the confirmation
  of test 2; tests 5 and 6 need test 4. A failed test does not stop the block: the later ones
  still run. Test 4 also needs test 2: without the two appointments of test 2 its proposal is
  still made, but the counts of tests 5 and 6 no longer hold.
- When test 4 fails before `removeLink()`, the link to the second calendar stays, and test 6
  then finds `200` where it expects `404`. The `afterAll` removes the link with the person.
- The `afterAll` runs whatever happened. If the run is stopped before it, the next run removes
  the booked appointments, the windows and the types first, in the file's `beforeAll` and again
  in the block's, in both calendars, on every day from today to 28 days ahead; and `newUser()`
  removes `chat-two` and their links before making them again.
- `chat-two` is removed with `removePersonIfPresent()`, straight in the local stack: nothing is
  cancelled by it. The cancellations are the Administrators', in `removeFromCalendar()`.

## Where in the code

| What | Where |
|---|---|
| The routes | `POST /assistant/messages`: `backend/src/handlers/sendAssistantMessage.ts`; `POST /assistant/proposals/{proposalId}/confirm`: `backend/src/handlers/confirmProposal.ts` |
| The calendar a request names | `checkRequest()` in `backend/src/assistant/tools/run.ts`; the person's calendars, read once for a step: `calendarsOf()` in `backend/src/assistant/tools/listMyCalendars.ts`, through `backend/src/handlers/getMe.ts` |
| Several changes, one proposal | `runStep()` in `backend/src/assistant/exchange.ts`, with `proposeChange()` of `backend/src/assistant/tools/run.ts`; the places of one answer, a slot by its calendar and a person by their time: `Places` in `backend/src/assistant/exchange.ts` |
| The tool | `backend/src/assistant/tools/bookAppointment.ts`; the free slot: `freeSlotAt()` in `backend/src/assistant/tools/facts.ts`; the path with its calendar: `calendarCall()` in `backend/src/assistant/tools/calendarPath.ts` |
| The summaries and the question | `changes.bookAppointment`, `inCalendar` and `proposalQuestion` in `shared/src/assistant/texts.en.ts` |
| The confirmation | `confirmProposal()` in `backend/src/assistant/confirm.ts`: each change in order, through the handler of its route, with its own outcome; the calendar of a stored change: `ProposedChange` in `backend/src/assistant/proposal.ts` |
| The gate at the confirmation | `enterCalendar()` in `backend/src/lib/access.ts`, called by `backend/src/handlers/bookAppointment.ts` |
| What Claude is told | `settlement()` in `backend/src/assistant/proposal.ts`; the refusal: `refusalForModel()` in `backend/src/assistant/tools/result.ts` |
| The fake's answers | the two sentences, `tool-book-both-calendars-day14`, `tool-book-both-calendars-day14-later` and `text-last-tool-result` in `backend/tests/integration/fake-claude/answers.json` |
| Making the person | no route: `createPerson()`, `putLink()` and `removeLink()` of `backend/tests/integration/setup.ts`, straight in cognito-local and in the `calendar` table |
| Preparing the calendars | `POST /calendars/{calendarId}/types`, `POST /calendars/{calendarId}/windows`, and the routes `removeFromCalendar()` calls, on each calendar as its Administrator |
| Test helpers | in the file: `newUser()`, `say()`, `confirm()`, `appointmentsOf()`, `proposalAs()`, `inAda()`, `inBrunos()`, `storedToolResults()`, `saturdayOfJourney()`, `dayOfCalendar()`, `openWindow()`, `removeFromCalendar()`, and the block's `booking()` and `bookedInSecond()`; in `backend/tests/integration/setup.ts`: `api()`, `calendarPath()`, `signIn()`, `subOf()`, `storedEntries()`, `removePersonIfPresent()` |
| Constants | the block's `TYPE` and `USER`; `ADA`, `BRUNOS`, `NO_CALENDAR`, `JOURNEY_TYPES`, `SECOND_CALENDAR_TYPES`; `FIRST_CALENDAR` and `SECOND_CALENDAR` of `backend/tests/integration/setup.ts` |
