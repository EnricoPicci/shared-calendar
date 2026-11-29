# The "the day's limit of invitations" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/journeys.test.ts` |
| `describe` | `the day's limit of invitations` |
| Tests | 1. "the last invitation of the day is sent: 202, and the count is at the limit"<br>2. "one more is 429 invitation_limit_reached and makes nothing: no account, no link, the count as it was; the same answer for an address that has an account"<br>3. "an invitation sent again is refused the same"<br>4. "the second calendar is not affected: its Administrator invites, and its own count is 1" |
| Runs against | the local stack: the API on port 3000 (`sam local`), cognito-local on port 9229 and DynamoDB Local on `DYNAMODB_PORT` (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[invitations in the journeys](../concepts.md#invitations-in-the-journeys).

## What this block proves

- A calendar sends at most 20 invitations in one local day, the ones sent again included; past
  them the answer is `429 invitation_limit_reached`
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.1 and decision K24).
- An invitation refused for the limit makes nothing: no account and no link.
- The count is the calendar's own: another calendar's invitations are not affected
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 10.5).

## Who takes part

| Person | What they are | In the block |
|---|---|---|
| `admin@example.com` (seeded) | the Administrator of the first calendar | invites up to the limit, and past it |
| `bruno@example.com` (seeded) | the Administrator of the second calendar | invites once |
| `limit-last` (`LAST`) | an address with no account | gets the first calendar's last invitation of the day |
| `limit-over` (`OVER`) | an address with no account | is refused, and never gets an account |
| `dario@example.com` (seeded) | a User of the second calendar only: an account with no link to the first | is refused the same |
| `limit-other` (`OTHER`) | an address with no account | is invited by the second calendar |

## Before the block starts

The file's `beforeAll` worked out `today`, the local date in the calendar's time zone. The
blocks before left the first calendar's count of today's invitations at whatever they counted.

The block's `beforeAll` runs `cleanUp()`: it removes the three throw-away people if an earlier
run left them, and deletes the count of today of both calendars
(`forgetInvitationsCounted()`). Then it writes the first calendar's count straight in the local
table `mail` (`putMailItem()`): the item `INVITES#<first calendar>` / `today` with `count` 19,
one below `CALENDARS_LIMITS.invitationsPerDay`. So one invitation reaches the limit, and the
block does not send twenty.

## Test 1: the last invitation of the day

The test checks that the limit is 20. Then `admin@example.com` invites `limit-last@example.com`
to the first calendar (`invite()`). The test checks that the answer is `202` and exactly
`{ userId, email, status: 'pending' }` with the new account's identifier. In the table `mail`,
the test checks that the count is 20.

## Test 2: one more

1. `admin@example.com` invites `limit-over@example.com`. The handler looks the address up,
   finds no account, and asks `countInvitation()` to count: the write is refused, since the count
   is not below the limit, and nothing after it runs.
2. `admin@example.com` invites `dario@example.com`, an address that has an account and no link
   to the first calendar.

The test checks that:

- both answers are exactly `429 { error: 'invitation_limit_reached', message: 'No more
  invitations can be sent today' }`: the same for an address with an account and for one
  without;
- no account has the address `limit-over@example.com`, and the Administrator's list of the first
  calendar has no row for it;
- the list has no row for `dario@example.com`.

In the tables, the test checks that `dario@example.com` has no link to the first calendar
(neither item), and that the count is still 20.

## Test 3: sending again

`admin@example.com` calls `POST /calendars/<first calendar>/users/<identifier of
limit-last>/invitation`. The test checks that the answer is exactly the same
`429 invitation_limit_reached`, and that the count is still 20. The route counts before it
sends any mail, so the refusal does not depend on which mail it would have sent.

## Test 4: the second calendar

`bruno@example.com` signs in and invites `limit-other@example.com` to the second calendar
(`invite()`). The test checks that the answer is the `202` of an invitation. In the table
`mail`, the test checks that the second calendar's count is 1, and the first calendar's still 20.

## What the block leaves

The `afterAll` runs `cleanUp()` again: it removes `limit-last`, `limit-over` and `limit-other`,
with their links and accounts, and deletes the count of today of both calendars. So the file
ends with no invitation counted, and the seeded people, calendars and links as they were.

## If the block fails halfway

A failed test does not stop the block. Test 3 needs the identifier of test 1 (`lastId`); tests
2 and 3 expect the count test 1 brought to 20: when test 1 fails before it counts, the
invitation of test 2 to `limit-over@example.com` is sent, and test 2 fails too.

The `afterAll` cleans up whatever happens. Should the run be killed first, the count of 19 or 20
stays in the local table `mail` for the rest of the day; the next run's file `beforeAll` deletes
it, and the block's `beforeAll` removes the people.

## Where in the code

| What | Where |
|---|---|
| The routes | `POST /calendars/{calendarId}/users`: `backend/src/handlers/inviteUser.ts`; `POST /calendars/{calendarId}/users/{userId}/invitation`: `backend/src/handlers/resendInvitation.ts` |
| The count | `countInvitation()` in `backend/src/lib/mailDb.ts`, one conditional write; the limit `CALENDARS_LIMITS.invitationsPerDay` in `shared/src/calendar/calendars.ts`; the local date `localDateOf()` of `@shared-calendar/shared` |
| Helpers | in the block: `cleanUp()`; in the file: `invitePath()`, `resendPath()`, `invite()`, `invitationsCounted()`, `forgetInvitationsCounted()`, `linkItems()`, `listedRow()`; in `backend/tests/integration/setup.ts`: `putMailItem()`, `getMailItem()`, `deleteMailItem()`, `addressOf()`, `idOf()`, `removePersonIfPresent()`, `signIn()`, `api()` |
| Constants | `LAST`, `OVER`, `OTHER`, `LIMIT` in the block; the file's `LIMIT_REACHED` and `today`; `FIRST_CALENDAR`, `SECOND_CALENDAR` and the seeded people's addresses and passwords in `backend/tests/integration/setup.ts` |
