# Back end — The number of Lambda functions: options and recommendation

| | |
|---|---|
| Status | v6 (2026-12-01): **built and deployed**, released as `v4.1.0` (`docs/FUNCTION_GROUPS_PLAN.md` step g6, `docs/RUNBOOK.md` section 5.14); the measures after the change beside the old ones in sections 2.3 and 2.6, section 7 answered but for the cold start after the change, which the plan's part G reads some days later. v5 (2026-12-01): step g1 of the plan done, a note in section 7. v4 — **planned** (2026-12-01): the plan is `docs/FUNCTION_GROUPS_PLAN.md`, whose sections 3 and 4 correct this document where planning found it wrong or incomplete (the change log's v4 row, and the notes marked "Planning found" below). v3 — **recommendation accepted** (2026-12-01): option D, with `deleteCalendar` kept alone (the first of the "two knobs" of section 4.4): eight functions for the 44 routes. The plan is asked by the brief `prompts/18-function-groups/perm-p02-plan-the-seven-functions.md`; until its steps merge it into `docs/ARCHITECTURE.md`, nothing is changed: no code, no template, no test. v1 — proposal (2026-12-01, brief `prompts/18-function-groups/perm-p01-explore-ways-to-reduce-the-functions.md`) |
| Scope | How many Lambda functions the back end has, how its routes are shared among them, and what that does to the template, the local stack, the cold starts, the build and the deploy, and to the security claims that rest on IAM |
| Not in scope | The API contract (same paths, same answers), `frontend/` and `shared/`, the tables, the pool of people, the mailer's wildcard (`docs/EMAIL_PLAN.md` step m10). The one measure taken in the cloud is a read of the functions' logs (section 2.6) |
| Depends on | `backend/template.yaml` and `docs/ARCHITECTURE.md` sections 4, 7 and 11 as they are at commit `6317c39`; `eslint.config.js`; `docs/COMMANDS.md` section 3 |

### Change log

| Version | Date | Change |
|---|---|---|
| v6 | 2026-12-01 | The plan's step g6: section 2.3, the measures after the change; section 2.6, the last read before the deploy; section 7, what the deploy answered (the policy's size, the deploy's time, the `500` between the API's update and the permissions, the roles in the cloud). |
| v5 | 2026-12-01 | Section 7: what `sam local` does with a function of several routes, tried in step g1 of `docs/FUNCTION_GROUPS_PLAN.md`. |
| v4 | 2026-12-01 | Corrections found while planning (`docs/FUNCTION_GROUPS_PLAN.md` section 3), each as a note "Planning found" where it applies; the text around them is still v2's. Section 4.4: `mailStart` without `deleteCalendar` holds no write of the calendar, and `AdminCreateUser` is then held by eight routes, not nine; the test of `GATED_HANDLERS` reads the template and must be rewritten, though the list and the rule are unchanged; three routes of `assistant` get the heavier bundle of the two that ask Claude. Section 7: the limit of a function's resource policy read (20 KB, not adjustable); a route may answer `500` for some seconds during the deploy; nothing local proves a role. The route sets of section 2.1 and the other gains of section 4.4 were checked against the template again and hold. |
| v3 | 2026-12-01 | A note on the status line only: the Product Owner's decisions for the plan (`deleteCalendar` alone, so eight functions for the routes, 13 functions and 14 roles in all, and `mailStart` with four routes and no write of the calendar; the names of section 4.4; one deploy at the end; no local server of our own). They are in the brief `prompts/18-function-groups/perm-p02-plan-the-seven-functions.md`; the text below is v2's and still describes `deleteCalendar` inside `mailStart`. |
| v2 | 2026-12-01 | Option D accepted by the Product Owner. Added: the same small server side by side with `sam local` (section 4.5), after the review of v1; the cold start as the cloud's logs give it (section 2.6), read once the choice was made, which confirms what section 6 assumed. Sections 2.3, 6 and 7 point at it. The rest is v1's text. |
| v1 | 2026-12-01 | First analysis. Recommends option D, seven functions for the 44 routes, drawn by what an error could damage; option A as the second choice and as D's first half. |

**The recommendation in one paragraph.** Group the 44 routes into **seven functions drawn by
what an error could damage** (option D): one that only reads, one that writes a calendar's own
items, one that starts mail, one that can end an account, a small one for a person's own
account, one for the assistant's conversation, and `confirmProposal` alone. With the five
functions that no route starts, the back end goes from 49 functions and 50 roles to 12 and 13.
The walls that protect something stay in IAM: a reading route cannot write, the functions that
listen to Claude cannot write the calendar, only one function of the API can end an account,
only the mailer can send, nobody can make a super-user or set a password. The walls that are
given up are the fine ones inside the `calendar` table (write against delete, with or without
the booking's check), which protect less than section 7.1 of `docs/ARCHITECTURE.md` suggests
(section 2.5 below). **The second choice is option A**, one function per set of identical
permissions (30 functions): no route gains anything, and it is built with the same mechanism,
so it is also the first half of D and a place where one can stop. One function for the whole
API (option C) gives little more than D and gives up the wall around the assistant. Keeping one
function per route and repairing around it (option E) helps the template and nothing else.

---

## 1. What was asked, and the answer of the clarification round

The brief asks for the ways to reduce the number of functions, compared, with a
recommendation, before any plan. It names four costs of today's design (the template, the
local stack, the cold starts, the build and deploy) and three things not to lose (least
privilege, the rules checked per handler, the assistant calling the calendar's handlers in its
own process). One point was settled before starting:

| Question | Answer |
|---|---|
| A local stack of another worktree was running. How far to go to measure? | The build only, in this worktree (`npm run build -w backend`, timed). The running stack is left alone; the local stack's start is taken from `docs/COMMANDS.md` section 3 and from what the running stack showed, and is "not measured" where that is not enough |

## 2. The facts

Taken from `backend/template.yaml` with a script that reads it (not from the brief), from a
build made in this session, and from AWS's documentation where a limit decides something.

### 2.1 The functions

49 functions, 50 roles (each function's, and the hourly schedule's), 50 log groups (each
function's, and the API's access log). Memory is 256 MB and the timeout 10 s unless said.

The permissions, in short. On the table `calendar`, the four shared sets: **R**
(`CalendarReadPolicy`: `GetItem`, `Query`), **W** (`CalendarWritePolicy`: `PutItem`,
`UpdateItem`), **D** (`CalendarDeletePolicy`: `DeleteItem`, `UpdateItem`), **B**
(`CalendarBookPolicy`: `ConditionCheckItem`). On the table `assistant`: **aR**, **aW**. On the
pool of people: **get** (`AdminGetUser`), **create** (`AdminCreateUser`), **end**
(`AdminListGroupsForUser`, `AdminUserGlobalSignOut`, `AdminDeleteUser`: the three that end an
account), **attr** (`AdminUpdateUserAttributes`). On the table `mail`: **mail:** and the
action. **▶mailer**: `lambda:InvokeFunction` on the mailer, at `MailStage` `on`. **key**:
`ssm:GetParameter` on the Anthropic key. Every role also writes its own log group.

| # | Function | Started by | Permissions | Set |
|---|---|---|---|---|
| 1 | `getCalendarSettings` | `GET /calendars/{calendarId}/settings` | R | S1 |
| 2 | `listAvailabilityTypes` | `GET …/types` | R | S1 |
| 3 | `listPatterns` | `GET …/patterns` | R | S1 |
| 4 | `getMe` | `GET /me` | R, get | S2 |
| 5 | `listCalendars` | `GET /calendars` | R, get | S2 |
| 6 | `listCalendarUsers` | `GET …/users` | R, get | S2 |
| 7 | `getCalendar` | `GET …/view` | R, get | S2 |
| 8 | `listAppointments` | `GET …/appointments` | R, get | S2 |
| 9 | `updateCalendarSettings` | `PUT …/settings` | R, W | S3 |
| 10 | `createAvailabilityType` | `POST …/types` | R, W | S3 |
| 11 | `renameAvailabilityType` | `PUT …/types/{typeId}` | R, W | S3 |
| 12 | `createPattern` | `POST …/patterns` | R, W | S3 |
| 13 | `updatePattern` | `PUT …/patterns/{patternId}` | R, W | S3 |
| 14 | `setOverride` | `PUT …/overrides/{date}` | R, W | S3 |
| 15 | `createOneOffWindow` | `POST …/windows` | R, W | S3 |
| 16 | `deleteAvailabilityType` | `DELETE …/types/{typeId}` | R, D | S4 |
| 17 | `deletePattern` | `DELETE …/patterns/{patternId}` | R, D | S4 |
| 18 | `deleteOverride` | `DELETE …/overrides/{date}` | R, D | S4 |
| 19 | `deleteOneOffWindow` | `DELETE …/windows/{windowId}` | R, D | S4 |
| 20 | `renameCalendar` | `PUT /calendars/{calendarId}` | R, W, D | S5 |
| 21 | `updateAppointmentNote` | `PATCH …/appointments/{appointmentId}` | R, W, get | S6 |
| 22 | `bookAppointment` | `POST …/appointments` | R, W, B, get | S7 |
| 23 | `acceptInvitation` | `POST /me/invitations/{calendarId}/accept` | R, W, B, get | S7 |
| 24 | `declineInvitation` | `POST /me/invitations/{calendarId}/decline` | R, W, B, get | S7 |
| 25 | `cancelAppointment` | `POST …/appointments/{appointmentId}/cancel` | R, W, D, get | S8 |
| 26 | `changeAppointment` | `POST …/appointments/{appointmentId}/change` | R, W, D, B, get | S9 |
| 27 | `updateMe` | `PUT /me` | R, get, attr | S10 |
| 28 | `removeUser` | `DELETE …/users/{userId}` | R, W, D, end | S11 |
| 29 | `leaveCalendar` | `DELETE /me/calendars/{calendarId}` | R, W, D, get, end | S12 |
| 30 | `resendInvitation` | `POST …/users/{userId}/invitation` | R, get, create, mail:Update, ▶mailer | S13 |
| 31 | `inviteAdministrator` | `POST …/administrator/invitation` | R, get, create, mail:Update, ▶mailer | S13 |
| 32 | `sendCalendarMail` | `POST …/mail` | R, get, mail:Update, ▶mailer | S14 |
| 33 | `deleteCalendar` | `DELETE /calendars/{calendarId}` | R, W, ▶mailer | S15 |
| 34 | `createCalendar` | `POST /calendars` | R, W, get, create, end, mail:Update, ▶mailer | S16 |
| 35 | `inviteUser` | `POST …/users` | R, W, B, get, create, end, mail:Update, ▶mailer | S17 |
| 36 | `getMailSettings` | `GET …/mail/settings` | R, mail:Get | S18 |
| 37 | `updateMailSettings` | `PUT …/mail/settings` | R, mail:Put | S19 |
| 38 | `hello` | `POST /hello` | get, `PutItem` on `hello-messages` | S20 |
| 39 | `getConversation` | `GET /assistant/conversation` | aR, R | S21 |
| 40 | `endConversation` | `DELETE /assistant/conversation` | aR, aW | S22 |
| 41 | `declineProposal` | `POST /assistant/proposals/{proposalId}/decline` | aR, aW, R | S23 |
| 42 | `sendAssistantMessage` | `POST /assistant/messages`, 29 s | aR, aW, R, get, key | S24 |
| 43 | `continueAssistant` | `POST /assistant/continue`, 29 s | aR, aW, R, get, key | S24 |
| 44 | `confirmProposal` | `POST /assistant/proposals/{proposalId}/confirm`, 29 s | aR, aW, R, W, D, B, get, mail:Update, ▶mailer, key | S25 |
| 45 | `authorizer` | API Gateway, before every route | none | — |
| 46 | `inviteMessage` | Cognito, before it mails (at `MailStage` `on`) | none | — |
| 47 | `mailer` | by name, from seven routes and the starter; 512 MB, 60 s (at `on`) | R, get, `ListUsersInGroup`, mail:Get/Put/Update, `UpdateItem` on `calendar`, `ses:SendEmail`, ▶eraser | — |
| 48 | `dailyStarter` | the hourly schedule; 60 s (at `on`) | R, ▶mailer | — |
| 49 | `eraser` | by name, from the mailer; 900 s | R, D, end, mail:Query/Delete | — |

So: **44 functions are started by a route, 5 are not** and cannot join a function of routes
(another service starts them, or they run for a minute or fifteen).

### 2.2 The sets of permissions

The 44 routes hold **25 different sets**. Seven sets are shared (S1 by 3 routes, S2 by 5, S3 by
7, S4 by 4, S7 by 3, S13 and S24 by 2 each: 26 routes); 18 routes have a set that is theirs
alone. Which contains which:

- The calendar's ladder: S1 ⊂ S2 ⊂ S6 ⊂ S8 ⊂ S9, and S6 ⊂ S7 ⊂ S9; S1 ⊂ S3 ⊂ S5 ⊂ S8;
  S1 ⊂ S4 ⊂ S5; S3 ⊂ S6. **S9, `changeAppointment`'s, contains the set of every one of the 26
  routes numbered 1 to 26.**
- The people: S2 ⊂ S10; S5 ⊂ S11 ⊂ S12; S2 ⊂ S14 ⊂ S13 ⊂ S16 ⊂ S17; S3 ⊂ S15.
- The assistant: S21 ⊂ S23 ⊂ S24 ⊂ S25, S22 ⊂ S23. S25, `confirmProposal`'s, also contains S9
  and S14: it holds what every route it can run as a tool holds, and nothing of an account but
  `AdminGetUser`.
- Alone: S18 and S19 (the table `mail`, one action each), S20 (the table `hello-messages`).

No role of any function holds `AdminAddUserToGroup` or `AdminSetUserPassword`; only the mailer
holds anything of SES.

### 2.3 What was measured, locally

| What | Measure | How |
|---|---|---|
| The template | 4 948 lines, 195 676 bytes. Functions 2 058 lines, roles 1 636, log groups 253: **3 947 lines, 80 %**, about 80 lines a function. The rest (parameters, tables, pool, API, mail, alarms, outputs) is about 1 000 | a script over `backend/template.yaml` |
| Repetition | Of the 3 527 lines of those blocks that are not comments, **2 760 are a line whose text occurs ten times or more**; 663 different lines in all | the same script |
| The build | **7.5 s and 6.9 s** for the 49 functions (two runs of `npm run build -w backend`, on this Mac) | `time` |
| The bundles | 49 bundles, 55.7 MB of code, 260 MB with their source maps; zipped as a deploy sends them, **56.5 MB**. Smallest: `authorizer` 19 kB. A calendar route: 1.02 to 1.16 MB. An invitation route: 1.26 MB. The mailer: 1.47 MB. The three that ask Claude: 1.92 to 2.10 MB | `backend/.aws-sam/build` |
| Bundles of several handlers (a trial with esbuild and the template's options, in a scratch folder) | The 31 handlers of the calendar and of a person together: **1.34 MB**. The 38 handlers that are not the assistant's: **1.36 MB**. All 44: **2.14 MB**, as `confirmProposal` alone today (2.10 MB). esbuild's time for all 44: 0.25 s | esbuild |
| Loading a bundle | Node's start and the import of the bundle, five runs, on this Mac: 0.08 s for a 1.02 MB bundle, 0.10 s for 1.14 to 1.36 MB, 0.13 to 0.16 s for 2.1 MB; Node alone 0.02 s. **Only a proportion**: a function with 256 MB has a fraction of this machine's processor | `time node` |
| The local stack | Not started in this session. `docs/COMMANDS.md` section 3: ready in about 11 s, build included; one container a function on its first request, a second or two each; with every container started at once, the start stalled at about 37 functions. The stack that was running held about 30 Lambda containers after 14 minutes | read, and `docker ps` |
| CloudFormation's resources | About **222** once SAM has expanded the template: the 177 written, a permission for each of the 44 routes, the API's stage. A new route adds four (function, role, log group, permission) | counted, not validated by `sam validate` |

**Not measured**: the deploy's time, the stall of `sam local` itself. The cold start in the
cloud was read from the logs afterwards: section 2.6.

**After the change** (`docs/FUNCTION_GROUPS_PLAN.md` step g6 parts A, C and D, 2026-12-01), the
same measures taken the same way:

| What | Before (above) | After |
|---|---|---|
| The template | 4 948 lines, 195 676 bytes | **2 465 lines, 106 877 bytes** |
| The build | 7.5 s and 6.9 s, 49 functions | **3.8 s and 3.3 s**, 13 functions |
| The bundles | 49, 55.7 MB of code, 56.5 MB zipped | **13, 15.4 MB of code, 15.6 MB zipped**. Zipped in the cloud: `read` 1.15 MB, `calendarWrite` 1.18 MB, `accounts` 1.24 MB, `mailStart` 1.22 MB, `me` 1.12 MB, `assistant` 2.36 MB, `confirmProposal` 2.50 MB, the authorizer 29 kB |
| CloudFormation's resources | about 222 | **114**, counted in the stack after the deploy: 13 functions, 14 roles, 14 log groups, 46 permissions, the rest unchanged |
| The deploy | not measured | **2 min 16 s** from the change set's execution to `UPDATE_COMPLETE`; the gate, the build and the change set before it 41 s |
| The largest function policy | estimated at about 7 kB | **7 943 bytes**, `calendarWrite`'s 18 statements, about 40 % of the limit of 20 KB |

### 2.4 What AWS's documentation says, where it decides

| Fact | Where read | What it decides |
|---|---|---|
| A template holds at most 500 resources; a template in S3 at most 1 MB | CloudFormation User Guide, "Understand CloudFormation quotas" and its document history (2020-10-22) | Today's design ends at about 69 more routes ((500 − 222) / 4); after that the stack must be split. Not urgent, but it is a wall |
| "The AWS SAM CLI currently doesn't support the `Fn::ForEach` intrinsic function of the `AWS::LanguageExtensions` transform" | CloudFormation Template Reference, "`AWS::LanguageExtensions` transform" | CloudFormation's own loop cannot shorten this template: the build and the local stack go through the SAM CLI |
| `sam local start-api --warm-containers`: `eager`, "containers for all functions are loaded at startup"; `lazy`, "containers are only loaded when each function is first invoked" | SAM Developer Guide, "Introduction to testing with sam local start-api" | A container belongs to a function, not to a route: a function with ten routes is one container locally, as it is one function in the cloud |
| An HTTP API's integration times out at 30 s at most; 300 routes an API | API Gateway Developer Guide, "Quotas for configuring and running an HTTP API" | A function shared by routes can keep one timeout of 29 s at no risk to the contract: no route can last longer anyway |
| SnapStart is for Java, Python and .NET; "other managed runtimes (such as `nodejs24.x` …) … are not supported" | Lambda Developer Guide, "Improving startup performance with Lambda SnapStart" | No setting takes the cold start away from a Node.js function for free |
| Managed policies a role: 20. A role's inline policies: 10 240 characters in all | IAM User Guide, "IAM and AWS STS quotas" | A grouped role fits: the largest union below is far under both |
| One function for every route is what AWS calls "the Lambda monolith", an anti-pattern, for its package size and because it is "hard to enforce least privilege" | Lambda Developer Guide, "Creating event-driven architectures with Lambda" | AWS's own advice is one function a task. It is written for teams and systems larger than this one; the options below say which of its reasons apply here |
| A function's resource policy has a size limit, and each route adds a statement to it | AWS re:Post, "How do I resolve the Lambda error 'The final policy size is bigger than the limit'"; the number, 20 kB, is from memory and was not found on the page | To check in the plan for a function with many routes: 18 routes should be about a third of it, 44 near two thirds |

### 2.5 Two things the facts say before any option

**The build is not a cost.** Seven seconds for 49 functions. Whatever is chosen, the build's
time is no argument. The deploy's time was not measured; what is sure is that a deploy sends
56 MB in 49 archives and asks CloudFormation to look at 222 resources.

**The walls inside the `calendar` table are thinner than they read.** `CalendarWritePolicy` is
`PutItem` and `UpdateItem` on the whole table, and the table holds everything: the
appointments, the links that say who is the Administrator of what, the calendars' own items.
A handler that holds W and has an error can already overwrite any of them: put a link, blank an
appointment, mark a calendar. That such a handler "holds no `DeleteItem`" stops it from removing
an item, not from ruining it. So the distinctions W against D against B, which make 9 of the 25
sets, guard against less than the distinctions between **resources**: reading against writing,
the table against the pool of people, the `mail` table and the mailer, the assistant's table,
the key. Section 7.1 of `docs/ARCHITECTURE.md` gives both kinds the same weight. The options
below are judged on the second kind first.

### 2.6 The cold start, as the cloud's logs give it

Read on 2026-12-01 with two queries of CloudWatch Logs Insights over the 49 functions' log
groups of the stack `shared-calendar-api`, the 14 days they keep; a read, nothing changed.
Each run of a function ends with a `REPORT` line, which holds `Init Duration` when the run
started a new container.

| What | Measure |
|---|---|
| Runs in 14 days, all functions | 1 469, of which **583 started cold, 40 %** |
| The 38 routes that are not the assistant's | 1 018 runs, **310 cold, 30 %** |
| `Init Duration` of a calendar route (bundle 1.02 to 1.16 MB) | about **330 to 350 ms** (median 334 ms over the 38, nine in ten under 390 ms) |
| `Init Duration` of the functions that ask Claude (1.9 to 2.1 MB) | about **490 to 530 ms** |
| `Init Duration` of the authorizer (19 kB) | 128 ms |
| The handler's own time, warm, the 38 routes | median **159 ms** |
| The handler's own time on a cold run, the 38 routes | median **835 ms**: the first call of a container also opens its connections to DynamoDB and Cognito |
| Memory used | 124 to 145 MB of 256 for a calendar route, up to 194 for the mailer and the assistant's |

So **a cold request costs about one second more than a warm one** (334 ms of start and about
680 ms more in the handler), and about one request in three pays it. Much of the traffic of
these 14 days is ours (the smoke tests, the walks, the evaluation), so the share for a person
at work may differ; the second per cold request does not. For the options: the start itself
grows with the bundle (about 150 ms more from 1 MB to 2 MB), which is what option C would add
to every cold start and option D to none outside the assistant; the larger part, the handler's
slow first call, is paid once a container whatever the bundle, and a function of many routes
pays it once where 18 functions pay it 18 times.

**Read again just before the deploy** (`docs/FUNCTION_GROUPS_PLAN.md` step g6 part B,
2026-12-01, the same 49 log groups, which the deploy then deleted): 1 502 runs, 609 cold, 41 %;
the 38 routes that are not the assistant's 1 027 runs, 314 cold, 31 %; their `Init Duration`
median 335 ms, nine in ten under 390 ms; their handler's own time median 163 ms warm and
835 ms cold; the functions that ask Claude 505 to 520 ms of start, the authorizer 128 ms;
memory 124 to 145 MB for a calendar route. The same as the read above, within a few
milliseconds: this is the "before" that the plan's part G compares with.

## 3. How each option is described

In the same order, so that they can be compared:

1. **Count**: functions, roles, the template's rough length, CloudFormation's resources.
2. **The four costs**: the template, the local stack, the cold starts, the build and deploy.
3. **Permissions**: what a route gains, which claims of `docs/ARCHITECTURE.md` section 7.1 stop
   being IAM's, and what an error in one handler could then do.
4. **The checks**: lint rules, unit tests, journeys, logs, alarms, the assistant's tools.
5. **New weaknesses**.
6. **The work, and the cloud's passage** there and back.
7. **Documents and rules** that change.

**The mechanism every grouping uses**, said once. A function of several routes has one entry
file that maps the route's key to a handler: every handler already reads `event.routeKey`
(`"GET /calendars/{calendarId}/settings"`), which API Gateway sets, so the entry is a table of
a few lines and no library. **The handlers stay as they are, one a file**, with their gate,
their log line and their unit test; only what the template points at changes. In the template
a function lists several `HttpApi` events in the place of one.

## 4. The options

### 4.1 Option A — One function per set of identical permissions

The routes that hold exactly the same set share a function: S1's three, S2's five, S3's seven,
S4's four, S7's three, S13's two, S24's two. The other 18 routes keep theirs.

1. **Count.** 25 functions of routes and the 5 others: **30 functions, 31 roles**. Template
   about 3 600 lines. About 165 resources.
2. **Costs.** *Template*: 1 300 lines fewer, but 18 functions of one route remain, and a new
   route whose set is new still costs its hundred lines. *Local stack*: 26 containers at most
   in the place of 45; under the 37 at which the start once stalled, not far under. *Cold
   starts*: the seven shared functions are warm more often (the four reads a page asks for at
   its start are two functions, not four); 18 routes are as cold as today. Not measured.
   *Build*: no matter. *Deploy*: 19 functions fewer to update.
3. **Permissions.** **No route gains any.** Every sentence of section 7.1 stays true word for
   word, with "role" read as "the role of the route's function". An error in a handler can do
   exactly what it can do today.
4. **The checks.** `GATED_HANDLERS` and the rules on `confirm.ts` are per handler file:
   unchanged. Unit tests unchanged; one new test per entry file, and one that reads the
   template and checks that every route of a function is in that function's table and the
   reverse (a route sent to a function that does not know it would answer 500: this is the
   new mistake to guard). Journeys and smoke unchanged: the contract is the same. Logs: one
   log group a function, so 25; every line already carries `route`. Alarms unchanged: none is
   on a route's function. The assistant: unchanged, it imports handlers, not functions.
5. **Weaknesses.** A bundle of seven handlers is 1.04 MB against 1.02 MB (measured): nothing.
   A handler whose module fails while loading stops the routes of its function, not one.
   Lambda's own metrics are per function: the errors and the duration of one route are read
   from the API's access log or from the lines' `route`.
6. **Work.** Small: the entry mechanism, seven entries, the template, `local-seed.sh` (its
   `env.local.json` has a section a function). Two or three steps. *The cloud*: one deploy;
   CloudFormation makes the new functions, points the routes at them and removes the old ones
   last, and rolls back alone if a step fails. Back: deploy the previous tag; no data is
   touched. The log groups of the removed functions go with them, their 14 days of lines too.
7. **Documents.** Section 7.1 gets one sentence (routes with the same set share a role). The
   root `CLAUDE.md` rule "One role per function, with only what its route needs" becomes
   "…with only what **each of its routes** needs". `docs/FOLDER_STRUCTURE.md`,
   `backend/CLAUDE.md` (the entries), `docs/COMMANDS.md` section 3.2, `docs/RUNBOOK.md` (the log
   groups' names).

**The weak point of A**: it is ruled by an accident. Two routes share a function when their
sets happen to be equal; the day one of them needs one more action, it leaves the function,
and the count moves with every such change.

### 4.2 Option B — Fewer, larger groups

Three ways to draw them were looked at.

**B1, by part of the product.** Me (6 routes, with `hello`), calendars (5), settings and
availability (15, with the view), appointments (5), the Users (4), mail (3), the assistant (6):
7 functions of routes, **12 functions, 13 roles**, template about 2 500 lines.

- It reads well: a part, a function. And it is how a new route finds its place.
- But every part has routes that read and routes that write, so **every function can write**,
  and three of the seven (me, calendars, the Users) can end an account. The assistant as one
  function holds `confirmProposal`'s set for all six routes: **the two functions that read
  free text could write the calendar and start the mailer**, and the claim "A change needs the
  person … by permissions too" would rest on the lint rule alone.
- The parts are the wrong lines for IAM: IAM sees resources and actions, not parts.

**B2, by who may call.** Super-user (4 routes), Administrator only (about 20), both roles
(about 14), any person (6): about 4 functions of routes. IAM cannot see who calls: the role is
read by the gate, in code, in the same process. The function "for Users" would still hold what
booking and cancelling need, the one "for the Administrator" nearly everything. It protects
nothing that the gate does not, and a route's place would change when its audience does.
**Set aside.**

**B3, by reading against writing.** The 10 `GET` routes in one function, the 34 others in
another: **7 functions, 8 roles**, template about 2 000 lines. The reading function is a real
wall (it cannot write anything, anywhere). The writing one is option C without the reads: it
holds every action of every route, the assistant's included. **Half of it is kept in option D.**

For B1, in the order of section 3: costs as option D's (the same count); permissions as said;
checks, weaknesses, work and passage as option D's.

### 4.3 Option C — One function for the whole API

One function with a router for the 44 routes; the authorizer, `inviteMessage`, the mailer,
the starter and the eraser stay.

1. **Count.** **6 functions, 7 roles**. Template about 1 900 lines. About 93 resources.
2. **Costs.** *Template*: the shortest; a new route is five lines and, when it needs one, a
   line in the one role. *Local stack*: two containers serve the API (the authorizer and the
   function). The stall has nothing left to stall on. *Cold starts*: the best there is without
   paying: one person at work keeps the whole API warm, and a cold start happens once after a
   pause. Each cold start loads 2.14 MB, which is what the assistant's three functions load
   today and twice what a calendar route loads. *Deploy*: about 8 MB in 6 archives in the place of 56 MB.
3. **Permissions.** Every route holds the union: R, W, D, B, the assistant's table, `get`,
   `create`, `end`, `attr`, the `mail` table, ▶mailer, the key. **What stays IAM's**: nobody
   holds `AdminAddUserToGroup` or `AdminSetUserPassword`, so the API still cannot make a
   super-user or set a password; only the mailer sends; only the eraser runs fifteen minutes.
   **What rests on the code alone**: all the rest of the row "Least privilege IAM", and the
   second half of "A change needs the person". Plainly: an error in `listPatterns` could end
   any account that is not a super-user's (and that one is spared by a check in the code, as
   today), create accounts, delete or rewrite any item of the calendar, start the mailer,
   read the Anthropic key. And a text that tricked the assistant's code would run in a process
   that is allowed to change the calendar.
4. **The checks.** As in A, with one entry. The rule that only `confirmProposal.ts` imports
   `confirm.ts` still holds file by file, but it no longer has a wall behind it: the entry
   imports every handler into one bundle.
5. **Weaknesses.** One timeout: 29 s for every route (today 10 s for 41 of them), so a
   stuck call to DynamoDB holds a request three times longer. A module that fails while
   loading stops the whole API; a journey would see it before a deploy. One log group for
   every route. The resource policy with 44 statements is to be checked against its limit
   (section 2.4).
6. **Work.** The mechanism is the smallest; the documents are the largest rewrite of all:
   section 7.1's long row is written again as a list of what the code alone guarantees.
7. **Documents.** The root rule on roles goes; `docs/ARCHITECTURE.md` sections 2, 7.1, 7.2,
   9 and 11; `docs/CONVERSATIONAL_ARCHITECTURE.md` section 5.5 (rule 1's "by permissions").

### 4.4 Option D — A mix: the walls that matter, and groups inside them (recommended)

Seven functions of routes. Each line is drawn where an error would otherwise reach a
**different kind of thing**, not where two sets differ by an action on the same table.

| Function | Routes | What its role holds | What it can never do |
|---|---|---|---|
| `read` | The 9 `GET` routes of the calendar and of the people: numbers 1 to 8 and `getMailSettings` | R, get, mail:Get | Write or delete anything, anywhere |
| `calendarWrite` | 18: settings, types, patterns, overrides, windows, `renameCalendar`, the four appointment writes, `acceptInvitation`, `declineInvitation` (numbers 9 to 26) | R, W, D, B, get: `changeAppointment`'s set today | Touch an account (it only reads one), the `mail` table, the mailer, the key |
| `mailStart` | 5: `resendInvitation`, `inviteAdministrator`, `sendCalendarMail`, `updateMailSettings`, `deleteCalendar` | R, W, get, create, mail:Update, mail:Put, ▶mailer | Delete an item of the calendar; end an account |
| `accounts` | 4: `inviteUser`, `createCalendar`, `removeUser`, `leaveCalendar` | R, W, D, B, get, create, end, mail:Update, ▶mailer | Put an account in a group, set a password, send a mail itself |
| `me` | 2: `updateMe`, `hello` | R, get, attr, `PutItem` on `hello-messages` | Write the calendar; end or create an account |
| `assistant` | 5: `sendAssistantMessage`, `continueAssistant`, `getConversation`, `declineProposal`, `endConversation` | aR, aW, R, get, key: today's S24 | **Write the calendar, start the mailer**, touch an account |
| `confirmProposal` | 1, as today | S25, as today | As today |

1. **Count.** 7 functions of routes and the 5 others: **12 functions, 13 roles**. Template
   about 2 500 lines, half of today's. About 111 resources; a new route adds one.
2. **Costs.** *Template*: a new route is an event of five lines in the function whose wall it
   belongs behind, and usually no line of IAM at all; the question at review becomes "is it
   in the right function", which is a better question than "is this role's list right".
   *Local stack*: 8 containers serve the API. *Cold starts*: a person at work uses `read` at
   every screen and `calendarWrite` at every change: after the first request of each, they
   are warm. Not measured; the bundles are 1.36 MB at most outside the assistant (measured: 38
   handlers together), against 1.02 to 1.27 MB today. *Deploy*: about 17 MB in 12 archives.
3. **Permissions.** What each route gains:
   - `read`: the three routes of S1 gain `AdminGetUser` and the read of a `mail` item; the
     five of S2 gain that read; `getMailSettings` gains `AdminGetUser`. Reads only.
   - `calendarWrite`: everything up to S9. The routes of S3 gain D, B and `get`; those of S4
     gain W, B and `get`; and so on up the ladder of section 2.2.
   - `mailStart`: `sendCalendarMail` gains W, `create` and mail:Put; `deleteCalendar` gains
     `get`, `create` and the two actions on `mail`; `updateMailSettings` gains W, `get`,
     `create`, mail:Update and ▶mailer; the two resends gain W and mail:Put.
   - `accounts`: `removeUser` and `leaveCalendar` gain B, `create`, mail:Update and ▶mailer
     (and `removeUser` `get`); `createCalendar` gains D and B; `inviteUser` gains D.
   - `me`: `hello` gains R and `attr`; `updateMe` gains the `PutItem` on `hello-messages`.
   - `assistant`: `getConversation` gains aW, `get` and the key; `endConversation` gains R,
     `get` and the key; `declineProposal` gains `get` and the key.

   **Claims of section 7.1 that stay IAM's**: a reading route can write nothing (stronger
   than today: it is one role to look at); no function that reads free text or acts on
   Claude's requests can write the calendar or start the mailer, and `confirmProposal` is the
   one that can; the three actions that end an account are held by the routes that hold them
   today and by no other (`accounts`, and the eraser); only the mailer sends; nobody can make
   a super-user or set a password; the mailer, the starter, the eraser, the schedule and the
   two functions without permissions are untouched; `deleteCalendar` still holds no
   `DeleteItem`.

   **Claims that would rest on the code alone**:
   - "None of the five holds `CalendarDeletePolicy`, so none can delete a link", and
     "`removeUser` and `leaveCalendar`, the only ones of a route that can delete a link":
     every route of `calendarWrite` and of `accounts` could.
   - `AdminCreateUser` "by `inviteUser`, `resendInvitation`, `createCalendar` and
     `inviteAdministrator` alone": by the nine routes of `mailStart` and `accounts`.
   - `AdminUpdateUserAttributes` "by `updateMe` alone": by `updateMe` and `hello`.
   - `removeUser` "cannot read an account's address or details, create an account"; neither
     it nor `leaveCalendar` "holds … anything of the table `mail` or the mailer".
   - `deleteCalendar` holds "no Cognito action and nothing of the table `mail`";
     `sendCalendarMail` "cannot write the calendar"; `renameCalendar` "nothing of Cognito".
   - `getMailSettings` → `GetItem` only, `updateMailSettings` → `PutItem` only.
   - `getConversation` cannot write a conversation; the key is read by "three functions"
     (it would be two functions, six routes).
   - The lists "read", "read + write", "read + delete" of the calendar functions.

   **What an error could do that it cannot do today.** In `createPattern`: delete an item of
   the calendar, where today it can overwrite it (section 2.5). In a list: read the account
   of an identifier it should not have asked about. In `sendCalendarMail`: have Cognito
   invite an address, or write an item of the calendar. In `removeUser`: create an account
   or start the mailer. In `getConversation`: write the caller's conversation, or read the
   key and so ask Claude. **In none**: change the calendar from a text, end an account from a
   route that could not before, send a mail, make a super-user.
4. **The checks.** `GATED_HANDLERS`, the rules on `confirm.ts` and on `changeHandlers.ts`:
   unchanged, they name handler files. **Two new checks**, both cheap: the test of option A
   that ties the template's routes to the entries' tables; and a lint rule that an entry
   imports only the handlers of its own list (so that `read`'s bundle holds no handler that
   writes and `assistant`'s no handler that changes: today the bundling guarantees it by one
   handler a function). Unit tests of the 44 handlers unchanged. 100 % coverage: the entry
   mechanism in `backend/src/lib` comes with its test. Journeys, smoke and
   `docs/FRONTEND_WALK.md` unchanged. Logs: seven log groups, each line with its `route`.
   The five alarms unchanged. **The assistant's tools: unchanged**, and better explained: the
   function `assistant` holds exactly the set the read handlers it runs need (today's S24),
   which is the very reasoning section 7.1 already gives for the two functions.
5. **Weaknesses.** A module that fails while loading stops its function's routes: for
   `calendarWrite`, eighteen. `getConversation`, `declineProposal` and `endConversation` get
   the timeout of 29 s that the two others need; no other route changes memory or timeout.
   No function has a reserved share of the account's concurrency today, so grouping changes
   nothing of throttling: the limit is the account's and the API's 5 requests a second, for
   all routes together, now as then. A route's own Lambda metrics are lost (the access log has
   its status and latency). **The judgement moves from IAM to a person**: which function a
   new route belongs to is a decision, and a lazy one ("it writes, put it in `accounts`")
   widens a wall without a line of IAM changing. The table above must live in section 7.1
   with a sentence of reason a function.
6. **Work.** Middle: the entry mechanism and the two checks (one step); then a function at a
   time, the template, `local-seed.sh` and the documents with it, `read` first as the one
   that cannot hurt, `assistant` last. Five or six steps. *The cloud*: a deploy a function,
   or one for all; each is one CloudFormation update that rolls back alone, with the smoke
   test after it. Back: the previous tag. Not checked: whether a request in flight is lost in
   the seconds in which a route moves from one function to the other; a deploy at a quiet
   hour makes the question idle.
7. **Documents.** `docs/ARCHITECTURE.md`: section 2 (the picture), section 7.1 (the rows
   "Least privilege IAM", "Privilege boundary", "One secret", "Mail only to oneself", "The
   daily mail and its settings", written per function, with the list above of what the code
   alone guarantees), section 7.2 where it names a role, sections 9 and 11 (log groups).
   `docs/CONVERSATIONAL_ARCHITECTURE.md` where it counts the functions that hold the key.
   Root `CLAUDE.md`: the rule becomes "One role per function. A function holds the routes that
   an error must not be able to carry further than its own row of `docs/ARCHITECTURE.md`
   section 7.1; a new route joins the narrowest function that holds what it needs."
   `backend/CLAUDE.md`, `docs/FOLDER_STRUCTURE.md`, `docs/COMMANDS.md` sections 3.2 and 3.3,
   `docs/RUNBOOK.md`.

**Planning found** (v4, `docs/FUNCTION_GROUPS_PLAN.md` sections 3 and 4). (a) With
`deleteCalendar` alone, `mailStart` is four routes and its role is R, get, create, mail:Update,
mail:Put, ▶mailer, with no W: no route of it gains a write of the calendar, "`sendCalendarMail`
cannot write the calendar" stays IAM's, and `AdminCreateUser` is held by eight routes. (b) Point
4 says the rules on handler files are unchanged: true of `GATED_HANDLERS` and of the rule, not
of its test, which learns each handler's path from the template by one `Path:` under each
`Handler:` and breaks at the first function of several routes. (c) Point 2 says no bundle
outside the assistant grows much; inside it, `getConversation`, `declineProposal` and
`endConversation`, 1.15 to 1.20 MB today with neither the Anthropic SDK nor a handler of the
calendar, load the 1.92 MB bundle of `sendAssistantMessage` once grouped: about 150 ms more on
a cold start of those three, by section 2.6. Accepted by the Product Owner. (d) After the
grouping the template no longer says which handler serves a route: the plan adds one written
map of the routes for it.

**Two knobs**, for whoever finds a wall missing: `deleteCalendar` alone (13 functions) keeps
its sentence whole; `me` folded into `read` and `calendarWrite` is not possible without giving
`read` a write, so it stays.

### 4.5 Option E — One function per route, and the costs removed another way

**The template.** Three ways were looked at.

- CloudFormation's loop (`Fn::ForEach`): the SAM CLI does not support it (section 2.4). Out.
- SAM's short form, `Policies:` on the function with no role written: SAM then makes the role
  itself and attaches AWS's `AWSLambdaBasicExecutionRole`, whose log statement is on every
  resource (from memory, not read again in this session). It breaks the rule on wildcards. Out.
- **A generator**: a table in the repository (a function, its routes, its sets, its
  variables: about ten lines each) and a script that writes `backend/template.yaml`, with a
  check in `npm run lint` that the file is the table's. What a person reads and reviews
  falls from 4 948 lines to about 1 700; the file CloudFormation gets is as long as today.
  It is a tool of our own to keep, and the comments of the template (674 lines today, which
  explain it to a reader who is no expert) must find a home in the table.

**The local stack.** `sam local` has no setting left to try that the project has not tried.
The other way is a small server of our own that calls the handlers in one Node process, with
no container: it starts in a second and never stalls. But the journeys, which are the gate of
a deploy, would then test our imitation of API Gateway and not SAM's: the wiring of the
template (which route, which function, which variables) would be tested by the smoke test in
the cloud alone. **In the place of `sam local`, that is a worse trade than any grouping.**

**The same server side by side with `sam local`** is a different matter, and a fair one. The
small server serves the work of a step (the journeys a step adds or changes, a look at a
screen); `sam local` stays for the full regression, so `verify`, the gate of a deploy, still
tests SAM's wiring and nothing reaches the cloud without it.

- *What it would be*: a script that bundles every handler into one file with esbuild (0.25 s,
  section 2.3), reads the routes from `backend/template.yaml` itself, so that the wiring is
  the template's and not a second list, calls the authorizer's handler and then the route's
  with the event API Gateway would build, on port 3000. `local:lambda` stays as it is for the
  mailer, the starter and the eraser: three containers.
- *What it gives*: a start in about a second where `local:api` takes about 11 s and a second
  or two more at each function's first request; no container for the API, so no stall while
  working on a step.
- *What it cannot see*, and `sam local` can: a variable that a handler reads and its function
  does not declare (one process holds every function's variables, where a container holds its
  own); a fault of the real bundle of one function; a timeout. IAM is seen by neither.
- *What it leaves*: the template, the cold starts and the deploy, untouched; and **the stall
  where it costs most**, in the long run of `verify` with its 45 containers. There are two
  ways to run the API to keep in agreement, and a journey that passes on the first and fails
  on the second is found late, at the full regression.

So it is a complement, not an answer to the count. **It is worth building if the count stays
at 49 or goes to 30** (today, option A, this option's generator). **With option D it is hardly
needed**: eight containers are far from where `sam local` stalls, and the full regression
gets the gain too.

**The cold starts.** Nothing free: SnapStart is not for Node.js (section 2.4); provisioned
concurrency is paid by the hour for each function; a schedule that calls 44 functions every
few minutes is a trick that keeps one container of each and fills the logs.

1. **Count.** 49 and 50, as today; 222 resources, and the wall at 500 stays where it is.
2. **Costs.** Template: solved for the reader. Local stack: unsolved, or solved at the price
   above. Cold starts: unsolved. Deploy: unchanged.
3. **Permissions.** Unchanged. **This is the only option, with A, that gives up nothing.**
4. to 7. A generator and its test; no document of the design changes; `docs/FOLDER_STRUCTURE.md`
   and `docs/COMMANDS.md` say the template is written by a script.

### 4.6 Looked at and set aside

- **Nested stacks**: they move the wall of 500 resources and nothing else.
- **A layer for the shared code**: smaller archives, the same count, and a version to manage.
- **A router library** (Powertools' event handler, `hono`, `express`): the routing needed is a
  look-up of `event.routeKey` in a table, which API Gateway has already matched. No library.
- **Leaving Lambda** for a container that is always on: a monthly price, and another
  architecture. Not this brief's question.

## 5. Comparison

`++` very good, `+` good, `·` as today or neutral, `−` a cost, `−−` a heavy cost.

| | Today | A same sets | B1 by part | C one function | **D mix** | E generator |
|---|---|---|---|---|---|---|
| Functions / roles | 49 / 50 | 30 / 31 | 12 / 13 | 6 / 7 | **12 / 13** | 49 / 50 |
| Template, lines to read | 4 950 | ≈ 3 600 | ≈ 2 500 | ≈ 1 900 | **≈ 2 500** | ≈ 1 700 (4 950 generated) |
| CloudFormation resources (of 500) | ≈ 222 | ≈ 165 | ≈ 111 | ≈ 93 | **≈ 111** | ≈ 222 |
| A new route costs | ≈ 100 lines, 4 resources | 5 to 100 lines | 5 lines | 5 lines | **5 lines** | ≈ 10 lines, 4 resources |
| Local containers for the API | 45 | 26 | 8 | 2 | **8** | 45 |
| Cold starts (not measured) | · | + | ++ | ++ | **++** | · |
| Deploy's archives | 56 MB | ≈ 35 MB | ≈ 17 MB | ≈ 8 MB | **≈ 17 MB** | 56 MB |
| Reads cannot write (IAM) | ++ | ++ | −− | −− | **++** | ++ |
| The assistant cannot change the calendar (IAM) | ++ | ++ | −− | −− | **++** | ++ |
| Ending an account, held by few (IAM) | ++ | ++ | − | −− | **++** | ++ |
| The fine sets inside `calendar` (IAM) | ++ | ++ | − | −− | **−** | ++ |
| One fault touches | 1 route | ≤ 7 | ≤ 15 | 44 | **≤ 18** | 1 route |
| Rules and documents to rewrite | · | + (a sentence) | − | −− | **−** | + |
| Work | · | small | middle | middle | **middle** | small |

Reading the table. A and E cost nothing in security and buy the least: E buys the template
only, A a part of each cost. C buys the most and pays with every wall but two. B1 and D have
the same count and the same gains, and differ in one thing only: **where the lines are**. B1's
follow the product and cross every wall; D's follow the walls.

## 6. Recommendation

**Option D: seven functions for the routes, drawn by what an error could damage.**

Why. The four costs are not equal. The build is no cost (section 2.5). The template and the
local stack are costs for us, every day. The cold starts are a cost for the people who use the
calendar, and with ten of them it is paid at nearly every screen: one function a route means
that a person's first look at the week wakes four or five functions that nobody has called for
an hour. D answers all three, and it answers them **by the same act**, with no tool of our own
to keep.

What D keeps is what IAM is good at here: lines between different resources. The line around
the assistant is the one this application needs most, because behind it is a model that reads
text typed by other people; it stays exactly where it is. The line around the three actions
that end an account stays. The line between reading and writing becomes clearer than today.

What I would give up, knowingly: the fine sets inside the `calendar` table, and with them a
page of sentences of section 7.1 that are true today and precise. I think they have been
worth less than their cost for some time (section 2.5): a route that may `PutItem` anywhere in
the one table that holds everything is not contained by lacking `DeleteItem`. What contains it
is the gate, the rules of `calendarRules.ts` and their tests, and D leaves all of those per
handler, where they are.

And one thing D asks for that today's design does not: **judgement at each new route**. Today
the rule is mechanical (a route, a role, the least it needs). With D someone decides which
function a route joins, and section 7.1 must say why each function is one. The rule proposed
in section 4.4, point 7, and the lint rule on the entries' imports are there for that.

**Three conditions**, without which I would not do it:

1. `confirmProposal` stays alone, and the function `assistant` holds no handler that changes
   the calendar or sends a mail, checked by lint on its entry as the core is checked today.
2. The test that ties every route of the template to the table of its function's entry
   exists before the first function is grouped.
3. Section 7.1 is rewritten in the same step as each function, with the list of what the
   code alone now guarantees written down, not left to be found.

**The one measure asked before the plan** is in section 2.6: a cold request costs about a
second more than a warm one, and about one in three is cold. The cold start weighs what this
section assumed, and more than the `Init Duration` alone would say.

**The second choice: option A**, one function per set of identical permissions. It is the
better one **if no sentence of section 7.1 may become weaker**: it gives up nothing, and it
still takes away 19 functions and 1 300 lines. It is also built with D's mechanism and D's
first test, so the plan can do A first, look at the cloud's cold starts and at the local stack
with 26 containers, and decide then whether to go on to D. Its weakness is that an accident
rules it (section 4.1), so I would not stop there for long.

**When to leave it as it is**: if the calendar is not going to get new routes. The costs of
today's design grow with each route and are bearable at 44; with the route count frozen, the
generator of option E alone would be enough.

**Not option C**, even though it is the simplest to run: its last step, from 12 functions to
6, saves little more (six containers, 600 lines) and costs the wall around the assistant and
the one around the accounts.

## 7. What is not known

- The cold start in the cloud after the change: the one before is in section 2.6; the plan's
  step g6 part G reads it some days after the deploy.
- The deploy's time: **measured** (v6), 2 min 16 s for the passage (section 2.3, "After the
  change"); the deploys before it were not timed.
- Whether the local stack's stall goes away at 8 containers or at 26: believed, not tried.
- What `sam local start-api` does with a function of several `HttpApi` events: **tried** (v5).
  One container serves all its routes and each event carries its own route key
  (`docs/FUNCTION_GROUPS_PLAN.md` step g1, "As done").
- The limit of a function's resource policy with 18 routes: **read** (v4). 20 KB, not
  adjustable: AWS Lambda Developer Guide, "Lambda quotas", table "Function configuration,
  deployment, and execution", and the re:Post article of section 2.4, which names the number.
  Eighteen statements were estimated at about 7 kB; **read after the deploy** (v6): 7 943
  bytes.
- Whether a request in flight survives the moment a route changes function (section 4.4,
  point 6): **reasoned, not read** (v4). A request inside an old function ends normally, the
  old functions being deleted last; a new request to a moved route may be answered `500` for
  the seconds between the API's update and the creation of that route's permission
  (`docs/FUNCTION_GROUPS_PLAN.md` finding F10). **Seen in the deploy** (v6): the API updated
  at 16:44:10 UTC, the permissions made from 16:44:12 to 16:44:21, so about 11 s; no request
  came in those seconds (`docs/RUNBOOK.md` section 5.14).
- That each grouped role holds what its routes need: nothing local shows it, `sam local`
  applies no IAM (`docs/FUNCTION_GROUPS_PLAN.md` finding F11). **Shown** (v6): the roles equal
  the unions of the old ones, by a script, and after the smoke test in the cloud no log group
  of the stack holds an `AccessDenied`.
- The template's lengths after each option are estimates from today's 80 lines a function,
  good to a few hundred lines.
