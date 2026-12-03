# The "assistant of a calendar" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/calendar-assistant.test.ts` |
| `describe` | `the assistant of a calendar: who reads it, who sets the platform’s key` |
| Tests | 1. "1. the calendar’s Administrator and the super-user read its assistant: the platform’s key allowed, no key of its own; a User is 403, the Administrator of the other calendar 404"<br>2. "2. only a super-user sets the platform’s key: the calendar’s Administrator and its User are 403, the other calendar’s Administrator 404, a body that is not a yes or a no 400, and nothing changes"<br>3. "3. the super-user turns it off: the calendar no longer has the assistant, and its Administrator, its people’s GET /me and the super-user’s list all say so; the other calendar is untouched"<br>4. "4. turned on again, the calendar is as it was" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229 and DynamoDB Local on `DYNAMODB_PORT` (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[one local calendar, shared](../concepts.md#one-local-calendar-shared),
[the `calendar` table and its items](../concepts.md#the-calendar-table-and-its-items).

## What this block proves

A calendar has the assistant when it has an Anthropic API key of its own, or when it may use the
platform's key, or both (`docs/CALENDAR_KEYS_ARCHITECTURE.md` sections 3.2 and 8). The block
proves the second half: only a super-user says whether a calendar may use the platform's key
(its decision D4), the calendar's Administrator can read the setting but not change it, and the
setting shows in the three answers that carry it.

## Who takes part

- **The super-user** (`superuser@example.com`): the only one who may change the setting.
- **bruno**, the Administrator of the second seeded calendar, "Studio Bruno": reads the
  calendar's assistant, and is refused the change.
- **dario**, a User of "Studio Bruno": refused both.
- **alice**, a User of both seeded calendars: her `GET /me` shows the two calendars side by side.
- **The Administrator of the first calendar** (`admin@example.com`): to "Studio Bruno" a
  stranger, who must learn nothing of it.

## Before the block starts

The `beforeAll` signs the five people in and has the super-user set the platform's key as
allowed on "Studio Bruno", which is what the seed writes: an interrupted earlier run is repaired
that way. The file empties no table.

## Test 1: who reads a calendar's assistant

`GET /calendars/{calendarId}/assistant` on "Studio Bruno". The test checks that bruno and the
super-user are both answered `200` with exactly `{ calendarId, globalKeyAllowed: true, ownKey:
null, available: true }`: the platform's key allowed, no key of its own, so the calendar has the
assistant. dario, a User, is `403 forbidden`. The Administrator of the first calendar is `404
calendar_not_found`, the gate's answer for a calendar that is not the caller's.

## Test 2: only a super-user sets the platform's key

`PUT /calendars/{calendarId}/assistant/global-key` with `{ allowed: false }`. The test checks
that bruno and dario are `403 forbidden` and the first calendar's Administrator `404
calendar_not_found`. The super-user is `400 invalid_request` for an empty body, for a word in
the place of the yes or no, and for a body with a field too many. Then bruno reads the same
answer as in test 1. In the table, the test checks that the calendar's item still holds
`globalKeyAllowed: true`.

## Test 3: the platform's key turned off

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

## Test 4: turned on again

The super-user sends `{ allowed: true }`. The test checks the answer of test 1 from the write
and from bruno's read, `assistant: true` in bruno's `GET /me`, and `{ ownKey: false,
globalKeyAllowed: true }` in the super-user's list. In the table, the item holds
`globalKeyAllowed: true` again.

## What the block leaves

"Studio Bruno" as the seed writes it: the `afterAll` sets the platform's key as allowed once
more, also after a failed test. Nothing else is written.
