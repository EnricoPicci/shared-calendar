# Commands and the local stack

The complete list of the repository's commands, with the notes that go with each one: what it
needs, what it leaves behind, and what to do when the local stack misbehaves. `CLAUDE.md`
("Everyday commands") holds the short list; `README.md` ("Commands") the newcomer's table;
`docs/RUNBOOK.md` what the operator does, in order. This document is the reference behind the
three. It is not a source of truth for behaviour: on any conflict `docs/ARCHITECTURE.md` and
the scripts themselves win, and this document is fixed.

---

## 1. Before any command

- Node 22 is pinned in `.nvmrc`; run `nvm use` first (the machine default may be newer).
- `npm ci` (or `npm install`) at the root installs every package into one root `node_modules/`
  with one `package-lock.json`. Never run `npm install` inside `backend/` or `shared/`.
  Its `prepare` script sets `git config core.hooksPath .githooks`, which turns on the
  commit-msg hook: a message must open with one or two short sentences, then a blank line,
  then the longer description (`scripts/check-commit-message.mjs`).
- Commands run from the repository root. Back-end scripts take `-w backend`, with `--` before
  their own arguments (`npm run smoke -w backend -- local`); from inside `backend/` the plain
  form works the same. Paths below without a folder are relative to `backend/`.
- The shell is zsh: `set -- $var` does not word-split. Pass arguments explicitly.
- `DYNAMODB_PORT=8002` is set when another project holds port 8000 (as on the machine this was
  written on). Whatever the value, the same one goes to `local:up`, `verify`, `smoke` and the
  back end's integration tests.

## 2. Checks that need no Docker

- `npm run typecheck`, `npm run lint`, `npm run test:unit` at the root: every package (`shared`,
  `backend` and `frontend`), each with its own coverage threshold.
- `npm run typecheck -w backend`: `tsc --noEmit` over `src/`, `tests/` and the config files
  (`-w @shared-calendar/shared` for the shared package, which has no Node types).
- `npm run lint -w backend`: ESLint with the root flat config (`typescript-eslint` recommended,
  plus the comment rule `local/doc-references`), then `scripts/check-doc-references.mjs` on the
  `#` comments under `backend/` (`CLAUDE.md`, "Comments"). The root `npm run lint` does the same
  over the whole repository.
- `npm run test:unit -w backend`: vitest project `unit`. Runs with v8 coverage and fails below
  100 % line coverage on `src/lib` (HTML report in `coverage/`, git-ignored). `shared/` has the
  same 100 % threshold on `shared/src`.
- `npm run typecheck -w frontend`, `npm run lint -w frontend`, `npm run test:unit -w frontend`
  (the vitest projects `unit`, in node, and `views`, in `happy-dom`, with one coverage report:
  100 % line coverage on `frontend/src`, only `src/main.ts` left out), `npm run verify -w frontend`
  (the three in order, then `sam validate --lint` on `frontend/template.yaml`; stops at the first
  failure; no Docker, but the SAM CLI, any version that lints).
- `npm run audit -w backend`: `npm audit --audit-level=high` (covers the whole repository: one
  lock file).
- `sam validate --lint` (inside `backend/`): checks `template.yaml`.

## 3. The local stack

- `npm run local:up -w backend`: starts DynamoDB Local, dynamodb-admin (http://localhost:8001),
  cognito-local, the fake Claude, the fake mail (http://localhost:8025, section 3.5) and the
  fake Parameter Store (section 3.6), then
  seeds them (tables `hello-messages`, `calendar`, `assistant` and `mail`, the first and the last
  two empty; the pool of people, its app client, the group `superuser`; the six people and the
  two calendars of "The local accounts" below, with their links in `calendar`) and writes
  `env.local.json`. Idempotent; rerun it after a change to `local-seed.sh`. The seed alone,
  `DYNAMODB_PORT=… bash backend/scripts/local-seed.sh`, runs on a stack that is up without
  touching a container (about 28 s): it keeps a table it finds, with what is in it, writes the
  six people and the two calendars again, and writes `env.local.json` again with the same
  content, so `local:api` needs no restart. `npm run walk:reset -w frontend` (section 5) uses it. Its last line but one says which Claude it wired: the fake, or the real one
  when `ANTHROPIC_API_KEY` is set in the shell (section 3.4). The line before it says the daily
  limit, the model and the effort.
- `npm run local:api -w backend`: builds and serves the API on http://127.0.0.1:3000
  (foreground). Ready in 8 to 11 s, build included, with the container of each of the thirteen
  functions started (section 3.3).
  When its output is to be searched afterwards (that no log line holds a person's text), keep
  it in a file as well: `npm run local:api -w backend 2>&1 | tee /tmp/shared-calendar-local-api.log`.
  The file starts again at every start, and holds the handlers' log lines among SAM's own.
  The tokens of the assistant's steps are in those lines and nowhere else: a session with the
  real Claude whose messages, proposals and cost are to be counted afterwards needs this file.
- `npm run local:lambda -w backend`: serves the functions' invoke on http://127.0.0.1:3001
  (foreground), from the build `local:api` made, which it needs and does not make; the mailer
  runs there (section 3.5). Restart it after every build, as `local:api`.
- `npm run local:down -w backend`: stops the stack. The table is in memory and is lost; Cognito
  data survives in `backend/.cognito/`.
  So does an account made by hand; the seed sets the six seeded people's passwords and details
  again at every `local:up`.
  Stop `local:api` and `local:lambda` first; the fake mail's mails are lost. When it answers "Network shared-calendar-local … Resource is still in
  use", the emulators are stopped all the same and Lambda containers of `sam local` are still
  on the network: remove them with
  `docker rm -f $(docker ps -q --filter network=shared-calendar-local)` and run it again.
- `npm run build -w backend`: `sam build`. Always go through npm: SAM needs the repository's
  `esbuild` on the PATH and `SAM_CLI_BETA_NODEJS_MONOREPO=1`, which the script sets. Without the
  beta, building in source runs `npm update --omit dev` per function, which strips the root's
  dev tools (`docs/FOLDER_STRUCTURE.md` section 4.3; repair with `npm ci` at the root). The beta
  needs SAM CLI ≥ 1.171.0 (older ones ignore it): the script and `local-api.sh` run
  `scripts/check-sam.sh` first, which refuses an older SAM.
- After `npm run build -w backend`, restart `npm run local:api -w backend`: it is not certain
  that the warm containers pick up the rebuilt code on their own.

**The local accounts** (`backend/scripts/local-seed.sh`). A person signs in with their e-mail
address; every address is invented, at `example.com`, and every link is accepted. The first
calendar, "Studio Ada", has the identifier `00000000000000000000000000`, the lowest a calendar
can have, which the tests name by default; the second, "Studio Bruno", is
`00000000000000000000000001`. No part works on one of them alone: a route takes its calendar
from its path, `/calendars/{calendarId}/…`, a tool of the assistant from its input, and the daily
mail goes over every calendar.

| Address | Password | What they are |
|---|---|---|
| `superuser@example.com` | `Super-Local-Pass-1!` | The super-user (Grace Hopper): every power on both calendars, no link |
| `admin@example.com` | `Admin-Local-Pass-1!` | The Administrator of Studio Ada (Ada Lovelace) |
| `bruno@example.com` | `Bruno-Local-Pass-1!` | The Administrator of Studio Bruno (Bruno Munari) |
| `alice@example.com` | `Alice-Local-Pass-1!` | A User of both calendars (Alice Liddell) |
| `carla@example.com` | `Carla-Local-Pass-1!` | A User of Studio Ada (Carla Fracci) |
| `dario@example.com` | `Dario-Local-Pass-1!` | A User of Studio Bruno (Dario Fo) |

While every route works on Studio Ada, `bruno@example.com` and `dario@example.com` sign in and
are answered `404 calendar_not_found` by the routes of a calendar; `GET /me` and `POST /hello`
answer them. An access token by hand, the password on stdin (the ids are in
`backend/env.local.json`, under `AuthorizerFunction`):

```
printf '%s' 'Alice-Local-Pass-1!' | COGNITO_URL=http://localhost:9229 \
  node backend/scripts/cognito.mjs sign-in "$CLIENT_ID" alice@example.com
```

### 3.1 What differs from the cloud

- The local functions run on the machine's CPU type: `local-api.sh` passes
  `FunctionArchitecture=x86_64` on x86 machines (the cloud stays `arm64`, the template default).
- Under `sam local`, every event carries the same fake `requestContext.requestId`, so identical
  request ids in local logs are expected. In the cloud they are unique.
- cognito-local compares an e-mail address letter by letter, where the cloud's pool does not
  mind the case: sign in with small letters, as the seed and the scripts write every address
  (`docs/ARCHITECTURE.md` section 8, note on Cognito emulation).
- cognito-local does not implement `AdminUserGlobalSignOut`: `local:up` gives the two functions that can end an account, `accounts` (the removal, the leaving, and the invitation and the creation that end an account they made in vain) and the eraser of a deleted calendar, `SKIP_GLOBAL_SIGN_OUT` `true`, so locally they skip that call and still delete the account.
- cognito-local gives an account with a temporary password the challenge `NEW_PASSWORD_REQUIRED`
  and takes the answer, but checks neither the challenge's session (a made-up one gets tokens,
  so its 3 minutes never end) nor the pool's rule for the new password
  (`docs/EMAIL_ARCHITECTURE.md` section 14.1). A temporary password it sets itself is 6
  characters, not by the pool's rule. It mails no invitation: it prints the temporary password in
  its log instead, in a box "Confirmation Code Delivery", on the line "Code"; and it does not
  support sending an invitation again. So locally `POST /calendars/{calendarId}/users` for an
  address with no account makes the account and mails nothing: its temporary password is that
  line of `docker compose logs cognito` (in `backend/`). Sending it again to a person who has
  never signed in answers `500`. For an address that has an account the mailer's invitation
  goes to the fake mail (section 3.5). The seed, `test-user` and the journeys make their
  accounts without an invitation.
- The tables are plain `calendar`, `hello-messages`, `assistant` and `mail`; in the cloud they carry the
  stack's name (`shared-calendar-api-calendar`, `shared-calendar-api-hello-messages`; the
  assistant's table is in the template and not deployed yet).
- The `assistant` table has its time to live on `expiresAt`, as in the cloud, but DynamoDB Local
  may never delete an expired item: old conversations stay visible in dynamodb-admin. The code
  does not depend on the deletion (`docs/ARCHITECTURE.md` section 5.4).

### 3.2 The calendar's variables

Every calendar function declares `CALENDAR_TABLE`, `CALENDAR_TIME_ZONE` and `DYNAMODB_ENDPOINT`
in `template.yaml`. `env.local.json` sets `CALENDAR_TABLE` and `DYNAMODB_ENDPOINT` once, in its
`Parameters` section, which `sam local` applies to every function declaring the variable: a new
calendar function needs no seed line, unless it also calls Cognito (`ReadFunction`, the nine
routes that only read, reads there the caller's account, the Administrators' addresses and the
Users' names; `CalendarWriteFunction`, the eighteen routes that write inside a calendar and
the answers to an invitation, reads there the names in the Administrator's answer and the
caller's own details: each has its own section with
`USER_POOL_ID`, `COGNITO_ENDPOINT` and the dummy credentials; `AccountsFunction` (a calendar
created, a User invited or removed, a calendar left) and `EraserFunction`, which end in Cognito
an account left with no link, each have such a section too, with `SKIP_GLOBAL_SIGN_OUT`;
`DailyStarterFunction`, which reads the list of the calendars and calls no Cognito,
has a section with `MAIL_ALLOW_NOW` and the dummy credentials alone; the two
assistant functions, `AssistantFunction` and `ConfirmProposalFunction`, each have one, because
their tools call the users' list and the booking route, which ask Cognito).
`CALENDAR_TIME_ZONE` is deliberately not in the file (a value there would win over the
template): it comes from the parameter `CalendarTimeZone` (default `Europe/Rome`). An invalid
zone makes every calendar request answer 500.

`env.local.json` also sets, in `Parameters`, what the assistant's functions declare:
`ASSISTANT_TABLE` (and the `DYNAMODB_ENDPOINT` above), the two variables of section 3.4, and two
settings only the local stack makes (`docs/ARCHITECTURE.md` section 8):

- `ASSISTANT_DAILY_MESSAGE_LIMIT`: **10 messages a person a day**, not the template's 30, so
  that a journey can reach the limit. For a long session by hand:
  `ASSISTANT_DAILY_MESSAGE_LIMIT=30 DYNAMODB_PORT=8002 npm run local:up -w backend`, then restart
  `local:api`. `local:up` says the value on its last line but two, with the model and the effort. The count is per person and
  per day and is never reset: when `alice@example.com` has used hers, wait for tomorrow or raise the limit.
- `ASSISTANT_BUDGET_MEMORY_SECONDS`: 0, so that a spending limit answered by the fake Claude is
  not remembered for ten minutes by the function.

`env.local.json` sets, in `Parameters`, what e-mail's functions declare: `MAIL_STAGE` `on` (the
template's default is `off`, which makes `POST /calendars/{calendarId}/mail` answer `503 mail_unavailable`),
`MAIL_TABLE`, `SES_ENDPOINT` (the fake mail), `LAMBDA_ENDPOINT` and `MAILER_FUNCTION` (the
mailer as `local:lambda` names it); and sections of their own for `MailerFunction` and
`MailStartFunction` (a calendar's mail, the two resends of an invitation, the daily mail's
settings), which call Cognito. `MeFunction` has a section of its own too, with the pool, the
emulator's address and the messages table of `POST /hello`. `DeleteCalendarFunction` calls no Cognito and needs none. `Parameters` also holds
`ERASER_FUNCTION`, the eraser as `local:lambda` names it (`EraserFunction`), which the mailer
starts after the closing mail of a deleted calendar: the deletion of a calendar needs
`local:lambda` running, and its closing mail is read in the fake mail. `Parameters` holds
`KEY_ALERT_FUNCTION` too (`KeyAlertFunction`), which the assistant's functions start when an
Anthropic key fails, and `KeyAlertFunction` a section of its own with the dummy credentials
(section 3.6). For a calendar's own
Anthropic key, `Parameters` holds `SSM_ENDPOINT` (the fake Parameter Store) and
`CALENDAR_KEYS_PATH` (`/shared-calendar-local/calendar-anthropic-keys`), and
`AssistantKeyFunction` has a section of its own with the dummy credentials (section 3.6).

### 3.3 When the local stack misbehaves

- **GitHub Codespaces.** The legacy iptables `FORWARD` chain drops traffic between containers on
  `shared-calendar-local` (the authorizer then times out fetching
  `http://cognito:9229/…/jwks.json`). After each Codespace start, before `local:api`:
  `sudo iptables-legacy -I FORWARD -i br-+ -o br-+ -j ACCEPT`.
- **Raw `sam local …` with Docker Desktop** needs
  `DOCKER_HOST=unix://$HOME/.docker/run/docker.sock` and dummy `AWS_ACCESS_KEY_ID` /
  `AWS_SECRET_ACCESS_KEY` (otherwise SAM tries the real, possibly expired, AWS login).
  `scripts/local-api.sh` does both.
- **Warm containers at the start.** `local:api` runs with `warm_containers = "EAGER"`: the
  container of every function of the template, thirteen, starts before the first request, so
  no container is added while requests run. With `LAZY`, a container on each function's first
  request, the API stopped answering now and then on such a first request (the log's last line
  "Invoking <function>.handler", `docker ps` showing no container for it); with `EAGER` and
  about 37 functions, sam's start-up stalled now and then. With thirteen, five starts in a row
  each answered in 8 to 11 s and served the assistant's journeys. Should either stall come
  back: restart `local:api`, and run again the journeys or the walk that were running.
- **Leftover Lambda containers.** `sam local` (warm containers) starts extra Lambda
  containers besides its warm ones and leaves them running when it stops. `local-api.sh` removes
  every container labelled `sam.cli.container.type=lambda` on the `shared-calendar-local`
  network when it exits (Ctrl-C included); the emulators are untouched. After a `kill -9` or a
  closed terminal, remove them by hand:
  `docker rm -f $(docker ps -aq --filter label=sam.cli.container.type=lambda --filter network=shared-calendar-local)`.
- **Weight.** About 1.3 GB for the whole stack: 18 containers, the thirteen functions' and the
  emulators, measured after the back end's journeys and the smoke test.
- **The runtime image.** `samconfig.toml` sets `skip_pull_image = true` for `start-api`. Without
  it every warm container's start asks Docker for the runtime image's digest at public.ecr.aws
  ("Local image is up-to-date"), several in parallel with no timeout: 6–42 s, sometimes never
  completing. Instead `local-api.sh` runs one `docker pull public.ecr.aws/lambda/nodejs:22-<arch>`
  (120 s at most); when that brings a new base it removes `…:22-rapid-<arch>` (SAM's image: base
  + Lambda emulator), which SAM then rebuilds. Registry unreachable: a warning, the local copy
  is used. A raw `sam local start-api --config-env local` skips the lookup altogether.
- **`bootstrap-superuser local`** makes one more super-user in cognito-local and changes none of
  the seeded people; like all Cognito data it survives `local:down`.

### 3.4 Claude: the fake and the real one

- **By default `local:up` wires the fake Claude**, the service `fake-claude` of the Docker
  stack (`docs/ARCHITECTURE.md` section 8). It writes into `env.local.json`, under `Parameters`,
  `ANTHROPIC_BASE_URL` (`http://fake-claude:9230`, the fake as the Lambda containers reach it)
  and `ANTHROPIC_API_KEY` with a placeholder that is plainly not a key.
- **With `ANTHROPIC_API_KEY` set for that one command, it wires the real Claude**:
  `ANTHROPIC_API_KEY=… DYNAMODB_PORT=8002 npm run local:up -w backend`. `env.local.json` then
  holds the real key and no `ANTHROPIC_BASE_URL`. The file is git-ignored and readable by its
  owner only. The script never prints the key, and refuses one holding a character that is not
  a letter, a digit, `-` or `_`. Do not `export` the variable: **a `local:up` without it takes
  the key out of the file again**, and that is the way back to the fake.
- Either way, restart `local:api` afterwards: it reads `env.local.json` only when it starts.
- **The model and the effort** can be named for that one command too, to try them:
  `ASSISTANT_MODEL=claude-haiku-5-5 ASSISTANT_EFFORT=medium ANTHROPIC_API_KEY=… DYNAMODB_PORT=8002 npm run local:up -w backend`.
  The model is one of the three the template allows, the effort one of `low`, `medium`, `high`,
  `xhigh`, `max`; `local:up` refuses another value. Without them the template's model and the
  effort `low` are used, and a `local:up` without them is the way back.
- **`npm run assistant:eval -w backend`: the evaluation with the real model**
  (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 12.3). It plays 94 requests in English and
  Italian, two of them a first message in German and 25 over two or three calendars, four of these about a calendar without the assistant, against the local API and checks what Claude
  did, the wrong calendar chosen among it. **It costs money at Anthropic**: about 53 US cents and four minutes for the 69 requests with one calendar on `claude-sonnet-5-5`, 3 cents on
  `claude-haiku-5-5`; the whole list of 94 has not been played, and its cost is to be said before it is. It is no part of `verify`. Run it before a deployment that changes the
  instructions (`backend/src/assistant/prompt.ts`), a tool or the model.
  - It needs: the real Claude wired; **a stack started afresh** (`local:down`, `local:up`), as
    it refuses a calendar that holds a type whose name does not start with "eval", so never
    after a gate on the same tables; `local:api` started through `tee` into
    `/tmp/shared-calendar-local-api.log`, from which it reads the tokens of each step;
    `local:lambda` running, since one request confirms a mail, which comes to
    `eval-bruno@example.com` at the fake mail; the same `DYNAMODB_PORT` as `local:up`.
  - `DYNAMODB_PORT=8002 npm run assistant:eval -w backend -- --ceiling 4 --out run.json --hand answers.txt`:
    `--ceiling` stops the run when it has cost that many US dollars (4 when not given),
    `--out` writes the run as JSON, `--hand` writes the answers a person must read; `--only`
    with ids, or `--kind` with a kind, plays part of the list; `--log` names another log file.
    `-- --list` prints the list and its checks, plays nothing, costs nothing and needs no stack.
  - It makes the accounts `eval-anna`, `eval-bruno` and `eval-mira`, the types "eval Visit",
    "eval Lesson" and "eval Swimming Pool" (capacity 3) in the first calendar, a type
    "eval Visit" in the second and a third calendar, "eval Studio Mira", and removes them at the end, also when stopped with Ctrl-C. The
    appointments it made stay in the table, cancelled. Never run it together with a gate or
    with the integration tests.
  - When a request fails, play it again alone before believing it: the model does not answer
    the same way twice. Afterwards go back to the fake (a `local:up` without the key, restart
    `local:api`) before any `verify`.
- `AssistantFunction` declares the two variables, empty, in `template.yaml`: that is
  what lets the file fill them. In the cloud they stay empty and the key comes from Parameter
  Store.
- **Talking to the assistant by hand**, with a token (`TOKEN=…`, an access token of `alice@example.com`, section 3):

  ```
  curl -s -X POST http://127.0.0.1:3000/assistant/messages -H "authorization: Bearer $TOKEN" \
    -H 'content-type: application/json' -d '{"text":"Hello, can you hear me?"}'
  curl -s -X POST http://127.0.0.1:3000/assistant/continue -H "authorization: Bearer $TOKEN"
  curl -s -X POST http://127.0.0.1:3000/assistant/proposals/$PROPOSAL/confirm -H "authorization: Bearer $TOKEN"
  curl -s -X POST http://127.0.0.1:3000/assistant/proposals/$PROPOSAL/decline -H "authorization: Bearer $TOKEN"
  curl -s http://127.0.0.1:3000/assistant/conversation -H "authorization: Bearer $TOKEN"
  curl -s -X DELETE http://127.0.0.1:3000/assistant/conversation -H "authorization: Bearer $TOKEN"
  ```

  When an answer says `"status":"working"`, a step is still to do: call `continue`, again and
  again, until the status is `idle`. `continue` takes no body, is also the way on after a 503,
  and answers `409 nothing_to_continue` when no step waits. When it says
  `"status":"awaiting_confirmation"`, nothing was changed yet: `PROPOSAL` is the `proposalId` of
  the answer's `proposal`, and `confirm` makes the change while `decline`, or any new message,
  drops it. Neither takes a body.
  With the fake, only the sentences of `answers.json` get an answer of their own.
- **Asking the fake by hand**, from the host on http://localhost:9230:

  ```
  curl -s -X POST http://localhost:9230/v1/messages -H 'content-type: application/json' \
    -d '{"messages":[{"role":"user","content":"What is the date today, and which weekday is it?"}]}'
  ```

  It answers `POST /v1/messages` only. What it answers is
  `backend/tests/integration/fake-claude/answers.json`, read again at every request: a change
  to that file needs no restart. A text the file does not script gets "Fake Claude: no answer
  is scripted for this message." A sentence's entry lists one answer per step of its exchange,
  and an answer may ask for a tool. Five marks besides `{{application-line}}`: `{{date+N}}`,
  anywhere in an answer, becomes the date N days after the date the application's last line
  states (so a tool's input can name a day the journey prepared); `{{last-tool-result}}`, in a
  text, becomes the last result of a tool in the request; `{{appointment-id-N}}`, anywhere,
  becomes the id of the Nth appointment in that last result when it is a list of appointments
  (so a tool's input can name an appointment the journey booked); `{{id:LIST:NAME}}`, anywhere,
  becomes the id of the type or weekly pattern of that name in the list (`types`, `patterns`)
  of the latest result that holds one; `{{saturday+N}}`, anywhere, becomes the first Saturday on
  or after the date N days ahead. A step written
  `{ "once": "error-overloaded", "then": "…" }` fails the first time and answers the second
  time the same request comes: the only thing the fake remembers, lost when its container
  restarts. Its log, one line per request: `docker compose logs fake-claude`
  (in `backend/`). After a change to the script `backend/docker/fake-claude.mjs`:
  `docker compose restart fake-claude`.

### 3.5 Mail: the fake mail and `local:lambda`

- **The fake mail**, the service `fake-mail` of the Docker stack (`docs/ARCHITECTURE.md`
  section 8), answers SES's `SendEmail` and keeps each mail in memory until the container stops
  (at most 200). A person reads them at http://localhost:8025, newest first, each with its HTML
  body and its files to download; `GET /mails?to=<address>` gives them as JSON and
  `DELETE /mails?to=<address>` forgets them. Nothing leaves the laptop. Its log, one line per
  request without an address: `docker compose logs fake-mail` (in `backend/`). After a change
  to `backend/docker/fake-mail.mjs`: `docker compose restart fake-mail`. Port 8025 is the one
  Mailpit uses by default: when another project's Mailpit holds it, `local:up` stops on it;
  stop that container first.
- **`npm run local:lambda -w backend`** runs `sam local start-lambda` on 127.0.0.1:3001, from
  the same build as `local:api` and with the same `env.local.json`. `POST /calendars/{calendarId}/mail`
  reaches it from its container at `http://host.docker.internal:3001` and gets `202` at once;
  the mailer then runs there, and its log line is in this process's output. The invitation of
  a person who has an account, and its resend, start the mailer the same way: the mail "An
  invitation is waiting for you" is on the fake mail's page, with `https://example.com` as the
  page's address, the template's default. Tried on macOS with
  Docker Desktop. **On Linux, a Codespace among them, it is not tried**: `host.docker.internal`
  needs the mapping `--add-host host.docker.internal:host-gateway` and the process a bind other
  than `127.0.0.1`, neither of which the scripts set.
- **The mailer by hand**: `npm run mail:send -w backend -- <kind> <email> <from> <to>
  [<calendarId>]`, the kind `calendar` for the calendar's Administrator or a super-user, `mine`
  for a User, the dates `YYYY-MM-DD`. `<calendarId>` is the calendar's identifier, 26 characters
  (`00000000000000000000000001` for the second local calendar); left out, it is the first local
  calendar. It reads the account's `sub` in cognito-local and what the person is on that calendar
  in the table, as the gate does, refuses a person with no accepted link to it and a kind that is
  not the role's, invokes the mailer through `local:lambda` for that calendar, and waits, prints
  its result (`{"outcome": "sent", "appointmentCount": N}` or why not, `no_calendar` among them)
  and the fake mail's page. The Administrator's subject names the calendar. It counts nothing: the five
  a day are the route's.
- **The five a day.** `POST /calendars/{calendarId}/mail` counts per account (`sub`) and local day in the
  table `mail`. The seeded people keep their identifier across `local:up`, so after five requests
  of a day by hand, wait for tomorrow or run `local:down` and `local:up` (the table is in
  memory).
- **The language of a mail.** The mailer writes each mail, its file and the file's name in the
  recipient's language, the attribute `locale` of the account; an account that holds none gets
  the installation's (`DefaultLanguage`), which the local stack leaves at its default, English
  (`docs/MULTILANGUAGE_ARCHITECTURE.md` section 8). To see a mail in Italian locally, choose
  "Italiano" in that person's "My details" on the local page, then send.
- **The daily mail by hand**: `npm run mail:daily -w backend -- [<instant>]`. The hourly timer
  of the cloud does not run locally; this starts the starter of the daily mail
  (`DailyStarterFunction`) once through `local:lambda`, as the timer does, waits and prints its
  result. It takes no calendar: the starter starts the mailer in the background once for every
  local calendar that is not being deleted, and answers `{"outcome": "started",
  "calendarCount": 2, "startedCount": 2, "failedCount": 0}`. What the mailer did for each
  calendar is not in that answer: it is in the terminal of `local:lambda`, one line a calendar,
  by identifier, with the outcome (`sent`, or why not: `switched_off`, `not_the_hour`,
  `already_sent`, `no_recipient`, …), and the mails come to the fake mail a moment after the
  command ends. When the mailer could not be started for a calendar, the others are still
  started and the command ends in an error. Without an instant each run reads the clock; with
  one, a whole minute in UTC such as `2026-12-01T06:00:00.000Z`, they run as if it were that
  moment. A calendar gets its
  mail only at the hour of its own mail settings ("Settings", "Daily e-mail"; until saved,
  07:00, so both seeded calendars at once) in the calendars' time zone, at most once a local
  day: to send a calendar's mail again the same day, delete that day's mark (`PK`
  `CAL#<calendarId>#DAILY`, `SK` the date) in the table `mail` at http://localhost:8001. Nothing
  seeds the mail settings.
- **The retention by hand**: `npm run retention:run -w backend`. The daily timer of the cloud
  does not run locally; this starts the retention (`RetentionFunction`) once through
  `local:lambda`, waits and prints its result, such as `{"outcome": "done", "calendarCount": 2,
  "doneCount": 2, "deleted": {"appointments": 0, "events": 0}}`. It takes no argument and reads
  the clock: in every local calendar that is not being deleted it deletes the appointments
  whose day is 24 months old and the calendar events written 60 days ago
  (`docs/ARCHITECTURE.md` section 4, "Retention"). The seed writes nothing that old, so a
  fresh stack answers zeros; what it did for each calendar is in the terminal of
  `local:lambda`, one line a calendar. It has nothing to do with mail, and is listed here
  because it needs `local:lambda`.
- **`MAIL_ALLOW_NOW`**: `local:up` writes it `true` into `env.local.json` for the mailer and for
  the starter of the daily mail alone, so that the script and the journeys may give the daily
  mail its "now", which the starter passes on to each calendar's run. The template declares it
  empty: in the cloud an event with a "now" is refused. A stack whose `env.local.json` lacks the
  variable, or the starter's section, needs `local:up` again (tables and accounts are kept), then `local:api` and
  `local:lambda` restarted.
- **`MAIL_STAGE`**: `on` in `env.local.json` (under `Parameters`, so for every function that
  declares it: the mailer and the mail's routes). To see the page's "E-mail is not available
  yet.", change it to `off` there by hand, restart `local:api`, and set it back after, with
  another restart; `local:up` also writes it `on` again.

### 3.6 A calendar's own key: the fake Parameter Store

- **The fake Parameter Store**, the service `fake-parameters` of the Docker stack
  (`docs/ARCHITECTURE.md` section 8), keeps the calendars' own Anthropic keys in the place of
  AWS Systems Manager Parameter Store, in memory until the container stops: `local:down`, or a
  restart of the container, loses them, and a calendar whose item still names a key is then
  checked as "refused" until a key is saved again. http://localhost:9231/names lists the names
  it holds, never a value. Its log, one line per request with no name and no value:
  `docker compose logs fake-parameters` (in `backend/`). After a change to
  `backend/docker/fake-parameters.mjs`: `docker compose restart fake-parameters`.
- **A stack started before the stand-in existed** needs `npm run local:up -w backend` once
  more (it starts the new container and writes the two variables into `env.local.json`) and a
  restart of `local:api` and `local:lambda`, which read that file when they start.
- **A key to type locally.** With the fake Claude any text shaped like a key is accepted
  (`sk-ant-` and at least 13 more letters, digits, `-` or `_`), but one that ends in `refused`,
  which is refused as Anthropic refuses a key it does not know, and one that ends in
  `unreachable`, which is answered as Anthropic overloaded. A key that ends in `spendlimit`,
  `nocredit`, `ratelimit` or `down` is accepted when saved and fails in that way when the
  assistant is asked with it: a way to see, by hand, the platform's key step in, or the
  assistant stop. Never type a real key into a stack that talks to the fake Claude: nothing
  needs it.
- **The mail of a failing key, by hand.** With `local:lambda` running, save a key that ends in
  `spendlimit` or `nocredit` in a calendar and write to the assistant there: the calendar's
  Administrator and the super-user each get a mail in the fake mail, http://localhost:8025. A
  key saved and then lost by the fake Parameter Store (a restart of its container) sends the
  mail of a refused key. One mail leaves per key, reason and local day: to see it again the same
  day, delete the mark in dynamodb-admin, table `mail`, partition `KEYALERT#<the calendar's
  identifier>`. A stack started before this function existed needs `local:up` once more and a
  restart of `local:api` and `local:lambda`.

## 4. The integration tests and the deploy gate

- `npm run check [-- <commit>|<a>..<b>] [-- --plan]` (`scripts/check.mjs`): the checks a change
  needs, chosen from its files by the table of `docs/ARCHITECTURE.md` section 8.1 (held in
  `scripts/change-kinds.mjs`). With no argument, the uncommitted change (tracked, staged and
  new files); with a commit, the change since it; with a range, that range. It prints each
  file's kind and each check with the kind that asks for it, then, before running anything,
  refuses (exit 2, "Nothing was run.") when a check needs what does not answer: DynamoDB on
  `DYNAMODB_PORT`, cognito-local, `local:api`, `local:lambda` or the page. Then it runs them in
  order and stops at the first failure: the lint, the typecheck, the unit tests, the audit,
  both templates' `sam validate --lint`, the journeys asked (by file; a helper changed, every
  file of its package), and the walk with `--changed`. `--plan` prints and runs nothing.

- `RUN_INTEGRATION=1 npm run test:integration -w backend`: the journeys of
  `docs/IMPLEMENTATION_PLAN.md` step 9 (`journeys.test.ts`), the calendar's
  (`calendar.test.ts`) and the assistant's (`assistant.test.ts`: against the fake Claude, with
  the throw-away accounts `chat-text`, `chat-lingua`, `chat-read`, `chat-book`, `chat-decline`,
  `chat-trouble`, `chat-rival`, `chat-note`, `chat-move`, `chat-cancel`, `chat-limit`, `chat-down`, `chat-nobody`, `chat-notadmin`, `chat-booked`, `chat-in-the-way`, `chat-full` and `chat-mark`, removed first and
  last; it never empties the `calendar` table: each of its twelve blocks that need the calendar
  creates a type of its own name (`JOURNEY_TYPES` in the file) and hours in the early morning
  on a day of its own, between the 12th and the 28th from today, through the API, and removes
  them first and last, with the weekly patterns of its type and the hours of its own it gave a
  day; the block that fills a conversation instead opens 00:00–04:00 on every day from tomorrow
  to the 31st, with fourteen weekly patterns of its type, and with
  `ASSISTANT_CAPACITY_FILE=<a file>` in its environment writes there what each of its steps
  read and wrote in the `assistant` table; the two blocks that change the hours of a whole day run on a Saturday, where the
  calendar's journeys leave nothing; the appointments it books it cancels, and those stay in
  the `calendar` table, cancelled; what it leaves in the `assistant` table stays there, under accounts that no longer exist) against the running `local:up` +
  `local:api` stack. Pass the same
  `DYNAMODB_PORT` as `local:up`. Without `RUN_INTEGRATION=1` it runs nothing and exits 0.
  `mail.test.ts` (e-mail) needs `local:lambda` too, and the set-up of every file stops when
  port 3001 or 8025 does not answer. It never empties the `calendar` table: it opens 20:00–23:00
  of its own type `mail journey` on the 45th day from today, books three appointments there
  with a note marking the run, and removes the window and the type first and last (the
  appointments stay, cancelled); its accounts `mail-bob`, `mail-boss` and `mail-nobody` are new
  each run, so the five a day never run out; it reads and forgets only the mails of the
  addresses it made, `admin`'s and `alice`'s among them.
  Removes a leftover `carol` before starting, so it can be rerun after a failed run. **The
  journeys refuse to start when `env.local.json` wires the real Claude** (section 3.4), every
  one of them, the calendar's too: run `local:up` without `ANTHROPIC_API_KEY`, then restart
  `local:api`. The check reads the file, which is what `local:api` was started with only if it
  was restarted after the last `local:up`. **The
  calendar journeys empty the local `calendar` table first** (helper `resetCalendarTable()`,
  which refuses any endpoint but `localhost`/`127.0.0.1`): calendar data made by hand is lost
  when they run.
- **A journey's people.** The back end's journeys sign in by address as the seeded people, and
  make each throw-away person straight in cognito-local and in the table `calendar`, with no
  invitation: `createPerson` in `backend/tests/integration/setup.ts` (the address
  `<name>@example.com`, the password `THROWAWAY_PASSWORD` unless given one, permanent, the three
  details, and a link with the role and the state the journey asks for, or none);
  `removePersonIfPresent` takes the links and the account away, first and last. The calendar
  journeys write the two seeded calendars and their links again after emptying the table.
- `DYNAMODB_PORT=8002 RUN_INTEGRATION=1 npm run test:integration -w frontend`: runs `frontend/tests/integration`
  (`login.service.test.ts`, `journeys.test.ts`, `logout.service.test.ts`, `calendar.test.ts`,
  `change-password.test.ts`, `forgot-password.test.ts`, `language.test.ts`, `profiles.test.ts`, `two-calendars.test.ts`,
  `invitations.test.ts`, `calendars.test.ts`, `mail.test.ts`, `mail-settings.test.ts` and `assistant.test.ts`: the services against cognito-local on 9229
  and the API on 3000, `docs/FRONTEND_SERVICES.md` section 14; the sign-out's is its section
  20.9: `alice` only, no table touched, every session it opens signed out at its end; the mail's needs
  `local:lambda` too, and its throw-away person `fe-mail` asks for all of its five mails of the
  day; `calendars.test.ts` needs `local:lambda` as well, since a deleted calendar's closing mail
  is the mailer's, which then starts the eraser). Needs `local:up` + `local:api` running and, in a Codespace, the iptables rule of section 3.3.
  Without `RUN_INTEGRATION=1` it runs nothing and exits 0, like the back end's.
  **The same `DYNAMODB_PORT` as `local:up`** (8000 when it is not given): the journeys write
  their throw-away people straight in the local stack, the account in cognito-local and the
  link to the first calendar, "Studio Ada", in DynamoDB Local (`createPerson` of `local.ts`),
  since a calendar sends 20 invitations a day at most. They remove them through the API
  (`removePerson`: in each of the two seeded calendars, its Administrator's
  `DELETE /calendars/{calendarId}/users/{userId}`, which cancels the person's future
  appointments and ends an account left in no calendar), first
  too, so a run can follow a failed one. The people made that way: `fe-calendar`,
  `fe-calendar-b`, `fe-password`, `fe-mail`, the assistant's three, `fe-two` (a User of both
  seeded calendars), and four in no calendar, `fe-first` (the first sign-in, given a temporary
  password by `setTemporaryPassword`), `fe-language`, `fe-answer` and `fe-forgot` (the forgotten
  password: `forgot-password.test.ts` reads its code in cognito-local's data file under
  `backend/.cognito/db`, so it runs on the machine of the stack).
  `change-password.test.ts` changes the password of `fe-password` only, never
  of `admin` or `alice`. **Four blocks invite, since an invitation is their story**
  (`docs/FRONTEND_SERVICES.md` section 14.13): `the invitation` of `login.service.test.ts`
  (`fe-invited`), the block of the Users in `journeys.test.ts` (`fe-journey`), `profiles.test.ts`
  (`fe-profile`) and `invitations.test.ts` (`fe-answer`, invited by both calendars). One run of
  every file spends 5 of the 20 invitations "Studio Ada" sends in a day and 2 of "Studio
  Bruno"'s; the page's journeys never reset the day's count, which the back end's
  `journeys.test.ts` deletes at its start: after three runs in a day without it, an inviting
  block fails with `invitation_limit_reached`. Nothing is skipped.
  `calendars.test.ts` signs in as the seeded super-user and, through `CalendarsService`, creates
  one calendar of its own with a throw-away Administrator, has the invitation sent again,
  renames it, deletes it with its name and asks the list again until the eraser has finished
  (`docs/FRONTEND_SERVICES.md` section 14.14). Its invitations are the new calendar's, none of
  the two seeded ones'; it removes its calendar and its account first and last, so that
  **exactly the two seeded calendars remain**, which the back end's `mail.test.ts` counts. It
  writes nothing in a seeded calendar.
  `calendar.test.ts` **never resets the local `calendar` table**:
  - it works on top of what the back-end journeys and the smoke test leave, creates only types
    named `fe-calendar …` and items of those types on free dates from today + 330 days, and
    books only for `fe-calendar` and `fe-calendar-b`;
  - it removes it all (and an earlier failed run's) before and after, the two users first:
    deleting a user cancels its future appointments, which would otherwise block deleting their
    pattern and type;
  - its appointment blocks set the settings for their run (`bookingHorizonDays` 365,
    `minBookingNoticeHours` 0, no limit) to book about a year ahead, and it writes the settings
    back to the values it read (`updatedAt`/`updatedBy` stay changed). Until the write-back it
    keeps the values read in `frontend/tests/integration/fe-calendar-settings.local.json`
    (git-ignored), which the next run writes back first if a run was killed in between
    (`docs/FRONTEND_SERVICES.md` section 14.4);
  - appointments cannot be deleted through the API: the cancelled ones and their events stay
    in the local table as history, like the smoke test's.

  `assistant.test.ts` runs `AssistantService` **against the fake Claude** and refuses to start
  when `env.local.json` wires the real one, with the same repair as the back end's journeys
  (`local:up` without `ANTHROPIC_API_KEY`, then a restart of `local:api`); its check has a unit
  test, so the refusal is seen in `npm run verify -w frontend` without wiring anything
  (`docs/FRONTEND_SERVICES.md` section 14.7):
  - it sends three sentences that `answers.json` already answers for the back end's journeys
    (the reading, the booking, the declining), so it needs what they fix: 05:00 free on the
    25th, the 26th and the 27th day from today, and settings that let a User book 27 days ahead
    (the default horizon is 56 days). It changes no setting and nothing of the fake;
  - its throw-away users are `fe-assistant-read`, `fe-assistant-book` and
    `fe-assistant-decline`, one per block, made by `createPerson` and removed first and last.
    A new account has all of the day's messages, so the daily limit is never met;
  - **it never resets the `calendar` table**: each block creates a type named `fe-assistant …`
    and one extra window 05:00–07:00 of it on its day, and removes the user, the window and the
    type before it starts and after it ends. When hours of somebody else lie there (a back-end
    run interrupted before its clean-up), the block fails with `availability_overlap`: run the
    back end's journeys, or start the stack afresh;
  - what stays: in `calendar`, the appointment of the booking block, cancelled when its user
    was removed, with its events; in `assistant`, the
    conversations and the day's count of accounts that no longer exist, which nobody reads.
- Integration files run one at a time, in both packages (`fileParallelism: false` on the
  `integration` projects): they share one `sam local`, one DynamoDB Local and one cognito-local.
  Their order is not fixed, so every file prepares its own state. Never run the back end's and
  the front end's integration tests at the same time by hand (two terminals): nothing prevents
  it.
- `DYNAMODB_PORT=8002 npm run verify -w backend`: typecheck, lint, audit, `sam validate --lint`,
  unit and integration tests (sets `RUN_INTEGRATION=1` itself), with typecheck, lint and unit
  tests also for `shared`, then the front end's integration tests; stops at the first failure.
  Needs `local:up`, `local:api` and `local:lambda` running; never starts them. On success writes
  `.verify-ok` (`<commit> <epoch> <clean|dirty>`, git-ignored); removes it at the start. The
  stamp stays valid past later commits that change only documents and tests
  (`node scripts/lane.mjs stamp <commit>` says whether it holds).
- The root `npm run verify` runs the back end's `verify`, then the front end's.

## 5. The front end

- `npm run dev -w frontend` (`frontend/scripts/dev.mjs`; `-- <port>` for another port than
  5173): the page on http://localhost:5173 against the local stack, foreground, for local work
  only.
  - `-- --lan` offers it to a phone on the same Wi-Fi too: it also listens on each private
    address of the machine (10.x, 172.16–31.x, 192.168.x; never on all addresses) and prints
    the one to open. Only the page answers there; it passes `/api/…` and `/cognito/…` on as
    usual, so the network reaches the local stack and its made-up accounts until Ctrl-C. It
    refuses when there is no private address, and when `backend/env.local.json` does not wire
    the fake Claude (anybody on the network could spend the real one's key). The page there is
    on plain HTTP: what needs a secure context is judged at the deployed page.
  - Needs `local:up` (it reads the client id from `backend/env.local.json` and says so when the
    file is missing) and, to sign in, `local:api`.
  - Serves `/`, `/style.css` and `/app.js` (bundled by esbuild at every request: an edit shows
    after a reload of the page; an edit to `dev.mjs` itself needs a restart).
  - Its first language is the one this browser remembers, else the browser's own, else English;
    the sign-in screen and "My details" choose another (`docs/MULTILANGUAGE_ARCHITECTURE.md`
    section 6). `http://localhost:5173/?padded` shows the page in the padded test language:
    every text between ⟦ ⟧ and a third longer, so that a word written straight into the code
    shows without marks and a place too tight for a longer language shows at once. Only this
    bundle has it.
  - Its bundle skips the sign-out everywhere after a change of password
    (`SKIP_GLOBAL_SIGN_OUT` true): cognito-local has no `GlobalSignOut`, so another browser
    signed in as the same person stays signed in (`docs/FRONTEND_ARCHITECTURE.md` section 12.1).
  - Passes `/api/…` on to `http://127.0.0.1:3000` and `/cognito/…` to `http://localhost:9229` so
    that the browser sees one origin (the API has no CORS), sends
    `Content-Security-Policy: default-src 'self'; frame-ancestors 'none'; base-uri 'none'` with
    the page (so a preview pane that is a frame shows nothing: open a browser tab), listens on
    `127.0.0.1` only and never prints a request's body or headers.
  - The console's one known report is `zod`'s `eval` probe (`docs/FRONTEND_ARCHITECTURE.md`
    section 10, open point O5). A reload of the page signs out
    (`docs/FRONTEND_ARCHITECTURE.md` section 10, open point O3).
  - In a Codespace, open the forwarded port 5173 in a browser tab ("Open in Browser" in the list
    of ports, then "Continue" on GitHub's notice; not the editor's preview pane, which is a
    frame): the bundle's addresses have no host, so any origin works. The server must be
    running: nothing answers on the port otherwise.
- Stopping a background `dev` by name: `pkill -f 'node scripts/dev[.]mjs'`, in a command that
  holds no other text matching it (a shell whose command line matches is killed too).
- `npm run seed:local -w frontend` (`frontend/scripts/seed-local.mjs`): gives the two local
  calendars a week to look at, through the local API (needs `local:up` + `local:api`). Each
  seeded Administrator's calendar is the one `GET /me` names for them.
  - In "Studio Ada", as `admin@example.com`: the types "Studio" and "Piscina" and 8 weekly
    patterns, valid for 60 days from today (today in the calendar's zone, read from the
    settings), so the dates the front end's integration journeys use (from today + 330 days)
    stay free. Then, as `alice@example.com`, for herself: 5 appointments at fixed times of next
    week, the week after the one of today, some with a note (`docs/FRONTEND_WALK.md` section 1
    names them). Next week is wholly to come whatever the day and the hour, so the seed gives
    the same on every day; a time the calendar does not offer her is reported and left out.
  - In "Studio Bruno", as `bruno@example.com`: the type "Sala" with 5 weekly patterns, the
    mornings of Monday to Friday, and one appointment of `alice`, a User of both calendars, in
    the next week at a time she is free in the first: in "Studio Ada" that time then shows as
    one she is busy elsewhere.
  - `alice` books only what her own view of the calendar offers, so the current settings
    decide, and no setting is changed.
  - **It only adds, and it can be run again**: a type that exists by its name is kept, a
    pattern that would overlap one that is there is left out, and `alice` gets appointments in
    a calendar only while she has none to come in it. It refuses any address but `localhost`
    and `127.0.0.1` (`SEED_API_URL`, `SEED_COGNITO_URL` for other local ports); it prints what
    it created, never a token or a password. Appointments cannot be deleted through the API.
  - **After the back end's calendar journeys the seed adds to what they left**: they empty the
    table and then leave their own data in it, and the seed keeps a type of its names and
    leaves out a pattern that would overlap. The seed's calendars as it alone makes them come back with
    `npm run walk:reset -w frontend` (below), with no restart; `npm run walk -w frontend` runs
    it by itself, so the root `verify` and a walk can follow each other.
  - Its date arithmetic imports `shared/src/calendar/time.ts` in node (Node ≥ 22.18, type
    stripping), like the smoke test's.
  - `SEED_TODAY=YYYY-MM-DD` makes it take that date as today, to try the seed, or the walk's
    reset that runs it, as on another day of the week. The date may not be before the real
    today (the server keeps its own clock, and next week's slots must still be to come):
    `SEED_TODAY=<a date> DYNAMODB_PORT=8002 npm run walk:reset -w frontend`.
- `npm run walk -w frontend` (`frontend/tests/walk/run.mjs`): walks `docs/FRONTEND_WALK.md` in
  a browser without a window, by the files of `frontend/tests/walk/`, and reports each check.
  - A green `-- release`, or `-- --changed <one commit>`, on a tree clean at its start and its
    end, with HEAD unmoved, writes `frontend/.walk-ok` (`<commit> <epoch> clean <base
    commit|release>`, git-ignored), the proof the page's deploy asks for; any other run says
    "No stamp" and why. Every run but `--plan` removes the older stamp at its start.
  - **Once per machine**, after `npm ci`: `npx playwright install chromium` fetches the browser
    of the pinned Playwright (about 570 MB, kept outside the repository, in the user's cache).
    After a change of Playwright's version, the same command again.
  - Needs the stack running and the page: `local:up`, `local:api`, `local:lambda` (once
    `local:api` has built), `dev`; and `DYNAMODB_PORT` as for every command. It says which of
    them does not answer and stops. **It needs no fresh stack and no seed**: every file runs
    `walk:reset` (below) before its first check and the runner once more after the last file,
    so it can follow another walk or the root `verify`, and it leaves the stack as seeded.
    **Whatever was in the three tables is lost.**
  - One file a section (`*.walk.ts`, vitest's project `walk`), each in the modes `run.mjs`
    lists for it: every section in English at 1280 × 800; section 2 in Italian and at
    390 × 844 too; the files whose section holds a check written for a phone's width at
    390 × 844 too; the languages themselves in Italian; the look of every screen in English, in
    Italian and in the padded test language at both widths. The whole of it takes about seven minutes; the whole English walk about six and a half, the texts' walk a minute and a half, a screen's walk from 40 seconds to two minutes. At the end: one
    line per check and mode, the checks of the document no file recorded, the time of each
    mode; it exits 1 when a check is no or not run, or a file failed.
  - **Less than the whole walk**, by what follows `--` (which walk for which change:
    `docs/FRONTEND_WALK.md` section 1; the tables are `frontend/tests/walk/levels.mjs`):
    - `-- --changed` walks what the files changed since the last commit ask for, the ones git
      does not know yet included, and first says what each file asks for; `-- --changed
      <commit>` compares with another commit, `-- --changed <a>..<b>` asks for the files
      changed between two. A change that asks for nothing walks nothing and needs no stack.
      The back end's files choose no walk: when a change alters a route's answer that a screen
      shows, name the screen.
    - `-- screen <name> [<name>…]` walks the sections of those screens (`login`, `calendars`,
      `week`, `appointments`, `mail`, `me`, `assistant`, `password`, `settings`, `users`,
      `availability`, `all-calendars`, `language`) and the look of every screen at 390 × 844.
    - `-- texts` walks section 2 and section 6.7 in all their modes.
    - `-- english` walks every section in English, section 6.7 as it is written.
    - `-- release` walks every file in every mode, section 6.6 included (as `--mail-off`).
    - `--plan` beside any of these says what would be walked and walks nothing.
    - A walk shorter than the document prints its own checks alone, not the ones it left.
  - `-- --file <name>` (`-- --file 2-sign-in`) runs one file alone, in its modes: 15 s for
    section 2 in its four. `TAG=<tag>` names what the run creates (`walk-<tag>-a`,
    "Walk <tag>"); a run without it makes its own.
  - `-- --mail-off` also walks section 6.6 (checks 257 to 260): its file **stops whatever
    serves port 3000**, starts `local:api` in the background with `MAIL_STAGE` `off`, and after
    two checks starts it again with `on`, about 45 s in all. A `local:api` running in a terminal is ended by
    it, and the one it leaves writes to a file of the temporary folder, whose path it prints.
  - **What a green run proves and what it does not**, and each file's modes:
    `frontend/tests/walk/README.md`. It writes `results-<tag>.jsonl` and `shots/`
    in that folder, both git-ignored.
  - Never while the integration tests of either package run: they share the one local stack.
- `npm run walk:reset -w frontend` (`frontend/scripts/walk-reset.mjs`): puts the local stack in
  the state `docs/FRONTEND_WALK.md` section 1 asks for, with no restart, in about 2 s.
  - It empties the tables `calendar`, `assistant` and `mail` (so the calendars' data, the
    conversations and the day's counts of messages, mails and invitations start again), ends
    every account of cognito-local but the six seeded ones, writes what
    `backend/scripts/local-seed.sh` writes (the six people with their passwords and details and
    no language, the two calendars and their links; from `frontend/scripts/walk-seed.mjs`,
    since the seed itself takes half a minute), forgets the fake mail's mails, runs `seed:local`, then reads the state back
    and says it is the walk's, or exits 1 naming what differs.
  - `-- --seed` runs the back end's seed itself in the place of the reset's own writing
    (about 27 s). The walk's file `0-reset.walk.ts` compares the two results item by item, so
    a change to the seed that the reset lacks fails the walk.
  - **Whatever was in the three tables is lost**, a calendar made by hand included. It refuses
    any address that is not on this machine, and it stops and starts no container.
  - **What it does not reset:** the table `hello-messages`; what a running `local:api` was
    started with (after a hand-made change of `MAIL_STAGE`, `env.local.json` says `on` again
    while the API still runs with `off` until its restart); the sessions of a browser that is
    signed in (the page of a person whose account was ended, or whose password was put back,
    must be reloaded) and what the browser itself remembers, the language of the sign-in
    screen; cognito-local's log, where the codes and temporary passwords of earlier runs stay;
    the files a walk wrote (`results-<tag>.jsonl`, `shots/`); a stalled `sam local` (section
    3.3), which only a restart of `local:api` cures.
  - Never while the integration tests of either package or a walk run.
- `API_URL=… COGNITO_URL=… CLIENT_ID=… [DEFAULT_LANGUAGE=it] npm run build -w frontend` (`frontend/scripts/build.mjs`):
  writes `frontend/dist/` (git-ignored, emptied first): `index.html`, `style.css`, `app.js`
  (minified) and `app.js.map`, and prints their sizes. The three values come from the
  environment only, never from a committed file; a missing one stops the build and is named.
  `DEFAULT_LANGUAGE`, one of the calendar's languages, is the page's language for a browser
  that remembers none and speaks none of them; English when it is not given.
  No variable turns off the sign-out everywhere after a change of password: a build always
  does it. The
  front end's deploy command runs it with the stack's values (section 6); `backend`'s `build` is
  another thing (`sam build`).

## 6. The cloud and the operator's scripts

Every command of this section that names a stack acts on a real AWS account. `CLAUDE.md`
("Cloud safety") says when Claude Code may run one: only when explicitly asked.

- **The stack in use:** `shared-calendar-api` in `eu-north-1` (the organization's policy blocks
  regional services in every other region); its tables are `shared-calendar-api-calendar` and
  `shared-calendar-api-hello-messages`. The page is the stack `shared-calendar-web` (a private
  bucket behind a CloudFront distribution, `docs/FRONTEND_ARCHITECTURE.md` section 13), in the
  same region and account. The old stack `hello-world-api` is deleted
  (`docs/IMPLEMENTATION_PLAN.md` step 58); both deploy scripts refuse its name.
- **Signing in:** the operator signs in with IAM Identity Center:
  `export AWS_PROFILE=shared-calendar-admin`, and when the session expires
  `aws sso login --profile shared-calendar-admin --use-device-code` (device code: the Codespace
  has no local browser callback). The old profile `hello-admin` (SSO session `hello`) is no
  longer used; it may still be in the operator's `~/.aws/config` (`docs/RENAME_PLAN.md`).
- **Targets.** A stack target reads its ids from the CloudFormation outputs (read-only
  `describe-stacks`) in `samconfig.toml`'s region unless `AWS_REGION` is set. `local` uses
  `env.local.json` and dummy credentials. The pool of people and its app client are the
  outputs `UserPoolId` and `UserPoolClientId`. `backend/scripts/target.sh`, which
  `bootstrap-superuser`, `test-user` and `smoke` share, reads nothing else of the stack but
  its table names, the API's address and `MailStage`.
- `npm run deploy -w backend`: refuses (exit 1, names the reason and the command that gives the
  stamp) unless `.verify-ok` is younger than 30 minutes, says `clean`, names HEAD or a commit
  after which only documents and tests changed, and the whole repository's tree is still clean
  (front-end work in progress blocks a back-end deploy too; the check is `scripts/deploy-gate.sh`,
  which both deploy scripts source); then `npm run build` and
  `sam deploy` with the default config env, whose `parameter_overrides` in `samconfig.toml` set
  `FunctionArchitecture`, `AssistantModel` and `AssistantDailyMessageLimit`,
  the mail's (`MailStage`, `MailDomain`, `MailFromLocalPart`, `MailFromName`, `PageAddress`) and
  `DefaultLanguage` (`it`: the installation's language, for the mails and the invitation of a
  person whose account holds none, and for the page; `docs/MULTILANGUAGE_ARCHITECTURE.md`
  section 4.3).
  Extra arguments go to `sam deploy`. The first deploy of a stack adds `AlertEmail`, and a
  `--parameter-overrides` on the command line replaces samconfig's whole list, so it repeats the
  four with their values (`docs/RUNBOOK.md` section 3, step 2); later deploys take no argument
  and reuse the stored address. Never put an e-mail address in `samconfig.toml`: the repo is
  public. Refuses any argument naming the deleted stack `hello-world-api` (`docs/RENAME_PLAN.md`
  section 6.3: sam would create a second, empty stack under the old name).
- `npm run deploy -w frontend` (`frontend/scripts/deploy.sh`, `docs/FRONTEND_ARCHITECTURE.md`
  section 13.6): releases the page; the procedure is `docs/RUNBOOK.md` section 2, step 6. In
  order: the lane (`node scripts/lane.mjs page`: fast when only documents, tests and the
  screens' files changed since the latest `vX.Y.0`, else full, naming the first other file;
  `docs/ARCHITECTURE.md` section 8.1) and its gate (fast: `frontend/.walk-ok` of a walk with
  `--changed <that tag>` or of a release's walk; full: `backend/.verify-ok` and a release's
  walk's `frontend/.walk-ok`), the repository's `npm run lint`, the audit,
  `npm run verify -w frontend`, a read of the back end's stack (`ApiUrl`, `UserPoolClientId`, `DefaultLanguage`, English
  when the stack has no such output;
  stack name and region from the two `samconfig.toml`, which must name one region; `AWS_REGION`
  wins), `sam deploy` of `frontend/template.yaml` to the stack `shared-calendar-web` with
  `ApiDomain` (change set confirmed; no `sam build`, no bucket for artifacts; a release that
  changes no resource asks nothing), a read of its outputs, the build (`API_URL=/api`, `DEFAULT_LANGUAGE` from the read), four
  `aws s3 cp` by name with content type and `Cache-Control: no-cache` (`index.html` last; never
  `sync` or `--delete`: the bucket's policy names four objects), an invalidation of `/*` that it
  waits for, and four checks with curl and no credentials, PASS or FAIL each (`/` 200 with the
  Content-Security-Policy, `/app.js` 200, `/api/me` 401 and `/api/no-such-route` 404 with
  the API's JSON). In the fast lane, with the four passed, it tags HEAD with the next
  `vX.Y.Z` (unless a `v*` tag points at it already) and prints the `git push` of the tag.
  - Its only argument is `--dry-run`: the lane and its gate, the lint, the audit, `verify`, the
    read, the build, then what it would deploy, upload, invalidate, check and tag; it changes
    nothing, tags nothing, and does not need the hosting's stack. **No switch skips the gate**, for the dry run neither.
  - The page's own name: `PAGE_DOMAIN` and `PAGE_CERTIFICATE_ARN` (`docs/CUSTOM_DOMAIN.md`).
  - It refuses any argument naming `hello-world-api`, and takes and prints no token and no
    password. A fifth file of the page is a change to the bucket's policy in the template and
    to the script's list.
- `npm run bootstrap-superuser -w backend -- <stack|local>`
  (`backend/scripts/bootstrap-superuser.sh`): makes one super-user, the only way to make one
  (`docs/ARCHITECTURE.md` section 6.1; `<stack>`: your AWS login, **it changes the cloud**). It
  asks for the e-mail address to sign in with, made small letters, then for the password, hidden,
  twice, checked against the pool policy first. It creates the account without Cognito's
  invitation, puts it in the group `superuser` and sets the password as permanent, through
  `backend/scripts/cognito.mjs` (`set-password`). An address that has an account already is
  refused and nothing is changed, so the script does not set a password again; a step that fails
  after the creation deletes the account again. Run once per super-user. It asks no details: a
  super-user's `GET /me` answers them `null`. A super-user is removed by the operator in the
  Cognito console. Reads stdin: three lines, the address and the password twice.
- `npm run old-items -w backend -- <stack|local> [--delete]` (`backend/scripts/old-items.sh`,
  its logic in `backend/scripts/old-items.mjs`): the items of the layout of before several
  calendars, which the new code never reads and which hold personal data
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 10.7), deleted once at the release
  (`docs/RUNBOOK.md` section 2.5, step R10a). Without `--delete` it changes nothing: a
  consistent scan of the keys of the tables `calendar` and `mail`, and one line per kind
  (`LOCK`, `SETTINGS`, `TYPE`, `PATTERN`, `OVERRIDE`, `WINDOW`, `APPT`, `EVENT`, `APPTID#…`,
  `DELETEDUSER#…`, and the old `SETTINGS` of the daily mail in `mail`) with its count, then
  `total <n>`. With `--delete` (`<stack>`: your AWS login, **it changes the cloud**) it asks
  for that total to be typed back, counts again and refuses if the total moved, deletes the
  items one by one by their keys, counts once more and exits 1 unless the total is 0; a second
  run says "Nothing to delete". The old keys are one list in the `.mjs`; it refuses to run when
  an entry could match a key under `CALENDARS`, `CALNAME#…`, `CAL#…` or `PERSON#…`, and its
  unit test (`backend/tests/unit/scripts/oldItems.test.ts`) says so. What expires by itself is
  left: the old daily marks and counts of `mail`, the table `assistant`. It prints no key and no
  item's content. Locally it takes `DYNAMODB_PORT`.
- `npm run test-user -w backend -- <local|cloud> <email> <calendarId>`
  (`backend/scripts/test-user.sh`): makes one User of one calendar straight in Cognito and in
  the table `calendar` (`local`: the emulators; `cloud`: the stack of `backend/samconfig.toml`,
  your AWS login; **it changes the cloud**): an account for the address, with a **temporary**
  password, so that its first sign-in shows "Choose your password", and an accepted link with
  the role `user` to the calendar (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.6,
  `docs/FRONTEND_WALK.md` section 6.1). It is the one path that links a person to a calendar
  without their own Accept, and one of the two exceptions the root `CLAUDE.md`'s password rule
  names. Locally use an address at `example.com`
  (`npm run test-user -w backend -- local guest@example.com 00000000000000000000000000`); in the
  cloud an address of your own, so that the calendar's mails to this User reach you. The address
  is made small letters; it is an argument, never written to a file. The details are
  placeholders ("Test User", an address in Rome). The temporary password is asked for, hidden,
  twice, checked against the pool policy, and set through
  `backend/scripts/cognito.mjs` (`set-temporary-password`). It refuses an address that has an
  account, an identifier that is not a calendar's, and a calendar that does not exist or is being
  deleted, and changes nothing then; a step that fails after the creation deletes the account
  again. No route removes the User: the operator does, at Cognito and in the table. Any other
  target is refused. cognito-local checks
  neither the challenge's session nor the rule for the new password: the page does the latter
  itself, and the end of Cognito's 3 minutes is seen only in the cloud.
- `DYNAMODB_PORT=8002 npm run smoke -w backend -- <stack|local>` (`backend/scripts/smoke.sh`):
  the smoke test, on the API of several calendars. **What it makes:** two throw-away calendars,
  `smoke-<epoch>-a` and `smoke-<epoch>-b`, created through `POST /calendars`, and six throw-away
  people: an Administrator for each, a User of both, a User of each, and a third User of the
  first. Each is invited through the API; the script then sets the account a permanent password
  it makes itself (node's `crypto`, checked by `password_problems`) through `cognito.mjs`, signs
  in, stores made-up details with `PUT /me` and accepts. Their addresses are
  `smoke-<epoch>-<person>@example.com` locally and SES's mailbox simulator with a label
  (`success+smoke-<epoch>-<person>@simulator.amazonses.com`) against a stack; no line prints an
  address, a person is named by what they are and by the account's identifier.
  **What it needs:** a super-user who exists already, whose password it asks for (stdin; against
  a stack the address too; locally it is `superuser@example.com` of section 3); the stage of
  e-mail `on` (at `off` and `domain` no calendar can be created: it checks the sign-in, Hello
  World, `GET /calendars` and the `503 mail_unavailable` of `POST /calendars`, says that the rest
  was not run, and exits 0); locally `local:up`, `local:api` and `local:lambda` running, the last
  for the mail on demand and for the deletion (the closing mail, then the eraser); against a
  stack your AWS login and, for the assistant's exchange, the key (`assistant-key` below: without
  it the message answers `503 assistant_unavailable`, one FAIL, and the other checks run).
  **The checks,** PASS, FAIL or SKIP each, 87 lines at `on`: the super-user's sign-in, `GET /me`
  and `/hello` with its row; the two calendars and their Administrators; the invitations, with
  check 2 of `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12.3 (an address with an account and
  one without answer the same); `/hello` as a User; check 1 of that section (nine routes of a
  calendar that is not the caller's answer `404 calendar_not_found` with the body of a calendar
  that does not exist, for four callers, both ways); the first calendar's type, window, a User's
  own booking, its move and its cancellation, the Administrator's custom times on the 5-minute
  step, and the capacity of a type of 2; check 5 of that section (busy in the other calendar:
  `busyElsewhere` for the person, nothing for the Administrator, `user_busy` with the body of a
  User busy in the calendar itself); a User removed, the account gone; one exchange with the
  assistant ("What are the calendar's settings right now?", statuses and counts only); a
  person's own change of password at Cognito; a mail on demand; the deletion of both calendars
  with their names, waited for in `GET /calendars` up to three minutes, and every throw-away
  account gone. Locally the two checks of `GlobalSignOut` print `SKIP` (cognito-local has none),
  the mail is looked for in the fake mail instead of the mailer's log, and the fake Claude's
  scripted read names a seeded calendar, so the exchange proves the route and that the read is
  answered `calendar_not_found`; only a run against a stack proves which error a wrong current
  password gets, the revocation, the real model's read and SES.
  **How long, what it costs, what it leaves:** about half a minute locally; against a stack a
  few minutes, about a US cent at Anthropic, and two closing mails to every super-user, the only
  mails that reach a person. It removes everything it made, on every exit (a failed check,
  Ctrl-C): the conversation ended, the calendars deleted through the API and waited for, an
  account still there deleted straight in Cognito, its two Hello World rows deleted. What stays
  expires by itself (the ended conversation's items, one person's count of the day's mails), and
  the lock item of each throw-away person in the table `calendar` (`PERSON#<id>#LOCK`), which
  nothing deletes. It can be run twice in a row. Its date arithmetic imports
  `shared/src/calendar/time.ts` in node (Node ≥ 22.18, type stripping).
  `backend/scripts/cognito.mjs`, its helper for the Cognito calls that carry a secret, reads every
  password and token on stdin: `sign-in`, `tokens` (access and refresh token, one per line),
  `refresh`, `change-password` (three lines: access token, current, new), `sign-out`
  (`GlobalSignOut`), `set-password`, `set-temporary-password` (the next sign-in must choose
  another); `<username>` is the e-mail address or the account's identifier; errors print `<name> <message>` with any secret blanked.
- `npm run assistant-key -w backend -- <stack>` (`backend/scripts/assistant-key.sh`): stores the
  Anthropic API key as the SecureString `/<stack>/anthropic-api-key`, encrypted with the
  account's default key for Parameter Store, or replaces it (a rotation); the procedure is
  `docs/RUNBOOK.md` section 3.2. **It changes the cloud.** Before it asks for the key it refuses,
  each with `ERROR:` and exit 1, nothing changed:
  - no argument, or more than one: `usage: npm run assistant-key -w backend -- <stack-name>`;
  - `local`: the local stack takes its key from `local:up` (section 3.4);
  - `hello-world-api`, also as `--stack-name=hello-world-api`: the deleted stack; any other
    argument starting with `-`: it takes a stack name, not an option;
  - a stack it cannot read: `cannot read stack <stack> in <region> (stack name, region, AWS
    login?)` (read-only `describe-stacks`, in `samconfig.toml`'s region unless `AWS_REGION` is
    set);
  - a stack without the assistant, whose parameters lack `AssistantModel`: `stack <stack> has no
    assistant yet (no parameter AssistantModel): deploy it first`.
  When the parameter exists it says `replacing version N (a rotation)` and asks for `y`. Then it
  asks for the key once, without echo, and refuses one that does not start with `sk-ant-`, holds
  a character other than a letter, a digit, `-` or `_`, or is not 40 to 300 characters long, with
  messages that never show it. The key goes on a pipe to `backend/scripts/parameters.mjs`, which
  stores it with the AWS SDK (`PutParameter`, overwriting only after the `y`) and prints an
  error's name, never its message. Afterwards it prints the parameter's name, type, version and
  date from `DescribeParameters`; no command of the script reads the value back. The functions
  keep a key ten minutes, so a rotation takes effect within ten minutes.
- `npm run budget -w backend -- <stack> [--dry-run]`: creates the 1 USD monthly budget
  `<stack>-monthly` (e-mail to the stack's `AlertEmail`) through the Budgets API. Not in
  `template.yaml`: no `AWS::Budgets::Budget` in CloudFormation in `eu-north-1`. Idempotent; no
  local target.

The rules for writing these scripts (how a password travels, what runs on both macOS and Linux)
are in `backend/CLAUDE.md`, "Writing the scripts".
