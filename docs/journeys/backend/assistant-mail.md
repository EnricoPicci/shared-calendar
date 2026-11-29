# The "a mail asked for through the assistant (3, 5.4, 5.5)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/assistant.test.ts` |
| `describe` | `a mail asked for through the assistant (3, 5.4, 5.5)` |
| Tests | 1. "a request for a mail: Claude asks for the tool, nothing is sent, and the proposal shows the two dates and the masked address"<br>2. "confirm: Claude is told the mail is on its way, and one mail comes to the User's own address"<br>3. "Don't: nothing is sent" |
| Runs against | the local stack: the API on port 3000 (`sam local start-api`), the functions' invoke on port 3001 (`npm run local:lambda`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake Claude on port 9230, the fake mail on port 8025 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[mail in the journeys](../concepts.md#mail-in-the-journeys),
[the assistant in the journeys](../concepts.md#the-assistant-in-the-journeys),
[the fake Claude](../concepts.md#the-fake-claude),
[steps, `continue` and the tools](../concepts.md#steps-continue-and-the-tools),
[a proposal, and its two buttons](../concepts.md#a-proposal-and-its-two-buttons),
[several calendars in one conversation](../concepts.md#several-calendars-in-one-conversation),
[the `assistant` table](../concepts.md#the-assistant-table),
[the calendar in the path](../concepts.md#the-calendar-in-the-path).

## What this block proves

- The tool `send_calendar_mail` is a change like the calendar's: asked for by Claude it sends
  nothing, and the proposal, worded by the server, shows the calendar's name, the two dates
  and the person's address masked (`docs/EMAIL_ARCHITECTURE.md` section 7,
  `docs/CONVERSATIONAL_ARCHITECTURE.md` section 5.5; `docs/MULTI_CALENDAR_ARCHITECTURE.md`
  section 11.1, "A proposal").
- Confirm runs the code of `POST /calendars/{calendarId}/mail`, for the calendar Claude named, with the person's identity, and the mail goes to
  the account's own address; Don't sends nothing.
- The address is the one the account signs in with, which the server reads through the code of
  `GET /me`: every account has one, so the proposal never lacks it.

## Who takes part

- **`chat-mail`**, a throw-away User of the first calendar made again for the block
  (`newUser()`). It signs in with the address `chat-mail@example.com` (`ADDRESS`,
  `addressOf('chat-mail')`), masked `c•••@example.com`. The new account has a new `sub`: no
  conversation, all of today's messages and all of today's five mails.
- **The fake Claude**: to the sentence `fake: e-mail me my appointments of the mail journey`
  (`ASK`) it first asks for `send_calendar_mail` with the `calendarId` of the first calendar, `from`
  `{{date+7}}` and `to` `{{date+13}}` (the answer `tool-send-mail-week`), then answers with the last result of a tool, word for word
  (`text-last-tool-result`). It asks the same for whoever writes.
- **The API**, the mailer it starts through `npm run local:lambda`, and **the fake mail**.

## Before the block starts

The file's `beforeAll` signs `admin` in and removes what an interrupted run of the calendar
blocks left; this block uses no calendar data. The block's `beforeAll` works out the two dates
the fake asks for, `from` (today + 7) and `to` (today + 13) in the calendar's zone
(`dayOfJourney()`), makes `chat-mail` again and signs it in, and makes the fake mail forget the
mails of `ADDRESS`.

## Test 1: the proposal, and nothing sent

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
  box rgb(250, 250, 247)
  participant T as the test
  participant A as the API, sendAssistantMessage
  participant C as the fake Claude
  participant M as the code of GET /me
  participant F as the fake mail
  end
  T->>A: 1 POST /assistant/messages
  A->>C: 2 the conversation and the tools
  C-->>A: 3 send_calendar_mail
  A->>M: 4 the person's details
  A-->>T: 5 awaiting_confirmation
  T->>F: 6 no mail
```

| Step | What happens |
|---|---|
| 1 | `chat-mail` sends `ASK` |
| 2 | the server asks Claude, with the User's tools, the mail tool among them |
| 3 | the fake asks for `send_calendar_mail` with `{ calendarId, from, to }`, the first calendar |
| 4 | the server checks the request (`checkRequest()`): the calendar is one of the person's, read through the code of `GET /me`. Then the tool checks the stage (`MAIL_STAGE` is `on` locally) and reads the User's own details, the address among them, through the code of `GET /me` again, inside the same function |
| 5 | it words the mail, puts the calendar's name before the sentence, saves the proposal and answers it; nothing is sent |
| 6 | three seconds later, the fake mail holds nothing for `ADDRESS` |

The test checks:

- the answer is `200`;
- the sentence the server writes for these dates (`assistantTexts('en').changes.sendCalendarMail`
  with the kind `mine` and the masked address) reads "Send your appointments from …day date month
  year… to …day date month year… to c•••@example.com.";
- the answer is `awaiting_confirmation`, with no line of progress and the proposal of that one
  sentence after `In the calendar "Studio Ada": ` (`inAda()`, which `proposalOf()` applies),
  its question "Make this change?" and its two buttons;
- the whole address appears nowhere in the answer;
- the one request for a tool stored in the conversation is `send_calendar_mail` with
  `{ calendarId: <the first calendar's>, from, to }` (`storedToolRequests()`);
- after three seconds the fake mail holds no mail for `ADDRESS`.

## Test 2: Confirm, and the mail

1. The test reads the conversation for the proposal's id and confirms it.
2. The server takes the proposal and runs the code of `POST /calendars/{calendarId}/mail` with `chat-mail`'s
   identity: the stage, the body, the address, the count of the day (now 1 of 5), then the mailer
   started in the background.
3. It saves the outcome and asks the fake Claude for its closing words, which are the result the
   server gave it.

The test checks:

- the answer is `200`, `idle`, and the proposal is the same sentence with the outcome `done` and
  no error;
- what Claude was given (the fake's words) is exactly `{ outcome: "done", message }`, the message
  saying the mail is on its way, and holds neither an `@` nor a `•`: nothing of the address;
- one mail comes to `ADDRESS` (`waitForMails()`), and only one, sent to `[ADDRESS]`, whose text
  says "You have no appointments in this period.": the new account has booked nothing.

The test then makes the fake mail forget the mails of `ADDRESS`.

## Test 3: Don't

`chat-mail` sends `ASK` again. The test checks the answer is `awaiting_confirmation` with the same
proposal. It declines it, and checks the answer is `idle`, with no proposal and the notice "Nothing
was changed.". Three seconds later the fake mail holds no mail for `ADDRESS`: the decline asks
neither the route nor Claude.

## What the block leaves

- **The account**: the `afterAll` removes `chat-mail`, its link to the calendar and its account in cognito-local (`removePersonIfPresent()`).
- **The fake mail**: the `afterAll` forgets the mails of `ADDRESS`.
- **The table `mail`**: the count of the day of `chat-mail`'s `sub`, 1, under a `sub` no account
  has any more; it expires after two days.
- **The table `assistant`**: the conversation of its `sub`, which nothing reads again; it
  runs out by itself.
- **The calendar**: unchanged; the link of `chat-mail` is removed with it.

## If the block fails halfway

A failed check skips the rest of its test; the later tests still run. Test 2 confirms the proposal
test 1 left: if test 1 failed before the proposal was made, test 2 fails too. Test 3 starts its own
proposal. The `afterAll` runs whatever happens, and the next run makes the account again, with a
new `sub`.

## Where in the code

| What | Where |
|---|---|
| The tool | `backend/src/assistant/tools/sendCalendarMail.ts`: its input is the calendar and the two dates, the dates checked with `MailCalendarBody` of `shared/src/mail/schemas.ts`; its `confirmation.read` checks `MAIL_STAGE`, reads `GET /me` (`backend/src/handlers/getMe.ts`), and proposes the call `POST /calendars/{calendarId}/mail`; its sentence is `sendCalendarMail` of `shared/src/assistant/texts.en.ts` and `texts.it.ts`, after `inCalendar` of the same files, with `maskAddress()` of `shared/src/mail/mask.ts` |
| The check of a request, and the calendar's name | `checkRequest()` and `proposeChange()` in `backend/src/assistant/tools/run.ts`; the person's calendars: `calendarsOf()` in `backend/src/assistant/tools/listMyCalendars.ts` |
| The confirmation | `backend/src/assistant/confirm.ts`, which reaches the route's handler `backend/src/handlers/sendCalendarMail.ts` through `backend/src/assistant/tools/changeHandlers.ts` |
| The fake's answers | `backend/tests/integration/fake-claude/answers.json`: the sentence `ASK`, the answers `tool-send-mail-week` and `text-last-tool-result` |
| Test helpers | in the file: `newUser()`, `say()`, `conversation()`, `confirm()`, `decline()`, `proposalOf()`, `inAda()`, `storedToolRequests()`, `dayOfJourney()`; in the block: `summary()`, `aMoment()`; in `backend/tests/integration/setup.ts`: `addressOf()`, `storedEntries()`, `signIn()`, `createPerson()`, `removePersonIfPresent()`, `mailsTo()`, `waitForMails()`, `forgetMailsTo()` |
| Constants | the block's `ASK`, `USERNAME`, `ADDRESS`; the file's `ADA` |
