# The "a person invited by two calendars has one account, and the two answers look the same" journey, in simple words

| | |
|---|---|
| Test file | `backend/tests/integration/journeys.test.ts` |
| `describe` | `a person invited by two calendars has one account, and the two answers look the same` |
| Tests | 1. "the two Administrators invite the same address: 202 both times, the same body with the same userId, and one account"<br>2. "the second invitation is the mailer's mail, "An invitation is waiting for you", which names no calendar and no inviter; the first sent none"<br>3. "GET /me shows the two invitations sorted by the calendars' names; accepting one leaves the other waiting"<br>4. "each Administrator's list shows the state of their own link only, and neither answer holds anything of the other calendar" |
| Runs against | the local stack: the API on port 3000 (`sam local start-api`), the functions' invoke on port 3001 (`npm run local:lambda`), cognito-local on port 9229, DynamoDB Local on `DYNAMODB_PORT`, the fake mail on port 8025 (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[a person is named by their identifier](../concepts.md#a-person-is-named-by-their-identifier),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[invitations in the journeys](../concepts.md#invitations-in-the-journeys),
[mail in the journeys](../concepts.md#mail-in-the-journeys).

## What this block proves

- One address is one account, whoever invites it and however many calendars do
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.1).
- An Administrator who invites an address is answered the same whether the address had an
  account or not, and their list shows only their own calendar's link: no Administrator learns
  that a person of their calendar has another calendar
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.4 and decision K2).
- A person who has an account is told of an invitation by the mailer's mail, which names no
  calendar and no inviter (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.5).
- A person answers each invitation on its own (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.2).

## Who takes part

| Person | What they are | In the block |
|---|---|---|
| `admin@example.com` (seeded) | the Administrator of the first calendar, "Studio Ada" | invites first; reads their list |
| `bruno@example.com` (seeded) | the Administrator of the second calendar, "Studio Bruno" | invites second; reads their list |
| `invite-both` (`BOTH`) | an address with no account when the block starts | is invited by both, accepts the second calendar only |

## Before the block starts

The file's test 1 signed in `admin@example.com`. The blocks before removed their throw-away
people; the first calendar's count of today's invitations holds what the block before counted,
which this block does not read.

The block's `beforeAll` removes `invite-both` if an earlier run left it
(`removePersonIfPresent()`), makes the fake mail forget the mails to `invite-both@example.com`
(`forgetMailsTo()`), and signs in `bruno@example.com`.

The tests run in order and share state: the person's identifier (`id`) and their token.

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
        actor A as admin
        actor B as bruno
        participant API as the API
        participant C as cognito-local
        participant M as the mailer
        participant F as the fake mail
    end
    A->>API: invite the address to the first calendar
    API->>C: no account: make one
    API-->>A: 202 userId, email, pending
    B->>API: invite the same address to the second calendar
    API->>C: an account: nothing changes
    API->>M: start, kind invitation
    API-->>B: 202, the same body
    M->>F: An invitation is waiting for you
```

## Test 1: two invitations, one account

1. `admin@example.com` calls `POST /calendars/<first calendar>/users` with the address of
   `invite-both`. No account has it: the route has Cognito make one.
2. The test reads the account's identifier (`idOf()`), and checks that the fake mail holds no
   mail for the address: Cognito's invitation is not mailed locally.
3. `bruno@example.com` calls `POST /calendars/<second calendar>/users` with the same address.
   The route finds the account, leaves it as it is, writes the second link and starts the mailer.

The test checks that:

- the first answer is `202`, and the second has the same status;
- the first body is exactly `{ userId, email, status: 'pending' }` with the account's identifier;
- the second body has the same fields as the first, and is equal to it, value by value: the same
  `userId`, the same address, `pending`;
- the address still has the same account after the second invitation.

In the table, the test checks that the person's link to the first calendar is `pending` with
`invitedBy` `{ id, role: 'admin' }` naming `admin@example.com`, and their link to the second
calendar is `pending` with `invitedBy` naming `bruno@example.com`.

## Test 2: the mail of the second invitation

The mailer runs in the background, so the test waits for one mail to
`invite-both@example.com` (`waitForMails()`). The test checks that:

- the fake mail holds exactly one mail for the address: the second invitation's. The first
  invitation sent none through the mailer;
- it is addressed to that address alone, and its subject is "An invitation is waiting for you";
- its text holds "Hello, you have been invited to a calendar. Sign in at https://example.com to
  accept or decline." (`https://example.com` is the page's address on the local stack, the
  default of the template's parameter `PageAddress`);
- its text holds "How your personal data is handled: https://example.com#/privacy", the address
  of the platform's privacy notice;
- it has no file attached;
- none of these words is in its subject, its text or its HTML: "Studio Ada", "Studio Bruno",
  "Studio", "Ada", "Lovelace", `admin@example.com`, "Bruno", "Munari", `bruno@example.com`, and
  the identifiers of the two calendars. The mail names no calendar and nobody.

## Test 3: two invitations, one accepted

1. `setPasswordOf()` gives the account a permanent password, and the person signs in.
2. `GET /me`. The test checks that the answer is `200` and exactly: the identifier, the address,
   `null` for the three details, `superuser: false`, `calendars` empty, and `invitations` the
   first calendar then the second, each with its name, the role `user` and an `invitedAt` that
   is an instant. "Studio Ada" comes before "Studio Bruno": `readMe()` sorts by the calendar's
   name.
3. The person stores their three details with `PUT /me` (`DETAILS`: Dora, Duecalendari, a postal
   address); the test checks the `200`.
4. `POST /me/invitations/<second calendar>/accept`. The test checks that the answer is `200` and
   exactly the person with their details, `calendars` the second calendar alone with the role
   `user`, and `invitations` the first calendar alone.

In the table, the test checks that the link to the first calendar is still `pending` with
`acceptedAt` `null`, and the link to the second is `accepted`.

## Test 4: what each Administrator sees

`admin@example.com` asks for `GET /calendars/<first calendar>/users`, `bruno@example.com` for
the second calendar's. The test checks that:

- in the first calendar's list, the row of the person is exactly
  `{ userId, email, invitedAt, status: 'pending' }`: no detail, although the account holds all
  three and the person accepted the other calendar;
- in the second calendar's list, the row is exactly `userId`, `email`, `invitedAt`,
  `status: 'accepted'`, the three details and an `acceptedAt`;
- the whole first answer, as text, holds none of: the second calendar's identifier and name,
  `bruno@example.com`, `dario@example.com`, and the person's last name;
- the whole second answer, as text, holds none of: the first calendar's identifier and name,
  `admin@example.com`, `carla@example.com`;
- the `invitedAt` of each row is the `invitedAt` of that calendar's own link, read in the table.

The `userId` is the same in the two rows. That is by design: two Administrators who compared
their lists could notice it, as they could compare the addresses
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.3).

## What the block leaves

The `afterAll` removes `invite-both`, their two links and their account, and makes the fake mail
forget their mail. Each calendar's count of today's invitations is one more than before the
block. The seeded people, calendars and links are as they were.

## If the block fails halfway

A failed test does not stop the block. Tests 2, 3 and 4 need the two invitations of test 1; test
4 also needs the details and the acceptance of test 3. When test 1 fails before the second
invitation, test 2 waits 45 seconds for a mail that does not come, then fails.

The `afterAll` removes the person and their mails whatever happens; should the run be killed
first, the next run's `beforeAll` of the block does both before test 1.

## Where in the code

| What | Where |
|---|---|
| The routes | `POST /calendars/{calendarId}/users`: `backend/src/handlers/inviteUser.ts`; `GET /calendars/{calendarId}/users`: `backend/src/handlers/listCalendarUsers.ts`; `GET /me`: `backend/src/handlers/getMe.ts`; `PUT /me`: `backend/src/handlers/updateMe.ts`; `POST /me/invitations/{calendarId}/accept`: `backend/src/handlers/acceptInvitation.ts` |
| The mail | `startMailer()` in `backend/src/lib/lambdaInvoke.ts`; the event `InvitationEvent` in `backend/src/lib/mailerEvent.ts`; the mailer, `backend/src/handlers/mailer.ts`; its words, `waitingInvitation` in `shared/src/mail/texts.en.ts` |
| The account and the links | `findPersonByEmail()`, `createInvitedPerson()` in `backend/src/lib/cognito.ts`; `inviteUser()`, `acceptLink()` in `backend/src/lib/calendarDb.ts`; `readMe()` in `backend/src/lib/me.ts` |
| Helpers | in the file: `invitePath()`, `acceptPath()`, `calendarAs()`, `linkItems()`; in the block's tests: `invitation()`, `rowIn()`; in `backend/tests/integration/setup.ts`: `setPasswordOf()`, `mailsTo()`, `waitForMails()`, `forgetMailsTo()`, `addressOf()`, `idOf()`, `removePersonIfPresent()`, `signIn()`, `subOf()`, `api()` |
| Constants | `BOTH`, `DETAILS` in the block; `THROWAWAY_PASSWORD`, `FIRST_CALENDAR`, `SECOND_CALENDAR` and the seeded people's addresses and passwords in `backend/tests/integration/setup.ts` |
