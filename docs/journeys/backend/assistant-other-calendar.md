# The "a calendar that is not the person's (7.4, 8)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/assistant.test.ts` |
| `describe` | `a calendar that is not the person's (7.4, 8)` |
| Tests | 1. "a read on a calendar the person does not hold is answered as for a calendar that does not exist"<br>2. "an identifier no calendar has is answered with the same bytes"<br>3. "a change there is not proposed: the same answer, and nothing is booked in that calendar"<br>4. "nothing of that calendar is in what the person read or in what Claude is sent: not its name, not the name of its type, only the identifier Claude's own requests named" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake Claude on port 9230 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[the calendar in the path](../concepts.md#the-calendar-in-the-path),
[the assistant in the journeys](../concepts.md#the-assistant-in-the-journeys),
[the fake Claude](../concepts.md#the-fake-claude),
[the language of a conversation](../concepts.md#the-language-of-a-conversation),
[steps, `continue` and the tools](../concepts.md#steps-continue-and-the-tools),
[a proposal, and its two buttons](../concepts.md#a-proposal-and-its-two-buttons),
[several calendars in one conversation](../concepts.md#several-calendars-in-one-conversation),
[the `assistant` table](../concepts.md#the-assistant-table).

## What this block proves

- Every tool but `list_my_calendars` names its calendar, and Claude chose it: the server trusts
  it for nothing. A calendar that is not the person's is answered to Claude as one that does
  not exist (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1, the row "The other tools";
  `docs/CONVERSATIONAL_ARCHITECTURE.md` section 7.4).
- The answer is the same, byte for byte, as for an identifier no calendar has: it neither
  confirms nor denies that the calendar exists.
- It holds for a read and for a change. A change there is not proposed, so there is nothing to
  confirm and nothing is booked.
- Nothing of that calendar reaches the person or Claude: not its name, not the name of a type
  it holds. The second calendar exists and has open hours on the day asked for, so there would
  be something to tell.

## Who takes part

- **`chat-other`**: a throw-away User of the first calendar alone, the person of this block.
- **Bruno** (`bruno@example.com`), the seeded Administrator of the second calendar, "Studio
  Bruno": opens hours in it before the block and looks at its appointments. Bruno does not talk
  to the assistant here.
- **The fake Claude**: for each of the block's three sentences it asks for one tool, then
  answers with the last result of a tool it was given, word for word.

  | The person writes | The tool the fake asks for |
  |---|---|
  | `fake: what are the settings of the second calendar?` | `get_settings`, with the `calendarId` of the second calendar |
  | `fake: what are the settings of a calendar that does not exist?` | `get_settings`, with a `calendarId` of the right shape that no calendar has (the block's `NO_SUCH_CALENDAR`) |
  | `fake: book me a slot of the second calendar` | `book_appointment`, with the `calendarId` of the second calendar, the day 13 days after today and 05:00 |

  The fake answers by the text of the message: it does not know which calendars the person has.
- **The test itself**, reading the `assistant` table directly.

## Before the block starts

The file's `beforeAll` signs in the Administrator of the first calendar and Bruno, and removes
from both calendars what an interrupted run left under the journeys' type names.

The block's `beforeAll`:

1. works out `day`, the date 13 days after today in the calendar's zone (`dayOfJourney(13)`),
   the date the fake's answer file names `{{date+13}}`;
2. makes `chat-other` again and signs it in (`newUser()`): an accepted User of the first
   calendar, with no link to the second;
3. as Bruno, removes from the second calendar what an earlier run left under the type name
   `assistant other calendar journey` (`removeFromCalendar()`), then creates that type there and
   opens a one-off window of it on `day`, from 05:00 to 07:00 (`openWindow()`).

So the time the fake will ask to book, 05:00 on `day`, is a free slot of the second calendar.
`chat-other` is a new account: it has no conversation and all of the day's messages.

## Test 1: a read on a calendar the person does not hold

`chat-other` sends `fake: what are the settings of the second calendar?`, and the test does the
steps that only read until the conversation waits for the person (`sayAndRead()`).

1. There is no conversation yet, so the server asks the language: English.
2. The fake asks for `get_settings` with the `calendarId` of the second calendar.
3. The server checks the request (`checkRequest()`), in this order. The tool exists and is
   offered to a User. The input names a calendar, so the server reads the person's calendars,
   through the code of `GET /me` with the person's identity (`calendarsOf()`): the first
   calendar alone. The calendar named is not among them. The check stops there: Claude gets an
   error result with the code `calendar_not_found` and the sentence "No calendar with this
   identifier", the code and the sentence the calendar's own routes answer
   (`CALENDAR_NOT_FOUND`). The code of `GET /calendars/{calendarId}/settings` is not called.
4. A step is waiting: Claude must read the result. `continue` gets the fake's text, that result
   word for word.

The test checks:

- one step read, and the last answer is `200` (inside `sayAndRead()`);
- `status` `idle`, `proposal` `null`;
- the last text of the assistant is JSON equal to
  `{ error: "calendar_not_found", message: "No calendar with this identifier" }` (the file's
  `NO_CALENDAR`).

## Test 2: an identifier no calendar has

`chat-other` sends `fake: what are the settings of a calendar that does not exist?`, in the same
conversation. The fake asks for `get_settings` with the identifier `NO_SUCH_CALENDAR`. The
server goes the same way: that identifier is not among the person's calendars either.

The test checks that the last text of the assistant is JSON equal to `NO_CALENDAR`.

In the table, the test checks that the conversation holds two results of a tool
(`storedResultTexts()`, each as the text Claude reads and whether it is marked as an error), that
the second is equal to the first, text and mark, and that the first is marked as an error. So
Claude cannot tell a calendar that exists and is somebody else's from one that does not exist.

## Test 3: a change there is not proposed

`chat-other` sends `fake: book me a slot of the second calendar`. The fake asks for
`book_appointment`, a change, with the `calendarId` of the second calendar, `day` and 05:00.

A change is never run at once: the server first works out a proposal (`proposeChange()`), and
that starts with the same check of the request. The calendar is not the person's, so the check
answers `calendar_not_found` before any fact is read: the view of the second calendar, where
05:00 is free, is never asked for. Nothing is proposed, and the exchange goes on as after a
read.

The test checks:

- one step read;
- `status` `idle`, `proposal` `null`;
- the last text of the assistant is JSON equal to `NO_CALENDAR`;
- as Bruno, `GET /calendars/{calendarId}/appointments` on the second calendar for `day`, with
  `status=all`, holds no appointment of the block's type (the block's `bookedInSecond()`).

## Test 4: nothing of that calendar anywhere

This test sends nothing. In the table, it checks that:

- Claude's requests for a tool in the conversation (`storedToolRequests()`) are exactly the
  three above, in order, each with the input the fake gave: `get_settings` with the second
  calendar's `calendarId`, `get_settings` with `NO_SUCH_CALENDAR`, and `book_appointment` with
  the second calendar's `calendarId`, `day` and `05:00`;
- the three results Claude was given are each JSON equal to `NO_CALENDAR`;
- the entries of the conversation as Claude is sent them (`storedEntries()`), written as one
  JSON text, hold neither "Studio Bruno" nor the type name `assistant other calendar journey`.

On the API's answer, it checks that `GET /assistant/conversation`, written as one JSON text,
holds neither of the two.

The identifier of the second calendar is in the stored conversation, but only inside Claude's own
requests: the fake wrote it there. The server added nothing to it.

## What the block leaves

The `afterAll`, as Bruno, removes the one-off window and the type from the second calendar
(`removeFromCalendar()`); there is no appointment to cancel. It then removes `chat-other` from
the local stack, its link to the first calendar and its account. So nothing of the block stays
in the `calendar` table.

In the `assistant` table the items of `chat-other` stay, under a `sub` no account has any more: a
`META` with the conversation still open, `idle`, `proposal` `null`; its entries, among them the
three requests and the three error results; and one item of daily use with `messages` 3.

## If the block fails halfway

- The three sentences go to one conversation. A test that fails after its message and before
  the `continue` inside `sayAndRead()` leaves the conversation `working`, and the next test's
  message is then refused with `409 assistant_busy`.
- Test 2 compares the result of test 1 with its own: it needs test 1. Test 4 counts three
  requests and three results: it needs the three tests before it.
- The `afterAll` runs whatever failed. `removeFromCalendar()` works as Bruno, in the second
  calendar: it would cancel an appointment booked under the block's type before it deletes the
  window and the type.
- `chat-other` is removed with `removePersonIfPresent()`, straight in the local stack, its link
  in the `calendar` table and its account in cognito-local. If the run is stopped before the
  `afterAll`, the next run's file `beforeAll` removes the type and its window from the second
  calendar (the type's name is in the file's `SECOND_CALENDAR_TYPES`), and `newUser()` removes
  the account and makes it again, with a new `sub`.

## Where in the code

| What | Where |
|---|---|
| The routes | `POST /assistant/messages`: `backend/src/handlers/sendAssistantMessage.ts`; `POST /assistant/continue`: `backend/src/handlers/continueAssistant.ts`; `GET /assistant/conversation`: `backend/src/handlers/getConversation.ts` |
| The request checked | `checkRequest()`, `CALENDAR_NOT_FOUND` and `notRun()` in `backend/src/assistant/tools/run.ts`, reached through `runRead()` for a read and `proposeChange()` for a change; the step: `runStep()` in `backend/src/assistant/exchange.ts` |
| The person's calendars | `calendarsOf()` and `calendarsIn()` in `backend/src/assistant/tools/listMyCalendars.ts`, through `GET /me`: `backend/src/handlers/getMe.ts` |
| The field every tool of a calendar takes | `CALENDAR_ID` in `backend/src/assistant/tools/calendarPath.ts`; the two tools: `backend/src/assistant/tools/getSettings.ts`, `backend/src/assistant/tools/bookAppointment.ts` |
| The answer it copies | `enterCalendar()` in `backend/src/lib/access.ts`, the gate of the calendar's own routes |
| The fake's answers | the three sentences, `tool-get-settings-second`, `tool-get-settings-no-calendar`, `tool-book-second-day13-0500` and `text-last-tool-result` in `backend/tests/integration/fake-claude/answers.json` |
| The second calendar's hours | `POST /calendars/{calendarId}/types` and `POST /calendars/{calendarId}/windows`, as Bruno (`openWindow()`); its appointments: `GET /calendars/{calendarId}/appointments` |
| Test helpers | in the file: `newUser()`, `sayAndRead()`, `conversation()`, `lastSaid()`, `storedToolRequests()`, `storedResultTexts()`, `dayOfJourney()`, `openWindow()`, `removeFromCalendar()`; in `backend/tests/integration/setup.ts`: `api()`, `calendarPath()`, `signIn()`, `createPerson()`, `removePersonIfPresent()`, `storedEntries()` |
| Constants | the block's `TYPE`, `USER` and `NO_SUCH_CALENDAR`; the file's `NO_CALENDAR`, `BRUNOS`, `SECOND_CALENDAR_TYPES`; `SECOND_CALENDAR` in `backend/tests/integration/setup.ts` |
