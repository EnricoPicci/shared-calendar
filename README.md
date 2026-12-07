# Shared Calendar

Shared calendars, serverless on AWS: several calendars in one installation, each with its own
Administrator, who publishes availability and invites its Users; Users book, cancel and change
appointments; a super-user creates the calendars and invites their Administrators. A person
signs in with their e-mail address and may be in several calendars. All can also work by
conversation, in
English or Italian, with an assistant built on Anthropic's Claude that proposes every change and
makes it only when the person confirms. The calendar is described in `docs/ARCHITECTURE.md`
(with `docs/SHARED_CALENDAR_SPEC.md`), the assistant in `docs/ARCHITECTURE.md` (with
`docs/CONVERSATIONAL_ARCHITECTURE.md`). Underneath, a Hello World route proves that the whole
chain works: a signed-in person calls `POST /hello` and gets a message back that is also stored
in a database. A person's role is per calendar, **Administrator** or **User**, by the invitation
they accepted; a **super-user** acts as the Administrator of every calendar
(`docs/MULTI_CALENDAR_ARCHITECTURE.md`).
The page, the mails, the Excel files, the invitation and the assistant speak English and
Italian: each person chooses on the sign-in screen and in "My details", and the installation
has a default language for the rest (`docs/MULTILANGUAGE_ARCHITECTURE.md`).
TypeScript on AWS Lambda behind an HTTP API, identities in Amazon Cognito, data in DynamoDB,
everything declared in one SAM template and fully testable on a laptop before anything reaches
the cloud.

The repository is a monorepo: the back end
in `backend/`, the code it shares with the browser front end (the API contract
and the rules of its values) in `shared/`, and in `frontend/` the front end: its services layer
(session store, login, token refresh, Hello World, the person and their calendars, the calendar,
the assistant, the change of one's password; `docs/FRONTEND_SERVICES.md`) and its pages
(`docs/FRONTEND_ARCHITECTURE.md`): the login, a person's calendars and details, the week
calendar, a User's appointments, the Administrator's settings, users and availability, the
super-user's list of every calendar, and the assistant's panel under every screen.
They run locally (see "The page, locally" below) and are deployed: the page is in use at the
address given under "The deployed stacks".

Where the full story is:

| Document | What it answers |
|---|---|
| `docs/ARCHITECTURE.md` | What was built and why: API contract, data model, security, local stack, deployment |
| `docs/IMPLEMENTATION_PLAN.md` | In which order it was built, with an acceptance check per step |
| `docs/RUNBOOK.md` | What the operator does: daily start, updating the API's stack, releasing the page, deploying from scratch; the record of every deployment; what to do in a data breach (section 8) |
| `docs/GDPR_ANALYSIS.md` | What the GDPR asks of the application and of who runs it, and how each point is met; the register of processing is `docs/GDPR_REGISTER.md`, the steps that built it `docs/GDPR_PLAN.md` |
| `docs/AWS_ACCOUNTS.md` | Which AWS identity to sign in with, and why |
| `docs/FOLDER_STRUCTURE.md` | The monorepo layout (back end, front end, shared): which folder holds what, and how the pieces are built |
| `docs/CONVERSATIONAL_ARCHITECTURE.md` | The assistant's design: its instructions, its tools, its evaluation with the real model, the alternatives; where it is merged into `docs/ARCHITECTURE.md`, the architecture wins |
| `docs/MULTI_CALENDAR_ARCHITECTURE.md` | Several calendars: the people, the invitations, the roles per calendar, the super-user, a calendar's life; merged into `docs/ARCHITECTURE.md`, which wins |
| `docs/MULTILANGUAGE_ARCHITECTURE.md` | The languages: where each text lives, how a person's language is chosen and kept, how a new language is added; merged into `docs/ARCHITECTURE.md`, which wins |
| `docs/FRONTEND_SERVICES.md` | The front end's services layer: the `SessionStore` and one service per remote call (login, refresh, logout, Hello World, the person, the calendars, a calendar's users, the calendar), in `frontend/src/services/` |
| `docs/FRONTEND_ARCHITECTURE.md` | The front end's pages: how a view is written, the logic between the services and the views, the shell; and how the page is hosted and deployed (its section 13) |
| `docs/FRONTEND_DEPLOY_PLAN.md` | In which order the hosting was built and deployed (steps 70 to 73; done, with a few checks at the deployed page still owed, listed in `docs/RUNBOOK.md` section 5.5) |
| `docs/FRONTEND_WALK.md` | The walk through every screen in a browser, by hand or by `npm run walk -w frontend`: whole before a release, the changed screens after a change |
| `docs/journeys/` | The integration journeys explained in simple words, one page per `describe` block (index in `docs/journeys/README.md`) |
| `docs/COMMANDS.md` | The complete list of commands, with the notes that go with each, and the local stack's quirks |
| `CLAUDE.md` | Working rules for Claude Code (one more per package: `backend/CLAUDE.md`, `frontend/CLAUDE.md`, `shared/CLAUDE.md`; path-scoped rules in `.claude/rules/`) |

## Prerequisites

| Tool | Version | Check |
|---|---|---|
| Node.js | 22 (pinned in `.nvmrc`; run `nvm use`) | `node -v` |
| npm | bundled with Node | `npm -v` |
| git, curl | any current | `git --version`, `curl --version` |
| Docker with the Compose v2 plugin | current | `docker info`, `docker compose version` |
| AWS SAM CLI | ≥ 1.171.0 (the monorepo build; `scripts/check-sam.sh` refuses older) | `sam --version` |
| AWS CLI v2 | current | `aws --version` |

The AWS CLI is needed locally too: the seed script creates the local tables, user pool and
people with it (against the emulators, with dummy credentials). No AWS account is needed until
you deploy.

**GitHub Codespaces only**, after every Codespace start: the legacy firewall drops traffic
between containers, and the authorizer then times out fetching the signing keys.

```bash
sudo iptables-legacy -I FORWARD -i br-+ -o br-+ -j ACCEPT
```

## The deployed stacks

Two stacks, in one region and one account: the API's and the page's. The page's is never part of
the API's: a release of the page changes nothing of the API.

The API's stack is `shared-calendar-api`, created on 2026-11-16 by `docs/IMPLEMENTATION_PLAN.md`
step 57. The old stack `hello-world-api`, which it replaced, was deleted on 2026-11-21
(`docs/IMPLEMENTATION_PLAN.md` step 58; the record is `docs/RUNBOOK.md` section 5.4): its
address and its ids no longer exist.

| | |
|---|---|
| Stack | `shared-calendar-api` |
| Region | `eu-north-1` (the only region the AWS organization allows for regional services) |
| API | `https://kk32tyn1s4.execute-api.eu-north-1.amazonaws.com` |
| User pool | `eu-north-1_mG58Opv7F` |
| App client | `3gisesgktkagt34c3lentr5dmd` |
| Tables | `shared-calendar-api-calendar`, `shared-calendar-api-hello-messages`, `shared-calendar-api-assistant` (the assistant's conversations) |
| CLI profile | `shared-calendar-admin` (IAM Identity Center) |

The three ids are not secrets; they come from `sam list stack-outputs --stack-name shared-calendar-api`.
To talk to the stack from the CLI: `export AWS_PROFILE=shared-calendar-admin`, and when the session
has expired `aws sso login --profile shared-calendar-admin --use-device-code` (`docs/AWS_ACCOUNTS.md`).

The page's stack is `shared-calendar-web`, created on 2026-11-21 by `docs/FRONTEND_DEPLOY_PLAN.md`
step 72: a private S3 bucket that holds the four built files, behind a CloudFront distribution
that also passes `/api/…` on to the API, so that a browser sees one address
(`docs/FRONTEND_ARCHITECTURE.md` section 13).

| | |
|---|---|
| Stack | `shared-calendar-web` (same region, same CLI profile) |
| **The page** (output `PageUrl`) | **https://dfhghsvimmgfm.cloudfront.net** |
| Bucket (output `BucketName`) | `shared-calendar-web-pagebucket-pmpsh2fgyi1j` (private: its own address answers 403) |
| Distribution (output `DistributionId`) | `E2V5GRRPLMET12` |

None of the three is a secret; they come from `sam list stack-outputs --stack-name shared-calendar-web`.
The address is the one AWS gave the distribution, and a new distribution would get a new one.

**Signing in at the page.** Open the address and give an e-mail address and its password. A
super-user is made by the operator ("The super-user" below) and creates each calendar on "All
calendars", naming its Administrator's address; the Administrator invites the Users on the
calendar's "Users" screen. An invited person gets an e-mail with a temporary password, chooses
their own at the first sign-in, types their name and postal address, and accepts the invitation
on "Calendars". The screens are those of the table under "The page, locally". A reload of the
page signs out; "Sign out" also tells Cognito to end the session.

What has been seen at the deployed page and what has not yet been looked at there is in
`docs/RUNBOOK.md` section 5.5 (the record of the first deployment, with its open items).

## Versions

Each git tag marks a state that was deployed: the last commit of its plan, whose code is the
code the stacks ran once that plan was released. A new feature that keeps every client working
takes the next minor version; the major version changes when a client would break.

| Tag | Commit | What it is | Deployment record |
|---|---|---|---|
| `v1.0.0` | `bb31a63` | The Hello World API: sign-in, roles, users created and deleted, on the old stack `hello-world-api`, deleted since | `docs/RUNBOOK.md` section 5.1 |
| `v2.0.0` | `31bed45` | The shared calendar and its page, the page first deployed as `shared-calendar-web` | `docs/RUNBOOK.md` section 5.5 |
| `v2.1.0` | `f29e732` | The assistant, a conversation about the calendar in English or Italian (`docs/CONVERSATIONAL_PLAN.md`) | `docs/RUNBOOK.md` section 5.6 |
| `v2.2.0` | `72215ae` | The change of one's own password (`docs/CHANGE_PASSWORD_PLAN.md`) | `docs/RUNBOOK.md` section 5.7 |
| `v2.3.0` | `a8b3a2b` | The capacity of a type, several people in one slot (`docs/CAPACITY_PLAN.md`) | `docs/RUNBOOK.md` section 5.8 |
| `v2.4.0` | the record's commit after `259e0d6`, whose code was deployed | Times on 5-minute steps (`docs/SLOT_STEP_PLAN.md`), released from the branch `slot-5min` | `docs/RUNBOOK.md` section 5.9 |
| `v2.5.0` | the record's commit after `2dfd39c`, whose code was deployed | Windows of whole hours (`docs/WINDOW_HOURS_PLAN.md`), released from the branch `slot-5min` | `docs/RUNBOOK.md` section 5.10 |
| `v3.0.0` | the record's commit after `5a4456c`, whose code was deployed | E-mail (`docs/EMAIL_PLAN.md`): the invitation with a temporary password, the mail on demand, the daily mail, the four facts of a person; `POST /users` answers no password, so a client that read it breaks | `docs/RUNBOOK.md` section 5.11 |
| `v3.1.0` | the record's commit after `744572b`, whose code was deployed | Several languages (`docs/MULTILANGUAGE_PLAN.md`): the page, the mails, the Excel files, the invitation and the assistant in English and Italian, a person's language kept in their account, the installation's language `DefaultLanguage`; nothing breaks an old client | `docs/RUNBOOK.md` section 5.12 |
| `v4.0.0` | the record's commit after `8540b88`, whose code was deployed | Several calendars (`docs/MULTI_CALENDAR_PLAN.md`): a pool of people who sign in with their e-mail address, each calendar with its Administrator, a super-user who creates and deletes calendars, "Forgot your password?"; every route of a calendar under `/calendars/{calendarId}/…` and a new pool, so every old client breaks. Nothing migrated, the old calendar's items deleted | `docs/RUNBOOK.md` section 5.13 |
| `v4.1.0` | the record's commit after `5b81b7e`, whose code was deployed | The 44 routes in eight functions, drawn by what an error could damage (`docs/FUNCTION_GROUPS_PLAN.md`): 13 functions and 14 roles instead of 49 and 50; the contract unchanged, so every client keeps working | `docs/RUNBOOK.md` section 5.14 |
| `v4.2.0` | the record's commit after `8457025`, whose code was deployed | The GDPR changes (`docs/GDPR_PLAN.md`): the privacy notice of the platform and a calendar's own, the postal address optional, appointments deleted 24 months after their day, calendar events after 60 days, Hello World messages after a week | `docs/RUNBOOK.md` section 5.15 |
| `v4.3.0` | `ea2a4f3` | The right level of testing for each change (`docs/TEST_LEVELS_PLAN.md`): `npm run check`, the walk chosen from the files changed, the page's two lanes; the baseline of the fast lane. Nothing a person sees changed | `docs/TEST_LEVELS_PLAN.md` step t7 |
| `v4.3.1` | the record's commit after `28a7a41`, whose code was deployed | The page on a phone (`docs/ASSISTANT_PHONE_PLAN.md`, `docs/PAGE_PHONE_PLAN.md`): the assistant's panel above the keyboard and every field at 16 px, one way to close the panel, an eye beside every password, the week opening on today, the top of the week staying; the page alone, the API unchanged | `docs/RUNBOOK.md` section 5.16 |
| `v4.3.2` | the record's commit after `8d47678`, whose code was deployed | E-mail out of SES's sandbox (`docs/EMAIL_PLAN.md` step m10, part B): mail to any address, the mailer's sending right back to the domain's identity alone, the root `CLAUDE.md`'s IAM rule with no exception; the API alone, the page unchanged | `docs/RUNBOOK.md` section 5.11 |
| `v4.4.0` | the record's commit after `8c7f584`, whose code was deployed | An Anthropic API key per calendar (`docs/CALENDAR_KEYS_PLAN.md`): a calendar's Administrator may save a key of their own in "Settings", a super-user says whether a calendar may use the platform's key, a failing key mails at once; new calendars start without the platform's key; `GET /me` gains two fields, so every client keeps working | `docs/RUNBOOK.md` section 5.17 |

`git checkout v2.5.0` gives the code as it was released; `git tag -n1` lists the tags with
their one-line message.

## Commands

Once, after cloning, at the repository root: `nvm use && npm ci` (installs all packages, one
lock file). Every command below also runs from the root; `-w backend` runs the back end's script
in `backend/` (from inside `backend/`, drop `-w backend` and the `--` before arguments).

| Command | Does |
|---|---|
| `DYNAMODB_PORT=8002 npm run local:up -w backend` | Starts DynamoDB Local, dynamodb-admin, cognito-local, a fake Claude, a fake mail and a fake Parameter Store in Docker and seeds them: the tables, the pool, the group `superuser`, six people and two calendars ("The page, locally" below). Idempotent. Drop `DYNAMODB_PORT` if port 8000 is free on your machine; whatever you choose, use the same value for every command below |
| `npm run local:api -w backend` | Builds the functions and serves the API on `http://127.0.0.1:3000` (foreground; wait for `Running on http://127.0.0.1:3000`) |
| `npm run local:lambda -w backend` | Serves the functions with no route, the mailer among them, on `http://127.0.0.1:3001` (foreground): needed for the mails, the invitation of a person who has an account already and the deletion of a calendar |
| `npm run check` | The checks the uncommitted change needs, chosen from the files it touches (`docs/ARCHITECTURE.md` section 8.1); `-- --plan` says which and why and runs nothing |
| `DYNAMODB_PORT=8002 npm run verify -w backend` | The deploy gate: typecheck, lint, audit, template lint, unit tests (of `backend` and `shared`), integration tests of both packages against the running local stack. On success writes `backend/.verify-ok` |
| `npm run deploy -w backend` | Refuses unless `backend/.verify-ok` is younger than 30 minutes, says `clean`, names the current commit or one after which only documents and tests changed, and the tree is still clean. Then `sam build` and `sam deploy` (asks to confirm the change set). Uses your real AWS login |
| `npm run smoke -w backend -- shared-calendar-api` | After every deploy of the API: as a super-user it creates two throw-away calendars and their people, runs the journeys against the real API (the invitations, a calendar that is not the caller's answering 404, a booking with its move and its cancellation, the 5-minute step, the capacity, busy in the other calendar, a User removed, one exchange with the assistant, a mail, a change of password) and deletes the calendars, PASS, FAIL or SKIP each. Prompts for the super-user's address and password. `npm run smoke -w backend -- local` runs the same against the local stack, with `local:lambda` running. What it makes and needs: `docs/COMMANDS.md` section 6 |
| `npm run deploy -w frontend` | Releases the page: a change of the screens alone since the latest `vX.Y.0` takes the fast lane, behind the walk of that change; anything else the full lane, behind the back end's gate and the release's walk. Then it runs the lint, the audit and the front end's own checks, reads the API's address and the app client from the stack `shared-calendar-api`, deploys the hosting's stack `shared-calendar-web` (asks to confirm a change set only when a resource of the hosting changes), builds, uploads the four files and ends with four checks against the page's address, PASS or FAIL each. Uses your real AWS login. `npm run deploy -w frontend -- --dry-run` goes as far as the build, says what it would do and changes nothing. The procedure, and the order of the two deployments: `docs/RUNBOOK.md` section 2, step 6 |
| `npm run local:down -w backend` | Stops the Docker stack. The table is in memory and is lost; Cognito data survives in `backend/.cognito/` |

`npm run typecheck`, `npm run lint` and `npm run test:unit` at the root cover every package.
Everything else (`bootstrap-superuser`, `budget`, and the notes that go with each command) is
listed in `docs/COMMANDS.md`. The first deployment of a new stack is different
(`npm run deploy -w backend -- --parameter-overrides AlertEmail=<address>`, then
`bootstrap-superuser`, `smoke`, `budget`): `docs/RUNBOOK.md` section 3.

### The page, locally

With the local stack running (`local:up`, then `local:api` and `local:lambda`, each in its own
terminal):

```sh
npm run seed:local -w frontend # once, on the empty local calendars: something to look at
npm run dev -w frontend        # http://localhost:5173, foreground; Ctrl-C stops it
npm run dev -w frontend -- --lan   # the same, also for a phone on this Wi-Fi (docs/COMMANDS.md section 5)
```

`local:up` makes two calendars and six people. The seed then gives "Studio Ada" two availability
types ("Studio" and "Piscina"), a few weekly patterns valid for 60 days and a few appointments
for `alice@example.com`, and "Studio Bruno" one type ("Sala"), its patterns and one appointment
of hers, through the local API. It only adds, and does nothing when "Studio" exists already. The
back end's calendar journeys (the root `verify` runs them) empty the local table and leave data
of their own in it: after them the seed does nothing, and what brings its calendars back is a
new stack (`local:down`, `local:up`, `local:api`) and then the seed.

Open the address (in a Codespace, the forwarded port 5173) and sign in with an e-mail address:

| Address | Password | Who |
|---|---|---|
| `alice@example.com` | `Alice-Local-Pass-1!` | a User of both calendars |
| `admin@example.com` | `Admin-Local-Pass-1!` | the Administrator of "Studio Ada" |
| `bruno@example.com` | `Bruno-Local-Pass-1!` | the Administrator of "Studio Bruno" |
| `carla@example.com` | `Carla-Local-Pass-1!` | a User of "Studio Ada" |
| `dario@example.com` | `Dario-Local-Pass-1!` | a User of "Studio Bruno" |
| `superuser@example.com` | `Super-Local-Pass-1!` | the super-user |

A person with one calendar and no invitation lands in its week; anyone else on "Calendars" (a
super-user on "All calendars"). Inside a calendar the address is
`#/calendars/<calendarId>/<screen>`. What each of them finds:

| Screen | Who | What it does |
|---|---|---|
| Calendars (`#/calendars`) | everyone | The person's calendars, each with the role, "Open" and, for a User, "Leave this calendar"; the invitations that wait, with "Accept" and "Decline". For a super-user it is "All calendars": every calendar with its Administrator and its number of Users, "New calendar", "Send again", "Rename" and "Delete" (the name typed to confirm; a last backup is e-mailed) |
| Week (`…/week`) | both | The week, with "previous", "Today" and "next". A slot says its places ("2 of 3 places left" when its type holds more than one person). A free slot opens the book dialog (a note; the Administrator also chooses the User and other times inside the slot's window). The Administrator also sees the full slots and may book one over the capacity with "Book anyway"; appointments at the same time stand side by side, four or more as one block that lists them. A User's time booked in another of their calendars is shown as busy. An appointment opens its detail: the note, "Change" (the next free slot clicked, in any week, is the new time) and "Cancel appointment", offered when the rules allow them |
| My appointments (`…/appointments`) | User | The upcoming appointments, or all those of a period, each with its status; a row opens the same detail |
| Settings (`…/settings`) | Administrator | The cancellation notice, the booking notice, the booking horizon and the maximum of upcoming appointments; the daily e-mail and its hour; the calendar's name |
| Users (`…/users`) | Administrator | The list, with each person's name, address and state; a form that invites a person by e-mail address, after a last look; "Send again" for an invitation that waits; a "Remove" per row that asks first |
| Availability (`…/availability`) | Administrator | The availability types, each with its capacity (how many people at the same time, 1 to 100), the weekly patterns, and a single date: its own windows ("This day only…"), "Not available on this day", extra windows. A change that would leave a booked appointment outside the hours open for booking is refused and lists the appointments in the way |
| My details (`#/me`, `…/me`) | everyone | The e-mail address, the first and last name and the postal address, with "Edit", and the language. At the first sign-in "Your details" asks for them before anything else |
| The assistant's panel | everyone, under every screen | One conversation over all the person's calendars, in English or Italian (the first message's language, else the page's): questions about the calendars, and changes the assistant proposes, each naming its calendar, and the person confirms with a button. Up to 30 messages a day per person; each conversation runs out a day after its last message |
| Password (`#/password`, `…/password`) | everyone, last link | The change of one's own password: the current one, the new one twice, with what the new one still misses said under it while typing. After a change the person is signed out everywhere and the login says "Password changed." |

Good to know: the week is loaded again after every write and every time the browser's tab
becomes visible again; a reload of the page signs out, since the session is kept in memory
only; an edit to `frontend/src`, `frontend/index.html` or `frontend/style.css` shows after a
reload. The dev server passes the page's calls on to the local API and to cognito-local; it is
for local work only. The deployed page ("The deployed stacks" above) is the same page, built
once and served by CloudFront, which passes its calls on to the real API
(`docs/FRONTEND_ARCHITECTURE.md` section 13).

The sign-in screen has a list of languages; "My details" keeps the chosen one in the account.
`http://localhost:5173/?padded` shows the page in a test language where every text is between
⟦ ⟧, so a word written straight into the code stands out (`docs/COMMANDS.md` section 5).

**To check every screen after a change**: `docs/FRONTEND_WALK.md`, one list of checks in the
browser, as a User of two calendars, as an Administrator and as a super-user. A person can
follow it by hand; `npm run walk -w frontend` walks it in a browser without a window, whole
or, with `-- --changed`, only what the files of a change ask for (`docs/COMMANDS.md` section 5).

Layout: `backend/` holds `src/handlers/` (one Lambda per file), `src/lib/` (the only code that
touches the AWS SDK), `src/assistant/` (the assistant's core), `tests/`, `scripts/`, `template.yaml` and `docker-compose.yml`; `shared/src/`
holds the API contract types and the rules of its values that the handlers import. The annotated tree
is in `docs/FOLDER_STRUCTURE.md` section 2.

## Using the API with curl

Every call needs a Cognito **access token** in the `Authorization: Bearer` header. Sign in
with the e-mail address and password, then call the routes. The examples use shell variables so that
no password is typed into a command line; the AWS CLI still receives it as an argument, which
is acceptable on your own machine.

Local accounts, created by `local:up`: those of the table under "The page, locally". A person's
role comes from their link to a calendar; the pool's one group is `superuser`.

### Sign in

Local stack (the emulator accepts any credentials; the client id is in `backend/env.local.json`):

```bash
export AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local AWS_REGION=eu-west-1
CLIENT_ID=$(node -p 'require("./backend/env.local.json").AuthorizerFunction.CLIENT_ID')
read -rs -p "Password for alice@example.com: " PASSWORD; echo
TOKEN=$(aws cognito-idp initiate-auth --endpoint-url http://localhost:9229 \
  --client-id "$CLIENT_ID" --auth-flow USER_PASSWORD_AUTH \
  --auth-parameters USERNAME=alice@example.com,PASSWORD="$PASSWORD" \
  --query AuthenticationResult.AccessToken --output text)
API=http://127.0.0.1:3000
```

Cloud (same command, real pool; `AWS_PROFILE=shared-calendar-admin` exported as in `docs/RUNBOOK.md` section 1):

```bash
read -r -p "Your e-mail address: " EMAIL
read -rs -p "Your password: " PASSWORD; echo
TOKEN=$(aws cognito-idp initiate-auth --region eu-north-1 \
  --client-id 3gisesgktkagt34c3lentr5dmd --auth-flow USER_PASSWORD_AUTH \
  --auth-parameters USERNAME="$EMAIL",PASSWORD="$PASSWORD" \
  --query AuthenticationResult.AccessToken --output text)
API=https://kk32tyn1s4.execute-api.eu-north-1.amazonaws.com
```

The access token is valid for 15 minutes. Stricter alternative that never puts the password
in a command line (what the operator scripts use):
`printf '%s' "$PASSWORD" | COGNITO_URL=http://localhost:9229 node backend/scripts/cognito.mjs sign-in "$CLIENT_ID" alice@example.com`
prints the token (drop `COGNITO_URL=…` for the cloud).

### The routes

```bash
# Hello World: 201. A super-user gets "Hello World, the super-user is speaking";
# anyone else "Hello World, I am <first name>". The message is stored in the table.
curl -s -X POST "$API/hello" -H "Authorization: Bearer $TOKEN"
# {"messageId":"01M…","role":"person","message":"Hello World, I am Alice","createdAt":"2026-…"}

# The person: their details, their calendars with the role in each, their invitations.
curl -s "$API/me" -H "Authorization: Bearer $TOKEN"

# A week of one calendar (locally "Studio Ada" is 00000000000000000000000000).
CAL=00000000000000000000000000
curl -s "$API/calendars/$CAL/view?from=2026-12-07&to=2026-12-13" -H "Authorization: Bearer $TOKEN"

# Invite a person to a calendar as a User (its Administrator's token): 202, and no password.
curl -s -X POST "$API/calendars/$CAL/users" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"email":"bob@example.com"}'
```

The routes, in short; the contract of each is `docs/ARCHITECTURE.md` section 4:

| Routes | Who | What |
|---|---|---|
| `POST /hello` | any signed-in person | The proof of the chain |
| `GET` and `PUT /me`; `POST /me/invitations/{calendarId}/accept` and `…/decline`; `DELETE /me/calendars/{calendarId}` | the person | Their details, calendars and invitations; the answer to an invitation; leaving a calendar |
| `GET` and `POST /calendars` | a super-user | Every calendar; a new one, with its Administrator's address |
| `PUT` and `DELETE /calendars/{calendarId}`; `POST /calendars/{calendarId}/administrator/invitation` | the Administrator or a super-user (the name); a super-user (the rest) | Rename; delete, with the name in the body; the Administrator's invitation sent again |
| `/calendars/{calendarId}/users…` | the calendar's Administrator | The list, an invitation, the same sent again, a removal |
| `/calendars/{calendarId}/settings`, `/types`, `/patterns`, `/overrides/{date}`, `/windows` | the calendar's Administrator (the settings are read by a User too) | The settings and the availability |
| `/calendars/{calendarId}/view`, `/appointments…` | both roles of the calendar | The week; booking, the list, the note, cancelling, changing |
| `/calendars/{calendarId}/mail`, `/mail/settings` | both roles; the Administrator | The mail on demand; the daily mail's settings |
| `/assistant/…` | any signed-in person | The conversation, its messages and its proposals |

A calendar that is not the caller's answers `404 calendar_not_found`, as one that does not
exist. Error answers from the handlers have the shape `{"error":"<code>","message":"…"}`; the
codes are listed in `shared/src/api.ts`. Some of them:

| Status | Code | When |
|---|---|---|
| 400 | `invalid_json`, `invalid_request` | Body is not JSON; a value invalid or a field unknown |
| 403 | `forbidden` | A valid token whose role may not use the route |
| 404 | `calendar_not_found` | The calendar does not exist, is being deleted, or is not the caller's |
| 404 | `user_not_found` | The person is not of this calendar |
| 409 | `already_invited`, `details_required`, `calendar_name_taken`, `name_mismatch` | An address invited twice; an invitation accepted before the details are typed; a calendar's name in use; a deletion with the wrong name |
| 500 | `internal_error` | AWS call failed; the error alarm e-mails the operator |

Two answers come from API Gateway itself, with its own body `{"message":"…"}`: **401** when the
`Authorization` header is missing, **403** when the token is invalid or expired.

## Managing users

A super-user creates a calendar and names its Administrator's e-mail address; the Administrator
invites the Users by address. An address with no account gets Cognito's invitation, with a
**temporary** password that must be changed at the first sign-in; one with an account gets a
mail saying that an invitation waits. No route answers or sets a password. The person types
their own name and postal address, and accepts or declines on "Calendars". Each person may
change their own password on the page's "Password" screen, knowing the current one; nobody can
change someone else's. A person who forgot theirs chooses a new one from the sign-in screen,
with a code Cognito e-mails to their address (`docs/ARCHITECTURE.md` section 6.11; what to tell
a person: `docs/RUNBOOK.md` section 6).
Removing a User from a calendar, or their leaving it, cancels their appointments still to come
there; a person left with no calendar and no invitation has their account ended and is signed
out everywhere. The API can never create a super-user or delete one.

## Looking at the data and the logs

- **Locally:** the table in a browser at `http://localhost:8001` (dynamodb-admin); the
  functions' log lines in the `npm run local:api -w backend` terminal.
- **Cloud:** DynamoDB → `shared-calendar-api-hello-messages` → Explore items, in the console
  (region `eu-north-1`). Logs in CloudWatch: `/aws/lambda/shared-calendar-api-<function>` for
  each function (`authorizer`, `hello`, the users', the calendar's and the assistant's), and `/aws/apigateway/shared-calendar-api-access`
  for one line per request. Each function writes one structured JSON line per request with the
  request id, route, the person's identifier, role, outcome and duration, never a token, a
password, an e-mail address, a name, a postal address or a text of a conversation with the
assistant.

## The super-user

`npm run bootstrap-superuser -w backend -- shared-calendar-api` makes a super-user in the deployed
stack: its e-mail address, and its password (typed twice, hidden; checked against the pool
policy: 12+ characters with upper, lower, digit and symbol). It refuses an address that has an
account, so it does not set a password again (`docs/COMMANDS.md` section 6); a person changes a
known password on the page's "Password" screen. The API never makes a super-user.
`npm run bootstrap-superuser -w backend -- local` does the same against the emulator.

## Security in one paragraph

There is no secret in the repository, and one in the cloud: the Anthropic API key, an encrypted
parameter in Parameter Store that the operator stores and rotates with
`npm run assistant-key -w backend -- shared-calendar-api` (`docs/RUNBOOK.md` section 3.2) and
that only the two functions asking Claude may read. Otherwise the functions use IAM roles,
token verification uses Cognito's public keys, and the only password-like values are those of
the local emulator's accounts. Each function has its own IAM role limited to the actions its
routes need on the one pool or table it uses, with no wildcard; the routes that share a function
are those an error could not carry further than its role allows (`docs/ARCHITECTURE.md` section 7.1). Every request is verified by a Lambda
authorizer, and every handler checks the role again. Tokens, passwords, the create-user
response and the text of a conversation never reach the logs. The assistant changes the calendar
only when the person presses the button of a proposal the server worded, and what a person
writes to it is sent to Anthropic (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 10.2). The alert e-mail address is a stack parameter passed once on the
first deploy and is never written into `backend/samconfig.toml`, because this repository is public.
