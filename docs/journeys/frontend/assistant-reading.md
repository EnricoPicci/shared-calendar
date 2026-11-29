# The "a reading driven by continue" journey, in simple words

| | |
|---|---|
| Test file | `frontend/tests/integration/assistant.test.ts` |
| `describe` | `a reading driven by continue` |
| Tests | 1. "load, with no conversation yet: an empty reply, with the messages the person may still send today"<br>2. "send: one request, and the reply says working with the line of the read; the service does not continue by itself"<br>3. "send again while the step waits: assistant_busy, a reason of its own"<br>4. "continue, repeated by the caller while the reply says working: one more request ends the exchange, with the answer made from what the calendar gave"<br>5. "load: the whole conversation, the person's message and the answer, in order"<br>6. "continue with nothing to continue: nothing_to_continue"<br>7. "end: the conversation is over, a load gives the empty reply again, and the day's count is kept"<br>8. "the calendar on screen reaches Claude: a service built with it has the application's line name it, one built with none does not" |
| Runs against | the local stack: the API on port 3000, cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake Claude on port 9230 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys),
[the assistant's service: one stream for six calls](../concepts.md#the-assistants-service-one-stream-for-six-calls),
[the assistant in the journeys](../concepts.md#the-assistant-in-the-journeys),
[the fake Claude](../concepts.md#the-fake-claude),
[the language of a conversation](../concepts.md#the-language-of-a-conversation),
[the line of the application, and the gaps in `seq`](../concepts.md#the-line-of-the-application-and-the-gaps-in-seq),
[steps, `continue` and the tools](../concepts.md#steps-continue-and-the-tools),
[several calendars in one conversation](../concepts.md#several-calendars-in-one-conversation),
[the daily limit](../concepts.md#the-daily-limit),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[windows and slots](../concepts.md#windows-and-slots),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving),
[the `assistant` table](../concepts.md#the-assistant-table).

## What this block proves

- `AssistantService` makes the calls `load`, `send`, `continue` and `end`, and notifies the
  outcome of each on its one stream, `outcome$`, with the call it answers
  (`docs/FRONTEND_SERVICES.md` sections 3.4 and 21.4).
- A call makes one request. When a reply says `working`, the service does nothing more: the
  caller calls `continue` (`docs/FRONTEND_SERVICES.md` section 8, decision 60;
  `docs/CONVERSATIONAL_ARCHITECTURE.md` section 5.1).
- Two refusals of the routes arrive as reasons of their own: `assistant_busy` on `send` and
  `nothing_to_continue` on `continue` (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 6).
- The reply is passed on as the server gave it: the text of the answer is still the text the
  server wrote (`docs/FRONTEND_SERVICES.md` section 21.5).
- A service built with a calendar sends that calendar with a message, and Claude is then told
  which calendar is on the person's screen; a service built with none sends none, and Claude is
  told of none (`docs/ARCHITECTURE.md` section 4, "The assistant's routes";
  `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1).

## Who takes part

- **`fe-assistant-read`**: a throw-away User of the first seeded calendar, "Studio Ada", that the
  block makes. It signs in with the address `fe-assistant-read@example.com` and talks to the
  assistant through one `AssistantService`, built with that calendar and kept for the whole
  block. In test 8 it also talks through a second one, built with no calendar.
- **The Administrator** of that calendar (`admin@example.com`): creates and removes the type and
  the window, and removes the User. It never talks to the assistant here.
- **The fake Claude**: answers for Anthropic. It knows the two sentences the block sends.

## Before the block starts

The file's `beforeAll` runs first:

- `refuseRealClaude()` (`frontend/tests/integration/claude.ts`) reads `backend/env.local.json` and
  throws unless the stack is wired to the fake Claude. No request has left yet.
- The Administrator signs in, by address (`signedIn('admin')`). The settings of the first
  calendar are loaded for the time zone, and `today` is today's date in that zone.

Every service of the calendar in this file is built with the first calendar's identifier
(`CALENDAR.id` of `frontend/tests/integration/local.ts`), so each of its requests goes to a route
under `/calendars/{calendarId}`.

Then the block's `beforeAll` calls the helper `open('fe-assistant-read', 'fe-assistant reading', 25)`:

1. it removes what an earlier run left. First the User, with `removePerson()`: when cognito-local
   has an account for the address, the helper signs in as the Administrator and calls
   `DELETE /calendars/{calendarId}/users/{userId}`; with no account it does nothing. Then, with
   `removeFromCalendar()`, the extra windows of the type `fe-assistant reading` from today to 28
   days ahead, and the type;
2. it creates the type `fe-assistant reading`;
3. it opens one extra window of that type, **05:00–07:00**, on the block's day: the 25th day after
   today. That is the day the fake asks the calendar for, in the first calendar, which the fake's
   request names by its identifier;
4. it makes the User with `createPerson()`, straight in the emulators: an account at
   cognito-local with a permanent password, and an accepted link as a User of the first calendar,
   written in DynamoDB Local. No invitation is sent. Then the User signs in. A new account has no
   conversation and all of the day's messages.

Last, the block builds the User's `AssistantService` with the first calendar's identifier, as the
page builds it with the calendar on screen.

Other journeys' data may lie on that day too. The block looks only at its own window.

## The story

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    autonumber
    box rgb(250, 250, 247)
        participant T as the test
        participant S as AssistantService
        participant API as API (local)
        participant C as fake Claude
    end
    T->>S: send(the sentence)
    S->>API: POST /assistant/messages
    API->>C: the conversation and the tools
    C-->>API: use get_calendar for day 25
    Note over API,C: the API runs the read and saves its result
    API-->>S: 200, status working
    S-->>T: outcome of send, the reply
    T->>S: continue()
    S->>API: POST /assistant/continue
    API->>C: the conversation, with the result
    C-->>API: a text, the result word for word
    API-->>S: 200, status idle
    S-->>T: outcome of continue, the reply
```

The picture is the exchange of tests 2 and 4.

## Test 1: load, with no conversation yet

`fe-assistant-read` calls `load()`, which sends `GET /assistant/conversation`. The outcome arrives
on `outcome$` and says `call: 'load'`. The test checks that the reply is the empty one:
`conversationId` and `language` are `null`, `status` is `idle`, `messages` is empty, `activity`
and `proposal` are `null`, and `remainingToday` is a number. It keeps that number as `atFirst`,
and checks that it is more than zero. The later tests count from it, so the block does not need
to know the local limit.

## Test 2: send, and the reply says `working`

`fe-assistant-read` calls `send()` with the sentence
`fake: what is open on the day of the journey?`, written with two spaces before it and a line
break after it. A spy on `fetch` counts the requests.

The test checks that:

- **exactly one request left**. The reply says `working`, and the service did not call
  `continue` by itself;
- the reply has a `conversationId` that is a ULID, the language `en`, the status `working`, and
  the line of progress `Looking at the calendar…` in `activity`;
- `messages` holds one message, from `person`, whose text is the sentence **without** the spaces
  and the line break. The service sends what the shared schema `AssistantMessageBody` made of the
  text, which trims it. Nothing of the read is among the messages;
- `proposal` is `null`, and `remainingToday` is `atFirst - 1`: the message counted.

What happened on the server: the fake asked for the tool `get_calendar` for the block's day in
the first calendar, the server ran that read with the User's identity and saved its result, and
answered at once. The answer in words is still to come: it is the next step. The request's body
also carried the calendar the service was built with; no check of this test looks at it, test 8
does.

## Test 3: send again while the step waits

`fe-assistant-read` sends another message, `Hello, can you hear me?`. The API refuses it, because
a step of the exchange is waiting. The test checks that the outcome says `call: 'send'`, the
status `failure` and the reason `assistant_busy`. The request left: this is the API's answer, not
a check of the service.

## Test 4: continue, repeated by the caller

1. `fe-assistant-read` calls `load()`. The test checks that the conversation still says `working`,
   with the same line `Looking at the calendar…`. A page loaded again at this moment would see
   the same.
2. The helper `untilTheExchangeEnds()` does what the screen's logic does: while the last reply
   says `working`, it calls `continue()` and waits for its outcome, at most
   `ASSISTANT_LIMITS.modelRequestsPerMessage` times. It collects the messages each reply adds.
   The test hands it the reply of step 1 with its `messages` emptied: `load` gives every message
   of the conversation, the person's included, and the test wants only what the steps add.

The test checks that:

- the helper continued **once**;
- the last reply says `idle`, with `activity` and `proposal` `null` and `remainingToday` still
  `atFirst - 1`: `continue` is not a message of the day;
- the one message added is from `assistant`.

The fake's second answer is the result of the tool, word for word, so the text of that message is
JSON: what Claude was given of the calendar. The test reads it and checks that:

- it holds exactly one day with the block's date;
- that day's `windows` include `{ start: '05:00', end: '07:00', type: 'fe-assistant reading' }`:
  local times, and the type by its name;
- that day's `freeSlots` include `05:00` and `06:00`;
- the text does not contain the id of the type: a User is given the type by its name.

That the text can be read as JSON at all shows that the service passed it on as written.

## Test 5: load, the whole conversation

`fe-assistant-read` calls `load()` again. The test checks that the reply says `idle`, the language
`en` and `remainingToday` `atFirst - 1`; that `messages` holds two messages, from `person` then
from `assistant`; that the first one's text is the sentence; and that its `seq` is lower than the
second's. `load` gives every message of the conversation; the other calls give only the messages
their request added.

## Test 6: continue with nothing to continue

`fe-assistant-read` calls `continue()` while the conversation waits for the person. The API
answers `409`. The test checks that the outcome says `call: 'continue'`, the status `failure` and
the reason `nothing_to_continue`.

## Test 7: end

`fe-assistant-read` calls `end()`, which sends `DELETE /assistant/conversation`. The route answers
`204` with no body. The test checks that the outcome is exactly `{ call: 'end', status: 'success' }`.

Then it calls `load()` and checks that the reply is the empty one again, with `remainingToday`
`atFirst - 1`: ending a conversation does not give the message back.

## Test 8: the calendar on screen reaches Claude

The test sends one sentence twice, `fake: say the line of the application`, each time in a
conversation of its own. The fake answers that sentence with the line the application gave it
after the person's message, word for word, so the answer shows what Claude was told.

1. **Through the block's service, built with the first calendar.** `fe-assistant-read` calls
   `send()` with the sentence. The service puts `calendarId`, the calendar it was built with, in
   the body of `POST /assistant/messages`. The server finds that the calendar is the person's and
   ends the line of the application with a sentence that names it. Then the User calls `end()`.
2. **Through a second service, built with no calendar** (`new AssistantService(API, user)`, the
   same signed-in User). It sends the same sentence, with no `calendarId` in the body, and ends
   the conversation.

The test checks that:

- each `send` adds two messages, from `person` then from `assistant`: the fake answers in words
  at once, there is nothing to continue;
- each `end` gives exactly `{ call: 'end', status: 'success' }`;
- the first answer contains
  `The calendar on the person's screen is "Studio Ada" ("calendarId": "00000000000000000000000000"), where the person is a User.`,
  written in the test with `CALENDAR.name` and `CALENDAR.id`;
- the second answer does not contain the words `on the person's screen`.

The two messages count for the day: three of the day's messages are used when the block ends. No
check looks at `remainingToday` here.

## What the block leaves

The block's `afterAll` calls `close()`: the User is removed from the calendar through
`DELETE /calendars/{calendarId}/users/{userId}`, as the Administrator, then the window is
deleted, then the type. The User has no appointment, so the removal cancels nothing: it deletes
the link, and ends the account, whose only link it was
([an account with no link](../concepts.md#an-account-with-no-link)). Nothing of the block stays
in the calendar. The `assistant` table keeps the items of the three ended conversations and the
day's count of three messages, under an account that does not exist. Nobody reads them; in the
cloud they would expire by themselves, which DynamoDB Local may never do.

## If the block fails halfway

A failed test does not stop the block: the later tests run, and each needs what the ones before
it did.

- Tests 2, 4, 5 and 7 use `atFirst`, which test 1 sets.
- Tests 3 and 4 need the message of test 2. Without it no step waits: the second message of test
  3 is answered instead of refused, and there is nothing to continue in test 4.
- Tests 5 and 6 need the `continue` of test 4. Without it the conversation still says `working`:
  test 5 does not find `idle`, and the `continue` of test 6 succeeds instead of being refused.
- Test 8 needs a conversation that is not `working`: while a step waits, its first `send` is
  refused with `assistant_busy`. It ends each of its two conversations itself; a failure between
  a `send` and its `end` leaves a conversation open, which goes out of reach with the account.

The `afterAll` runs in any case and removes the User, the window and the type. Should the run be
killed before it, the next run's `open()` removes them first: the User through
`DELETE /calendars/{calendarId}/users/{userId}`, found by the account of its address.

If hours somebody else opened lie on the block's day between 05:00 and 07:00, opening the window
fails with `availability_overlap` in the `beforeAll`, and every test of the block fails. The
block cannot move elsewhere: the fake's answer fixes the day.

## Where in the code

| What | Where |
|---|---|
| The calls | `AssistantService` (`frontend/src/services/assistant.service.ts`), all on the stream `outcome$`: `load()` → `GET /assistant/conversation`; `send(text)` → `POST /assistant/messages`, with `calendarId` in the body when the service was built with a calendar; `continue()` → `POST /assistant/continue`; `end()` → `DELETE /assistant/conversation` |
| The outcomes | `AssistantOutcome` (`frontend/src/services/assistant.types.ts`); the reply is the shared `AssistantReply` |
| One call and its outcome | the helpers `ask()` and `reply()` of the test file, on `outcome()` of `frontend/tests/integration/local.ts` |
| The loop | the helper `untilTheExchangeEnds()` |
| The stage | the helpers `open()`, `close()` and `removeFromCalendar()` of the test file; `createPerson()`, `removePerson()`, `addressOf()`, `signIn()` and `signedIn()` of `frontend/tests/integration/local.ts`; `refuseRealClaude()` in `frontend/tests/integration/claude.ts` |
| The calendar | `CALENDAR` of `frontend/tests/integration/local.ts`, the first seeded calendar: its `id` and its `name`, "Studio Ada"; `calendarPath()` of `frontend/src/services/api.ts` |
| The line of the application | `timeLine()` in `backend/src/assistant/prompt.ts` |
| Constants | `USER` (`fe-assistant-read`), `TYPE` (`fe-assistant reading`), `ASK` and `LINE` (the two sentences), `PREFIX` (`fe-assistant `), `DAYS_AHEAD` (28) |
| What the fake answers | `backend/tests/integration/fake-claude/answers.json`, under each sentence |
