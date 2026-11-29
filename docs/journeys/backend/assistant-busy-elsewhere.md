# The "busy in another calendar, and a conversation in Italian (3, 5.5)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/assistant.test.ts` |
| `describe` | `busy in another calendar, and a conversation in Italian (3, 5.5)` |
| Tests | 1. "asked in Italian what is free in the first calendar: the conversation is Italian, and the day gives the time the person is busy elsewhere as two times and nothing else"<br>2. "asked to book the busy time: refused before any proposal, user_busy, with the words that the appointment is in another of their calendars and no calendar named"<br>3. "asked to book the free hour: the proposal is in Italian, the change after the name of its calendar, and \"Non lo faccia\" changes nothing"<br>4. "nothing Claude was sent in that conversation tells where the person is busy"<br>5. "the Administrator of the first calendar books that User at the busy time: the proposal is made, since the Administrator is shown no time of another calendar"<br>6. "confirm: the calendar refuses, user_busy, and neither the proposal nor what Claude is given names a place" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake Claude on port 9230 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the calendar in the path](../concepts.md#the-calendar-in-the-path),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[a person's booked times](../concepts.md#a-persons-booked-times),
[availability types](../concepts.md#availability-types),
[where a window comes from](../concepts.md#where-a-window-comes-from),
[windows and slots](../concepts.md#windows-and-slots),
[`busy` and `appointments` in the calendar view](../concepts.md#busy-and-appointments-in-the-calendar-view),
[busy in another calendar](../concepts.md#busy-in-another-calendar),
[the assistant in the journeys](../concepts.md#the-assistant-in-the-journeys),
[the fake Claude](../concepts.md#the-fake-claude),
[the language of a conversation](../concepts.md#the-language-of-a-conversation),
[steps, `continue` and the tools](../concepts.md#steps-continue-and-the-tools),
[a proposal, and its two buttons](../concepts.md#a-proposal-and-its-two-buttons),
[the Administrator's tools](../concepts.md#the-administrators-tools),
[several calendars in one conversation](../concepts.md#several-calendars-in-one-conversation),
[the Administrator's conversation in the journeys](../concepts.md#the-administrators-conversation-in-the-journeys),
[the `assistant` table](../concepts.md#the-assistant-table).

## What this block proves

- A person holds one place at a time over all their calendars
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 6.2 and decision K4). For a User, `get_calendar`
  gives the times they are busy in their other calendars as two times and nothing else, and a
  booking at such a time is refused before any proposal
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1, the row "Busy elsewhere").
- For an Administrator booking a User who is busy in a calendar the Administrator does not
  hold, the refusal is `user_busy` with no place: it comes from the calendar's own route at the
  confirmation, and neither the person nor Claude is told where (the same row;
  `docs/SHARED_CALENDAR_SPEC.md` R-BOOK-12).
- The fixed texts of a proposal exist in Italian too: the question, the two labels, the
  change's sentence after the name of its calendar, and the notice after a decline
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1, the row "The fixed sentences";
  `docs/CONVERSATIONAL_ARCHITECTURE.md` sections 4.2 and 5.5).

## Who takes part

- **`chat-altrove`**: a throw-away person, a User of both calendars, named "Throw Away
  chat-altrove". They hold an appointment at 05:00 in the second calendar, and talk to the
  assistant in Italian in tests 1 to 3.
- **The Administrator of the first calendar** (`admin@example.com`, `admin` on this page):
  prepares the first calendar, and in tests 5 and 6 asks the assistant, in English, to book
  `chat-altrove` at 05:00. `admin` holds no link to the second calendar.
- **The Administrator of the second calendar** (`bruno@example.com`, `bruno` on this page):
  prepares and removes the piece of the second calendar the block uses.
- **The fake Claude**. Its three Italian sentences start with `finto:`, and the language
  question is scripted to answer Italian for each of them. Each sentence gets one request for a
  tool on the first calendar, then the last result of a tool, word for word. For the
  Administrator's English sentence it asks for `list_users`, then for `book_appointment` with
  the `userId` of the User named "Throw Away chat-altrove" in that list, then gives the last
  result.

## Before the block starts

The file's `beforeAll` signs in `admin` and `bruno` and removes what an interrupted run left, in
the first calendar under each name of `JOURNEY_TYPES` and in the second under each name of
`SECOND_CALENDAR_TYPES`; the block's type name, `assistant elsewhere journey`, is in both lists.
The block's `beforeAll`:

1. works out **the day** (`dayOfJourney(15)`): 15 days after today's date in the calendar's time
   zone, the day the fake names `{{date+15}}`. The two agree unless local midnight falls between
   the `beforeAll` and a message;
2. makes `chat-altrove` again, an accepted User of the first calendar, and signs them in
   (`newUser()`); then writes their accepted link to the second calendar straight in the table
   (`putLink()`);
3. removes what its own earlier run may have left, in each calendar as its Administrator
   (`removeFromCalendar()`);
4. creates the type and a one-off window 05:00–07:00 on the day, in each calendar as its
   Administrator (`openWindow()`);
5. books, as `chat-altrove` and without the assistant, the first free slot of the block's type
   in the second calendar: 05:00–06:00 (`bookSlots()`, through
   `POST /calendars/{calendarId}/appointments` on the second calendar, `201`). The test keeps
   that appointment as `elsewhere`;
6. deletes the Administrator's items of daily use (`forgetDailyUse()`) and ends their
   conversation.

The day, as the block starts:

| Hour | The first calendar | The second calendar |
|---|---|---|
| 05:00–06:00 | open, nobody booked | booked by `chat-altrove` |
| 06:00–07:00 | open, nobody booked | open, nobody booked |

Three things would tell where `chat-altrove` is busy: the second calendar's name, "Studio
Bruno"; its identifier; and the id of the appointment `elsewhere`. The block's helper
`tellsWhere()` gives those of the three that a text holds, and the tests expect none.

## Test 1: what is free, asked in Italian

`chat-altrove` sends `finto: cosa è libero nel primo calendario il giorno del viaggio?`.

1. `POST /assistant/messages`. There is no conversation yet, so the server asks the language:
   Italian. Then the fake asks for `get_calendar` on the first calendar, for the day. The server
   runs the read as `chat-altrove`, through the code of `GET /calendars/{calendarId}/view`. For
   a User that view carries `busyElsewhere`, the person's booked times in their other calendars,
   and offers no slot over them. The tool gives Claude those of each day as wall-clock times.
2. `POST /assistant/continue`. The fake answers with the result it was given.

The test checks:

- for the message: `200`, `language` `it`, `status` `working`, `activity` "Sto guardando il
  calendario…", `proposal` `null`;
- for the continue: `200`, and, in the day of the journey as Claude was given it:
  `busyElsewhere` exactly `[{ start: "05:00", end: "06:00" }]`; `freeSlots` without `05:00` and
  with `06:00`; `appointments` empty, since the appointment is not this calendar's;
- the whole text of Claude's answer holds none of the three things that tell where.

## Test 2: the busy time is not proposed

`chat-altrove` sends `finto: mi prenoti le 05:00 nel primo calendario`. The fake asks for
`book_appointment` on the first calendar at 05:00. The server reads the day as `chat-altrove`
(`freeSlotAt()`): there is no slot at 05:00, and the time lies over one of `busyElsewhere`. So
it proposes nothing and answers Claude with an error result. The conversation then waits for
its next step, and `continue` gets Claude's words (`sayAndRead()`).

The test checks: one step before the last answer; `language` `it`, `status` `idle`, `proposal`
`null`; Claude was given exactly an `error` `user_busy` and a `message` that holds "already has
an appointment in another of their calendars on <the day> at 05:00"; that text holds none of the
three things that tell where.

The sentence tells Claude that the appointment is in another calendar of the person's own. That
is allowed: it is their own appointment, in a calendar they see, and `list_appointments` on that
calendar would say which it is.

## Test 3: a proposal in Italian, declined

`chat-altrove` sends `finto: mi prenoti le 06:00 nel primo calendario`. The fake asks for
`book_appointment` on the first calendar at 06:00, a free slot: the server saves a proposal.
Then `chat-altrove` calls `POST /assistant/proposals/{proposalId}/decline`.

The test checks:

- the expected sentence, built with the Italian texts of `shared/`
  (`assistantTexts('it')`), starts `Nel calendario «Studio Ada»: Prenotare un appuntamento per `;
- for the message: `200`, `language` `it`, `status` `awaiting_confirmation`, and a proposal with
  `question` "Conferma questa modifica?", `confirmLabel` "Conferma", `declineLabel` "Non lo
  faccia", and one action: that sentence as `summary`, `outcome` and `error` `null`;
- for the decline: `200`, `status` `idle`, `proposal` `null`, and a message from `notice` with
  the text "Non è stato modificato nulla.";
- `chat-altrove` has no booked appointment in the first calendar (`appointmentsOf()`).

## Test 4: nothing sent to Claude tells where

No call to the API. In the table, the test checks that the entries of the conversation of
`chat-altrove` (`storedEntries()`), taken together as one text, hold none of the three things
that tell where: not the second calendar's name, not its identifier, not the id of the
appointment.

## Test 5: the Administrator's proposal is made

`admin` sends `fake: book the busy User of the elsewhere journey` (`sayAndRead()`).

1. `POST /assistant/messages`: the language question (English), then the fake asks for
   `list_users` on the first calendar. The server runs it as `admin`: the accepted Users of the
   first calendar, `chat-altrove` among them.
2. `POST /assistant/continue`: the fake asks for `book_appointment` on the first calendar, for
   that `userId`, on the day at 05:00. The server reads the facts as `admin`. The
   Administrator's view of the day has the slot at 05:00 free and an empty `busyElsewhere`, and
   this calendar holds no appointment of `chat-altrove`: nothing the server may read for `admin`
   says the User is busy. So it makes the proposal.

The test checks: one step that read; `status` `awaiting_confirmation`, and the proposal
(`proposalOf()`) with one action whose `summary` is, after the first calendar's name, the
booking of the day from 05:00 to 06:00 of the block's type for "Throw Away chat-altrove".

## Test 6: the calendar refuses at the confirmation

The test reads the proposal's id from `GET /assistant/conversation`, then `admin` calls
`POST /assistant/proposals/{proposalId}/confirm`. The server calls the code of
`POST /calendars/{calendarId}/appointments` on the first calendar, as `admin`. Under the
calendar's lock and the person's, that route looks at the User's booked times in every calendar
and answers `409 user_busy`, with one sentence that names no appointment and no calendar. The
server stores the change as `refused` and asks Claude for the closing words; the fake answers
with the result it was given.

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    autonumber
    box rgb(250, 250, 247)
        actor A as admin
        participant S as confirmProposal
        participant R as first calendar's booking route
        participant P as the User's booked times
        participant C as fake Claude
    end

    A->>S: POST …/confirm
    S->>R: POST …/appointments, as admin
    R->>P: booked times, every calendar
    P-->>R: 05:00 to 06:00 is taken
    R-->>S: 409 user_busy
    S->>C: the conversation, with the refusal
    C-->>S: the closing words
    S-->>A: 200, the proposal refused
```

The test checks:

- `200`, `status` `idle`, and the proposal with the same id, its action with `outcome`
  `refused` and `error` `user_busy`;
- Claude was given exactly `{ error: "user_busy", message: "The User already has an appointment
  at this time" }`;
- the whole reply, as one text, holds none of the three things that tell where;
- `chat-altrove` still has no booked appointment in the first calendar.

In the table, the test checks that the entries of the Administrator's conversation, as one
text, hold none of the three either.

So the refusal is the one thing `admin` learns: that this User is taken at that hour, not where.

## What the block leaves

The `afterAll` ends the Administrator's conversation; in the second calendar, as `bruno`, it
cancels `elsewhere` and deletes the window and the type; in the first, as `admin`, it deletes
the window and the type (`removeFromCalendar()`); then it removes `chat-altrove`: their two
links and the account (`removePersonIfPresent()`).

| In the `calendar` table | State |
|---|---|
| the second calendar, the day, 05:00–06:00 | `cancelled`, booked by `chat-altrove`, cancelled by `bruno` in the `afterAll`; one event for each |
| the first calendar | no appointment of this block: none was ever booked |
| the windows and the types | deleted for good, in both calendars |

In the `assistant` table the items of `chat-altrove` stay under a `sub` no account has any
more: a conversation in Italian, open, with no proposal, and one item of daily use with
`messages` 3. The Administrator's conversation is ended, and their item of daily use says
`messages` 1 until the next block that talks as `admin` deletes it.

## If the block fails halfway

- The `beforeAll` fails, and every test with it, when a window cannot be created (something
  else opens hours between 05:00 and 07:00 on the day, in either calendar), or when
  `chat-altrove` may not book in the second calendar: its `bookingHorizonDays` under 15, or a
  limit of future appointments reached.
- Tests 1 to 3 share one conversation, and each sends its own sentence. A test that stops
  while the conversation waits for a step leaves the next message refused with
  `409 assistant_busy`. Test 4 reads what tests 1 to 3 stored.
- Test 6 needs the proposal of test 5. When test 5 fails, test 6 finds no proposal to read and
  fails too.
- When test 3 fails between the proposal and the decline, the proposal keeps waiting in the
  conversation of `chat-altrove`; nothing is booked, and the account is removed at the end.
- The `afterAll` runs whatever happened. If the run is stopped before it, the next run removes
  the appointment, the windows and the types first, in the file's `beforeAll` and again in the
  block's, in both calendars; `newUser()` removes `chat-altrove` and their links before making
  them again; and the next block that talks as `admin` ends the Administrator's conversation
  before it starts.

## Where in the code

| What | Where |
|---|---|
| The routes | `POST /assistant/messages`: `backend/src/handlers/sendAssistantMessage.ts`; `POST /assistant/continue`: `backend/src/handlers/continueAssistant.ts`; `POST /assistant/proposals/{proposalId}/confirm` and `…/decline`: `backend/src/handlers/confirmProposal.ts`, `backend/src/handlers/declineProposal.ts`; `GET /assistant/conversation`: `backend/src/handlers/getConversation.ts` |
| `busyElsewhere` for Claude | `toModel` in `backend/src/assistant/tools/getCalendar.ts`; in the route's answer: `calendarView()` in `backend/src/lib/calendarRules.ts`, called by `backend/src/handlers/getCalendar.ts` |
| The refusal before a proposal | `freeSlotAt()` in `backend/src/assistant/tools/facts.ts`, called by `backend/src/assistant/tools/bookAppointment.ts` |
| The User the Administrator books for | `plainUser()` in `backend/src/assistant/tools/facts.ts`; the read: `backend/src/assistant/tools/listUsers.ts` |
| The refusal at the confirmation | `checkBooking()` in `backend/src/lib/calendarRules.ts` (`user_busy`), under the two locks of `bookAppointment()` in `backend/src/lib/calendarDb.ts`, called by `backend/src/handlers/bookAppointment.ts`; the outcome: `confirmProposal()` in `backend/src/assistant/confirm.ts` |
| The Italian texts | `changes.bookAppointment`, `inCalendar`, `proposalQuestion`, `confirmLabel`, `declineLabel`, `nothingChanged` and `reading.calendar` in `shared/src/assistant/texts.it.ts` |
| The language | `sendMessage()` in `backend/src/assistant/exchange.ts`; the fake's `language.texts` in `backend/tests/integration/fake-claude/answers.json` |
| The fake's answers | the four sentences, `tool-get-calendar-day15`, `tool-book-day15-0500`, `tool-book-day15-0600`, `tool-list-users`, `tool-book-busy-user-day15-0500` and `text-last-tool-result` in `backend/tests/integration/fake-claude/answers.json`; the mark `{{id:users:NAME}}` in `backend/docker/fake-claude.mjs` |
| Making the person | no route: `createPerson()` and `putLink()` of `backend/tests/integration/setup.ts` |
| Preparing the calendars | `POST /calendars/{calendarId}/types`, `POST /calendars/{calendarId}/windows`, and the routes `removeFromCalendar()` calls, on each calendar as its Administrator; `GET /calendars/{calendarId}/view` and `POST /calendars/{calendarId}/appointments` on the second calendar, as `chat-altrove` (`bookSlots()`) |
| Test helpers | in the file: `newUser()`, `say()`, `goOn()`, `sayAndRead()`, `lastSaid()`, `conversation()`, `confirm()`, `decline()`, `appointmentsOf()`, `proposalOf()`, `bookSlots()`, `startAgain()`, `dayOfJourney()`, `openWindow()`, `removeFromCalendar()`, and the block's `booking()` and `tellsWhere()`; in `backend/tests/integration/setup.ts`: `api()`, `signIn()`, `subOf()`, `storedEntries()`, `forgetDailyUse()`, `removePersonIfPresent()` |
| Constants | the block's `TYPE`, `USER`, `NAME`, `ASK_FREE`, `ASK_BUSY`, `ASK_BOOK`; `BRUNOS`, `JOURNEY_TYPES`, `SECOND_CALENDAR_TYPES`; `FIRST_CALENDAR` and `SECOND_CALENDAR` of `backend/tests/integration/setup.ts` |
