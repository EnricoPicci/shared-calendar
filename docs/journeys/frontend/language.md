# The "the language of a person" journey, in simple words

| | |
|---|---|
| Test file | `frontend/tests/integration/language.test.ts` |
| `describe` | `the language of a person` |
| Tests | 1. "a new account holds no language"<br>2. "the person writes Italian with their own token, and reads it back"<br>3. "a change to English replaces it"<br>4. "the writes stay in the person's own account: alice's language is as it was"<br>5. "a word that is no language of the calendar, written by hand at Cognito, reads as none"<br>6. "the id token of a new sign-in does not carry the language: it is read with GetUser"<br>7. "the API takes no language: not with the person's own details, not with an Administrator's invitation"<br>8. "nobody signed in: nothing is sent" |
| Runs against | the local stack: cognito-local on port 9229, and the API on port 3000 for test 7 and for removing the account (`RUN_INTEGRATION=1`); e-mail is on there (`MAIL_STAGE` `on` in `env.local.json`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the details of a person](../concepts.md#the-details-of-a-person),
[the gate of a calendar](../concepts.md#the-gate-of-a-calendar),
[invitations in the journeys](../concepts.md#invitations-in-the-journeys),
[the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys),
[refused before sending, or by the API](../concepts.md#refused-before-sending-or-by-the-api),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving).

## What this block proves

- A signed-in person reads and writes their own language with `LanguageService`, straight at
  Cognito with their own access token, as the attribute `locale` of their account, and no route
  of the API is involved (`docs/MULTILANGUAGE_PLAN.md` finding F11).
- Only a language of the calendar counts: a word that is not one reads as none
  (`docs/MULTILANGUAGE_ARCHITECTURE.md` section 4.1).
- The id token does not carry the language, so the page reads it with `GetUser`
  (`docs/MULTILANGUAGE_PLAN.md` finding F8).
- The API takes no language: `PUT /me`, with which a person stores their own details, and
  `POST /calendars/{calendarId}/users`, with which an Administrator invites a person, both refuse
  a field `language` (`docs/ARCHITECTURE.md` section 4).

## Who takes part

- **`fe-language`**: a throw-away person the block makes, the account of the address
  `fe-language@example.com`, in no calendar. They read and write their own language, and send
  the first request of test 7.
- **`alice@example.com`**, a seeded User: only signs in and reads the language of that account, to
  show that `fe-language`'s writes do not reach another account.
- **The Administrator of the first calendar** (`admin@example.com`): sends the second request of
  test 7. The helper `removePerson()` also asks the API to remove `fe-language` as them.
- **cognito-local**, the local stand-in for Cognito. Like Cognito it accepts any word as
  `locale`. Unlike Cognito it ignores the app client's list of attributes a person may write
  (`docs/MULTILANGUAGE_PLAN.md` finding F8): that a person's token can write `locale` and
  nothing else is not tried here, only in the cloud.

## Before the block starts

The block's `beforeAll` signs the Administrator in, into the store `admin`, and removes
`fe-language` if an earlier run left it (`removePerson()` of
`frontend/tests/integration/local.ts`; when there is no such account, the helper does nothing).
Then `createPerson('fe-language', null)` makes the account straight in cognito-local, with the
three details and a permanent password, and no link to a calendar
([the front end's throw-away people](../concepts.md#the-people-of-the-local-stack)). The block
signs `fe-language` in, by their address and the password the helper returns, into a store of
its own, `user`.

Each read and each write of the block makes a new `LanguageService` on cognito-local's address
(`cognito()` of `frontend/tests/integration/local.ts`) and the store it is given.

## Test 1: a new account

`fe-language` reads their language. The test checks that the result is a success with
`language: null`: `createPerson()` gives the account an address and the three details, and no
`locale`.

## Test 2: Italian written and read back

`fe-language` writes `it`: the service sends `UpdateUserAttributes` with the store's access
token and the one attribute `locale`. The test checks that the result is a success with
`language: 'it'`, and that a read then gives `language: 'it'`.

## Test 3: a change

`fe-language` writes `en`. The test checks that the write succeeds with `language: 'en'` and
that a read gives `en`: a write replaces the language held.

## Test 4: the person's own account only

`alice@example.com` signs in into a store of their own, and reads their language. Then
`fe-language` writes `it`. The test checks that Alice's first read succeeded, and that a second
read of theirs gives exactly the same result: `UpdateUserAttributes` names no account, so Cognito
writes the account whose token was sent and no other. Alice's language is whatever that account
held before (none, unless someone set one by hand).

## Test 5: a word that is not a language of the calendar

The test sends `UpdateUserAttributes` by hand, with `fe-language`'s token and `locale` set to
`fr`, a word the page never writes. The test checks that cognito-local answers 200 (it accepts
any word), and that a read through the service then gives `language: null`: the service keeps
only `en` and `it`.

## Test 6: not in the id token

`fe-language` writes `it`, then signs in again into a new store, by their address and
`THROWAWAY_PASSWORD`, the password `createPerson()` gave the account. The test checks that the
claims of the new session's id token have no `locale`, and that a read with that session gives
`language: 'it'`: the language is in the account, but only `GetUser` gives it to the page.

## Test 7: the API takes no language

Two requests are sent by hand, with the file's helper `request()` and each person's own access
token: the page's services would refuse such bodies before sending.

1. As `fe-language`, `PUT /me` with the three details and `language: 'it'`.
2. As the Administrator, `POST /calendars/{calendarId}/users` on the first calendar, with the
   address `fe-language-new@example.com` and `language: 'it'`.

The test checks that both answer `400` with the error `invalid_request`. The two bodies' schemas,
`UpdateMeBody` of `shared/src/person.ts` and `InviteUserBody` of
`shared/src/calendar/calendars.ts`, are strict: they take no field they do not name. So the
refusal is the API's. The first request reaches no calendar, so a person who is in none may send
it. The second passes [the gate](../concepts.md#the-gate-of-a-calendar) as the calendar's
Administrator and is refused at its body, before the address is looked up: no account is made for
`fe-language-new@example.com`, and no invitation is counted among the calendar's 20 of the day
([invitations in the journeys](../concepts.md#invitations-in-the-journeys)).

## Test 8: nobody signed in

The test puts a spy on `fetch` and reads the language with an empty store. The test checks that
the result is a failure with the reason `not_signed_in` and that `fetch` was never called: the
service sends nothing without a session.

## What the block leaves

The block's `afterAll` removes `fe-language` with `removePerson()` and clears every store it
opened. The helper signs in as the first calendar's Administrator and calls
`DELETE /calendars/{calendarId}/users/{userId}`; `fe-language` has no link to that calendar, so
the route answers `404 user_not_found` and changes nothing
([removing a User, and leaving](../concepts.md#removing-a-user-and-leaving)). The helper then
deletes the account at cognito-local (`AdminDeleteUser`). Nothing of the block stays in Cognito:
the account of `alice@example.com` is as it was. The block writes nothing in the `calendar`
table.

## If the block fails halfway

A failed test does not stop the block. Tests 1 to 7 need the `beforeAll`'s account and stores;
test 3 checks a change only after test 2's write, and test 5 counts on nothing before it. A
failure may leave `fe-language` with any language; the `afterAll` removes the account all the
same, and should the run be killed first, the next run's `beforeAll` removes it before making it
anew. If test 7's invitation were ever accepted, an account for `fe-language-new@example.com`
would stay behind, with a pending link to the first calendar, since nothing removes it.

## Where in the code

| What | Where |
|---|---|
| The read | `LanguageService.read()` (`frontend/src/services/language.service.ts`) on `readResult$` → Cognito's `GetUser`; no route of the API |
| The write | `LanguageService.write(language)` on `writeResult$` (and `writeState$`) → Cognito's `UpdateUserAttributes` with `locale` |
| Which words count | `readLanguage()` of `@shared-calendar/shared` |
| The routes that refuse | `PUT /me` (`backend/src/handlers/updateMe.ts`), `POST /calendars/{calendarId}/users` (`backend/src/handlers/inviteUser.ts`); the path built with `calendarPath()` of `frontend/src/services/api.ts` |
| The account | `createPerson()` and `removePerson()` of `frontend/tests/integration/local.ts` → Cognito's `AdminCreateUser` and `AdminDeleteUser` at cognito-local; `DELETE /calendars/{calendarId}/users/{userId}` (`backend/src/handlers/removeUser.ts`) |
| Helpers and constants | in the file: `read()`, `write()`, `request()`; in `frontend/tests/integration/local.ts`: `signIn()`, `signedIn()`, `current()`, `outcome()`, `addressOf()`, `cognito()`, `API`, `CALENDAR`, `THROWAWAY_PASSWORD`; in the file: `NAME` (`fe-language`), `THROWAWAY` (its address) |
