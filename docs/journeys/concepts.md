# The ideas the journeys use

The journey pages (`docs/journeys/README.md`) link here for the ideas that several of them need.
Each section explains one idea in simple words and names the document that defines it:
`docs/SHARED_CALENDAR_SPEC.md` for the calendar, `docs/ARCHITECTURE.md` and
`docs/CONVERSATIONAL_ARCHITECTURE.md` for the assistant. On any conflict, that document wins.

## The people of the local stack

| Name | What it is | Made by |
|---|---|---|
| `superuser`, `admin`, `bruno`, `alice`, `carla`, `dario` | the six seeded people, each signing in with its name at `example.com`: the super-user, the Administrators of the two calendars and three Users ([the gate of a calendar](#the-gate-of-a-calendar)) | `local:up` (seed) |
| `hello-new` | a throw-away person of the Hello World journeys, made straight in the local stack (`createPerson()`) with no detail and no link to a calendar | `backend/tests/integration/journeys.test.ts` |
| `dave`, `erin`, `cap-alice`, `cap-bob`, `cap-carol`, `cap-dan`, `step-alice`, `way-alice`, `gate-user` | throw-away Users of the back end's calendar journeys, made straight in the local stack (`createPerson()`), each signing in with its name at `example.com` | `backend/tests/integration/calendar.test.ts` |
| `gate-pending` | a throw-away person of the back end's gate journey, whose link to the first calendar the test writes in each state | `backend/tests/integration/calendar.test.ts` |
| `fe-calendar`, `fe-calendar-b` | throw-away Users of the front end's calendar journeys, in the first calendar | `frontend/tests/integration/calendar.test.ts` |
| `fe-journey` | the throw-away person of the front end's journey of the Users: invited through `UsersService` by the first calendar's Administrator, given a password, sent the invitation again and removed | `frontend/tests/integration/journeys.test.ts` |
| `fe-assistant-read`, `fe-assistant-book`, `fe-assistant-decline` | throw-away Users of the front end's assistant journeys, one per block, in the first calendar | `frontend/tests/integration/assistant.test.ts` |
| `profile-invited` | a throw-away person of the back end's profiles journey, with no detail, a `pending` link to the first calendar and a `declined` one to the second | `backend/tests/integration/journeys.test.ts` |
| `list-pending` | a throw-away person of the back end's journey of a calendar's Users, whose link to the first calendar is `pending` | `backend/tests/integration/journeys.test.ts` |
| `invite-accept`, `invite-decline`, `invite-nobody` | the people of the back end's journey of an invitation's answer: two addresses the Administrator invites through the route, one accepting and one declining, then invited again and accepting, and an address that is only ever refused, so it never gets an account ([invitations in the journeys](#invitations-in-the-journeys)) | `backend/tests/integration/journeys.test.ts` |
| `invite-both` | the person both seeded calendars invite, through the route | `backend/tests/integration/journeys.test.ts` |
| `resend-pending`, `resend-new` | two people invited through the route, whose invitation is sent again: one given a password, as a person who has signed in, one who never signs in | `backend/tests/integration/journeys.test.ts` |
| `remove-only`, `remove-both`, `remove-pending`, `remove-declined`, `remove-many` | the people the first calendar's Administrator removes from it, made straight in the local stack: a User of that calendar alone, a User of both, a person invited and one who declined, and a User with 33 appointments ([removing a User, and leaving](#removing-a-user-and-leaving)) | `backend/tests/integration/journeys.test.ts` |
| `leave-both`, `leave-only` | the two Users who leave the first calendar themselves: one of both calendars, one of the first alone | `backend/tests/integration/journeys.test.ts` |
| `twoadm-pending`, `twoadm-b-user`, `twoadm-known`, `twoadm-fresh` | the people of the journey of two Administrators: a person the second calendar invited who has not answered, two Users of the second calendar alone, of whom the first calendar then invites one, and an address with no account that it invites too | `backend/tests/integration/two-administrators.test.ts` |
| `limit-last`, `limit-over`, `limit-other` | the people of the journey of the day's limit of invitations: the last one invited, an address refused, which never gets an account, and one the second calendar invites | `backend/tests/integration/journeys.test.ts` |
| `fe-profile` | the throw-away person of the front end's profiles journey: invited through `UsersService`, so that the account holds no detail, then typing the details and accepting | `frontend/tests/integration/profiles.test.ts` |
| `fe-mail` | a throw-away User of the front end's mail journey, in the first calendar, who asks for every mail of it | `frontend/tests/integration/mail.test.ts` |
| `fe-forgot` | the throw-away person of the front end's journey of the forgotten password, in no calendar: asks for a code, and sets a new password with it | `frontend/tests/integration/forgot-password.test.ts` |
| `fe-invited` | the throw-away person of the front end's invitation journey: invited through `UsersService`, signing in for the first time with a temporary password, then accepting | `frontend/tests/integration/login.service.test.ts` |
| `fe-two` | a throw-away User of both seeded calendars, made straight in the local stack, booked in the first | `frontend/tests/integration/two-calendars.test.ts` |
| `fe-answer` | a throw-away person with an account and no calendar, whom both seeded calendars invite: declines, accepts, leaves one calendar, then the last | `frontend/tests/integration/invitations.test.ts` |
| `fe-keeper` | the throw-away person of the front end's journey of a calendar's life: an address with no account, invited by the super-user as the Administrator of a calendar the journey makes, who accepts, renames it and loses the account when the calendar is deleted | `frontend/tests/integration/calendars.test.ts` |
| `fe-first` | a throw-away person of the front end's journey of the first sign-in: an account in no calendar, given a temporary password | `frontend/tests/integration/login.service.test.ts` |
| `fe-password` | a throw-away person of the front end's change of password journey, an account in no calendar, the only account whose password a journey changes | `frontend/tests/integration/change-password.test.ts` |
| `fe-language` | a throw-away person of the front end's language journey, an account in no calendar | `frontend/tests/integration/language.test.ts` |
| `chat-text`, `chat-lingua`, `chat-read`, `chat-book`, `chat-decline`, `chat-trouble`, `chat-note`, `chat-move`, `chat-cancel`, `chat-limit`, `chat-down`, `chat-notadmin`, `chat-full`, `chat-mark` | throw-away Users of the assistant's journeys, one per block | `backend/tests/integration/assistant.test.ts` |
| `chat-rival` | a second throw-away User of one assistant journey, who books through the calendar's own route | `backend/tests/integration/assistant.test.ts` |
| `chat-booked` | the throw-away User the Administrator books for through the assistant; it only reads its own list | `backend/tests/integration/assistant.test.ts` |
| `chat-in-the-way` | the throw-away User whose appointment lies in the hour the Administrator asks the assistant to block; it books through the calendar's own route | `backend/tests/integration/assistant.test.ts` |
| `chat-nobody`, `chat-invited` | two throw-away people who have no calendar: one with an account and no link, one whose invitation to the first calendar still waits (a `pending` link). Both talk to the assistant | `backend/tests/integration/assistant.test.ts` |
| `chat-other`, `chat-screen` | two throw-away Users of the first calendar alone: one asks the assistant about the second calendar, the other sends the calendar on their screen with a message | `backend/tests/integration/assistant.test.ts` |
| `chat-two`, `chat-altrove` | two throw-away Users of both calendars: one confirms proposals that hold a change in each, the other is busy in the second calendar and asks about the first, in Italian | `backend/tests/integration/assistant.test.ts` |
| `chat-cap-one`, `chat-cap-two`, `chat-cap-three` | the throw-away Users the Administrator books into one slot through the assistant | `backend/tests/integration/assistant.test.ts` |
| `chat-mail` | the throw-away User who asks the assistant for a mail | `backend/tests/integration/assistant.test.ts` |
| `mail-bob` | a throw-away User of the mail journeys, made straight in the local stack (`createPerson()`): books one of their appointments, then, made again with a new identifier, asks for mails through the route | `backend/tests/integration/mail.test.ts` |
| `mail-eva` | a throw-away person of the mail journeys, invited as the Administrator of a third calendar the journey writes straight in the table; their link stays `pending` | `backend/tests/integration/mail.test.ts` |
| `smoke-<epoch>` | the smoke test's throw-away User | `backend/scripts/smoke.sh` |

Every test file removes its own throw-away Users before it starts and after it ends, so it can be
run again after a failed run.

**The back end's throw-away people** are made by `createPerson(name)` of
`backend/tests/integration/setup.ts`, straight in cognito-local and in the table, with no
invitation: an account for the address `<name>@example.com`, the permanent password
`THROWAWAY_PASSWORD`, the three details (Throw, Away + the name, a made-up postal address) and an
accepted link as a User of the first calendar, unless the test asks for another link, for none, or
for an account with no details. `removePersonIfPresent(name)` removes the person's links and the
account, in the same direct way: nothing of theirs is cancelled. It finds the person by the address
`<name>@example.com`, so it also removes a person an invitation made, when the journey invited
an address of that form ([invitations in the journeys](#invitations-in-the-journeys)).

**The front end's throw-away people** are made by `createPerson(name)` of
`frontend/tests/integration/local.ts`, in the same direct way, with plain requests to the two
emulators: an account for the address `<name>@example.com` (the helper `addressOf(name)`), the
permanent password `THROWAWAY_PASSWORD`, the three details and an accepted link as a User of the
first calendar, the file's `CALENDAR`; or, with `createPerson(name, null)`, an account in no
calendar, which is enough for a journey that only signs in. `putLink(calendarId, personId)` of the
same file writes one more accepted link, for a person of both calendars. No invitation is sent: a
calendar sends at most 20 in a day ([invitations in the journeys](#invitations-in-the-journeys)),
and a few runs would use them up. A link is written in DynamoDB Local, on the port `DYNAMODB_PORT`
names (8000 unless set), so the front end's journeys take the same `DYNAMODB_PORT` as the back
end's. `removePerson(name)` of the same file removes one **through the API**: for each of the two
seeded calendars it signs in as that calendar's Administrator and calls
`DELETE /calendars/{calendarId}/users/{userId}`, which cancels the person's appointments to come
there, deletes the link, whatever its state, and ends an account left with no link
([removing a User, and leaving](#removing-a-user-and-leaving)). A person with no link to a
calendar is answered `user_not_found` there, which the helper accepts; an account that was in no
calendar is then deleted at cognito-local. A person who is not there is not an error.

The seeded people sign in through `signedIn('admin')`, `signedIn('bruno')` and `signedIn('alice')`
of that file, which sign in by address (the file's `ADDRESSES` and `PASSWORDS`).

<a id="the-four-facts-of-a-person"></a>

## The details of a person

An account holds its e-mail address, which is what the person signs in with and what Cognito keeps
unique, and three details: a first name (`givenName`), a last name (`familyName`) and a postal
address (`address`), kept in Cognito's standard attributes
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 4.2). Nothing of them is stored in a table.

- **`GET /me`** gives each person their own: the identifier, the address, the three details
  (`null` for one the account does not hold), whether they are a super-user, the calendars they
  are in and the invitations still waiting for their answer.
- **`PUT /me`** stores a person's own three details, all three at once, and takes no other
  field: nobody changes an e-mail address or a language there.
- **`GET /calendars/{calendarId}/users`** gives a calendar's Administrator the people invited to
  it as Users: the address and the link's state for each, and the three details only of those who
  accepted.
- **The seed gives its six people their details** (`backend/scripts/local-seed.sh`).

## A person is named by their identifier

Everything the calendar stores or answers about a person names them by one identifier: the `sub`
Cognito gives the account, a UUID in lower case, which the person's token carries
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 9.5 and 10.1). A person signs in with their e-mail
address; no item of the `calendar` table holds an address, and no name either.

- **Who did something** (`createdBy`, `updatedBy`, `cancelledBy`, an event's `actor`) is
  `{ id, role }`: the identifier and the role at that moment.
- **Whose an appointment is** is stored as `userId` ([the appointment item](#the-appointment-item)).
  The Administrator is answered it as `user`: `{ userId, givenName, familyName }`, the first and
  last name the account holds when the answer is made, read in Cognito once per answer and never
  stored. `user` is `null` when no User of the calendar has that identifier any more: the person's
  link to the calendar is gone. A User's own answers have no
  `user` at all: they are the User's, and name nobody.
- **The Administrator names a User by `userId`**: in the body of a booking
  (`POST /calendars/{calendarId}/appointments`) and in the filter of the list
  (`GET /calendars/{calendarId}/appointments?userId=…`). `GET /calendars/{calendarId}/users` gives each User's
  `userId` beside the address. The person a booking names must be a User of the calendar, or the
  answer is `404 user_not_found`. A `username` in either place is an unknown field, a `400`. A User who sends a `userId`
  that is not their own gets `403`.
- **In the journeys** the identifier is read from a token with `subOf()` of
  `backend/tests/integration/setup.ts`. An account made again for the same address gets a new
  identifier, so it shares nothing with the earlier one: the earlier account's appointments stay
  under the old identifier, the new account's lists and limits do not count them, and the
  Administrator is answered them with `user: null`.

## The gate of a calendar

The local stack is seeded with two calendars and six people (`backend/scripts/local-seed.sh`; the
names and passwords the journeys use are constants of `backend/tests/integration/setup.ts`):

| Person | What they are |
|---|---|
| `superuser@example.com` | the super-user: in the group `superuser` of the user pool, with no link to a calendar |
| `admin@example.com` | the Administrator of the first calendar, "Studio Ada" (`FIRST_CALENDAR`) |
| `bruno@example.com` | the Administrator of the second calendar, "Studio Bruno" (`SECOND_CALENDAR`) |
| `alice@example.com` | a User of both calendars |
| `carla@example.com` | a User of the first calendar only |
| `dario@example.com` | a User of the second calendar only |

What a person is on a calendar is their **link** to it, an item of the `calendar` table with a
role (`admin` or `user`) and a state (`pending` after the invitation, then `accepted` or
`declined`). No token says it. Every route of a calendar starts at the **gate**
(`enterCalendar()` in `backend/src/lib/access.ts`), which reads the link at every request
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 8.1):

| The caller | The gate's answer |
|---|---|
| in the group `superuser` | let in, checked by the calendar's rules as the Administrator, stored in what they write as `{ id, role: 'superuser' }` |
| accepted link, role `admin` | let in as the Administrator |
| accepted link, role `user` | let in as a User; an Administrator's route then answers `403 forbidden` |
| a pending or declined link, or none | `404 calendar_not_found`, the same answer as for a calendar that does not exist (`docs/MULTI_CALENDAR_ARCHITECTURE.md` decision K17) |

One rule comes before the caller: **a calendar that is being deleted** answers `404
calendar_not_found` to everybody, a super-user and its own Administrator too
([the life of a calendar](#the-life-of-a-calendar)).

### The calendar in the path

Every route of a calendar, and of its e-mail, names the calendar in its path:
`/calendars/{calendarId}/…` (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.4). It answers that
calendar's data and writes that calendar's items, and no other's
([the `calendar` table and its items](#the-calendar-table-and-its-items): every key holds its
calendar). Two things come before anything else of the request is read:

1. **the identifier itself** (`CalendarIdParam` in `shared/src/calendar/calendars.ts`): a
   `calendarId` that is not a calendar's identifier is
   `400 { error: 'invalid_request', message: 'Invalid input: calendarId' }`;
2. **the gate**, for that calendar: a well-formed identifier that no calendar has is
   `404 calendar_not_found`, the very answer of a calendar that is not the caller's.

An identifier of another calendar further down the path (an appointment, a type, a window) is
looked for under the keys of the path's calendar, so it is not found: the route answers its own
plain not-found, as for an identifier nobody has.

The journeys of the back end build every such path with one function, `calendarPath(rest,
calendar)` of `backend/tests/integration/setup.ts`: `rest` is what follows the calendar
(`'/settings'`, `'/view?from=…&to=…'`), and the calendar is the first one (`FIRST_CALENDAR`)
unless another is given. On a page, a route written `GET /calendars/{calendarId}/settings` is
called on the first calendar unless the page says otherwise.

Two parts of the back end are given no calendar in a path. The assistant's routes under
`/assistant` name none: a conversation is its person's, over all their calendars, and each tool
Claude asks for names its own calendar, which `calendarCall()` of
`backend/src/assistant/tools/calendarPath.ts` puts into the path of the route the tool stands for
([several calendars in one conversation](#several-calendars-in-one-conversation)). The starter
of the daily mail is given none either: it reads every calendar and starts the mailer once for
each, with that calendar's identifier in the event
([the daily mail in the journeys](#the-daily-mail-in-the-journeys)).

A path that no route has (`/calendar/settings`, with no calendar) reaches no function: the local
API (`sam local`) answers it `403 { message: 'Missing Authentication Token' }`, with a valid
token too.

**Throw-away people.** But for the journeys of the invitations
([invitations in the journeys](#invitations-in-the-journeys)), a journey makes its people
straight in the local stack, with the helpers of `backend/tests/integration/setup.ts`:
`createPerson(name)` makes the account `<name>@example.com` in cognito-local, with a password and
the three details of `detailsOf(name)` (Throw, Away + the name, an address), and writes its link,
an accepted User of the first calendar unless told otherwise; `putLink()` and `removeLink()` write
and delete a link in any state; `removePersonIfPresent(name)` deletes the person's links, then the
account. None of them cancels an appointment.

## The life of a calendar

A calendar is made, renamed and deleted through five routes
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 7 and 9.1). Two name no calendar and ask no
gate: the handler looks for the group `superuser` in the token and answers anybody else `403
forbidden`. The other three go through [the gate](#the-gate-of-a-calendar).

| Route | Who | What it does |
|---|---|---|
| `GET /calendars` | a super-user | every calendar, sorted by name: `{ calendarId, name, state, createdAt, administrator: { email, status }, userCount, assistant: { ownKey, globalKeyAllowed } }` |
| `POST /calendars` | a super-user | makes a calendar from `{ name, administratorEmail }` and invites that address as its Administrator: `201`, the calendar as the list shows it |
| `PUT /calendars/{calendarId}` | its Administrator, or a super-user | a new name: `200 { calendarId, name }` |
| `DELETE /calendars/{calendarId}` | a super-user | with `{ name }`, the calendar's name typed as a confirmation: `202 { state: 'deleting' }` |
| `POST /calendars/{calendarId}/administrator/invitation` | a super-user | sends the Administrator's pending invitation again: `202 { userId, email, status: 'pending' }` |

- **The name** is 1 to 60 characters, and no two calendars may hold the same one, compared
  without case: `409 calendar_name_taken`. The table keeps one item per name for that
  (`PK` `CALNAME#<the name in lower case>`, `SK` `CALNAME`), beside the calendar's own item
  (`PK` `CALENDARS`, `SK` the calendar's identifier: `name`, `nameKey`, `state`,
  `administratorId`, `createdAt`, `createdBy`).
- **The Administrator is invited as a User is** ([invitations in the journeys](#invitations-in-the-journeys)):
  one procedure and one answer for an address with an account and for one without, a link of
  the role `admin` written `pending`, the same count of the day. The person accepts through
  the same route. `409 not_pending` answers an invitation sent again after its answer.
- **The states.** A calendar is `active`, then `deleting` from the moment its deletion is asked
  until nothing of it is left. There is no third state: a calendar that is gone does not exist.

```mermaid
%%{init: {'theme': 'default'}}%%
flowchart LR
    subgraph life [A calendar's states]
        none([no calendar])
        active[active]
        deleting[deleting<br/>every route 404<br/>but the deletion's]
        gone([nothing left])
        none -->|POST /calendars| active
        active -->|DELETE, the name| deleting
        deleting -->|the eraser| gone
    end
```

- **The deletion** (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7.2) takes three functions:
  1. the route checks the name (`409 name_mismatch`), marks the calendar `deleting` and starts
     the mailer. From that write on, every route of the calendar answers `404
     calendar_not_found` to everybody; only the deletion's own route lets a super-user in, so
     that it can be asked again;
  2. the mailer sends **the closing mail**: one Excel file of every appointment of the
     calendar, every status and every date, with the Users' names
     ([mail in the journeys](#mail-in-the-journeys)), to the Administrator if their link is
     accepted and to every super-user. The subject is `Calendar "<name>": deleted, last
     backup`, the file `calendar-last-backup-<date>.xlsx`. As soon as a person's mail is sent,
     their identifier is added to `closingMailedTo` on the calendar's item; once everybody has
     theirs, the mailer writes `closingMailAt` there and starts the eraser. A run that failed
     half way is run again by a second deletion: it writes only to the people
     `closingMailedTo` does not name, and one that finds `closingMailAt` sends no mail and
     starts the eraser alone;
  3. **the eraser** (`backend/src/handlers/eraser.ts`, a function with no route) deletes
     everything the calendar holds: its appointments, each with its pointer and its person's
     [booked time](#a-persons-booked-times), its events, types, patterns, overrides, windows
     and settings; its links, each with the item under the person; in the table `mail` its
     mail settings, daily marks and counts of invitations; last the calendar's item, its name
     and its lock. A person whose last link went with it loses their account
     ([an account with no link](#an-account-with-no-link)). The Users are not told.
- **In the journeys** the three run on the local stack as in the cloud: the route starts the
  mailer and the mailer the eraser through `npm run local:lambda`. A journey waits for the end
  by asking `GET /calendars` until the calendar is no longer listed, and proves that nothing is
  left with `itemsNaming(calendarId)` of `backend/tests/integration/setup.ts`: a whole scan of
  the tables `calendar` and `mail` for the identifier in a key or in the attribute `calendarId`.
  The front end's journey of a calendar's life waits the same way, through `CalendarsService`
  ([the super-user in the page's journeys](#the-super-user-in-the-pages-journeys)), and reads no
  table: it proves the end by what the services answer.

## Invitations in the journeys

A calendar's Administrator, or a super-user, invites a person as a User by their e-mail address;
the person accepts or declines (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 5 and 9.2 to 9.3).

| Route | Who | What it does |
|---|---|---|
| `POST /calendars/{calendarId}/users` | the Administrator | invites an address: `202 { userId, email, status: 'pending' }` |
| `POST /calendars/{calendarId}/users/{userId}/invitation` | the Administrator | sends a pending invitation again: the same `202` |
| `PUT /me` | every person | stores their own three details ([the details of a person](#the-details-of-a-person)) |
| `POST /me/invitations/{calendarId}/accept` | the invited person | the link becomes `accepted`; needs the three details |
| `POST /me/invitations/{calendarId}/decline` | the invited person | the link becomes `declined` |

- **One procedure, one answer.** For an address with no account, the route has Cognito make
  one, with no detail, and Cognito e-mails its own invitation with a temporary password. For an
  address that has an account, nothing changes in Cognito and the mailer is started with the
  kind `invitation` ([mail in the journeys](#mail-in-the-journeys)): a mail with the subject "An
  invitation is waiting for you", which names no calendar and nobody. In both cases the link is
  written `pending` and the answer is the same `202`, so that an Administrator cannot learn
  whether the address had an account (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.4).
- **Who is refused.** An address whose account has a `pending` or an `accepted` link to the
  calendar is `409 already_invited`. A person who declined may be invited again: their link
  becomes `pending` anew (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 3.2).
- **The link** is the item of [the gate](#the-gate-of-a-calendar), stored twice in the `calendar`
  table: `PK` `CAL#<calendarId>#LINK`, `SK` the person's identifier, and `PK`
  `PERSON#<personId>#LINK`, `SK` the calendar's identifier. Both hold `role`, `state`,
  `invitedAt`, `invitedBy` (`{ id, role }`), `acceptedAt` and `declinedAt` (`null` until then).
  The journeys read the two with the file's helper `linkItems()`.
- **What the emulator does not do** (`docs/ARCHITECTURE.md` section 8). cognito-local mails
  nothing: Cognito's invitation never reaches the fake mail, and its temporary password cannot
  be read. A journey that needs the invited person to sign in gives the account a permanent
  password straight in cognito-local, with `setPasswordOf()` of
  `backend/tests/integration/setup.ts`, as the person's first sign-in would end. From then on
  the account counts as one that has signed in. cognito-local also cannot send Cognito's
  invitation again.
- **The day's count.** A calendar may send 20 invitations in one local day, the ones sent again
  included (`CALENDARS_LIMITS.invitationsPerDay`; `docs/MULTI_CALENDAR_ARCHITECTURE.md` decision
  K24). The count is one item of the table `mail`: `PK` `INVITES#<calendarId>`, `SK` the local
  date, `count`. It outlives a run, so the file's `beforeAll` deletes the count of today of both
  seeded calendars; the journeys read it with the file's helper `invitationsCounted()`.
- **The invited people are throw-away people too.** A journey invites addresses of the form
  `<name>@example.com`, and removes them before and after with `removePersonIfPresent(name)`,
  straight in the local stack. The routes that take a person out of a calendar are played by
  journeys of their own ([removing a User, and leaving](#removing-a-user-and-leaving)).
- **In the front end's journeys** four blocks invite, through `UsersService.inviteUser()`: `the
  invitation` (one invitation of the first calendar), the block of the Users (two: the
  invitation and the one sent again), `profiles` (one), and the block of the invitations
  answered (one of the first calendar, two of the second). A run of every file of the page
  therefore spends five of the first calendar's 20 of the day and two of the second's; once a
  calendar has sent its 20, an inviting block fails at its invitation with
  `invitation_limit_reached`. The
  front end never deletes a count: the back end's file does, at its start. An invited person is
  removed with `removePerson(name)`, through the API. For the person to sign in, the journey
  gives the account a password with `setTemporaryPassword()` or `setPermanentPassword()` of
  `frontend/tests/integration/local.ts`, by the identifier the invitation answered. An
  invitation sent again succeeds locally only for a person who has a permanent password: the
  mailer's mail goes to the fake mail.

## One local calendar, shared

All journeys and the smoke test use the same local `calendar` table. They treat it differently:

- **The back end's calendar journeys empty it first** (the helper `resetCalendarTable()`, which
  then writes the seeded calendars and their links again, as the seed does). They can then expect
  exact contents. The links of other files' throw-away people go with the rest: each file makes its
  people again before it uses them.
- **The front end's calendar journeys never reset it.** They work in the first calendar, on top
  of what the others left: they create only types named `fe-calendar …`, use only dates with nothing on them, from today +
  330 days, and remove what they made.
- **The smoke test** uses a type `smoke-<epoch>` and a free 03:00–04:00 from 50 days ahead.
- **The assistant's journeys never reset it either.** Eight blocks need the calendar. Each creates
  a type of its own name (the file's `JOURNEY_TYPES`) and a one-off window in the early
  morning, hours no other journey opens, on a day of its own: the 21st to the 28th from
  today. Each removes its window and its type at its end (the file's helpers `openWindow()` and
  `removeFromCalendar()`). Before any block starts, the file removes what an interrupted run of
  any of them left on a day from today to 28 days ahead, so that a window left by one
  block never stands in the way of another a day later.
  The blocks that book cancel their appointments first, as the Administrator; a cancelled
  appointment keeps no slot busy, so a second run the same day finds the same free slots. Each
  block checks only what it made, whatever else its day holds.
  Three more blocks change the opening hours themselves, and prepare the calendar in another
  way: see "The opening hours through the assistant" below.
  One block more fills a conversation: it opens 00:00–04:00 on every day from tomorrow to 31
  days ahead, with fourteen weekly patterns of its own type valid on those days alone, and
  deletes them and the type at its end.

- **The front end's assistant journeys never reset it.** Each of the three blocks creates a type
  of its own name (`fe-assistant …`) and one extra window 05:00–07:00 on a day of its own: the
  25th, the 26th or the 27th from today, the days the fake Claude's answers name, in the first
  calendar, which those answers name by its identifier. Those are the
  hours the back end's assistant journeys open on the same days, and remove at their end; the two
  packages' journeys never run at the same time. Each block removes its User, its window and its
  type before it starts and after it ends (the file's helpers `open()` and `close()`), and looks
  only at what it made, whatever else its day holds.

- **The front end's journey of a person with two calendars never resets it.** It creates the
  type `fe-two-calendars` in the first calendar and one extra window 05:00–07:00 on the 19th day
  from today, a day no other journey opens at those hours; it writes nothing in the second
  calendar but its person's link. It removes its person, its window and its type before it
  starts and after it ends.

- **The journey of two Administrators, and the journeys of a removal and of a leaving, never
  reset it.** They work in both seeded calendars. Each opens, under types of its own names,
  windows from 16:00 to 20:00 on days of its own, 40 to 46 days from today, and has every
  appointment booked by an Administrator, so that no setting decides an answer. Before it starts
  and after it ends, each takes away the booked appointments, the windows, the patterns and the
  types of its names with `removeTypesAndTheirs()` of `backend/tests/integration/setup.ts`,
  through the API, as the calendar's Administrator.

Appointments cannot be deleted through the API, only cancelled. So cancelled appointments and their
events stay in the table as history.

## The `calendar` table and its items

The whole calendar lives in one DynamoDB table, `calendar` (`docs/SHARED_CALENDAR_SPEC.md`
sections 13.1 and 13.2). Every item has two keys:

- `PK`, the partition: whose calendar the item is, then which kind of item it is, such as
  `CAL#<calendarId>#APPT` for every appointment of one calendar;
- `SK`, the sort key: which one it is. The items of one partition come back sorted by `SK`.

Every `PK` of a calendar's item starts with `CAL#<calendarId>#`, the identifier of the item's
calendar, so two calendars in the table never share a partition. The few items that belong to a
person and not to one calendar start with `PERSON#<personId>#`: the person's side of each link
([invitations in the journeys](#invitations-in-the-journeys)), the person's lock and the person's
booked times ([below](#a-persons-booked-times)). This page, like the journeys' pages, names a
partition by its kind alone for short: "the partition `APPT`" is `CAL#<calendarId>#APPT` of the
calendar the journey works on, and the table below leaves the prefix out. The same holds for the
settings and the day's mark of the daily mail, in the table `mail`.

The back end's journeys read the items directly, next to the API answers, with the helpers of
`backend/tests/integration/setup.ts`: `getCalendarItem(PK, SK)` for one item,
`queryCalendarPartition(PK)` for a whole partition. Only `backend/src/lib/calendarDb.ts` knows this
layout in the code; the handlers never see it.

| Item | `PK` | `SK` | What it holds |
|---|---|---|---|
| Calendar lock | `LOCK` | `LOCK` | `version`, a number ([the calendar lock](#the-calendar-lock)) |
| Settings | `SETTINGS` | `SETTINGS` | the four settings, `updatedAt`, `updatedBy`. Absent until the first save: until then the defaults apply (`docs/SHARED_CALENDAR_SPEC.md` R-SET-01) |
| Availability type | `TYPE` | `<typeId>` | `name`, `nameKey` (the lower-case name, for uniqueness) |
| Weekly pattern | `PATTERN` | `<patternId>` | the pattern's fields |
| Date override | `OVERRIDE` | `<date>` | `windows`, `updatedAt`, `updatedBy` |
| One-off window | `WINDOW` | `<date>#<windowId>` | the window's fields, `createdBy` |
| Appointment | `APPT` | `<start>#<appointmentId>` | the appointment ([below](#the-appointment-item)) |
| Appointment pointer | `APPTID#<appointmentId>` | `APPTID` | `sk`: the `SK` of the appointment |
| Event | `EVENT` | `<occurredAt>#<eventId>` | one change of one appointment ([the event log](#the-event-log)) |
| A person's booked time | `PERSON#<personId>#BUSY` (the whole key: it is the person's, not a calendar's) | `<start>#<appointmentId>` | `end`, `calendarId` ([below](#a-persons-booked-times)) |

### The appointment item

All appointments share the partition `APPT`, and their `SK` starts with the start instant. So
they are sorted by start time, and "every appointment between two instants" is one query on the
sort key. That is what the overlap check and the calendar view need. The appointment's id is the
part of the `SK` after `#`; it is not stored again.

The item holds what the API answers, with three differences (`docs/SHARED_CALENDAR_SPEC.md`
section 8.1):

- `userId`: the User's Cognito `sub`, the only thing the item says about whose it is: no username
  and no name. The limit per User, the ownership of an appointment and the Administrator's filter
  are decided on it. An answer never carries it at the top: the Administrator's answer has it
  inside `user`, with the name, and a User's own answer has no `user`
  ([a person is named by their identifier](#a-person-is-named-by-their-identifier)). The actors
  (`createdBy`, `updatedBy`, `cancelledBy`) are stored and answered as `{ id, role }`.
- `typeNameAtBooking`: the type's name when the appointment was booked. Answers carry `typeName`,
  the type's current name, and fall back on the snapshot only once the type is gone.
- `version`: an internal counter, 1 at booking. `cancellableUntil` is not stored: it is worked out
  for each answer, from the caller's role and the settings.

### Why a pointer item

The routes that take an appointment id (cancel, change, note) must find the appointment, but its
key starts with the start time, which the caller does not send. So every booking also writes a
small **pointer** item, `APPTID#<id>`, holding the appointment's `SK`: one read of the pointer,
then one read of the appointment.

A secondary index on the id would do the same without a second item, but DynamoDB's indexes are
only *eventually* consistent: just after a booking, the index could still miss it and the route
would answer 404 for a moment. The pointer is written in the same transaction as the appointment
and read consistently, so it is there as soon as the booking is (`docs/SHARED_CALENDAR_SPEC.md`
section 13.3).

### A person's booked times

Every appointment in the status `booked` has one more small item, outside its calendar: the
**booked time** of its person, `PERSON#<personId>#BUSY` / `<start>#<appointmentId>`, holding the
`end` and the `calendarId` (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 10.2 and 10.3). The
booking writes it in its transaction; a cancellation, a change and a removal delete it in
theirs. So the partition of one person lists, sorted by start, every time that person is taken,
in whatever calendar, and nothing else: no type, no note, nobody's name.

It is what lets a booking check one person across calendars without reading the other
calendars ([busy in another calendar](#busy-in-another-calendar)). An appointment that has
ended is still `booked`, so its booked time stays; the checks only read from 24 hours back.

A write that takes a person's time, a booking or a change, runs under **two locks**: the
calendar's ([the calendar lock](#the-calendar-lock)) and the person's own, the item
`PERSON#<personId>#LOCK` / `LOCK`, which works the same way
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 10.4). Two bookings of one person in two
calendars share no calendar lock; the person's lock is what makes them take turns, so the second
reads the first one's booked time and is refused.

The journeys read the partition with `queryCalendarPartition('PERSON#<id>#BUSY')`.

## The calendar lock

Several rules compare a write with the rest of the calendar: no two appointments on the same time,
no overlapping windows, no appointment left outside its window, the limit per User. If two writes
arrive at the same moment, each could check against a calendar the other is changing, and both
would pass. The lock prevents that (`docs/SHARED_CALENDAR_SPEC.md` section 13.4).

There is **one lock for the whole calendar**: the item `LOCK`/`LOCK` with a number, `version`.
Every calendar write (settings, types, patterns, overrides, one-off windows, appointments) goes
through it, in the code `withCalendarLock()` in `backend/src/lib/calendarDb.ts`:

1. read `version` (0 if the item does not exist yet);
2. read what the rules need, and check them. If a rule fails, answer its error; nothing is
   written;
3. write everything in **one transaction**: "set `version` to `version + 1`, *but only if it is
   still* the value read in step 1", together with the operation's own items. DynamoDB writes all
   of them or none.

If another write moved the version on between steps 1 and 3, the condition fails and the whole
transaction is cancelled. The write waits a random 50 to 150 ms and starts again from step 1, so it
re-reads the calendar and re-checks its rules against the new state. After 3 attempts in all, it
gives up and answers **`409 concurrent_update`**; the client may simply try again.

So calendar writes take turns: each one sees the result of the one before. With a handful of
people who almost never act at the same moment, that costs nothing. Reads (the calendar view, the
lists) take no lock.

Each write moves `version` on by one, so the settings journey can see the lock item appear at
version 1 and move to 2.

## The event log

Every change to an appointment writes one **event** item, in the same transaction as the change
itself (`docs/SHARED_CALENDAR_SPEC.md` sections 15 and 15.2). Either both are written or neither
is.

| Event `type` | Written by |
|---|---|
| `appointment.booked` | a booking |
| `appointment.cancelled` | a cancel |
| `appointment.changed` | a change (one event for the old and the new appointment, with `previous`) |
| `appointment.note_updated` | a new note |

An event holds `eventId`, `type`, `occurredAt`, the `actor` who did it (`{ id, role }`, the role `superuser` for a super-user), the
`recipients` (the appointment's User, by `userId` alone, and `administrator: true`), a
copy of the `appointment` as stored after the change, and `schemaVersion` 1. Events are never
updated or deleted. Changes to availability and settings write no event: they can never touch an
appointment ([booked appointments keep their window](#booked-appointments-keep-their-window)).

**Why it exists.** The calendar sends no e-mail yet. A later feature will tell people about their
appointments, and it will need to know, exactly once, everything that happened, even if a function
crashes just after a write. Writing the event in the same transaction as the change (the
"transactional outbox" pattern) guarantees that. The later notifier only has to follow the new `EVENT`
items as they are written (through DynamoDB Streams); the items, the API and the handlers stay as
they are (`docs/SHARED_CALENDAR_SPEC.md` section 15.3).

## The settings

The calendar has four settings that the Administrator can change (`docs/SHARED_CALENDAR_SPEC.md`
section 9). The time zone is a fifth value the settings answer carries, but it comes from the
deployment (`Europe/Rome` by default) and cannot be changed through the API.

| Setting | What it says | Range | Default |
|---|---|---|---|
| `cancellationNoticeHours` | until when before the start a User may cancel or change | 0–720 | 24 |
| `minBookingNoticeHours` | how long before the start a User must book | 0–720 | 0 |
| `bookingHorizonDays` | how far ahead a User may book | 1–365 | 56 |
| `maxFutureAppointmentsPerUser` | how many upcoming appointments one User may hold at once | 1–100, or `null` for no limit | `null` |

The Administrator is exempt from all four: it may book any future time and cancel or change at
any time. The deadline an answer carries (`cancellableUntil`) depends on who asks: a User gets the
moment until which it may still cancel or change its own booked appointment (`null` once it is
cancelled); the Administrator always gets `null`, since it has no notice to respect.

An update always sends all four values. The journeys that change them keep the values they read
and write them back at the end.

**The limit on future appointments.** When a User books for themself and already holds as many
future appointments as the limit allows, the booking is refused with `409
appointment_limit_reached` (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-09).

## Availability types

An availability type is a named kind of availability, usually a place. The specification's
examples are "Studio" and "Swimming Pool" (`docs/SHARED_CALENDAR_SPEC.md` sections 2 and 6.1).

- It is a name and a **capacity**: how many people it holds at the same time, 1 to 100, 1 when
  none is given (`docs/SHARED_CALENDAR_SPEC.md` decision D24). The Administrator keeps a catalogue
  of them: create, edit (the name, the capacity), delete.
- Every window of availability belongs to one type. "Monday 08:00–12:00, Studio" and "Monday
  14:00–18:00, Swimming Pool" are two windows of two types.
- An appointment takes the type of the window it lies in. That is how a User knows what or where
  they booked. The calendar view shows the type's id and name on each window, so a week view can
  colour windows by type.

Its rules (`docs/SHARED_CALENDAR_SPEC.md` R-TYPE-01 to R-TYPE-05):

- the name has 1 to 40 characters and is unique, ignoring upper and lower case;
- an edit that leaves the capacity out keeps the stored one; a stored type written before the
  capacity existed reads as 1; a capacity lowered under the people already booked cancels nobody:
  that time simply has no place left;
- at most 20 types exist at the same time;
- a rename shows everywhere at once, also on existing appointments;
- a type cannot be deleted while something still uses it (`409 type_in_use`): a weekly pattern, an
  override or one-off window dated today or later, or a booked appointment that has not ended;
- a window or a booking that names an unknown type gets `409 type_not_found`.

## Where a window comes from

The calendar does not store "this date is open 08:00–12:00" day by day. The Administrator describes
availability with three kinds of rules (`docs/SHARED_CALENDAR_SPEC.md` sections 6.2 to 6.4):

| Source | What it says | Example |
|---|---|---|
| **Weekly pattern** | one window on a given weekday, every week, from a start date (`validFrom`) to an optional end date (`validUntil`) | "every Monday 08:00–12:00, Studio, from 4 January, no end date" |
| **Date override** | for one date, replaces all the pattern windows of that date with a given list (an empty list closes the day) | "on 25 December: closed" |
| **One-off window** | one extra window on one date, on top of the rest | "on 11 October also 15:00–17:00, Swimming Pool" |

For each date the server combines the three (`docs/SHARED_CALENDAR_SPEC.md` section 6.5): the
override's windows if the date has one, otherwise the windows of the patterns valid on that date,
plus the date's one-off windows. The calendar view shows the result.

In the Administrator's view each window also carries:

- `source`: `pattern`, `override` or `one_off`;
- `sourceId`: which rule exactly. This is the pattern's id, the override's date, or the one-off
  window's id.

The Administrator needs them to manage availability: to edit or delete a window, the screen must
know which rule produced it. The day also carries `hasOverride`. A User's view leaves all three
out.

### A one-day pattern and a one-off window: alike, but not the same

A pattern whose `validFrom` and `validUntil` are the same date gives a window on that one date
only. On the calendar it looks exactly like a one-off window on that date: the same slots, and a
User cannot tell them apart. The rules treat them differently:

| | Weekly pattern (valid one day) | One-off window |
|---|---|---|
| A date override on that date | **replaces it** | **stays**: one-off windows apply on top of an override (`docs/SHARED_CALENDAR_SPEC.md` R-ONE-01) |
| Changing it | can be updated in place | cannot be edited: delete it and create a new one (`docs/SHARED_CALENDAR_SPEC.md` R-ONE-02) |
| Limit | at most 50 patterns in the whole calendar | at most 10 one-off windows per date |
| Blocks deleting its type | always, whatever its dates | only while it is dated today or later |
| Deleting it once its date has passed | allowed | refused, `409 date_in_past` |
| In the Administrator's view | `source: 'pattern'`, `sourceId` the pattern's id | `source: 'one_off'`, `sourceId` the window's id |

## Windows and slots

A window is the time the Administrator opened. A slot is what a User can book in it
(`docs/SHARED_CALENDAR_SPEC.md` section 7, R-SLOT-01):

- a window lasts a whole number of hours, from any 5-minute start: 09:05–11:05 may be saved,
  09:05–10:30 is `400 invalid_request` (`docs/SHARED_CALENDAR_SPEC.md` decision D33);
- a slot lasts 60 minutes and starts at the window's start or a whole number of hours after it;
- it lies entirely inside one window and has that window's type;
- a window 08:00–12:00 gives the slots 08:00, 09:00, 10:00 and 11:00; a window 09:05–11:05 gives
  09:05 and 10:05.

Adjacent windows of the same type are merged into one **effective window** before the slots are
counted (`docs/SHARED_CALENDAR_SPEC.md` section 6.6), and the slots run on from the start of the
merged window: `09:05–10:05 Studio` and `10:05–12:05 Studio` form `09:05–12:05 Studio`, with the
slots 09:05, 10:05 and 11:05. A User's start on the 5-minute step that is not a slot is
`409 outside_availability`, the same answer as a time outside every window (R-BOOK-06).

### Places in a slot

The **people in** a slot are the most booked appointments present at one instant of it: their
peak, not their sum (`docs/SHARED_CALENDAR_SPEC.md` R-SLOT-02, decision D25). Two appointments
that touch, 09:00–09:30 and 09:30–10:00, are never there together: they count one person. A slot's
**places left** are its type's capacity minus the people in it, never below 0. Each slot of the
calendar view carries both, `capacity` and `placesLeft`. With the default capacity of 1, a slot is
free exactly when no booked appointment overlaps it.

| Who asks | The slots they get (`docs/SHARED_CALENDAR_SPEC.md` R-SLOT-03, R-SLOT-04) |
|---|---|
| a User | those with a place left that overlap none of the User's own appointments, within the notice and the horizon: a full hour disappears from `slots` |
| the Administrator | every future slot, the full ones included with `placesLeft: 0`, so that one can be booked over the capacity (decision D30) |

A booking is refused with `409 user_busy` when the User already holds an appointment that overlaps
it: one person is never in two places, whatever the type (R-BOOK-12). It is refused with
`409 slot_taken` when no place is left (R-BOOK-07). `user_busy` is checked first. Only the
Administrator may go over the capacity, by sending the request again with `overbook: true`
(R-BOOK-13); that lifts `slot_taken` and nothing else, and a User who sends it gets `403 forbidden`.

The Administrator is not bound to slots: it may book custom times inside a window, such as
09:15–10:00 (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-08).

## Windows never overlap

A window that overlaps another window of its date cannot be added: the server refuses it with
`409 availability_overlap` (`docs/SHARED_CALENDAR_SPEC.md` R-AV-01). The windows of a date never
overlap, whatever their source or type. A new one-off window is checked against the date's pattern
windows (or the override's windows, if the date has an override) and against the date's other
one-off windows.

Example, with a pattern "Monday 08:00–12:00, Studio":

| One-off window on a Monday | Result |
|---|---|
| 11:00–13:00, any type | refused: 11:00–12:00 would be covered twice |
| 08:00–12:00, the same type | refused: the same time again is also an overlap |
| 12:00–14:00, any type | allowed: touching windows do not overlap |
| 12:00–14:00, Studio | allowed, and merged with the pattern's window into one effective window, 08:00–14:00 Studio |

If the date has an override, the pattern does not apply that day. A one-off window may then lie
where the pattern would have been: it is checked against the override's windows instead.

The other direction is checked too. A new or changed pattern is compared with the one-off windows
from today on, on every date it applies to that has no override. Deleting an override is checked as
well: the pattern windows that return may not overlap the date's one-off windows. However the rules
are written, a date never ends up with overlapping windows.

## Booked appointments keep their window

The Administrator cannot change the availability so that a booked appointment that has not ended
is left outside every window of its type (`docs/SHARED_CALENDAR_SPEC.md` section 6.7, R-AV-03).
The server computes the calendar as it would be after the write. If an appointment would be
stranded, it refuses the write with `409 availability_conflict` and lists the stranded appointments
in `conflicts` (only the Administrator ever sees that list).

- Extending availability never conflicts: a longer window, a new window.
- Shortening, closing or deleting a window, or changing its type, conflicts when an appointment
  lies in the part that goes.

An override shows the difference between the sources. With a pattern window 08:00–12:00 and a
booked appointment at 08:00, the Administrator sets an override with only 10:00–12:00 on that date:

| Window under the appointment | Answer to the override 10:00–12:00 | Why |
|---|---|---|
| from a pattern | `availability_conflict`, listing the 08:00 appointment | the override replaces the pattern's window, so 08:00 would no longer be open |
| a one-off window | `availability_overlap` | the override does not replace a one-off window, so nothing is stranded; but 10:00–12:00 overlaps the one-off window 08:00–12:00 that stays |

## The life of an appointment

An appointment is never deleted. It is `booked` until it is cancelled, and then it stays in the
table as `cancelled`, as history (`docs/SHARED_CALENDAR_SPEC.md` section 8.1 and decision D17).
"Ended" is not a status: a booked appointment whose end has passed is still `booked`, but nothing
can be done to it any more.

| What happens | Who may | Route | The appointment after it | Event |
|---|---|---|---|---|
| book | a User for themself; the Administrator for any User of the calendar | `POST /calendars/{calendarId}/appointments` | `booked`, `createdBy` the caller | `appointment.booked` |
| edit the note | its User or the Administrator, until its end | `PATCH /calendars/{calendarId}/appointments/{appointmentId}` | still `booked`, with the new `note` | `appointment.note_updated` |
| cancel | its User until `cancellableUntil`; the Administrator until its end | `POST …/{appointmentId}/cancel` | `cancelled`, `cancelReason: 'cancelled'`, `cancelledBy` the caller | `appointment.cancelled` |
| change | as cancel | `POST …/{appointmentId}/change` | `cancelled`, `cancelReason: 'changed'`, and a new appointment ([below](#a-change-cancels-one-appointment-and-books-another)) | `appointment.changed` |

Two answers come back from every route that takes an appointment id
(`docs/SHARED_CALENDAR_SPEC.md` sections 8.3 to 8.5):

- **`404 appointment_not_found`** when the id is unknown, *and* when a User names someone else's
  appointment. A User cannot tell the two apart, so ids cannot be probed
  (`docs/SHARED_CALENDAR_SPEC.md` R-PERM-01).
- **`409 appointment_not_active`** when the appointment is already cancelled or has ended
  (`docs/SHARED_CALENDAR_SPEC.md` R-CAN-02 and R-NOTE-01). So a second cancel of the same
  appointment is refused, and so is a second change.

### A change cancels one appointment and books another

A change does not move the appointment. In one transaction it cancels the old one and books a new
one, with a new id (`docs/SHARED_CALENDAR_SPEC.md` section 8.4, R-CHG-02):

| | The old appointment | The new appointment |
|---|---|---|
| `status` | `cancelled`, `cancelReason: 'changed'` | `booked` |
| link | `replacedBy`: the new id | `replaces`: the old id |
| User | — | always the old one's: a change cannot give the appointment to someone else |
| note | — | the old note, unless the request sends `note` (`null` clears it) (`docs/SHARED_CALENDAR_SPEC.md` R-CHG-03) |
| type | — | the type of the window the new time lies in |

The answer is `201 { cancelled, booked }`, the two halves. One event, `appointment.changed`, holds
the new appointment as `appointment` and the old one as `previous`.

The new appointment must pass the booking rules, checked against the calendar **without the old
one** (`docs/SHARED_CALENDAR_SPEC.md` R-CHG-01). So an appointment can be moved by half an hour into
its own time, and a User at the limit of future appointments can still move their only one. The
old appointment must pass the cancel rules, the notice included: a User cannot change what they
could no longer cancel. The links `replaces` and `replacedBy` are stored and answered, but no rule
follows them.

## `busy` and `appointments` in the calendar view

The calendar view (`GET /calendars/{calendarId}/view`) has two places that hold appointments
(`docs/SHARED_CALENDAR_SPEC.md` section 11.6): a `busy` list on each day, and one `appointments`
list for the whole range.

| Field | For a User | For the Administrator |
|---|---|---|
| `appointments` | only the User's own appointments, in full (id, time, type, note, cancellation deadline), with no `user` | **every** appointment, in full, each with its `user`: the identifier and the first and last name, or `null` for an account that is gone |
| `busy` (per day) | the times that are full, as bare `{ start, end }`: no name, no id, no note | always empty |

- **Why the User needs `busy`.** A User may not see other people's appointments
  (`docs/SHARED_CALENDAR_SPEC.md` section 17), but the calendar must still show where a time is
  full. So the server sends only the time span, and a view can draw a grey "busy" block there.
- **What counts as full** (`docs/SHARED_CALENDAR_SPEC.md` R-SLOT-06). A time is busy where the
  people present, the User's own appointments included, reach the capacity of the window there (1
  where no window holds the time). The User's own appointments are then taken out, since the view
  shows them apart. A time with places left is not busy: the slot's `placesLeft` tells how many
  instead. With a capacity of 1 this is every other User's appointment, except that two of them
  that touch make one interval: 09:00–10:00 and 10:00–11:00 are one busy time, 09:00–11:00.
- **Why the Administrator's `busy` is empty.** The Administrator may see everything, so the full
  appointments are already in `appointments`, names included. A second, anonymous copy of the same
  appointments would add nothing.

A range covers at most 31 days.

### Busy in another calendar

A person can be a User of several calendars, and cannot be in two places at once
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 6.2 and decision K4). So one thing, and only one,
crosses from a calendar to another: the times a person is taken
([a person's booked times](#a-persons-booked-times)).

| Where | What the other calendar's appointment does |
|---|---|
| A booking or a change, by the User or by the Administrator | `409 user_busy`, "The User already has an appointment at this time", when the person has a booked appointment that overlaps, in this calendar or in any other. The body is the same in both cases, and names no appointment |
| The Administrator's `overbook` | nothing: it goes over a type's places, never over a person's time |
| The view, for a User | `busyElsewhere`: the User's own booked times in *other* calendars inside the range, each as `{ start, end }` and nothing else, sorted by start. No slot is offered over them |
| The view, for the Administrator or a super-user | `busyElsewhere` is always an empty list: nothing of any other calendar |

The refusal is therefore the only thing an Administrator can learn about a User's life in
another calendar, one time at a time, and each try is a booking they must be willing to make.

## Removing a User, and leaving

Two routes take a person out of a calendar, and do the same thing
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 6.3):

| Route | Who | The answer |
|---|---|---|
| `DELETE /calendars/{calendarId}/users/{userId}` | the calendar's Administrator, or a super-user | `204`, no body, whatever becomes of the account |
| `DELETE /me/calendars/{calendarId}` | the User themself; no gate, the person is the token's | `200` and the person as `GET /me` answers them, or `204` with no body when their account ended with it |

- **What happens.** The person's link to the calendar is deleted, whatever its state: an
  invitation not answered or declined is withdrawn this way. Their appointments in that calendar
  that have not ended are cancelled with `cancelReason` `user_removed`, each with its
  `appointment.cancelled` event, and their booked times for them go. `cancelledBy` says who
  began it: the Administrator (`role` `admin`), or the person (`role` `user`). An appointment
  that has ended is left as it is. Nothing of the person's other calendars is read or written.
- **In chunks.** One transaction cancels at most 30 appointments (`REMOVAL_CHUNK` in
  `backend/src/lib/calendarDb.ts`). The first also deletes the link, so the calendar closes to
  the person at once ([the gate](#the-gate-of-a-calendar) reads the link at every request) and
  a booking for them fails; the next ones cancel the rest. One request does them all.
- **Who is refused.** The Administrator's own link is never removed: `403 forbidden`. A person
  with no link to the calendar is `404 user_not_found` for the Administrator, the same for a
  User of another calendar and for nobody; and `404 calendar_not_found` for a person who tries
  to leave a calendar they are not in, the same as for a calendar that does not exist.
- **A booking for a person whose link is gone** answers `404 user_not_found`, "No user with this
  identifier": the handler reads the link of the person the Administrator names, and the
  booking's transaction checks it once more (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section
  10.3).

### An account with no link

When a removal or a leaving takes away a person's **last** link, of any state, the same request
ends their account: a sign-out everywhere, then the deletion (`docs/MULTI_CALENDAR_ARCHITECTURE.md`
section 4.4, decision K23). A super-user's account is never ended this way. Invited again
later, the address gets a new account, with a new identifier.

The Administrator's `204` says nothing of it, so that a removal cannot tell whether the person
had another calendar.

The eraser does the same for each person whose last link goes with a deleted calendar
([the life of a calendar](#the-life-of-a-calendar)).

**On the local stack the sign-out is skipped.** cognito-local does not implement it
(`docs/COMMANDS.md` section 3.1), so `local:up` tells the functions that end an account to
leave that one call out. The journeys prove the deletion: no account for the address, a sign-in refused. The
sign-out is exercised by no journey.

## A calendar's own key in the journeys

A calendar may have an Anthropic API key of its own (`docs/CALENDAR_KEYS_ARCHITECTURE.md`
section 7). In the cloud the key is kept in AWS Systems Manager Parameter Store and Anthropic is
asked whether it accepts it. The local stack calls neither; two pieces stand in
(`docs/CALENDAR_KEYS_ARCHITECTURE.md` section 13):

- **The fake Parameter Store** (`backend/docker/fake-parameters.mjs`, port 9231) answers the
  three calls the functions make, `PutParameter`, `GetParameter` and `DeleteParameter`, and
  keeps the values in memory until the container stops. A journey never reads a key from it:
  `keyIsStored()` asks only whether it holds a key under a calendar's identifier, and
  `forgetStoredKey()` makes it forget that one key.
- **The fake Claude** ([its own section](#the-fake-claude)) answers the check of a key, the
  list of models, by the key it is called with: a key that ends in `refused` is answered as
  Anthropic answers a key it does not know (`401`), one that ends in `unreachable` as Anthropic
  overloaded (`529`), any other is accepted.
  A message is answered by the key too: one asked with a key that ends in `refused`,
  `unreachable`, `spendlimit`, `nocredit`, `ratelimit` or `down` gets that failure, whatever
  the sentence. And the sentence "fake: which key were you asked with?" is answered with the
  last four characters of the key the request came with, which is how a journey sees whether a
  calendar's own key or the platform's was used (`none`, for the local platform's key).

The keys of the journeys are made up, such as `sk-ant-fake-key-of-studio-bruno-Ab12`: they have
the shape of a key and are none. What the API answers and the table keeps of a key is its last
four characters (`endsWith`), the moment it was saved, and in the table who saved it; never the
key.

## Mail in the journeys

The local stack sends no real mail. Two pieces stand in for the cloud
(`docs/EMAIL_ARCHITECTURE.md` section 14.2):

- **The fake mail** (`backend/docker/fake-mail.mjs`, port 8025) answers the one call of Amazon
  SES the mailer makes, `SendEmail`, and keeps each mail in memory: its sender, recipients,
  Reply-To, subject, plain text, HTML and files (in base64). A person reads them at
  `http://localhost:8025`; the journeys read them as JSON with `mailsTo()` and
  `waitForMails()`, and forget them with `forgetMailsTo()`, always for one address, so that they
  never touch the mails someone else is looking at. The mails go when the container stops.
- **`npm run local:lambda -w backend`** (`sam local start-lambda`, port 3001) runs the functions
  when they are invoked as Lambda functions, not as routes. The mailer (`MailerFunction`) is one:
  `runMailer()` invokes it and waits for its result, as `npm run mail:send` does; the route
  `POST /calendars/{calendarId}/mail` invokes it in the background (an `Event` invocation) and answers at once,
  which is why a journey waits for the mail with `waitForMails()`. The routes of the invitations
start it the same way, with an event of the kind `invitation`
([invitations in the journeys](#invitations-in-the-journeys)), and the deletion of a calendar
with one of the kind `closing` ([the life of a calendar](#the-life-of-a-calendar)). The mail of
a failing Anthropic key has one function more on its way: the function that asked Claude starts
`KeyAlertFunction` in the background, which starts the mailer with the kind `key_alert`; a
journey that makes a key fail for another purpose writes the day's marks first
(`quietKeyAlerts()`), so that the mailer finds one and sends nothing
(`docs/ARCHITECTURE.md` section 4, "The mail of a failing key").

The mailer's event never holds an address, nor a name (`docs/EMAIL_ARCHITECTURE.md` section
6.1): it names the calendar of the route that asked (`calendarId`) and the asker by [their identifier](#a-person-is-named-by-their-identifier), the mailer
reads that account's e-mail address in Cognito, and sends only there. It answers
`{ outcome, appointmentCount }`: `sent`, or the reason it sent nothing (`invalid_event`,
`user_not_found`).

The file of a mail is an Excel workbook, one sheet `Appointments`, a heading row then one row per
appointment in the range, of every status, by start (`docs/EMAIL_ARCHITECTURE.md` section 6.3).
The Administrator's file (kind `calendar`) has every appointment and three columns that say whose
each is, `E-mail`, `First name` and `Last name`: those of the calendar's User who has the
appointment's `userId`, read in Cognito, and empty when no accepted User of the calendar has it
(the link or the account is gone); a User's (kind `mine`) has only their own, and none of the
three. The journeys open it
again with `read-excel-file`.

The on-demand mails are counted per person (`sub`) and local day, five at most, in the table
`mail` (`docs/EMAIL_ARCHITECTURE.md` section 6.5). The count outlives a run, so a journey that
asks through the route uses an account made for the run, whose `sub` is new, or deletes a seeded
person's count of the day first, straight in DynamoDB Local (the item `PK` `QUOTA#<sub>`, `SK`
the local date).

## The daily mail in the journeys

Once a day, at the hour of a calendar's mail settings in the calendars' time zone, the mailer
sends that calendar's Administrator one mail with two files, the calendar's name in its subject
(`docs/EMAIL_ARCHITECTURE.md` sections 6.2 and 6.3, `docs/MULTI_CALENDAR_ARCHITECTURE.md`
section 11.2). Two functions share the work, and locally nothing runs either on its own.

- **The starter, one start per calendar.** In the cloud an hourly timer starts the starter of the
  daily mail (`DailyStarterFunction`, `backend/src/handlers/dailyStarter.ts`) with the event
  `{ kind: 'daily' }`, which names no calendar. The starter sends no mail: it reads every
  calendar of the table and, for each one that is `active`, starts the mailer in the background
  with `{ kind: 'daily', calendarId }`, at most ten starts at a time. It answers
  `{ outcome: 'started', calendarCount, startedCount, failedCount }`, the calendars there are and
  those it started the mailer for, without waiting for any mail; when a start failed it throws,
  once every calendar was tried. It knows nothing of hours and marks: every active calendar is
  started every hour, and each run of the mailer decides for its own calendar. A journey starts
  it with `runDailyStarter()` of `backend/tests/integration/setup.ts`, as `npm run mail:daily`
  does, then waits for the mails (`waitForMails()`): the local endpoint answers each start at
  once and runs the mailer in the background.
- **One run of the mailer, one calendar.** The mailer's event of the kind `daily` must name its
  calendar; one without `calendarId` is `invalid_event`. The run reads that calendar's own
  settings, mark, Administrator and appointments, and nothing of another. It answers
  `{ calendarId, date, hour, outcome }` and, when it went as far as the mail, `mailCount`,
  `appointmentCount` and `backupCount`; a run that fails throws, and no other calendar's run is
  touched. Most journeys skip the starter and run the mailer for the calendar they mean, with
  `runMailer()`, whose answer comes when the mail is in the fake. The first seeded calendar's
  Administrator is `admin@example.com`, the second's `bruno@example.com`.

- **A fixed "now".** The local starter and the local mailer accept a `now` in the event, because
  `env.local.json` sets `MAIL_ALLOW_NOW` for the two of them alone; in the cloud such an event is
  refused. The starter passes its `now` on to every calendar's run. A journey runs either at a
  moment of its choice, on dates far ahead, so that its runs never meet a run of today.
- **The day's mark.** The item `PK` `CAL#<the calendar's identifier>#DAILY`, `SK` the local
  date, in the table `mail`, keeps the day's run: `sending`, then `sent` or `failed`. It is what makes the mail go at most once a day:
  each run takes it with one conditional write. At the chosen hour a run takes a missing mark; at
  that hour or later the same day it also takes one that is `failed`, or `sending` for more than
  10 minutes; otherwise it stops and says why (`already_sent`, `in_progress`, `not_the_hour`),
  for that calendar alone.
  A run that took the mark and then finds the Administrator's link to the calendar not accepted,
  or their account gone, finishes the mark as `sent` with no mail, and answers `no_recipient`.
  The journeys write a mark straight in DynamoDB Local to make a state only a failure would
  leave (`putMailItem()`), read it (`getMailItem()`), and remove the marks of their dates first
  and last (`deleteMailItem()`).
- **The settings** (item `PK` `CAL#<the calendar's identifier>#SETTINGS`, `SK` `SETTINGS`): on
  or off, and the hour, 0 to 23. Until saved, the defaults apply, on at 7. They are one for the
  whole calendar, so a journey writes back what it found.

## The front end's services in the journeys

The front end's journeys (`frontend/tests/integration/`) reach the API only through the services
of `frontend/src/services/`, as a screen will (`docs/FRONTEND_SERVICES.md` section 14).

- **A service of a calendar is built with the calendar's identifier**, after the configuration
  and the store: `new AppointmentsService(API, store, CALENDAR.id)`. Every request it sends goes
  to a route under `/calendars/{calendarId}` (`calendarPath()` in `frontend/src/services/api.ts`).
  In most journeys the calendar is the first seeded one, `CALENDAR` of
  `frontend/tests/integration/local.ts`; the journeys of a person in two calendars also build
  services with `SECOND_CALENDAR`, the second seeded one. The services of the person (`MeService`, `HelloService`)
  and of the account (`LoginService`, `LogoutService`, `RefreshService`, `ChangePasswordService`,
  `LanguageService`) take no calendar. `AssistantService` takes one optionally, the calendar on
  the person's screen, and sends it with each message.
- **A method returns nothing; its result arrives on a stream.** Each method of the calendar's
  services has its own pair of streams, a result and a state: `book()` answers on `bookResult$`, `cancel()` on `cancelResult$`
  (`docs/FRONTEND_SERVICES.md` section 3). The names are those of `docs/FRONTEND_SERVICES.md`;
  where they differ from `docs/SHARED_CALENDAR_SPEC.md` section 16.2, the services document wins
  (`docs/FRONTEND_SERVICES.md` section 8, decision 40).
- **The helper `outcome(stream, call)`** (`frontend/tests/integration/local.ts`) subscribes to the
  stream first, then makes the call, waits up to 30 seconds for one new value and returns it.
  `frontend/tests/integration/journeys.test.ts` has a twin of its own.
- **`MeService` has four pairs of streams** (`getMe`, `saveDetails`, `answerInvitation`,
  `leaveCalendar`), and each success carries the person as `GET /me` answers them. A leaving
  that ended the account is a success whose `me` is `null`.
- **A result** is `{ status: 'success', … }` with what the API answered, or
  `{ status: 'failure', reason, message }`. The `reason` is the API's `error` code
  (`slot_taken`), or one of the service's own (`network`, `not_signed_in`, …). The test helper
  `ok()` fails the test with the whole result when it is not a success, and returns the success.

### The super-user in the page's journeys

One file of the page signs in as the seeded super-user, `signedIn('superuser')` of
`frontend/tests/integration/local.ts`: `frontend/tests/integration/calendars.test.ts`, the
journey of [a calendar's life](#the-life-of-a-calendar) as the screen "All calendars" drives it.

- **`CalendarsService` takes no calendar**: it is built with the configuration and the store,
  and each call that works on one calendar names it. It has five pairs of streams, one per
  route of a calendar's life: `listCalendars()`, `createCalendar(name, administratorEmail)`,
  `renameCalendar(calendarId, name)`, `deleteCalendar(calendarId, name)` and
  `resendAdministratorInvitation(calendarId)`. The deletion sends the calendar's name as the
  body of its `DELETE`.
- **A super-user inside a calendar** uses the calendar's own services, built with its
  identifier as for anybody else: [the gate](#the-gate-of-a-calendar) lets them in for their
  group, with no link.
- **The calendars such a journey makes** have a name that starts with a prefix of the file's
  own (`Page journey`), and are deleted through the service, before the tests and after them,
  then waited for until the list no longer holds them: the two seeded calendars alone remain,
  which the back end's journeys count on. The invitations counted are the new calendar's own,
  and go with it ([invitations in the journeys](#invitations-in-the-journeys)).
- **The deletion needs `npm run local:lambda -w backend`**: the mailer and the eraser run there
  ([mail in the journeys](#mail-in-the-journeys)).

### The assistant's service: one stream for six calls

`AssistantService` (`frontend/src/services/assistant.service.ts`) is the one service that does
not have a stream per method. Its six calls speak of one thing, the person's conversation, so
they all notify on **one stream, `outcome$`** (`docs/FRONTEND_SERVICES.md` sections 3.4 and 21).

| Method | Route |
|---|---|
| `load()` | `GET /assistant/conversation` |
| `end()` | `DELETE /assistant/conversation` |
| `send(text)` | `POST /assistant/messages` |
| `continue()` | `POST /assistant/continue` |
| `confirm(proposalId)` | `POST /assistant/proposals/{proposalId}/confirm` |
| `decline(proposalId)` | `POST /assistant/proposals/{proposalId}/decline` |

- **An outcome says which call it answers**: `{ call: 'send', status: 'success', reply }`, with
  the server's `AssistantReply` as given, or `{ call: 'send', status: 'failure', reason, message }`.
  `end` has no reply: its success is `{ call: 'end', status: 'success' }`. The reasons of a call
  are the error codes of its route and the service's own, as for the other services.
- **A call makes one request.** When a reply says `working`, the service does not go on by
  itself: the caller calls `continue()` again (`docs/FRONTEND_SERVICES.md` section 8, decision
  60). In the journeys the helper `untilTheExchangeEnds()` of
  `frontend/tests/integration/assistant.test.ts` does it, as the screen's logic will.
- **The service keeps no conversation.** `load()` gives every message; the other calls give the
  messages their request added.
- **The test helpers** `ask(service, call, trigger)` and `reply(service, call, trigger)` of that
  file use `outcome()` on `outcome$`. `ask()` also expects the outcome to say the call that was
  made; `reply()` fails the test when the outcome is not a success, and returns the reply.
- **The front end's assistant journeys refuse the real Claude**: `refuseRealClaude()` of
  `frontend/tests/integration/claude.ts` reads `backend/env.local.json` before any request and
  throws unless it wires the fake (see "The fake Claude" below).

### Refused before sending, or by the API

A service checks its input with the shared schemas (`shared/src/calendar/schemas.ts`) before it
sends anything. The Users' service checks an address with `InviteUserBody` of
`shared/src/calendar/calendars.ts` and a person's identifier with `PersonId` of
`shared/src/person.ts`; the person's service checks the three details with `UpdateMeBody` of
`shared/src/person.ts`. If the input fails, the service answers `invalid_request` at once, with the field
in the message (`note: at most 500 characters`), and **no request leaves**
(`docs/FRONTEND_SERVICES.md` section 8, decision 33). When the input passes, the service sends
what the schema made of it: a trimmed name or note, a default filled in.

A schema knows nothing of the caller's role, the clock or the stored data. So everything that
depends on them is sent, and the API decides: a User's whole hours, a taken slot, the notice, an
unknown id, someone else's appointment (`docs/FRONTEND_SERVICES.md` section 8, decision 42). The
same `invalid_request` can therefore come from either side.

A journey shows which side decided by counting the requests with a spy on `fetch`. The helper
`noRequest()` of `frontend/tests/integration/calendar.test.ts` (and its twin in
`assistant.test.ts`, where the input checked is the text of a message and the id of a proposal,
by the schemas of `shared/src/assistant/schemas.ts` and the calendar's `Ulid`) expects none; a test that expects
the API to decide can expect exactly one.

## The assistant in the journeys

The assistant is the calendar used by conversation: a person writes a message, the server asks
Claude (Anthropic's model) and answers with what Claude said. Its routes and their answers are
defined in `docs/ARCHITECTURE.md` section 4 ("The assistant's routes"); the design behind them is
`docs/CONVERSATIONAL_ARCHITECTURE.md`.

- **One conversation per person**, found by the `sub` of the token. No route takes a conversation
  id, so nobody can reach another person's conversation. `GET /assistant/conversation` reads it,
  `POST /assistant/messages` adds a message to it (and starts it when there is none),
  `POST /assistant/continue` does its next step when one is waiting,
  `POST /assistant/proposals/{proposalId}/confirm` and `…/decline` answer a proposal (see "A
  proposal, and its two buttons" below), `DELETE /assistant/conversation` ends it.
- **`AssistantReply`** is the answer of `GET` and of the four `POST`s: `conversationId`, `language`, `status`,
  `messages`, `activity`, `proposal`, `remainingToday`. With no conversation, the first two are
  `null`, `status` is `idle` and `messages` is empty.
- **Who may.** Every person with a valid token: the six routes name no calendar and ask no gate.
  A person with no calendar converses too, and simply has nothing to read. What a person may do
  is decided tool by tool, by the calendar each tool names
  ([several calendars in one conversation](#several-calendars-in-one-conversation);
  `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1;
  `docs/journeys/backend/assistant-who-may.md`).
- **A new account starts clean.** A conversation and the day's count are stored under the `sub`,
  and an account created again has a new `sub`. So each block plays its own throw-away User and
  finds no conversation and all of the day's messages.

### The fake Claude

The local stack does not call Anthropic. A small server of the Docker stack, the fake Claude
(`backend/docker/fake-claude.mjs`, port 9230), answers in its place
(`docs/ARCHITECTURE.md` section 8). What it answers is scripted in
`backend/tests/integration/fake-claude/answers.json`, by **the exact text of the person's
message**, one answer per step of the exchange that message starts (see "Steps, `continue` and
the tools" below). Every request for a tool the fake makes names its calendar, `calendarId`, but
the one for `list_my_calendars`: the first calendar of the local stack, unless the row says the
second. Both identifiers are fixed by `backend/scripts/local-seed.sh`, so the file can hold them.
The texts the journeys send:

| The person writes | The fake answers |
|---|---|
| `Hello, can you hear me?` | "Hello. I am the assistant of the shared calendar.", after a thinking block |
| `Buongiorno, mi sente?` | "Buongiorno. Sono l'assistente del calendario condiviso." |
| `fake: say the line of the application` | "The application told me: " followed by the line of the application it received (see below) |
| `fake: a spending limit of our own`, `fake: overloaded` | an error, as Anthropic gives it for that case, at every step |
| `fake: what is open on the day of the journey?` | first a request for the tool `get_calendar`, for the one day 25 days after today; then, as its text, the result of that tool word for word |
| `fake: an outage after the read` | first a request for the tool `get_settings`; then an error the first time, and the second time the result of that tool as its text |
| `fake: book me the slot of the booking journey`, `fake: book me the slot of the declining journey`, `fake: book me the slot somebody else takes`, `fake: book me the slot confirmed twice` | first a request for the tool `book_appointment`, for a day 26, 27 or 28 days after today at a fixed hour; then, as its text, the last result of a tool it was given |
| `yes` | the same two answers as the sentence of the declining journey |
| `fake: book me a slot when the money runs out` | first a request for `book_appointment`; then an error (a spending limit) the first time, and the second time the last result of a tool as its text |
| `fake: add a note to my appointment of the note journey`, `fake: move my appointment of the moving journey`, `fake: cancel both my appointments of the cancelling journey` | first a request for `list_appointments`, for the day 22, 23 or 24 days after today; then a request for the change (`set_appointment_note`, `change_appointment`, or two `cancel_appointment` in one answer), with the id of the first appointment of that list, and of the second for the second cancellation; then the last result of a tool as its text |
| `fake: set the booking horizon of the settings journey`, `fake: change a setting, which a User cannot` | first a request for the tool `update_settings`, for a booking horizon of 57 days; then, as its text, the last result of a tool word for word |
| `fake: what is free on the day of the capacity journey?`, `fake: book the first User of the capacity journey twice`, `fake: book both Users of the capacity journey`, `fake: book the third User of the capacity journey`, `fake: book the third User of the capacity journey anyway`, `fake: book the first User of the capacity journey again` | a request for `get_calendar` for the day 20 days after today, or first a request for `list_users`, then one or two requests for `book_appointment` on that day at 05:00, each with the `userId` of the User named "Throw Away chat-cap-one", "Throw Away chat-cap-two" or "Throw Away chat-cap-three" in that list (`overbook: true` in the one that says "anyway"); then, as its text, the last result of a tool word for word: answers written by hand |
| `fake: create the type of the capacity journey for four people`, `fake: let the type of the capacity journey hold two people` | a request for `create_type` with a capacity of 4; or a request for `list_types`, then one for `edit_type` with the id of the journey's type found by its name in that list and a capacity of 2; then the last result of a tool as its text: answers written by hand |
| `fake: book the slot of the journey for its User` | first a request for the tool `list_users`; then a request for the tool `book_appointment` with the `userId` of the User named "Throw Away chat-booked" in that list, for the day 21 days after today at 05:00; then, as its text, the last result of a tool word for word |
| `fake: block an hour of the day of the blocking journey`, `fake: block an hour that somebody booked` | first a request for `get_calendar`, for one Saturday (the first on or after the day 12, or 19, days after today); then a request for `list_types`, with the words "I need the type id."; then a request for `set_date_override` on that Saturday, with the hours 04:00–05:00 and 06:00–07:00 under the id of the journey's type, found by its name in that list; then the last result of a tool as its text |
| `fake: what is free on the day of the blocking journey?` | first a request for `get_calendar`, for the Saturday of the blocking journey; then, as its text, the result of that tool word for word |
| `fake: open the weekly pattern of the pattern journey` | first a request for `list_types`, with the words "I need the type id."; then a request for `create_pattern`: Sunday, 04:00–06:00, the id of the journey's type found by its name in that list, valid from the day 12 days after today to the day 18 days after; then the last result of a tool as its text |
| `fake: delete the weekly pattern of the pattern journey` | first a request for `list_patterns`; then a request for `delete_pattern`, with the id of the pattern whose type has the journey's name in that list; then the last result of a tool as its text |
| `fake: read the month of the filling journey six times over` | at every step, six requests for `get_calendar` in one answer, each from the day after today to the day 31 days after: an answer written by hand, which no model would send |
| `fake: read the settings of the mark journey` | first a request for the tool `get_settings`; then, as its text, the result of that tool word for word |
| `fake: what was the last result you were given?` | as its text, the last result of a tool that the request holds, or "(no result of a tool in the request)" when it holds none |
| `fake: which calendars do I have?` | first a request for the tool `list_my_calendars`, with an empty input; then, as its text, the result of that tool word for word |
| `fake: what are the settings of the first calendar?`, `fake: what are the settings of the second calendar?`, `fake: what are the settings of a calendar that does not exist?` | first a request for `get_settings`, for the first calendar, for the second, or for an identifier no calendar has (`01ARZ3NDEKTSV4RRFFQ69G5FAW`); then the result as its text |
| `fake: book me a slot of the second calendar` | first a request for `book_appointment` in the second calendar, for the day 13 days after today at 05:00; then the last result of a tool as its text |
| `fake: use a tool that does not exist`, `fake: use a tool that does not exist on the second calendar` | first a request for a tool nobody has, `erase_everything`, naming the first calendar or the second; then the result as its text |
| `fake: change a setting of the second calendar`, `fake: who are the Users of the second calendar?` | first a request for `update_settings` (a booking horizon of 57 days), or for `list_users`, in the second calendar; then the result as its text |
| `fake: book me a slot in each of my calendars`, `fake: book me a later slot in each of my calendars` | first two requests for `book_appointment` in one answer, for one Saturday (the first on or after the day 14 days after today): 04:00 in the first calendar and 05:00 in the second, or 06:00 in the first and 07:00 in the second; then the last result of a tool as its text |
| `finto: cosa è libero nel primo calendario il giorno del viaggio?` | first a request for `get_calendar` in the first calendar, for the day 15 days after today; then the result as its text |
| `finto: mi prenoti le 05:00 nel primo calendario`, `finto: mi prenoti le 06:00 nel primo calendario` | first a request for `book_appointment` in the first calendar, for the day 15 days after today at that hour; then the last result of a tool as its text |
| `fake: book the busy User of the elsewhere journey` | first a request for `list_users`; then a request for `book_appointment` in the first calendar with the `userId` of the User named "Throw Away chat-altrove" in that list, for the day 15 days after today at 05:00; then the last result of a tool as its text |
| a text the file does not hold | "Fake Claude: no answer is scripted for this message." |

The language question (below) is scripted the same way: of the texts the journeys send,
`Buongiorno, mi sente?` and the three that start with `finto:` are Italian, and every other one
is English.

### The language of a conversation

At the first message of a conversation the server asks Claude one extra question: in which of the
supported languages, English or Italian, the message is written. The answer becomes the
conversation's `language` and never changes (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 4.2).
So a first message costs two requests to Claude, every later one a single request. When the
message is in none of them, Claude answers `none` and the conversation takes the language the
page sent with the message, English when it sent none (`docs/MULTILANGUAGE_ARCHITECTURE.md`
section 9).

### The line of the application, and the gaps in `seq`

After each message of the person the server adds one line of its own to what Claude receives: the
date and time now in the calendars' time zone, and the conversation's language as an instruction.
When the message named the calendar on the person's screen, and that calendar is the person's,
the line also names it ([several calendars in one conversation](#several-calendars-in-one-conversation)).
After the first message only, it also carries the notes of that language: how to address the
person, and the application's own words for the opening hours. It is stored as a message of the conversation, with its own `seq`, but a person never reads it.
That is why the messages of a reply are numbered 1 and 3, then 4 and 6: 2 and 5 are lines of the
application.

A read makes the gap wider. Claude's request for a tool and the result of the tool are stored
too, each as an entry with its own `seq`, and a person reads neither. So an exchange with one read
shows 1 (the person) and 5 (the answer): 2 is the line of the application, 3 Claude's request, 4
the result. Had Claude written some words beside its request, entry 3 would be shown as those
words.

### Steps, `continue` and the tools

One HTTP request asks Claude for at most one step (`docs/CONVERSATIONAL_ARCHITECTURE.md` section
5.1); the first message of a conversation asks the language question before it.
An answer that needs the calendar therefore takes several requests:

1. `POST /assistant/messages`: Claude does not answer in words but asks for a **tool**, one of
   five reads (`list_my_calendars`, `get_settings`, `list_types`, `get_calendar`,
   `list_appointments`; the Administrator of a calendar has two more, `list_users` and
   `list_patterns`). Every tool but `list_my_calendars` names its calendar, `calendarId`. The
   server runs the read: it calls the code of that calendar's own route, with the identity of the
   person, so the person gets from the assistant exactly what they may see in the pages. It saves Claude's
   request and the result, and answers `status` `working` with `activity`, a line such as
   "Looking at the calendar…".
2. `POST /assistant/continue`, with no body: the server asks Claude again, now with the result.
   Claude answers in words (`status` `idle`), or asks for another read (`working` again).

While the `status` is `working`, a new message is refused with `409 assistant_busy`. `continue`
with no step waiting is `409 nothing_to_continue`. `continue` is not a message: it counts nothing
for the day.

What Claude is given of the calendar is not the route's answer as it is: dates and times are
local, in the calendar's time zone (`05:00`, not an instant), a window's type is its name, and
the internal fields are left out: a window carries no id. An appointment keeps its id, and so
does a type in the list of types, since a later request must be able to name them
(`docs/CONVERSATIONAL_ARCHITECTURE.md` section 8.3).

The fake has six **marks**, texts it replaces in a scripted answer, and one memory. `{{application-line}}`
becomes the line of the application. `{{date+25}}` becomes the date 25 days after the date that
line states, so the fake can ask for a day the journey prepared without knowing the date itself.
`{{last-tool-result}}` becomes the result of the last tool, which is how a journey reads what
Claude was given. `{{appointment-id-1}}` becomes the id of the first appointment in the result of
the last tool, when that result is a list of appointments (`-2` the second): the server makes
an appointment's id, so the fake, like Claude, must read the list to learn it.
`{{saturday+12}}` becomes the first Saturday on or after the date 12 days after the date of the
line of the application: a date 12 to 18 days ahead. `{{id:types:NAME}}` becomes the id of the
type named NAME in the latest result of a tool that holds a list `types` with such a type, and
`{{id:patterns:NAME}}` the id of the weekly pattern whose type is named NAME in a list
`patterns`, and `{{id:users:NAME}}` the `userId` of the User whose first and last name are NAME
in a list `users`: the server makes these ids too, so the fake reads the list first and finds
the journey's own type, pattern or User by the name the journey gave (a throw-away User is
named "Throw Away" and its short name, `detailsOf()` of `backend/tests/integration/setup.ts`; the list also holds the seeded Users of the calendar, under their own names). And a step may be written to fail once: an error the first time a request
comes, the answer when the very same request comes again.

### A proposal, and its two buttons

Claude cannot change the calendar (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 5.5). When it
asks for a tool that changes something (`book_appointment`, `cancel_appointment`,
`change_appointment` and `set_appointment_note`, offered to everybody, and `update_settings`,
`create_type`, `edit_type` and `delete_type`, offered to the Administrator only, like the
seven tools of the opening hours, which have a section of their own below),
the server changes nothing. It reads the facts itself, with the person's identity. For a
booking, through the code of `GET /calendars/{calendarId}/view`: the free slot at the time asked for, its end, the
name of its type. For the other three, through the code of `GET /calendars/{calendarId}/appointments`: the
appointment the id stands for, among the person's appointments that have not ended. For the
Administrator's booking for a User, first through the code of `GET /calendars/{calendarId}/users`: the `userId` must
be in the list, with an accepted link. For a change of settings, through the code of `GET /calendars/{calendarId}/settings`: the
values as they are. One more change tool, `send_calendar_mail`, offered to everybody, changes
nothing in the calendar but sends a mail, an act with an effect outside the application, so it
takes the same path: its facts are the person's own details, read through the code of `GET /me`,
and its sentence shows the two dates and the address masked; on Confirm the server runs the code
of `POST /calendars/{calendarId}/mail`. Several
changes asked for in one answer of Claude make one proposal, with one line in `actions` for
each, five at most; if one of them cannot be proposed, none is. Then
it saves a **proposal** and answers `status` `awaiting_confirmation`, with:

```
proposal: { proposalId, question, confirmLabel, declineLabel,
            actions: [ { summary, outcome, error } ] }
```

`question` and the two labels are fixed texts ("Make this change?", "Confirm", "Don't").
`summary` is the server's own sentence, written from the facts it read, not Claude's words. It
opens with the name of the calendar the change is for, as the server read it:
"In the calendar "Studio Ada": Book an appointment on Tuesday 24 November 2026, from 10:00 to
11:00 (Visit)." (in Italian: "Nel calendario «Studio Ada»: …"). The pages below quote a change's
sentence without that opening where the calendar is the first one. While the
proposal waits, `outcome` and `error` are `null`. What happens next is the person's choice:

- **`POST /assistant/proposals/{proposalId}/confirm`** is the only way the change is made. The
  server takes the proposal, so that a second confirmation finds none, and calls the code of the
  change's own route (`POST /calendars/{calendarId}/appointments` for a booking, and the cancel, change and
  note routes of an appointment for the other three) with the identity of the request: every
  rule of the calendar is checked again at that moment. The changes of a proposal are run in
  order, each with its own outcome: one refused does not stop the others. It saves the outcome (`done`; `refused`
  with the route's error code in `error`; `unknown`), then asks Claude once for its closing
  words. The settled proposal stays in the replies, with its outcome, until the person's next
  message.
- **`POST /assistant/proposals/{proposalId}/decline`** changes nothing and does not ask Claude:
  the reply holds the notice "Nothing was changed.", `proposal` `null` and `status` `idle`.
- **A message instead** drops the proposal, a typed "yes" included: no text is a confirmation.
  The message is then read as usual, in the same request.

An id that names no waiting proposal of the person (never made, settled, declined, dropped) is
`404 proposal_not_found`; one that is not a ULID is `400 invalid_request`. Neither route takes a
body, and neither counts as a message of the day. `POST /assistant/continue` while a proposal
waits is `409 nothing_to_continue`: the conversation waits for the person, not for Claude.

Anthropic wants every request for a tool followed by its result, so the server stores one for
the change in each case, as an entry of role `user`. Claude reads it at its next step, and the
journeys read its `outcome` in the table: `done` after a confirmation (with what the route
answered, and the words that the person pressed the button), `declined` after a decline,
`not_confirmed` when a message dropped the proposal. A refused change is stored as the route's
`error` and message.

### The Administrator's tools

A tool belongs to one role or to both (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 3). Ten
are offered to everybody, the User's tools: the five reads, the four changes of an appointment
and `send_calendar_mail`. Thirteen more are the Administrator's: the reads `list_users` and
`list_patterns`, the changes `update_settings`, `create_type`, `edit_type` and `delete_type`, and
the seven changes of the opening hours (see "The opening hours through the assistant" below).
The server names to Claude the User's tools alone for a person who administers no calendar, and
all twenty-three for a person who is the Administrator of at least one calendar and for a
super-user (`widestRole()` of `backend/src/lib/me.ts`).

Should Claude ask for a tool the person is not offered, or for a tool of the Administrator on a
calendar where the person is a User, the server answers exactly as for a tool that does not
exist: the error `unknown_tool` and a sentence that lists the tools the person is offered, so
that neither the name nor the person's role in a calendar is confirmed. No handler is called and
nothing is proposed (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 7.4).

`book_appointment` is offered to both roles with a different input. A User gives a day and a
time and books for themself. The Administrator must also give the `userId` of the User the
appointment is for, and never books for themself (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-01).
Claude learns it from `list_users`, which gives each accepted User of the calendar as a `userId` and a `name`, the first
and last name (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1). Before the proposal the
server looks for that identifier among the accepted Users the code of `GET /calendars/{calendarId}/users` lists, with the
Administrator's identity; the proposal's sentence then names the person by first and last
name: "Book an appointment for Alice Rossi on …". An appointment told to Claude carries, for
the Administrator, `user` (that name, or "a former user" when the account is gone) and
`userId`; for a User it carries neither.

`update_settings` takes only the settings to change. The server reads the four values through
the code of `GET /calendars/{calendarId}/settings`, shows in the proposal those that would change, each as it
is and as it would become, and at the confirmation sends all four to `PUT /calendars/{calendarId}/settings`,
the others as it read them (`docs/SHARED_CALENDAR_SPEC.md` R-SET-02). Asked for the values the
settings already have, it proposes nothing.

### Places through the assistant

A type may hold several people at once ([places in a slot](#places-in-a-slot)). The assistant
reads it and keeps to it (`docs/CONVERSATIONAL_ARCHITECTURE.md` sections 5.5 and 7.3):

- `get_calendar` writes a free slot of a type above one place as "05:00 (2 of 3 places left)",
  gives a window its type's `capacity` when above 1, and gives the Administrator the full times
  of a day as `fullSlots`. A User never learns who holds the other places.
- `book_appointment` and `change_appointment` refuse a full time with `no_free_slot` before any
  proposal. The Administrator's input has one more field, `overbook`: with `true` the full time
  is proposed all the same, the sentence says how many people it will hold, and the route is
  called with `overbook: true` at the confirmation. For the Administrator, a User who already
  holds an appointment of that calendar at that time is refused at the proposal with
  `user_busy`, naming that appointment.
- Several changes of one answer into one slot are proposed while they fit its places left
  (rule 4 of `docs/CONVERSATIONAL_ARCHITECTURE.md` section 5.5): the first that does not fit,
  and the same User twice, are refused with `same_thing_twice`, and then none is proposed. A
  change marked `overbook` takes no place in that count.
- `create_type` takes a `capacity`, and `edit_type` changes the name, the capacity or both.

### The opening hours through the assistant

The Administrator can change the opening hours by conversation, with one tool for each route
that writes them (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 3). Each is a change: it becomes
a proposal, and only the confirmation runs its route.

| Tool | Route | What it does, in the words of the application |
|---|---|---|
| `create_pattern`, `update_pattern`, `delete_pattern` | `POST /calendars/{calendarId}/patterns`, `PUT` and `DELETE /calendars/{calendarId}/patterns/{patternId}` | a **weekly pattern** created, changed, deleted |
| `set_date_override`, `delete_date_override` | `PUT` and `DELETE /calendars/{calendarId}/overrides/{date}` | **this day's own hours** set, or the day sent back to the weekly patterns |
| `create_one_off_window`, `delete_one_off_window` | `POST /calendars/{calendarId}/windows`, `DELETE /calendars/{calendarId}/windows/{windowId}` | an **extra window** added to a date, or deleted |

The three sources are those of [where a window comes from](#where-a-window-comes-from): a date
override is what the proposals call "this day's own hours", a one-off window an "extra window".

- **What Claude reads first.** The Administrator's `get_calendar` says more than a User's: each
  window carries its `source` (`pattern`, `override`, `one_off`), an extra window its `id`, and
  each day `hasOverride`; a day closed by hours of its own is kept in the answer
  (`docs/SHARED_CALENDAR_SPEC.md` section 11.6 for the route's fields). A type and a pattern are
  named by their id, which Claude learns from `list_types` and `list_patterns`. Claude writes a
  weekday as a word (`Monday`); the server sends the route its number, 1 for Monday.
- **Blocking time** has no route of its own. A day's hours are what the weekly patterns give,
  unless the date has hours of its own, which then take the place of all of them
  (`docs/SHARED_CALENDAR_SPEC.md` R-OVR-01). To block an hour, Claude reads the day, takes the
  hour out of its hours and asks `set_date_override` for what is left. The extra windows of the
  date are not touched (`docs/SHARED_CALENDAR_SPEC.md` R-OVR-03).
- **What the proposal shows.** For a day's hours the server calls the code of `GET /calendars/{calendarId}/view`
  for that date and of `GET /calendars/{calendarId}/types`, as the Administrator, and words the day as it is
  and as it would become: "Set the hours of Saturday 5 December 2026, for this day only. As it
  is now (from the weekly patterns): 09:00–12:00 (Visit). As it would become: 09:00–10:00
  (Visit), 11:00–12:00 (Visit)." For a pattern it reads the types (and, to change or delete
  one, the patterns) and names the pattern in full: "Create a weekly pattern: every Monday,
  from 09:00 to 12:00 (Visit), valid from … until …".
- **What is left to the confirmation.** The proposal does not look for appointments the change
  would leave outside the opening hours, nor for an overlap with other hours: the route checks
  both under the calendar lock when the person confirms
  ([booked appointments keep their window](#booked-appointments-keep-their-window),
  [windows never overlap](#windows-never-overlap)). A change refused with
  `availability_conflict` is shown as `refused` with that code, and Claude is given the
  appointments in the way: each with its id, the `userId` of its User, its local date and its
  times.

In the journeys, three blocks of `backend/tests/integration/assistant.test.ts` change the
opening hours. Two of them block an hour of a day, so they need a day whose hours are theirs
alone: a Saturday, since the calendar's journeys leave weekly patterns, and appointments in
them, on the working days. (A calendar seeded by hand, with `seed:local`, may hold hours on a
Saturday too: the journeys are run on a stack started afresh, or after the calendar's own.)
The file's helper `saturdayOfJourney(N)` gives the first Saturday on
or after the day N days after today, the date the fake names `{{saturday+N}}`. They open their
hours with a weekly pattern valid on that one day (`openPattern()`), not with a one-off window:
hours of its own on a day replace a pattern's window and would leave an extra window open. The
third block creates a pattern through the assistant, on the one Sunday of the days 12 to 18
after today: a weekday on which the calendar's journeys leave no day with hours of its own,
while they leave one on a Monday. `removeFromCalendar()` removes, under a journey's type name, the day's own hours
that hold the type, the weekly patterns of the type and its extra windows, before the type.

### Several calendars in one conversation

A person has one conversation, over all their calendars (`docs/MULTI_CALENDAR_ARCHITECTURE.md`
section 11.1). The routes under `/assistant` name no calendar; each tool does.

- **`list_my_calendars`** is the one tool that names none. It gives `calendars`, each as
  `calendarId`, `name` and `role` (`admin` or `user`): the person's accepted links, through the
  code of `GET /me`; for a super-user every calendar that is not being deleted, each as `admin`,
  through the code of `GET /calendars`, whose other fields (the Administrator's address) are left
  out. A person with no accepted link gets an empty list. Its line of progress is "Looking at
  your calendars…".
- **Every other tool takes `calendarId`**, and Claude chose it, so the server trusts it for
  nothing. `checkRequest()` of `backend/src/assistant/tools/run.ts` checks a request in this
  order, before any handler of a calendar is called: the tool exists and is one the person is
  offered ([the Administrator's tools](#the-administrators-tools)); the calendar it names is in
  the person's own list, read once a step through the same two routes as `list_my_calendars`;
  the tool is one of the role the person has **in that calendar**; the input fits the schema of
  that role. `list_my_calendars`, which names no calendar, skips the two checks in the middle. The route's handler then asks [the gate](#the-gate-of-a-calendar) again, as for a
  request of the pages.
- **A calendar that is not the person's** is answered to Claude with the error
  `calendar_not_found` and the sentence "No calendar with this identifier", the same bytes as for
  an identifier no calendar has, and the gate's own words. Nothing of that calendar is read.
- **A tool of the Administrator on a calendar where the person is a User** is answered as a tool
  that does not exist (`unknown_tool`), the same bytes as for a made-up name. A person who is the
  Administrator of one calendar and a User of another is offered all the tools, so the sentence
  lists all of them; what each may do is decided by the calendar it names. The list offered is
  part of the mark a conversation starts under, so a person who becomes, or stops being, the
  Administrator of a calendar starts a new conversation at their next message.
- **The calendar on the screen.** The body of `POST /assistant/messages` may carry `calendarId`,
  the calendar the page shows. The handler asks `resolveAccess()` of `backend/src/lib/access.ts`
  about it. When it is the person's, the line of the application ends with: The calendar on the
  person's screen is "Studio Ada" ("calendarId": "…"), where the person is a User (or: is the
  Administrator). When it is not, or no calendar has that identifier, the message is handled
  exactly as one that names none: `200`, and nothing of it in what Claude is sent. Only a value
  that is not an identifier is refused, `400 invalid_request`. The message is stored as the
  person wrote it, without the calendar.
- **A proposal names the calendar of each change**, and may hold changes in several calendars
  ([a proposal, and its two buttons](#a-proposal-and-its-two-buttons)). At the confirmation each
  change runs through its own calendar's route, with its own outcome: a change in a calendar
  that is not the person's any more is `refused` with `calendar_not_found`, and the others are
  made.
- **Busy elsewhere.** A User's `get_calendar` gives a day the times the person is busy in their
  other calendars, `busyElsewhere`, as a start and an end and nothing else
  ([busy in another calendar](#busy-in-another-calendar)). A booking the person asks for over
  such a time is refused before any proposal with `user_busy`, in words that name no calendar.
  The Administrator is shown no time of another calendar: a booking for a User who is busy
  elsewhere is proposed, and the route refuses it at the confirmation with `user_busy` and one
  sentence, "The User already has an appointment at this time".

In the journeys the two calendars are the seeded ones, "Studio Ada" and "Studio Bruno"
([the gate of a calendar](#the-gate-of-a-calendar)). The blocks about several
calendars open hours in the second one as its Administrator, Bruno (`removeFromCalendar()` and
`openWindow()` of `backend/tests/integration/assistant.test.ts` take a calendar and its
Administrator's token), and give a throw-away User a second link with `putLink()`. One block
makes the seeded Administrator of the first calendar a User of the second for its own length,
with a link written straight in the table and deleted at its end; the file's `beforeAll` deletes
it too, should an interrupted run have left it.

### The Administrator's conversation in the journeys

Twelve blocks of `backend/tests/integration/assistant.test.ts` talk to the assistant as the
seeded Administrator, `admin@example.com`. Unlike a throw-away User, that account keeps its `sub` from one
run to the next, so it does not start clean by itself. Each of those blocks first deletes the
Administrator's items of daily use (`forgetDailyUse()` of `backend/tests/integration/setup.ts`,
one of the two writes a journey makes to the `assistant` table directly) and ends their conversation
(`DELETE /assistant/conversation`); it sends one or two messages, and ends the conversation
again when it is done. The tests that talk as another seeded person do the same for that
person: the super-user, who converses as the Administrator of every calendar
(`docs/journeys/backend/assistant-who-may.md`, `docs/journeys/backend/assistant-my-calendars.md`),
Alice Liddell, a User of both calendars, and Bruno and Dario of the second calendar. The other direct write is `setStoredPromptVersion()`, in the one block
that shows what a deployment with other instructions does to a conversation in progress: it
writes another mark of the instructions on that person's `META` item, a state no route can
produce.

### The `assistant` table

The conversations live in a table of their own, `assistant` (`docs/ARCHITECTURE.md` section 5.4).
The journeys read it with `queryAssistantPartition()` of `backend/tests/integration/setup.ts`.

| Item | `PK` | `SK` | What it holds |
|---|---|---|---|
| Conversation | `CONV#<sub>` | `META` | one per person: `conversationId` (`null` when ended), `language`, `status`, `messageCount` (the person's messages), `storedBytes` (the bytes of every stored `content`), `nextSeq`, `promptVersion` (the mark of the instructions and tools the conversation started under), `proposal` (the proposal waiting or settled, or `null`) |
| Message | `CONV#<sub>` | `MSG#<conversationId>#<seq>`, `seq` on six digits | `kind` `model`, with `content` the JSON text of one entry as exchanged with Claude (`role` `user`, `system` for the line of the application, `assistant`); or `kind` `notice`, a fixed text of the server that the person reads and Claude never gets. The file's helper `storedEntries()` gives the `model` entries of the conversation in progress |
| Daily use | `USAGE#<sub>` | the local date | `messages`, `inputTokens`, `outputTokens` of that day |

The code never deletes an item: ending a conversation only sets `conversationId` to `null`, and
the items carry a time to expire, which DynamoDB Local may never act on
(`docs/ARCHITECTURE.md` section 8). Removing a User from Cognito leaves their items in the table,
under a `sub` nobody has any more.

### The daily limit

A person may send a fixed number of messages a day, counted on the calendar's local date
(`docs/ARCHITECTURE.md` section 4, "The assistant's routes"). The local stack sets it to 10, in
`backend/env.local.json`, where the journeys read it with `localDailyMessageLimit()`; the pages
call it `LIMIT`. `remainingToday` in a reply is what is left of it. A message counts when it is
saved, whether Claude answered it or not; a refused request counts nothing. Ending a conversation
does not give the messages back.

### A full conversation

A conversation has two bounds of its own, beside the day's (`ASSISTANT_LIMITS` in
`shared/src/assistant/limits.ts`; `docs/CONVERSATIONAL_ARCHITECTURE.md` section 4.4): 40
messages of the person, and 100 KB stored. The stored size is `storedBytes` on the `META` item:
the bytes of every `content` of the conversation, as the JSON text it is kept as. A message sent
to a conversation that has reached either bound is refused with `409 conversation_full`: nothing
is saved, nothing is counted for the day, and Claude is not asked. The person can still read the
conversation, and ends it with `DELETE /assistant/conversation`; the next message starts a new
one.

The size is looked at again after each step that reads. When the results just saved bring the
conversation to the bound, the exchange stops there: the conversation is left `idle`, with the
notice "This conversation is full. To continue, start a new one." Two more limits keep a step
small: a result of a tool is cut at 6 KB, at a whole item of its list, with a line `cut` that
says so (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 8.3); and only the first five reads of
one answer of Claude are run, the others getting the error `too_many_reads`, which tells Claude
to ask again.
