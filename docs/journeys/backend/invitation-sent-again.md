# The "an invitation sent again" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/journeys.test.ts` |
| `describe` | `an invitation sent again` |
| Tests | 1. "for a pending person who has signed in: 202 with the address and pending, one more invitation counted, and the mailer's mail"<br>2. "for an accepted link: 409 not_pending, and nothing counted"<br>3. "an identifier no account has, the Administrator's own, and a person of the second calendar alone: 404 user_not_found, the same answer"<br>4. "a User is 403; a person of the second calendar alone 404 calendar_not_found; a malformed identifier 400"<br>5. "for an account that never signed in the route asks Cognito to resend, which cognito-local cannot do: locally 500, the invitation counted all the same" |
| Runs against | the local stack: the API on port 3000 (`sam local start-api`), the functions' invoke on port 3001 (`npm run local:lambda`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake mail on port 8025 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[invitations in the journeys](../concepts.md#invitations-in-the-journeys),
[mail in the journeys](../concepts.md#mail-in-the-journeys).

## What this block proves

- `POST /calendars/{calendarId}/users/{userId}/invitation` sends a `pending` invitation again,
  and answers `409 not_pending` for a link in another state
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 5.3 and 9.3).
- A person who has signed in gets the mailer's mail again. An account that has never signed in
  gets Cognito's own invitation again in the cloud; the emulator cannot do that, and the block
  says what the route answers locally (`docs/ARCHITECTURE.md` section 8).
- An invitation sent again counts in the calendar's invitations of the day
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` decision K24).
- A person who is not a User of the calendar is `404 user_not_found`
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.3), and the answer is the same whether an
  account has the identifier or not.

## Who takes part

| Person | What they are | In the block |
|---|---|---|
| `admin@example.com` (seeded) | the Administrator of the first calendar | invites, and sends the invitations again |
| `resend-pending` (`PENDING`) | invited by the block, then given a permanent password: an account that has signed in | gets the mailer's mail |
| `resend-new` (`NEW`) | invited by the block, never signs in | the route asks Cognito to resend |
| `alice@example.com` (seeded) | an accepted User of the first calendar | their invitation is not pending; may not send one again |
| `dario@example.com` (seeded) | a User of the second calendar only | is nobody on the first |
| `bruno@example.com` (seeded) | the Administrator of the second calendar | is refused the first |

## Before the block starts

The file's test 1 signed in `admin@example.com` and `alice@example.com`.

The block's `beforeAll`:

1. removes `resend-pending` and `resend-new` if an earlier run left them, and makes the fake
   mail forget the mails to `resend-pending@example.com`;
2. invites `resend-pending@example.com` to the first calendar as `admin@example.com`
   (`invite()`, which checks the `202` and its body), and gives the new account a permanent
   password with `setPasswordOf()`: for Cognito, and for the route, the account has signed in;
3. invites `resend-new@example.com` the same way, and leaves the account as the invitation made
   it, waiting for its first sign-in.

Both invitations were for an address with no account: the mailer was not started, and each
counted one of the first calendar's invitations of today.

## Test 1: a person who has signed in

1. The test checks that the fake mail holds no mail for `resend-pending@example.com`, and reads
   the first calendar's count of today's invitations.
2. `admin@example.com` calls `POST /calendars/<first calendar>/users/<the person's
   identifier>/invitation`, with no body. The handler reads the link, `pending`, then the
   account, which has signed in (`signedIn` of `getPerson()`), counts the invitation and starts
   the mailer.

The test checks that:

- the answer is exactly `202 { userId, email, status: 'pending' }`, the body of an invitation;
- the count of today's invitations is one more than before;
- after a wait (`waitForMails()`), the fake mail holds exactly one mail for the address,
  addressed to it alone, with the subject "An invitation is waiting for you" and a text without
  the calendar's name.

In the table, the test checks that the link is still `pending`, with `acceptedAt` and
`declinedAt` `null`.

## Test 2: an accepted link

`admin@example.com` calls the route with the identifier of `alice@example.com`. The test checks
that the answer is exactly `409 { error: 'not_pending', message: 'The invitation is not
pending' }`, and that the count of today's invitations has not changed: the link's state is
checked before anything is counted.

## Test 3: nobody of this calendar

`admin@example.com` calls the route with three identifiers. The test checks that each answer is
exactly `404 { error: 'user_not_found', message: 'No user of this calendar with this
identifier' }`:

| Identifier | Why |
|---|---|
| `00000000-0000-4000-8000-000000000000`, which no account has | no link |
| the Administrator's own | their link has the role `admin`, and the route is for Users |
| that of `dario@example.com` | the account exists, with no link to the first calendar |

The three answers are the same, word for word: the Administrator cannot tell an account that
exists from one that does not. Then the test checks that the count has not changed.

## Test 4: who may not send it again

The test checks that:

- `alice@example.com`, for `resend-pending` on the first calendar, is exactly `403 forbidden`;
- `bruno@example.com`, who signs in here, for the same person on the first calendar, is exactly
  `404 calendar_not_found`;
- `admin@example.com`, for the same person on the second calendar, is exactly
  `404 calendar_not_found`;
- `admin@example.com` with the identifier `not-a-person` is exactly
  `400 { error: 'invalid_request', message: 'Invalid input: userId' }`;
- the fake mail still holds one mail for `resend-pending@example.com`, that of test 1.

## Test 5: an account that never signed in

`admin@example.com` calls the route for `resend-new`. The link is `pending` and the account
still waits for its first sign-in, so the handler counts the invitation and asks Cognito to send
its own invitation again (`resendCognitoInvitation()`: `AdminCreateUser` with
`MessageAction: RESEND`).

**A difference of the emulator.** cognito-local does not support `MessageAction: RESEND`
(`docs/ARCHITECTURE.md` section 8): it refuses the call, and the route answers `500`. In the
cloud Cognito mails the invitation again and the route answers the `202` of test 1. So this test
pins what happens locally, and the `202` for such an account is not proved by a journey.

The test checks that:

- the answer is exactly `500 { error: 'internal_error', message: 'Could not send the invitation
  again' }`;
- the count of today's invitations is one more than before: an invitation counted whose mail
  then fails stays counted;
- the fake mail holds no mail for `resend-new@example.com`: the mailer was not started.

In the table, the test checks that the link is still `pending`.

## What the block leaves

The `afterAll` removes `resend-pending` and `resend-new`, their links and accounts, and makes the
fake mail forget the mail of test 1. The first calendar's count of today's invitations is four
more than before the block: two invitations in the `beforeAll`, tests 1 and 5. The block after
deletes that count before it starts. The seeded people, calendars and links are as they were.

## If the block fails halfway

When an invitation of the `beforeAll` fails, every test of the block fails with it. A failed
test does not stop the block, and no test needs another one, but for the last check of test 4,
which expects the one mail of test 1.

The `afterAll` removes the two people and the mails whatever happens; should the run be killed
first, the next run's `beforeAll` of the block does it before inviting again.

## Where in the code

| What | Where |
|---|---|
| The route | `POST /calendars/{calendarId}/users/{userId}/invitation`: `backend/src/handlers/resendInvitation.ts`, its checks in this order: the token, the configuration, the path, the gate, the role, the stage of e-mail, the link, the account, the count, the mail |
| The account | `getPerson()` and its `signedIn`, `resendCognitoInvitation()` in `backend/src/lib/cognito.ts` |
| The link and the count | `readLink()` in `backend/src/lib/calendarDb.ts`; `countInvitation()` in `backend/src/lib/mailDb.ts` |
| The mail | `startMailer()` in `backend/src/lib/lambdaInvoke.ts`; the mailer, `backend/src/handlers/mailer.ts` |
| Helpers | in the file: `resendPath()`, `invite()`, `invitationsCounted()`, `linkItems()`; in `backend/tests/integration/setup.ts`: `setPasswordOf()`, `mailsTo()`, `waitForMails()`, `forgetMailsTo()`, `addressOf()`, `idOf()`, `removePersonIfPresent()`, `signIn()`, `subOf()`, `api()` |
| Constants | `PENDING`, `NEW` in the block; the file's `FORBIDDEN`, `CALENDAR_NOT_FOUND`, `USER_NOT_FOUND`; `THROWAWAY_PASSWORD`, `FIRST_CALENDAR`, `SECOND_CALENDAR` and the seeded people's addresses and passwords in `backend/tests/integration/setup.ts` |
