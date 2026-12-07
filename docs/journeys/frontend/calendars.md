# The "a calendar created and deleted from the page" journey, in simple words

| | |
|---|---|
| Test file | `frontend/tests/integration/calendars.test.ts` |
| `describe` | `a calendar created and deleted from the page` |
| Tests | 1. "the super-user lists every calendar: the two seeded ones, by name, each with its Administrator and its number of Users"<br>2. "an Administrator and a User are refused the list, and an Administrator a new calendar: forbidden"<br>3. "a name another calendar has, in another case, and the super-user's own address are refused, and nothing is kept: no calendar, no account"<br>4. "the super-user creates a calendar for an address with no account: it is listed, its Administrator pending, with no User"<br>5. "the invitation sent again: locally the general failure while the person never signed in, a success once they have a password of their own; an Administrator is refused"<br>6. "the super-user renames it; a name another calendar has is refused; the invited person, who has not accepted, cannot rename it"<br>7. "the person saves their details and accepts: the calendar is theirs as its Administrator; they rename it, and their own read and the super-user's list show the new name"<br>8. "the super-user enters the calendar: its settings and its list of Users answer them as they answer its Administrator; another calendar's Administrator gets calendar_not_found"<br>9. "the deletion: refused to its Administrator, refused with a wrong name, started with the right one; from then on its routes answer calendar_not_found, to the super-user too"<br>10. "the calendar is erased: the list holds the two seeded calendars alone, a second deletion finds nothing, and its Administrator, whose only calendar it was, cannot sign in any more" |
| Runs against | the local stack: the API on port 3000, cognito-local on port 9229, and `npm run local:lambda -w backend` on port 3001, which runs the mailer and the eraser of the deletion (`RUN_INTEGRATION=1`); e-mail is on there (`MAIL_STAGE` `on` in `env.local.json`), which the creation, the invitation sent again and the deletion need; the fake mail on port 8025 |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the details of a person](../concepts.md#the-details-of-a-person),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[the life of a calendar](../concepts.md#the-life-of-a-calendar),
[invitations in the journeys](../concepts.md#invitations-in-the-journeys),
[an account with no link](../concepts.md#an-account-with-no-link),
[mail in the journeys](../concepts.md#mail-in-the-journeys),
[the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys),
[the super-user in the page's journeys](../concepts.md#the-super-user-in-the-pages-journeys).

## What this block proves

The block follows one calendar from its creation to the moment nothing of it is left
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7), with every call made through the services of
the page, as the screen "All calendars" and a calendar's own screens make them
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 13; `CalendarsService` is
`docs/FRONTEND_SERVICES.md` section 27).

- A super-user, and nobody else, lists every calendar, creates one and invites its Administrator,
  sends that invitation again and deletes a calendar; the Administrator and a super-user rename
  it (`docs/ARCHITECTURE.md` section 4, "A calendar's life"; `docs/MULTI_CALENDAR_ARCHITECTURE.md`
  section 9.1).
- A calendar's name is unique whatever the case of its letters, and a super-user's address
  cannot be an Administrator's (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7.1).
- A super-user enters any calendar and is answered as its Administrator is
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 8.1).
- A deletion asks for the calendar's name; once started, every route of the calendar answers
  `404` to everybody, and when it ends the calendar is in no list and the account of a person
  whose last calendar it was is ended (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 7.2 and
  4.4).

## Who takes part

- **The super-user** (`superuser@example.com`, the store `superuser`), seeded by the local
  stack, linked to no calendar. Most calls are theirs.
- **`fe-keeper`**: the throw-away person of the block, the address `fe-keeper@example.com`. At
  the start the address has no account. The creation of test 4 makes one; from test 6 the
  person is signed in (the store `keeper`), and from test 7 they are the new calendar's
  Administrator.
- **The Administrator of "Studio Ada"** (`admin@example.com`, the store `admin`) and **alice**,
  a User of both seeded calendars (the store `alice`): they are here only to be refused.
- **The mailer and the eraser**, two functions with no route, run by `npm run local:lambda`:
  the deletion starts the first, which starts the second
  ([the life of a calendar](../concepts.md#the-life-of-a-calendar)).
- **cognito-local** holds the accounts and signs everybody in.

Each call builds a new service over the caller's store: a `CalendarsService` in the helpers
`list()`, `create()`, `rename()`, `remove()` and `resend()`, a `CalendarSettingsService` of the
calendar in `settings()`, a `MeService` in `me()`. The helper `calendars()` is `list()` as the
super-user, which fails the test when the list cannot be read and returns the calendars.

No seeded person and no seeded calendar is changed.

## Before the block starts

The file holds this block alone. The integration files run one at a time. Every calendar this
file makes has a name that starts with `Page journey` (the constant `PREFIX`), and no other
file uses such a name or the person `fe-keeper`.

The block's `beforeAll`:

1. `signedIn('superuser')`, `signedIn('admin')` and `signedIn('alice')` sign the three seeded
   people in.
2. `clean()` removes what an interrupted run left:
   - it lists the calendars and, for each one whose name starts with `Page journey`, starts its
     deletion with the name the list gives, also for one that is already being deleted, whose
     deletion is then started again; a deletion that is not a success stops the block;
   - `gone()` asks the list every two seconds, for 150 seconds at most, until it holds no such
     calendar;
   - `removePerson('fe-keeper')` removes an account that is still there
     ([the front end's throw-away people](../concepts.md#the-people-of-the-local-stack));
   - the fake mail is told to forget the mails to `fe-keeper@example.com`.

So the block starts from the two seeded calendars and an address with no account. Test 1
checks the first of the two.

**The day's invitations.** The block spends three invitations, all of the new calendar's own 20
of the day: the creation, and the two sendings again of test 5, the failed one included
([invitations in the journeys](../concepts.md#invitations-in-the-journeys)). It spends none of
a seeded calendar's, and the count goes with the calendar.

## The story

The calendar and its Administrator after each test:

| After | The calendar | Its name | The link of `fe-keeper` | The account of `fe-keeper` |
|---|---|---|---|---|
| tests 1 to 3 | none | | none | none |
| test 4 | `active` | `Page journey Uno` | `pending`, role `admin` | made by the invitation, waiting for its first sign-in |
| test 5 | `active` | `Page journey Uno` | `pending` | with a permanent password |
| test 6 | `active` | `Page journey Due` | `pending` | signed in |
| test 7 | `active` | `Page journey Tre` | `accepted` | with the three details |
| test 8 | `active` | `Page journey Tre` | `accepted` | the same |
| test 9 | `deleting`, or already gone | `Page journey Tre` | going | going |
| test 10 | none | | none | ended |

### Test 1: the list

The super-user reads every calendar: `CalendarsService.listCalendars()`, `GET /calendars`. The
test checks that the result is exactly a success with two calendars in this order, "Studio Ada"
then "Studio Bruno", which is the server's order, by name. Each one has its seeded identifier
and name, the state `active`, a text `createdAt`, its Administrator's address
(`admin@example.com`, `bruno@example.com`) with the status `accepted`, a number `userCount`, and
`assistant` `{ ownKey: false, globalKeyAllowed: true }`: the seed lets both use the platform's
Anthropic API key, and neither has a key of its own.
The test asks only that the count is a number: the other journeys' throw-away Users come and go
in the seeded calendars.

That the list holds two calendars and no third is also the check that `clean()` worked.

### Test 2: who is refused

Three calls, each sent and each refused by the API with `403 forbidden`: the list asked by the
Administrator of "Studio Ada", the list asked by alice, and a creation asked by that
Administrator. The two routes name no calendar: the handler looks for the group `superuser` in
the token and refuses anybody else
([the life of a calendar](../concepts.md#the-life-of-a-calendar)). The test checks the three
failures and their reason `forbidden`, then that the super-user's list still holds two
calendars.

### Test 3: two creations refused

The super-user calls `CalendarsService.createCalendar(name, administratorEmail)`,
`POST /calendars`, twice:

- with the name `STUDIO ADA` and the address of `fe-keeper`. The name is the first seeded
  calendar's in capitals, and names are compared without case: `409 calendar_name_taken`. The
  server looks for the name before it makes any account;
- with the name `Page journey Uno` and the super-user's own address:
  `409 administrator_not_allowed`. Nothing is counted, made or written.

The test checks the two failures and their reasons, that the list still holds two calendars,
and, with `idOf()` of `frontend/tests/integration/local.ts`, which asks cognito-local, that the
address of `fe-keeper` has no account.

### Test 4: the calendar created

The super-user creates the calendar with the name typed as `  Page journey Uno ` and the address
in capitals. The service checks both with the shared schema `CreateCalendarBody` and sends what
the schema makes of them: the name trimmed, the address trimmed and in lower case.

The server makes the calendar's identifier, counts the invitation, has Cognito make an account
for the address, which has none, and writes the calendar, its name and the person's `pending`
link of the role `admin` together (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7.1). It
answers `201` with the calendar as the list shows it.

The test checks that:

- the result is exactly a success with the calendar: an identifier of 26 characters of a ULID,
  the name `Page journey Uno`, the state `active`, a text `createdAt`, the Administrator's
  address in lower case with the status `pending`, `userCount` 0, and `assistant`
  `{ ownKey: false, globalKeyAllowed: false }`: a new calendar has no key of its own and may
  not use the platform's until a super-user allows it (`docs/ARCHITECTURE.md` section 4, "A
  calendar's assistant");
- the address now has an account (`idOf()` finds its identifier, which the block keeps as
  `keeperId`);
- the super-user's list is exactly three calendars: the new one, as the creation answered it,
  then "Studio Ada" and "Studio Bruno". `Page journey Uno` comes first by name.

The block keeps the calendar's identifier as `calendarId`. If the creation fails, the test
stops at its first check and the later tests have no calendar to work on.

### Test 5: the invitation sent again

`CalendarsService.resendAdministratorInvitation(calendarId)`,
`POST /calendars/{calendarId}/administrator/invitation`, three times:

1. By the super-user, while the account still waits for its first sign-in. For such an account
   the route asks Cognito to send its own invitation again, with a new temporary password
   (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.3). **cognito-local cannot do that**
   ([invitations in the journeys](../concepts.md#invitations-in-the-journeys)), so on the local
   stack the route answers `500 internal_error`, and the test checks that failure and its
   reason. In
   the cloud this call answers `202`. The invitation was counted before the failure, and stays
   counted.
2. The test then gives the account a permanent password, straight in cognito-local
   (`setPermanentPassword()`), as the person's first sign-in would end. The super-user sends
   the invitation again: for an account that has signed in, the route starts the mailer, whose
   mail "An invitation is waiting for you" goes to the fake mail. The test checks that the
   result is exactly `{ status: 'success', user: { userId, email, status: 'pending' } }`, with
   the identifier and the address of `fe-keeper`. It does not read the mail.
3. By the Administrator of "Studio Ada". The new calendar is nothing of theirs, so
   [the gate](../concepts.md#the-gate-of-a-calendar) answers `404 calendar_not_found`, the
   same as for a calendar that does not exist. The test checks that reason.

### Test 6: renamed by the super-user

1. The super-user renames the calendar: `CalendarsService.renameCalendar(calendarId, name)`,
   `PUT /calendars/{calendarId}`, with ` Page journey Due `. The test checks that the result is
   exactly a success with the calendar's identifier and the name `Page journey Due`, trimmed.
2. The super-user tries the name `studio bruno`, the second seeded calendar's in small letters:
   the test checks the failure `calendar_name_taken`.
3. `fe-keeper` signs in with the password of test 5 (`signIn()`); the block stops the test if
   that fails. They try to rename the calendar. Their link is still `pending`, which gives no
   access: the gate answers `404 calendar_not_found`, and the test checks that reason.
4. The test checks that the names in the super-user's list are, in order, `Page journey Due`,
   `Studio Ada`, `Studio Bruno`: neither refused rename changed anything.

### Test 7: accepted, and renamed by its Administrator

1. `fe-keeper` reads themself: `MeService.getMe()`, `GET /me`. The test checks their own
   identifier, that they are no super-user, that they have no calendar, and one invitation: the
   new calendar under the name `Page journey Due`, with the role `admin`.
2. They save their three details: `MeService.saveDetails()`, `PUT /me`. An account made by an
   invitation holds none, and accepting needs them
   ([the details of a person](../concepts.md#the-details-of-a-person)). The test checks that
   the save is a success.
3. They accept: `MeService.answerInvitation(calendarId, 'accept')`,
   `POST /me/invitations/{calendarId}/accept`. The test checks a success whose person has one
   calendar, the new one, with the role `admin`, and no invitation.
4. They rename the calendar to `Page journey Tre`. The test checks that the result is exactly a
   success with that name: the rename is the one call of a calendar's life that its
   Administrator may make.
5. They read themself again, and the test checks that their calendar now has the name
   `Page journey Tre`.
6. In the super-user's list, the test finds the calendar by its identifier and checks its name
   `Page journey Tre`, its state `active`, its Administrator's address with the status
   `accepted`, and `userCount` 0: the Administrator is not counted among the Users.
7. The super-user sends the invitation again: the test checks the failure `not_pending`. An
   answered invitation is not sent again.

### Test 8: the super-user inside the calendar

The settings are the read every screen of a calendar starts with:
`CalendarSettingsService.load()`, `GET /calendars/{calendarId}/settings`. The test checks that:

- the super-user's read of the new calendar's settings is a success, and so is its
  Administrator's;
- the super-user's read of the calendar's Users, `UsersService.listUsers()`,
  `GET /calendars/{calendarId}/users`, is exactly a success with an empty list;
- the read of the settings by the Administrator of "Studio Ada" fails with
  `calendar_not_found`.

A super-user has no link to the calendar: the gate lets them in for the group `superuser` of
their token ([the gate of a calendar](../concepts.md#the-gate-of-a-calendar)).

### Test 9: the deletion started

`CalendarsService.deleteCalendar(calendarId, name)`, `DELETE /calendars/{calendarId}`, with the
name as the request's body: the confirmation a person types on the screen.

1. By `fe-keeper`, the calendar's Administrator, with the right name: the gate lets them in,
   and the route refuses anybody who is not a super-user. The test checks the failure
   `forbidden`.
2. By the super-user, with `Page journey Due`, the name the calendar had before:
   `409 name_mismatch`, which the test checks. It then checks that the super-user's read of the
   settings is still a success: a refused deletion changes nothing.
3. By the super-user, with `Page journey Tre`. The route marks the calendar `deleting`, starts
   the mailer and answers `202`. The test checks that the result is exactly
   `{ status: 'success', calendarId, state: 'deleting' }`.
4. From that write on the calendar answers nobody. The test checks `calendar_not_found` for
   the super-user's read of the settings, for its Administrator's, and for a rename by the
   super-user.
5. The test reads the list and looks for the calendar. If it is still there, the test checks
   its name `Page journey Tre` and its state `deleting`. If the eraser has already finished,
   the calendar is not listed and nothing is checked here: test 10 checks the end.

### Test 10: nothing left

Behind the answer of test 9 the mailer writes the closing mail, to `fe-keeper`, whose link is
accepted, and to the super-user, then starts the eraser, which deletes everything the calendar
holds, the link of `fe-keeper` among it. That was the person's last link, so the eraser ends
their account, then deletes the calendar's own item last
([the life of a calendar](../concepts.md#the-life-of-a-calendar)).

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
    participant T as The test
    participant S as CalendarsService
    participant A as The API
    participant M as The mailer
    participant E as The eraser
    participant C as cognito-local
    end
    T->>S: deleteCalendar(id, name)
    S->>A: DELETE /calendars/…
    Note over A: the calendar is marked deleting
    A->>M: start, kind closing
    A-->>S: 202, deleting
    S-->>T: success
    Note over M: the closing mail, to the fake mail
    M->>E: start
    Note over E: the calendar's items, its links
    E->>C: end the account of fe-keeper
    Note over E: last, the calendar's own item
    loop every 2 seconds
        T->>S: listCalendars()
        S->>A: GET /calendars
        A-->>S: 200, the calendars
        S-->>T: still listed, or no longer
    end
```

`gone()` waits until the super-user's list holds no calendar whose name starts with
`Page journey`; it fails the test after 150 seconds. Then the test checks that:

- the list is exactly the two seeded calendars, as in test 1;
- a deletion asked again by the super-user, with the right name, fails with
  `calendar_not_found`: there is no calendar to start again;
- the super-user's read of the settings fails with `calendar_not_found`;
- the address of `fe-keeper` has no account at cognito-local (`idOf()`);
- a sign-in with the person's address and password fails with `invalid_credentials`.

The test has a time limit of its own, 210 seconds, above the wait.

## What the block leaves

The calendar is gone with everything it held, the day's count of its invitations included, and
the account of `fe-keeper` is ended. The `afterAll` runs `clean()` again, which finds no
calendar to delete and no account to remove, makes the fake mail forget the mails to
`fe-keeper@example.com` (the invitation's of test 5 and the closing mail), and then clears the
block's four stores, which stops their expiry timers.

What stays:

- the two seeded calendars, their people and their links, as before;
- one mail in the fake mail, until its container stops: the closing mail to
  `superuser@example.com`, with the subject `Calendar "Page journey Tre": deleted, last backup`.
  The block neither reads nor forgets it.

## If the block fails halfway

A failed test does not stop the block. The tests share the calendar, so:

- without the calendar of test 4, tests 5 to 9 send an identifier that is not one and are
  refused by the service before any request (`invalid_request`), and fail; test 10 passes its
  wait at once and fails at its second deletion, which is refused the same way;
- test 6 needs the password of test 5 to sign `fe-keeper` in; tests 7, 8 and 9 need that
  session;
- test 9 needs the acceptance and the name of test 7: with another name its third step is a
  `name_mismatch`, the calendar stays, and test 10 waits its 150 seconds and fails.

Whatever is left, the `afterAll` removes it through `clean()`: a calendar still `active` or
`deleting` is deleted with the name the list gives it, and waited for; the eraser ends the
account of `fe-keeper` with their link, and `removePerson()` deletes at cognito-local an account
left with no link at all (one made in test 4 whose calendar was then not written cannot be:
the server ends it itself). Should the run be killed first, the next run's `beforeAll` does the
same. `clean()` needs the mailer and the eraser: without `npm run local:lambda`, a deletion
stays `deleting` and the wait fails after 150 seconds.

## Where in the code

| What | Where |
|---|---|
| The list | `CalendarsService.listCalendars()` (`frontend/src/services/calendars.service.ts`) on `listCalendarsResult$` → `GET /calendars` |
| The creation | `CalendarsService.createCalendar(name, administratorEmail)` on `createCalendarResult$` → `POST /calendars` |
| The rename | `CalendarsService.renameCalendar(calendarId, name)` on `renameCalendarResult$` → `PUT /calendars/{calendarId}` |
| The deletion | `CalendarsService.deleteCalendar(calendarId, name)` on `deleteCalendarResult$` → `DELETE /calendars/{calendarId}`, the name in the body |
| The invitation sent again | `CalendarsService.resendAdministratorInvitation(calendarId)` on `resendAdministratorResult$` → `POST /calendars/{calendarId}/administrator/invitation` |
| The settings of a calendar | `CalendarSettingsService.load()` (`frontend/src/services/calendar-settings.service.ts`) on `settingsResult$` → `GET /calendars/{calendarId}/settings` |
| A calendar's Users | `UsersService.listUsers()` (`frontend/src/services/users.service.ts`) on `listUsersResult$` → `GET /calendars/{calendarId}/users` |
| The person's read, details and answer | `MeService.getMe()` on `meResult$` → `GET /me`; `saveDetails()` on `saveDetailsResult$` → `PUT /me`; `answerInvitation()` on `answerInvitationResult$` → `POST /me/invitations/{calendarId}/accept` (`frontend/src/services/me.service.ts`) |
| The sign-in | `LoginService.login(email, password)` (`frontend/src/services/login.service.ts`) on `loginResult$`, through `signIn()` and `signedIn()` |
| The results | `ListCalendarsResult`, `CreateCalendarResult`, `RenameCalendarResult`, `DeleteCalendarResult` and `ResendAdministratorResult` in `frontend/src/services/calendars.types.ts`; a calendar of the list, `CalendarSummary` of `shared/src/calendar/calendars.ts` |
| The checks before sending | `CreateCalendarBody`, `RenameCalendarBody`, `DeleteCalendarBody` and `CalendarId` in `shared/src/calendar/calendars.ts` |
| The routes' handlers | `listCalendars.ts`, `createCalendar.ts`, `renameCalendar.ts`, `deleteCalendar.ts`, `inviteAdministrator.ts`, and the two functions with no route, `mailer.ts` and `eraser.ts`, in `backend/src/handlers/` |
| Helpers and constants | in the file: `list()`, `calendars()`, `create()`, `rename()`, `remove()`, `resend()`, `settings()`, `me()`, `gone()`, `clean()`, `seeded()`, `PREFIX`, `NAME`, `NAME_BY_SUPERUSER`, `NAME_BY_KEEPER`, `KEEPER`, `EMAIL`, `ERASED_WITHIN`; in `frontend/tests/integration/local.ts`: `signedIn()`, `signIn()`, `setPermanentPassword()`, `idOf()`, `removePerson()`, `outcome()`, `addressOf()`, `ADDRESSES`, `API`, `CALENDAR`, `SECOND_CALENDAR` |
