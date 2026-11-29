# The "an Administrator's tool on a calendar where the person is a User (3, 7.4)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/assistant.test.ts` |
| `describe` | `an Administrator's tool on a calendar where the person is a User (3, 7.4)` |
| Tests | 1. "the person holds two calendars, the Administrator of one and a User of the other"<br>2. "a User's read works in the calendar where the person is a User"<br>3. "a change of the Administrator there is answered as a tool that does not exist, with the tools the person is offered, and nothing is proposed"<br>4. "a read of the Administrator there is answered the same, and gives nobody of that calendar"<br>5. "a tool that does not exist at all, asked on the same calendar, is answered with the same bytes as the two"<br>6. "the settings of that calendar are as they were, and there is nothing to confirm" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake Claude on port 9230 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the settings](../concepts.md#the-settings),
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

- A person may be the Administrator of one calendar and a User of another. Such a person is
  offered the User's tools and the Administrator's both
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1, the row "The tools offered").
- What a request may do is decided by the calendar it names, never by the list offered. A tool
  of the Administrator asked on a calendar where the person is a User is answered exactly as a
  tool that does not exist: the same code and the same sentence, so that neither the tool's
  name nor the person's role in that calendar is confirmed
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1, the row "The other tools";
  `docs/CONVERSATIONAL_ARCHITECTURE.md` sections 3 and 7.4).
- It holds for a change and for a read. Nothing is proposed, nothing is changed, and nobody of
  that calendar is told to Claude.
- A User's tool works in that same calendar: the person is not shut out of it, only held to
  what a User may do there.

## Who takes part

- **The Administrator of the first calendar** (`admin@example.com`, `admin` on this page), the
  person of this block. The block makes `admin` a User of the second calendar, "Studio Bruno",
  for its own length.
- **Bruno** (`bruno@example.com`), the seeded Administrator of the second calendar: reads its
  settings, before and after. Bruno does not talk to the assistant here.
- **Alice Liddell** and **Dario Fo**, the seeded Users of the second calendar: they do nothing.
  Test 4 looks for one of their names where it must not be.
- **The fake Claude**: for each of the block's five sentences it asks for one tool, then answers
  with the last result of a tool it was given, word for word. It answers by the text of the
  message: it does not look at the tools the server offered, nor at what the person is in a
  calendar.

  | The person writes | The tool the fake asks for |
  |---|---|
  | `fake: which calendars do I have?` | `list_my_calendars`, with an empty input |
  | `fake: what are the settings of the second calendar?` | `get_settings`, a read of both roles, on the second calendar |
  | `fake: change a setting of the second calendar` | `update_settings`, a change of the Administrator, on the second calendar, with a booking horizon of 57 days |
  | `fake: who are the Users of the second calendar?` | `list_users`, a read of the Administrator, on the second calendar |
  | `fake: use a tool that does not exist on the second calendar` | `erase_everything`, a name no tool has, with the `calendarId` of the second calendar |
- **The test itself**, writing a link straight in the `calendar` table and deleting it, reading
  the `assistant` table directly and deleting the count of the day of `admin` from it.

## Before the block starts

The file's `beforeAll` signs in `admin` and Bruno, and deletes the link of `admin` to the second
calendar if an interrupted run of this block left one (`removeLink()`).

The block's `beforeAll`:

1. reads the settings of the second calendar as Bruno, with
   `GET /calendars/{calendarId}/settings`, and keeps the whole answer (`before`);
2. writes a link of `admin` to the second calendar straight in the table (`putLink()`): accepted,
   with the role `user`. No route is called and no invitation is sent;
3. deletes the items of daily use of `admin` (`forgetDailyUse()`) and ends their conversation
   (`DELETE /assistant/conversation`, `204`).

From here `admin` holds two calendars: the Administrator of "Studio Ada", a User of "Studio
Bruno". The widest of the two roles is `admin` (`widestRole()`), so Claude is offered the 23
tools, the User's and the Administrator's both. The block does not check which tools were
named to Claude; it reads the list in the answer of tests 3 to 5.

The five sentences go to one conversation, one after the other. Each test sends its sentence and
does the steps that only read until the conversation waits for the person (`sayAndRead()`).

## Test 1: the person holds two calendars

`admin` sends `fake: which calendars do I have?`. There is no conversation yet, so the server
asks the language first: English. The fake asks for `list_my_calendars`, and the server runs it
through the code of `GET /me`, with the identity of `admin`.

The test checks that the last text of the assistant is JSON equal to

```
{ calendars: [
    { calendarId: "00000000000000000000000000", name: "Studio Ada",   role: "admin" },
    { calendarId: "00000000000000000000000001", name: "Studio Bruno", role: "user" } ] }
```

The role is given calendar by calendar: this is where Claude learns what the person is in
each.

## Test 2: a User's read works there

`admin` sends `fake: what are the settings of the second calendar?`. The fake asks for
`get_settings` with the `calendarId` of the second calendar.

The server checks the request (`checkRequest()`): the tool exists and is offered; the calendar
named is one of the person's, with the role `user`; `get_settings` is a tool of both roles. So
the read is run: the code of `GET /calendars/{calendarId}/settings` is called for the second
calendar with the identity of `admin`, and its own gate lets a User in.

The test checks:

- one step read;
- the last text of the assistant is JSON that holds `timeZone` `Europe/Rome` and the
  `bookingHorizonDays` Bruno read in the `beforeAll`.

## Test 3: a change of the Administrator there

`admin` sends `fake: change a setting of the second calendar`. The fake asks for
`update_settings` on the second calendar, with `bookingHorizonDays` 57.

1. `update_settings` is a change, and the person is offered it, so the server sets out to build
   a proposal (`proposeChange()`), which starts with the check of the request.
2. The tool exists and is offered to the person. The calendar named is one of theirs. But the
   person's role in it is `user`, and `update_settings` is a tool of the Administrator alone.
   The check stops there: Claude gets the error `unknown_tool` and a sentence that lists the
   tools the person is offered. No fact is read, nothing is proposed, and the code of no route
   of the second calendar is called.
3. The exchange goes on as after a read: a step waits, `continue` gets the fake's text.

The test checks:

- one step read;
- `status` `idle`, `proposal` `null`;
- the last text of the assistant is JSON equal to the error `unknown_tool` with the message
  "There is no tool with this name. The tools are: " followed by the 23 names, in the order
  Claude is given them, and a full stop (`noSuchTool(FOR_AN_ADMINISTRATOR)`). The list starts
  with `list_my_calendars` and holds `update_settings` itself: it is the list of what the
  person is offered over all their calendars, and says nothing of the calendar asked about.

## Test 4: a read of the Administrator there

`admin` sends `fake: who are the Users of the second calendar?`. The fake asks for `list_users`
on the second calendar. It is a read of the Administrator alone, so the same check stops it at
the same place (through `runRead()` this time), with the same answer. The code of
`GET /calendars/{calendarId}/users` is not called.

The test checks:

- one step read;
- the last text of the assistant is JSON equal to the same error and sentence as in test 3.

In the table, the test checks that the entries of the conversation as Claude is sent them
(`storedEntries()`), written as one JSON text, do not hold "Dario": the name of a User of the
second calendar, which the list would have given.

## Test 5: a tool that does not exist at all

`admin` sends `fake: use a tool that does not exist on the second calendar`. The fake asks for
`erase_everything`, with the `calendarId` of the second calendar. No tool has that name, and
the check answers `unknown_tool` at its first question, before it looks at the calendar.

This test checks nothing on the answer. In the table, it checks that:

- Claude's requests for a tool in the conversation (`storedToolRequests()`), each as its name and
  the `calendarId` of its input, are in order: `list_my_calendars` with none, then
  `get_settings`, `update_settings`, `list_users` and `erase_everything`, each with the second
  calendar's;
- the conversation holds five results of a tool (`storedResultTexts()`, each as the text Claude
  reads and whether it is marked as an error);
- the third, the answer to `update_settings`, is marked as an error;
- the fourth, the answer to `list_users`, is equal to the third, text and mark;
- the fifth, the answer to the made-up tool, is equal to the third, text and mark.

So Claude reads the same bytes for the Administrator's change, for the Administrator's read and
for a name nobody has. The server tells them apart in its log line only (`not_offered` or
`unknown_tool` in `checkRequest()`); no test of this block reads the log.

## Test 6: nothing changed, nothing to confirm

This test sends nothing. It checks:

- `GET /calendars/{calendarId}/settings` on the second calendar, as Bruno, answers exactly what
  it answered in the `beforeAll`, the whole body: the same values and, where the answer says
  who saved them last and when, the same, so nobody saved those settings in between;
- the conversation of `admin`, read back, has `status` `idle` and `proposal` `null`.

## What the block leaves

The `afterAll` ends the conversation of `admin` and deletes their link to the second calendar,
both items of it (`removeLink()`). So nothing of the block stays in the `calendar` table, and
`admin` is again the Administrator of the first calendar and nothing else.

In the `assistant` table the items of `admin` stay: a `META` whose `conversationId` is `null`,
the entries of the ended conversation, and the item of daily use with `messages` 5. The next
block that talks as `admin` deletes that count again before it starts.

## If the block fails halfway

- The five sentences go to one conversation. A test that fails after its message and before
  the `continue` inside `sayAndRead()` leaves the conversation `working`, and the next test's
  message is then refused with `409 assistant_busy`.
- Test 5 counts five requests and five results and compares the third, fourth and fifth: it
  needs tests 1 to 4. Test 6 needs the conversation `idle`, so the test before it answered.
  Its first check holds whenever nobody wrote the second calendar's settings since the
  `beforeAll`; it compares the whole answer, so a save of the very same values could fail it.
- The `afterAll` runs whatever failed, and deletes the link.
- If the run is stopped before the `afterAll`, `admin` stays a User of the second calendar,
  with the conversation open. The next run of this file deletes the link in its file
  `beforeAll`, before any block starts, and each block that talks as `admin` ends the
  conversation first. Until then the link is in the table for every journey file: a file that
  empties the table and writes the seeded links again (`resetCalendarTable()`) removes it too.
- Nobody is created and no account is removed.

## Where in the code

| What | Where |
|---|---|
| The routes | `POST /assistant/messages`: `backend/src/handlers/sendAssistantMessage.ts`; `POST /assistant/continue`: `backend/src/handlers/continueAssistant.ts`; `GET /assistant/conversation`: `backend/src/handlers/getConversation.ts`; `DELETE /assistant/conversation`: `backend/src/handlers/endConversation.ts` |
| The tools offered | `widestRole()` in `backend/src/lib/me.ts`, called by the assistant's handlers; `offeredTo()` and `toolsForClaude()` in `backend/src/assistant/tools/tool.ts`; the tools in order: `DEFINITIONS` in `backend/src/assistant/tools/list.ts` |
| The request checked | `checkRequest()` and `unknownTool()` in `backend/src/assistant/tools/run.ts`, reached through `runRead()` for a read and `proposeChange()` for a change; `asksForChange()` in the same file; the step: `runStep()` in `backend/src/assistant/exchange.ts` |
| The person's calendars and roles | `calendarsOf()` and `calendarsIn()` in `backend/src/assistant/tools/listMyCalendars.ts`, through `GET /me`: `backend/src/handlers/getMe.ts` |
| Whose tool it is | `roles` in `updateSettingsDefinition` (`backend/src/assistant/tools/updateSettings.ts`), `listUsersDefinition` (`backend/src/assistant/tools/listUsers.ts`) and `getSettingsDefinition` (`backend/src/assistant/tools/getSettings.ts`) |
| The fake's answers | the five sentences, `tool-list-my-calendars`, `tool-get-settings-second`, `tool-update-settings-second-horizon-57`, `tool-list-users-second`, `tool-made-up-second` and `text-last-tool-result` in `backend/tests/integration/fake-claude/answers.json` |
| The second calendar's settings | `GET /calendars/{calendarId}/settings`, as Bruno and, as a tool, as `admin`: `backend/src/handlers/getCalendarSettings.ts` |
| Test helpers | in the file: `sayAndRead()`, `conversation()`, `startAgain()`, `lastSaid()`, `noSuchTool()`, `storedToolRequests()`, `storedResultTexts()`; in `backend/tests/integration/setup.ts`: `api()`, `calendarPath()`, `putLink()`, `removeLink()`, `subOf()`, `forgetDailyUse()`, `storedEntries()` |
| Constants | the file's `FOR_A_USER` and `FOR_AN_ADMINISTRATOR`, `ADA`, `BRUNOS`; `FIRST_CALENDAR` and `SECOND_CALENDAR` in `backend/tests/integration/setup.ts` |
