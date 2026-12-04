# The "the assistant of a calendar" journey, in simple words

| | |
|---|---|
| Test file | `frontend/tests/integration/calendar-assistant.test.ts` |
| `describe` | `the assistant of a calendar` |
| Tests | 1. "the calendar's Administrator and a super-user read it; a User is refused, and the Administrator of another calendar is told there is no such calendar"<br>2. "the platform's key is a super-user's to allow: the Administrator is refused, and nothing changes"<br>3. "a calendar without the platform's key and without its own has no assistant: the person's calendars and the super-user's list say so, and a message with it on the screen is refused as nobody's to pay"<br>4. "a text that is no key, and a box not ticked, are refused before any request; a key Anthropic refuses, and Anthropic not reachable, by the API; nothing is saved"<br>5. "the Administrator saves a key of the calendar's own: only its last four characters come back, the calendar has the assistant again, and the check says Anthropic accepts it"<br>6. "the key removed, twice: the calendar is without the assistant again, and the second removal is a success too; the super-user allows the platform's key and it is back" |
| Runs against | the local stack: the API on port 3000, cognito-local on port 9229, the fake Claude and the fake Parameter Store (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[a calendar's own key in the journeys](../concepts.md#a-calendars-own-key-in-the-journeys),
[the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys),
[the super-user in the page's journeys](../concepts.md#the-super-user-in-the-pages-journeys),
[the assistant's service: one stream for six calls](../concepts.md#the-assistants-service-one-stream-for-six-calls),
[refused before sending, or by the API](../concepts.md#refused-before-sending-or-by-the-api).

## What this block proves

- `AssistantSettingsService` reads a calendar's assistant, saves, checks and removes a key of
  the calendar's own, and sets whether the calendar may use the platform's key, with the five
  routes under `/calendars/{calendarId}/assistant` (`docs/FRONTEND_SERVICES.md` section 30,
  `docs/ARCHITECTURE.md` section 4, "A calendar's assistant" and "A calendar's own key").
- A calendar has the assistant when it has a key of its own, or may use the platform's, or both
  (`docs/CALENDAR_KEYS_ARCHITECTURE.md` section 3). `MeService` and `CalendarsService` hand on
  what `GET /me` and `GET /calendars` say of it.
- A message with a calendar without the assistant on the screen is answered `assistant_off`,
  which `AssistantService` gives as a reason of its own (`docs/ARCHITECTURE.md` section 4, "Who
  pays").
- No answer and no result holds a key: only its last four characters.

## Who takes part

- **The super-user** (`superuser@example.com`): reads the calendar's assistant, allows and
  disallows the platform's key, lists the calendars.
- **Bruno** (`bruno@example.com`): the Administrator of the second seeded calendar, "Studio
  Bruno". Reads its assistant, saves, checks and removes its key.
- **The Administrator** (`admin@example.com`) of the first calendar, "Studio Ada": nothing on
  the second calendar.
- **Alice** (`alice@example.com`): a User of both calendars.
- **The fake Claude**, which stands in for Anthropic: it accepts any key but one that ends in
  `refused` (refused) or `unreachable` (no answer).

Every call makes a new service with the store of the person. The calendar is always the second
one, `SECOND_CALENDAR.id` of `frontend/tests/integration/local.ts`, called `B` in the file.

## Before the block starts

The `beforeAll` signs the four people in (`signedIn()`), then runs `asSeeded()`: as the
super-user it removes the calendar's key (`removeKey()`, a success also when there is none) and
allows the platform's key (`setGlobalKey(B, true)`), and checks the answer is `PLATFORM`:
`{ calendarId: B, globalKeyAllowed: true, ownKey: null, available: true }`. This is the state
the seed writes, put back in case an earlier run stopped halfway.

The state of the second calendar through the block:

| After | Platform's key allowed | Own key | Has the assistant |
|---|---|---|---|
| `beforeAll`, tests 1 and 2 | yes | none | yes |
| test 3, test 4 | no | none | no |
| test 5 | no | ends in `7Qx2` | yes |
| test 6, first half | no | none | no |
| test 6, end | yes | none | yes |

## Test 1: who reads it

Bruno and the super-user each call `getAssistant(B)`; the result arrives on `assistantResult$`,
and the test checks both get `{ status: 'success', assistant: PLATFORM }`. Alice gets a
`failure` with the reason `forbidden`: [the gate](../concepts.md#the-gate-of-a-calendar) lets a
User in, and the route is the Administrator's. The Administrator of the first calendar gets
`calendar_not_found`: they are nothing on this calendar, so for them it does not exist.

## Test 2: the platform's key is a super-user's

Bruno calls `setGlobalKey(B, false)` and the test checks a `failure` with the reason
`forbidden`, on `globalKeyResult$`: `PUT …/assistant/global-key` is a super-user's alone, and
the calendar's own Administrator is refused. A second read by Bruno still answers `PLATFORM`.

## Test 3: a calendar without the assistant

1. The super-user calls `setGlobalKey(B, false)`. The test checks the answer is `NOTHING`:
   `{ calendarId: B, globalKeyAllowed: false, ownKey: null, available: false }`.
2. Bruno reads the same with `getAssistant(B)`.
3. Alice's `MeService.getMe()` answers their calendars. The helper `myAssistants()` keeps, per
   calendar, the field `assistant`; the test checks the first calendar says `true` and the
   second `false`.
4. The super-user's `CalendarsService.listCalendars()` answers every calendar. The helper
   `listed()` picks the second one's `assistant`; the test checks
   `{ ownKey: false, globalKeyAllowed: false }`.
5. Alice writes to the assistant with the second calendar on the screen:
   `new AssistantService(API, alice, B)`, then `send('Hello, can you hear me?')`. The test
   checks the outcome `{ call: 'send', status: 'failure', reason: 'assistant_off' }`.

A message is paid by the calendar on the person's screen when it is one of theirs. This one
cannot pay, so the server answers `403 assistant_off` before it saves or counts anything, and
Claude is never asked. The status is the same as `forbidden`'s; the service tells the two apart
by the code.

## Test 4: keys that are not saved

Bruno calls `saveKey(B, key, responsible)` four times; each result arrives on `saveKeyResult$`.

| Call | Reason | Who refused |
|---|---|---|
| a text that does not start with `sk-ant-` | `invalid_request` | the service, with the shared `SetAssistantKeyBody`: no request leaves |
| a well-shaped key, `responsible` `false` (the box not ticked) | `invalid_request` | the service, the same way |
| a key that ends in `refused` | `assistant_key_refused` | the API: it asks Anthropic first, here the fake Claude, which refuses the key |
| a key that ends in `unreachable` | `assistant_unavailable` | the API: Anthropic could not be asked |

The test does not count requests; that the first two never leave is the service's code
(`invalidRequest()`). It then checks that nothing was saved: `checkKey(B)` answers
`{ status: 'success', state: 'none' }`, the calendar has no key, and a read answers `NOTHING`.

## Test 5: a key of the calendar's own

1. Bruno calls `saveKey()` with `KEY`, typed with two spaces before it and a line break after
   it, and `responsible` `true`. The shared rule drops the space around it before the request.
2. The test checks the answer: `globalKeyAllowed: false`, `available: true`, and `ownKey` with
   `endsWith: '7Qx2'`, the key's last four characters, and `setAt`, some text. It checks that
   the whole result, written out as JSON, does not contain `sk-ant`: the key did not come back.
3. The super-user's `getAssistant(B)` answers exactly what the save answered.
4. Bruno's `checkKey(B)` answers `{ status: 'success', state: 'accepted' }`, on
   `checkKeyResult$`: the server asked Anthropic about the stored key.
5. Alice's calendars both say `assistant: true` again, and the super-user's list says
   `{ ownKey: true, globalKeyAllowed: false }`.

## Test 6: the key removed, the platform's key back

Bruno calls `removeKey(B)` twice; the test checks both answer `NOTHING`, on `removeKeyResult$`:
removing a key that is not there is a success. Alice's second calendar says `assistant: false`.
The super-user then calls `setGlobalKey(B, true)` and the test checks `PLATFORM`; Alice's second
calendar says `true`, and the list says `{ ownKey: false, globalKeyAllowed: true }`.

## What the block leaves

The second calendar as the seed wrote it: the platform's key allowed, no key of its own, in the
calendar's item and in the fake Parameter Store. The `afterAll` runs `asSeeded()` again and
checks it. No conversation, no count of the day and no mail: the one message sent was refused
before anything was saved.

## If the block fails halfway

A failed test skips the rest of that test; the later tests still run, and tests 4 to 6 need the
state the one before left (the table above). The `afterAll` runs whatever failed, and the next
run's `beforeAll` does the same, so a calendar left with a key or without the platform's key is
put back. Between a failure and the `afterAll` the other files do not run: the integration files
run one at a time.

## Where in the code

| Method | Stream | Route |
|---|---|---|
| `AssistantSettingsService.getAssistant()` | `assistantResult$` | `GET /calendars/{calendarId}/assistant` |
| `AssistantSettingsService.setGlobalKey()` | `globalKeyResult$` | `PUT /calendars/{calendarId}/assistant/global-key` |
| `AssistantSettingsService.saveKey()` | `saveKeyResult$` | `PUT /calendars/{calendarId}/assistant/key` |
| `AssistantSettingsService.checkKey()` | `checkKeyResult$` | `POST /calendars/{calendarId}/assistant/key/check` |
| `AssistantSettingsService.removeKey()` | `removeKeyResult$` | `DELETE /calendars/{calendarId}/assistant/key` |
| `MeService.getMe()` | `meResult$` | `GET /me` |
| `CalendarsService.listCalendars()` | `listCalendarsResult$` | `GET /calendars` |
| `AssistantService.send()` | `outcome$` | `POST /assistant/messages` |

- The services: `frontend/src/services/assistant-settings.service.ts` and its types,
  `me.service.ts`, `calendars.service.ts`, `assistant.service.ts`.
- The shared rules: `SetAssistantKeyBody`, `SetGlobalKeyAllowedBody` and `CalendarAssistant` in
  `shared/src/assistant/key.ts`.
- The file's helpers: `read()`, `allow()`, `save()`, `remove()`, `check()`, `myAssistants()`,
  `listed()`, `aliceWrites()`, `asSeeded()`; its constants `B`, `KEY`, `PLATFORM`, `NOTHING`.
- `signedIn()` and `outcome()` of `frontend/tests/integration/local.ts`.
- The fake Claude: `backend/docker/fake-claude.mjs`; the fake Parameter Store:
  `backend/docker/fake-parameters.mjs`.
- The same routes from the back end's side:
  [a calendar's assistant](../backend/calendar-assistant.md).
