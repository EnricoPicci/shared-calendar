# The "the privacy notice of a calendar" journey, in simple words

| | |
|---|---|
| Test file | `frontend/tests/integration/calendar-privacy.test.ts` |
| `describe` | `the privacy notice of a calendar` |
| Tests | 1. "the Administrator saves a notice, typed with spaces around it and a Windows line end, and it is read back trimmed, by a User too"<br>2. "a notice of 5 001 characters is refused before any request; the notice is unchanged"<br>3. "a User may not write it: forbidden, and the notice is unchanged"<br>4. "null takes the notice away: the calendar has none, for the Administrator and for a User" |
| Runs against | the local stack: the API on port 3000 and cognito-local on port 9229 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys),
[refused before sending, or by the API](../concepts.md#refused-before-sending-or-by-the-api).

## What this block proves

- `CalendarPrivacyService` reads and saves a calendar's own privacy notice with `GET` and `PUT
  /calendars/{calendarId}/privacy` (`docs/FRONTEND_SERVICES.md` section 29,
  `docs/ARCHITECTURE.md` section 4, "A calendar's own privacy notice"). The notice is a plain
  text the calendar's Administrator types, beside the privacy notice of the platform
  (`docs/GDPR_ANALYSIS.md` section 6, G1).
- Everybody in the calendar reads it; the Administrator alone writes it.
- A text over 5 000 characters never leaves the browser: the service checks it with the shared
  `CalendarPrivacyBody` first.
- `null` takes the notice away.

## Who takes part

- **The Administrator** (`admin@example.com`) of the first seeded calendar, "Studio Ada": reads,
  saves and writes back that calendar's notice.
- **Alice** (`alice@example.com`): a User of that calendar, who reads the notice and is refused
  the write.

Every call makes a new `CalendarPrivacyService` with the store of the person, and names the
calendar, `CALENDAR.id` of `frontend/tests/integration/local.ts`, as the method's argument (the
file's helpers `read()` and `save()`).

What a person with a pending invitation reads, and what a person of another calendar is
answered, is the back end's journey
([two Administrators who must not see each other](../backend/two-administrators.md), test 11).

## Before the block starts

The `beforeAll` signs in the Administrator and Alice, each by their address (`signedIn()`), then
reads the notice as the Administrator (`getPrivacy()`) and keeps it as `found`; a read that does
not succeed stops the block. On the seeded stack the calendar has no notice, and `found` is
`null`.

## Test 1: a notice saved and read back

As the Administrator the test calls `savePrivacy()` with `NOTICE`, two lines, typed with two
spaces before it, one after it, and a Windows line end (`\r\n`) between the lines. The result
arrives on `saveResult$`, and the test checks `{ status: 'success', calendarId, privacyNotice:
NOTICE }`: the text as stored, trimmed, its line end a line feed. The shared rule
`PrivacyNotice` of `shared/src/privacy.ts` did both before the request left. The test then calls
`getPrivacy()` as the Administrator and as Alice, on `privacyResult$`, and checks both read the
same text.

## Test 2: a notice that is too long

The test reads the notice first, then calls `savePrivacy()` with 5 001 letters and checks a
`failure` with the reason `invalid_request`. The service refused it with `CalendarPrivacyBody`
and sent nothing (`invalidRequest()`); the test does not count requests. It checks a second read
answers the same as the first: nothing changed.

## Test 3: a User

As Alice, the test calls `savePrivacy()` with a text, then with `null`, and checks both end in a
`failure` with the reason `forbidden`: the API's `403`. Alice is a User of the calendar, so
[the gate](../concepts.md#the-gate-of-a-calendar) lets them in, and the write is the
Administrator's. The test checks the Administrator still reads the notice of test 1.

## Test 4: the notice taken away

As the Administrator the test calls `savePrivacy()` with `null` and checks the answer holds
`privacyNotice: null`. It then checks Alice reads `null` too: the calendar has no notice of its
own.

## What the block leaves

The `afterAll` saves `found` again and checks the answer holds it: the first calendar's notice
is as the block found it, none on the seeded stack. It clears both sessions, which stops their
expiry timers. Nothing else is written, and nothing of the second calendar is read or written.

## If the block fails halfway

A failed check skips the rest of its test; the later tests still run. Test 3 compares with what
it reads itself, and test 4 needs nothing from the ones before. The `afterAll` runs whatever
happens and writes back `found`, unless the `beforeAll`'s read failed, when nothing was changed.
A run killed between test 1 and test 4 leaves `NOTICE` on the first calendar: the next run reads
it as its `found` and writes that back, so it stays until an Administrator empties the field in
the settings.

## Where in the code

| Method | Stream | Route |
|---|---|---|
| `CalendarPrivacyService.getPrivacy(calendarId)` | `privacyResult$` | `GET /calendars/{calendarId}/privacy` |
| `CalendarPrivacyService.savePrivacy(calendarId, privacyNotice)` | `saveResult$` | `PUT /calendars/{calendarId}/privacy` |

| What | Where |
|---|---|
| The service | `frontend/src/services/calendar-privacy.service.ts`, its types `calendar-privacy.types.ts`; the paths built with `calendarPath()` of `frontend/src/services/api.ts` |
| The rule | `PrivacyNotice`, `CalendarPrivacyBody` and `PRIVACY_LIMITS` of `shared/src/privacy.ts` |
| The routes | `backend/src/handlers/getCalendarPrivacy.ts` (who may read: `resolveNoticeReader()` of `backend/src/lib/access.ts`), `backend/src/handlers/setCalendarPrivacy.ts` |
| Test helpers | in the file: `read()`, `save()`, `answered()`; in `frontend/tests/integration/local.ts`: `signedIn()`, `outcome()` |
| Constants | `API` and `CALENDAR` of `frontend/tests/integration/local.ts`; `NOTICE` of the file |
