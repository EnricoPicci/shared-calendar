# Operator runbook

What to do, in order, to work on the two deployed stacks, the API's and the page's: the daily
start, updating the API's stack, releasing the page, deploying from scratch, the assistant's
key and alarm, the one-time
setup done during plan step 11 that is easy to forget, what to tell a person about their
password (section 6), and the day-to-day of several calendars: a super-user made and removed, a
deletion that is stuck, an account left over, a daily mail that did not start, the daily deletion of old appointments, an Administrator who asks for a key of their own or for the platform's (section 7). What to do when personal data may have been exposed is section 8. The
release of several calendars, `v4.0.0`, is section 2.5, that of the GDPR changes, `v4.2.0`, section 2.6; the record of each release is in section 5, the latest, `v4.3.1`, in section 5.16. The tools a machine needs, with their
versions, are in `README.md`, "Prerequisites". The why behind each rule is in `docs/ARCHITECTURE.md` and `CLAUDE.md`. Which AWS
identity to sign in with (Identity Center user, root, Builder ID) is in `docs/AWS_ACCOUNTS.md`.

| | |
|---|---|
| The API's stack | `shared-calendar-api` |
| The page's stack | `shared-calendar-web`, same region and profile: the hosting of the browser page (`docs/FRONTEND_ARCHITECTURE.md` section 13), first deployed on 2026-11-21 (section 5.5) and released with section 2, step 6. The page's address is its output `PageUrl` (`README.md`, "The deployed stacks", has it) |
| Region | `eu-north-1` (the only region the AWS organization allows for regional services) |
| CLI profile | `shared-calendar-admin` (IAM Identity Center, role `AdministratorAccess`) |
| Alerts to | the `AlertEmail` stack parameter |
| Old stack | `hello-world-api` (profile `hello-admin`): replaced by `shared-calendar-api` in `docs/IMPLEMENTATION_PLAN.md` step 57 (2026-11-16); **deleted on 2026-11-21** (step 58, section 5.4), with its tables, its user pool and its budget. There is no way back to it (`docs/RENAME_PLAN.md` section 4.3). Both `deploy.sh` still refuse its name |

---

## 1. Every working session

1. **Codespace only, after every Codespace start** (lost on restart): let containers on the
   Docker network `shared-calendar-local` talk to each other. Without it the authorizer times out reaching
   cognito-local and the integration tests get 502s.

   ```bash
   sudo iptables-legacy -I FORWARD -i br-+ -o br-+ -j ACCEPT
   ```

2. `nvm use` (Node 22 from `.nvmrc`). Commands below run from the repository root; the back
   end's scripts run in its workspace (`-w backend`, or `cd backend` and drop the flag), the front
   end's in its own (`-w frontend`). After a fresh clone or a dependency change: `npm ci` at the
   root. On a machine that has never run the project, first the tools of `README.md`,
   "Prerequisites": Node 22, Docker, the SAM CLI, the AWS CLI, git and curl.
3. In every terminal that talks to AWS (the profile is set up once per machine: section 4; the
   person needs an Identity Center user with access to the account: `docs/AWS_ACCOUNTS.md`):

   ```bash
   export AWS_PROFILE=shared-calendar-admin
   aws sts get-caller-identity          # fails when the login expired, then:
   aws sso login --profile shared-calendar-admin --use-device-code
   ```

   The device code is needed in the Codespace: the normal login waits for a browser callback
   on `localhost`, which is the laptop, not the Codespace. Do not set `AWS_REGION`: the scripts
   and SAM take the region from `backend/samconfig.toml` and, for the page, `frontend/samconfig.toml`.

---

## 2. Updating the deployed stacks (a change to the code or to a template)

What changed decides the steps:

| What changed | Steps |
|---|---|
| Since the latest tag `vX.Y.0`, only documents, tests and the screens' files: the fast lane (`docs/ARCHITECTURE.md` section 8.1; `npm run deploy -w frontend` prints the lane it takes) | 1, 2, 3F, then 6 |
| `backend/` only | 1 to 5 |
| `frontend/` only, outside the fast lane (the page, or its hosting in `frontend/template.yaml`) | 1 to 3, then 6 |
| `shared/`, or both | 1 to 6: `shared/` is built into the API's functions and into the page |

**The API first, always**: the page is built with values read from the API's stack, and its
command stops when that stack is missing. One `verify` (step 3) serves both deployments when
both fit into its 30 minutes; otherwise run it again before the second.

1. Make the change, commit it. The deploy refuses uncommitted changes.
2. Start the local stack (`local:api` and `local:lambda` each in a terminal of its own, left
   running):

   ```bash
   DYNAMODB_PORT=8002 npm run local:up -w backend
   npm run local:api -w backend         # wait for "Running on http://127.0.0.1:3000"
   npm run local:lambda -w backend      # after local:api's build; the mailer and the eraser run here
   ```

   They need Docker running. `DYNAMODB_PORT=8002` is for a machine where another project holds
   port 8000; drop it when the port is free, and use the same value in step 3.

3. **Before a release, the release's walk first**, on the same stack, with the page running
   too (`npm run dev -w frontend`): `DYNAMODB_PORT=8002 npm run walk -w frontend -- release`
   walks `docs/FRONTEND_WALK.md` whole, in every language and at both widths, and must end
   with `Green`, check 230 and 230a alone not recorded (they are the deployed page's). It
   needs no fresh stack and restarts `local:api` itself, twice, for the walk's section 6.6:
   the `local:api` of step 2 is ended by it and the one it leaves runs in the background
   (`docs/COMMANDS.md` section 5). Then section 7 of the walk, by a person. A change that is
   not a release walks what its files ask for (`-- --changed`), before its commit.

   The release's walk, green on a clean, committed tree, writes `frontend/.walk-ok`, which the
   page's deploy asks for.
   Then `DYNAMODB_PORT=8002 npm run verify -w backend` (the front end's integration tests
   included): must end with `verify PASSED … (clean tree)`. From now on there are **30
   minutes** to deploy, and no file may change but documents and tests.

   3F. **The fast lane's walk**, instead of step 3: on the same stack, with the page running,
   `DYNAMODB_PORT=8002 npm run walk -w frontend -- --changed <the latest vX.Y.0>`. It must end
   with `Green` and `Stamp written`; then there are **30 minutes** to deploy. No `verify`, no
   release's walk.
4. `npm run deploy -w backend` (no `--guided`, no `AlertEmail`: the other answers are in
   `backend/samconfig.toml`,
   and SAM reuses the alert address the stack already has; plan step 55 confirmed it). Run it in
   a terminal set up as in section 1, item 3: without `AWS_PROFILE` the build succeeds and
   `sam deploy` then stops with `Unable to locate credentials`, before anything reaches AWS.
   Read the change set before answering `y`. **Remove** or **Replace** on `PeoplePool` (the
   pool of people, every account), `PeoplePoolClient` (everybody signed out, and a page that no
   longer signs in until it is released again), `MessagesTable`, `CalendarTable`,
   `AssistantTable` or `MailTable` means data loss: answer N and investigate. The change set of plan step 55 (the shared calendar's first deploy) is in section
   5.2; the first deploy of several calendars is section 2.5, step R6.
   To keep the output (the Codespace terminal cannot be copied from), record the session with
   `script -q -c "npm run deploy -w backend" /tmp/deploy.txt`: the prompt stays interactive.
   Never `> out.txt` inside the repository: the new file makes the tree dirty and the deploy
   refuses, and the change set and its prompt would go to the file instead of the screen.
5. `npm run smoke -w backend -- shared-calendar-api` (asks for a super-user's e-mail address
   and password; `-w backend` is needed, the root has no `smoke` script): every line must say
   PASS, and the last line `Smoke test PASSED in … s.` What it makes, what it needs and what
   its lines mean: sections 2.1 to 2.4. In short, it needs a super-user made with
   `bootstrap-superuser` (section 7.1), `MailStage` `on`, the assistant's key (section 3.2),
   and, while SES keeps the account in its sandbox, **every super-user's address verified at
   SES**: each run deletes its two throw-away calendars, and each deletion mails every
   super-user. It costs about a US cent at Anthropic. `script -q -c "…" /tmp/smoke.txt` works
   here too (macOS: `script -q /tmp/smoke.txt <command>`); the address typed is echoed, so it
   is in that file: keep the file out of the repository and delete it when read. The password
   prompt does not echo, so the password does not reach the file. Its first run against the
   cloud, at section 2.5, step R9: 86 lines PASS in 130 s (section 5.13).
6. **Releasing the page**, after the back end's deploy and its smoke test, or alone when only
   `frontend/` changed (then steps 1 to 3, and this one): `npm run deploy -w frontend`, from the
   repository root, in a
   terminal set up as in section 1, item 3, inside the same 30 minutes of the same stamp. It
   takes no argument but `--dry-run`, which goes as far as the build and then says what it
   would do, changing nothing; it passes the same gate. In order
   (`docs/FRONTEND_ARCHITECTURE.md` section 13.6):
   - the lane (fast or full, and why) and its gate: in the fast lane the walk's stamp of step
     3F, in the full lane `verify`'s stamp and the release's walk's of step 3; then the
     repository's `npm run lint`, the audit and `npm run verify -w frontend` (about two
     minutes);
   - it reads `ApiUrl` and `UserPoolClientId` from the stack `shared-calendar-api`: the back
     end is deployed first, always;
   - `sam deploy` of `frontend/template.yaml` to the stack `shared-calendar-web`. **The only
     question it asks**, and only when a resource of the hosting changes: `Deploy this
     changeset? [y/N]`. Read the table first. A release of the page alone changes no
     resource: SAM says `No changes to deploy. Stack shared-calendar-web is up to date` and
     asks nothing. **Remove** or **Replace** on `PageBucket` or `Distribution` means a new
     bucket or a new address for the page: answer N and investigate. SAM must name no bucket
     of its own (`Deployment s3 bucket : None`);
   - the build, four uploads (`app.js.map`, `app.js`, `style.css`, `index.html` last), an
     invalidation of `/*` that it waits for (a minute or two);
   - four checks with curl and no credentials, `PASS` or `FAIL` each: `GET /` 200 with the
     Content-Security-Policy; `GET /app.js` 200 as JavaScript; `GET /api/me` 401 and
     `GET /api/no-such-route` 404, both with the API's own JSON (`/me` is a route every
     version of the API of several calendars has, and it names no calendar). Then `The page is released:`
     and the address. One `FAIL` ends the command with an error: the files are uploaded all
     the same, and what the page then serves is not as designed. In the fast lane, once the four
     pass, it tags the commit with the next `vX.Y.Z` and prints `git push origin vX.Y.Z`.
   Record it like the back end's: `script -q -c "npm run deploy -w frontend" /tmp/deploy-web.txt`.
   The checks cannot prove a signed-in call: sign in at the page once after a release, as any
   user (`README.md`, "The deployed stacks": who can sign in, and with which password); the week
   that loads is the proof. The page's address is the command's last line and the stack's output
   `PageUrl`.
   **Which branch:** `main`. The first release was made from the branch `deploy-frontend`
   (section 5.5), merged into `main` since; the release of section 5.6 was made from `main`; the
   release of section 5.12 (`v3.1.0`) was made from the branch `multilanguage`, merged into
   `main` since.

Rules:

- No deploy makes a super-user, and no route does: `bootstrap-superuser` (section 7.1).
- A release through the full lane ends with its tag `vX.Y.0` on the commit of its record, which
  changes only documents after the deployed one: it is the baseline of the fast lane. A deploy
  of the API without a new tag sends every later release of the page through the full lane.
- If a deploy rewrites `backend/samconfig.toml`, commit it before the next deploy (and verify again).
  Never commit an e-mail address into it: the repository is public.
- To change the alert address: `npm run deploy -w backend -- --parameter-overrides AlertEmail=<new>`,
  confirm the new subscription e-mail the same day, and change the budget's recipient in the
  console (Billing → Budgets; `npm run budget -w backend` does not touch an existing budget).
- Never change `CalendarTimeZone` once a calendar holds data (default `Europe/Rome`; one zone
  for every calendar of the stack): the stored
  dates and instants were computed in that zone and would no longer agree with the new one. An
  invalid value makes every calendar request answer 500 (and fires the 5xx alarm).
- `FunctionArchitecture` stays `arm64` in the cloud; the `x86_64` value is only for the local
  stack on x86 machines (`local-api.sh` sets it).
- The assistant's model and its daily limit of messages per person are changed in
  `backend/samconfig.toml` (`AssistantModel`, `AssistantDailyMessageLimit`), committed, then
  deployed; a new model only after the evaluation with the real model (section 3.2).

### 2.1 The smoke test: what it makes, what it needs, the calendars' lines

`npm run smoke -w backend -- <stack|local>` (`backend/scripts/smoke.sh`; its header and
`docs/COMMANDS.md` section 6 say the same at more length). It plays the API of several
calendars on things of its own making and removes them all again. It never touches a real
calendar, a real person's account, the settings of anything it did not make, or the
super-user's account, which it only reads. It never prints an answer's body (a status and an
error code only), an address, a token or a password; a person is named by what they are ("A's
Administrator") and by the account's identifier.

**Run in the cloud** at section 2.5, step R9: every line PASS, 86 of them and no `SKIP`, in
130 s; both calendars and the six accounts gone 8 s after their deletion, the closing mails in
the super-user's mailbox (section 5.13). What this section and the next three say about a run
against a stack held.

**What it makes, in order:**

1. It signs in as a super-user who exists already and reads `GET /me`, `POST /hello` and
   `GET /calendars`.
2. **Two throw-away calendars**, `smoke-<epoch>-a` and `smoke-<epoch>-b` ("A" and "B"), through
   `POST /calendars`, each with its own Administrator.
3. **Six throw-away people**: the two Administrators, a User of both calendars, a User of A
   alone, a User of B alone, and a third User of A for the capacity. Each is invited through
   the API, so Cognito makes the account and mails its invitation; the script cannot read that
   mail, so it sets each account a permanent password of its own making and signs in without
   the "choose your password" step; then, as the page does, it stores made-up details with
   `PUT /me` and accepts the invitation.
4. The checks of sections 2.1 to 2.4, on those two calendars.
5. **The deletion through the eraser**: `DELETE /calendars/{calendarId}` with the name, for
   both; each sends its closing mail and is then erased, with every throw-away account. The
   script waits up to three minutes for both to be gone from `GET /calendars`.

**What it needs:**

| | Locally (`local`) | Against a stack |
|---|---|---|
| The stack | `local:up`, `local:api` and `local:lambda` running (the last for the mail on demand and for the deletion: the closing mail, then the eraser), and the same `DYNAMODB_PORT` as `local:up` | your AWS login (section 1, item 3) |
| The super-user | the seeded `superuser@example.com`: it asks for the password alone (`docs/COMMANDS.md` section 3) | one made with `bootstrap-superuser` (section 7.1): it asks for the address, then the password |
| The stage of e-mail | `on`, which `local:up` sets | **`MailStage` `on`**. At `off` or `domain` no calendar can be created or deleted, both being a mail: the script checks the sign-in, Hello World, `GET /calendars` and that `POST /calendars` answers `503 mail_unavailable` and makes nothing, says `the checks of the calendars were NOT run`, and ends `Smoke test PASSED as far as the stage allows.` |
| The throw-away people's addresses | `smoke-<epoch>-<person>@example.com`; cognito-local sends nothing | `success+smoke-<epoch>-<person>@simulator.amazonses.com`, SES's mailbox simulator with a label: SES takes the mail, in the sandbox too, and delivers it to nobody. No address is typed for them and none of their mails reaches a person |
| The closing mails | in the fake mail (http://localhost:8025) | **two real mails to every super-user of the stack, each run**, one per deleted calendar, each with an Excel file. While SES keeps the account in its sandbox, **every super-user's address must be verified at SES** (section 3.3): a mail to an address that is not verified fails, the closing run fails with it, and the calendar stays `deleting` (section 7.2) |
| The assistant | the fake Claude | the key in Parameter Store (section 3.2). Without it the message answers `503 assistant_unavailable`: one FAIL, and the other checks run. With it, one exchange with the real model, **about a US cent at Anthropic** |
| The time | about half a minute | a few minutes, most of them the wait for the two deletions |

It spends invitations of its own two calendars alone (four of A's twenty of the day, three of
B's), and one of the day's five mails on demand of a throw-away Administrator, never a real
person's.

**The last line.** `Smoke test PASSED in … s.` against a stack; locally `… (2 check(s)
skipped on the local stack)`, the two of the global sign-out (section 2.2). `Smoke test FAILED:
<n> check(s)` otherwise, and the command ends with an error. `docs/COMMANDS.md` section 6 counts
87 lines at `on` for the local run; the count against a stack is not known yet, and one local
line (the fake Claude's read, section 2.4) has no place there.

**The lines up to the appointments**, each starting with the word before the colon:

| Line | Checks |
|---|---|
| `sign-in as the super-user`, `GET /me as the super-user -> 200, superuser, linked to no calendar` | the super-user's account, its group in the token, and that it holds no link |
| `hello: POST /hello as the super-user -> 201, …`, `hello: row … in <table> (superuser, …)` | the chain API, authorizer, Lambda, DynamoDB; the row is read in the table |
| `calendars: GET /calendars as the super-user -> 200, <n> calendar(s)` | the super-user's list; `<n>` counts the real calendars |
| `calendars: POST /calendars smoke-<epoch>-a -> 201, active, its Administrator pending (calendar A: <id>)`, the same for B | a calendar is created with its Administrator invited; the identifier printed is the one to look for if something is left behind |
| `people: <who> signs in with a password set through scripts/cognito.mjs, no challenge (account <id>): no detail, the invitation waiting` | an invited person's account, as `GET /me` shows it before anything is typed |
| `people: <who> accepting without the three details -> 409 details_required` | no invitation is accepted by a person without a name |
| `people: <who> stores the details and accepts calendar <id> -> 200, the calendar among theirs` | `PUT /me`, then the acceptance |
| `calendars: GET /calendars as A's Administrator -> 403 forbidden` | the list of every calendar is a super-user's alone |
| `invitations: B's Administrator invites two addresses -> 202 both` | Users invited |
| `check 2: in calendar A the invitation of an address with no account and of one with an account answer the same: 202, userId, email, pending` | an Administrator cannot learn from an invitation whether an address has an account (check 2 of `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12.3) |
| `invitations: the same address again -> 409 already_invited` | |
| `invitations: GET /users of calendar A -> its 3 Users, accepted, with their details` | the Users' list |
| `hello: POST /hello as A's User -> 201, 'Hello World, I am Smoke'`, and its row | Hello World for a person who is no super-user |
| `check 1: <who> on calendar <A or B>: 9 routes -> 404 calendar_not_found, the body of a calendar that does not exist` | **the privacy gate** (check 1 of the same section): a calendar that is not the caller's answers exactly as one that does not exist. Four callers: A's Administrator and A's User on B, B's Administrator and B's User on A |
| `calendar A: GET /settings -> 200 (zone …); the run's date is <date>, 03:00 to 05:00` | the settings and the zone; the date is the first regular one from 50 days ahead (a date on which a clock change falls is passed over) |
| `calendar A: POST /types smoke, capacity 2 -> 201` | a type of its own, which holds two people |
| `calendar A: POST /windows <date> 03:05-03:50 -> 400 invalid_request (not whole hours)` | a window that is not a whole number of hours is refused (`docs/SHARED_CALENDAR_SPEC.md` decision D33) |
| `calendar A: POST /windows <date> 03:00-05:00 -> 201` | a one-off window of two hours |
| `calendar A: A's User books their own slot <date> 03:00 with a note -> 201, booked, 60 min, type smoke` | a User's own booking |
| `calendar A: upcoming as A's User -> the appointment, with its note` | the User's list |
| `calendar A: A's User moves it to 04:00 -> 201, the old one cancelled (changed), the new one booked with the note` | the change of an appointment |
| `calendar A: A's User cancels it -> 200, cancelled (cancelReason cancelled)` | |
| `calendar A: the Administrator books <date> 03:10-03:35 for A's User -> 201, the times on the 5-minute step read back, the User named` | custom times on the 5-minute step (`docs/SHARED_CALENDAR_SPEC.md` decision D32), and the User's name in the Administrator's answer |
| `calendar A: the Administrator cancels 03:10-03:35 -> 200, cancelled`, `… booking <date> 03:07-03:35 -> 400 invalid_request (off the 5-minute step)` | |

Calendar B gets the same type and window (`calendar B: …`), for section 2.3's busy elsewhere.

**When one of these fails:**

- `… (nothing else can run)`: a check without which the rest cannot be played (the sign-in, a
  calendar's creation, the settings). The run stops there and removes what it made.
- `sign-in as the super-user` fails: a wrong address or password, or an account that is not in
  the group `superuser` (then `GET /me` says so). Nothing was made.
- `calendars: POST /calendars … -> 503 mail_unavailable`: the stack is not at `MailStage`
  `on`. `-> 500`: Cognito could not make the Administrator's account or send its invitation;
  the function's log line (`/aws/lambda/<stack>-accounts`, `route` `POST /calendars`) has the
  reason.
- `check 1` or `check 2` fails: **stop, and release nothing.** A route answers something of a
  calendar to a person who is not in it, or tells an address with an account from one
  without. It is never worked around; the line names the route and the caller.
- A `400` where a `201` is expected on the window or on the custom times, or the reverse: the
  API deployed does not hold the rules of decisions D32 and D33 of
  `docs/SHARED_CALENDAR_SPEC.md`. Stop before releasing the page.
- Any other failure: the lines starting `cleanup:` say what was removed; section 2.4 says what a
  `CLEANUP FAILED:` line asks of you.

**What stays, by design.** Nothing in the pool of people, and no item of the two calendars in
the table `calendar` or `mail`: the eraser deletes what they held, appointments and their
history included, and ends the six accounts; the script deletes its own two Hello World rows.
What stays expires by itself (the items of the ended conversation in the table `assistant`, one
throw-away person's count of the day's mails in the table `mail`), but for one small item per
throw-away person in the table `calendar`, the person's lock (`PERSON#<id>#LOCK`), which nothing
deletes and which holds an identifier of an account that no longer exists. The script can be
run twice in a row.

**The note that must never reach a log** (`docs/SHARED_CALENDAR_SPEC.md` AC-36, by hand, in
the cloud). The User's booking carries the note `smoke-test note <epoch>, must never reach a
log`. After the smoke test, CloudWatch → Logs Insights over the log groups
`/aws/lambda/shared-calendar-api-calendarWrite` (the booking, the change, the cancellation) and
`…-read` (the list), the last hour:

```
fields @timestamp, @message | filter @message like /must never reach a log/
```

must return no rows. The same query with `/eyJ/` (a token) must return none too. Read the
"records scanned" figure as well: in the first minutes after the smoke test Logs Insights may not
have indexed the new events yet and scans 0 records, so 0 rows proves nothing. Wait a few minutes
and rerun until it scans the run's events: 4 or 5 per function call (START, the one log line, END,
REPORT, and INIT_START on a cold start).

### 2.2 The smoke test's change of password

After the assistant's exchange, A's User changes their own password straight at Cognito, as the
page's screen "Password" does (`docs/ARCHITECTURE.md` section 6.9). No Lambda runs and nothing
reaches a log of the stack. Both passwords, the access token and the refresh token stay in the
script's variables and pipes; the new passwords come from the script's own generator, checked
against the pool's rule. Its lines, all starting with `password:`:

| Line | Checks |
|---|---|
| `ChangePassword with a wrong current password is refused (<error>)` | a wrong current password changes nothing; the line names Cognito's error: `NotAuthorizedException` is expected of the real Cognito, `InvalidPasswordException` is cognito-local's. The page reads both as "the current password is not correct" |
| `ChangePassword as A's User succeeds` | the change with the right current password |
| `the refresh token from before the change still works after ChangePassword alone` | `ChangePassword` revokes nothing: why the page signs out everywhere after it |
| `GlobalSignOut with the access token from before the change succeeds` | the sign-out everywhere the page sends after a change, with the same token |
| `the refresh token from before the change is refused after GlobalSignOut (NotAuthorizedException)` | every other device is signed out at its next refresh |
| `the old password is refused at the sign-in (<error>)` | |
| `the new password signs in` | |

Against the local stack the two lines of `GlobalSignOut` print `SKIP`: cognito-local has none
(`docs/ARCHITECTURE.md` section 8). The local run ends `PASSED … (2 check(s) skipped on the
local stack)`; a run against a stack never skips them, and they passed on the pool of people
at section 2.5, step R9. Two wrong passwords in a run (the wrong
current one, the old one at the sign-in) stay far below Cognito's lockout.

### 2.3 The smoke test's capacity, and busy in another calendar

**The capacity** (`docs/SHARED_CALENDAR_SPEC.md` decisions D24 to D31), in calendar A, in the
slot 04:00 of the run's date, with the type of capacity 2 of section 2.1. The Administrator
books, so the settings' notice, horizon and limit do not bear on the date. Its lines, all
starting with `capacity:`:

| Line | Checks |
|---|---|
| `overbook: true as A's User -> 403 forbidden` | a User's own booking with `overbook` is refused (`docs/SHARED_CALENDAR_SPEC.md` AC-41) |
| `the Administrator books <date> 04:00 for A's User and for A's third User -> 201 both (2 of 2)` | two people in one slot |
| `the Administrator's view: the slot 04:00 with capacity 2, placesLeft 0, 2 appointments` | the full slot is still offered to the Administrator (R-SLOT-04) |
| `the view of the User of both: the slot 04:00 not offered, 04:00-05:00 busy, nobody's appointment` | a User does not get a full slot and sees its hour busy, without names (R-SLOT-03, R-SLOT-06) |
| `the Administrator booking <date> 04:00 for the User of both -> 409 slot_taken` | no place left (R-BOOK-07) |
| `the same with overbook: true -> 201 (3 of 2)` | the Administrator goes over the capacity, saying so (R-BOOK-13) |
| `the Administrator booking A's User again at 04:00 with overbook: true -> 409 user_busy` | one place per person, which `overbook` does not lift (R-BOOK-12) |

The R-… rules are those of `docs/SHARED_CALENDAR_SPEC.md`.

**Busy in another calendar** (check 5 of `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12.3):
the person of both calendars books 03:00 in B, and calendar A must show that hour taken to
that person and to nobody else. Its lines, all starting with `check 5:`:

| Line | Checks |
|---|---|
| `the User of both books their own slot <date> 03:00 in calendar B -> 201` | |
| `in calendar A their view holds 03:00-04:00 in busyElsewhere, a start and an end alone, and offers no slot at 03:00` | the person sees their own time taken, with no word of where |
| `the view of A's Administrator holds nothing of it: busyElsewhere empty, the slot 03:00 with both its places` | **A's Administrator learns nothing of calendar B** |
| `A's Administrator booking that person at 03:00 -> 409 user_busy, the very body of a User busy in calendar A, no place named` | the refusal is the same wherever the appointment in the way is |

Then `removal: DELETE /users/{userId} of A's third User -> 204, the account gone with its last
link`: an Administrator removes a User, and the account, left with no calendar, is ended.

**When one of these fails:**

- A line of `check 5` fails: **stop, and release nothing**, as for checks 1 and 2 (section
  2.1): one calendar's Administrator would learn of another calendar.
- `overbook: true as … -> 201`, `-> 409 slot_taken` expected but `201`, or the views not as
  said: the capacity is not deployed as built. Stop and investigate before releasing the page.
- `removal: … -> 204` but the account still there: the function's log
  (`/aws/lambda/<stack>-accounts`) has the warning `account_not_ended` (section 7.3). The
  clean-up deletes the account straight in Cognito.
- Nothing is cancelled or deleted one by one at the end: the deletion of the two calendars
  takes the appointments, the windows and the types with it.

### 2.4 The smoke test's assistant, mail, deletion and clean-up

**Calendar A's keys**, before and after the exchange (`docs/CALENDAR_KEYS_ARCHITECTURE.md`
section 13). A calendar is created without the platform's key, so A has no assistant at first.
Its lines start with `keys:`. A's Administrator saves a made-up key, which Anthropic refuses:
`-> 400 assistant_key_refused, A with no key and no assistant`. Against a stack the real
Anthropic answers, which proves that the function of the keys reaches it; the check costs
nothing. Then the super-user turns the platform's key on for A (`-> 200, A has the
assistant`); after the exchange, off again (`-> 200, A has no assistant`), and A's
Administrator's message is refused with `403 assistant_off`. No key of a calendar's own is
ever stored by the smoke test: that a real key is kept and used is the release's look by hand.

**The assistant**, one exchange as A's Administrator, with A as the calendar on the screen. Its
lines start with `assistant:`: the conversation ended and read (`-> 204`, `-> 200 (<n> messages
left today)`), the message "What are the calendar's settings right now?" sent (`-> 200, status
…`), continued while the status is `working`, eight steps at most (`the exchange ended idle
after <n> steps`, `a tool was asked for`, `the answer holds <n> message(s) of the assistant`),
`<n> messages left today, one less`, and the conversation ended again. Only statuses and counts
are printed, never a text. Against a stack the real model answers, which proves the key, the
permissions and the route. Locally the fake Claude's scripted request reads a seeded calendar,
which is not this person's, so one more line says that the read `was answered
calendar_not_found`. `POST /assistant/messages -> 503 assistant_unavailable`: no key yet, or
Anthropic unavailable (section 3.2).

**The mail on demand**, as A's Administrator, whose address is the simulator's:

| Line | Checks |
|---|---|
| `mail: POST /calendars/{calendarId}/mail <today> to <today> as A's Administrator -> 202, queued` | the route starts the mailer |
| `mail: the mailer's log line says sent, after <n> s` | against a stack: the mailer handed the mail to SES, read in the log group `/aws/lambda/<stack>-mailer` within a minute |
| `mail: the mail reached the fake mail after <n> s …` | locally, in its place: the mailer's own line is in `local:lambda`'s terminal, which the script cannot read |

`no log line of the mailer saying sent after a minute`: read the mailer's log line of that
minute, its fields `outcome` and `reason` (never the whole message). `AccessDeniedException`
in the sandbox is section 3.3, "The mailer's role in the sandbox".

**The deletion**, all lines starting with `deletion:`:

| Line | Checks |
|---|---|
| `DELETE /calendars/{calendarId} of A with another name -> 409 name_mismatch` | the name typed is the confirmation |
| `DELETE /calendars/{calendarId} of A as its Administrator -> 403 forbidden` | a super-user alone deletes a calendar |
| `DELETE /calendars/<id> with its name, as the super-user -> 202, deleting`, for A and for B | the calendar is marked and the closing mail started |
| `calendar A answers its Administrator 404 calendar_not_found at once` | a calendar being deleted is closed to everybody from that moment |
| `both calendars are gone from GET /calendars after <n> s (the closing mail, then the eraser)` | the mailer sent each closing mail, to the calendar's Administrator and to every super-user, and the eraser deleted everything. Locally about 2 s; in the cloud not measured |
| `the six throw-away accounts are gone from the pool, each with its last link` | the eraser ended each account that was left with no calendar |
| `sign-in as the deleted A's User fails (<error>)` | |

After a run against a stack, **look in each super-user's mailbox for the two closing mails**
(the subject names the calendar, `smoke-<epoch>-a` or `-b`, and says "deleted, last backup",
or in Italian "eliminato, ultima copia di sicurezza"), each with its Excel file that opens. They are the only mails of a run that reach a
person.

`both calendars are gone …` fails after three minutes: a deletion is stuck, section 7.2. The
most likely cause in the sandbox is a super-user whose address is not verified at SES.

**The clean-up, and what `CLEANUP FAILED` asks of you.** On every exit, also after a failed
check or Ctrl-C, the script removes whatever it made and has not removed, and says each thing
on a line starting `cleanup:`. A line starting `CLEANUP FAILED:` names what it could not
remove; the command then ends with an error even when every check passed. Nothing of it
touches a real calendar, but do not leave it:

| Line | What to do |
|---|---|
| `DELETE /calendars/<id> (smoke-…) -> <status> <code>; delete it as a super-user.` | In the page, as a super-user: "All calendars", the calendar named `smoke-<epoch>-a` or `-b`, "Delete", its name typed. `503 mail_unavailable`: the stage is not `on`, and no calendar can be deleted until it is |
| `a calendar of smoke-<epoch> is still listed after <n> s; …` | A deletion that is stuck: section 7.2 |
| `GET /calendars -> <status>; look for the calendars smoke-<epoch>-a and smoke-<epoch>-b as a super-user.` | The list could not be read, so nothing was deleted: sign in at the page as a super-user and delete the two calendars as above, if they are there |
| `the account of <who> of smoke-<epoch> is still in pool <pool id>; delete it in the Cognito console.` | Cognito console, region Europe (Stockholm), the pool of that id, Users, search `smoke-<epoch>` in the e-mail address, open the account, "Delete user" (disable it first when the console asks). Only an account whose address starts `success+smoke-` is the script's |
| `pool <pool id> could not be read for the account of <who> …` | Your AWS login expired during the run, most likely: sign in again (section 1, item 3) and look for the accounts as in the row above |
| `the Hello World row <id> is still in <table>.` | Harmless: a row of the table `hello-messages` with the text of a Hello World. Delete it in the DynamoDB console (Explore items, the row of that `messageId`), or leave it |

When a run was killed so hard that the clean-up did not run (`kill -9`, a closed terminal),
look for all of the above by hand: the calendars named `smoke-…` in "All calendars", then the
accounts whose address starts `success+smoke-` in the pool.

### 2.5 The release of several calendars, `v4.0.0` (run on 2026-11-30, R12 included)

The first deploy of the system of several calendars, from the branch `multi-calendar`, in the
order of `docs/MULTI_CALENDAR_PLAN.md` section 5, items R1 to R12. **Each step is taken on the
Product Owner's word, one at a time.** Run on 2026-11-30, items R1 to R12, and corrected here
by what the run showed; its record is section 5.13. Steps R6 and R8 describe a stack that
still had the old pool: since step R12 the template has the pool of people alone.

**What the release is, in plain words.** Until now the stack had one calendar and one user
pool, where a person signed in with a username the Administrator chose. The new code has
several calendars and a second user pool, the pool of people, where a person signs in with
their e-mail address. The deploy adds the new pool beside the old one and turns every function
to it. **Nothing is migrated** (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 10.7): no
account, no appointment and no setting is carried over. The release starts clean: a super-user
is made, the super-user creates the first calendar, its Administrator sets it up again by hand
and invites the people again. The old items of the table `calendar` stay where they are,
unread, until step R10a deletes them; the old pool and its accounts stay until step R12.

**There is no way back to `v3.1.0`** (the Product Owner's decision,
`docs/MULTI_CALENDAR_PLAN.md` section 5): what goes wrong after step R6 is fixed in this code
and deployed again. The paragraph "No way back", after step R12, says why.

**Before the first step, keep in mind** the day's limits: 20 invitations a calendar, and
SES's sandbox allows 200 mails a day for the whole account. A release day with several smoke
tests and looks stays inside both, but count them (the release of `v4.0.0` stayed under 20 mails of SES's count).

**R1. `main` merged into the branch once more, if it moved.** `git fetch`, then on the branch
`git merge origin/main`. When it brings something (part B of step m10 of
`docs/EMAIL_PLAN.md`, a fix of a release), the short check is run again before anything else.

**R2. The full regression**, on the commit to be deployed, clean tree:

- the root `DYNAMODB_PORT=8002 npm run verify` (section 2, steps 2 and 3, with `local:lambda`
  running too);
- every journey of both packages, **one package at a time, never together**:
  `DYNAMODB_PORT=8002 RUN_INTEGRATION=1 npm run test:integration -w backend`, then the same
  with `-w frontend`. A full run of the page's journeys spends 5 of the first local
  calendar's 20 invitations of the day and 2 of the second's: after three or four runs in a
  day, restart the local stack, which clears the count;
- `docs/FRONTEND_WALK.md` whole, in English and in Italian, at 1280 × 800 and at a real
  phone's width, 390 × 844 (the phone's width was looked at for real only for the header so
  far). Before the walk: `local:down`, `local:up`, `local:api`, `local:lambda`, then
  `npm run seed:local -w frontend`, since the journeys empty the calendar table (so it was at
  this release; since then `npm run walk -w frontend -- release` walks it with no fresh stack,
  section 2, step 3);
- the smoke test locally: `DYNAMODB_PORT=8002 npm run smoke -w backend -- local` (section
  2.1), every line PASS, 2 SKIP.

**R3. The Italian read by the Product Owner**: `docs/MULTI_CALENDAR_ITALIAN.md`, every new
text beside its English, with the doubts of `docs/MULTI_CALENDAR_PLAN.md` section 7. A wording
changed is a change of code: step R2's short check again (`typecheck`, `lint`, `test:unit`).

**R4. The paid evaluation of the assistant, once, before the API is deployed.** It costs
money at Anthropic. The list holds **90 requests**; the last run, of 69 requests, cost 52.96
US cents, so expect about 70 US cents. The Product Owner agreed to this one run
(`docs/MULTI_CALENDAR_PLAN.md` section 5, item R4): what fails is fixed, and a second run is
asked for before it is played. Step R6 does not start until this run is read. **The 21
new requests, and the seeding of three calendars they need, have never been played**: the
command refuses to start without the real Claude, so nothing could try them for free. Expect
the first run to show faults of the requests themselves, not only of the assistant. How to run
it: `docs/COMMANDS.md` section 3.4 (the real Claude wired, a stack started afresh, `local:api`
through `tee`, `local:lambda` running), with a ceiling:
`DYNAMODB_PORT=8002 npm run assistant:eval -w backend -- --ceiling 2 --out run.json --hand answers.txt`,
the two files written outside the repository. Read by hand the requests marked "the wrong
calendar chosen" and the answers of the `--hand` file. A request that fails is played again
alone (`--only <id>`) before it is believed. Afterwards go back to the fake Claude (a
`local:up` without the key, `local:api` restarted) and run `verify` again: the stamp of step
R2 is older than 30 minutes by now in any case.

**R5. The people told, the last backup in hand** (the operator, outside the system). Before
the deploy, while the old page still works:

- as the Administrator, "E-mail…" over a range that holds every appointment still to come, or
  the day's daily mail with its backup file: **keep that Excel file**, it is the only copy of
  the appointments the new calendar will see, and from it they are booked again by hand;
- note the appointments still to come (at the plan's first stop the cloud's calendar held 2),
  the appointment types, the weekly patterns, the settings and the daily mail's hour: a
  screenshot of each screen is enough;
- note each person's e-mail address, from "Users";
- tell the people: from the release on they sign in with their e-mail address, they will
  receive a new invitation, and their old username and password stop working.

**R6. The API deployed from the branch.** Section 2, steps 1 to 4, on the branch
`multi-calendar` (the deploy does not ask which branch). `backend/samconfig.toml` is not
changed: `MailStage` stays `on`, `AdminUsername` stays in the line. **Read the change set
before the `y`, with `aws cloudformation describe-change-set`** and not only on the terminal
(section 3.4 says why). From `backend/template.yaml` against the template of `v3.1.0`, it must
show:

| | What |
|---|---|
| **Add**, the pool of people | `PeoplePool` (`AWS::Cognito::UserPool`), `PeoplePoolClient`, `SuperuserGroup`: three resources, all new |
| **Add**, 14 functions | `AcceptInvitationFunction`, `DeclineInvitationFunction`, `LeaveCalendarFunction`, `UpdateMeFunction` (the person); `InviteUserFunction`, `ListCalendarUsersFunction`, `RemoveUserFunction` (a calendar's Users); `ListCalendarsFunction`, `CreateCalendarFunction`, `RenameCalendarFunction`, `DeleteCalendarFunction`, `InviteAdministratorFunction` (a calendar's life); `EraserFunction` and `DailyStarterFunction` (no route). Each with its role and its log group, and the twelve with a route with a permission each |
| **Add**, two alarms | `EraserErrorsAlarm`, `DailyStarterErrorsAlarm` |
| **Remove**, 4 functions | `CreateUserFunction`, `DeleteUserFunction`, `ListUsersFunction`, `UpdateUserFunction`, each with its role, log group and permission. **These are the only Removes** |
| **Modify**, never a replacement | `HttpApi` (the routes), the other 35 functions (their code, and the pool they name), their roles where they name the pool, the daily schedule and its role (the timer starts the starter of the daily mail, no longer the mailer) |
| **25 replacements that are expected**, all of them permissions of type `AWS::Lambda::Permission`, which hold no data | `InviteMessagePermission`, the permission that lets Cognito call the invitation function: it names the pool of people where it named the old pool. And the 24 permissions of the routes whose path moves under `/calendars/{calendarId}/…` (`GetCalendarFunctionGetCalendarPermission` and the like): each names its route's path in `SourceArn`, so a moved path is a new permission. CloudFormation can only replace a permission. Any other replacement: N |
| **Not in the list** | `UserPool`, `UserPoolClient`, `AdminGroup`, `UserGroup`, `AdminUser`, `AdminUserToGroup`: the old pool is **not removed and not replaced** (`docs/MULTI_CALENDAR_PLAN.md` decision D6). Its part of the template is the same as at `v3.1.0`, so it should not be listed at all; listed as "Modify" with every detail `RequiresRecreation` `Never` it is harmless; a "Remove" or a "Replace": N |
| **Not in the list** | `CalendarTable`, `MessagesTable`, `AssistantTable`, `MailTable`, the SES identity and its configuration set: the tables are **not replaced** and not touched |

So the stack goes from 39 functions to 49: 4 removed, 14 added. (The plan's item R6 says
"thirteen added": it was written before the starter of the daily mail.) **Answer N** on a
Remove or a Replace of anything else, above all of a table or of either pool. The change set
of the release: **59 Add, 82 Modify (25 of them the replacements above), 16 Remove**; the old
pool listed as Modify on `LambdaConfig`, `RequiresRecreation` `Never`, because it names the
invitation function.

**From the moment the deploy ends, the old page no longer works**: it signs in at the old
pool, whose tokens the new authorizer refuses, and it calls routes that are gone. Go on to R7
at once.

**R7. The page deployed, right after R6**, in a quiet hour: the time between the two is the
release's only gap. Section 2, step 6, inside the same 30 minutes of the same stamp
(otherwise `verify` again, about ten minutes more of gap: start R6 with a fresh stamp). The
command reads the new `UserPoolClientId` from the API's stack by itself. The hosting's
template is the same as at `v3.1.0`, so SAM should say `No changes to deploy`. Its four checks must all say `PASS`. Then, at the page's address, the sign-in screen asks for an e-mail address. At the release the four checks said `FAIL` with the status `000`: `curl` could not reach the address from the operator's terminal for a moment, while the same four asked from another shell passed. A `000` is the machine's network, not the page: ask `curl -sS -o /dev/null -w '%{http_code}\n' <page address>/` again before anything else.

**R8. The super-user, and the first calendar.**

1. `npm run bootstrap-superuser -w backend -- shared-calendar-api` (section 7.1): the
   super-user's address, **verified at SES** while the sandbox lasts, and a password typed
   twice. Sign in at the page with them: "All calendars", empty.
2. **The first calendar, created in the page**: "New calendar", its name, and its
   Administrator's e-mail address, **verified at SES** too. The Administrator receives
   Cognito's invitation, signs in with the temporary password, chooses a password, types
   their details and accepts on "Calendars".
3. **Nothing is migrated: the Administrator makes the set-up again by hand**, from the notes
   of step R5: the appointment types, the weekly patterns, the settings, the daily mail's
   hour (a new calendar has the daily mail on, at 7). Then the people are invited in "Users",
   each at a verified address while the sandbox lasts, and the appointments still to come
   are booked again by hand from the last Excel file.

**What stays in the tables, unread** (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 10.7).
The new code reads only keys that start with a calendar's or a person's identifier, and no key
of before collides with one:

| Table | What stays | What becomes of it |
|---|---|---|
| `calendar` | the old calendar whole: its lock, settings, types, patterns, overrides, windows, appointments, events, pointers, deleted-user markers | **The table has no expiry, and these items hold personal data**, the appointments with their notes and usernames. **The operator deletes them at step R10a**, once steps R9 and R10 are good |
| `mail` | the old settings of the daily mail; the daily marks and the counts | the settings are deleted at step R10a with the calendar's items; the rest expires by itself |
| `assistant` | conversations and daily use by the old pool's identifiers | never read; they expire by themselves within two days |
| the old pool | every old account | untouched; nobody can use one. They go with the pool at step R12 |

**R9. The facts of the new pool checked again, the smoke test, the logs.**

1. **The pool's facts** (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 14.1, tried in a
   trial stack, read once more on the real one), read-only, the pool's id and its client's
   from the stack's outputs `UserPoolId` and `UserPoolClientId`:
   - `aws cognito-idp describe-user-pool --user-pool-id <id> --query 'UserPool.{sign:UsernameAttributes,case:UsernameConfiguration,protection:DeletionProtection,trigger:LambdaConfig.CustomMessage,send:EmailConfiguration.EmailSendingAccount,only:AdminCreateUserConfig.AllowAdminCreateUserOnly}'`:
     the sign-in name `email`, `CaseSensitive` false, the protection `ACTIVE`, the invitation
     function named, sending `DEVELOPER`, self sign-up off;
   - `aws cognito-idp describe-user-pool-client --user-pool-id <id> --client-id <client id> --query 'UserPoolClient.{write:WriteAttributes,flows:ExplicitAuthFlows}'`:
     the write list `locale` alone;
   - with a throw-away person (the test User of step R10 will do): their own token writes
     `locale` and is refused on `email` and on `given_name` (the page's change of language
     works, and CloudTrail's `UpdateUserAttributes` events show the refusals, as in section
     3.4); the sign-in with the address in capitals reaches the same account; the invitation
     arrives in the installation's language, with the address in the place of a username, and
     its resend is a second mail with a new password (the invitation function's log group,
     `/aws/lambda/shared-calendar-api-invite-message`, shows one line each, `worded`).
     At the release the two reads above held, and the invitation, its resend and the page's
     change of language were seen in the operator's look; the refusals of `email` and
     `given_name` and the sign-in in capitals were not asked again with a throw-away token:
     the app client's write list, read above, is what refuses them.
2. **The smoke test**, its first run in the cloud:
   `npm run smoke -w backend -- shared-calendar-api`, the super-user's address and password
   typed. Sections 2.1 to 2.4 say what to expect; **correct them with what the run shows**
   (the number of lines, the seconds the deletions take). Two things only this run proves:
   **the global sign-out**, which the local stack never ran (the local functions skip it,
   `SKIP_GLOBAL_SIGN_OUT`, and cognito-local has none): the two `password:` lines of
   `GlobalSignOut`, and that the removal of a User and the eraser end an account without an
   error; and SES. Then the two closing mails in the super-user's mailbox.
3. **The logs**, from the deploy on: every log group of the stack searched for `level`
   `error` and for `level` `warn`, by field, never the whole message; the access log
   (`/aws/apigateway/shared-calendar-api-access`) for a `status` of 500 or more. **The
   access log writes `status` as text** (`"200"`), so a numeric filter such as
   `{ $.status >= 500 }` matches nothing: read the field and count, for example
   `--query 'events[].message' --output json | jq -r '.[] | fromjson | .status' | sort | uniq -c`.
   In zsh, loop over the log groups with `while read -r g`: an unquoted variable is not split
   into words, so `for g in $groups` asks once, for a name that does not exist. Expected
   warnings: none from the smoke test. The note that must never reach a log: section 2.1.
4. The alarms: all `OK`. `EraserErrorsAlarm` and `DailyStarterErrorsAlarm` are new: look that
   they exist and that the alarm topic's subscription is still confirmed (section 3, step 6).

**R10. The operator's look**, at the page's address, with **two Administrators and one person
linked to both calendars, all at addresses verified at SES**:

- a second calendar created as the super-user; its Administrator's invitation, "Send again"
  while it is pending;
- the invitations: a person with no account (Cognito's mail, the temporary password, "Choose
  your password", "Your details", Accept), and the same person invited to the second
  calendar (the mailer's mail "An invitation is waiting for you", Accept or Decline on
  "Calendars");
- the two calendars as that person: the way from one to the other, the role in each;
- busy elsewhere: a booking in one calendar, and in the other "you have another appointment"
  on that time for the person, nothing for that calendar's Administrator;
- **the deletion of a throw-away calendar from the page**: "Delete", the name typed. This is
  the check that **the page's address in the cloud passes a `DELETE` with a body on to the
  API** (the distribution in front of the page allows `DELETE`, but was never asked to carry
  one with a body; locally there is no distribution). If the page says the deletion failed,
  read the access log for that request's status (a `400` means the body was lost on the
  way), and do not go on. Then "being deleted" in the list, the closing mail in the
  Administrator's and the super-users' mailboxes with its Excel file, and the calendar gone;
- **the daily mail in Italian**, owed since `v3.1.0` (section 5.12): the first calendar's
  daily mail, its hour set to the next whole hour, received by an Administrator whose
  language is Italian, with its two files; then the hour set as wanted;
- one message to the assistant inside a calendar and one on "Calendars", outside any.

**R10a. The items of the old layout deleted from the tables. Once steps R9 and R10 are
good, and not before.** The items the new code never reads (the table of step R8), which
hold personal data. By the operator’s command `old-items` (`docs/COMMANDS.md` section 6), which
names them by their old keys only and touches no key of a calendar or a person. Before it runs,
look once more that the Excel file of step R5 is in hand: after it, the old appointments exist
nowhere else. The deletion changes the cloud: on the Product Owner's word, like every step.

1. The count, which changes nothing: `npm run old-items -w backend -- shared-calendar-api`. One
   line per kind and `total <n>`. Read the counts against those of step R5: the appointments
   of the old calendar, its types and patterns are there; the counts of `EVENT` and `APPT` are
   the old calendar's whole history, not only what was still to come.
2. The deletion: `npm run old-items -w backend -- shared-calendar-api --delete`. It prints the
   count again and asks for the total to be typed; it then deletes, counts once more and must
   end on `total 0`. Anything else is a stop.
3. The count once more (step 1): `total 0`. Then the page and the first calendar looked at:
   its week, its appointments, its Users, as before.

Tried on the local stack: 17 old items written by hand beside the two seeded calendars, a
wrong total typed and refused, the deletion to `total 0`, a second run "Nothing to delete";
the seeded calendars' keys the same before and after, and the journey
`backend/tests/integration/two-administrators.test.ts` green after it. The old mail's daily
mark, written beside them, was left, as it expires by itself. Run in the cloud at the release:
316 items (315 in `calendar`, the daily mail's settings in `mail`), the same kinds and counts
as read before the deploy, deleted to `total 0`; the new calendars' items the same before and
after (section 5.13).

**R11. The record, the tag, the merge.** The record in section 5, a new section 5.13: the
commit, the change set's counts, the smoke test's lines, what the look showed, the cost.
`docs/MULTI_CALENDAR_SEQUENCE.md` closed (its step 4). The tag `v4.0.0` on the record's
commit, `README.md` "Versions"; the branch merged into `main`, both pushed, on the Product
Owner's word.

**R12. The old pool retired, from `main`, in two deploys.** It follows R11 when the operator
chooses: no way back is kept, so nothing waits for it.

What the plan's first step showed in a trial stack: a deploy that removes a pool whose
deletion protection is on deletes what hangs on the pool first (its app client, its groups,
its permissions), then fails at the pool and leaves it, so one deploy would leave the stack
half changed. Hence two:

1. **Deploy 1: the protection off, in the template.** `DeletionProtection: INACTIVE` on
   `UserPool` in `backend/template.yaml`, nothing else. **Never with
   `aws cognito-idp update-user-pool`**, which sets every setting it does not name back to
   its default. The change set must show the old pool **"Modify", not "Replace"**, and
   nothing on `PeoplePool`.
2. **Deploy 2: the old pool's resources and the parameter removed**: `UserPool`,
   `UserPoolClient`, `AdminGroup`, `UserGroup`, `AdminUser`, `AdminUserToGroup` out of the
   template, the parameter `AdminUsername` out of the template and of the line of
   `backend/samconfig.toml`. The change set: those six **Remove**, and nothing else removed.
   The parameter is in the template and in the deploy's line until this deploy only because
   the old pool's first account, `AdminUser`, takes its name from it; no script reads it, so
   the smoke test, `bootstrap-superuser` and `test-user` go on working without it.
3. Then the smoke test once more.

Run on 2026-11-30, from `main`, right after the tag (section 5.13): deploy 1 (`62fcf6d`) one
change, `UserPool` Modify on `DeletionProtection`, never recreated; deploy 2 (`37238a4`) the
six Removes and nothing else, the parameter gone; then the smoke test, 86 PASS. The comments
the pool of people's resources took from the old pool's were moved onto them in deploy 2.

**No way back.** The Product Owner's decision (`docs/MULTI_CALENDAR_PLAN.md` section 5):
what goes wrong after step R6 is fixed in this code and deployed again, the API by section 2,
the page by its step 6. **`v3.1.0` is not deployed again**: its template does not know the
pool of people, whose deletion protection stops the deploy (it would fail at the pool, as the
trial of the plan's first step did), and after step R10a the old calendar's data is gone. So
a fault found between R6 and R10a is not answered by the old version either: the old items
are still there, but nothing is prepared to serve them. What protects the release instead:
steps R2 and R4 before the deploy, the change set read at R6, and the Excel file of step R5,
the only copy of the old appointments.

**What the release does about the rest** (`docs/MULTI_CALENDAR_PLAN.md` section 5):

- Part B of step m10 of `docs/EMAIL_PLAN.md` (section 3.3) stays owed, from the merged
  `main`: its "create again the Users" becomes the Administrators' invitations in the new
  pool; its other items stand, the mailer's role first.
- The real Users are invited when AWS grants production access; until then every invitation
  is typed for a verified address.
- The branches `gdpr` and `whatsapp` merge the new `main` in their own sessions.

---

### 2.6 The release of the GDPR changes, `v4.2.0`

The release of `docs/GDPR_PLAN.md` step y6, from the branch `gdpr`: the API, then the page.
**Each step is taken on the Product Owner's word, one at a time.** Its record is section 5.15.

**What the release is, in plain words.** Nothing is migrated and nothing a person stored is
changed by the deploy itself. The API gains two routes (a calendar's own privacy notice), one
function with no route (the retention, with its role, its daily timer, the timer's role, its
log group and its alarm), and the table of the Hello World messages starts to delete each
message a week after it was written. The page gains the privacy notice at `#/privacy`, its
links, the optional postal address and the calendar's own notice. **The page is released
right after the API**: the old page asks for an address that the new API no longer needs, and
works meanwhile.

**Y1. `main` merged into the branch, if it moved.** `git fetch`, then `git merge origin/main`.

**Y2. The full regression**, on the commit to be deployed, clean tree, with `local:up`,
`local:api`, `local:lambda` and `npm run dev -w frontend` running:

- `DYNAMODB_PORT=8002 npm run walk -w frontend -- release`: `Green`;
- `docs/FRONTEND_WALK.md` section 7, by a person, for the screens this release changes: the
  notice at `#/privacy` in both languages, "Settings" with the calendar's notice, an
  invitation's "Privacy of this calendar";
- `DYNAMODB_PORT=8002 npm run smoke -w backend -- local`;
- the root `DYNAMODB_PORT=8002 npm run verify`, last: it stamps the 30 minutes of the deploy.

**Y3. The API's change set, read before it is executed** (section 2, step 4). Expected:

| Change | Resources |
|---|---|
| **Add** | `RetentionFunction`, `RetentionRole`, `RetentionLogGroup`, `RetentionSchedule`, `RetentionScheduleRole`, `RetentionErrorsAlarm` |
| **Modify** | `MessagesTable` (its time to live switched on: a change in place, never a replacement); every function (new code); the HTTP API and its stage (two routes); the permissions of the two new routes are **Add** |
| **Remove**, **Replace** | none. One on `PeoplePool`, `PeoplePoolClient` or a table: answer N |

**Y4. `npm run deploy -w backend`**, then **Y5. the smoke test against the cloud**, by the
operator in their own terminal (section 2, step 5): every line PASS.

**Y6. `npm run deploy -w frontend`** (section 2, step 6), inside the 30 minutes of Y2's
`verify`, or after a new `verify`.

**Y7. A look at the deployed page**, by the operator: `#/privacy` with nobody signed in, in
English and in Italian, naming who runs the platform; the link "Privacy" under the sign-in
and under a screen; signed in as an Administrator, "Settings", a notice of the calendar saved
and read again with "Privacy of this calendar"; "My details" saved with the address emptied.

**Y8. The Hello World messages written before this release are deleted, once.** They carry no
`expiresAt`, so the table's time to live never deletes them. In a terminal set up as in
section 1, the count first, then the deletion:

```bash
export AWS_PROFILE=shared-calendar-admin
T=shared-calendar-api-hello-messages
aws dynamodb scan --table-name "$T" --filter-expression "attribute_not_exists(expiresAt)" --select COUNT --query Count --region eu-north-1
aws dynamodb scan --table-name "$T" --filter-expression "attribute_not_exists(expiresAt)" \
  --projection-expression messageId --query 'Items[].messageId.S' --output text --region eu-north-1 \
  | tr '\t' '\n' | while read -r id; do
      [ -n "$id" ] && [ "$id" != None ] && aws dynamodb delete-item --table-name "$T" \
        --key "{\"messageId\":{\"S\":\"$id\"}}" --region eu-north-1
    done
```

The first command again must answer `0`. The messages the smoke test of Y5 wrote carry an
expiry and are not touched; the smoke test deletes its own.

**Y9. The first run of the retention**, the morning after (03:15 UTC): its lines in the log
group `/aws/lambda/shared-calendar-api-retention` (section 7.6), one a calendar and one for
the run, `outcome` `done`. On a platform this young it deletes nothing.

**Y10. The record** (section 5.15), `README.md` "Versions", the tag `v4.2.0` on the record's
commit, `gdpr` merged into `main`, both pushed with the tag.

## 3. Deploying from scratch (new stack, new account or after deleting it)

Plan step 11 has the full list; in short:

0. Region check, read-only: `aws cloudformation describe-stacks --stack-name shared-calendar-api
   --region eu-north-1` must answer "does not exist", not `AccessDenied … explicit deny in a
   service control policy`. In another account, check its organization's allowed region first and
   put it in `backend/samconfig.toml` (both `region` lines), in `frontend/samconfig.toml` (the
   page's deploy stops when the two files name different regions) and in the profile.
1. Steps 1 to 3 of section 2 (commit, local stack, verify).
2. `npm run deploy -w backend -- --parameter-overrides FunctionArchitecture="arm64" AssistantModel="claude-sonnet-5-5" AssistantDailyMessageLimit="30" MailStage="off" MailDomain="…" MailFromLocalPart="noreply" MailFromName="Shared calendar" PageAddress="…" DefaultLanguage="it" AlertEmail=<alert address>`,
   the values of the line in `backend/samconfig.toml` but `MailStage`, which a new stack starts
   at `off` (section 3.3).
   `backend/samconfig.toml` holds everything else (stack, region, capabilities); the address is
   the one value it leaves out, because the repository is public. A `--parameter-overrides` on the
   command line replaces the whole `parameter_overrides` line of `backend/samconfig.toml`, so the
   command repeats every parameter of that line with its value (plan step 57 used this command
   when the line held only the first two). CloudFormation stores the address with the stack, so later deploys omit it.
   Without the flag the deploy stops before creating anything: `AlertEmail` must have a value.
   Avoid `--guided`; if you use it, answer N to "Save arguments to configuration file", or SAM
   writes the address into `backend/samconfig.toml`.
3. **The first account is the super-user's**:
   `npm run bootstrap-superuser -w backend -- shared-calendar-api` (section 7.1), its address and
   password typed. The template makes no account in the pool of people: until this command has
   run, that pool is empty and nobody can sign in.
4. The assistant's key, `npm run assistant-key -w backend -- shared-calendar-api`, after
   Anthropic's side is ready (section 3.2). Then `npm run smoke -w backend -- shared-calendar-api`:
   at `MailStage` `off` it can only check the sign-in, Hello World, the super-user's list and
   that no calendar can be created, and ends `PASSED as far as the stage allows` (section 2.1).
   **No calendar exists, and none can be made, until e-mail is at the stage `on`**: creating a
   calendar invites its Administrator, which is a mail. So e-mail's stages come next, section
   3.3, and after them **the first calendar**, created by the super-user in the page ("All
   calendars", "New calendar"), with its Administrator's address; then the smoke test whole.
5. `npm run budget -w backend -- shared-calendar-api --dry-run`, then
   `npm run budget -w backend -- shared-calendar-api`. The
   budget is **not** in the template (CloudFormation has no `AWS::Budgets::Budget` in
   `eu-north-1`), so a new stack has no budget until this runs.
6. Click the link in the "AWS Notification - Subscription Confirmation" e-mail sent to
   `AlertEmail` (look in spam too), or the error alarms send nothing. Do it the same day: an
   unconfirmed subscription disappears after about two days and a redeploy does not bring it
   back. Check, and re-subscribe if the list is empty (then confirm the new e-mail):

   ```bash
   topic=$(aws cloudformation describe-stack-resources --stack-name shared-calendar-api \
     --query "StackResources[?ResourceType=='AWS::SNS::Topic'].PhysicalResourceId" --output text)
   aws sns list-subscriptions-by-topic --topic-arn "$topic"   # ARN = confirmed
   aws sns subscribe --topic-arn "$topic" --protocol email --notification-endpoint <AlertEmail>
   ```
7. Console checks: Billing → Budgets shows `shared-calendar-api-monthly` (1 USD); DynamoDB →
   `shared-calendar-api-hello-messages` and `shared-calendar-api-calendar` hold nothing of the
   smoke test, which removes what it makes (section 2.1), but one small lock item per
   throw-away person in the second.
8. The page, which needs this stack: section 3.1.

If the first create fails: CloudFormation rolls back, but cannot delete the protected
resources (the tables `<stack>-hello-messages`, `<stack>-calendar` and `<stack>-mail`, and the pool of people), so the stack may end in
`ROLLBACK_FAILED` or `ROLLBACK_COMPLETE`. Read the first `CREATE_FAILED` in
`aws cloudformation describe-stack-events --stack-name shared-calendar-api` before changing
anything. Cleaning up means deleting the stack while keeping those resources
(`--retain-resources MessagesTable CalendarTable MailTable PeoplePool`), then switching off their deletion
protection and deleting them by hand; the table names, fixed for a given stack name, would
otherwise block the next deploy under that name.
The same holds for removing the stack on purpose: every calendar's appointments and history are lost
with the `<stack>-calendar` table, and every account with the pool of people, so export what must be kept first.

A failed change set (for example an unknown resource type) creates nothing: the stack stays in
`REVIEW_IN_PROGRESS` with 0 resources, and the next deploy simply reuses it.

### 3.1 The page's stack `shared-calendar-web`: from scratch, and how it is deleted

**From scratch:** section 2, steps 1 to 3 and 6, once the stack `shared-calendar-api` exists.
The first run shows a change set of six *Add* (`BucketAccess`, `Distribution`, `PageBucket`,
`PageBucketPolicy`, `PageHeaders`, `StripApiPrefixFunction`) and nothing else; the distribution
takes three to four minutes, during which the screen stands still. The page's address is new
with every new distribution: tell the people who use it.

**Deleting it, should it ever be needed. Written as a procedure; never run.** CloudFormation
cannot delete a bucket that holds objects, so the stack's deletion fails at `PageBucket` while
the four files are in it, and leaves the stack in `DELETE_FAILED` with the distribution already
gone. So the bucket is emptied first, and the page is down from that moment:

```bash
bucket=$(aws cloudformation describe-stacks --stack-name shared-calendar-web --region eu-north-1 \
  --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" --output text)
aws s3 ls "s3://$bucket/"                      # look first: the four files and nothing else
aws s3 rm "s3://$bucket/" --recursive          # empties it; the bucket has no versioning
aws cloudformation delete-stack --stack-name shared-calendar-web --region eu-north-1
aws cloudformation wait stack-delete-complete --stack-name shared-calendar-web --region eu-north-1
```

Disabling and deleting a distribution takes several minutes. Nothing of the stack
`shared-calendar-api` is touched: the API keeps answering at its own address, and no data is
in the page's stack. If the deletion was started with the files still there: empty the bucket
as above and run `delete-stack` again.

### 3.2 The assistant: Anthropic's side, its first deployment, its key, its alarm

The assistant (`docs/CONVERSATIONAL_ARCHITECTURE.md`) asks Claude, at Anthropic, outside AWS.
The stack holds no key: the operator stores it in Parameter Store with a script, as the
SecureString `/<stack>/anthropic-api-key`. Until it is there the assistant answers
`503 assistant_unavailable` and everything else works. Anthropic's bill is the application's
first real cost; the AWS budget does not see it.

This section was first followed in `docs/CONVERSATIONAL_PLAN.md` step c15, on 2026-11-23
(section 5.6). The rotation is the one part not yet run against a stack.

**On Anthropic's side, before anything is deployed** (the Anthropic Console, signed in as the
account's owner):

1. **P1, first: the data terms.** Read, for this account, how long Anthropic keeps requests and
   whether they may be used to train models (the account's settings and the commercial
   terms). Write what was found, with the date, in `docs/CONVERSATIONAL_ARCHITECTURE.md`
   section 10.2, and close P1 in its section 18.2. **If the terms are not acceptable, stop
   here**: nothing is deployed. Until P1 is closed, nobody but the operator uses the assistant.
2. **A workspace of its own** for this application, so that its key, its use and its limit
   are apart from any other use of the account.
3. **Its monthly spend limit: 10 USD.** When it is reached, Anthropic refuses every request of
   the workspace until the limit is raised or the month ends: people read "The assistant has
   reached its spending limit…", the 5xx alarm e-mails the operator, the rest of the
   application works (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 14). The expected use is 1.5
   to 4 USD a month.
4. **Its key**, created in that workspace. The Console shows it once: keep it in a password
   manager until step 4 below, never in a file of the repository, a message or the shell's
   history.

**On ours, in order:**

1. Section 2, steps 1 to 3: commit, the local stack **with the fake Claude**, `verify`. Before
   a deployment that changes the instructions, a tool or the model, run the evaluation with the
   real model first (`docs/COMMANDS.md` section 3.4), then go back to the fake.
2. `npm run deploy -w backend`, **with no argument** (section 2, step 4). The assistant's two
   parameters come from `backend/samconfig.toml`: `AssistantModel` `claude-sonnet-5-5` and
   `AssistantDailyMessageLimit` `30`. Never add `--parameter-overrides` here: it replaces
   samconfig's whole list, and the two would not be set from it (section 3, step 2).
   Read the change set before the `y`. The assistant's first deployment showed **27 Add**: the
   table `AssistantTable`, the policies `AssistantReadPolicy` and `AssistantWritePolicy`, and six
   functions (`GetConversation`, `EndConversation`, `SendAssistantMessage`, `ContinueAssistant`,
   `ConfirmProposal`, `DeclineProposal`), each with its role, its log group and its permission;
   **25 Modify**, replacement `False`: `HttpApi` (the six routes) and the 24 existing functions
   but the authorizer, code only, as the shared package they bundle had grown. **No Remove, no
   Replace**: any on `UserPool`, `MessagesTable`, `CalendarTable` or `AdminUser` means N. The
   change set can also be read from the session while the prompt waits:
   `aws cloudformation describe-change-set` (read-only).
3. `npm run smoke -w backend -- shared-calendar-api`, **before the key**. Expected: 25 PASS and
   one FAIL, `assistant: POST /assistant/messages -> 503 assistant_unavailable: no key yet, or
   Anthropic unavailable`. It proves that a missing key harms nothing else. The function's log
   line says `outcome` `language_unavailable`, `reason` `key_missing`. That 503 fires the 5xx
   alarm: its e-mail is expected, and the alarm is back to OK within ten minutes.
4. `npm run assistant-key -w backend -- shared-calendar-api`. It
   reads the stack (read-only), says `Stack shared-calendar-api (eu-north-1), model
   claude-sonnet-5-5. The key goes to the SecureString /shared-calendar-api/anthropic-api-key.`,
   asks `Anthropic API key:` without echo, and ends with `Stored.` and one line: the name,
   `SecureString`, version `1`, the date. It never prints the key. Before asking for the key it
   refuses `local`, `hello-world-api`, a stack it cannot read (no login) and a stack without
   the assistant (deploy first); a key that does not start with `sk-ant-` or holds a space is
   refused before anything is stored. `docs/COMMANDS.md` section 6 has its messages.
5. The smoke test again: every line PASS (section 2, step 5). Its exchange costs about a US cent at Anthropic (up to 4
   when the assistant has been silent for a few minutes). When the FAIL of step 3 is still
   there, read the function's log line (below): `key_missing` is P2.
6. **The page released again**, section 2, step 6, from the same commit and inside the same 30
   minutes (otherwise `verify` again): until then the deployed page has no panel. Then at the
   page's address: sign in, open the panel at the bottom, send one message, and the short walk
   of `docs/FRONTEND_WALK.md` section 7.
7. The record in section 5: the commit, the change set, the smoke tests' lines, P1 and P2.

**P2: when the key cannot be read.** `docs/CONVERSATIONAL_ARCHITECTURE.md` section 18.2 leaves
open whether the functions' roles need `kms:Decrypt` besides `ssm:GetParameter`; the deployment
is made without it. The log line does not tell a missing parameter from one the function may
not read: both give `reason` `key_missing` (`backend/src/lib/anthropic.ts`). So once step 4
has printed the parameter, `key_missing` means the read was refused. To see the refusal:
CloudTrail, Event history, the events `GetParameter` and `Decrypt` of the last minutes, with
their error code. The fix, decided in step c15 and not before: one statement in the roles of
the three functions that ask Claude (`SendAssistantMessage`, `ContinueAssistant`,
`ConfirmProposal`), `kms:Decrypt` on that one key, usable only through Parameter Store; then
the gate, and a second deployment with its own go; then the smoke test.

**When the 5xx alarm arrives for the assistant.** The alarm counts every 5xx of the API, and the
assistant answers `503` on purpose when it cannot ask Claude
(`docs/CONVERSATIONAL_ARCHITECTURE.md` section 15). The log line's `outcome` and `reason` say
why. CloudWatch, Logs Insights, the log groups `/aws/lambda/shared-calendar-api-assistant` (all
the assistant's routes but the confirmation, `route` says which) and `…-confirmProposal`, the
hour of the e-mail:

```
fields @timestamp, route, userId, superuser, offered, conversationId, outcome, reason, status, model, steps, durationMs
| filter status >= 500
| sort @timestamp desc
```

The query names fields only, never `@message`, so nothing but those fields is shown (the lines
hold no text of a conversation anyway: `docs/CONVERSATIONAL_ARCHITECTURE.md` section 10.1). A
first message of a conversation fails on the language question, so its outcome starts with
`language_`.

| `outcome` | `reason` | What happened | What to do |
|---|---|---|---|
| `unavailable` or `language_unavailable` | `timeout`, `connection`, `overloaded`, `rate_limit`, `other` | Anthropic unreachable, slow or overloaded | Wait: nothing is lost, and the panel goes on when asked again. Anthropic's status page says whether it is theirs. Many lines over hours: write it in section 5 |
| the same | `key_missing` | No key in Parameter Store, or the function may not read it | Step 4 above; if the parameter exists, P2 above |
| the same | `key_refused` | Anthropic refused the key: revoked, deleted, or of another workspace | A new key, as in the rotation below |
| the same | `request_refused` | Anthropic refused the request itself, a fault of ours | Nothing to wait for: note the time and the route, and look at the last deployment |
| `budget_reached` or `language_budget_reached` | | **The spend limit is reached** | Raise the workspace's limit in the Console, or wait for the next month. Each function then waits up to ten minutes before it asks Anthropic again |

Another 5xx of an assistant route (`status` 500) is an error of the application, as for any
other route.

**Rotating the key**, by routine or because it may have leaked:

1. In the Console, a new key in the same workspace. Keep the old one for now.
2. `npm run assistant-key -w backend -- shared-calendar-api`: it says `The parameter exists:
   replacing version N (a rotation).` and asks `Replace it? [y/N]`; `y`, then the new key. It
   ends with version N + 1. **(Not yet run against a stack.)**
3. Wait ten minutes: each function keeps the key it read for ten minutes, so the old key may
   still serve until then.
4. Delete the old key in the Console.
5. The smoke test: every line PASS (section 2, step 5).

A key that leaked is deleted in the Console at once, without waiting: the assistant then
answers `503` (`key_refused`) until step 2 is done and ten minutes have passed.

### 3.3 E-mail: the stages (`domain` run in `docs/EMAIL_PLAN.md` step m9, `on` part A in its step m10 part A, `on` part B in its part B)

E-mail is switched on in two deploys, because SES must first prove the domain, which waits for
DNS (`docs/ARCHITECTURE.md` section 9.2, `docs/EMAIL_ARCHITECTURE.md` section 13.2). The stage
`on` does not wait for SES's sandbox to be lifted, which waits for AWS: in the sandbox it mails
only addresses verified in SES, so it is deployed and tried first with those (part A), and the
people are invited once AWS grants production access (part B), with one deploy that narrows the
mailer's role. The split lets
the work go on while AWS answers, which can take days. Each deploy is section 2's steps 1 to 6, with the one
line of `backend/samconfig.toml` changed: `MailStage=off` → `domain` → `on`. `MailDomain`,
`MailFromLocalPart`, `MailFromName` and `PageAddress` are already in that line; `MailReplyTo` is
left out, so replies and bounce reports go to `AlertEmail`. No e-mail address goes into the file.

**With several calendars, read the stages below so.** They were run when the stack had one
calendar, and their records (section 5.11) say what was seen then. The mechanism is unchanged;
what differs: **below `on` there is no calendar at all**, since creating one invites its
Administrator and deleting one sends its closing mail, and both answer `503
mail_unavailable`. So at `off` and `domain` the stack holds the super-user alone, the smoke
test checks little (section 2.1), and there is no Administrator's or User's side to try. The
invitations at `on`, with the pool of people, are at the end of this section.

**Before the deploy at `domain`** (read-only checks):

1. The region: the user pool may send through SES in its own region. AWS's Cognito guide on
   e-mail settings lists Europe (Stockholm) as "In-Region only", with SES in Europe (Stockholm).
2. The deploying profile may create Cognito's service-linked role (`iam:CreateServiceLinkedRole`),
   which `EmailConfiguration` needs at `on`: `aws iam simulate-principal-policy` on the SSO role of
   `shared-calendar-admin`, for the role `AWSServiceRoleForAmazonCognitoIdpEmailService` with the
   context key `iam:AWSServiceName=email.cognito-idp.amazonaws.com`. It must answer `allowed`.
3. A change set with `MailStage=on`, never executed: after `npm run build -w backend`,
   `sam deploy --no-execute-changeset --parameter-overrides '…'` from `backend/`, the override
   repeating every name of the `samconfig.toml` line (the trap that line's comment describes) with
   `MailStage="on"`; read with `aws cloudformation describe-change-set`, then deleted with
   `aws cloudformation delete-change-set`. The user pool must show "Modify" with every detail
   `RequiresRecreation` `Never`; nothing a replacement, nothing removed.
4. The Users that exist were created with a permanent password and no invitation: they are
   deleted in the page, the last thing before the deploy, after noting who needs an account again
   (`docs/EMAIL_PLAN.md` step m9).

**The deploy at `domain`** and its smoke test, which ends `PASSED as far as the stage allows`
(62 PASS when it was run, with one calendar). The `503
mail_unavailable` of the routes that need mail are 5xx answers, so **the API's 5xx alarm goes off at this stage for every
expected 503**: the smoke test's `POST /calendars`, and each "New calendar" tried in the page.
It turns OK again by itself within minutes.
Before taking one for a fault, look at the access log: `status` 503 on those routes, nothing else
of 5xx (section 5.11 has the search).

**At `domain`**, the operator's steps:

- **At the domain's DNS provider** (the same place as the page's records, `docs/CUSTOM_DOMAIN.md`):
  the stack's outputs `MailDkimRecord1` to `3`, each a CNAME of its name and its value; and the
  DMARC record, TXT `_dmarc`, `v=DMARC1; p=none;`. GoDaddy, like most providers, adds the domain
  to the name by itself: type only the part before `.<domain>` (`<selector>._domainkey`, `_dmarc`).
  GoDaddy's two name servers can answer differently for some minutes. SES verified the domain by
  itself within the hour (`aws sesv2 get-email-identity --email-identity <domain>`:
  `VerificationStatus` `SUCCESS`, DKIM `SUCCESS`).
- **In the alarm mailbox:** "Confirm subscription" in AWS's mail for the bounces' topic. Checked
  with `aws sns list-subscriptions-by-topic` on the topic (the stack's resource `MailBounceTopic`):
  a confirmed subscription shows an ARN, an unconfirmed one `PendingConfirmation`.
- **In the SES console, production access.** Sign in through the access portal as the Identity
  Center user, account "Identity Delegated Admin", role AdministratorAccess, region **Europe
  (Stockholm)**: SES, Account dashboard, "Request production access". If the console offers "Get
  started", do not follow it: that wizard makes its own identities, and the stack has made the one
  needed. The form asks the mail type (Transactional) and the website's address, and has no field
  for the use case: AWS answers by mail at once that it needs more information (the review shows
  `DENIED` meanwhile, `aws sesv2 get-account`), and the answer goes in a reply to that support
  case in the Support Center, covering what the mail asks: the address, the mail's kinds, the
  volume, where the recipients come from, how bounces and complaints are handled (the bounces'
  topic and the account's suppression list, which stays on), and a sample (the invitation's text,
  `backend/template.yaml`, `InviteMessageTemplate`). The use case of
  `docs/EMAIL_ARCHITECTURE.md` section 8.5 is the summary. Until access is granted SES writes only
  to verified addresses and to the mailbox simulator.
- **In the page:** nothing to do at this stage with several calendars. The super-user signs
  in and sees "All calendars", empty; "New calendar" answers that e-mail is not available. A
  calendar's daily mail and its hour exist once a calendar does, at `on`.
- **The operator's test User** (`npm run test-user -w backend -- cloud <email> <calendarId>`,
  `docs/COMMANDS.md` section 6) needs a calendar, so it too waits for `on`. There it is the
  way to try the 3 minutes of "Choose your password" with a temporary password of your own
  typing, and to show the User's side at an address of yours. No route removes such a User
  cleanly but the Administrator's "Remove" in "Users".

**At `on`, part A: in the sandbox, every recipient verified** (`docs/EMAIL_PLAN.md` step m10,
part A). Until production access SES delivers only to addresses verified in SES and to the
mailbox simulator, Cognito's invitations included (`docs/EMAIL_ARCHITECTURE.md` section 22.2).
**Create no User, and ask no mail, for an address that is not verified**: AWS's documentation
does not say what `AdminCreateUser` does then, and a mail the mailer sends there fails.

1. Read-only, before: the domain still verified (`aws sesv2 get-email-identity --email-identity
   <domain>` with a `--query` of `VerificationStatus` and `DkimAttributes.Status`: `SUCCESS`).
2. **Verify each address that will receive a mail**: every super-user's (the closing mail of
   each deleted calendar, so two a smoke test), each calendar's Administrator's (their
   invitation, the daily mail, a mail on demand), each person's who is invited or will ask
   for a mail. In the SES console, region Europe
   (Stockholm): Identities, "Create identity", "Email address", the address, "Create identity";
   then the link in the mail from `no-reply-aws@amazon.com` or
   `no-reply-aws@verification.amazonses.com` (valid 24 hours; "Resend" on the identity's page).
   Not "Get started". Checked without printing an address:
   `aws sesv2 list-email-identities --query "EmailIdentities[?IdentityType=='EMAIL_ADDRESS'].VerificationStatus"`,
   each `SUCCESS`; compare the console's list with the addresses by eye.
3. A person whose address is not verified: remove them in "Users", or never ask a mail for
   them. Invite nobody else until part B.
4. `MailStage=on` in `backend/samconfig.toml`, committed; section 2's steps. The change set before
   "y", from `domain`: 32 changes, no Remove, no Replacement. Add for the mailer, its role, log
   group and error alarm, the hourly schedule and its role; the pool Modify on
   `AdminCreateUserConfig`, `EmailConfiguration` and `Policies`, each `RequiresRecreation`
   `Never`; the routes' `MAIL_STAGE`, `MAILER_FUNCTION` and the invoke right of `sendCalendarMail`
   and `confirmProposal`. The other roles, functions and `HttpApi` are listed only because they
   name the pool's ARN, or a changed function's: they keep it. The page only if `frontend/` or
   `shared/` changed since its last deploy.
   **The mailer's role in the sandbox.** SES checks the sender's role against the recipient too
   when the recipient is a verified address: with `ses:SendEmail` on the domain's identity alone,
   every mail of the mailer fails with `AccessDeniedException` (the mailer's log, field `reason`;
   its error alarm), while the invitations, sent with Cognito's own role, arrive, and a mail to
   the simulator, no identity of the account, is `sent`. So while the account is in the sandbox
   the template gives the mailer `identity/*`, the From held to `noreply@<domain>` by the
   condition `ses:FromAddress`: the one exception to the root `CLAUDE.md`'s wildcard rule, which
   part B removes (`docs/EMAIL_PLAN.md` step m10).
5. The smoke test (sections 2.1 to 2.4), as a super-user whose address is verified (an address
   with a `+label` is its own identity, verified as such): every line PASS, its mail line
   `sent`; its two closing mails in every super-user's mailbox, from `noreply@<domain>`,
   Reply-To the alarm address, not in spam, each Excel file opening. Its invitations go to
   SES's simulator and reach nobody. Then
   every log group since the deploy searched for `level` `error`, and the access log for `status`
   500 or more, by field.
6. In the page: a throw-away person invited in "Users" at a verified address, the invitation,
   "Send again", the first sign-in with the second password, "Choose your password", "Your
   details", Accept, "accepted" in the list, then "Remove"; "E-mail…" in the week as the
   Administrator and as a User whose address is verified, each Excel file opened; in "Settings" the daily mail's hour, set to the next whole
   hour to see the daily mail and its two files the same day, then to the hour wanted.
7. The API's 5xx alarm should no longer go off for the e-mail routes, which answer `503` only
   below `on`: one now is a fault, looked at in the access log. The mailer's error alarm counts a
   mail SES refused; it turns OK by itself an hour after the last one.
8. The tag `v3.0.0`, on the operator's word, at the commit of the record (`README.md` "Versions").

**At `on`, part B: out of the sandbox** (`docs/EMAIL_PLAN.md` step m10, part B). It starts when
`aws sesv2 get-account --query '{production:ProductionAccessEnabled,quota:SendQuota}'` answers
`production` true; the query keeps the contact addresses out of the answer. Write the new quota
in section 5.11.

1. The mailer's role back to the domain's identity alone, in `backend/template.yaml`, the
   condition `ses:FromAddress` kept; `backend/tests/unit/lint/iam.test.ts` refusing
   `identity/*` for every role; the root `CLAUDE.md`'s wildcard rule without its exception;
   committed, then section 2's steps. The change set: 15 Modify, no Add, no Remove, no
   Replacement; only `MailerRole` is `Static` (`DirectModification`, its `Policies`); the other
   14, the roles and functions that name the mailer's ARN or their own role's, the schedule and
   `HttpApi`, are `Dynamic` and nothing in them changes (CloudFormation updated `MailerRole`
   alone). Read the details with `aws cloudformation describe-change-set` and a `--query` of
   `LogicalResourceId`, `Evaluation` and `CausingEntity` before "y". Checked read-only: `aws iam
   get-role-policy` on the mailer's role, policy `send-mail`, names the domain's identity and the
   configuration set alone. Then the smoke test again: every line PASS, its mail on demand
   `sent`, its closing mails received, each Excel file opening. Out of the sandbox SES does not
   check the role against a recipient that is a verified identity: the mail line passed with the
   address identities kept.
2. **"Creating the Users again" is, with several calendars, each calendar's Administrator
   inviting their people** in "Users", by e-mail address: nobody types a username or a name
   for them any more. A person with no account receives Cognito's invitation and signs in;
   one who has an account (invited to another calendar before) receives "An invitation is
   waiting for you" and accepts on "Calendars". Their future appointments are booked again by
   hand if wanted. Mind the 20 invitations a calendar and day (below). A bounce report, should
   one come, reaches the Reply-To mailbox: the address cannot be corrected, so the
   Administrator removes that person in "Users" and invites the right address.
3. The test people: each removed in "Users" by their calendar's Administrator, or kept, as the
   operator prefers (two kept at part B). An account removed from one calendar stays while it
   has another.
4. The address identities verified in part A: keep them, or delete those no longer wanted (SES
   console, Identities, the address, "Delete"). A recipient needs no identity out of the sandbox,
   so nothing depends on them; kept, they spare a new verification should mail be tried in a
   sandbox again. Never delete the domain's identity, which the stack owns.
5. Update the privacy notice, outside the system (`docs/EMAIL_ARCHITECTURE.md` section 12.3).

**The invitations, with several calendars** (`docs/ARCHITECTURE.md` section 6.3,
`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5). A person is invited by e-mail address, as a
User by a calendar's Administrator ("Users") or as a calendar's Administrator by a super-user
("New calendar"). The page and the API answer the same whether the address had an account or
not; which mail goes out differs:

| The address | The mail | Sent by | What the person does |
|---|---|---|---|
| has no account | "Your invitation to the shared calendar": the page's address, the e-mail address to sign in with, a temporary password valid 7 days | **Cognito itself**, through SES, worded by the invitation function | signs in, chooses a password, types their details, then accepts or declines on "Calendars" |
| has an account (a person of another calendar) | "An invitation is waiting for you": the page's address, no password, no calendar's name | **the mailer** | signs in as always and accepts or declines on "Calendars" |

- **"Send again"**: for a person who has never signed in, Cognito's invitation again with a
  new temporary password (the old one opens nothing); for anybody else, the mailer's.
- **20 invitations a calendar and local day**, the first ones and the ones sent again counted
  together, a new calendar's own Administrator's among them. The 21st answers `429
  invitation_limit_reached`, and the page says so; the count starts again the next day. An
  invitation that was counted and then failed stays counted.
- **The stage must be `on`** to invite, to send again, to create a calendar and to delete one:
  otherwise `503 mail_unavailable`, and nothing is made.
- **In the sandbox, type only verified addresses.** When Cognito cannot send to a new
  address, the route answers `500` and writes no link; AWS does not say whether the account
  is then kept (not tried). An account left with no calendar is section 7.3.
- A super-user's address is refused as a calendar's Administrator (`409
  administrator_not_allowed`). It can be invited as a User, but that invitation can never be
  accepted: the Administrator removes it.
- A person who declines keeps their account while the declined invitation is listed; it goes
  when the inviter removes that row.

### 3.4 The languages

The page, the mails, the Excel files, the invitation and the assistant speak English and Italian
(`docs/MULTILANGUAGE_ARCHITECTURE.md`). What the operator sets, and what each person chooses:

- **The installation's language**: the parameter `DefaultLanguage` of the API's stack, `en` or
  `it`, in the line of `backend/samconfig.toml` (`it`). It is the language of a mail, a file and
  an invitation for a person whose account holds none, which an invited person never does; and
  the page's language for a browser that remembers none and speaks none of the calendar's. The
  page takes it at its release: `npm run deploy -w frontend` reads the stack's output
  `DefaultLanguage` and builds with it. Changing it is one deploy of the API, then one release of
  the page.
- **A person's language**: their own choice, on the sign-in screen (remembered by that browser)
  and in "My details" (kept in their account, the attribute `locale`). At a first sign-in the
  page saves its language into an account that holds none. No Administrator and no super-user
  can set another person's language, and the API has no field for it. A calendar's daily mail
  follows its Administrator's language from their first sign-in at the page on.
- **The invitation of a person with no account** (section 3.3) is in the installation's
  language, `DefaultLanguage`: the account is new and holds no language yet. Sent again to a
  person who has signed in since, it is in theirs. **The mailer's invitation**, to a person
  who has an account, and **the closing mail** of a deleted calendar are each in their
  recipient's own language, the installation's when the account holds none (a super-user who
  never signed in at the page, a person invited and never signed in); the closing mail's
  Excel file is built once per language among its recipients.
- Cognito's invitation is worded by the invitation function (`InviteMessageFunction`), which the
  stack has only at `MailStage` `on`, and which the pool of people names; the template's English invitation, `InviteMessageTemplate`,
  stays as what Cognito sends when the function's answer is unusable. Its log group is
  `/aws/lambda/<stack>-invite-message`: one line per invitation and per resend, its kind
  (`source`, `CustomMessage_AdminCreateUser` for both), the language's code (`language`) and
  `outcome` `worded`; a call of another kind says `untouched` and has no language.
- **The assistant** answers in the language of a conversation's first message, else the page's,
  else English. A change of its instructions ends the conversations in progress at the deploy,
  and asks for the paid evaluation before it (section 3.2).
- **What a first deploy with the languages must show** (`docs/MULTILANGUAGE_PLAN.md` phase B,
  item 8): read first, without changing anything, the app client's attribute lists
  (`aws cognito-idp describe-user-pool-client`) and the pool's triggers
  (`aws cognito-idp describe-user-pool`); in the change set, the user pool and its app client
  "Modify", never "Replace", and one function, one role, one log group and one permission added;
  after it, the smoke test, a test User whose own token can change its `locale` and can no longer
  change its e-mail, one invitation received in Italian and its password used. Section 5.12 is
  the record of that deploy. What it taught:
  - Read the change set with `aws cloudformation describe-change-set` (its rows'
    `Action`, `Replacement` and each detail's `RequiresRecreation`), not only on the terminal:
    recorded with `script`, the deploy's table lost rows, among them the pool and the app client.
  - The test User for the gap is made in "Users" (`npm run test-user cloud` sends no
    invitation); its first password is chosen on the page before its token is tried. The outcome
    of each `UpdateUserAttributes` is also in CloudTrail (`aws cloudtrail lookup-events`, event
    name `UpdateUserAttributes`, its `errorCode` only).
  - A person has five mails on demand a day, and a sixth is `429 mail_limit_reached`. At that
    deploy each smoke test spent one of the Administrator's; the smoke test of several
    calendars spends a throw-away Administrator's and nobody else's. A language equal to `DefaultLanguage` proves nothing in
    a mail; the stored `locale` is read with `aws cognito-idp admin-get-user` and a `--query` of
    that attribute alone.

---

## 4. One-time AWS setup (redo only for a new account or a new machine)

**Accounts.** The console's multi-account setup created an AWS Organization:

| Account | Use |
|---|---|
| Management account (root user = the sign-up e-mail) | billing and emergencies only; IAM Identity Center lives here (home region `us-east-1`) |
| "Identity Delegated Admin" | where the two stacks are deployed and where `shared-calendar-admin` signs in |
| "Side Quest Accepted" | unused |

The organization policy `AdvancedModeRegionRestrictionSecurityControlPolicy` applies to all
member accounts: regional services only in `eu-north-1`; in `us-east-1` only global services
(IAM, Budgets, billing…). This is why the stack is in `eu-north-1` and why the budget is a script.

**Done once as root** (management account):

- MFA on the root user; no root access keys.
- Account → "IAM user and role access to Billing information" → activated (needed to see
  Billing → Budgets with the Identity Center user).
- IAM Identity Center enabled with AWS Organizations. User created (its own plus e-mail);
  permission set `AdministratorAccess`; assigned to the "Identity Delegated Admin" account.
  To use another account, assign the permission set there too and add a profile for it.
- Access portal URL: IAM Identity Center → Dashboard → Settings summary. Both the dual-stack
  (`ssoins-….portal.us-east-1.app.aws`) and the IPv4-only URL work; always use the same one.

**CLI profile on a new machine:**

```bash
aws configure sso --use-device-code
#   SSO session name: shared-calendar      start URL: the portal URL      SSO region: us-east-1
#   scopes: Enter                account/role: AdministratorAccess
#   default client region: eu-north-1   output: json   profile name: shared-calendar-admin
```

The SSO region (`us-east-1`, where Identity Center lives) and the client region (`eu-north-1`,
where the stack lives) are different on purpose.

**Codespace.** Besides the firewall line of section 1: no arm64 emulation is needed any more
(the local functions run as `x86_64`). The QEMU registration done during step 11
(`tonistiigi/binfmt --install arm64`) can be ignored.

---

## 5. Deployment record and open items

### 5.1 Plan step 11 (2026-11-02, first deploy)

Done on 2026-11-02: admin password set (`CONFIRMED`), smoke test 10/10 PASS, budget
`hello-world-api-monthly` created, SNS subscription confirmed (re-subscribed by hand: the first
one had expired unconfirmed), smoke rows in `hello-messages`, logs checked. The alert address
was taken out of `backend/samconfig.toml` (public repository); the stack keeps it.

### 5.2 Plan step 55 (2026-11-16, the shared calendar)

The first stack update since step 11, so also the first after the monorepo move and the first
without `AlertEmail` in `backend/samconfig.toml`. Commit deployed: `340d9b0` (the step's brief
on top of `61f729f`); `verify` PASSED on the clean tree at 09:34 UTC, deploy executed at 09:56 UTC
with `npm run deploy -w backend` and no extra argument.

- **A1:** `CalendarTimeZone` = `Europe/Rome` confirmed by the PO before the deploy; it comes from
  the template default (nothing in `backend/samconfig.toml` or on the command line). The stack
  now stores it; all 21 functions with `CALENDAR_TIME_ZONE` have `Europe/Rome`.
- **Change set:** 89 Add (`CalendarTable`; `CalendarReadPolicy`, `CalendarWritePolicy`,
  `CalendarDeletePolicy`, `CalendarBookPolicy`; 21 functions, the 20 calendar ones and
  `ListUsersFunction`, each with its role, log group and permission), 6 Modify, all with
  Replacement `False` (`AuthorizerFunction`, `HelloFunction`, `CreateUserFunction`,
  `DeleteUserFunction`, `DeleteUserRole`, `HttpApi`: the routes are part of the API's
  definition, not resources of their own), no Remove, no Replace. Nothing for `AlarmTopic`, the
  alarms, the user pool and its client, groups and admin user, or `MessagesTable`; the stage was
  not modified either. The list had been worked out beforehand from the template and the stack's
  resources. The operator answered `y` before the change set had been read back in the session;
  the check against the list was done right after, from the recorded output, and found nothing
  that would have meant N. Next time: read it first.
- **After the deploy:** stack `UPDATE_COMPLETE`, 118 resources, 25 functions (`arm64`,
  `nodejs22.x`), five outputs (`CalendarTableName` = `calendar` added; `ApiUrl`, `UserPoolId`,
  `UserPoolClientId` unchanged). Table `calendar`: provisioned 10/10, deletion protection on,
  empty. An unauthenticated `GET /calendar/settings` and `GET /calendar/appointments` answered 401.
- **Smoke test:** 19/19 PASS (user `smoke-1794823689`, the calendar journey on 2027-01-05
  03:00-04:00 `Europe/Rome`, cancellation notice 24 h).
- **After the smoke test:** `calendar` holds exactly the history of section 2.1 (the cancelled
  appointment, its `APPTID` pointer, its `appointment.booked` and `appointment.cancelled` events,
  the `DELETEDUSER` marker) plus the `LOCK` item at version 7; no type, no window, no `SETTINGS`.
  `hello-messages` holds 4 rows, the 2 of step 11 and the 2 of this run. AC-36: the Logs Insights
  queries of section 2.1 over the three log groups (15 records scanned) and over all 26 log
  groups of the stack (82 and 84 records) returned no row for the note and none for `/eyJ/`; the
  raw events of every log group, read with `aws logs filter-log-events`, hold no note, token,
  password or error line. The calendar log lines carry the request fields of
  `docs/SHARED_CALENDAR_SPEC.md` section 14.5, `appointmentId`, `lockAttempts` and plain
  counters or filters (`target`, `count`, `cancelledCount`, `upcoming`, `listStatus`), never a
  note, a body or a `conflicts` list. Alarms `OK`, unchanged since 2026-10-30, no
  history entry. SNS subscription still confirmed (no re-subscribe needed). Budget
  `hello-world-api-monthly` 1 USD, actual spend 0.0; month-to-date cost in Cost Explorer -0 USD.
  `aws ce get-cost-forecast` answers `DataUnavailableException: Insufficient amount of historical
  data`, and the budget's forecast is still "None": the forecast is not yet visible. Provisioned
  capacity is 11 read and 11 write units, inside the free 25/25 (`docs/ARCHITECTURE.md` section 10).

### 5.3 Open items

- [x] Commit at the end of step 11 (`7e52743`).
- [x] Step 12 (2026-11-04): `README.md` written, architecture marked "v1 implemented" (v9), tag
      `v1.0.0`.
- [ ] Cost Explorer forecast for the month. On 2026-11-16 the CLI and the budget still had no
      forecast ("Insufficient amount of historical data"); the month-to-date cost was 0 USD.
      Still so after plan step 57 (section 5.4), with both stacks live. Check again in the console
      (Billing, Cost Explorer) in a few days; from then on the budget to watch is
      `shared-calendar-api-monthly`.
- [x] First deploy since `AlertEmail` left `backend/samconfig.toml` (plan step 55, 2026-11-16):
      SAM reused the stored value, the change set showed nothing for `AlarmTopic`, and the
      subscription stayed confirmed. Deploys need no `AlertEmail`.
- [x] Plan step 20 (2026-11-04): monorepo move, the back end now lives in `backend/`
      (`docs/FOLDER_STRUCTURE.md`). Commands take `-w backend`.
- [x] First deploy after the move (plan step 55, 2026-11-16): the build with SAM's beta monorepo
      support worked in the cloud; the four old functions got new bundles, Modify without
      replacement. Their only template change besides the code was `CodeUri`, moved to `Globals`;
      `DeleteUserFunction` and `DeleteUserRole` also got their calendar part (section 5.2).
- [x] Plan step 52 (2026-11-14): the smoke test gains the calendar journey (section 2.1); 19/19
      PASS locally, and in the cloud with plan step 55 (section 5.2).

**Open after the build of several calendars** (`docs/MULTI_CALENDAR_PLAN.md`, 2026-11-29; the
release is section 2.5, run on 2026-11-30, its record section 5.13):

- [x] **The smoke test in the cloud** in its new shape: 86 lines PASS at section 2.5, step R9.
- [x] **The global sign-out on the pool of people**: the smoke test's two `password:` lines
      PASS, and the accounts ended by the eraser without an error or a warning.
- [x] **The paid evaluation of the assistant, 90 requests**: played before the deploy, 85 of
      90 then 89 of 90, no answer about a calendar the person is not in (section 5.13).
- [x] **A `DELETE` with a body through the page's address in the cloud**: a throw-away
      calendar deleted from "All calendars" at section 2.5, step R10, its closing mail received.
- [x] **The old layout's items deleted in the cloud** (section 2.5, step R10a): 316 items, to
      `total 0`.
- [x] **The old pool's two deploys** (section 2.5, step R12): done on 2026-11-30, the smoke
      test green after them (section 5.13).
- [x] **The daily mail in Italian**, owed since `v3.1.0` (section 5.12): received at section
      2.5, step R10, with its two files.
- [x] **Part B of step m10 of `docs/EMAIL_PLAN.md`** (section 3.3): done 2026-12-03, section
      5.11.
- [x] **An invitation typed for an address that is not verified, in the sandbox**: never
      tried, and moot out of the sandbox (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.7).
- [ ] **The eraser's retries by Lambda and its stop when out of time**: unit tests only
      (`docs/MULTI_CALENDAR_PLAN.md` step cal11); section 7.2 is written from the code.
- [ ] **Very many calendars at one hour of the daily mail**: the bounds (the account's
      concurrent Lambda runs, SES's sending rate, the tables' capacity) are not measured
      (`docs/EMAIL_ARCHITECTURE.md` section 6.2).
- [ ] **An Administrator who can no longer read the mailbox of their address has no way back
      in** (section 6). One who forgot the password sets a new one from the sign-in page, with
      a code sent to that address (`docs/ARCHITECTURE.md` section 6.11); without the mailbox
      there is no code, the address cannot be changed and an Administrator cannot be replaced
      (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7.3). To decide with the Product Owner.
- [x] **The forgotten password in the cloud**: at section 2.5, step R10, the mail in the
      person's language, two log lines `CustomMessage_ForgotPassword`, `it`, `worded`, the new
      password accepted. Not asked again in the cloud: an address with no account and an
      account that never signed in (`docs/FRONTEND_WALK.md` section 2, checks 4a to 4d,
      walked on the local stack only, which shows neither the mail nor Cognito's own answers,
      `docs/ARCHITECTURE.md` section 8).
- [x] **A journey that fails on a second run in the same local tables**:
      `backend/tests/integration/calendar.test.ts` empties the calendar table at its start and
      leaves its weekly patterns behind (Monday 07:00 to 08:00, Wednesday 07:00 to 12:00);
      "a proposal over two calendars" of `backend/tests/integration/assistant.test.ts` opened
      a window 04:00 to 08:00 fourteen days ahead and got `409` when that day was a Monday or
      a Wednesday. Seen at the release's second `verify` on one stack. Closed on 2026-12-02,
      in the commit of brief `prompts/15-multi-calendar/cal-c06-fix-journey-isolation.md`: the
      block runs on the first Saturday 14 days ahead (`saturdayOfJourney(14)`,
      `{{saturday+14}}`), where the calendar's journeys leave no pattern, and a refused window
      of `openWindow` names its error code. Every other window of the back end's journeys was
      checked against what `calendar.test.ts` leaves: none can meet it. Two weak points stay,
      both only after a run stopped halfway, when the local tables must be fresh
      (`local:down`, `local:up`) as before: the blocks on `{{saturday+12}}` and
      `{{saturday+19}}` of `assistant.test.ts` often share that Saturday and its hours
      04:00–07:00, and the Thursday pattern 20:00–24:00 of `calendar.test.ts`, deleted in its
      own test, would meet the mail journeys' window 20:00–23:00 on a Thursday.
- [ ] **The local API stalled once more** at the release (18:48, during a `verify`'s
      journeys): the authorizer invoked again and again, no request answered, no new
      container. Fresh tables and a restart of `local:api` passed. A watch that reports 180 s
      with no answered request in the `local:api` log caught nothing on the run after.
- [ ] Known, left as it is: **a missing route signs a person out of the page on the local
      stack only.** The local emulator answers an unknown path 403, as it answers a refused
      token, and the page reads that as a rejected session; in the cloud API Gateway's HTTP
      API answers it 404, and nobody is signed out, between steps R6 and R7 or at any other
      time (`docs/MULTI_CALENDAR_PLAN.md`, the note of Stop 4).
- [ ] Known, a limit of this release: **a declined invitation stays on "Calendars"** until
      the calendar's Administrator removes the person (`docs/MULTI_CALENDAR_PLAN.md`, the
      note of Stop 4).
- [x] **The walk at a real phone's width**, whole: walked at 390 px in part A of the release
      (`docs/FRONTEND_WALK.md` v22), and the page looked at on a real phone at section 2.5,
      step R10.
- [ ] Small, known, left: the lock item of each ended person stays in the table `calendar`
      (section 2.1); an account ended because its calendar was not written has already had
      Cognito's invitation; a super-user's address can be invited as a User and can never
      accept (`docs/MULTI_CALENDAR_PLAN.md`, the note of Stop 3).
- [x] The record of the release, section 5.13, and sections 2.1 to 2.5 corrected with what
      the release showed; section 7 met nothing the release could correct.

### 5.4 The rename to shared-calendar (`docs/RENAME_PLAN.md`)

- Plan step 56 (2026-11-16): the repository uses the new names (stack `shared-calendar-api`,
  tables named after the stack, profile `shared-calendar-admin`, Docker network
  `shared-calendar-local`); `deploy.sh` refuses the old stack's name. No cloud change: the
  deployed stack is still `hello-world-api`, as recorded in section 5.2.
- Plan step 57 (2026-11-16): the new stack `shared-calendar-api`, created from scratch (section 3)
  beside `hello-world-api`. Commit deployed: `4e22058` (the step's brief on top of `b752ea5`);
  `verify` PASSED on the clean tree at 12:18 UTC (root `DYNAMODB_PORT=8002 npm run verify`); deploy
  started at 12:25 UTC with `npm run deploy -w backend -- --parameter-overrides AdminUsername="admin"
  FunctionArchitecture="arm64" AlertEmail=<address>`; stack `CREATE_COMPLETE` at 12:27:40 UTC.
  - **A1:** `CalendarTimeZone` = `Europe/Rome` from the template default (nothing in
    `backend/samconfig.toml` or on the command line); the 21 functions with `CALENDAR_TIME_ZONE`
    have it. The smoke test's booking is the new calendar's first data, so it is now fixed.
  - **Change set:** 118 Add, nothing else (25 functions, 25 roles, 25 permissions, 26 log groups,
    4 managed policies, 2 tables, the user pool, its client, 2 groups, the admin user and its
    group attachment, the API and its stage, `AlarmTopic`, 2 alarms). The deployed template names
    nothing of `hello-world-api`. As in step 55, the operator answered `y` before the change set
    had been read back in the session; the check (recorded output and `describe-change-set`) was
    done right after and found nothing that would have meant N.
  - **After the deploy:** five outputs: `ApiUrl` `https://kk32tyn1s4.execute-api.eu-north-1.amazonaws.com`,
    `UserPoolId` `eu-north-1_mG58Opv7F`, `UserPoolClientId` `3gisesgktkagt34c3lentr5dmd`,
    `CalendarTableName` `shared-calendar-api-calendar`, `MessagesTableName`
    `shared-calendar-api-hello-messages`. Tables provisioned 10/10 and 1/1, deletion protection on,
    empty. 25 functions, `arm64`, `nodejs22.x`. User pool deletion protection `ACTIVE`, `admin` in
    `FORCE_CHANGE_PASSWORD` and in group `admin`. Both alarms `OK` (from `INSUFFICIENT_DATA` at
    creation). Unauthenticated `GET /calendar/settings`, `GET /calendar/appointments` and
    `POST /hello` answered 401.
  - **Subscription:** already confirmed when first checked, minutes after the deploy (an ARN, not
    `PendingConfirmation`); no re-subscribe needed.
  - **Admin password** set with `bootstrap-admin` at 12:35 UTC; `admin` `CONFIRMED`.
  - **Budget:** `shared-calendar-api-monthly`, 1 USD, actual and forecast at 100 %, e-mail to the
    same address as `hello-world-api-monthly` (compared without printing it); the dry run first.
  - **Smoke test:** 19/19 PASS at 12:40 UTC (user `smoke-1794832806`, the calendar journey on
    2027-01-05 03:00-04:00 `Europe/Rome`, cancellation notice 24 h).
  - **After the smoke test:** `shared-calendar-api-calendar` holds exactly the history of section
    2.1 (the cancelled appointment, its `APPTID` pointer, its `appointment.booked` and
    `appointment.cancelled` events, the `DELETEDUSER` marker) plus the `LOCK` item at version 7: 6
    items, no type, no window, no `SETTINGS`. `shared-calendar-api-hello-messages` holds the run's
    2 rows. AC-36: the Logs Insights queries of section 2.1 over the three log groups (15 records
    scanned, after a first run that scanned 0) and over all 26 log groups of the stack (87 records)
    returned no row for the note and none for `/eyJ/`; the 87 raw events read with
    `aws logs filter-log-events` hold no note, token, password or error line (the access log's
    `authorizerError` and `integrationError` are `-` throughout). Alarms not fired.
  - **Old stack:** `hello-world-api` `UPDATE_COMPLETE`, `LastUpdatedTime` 2026-11-16 09:56:34 UTC
    before and after (step 55), 118 resources; its alarms `OK` since 2026-10-30, its subscription
    and budget unchanged; `calendar` 6 items, `hello-messages` 4 rows.
  - **Cost:** month-to-date -0 USD; `aws ce get-cost-forecast` still answers
    `DataUnavailableException: Insufficient amount of historical data` (not yet visible, section
    5.3). The account's provisioned tables are now the two stacks' four: 22 read and 22 write
    units, inside the free 25/25 (`docs/RENAME_PLAN.md` section 7).

- Plan step 58 (2026-11-21): **the old stack `hello-world-api` retired**, on the Product Owner's
  instruction, five days after step 57 (the plan named a week as the least; the Product Owner
  decided). No export: its tables held smoke history only. The commands were run in the session
  with Claude Code, under the profile `shared-calendar-admin`, each resource read back first.
  - **Before** (read-only): the stack `UPDATE_COMPLETE`, untouched since 2026-11-16 09:56 UTC,
    118 resources, no termination protection; `hello-messages` 4 rows and `calendar` 6 items,
    deletion protection on, both confirmed as the old stack's through its resources
    (`MessagesTable`, `CalendarTable`); the user pool `eu-north-1_1DOUiHwSk`, protection
    `ACTIVE`, one user, `admin`.
  - **Protection lifted**: `aws dynamodb update-table … --no-deletion-protection-enabled` on
    `hello-messages` and on `calendar`; `aws cognito-idp update-user-pool … --deletion-protection
    INACTIVE` on the old pool, with its password policy, admin-only creation, recovery setting,
    MFA off, tier and verification template repeated in the same call (the call resets what it
    is not given). The new stack's two tables and its pool were read after each: protection on.
  - **Deleted**: `aws cloudformation delete-stack --stack-name hello-world-api` at 15:19:36 UTC;
    gone by 15:21:08 UTC, with no `DELETE_FAILED`. `describe-stacks` answers "does not exist".
  - **After** (read-only): the region's tables are `shared-calendar-api-calendar` and
    `shared-calendar-api-hello-messages` only; one user pool, the new one; no function and no
    log group with the old name; the alarms are the new stack's two, `OK`; the old API's
    address no longer answers. `shared-calendar-api` and `shared-calendar-web`
    `CREATE_COMPLETE` with their `LastUpdatedTime` unchanged; without a token the API answers
    401 at its own address and through the page's, and the page answers 200.
  - **The budget** `hello-world-api-monthly` deleted (`aws budgets delete-budget`), on a go of
    its own; `shared-calendar-api-monthly` is the one left, and watches the whole account.
  - **Smoke test** of `shared-calendar-api`, run by the operator after the deletion: reported
    as passed; its output was not seen in the session.
  - **The old build artifacts** deleted, on a go of their own: in SAM's upload bucket (stack
    `aws-sam-cli-managed-default`; the bucket keeps versions) the 36 objects under the prefix
    `hello-world-api/`, 29 MB, every version of each, by key and version id; no version and no
    delete marker is left under the prefix. The 26 objects under `shared-calendar-api/` were
    not touched.
  - **The deploy scripts** (`backend/scripts/deploy.sh`, `frontend/scripts/deploy.sh`) still
    refuse the name `hello-world-api`; their comments and the words of the refusal say that
    the stack is deleted, no longer that it is kept. Both refusals tried by hand.
  - **Not done:** the sections `[profile hello-admin]` and `[sso-session hello]` are still in
    the operator's `~/.aws/config`.
  - **Cost:** the provisioned tables are the new stack's two again, 11 read and 11 write
    units of the free 25/25.

### 5.5 The page's first deployment (`docs/FRONTEND_DEPLOY_PLAN.md` step 72, 2026-11-21)

The stack `shared-calendar-web`, created beside `shared-calendar-api`, which was not deployed:
`git diff 4e22058 HEAD -- backend/src backend/template.yaml shared/src` was empty (`4e22058` is
the commit of section 5.4). Commit deployed: `646b706` (the step's brief on top of `f767e2e`),
**from the branch `deploy-frontend`**, not yet merged into `main`. Who did what: the operator
ran the two deployments and the checks in a browser; the read-only `aws` commands, the checks
with curl and the reading of the recorded output were done in the session with Claude Code,
which ran nothing that writes to AWS and saw no password and no token of the real pool.

- **Before:** root `DYNAMODB_PORT=8000 npm run verify` PASSED on the clean tree at 13:25 UTC;
  the front end's integration tests, which it does not run, 53 green;
  `npm run deploy -w frontend -- --dry-run` passed the gate, read the back end's stack and
  built. Read-only: no stack `shared-calendar-web`; no distribution, function, origin access
  control or headers policy in the account; the three managed policies under the template's
  ids. The change set to expect was written down before the command was run.
- **First deployment**, `npm run deploy -w frontend` at 13:33 UTC, no argument. SAM's values:
  stack `shared-calendar-web`, `eu-north-1`, `Deployment s3 bucket : None`, `Capabilities :
  null`, `ApiDomain` the host of `ApiUrl`. **Change set: 6 Add, nothing else**
  (`BucketAccess`, `Distribution`, `PageBucketPolicy`, `PageBucket`, `PageHeaders`,
  `StripApiPrefixFunction`), as written down, and read before the `y` this time. Executed at
  13:36:30 UTC, `CREATE_COMPLETE` at 13:39:58 UTC (the distribution about three and a half
  minutes). No bucket of SAM's own, no role.
- **Outputs:** `PageUrl` `https://dfhghsvimmgfm.cloudfront.net`, `BucketName`
  `shared-calendar-web-pagebucket-pmpsh2fgyi1j`, `DistributionId` `E2V5GRRPLMET12`.
- **Uploads:** `app.js.map` (2,200,102 bytes), `app.js` (578,155), `style.css` (16,676),
  `index.html` (30,677), in this order; one invalidation of `/*`, waited for.
- **The four checks:** PASS each, at 13:40 UTC.
- **Read-only, after** (session): the stack `CREATE_COMPLETE`, six resources, three outputs.
  The bucket: the four public-access settings on; its policy one statement (the CloudFront
  service, `s3:GetObject`, the four objects by name, this distribution's ARN); four objects;
  its own address answers 403. The distribution: enabled, `Deployed`, `PriceClass_100`,
  HTTP/2 and HTTP/3, IPv6, no alias, no logging, no firewall, no custom error response; its
  two rules as `docs/FRONTEND_ARCHITECTURE.md` section 13.3 has them. With curl and no
  credentials: plain HTTP answers 301 to HTTPS; the four files 200 with their content types
  and `Cache-Control: no-cache`; the four headers of section 13.4 word for word on the files,
  on a 401 and a 404 of the API and on the bucket's 403; a name that is no file
  (`/nothing-here`, and `/api` without a slash) 403 with S3's own XML; `/api/calendar` 401
  and `/api/no-such-route` 404 with the API's JSON; **the 404 asked twice within a second
  carried two different `apigw-requestid`**: no failure of the API is kept. Sizes downloaded:
  `index.html` 5,095 bytes, `style.css` 4,578, `app.js` 121,188, compressed with Brotli
  (with gzip only: 5,398, 4,897 and 130,771).
- **The API's access log** (`/aws/apigateway/shared-calendar-api-access`): the page's calls
  are in it within a minute, **with the caller's own address in `ip`, not CloudFront's**
  (`docs/FRONTEND_ARCHITECTURE.md` section 13.3 said the opposite and was corrected). A
  request for a path that is no route (the 404) leaves no line in it.
- **In a browser, by the operator, at a desktop width.** A shorter list than the one prepared
  (57 checks and 10 looks at a phone width, from `docs/FRONTEND_WALK.md`); what was done:
  - seen by the operator: a wrong password refused; `admin` signed in and the week loaded;
    `Bob` and `ab` refused by the page; the settings shown, 721 refused, nothing saved;
    **"Sign out": the request `RevokeToken` to Cognito answered 200**, not blocked;
  - seen in the access log, all through the page's address with a token: `GET /calendar`,
    `/users`, `/calendar/settings`, `/calendar/types` and `/calendar/patterns` 200;
    `POST /users` 201 and, for the same name again, 409; two types and two patterns created;
    an extra window created and "this day only" saved for a date; two bookings by the User.
    So **the `Authorization` header reaches the API through the distribution**, and `GET`,
    `POST`, `PUT` and `DELETE` pass.
- **Removed at the end**, by the operator through the page, each seen in the log as a 204: the
  User `walk-d1` (which cancelled its two appointments), the date's override and extra window,
  both patterns, both types. **What stays in `shared-calendar-api-calendar`, as history:** the
  two appointments, cancelled with the reason of a deleted user, their pointers and events,
  the deleted-user marker of `walk-d1`, and a higher version of the lock item. No type, no
  pattern, no window, no settings item (the settings were never saved), no User. Inferred from
  the log and the API's rules: the table itself was not read.
- **Second deployment**, the acceptance: `verify` PASSED again on the same clean commit at
  14:22 UTC; `npm run deploy -w frontend` at 14:32 UTC said `No changes to deploy. Stack
  shared-calendar-web is up to date` and asked nothing, uploaded the four files again,
  invalidated, and its four checks PASSED at 14:35 UTC. The stack's `LastUpdatedTime` is still
  that of its creation.
- **The other stacks:** `shared-calendar-api` `CREATE_COMPLETE`, last touched 2026-11-16
  12:26 UTC; `hello-world-api` `UPDATE_COMPLETE`, 2026-11-16 09:56 UTC: both as before.
- **Cost:** month-to-date 0 USD; `aws ce get-cost-forecast` still answers
  `DataUnavailableException` (section 5.3).

**Not done on 2026-11-21, and still to do** (each needs a sign-in at the page; the list is
`docs/FRONTEND_DEPLOY_PLAN.md` step 72, point 5):

- [ ] **A refresh with the revoked token is refused by the real Cognito.** The revocation was
      answered 200; that the token then makes no new session was not tried.
- [ ] **The session renewed**: a tab left signed in for 16 minutes, one `InitiateAuth` to
      Cognito about a minute before the fifteenth, and the page still working.
- [ ] "Sign out" with the network off; a reload (the login again); the console (`zod`'s one
      report and no other, under the distribution's policy).
- [ ] The rest of the walk: the password dialog, a note, a move, a cancel by the User, the
      refusals of the API in the availability's forms, the addresses typed by hand, and
      everything at a phone width. `PATCH` and the routes of a move and of a cancel were not
      sent through the distribution; `PUT /calendar/settings` neither, on purpose (a first
      save leaves a settings item that cannot be removed).


**Read again on 2026-11-21, for `docs/FRONTEND_DEPLOY_PLAN.md` step 73** (documents only;
read-only commands and curl with no credentials, in the session with Claude Code): the stack
`CREATE_COMPLETE` with its six resources and three outputs; the bucket's settings, policy and
four objects, the distribution's rules and the headers as recorded above; a second question
for `/`, `/style.css` and `/app.js` with the first answer's `ETag` answered 304 each. Nothing
was deployed, and none of the four items above was looked at: they stay open.

### 5.6 The assistant's first deployment (`docs/CONVERSATIONAL_PLAN.md` step c15, 2026-11-23)

The assistant added to `shared-calendar-api`, its key stored, and the page released again with
the panel, following section 3.2. Commit deployed: `949a048` (the step's brief and the close of
P1 on top of step c14), **pushed to `origin/main` before the deployment**. Who did what: the
operator ran the push, both deployments, both smoke tests, the key's script and everything at
the page; the session with Claude Code ran the gate and read-only `aws` commands and curl
without credentials, saw no password, no token and never the key.

- **Before, on Anthropic's side (operator):** P1 closed (`docs/CONVERSATIONAL_ARCHITECTURE.md`
  section 10.2); the workspace `shared-calendar`, its monthly spend limit of 10 USD, one key
  scoped to it.
- **The change set, worked out beforehand** (session): the template of the deployed commit
  `4e22058` against HEAD's differs by 23 blocks added (the two parameters, the table, the two
  policies, six functions with their roles and log groups) and nothing else but the
  template's description. Expected: 27 Add (with the six permissions SAM makes for the
  routes), Modify with replacement `False` on `HttpApi` and possibly on existing functions,
  code only, no Remove, no Replace. The key's script refused the stack before the deployment
  ("no assistant yet"), read-only.
- **The gate:** root `DYNAMODB_PORT=8002 npm run verify` PASSED on the clean tree at 13:13 UTC.
- **Deployment of the API**, `npm run deploy -w backend`, no argument. **Change set: 27 Add, 25
  Modify, all with replacement `False`, no Remove, no Replace**, read back by the session with
  `describe-change-set` before the operator's `y`: the Adds as expected; the Modifies `HttpApi`
  and the 24 existing functions but the authorizer, code only. Parameters: the six, with
  `AssistantModel` and `AssistantDailyMessageLimit` new. `UPDATE_COMPLETE` at 13:17 UTC.
- **After the deployment** (session, read-only): 145 resources; parameters `claude-sonnet-5-5`
  and 30 from `backend/samconfig.toml`, the other four unchanged, `AlertEmail` still set; the
  outputs unchanged. The six functions `Active`, `arm64`, `nodejs22.x`, 256 MB; 29 s for
  `sendAssistantMessage`, `continueAssistant` and `confirmProposal`, 10 s for the other three;
  in their environment `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL`, `ASSISTANT_EFFORT` and
  `ASSISTANT_BUDGET_MEMORY_SECONDS` empty, `ANTHROPIC_KEY_PARAMETER`
  `/shared-calendar-api/anthropic-api-key`. The three roles that read the key: one statement
  each, `ssm:GetParameter` on that parameter alone, no `kms:Decrypt`. The table
  `shared-calendar-api-assistant`: `ACTIVE`, 8/6, time to live on `expiresAt`, deletion
  protection off by design (`docs/ARCHITECTURE.md` section 7). `POST /assistant/messages`
  without a token: 401.
- **Smoke test before the key**, 13:35 UTC (user `smoke-1795440844`): **25 PASS and the one
  expected FAIL**, `assistant: POST /assistant/messages -> 503 assistant_unavailable: no key yet,
  or Anthropic unavailable`. Its log line: `outcome` `language_unavailable`, `reason`
  `key_missing`, 796 ms. The 5xx alarm went to ALARM at 13:36 UTC and back to OK at 13:43.
- **The key**, `npm run assistant-key -w backend -- shared-calendar-api` by the operator:
  `SecureString` `/shared-calendar-api/anthropic-api-key`, version 1, standard tier, key
  `alias/aws/ssm`, 13:40 UTC (its description read by the session, never its value).
- **Smoke test after the key**, 13:42 UTC: **26 PASS**. The exchange in two steps: the message
  with a read of the settings (`tool_requests`, 4.0 s, of which 2.2 s the language question on
  a cold function), then `continue` with the answer (`text`, 2.8 s); 5 702 tokens written to
  Anthropic's cache by the first and read from it by the second. **P2 closed: no `kms:Decrypt`
  statement is needed**, the key is read with `ssm:GetParameter` alone.
- **The page released again**, from `main`: the gate again at 13:44 UTC (the first one's 30
  minutes had passed), `npm run deploy -w frontend -- --dry-run`, then the release, its four
  checks PASS (operator). The hosting's stack was not changed by it: its `LastUpdatedTime`
  stays 2026-11-22 13:10 UTC, an update made after section 5.5 and not recorded there. Then,
  with curl: `/` 200 and its `index.html` holds the panel; `/api/assistant/conversation` and
  `/api/assistant/messages` without a token 401 with the API's own answer.
- **At the deployed page, by the operator**, in an order of their own: readings, a proposal
  declined, a booking proposed to a throw-away User and confirmed with the button, then
  cancelled from the page, exchanges in English and in Italian, "Sign out" while an answer was
  awaited; all reported as working. What the logs show (session, fields only): 27 lines of the
  assistant's routes in the two hours, among them 2 proposals, 1 decline and 1 confirmation by
  the User, whose booking route answered `201 created` inside `confirmProposal`; the
  appointment, for 2026-11-30 10:00 `Europe/Rome`, booked at 14:11:36 UTC and cancelled at
  14:11:44. The calendar handlers run as tools answered 200 each (`GET /calendar` 4, `GET
  /calendar/appointments` 3, the types and the settings 1 each). The slowest step 6.0 s (3.3 s
  of it the language question), against the functions' 29 s and the distribution's 30 s. The
  throw-away User is deleted.
- **P7 seen:** the API's access log holds 30 requests of the assistant's routes in the two
  hours, the confirmation and the decline among them, which only the page sends: the
  distribution passes `/api/assistant/…` on.
- **No text in the logs:** Logs Insights over the six assistant log groups, 132 records
  scanned: 0 rows for a word the operator typed, 0 for the smoke test's sentence, 0 for `eyJ`
  (a token), 0 for the smoke test's note. The queries named fields only.
- **What else the calendar table holds**, read by item kind (session): the history of the
  smoke tests and of the walk as in section 2.1; two types, two weekly patterns, two booked
  appointments of 2026-11-23 and one account of the pool, all made on 2026-11-22, before this
  step, through the page.
- **Cost:** AWS month-to-date 0 USD, the budget `shared-calendar-api-monthly` at 0.0 of 1 USD;
  `aws ce get-cost-forecast` still answers `DataUnavailableException`. The account's tables
  provision 19 read and 17 write units, inside the free 25/25. **Anthropic: 0.10 USD spent this
  month** on the workspace (operator, in the Console), its limit 10 USD.
- **Not done:** the rotation of the key (section 3.2); the spending limit provoked (decided
  against, `docs/CONVERSATIONAL_ARCHITECTURE.md` section 6.1); nobody but the operator invited.

### 5.7 The change of one's own password (`docs/CHANGE_PASSWORD_PLAN.md` step p4, 2026-11-24)

No deployment of the API: the stack `shared-calendar-api` stayed as section 5.6 left it. The
smoke test ran against it with its new journey (section 2.2), then the page was released from
`main` with the screen "Password" and walked. Who did what: the operator ran the smoke test,
typing the admin password at its prompt, and walked the page by hand from a checklist; the session
with Claude Code ran the gate, the page's release, read-only `aws` commands and curl without
credentials, and saw no password and no token. The commits were not pushed before either run.

- **The smoke test**, `npm run smoke -w backend -- shared-calendar-api` at commit `dac4b02`,
  inside `script -q`: **33 PASS**, throw-away user `smoke-1795501431`. A first attempt stopped at
  the stack's read (`error: INVALID_REQUEST`, the AWS login of that terminal), before any check.
- **Finding F1 of `docs/CHANGE_PASSWORD_PLAN.md` proved:** a wrong current password refused with
  `NotAuthorizedException`, as `docs/ARCHITECTURE.md` section 6.9, row 2, says; the old password
  at the sign-in after the change too.
- **Finding F2 of the same plan proved:** the refresh token from before the change still valid
  after `ChangePassword` alone, `GlobalSignOut` answered, and that refresh token then refused with
  `NotAuthorizedException`.
- **The log search** of section 2.1, over the stack's 32 log groups, the last three hours, 114
  records: 0 rows for the note, for `eyJ` (a token), for `ChangePassword`, `GlobalSignOut` and
  `REFRESH_TOKEN`; a control search for the user's name matched 13 lines in 11 groups. The change
  makes no Lambda log.
- **The gate:** root `DYNAMODB_PORT=8002 npm run verify` PASSED on the clean tree at `bfbea46`.
- **The release**, `npm run deploy -w frontend` at `bfbea46`: SAM `No changes to deploy` for
  `shared-calendar-web`; the build `index.html` 35 268 bytes (6 407 gzipped), `style.css` 21 463
  (6 127), `app.js` 608 106 (137 090); the four uploads, `index.html` last; the invalidation of
  `/*` on `E2V5GRRPLMET12` waited for; the four checks PASS. Read back with curl: the page holds
  the screen's element, and the bundle hands the shell `skipGlobalSignOut` false.
- **The walk at the deployed page** (operator, by hand), two tabs with the Network panel: as the
  Administrator, "Password" last, after "Availability", the form empty with its hints (check 123
  of `docs/FRONTEND_WALK.md`), the password not changed; a throw-away User created on "Users".
  As that User: the screen (check 123); a wrong current password, `ChangePassword` 400, the
  sentence, the fields emptied, still signed in (check 126); the change, `ChangePassword` 200
  then `GlobalSignOut` 200, the login saying "Password changed." (check 127, with the sign-out
  the local stack skips); the old password refused (check 128); the new one signing in on
  `#/password` (check 129); the consoles with no password and no token (check 133). The second
  tab, signed in as the same User at 09:50 local, before the change: its refresh answered 400
  and the login appeared at 10:05, 15 minutes after its sign-in. The User deleted from the page
  at the end. Every check yes.
- **Cost:** one exchange of the smoke test with the assistant, about a US cent at Anthropic;
  nothing at AWS beyond the free allowances.

---

### 5.8 The capacity of a type (`docs/CAPACITY_PLAN.md` step u7, 2026-11-24)

The API deployed to `shared-calendar-api` and the page released to `shared-calendar-web`, from
`main`, with the capacity of a type (`docs/SHARED_CALENDAR_SPEC.md` decisions D24 to D31). Who
did what: the operator ran the API's deployment and the smoke test in a terminal inside
`script -q`, typed `y` and the admin password, and looked at the deployed page by hand from a
short list; the session ran the gates, the page's release, read-only `aws` commands and curl
without credentials, and saw no password and no token. When to deploy was the operator's choice;
nobody was told beforehand. The commits were not pushed before, during or after the release.

- **The smoke test locally first**, with its new capacity journey (section 2.3): 47 PASS and the
  2 SKIP of `GlobalSignOut`, 49 lines; a stop halfway cleaned up everything it had made.
- **The gate:** root `DYNAMODB_PORT=8002 npm run verify` PASSED on the clean tree at `e0e36f6`.
- **Deployment of the API**, `npm run deploy -w backend` at `e0e36f6`, no argument. On macOS
  `script` takes the file first and has no `-c`: `script -q /tmp/deploy.txt npm run deploy -w
  backend`. **Change set: 31 Modify, all with replacement `False`, no Add, no Remove, no
  Replace**, read back by the session with `describe-change-set` before the operator's `y`: the
  30 functions but the authorizer, `Code` their only change; `HttpApi`, all of whose details are
  its `Body`, "Dynamic", caused by a function's `Arn` (the API names the updated functions; their
  ARNs do not change). `UPDATE_COMPLETE` at 17:08 UTC. The mark of the assistant's instructions
  changed with this code, so every conversation in progress ended.
- **The smoke test**, `npm run smoke -w backend -- shared-calendar-api` at `e0e36f6`, inside
  `script -q`: **49 PASS**, throw-away user `smoke-1795540210`, the capacity journey on
  2027-01-13 03:00–04:00 (Europe/Rome).
- **The log search** of section 2.1, over the stack's 32 log groups from ten minutes before the
  run, 255 records: 0 rows for the note, for `eyJ` (a token), for the assistant's sentence, for
  `ChangePassword`, `GlobalSignOut`, `REFRESH_TOKEN` and for a non-empty `"password":"…"`; control
  searches for the user's name (27 lines in 12 groups) and for the capacity journey's names
  (12 lines in 6 groups) matched.
- **The gate again** on the clean tree at `3deee68` (the record of the API's deployment
  committed), then **the release**, `npm run deploy -w frontend`: SAM `No changes to deploy` for
  `shared-calendar-web`; the build `index.html` 37 665 bytes (6 770 gzipped), `style.css` 23 955
  (6 738), `app.js` 613 856 (138 924); the four uploads, `index.html` last; the invalidation of
  `/*` on `E2V5GRRPLMET12` waited for; the four checks PASS. Read back with curl: the served
  `app.js` is byte for byte the build.
- **The quick look at the deployed page** (operator, by hand, as the Administrator), five yes:
  the type `look-cap` created with capacity 2, the list saying "look-cap · 2 places"; the user
  `look-u7` created, its password shown once; an extra window 15:00–17:00 of `look-cap` on a free
  day of the next week saved; in the week, the slots 15:00 and 16:00 each saying "2 of 2 places
  left"; the window, the type and the user deleted. The walk of `docs/FRONTEND_WALK.md` section
  10 was not repeated at the deployed page, by the Product Owner's decision.
- **What stays**, by design: the smoke test's history (sections 2.1 and 2.3); of the quick look,
  the deleted user's `DELETEDUSER` marker. No type, window or user made for the release is left.
- **Cost:** AWS within the free tier; at Anthropic the smoke test's one exchange, about a US cent.

### 5.9 Times on 5-minute steps (`docs/SLOT_STEP_PLAN.md` step s6, 2026-11-25)

The API deployed to `shared-calendar-api` and the page released to `shared-calendar-web`, from
the branch `slot-5min`, not from `main`: its base holds no code of the mail work, which is on
`main` and must not reach the cloud before its own release (`docs/SLOT_STEP_PLAN.md` section 6).
Times on 5-minute steps (`docs/SHARED_CALENDAR_SPEC.md` decision D32). Who did what, as in 5.8:
the operator ran the API's deployment and the smoke test in a terminal inside `script -q`, typed
`y` and the admin password, and looked at the deployed page by hand from a short list; the
session ran the gates, the page's release, read-only `aws` commands and curl without
credentials, and saw no password and no token. Nothing was pushed.

- **The smoke test locally first**, with its three new lines (section 2.1): 50 PASS and the 2
  SKIP of `GlobalSignOut`, 52 lines.
- **The gate:** root `DYNAMODB_PORT=8002 npm run verify` PASSED on the clean tree at `259e0d6`.
- **Deployment of the API**, `npm run deploy -w backend` at `259e0d6`. A first attempt stopped
  before reaching AWS with `CreateOAuth2Token … authorization grant is invalid`: the terminal
  had no `AWS_PROFILE`, so SAM took the machine's default profile, whose sign-in had expired.
  Run again as `AWS_PROFILE=shared-calendar-admin script -q /tmp/deploy.txt npm run deploy -w
  backend` (section 1, item 3). **Change set: 31 Modify, all with replacement `False`, no Add,
  no Remove, no Replace**, read back with `describe-change-set` before the operator's `y`: 30
  functions with `Code` their only change, and `HttpApi`, its `Body` "Dynamic", as in 5.8.
  `UPDATE_COMPLETE` at 14:24 UTC. The mark of the assistant's instructions changed with this
  code, so every conversation in progress ended.
- **The smoke test**, `npm run smoke -w backend -- shared-calendar-api` at `259e0d6`, inside
  `script -q`: **52 PASS**, throw-away user `smoke-1795616753`, the calendar journey on
  2027-01-14 (Europe/Rome), with 03:10–03:35 booked and cancelled by the Administrator and
  03:07 refused, nothing written.
- **The log search** of section 2.1, over the stack's 32 log groups from ten minutes before the
  run, read as raw events with `aws logs filter-log-events` (Logs Insights had not indexed the
  run yet and scanned 0 records), 237 events in 18 groups: 0 for the note, for `eyJ`, for
  `ChangePassword`, `GlobalSignOut` and `REFRESH_TOKEN`, for `"password"` and for the
  assistant's sentence; the control search for the user's name matched 29 events in 12 groups.
- **The gate again** on the same clean tree at `259e0d6`, then **the release**,
  `npm run deploy -w frontend`: SAM `No changes to deploy` for `shared-calendar-web`; the build
  `index.html` 40 835 bytes (6 991 gzipped), `style.css` 24 998 (7 089), `app.js` 615 263
  (139 593); the four uploads, `index.html` last; the invalidation of `/*` on `E2V5GRRPLMET12`
  waited for; the four checks PASS. Read back with curl: the served `app.js` is byte for byte
  the build.
- **The quick look at the deployed page** (operator, by hand, as the Administrator and as a
  User), seven yes: the type `look-step` and the user `look-user` created; a window 09:05–11:00
  of `look-step` saved under "This day only" on 2026-12-03, each time list showing its whole
  value; that day offering the User one slot, 10:00; the book dialog, Start 10:10 setting End
  11:10 and End changed to 10:15 leaving Start alone, booked for `look-user`; the 10:10–10:15
  block short and readable; the appointment cancelled; the window, the user and the type
  deleted. A first try with the windows 09:05–10:05 and 11:10–12:00 offered the User no slot,
  as `docs/SHARED_CALENDAR_SPEC.md` R-SLOT-01 says (no whole local hour fits in either); the
  Product Owner then asked for a new rule, a User's hour starting on any 5-minute step, which
  is planned apart and not part of this release.
- **No way back without care.** Once a window at 09:05 or an appointment at 10:10 is stored, the
  API of `v2.3.0` still reads it, but its page cannot show that time in its lists. Before any
  roll-back to `v2.3.0`, look for times off the quarter hour first: patterns, date overrides
  and one-off windows whose `start` or `end` is not on 00, 15, 30 or 45, and booked
  appointments whose start or end is not; while there are none, the roll-back is safe. The
  smoke test's own 03:10–03:35 is cancelled and needs no care.
- **What stays**, by design: the smoke test's history (sections 2.1 and 2.3, two cancelled
  appointments of its calendar journey); of the quick look, the deleted user's `DELETEDUSER`
  marker and the cancelled 10:10–10:15.
- **Cost:** AWS within the free tier; at Anthropic the smoke test's one exchange, about a US
  cent, and the paid evaluation before the deployment, 46.59 US cents (`docs/SLOT_STEP_PLAN.md`
  step s6).

### 5.10 Windows of whole hours (`docs/WINDOW_HOURS_PLAN.md` step w5, 2026-11-25)

A window lasts a whole number of hours, and a User's slots are counted from the window's start
(`docs/SHARED_CALENDAR_SPEC.md` decision D33). The API of this release refuses to save a window
that is not whole hours, so every such window still stored is deleted (or changed to whole hours)
**before** the API is deployed (`docs/WINDOW_HOURS_PLAN.md` decisions Q3, Q5 and Q7).

**The check, read-only.** It reads the stack's `calendar` table straight, so it needs no token and
sees every pattern, ended or not, and the date overrides and one-off windows from today. It prints
one line per window whose start and end minutes differ (`24:00` counting as `00`), with the type's
name, or `none`. Run it in a terminal set up as section 1 says (`AWS_PROFILE` set):

```bash
T=shared-calendar-api-calendar
R=eu-north-1
TODAY=$(TZ=Europe/Rome date +%F)
q() { aws dynamodb query --region "$R" --table-name "$T" --output json --key-condition-expression "$1" --expression-attribute-values "$2"; }
{
  echo '{"types":'; q "PK = :p" '{":p":{"S":"TYPE"}}'
  echo ',"pattern":'; q "PK = :p" '{":p":{"S":"PATTERN"}}'
  echo ',"override":'; q "PK = :p AND SK >= :d" "{\":p\":{\"S\":\"OVERRIDE\"},\":d\":{\"S\":\"$TODAY\"}}"
  echo ',"window":'; q "PK = :p AND SK >= :d" "{\":p\":{\"S\":\"WINDOW\"},\":d\":{\"S\":\"$TODAY\"}}"
  echo '}'
} | node -e '
let s = ""; process.stdin.on("data", (c) => (s += c)).on("end", () => {
  const all = JSON.parse(s);
  const v = (x) => (x === undefined || x.NULL ? null : x.S ?? x.N);
  const names = new Map(all.types.Items.map((i) => [v(i.SK), v(i.name)]));
  const type = (i) => `${names.get(v(i.typeId)) ?? "unknown type"} (${v(i.typeId)})`;
  // Whole hours: the same minutes, 24:00 counting as 00 (docs/SHARED_CALENDAR_SPEC.md decision D33).
  const minute = (t) => (t === "24:00" ? "00" : t.slice(3, 5));
  const bad = (w) => minute(v(w.start)) !== minute(v(w.end));
  const days = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const out = [];
  for (const i of all.pattern.Items) if (bad(i)) out.push(`pattern ${v(i.SK)}: ${days[v(i.weekday)]} ${v(i.start)}-${v(i.end)}, ${type(i)}, valid ${v(i.validFrom)} to ${v(i.validUntil) ?? "no end"}`);
  for (const i of all.override.Items) for (const w of i.windows.L.map((x) => x.M)) if (bad(w)) out.push(`this day only ${v(i.SK)}: ${v(w.start)}-${v(w.end)}, ${type(w)}`);
  for (const i of all.window.Items) if (bad(i)) out.push(`extra window ${v(i.SK).split("#")[1]}: ${v(i.date)} ${v(i.start)}-${v(i.end)}, ${type(i)}`);
  console.log(`read: ${all.pattern.Items.length} patterns, ${all.override.Items.length} dates with their own windows, ${all.window.Items.length} extra windows (from today)`);
  console.log(out.length ? out.join("\n") : "none");
});'
```

A window listed is deleted by the Administrator on the page ("Availability": a pattern's row
"Delete"; a date's "This day only" or "Extra windows"). A delete refused with `409
availability_conflict` holds a booked appointment: change the window to whole hours that keep it,
or move the appointment first (`docs/WINDOW_HOURS_PLAN.md` F6). Then run the check again: it must
print `none`.

- **The first run**, at `e302668`: 3 patterns, 1 date with its own windows and 3
  one-off windows read; two listed, neither holding a booked appointment: the pattern Monday
  13:00–14:45 of `piscina`, valid from 2026-11-22 with no end, and the one-off window 2026-12-03
  11:10–12:00 of `look-step`, left by the quick look of section 5.9.
- **What the Product Owner did**, by hand on the page of `v2.4.0`: the pattern of `piscina`
  changed to Monday 13:00–15:00, so Mondays keep it, widened to two whole hours; the one-off
  window of `look-step` deleted.
- **The second run**: 3 patterns, 1 date with its own windows and 2 one-off windows read;
  `none`. Run once more just before the deploy, at `2dfd39c`: `none`.

**The release**, from the branch `slot-5min`, not from `main`, as in 5.9
(`docs/WINDOW_HOURS_PLAN.md` section 6). Who did what, as in 5.9: the operator changed the
windows on the page, ran the API's deployment and the smoke test in a terminal inside `script -q`,
typed `y` and the admin password, and looked at the deployed page by hand from a short list; the
session ran the check, the gates, the page's release, read-only `aws` commands and curl without
credentials, and saw no password and no token. Nothing was pushed.

- **The smoke test locally first**, with its new window and line (section 2.1): 51 PASS and the 2
  SKIP of `GlobalSignOut`, 53 lines.
- **The gate:** root `DYNAMODB_PORT=8002 npm run verify` PASSED on the clean tree at `2dfd39c`.
- **Deployment of the API**, `AWS_PROFILE=shared-calendar-admin script -q /tmp/deploy.txt npm run
  deploy -w backend` at `2dfd39c`. **Change set: 31 Modify, all with replacement `False`, no Add,
  no Remove, no Replace**, read back with `describe-change-set` before the operator's `y`: 30
  functions with `Code` their only change, and `HttpApi`, its `Body`, as in 5.9.
  `UPDATE_COMPLETE`. The mark of the assistant's instructions changed with this code, so every
  conversation in progress ended.
- **The smoke test**, `npm run smoke -w backend -- shared-calendar-api` at `2dfd39c`, inside
  `script -q`: **53 PASS**, throw-away user `smoke-1795635643`, the calendar journey on
  2027-01-14 (Europe/Rome), the window 03:05–03:50 refused `400 invalid_request` with nothing
  written, the window 03:05–04:05 and its slot 03:05 booked, listed and cancelled.
- **The log search** of section 2.1, over the stack's 32 log groups from ten minutes before the
  run, read as raw events with `aws logs filter-log-events`, 248 events in 18 groups: 0 for the
  note, for `eyJ`, for `ChangePassword`, `GlobalSignOut` and `REFRESH_TOKEN`, for `"password"`
  and for the assistant's sentence; the control search for the user's name matched 29 events in
  12 groups.
- **The release of the page**, `npm run deploy -w frontend` within the gate's 30 minutes: SAM
  `No changes to deploy` for `shared-calendar-web`; the build `index.html` 40 835 bytes (6 991
  gzipped), `style.css` 25 382 (7 197), `app.js` 616 291 (140 027); the four uploads,
  `index.html` last; the invalidation of `/*` on `E2V5GRRPLMET12` waited for; the four checks
  PASS. Read back with curl: the served `app.js` is byte for byte the build.
- **The quick look at the deployed page** (operator, by hand, as the Administrator and as a
  User), five yes: the type `look-hours` and the user `look-user` created; on 2026-12-13 an
  extra window 09:05–11:05 of `look-hours` saved, the end's minute list holding 05 alone;
  09:05–10:30 not possible to enter; as `look-user`, that Sunday offering 09:05–10:05 and
  10:05–11:05; the window, the user and the type deleted.
- **The way back** (`docs/WINDOW_HOURS_PLAN.md` F12). A roll-back to `v2.4.0` is possible at any
  time: its API accepts every window of whole hours, and its slots come back on the whole local
  hour, so a window 09:05–11:05 would offer a User one slot, 10:00, again. The windows changed
  or deleted before this release do not come back.
- **What stays**, by design: the smoke test's history (sections 2.1 and 2.3); of the quick look,
  the deleted user's `DELETEDUSER` marker. The types `look-step` and `look-cap` of the looks of
  5.8 and 5.9 are still in the calendar, with no window: they block nothing.
- **Cost:** AWS within the free tier; at Anthropic the smoke test's one exchange, about a US
  cent, and the paid evaluation before the deployment, 48.93 US cents
  (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 12.3).

### 5.11 E-mail (`docs/EMAIL_PLAN.md` steps m9 and m10, opened 2026-11-25)

**Stage `domain` (step m9).** The API at `e756e17` (`MailStage=domain`), on `main` after the merge
of `slot-5min`, pushed before the deploy. Who did what: the operator deleted the Users and did
the steps of section 3.3 on the page, at the DNS provider, in the mailbox and in the console, and
ran the two deploys and the smoke test in a terminal inside `script -q`, typing `y` and the admin
password; the session ran the regression and the gates, read-only `aws` commands, and, at the
operator's request in the session, the build and the change set at `on` with its deletion. The
session saw no password and no token.

- **The regression, on `b7c71c1`:** root `verify` PASSED (back end 2058 unit tests and 245
  journeys, shared 632, front end 3164); the front end's journeys, 101; the local smoke test, 62
  PASS and 3 SKIP; `docs/FRONTEND_WALK.md` at 1280 × 800 and 390 × 844, every check yes but one,
  check 209: after "Cancel" on "Choose your password" the password field had no keyboard, because
  it was given the focus while its form was still hidden. Fixed in `ab19f6e`, with a unit test.
  Section 7, a person's own look, was not walked.
- **Read-only, before:** the region, yes (section 3.3, check 1); `iam:CreateServiceLinkedRole`,
  `allowed` (check 2), the role itself not there yet.
- **The change set at `on`, never executed:** 76 changes, 36 Add and 40 Modify, every one
  Replacement `False`, no Remove. The pool Modify on `AdminCreateUserConfig`,
  `EmailConfiguration` and `Policies`, each `RequiresRecreation` `Never`; the tables, the
  Administrator and the pool's client unchanged. Deleted after reading.
- **The Users deleted** in the page of `v2.5.0`; the pool then held `admin` alone.
- **The deploy**, 2026-11-25 at 22:55 UTC, after `verify` PASSED at `e756e17`: 66 changes, 30 Add
  (the SES identity, its configuration set and bounce destination, the bounces' topic and its
  policy, the table `mail`, six functions with their roles, log groups and permissions) and 36
  Modify (31 functions, 4 roles, `HttpApi`), every one Replacement `False`, no Remove; the pool
  untouched at this stage. `UPDATE_COMPLETE`, `MailStage` `domain`, the outputs
  `MailDkimRecord1` to `3` added.
- **The smoke test in the cloud:** 62 PASS, no FAIL, no SKIP; its e-mail lines answered `503
  mail_unavailable`, nothing made.
- **The logs**, from the deploy on: 38 log groups, 259 events. The words of an error only in the
  five expected `503 mail_unavailable` of the smoke test (`createUser` 3, `resendInvitation` 1,
  `sendCalendarMail` 1); the access log's 5xx all `503` of those routes, no authorizer or
  integration error. Searched by field (`level`, `status`, `route`), never the whole message.
- **The page**, after `verify` PASSED again at `e756e17`: the hosting stack had no change, the four
  checks PASS, the served `app.js` byte for byte the built one.
- **The operator, 2026-11-26.** "My details" saved. The daily mail's hour could not be set: at
  `domain` its routes answer 503, as `docs/EMAIL_ARCHITECTURE.md` section 9.1 says, so section
  3.3 and the plan were corrected; it is set at `on`. The test User (`test-user cloud`): signed
  in, a password chosen; then the week said "The server cannot be reached" once, with no request
  of that User in the access log, and worked after a reload; no cause found, not seen again. The
  week, a booking, a cancellation, the assistant, and "E-mail…" ("E-mail is not available yet")
  as expected. A second test User: check 216 yes. Both kept for now.
- **DNS** at GoDaddy, the names without the domain: one of its two name servers had the four
  records at once, the other some minutes later. SES: the domain `SUCCESS`, DKIM `SUCCESS`,
  within the hour.
- **The bounces' topic:** its one e-mail subscription confirmed (read with
  `list-subscriptions-by-topic`, the address not printed).
- **The 5xx alarm** went to ALARM and back to OK by itself three times (2026-11-26 at about 05:34,
  10:27 and 10:45 UTC), each from the expected 503 of an e-mail route: the page's "Settings" and
  "E-mail…", and the operator's tries of `POST /users` (section 3.3).
- **Production access:** the form had no field for the use case; AWS answered at once asking for
  the details (the review `DENIED` meanwhile), and the operator replied in the support case
  (section 3.3). Waiting for AWS's answer.
- **Owed to step m10:** production access granted; the daily mail's hour; the two test Users
  deleted when no longer needed.
- **Cost:** AWS within the free tier; nothing at Anthropic but the smoke test's one exchange,
  about a US cent.

**Stage `on` in the sandbox (step m10, part A), 2026-11-28.** The API at `5a4456c`, on `main`,
pushed before each deploy; the page unchanged since step m9. Who did what as in step m9: the
operator verified the addresses, ran the three deploys and the three smoke tests inside `script
-q`, and looked at the page and the mails; the session ran `verify` before each deploy and
read-only `aws` commands, and printed no address.

- **Before:** the domain `SUCCESS`, DKIM `SUCCESS`; the account in the sandbox (200 mails a day,
  1 a second, the review `DENIED` while AWS's answer is pending); four address identities, each
  `SUCCESS`, the operator's own, the Administrator's (a `+admin` address of it) and the test
  Users'. `miri` asks for mail, `enri` is kept away from it.
- **Deploy 1, `MailStage=on`** (`e8884b2`), at 08:32 UTC after `verify` PASSED: 32 changes, 6 Add
  (the mailer, its role, log group and error alarm, the schedule and its role) and 26 Modify, no
  Remove, no Replacement; the pool Modify on `AdminCreateUserConfig`, `EmailConfiguration` and
  `Policies`, each `Never`. Then the pool sends with `DEVELOPER` through the configuration set,
  its invitation's subject set, temporary passwords valid 7 days.
- **Smoke test 1:** 64 PASS, 1 FAIL, the mail on demand: SES refused the mailer
  (`AccessDeniedException`, the call and Lambda's two retries) while both invitations arrived. A
  test User `simtest` with the simulator's address asked a mail on demand: `sent`. So SES in the
  sandbox checks the mailer's role against a verified recipient's identity (section 3.3, step 4).
  The mailer's error alarm went to ALARM at 08:40 UTC, and back to OK by itself at 09:42.
- **Deploy 2, the mailer's `identity/*`** (`d2817ab`, the Product Owner's decision): 9 changes, all
  Modify, one of them real (`MailerRole`'s policy), the others listed only for the ARNs they name.
- **Smoke test 2:** 64 PASS, 1 FAIL: the mail was `sent`, but the script read the CLI's per-page
  counts as two lines (`1` and `0`); and the mail's `.xlsx` did not open, every byte that is not
  text turned into the replacement character, as SES writes an attachment given no
  `ContentTransferEncoding` (`docs/EMAIL_PLAN.md` step m10).
- **Deploy 3, the attachments as base64 and the script's sum** (`5a4456c`): 8 changes, all Modify,
  one real (`MailerFunction`'s code).
- **Smoke test 3:** **65 PASS**, no FAIL, no SKIP; the mailer's line `sent` after 5 s; the Excel
  file 3161 bytes, as made, its sheet and headings read back, and opened by the operator.
- **The operator's look:** the invitation from `noreply@<domain>`, not in spam, replies to the
  alarm address; a throw-away User created in the page, its invitation, its resend, the first
  sign-in with the second password, a password chosen, `active`, deleted; "E-mail…" as the
  Administrator and as `miri`, each mail arrived, each file opened. The daily mail, its hour set
  to the next whole hour: the timer's run at 10:00 UTC `sent`, the mail arrived with its two
  files, both opened and correct.
- **The logs**, from the first deploy on: 38 log groups, the only lines of level `error` the
  mailer's three refusals of smoke test 1; the access log without a 5xx. The alarms OK; the 5xx
  alarm unchanged since 2026-11-26, so the e-mail routes no longer set it off.
- **Owed to part B:** production access; the mailer's role back to the domain's identity, deployed,
  the smoke test again; `simtest`, `miri` and `enri` deleted.
- **Cost:** a few dozen mails through SES, a fraction of a US cent; the smoke tests' exchanges at
  Anthropic, about three US cents.

**Out of the sandbox (step m10, part B), `v4.3.2`, 2026-12-03.** The API at `8d47678`, on `main`,
pushed before the deploy; the page unchanged. Who did what: the operator ran the deploy and the
smoke test inside `script -q`, invited the people and looked at the mails; the session ran
`npm run check`, read the recordings and ran read-only `aws` commands, and printed no address.

- **Before, read-only:** production access `true` (granted 2026-12-02, the support case); the new
  quota 50,000 mails in 24 hours at 14 a second; the domain and DKIM `SUCCESS`; eight address
  identities, each `SUCCESS`; the pool 3 accounts, 1 in `superuser`, all `CONFIRMED`.
- **The commit** `8d47678`: the mailer's `ses:SendEmail` on the domain's identity and the
  configuration set, the condition `ses:FromAddress` kept; `iam.test.ts` without the mailer's
  exception; the root `CLAUDE.md`'s IAM rule without it. `npm run check` PASSED.
- **The deploy**, after `verify` PASSED on `8d47678` (15 journey files, 144 tests in the last):
  15 changes, all Modify, no Add, no Remove, no Replacement; `MailerRole`'s `Policies` the one
  `Static` change, the other 14 `Dynamic` on ARNs that stay (section 3.3, part B, step 1);
  CloudFormation updated `MailerRole` alone, `UPDATE_COMPLETE` at 09:51 UTC. `aws iam
  get-role-policy` on it: the domain's identity and the configuration set, the condition.
- **The smoke test:** every line PASS (86), no FAIL; the mail on demand `sent` after 5 s with
  the address identities still there, so no `AccessDeniedException` out of the sandbox; the two
  closing mails in the super-user's mailbox, not in spam, each Excel file opening.
- **The people**, as counts: one person invited to two calendars, two mails received (Cognito's
  invitation, then "An invitation is waiting for you"), signed in; one test person removed from
  a calendar, the account kept for another; both test people's accounts kept, by the
  operator's choice. The
  pool after: 4 accounts, 1 in `superuser`, all `CONFIRMED`. The mailer's invitations since the
  deploy: 3, the smoke test's included, all `sent`.
- **The address identities:** all eight kept; the domain's untouched.
- **The privacy notice:** updated by the operator on 2026-12-01, outside the system.
- **The logs**, from the deploy on, by field: no line of level `error` or `warn` in any of the
  14 function log groups; the access log without a 5xx.
- **The alarms:** all six `OK`, none changed since 2026-12-01.
- **Cost:** a handful of mails through SES, a fraction of a US cent; the smoke test's exchange
  at Anthropic, about a US cent.
- Released as `v4.3.2`: the tag on this record's commit (`README.md` "Versions"). This closes
  section 5.11: e-mail is finished (`docs/EMAIL_PLAN.md`).

### 5.12 The languages, `v3.1.0` (`docs/MULTILANGUAGE_PLAN.md` phase B, items 8 and 9, 2026-11-28)

The API and the page at `744572b`, on the branch `multilanguage` (`main` at `ef6ddc4` merged
in); `main` and the cloud before it at `v3.0.0` (section 5.11). Released as `v3.1.0`: the tag
on the record's commit after `744572b`, `main` moved to that commit, both pushed (`README.md`
"Versions"). Who did what: the
operator ran the deploy, the smoke test and the page's release in a terminal inside `script -q`
(macOS: `script -q <file> <command>`), typing `y`, the admin password and their own address, and
looked at the page, the mails and the gap; the session ran `verify`, read-only `aws` commands
and the recordings by line, wrote the scratch script of the gap outside the repository, and saw
no password, token or address.

- **Before, read-only:** the app client with no `ReadAttributes` and no `WriteAttributes` (every
  standard attribute writable by a person's own token), `ExplicitAuthFlows`
  `ALLOW_USER_PASSWORD_AUTH` and `ALLOW_REFRESH_TOKEN_AUTH`; the pool's `LambdaConfig` empty, the
  invitation's subject the English one, sending `DEVELOPER`; the stack's `MailStage` `on`, no
  parameter and no output `DefaultLanguage`; SES in the sandbox (`ProductionAccessEnabled`
  false, 200 mails a day, 1 a second). As the documents say.
- **The gate:** root `DYNAMODB_PORT=8002 npm run verify` PASSED at `744572b` on a clean tree:
  2090 back-end unit tests, 673 shared, 3296 front end, 100 % line coverage, 249 back-end
  journeys. One stamp served both deploys.
- **The API's deploy**, 12:44 to 12:46 UTC: 58 changes, 4 Add (`InviteMessageFunction`, its role,
  log group and permission) and 54 Modify, every one Replacement `False`, every detail
  `RequiresRecreation` `Never`, no Remove. The pool Modify on `LambdaConfig`, the app client
  Modify on `WriteAttributes`; 37 functions for their code, the mailer's environment too
  (`DEFAULT_LANGUAGE`); 13 roles, `HttpApi` and the daily schedule only for the names they point
  at, none changed directly; the mailer's role with its `identity/*` of part A untouched. The
  tables, the Administrator, the SES identity and the configuration set not in the list. Read
  with `describe-change-set`: the terminal's table had lost the pool's and the client's rows
  (section 3.4). `UPDATE_COMPLETE`; after it, the client's write list `locale`, its id unchanged,
  the pool's `CustomMessage` the new function, the parameter and the output `DefaultLanguage`
  `it`.
- **The smoke test in the cloud:** **65 PASS**, no FAIL, no SKIP; the mailer's line `sent` after
  10 s. The invitation and its resend reached the operator's mailbox in Italian, from
  `noreply@<domain>`, not in spam. The invitation function's log: five lines, each
  `CustomMessage_AdminCreateUser`, `it`, `worded` (the smoke User and the capacity journey's two
  at the mailbox simulator, the operator's and its resend). No line of level `error` or `warn`
  in the 39 log groups; the access log without a 5xx, its seven 4xx the smoke test's expected
  refusals.
- **The page**, at 12:57 UTC on the same stamp: the hosting stack had no change, the four checks
  PASS, the served `app.js` byte for byte the built one, holding the default language `it`.
  Right after, the page's name did not resolve on the operator's Mac for some minutes (curl:
  `Could not resolve host`, the CloudFront name too) while CloudFront answered 200 through a
  public resolver: a passing DNS failure on that machine, not the release.
- **The operator's look, all yes:** the sign-in screen with its list of languages, following the
  browser's; a throw-away User made in "Users", its invitation in Italian, the first sign-in with
  the temporary password, "Choose your password", the frame and "My details" in the page's
  language, the language changed and back and kept at the next sign-in, the User deleted; the
  assistant's panel, one message answered in the page's language.
- **The gap closed:** the scratch script, with the throw-away User's own access token:
  `UpdateUserAttributes` on `email` refused, `NotAuthorizedException`; on `locale` accepted;
  `GetUser` answering `locale`, the e-mail unchanged. CloudTrail shows the same, and the page's
  own writes of `locale` all accepted.
- **The Administrator:** signed in once, its account holds `locale` `it` (read with
  `admin-get-user`, that attribute only). Its "E-mail…" at 13:12 UTC answered `429
  mail_limit_reached`: the day's five mails on demand were spent by part A's look and the smoke
  tests. The mail opened was the smoke test's, sent while the account had no language, so in the
  default. **Owed:** the next daily mail, in the Administrator's language. The day's run had gone
  out at 10:00 UTC, before the deploy; the mailer's lines of kind `daily` since the deploy say
  `already_sent`, so the first mail in the Administrator's language is the next day's, and the
  release of `v3.1.0` did not wait for it.
- **The alarms:** the API's 5xx, the authorizer's and the mailer's errors all `OK`, unchanged
  since before the deploy; the new function has no alarm of its own.
- **Cost:** a handful of mails through SES and of calls of the new function, nothing measurable;
  the smoke test's and the panel's exchanges at Anthropic, about two US cents.

### 5.13 Several calendars, `v4.0.0` (`docs/MULTI_CALENDAR_PLAN.md` section 5, 2026-11-30)

The API and the page at `8540b88`, on the branch `multi-calendar`; `main` and the cloud before
it at `v3.1.0` (section 5.12), `main` unmoved, so item R1 merged nothing. Released as `v4.0.0`:
the tag on this record's commit, the branch merged into `main` (`README.md` "Versions"). The
release followed section 2.5, items R1 to R10a, in the brief `prompts/15-multi-calendar/cal-c05-release-v4.md`'s
four parts. Who did what: the operator ran every command that changes the cloud, the paid
evaluation and the deletion of the old items in a terminal inside `script -q`, typed every
address and password, and looked at the page and the mails; the session ran the local checks,
read-only `aws` commands and the recordings by line, and saw no password, token or address.

- **Part A, local** (`6015d2f`): the command `old-items` written and tried (section 2.5, step
  R10a); the four Italian doubts settled; the full regression of step R2 green; the walk of
  `docs/FRONTEND_WALK.md` at both widths, in English, in Italian and with `?padded`: no fault of
  the page, four checks corrected (v22).
- **Part B, the paid evaluation** (`8540b88`), on `claude-sonnet-5-5`, ceiling 2 dollars: the
  first run 85 of 90, 93.90 US cents, two answers on the wrong calendar, both read by hand and
  neither holding anything of a calendar the person is not in; the five failures played again
  alone, 11.23 cents. Fixed: two sentences of the instructions (a weekday with no week or date
  asks "every week or one date"; a change with no calendar named stays on the screen's) and
  three requests of the list. The second run 89 of 90, no wrong calendar, 92.42 cents; its one
  failure passed alone, 1.18 cents. **In all 1.99 US dollars**, against the 70 cents foreseen:
  two whole runs instead of one, each dearer than the last run's 69 requests.
- **Before, read-only:** the stack `UPDATE_COMPLETE` since 2026-11-28; SES in the sandbox (200
  a day, 1 a second), the domain and 8 addresses `SUCCESS`; the old calendar 315 items, among
  them 67 appointments, 1 booked still to come (its Excel backup in the operator's hands); the
  three alarms `OK`.
- **The gate:** root `DYNAMODB_PORT=8002 npm run verify` PASSED at `8540b88` on a clean tree:
  3071 back-end unit tests, 694 shared, 3710 front end, 100 % line coverage, 351 tests in
  the 6 journey files `verify` runs. One stamp served both deploys. The first `npm run deploy -w backend` stopped at
  once on an expired sign-in (`CreateOAuth2Token`, "The provided authorization grant is
  invalid"): nothing made; `aws sso login` again, and it went on.
- **The API's deploy**, the change set made at 14:14 UTC, the stack `UPDATE_COMPLETE` at 14:19:
  **59 Add, 82 Modify, 16 Remove**. The Removes the four old user functions with their roles,
  log groups and permissions, nothing else. The Adds the pool of people, its client, the group
  `superuser`, the 14 functions with their roles and log groups, 12 route permissions, the two
  alarms. **25 replacements, not the one section 2.5 foresaw**: `InviteMessagePermission` and
  the 24 permissions of the routes whose path moved (their `SourceArn` names the path); section
  2.5 is corrected. The old pool Modify on `LambdaConfig`, `RequiresRecreation` `Never`; no
  table, no SES resource listed. 49 functions after it.
- **The page**, at 14:24 UTC on the same stamp: the hosting stack had no change, `app.js`
  uploaded with the new client's id. Its four checks said `FAIL`, status `000`: `curl` could not
  reach the address from the operator's terminal, while the same four asked from the session's
  shell passed (the policy header exact, `/api/me` 401, an unknown route 404); a `curl` again
  from the operator's terminal answered 200. The sign-in screen asked for an e-mail address.
- **The super-user and the first calendar** (step R8): made by the operator; the
  Administrator's invitation arrived within seconds, not in spam; first sign-in, details,
  accepted.
- **The pool's facts** (step R9), read: the sign-in name `email`, case insensitive, deletion
  protection `ACTIVE`, the invitation function attached, sending `DEVELOPER`, self sign-up off,
  recovery by verified e-mail only; the client's write list `locale` alone.
- **The smoke test in the cloud:** **86 PASS**, no FAIL, no SKIP, in 130 s; the two lines of
  `GlobalSignOut` among them; both calendars gone from `GET /calendars` 8 s after their
  deletion, the six throw-away accounts gone from the pool; the mailer's line `sent` after
  10 s; the two closing mails in the super-user's mailbox.
- **The operator's look** (step R10), all yes: a second calendar and its Administrator, "Send
  again"; one person invited to both calendars, busy elsewhere seen from the other; "Forgot
  your password?" with its mail in Italian; the change of password and the sign-out
  everywhere; a mail on demand; the assistant asked in each calendar and outside any, nothing
  of the other calendar in its answers; a throw-away calendar deleted from the page, so a
  `DELETE` with a body passes the page's address, its closing mail received; the page on a
  phone. **The daily mail in Italian**, owed since section 5.12: not sent at the look's first
  hour (16:00 UTC, `not_the_hour`); at 17:00 UTC the starter ran and the mailer logged `daily`
  `sent`, `it`, and the operator received it with its two files.
- **The logs**, from the deploy to the end of the look, 49 log groups: no line of level
  `error` or `warn`, so no `account_not_ended`; the invitation function 11 lines
  `CustomMessage_AdminCreateUser` and 2 `CustomMessage_ForgotPassword`, all `it`, `worded`; the
  eraser 3 `erased`. The access log: 200, 201, 202, 204 and the smoke test's expected 400, 401,
  403, 404 and 409, no 5xx. Its `status` is text, which a numeric filter does not match
  (section 2.5, step R9, corrected).
- **The alarms**, after the look: all five `OK`, `EraserErrorsAlarm` and
  `DailyStarterErrorsAlarm` new since the deploy.
- **The old items** (step R10a), on the operator's word after steps R9 and R10: counted 316,
  the 315 of the table `calendar` read before the deploy, kind for kind, and the daily mail's
  old settings in `mail`; deleted, the total typed back; counted again, `total 0`. The new
  calendars' items the same before and after; the first calendar looked at again, whole.
- **Not repeated in the cloud:** a person's own token refused on `email` and `given_name`, and
  the sign-in in capitals (section 2.5, step R9); the client's write list was read instead.
- **Cost:** the evaluation 1.99 US dollars at Anthropic; the smoke test's and the look's
  exchanges with the assistant, a few cents; fewer than 20 mails through SES.
- **The old pool retired** (step R12), from `main` after the tag. The gate's `verify` failed
  twice first: once on the second run in the same tables (a journey's known weakness, section
  5.3), once on a stall of the local API; with fresh tables it passed at `37238a4`. Deploy 1
  (`62fcf6d`), at 17:33 UTC: one change, `UserPool` Modify on `DeletionProtection`,
  `RequiresRecreation` `Never`; the old pool `INACTIVE` after it, the pool of people `ACTIVE`.
  Deploy 2 (`37238a4`), at 18:11 UTC: six Removes (`UserPool`, `UserPoolClient`, `AdminGroup`,
  `UserGroup`, `AdminUser`, `AdminUserToGroup`), nothing else, no `FAILED` event; the
  parameter `AdminUsername` gone from the stack; the pool of people the account's only pool.
- **The smoke test after it**: the first run stopped after 7 lines PASS on the operator's
  machine (`getaddrinfo ENOTFOUND` at AWS's sign-in service, a passing DNS failure); it removed
  what it had made, both calendars gone 7 s later, their two accounts ended. The second run:
  **86 PASS**, no FAIL, no SKIP, in 119 s. After it, no line of level `error` or `warn` in the
  49 log groups, no 5xx in the access log, the five alarms `OK`.

### 5.14 The routes in eight functions, `v4.1.0` (`docs/FUNCTION_GROUPS_PLAN.md` step g6, 2026-12-01)

The API at `5b81b7e`, on the branch `lambda-permission-groups`; the cloud before it at
`v4.0.0` (section 5.13), `main` unmoved since the branch began. The page was not released: the
contract is the same, and the deployed page kept working unchanged. Released as `v4.1.0`: the
tag on this record's commit (`README.md` "Versions"). Who did what: the operator said yes to
each part, ran the smoke test in their own terminal (it asks for a super-user's password) and
looked at the page; the session ran the local checks, read the logs, made the change set
without executing it, checked it, executed it on the operator's yes, and saw no password,
token or address.

- **Part A, local** (step g6 part A of the plan): the 14 roles of the new template compared,
  by a throw-away script, with the unions of the roles of `v4.0.0`: exactly the same actions
  on the same resources. The full regression green: the root `verify` with every journey of
  both packages, the front end's 140, the whole walk of `docs/FRONTEND_WALK.md` but its
  section 6.6 (515 yes), `npm run smoke -w backend -- local`. The measures:
  `docs/FUNCTION_COUNT_OPTIONS.md` section 2.3.
- **Part B, before, read-only**, the 49 log groups and their 14 days, lost with the 42
  functions: no `account_not_ended` (section 7.3); 11 lines of level `error`, all before
  `v4.0.0` (8 `mail_unavailable`, 1 `language_unavailable` with `key_missing`, the mailer's 3
  `AccessDeniedException` of 2026-11-28 at SES), none since; the two queries of the cold start
  once more, `docs/FUNCTION_COUNT_OPTIONS.md` section 2.6.
- **The gate:** `DYNAMODB_PORT=8002 npm run verify -w backend` PASSED at `5b81b7e` on a clean
  tree: 3151 back-end unit tests, 694 shared, 363 in the journeys `verify` runs.
- **The change set**, made with `npm run deploy -w backend -- --no-execute-changeset` (the
  gate, the build and the change set in 41 s) and checked by a script against the plan's
  list: **60 Add** (6 functions, 6 roles, 6 log groups, 42 route permissions), **1 Modify**
  (`HttpApi`, replacement `False`), **168 Remove** (42 functions with their roles, log groups
  and permissions, none of `DeleteCalendar`, `ConfirmProposal`, `Authorizer`,
  `InviteMessage`, `Mailer`, `DailyStarter` or `Eraser`). No table, nothing of the pool, of
  SES, of the schedule or of the alarms listed. Executed with `aws cloudformation
  execute-change-set` on the operator's yes.
- **The deploy**, 16:43:16 to 16:45:32 UTC, **2 min 16 s**: the six functions made by
  16:44:04, `HttpApi` updated 16:44:06 to 16:44:10, the 42 permissions made 16:44:12 to
  16:44:21, the clean-up 16:44:25 to 16:45:31. So the routes pointed at their new functions
  **about 11 s before those could be invoked**, as `docs/FUNCTION_GROUPS_PLAN.md` finding F10
  foresaw; no request reached the API from 16:40 until 16:47:52, so nobody saw a `500`. After
  it: 114 resources, 13 functions, 14 roles, 14 log groups, 46 permissions.
- **The policy of `calendarWrite`** (`aws lambda get-policy`): 7 943 bytes for its 18
  statements, about 40 % of the limit of 20 KB; `read` 3 752 bytes for 9.
- **The operator's look** at the deployed page, then **the smoke test in the cloud: PASSED.**
  It first stopped at once with `cannot read stack`: the operator's terminal had no
  `AWS_PROFILE` (section 1, item 3).
- **The logs**, from the deploy to the end of the smoke test, the 13 log groups: no line of
  level `error`, no `AccessDenied`, no time-out, no runtime error; each function started cold
  once and then served warm (`read` 51 runs, `calendarWrite` 43, `accounts` 14, `me` 8,
  `mailStart` 6, `assistant` 4, `deleteCalendar` 4). `confirmProposal`, the weekly patterns,
  the overrides and the mail settings were not called; their roles are part A's unions. The
  access log: 200, 201, 202, 204 and the smoke test's expected 400, 403, 404 and 409, no 5xx.
- **The alarms**, after the smoke test: all five `OK`.
- **The way back**, not needed: `git checkout v4.0.0`, the gate, the deploy, and the 42
  functions come back; no table, account or mail setting is touched either way.

### 5.15 The GDPR changes, `v4.2.0` (`docs/GDPR_PLAN.md` step y6, 2026-12-01)

The API and the page at `8457025`, on the branch `gdpr`; the cloud before them at `v4.1.0`
(section 5.14), `main` unmoved since the branch began. The steps are section 2.6. Who did
what: the operator read the change set, executed it, ran the smoke test in their own terminal
and looked at the page; the session ran the local checks, read the change set with the
operator, released the page on the operator's word, and saw no password, token or address.

- **Y1.** `main` had not moved: nothing to merge.
- **Y2, the full regression**, green: the release's walk, `npm run walk -w frontend --
  release` (one check said no, 211, the walk's own fault: its End key scrolls the page now
  that the settings hold a part below the calendar's name; the right arrow in its place, the
  file walked again, 38 yes); `npm run smoke -w backend -- local`, 86 lines PASS; the root
  `verify` at `8457025` on a clean tree (3209 back-end unit tests, 706 shared, 3842 of the
  page, 368 in the journeys `verify` runs); the page's 144 journeys.
- **Y3, the change set**, read before it was executed: **8 Add** (`RetentionFunction`,
  `RetentionRole`, `RetentionLogGroup`, `RetentionSchedule`, `RetentionScheduleRole`,
  `RetentionErrorsAlarm`, and the permissions of the two routes of a calendar's privacy
  notice); **Modify**, every one with replacement `False`: the functions and their roles,
  `HttpApi`, `MessagesTable` (its time to live), `DailyMailSchedule` with its role, and
  `PeoplePool`, listed because it names the invitation function whose code changed;
  `InviteMessagePermission` `Conditional`, on the pool's unchanged address. No Remove, no
  replacement.
- **Y4 and Y5.** `npm run deploy -w backend` by the operator, then **the smoke test in the
  cloud: PASSED.**
- **Y6, the page**: a second `verify`, the first being 37 minutes old, then
  `npm run deploy -w frontend`: `No changes to deploy` for the hosting, the four files
  uploaded, the four checks `PASS`. From outside, with no credentials: the page holds the
  notice's part, and `GET /api/calendars/<calendarId>/privacy` answers `401`.

- **Y7, the operator's look** at the deployed page: fine.
- **Y8, the Hello World messages written before this release**: deleted by the operator with
  the commands of section 2.6, in a terminal with `AWS_PROFILE` set (without it the commands
  use the default profile and fail at its sign-in); the count of messages with no expiry is
  then `0`.
- **Y10.** Released as `v4.2.0`: the tag on this record's commit (`README.md` "Versions"),
  `gdpr` merged into `main`, both pushed with the tag.

**Open:** Y9, the retention's first run, at 03:15 UTC of 2026-12-02: its lines in the log
group `/aws/lambda/shared-calendar-api-retention` (section 7.6), `outcome` `done`.

### 5.16 The page on a phone, `v4.3.1` (`docs/PAGE_PHONE_PLAN.md` step p5, `docs/ASSISTANT_PHONE_PLAN.md` step a3, 2026-12-03)

The page alone, at `28a7a41` on `main`; the API unchanged since `v4.2.0` (section 5.15). Two
plans in one release: the assistant's panel on a phone (every field's text at 16 px, the panel
above the keyboard) and four changes to the page (one way to close the assistant, an eye beside
every password, the week opening on today, the top of the week staying while the hours scroll).
Who did what: the Product Owner looked at every step on their iPhone against the local stack,
gave the word for the release and looked at the deployed page; the session ran the checks and
the deploy, and saw no password, token or address.

- **The lane: full**, not fast: `frontend/tests/walk/levels.mjs`, the walk runner's, changed
  (a new view file needs its row there), so `npm run deploy -w frontend` asked for both stamps.
- **The release's walk**, `npm run walk -w frontend -- release`: 543 yes in 7 minutes; checks
  230 and 230a are the deployed page's only. Before it, the walk of the mail of two dates was
  mended: check 52 now waits for the mail it sends, which could arrive after the reset that
  follows the walk (`28a7a41`).
- **`DYNAMODB_PORT=8002 npm run verify`** at `28a7a41` on a clean tree: 3219 back-end unit
  tests, 706 shared, 368 in the journeys, 144 of the page's journeys, 3980 of the page's unit
  tests.
- **The deploy**: two first attempts stopped at reading the API's stack, before any change, the
  terminal having no `AWS_PROFILE` (section 1, item 3); the third, with it, `No changes to
  deploy` for the hosting, the files uploaded, the four checks `PASS`.
- **The Product Owner's look** at the deployed page on the iPhone: fine.
- Released as `v4.3.1`: the tag on this record's commit (`README.md` "Versions"), pushed with
  `main` and with `v4.3.0`, the fast lane's baseline, tagged before and not pushed until then.

### 5.17 An Anthropic API key per calendar, `v4.4.0` (`docs/CALENDAR_KEYS_PLAN.md` step ck11, 2026-12-05 to 2026-12-07)

The API at `5660313` and the page at `8c7f584`, on the branch `calendar-api-keys` (the commit
between them changed the smoke test and documents alone). A calendar may have the assistant
answer with an Anthropic key of its own, which its Administrator saves in "Settings"; a
super-user says whether it may use the platform's key; a failing key mails the calendar's
Administrator and the super-users at once. Who did what: the Product Owner agreed the cost of
the evaluation, typed the real Anthropic key into the local stack, ran the smoke test against
the stack with a super-user's password, set the switch of each calendar and looked at the
deployed page; the session ran the checks and the deploys, and saw no password, token or key.

- **The evaluation with the real model** (`npm run assistant:eval -w backend`): 94 of 94
  passed on `claude-sonnet-5-5` at effort low, the wrong calendar chosen in none, 222 steps,
  **97.32 US cents**; its 58 answers to read by hand went to the Product Owner.
- **`DYNAMODB_PORT=8002 npm run verify`** of both packages at `5660313`, then of the back end
  again at `8c7f584`: passed, the journeys included.
- **The release's walk**: 576 yes, section 6.6 included, at `5660313` and again at `8c7f584`
  (the first try at `8c7f584` stalled in section 6.6, at `sam local`'s start of the API with
  warm containers, and was walked again whole). Checks 230 and 230a are the deployed page's.
- **The API's deploy**, `npm run deploy -w backend -- --no-execute-changeset`, its change set
  read, then run: two functions added (`AssistantKeyFunction`, `KeyAlertFunction`) with their
  roles and log groups, the others modified; no Remove, and no Replace of `PeoplePool`,
  `PeoplePoolClient` or a table.
- **The smoke test** against `shared-calendar-api`: its first run failed one check,
  `POST /assistant/messages -> 403 assistant_off`, since a calendar is created without the
  platform's key and the smoke test had not been given the checks of the keys. They were added
  (`8c7f584`, section 2.4, "Calendar A's keys"), and the second run passed, 90 lines, the
  real Anthropic refusing the made-up key.
- **The page's deploy**, `npm run deploy -w frontend`, full lane: `No changes to deploy` for
  the hosting, the files uploaded, the page's check passed.
- **The switch and the look** (steps 5 and 6 of the plan's ck11): the Product Owner set the
  switch of each calendar and looked at the deployed page, a real key saved, used and removed,
  and the mail of a failing key: as expected.
- Released as `v4.4.0`: the tag on this record's commit (`README.md` "Versions"), with the
  branch merged into `main`.

## 6. A person's password: what to tell them

Nobody can change another person's password: not an Administrator, not a super-user, not the
API, not the operator through the page (`docs/ARCHITECTURE.md` section 6.9). **No route sets a
password.** Nobody hands a person's password over either: Cognito makes the first one and
e-mails it (`docs/ARCHITECTURE.md` section 6.3). A person who forgot theirs sets a new one
alone, with a code Cognito e-mails to their address. A person is known by their e-mail address,
which is what they sign in with; there are no usernames.

**A new person** (`MailStage` must be `on`):

- A calendar's Administrator invites them in the page's "Users", by e-mail address (a
  super-user does the same for a calendar's Administrator, in "New calendar"). The page shows
  the address once more before sending: check it, since a wrong address that belongs to
  someone else would give them the account.
- The person receives an invitation from `noreply@<domain>`: the page's address, the e-mail
  address to sign in with, and a temporary password. Tell them to look in the spam folder too.
- At the first sign-in with it the page says "Choose your password": they type a password of
  their own twice, with the same hints as the screen "Password". Then "Your details" asks
  their first name, last name and postal address, and "Calendars" shows the invitation, to
  accept or decline. From then on "Users" shows them as accepted.
- The temporary password works for 7 days. Past that, or if the mail never came, the
  Administrator presses "Send again" (the person is still shown as invited): a new mail, with
  a new temporary password; the old one opens nothing. **A wrong address cannot be
  corrected**: the Administrator removes that row in "Users" and invites the right address. A
  person shown as accepted who says they never signed in: someone else did; remove them and
  invite the right address.
- A person who already has an account, from another calendar, gets no password: their mail
  says an invitation is waiting, and they sign in with the password they have.

**A person who knows their password** and wants another one, whoever they are:

- Sign in at the page, open "Password", and type the current password, then the new one
  twice. The hints under the fields say what the new one still misses (12 characters or
  more, an upper-case letter, a lower-case one, a digit, one of the symbols listed there; no
  space).
- After the change the page shows the login with "Password changed.": sign in with the new one.
- The change signs the person out everywhere. Another computer or phone where they were signed
  in asks them to sign in again at its next renewal of the session, within 15 minutes or so; a
  call it makes before then still works.
- If the page says the current password is not correct, nothing has changed. After several wrong
  attempts Cognito refuses for a while ("too many attempts"): wait, then try again.

**A person who forgot their password** (`docs/ARCHITECTURE.md` section 6.11; `MailStage` must
be `on`), whoever they are, a calendar's Administrator and a super-user included:

- On the sign-in page, "Forgot your password?": they type the address they sign in with and
  press "Send the code". The page answers the same sentence for every address, so that nobody
  learns from it who has an account: it never says "no such address".
- A mail from `noreply@<domain>` brings a code, in the person's language. Tell them to look in
  the spam folder too. The code works once and for one hour.
- They type the code and a new password twice (the same hints as "Password"), and "Save". The
  page shows the login with "Password changed. Sign in with your new password."
- "This code is not correct, or it has expired": they check it, or press "Send another code";
  only the last code sent works. After several attempts Cognito refuses for a while ("too many
  attempts"): wait, then try again.
- **No mail came.** The address has no account, or was typed wrong; or the person has never
  signed in, and then no code is sent: the Administrator presses "Send again" in "Users" (a
  super-user on "All calendars" for a calendar's Administrator), which sends a new temporary
  password. While SES keeps the account in its sandbox, a mail reaches verified addresses only
  (section 5.11).
- The new password signs nobody out. A person who fears that someone else is signed in as
  them changes the password once more in "Password", which signs out everywhere.
- A person who can no longer read the mailbox of their address has no way back in alone, and
  the address cannot be changed: a User is removed and invited at a new address by each of
  their calendars' Administrators (a removal cancels that calendar's future appointments,
  `docs/ARCHITECTURE.md` section 6.4); for a calendar's Administrator, who cannot be removed
  or replaced (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7.3), it is **to decide with the
  Product Owner when it happens**; a super-user's account the operator removes and makes
  again with `bootstrap-superuser` (section 7.1).

---

## 7. Day to day with several calendars

Nothing of this section has been run against the cloud: it is written from the code and from
the local stack, and the first time each is needed, what was seen is written here.

### 7.1 A super-user made, and removed

**Made** with `npm run bootstrap-superuser -w backend -- shared-calendar-api`, in a terminal
set up as in section 1, item 3; it is the only way, and **it changes the cloud**. It asks for
the e-mail address to sign in with (made small letters), then for a password, hidden, twice
(12 characters or more, an upper-case letter, a lower-case one, a digit, a symbol). It
creates the account without any invitation, puts it in the group `superuser` and sets the
password as permanent; when a step fails after the creation it deletes the account again. It
refuses an address that has an account already and changes nothing then: a person who is a
User or an Administrator somewhere cannot be made a super-user at the same address. Run it
once per super-user. `docs/COMMANDS.md` section 6 has the rest.

Before making one, while SES keeps the account in its sandbox: **verify the address at SES**
(section 3.3). Every deleted calendar mails every super-user, and one address that SES refuses
makes that calendar's closing run fail (section 7.2).

A super-user has every power on every calendar, sees every calendar's people and
appointments, and is the only one who creates and deletes calendars. Keep them few.

**Removed** by the operator at Cognito: there is no route and no script, on purpose (the API
can never create a super-user or delete one). In a terminal set up as in section 1, item 3;
**these commands change the cloud**. The steps mirror what the script did, backwards:

1. The pool's id, read-only:

   ```bash
   pool=$(aws cloudformation describe-stacks --stack-name shared-calendar-api --region eu-north-1 \
     --query "Stacks[0].Outputs[?OutputKey=='UserPoolId'].OutputValue" --output text)
   ```

2. Who is a super-user today, read-only. It prints each account's identifier and state, no
   address:

   ```bash
   aws cognito-idp list-users-in-group --user-pool-id "$pool" --group-name superuser --region eu-north-1 \
     --query 'Users[].[Username,UserStatus,UserCreateDate]' --output text
   ```

   **Never remove the last one**: with none, nobody can create or delete a calendar, and a
   calendar with no accepted Administrator could not be deleted at all (section 7.2). Make the
   new super-user first, then remove the old.
3. Find the account to remove by its address, which you type (it is an argument, shown by
   `ps` on this machine for a moment and kept in the shell's history: clear that line after).
   The answer is its identifier:

   ```bash
   aws cognito-idp admin-get-user --user-pool-id "$pool" --username <address> --region eu-north-1 \
     --query Username --output text
   ```

   Check that the identifier is in the list of step 2.
4. Sign the account out everywhere, then delete it, by the identifier:

   ```bash
   aws cognito-idp admin-user-global-sign-out --user-pool-id "$pool" --username <identifier> --region eu-north-1
   aws cognito-idp admin-delete-user --user-pool-id "$pool" --username <identifier> --region eu-north-1
   ```

   The sign-out ends the sessions' renewal; an access token already given still works until
   it expires, within the hour at most. Delete the account: do not only take it out of the
   group (`admin-remove-user-from-group`), which would leave an account with a password, no
   calendar and no way to be invited, since its address would be taken.
5. Step 2 again: the identifier is gone.

The same in the Cognito console, region Europe (Stockholm): the pool of that id, "Groups",
`superuser`, the member; then "Users", the account, "Disable user access", "Delete user".

**What removing means:**

- The removed person can no longer sign in. Nothing of any calendar changes: a super-user
  holds no link, books nothing in their own name, and the appointments a super-user booked
  for Users stay as they are.
- **The closing mails** of calendars deleted from now on no longer go to that address; a
  calendar that is `deleting` at this very moment and has not sent its mails yet sends them to
  the super-users left.
- The assistant's conversation of that account expires by itself within two days.
- A person who should stop being a super-user and become a User or an Administrator: remove
  the account as above, then have them invited at the same address, which makes a new
  account.

### 7.2 A deletion that is stuck: a calendar left `deleting`

Deleting a calendar is three things in a row, each started by the one before, in the
background: the route marks the calendar `deleting` and answers at once; the mailer sends the
closing mail, the last backup, to the calendar's Administrator (if they accepted) and to
every super-user; the eraser deletes everything the calendar held and ends the accounts left
with no calendar. Normally the calendar is gone within seconds or minutes. From the moment it
is marked, the calendar answers "does not exist" to everybody, a super-user included, so a
stuck deletion harms nobody's data: but the calendar's name stays taken, and what it held is
still in the tables.

**How to see it.** In the page, as a super-user: "All calendars" shows the calendar as
"being deleted", and it offers "Delete again" alone. Through the API: `GET /calendars`, the
calendar with the state `deleting`. One that stays so for more than a few minutes is stuck.
The smoke test says it too (`CLEANUP FAILED: a calendar of … is still listed`, section 2.4).

**What to read**, in this order, by field, never the whole message:

1. **The mailer's line of the closing mail**, log group `/aws/lambda/shared-calendar-api-mailer`,
   from the hour of the deletion:

   ```
   fields @timestamp, level, kind, calendarId, outcome, reason, mailCount, alreadyMailedCount, durationMs
   | filter kind = "closing"
   | sort @timestamp desc
   ```

   | `outcome` | What happened | What to do |
   |---|---|---|
   | `sent` | every mail was handed to SES and the eraser was started | the mailer is not the fault: read the eraser's line |
   | `already_sent` | a "Delete again": no second mail, the eraser started again | the same |
   | `error`, `reason` `NoRecipientError` | **the closing mail has nobody to go to**: the calendar's Administrator never accepted (or their account is gone) **and the pool holds no super-user account**. Nothing is erased without a backup sent | make a super-user (section 7.1), at an address verified at SES; then "Delete again" |
   | `error`, another `reason` | SES refused a mail (`MessageRejected` or `AccessDeniedException`: in the sandbox, a recipient whose address is not verified at SES, section 3.3), or the configuration is broken (`MailerSetupError`: the stack has no eraser to start) | verify the address at SES, or remove the super-user who should not get mail (section 7.1); then "Delete again". The people already mailed are remembered on the calendar and are not mailed twice |
   | `no_calendar` | the calendar is gone, or was never `deleting` | nothing: look at the list again |
   | no line at all | the mailer was not started: the route's own line, log group `…-deleteCalendar`, has a warning | "Delete again" |

   Lambda tries a failed closing run twice more by itself, minutes apart; the mailer's alarm,
   `shared-calendar-api`'s `MailerErrorsAlarm`, e-mails `AlertEmail` and turns OK by itself an
   hour after the last failure.
2. **The eraser's line**, log group `/aws/lambda/shared-calendar-api-eraser`:

   ```
   fields @timestamp, level, calendarId, outcome, reason, passes, accountsEnded, accountsNotEnded, durationMs
   | sort @timestamp desc
   ```

   | `outcome` | What happened | What to do |
   |---|---|---|
   | `erased` | the calendar is gone | nothing; `accountsNotEnded` above 0 is section 7.3 |
   | `error`, with a `reason` | it failed or ran out of time (`OutOfTimeError`: a very large calendar): what it deleted stays deleted, the calendar is still `deleting` | Lambda runs it twice more; if the calendar is still there after some minutes, "Delete again". Each run goes on where the last stopped |
   | `no_calendar` (a warning) | another run finished first | nothing |
   | `not_deleting` (an error) | it was started for a calendar that is not being deleted, and deleted nothing | nothing to repair: write it in section 5, it should not happen |
   | `account_not_ended` (a warning, its own line, with `userId`) | one account could not be ended; the erasing went on | section 7.3 |

   **`EraserErrorsAlarm`** e-mails `AlertEmail` when a run of the eraser failed at least once
   in an hour ("The eraser of a deleted calendar failed at least once in an hour"), and turns
   OK by itself an hour after the last failure. One alarm with the calendar gone from the
   list afterwards needs nothing: a retry finished the work.

**The fix: start the deletion again.** In the page, as a super-user, "All calendars", the
calendar, **"Delete again"** (no name to type; the page says that no second e-mail is sent).
Or the same request as the first, with a super-user's token:
`DELETE /calendars/{calendarId}` with the body `{"name": "<the calendar's name>"}`: `202`. It
sends the closing mail only to those who have not had it, and starts the eraser again. It can
be repeated as often as needed and never deletes anything else. `503 mail_unavailable`: the
stack is not at `MailStage` `on`, and no deletion can go on until it is.

**Do not delete the calendar's items by hand** in the DynamoDB console: the eraser also frees
each person's booked times and ends the accounts, in an order that can be started again; a
hand that deletes the calendar's own item first leaves the rest unreachable.

### 7.3 The warning `account_not_ended`: an account left with no calendar

When a person's last link to a calendar goes (they are removed, they leave, their calendar is
deleted, or an invitation's link could not be written after the account was made), the code
ends their account: a sign-out everywhere, then the deletion. When Cognito refuses one of the
two, the request still succeeds and the function logs a warning, `outcome`
`account_not_ended`, with the error's name in `reason` and the account's identifier in a
field that depends on the function (the table below). No alarm rings for it. What is left is an account that can sign in, sees "You have
no calendar yet", and **whose address cannot be invited as a new person** (it gets the
mailer's invitation, which is fine: the account works again once it accepts). So it is
untidy, not dangerous; and it is personal data kept for no reason.

**How to find them.** Logs Insights over the two log groups that can end an account,
`/aws/lambda/shared-calendar-api-accounts` (the routes that remove, leave, invite and create a
calendar) and `…-eraser`, the days since the last look:

```
fields @timestamp, @log, route, userId, removedId, invitedId, reason, calendarId
| filter outcome = "account_not_ended"
| sort @timestamp desc
```

| Where the line comes from | The account left is in | Mind |
|---|---|---|
| `…-eraser`; `…-accounts` with `route` `DELETE /me/calendars/{calendarId}` (a leaving) | `userId` | |
| `…-accounts` with `route` `DELETE /calendars/{calendarId}/users/{userId}` (a removal) | `removedId` | **not `userId`, which there is the Administrator who removed** |
| `…-accounts` with `route` `POST /calendars/{calendarId}/users` or `POST /calendars` (an invitation, a calendar's creation) | `invitedId` | `userId` is the inviter. This account was made for an invitation whose link or calendar was then not written; its owner has had Cognito's invitation, whose temporary password opens an account with nothing in it |

Logs are kept 14 days: look after every deletion of a calendar that reported
`accountsNotEnded` above 0, and at each release.

**How to remove one**, in a terminal set up as in section 1, item 3 (**it changes the
cloud**), `pool` as in section 7.1, step 1, `<identifier>` the account's, from the field the
table names:

1. That the account is still there, and is not a super-user's (read-only; neither prints an
   address):

   ```bash
   aws cognito-idp admin-get-user --user-pool-id "$pool" --username <identifier> --region eu-north-1 \
     --query '[Username,UserStatus]' --output text
   aws cognito-idp admin-list-groups-for-user --user-pool-id "$pool" --username <identifier> --region eu-north-1 \
     --query 'Groups[].GroupName' --output text
   ```

   `UserNotFoundException`: it is gone already (a later request ended it), nothing to do. The
   group `superuser`: stop, it is not an account to remove.
2. **That it still has no calendar**: the person may have been invited again since. In the
   DynamoDB console, table `shared-calendar-api-calendar`, "Explore items", Query, partition
   key `PERSON#<identifier>#LINK`: no item. With an item, the account is in use: leave it.
3. The two commands of section 7.1, step 4, with the identifier.

### 7.4 `DailyStarterErrorsAlarm`: a calendar's mail of the day not started

Every hour, at minute 0, a timer starts a small function, the starter of the daily mail. It
reads the list of the calendars and starts the mailer once for each calendar that is not being
deleted; each of those runs decides by itself whether this is its calendar's hour, and sends
its Administrator the day's mail. **`DailyStarterErrorsAlarm`** e-mails `AlertEmail` when the
starter failed at least once in an hour ("The starter of the daily mail failed at least once
in an hour"), and turns OK by itself an hour later.

What it means: in that hour the list could not be read, or the mailer could not be started
for one calendar or more. Lambda runs the starter twice more by itself; if those fail too,
**the calendars whose hour it was get no daily mail that day**. Nothing else is lost: the
appointments are in the table, and the next day's mail holds the same backup.

What to read: the log group `/aws/lambda/shared-calendar-api-dailyStarter`, the hour of the
alarm:

```
fields @timestamp, level, outcome, reason, reasons, calendarCount, startedCount, failedCount, durationMs
| sort @timestamp desc
```

`outcome` `started` with `failedCount` 0 in a later line of the same hour: a retry did it, and
nothing is owed. `outcome` `error` with counts: `failedCount` calendars were not started;
`reasons` names the errors (throttling, a missing permission after a deploy). `error` with a
`reason` and no count: the list of the calendars could not be read. The line names no
calendar; which calendars got their mail is in the mailer's lines of kind `daily`, one a
calendar and hour, with `calendarId` and `outcome` (`sent`, `not_the_hour`, `already_sent`,
`switched_off`, `no_recipient` for a calendar whose Administrator has not accepted yet, which
is a warning every day until they do).

A mailer's run that fails for one calendar is the mailer's own alarm, `MailerErrorsAlarm`,
and Lambda's retries of that run; it does not stop the other calendars.

The mail that was missed: section 7.5.

### 7.5 A calendar's daily mail by hand

**In the cloud there is no command for it**, on purpose: the mailer accepts a "now" only on
the local stack. Two ways, both in the page, as that calendar's Administrator or as a
super-user inside the calendar:

- **"E-mail…" in the week**, over the dates wanted: a mail on demand with the appointments of
  that range as an Excel file, to the asker's own address. It is the quick answer to "I did
  not get today's mail". Five a person and day.
- **The daily mail itself, at the next whole hour**: "Settings", "Daily e-mail", the hour set
  to the next whole hour, saved before minute 0; the mail goes to the calendar's
  Administrator with its two files; then the hour set back. It works once a local day for a
  calendar: when the day's mail already went (the mailer's line says `already_sent`), it is
  not sent again, and "E-mail…" is the way.

**On the local stack** (`docs/COMMANDS.md` section 3.5), with `local:up`, `local:api` and
`local:lambda` running:

- `DYNAMODB_PORT=8002 npm run mail:daily -w backend -- [<instant>]`: starts the starter once,
  as the timer does, for every local calendar; it takes no calendar. With an instant, a whole
  minute in UTC such as `2026-12-01T06:00:00.000Z`, the runs behave as if it were that
  moment, so a calendar whose hour is 7 in `Europe/Rome` gets its mail. To send one
  calendar's mail again the same day, delete that day's mark in the table `mail`.
- `DYNAMODB_PORT=8002 npm run mail:send -w backend -- calendar <email> <from> <to> <calendarId>`:
  one mail on demand of one calendar, to its Administrator's or a super-user's address, the
  dates as `YYYY-MM-DD`, the calendar by its identifier (left out, the first local
  calendar); `mine` in the place of `calendar` for a User's own. It counts nothing.

Both mails land in the fake mail, http://localhost:8025.

### 7.6 `RetentionErrorsAlarm`: the daily deletion of old appointments failed

**What runs.** Once a day, at 03:15 UTC, the function `retention` deletes in every active
calendar the appointments whose day is 24 months old and the calendar events written 60 days
ago (`docs/ARCHITECTURE.md` section 4, "Retention"). The alarm's mail arrives when a run
failed at least once in a day.

**Nothing is lost and nothing is urgent**: what a run did not delete, the next day's run
deletes. One alarm needs only a look; the same alarm several days in a row needs its cause
found.

1. Read the function's lines of the day, the log group `/aws/lambda/shared-calendar-api-retention`:

   ```
   aws logs tail /aws/lambda/shared-calendar-api-retention --since 1d --profile shared-calendar-admin --region eu-north-1
   ```

2. The run's last line has `outcome` `error`, `failedCount` and `reasons`, the names of the
   errors; a line `calendar_failed` names each calendar that failed, by its identifier, with
   what was deleted of it before the failure.

| `reasons` holds | What it means | What to do |
|---|---|---|
| `OutOfTimeError` | the run had more to delete than fits in 15 minutes | nothing: Lambda's two retries and the next days go on where it stopped |
| `ConcurrentUpdateError` | a calendar was being written at that moment, three times in a row | nothing: the next run deletes it |
| `ProvisionedThroughputExceededException` | the table's write capacity was used up | nothing once; if it returns daily, the deletion is larger than a day's capacity allows: tell the developer |
| anything else | a fault | tell the developer, with the lines |

**On the local stack** (`docs/COMMANDS.md` section 3.5): `DYNAMODB_PORT=8002 npm run
retention:run -w backend` runs it once and prints its answer.

### 7.7 An Administrator asks for a key of their own, or for the platform's key

Who pays a calendar's assistant is two things of the calendar
(`docs/CALENDAR_KEYS_ARCHITECTURE.md` section 3.2): **a key of its own**, which its
Administrator saves, and **whether it may use the platform's key**, which only a super-user
changes. Both are in the calendar's "Settings", part "Assistant". With neither, the calendar has
no assistant and its people see no panel there.

**"I want to use my own Anthropic account."** Tell the Administrator:

1. Make the key yourself, in the Anthropic Console (`console.anthropic.com`), in an account of
   your business: a workspace for the calendar, a key in it, and a monthly spend limit you
   choose. The bill is yours, from Anthropic.
2. **Read that account's data terms first**: how long Anthropic keeps requests, and whether the
   account shares them to improve models. Conversations of your calendar's people go to
   Anthropic under your account, and they can include what a person reads in their other
   calendars on the platform. The box you tick when saving says exactly this; write the date in
   your page of the register (`docs/GDPR_REGISTER.md` section 4).
3. In "Settings", part "Assistant": paste the key, tick the box, "Save the key". The page asks
   Anthropic at once: a key it refuses is not saved.
4. **Never send the key to anybody, the operator included.** The operator never asks for it and
   cannot read it back: the page shows its last four characters and the day it was saved.
5. If the key stops working (revoked, out of credit, at its spend limit), you receive a mail the
   same day, and so does the operator. "Replace" saves another; "Remove" deletes it.

**"May my calendar use the platform's key?"**, or the contrary. The operator decides: it is the
operator's money and the operator's Anthropic account. As a super-user: "All calendars", the
calendar, "Settings", part "Assistant", the box "May use the platform's key", "Save". "All
calendars" then says the calendar's state in its row. What to tell the Administrator:

| The calendar has | Its assistant |
|---|---|
| its own key, and may use the platform's | answers with its own key; if that key fails, with the platform's meanwhile |
| its own key only | answers with its own key; if it fails, the assistant stops until the key is mended |
| no key, and may use the platform's | answers with the platform's key, as every calendar did before |
| neither | is off: no panel on the calendar's screens |

Before turning the platform's key off for a calendar without a key of its own, tell its
Administrator: the assistant leaves that calendar at once, for all its people.

**What the operator never does**: type an Administrator's key anywhere, read it in Parameter
Store to "check" it, or run `npm run assistant-key`, which is the platform's key alone (section
3.2).

## 8. A data breach

A **breach of personal data** is any event in which data about people is seen, changed, lost
or deleted by someone or something that should not have: it need not be an attack
(Regulation (EU) 2016/679, article 4(12)). The clock of **72 hours** starts when the operator
becomes aware of it (article 33). Who holds what, and who answers for it:
`docs/GDPR_ANALYSIS.md` sections 3 and 4. Every breach is written in the log,
`docs/GDPR_REGISTER.md` section 6, also one that needs no notification.

### 8.1 The signs

| Sign | What it may mean |
|---|---|
| A person or an Administrator reports appointments, names or a mail they should not see | An error of the application, or an account used by someone else |
| A mail with an Excel file reached the wrong mailbox, or an Administrator's mailbox was read by others | The file holds names, addresses and notes |
| A password of a super-user or of an Administrator is known to someone else, or a sign-in the person did not make | That account reads a calendar's people, a super-user's every calendar |
| The AWS credentials of the profile `shared-calendar-admin`, or the machine that holds them, are lost or used by others | Everything is readable |
| The assistant's key is exposed (in a file, a message, a screen) | Requests in the operator's name to Anthropic; no stored data is readable with it |
| A mail from AWS about the account, an unexpected cost, a resource nobody made | The account may be used by others |
| Data deleted or changed with no request behind it | A fault or an intrusion |

An alarm of section 7 (an error, a mail not sent) is a fault, not a breach, unless its cause is
one of the above.

### 8.2 First, stop it

Only what applies. None of these deletes evidence.

- **An account used by someone else**: the person changes the password (section 6), which a
  forgotten-password reset also does. A super-user in doubt is removed and made again
  (section 7.1).
- **The AWS credentials**: sign in to IAM Identity Center, end the user's sessions and change
  its password and second factor (`docs/AWS_ACCOUNTS.md`).
- **The assistant's key**: make a new key at Anthropic, store it with
  `npm run assistant-key -w backend -- shared-calendar-api`, delete the old one at Anthropic
  (section 3.2).
- **An error of the application that shows data to the wrong person**: tell the developer at
  once. If it cannot be fixed within hours, the route's function can be stopped in the Lambda
  console (reserved concurrency 0), which answers its routes with an error until it is undone.

### 8.3 What to collect, and from where

**The function logs and the API's access log are kept 14 days**: collect them first.

| What | Where | Kept |
|---|---|---|
| Who called which route, when, from which IP address | The API's access log, log group `/aws/apigateway/shared-calendar-api-access` | 14 days |
| What each function did: the caller's identifier, the calendar, the outcome | The functions' log groups, `/aws/lambda/shared-calendar-api-<function>` | 14 days |
| Who did what in the AWS account: sign-ins, changes, reads of a parameter | CloudTrail, Event history | 90 days |
| Which mails were sent, to how many recipients | The mailer's log lines (`sesMessageId`); the SES console | 14 days |
| Which people and calendars are concerned | The super-user's "All calendars"; a calendar's "Users" | as long as they exist |

A log group saved to a file, before it expires:

```
aws logs tail /aws/lambda/shared-calendar-api-<function> --since 14d --profile shared-calendar-admin --region eu-north-1 > <file>
```

The logs hold identifiers, never a name or an address: a person is found from an identifier
in Cognito (section 7.3 shows how). The saved files are themselves personal data: kept
outside the repository, deleted when the case is closed.

Write down, as they become known: when it started and when it was found; what data (which of
`docs/GDPR_ANALYSIS.md` section 4); how many people, of which calendars; whether the data was
only readable or was read, changed or lost; what was done.

### 8.4 Whom to tell, and when

| Who | When | By whom | What |
|---|---|---|---|
| **The Administrators of the calendars concerned** | At once, without waiting to know everything (article 33(2)) | The operator | What happened, which of their people and data, what was done, what they should do |
| **The Garante per la protezione dei dati personali** | Within 72 hours of becoming aware, unless the breach is unlikely to put people at risk (article 33(1)); later than 72 hours only with the reasons for the delay | For the accounts, the operator. For a calendar's data, its Administrator, who is its controller; the operator gives them what section 8.3 collected | The nature of the breach, the kinds and numbers of people and of records, the likely consequences, the measures taken, a contact. Through the Garante's online procedure for breaches (its address is on www.garanteprivacy.it; check it when needed) |
| **The people concerned** | Without undue delay, when the risk to them is high (article 34) | The controller of the data: the operator for the accounts, the Administrator for a calendar | In plain words: what happened, what it may mean for them, what was done, what they can do, whom to ask |
| **The lawyer** | Before the notification to the Garante, time allowing | The operator | To judge the risk and read the notification |

**Is there a risk?** Roughly: no, when the data could not be read (a table deleted and
restored, an encrypted copy lost) or was already known to who saw it; yes, when names with
addresses, notes or appointments reached someone outside the calendar. In doubt, notify.

### 8.5 Afterwards

1. Write the line in `docs/GDPR_REGISTER.md` section 6, with why the Garante was told or
   not.
2. Fix the cause, and say in the same line what was changed.
3. Delete the saved logs once the case is closed.
