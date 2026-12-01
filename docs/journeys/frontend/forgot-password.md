# The "forgotten password" journey, in simple words

| | |
|---|---|
| Test file | `frontend/tests/integration/forgot-password.test.ts` |
| `describe` | `forgotten password` |
| Tests | 1. "an address with no account is answered as one that has it: a code "sent", and any code then refused as a wrong one"<br>2. "the address of an account, typed with capitals and spaces: the same answer, and the emulator holds a code for it"<br>3. "a wrong code is refused with the reason of test 1, and the old password still signs in"<br>4. "a new password the rule refuses sends nothing, even with the right code"<br>5. "the right code, with the spaces a copy brings, sets the new password: it signs in, the old one no longer does, and nobody was signed in by the change"<br>6. "the code is spent: the same code again is refused, and the password stays the new one" |
| Runs against | the local stack: cognito-local on port 9229 and its data file under `backend/.cognito/db`, and the API on port 3000 for removing the account (`RUN_INTEGRATION=1`) |

Ideas used here, explained once for all journeys:
[the people of the local stack](../concepts.md#the-people-of-the-local-stack),
[the front end's services in the journeys](../concepts.md#the-front-ends-services-in-the-journeys),
[refused before sending, or by the API](../concepts.md#refused-before-sending-or-by-the-api),
[removing a User, and leaving](../concepts.md#removing-a-user-and-leaving).

## What this block proves

- A person who forgot their password sets a new one alone with `ForgotPasswordService`, straight
  at Cognito, with no token and no route of the API: a code is asked for, and the code sets the
  new password (`docs/ARCHITECTURE.md` section 6.11, `docs/FRONTEND_SERVICES.md` section 28).
- The service never says whether an address has an account: asking for a code answers the same
  for an address nobody has, and a code for such an address is refused as a wrong code is
  (`docs/FRONTEND_SERVICES.md` section 28.5).
- A new password that breaks the rule never reaches Cognito (`docs/FRONTEND_SERVICES.md`
  section 28.4).
- Nobody is signed in by the change: the person signs in afterwards, with the new password.

## Who takes part

- **`fe-forgot`**: a throw-away person the block makes, the account of the address
  `fe-forgot@example.com`, in no calendar. Theirs is the only account whose password changes.
- **`fe-forgot-nobody@example.com`**: an address no account has. Nothing is ever made for it.
- **The Administrators of the two seeded calendars**: the helper `removePerson()` asks the API to
  remove `fe-forgot` as each of them. They take no part in the story.
- **cognito-local**, the local stand-in for Cognito. It differs from Cognito in ways that matter
  here (`docs/ARCHITECTURE.md` section 8, "A forgotten password, locally"): it sends no mail and
  keeps the code in its data file, `backend/.cognito/db/<pool>.json`, as the account's
  `ConfirmationCode`, until the code is used; and it answers an address with no account with
  `UserNotFoundException` to both calls, where the real Cognito answers the first as a code sent
  and the second as a wrong code. The service reads the two alike.

## Before the block starts

The block's `beforeAll` removes `fe-forgot` if an earlier run left it (`removePerson()` of
`frontend/tests/integration/local.ts`; when there is no such account, the helper does nothing).
Then `createPerson('fe-forgot', null)` makes the account straight in cognito-local, with a
verified address, the three details and a permanent password, and no link to a calendar. The
block keeps the password the helper returns (`firstPassword`) and makes one
`ForgotPasswordService` with cognito-local's address and the app client's id (`cognito()` of
`frontend/tests/integration/local.ts`): one service for the whole story, as the page has one.

## Test 1: an address with no account

1. The test asks for a code for `fe-forgot-nobody@example.com` (`requestCode()`). The request
   leaves, and cognito-local answers `UserNotFoundException`. The test checks that the result is
   exactly `{ status: 'success' }`: the service reads that answer as a code sent.
2. The test checks that cognito-local's data file holds no code for that address
   (`confirmationCodeOf()`).
3. The test sets a new password for that address with the code `123456` (`confirmPassword()`).
   The test checks that the result is a failure with the reason `code_refused`.

## Test 2: the address of an account

The test asks for a code for `fe-forgot`'s address written in capitals with spaces around it.
The service sends it trimmed and in lower case, as the sign-in does. The test checks that the
result is exactly `{ status: 'success' }`, the very value of test 1, and that cognito-local's
data file now holds a code of six digits for `fe-forgot@example.com`. The block keeps it as
`code`.

## Test 3: a wrong code

The test sets a new password with a code that is not the one kept (`000000`, or `111111` should
the code be `000000`). The test checks that:

- the result is a failure with the reason `code_refused`, the reason of test 1: a wrong code for
  an account and any code for no account read the same;
- a sign-in with the first password still succeeds, for that address: nothing changed.

## Test 4: refused before sending

The test puts a spy on `fetch`, then calls `confirmPassword()` with the right code and the new
password `short`. The test checks that:

- the result is `new_password_refused` with the problems `too_short`, `no_uppercase`, `no_digit`
  and `no_symbol`, the names of what the shared rule (`shared/src/password.ts`) finds missing;
- `fetch` was never called: the refusal is the service's, so the code is not spent on it.

## Test 5: the right code

The test calls `confirmPassword()` with the code, a space before and after it, and the new
password `Fe-Forgot-New-2?`. The service sends the code trimmed. The test checks that:

- the result is exactly `{ status: 'success' }`: a success carries nothing, and no session;
- a sign-in with the new password succeeds, for `fe-forgot@example.com`;
- a sign-in with the first password fails with `invalid_credentials`.

## Test 6: the code is spent

The test calls `confirmPassword()` once more with the same code, asking for the first password
back. cognito-local forgot the code when it was used. The test checks that the result is a
failure with the reason `code_refused`, and that a sign-in with the new password still succeeds.

## What the block leaves

The block's `afterAll` removes `fe-forgot` with `removePerson()` and clears every store its
sign-ins opened. The helper signs in as each seeded calendar's Administrator and calls
`DELETE /calendars/{calendarId}/users/{userId}`; `fe-forgot` has no link, so the route answers
`404 user_not_found` and changes nothing
([removing a User, and leaving](../concepts.md#removing-a-user-and-leaving)). The helper then
deletes the account at cognito-local (`AdminDeleteUser`). Nothing of the block stays in Cognito,
and the block writes nothing in the `calendar` table. No seeded account asked for a code or
changed its password.

## If the block fails halfway

A failed test does not stop the block, and the later tests depend on the earlier ones:

- tests 3 to 6 need the code of test 2. Without it `code` is empty: test 3 still passes, test 4
  too, and test 5 fails, since an empty code is refused;
- test 6 needs the change of test 5.

A failure anywhere may leave `fe-forgot` at either password. The `afterAll` removes the account
all the same, and should the run be killed first, the next run's `beforeAll` removes it before
making it anew: `removePerson()` finds the account by its address and needs no password of it.

## Where in the code

| What | Where |
|---|---|
| The code asked for | `ForgotPasswordService.requestCode(email)` (`frontend/src/services/forgot-password.service.ts`) on `requestCodeResult$` → Cognito's `ForgotPassword` |
| The new password | `ForgotPasswordService.confirmPassword(email, code, newPassword)` on `confirmPasswordResult$` → Cognito's `ConfirmForgotPassword`; no route of the API |
| The rule | `passwordProblems()` in `shared/src/password.ts`; the address through `EmailAddress` of `shared/` |
| The code, read locally | `confirmationCodeOf()` of `frontend/tests/walk/support/stack.ts`, which the walk of the sign-in screen uses too: it reads cognito-local's data file |
| Signing in | `signIn()` of `frontend/tests/integration/local.ts` → `LoginService.login(email, password)` on `loginResult$` |
| The account | `createPerson()` and `removePerson()` of `frontend/tests/integration/local.ts` → Cognito's `AdminCreateUser` and `AdminDeleteUser` at cognito-local; `DELETE /calendars/{calendarId}/users/{userId}` (`backend/src/handlers/removeUser.ts`) |
| Helpers and constants | in the file: `request()`, `confirm()`, `signInAs()`; in `frontend/tests/integration/local.ts`: `outcome()`, `cognito()`, `addressOf()`; in the file: `NAME` (`fe-forgot`), `THROWAWAY` (its address), `NOBODY`, `NEW_PASSWORD` |
