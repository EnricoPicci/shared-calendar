# The "the person's calendars: list_my_calendars (3, 5.1)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/assistant.test.ts` |
| `describe` | `the person's calendars: list_my_calendars (3, 5.1)` |
| Tests | 1. "a User of two calendars: the read has a line of progress of its own, and Claude is given both calendars, each with its name, its identifier and the role"<br>2. "the Administrator of one calendar: that calendar alone, as its Administrator"<br>3. "a super-user, who holds no link: every calendar there is, each as its Administrator, and nothing else of a calendar" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake Claude on port 9230 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the assistant in the journeys](../concepts.md#the-assistant-in-the-journeys),
[the fake Claude](../concepts.md#the-fake-claude),
[the language of a conversation](../concepts.md#the-language-of-a-conversation),
[steps, `continue` and the tools](../concepts.md#steps-continue-and-the-tools),
[several calendars in one conversation](../concepts.md#several-calendars-in-one-conversation),
[the Administrator's conversation in the journeys](../concepts.md#the-administrators-conversation-in-the-journeys),
[the `assistant` table](../concepts.md#the-assistant-table),
[the daily limit](../concepts.md#the-daily-limit).

## What this block proves

- The assistant has one tool that names no calendar, `list_my_calendars`. It gives Claude the
  person's calendars, each as a name, an identifier (`calendarId`) and the person's role in it
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1, the row "A new read tool").
- For a person, the list is the calendars they hold an accepted link to. For a super-user, who
  holds no link, it is every calendar there is, each with the Administrator's role
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1, the row "The calendars it sees", and its
  decision K21).
- Nothing else of a calendar is given: the list a super-user's answer is made from also holds
  each Administrator's address, and none of it reaches Claude.
- The read has a line of progress of its own, "Looking at your calendars…"
  (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 5.1).

## Who takes part

- **Alice** (`alice@example.com`): a seeded User of both calendars of the local stack, "Studio
  Ada" (the first) and "Studio Bruno" (the second).
- **The Administrator** (`admin@example.com`, `admin` on this page): the seeded Administrator of
  the first calendar, who holds no link to the second.
- **The super-user** (`superuser@example.com`): the seeded account in the group `superuser`, with
  no link to any calendar.
- **The fake Claude**: for the block's one sentence, `fake: which calendars do I have?`, it first
  asks for the tool `list_my_calendars` with an empty input, then answers with the last result
  of a tool it was given, word for word. It answers by the text of the message, whoever sends
  it.
- **The test itself**, reading the `assistant` table directly and, for the count of the day of
  the three seeded accounts, deleting from it.

## Before the block starts

The file's `beforeAll` signs in `admin` and Bruno, the Administrator of the second calendar, and
deletes the link of `admin` to the second calendar if an interrupted run of another block left
one (`removeLink()`): so `admin` holds the first calendar alone.

The block's `beforeAll` signs in Alice and the super-user. The three people are seeded accounts,
the same at every run, so for each of them it deletes the items of daily use
(`forgetDailyUse()`) and ends the conversation (`DELETE /assistant/conversation`, `204`).

The block needs nothing of the calendars but the two seeded ones and their links, and creates
nothing in them.

## Test 1: a User of two calendars

Alice sends `fake: which calendars do I have?`.

1. There is no conversation yet, so the server asks the language: English.
2. The server asks Claude for the step. The fake answers with a request for the tool
   `list_my_calendars`, with the input `{}`.
3. The server checks the request (`checkRequest()`). The tool exists and is offered to every
   person. It names no calendar (`noCalendar` in its definition), so no calendar is looked for.
4. The server runs the read: it calls the code of `GET /me` with Alice's identity
   (`runChecked()`). That route answers Alice's own account and links; the tool keeps, of each
   calendar Alice holds an accepted link to, the `calendarId`, the `name` and the `role`
   (`calendarsIn()`), and gives Claude nothing else of that answer.
5. The server saves the message, the line of the application, Claude's request and the result,
   and answers. A step is waiting: Claude must read the result.

The test checks, on the answer to the message:

- `200`;
- `status` `working`, `proposal` `null`;
- `activity` "Looking at your calendars…", the line of this read.

Alice then calls `POST /assistant/continue`. The fake answers with the result as its text, which
is how the journey reads what Claude was given.

The test checks:

- `200`;
- the last text of the assistant in the reply is JSON equal to

  ```
  { calendars: [
      { calendarId: "00000000000000000000000000", name: "Studio Ada",   role: "user" },
      { calendarId: "00000000000000000000000001", name: "Studio Bruno", role: "user" } ] }
  ```

  Both calendars, in the order of `GET /me`: by name.

In the table, the test checks that Claude's requests for a tool in Alice's conversation
(`storedToolRequests()`) are exactly one, `list_my_calendars` with the input `{}`.

## Test 2: the Administrator of one calendar

`admin` sends the same sentence, and the test does the steps that only read until the
conversation waits for the person (`sayAndRead()`). The server runs the same read, with the
identity of `admin`.

The test checks that one step read, and that the last text of the assistant is JSON equal to
`{ calendars: [ { calendarId: "00000000000000000000000000", name: "Studio Ada", role: "admin" } ] }`:
the first calendar alone, with the role `admin`. Nothing of the second calendar is in it.

## Test 3: a super-user

The super-user sends the same sentence, through `sayAndRead()`. A super-user holds no link, and
`GET /me` would answer them no calendar. So for a super-user the tool calls another route in the
place of that one, the code of `GET /calendars` (`forSuperuser` in the tool's `toHandler`), which
answers a super-user every calendar there is. Of each calendar that is not being deleted the
tool keeps the `calendarId` and the `name`, and gives it the role `admin`. The route also
answers each calendar's state, the address its Administrator was invited at and a count of its
Users: the tool passes none of them on.

The test checks:

- one step read;
- the list Claude was given holds the two seeded calendars, each with the role `admin`. It may
  hold more: the test asks only that these two are in it, since another journey file may have
  left a calendar of its own;
- every calendar of the list has exactly the three keys `calendarId`, `name` and `role`, and
  its `role` is `admin`;
- the text holds no `@`: no address is in it.

## What the block leaves

Nothing in the `calendar` table: the block wrote nothing there.

The `afterAll` ends the three conversations. In the `assistant` table the items of the three
seeded accounts stay: for each, a `META` whose `conversationId` is `null`, the five entries of
its ended conversation (the message, the line of the application, Claude's request, the result,
the closing text), and one item of daily use with `messages` 1. The next block that talks as
`admin` deletes that count again before it starts.

## If the block fails halfway

- The three tests do not depend on one another: each plays another person, with a conversation
  of their own.
- A failure in test 1 between the message and `continue` leaves Alice's conversation `working`.
  The `afterAll` ends it, and so does the block's `beforeAll` at the next run.
- Test 2 expects one calendar exactly. It fails when `admin` holds a link to the second
  calendar: the block "an Administrator's tool on a calendar where the person is a User"
  (`docs/journeys/backend/assistant-two-roles.md`) writes one and deletes it at its end, and the
  file's `beforeAll` deletes what an interrupted run of it left.
- Nobody is created and nobody is removed. If the run is stopped before the `afterAll`, the
  conversations stay open; the next run's `beforeAll` ends them and deletes the counts of the
  day.

## Where in the code

| What | Where |
|---|---|
| The routes | `POST /assistant/messages`: `backend/src/handlers/sendAssistantMessage.ts`; `POST /assistant/continue`: `backend/src/handlers/continueAssistant.ts`; `DELETE /assistant/conversation`: `backend/src/handlers/endConversation.ts` |
| The tool | `listMyCalendarsDefinition`, `listMyCalendars` and `calendarsIn()` in `backend/src/assistant/tools/listMyCalendars.ts`; first in `DEFINITIONS` and `TOOLS`, `backend/src/assistant/tools/list.ts` |
| The routes it calls | `GET /me`: `backend/src/handlers/getMe.ts`, with `readMe()` in `backend/src/lib/me.ts`; for a super-user `GET /calendars`: `backend/src/handlers/listCalendars.ts` |
| The request checked and run | `checkRequest()`, `runRead()` and `runChecked()` in `backend/src/assistant/tools/run.ts`; the event the route's code is called with: `toolEvent()` in `backend/src/assistant/tools/event.ts` |
| The line of progress | `activityLine()` in `backend/src/assistant/conversation.ts`; `reading.calendars` in `shared/src/assistant/texts.en.ts` |
| The fake's answers | the sentence, `tool-list-my-calendars` and `text-last-tool-result` in `backend/tests/integration/fake-claude/answers.json` |
| Test helpers | in the file: `say()`, `goOn()`, `sayAndRead()`, `startAgain()`, `lastSaid()`, `storedToolRequests()`; in `backend/tests/integration/setup.ts`: `signIn()`, `subOf()`, `forgetDailyUse()`, `storedEntries()` |
| Constants | the block's `ASK`; the file's `ADA` and `BRUNOS`; `FIRST_CALENDAR`, `SECOND_CALENDAR`, `ALICE`, `SUPERUSER` and their passwords in `backend/tests/integration/setup.ts` |
