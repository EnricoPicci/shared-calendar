# The "assistant of a calendar" journeys, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/calendar-assistant.test.ts` |
| `describe` | the whole file, two blocks: `the assistant of a calendar: who reads it, who sets the platform’s key` (tests 1 to 4) and `a key of the calendar’s own: saved, refused by Anthropic, replaced, checked, removed` (tests 1 to 9) |
| Tests | First block: 1. "1. the calendar’s Administrator and the super-user read its assistant: the platform’s key allowed, no key of its own; a User is 403, the Administrator of the other calendar 404"<br>2. "2. only a super-user sets the platform’s key: the calendar’s Administrator and its User are 403, the other calendar’s Administrator 404, a body that is not a yes or a no 400, and nothing changes"<br>3. "3. the super-user turns it off: the calendar no longer has the assistant, and its Administrator, its people’s GET /me and the super-user’s list all say so; the other calendar is untouched"<br>4. "4. turned on again, the calendar is as it was"<br>Second block: 1. "1. a calendar with no key: the check answers "none" to its Administrator and to the super-user, and nothing is kept for it"<br>2. "2. a User of the calendar is 403 on the three routes and the Administrator of the other calendar 404; nothing is kept"<br>3. "3. what is not a key, and a key without the box ticked, is 400 invalid_request, and the answer does not repeat what was typed; a key Anthropic refuses is 400 assistant_key_refused; when Anthropic cannot be asked, 503; nothing is kept"<br>4. "4. the Administrator saves a key: the answer and GET …/assistant show its last four characters and the moment, never the key; the table keeps who saved it and no key; the check answers "accepted"; the super-user’s list says the calendar has a key"<br>5. "5. with a key of its own the calendar keeps the assistant when the super-user turns the platform’s key off"<br>6. "6. the super-user puts another key in its place: the last characters and who saved it change; a key Anthropic refuses, tried after, leaves the saved one"<br>7. "7. a key the table names and Parameter Store no longer holds is checked as "refused""<br>8. "8. the Administrator removes the key: with the platform’s key off the calendar has the assistant no more; nothing is kept; removing again answers the same"<br>9. "9. the platform’s key turned on again, the calendar is as the seed left it" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake Claude on port 9230 and the fake Parameter Store on port 9231 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[the `calendar` table and its items](../concepts.md#the-calendar-table-and-its-items),
[a calendar's own key in the journeys](../concepts.md#a-calendars-own-key-in-the-journeys).

## What this file proves

A calendar has the assistant when it has an Anthropic API key of its own, or when it may use the
platform's key, or both (`docs/CALENDAR_KEYS_ARCHITECTURE.md` sections 3.2 and 8). The first
block proves the second half: only a super-user says whether a calendar may use the platform's
key (its decision D4), the calendar's Administrator can read the setting but not change it, and
the setting shows in the three answers that carry it. The second block proves the first half:
the calendar's Administrator and a super-user save a key, put another in its place, remove it
and ask whether Anthropic accepts it (its sections 6.3 and 7); a key Anthropic refuses is never
saved; and no answer and no item of the table ever holds a key.

## Who takes part

- **The super-user** (`superuser@example.com`): the only one who may change the setting.
- **bruno**, the Administrator of the second seeded calendar, "Studio Bruno": reads the
  calendar's assistant, and is refused the change.
- **dario**, a User of "Studio Bruno": refused both.
- **alice**, a User of both seeded calendars: her `GET /me` shows the two calendars side by side.
- **The Administrator of the first calendar** (`admin@example.com`): to "Studio Bruno" a
  stranger, who must learn nothing of it.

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
   `admin` and `assistant: false`.
3. `GET /me` of alice: exactly "Studio Ada" with `assistant: true`, then "Studio Bruno" with
   `assistant: false`. The answer says whether a calendar has the assistant and nothing of a key.
4. `GET /calendars` of the super-user: the test checks that the calendar's `assistant` is
   exactly `{ ownKey: false, globalKeyAllowed: false }`.
5. The first calendar's Administrator reads their own calendar's assistant: still the platform's
   key allowed and `available: true`. One calendar's setting says nothing of another's.

In the table, the test checks that the calendar's item holds `globalKeyAllowed: false`.

### Test 4: turned on again

The super-user sends `{ allowed: true }`. The test checks the answer of test 1 from the write
and from bruno's read, `assistant: true` in bruno's `GET /me`, and `{ ownKey: false,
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
true`; the super-user's list shows `{ ownKey: true, globalKeyAllowed: false }`.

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
`assistantKey`; the check answers `none`; bruno's `GET /me` shows `assistant: false`. The
super-user sends the `DELETE` once more and is answered the same `200`: removing a key that is
not there is no error.

### Test 9: as the seed left it

The super-user turns the platform's key on again: the answer of the first block's test 1, and
`{ ownKey: false, globalKeyAllowed: true }` in the list.

### What the block leaves

"Studio Bruno" as the seed writes it: the `afterAll` runs `asSeeded()` again, also after a
failed test. Nothing else is written.
