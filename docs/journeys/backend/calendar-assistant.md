# The "assistant of a calendar" journeys, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/calendar-assistant.test.ts` |
| `describe` | the whole file, four blocks: `the assistant of a calendar: who reads it, who sets the platform’s key` (tests 1 to 4) and `a key of the calendar’s own: saved, refused by Anthropic, replaced, checked, removed` (tests 1 to 9) and `who pays a conversation: the calendar on the screen, its own key first, the platform’s when that key fails` (tests 1 to 12) and `which calendars the assistant works on: a calendar without the assistant is neither read nor changed` (tests 1 to 6) |
| Tests | First block: 1. "1. the calendar’s Administrator and the super-user read its assistant: the platform’s key allowed, no key of its own; a User is 403, the Administrator of the other calendar 404"<br>2. "2. only a super-user sets the platform’s key: the calendar’s Administrator and its User are 403, the other calendar’s Administrator 404, a body that is not a yes or a no 400, and nothing changes"<br>3. "3. the super-user turns it off: the calendar no longer has the assistant, and its Administrator, its people’s GET /me and the super-user’s list all say so; the other calendar is untouched"<br>4. "4. turned on again, the calendar is as it was"<br>Second block: 1. "1. a calendar with no key: the check answers "none" to its Administrator and to the super-user, and nothing is kept for it"<br>2. "2. a User of the calendar is 403 on the three routes and the Administrator of the other calendar 404; nothing is kept"<br>3. "3. what is not a key, and a key without the box ticked, is 400 invalid_request, and the answer does not repeat what was typed; a key Anthropic refuses is 400 assistant_key_refused; when Anthropic cannot be asked, 503; nothing is kept"<br>4. "4. the Administrator saves a key: the answer and GET …/assistant show its last four characters and the moment, never the key; the table keeps who saved it and no key; the check answers "accepted"; the super-user’s list says the calendar has a key"<br>5. "5. with a key of its own the calendar keeps the assistant when the super-user turns the platform’s key off"<br>6. "6. the super-user puts another key in its place: the last characters and who saved it change; a key Anthropic refuses, tried after, leaves the saved one"<br>7. "7. a key the table names and Parameter Store no longer holds is checked as "refused""<br>8. "8. the Administrator removes the key: with the platform’s key off the calendar has the assistant no more; nothing is kept; removing again answers the same"<br>9. "9. the platform’s key turned on again, the calendar is as the seed left it"<br>Third block: 1. "1. a calendar with no key of its own, allowed the platform’s: its people are answered with the platform’s key, and the conversation names the calendar as the one that pays"<br>2. "2. the Administrator saves a key: the calendar’s people are answered with it, with the calendar on the screen and, for a person of that calendar alone, without"<br>3. "3. a super-user is answered with the platform’s key, whatever calendar is on the screen, and their conversation names no calendar"<br>4. "4. a person of both calendars: the calendar on the screen pays; with none, or with one that is not theirs, the calendar they joined first"<br>5. "5. an own key %s: the platform’s key answers in its place while the calendar may use it, and nobody answers when it may not"<br>6. "6. an own key that Parameter Store no longer holds counts as refused: the platform’s key answers while allowed, nobody when not"<br>7. "7. Anthropic down while the own key is asked is no failure of the key: the platform’s key is not tried, though the calendar may use it, and the message waits"<br>8. "8. `continue` is asked with the keys its calendar has by then: after an outage, the key saved meanwhile answers"<br>9. "9. the closing words of a confirmation are asked with the key of the calendar the message chose"<br>10. "10. a person with no calendar has no assistant: 403 assistant_off, with nothing on the screen and with a calendar that is not theirs"<br>11. "11. a calendar with neither key has no assistant: 403 assistant_off for its people and nothing kept, also for a person who has another calendar; that person is answered in the other, and a super-user everywhere"<br>12. "12. a step that waits when its calendar loses the assistant: `continue` answers 403 assistant_off and the conversation is ended"<br>Fourth block: 1. "1. the list of the person’s calendars names the calendar without the assistant, with its role and the mark; the other carries none"<br>2. "2. a read of that calendar is answered to Claude in words: the assistant is not available for it, and nothing of the calendar"<br>3. "3. a change there is not proposed: the same answer, and nothing is booked"<br>4. "4. a super-user is not limited: the same read of the same calendar is answered with its settings"<br>5. "5. a proposal made while the calendar had the assistant, confirmed after it lost it: the change is refused with assistant_off, nothing is booked, and Claude is told in words"<br>6. "6. with the platform’s key allowed again the same change is proposed, confirmed and made" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake Claude on port 9230 and the fake Parameter Store on port 9231 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[the `calendar` table and its items](../concepts.md#the-calendar-table-and-its-items),
[a calendar's own key in the journeys](../concepts.md#a-calendars-own-key-in-the-journeys),
[the assistant in the journeys](../concepts.md#the-assistant-in-the-journeys),
[the fake Claude](../concepts.md#the-fake-claude).

## What this file proves

A calendar has the assistant when it has an Anthropic API key of its own, or when it may use the
platform's key, or both (`docs/CALENDAR_KEYS_ARCHITECTURE.md` sections 3.2 and 8). The first
block proves the second half: only a super-user says whether a calendar may use the platform's
key (its decision D4), the calendar's Administrator can read the setting but not change it, and
the setting shows in the three answers that carry it. The second block proves the first half:
the calendar's Administrator and a super-user save a key, put another in its place, remove it
and ask whether Anthropic accepts it (its sections 6.3 and 7); a key Anthropic refuses is never
saved; and no answer and no item of the table ever holds a key. The third block proves what the
keys are for: every request to Claude is asked with the keys of one calendar, the one that pays
(its sections 4 and 6). The calendar on the person's screen pays; its own key is tried first,
and the platform's steps in when that key itself fails and the calendar may use it; a calendar
with neither key has no assistant; and a super-user never spends a calendar's key. The fourth
block proves which calendars the assistant works on (its section 5): of a person's calendars,
only those that have the assistant are read and changed, whichever calendar pays; the list of
the person's calendars names the other with a mark; a change proposed while the calendar had
the assistant is refused at the confirmation once it lost it; and a super-user is not limited.

## Who takes part

- **The super-user** (`superuser@example.com`): the only one who may change the setting.
- **bruno**, the Administrator of the second seeded calendar, "Studio Bruno": reads the
  calendar's assistant, and is refused the change.
- **dario**, a User of "Studio Bruno": refused both.
- **alice**, a User of both seeded calendars: her `GET /me` shows the two calendars side by side.
- **The Administrator of the first calendar** (`admin@example.com`): to "Studio Bruno" a
  stranger, who must learn nothing of it.
- **A throw-away person with no calendar** (`keys-nobody`), in the third block alone: made with
  `createPerson()` and no link, removed at the end.

## The first block: the platform's key

### Before the block starts

The `beforeAll` signs the five people in and has the super-user set the platform's key as
allowed on "Studio Bruno", which is what the seed writes: an interrupted earlier run is repaired
that way. The file empties no table.

### Test 1: who reads a calendar's assistant

`GET /calendars/{calendarId}/assistant` on "Studio Bruno". The test checks that bruno and the
super-user are both answered `200` with exactly `{ calendarId, globalKeyAllowed: true, ownKey:
null, available: true }`: the platform's key allowed, no key of its own, so the calendar has the
assistant. dario, a User, is `403 forbidden`. The Administrator of the first calendar is `404
calendar_not_found`, the gate's answer for a calendar that is not the caller's.

### Test 2: only a super-user sets the platform's key

`PUT /calendars/{calendarId}/assistant/global-key` with `{ allowed: false }`. The test checks
that bruno and dario are `403 forbidden` and the first calendar's Administrator `404
calendar_not_found`. The super-user is `400 invalid_request` for an empty body, for a word in
the place of the yes or no, and for a body with a field too many. Then bruno reads the same
answer as in test 1. In the table, the test checks that the calendar's item still holds
`globalKeyAllowed: true`.

### Test 3: the platform's key turned off

1. The super-user sends `{ allowed: false }`. The test checks `200` with exactly `{ calendarId,
   globalKeyAllowed: false, ownKey: null, available: false }`: with no key of its own either, the
   calendar no longer has the assistant. bruno's read answers the same.
2. `GET /me` of bruno: the test checks that `calendars` is exactly "Studio Bruno" with the role
   `admin`, `assistant: false` and `assistantOwnKey: false`.
3. `GET /me` of alice: exactly "Studio Ada" with `assistant: true`, then "Studio Bruno" with
   `assistant: false`, both with `assistantOwnKey: false`. The answer says whether a calendar has
   the assistant and whether it has a key of its own, a yes or a no: nothing of the key itself.
4. `GET /calendars` of the super-user: the test checks that the calendar's `assistant` is
   exactly `{ ownKey: false, globalKeyAllowed: false }`.
5. The first calendar's Administrator reads their own calendar's assistant: still the platform's
   key allowed and `available: true`. One calendar's setting says nothing of another's.

In the table, the test checks that the calendar's item holds `globalKeyAllowed: false`.

### Test 4: turned on again

The super-user sends `{ allowed: true }`. The test checks the answer of test 1 from the write
and from bruno's read, `assistant: true` and `assistantOwnKey: false` in bruno's `GET /me`, and `{ ownKey: false,
globalKeyAllowed: true }` in the super-user's list. In the table, the item holds
`globalKeyAllowed: true` again.

### What the block leaves

"Studio Bruno" as the seed writes it: the `afterAll` sets the platform's key as allowed once
more, also after a failed test. Nothing else is written.

## The second block: a key of the calendar's own

The three routes of the key, all on "Studio Bruno": `PUT …/assistant/key` saves a key or puts
it in the place of another, `DELETE …/assistant/key` removes it, `POST …/assistant/key/check`
asks whether Anthropic accepts the saved one. bruno, dario, the super-user and the first
calendar's Administrator take part, as above.

### Before the block starts

The `beforeAll` signs the four people in, reads bruno's identifier from his `GET /me`, and puts
"Studio Bruno" as the seed writes it (`asSeeded()`): the platform's key allowed, the key
removed through the route, and the fake Parameter Store made to forget the calendar's key.

### Test 1: a calendar with no key

The check, asked by bruno and by the super-user: the test checks exactly `{ state: 'none' }`.
The test checks the fake Parameter Store holds no key for the calendar. In the table, the
calendar's item holds no `assistantKey`.

### Test 2: who is refused

dario, a User, sends the three requests: the test checks `403 forbidden` each time. The first
calendar's Administrator sends them: `404 calendar_not_found` each time. Nothing is kept, in
the fake Parameter Store or in the table.

### Test 3: what is not saved

1. bruno sends, one after the other: a key that does not start as Anthropic's keys do, a key
   too short, a good key with the box not ticked (`responsible: false`), a good key with no box
   at all. The box is the Administrator's word that the key's Anthropic account is theirs to
   answer for. The test checks `400 invalid_request` each time, and that the answer does not
   repeat the key that was typed.
2. A key that ends in `refused`: the fake Claude refuses it, and the test checks exactly `400 {
   error: 'assistant_key_refused', message: 'Anthropic does not accept this key' }`.
3. A key that ends in `unreachable`: the fake Claude answers as Anthropic overloaded, and the
   test checks `503 assistant_unavailable`. A key nobody could check is not saved.

The test checks nothing is kept, and that bruno still reads the answer of the first block's
test 1.

### Test 4: a key saved

bruno saves a key that ends in `Ab12`. The test checks `200` with exactly `{ calendarId,
globalKeyAllowed: true, ownKey: { endsWith: 'Ab12', setAt }, available: true }`, `setAt` an
instant, and that the answer's text does not hold the key. bruno and the super-user read the
same answer from `GET …/assistant`.

The test checks the fake Parameter Store now holds a key for the calendar. In the table, the
test checks that the calendar's `assistantKey` is exactly `{ endsWith: 'Ab12', setAt, setBy: {
id: bruno's, role: 'admin' }, responsibleAt }`, the two instants the one of the answer, and
that the whole item does not hold the key.

Then the check answers `{ state: 'accepted' }`, and the super-user's `GET /calendars` shows the
calendar's `assistant` as `{ ownKey: true, globalKeyAllowed: true }`.

### Test 5: the key is enough

The super-user turns the platform's key off. The test checks the answer still says `available:
true`, with the key's last characters; bruno's `GET /me` shows the calendar with `assistant:
true` and `assistantOwnKey: true`; the super-user's list shows `{ ownKey: true, globalKeyAllowed: false }`.

### Test 6: another key in its place

1. The super-user saves a key that ends in `Cd34`. The test checks `200` with `ownKey.endsWith`
   now `Cd34`. In the table, `assistantKey` holds `Cd34` and `setBy.role` is `superuser`.
2. bruno tries a key that ends in `refused`: `400 assistant_key_refused`. The test checks his
   read still answers the `Cd34` key, and the check `accepted`: a refused key never takes the
   place of a good one.

### Test 7: a key that is no longer there

The test makes the fake Parameter Store forget the calendar's key, while the table still names
it. The check answers `{ state: 'refused' }`: for the Administrator the remedy is the same,
save a key again. bruno saves the `Cd34` key again (`200`) and the check answers `accepted`.

### Test 8: the key removed

bruno sends the `DELETE`. The test checks `200` with exactly `{ calendarId, globalKeyAllowed:
false, ownKey: null, available: false }`: with the platform's key off too, the calendar has the
assistant no more. The fake Parameter Store holds no key for it; in the table the item holds no
`assistantKey`; the check answers `none`; bruno's `GET /me` shows `assistant: false` and `assistantOwnKey: false`. The
super-user sends the `DELETE` once more and is answered the same `200`: removing a key that is
not there is no error.

### Test 9: as the seed left it

The super-user turns the platform's key on again: the answer of the first block's test 1, and
`{ ownKey: false, globalKeyAllowed: true }` in the list.

### What the block leaves

"Studio Bruno" as the seed writes it: the `afterAll` runs `asSeeded()` again, also after a
failed test. Nothing else is written.

## The third block: who pays a conversation

Messages to the assistant, sent by dario, alice, bruno and the super-user, with "Studio Bruno"
or the first calendar, "Studio Ada", as the calendar on the screen (the `calendarId` of the
body of `POST /assistant/messages`).

**How the block sees which key was used.** A journey cannot read a log. It sends the sentence
"fake: which key were you asked with?", which the fake Claude answers with the last four
characters of the key the request came with: `none` for the platform's key of the local stack
(`not-a-key-the-fake-claude-checks-none`), `Ef56` or `Gh78` for the two keys the block saves.
The helper `keyFor()` ends the person's conversation, forgets their count of the day
(`forgetDailyUse()`), sends that sentence as the first message of a new conversation and gives
back those four characters, or the status and the code of a refusal. The other helper,
`storedPayer()`, reads the person's conversation item in the local `assistant` table
(`CONV#<sub>`, `META`) and gives its `payerCalendarId`: the calendar the conversation says pays.

**Keys that fail.** A key whose last word is `ratelimit`, `spendlimit`, `nocredit` or `down` is
accepted when it is saved (the list of models) and fails in that one way when a message is
asked with it.

### Before the block starts

The `beforeAll` signs the four people in, reads today's date in the calendar's time zone from
the settings of "Studio Bruno", writes the day's marks of the mail of a failing key for the
calendar's key and the platform's (`quietKeyAlerts()`,
[mail in the journeys](../concepts.md#mail-in-the-journeys)), so that the keys this block fails
mail nobody, and runs `asSeeded()`: the platform's key allowed, no key of the
calendar's own, each person's conversation ended and count of the day forgotten, the throw-away
person removed, and the block's own type, "Journey of the keys", taken out of "Studio Bruno"
with whatever hangs on it (`removeTypesAndTheirs()`).

### Test 1: the platform's key pays for a calendar with no key

dario asks with "Studio Bruno" on the screen: the answer is `none`, the platform's key. His
conversation names "Studio Bruno" as the one that pays: the calendar pays, with the platform's
key it is allowed.

### Test 2: a key of the calendar's own pays

bruno saves a key that ends in `Ef56` (`200`). dario asks with "Studio Bruno" on the screen:
`Ef56`. He asks with no calendar on the screen: `Ef56` again, since "Studio Bruno" is his only
calendar. bruno asks: `Ef56`.

### Test 3: a super-user never spends a calendar's key

The super-user asks with "Studio Bruno" on the screen: `none`. Their conversation's
`payerCalendarId` is `null`: no calendar pays for a super-user.

### Test 4: the calendar on the screen pays

alice is a User of both calendars. With "Studio Bruno" on the screen: `Ef56`, and her
conversation names "Studio Bruno". With "Studio Ada": `none` (that calendar has no key of its
own), and the conversation names "Studio Ada". With no calendar on the screen: `none` and
"Studio Ada" again, the calendar she joined first; the seed writes both of her links at the
same instant, and the calendar with the smaller identifier then comes first. With an identifier
that is no calendar's: the same as with none.

### Test 5: an own key that fails, three times

The same test for a key over its rate limit, one at its spending limit and one out of credit.
bruno saves the key (`200`). dario asks with "Studio Bruno" on the screen: `none`, the
platform's key answered in its place, in the same request; his conversation still names "Studio
Bruno". Then the super-user turns the platform's key off for "Studio Bruno" and dario asks
again. Nobody can answer now: `503 assistant_unavailable` for the rate limit, `503
assistant_budget_reached` for the spending limit and for the credit. alice, with "Studio Ada"
on the screen, is still answered (`none`): the key of one calendar is no matter of another. The
platform's key is turned on again.

### Test 6: a key that is no longer there

bruno saves the `Ef56` key and the test makes the fake Parameter Store forget it. dario asks:
`none`, the platform's key, because a key that cannot be read counts as refused. With the
platform's key off: `503 assistant_unavailable`. It is turned on again.

### Test 7: Anthropic down is not the key's fault

bruno saves a key that ends in `down`: a message asked with it is answered `529`, Anthropic
overloaded. dario asks with "Studio Bruno" on the screen, the platform's key allowed: `503
assistant_unavailable`. Had the platform's key been tried, the answer would have been `none`:
when Anthropic is down the second key would fare no better, and is not tried.

### Test 8: `continue` uses the keys the calendar has by then

bruno saves the `Ef56` key. dario sends "fake: an outage, then which key were you asked with?"
with "Studio Bruno" on the screen: the fake Claude answers the first request `529` and the same
request, asked again, with the key's four characters. The first answer is `503
assistant_unavailable`, and the message waits. bruno saves another key, which ends in `Gh78`.
dario sends `POST /assistant/continue`: `200`, and the answer is `Gh78`. The step is paid by the
calendar the message chose, with the key it has now.

### Test 9: the closing words of a confirmation

bruno makes the type "Journey of the keys" in "Studio Bruno" and opens 04:00 to 07:00 under it
thirteen days ahead. dario sends "fake: book me a slot of the second calendar, then which key
were you asked with?" with "Studio Bruno" on the screen: the fake Claude asks to book 05:00 of
that day, and the answer is a proposal that waits (`awaiting_confirmation`). dario confirms it.
The test checks `200`, the conversation `idle`, the booking `done`, and the closing words:
`Gh78`. The request for the closing words went with the key of the calendar the message chose.

### Test 10: a person with no calendar

The test makes the throw-away person with no link and signs them in. They ask with nothing on
the screen, and with "Studio Bruno" on it: `403 assistant_off` both times. A calendar that is
not theirs is treated as none, and they have no calendar that could pay.

### Test 11: a calendar with neither key

bruno removes the key and the super-user turns the platform's key off. dario asks with "Studio
Bruno" on the screen and with nothing on it: `403 assistant_off`, and he has no conversation
afterwards (nothing was kept). alice, with "Studio Bruno" on the screen: `403 assistant_off`,
though her other calendar has the assistant: the calendar on the screen decides. With "Studio
Ada" on the screen, and with nothing: `none`. The super-user, with "Studio Bruno" on the
screen: `none`. The platform's key is turned on again.

### Test 12: a step that waits when its calendar loses the assistant

dario sends "fake: overloaded" with "Studio Bruno" on the screen: `503 assistant_unavailable`,
and the conversation is `working`, its step waiting. The super-user turns the platform's key
off: "Studio Bruno" has no assistant now. dario sends `POST /assistant/continue`: the test
checks exactly `403` with `{ error: 'assistant_off', message: 'The assistant is not available
for this calendar' }`, and his conversation is gone (`conversationId: null`, no messages). With
the platform's key on again, dario asks and is answered `none`.

### What the block leaves

"Studio Bruno" as the seed writes it, the four people with no conversation and no count of the
day, no throw-away person, and no type "Journey of the keys" with its window and its
appointment: the `afterAll` runs `asSeeded()` again, also after a failed test.

## The fourth block: which calendars the assistant works on

alice is a User of both seeded calendars. She writes with the first, "Studio Ada", on her
screen: it may use the platform's key, so it pays, and her conversation is answered. The
second, "Studio Bruno", has no key of its own and, for most of the block, may not use the
platform's: it does not have the assistant. The fake Claude asks for "Studio Bruno" all the
same, and then says back, word for word, the result it was given
([the fake Claude](../concepts.md#the-fake-claude)): that is how the tests read what Claude was
told.

`ask(token, text)` ends the person's conversation, forgets their messages of the day, posts the
text with the first calendar on the screen and sends `POST /assistant/continue` while the
conversation is `working`: it gives the last answer, with the exchange ended or a proposal
waiting. `bookedInSecond()` is what is booked under the block's type on the block's day in
"Studio Bruno", read by its Administrator.

### Before the block starts

The `beforeAll` signs in the super-user, bruno and alice, reads today's date from the settings
of "Studio Bruno" and takes the block's day, thirteen days ahead: the day the fake Claude asks
to book, at 05:00. It runs the block's `asSeeded()` (the platform's key allowed, no key of the
calendar's own, the conversations of the super-user and of alice ended and their count of the
day forgotten, the type "Journey of the keys" taken out of "Studio Bruno" with whatever hangs on
it). Then bruno creates that type again and opens a window of it on the block's day, 04:00 to
07:00, both checked `201`, and the super-user turns the platform's key off for "Studio Bruno".

### Test 1: the list names the calendar, with the mark

alice asks "fake: which calendars do I have?": the fake Claude calls `list_my_calendars`. The
test checks that the exchange ends `200` and `idle`, and that the result holds exactly two
calendars: "Studio Ada" with its identifier and the role `user`, and nothing else; "Studio
Bruno" with its identifier, the role `user` and `assistant: false`.

### Test 2: a read is answered in words

alice asks "fake: what are the settings of the second calendar?": the fake Claude calls
`get_settings` with the identifier of "Studio Bruno". The request is answered before the
handler of the settings is called. The test checks that the exchange ends `200` and `idle` with
no proposal, that the result is `{ error: 'assistant_off', message }` with a message that holds
"The assistant is not available for this calendar", and that it holds neither `timeZone`, a
field of the settings, nor the calendar's name.

### Test 3: a change is not proposed

alice asks "fake: book me a slot of the second calendar": the fake Claude calls
`book_appointment` for 05:00 of the block's day in "Studio Bruno". The test checks the same
ending and the same result as in test 2, and that nothing is booked there.

### Test 4: a super-user is not limited

The super-user asks the question of test 2. The test checks that the exchange ends `200` and
`idle` and that the result is the settings of "Studio Bruno": a time zone and a cancellation
notice.

### Test 5: a proposal confirmed after the calendar lost the assistant

1. The super-user allows the platform's key: "Studio Bruno" has the assistant again.
2. alice asks for the booking of test 3. The test checks `200`, the status
   `awaiting_confirmation` and one action with no outcome yet, and keeps the proposal's
   identifier.
3. The super-user turns the platform's key off again.
4. alice confirms (`POST /assistant/proposals/{proposalId}/confirm`). The route of the booking
   is not called: the change is refused first. "Studio Ada" still pays, so Claude is asked for
   the closing words.

The test checks that the confirmation answers `200`, the conversation `idle`, the one action
`refused` with the error `assistant_off`; that the fake Claude's closing words are the same
`assistant_off` result as in test 2; and that nothing is booked.

### Test 6: allowed again, the change is made

The super-user allows the platform's key, alice asks for the booking and confirms it. The test
checks `200`, `idle` and the action `done` with no error, and that one appointment is now
booked on the block's day in "Studio Bruno".

### What the block leaves

"Studio Bruno" as the seed writes it, and no type "Journey of the keys" with its window: the
`afterAll` runs `asSeeded()` again, also after a failed test. The appointment of test 6 is
cancelled with the type's removal, and stays in the table as a cancelled one.

