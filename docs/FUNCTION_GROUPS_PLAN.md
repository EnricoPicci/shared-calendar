# Back end: the 44 routes in eight functions (implementation plan)

**Version:** v7 (2026-12-01): step g6 parts A to F done, deployed and released as `v4.1.0`; part G, the cold start read some days later, is what is left. v6 (2026-12-01): step g5 done, `me` and `assistant` grouped, `GROUPED` gone,
`EAGER` kept. v5 (2026-12-01): step g4 done, `mailStart` and `accounts` grouped. v4
(2026-12-01): step g3 done, `calendarWrite` grouped. v3 (2026-12-01): step
g2 done, `read` grouped. v2 (2026-12-01): step g1 done, the mechanism and the two checks, nothing grouped;
the trial of `sam local` answered (section 7). The rhythm agreed for the rest: g2 to g5 in one
run, a commit a step, then g6 alone. v1 (2026-12-01): the plan, after the Product Owner's
answers to two questions (section 2).
**Brief:** `prompts/18-function-groups/perm-p02-plan-the-seven-functions.md`; step g1,
`prompts/18-function-groups/perm-p03-step-g1-the-mechanism-and-the-two-checks.md`; steps g2 to g5,
`prompts/18-function-groups/perm-p04-steps-g2-to-g5-the-groupings.md`; step g6,
`prompts/18-function-groups/perm-p05-step-g6-the-release.md`.
**Governed by:** `docs/ARCHITECTURE.md`, `docs/CONVERSATIONAL_ARCHITECTURE.md`,
`docs/FOLDER_STRUCTURE.md`; the choice and its reasons are `docs/FUNCTION_COUNT_OPTIONS.md`
(option D, its section 4.4, with `deleteCalendar` kept alone). On any conflict the governing
documents win, and this plan is fixed. Each step writes what it built into them.
**Branch:** `lambda-permission-groups`, in its own worktree (section 6).

---

## 1. What is asked, and the shape of the answer

Today each of the 44 routes of the API has a Lambda function, a role and a log group of its
own. The routes are to be served by **eight functions**, each with one role, drawn by what an
error could damage: `read`, `calendarWrite`, `mailStart`, `accounts`, `me`, `assistant`, and
`deleteCalendar` and `confirmProposal` each alone, as they are. With the five functions no
route starts, the back end goes from 49 functions and 50 roles to **13 and 14**.

Why: a cold request costs about a second more than a warm one and about one in three is cold
(`docs/FUNCTION_COUNT_OPTIONS.md` section 2.6); the template is 80 % functions, roles and log
groups (its section 2.3); the local stack starts a container a function.

The shape:

- **The mechanism.** A function of several routes has one entry file,
  `backend/src/functions/<name>.ts`, which maps `event.routeKey` to a handler through one
  small function of `backend/src/lib`. The 44 handlers stay one a file, with their gate, their
  log line and their unit test. No router library.
- **The template.** A grouped function lists several `HttpApi` events, has one role (the
  union of its routes' roles of today) and one log group. 42 functions, roles and log groups
  go; 6 come; `DeleteCalendarFunction` and `ConfirmProposalFunction` are not touched.
- **The checks.** Two new ones before anything is grouped: a test that ties every route of
  the template to its function's entry and to one written map, and a lint rule that an entry
  imports only the handlers of its own list.
- **The documents.** `docs/ARCHITECTURE.md` section 7.1 is rewritten function by function,
  each in the step that builds it, with the list of what the code alone now guarantees.
- **The contract does not change**: same paths, same answers, nothing in `frontend/` or
  `shared/`, no journey changed, no page of `docs/journeys/` changed.
- **The cloud changes once**, in the last step, after the full regression: one deploy,
  release `v4.1.0`.

## 2. Decided before the first step

By the brief (the Product Owner, 2026-12-01), not reopened:

| # | Decision |
|---|---|
| D1 | Option D with `deleteCalendar` alone: `read` (9 routes), `calendarWrite` (18), `mailStart` (4), `accounts` (4), `me` (2), `assistant` (5), `deleteCalendar` (1), `confirmProposal` (1). The authorizer, `inviteMessage`, the mailer, the starter of the daily mail and the eraser stay as they are, with their roles, their alarms and the schedule's role |
| D2 | `deleteCalendar` keeps the role it has today, so its sentence in `docs/ARCHITECTURE.md` section 7.1 stays whole; `mailStart` holds no write of the `calendar` table |
| D3 | The names above; a log group is `/aws/lambda/<stack>-<name>` |
| D4 | One deploy, at the end |
| D5 | No local server of our own beside `sam local` |
| D6 | One entry file a grouped function, a table from `event.routeKey` to a handler; no library |
| D7 | The three conditions of `docs/FUNCTION_COUNT_OPTIONS.md` section 6: `confirmProposal` alone and no changing handler in `assistant`, by lint; the test of the routes before the first grouping; section 7.1 rewritten with each function |
| D8 | Fixed: the API contract, no wildcard action or resource, the tables, the pool of people |

Asked in this session (the Product Owner, 2026-12-01):

| # | Question | Decision |
|---|---|---|
| K1 | Where the entry files live | **`backend/src/functions/`**, a new folder beside `handlers/`, `assistant/` and `lib/`: `read.ts`, `calendarWrite.ts`, `mailStart.ts`, `accounts.ts`, `me.ts`, `assistant.ts`. `deleteCalendar` and `confirmProposal` keep pointing at their handler file and have no entry. The folder joins the 100 % line coverage |
| K2 | The cost inside `assistant` that `docs/FUNCTION_COUNT_OPTIONS.md` section 4.4 did not say (finding F6) | **Accepted, and said**: `assistant` stays five routes; the document is corrected (its v4), the sentences of the architecture are rewritten in step g5, the three routes' cold start is measured in step g6 |

## 3. What planning found

Read from `backend/template.yaml` with a throw-away script (each function's events, role,
variables, memory and timeout, then the union of each group), from the code and from AWS's
documentation. Where a finding corrects `docs/FUNCTION_COUNT_OPTIONS.md`, that document says
so in its v4.

- **F1. The sets and the gains of section 4.4 hold**, route by route, but for `mailStart`,
  which is stated anew without `deleteCalendar` (section 4.3 below), and one count: with it
  gone, `AdminCreateUser` is held by **eight** routes (`mailStart`'s four and `accounts`'s
  four), not nine. No route's set in its section 2.1 is wrong.
- **F2. No variable has two values inside a function.** Every variable that two routes of one
  future function declare has the same value in both, in the template and in
  `env.local.json` (`SKIP_GLOBAL_SIGN_OUT` is `true` locally for all four routes of
  `accounts`). So a function's variables are the plain union of its routes'. Some handlers
  will find a variable they never read (`MAIL_STAGE` in `read`, the key's name in
  `getConversation`): harmless.
- **F3. No state is kept per handler.** The only values kept between requests are in
  `backend/src/lib` and `backend/src/assistant` (the configurations read once, the Anthropic
  key and client, the remembered spending limit), keyed by nothing of a route. Handlers that
  share a container share what they already would share in their own.
- **F4. No function, role or alarm is named by another resource but the five untouched
  ones.** No function has a `FunctionName`; the four function alarms watch the authorizer,
  the mailer, the starter and the eraser; the fifth watches the API. The stack's outputs name
  no route's function. So the 42 removals pull nothing else with them.
- **F5. The test of `GATED_HANDLERS` breaks at the first grouping.**
  `backend/tests/unit/lint/calendarGate.test.ts` learns each handler's path from the
  template, by reading one `Path:` under each `Handler:`. A function of nine routes has one
  `Handler:` and nine paths. The list itself and the rule are untouched, as
  `docs/FUNCTION_COUNT_OPTIONS.md` section 4.4, point 4, says; its test is not. Step g1
  rewrites that test to read the paths from the new map (F8).
- **F6. Inside `assistant`, three routes get a heavier bundle** (K2). Today
  `getConversation`, `declineProposal` and `endConversation` are bundles of 1.15 to 1.20 MB
  with neither the Anthropic SDK nor a handler of the calendar; `sendAssistantMessage` is
  1.92 MB. Grouped, all five load the larger one: by `docs/FUNCTION_COUNT_OPTIONS.md` section
  2.6 about 150 ms more when one of the three starts cold, which will happen less often. The
  sentences that say the functions which only show or end a conversation carry no handler of
  the calendar (`docs/ARCHITECTURE.md` section 12, `docs/CONVERSATIONAL_ARCHITECTURE.md`
  section 8.2) stop being true and are rewritten in step g5. What stays true and checked by
  lint: no handler that changes the calendar or sends a mail is in that bundle.
- **F7. The repository has no YAML reader, and needs none.** The template is read as text by
  the one test that reads it today. The new test does the same, with a small pure function
  that is itself tested (step g1): no library is added.
- **F8. Once routes are grouped, the template no longer says which handler serves a route.**
  Today a route's event sits under its handler's own function. After, the only place that
  pairs `PUT /me` with `updateMe.ts` is a line of an entry's table, and a wrong pair would
  pass a test that compares route keys alone. **Proposed** (to confirm at the review of this
  plan): one written map in `eslint.config.js`, beside `GATED_HANDLERS`, `FUNCTION_ROUTES`:
  for each of the eight functions, its route keys and the handler file of each. It is "its own
  list" of the lint rule, and the test ties three things to it: the template's events, the
  entries' tables, and each table's handler. A new route is then one line there, one event
  in the template and one line in an entry. **Built as proposed in step g1.**
- **F9. The limit of a function's resource policy is 20 KB and cannot be raised**: AWS Lambda
  Developer Guide, "Lambda quotas", table "Function configuration, deployment, and
  execution", row "Function resource-based policy", and the re:Post article "How do I resolve
  the Lambda error 'The final policy size is bigger than the limit'". SAM writes one
  permission a route, each a statement that names the function, the API and the route: about
  400 characters with this project's longest path. Eighteen are about 7 kB, a third of the
  limit. An estimate until the deploy: step g6 reads the real size of `calendarWrite`'s
  policy in the cloud (`aws lambda get-policy`, a read).
- **F10. A route may answer `500` for some seconds during the deploy.** Not found in AWS's
  documentation; reasoned from the order CloudFormation works in. The API's update, which
  points a route at its new function, comes before the creation of that route's permission,
  because the permission names the API. Between the two, API Gateway may not yet invoke the
  new function, and answers `500`. A request already inside an old function is not touched:
  the old functions are deleted last, in the clean-up, long after any request of 29 s has
  ended. So: a deploy at a quiet hour, as section 4.4 already advised; the alarm
  `Api5xxAlarm` may ring once if somebody calls in those seconds; the smoke test runs after
  the stack says `UPDATE_COMPLETE`. Splitting the deploy in two would not remove the gap.
- **F11. Nothing local proves a role.** `sam local` runs every function with dummy
  credentials and applies no IAM: a grouped role that lacks an action one of its routes
  needs is green in every journey and fails in the cloud. Each new role is the union of
  roles that work today, so the risk is a slip of the pen. Step g6 guards it twice: the
  roles of the new template are compared with the unions of the roles of the tag `v4.0.0`
  by a throw-away script, before the deploy; and the smoke test, which does not call every
  route, is followed by a search of the new log groups for `AccessDenied`.
- **F12. The local stack's stall.** `sam local` stalled with every container started at once
  (`EAGER`) at about 37 functions, and later with `LAZY` too, on the first request of a
  function that had no container yet. Nine containers serve the API after step g5. `EAGER`
  starts them all before the first request, so no container is added while requests run,
  which is where the later stalls happened. It is tried in step g5, not before: until then
  more than twenty functions remain.
- **F13. Scripts and documents that name a function of a route.** `backend/scripts/target.sh`
  reads the messages table's local name under `HelloFunction` of `env.local.json`;
  `local-seed.sh` writes 23 sections named after route functions; `smoke.sh`, `mail-send.sh`
  and `mail-daily.sh` name only the authorizer, the mailer and the starter, which stay.
  `docs/RUNBOOK.md` names route log groups in sections 2.1, 2.3, 3.2 and 7.3 (section 7.2
  names `deleteCalendar`'s, which stays) and in its records of sections 2.5 and 5, which are
  history and stay as written. Two journey pages name a
  function, the mailer and the starter, which stay: no page of `docs/journeys/` changes.

## 4. The eight functions

All: Node.js 22, the stack's architecture, 256 MB, bundled by esbuild with today's options.
Every role also holds the inline statement `write-own-logs` on its own log group and nothing
else that is not listed. `R`, `W`, `D`, `B` are the four shared sets on the table `calendar`
(`CalendarReadPolicy`, `CalendarWritePolicy`, `CalendarDeletePolicy`, `CalendarBookPolicy`).
A variable shown with `''` is declared empty so that only the local stack fills it.

### 4.1 `read`

| | |
|---|---|
| Template | `ReadFunction`, `ReadRole`, `ReadLogGroup` (`/aws/lambda/<stack>-read`); entry `src/functions/read.ts` |
| Routes (9) | `GET /me`, `GET /calendars`, `GET /calendars/{calendarId}/settings`, `…/types`, `…/patterns`, `…/view`, `…/appointments`, `…/users`, `…/mail/settings` |
| Handlers | `getMe`, `listCalendars`, `getCalendarSettings`, `listAvailabilityTypes`, `listPatterns`, `getCalendar`, `listAppointments`, `listCalendarUsers`, `getMailSettings` |
| Role | `R`; `cognito-idp:AdminGetUser` on the pool of people; `dynamodb:GetItem` on the table `mail` |
| Timeout | 10 s |
| Variables | `CALENDAR_TABLE`, `CALENDAR_TIME_ZONE`, `DYNAMODB_ENDPOINT` `''`, `USER_POOL_ID`, `COGNITO_ENDPOINT` `''`, `MAIL_STAGE`, `MAIL_TABLE` |
| Gains | `getCalendarSettings`, `listAvailabilityTypes`, `listPatterns`: `AdminGetUser` and the read of a `mail` item. `getMe`, `listCalendars`, `listCalendarUsers`, `getCalendar`, `listAppointments`: that read. `getMailSettings`: `AdminGetUser` |
| Can never | Write or delete anything, anywhere; start a function; read the key |

### 4.2 `calendarWrite`

| | |
|---|---|
| Template | `CalendarWriteFunction`, `CalendarWriteRole`, `CalendarWriteLogGroup` (`/aws/lambda/<stack>-calendarWrite`); entry `src/functions/calendarWrite.ts` |
| Routes (18) | `PUT …/settings`; `POST …/types`, `PUT` and `DELETE …/types/{typeId}`; `POST …/patterns`, `PUT` and `DELETE …/patterns/{patternId}`; `PUT` and `DELETE …/overrides/{date}`; `POST …/windows`, `DELETE …/windows/{windowId}`; `PUT /calendars/{calendarId}`; `POST …/appointments`, `PATCH …/appointments/{appointmentId}`, `POST …/{appointmentId}/cancel`, `POST …/{appointmentId}/change`; `POST /me/invitations/{calendarId}/accept` and `…/decline` |
| Handlers | `updateCalendarSettings`, `createAvailabilityType`, `renameAvailabilityType`, `deleteAvailabilityType`, `createPattern`, `updatePattern`, `deletePattern`, `setOverride`, `deleteOverride`, `createOneOffWindow`, `deleteOneOffWindow`, `renameCalendar`, `bookAppointment`, `updateAppointmentNote`, `cancelAppointment`, `changeAppointment`, `acceptInvitation`, `declineInvitation` |
| Role | `R`, `W`, `D`, `B`; `cognito-idp:AdminGetUser` on the pool of people: `changeAppointment`'s role of today |
| Timeout | 10 s |
| Variables | `CALENDAR_TABLE`, `CALENDAR_TIME_ZONE`, `DYNAMODB_ENDPOINT` `''`, `USER_POOL_ID`, `COGNITO_ENDPOINT` `''` |
| Gains | The seven that hold `R`, `W` (settings, the type's create and rename, the pattern's create and update, `setOverride`, `createOneOffWindow`): `D`, `B`, `AdminGetUser`. The four deletes: `W`, `B`, `AdminGetUser`. `renameCalendar`: `B`, `AdminGetUser`. `updateAppointmentNote`: `D`, `B`. `bookAppointment`, `acceptInvitation`, `declineInvitation`: `D`. `cancelAppointment`: `B`. `changeAppointment`: nothing |
| Can never | Create, change or end an account (it reads one); touch the table `mail`; start the mailer; read the key |

### 4.3 `mailStart`, stated anew without `deleteCalendar`

| | |
|---|---|
| Template | `MailStartFunction`, `MailStartRole`, `MailStartLogGroup` (`/aws/lambda/<stack>-mailStart`); entry `src/functions/mailStart.ts` |
| Routes (4) | `POST /calendars/{calendarId}/users/{userId}/invitation`, `POST …/administrator/invitation`, `POST …/mail`, `PUT …/mail/settings` |
| Handlers | `resendInvitation`, `inviteAdministrator`, `sendCalendarMail`, `updateMailSettings` |
| Role | `R`; `cognito-idp:AdminGetUser` and `AdminCreateUser` on the pool of people; `dynamodb:UpdateItem` and `dynamodb:PutItem` on the table `mail`; at `MailStage` `on`, `lambda:InvokeFunction` on the mailer alone |
| Timeout | 10 s |
| Variables | `CALENDAR_TABLE`, `CALENDAR_TIME_ZONE`, `DYNAMODB_ENDPOINT` `''`, `USER_POOL_ID`, `COGNITO_ENDPOINT` `''`, `MAIL_STAGE`, `MAIL_TABLE`, `MAILER_FUNCTION` (empty unless `on`), `LAMBDA_ENDPOINT` `''` |
| Gains | `resendInvitation`, `inviteAdministrator`: `PutItem` on `mail`. `sendCalendarMail`: `AdminCreateUser`, `PutItem` on `mail`. `updateMailSettings`: `AdminGetUser`, `AdminCreateUser`, `UpdateItem` on `mail`, the mailer's start |
| Can never | **Write or delete an item of the calendar**; end an account or change its details; read an item of `mail`; send a mail itself; read the key |

Against section 4.4 of `docs/FUNCTION_COUNT_OPTIONS.md`: the role loses `W`, so no route of
the four gains a write of the calendar, and "`sendCalendarMail` cannot write the calendar"
stays IAM's, as does "which it does not write" of the two resends.

### 4.4 `accounts`

| | |
|---|---|
| Template | `AccountsFunction`, `AccountsRole`, `AccountsLogGroup` (`/aws/lambda/<stack>-accounts`); entry `src/functions/accounts.ts` |
| Routes (4) | `POST /calendars`, `POST /calendars/{calendarId}/users`, `DELETE /calendars/{calendarId}/users/{userId}`, `DELETE /me/calendars/{calendarId}` |
| Handlers | `createCalendar`, `inviteUser`, `removeUser`, `leaveCalendar` |
| Role | `R`, `W`, `D`, `B`; `AdminGetUser`, `AdminCreateUser`, and the three that end an account, `AdminListGroupsForUser`, `AdminUserGlobalSignOut`, `AdminDeleteUser`, on the pool of people; `dynamodb:UpdateItem` on the table `mail`; at `on`, `lambda:InvokeFunction` on the mailer alone |
| Timeout | 10 s |
| Variables | `CALENDAR_TABLE`, `CALENDAR_TIME_ZONE`, `DYNAMODB_ENDPOINT` `''`, `USER_POOL_ID`, `COGNITO_ENDPOINT` `''`, `MAIL_STAGE`, `MAIL_TABLE`, `MAILER_FUNCTION`, `LAMBDA_ENDPOINT` `''`, `SKIP_GLOBAL_SIGN_OUT` `''` |
| Gains | `inviteUser`: `D`. `createCalendar`: `D`, `B`. `removeUser`: `B`, `AdminGetUser`, `AdminCreateUser`, `UpdateItem` on `mail`, the mailer's start. `leaveCalendar`: `B`, `AdminCreateUser`, `UpdateItem` on `mail`, the mailer's start |
| Can never | Put an account in a group, set a password, change an account's details; send a mail itself; read the key |

The four routes are exactly those that hold the three ending actions today: no route gains
the power to end an account.

### 4.5 `me`

| | |
|---|---|
| Template | `MeFunction`, `MeRole`, `MeLogGroup` (`/aws/lambda/<stack>-me`); entry `src/functions/me.ts` |
| Routes (2) | `PUT /me`, `POST /hello` |
| Handlers | `updateMe`, `hello` |
| Role | `R`; `AdminGetUser` and `AdminUpdateUserAttributes` on the pool of people; `dynamodb:PutItem` on the table `hello-messages` |
| Timeout | 10 s |
| Variables | `CALENDAR_TABLE`, `CALENDAR_TIME_ZONE`, `DYNAMODB_ENDPOINT` `''`, `USER_POOL_ID`, `COGNITO_ENDPOINT` `''`, `MESSAGES_TABLE` |
| Gains | `hello`: `R`, `AdminUpdateUserAttributes`. `updateMe`: `PutItem` on `hello-messages` |
| Can never | Write the calendar; create or end an account; touch `mail`; start a function |

### 4.6 `assistant`

| | |
|---|---|
| Template | `AssistantFunction`, `AssistantRole`, `AssistantLogGroup` (`/aws/lambda/<stack>-assistant`); entry `src/functions/assistant.ts` |
| Routes (5) | `POST /assistant/messages`, `POST /assistant/continue`, `GET` and `DELETE /assistant/conversation`, `POST /assistant/proposals/{proposalId}/decline` |
| Handlers | `sendAssistantMessage`, `continueAssistant`, `getConversation`, `endConversation`, `declineProposal` |
| Role | `AssistantReadPolicy`, `AssistantWritePolicy`, `R`; `ssm:GetParameter` on the one parameter of the key; `AdminGetUser` on the pool of people: the role of `sendAssistantMessage` today |
| Timeout | **29 s** for all five (three have 10 s today) |
| Variables | `ASSISTANT_TABLE`, `CALENDAR_TABLE`, `CALENDAR_TIME_ZONE`, `ASSISTANT_DAILY_MESSAGE_LIMIT`, `DYNAMODB_ENDPOINT` `''`, `ASSISTANT_MODEL`, `ANTHROPIC_KEY_PARAMETER`, `ANTHROPIC_API_KEY` `''`, `ANTHROPIC_BASE_URL` `''`, `ASSISTANT_BUDGET_MEMORY_SECONDS` `''`, `ASSISTANT_EFFORT` `''`, `USER_POOL_ID`, `COGNITO_ENDPOINT` `''`, `MAIL_STAGE` |
| Gains | `getConversation`: the write of `assistant`, `AdminGetUser`, the key. `declineProposal`: `AdminGetUser`, the key. `endConversation`: `R`, `AdminGetUser`, the key. The two others: nothing |
| Can never | **Write the calendar, start the mailer**; touch the table `mail`; create, change or end an account |

Its bundle holds the Anthropic SDK and the calendar's read handlers for all five routes (F6).

### 4.7 `deleteCalendar` and `confirmProposal`

`DeleteCalendarFunction` and `ConfirmProposalFunction`, with their roles, log groups,
variables, timeouts (10 s and 29 s) and entry files (`src/handlers/deleteCalendar.ts`,
`src/handlers/confirmProposal.ts`): **not a line of them changes.** The map of F8 lists each
with its one route, so that the test of the routes covers them.

### 4.8 What moves from IAM to the code, in all

For `docs/ARCHITECTURE.md` section 7.1 (condition 3), each sentence in the step of its
function.

**Stays IAM's.** A reading route writes nothing, anywhere. No function that reads free text
or acts on Claude's requests can write the calendar or start the mailer; `confirmProposal` is
the one that can. The three actions that end an account are held by `accounts` and the
eraser, the very routes of today. Only the mailer sends. No role holds `AdminAddUserToGroup`
or `AdminSetUserPassword`. `deleteCalendar` holds no `DeleteItem`, no Cognito action and
nothing of the table `mail`. `sendCalendarMail`, the two resends and `updateMailSettings`
cannot write the calendar. `acceptInvitation` and `declineInvitation` hold nothing of the
table `mail` and no mailer. `updateMe` cannot write the calendar. The five functions no route
starts, and the schedule, are as they are.

**Rests on the code alone, once grouped:**

| Sentence of today | After | Step |
|---|---|---|
| The lists "read", "read + write", "read + delete" of the calendar's functions; "every action of the booking role is used by its route" | One role for the 18 writes | g3 |
| `renameCalendar` holds "nothing of Cognito" | It can read an account | g3 |
| "None of the five holds `CalendarDeletePolicy`, so none can delete a link" (`inviteUser`, `resendInvitation`, `updateMe`, `acceptInvitation`, `declineInvitation`) | True of `resendInvitation` and `updateMe` still; the three others could | g3, g4 |
| `removeUser` and `leaveCalendar`, "the only ones of a route that can delete a link" | Every route of `calendarWrite` and of `accounts` could | g3, g4 |
| `removeUser` "cannot read an account's address or details, create an account"; neither it nor `leaveCalendar` holds `CalendarBookPolicy`, "anything of the table `mail` or the mailer" | Both could | g4 |
| `createCalendar` "holds no `CalendarBookPolicy` … and no delete" | It holds both | g4 |
| `AdminCreateUser` "by `inviteUser`, `resendInvitation`, `createCalendar` and `inviteAdministrator` alone" | By the eight routes of `mailStart` and `accounts` | g4 |
| `getMailSettings` → `GetItem` on `mail` only; `updateMailSettings` → `PutItem` on it only | The first can also read an account and still writes nothing; the second can also count a mail, make an account and start the mailer | g2, g4 |
| `AdminUpdateUserAttributes` "by `updateMe` alone"; `updateMe` has "nothing it can write in a table" | By `updateMe` and `hello`; it can put a row of `hello-messages` | g5 |
| `getConversation` cannot write a conversation; `endConversation` "holds nothing of the calendar"; the two hold "nothing of Cognito"; `declineProposal` has "no key" | All five hold the role of `sendAssistantMessage` | g5 |
| The key is read by three functions | By two functions, six routes | g5 |

What guards them from then on: the gate and its lint rule, the handlers' own checks and unit
tests, the rules of `calendarRules.ts`, and the new lint rule on what an entry may import.

## 5. Steps

Six steps, six stops, `g1` to `g6`. After each an honest report, then the review; commit only
when asked. Each step has its brief, `prompts/perm-p03-…` onwards. **Each step leaves the back
end whole and green**: a route not yet grouped keeps its own function.

The check of a step is the short one of the root `CLAUDE.md`, "Working rhythm":
`npm run typecheck`, `npm run lint`, `npm run test:unit`; then, from g2 on,
`sam validate --lint` in `backend/` (the template changed) and **the journeys of the routes
the step moves, run alone**, against a local stack built from the step's template
(`local:up` again for the new `env.local.json`, then `local:api` and `local:lambda`; the
operator is asked before the stack is restarted). No walk of the pages: no screen changes.
The front end's journeys and the full regression run once, in step g6. Every step keeps 100 %
line coverage. No journey changes, so no page of `docs/journeys/` does; if a step finds that
one must, it stops and says why.

A step changes the documents that its own change makes false, and no others:

| Document | g1 | g2 | g3 | g4 | g5 | g6 |
|---|---|---|---|---|---|---|
| `docs/ARCHITECTURE.md` section 7.1 | | the new shape, `read` | `calendarWrite` | `mailStart`, `accounts` | `me`, `assistant`, the rows "One secret" and "A change needs the person" | read whole once more |
| `docs/ARCHITECTURE.md` sections 2, 2.1, 9, 11, 12 | section 12 (the entries) | 2.1 (no longer "one function per route") | | | 2 (the picture), 9.1, 9.2, 11, 12 | the status line, a change-log row |
| Root `CLAUDE.md` | | **the rule on roles** | | | | |
| `backend/CLAUDE.md`, `docs/FOLDER_STRUCTURE.md` | the folder, the map, the two checks | | | | the assistant's bundles | |
| `docs/COMMANDS.md` sections 3, 3.2, 3.3 | | the sections of `env.local.json` | the same | the same | the same, and `EAGER`, the stall, the weight | |
| `docs/CONVERSATIONAL_ARCHITECTURE.md` | | | | | sections 8.2, 10.1, 11.3 | |
| `docs/SHARED_CALENDAR_SPEC.md` section 14 | | 14.1 and 14.3, a sentence that points at the architecture | | | | |
| `docs/RUNBOOK.md`, `README.md` | | | | | | the log groups of sections 2.1, 2.3, 3.2, 7.3; the record; "Versions" |
| This plan, `docs/FUNCTION_COUNT_OPTIONS.md` | "As done" | "As done" | "As done" | "As done" | "As done" | closed, the measures beside the old ones |

### Step g1 — The mechanism and the two checks (nothing grouped)

Builds:

- `backend/src/lib/routes.ts`: `byRoute(table)`, which gives a Lambda handler that looks
  `event.routeKey` up in the table and calls its handler with the event untouched. A key the
  table does not hold is the one new mistake: it answers `500 internal_error` and writes one
  error line with the request's id, the route key and the outcome `unknown_route`, nothing
  else of the request. Its unit test: a known key reaches its handler and the answer comes
  back as given; an unknown key and a missing one answer 500 and log the line; a handler
  that throws is not caught.
- `FUNCTION_ROUTES` in `eslint.config.js` (F8), the eight functions with their 44 route keys
  and handler files as section 4 lists them, and `GROUPED`, the functions already built: empty.
- **The test of the routes**, `backend/tests/unit/lint/functionRoutes.test.ts`. A pure
  function reads the template's text and gives, for each function with `HttpApi` events, its
  entry file and its route keys; a second compares that with `FUNCTION_ROUTES` and `GROUPED`
  and gives the problems as sentences. The rules: every route of the template is in the map,
  once, and every route of the map is in the template; a function of `GROUPED` is one
  function of the template, whose entry is `src/functions/<name>.ts`, whose events are
  exactly its keys, and whose entry's table has the same keys, each with the handler the map
  names; a route of a function not yet grouped is alone on a function whose entry is its
  handler's file; an entry file under `src/functions` belongs to a function of `GROUPED`.
  **How it is itself tested**, as `calendarGate.test.ts` tests the gate's rule: the reader
  on small template texts written in the test (one event, several, a function with none, a
  function under a condition, comments between); the comparison on made-up cases, each with
  the sentence it must give (a route with no function, a key with no event, a route on two
  functions, a table that names another handler, an entry nobody points at, a function of a
  route that is in no list); then the real template and the real map, which must give no
  problem.
- **The lint rule** `local/function-entry` (`scripts/eslint-function-entry.mjs`), switched on
  for `backend/src/functions/*.ts`, each file with the handler files of its own function in
  `FUNCTION_ROUTES`: an entry imports `../lib/routes`, the handlers of its list, and nothing
  else. So `read`'s bundle can hold no handler that writes, and `assistant`'s none that
  changes the calendar or sends a mail (condition 1). Its test,
  `backend/tests/unit/lint/functionEntry.test.ts`, with ESLint's `RuleTester`: valid, an
  entry of its own handlers; invalid, a handler of another function, a module of
  `src/assistant`, a module of `src/lib` other than `routes`, a package, a dynamic `import()`
  and a `require`.
- The test of `GATED_HANDLERS` rewritten (F5): the paths come from `FUNCTION_ROUTES`; its
  meaning is unchanged.
- `src/functions/**` in the coverage list of `backend/vitest.config.ts`.
- **A trial, not committed**: on a scratch change of the template that gives one existing
  function a second `HttpApi` event, `sam build` and `sam local start-api`, both routes
  called. It answers what `docs/FUNCTION_COUNT_OPTIONS.md` section 7 left open: what
  `sam local` does with a function of several events (one container, the right `routeKey`
  in each event). The change is thrown away; the report says what was seen. If `sam local`
  cannot serve it, the plan stops here.
- Optional, the operator's, a read: `aws lambda get-policy` on one of today's functions, to
  put a measured size of one statement beside the estimate of F9.

Does not: group a function, change `backend/template.yaml` or `local-seed.sh`, touch a role.

**Check:** the short one; the trial's answer in the report.

**As done (2026-12-01).** Changes under `backend/src/lib`, `backend/tests/unit`,
`backend/vitest.config.ts`, `eslint.config.js`, `scripts/` and the documents; nothing in
`backend/template.yaml`, in a handler or in a script of the local stack. The check: typecheck,
lint and the unit tests of the three packages green, 100 % line coverage held.

- `byRoute` passes the Lambda context on with the event: `sendAssistantMessage` and
  `confirmProposal` take it. Its error line holds `requestId`, `route`, `outcome` and `status`.
- The readers and the comparison of the test of the routes are a file of their own,
  `backend/tests/unit/lint/functionRoutes.ts`, beside the test. An entry's table is **read from
  the entry's text**, so an entry file has one shape: each handler imported as
  `import { handler as getMe } from '../handlers/getMe'`, and one line a route,
  `'GET /me': getMe,`, inside `byRoute({ … })`. A line that names something else is reported
  as a handler the entry does not import.
- The lint rule refuses more than the plan lists: an import of types only, `export … from`
  and `import x = require()`, beside a handler of another function, a module of
  `src/assistant` or of `src/lib`, a package, `import()` and `require()`. A file of
  `backend/src/functions` that is no function of `FUNCTION_ROUTES` may import no handler at all.
  Tried on two throw-away entries: lint refused the foreign handler, the test of the routes
  refused both files as entries of no grouped function.
- **The trial.** `GetMeFunction` given a second event, `GET /me-trial`, built and served by a
  second `sam local start-api` on port 3010, beside the stack another worktree was running,
  against the same emulators. `sam local` mounted the function at both paths; four calls,
  two a path, answered `200`; the handler's log lines say `route` `GET /me` twice and
  `GET /me-trial` twice, so **each event carries its own route key**; and **one container**
  served both routes (two were started in all, the authorizer's and this one; the first call
  took 1.1 s, the next three 30 to 75 ms). The change was thrown away and the two containers
  removed. `sam local` serves a function of several events: the plan goes on.
- Not done: the optional read of a function's policy in the cloud (the operator's). The root
  `CLAUDE.md` still lists the folders under 100 % line coverage without `backend/src/functions`,
  which is empty: it is added in step g2, with the rule on roles.

### Step g2 — `read`

Builds `src/functions/read.ts`; in the template `ReadFunction`, `ReadRole` and
`ReadLogGroup` as section 4.1, the nine old functions with their roles and log groups
removed; `read` joins `GROUPED`; in `local-seed.sh` one section `ReadFunction` (the pool, the
emulator's address, the dummy credentials) in the place of `GetMeFunction`,
`ListCalendarsFunction`, `ListCalendarUsersFunction`, `GetCalendarFunction` and
`ListAppointmentsFunction`.

Documents: `docs/ARCHITECTURE.md` section 7.1, row "Least privilege IAM", gets its new shape
(a table of the functions, each with its routes, its role, the reason it is one function and
what it can never do; then the list "what the code alone guarantees", which grows with each
step) and `read`'s part, with `getMailSettings` of the row "The daily mail and its settings";
section 2.1 stops saying "one route = one function". **The root `CLAUDE.md`**, since `read` is
the first function that breaks "only what its route needs": the rule becomes "One role per
function. A function holds the routes that an error must not be able to carry further than
its own row of `docs/ARCHITECTURE.md` section 7.1; a new route joins the narrowest function
that holds what it needs, in `FUNCTION_ROUTES` of `eslint.config.js`." The other hard rules
stay word for word; "Changing these files" is followed (the file stays under 200 lines).

Does not: touch another function; change a handler.

**Check:** the short one; `journeys.test.ts`, `calendar.test.ts` and
`two-administrators.test.ts` of the back end, which call the nine reads.

**As done (2026-12-01).** `src/functions/read.ts`; in the template `ReadFunction`, `ReadRole`
and `ReadLogGroup` as section 4.1, the 27 resources of the nine reads removed; `read` in
`GROUPED`; one section `ReadFunction` in `local-seed.sh` in the place of five. The check:
typecheck, lint, the unit tests of the three packages (100 % line coverage held),
`sam validate --lint`; the three journeys, 174 tests, green against this worktree's own stack.

- The entries get one unit test for all, `backend/tests/unit/functions/entries.test.ts`: for
  each function of `GROUPED` and each of its routes, the handlers replaced by stand-ins
  (`vi.doMock`), the route's key reaches the handler `FUNCTION_ROUTES` names. It is what keeps
  `src/functions` at 100 %.
- The root `CLAUDE.md`: the rule on roles as written above, and `backend/src/functions` in the
  list of 100 % coverage (left over from g1). To stay under 200 lines, three sentences were
  made shorter in place (the comment rule, the build after `npm run build`, the folder map);
  nothing moved.
- `docs/ARCHITECTURE.md` section 7.1: the row "Least privilege IAM" opens with the rule, and
  a subsection "The functions and their roles" under the table of controls holds the table of
  the functions and the list "what the code alone guarantees"; the row keeps, for now, the
  functions of one route. Also the template's two header comments on functions.

### Step g3 — `calendarWrite`

Builds `src/functions/calendarWrite.ts`; `CalendarWriteFunction`, role and log group as
section 4.2, 18 functions removed; one section `CalendarWriteFunction` in `local-seed.sh` in
the place of six.

Documents: section 7.1, `calendarWrite`'s part and its sentences of section 4.8;
`docs/COMMANDS.md` section 3.2.

**Check:** the short one; `calendar.test.ts` and `journeys.test.ts` (the invitations
accepted and declined), and `assistant.test.ts`, whose confirmed changes run these handlers
inside `confirmProposal`: nothing of it moves, and the run shows it.

**As done (2026-12-01).** `src/functions/calendarWrite.ts`; `CalendarWriteFunction`, role and
log group as section 4.2, the 54 resources of the eighteen old functions removed, the new
block placed under the template's header of the calendar's writes; `calendarWrite` in
`GROUPED`; one section `CalendarWriteFunction` in `local-seed.sh` in the place of six. The
check: typecheck, lint, the back end's unit tests (100 % line coverage held), `sam validate
--lint`; the three journeys, 308 tests, green against this worktree's own stack.

- `docs/ARCHITECTURE.md` section 7.1: the row of `calendarWrite` in the table of the
  functions, its sentences in the list of what the code alone guarantees; the row "Least
  privilege IAM" lost the lists of the calendar's roles, `renameCalendar` and the two answers
  to an invitation. Section 2.1, `docs/COMMANDS.md` section 3.2, `docs/SHARED_CALENDAR_SPEC.md`
  section 14.1 and `docs/FOLDER_STRUCTURE.md` follow.

### Step g4 — `mailStart` and `accounts` (a pair)

Builds `src/functions/mailStart.ts` and `accounts.ts`; the two functions as sections 4.3 and
4.4, eight removed; sections `MailStartFunction` and `AccountsFunction` in `local-seed.sh`
(the second with `SKIP_GLOBAL_SIGN_OUT`). `mailStart` first, checked, then `accounts`.

Documents: section 7.1, both parts, with the rows "Privilege boundary" (`AdminCreateUser`,
the three ending actions), "Mail only to oneself" and "The daily mail and its settings";
`docs/COMMANDS.md` sections 3.1 and 3.2.

**Check:** the short one; `mail.test.ts`, `journeys.test.ts` (the invitations, the removal,
the leaving) and `calendar-life.test.ts`, with `local:lambda` running. `calendar-life.test.ts`
also plays `deleteCalendar`, which this plan leaves alone: its green run is the proof.

**As done (2026-12-01).** `src/functions/mailStart.ts` and `accounts.ts`; the two functions as
sections 4.3 and 4.4, the 24 resources of the eight old functions removed; both in `GROUPED`;
sections `MailStartFunction` and `AccountsFunction` (with `SKIP_GLOBAL_SIGN_OUT`) in
`local-seed.sh` in the place of seven. The two were built together and checked together, not
`mailStart` first: the check is the same and both passed at once. The check: typecheck, lint,
the back end's unit tests (100 % line coverage held), `sam validate --lint`; `mail.test.ts`,
`journeys.test.ts` and `calendar-life.test.ts`, 92 tests, green with `local:lambda` running.

- `docs/ARCHITECTURE.md` section 7.1: the rows of `mailStart` and `accounts`, their sentences
  of what the code alone guarantees; the rows "Privilege boundary", "Mail only to oneself" and
  "The daily mail and its settings" name the functions; the row "Least privilege IAM" keeps,
  of the routes' functions of one route, `hello`, `updateMe`, `deleteCalendar` and the
  assistant's. Section 2.1 and `docs/COMMANDS.md` section 3.2 follow (the section 3.2 also
  lost two names of functions that no longer existed before this plan, `CreateUserFunction`
  and `ListUsersFunction`); section 3.1 named none. The template's headers of a calendar's
  deletion and of e-mail say where the other routes went.

### Step g5 — `me` and `assistant` (a pair), and the local stack

Builds `src/functions/me.ts` and `assistant.ts`; the two functions as sections 4.5 and 4.6,
seven removed; sections `MeFunction` (with the messages table) and `AssistantFunction` in
`local-seed.sh`; `backend/scripts/target.sh` reads the messages table under `MeFunction`
(F13). `GROUPED` now holds all six and is removed: the test of the routes then knows only
the eight functions of the map, and **a function of a route that is none of them fails it**.

The rules checked per handler, as they stand after this step:

- `GATED_HANDLERS` and `local/calendar-gate`: unchanged, they name handler files.
- The rules on `confirm.ts` and `changeHandlers.ts`: unchanged. The entry `assistant.ts` may
  import its five handlers alone (g1's rule), and none of the five may import the
  confirmation (today's rule on `backend/src/handlers/*.ts`): condition 1, twice.
- The Anthropic SDK: still imported by `backend/src/lib/anthropic.ts` alone. The bundles that
  hold it are **two**, `assistant` and `confirmProposal`, where three hold it today.
- The Excel library: still imported by `backend/src/lib/excel.ts` alone and bundled into the
  mailer alone. Shown in this step by a search of the built bundles for it.
- 100 % line coverage: `src/lib/routes.ts` and `src/functions/` are inside it since g1.
- The logs: every handler writes its own line with `route`, as today; `byRoute` adds none
  but the error of an unknown key. A log group now holds several routes: a search filters
  by `route`.

**The local stack.** With nine containers for the API, `warm_containers = "EAGER"` is tried
in `backend/samconfig.toml` (F12): `local:api` started five times, each followed by the
assistant's journeys; kept if no start stalls, with its comment rewritten, else `LAZY` stays
and the report says what was seen. `docs/COMMANDS.md` section 3 (the start's time, measured
again), section 3.2 (the sections of `env.local.json`, written anew: eleven sections for thirteen
functions) and
section 3.3: the note on warm containers says what was tried and kept; the weight is measured
again with the nine containers; the note on leftover containers stays, the script still
removes them.

Documents: section 7.1, both parts, the rows "One secret" (two functions read the key) and
"A change needs the person"; `docs/ARCHITECTURE.md` section 2 (the picture's boxes and its
"how to read it", six functions of the assistant become two), sections 9.1 and 9.2 (the
count, the timeouts, the variables), section 11 (a log group a function, a route's own Lambda
metrics no longer exist: the access log has its status and latency) and section 12 (F6);
`docs/CONVERSATIONAL_ARCHITECTURE.md` sections 8.2, 10.1 and 11.3; `backend/CLAUDE.md`
("so two functions bundle neither" goes).

**Check:** the short one; `assistant.test.ts`, `journeys.test.ts` (hello, `PUT /me`);
`npm run smoke -w backend -- local`, the first run of every route's wiring together.

**As done (2026-12-01).** `src/functions/me.ts` and `assistant.ts`; the two functions as
sections 4.5 and 4.6, the 21 resources of the seven old functions removed; sections
`MeFunction` (with the messages table) and `AssistantFunction` in `local-seed.sh` in the place
of four, eleven function sections in all; `backend/scripts/target.sh` reads `MeFunction`. The
template: 13 functions, 2 465 lines (4 947 before g2). The check: typecheck, lint, the back
end's unit tests (100 % line coverage held), `sam validate --lint`; `assistant.test.ts` five
times (144 tests each, below), `journeys.test.ts` (47), and `npm run smoke -w backend -- local`,
which passed in 24 s (two checks skipped on the local stack, as always).

- **`GROUPED` is gone, by a rule rather than a list**: a function of `FUNCTION_ROUTES` with
  several routes must be one function of the template with its entry file; one with a single
  route (`deleteCalendar`, `confirmProposal`) must start at its handler's file. So the test of
  the routes knows only the functions of the map, and a function of a route outside it fails
  it ("is in no function of the list"). The comparison's own cases were rewritten for the rule;
  the entries' test takes the functions of several routes from the map.
- **`EAGER` kept.** `warm_containers = "EAGER"` in `backend/samconfig.toml`; `local:api` started
  five times in a row: each answered in 8 to 11 s with 13 Lambda containers (EAGER starts every
  function of the template, not the nine of the API alone), and each start served the
  assistant's journeys green. No stall was seen. `docs/COMMANDS.md` sections 3 and 3.3 say so;
  the weight measured again: about 1.3 GB, 18 containers, after the journeys and the smoke test.
- **The bundles**, searched in `.aws-sam/build`: the Anthropic SDK in `AssistantFunction` and
  `ConfirmProposalFunction` alone; the Excel library in `MailerFunction` alone.
- `docs/ARCHITECTURE.md`: section 2's picture redrawn with a box a function and its arrows
  renumbered (checked on a dark page); section 7.1, the rows of `me` and `assistant`, a row for
  the two functions of one route, and the rows "One secret" and "A change needs the person";
  the row "Least privilege IAM" keeps only `deleteCalendar`, the eraser, the mailer's
  neighbours and `confirmProposal`; sections 9.1, 9.2, 11 and 12. Also section 4 ("A
  calendar's life") and section 7.2 (the key's threat), whose counts were false.
  `docs/CONVERSATIONAL_ARCHITECTURE.md` sections 8.2, 10.1, 11.1 and 11.3; `backend/CLAUDE.md`;
  `README.md`'s sentence on the key and the roles, made false by this step, ahead of g6.

### Step g6 — The release

Nothing here is run without an explicit instruction in the request of the step (root
`CLAUDE.md`, "Cloud safety"). What needs the operator is marked **(operator)**.

- **A. Locally.** The merge with `main` first, if `main` moved (section 6). The roles of the
  new template compared with the unions of the roles of the tag `v4.0.0` (F11), by a
  throw-away script; any difference from section 4 is explained or fixed. Then the full
  regression: the root `DYNAMODB_PORT=8002 npm run verify` with every journey of both
  packages, the whole `docs/FRONTEND_WALK.md`, `npm run smoke -w backend -- local`. The
  measures of `docs/FUNCTION_COUNT_OPTIONS.md` section 2.3 taken again: the template's lines
  and bytes, the build's time, the bundles (count, sizes, the zipped total), the resources
  CloudFormation will hold.
- **B. Before the deploy (operator), reads only.** The log groups of the 42 removed
  functions go with them, and their 14 days of lines. Nothing is exported. Three searches
  are run over them first, because their answers would be lost: the two queries of
  `docs/FUNCTION_COUNT_OPTIONS.md` section 2.6 once more, as the last "before"; the search
  for lines of level `error`; and the search for the warning `account_not_ended` of
  `docs/RUNBOOK.md` section 7.3, whose open cases must be dealt with first.
- **C. The deploy (operator)**, at a quiet hour (F10): `npm run deploy -w backend`, after the
  gate. What CloudFormation does, in plain words: it **creates** six functions, each with its
  role and its log group, and a permission for each of their 42 routes; it **changes** the
  API, whose routes now point at the new functions; it **removes**, last, 42 functions with
  their roles, log groups and permissions. **What the operator reads in the change set before
  saying yes:** every Remove is a function of a route, its role, its log group or its
  permission, 168 in all, and none is `DeleteCalendar…`, `ConfirmProposal…`, `Authorizer…`,
  `InviteMessage…`, `Mailer…`, `DailyStarter…` or `Eraser…`; no table, nothing of the pool of
  people, of SES, of the schedule or of the alarms is listed at all, or only as a Modify
  with no replacement; no line says Replacement `True`. A failure rolls the whole update
  back by itself, the old functions still there.
- **D. After it (operator).** `npm run smoke -w backend -- shared-calendar-api`. A look at
  the deployed page, a screen of each kind, since the page was not released and must work
  unchanged. `aws lambda get-policy` on `calendarWrite`: its size against the 20 kB of F9.
  The eight log groups searched for `error` and `AccessDenied` (F11). The five alarms `OK`.
- **E. The way back.** `git checkout v4.0.0`, the gate, the deploy: the 42 functions come
  back, the six go. No table, no account and no mail setting is touched either way.
- **F. The documents closed.** `docs/RUNBOOK.md`: the log groups in sections 2.1, 2.3, 3.2
  and 7.3, and a new record in section 5 (the change set's counts, the smoke test, the
  measures). `README.md`, "Versions": **`v4.1.0`**. The contract is the same and every client
  keeps working, which by that section is the next minor version; the tag is made as the
  other milestones', on the record's commit. `docs/FUNCTION_COUNT_OPTIONS.md`: the measures
  of part A beside those of its section 2.3.
- **G. Some days later (operator), a read.** The two queries of
  `docs/FUNCTION_COUNT_OPTIONS.md` section 2.6 over the eight log groups, set beside its
  numbers: the share of cold runs, the `Init Duration`, the handler's time warm and cold;
  and, for K2, the three small routes of `assistant` by `route`. Written into that document
  and into this plan's last version.

**What the earlier steps cannot prove and this one proves for the first time:** that each
role holds what its routes need (F11); that 18 permissions fit a function's policy (F9);
that CloudFormation makes the passage in one update, and what a caller sees meanwhile (F10);
the timeouts and the memory under the real Lambda, with five routes in one container; the
cold start (part G); the deploy's time.

**Check:** A green before C; the change set as described; the smoke test green in the cloud;
the operator's look; the searches of D clean.

**As done (2026-12-01).** Each part on the operator's word; the record is
`docs/RUNBOOK.md` section 5.14, the measures `docs/FUNCTION_COUNT_OPTIONS.md` sections 2.3
and 2.6.

- **A.** `main` had not moved. The 14 roles equal the unions of `v4.0.0`'s, by a throw-away
  script. The full regression green (the root `verify`, the front end's 140 journeys, the
  walk but its section 6.6, 515 yes, the smoke test on the local stack).
- **B.** No `account_not_ended`; 11 lines of level `error`, all before `v4.0.0`, none since;
  the cold start read once more, the same within a few milliseconds. The two queries of
  section 2.6 of the options document were not written down there; they were rebuilt from
  what its table measures (`filter @type = "REPORT"`, `ispresent(@initDuration)` as the cold
  mark, `pct` of `@initDuration` and `@duration` by log group and by that mark).
- **C.** The change set made with `--no-execute-changeset` and checked by a script: 60 Add,
  1 Modify (`HttpApi`, no replacement), 168 Remove, nothing else. Executed on the operator's
  yes; 2 min 16 s. **F10 seen as foreseen**: the API updated about 11 s before the 42
  permissions existed; no request came in that time.
- **D.** The smoke test in the cloud passed, run by the operator after their look at the
  page. `calendarWrite`'s policy 7 943 bytes (F9: 40 % of the limit). After the smoke test no
  log group holds a line of level `error` or an `AccessDenied` (F11), the access log no 5xx;
  the five alarms `OK`. Not called in the cloud: `confirmProposal`, the weekly patterns, the
  overrides, the mail settings.
- **E.** Not needed.
- **F.** `docs/RUNBOOK.md` sections 2.1, 2.3, 3.2 and 7.3 name the new log groups, and filter
  on `route` where a group holds several routes (section 7.3's table: which route writes the
  account in which field); its section 5.14 is the record. `README.md`, "Versions": `v4.1.0`.
  `docs/FUNCTION_COUNT_OPTIONS.md` v6.

## 6. Beside the work on `main`

- **Small merges.** A step groups one function or two, and touches in
  `backend/template.yaml` only their blocks; a change made on `main` to another function's
  block merges by itself. `main` is merged into the branch **before each step starts**, not
  only at the end, so that a conflict is met while it is one function wide.
- **A function that `main` changed and this branch already removed.** Git reports a conflict
  (changed on one side, deleted on the other). The change is carried by hand into the grouped
  function: a variable into its variables, an action into its role, and into section 4 of
  this plan and section 7.1 of the architecture.
- **A route added on `main`.** It arrives as a function of its own. The test of the routes
  fails by its rule "every route of the template is in the map" from g1 on, and from g5 also
  by "a function of a route is one of the eight": the merge cannot be green until the route
  has been given its function in `FUNCTION_ROUTES`, an event there and a line in the entry.
  Which function is the judgement the new rule of the root `CLAUDE.md` asks for.
- **`docs/ARCHITECTURE.md` section 7.1.** One very long row is rewritten here, so any change
  `main` makes to it conflicts. The change of `main` is read as a fact (which route holds
  what) and written again in the new shape; it is not merged as text.
- **After every merge, in this order:** `npm run test:unit -w backend` with the test of the
  routes first; `npm run lint` (the entries' imports, `GATED_HANDLERS`); `sam validate
  --lint`; `local:up` again and the journeys of what the merge touched.
- **One local stack a folder.** This worktree's stack and another worktree's are not run at
  the same time on the same ports.

## 7. What is not known yet

| What | Where it is answered |
|---|---|
| What `sam local start-api` does with a function of several `HttpApi` events | **Answered in step g1**: one container, the right route key in each event |
| Whether `EAGER` holds with nine containers, and whether the `LAZY` stall is gone | **Answered in step g5**: `EAGER` held, five starts in a row, 13 containers, no stall |
| The real size of a route's statement in a function's policy | **Read in step g6 part D**: 7 943 bytes for `calendarWrite`'s 18, about 440 a statement |
| Whether callers see a `500` while the routes move, and for how long | **Step g6 part C**: up to about 11 s; nobody called then |
| The cold start after the change | Step g6 part G |
| The template's length, the build, the bundles, the deploy's time after the change | **Measured in step g6 parts A and C** (`docs/FUNCTION_COUNT_OPTIONS.md` section 2.3) |
