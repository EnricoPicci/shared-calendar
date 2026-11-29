# The "the calendar on the person's screen (4.2, 6)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/assistant.test.ts` |
| `describe` | `the calendar on the person's screen (4.2, 6)` |
| Tests | 1. "a message that names the calendar on screen, one of the person's: the line Claude receives names it, with its identifier and what the person is in it"<br>2. "a calendar that is not the person's is dropped without a trace: the answer and what Claude is sent are those of a message that names none"<br>3. "an identifier no calendar has is dropped the same way"<br>4. "an identifier that is not one is refused, and nothing is started"<br>5. "for the Administrator the line says so" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake Claude on port 9230 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[the assistant in the journeys](../concepts.md#the-assistant-in-the-journeys),
[the fake Claude](../concepts.md#the-fake-claude),
[the language of a conversation](../concepts.md#the-language-of-a-conversation),
[the line of the application, and the gaps in `seq`](../concepts.md#the-line-of-the-application-and-the-gaps-in-seq),
[several calendars in one conversation](../concepts.md#several-calendars-in-one-conversation),
[the Administrator's conversation in the journeys](../concepts.md#the-administrators-conversation-in-the-journeys),
[the `assistant` table](../concepts.md#the-assistant-table),
[the daily limit](../concepts.md#the-daily-limit).

## What this block proves

- The body of `POST /assistant/messages` may carry `calendarId`, the calendar on the person's
  screen (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.4, the row of the six `/assistant/…`
  routes). When it is one of the person's, the line of the application tells Claude its name,
  its identifier and what the person is in it, so that Claude can take it when the person names
  no calendar (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1, the row "The conversation";
  `docs/CONVERSATIONAL_ARCHITECTURE.md` section 4.2).
- When it is not one of the person's, whether it is somebody else's calendar or no calendar at
  all, the message is handled exactly as one that names none: the answer neither confirms nor
  denies that the calendar exists, and nothing of it reaches Claude.
- An identifier that is not well formed is `400 invalid_request`
  (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 6).

## Who takes part

- **`chat-screen`**: a throw-away User of the first calendar alone. The second calendar,
  "Studio Bruno", is not theirs.
- **The Administrator of the first calendar** (`admin@example.com`, `admin` on this page), in
  test 5 only.
- **The fake Claude**: every message of the block is `fake: say the line of the application`,
  which it answers with "The application told me: " and the line of the application it
  received, word for word. So the answer the person reads shows what Claude was told.

Nothing of either calendar is created or read by the tests: no type, no window, no appointment.

## Before the block starts

The block's `beforeAll` makes `chat-screen` again, an accepted User of the first calendar, and
signs them in (`newUser()`). A new account has no conversation and all of the day's messages.
The block sends five messages as `chat-screen`, and the local limit is 10.

## Test 1: a calendar of the person's is named in the line

`chat-screen` sends the sentence with `calendarId` set to the first calendar's identifier
(`say()` with its fourth argument). The handler asks the gate what the person is on that
calendar (`resolveAccess()`): an accepted User. It gives the core the message without the
identifier, and beside it the calendar's name, its identifier and the role. The line of the
application that follows the message (`timeLine()`) then holds one more sentence.

The test checks: `200`, and Claude's answer holds
`The calendar on the person's screen is "Studio Ada" ("calendarId": "<the first calendar's
identifier>"), where the person is a User.`

In the table, the test checks that the conversation holds three entries, of the roles `user`,
`system`, `assistant` (`storedEntries()`); that the second, the line of the application, holds
`The calendar on the person's screen is "Studio Ada"`; and that the first is the sentence
exactly as the person wrote it. The line is stored, so Claude is sent it again at every later
request; the person's own entry carries nothing of the calendar.

## Test 2: a calendar that is not the person's leaves no trace

The block's helper `exchange(calendarId?)` plays one whole conversation and gives it back as
one text:

1. it ends the conversation of `chat-screen` (`DELETE /assistant/conversation`, `204`);
2. it sends the sentence, with the given `calendarId` or with none, and checks `200`;
3. it puts together what the person was answered and what Claude is sent: the reply, and the
   stored entries of the conversation;
4. it takes out what differs from one request to the next whatever the message: the
   `conversationId` and `remainingToday` are set to `null`, each message keeps only `seq`,
   `from` and `text`, and the time of day in the line of the application becomes `HH:MM`.

The test plays it twice: with no `calendarId`, then with the identifier of the second calendar.
For the second one the gate answers that the calendar is not the person's, and the handler goes
on as if the body had named none. No request of this test fails.

The test checks:

- the text of the conversation without a calendar does not hold "on the person", and does hold
  "in the calendars' time zone": the line is there, without the sentence of test 1;
- the text of the conversation that named the second calendar is the same, character for
  character;
- it holds neither the second calendar's name nor its identifier.

The two texts could differ by one more thing the helper does not take out: the date, if local
midnight fell between the two conversations.

## Test 3: an identifier no calendar has

The same two conversations, the second with `NO_SUCH_CALENDAR`, an identifier of the right shape
that no calendar has. The test checks that the two texts are the same. Together with test 2: a
calendar of somebody else and a calendar that does not exist are answered alike, and both as no
calendar at all.

## Test 4: an identifier that is not one

The test ends the conversation, reads `GET /assistant/conversation`, then sends the sentence
with `calendarId` `studio-ada`, and once more with an empty `calendarId`. The body is checked
against the shared schema before anything else of it is used (`AssistantMessageBody`: an
optional identifier of 26 characters).

The test checks: `400` with `error` `invalid_request` for both; the conversation read again is
equal to what it was before; and that was no conversation (`conversationId` `null`). A refused
message is not counted for the day: the equality covers `remainingToday`.

## Test 5: for the Administrator

The test deletes the Administrator's items of daily use (`forgetDailyUse()`), ends their
conversation, and `admin` sends the sentence with the first calendar's identifier. The test
checks `200`, and that Claude's answer holds the same sentence as in test 1, ending "where the
person is the Administrator."

## What the block leaves

The `afterAll` ends the Administrator's conversation and removes `chat-screen`, the link and
the account (`removePersonIfPresent()`). Nothing was written to the `calendar` table but that
link.

In the `assistant` table the items of `chat-screen` stay under a `sub` no account has any
more: a `META` with no conversation in progress, since test 4 ended the last one and its
messages were refused; the entries of the five conversations of tests 1 to 3; and one item of
daily use with `messages` 5. The Administrator's conversation is ended, and their item of daily
use says `messages` 1 until the next block that talks as `admin` deletes it.

## If the block fails halfway

- No test needs another: tests 2 to 4 each end the conversation before they send, and test 5
  plays another person. Test 1 alone relies on a fresh account, for the count of three entries:
  `storedEntries()` reads the conversation in progress only.
- A failed check in test 2 or 3 leaves a conversation of `chat-screen` open; the next test ends
  it.
- When test 5 fails, the Administrator's conversation is still ended by the `afterAll`. If the
  run is stopped before the `afterAll`, the next block that talks as `admin` ends it before it
  starts, and `newUser()` removes `chat-screen` before making them again.

## Where in the code

| What | Where |
|---|---|
| The route | `POST /assistant/messages`: `backend/src/handlers/sendAssistantMessage.ts`, which asks `resolveAccess()` of `backend/src/lib/access.ts` about the calendar the body names and passes the core `screen`, or `null` |
| The body | `AssistantMessageBody` in `shared/src/assistant/schemas.ts` |
| The line of the application | `timeLine()` and `ScreenCalendar` in `backend/src/assistant/prompt.ts`; written into the conversation by `sendMessage()` in `backend/src/assistant/exchange.ts` |
| The role in the line | `calendarRole()` in `shared/src/calendar/calendars.ts` |
| The other routes | `GET` and `DELETE /assistant/conversation`: `backend/src/handlers/getConversation.ts`, `backend/src/handlers/endConversation.ts` |
| The fake's answer | the sentence and `text-application-line` in `backend/tests/integration/fake-claude/answers.json`; the mark `{{application-line}}` in `backend/docker/fake-claude.mjs` |
| Making the User | no route: `createPerson()` of `backend/tests/integration/setup.ts` (`newUser()`) |
| Test helpers | in the file: `newUser()`, `say()`, `conversation()`, `startAgain()`, `lastSaid()`, and the block's `exchange()`; in `backend/tests/integration/setup.ts`: `api()`, `storedEntries()`, `subOf()`, `forgetDailyUse()`, `removePersonIfPresent()` |
| Constants | the block's `USER`, `LINE` and `NO_SUCH_CALENDAR`; `ADA`, `BRUNOS`; `FIRST_CALENDAR` and `SECOND_CALENDAR` of `backend/tests/integration/setup.ts` |
