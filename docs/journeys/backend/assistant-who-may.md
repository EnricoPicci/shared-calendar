# The "who may talk to the assistant (6)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/assistant.test.ts` |
| `describe` | `who may talk to the assistant (6)` |
| Tests | 1. "GET /assistant/conversation without a token is 401 (API Gateway answers)"<br>2. "DELETE /assistant/conversation without a token is 401 (API Gateway answers)"<br>3. "POST /assistant/messages without a token is 401 (API Gateway answers)"<br>4. "POST /assistant/continue without a token is 401 (API Gateway answers)"<br>5. "POST /assistant/proposals/01ARZ3NDEKTSV4RRFFQ69G5FAV/confirm without a token is 401 (API Gateway answers)"<br>6. "POST /assistant/proposals/01ARZ3NDEKTSV4RRFFQ69G5FAV/decline without a token is 401 (API Gateway answers)"<br>7. "a person with no link to any calendar is answered like anybody else: no conversation yet, nothing to continue, no proposal"<br>8. "that person's message is answered, and counted"<br>9. "that person has no calendar: list_my_calendars is empty, and a tool on any calendar is answered as for a calendar that does not exist"<br>10. "that person is offered the User's tools alone: a tool of the Administrator is answered as one that does not exist"<br>11. "a person whose invitation still waits has no calendar either: the calendar they are invited to is answered as one that does not exist"<br>12. "the Administrator and a User of the second calendar alone converse too, and the first calendar is answered to them as one that does not exist"<br>13. "the Administrator has a conversation of their own, like a User"<br>14. "the super-user, who holds no link, converses as the Administrator of every calendar: Claude is given the list of the Users of the first, a read of the Administrator alone" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake Claude on port 9230 (`RUN_INTEGRATION=1`) |

Tests 1 to 6 are one `it.each` with a row per route. The id in the two proposal routes is the
file's `NO_PROPOSAL`, a well-formed id that names no proposal.

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the assistant in the journeys](../concepts.md#the-assistant-in-the-journeys),
[several calendars in one conversation](../concepts.md#several-calendars-in-one-conversation),
[a proposal, and its two buttons](../concepts.md#a-proposal-and-its-two-buttons),
[the fake Claude](../concepts.md#the-fake-claude),
[steps, `continue` and the tools](../concepts.md#steps-continue-and-the-tools),
[the Administrator's tools](../concepts.md#the-administrators-tools),
[the language of a conversation](../concepts.md#the-language-of-a-conversation),
[the line of the application, and the gaps in `seq`](../concepts.md#the-line-of-the-application-and-the-gaps-in-seq),
[the `assistant` table](../concepts.md#the-assistant-table),
[the daily limit](../concepts.md#the-daily-limit).

## What this block proves

- Without a token the answer is `401`. With a valid token, every person converses: a
  conversation is its person's, over all their calendars, and the assistant's routes ask for no
  calendar (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1).
- What the person may reach is decided at each request of Claude for a tool. A person with no
  accepted link has no calendar: `list_my_calendars` answers an empty list, and a tool that
  names a calendar is answered `calendar_not_found`, the answer of a calendar that does not
  exist. That is so for a person with no link at all and for one whose invitation still waits;
  and the first calendar is answered so to the Administrator and to a User of the second
  calendar alone. Nothing of the calendar, its name included, reaches Claude.
- A person who administers no calendar is offered the User's tools alone: a tool of the
  Administrator is answered as one that does not exist.
- The Administrator talks to the assistant as a User does.
- The super-user holds no link and converses as the Administrator of every calendar: Claude's
  request for `list_users` in the first calendar, a tool of the Administrator alone, is run, and
  what Claude is given is the accepted Users of that calendar, each as an identifier and a name.

## Who takes part

- **`chat-nobody`**: a throw-away person with an account and no link to any calendar. It can
  sign in, and its token is valid.
- **`chat-invited`**: a throw-away person whose link to the first calendar is `pending`: invited,
  and no answer yet.
- **Bruno** (`bruno@example.com`), the seeded Administrator of the second calendar, and **Dario**
  (`dario@example.com`, named Dario Fo), a seeded User of the second calendar alone. Neither holds
  a link to the first calendar.
- **The Administrator** (`admin@example.com`, `admin` on this page), with the token of the file's
  `beforeAll`.
- **The super-user** (`superuser@example.com`), the seeded account in the group `superuser`,
  with no link to any calendar.
- **Alice Liddell** and **Carla Fracci**, the seeded Users of the first calendar: they do
  nothing, and test 14 finds them in a list.
- **The fake Claude**. For `fake: which calendars do I have?` it asks for `list_my_calendars`;
  for `fake: what are the settings of the first calendar?` for `get_settings` with the
  `calendarId` of the first calendar; for `fake: change a setting, which a User cannot` for
  `update_settings` in the first calendar. After each of the three it answers with the result of
  the tool it was given, word for word, which is how the test reads what the server told Claude.
  It answers `Hello, can you hear me?` with its greeting, and asks for `list_users` at the first
  step of the super-user's sentence.
- **The test itself**, reading the `assistant` table directly and, for the count of the day of
  the four seeded accounts that send a message, deleting from it.

## Before the block starts

The file's `beforeAll` signs in `admin` and the Administrator of the second calendar, and
deletes the link to the second calendar that another block gives `admin` (`removeLink()`): in
this block `admin` is the Administrator of the first calendar and nothing else. What else it
does concerns the blocks that use a calendar's days, not this one.

**The block's `beforeAll`** removes `chat-nobody` and `chat-invited` if an earlier run left them
(`removePersonIfPresent()`), then makes both straight in the local stack with `createPerson()`:
`chat-nobody` with `calendarId: null`, so an account in cognito-local and no link;
`chat-invited` with a link to the first calendar in the state `pending`. No route makes either.
Then it signs both in.

## Tests 1 to 6: no token

Each of the six routes is called with no `Authorization` header (`POST /assistant/messages` with a valid body, the other three `POST`s with none, as they take none). The
test checks `401`. The handler never runs: the API answers before it, as for every route
(`docs/ARCHITECTURE.md` section 4, "Conventions").

## Test 7: a person with no link, before any message

`chat-nobody` calls five routes, one after the other. The token is valid, so each request
reaches its handler, and no handler asks whether the person has a calendar. The test checks:

- `GET /assistant/conversation`: `200` and the empty reply (`none(LIMIT)`), with the whole day's
  messages left;
- `POST /assistant/continue`: `409 nothing_to_continue`;
- `confirm` and `decline` with `NO_PROPOSAL`: `404 proposal_not_found` for both;
- `DELETE /assistant/conversation`: `204` with no body. There is nothing to end, and the route
  answers the same.

These are the answers a User of a calendar gets with no conversation.

## Test 8: that person's message

`chat-nobody` sends `Hello, can you hear me?`. The server asks the language, then Claude, as for
anybody. The test checks `200`, `language` `en`, `status` `idle`, two messages (`seq` 1 from
`person`, `seq` 3 from `assistant` with "Hello. I am the assistant of the shared calendar.") and
`remainingToday` `LIMIT` − 1.

## Test 9: no calendar

The two sentences go into the conversation of test 8. Each is sent with the file's
`sayAndRead()`, which sends the message and calls `POST /assistant/continue` while the answer is
`working`, checking at each such answer that there is no proposal, and `200` at the end.

1. `chat-nobody` sends `fake: which calendars do I have?`. The fake asks for
   `list_my_calendars`. The server reads the person's calendars through the code of `GET /me`,
   as `chat-nobody`, and gives Claude the result. The test checks that one step read, and that
   the fake's answer, read as JSON, is exactly `{ calendars: [] }`.
2. `chat-nobody` sends `fake: what are the settings of the first calendar?`. The fake asks for
   `get_settings` with the `calendarId` of the first calendar. The server looks for that
   calendar among the person's, finds none, and answers Claude without calling the route of the
   settings. The test checks that one step went by, and that the fake's answer is exactly
   `{ error: "calendar_not_found", message: "No calendar with this identifier" }` (`NO_CALENDAR`).

In the table, the test checks that:

- the requests for tools stored in the conversation (`storedToolRequests()`) are exactly two:
  `list_my_calendars` with the input `{}`, then `get_settings` with the input
  `{ calendarId: <the first calendar's identifier> }`;
- the stored entries of the conversation (`storedEntries()`), written out as one text, do not
  hold "Studio Ada", the name of the first calendar (`FIRST_CALENDAR.name`): nothing Claude was
  given names it.

The calendar exists and the identifier is right: the answer is the same as for an identifier
that names no calendar, so Claude, and through it the person, cannot learn which is the case.

## Test 10: the User's tools alone

`chat-nobody` sends `fake: change a setting, which a User cannot` (`sayAndRead()`). The fake asks
for `update_settings`, a tool of the Administrator. The person administers no calendar, so the
tool is not among those they are offered, and the server answers before it looks at any
calendar. The test checks that the fake's answer, read as JSON, is exactly
`{ error: "unknown_tool", message: "There is no tool with this name. The tools are: <the ten
tools of a User>." }` (`noSuchTool(FOR_A_USER)`): `list_my_calendars` first, and none of the
Administrator's.

## Test 11: an invitation that still waits

`chat-invited` sends the two sentences of test 9 (`sayAndRead()`). The test checks:

- for the first, the fake's answer is `{ calendars: [] }`: a pending link gives no calendar;
- for the second, it is `NO_CALENDAR`: the calendar the person is invited to is answered as one
  that does not exist;
- in the table, the stored entries of the conversation do not hold "Studio Ada".

## Test 12: the people of the second calendar alone

For Bruno, then for Dario, the test:

1. signs the person in, deletes their items of daily use in the table (`forgetDailyUse()`: a
   seeded account is the same at every run, so its count of the day would grow run after run
   until a message were refused with `429`), and ends their conversation, checking `204`;
2. sends `fake: what are the settings of the first calendar?` (`sayAndRead()`) and checks that
   one step went by and that the fake's answer is `NO_CALENDAR`;
3. checks in the table that the results of tools stored in the conversation
   (`storedToolResults()`) are exactly one, `NO_CALENDAR`, and that the stored entries do not
   hold "Studio Ada";
4. ends the conversation, checking `204`.

Bruno administers a calendar and is offered the Administrator's tools; Dario is a User. For
both, the first calendar is not one of theirs, and that is the whole answer.

## Test 13: the Administrator's own conversation

1. The test deletes the Administrator's items of daily use in the table (`forgetDailyUse()`),
   for the same reason as in test 12.
2. `admin` calls `DELETE /assistant/conversation`. The test checks `204`. A conversation left by
   an earlier run, or by hand, is ended.
3. `admin` sends `Hello, can you hear me?`. The test checks `200`, `language` `en`, and two
   messages: `seq` 1 from `person`, `seq` 3 from `assistant` with "Hello. I am the assistant of
   the shared calendar."
4. `admin` calls `DELETE /assistant/conversation` again. The test checks `204`.

## Test 14: the super-user converses as the Administrator of every calendar

1. The test signs in the super-user, deletes its items of daily use (`forgetDailyUse()`, for the
   same reason as in test 12) and ends its conversation (`204`).
2. The super-user sends `fake: book the slot of the journey for its User`, the sentence of
   another block (`docs/journeys/backend/assistant-booking-for-user.md`). At its first step the
   fake asks for `list_users` with the `calendarId` of the first calendar. The server reads the
   super-user's calendars, which are all the calendars, through the code of `GET /calendars`,
   finds the first among them with the role of the Administrator, and runs the read: the code of
   `GET /calendars/{calendarId}/users` for the first calendar, with the super-user's identity.
   The test checks `200`, `status` `working`, no proposal, and `remainingToday` `LIMIT` − 1.
3. In the stored conversation, the one request for a tool is `list_users` with the input
   `{ calendarId: <the first calendar's identifier> }` (`storedToolRequests()`).
4. The test reads the result Claude was given (`storedToolResults()`), a list `users`, and checks:
   - the names hold `Alice Liddell` and `Carla Fracci`;
   - they hold neither `Dario Fo`, a User of the second calendar alone, nor
     `Throw Away chat-invited`, whose link is pending, nor `Throw Away chat-nobody`;
   - every User of the list has exactly two fields, `name` and `userId`: no address of any kind.
5. The super-user calls `DELETE /assistant/conversation` (`204`): the step that would follow, the
   booking, is given up, and nothing is proposed.

The list may hold other names: the throw-away Users of a block stopped before its `afterAll`. The
test does not check that it holds nothing else. A User of the first calendar, sent the same
sentence, would be answered `unknown_tool` for `list_users`
(`docs/journeys/backend/assistant-admin-tools-refused.md` shows that answer for another tool).

## What the block leaves

`chat-nobody` and `chat-invited` are removed by the `afterAll`, their accounts and the pending
link. In the `assistant` table their items stay, under a `sub` no account has any more: for
`chat-nobody` a `META` with its conversation still open and `idle`, the entries of its four
messages and one item of daily use with `messages` 4; for `chat-invited` the same with two
messages and `messages` 2.

Bruno, Dario, the Administrator and the super-user are each left with no conversation: the
`META` holds `conversationId` `null`. The entries of the ended conversation stay in the
partition, with those of earlier runs, and the daily use for today says `messages` 1. The
super-user's ended conversation holds four entries: the message, the line of the application,
Claude's request and its result.

**Someone who was talking to the assistant on the local stack as Bruno, as Dario, as the
Administrator or as the super-user loses that conversation when this block runs**, and their
count of the day starts again.

The `calendar` table is not written by this block, but for the two throw-away people's own
items.

## If the block fails halfway

- A failed check skips the rest of its test only. Tests 8, 9 and 10 share the conversation of
  `chat-nobody`, and test 9 expects exactly its own two requests for tools in it. The other
  tests do not depend on one another.
- If test 12, 13 or 14 fails after a message, that person's conversation is not ended: the
  super-user's is left `working`. The next run's test ends it first.
- The `afterAll` removes the two throw-away people whatever happened, and the next run removes
  them again before making them (`removePersonIfPresent()`, straight in the local stack: every
  link of the person in the `calendar` table, then the account in cognito-local). The new
  accounts have new `sub`s, so nothing of a failed run is seen again.

## Where in the code

| What | Where |
|---|---|
| The routes, which ask for no calendar | `backend/src/handlers/getConversation.ts`, `backend/src/handlers/sendAssistantMessage.ts`, `backend/src/handlers/continueAssistant.ts`, `backend/src/handlers/confirmProposal.ts`, `backend/src/handlers/declineProposal.ts`, `backend/src/handlers/endConversation.ts` |
| The `401` | the API, before any handler |
| The tools a person is offered | `widestRole()` in `backend/src/lib/me.ts`: the Administrator's for a super-user and for a person with an accepted link as Administrator, the User's for anyone else; it makes the `role` of the `Identity` of `backend/src/assistant/conversation.ts` |
| The check of a request for a tool | `checkRequest()` in `backend/src/assistant/tools/run.ts`: the tool offered, the calendar among the person's, the tool of the person's role in that calendar, the input |
| The person's calendars | `calendarsOf()` in `backend/src/assistant/tools/listMyCalendars.ts`, the file of the tool `list_my_calendars`: the code of `GET /me` (`backend/src/handlers/getMe.ts`), or of `GET /calendars` (`backend/src/handlers/listCalendars.ts`) for a super-user |
| The two answers | `calendar_not_found` and the answer for a tool the person does not have (`unknownTool()`), in `backend/src/assistant/tools/run.ts` |
| The list of the Users | `backend/src/assistant/tools/listUsers.ts`, which runs `backend/src/handlers/listCalendarUsers.ts` |
| The fake's answers | `backend/tests/integration/fake-claude/answers.json`: the three sentences of tests 9 and 10 with `tool-list-my-calendars`, `tool-get-settings`, `tool-update-settings-horizon-57` and `text-last-tool-result`; the sentence of test 14 and its first answer, `tool-list-users` |
| Test helpers | in the file: `say()`, `sayAndRead()`, `conversation()`, `goOn()`, `confirm()`, `decline()`, `startAgain()`, `none()`, `lastSaid()`, `noSuchTool()`, `storedToolRequests()`, `storedToolResults()`, `storedEntries()`; in `backend/tests/integration/setup.ts`: `api()`, `signIn()`, `createPerson()`, `removePersonIfPresent()`, `subOf()`, `queryAssistantPartition()`, `forgetDailyUse()` |
| Constants | `HELLO`, `HELLO_ANSWER`, `NO_PROPOSAL`, `NO_CALENDAR`, `FOR_A_USER`, `ADA`, `LIMIT`; the file's `adminToken`; `FIRST_CALENDAR`, `SUPERUSER`, `BRUNO`, `DARIO` and their passwords, of `backend/tests/integration/setup.ts` |
