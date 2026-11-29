# The "who may talk to the assistant (6)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/assistant.test.ts` |
| `describe` | `who may talk to the assistant (6)` |
| Tests | 1. "GET /assistant/conversation without a token is 401 (API Gateway answers)"<br>2. "DELETE /assistant/conversation without a token is 401 (API Gateway answers)"<br>3. "POST /assistant/messages without a token is 401 (API Gateway answers)"<br>4. "POST /assistant/continue without a token is 401 (API Gateway answers)"<br>5. "POST /assistant/proposals/01ARZ3NDEKTSV4RRFFQ69G5FAV/confirm without a token is 401 (API Gateway answers)"<br>6. "POST /assistant/proposals/01ARZ3NDEKTSV4RRFFQ69G5FAV/decline without a token is 401 (API Gateway answers)"<br>7. "GET /assistant/conversation with the token of a person with no link to the calendar is 404 calendar_not_found"<br>8. "POST /assistant/messages with the token of a person with no link to the calendar is 404 calendar_not_found"<br>9. "POST /assistant/continue with the token of a person with no link to the calendar is 404 calendar_not_found"<br>10. "POST /assistant/proposals/01ARZ3NDEKTSV4RRFFQ69G5FAV/confirm with the token of a person with no link to the calendar is 404 calendar_not_found"<br>11. "POST /assistant/proposals/01ARZ3NDEKTSV4RRFFQ69G5FAV/decline with the token of a person with no link to the calendar is 404 calendar_not_found"<br>12. ""New conversation" is open to that person all the same: 204, with nothing to end"<br>13. "a person whose invitation still waits, and the Administrator and a User of the second calendar alone, are answered the same 404"<br>14. "stored nothing for the person with no link"<br>15. "the Administrator has a conversation of their own, like a User"<br>16. "the super-user, who holds no link, converses as the Administrator of the calendar: Claude is given the list of its Users, a read of the Administrator alone" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake Claude on port 9230 (`RUN_INTEGRATION=1`) |

Tests 1 to 6 are one `it.each` with a row per route, and tests 7 to 11 are another, with a row
per route but `DELETE /assistant/conversation`. The id in the two proposal routes is the file's
`NO_PROPOSAL`, a well-formed id that names no proposal.

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the assistant in the journeys](../concepts.md#the-assistant-in-the-journeys),
[a proposal, and its two buttons](../concepts.md#a-proposal-and-its-two-buttons),
[the fake Claude](../concepts.md#the-fake-claude),
[steps, `continue` and the tools](../concepts.md#steps-continue-and-the-tools),
[the Administrator's tools](../concepts.md#the-administrators-tools),
[the language of a conversation](../concepts.md#the-language-of-a-conversation),
[the line of the application, and the gaps in `seq`](../concepts.md#the-line-of-the-application-and-the-gaps-in-seq),
[the `assistant` table](../concepts.md#the-assistant-table),
[the daily limit](../concepts.md#the-daily-limit).

## What this block proves

- The assistant works on the first calendar, and what a person may do with it comes from their
  link to that calendar, read in the table at every request
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 8.1).
- Without a token the answer is `401`. With a valid token of a person who holds no accepted link
  to the calendar, five of the six routes answer `404 calendar_not_found`, the answer of a
  calendar that does not exist, and nothing is stored. That is so for a person with no link at
  all, for one whose invitation still waits, and for the Administrator and a User of the second
  calendar alone.
- `DELETE /assistant/conversation` is open to every valid token: a conversation is its person's,
  whatever calendar they may enter.
- The Administrator talks to the assistant as a User does.
- The super-user holds no link and converses as the Administrator of the calendar: Claude's
  request for `list_users`, a tool of the Administrator alone, is run, and what Claude is given
  is the accepted Users of the first calendar, each as an identifier and a name.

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
  nothing, and test 16 finds them in a list.
- **The fake Claude**: answers the Administrator's message, and asks for `list_users` at the
  first step of the super-user's sentence.
- **The test itself**, reading the `assistant` table directly and, for the count of the day of
  the two seeded accounts that send a message, deleting from it.

## Before the block starts

The file's `beforeAll` signs in `admin`; what else it does concerns the blocks that use the
calendar, not this one.

**The block's `beforeAll`** removes `chat-nobody` and `chat-invited` if an earlier run left them
(`removePersonIfPresent()`), then makes both straight in the local stack with `createPerson()`:
`chat-nobody` with `calendarId: null`, so an account in cognito-local and no link;
`chat-invited` with a link to the first calendar in the state `pending`. No route makes either.
Then it signs both in.

## Tests 1 to 6: no token

Each of the six routes is called with no `Authorization` header (`POST /assistant/messages` with a valid body, the other three `POST`s with none, as they take none). The
test checks `401`. The handler never runs: the API answers before it, as for every route
(`docs/ARCHITECTURE.md` section 4, "Conventions").

## Tests 7 to 11: a token with no link to the calendar

Each of the five routes is called with the token of `chat-nobody` (`POST /assistant/messages`
with a valid body, the other three `POST`s with none). The token is valid, so the request reaches
the handler; the handler asks the gate for the person's access to the first calendar
(`enterCalendar()`), which finds no link and answers. The test checks `404` and the body exactly
`{ error: "calendar_not_found", message: "No calendar with this identifier" }`. The gate comes
before the id of a proposal is looked at, so tests 10 and 11 answer `calendar_not_found`, not
`proposal_not_found`.

## Test 12: "New conversation" all the same

`chat-nobody` calls `DELETE /assistant/conversation`. The test checks `204` with no body: the
route asks for no calendar. There is nothing to end, and the route answers the same.

## Test 13: other people who cannot enter

The test signs in Bruno and Dario. For each of three tokens, `chat-invited`'s, Bruno's and
Dario's, it:

1. calls `GET /assistant/conversation` and checks `404` with the same body as in tests 7 to 11;
2. sends `Hello, can you hear me?` with `POST /assistant/messages` and checks the same `404`;
3. checks in the table that the partitions `CONV#<sub>` and `USAGE#<sub>` of that person are
   empty: no conversation was started and no message counted.

So an invitation not yet accepted opens nothing, and being the Administrator or a User of
another calendar opens nothing here.

## Test 14: nothing stored

In the table, the test checks that the partitions `CONV#<sub>` and `USAGE#<sub>` of `chat-nobody`
are empty: the refusals came before the conversation was read or written, for the message of
test 8 too, and the `DELETE` of test 12 had nothing to write.

## Test 15: the Administrator's own conversation

1. The test deletes the Administrator's items of daily use in the table (`forgetDailyUse()`).
   `admin` is a seeded account, the same at every run, so its count of the day would grow run
   after run until the message below were refused with `429`.
2. `admin` calls `DELETE /assistant/conversation`. The test checks `204`. A conversation left by
   an earlier run, or by hand, is ended.
3. `admin` sends `Hello, can you hear me?`. The test checks `200`, `language` `en`, and two
   messages: `seq` 1 from `person`, `seq` 3 from `assistant` with "Hello. I am the assistant of
   the shared calendar."
4. `admin` calls `DELETE /assistant/conversation` again. The test checks `204`.

## Test 16: the super-user converses as the Administrator

1. The test signs in the super-user, deletes its items of daily use (`forgetDailyUse()`, for the
   same reason as in test 15) and ends its conversation (`204`).
2. The super-user sends `fake: book the slot of the journey for its User`, the sentence of
   another block (`docs/journeys/backend/assistant-booking-for-user.md`). At its first step the
   fake asks for `list_users`. The server runs the read: the code of
   `GET /calendars/{calendarId}/users` for the first calendar, with the super-user's identity.
   The test checks `200`, `status` `working`, no proposal, and `remainingToday` `LIMIT - 1`.
3. In the stored conversation, the one request for a tool is `list_users` with an empty input
   (`storedToolRequests()`).
4. The test reads the result Claude was given (`storedToolResults()`), a list `users`, and checks:
   - the names hold `Alice Liddell` and `Carla Fracci`;
   - they hold neither `Dario Fo`, a User of the second calendar alone, nor
     `Throw Away chat-invited`, whose link is pending, nor `Throw Away chat-nobody`;
   - every User of the list has exactly two fields, `name` and `userId`: no address of any kind.
5. The super-user calls `DELETE /assistant/conversation` (`204`): the step that would follow, the
   booking, is given up, and nothing is proposed.

The list may hold other names: the throw-away Users of a block stopped before its `afterAll`. The
test does not check that it holds nothing else. A User, sent the same sentence, would be answered
`unknown_tool` for `list_users`
(`docs/journeys/backend/assistant-admin-tools-refused.md` shows that answer for another tool).

## What the block leaves

`chat-nobody` and `chat-invited` are removed by the `afterAll`, their accounts and the pending
link; neither ever had an item in the `assistant` table, and neither have Bruno and Dario.

The Administrator is left with no conversation: its `META` holds `conversationId` `null`. The
three messages of the ended conversation stay in its partition, with those of earlier runs. Its
daily use for today says `messages` 1. The same holds for the super-user, whose ended
conversation holds four entries: the message, the line of the application, Claude's request and
its result.

**Someone who was talking to the assistant as the Administrator or as the super-user on the local
stack loses that conversation when this block runs**, and their count of the day starts again.

## If the block fails halfway

- A failed check skips the rest of its test only; the tests of this block do not depend on one
  another, but for test 14, which reads what tests 7 to 12 must not have written.
- If test 15 fails after the message, the Administrator's conversation is not ended. The next
  run's test 15 ends it first. The same for the super-user's in test 16, which is left `working`.
- The `afterAll` removes the two throw-away people whatever happened, and the next run removes
  them again before making them (`removePersonIfPresent()`, straight in the local stack: every
  link of the person in the `calendar` table, then the account in cognito-local).

## Where in the code

| What | Where |
|---|---|
| The gate | `enterCalendar()` of `backend/src/lib/access.ts`, called for the first calendar (`assistantCalendar()` of `backend/src/assistant/tools/calendarPath.ts`) by `backend/src/handlers/getConversation.ts`, `backend/src/handlers/sendAssistantMessage.ts`, `backend/src/handlers/continueAssistant.ts`, `backend/src/handlers/confirmProposal.ts` and `backend/src/handlers/declineProposal.ts`: no access, `404 calendar_not_found` |
| The route with no gate | `backend/src/handlers/endConversation.ts` |
| The `401` | the API, before any handler |
| The super-user as the Administrator | `enterCalendar()`, whose `role` is `admin` for a super-user; the `Identity` of `backend/src/assistant/conversation.ts` |
| The list of the Users | `backend/src/assistant/tools/listUsers.ts`, which runs `backend/src/handlers/listCalendarUsers.ts` |
| The fake's answers | `backend/tests/integration/fake-claude/answers.json`: the sentence of test 16 and its first answer, `tool-list-users` |
| Test helpers | in the file: `say()`, `conversation()`, `startAgain()`, `storedToolRequests()`, `storedToolResults()`, `storedEntries()`; in `backend/tests/integration/setup.ts`: `api()`, `signIn()`, `createPerson()`, `removePersonIfPresent()`, `subOf()`, `queryAssistantPartition()`, `forgetDailyUse()` |
| Constants | `HELLO`, `HELLO_ANSWER`, `NO_PROPOSAL`, `LIMIT`; the file's `adminToken`; `ADMIN`, `SUPERUSER`, `BRUNO`, `DARIO` and their passwords, of `backend/tests/integration/setup.ts` |
