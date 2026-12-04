# The "the mail of a failing key (6.4)" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/mail.test.ts` |
| `describe` | `the mail of a failing key (6.4)` |
| Tests | 1. "an own key at its spending limit, the platform's key allowed: the person is answered, and one mail goes at once to the calendar's Administrator, in Italian, and to the super-user, in English; nobody else gets one"<br>2. "a second message the same day, and an account out of credit, which is the same reason, send nothing more: the mark of the day is there"<br>3. "with the platform's key not allowed, the person reads that the assistant reached its spending limit, and the mail says that the assistant does not answer until then"<br>4. "a refused key has its own mail, with its own words and its own mark, the same day"<br>5. "a rate limit mails nobody; the platform's key at its limit, then refused, mails the super-user alone, one mail each, and names no calendar"<br>6. "the function in between starts the mailer for a failing key and for nothing else: the event of another kind of mail starts nothing" |
| Runs against | the local stack: the API on port 3000 (`sam local start-api`), the functions' invoke on port 3001 (`npm run local:lambda`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake Claude, the fake Parameter Store on port 9231, the fake mail on port 8025 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[a calendar's own key in the journeys](../concepts.md#a-calendars-own-key-in-the-journeys),
[mail in the journeys](../concepts.md#mail-in-the-journeys),
[the assistant in the journeys](../concepts.md#the-assistant-in-the-journeys),
[the calendar in the path](../concepts.md#the-calendar-in-the-path).

## What this block proves

- When a calendar's own Anthropic API key reaches its spending limit, has no credit left or is
  refused, a mail goes at once to the calendar's Administrator and to every super-user, each in
  their own language; when it is the platform's key, to the super-users alone; a rate limit
  sends no mail (`docs/CALENDAR_KEYS_ARCHITECTURE.md` section 6.4).
- The mail says what happens to the assistant meanwhile: it goes on with the platform's key when
  the calendar may use it, and does not answer otherwise. It never holds the key, a part of it,
  or the person who wrote to the assistant.
- One mail leaves per key, reason and local day: a mark in the table `mail` stops the second
  (`docs/CALENDAR_KEYS_ARCHITECTURE.md` section 9). A spending limit and an account out of
  credit are one reason; a refused key is another, with a mark and a mail of its own.
- The function between the assistant and the mailer, `keyAlert`, starts the mailer for a failing
  key and for nothing else: given the event of a closing mail, of a mail on demand or of an
  invitation, it starts nothing.

## Who takes part

- **`dario@example.com`** (seeded, `DARIO`), a User of the second calendar alone: writes to the
  assistant with the second calendar on the screen, so that calendar pays.
- **`alice@example.com`** (seeded), a User of the first calendar, which has no key of its own:
  her messages of test 5 are paid with the platform's key.
- **The Administrator of the second calendar** (the seeded `bruno@example.com`, `BRUNO`): saves
  the keys, and receives the mails about them. He reads Italian for the block.
- **The super-user** (the seeded `superuser@example.com`): turns the calendar's use of the
  platform's key on and off, and receives every mail of the block, in English.
- **The Administrator of the first calendar** (`admin@example.com`, `ADMIN`): takes no part, and
  must get no mail.
- **The fake Claude**, which fails by the last word of the key it is asked with (`spendlimit`,
  `nocredit`, `ratelimit`), and fails the platform's key for two scripted sentences.
- **`KeyAlertFunction` and the mailer**, both run by `npm run local:lambda`: the function that
  asks Claude starts the first in the background, which starts the second. **The fake mail**
  keeps the mails. **DynamoDB Local**, where the test reads and removes the marks, and **the
  fake Parameter Store**, where it removes a stored key.

## Before the block starts

The block needs nothing of the file's own `beforeAll` but the calendars' time zone (`zone`), the
journey's day (`day`, used in an event of test 6) and alice's token.

The block's own `beforeAll`:

1. Signs in the super-user, `bruno@example.com` and `dario@example.com`.
2. Takes `today`, today's date in the calendars' time zone: the sort key of a mark is
   `<today>#<reason>`.
3. Sets the language of `bruno@example.com` to Italian (`setLanguageOf()`) and removes the
   super-user's (`clearLanguageOf()`), so that he reads English.
4. Puts everything as the seed left it (`asSeeded()`): the second calendar may use the platform's
   key, and has no key of its own (the route's `DELETE`, then `forgetStoredKey()` in the fake
   Parameter Store); the conversations of dario and alice are ended; the marks of the second
   calendar's key (`KEYALERT#<its identifier>`) and of the platform's key (`KEYALERT#GLOBAL`)
   are removed for yesterday, today and tomorrow, both reasons (`forgetKeyAlerts()`); the fake
   mail forgets the mails of the four addresses the block reads.

Three helpers carry the story. `save(key)` is `PUT /calendars/{calendarId}/assistant/key` as
`bruno@example.com`, with the box ticked. `say(token, text, calendar)` ends the person's
conversation, forgets their messages of the day (`forgetDailyUse()`) and posts a first message
with that calendar on the screen: it gives the status of the answer. `markOf(calendarId, reason)`
reads one mark of today (`null` is the platform's key).

The local stack remembers no failure of a key (`ASSISTANT_BUDGET_MEMORY_SECONDS` is 0), so every
failing message starts `KeyAlertFunction` again: here the mark alone stops a second mail.

## Test 1: a key at its spending limit, the platform's key allowed

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
  box rgb(250, 250, 247)
  participant T as the test
  participant A as the API, assistant
  participant C as the fake Claude
  participant K as KeyAlertFunction
  participant M as the mailer
  participant F as the fake mail
  end
  T->>A: 1 the message
  A->>C: 2 own key
  C-->>A: spending limit
  A->>C: 3 platform's key
  C-->>A: the answer
  A-)K: 4 start
  A-->>T: 200
  K-)M: 5 start
  M->>F: 6 two mails
  T->>F: 7 waits and reads
```

| Arrow | What happens |
|---|---|
| 1 | `dario@example.com` writes "fake: which key were you asked with?" with the second calendar on the screen, after the Administrator saved a key that ends in `spendlimit` |
| 2, 3 | The calendar's own key is tried first and answers a spending limit; the calendar may use the platform's key, so the same request is asked again with it |
| 4 | The function starts `KeyAlertFunction` in the background with `{ calendarId, reason: "spend_limit" }`, and answers the person |
| 5 | `KeyAlertFunction` checks the event and starts the mailer with `{ kind: "key_alert", calendarId, reason }` |
| 6 | The mailer takes today's mark, finds the recipients and sends each a mail of their own |
| 7 | `waitForMails()` asks the fake mail until each address has one |

The test checks that:

- saving the key is `200`, and the message is answered `200`;
- `bruno@example.com` has exactly one mail, to him alone, from the stack's sender with its
  reply address, with no file; its subject is `Calendario «Studio Bruno»: la sua chiave Anthropic
  non ha più denaro da spendere`; its text holds the sentence that the assistant goes on
  answering with the platform's key meanwhile, in Italian; its HTML is a block `<div lang="it">`;
- the super-user has exactly one mail, to him alone, with no file; its subject is `Calendar
  "Studio Bruno": its Anthropic key has no money left to spend`; its text holds the same sentence
  in English, and where the limit is raised or credit bought;
- neither mail, in its subject, text or HTML, holds the key, the word `spendlimit`, `sk-ant`,
  dario's address or his first name;
- `admin@example.com` and `dario@example.com` have no mail.

In the table, the test checks that the mark of the second calendar for today and `spend_limit`
is `sent`, with the instant and a time to live.

## Test 2: the same day, nothing more

`dario@example.com` writes again: the key fails again, and the mailer is started again. The
Administrator then saves a key that ends in `nocredit`, and dario writes once more: an account
out of credit is the same reason, `spend_limit`. The test then runs the mailer itself, and waits
for it (`runMailer()` with `{ kind: 'key_alert', calendarId, reason: 'spend_limit' }`).

The test checks that the three messages are answered `200`, that the save is `200`, that the
mailer's run answers exactly `{ outcome: 'already_sent' }`, and that five seconds later
`bruno@example.com` and the super-user each still hold one mail.

## Test 3: the platform's key not allowed

The test removes the second calendar's marks and the mails, and the super-user turns the
platform's key off for the calendar (`PUT …/assistant/global-key` with `allowed: false`). The key
out of credit is still the calendar's. Now nothing can answer dario.

The test checks that the message is answered `503`, and that the two new mails hold the other
sentence: "Fino ad allora l'assistente non risponde in questo calendario." for
`bruno@example.com`, "The assistant does not answer in this calendar until then." for the
super-user.

## Test 4: a refused key

The Administrator saves a key the fake Claude accepts, and the test removes it from the fake
Parameter Store (`forgetStoredKey()`): the calendar's item still names a key that is no longer
there, which counts as a refused key. The mark of `spend_limit` of test 3 is still there, and
does not matter: `refused` has a mark of its own.

The test checks that:

- the save is `200` and dario's message `503` (the platform's key is still not allowed);
- `bruno@example.com` has exactly one mail, with the subject `Calendario «Studio Bruno»:
  Anthropic rifiuta la sua chiave` and the sentence that a new key is saved in the calendar's
  Settings, under Assistant, in Italian;
- the super-user's mail has the subject `Calendar "Studio Bruno": Anthropic refuses its key` and
  the sentence that the assistant does not answer until then.

In the table, the test checks that the mark of the second calendar for today and `refused` is
`sent`.

## Test 5: a rate limit, and the platform's key

1. The super-user allows the platform's key again, and the Administrator saves a key that ends
   in `ratelimit`. Dario's message is answered `200`, by the platform's key. No mail is started:
   a rate limit passes by itself.
2. `alice@example.com` writes "fake: a spending limit of our own" with the first calendar on the
   screen. The first calendar has no key of its own, so the platform's key is asked, and the fake
   Claude fails it with a spending limit: `503`. The super-user gets one mail.
3. Alice writes "fake: the key is refused": `503`, and a second mail to the super-user.

The test checks that:

- the save is `200`, dario's message `200`, alice's two messages `503`;
- after step 2 the super-user has exactly one mail, with the subject `The assistant is stopped:
  the platform's Anthropic key has no money left to spend` and the sentence that the assistant is
  stopped for every calendar that uses this key; nothing in it holds the name of either calendar;
- after step 3 the super-user has exactly two, the second with the subject `The assistant is
  stopped: Anthropic refuses the platform's key`;
- `bruno@example.com` and `admin@example.com` have no mail.

In the table, the test checks that the two marks of the platform's key for today, `spend_limit`
and `refused`, are `sent`, and that the second calendar's mark of `spend_limit` of test 3 is
still there.

## Test 6: the function in between

The test runs `KeyAlertFunction` itself (`runKeyAlert()`), once for each of five events: the
event of a closing mail (the one that leads to a calendar's deletion), of a mail on demand and
of an invitation, each as the mailer would accept it; a failing key with the reason `rate_limit`;
and a failing key with one field too many.

The test checks that:

- each of the five answers exactly `{ outcome: 'invalid_event' }`;
- the event `{ calendarId, reason: 'refused' }` answers `{ outcome: 'started' }`: the mailer is
  started, finds the mark of test 4 and sends nothing;
- the mailer itself, given the kind `key_alert` with the reason `rate_limit`, answers
  `invalid_event`, and with a calendar that does not exist `no_calendar`;
- five seconds later none of the four addresses has a mail;
- `GET /calendars/{calendarId}/assistant` of the second calendar is still `200`: the calendar is
  there, nothing was closed.

## What the block leaves

Nothing: the `afterAll` runs `asSeeded()` again (the platform's key allowed, no own key, no
conversation of dario or alice, no mark of the two keys, no mail of the four addresses) and
removes the language of `bruno@example.com`. The messages dario and alice wrote are not counted:
`say()` forgets the day's use before each.

## If the block fails halfway

The `afterAll` runs after a failed test too and puts the same state back; the next run's
`beforeAll` does it once more. A mail the mailer sends after the `afterAll` forgot the mails, for
a start still on its way, would stay in the fake mail for the three addresses until a journey
forgets them; the journeys that count mails forget them first.

## Where in the code

| What | Where |
|---|---|
| The message | `POST /assistant/messages`, `backend/src/handlers/sendAssistantMessage.ts`, `backend/src/assistant/exchange.ts` |
| Which key failed, and the start of the function | `backend/src/assistant/keyAlert.ts` (`failedKeys()`, `alertFailedKeys()`), `startKeyAlert()` of `backend/src/lib/lambdaInvoke.ts` |
| The function in between | `backend/src/handlers/keyAlert.ts` |
| The mail, its recipients and its mark | `backend/src/handlers/mailer.ts` (the kind `key_alert`), `takeKeyAlertMark()` of `backend/src/lib/mailDb.ts` |
| The events | `KeyAlertEvent` and `KeyAlertMailEvent` of `backend/src/lib/mailerEvent.ts` |
| The words | `keyAlertMailText()` of `shared/src/mail/texts.ts`, `shared/src/mail/texts.en.ts`, `shared/src/mail/texts.it.ts` |
| The fake Claude's failures | `backend/docker/fake-claude.mjs`, `backend/tests/integration/fake-claude/answers.json` |
| The helpers | `runKeyAlert()`, `runMailer()`, `forgetKeyAlerts()`, `keyAlertMarks()`, `forgetStoredKey()`, `waitForMails()`, `mailsTo()`, `forgetMailsTo()`, `forgetDailyUse()`, `setLanguageOf()`, `clearLanguageOf()` of `backend/tests/integration/setup.ts` |

## Background: the other journeys that make a key fail

The blocks "who pays" of `backend/tests/integration/calendar-assistant.test.ts` and "when Claude
cannot answer" of `backend/tests/integration/assistant.test.ts` make keys fail for their own
purpose. So that they mail nobody, each writes the day's marks first (`quietKeyAlerts()`): the
mailer is started, finds a mark and sends nothing.
