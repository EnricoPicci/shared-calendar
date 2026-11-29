# The "first sign-in with a temporary password" journey, in simple words

| | |
|---|---|
| Test file | `frontend/tests/integration/login.service.test.ts` |
| `describe` | `first sign-in with a temporary password` |
| Tests | 1. "the temporary password gives the state "a new password is needed", the address only, and no token"<br>2. "a too-weak new password is refused before any request, and the challenge stays open"<br>3. "a good new password signs the person in: the store holds the session, and GET /me answers the person, in no calendar"<br>4. "the temporary password then no longer signs in, and the new one does" |
| Runs against | the local stack: cognito-local on port 9229, and the API on port 3000 for `GET /me` and for removing the account (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the details of a person](../concepts.md#the-details-of-a-person),
[the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys),
[refused before sending, or by the API](../concepts.md#refused-before-sending-or-by-the-api),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving).

## What this block proves

- An account whose password is temporary gets no token at its sign-in: Cognito answers with the
  challenge `NEW_PASSWORD_REQUIRED`, and `LoginService` says "a new password is needed" with the
  address the person typed and nothing else (`docs/FRONTEND_SERVICES.md` section 4.9,
  `docs/EMAIL_ARCHITECTURE.md` section 5.1).
- A new password that breaks the pool's rule never reaches Cognito, and the challenge stays open
  for another try (`docs/EMAIL_ARCHITECTURE.md` section 5.2).
- A good new password answers the challenge with `RespondToAuthChallenge` and signs the person in
  as any sign-in does: the session holds the tokens and the address, and no role. Afterwards only
  the new password signs in.
- A person who is in no calendar is still a person for the API: `GET /me` answers them, with no
  calendar and no invitation (`docs/ARCHITECTURE.md` section 4).

## Who takes part

- **`fe-first`**: a throw-away person the block makes, the account of the address
  `fe-first@example.com`, in no calendar, then given a temporary password. They sign in with it,
  choose a password of their own, and sign in again.
- **One `LoginService`**, made once for the whole block with cognito-local's configuration
  (`cognito()` of `frontend/tests/integration/local.ts`) and a store of its own. The same service
  runs tests 1 to 3, because it holds the open challenge: the session Cognito gives with the
  challenge stays inside it, never in a state or a result.
- **cognito-local**, the local stand-in for Cognito. It gives the challenge and takes the answer,
  but checks neither the challenge's session nor the pool's rule for the new password
  (`docs/EMAIL_ARCHITECTURE.md` section 14.1). So the end of Cognito's 3 minutes for the challenge
  cannot happen here: it is proved by the unit tests only.
- **The Administrator of the first calendar** (`admin@example.com`) takes part only inside the
  helper `removePerson()`, which asks the API to remove the person as them.

## Before the block starts

The tests of the file before the block sign `alice@example.com` and `admin@example.com` in and
call `POST /hello` once; they change nothing this block uses.

The block's `beforeAll` does three things, with the helpers of
`frontend/tests/integration/local.ts`:

1. `removePerson('fe-first')` removes the account if an earlier run left it; when there is none,
   the helper does nothing.
2. `createPerson('fe-first', null)` makes the account straight in cognito-local: the address
   `fe-first@example.com`, the three details and a permanent password. The `null` means no link
   is written: the person is in no calendar
   ([the front end's throw-away people](../concepts.md#the-people-of-the-local-stack)).
3. `setTemporaryPassword()` gives the account a temporary password the block knows,
   `Fe-First-Temp-1!`, with Cognito's `AdminSetUserPassword` and `Permanent: false`.
   cognito-local takes that administrator's call unsigned. The account is then one that must
   choose its own password at its next sign-in, as after an invitation.

## Test 1: the challenge

The block's service signs in with the address `fe-first@example.com` and the temporary password.
The test checks that:

- the result is exactly `{ status: 'new_password_required', username: 'fe-first@example.com' }`:
  the address typed and nothing else, no token and no session. The field is called `username`
  because that is Cognito's name for what a person signs in with;
- the service's state is that same object;
- the store holds no session: nobody is signed in yet.

## Test 2: a too-weak new password

The test puts a spy on `fetch`, then calls `choosePassword('weak')` on the same service. The test
checks that:

- the result is `new_password_required` again, for the same address, with the refusal
  `new_password_refused` and the problems `too_short`, `no_uppercase`, `no_digit`, `no_symbol`:
  the names of what the shared rule (`shared/src/password.ts`) finds missing. `weak` has lower-case
  letters and no blank, so those two problems are not listed;
- `fetch` was never called: the service refused it before any request;
- after the spy is removed, the store still holds no session.

The challenge is still open: the next test answers it with the same session.

## Test 3: a good new password

The same service calls `choosePassword('Fe-First-Chosen-2?')`. It sends `RespondToAuthChallenge`
with the address, the new password and the session it kept; cognito-local answers with the
three tokens, and the service puts the session in the store, as a sign-in does. The test checks
that:

- the result is exactly a `success` with `email: 'fe-first@example.com'` and a date `expiresAt`:
  no token and no role;
- the store holds a session with that address;
- `GET /me`, called with that session's access token, answers `200` with the address
  `fe-first@example.com`, `superuser: false`, and two empty lists, `calendars` and `invitations`:
  the API's authorizer takes the token, the account is the person's own, and the person is in no
  calendar ([the details of a person](../concepts.md#the-details-of-a-person)).

## Test 4: the old and the new password

Two sign-ins with the address of `fe-first`, each with a service and a store of its own
(`signIn()` of `frontend/tests/integration/local.ts`). The test checks that:

- with the temporary password the sign-in fails with `invalid_credentials`: cognito-local holds
  the new password only;
- with the new password it succeeds, for that address, with no challenge.

## What the block leaves

The block's `afterAll` removes `fe-first` with `removePerson()` and clears every store it opened.
The helper signs in as the first calendar's Administrator and calls
`DELETE /calendars/{calendarId}/users/{userId}`; `fe-first` has no link to that calendar, so the
route answers `404 user_not_found` and changes nothing
([removing a User, and leaving](../concepts.md#removing-a-user-and-leaving)). The helper then
deletes the account at cognito-local (`AdminDeleteUser`). Nothing of the block stays in Cognito,
and the block writes nothing in the `calendar` table. The passwords of `admin@example.com` and
`alice@example.com` are untouched.

## If the block fails halfway

A failed test does not stop the block, and the later tests depend on the earlier ones:

- test 2 needs the challenge test 1 opened in the block's service; without it, `choosePassword()`
  does nothing, and the test fails when `outcome()` has waited 30 seconds for a result that never
  comes;
- test 3 needs that challenge still open; test 4 needs the change of test 3, without which the
  temporary password still gets the challenge and the new one is refused.

A failure anywhere may leave `fe-first` with their temporary password or with the new one. The
`afterAll` removes the account all the same, and should the run be killed first, the next run's
`beforeAll` removes it before making it anew. So the block is repeated without a step by hand.

## Where in the code

| What | Where |
|---|---|
| The sign-in | `LoginService.login(email, password)` (`frontend/src/services/login.service.ts`) on `loginResult$` and `loginState$` → Cognito's `InitiateAuth`; the answer read by `toSignInOutcome()` of `frontend/src/services/cognito.ts` |
| The new password | `LoginService.choosePassword(newPassword)` on `loginResult$` → Cognito's `RespondToAuthChallenge` (`respondToNewPassword()`, read by `toChallengeOutcome()`); no route of the API |
| The result and the session | `LoginResult` and `Session` in `frontend/src/services/login.types.ts` |
| The rule | `passwordProblems()` in `shared/src/password.ts` |
| The temporary password | `setTemporaryPassword()` of `frontend/tests/integration/local.ts` → Cognito's `AdminSetUserPassword`, `Permanent: false` |
| The account | `createPerson()` and `removePerson()` of `frontend/tests/integration/local.ts` → Cognito's `AdminCreateUser` and `AdminDeleteUser` at cognito-local; `DELETE /calendars/{calendarId}/users/{userId}` (`backend/src/handlers/removeUser.ts`) |
| `GET /me` | a plain `fetch` with the access token of the store; `backend/src/handlers/getMe.ts`, the answer `PersonResponse` of `shared/src/person.ts` |
| Helpers and constants | in the block: `next()`; in `frontend/tests/integration/local.ts`: `outcome()`, `signIn()`, `current()`, `addressOf()`, `cognito()`, `API`; in the file: `FIRST` (the address of `fe-first`), `TEMPORARY`, `CHOSEN` |
