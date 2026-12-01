# Shared Calendar: several calendars (implementation plan)

**Version:** v22 (2026-11-30): item R12 done, the old pool retired; the plan is finished. v21 (2026-11-30): the release done, items R1 to R10a, as `v4.0.0`; R12 follows from `main`. v20 (2026-11-30): Stop 4, the Product Owner's six decisions; the release gains the deletion of the old items (R10a) and loses its way back. v19 (2026-11-29): step cal16 done, the release prepared, with no migration by the Product Owner's word; the build is finished and the work is at Stop 4. v18 (2026-11-29): step cal15 done, the super-user's screens. v17 (2026-11-29): step cal14 done, the person's screens. v16 (2026-11-29): step cal13 done, the page inside a calendar. v15 (2026-11-29): Stop 3 passed, the Product Owner's word on its points and the
four fixes built (the note under step cal12); the design at v7; decision D9 corrected; part D
starts. v14 (2026-11-29): step cal12 done, the assistant over every calendar: Stop 3.
v13 (2026-11-29): step cal11 done, a calendar's life. v12 (2026-11-29): step cal10 done, e-mail per calendar. v11 (2026-11-29): Stop 2 passed, the Product Owner's word on its five points
(the note under step cal9); the design at v6; part C starts. v10 (2026-11-29): step cal9 done, busy elsewhere, the removal of a User and the
leaving, and the journey of two Administrators green: Stop 2. v9 (2026-11-29): step cal8 done, every route of the calendar and of e-mail under
its calendar. v8 (2026-11-29): step cal7 done, the invitations, accepting and declining, and a
person's own details. v7 (2026-11-29): step cal6 done, the accounts in the pool of people and the roles
from the links. v6 (2026-11-29): step cal5 done, calendars, links and the gate in the library.
v5 (2026-11-29): step cal4 done, a person is named by their identifier on today's
pool. v4 (2026-11-29): step cal3 done, every key of the tables `calendar` and `mail`
carries its calendar. v3 (2026-11-29): step cal2 done, the contract of several calendars in `shared/`.
v2 (2026-11-29): step cal1 done, the facts tried and every one holding; item R12
written by what the trial's deletion showed; finding F10's base measured. v1 (2026-11-28): the
plan, after the Product Owner's decisions of the brief, the confirmation of K26 to K32 and the
answers to two questions of planning (section 2).
**Brief:** `prompts/15-multi-calendar/cal-c02-revise-design-and-plan.md`; `prompts/15-multi-calendar/cal-c03-step-cal1-the-facts.md`
for step cal1; `prompts/15-multi-calendar/cal-c04-part-b-the-back-end-to-the-gate.md` for part B.
**Governed by:** `docs/MULTI_CALENDAR_ARCHITECTURE.md` (decisions K1 to K32, points Q1 to Q6),
and through it `docs/ARCHITECTURE.md`, `docs/SHARED_CALENDAR_SPEC.md`,
`docs/EMAIL_ARCHITECTURE.md`, `docs/MULTILANGUAGE_ARCHITECTURE.md` (decisions L1 to L16),
`docs/CONVERSATIONAL_ARCHITECTURE.md`, `docs/FRONTEND_SERVICES.md`,
`docs/FRONTEND_ARCHITECTURE.md`. On any conflict those documents win, and this plan is fixed.
While the steps run, the design and this plan are the truth for what the steps built and the
existing documents have not yet taken in (decision K31).
**Branch:** `multi-calendar`, in its own worktree `../shared-calendar-multi-calendar`. Never
`main`: `main` is what runs in the cloud and stays deployable. The branch is merged into `main`
once, after v4.0.0 is deployed (`docs/MULTI_CALENDAR_SEQUENCE.md` step 4).

**A session that starts in the middle of the work reads sections 2.2 (the permissions and their
limits), 2.3 (the four stops) and 6 (the rules of the run) before anything else.**

---

## 1. What is asked, and the shape of the answer

The shared calendar holds several calendars, each with its Administrator; a person has one
account, signs in with their e-mail address and is linked to calendars by invitations they
accept; a super-user creates and deletes calendars. The design is
`docs/MULTI_CALENDAR_ARCHITECTURE.md`; this plan builds it and reopens none of its decisions.

The shape of the answer:

- **Sixteen steps, `cal1` to `cal16`, in four parts**, each part ending at a stop for the
  Product Owner (section 2.3). Between two stops Claude Code works on its own: after each step
  its check, its commit, its "As done" note, the next step.
- **Nothing reaches the cloud before the release** (section 5), but one small stack of its own
  in step cal1, deployed and deleted by the operator the same day (decision K32).
- **The back end moves first, the page after it** (decision D1 of section 2.4). No route exists
  twice. Every step leaves the root's typecheck, lint and unit tests green, and the back end's
  journeys green; the page's own journeys and the smoke test are not run from step cal4 to the
  steps that bring them back (finding F9).
- **Every text a person reads is added in English and in Italian in the step that adds it.**
  The Italian is read once by the Product Owner, at the release.
- **Two lists are kept in this plan while the work runs**: the Italian wordings Claude Code was
  not sure of (section 7) and what it saw on the screens and could not settle (section 8).

| Part | Steps | Ends at |
|---|---|---|
| A. The ground | cal1 | Stop 1: the facts tried, the design corrected |
| B. The back end, up to the privacy gate | cal2 to cal9 | Stop 2: the journey of two Administrators green |
| C. The back end completed | cal10 to cal12 | Stop 3: the API complete, before the page |
| D. The page, and the release prepared | cal13 to cal16 | Stop 4: before the release |

---

## 2. Decided before the first step

### 2.1 The brief's decisions (the Product Owner, 2026-11-28)

| # | Decision |
|---|---|
| 1 | The design's decisions stand: K1 to K25, Q1 to Q6, and K26 to K32 as confirmed on 2026-11-28 |
| 2 | The languages' decisions stand: L1 to L16 of `docs/MULTILANGUAGE_ARCHITECTURE.md` |
| 3 | The build happens on the branch `multi-calendar`. `main` stays deployable; when it moves, the branch merges it. One merge into `main`, after the release |
| 4 | The release is v4.0.0 |
| 5 | Every step leaves the branch green and can be undone alone |
| 6 | Each item of the release is done on the Product Owner's word |

### 2.2 The questions of planning, and the permissions

| # | Question | Decision (the Product Owner, 2026-11-28) |
|---|---|---|
| P1 | Does the build run as the languages' did, or with a stop for review after each step? | **As the languages' did, with four named stops** (section 2.3): no stop between the steps of a part, a commit per step without asking, the local stack started and stopped without asking |
| P2 | May the trial of the local Cognito emulator run before the plan is written? | **Yes.** Run on 2026-11-28: the emulator signs a person in by e-mail address, and the design stands (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 14.1) |

**The three permissions are not a general rule.** They hold for the steps of this plan, on the
branch `multi-calendar`, in the worktree `../shared-calendar-multi-calendar`, **between two
stops**, and end with step cal16. At a stop, in the release, and in every other session, branch
or folder, the rules of the root `CLAUDE.md` hold as written.

1. **To commit each step without being asked.** One commit per step, its message naming the
   step; never an amend of an earlier step's commit.
2. **To go from one step to the next without a stop for review**, inside a part.
3. **To start, stop and restart the local stack of this folder** (`local:up`, `local:api`,
   `local:lambda`, `local:down`, the page's `dev`) without asking first. The Product Owner does
   not use another folder's local stack while a part runs (finding F12).

**Nothing else is loosened:** no push, no deploy, no command against the cloud (not even a
read), no paid run, no change outside this worktree, no amend or rewrite of a commit already
made, no bypass of a check. What step cal1 needs of the cloud is done by the operator, or by
Claude Code one command at a time on the operator's word.

### 2.3 The four stops

A stop says in a short message what was built, what was found, and what the Product Owner must
decide or look at. The next part starts on the Product Owner's word.

| Stop | After | What the Product Owner looks at |
|---|---|---|
| 1 | cal1 | What the trials found, in the cloud's small stack and on the local stack; the design's changes, if any; the count of the appointments still to come, and with it the last word on carrying them over (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 10.7) |
| 2 | cal9 | The journey of two Administrators who must not see each other, green: its page under `docs/journeys/`, read in simple words. Everything after it is built on this gate |
| 3 | cal12 | The API complete: its routes as merged into `docs/ARCHITECTURE.md` section 4. The last moment to change a route cheaply |
| 4 | cal16 | The whole, locally: the pages looked at with the Product Owner, the Italian to read, the release's list |

### 2.4 Decided by planning, within the design

The design left these to the plan. They are stated here so that the review can change them
before the start.

| # | Decision | Where it comes from |
|---|---|---|
| D1 | **Old routes and new ones do not live together.** No route is built twice. The back end is changed in place, in an order in which every route that exists keeps answering, with its tests, until the step that replaces it. The page follows when the API is complete | F1, F10: doubling 36 routes would double the template and the functions the local API must serve, for clients that do not exist: nothing is deployed before the release |
| D2 | **One calendar stands in for all, from cal3 to cal8.** The module `backend/src/lib/interimCalendar.ts` holds one fixed calendar identifier; a handler whose route does not name a calendar yet takes it from there. Step cal8 puts the calendar in every path and deletes the module; its check finds no use of it left | F2: it lets the keys change (cal3) and the roles change (cal6) while the paths stay, so each of the three changes is proved by the journeys that exist |
| D3 | **The person is named by identifier before the accounts change** (cal4, on today's pool), so that the step that changes the pool (cal6) has no stored username left to deal with | F3 |
| D4 | **The page stays behind the back end from cal4 to cal13.** A back-end step that changes a type of `shared/` changes with it the page's code that reads the type and its unit tests, to the least that compiles and passes. What a person sees is finished, and looked at, in cal13 to cal15. The page's journeys, `seed:local`, the walk and the smoke test are not run in between (F9) | D1 |
| D5 | **`shared/` grows first and is cleaned last.** Step cal2 adds the new names; a name of today is removed in the step that removes its last use; step cal16 checks that none of the names of the design's section 9.5 is left | F4 |
| D6 | **The new pool stands beside the old one in the template, and the old one is not touched by the release.** The release's change set adds the new pool, its app client and its group, and turns every function to them; the old pool, its app client, groups and first account stay as they are, unused. They are retired after the merge into `main`, in two deploys: its deletion protection off, then its resources removed (section 5, item R12) | F6: a pool with deletion protection cannot be removed by the deploy that stops using it, and until it is retired a way back exists |
| D7 | **Locally there is one pool**, the new kind, from step cal6: the emulator needs no old one, since the local tables are made new at each `local:up` | F7 |
| D8 | **The Italian is written in each step and read once**, at the release, with the list of section 7. The governing documents are merged step by step (decision K31): each step names the documents it changes | the brief; decision K31 |
| D9 | **The paid evaluation is run once, at the release.** Step cal12 writes its new requests; they are first played at the release's paid run (item R4), since the evaluation's command starts only with the real Claude (corrected at Stop 3) | the design's section 11.1 |
| D10 | **The steps are named `cal1` to `cal16`**, and the briefs `prompts/cal-c03-…` onwards, one per part or per step as needed | the letter `c` and a number already names the steps of `docs/CONVERSATIONAL_PLAN.md` |

---

## 3. What planning found

Read in the code on 2026-11-28, on the branch at `main`'s `491ca3c`.

- **F1. The size of the change.** 39 functions in `backend/template.yaml`, 36 with a route, each
  with its own role and log group; three without a route (the authorizer, the mailer, the
  invitation function). All 36 route handlers read the caller through `getClaims` of
  `backend/src/lib/auth.ts` and `resolveRole` of `shared/src/roles.ts`; 19 also call
  `requireGroup`; 22 call `backend/src/lib/calendarDb.ts`; 9 call Cognito. The design removes 4
  functions (`createUser`, `deleteUser`, `listUsers`, `updateUser`) and adds 13: **48 at the
  end.** Of the 79 unit test files of the back end, 69 name a `username` and 39 the groups.
- **F2. The keys of the table `calendar`.** `backend/src/lib/calendarDb.ts`, 1 353 lines, 25
  exported functions, is the only module that writes the table; the event's key is in
  `backend/src/lib/calendarEvents.ts`. The partition keys are module constants (`LOCK_KEY`,
  `SETTINGS_KEY`, `TYPE_PK`, `PATTERN_PK`, `OVERRIDE_PK`, `WINDOW_PK`, `APPT_PK`), with three
  written in line (`'APPT'` once, `APPTID#…` twice) and one helper (`deletedUserKey`); the keys
  and items are written out at about 20 call sites, and every query goes through one private
  function. So "every key gains its calendar" is one file and its tests, plus one parameter in
  the 22 handlers that call it. `backend/src/lib/mailDb.ts` (186 lines) has three keys;
  `backend/src/lib/assistantDb.ts` is keyed by the person and does not change its keys.
- **F3. Where a username lives.** In the token and the claims (`Claims { sub, username,
  groups }`); in 62 lines of `backend/src/lib/cognito.ts`, whose functions take a username; in
  the stored appointment, the stored actors (`{ username, role }`), the event and its
  `recipients`; in `shared/src` (`Appointment.username`, `Actor`, `BookBody.username`,
  `AppointmentsQuery.username`, `AppointmentConflict.username`, `MeResponse`, the bodies of the
  routes under `/users`); in the mailer's event and the Excel column; in seven files of the
  assistant's tools and in its instructions ("a User by the exact username"). In the new pool
  the token's `username` is the identifier itself (tried, the design's section 14.1).
- **F4. The contract.** The names of `shared/src` that go or change are listed in the design's
  section 9.5. Both packages import them, so a removal breaks the page's build: hence D4 and D5.
- **F5. The assistant.** 22 tools in `backend/src/assistant/tools/`, 9 for both roles and 13
  for the Administrator alone, each a file with its name, descriptions, roles and input. A tool
  builds a call with a path written in the tool (`/calendar…`, `/users`, `/me`,
  `/mail/calendar`) and `tools/event.ts` hands the route's handler an event with the caller's
  `sub`, `username` and role as a group. So a tool reaches a calendar only through its route's
  handler, and the calendar of a call is one more field of the tool's input and of its path.
  The instructions are `INSTRUCTIONS` of `backend/src/assistant/prompt.ts`.
- **F6. The pool in the template.** `UserPool`, `UserPoolClient`, `AdminGroup`, `UserGroup`,
  `AdminUser` (from the parameter `AdminUsername`) and its attachment. 13 functions receive
  `USER_POOL_ID`, the authorizer also the client's id, and their roles name the pool's ARN: 19
  references to the pool and 16 to its ARN. The page receives the app client's id from the
  stack's output `UserPoolClientId` at its release, never the pool's id
  (`frontend/scripts/deploy.sh`). `docs/RUNBOOK.md` section 2 tells the operator to answer "N"
  to a change set that removes or replaces `UserPool`, `CalendarTable` or `AdminUser`: with D6
  the release's change set does neither.
- **F7. The local stack.** `backend/scripts/local-seed.sh` makes the four tables, one pool with
  its client, the groups `admin` and `user`, the accounts `admin` and `alice`, and
  `backend/env.local.json`. `backend/docker/cognito-local-config.json` sets
  `UsernameAttributes` to none for every pool the emulator makes. The integration tests sign in
  through `signIn(username, password)` of `backend/tests/integration/setup.ts` and call
  `api(method, path, …)` with paths written in each test: 155 lines with `/calendar` in
  `calendar.test.ts`, 43 in `assistant.test.ts`, 14 in `mail.test.ts`, about 50 with `/users`.
- **F8. The page.** 11 services call 37 routes through `apiCall` of
  `frontend/src/services/api.ts`, each service writing its paths. The session is `{ username,
  role, … }`, the role resolved from the token's groups in `frontend/src/services/cognito.ts`
  (`no_role` when none). `frontend/src/views/shell.ts` holds the navigation: seven screens by
  hash (`#/week`, `#/appointments`, `#/settings`, `#/users`, `#/availability`, `#/me`,
  `#/password`), filtered by the session's role; about 20 files of `logic/` and `views/` read
  the role or the username. The texts: about 330 in English, 50 failure reasons, budgets on
  the navigation's links, the roles' words and some buttons. 70 unit and view test files, 52
  of them naming a `username`.
- **F9. The journeys, the walk, the smoke test.** Back end: 4 files, 51 blocks
  (`journeys.test.ts` 13 tests and `profiles`, `calendar.test.ts` 11, `assistant.test.ts` 23,
  `mail.test.ts` 3). Front end: 10 files, 22 blocks. `docs/journeys/` has 43 pages, 30 of the
  back end and 13 of the page: **every one changes its sign-in and its paths.**
  `docs/FRONTEND_WALK.md` has 240 checks in 18 sections, written for `alice` and `admin`.
  `backend/scripts/smoke.sh` has 66 checks (65 at the stage `on`), 70 lines with `/calendar`
  and 45 with `/users`. `frontend/scripts/seed-local.mjs` signs in as `admin` and `alice`.
- **F10. `sam local start-api` and new functions.** It has stalled before on the first request
  to a function added since the last start (`docs/MULTILANGUAGE_PLAN.md` finding F9). The steps
  that add functions are cal7 (six), cal9 (two) and cal11 (six, one without a route); cal6
  removes five, of which one comes back in cal7. Each of them measures the first request of the local API before and after,
  tells a stall from a slow start with `docker ps`, tries one restart, and stops at a second
  stall (section 6.3). **The base, measured in step cal1 with the 39 functions of today**: after
  a fresh `local:api` (build and start 8 to 13 s), the first request to `GET
  /calendar/settings`, which starts two containers, the authorizer's and the function's, took
  0.98 s, 0.65 s and 0.61 s in three starts.
- **F11. The lint rule of the gate.** The rules of `eslint.config.js` forbid imports; none
  demands a call. "A handler of a route that names a calendar calls the gate first" is a rule
  of its own, written as `scripts/eslint-doc-references.mjs` is, with its own test.
- **F12. One local stack on this machine**, whatever the folder: the ports are fixed and the
  Docker project has one name (`docs/MULTILANGUAGE_PLAN.md` finding F10). A part of this plan
  cannot run while another folder's stack is up.
- **F13. The emulator and the new pool** (tried on 2026-11-28, the design's section 14.1): it
  signs in by address, makes the identifier, refuses a second account for an address, keeps
  `locale`; it compares an address letter by letter, ignores the app client's write list,
  refuses a resend and has no global sign-out, as today.
- **F14. The texts.** The three objects of the design's section 11.6. A text added to a type of
  texts must exist in both languages or nothing compiles, so no step can add English alone.
  The page's keys, budgets and marked test language are checked by tests that exist.

---

## 4. The steps

Each step: what it builds, the files it touches, its tests, its journeys, its check (the short
one of section 6.2 unless more is said), the documents it merges into (the design's section
17), and an "As done" note, empty until the step is done. Sizes are those of section 3.

### Part A. The ground

### Step cal1 — The facts

- **Builds:** nothing of the application. Three sets of facts, and the design corrected by
  them.
  1. **The new pool, in AWS** (decision K32). A small template of its own, stack
     `shared-calendar-pool-trial` in `eu-north-1`: a pool made as the design's section 4.1 says
     (sign-in by e-mail address, case insensitive, no required attribute, sending through the
     domain's SES identity), its app client with `WriteAttributes: [locale]`, the group
     `superuser`, and an invitation function of a few lines that answers Cognito's two
     placeholders in a sentence. The operator deploys it, the facts below are tried with one
     person at the operator's own verified address, the operator deletes it. Each command on
     the operator's word.

     | Fact | How |
     |---|---|
     | The app client accepts a write list of `locale` alone | the stack is created |
     | The invitation function is called, its mail arrives, and what the placeholder for the username prints | the mail read by the operator |
     | The sign-in by address, also in capitals; the token's `username` and `sub` | a sign-in, the token's claims read without printing the token |
     | `GetUser` answers `locale`; the person's token writes `locale` and is refused on `email` and on `given_name` | three calls |
     | A second `AdminCreateUser` for the address is refused; `AdminGetUser` answers by address and by identifier | three calls |
     | A pool with deletion protection in a stack that is deleted | read in the stack's events when the operator deletes the trial: what the plan's item R12 will meet |
  2. **The local stack**: the time `local:api` takes to answer its first request today, the
     base of F10; a transaction of about 92 items (the removal's chunk of 30 appointments, three
     items each, with the lock and the link) against DynamoDB Local's limit.
  3. **The appointments still to come** in the cloud's calendar, counted by the operator with
     one read (a count, no item printed), for the design's section 10.7.
- **Files:** the trial's template and its few commands, in a folder of their own under
  `backend/scripts/`, removed again by this step once the answers are written; the design's
  sections 5.5, 14.1 and 22; this plan.
- **Tests:** none.
- **Check:** `npm run lint` (the references); `sam validate --lint` on the trial's template.
- **Documents:** `docs/MULTI_CALENDAR_ARCHITECTURE.md` alone.
- **Stop 1.**

**As done (step cal1).** Done on 2026-11-28 and 2026-11-29; every fact holds and no decision
of the design changes (its version 5, section 14.1, has each answer). **In AWS**, the stack
`shared-calendar-pool-trial`, seven resources, its change set read before it ran: the app
client's write list of `locale` alone is accepted; one person, made at an address of the
operator's verified at SES, got the invitation and its resend, worded by the function, from
the sender at the domain, with Cognito's placeholder for the username printing the e-mail
address; the sign-in works by the address and by the address in capitals, and the access
token's `username` and `sub` are both the made identifier; the person's token writes `locale`
and is refused on `email` and on `given_name`; a second account for the address is refused,
in capitals too; `AdminGetUser` answers by the address and by the identifier. Found beside
them: Cognito also signs in by the identifier, which is harmless. The stack's deletion failed
at the pool, as expected, after CloudFormation had deleted the app client, the group and the
function's permission; the operator had the protection turned off and the second deletion
removed everything: item R12 is written by it. The person, the pool and the stack are gone.
**Locally**: a transaction of 92 items (a chunk of 30 appointments, the lock, the link) is
written by DynamoDB Local and one of 101 is refused, so the chunk of 30 stands; the first
request's base is in finding F10. **The count**: 2 booked appointments still to come in the
cloud's calendar; at Stop 1 the Product Owner decided that nothing is carried over (the
design's section 10.7). **Differed from the plan**: the facts' script set a random permanent password for the
sign-ins and did not use the mail's temporary one, so that no password was typed or shown,
and the first sign-in through "choose your password" stays proved by the emulator alone until
the release; the stack's deploy went through a change set made first and executed after its
reading, not through `sam deploy`'s own question. The trial's folder,
`backend/scripts/pool-trial/`, is removed. No test, no file of the application. Step cal2
finds the invitation's sentence settled (the design's section 5.5) and nothing else new.

### Part B. The back end, up to the privacy gate

### Step cal2 — The contract, and the mails' and the assistant's new texts

- **Builds, in `shared/` only, adding and removing nothing that is in use (D5):** the calendar
  and the link (their types and `zod` schemas, the roles `superuser`, `admin`, `user`, the
  states of a link); the bodies and answers of the design's sections 9.1 to 9.3; the eight new
  error codes; the rule of a calendar's name; `MailTexts` gains the mailer's invitation and the
  closing mail, in both languages, with their functions; `AssistantTexts` gains what a
  proposal needs to name a calendar. The appointment's and the actor's new shapes come with
  step cal4, where they are used.
- **Files:** `shared/src/api.ts`, new files under `shared/src/calendar/` and `shared/src/`,
  `shared/src/mail/texts*.ts`, `shared/src/assistant/texts*.ts`, `shared/src/index.ts`.
- **Tests:** the schemas (each field's rule, strict bodies); the new texts in every language
  (no empty text, a function answers, plain text and HTML say the same).
- **Documents:** `shared/CLAUDE.md` (its folder map). Section 7 of this plan gains the Italian
  Claude Code is not sure of.

**As done (step cal2).** Done on 2026-11-29, in `shared/` alone; nothing in use was changed or
removed, and no other package's file was touched. New: `shared/src/calendar/calendars.ts` (the
link's roles `LINK_ROLES`, the three roles of a caller on a calendar `ACCESS_ROLES`, the states
of a link and of a calendar, `CalendarId` and its path, `CalendarName` with `calendarNameKey`,
`CALENDARS_LIMITS` with the name's 60 characters and the 20 invitations a day, the bodies of
`POST`, `PUT` and `DELETE /calendars…` and of an invitation, the answers of the design's
sections 9.1 and 9.3) and `shared/src/person.ts` (`PersonId`, `UpdateMeBody`,
`PersonResponse`). `ApiErrorCode` gains the eight codes. `MailTexts` gains
`waitingInvitation`, `closing` and the closing file's name, with `waitingInvitationMailText` and
`closingMailText`; `AssistantTexts` gains `inCalendar`, which puts the calendar's name before a
change's sentence. **Differed from the plan**: `Role` and `MeResponse` are left as they are,
since both are in use, and the new names stand beside them (`AccessRole`, `PersonResponse`)
until step cal6 turns the code to them; the closing mail's body, which the design does not
word, is two sentences written here; the closing file's name carries the date and not the
calendar's name, which may hold any character; the new kind of the assistant's line
"reading…" waits for step cal12, with its tool. 715 tests in `shared/` (42 new), 100 % lines.
Three Italian wordings in section 7. Step cal3 finds the names it needs: `CalendarId`.

### Step cal3 — Every key gains its calendar

- **Builds:** `backend/src/lib/calendarDb.ts` and `calendarEvents.ts`: one place that builds
  every key from a calendar identifier, and every exported function takes the identifier
  first; `backend/src/lib/mailDb.ts`: the daily mail's settings and mark by calendar.
  `backend/src/lib/interimCalendar.ts` (D2): the one identifier every handler passes for now.
  The 22 handlers that call `calendarDb.ts`, the mailer among them, and the two of the mail's
  settings pass it. No route, no answer and no permission changes.
- **Files:** the three modules, the new one, 24 handlers, the fixtures of their tests.
- **Tests:** the modules' unit tests on the new keys; two calendars in one table do not see
  each other's items, function by function.
- **Journeys:** none changes; `calendar.test.ts` and `mail.test.ts` are run whole, since they
  prove that nothing a client sees moved.
- **Documents:** `docs/ARCHITECTURE.md` sections 5.3 and 5.5 (the keys);
  `docs/SHARED_CALENDAR_SPEC.md` section 13.

**As done (step cal3).** Done on 2026-11-29. One function builds every partition key of a
calendar, `calendarPartition` of the new `backend/src/lib/calendarKeys.ts`
(`CAL#<calendarId>#<kind>`); `calendarDb.ts`, `calendarEvents.ts` and `mailDb.ts` take their
keys from it and write none themselves. Every exported function of `calendarDb.ts` that touches
the table takes the calendar's identifier first, `withCalendarLock` among them, so each calendar
has its own lock; `appointmentEvent` takes it too; in `mailDb.ts` the settings and the daily
mark take it, the person's count does not. `backend/src/lib/interimCalendar.ts` holds
`INTERIM_CALENDAR_ID`, twenty-six zeros, a ULID no calendar made by the API can get; the 24
handlers pass it (the mailer in seven calls). No route, answer, permission or template line
changed. **Differed from the plan**: the keys' one place is a module of its own and not a part
of `calendarDb.ts`, since `mailDb.ts` needs it too; the deleted-user marker, which the design's
section 10.1 removes, is still in use and so moved into its calendar
(`CAL#<calendarId>#DELETEDUSER#<sub>`) until step cal6 removes it; the items written before
this step are not read any more, which matters only to a local table (the journeys empty it)
and to nothing in the cloud, where nothing is carried over. New tests:
`tests/unit/lib/calendarKeys.test.ts` and `tests/unit/lib/calendarIsolation.test.ts`, which
calls each of the 26 functions that take a calendar for calendar A and for calendar B and finds
every partition touched to be the caller's own, and fails when a new such function is not in
its list. Back end 2146 unit tests, 100 % lines; `calendar.test.ts` (97) and `mail.test.ts`
(16) green, run whole, with only the keys they read in the tables changed, so no journey's page
changed but `docs/journeys/concepts.md`, which explains the prefix once. Merged:
`docs/ARCHITECTURE.md` v20 (sections 5.3 and 5.5), `docs/SHARED_CALENDAR_SPEC.md` v22
(section 13), `backend/CLAUDE.md`, `docs/FOLDER_STRUCTURE.md`. Step cal4 finds every function
of the library already asking for its calendar.

### Step cal4 — A person is named by their identifier

- **Builds (D3), on today's pool:** the appointment, the actors, the event and its recipients
  store and answer the person's identifier and no username (the design's sections 9.5 and
  10.1); a booking for a User and the list's filter take `userId`; an appointment answers
  `user: { userId, givenName, familyName }`, the names read in Cognito, `null` for an account
  that is gone ("former user"); `AppointmentConflict` carries `userId`; the Excel files' column
  `email` in the place of `username`, in both languages; the assistant's tools and fixed
  sentences name a person by first and last name, `book_appointment` takes a `userId` from
  `list_users`; the logs carry the identifier. The page's code that reads the changed types is
  brought to compile and its unit tests to pass (D4).
- **Files:** `shared/src/calendar/types.ts`, `schemas.ts`, `shared/src/api.ts`,
  `shared/src/mail/texts*.ts`, `shared/src/assistant/texts*.ts`; `calendarDb.ts`,
  `calendarRules.ts`, `calendarEvents.ts`, `cognito.ts`, `excel.ts`, `mailerEvent.ts`; the
  appointment handlers and `getCalendar`; seven files of the assistant's tools and `prompt.ts`;
  in the page `logic/booking.ts`, `week.model.ts`, `appointment.detail.ts`, `conflicts.ts`,
  `settings.model.ts`, their views and tests.
- **Tests:** each changed module; the names read once per answer and not once per appointment;
  an appointment of a deleted account.
- **Journeys:** `calendar.test.ts` (booking, listing, change, users, capacity),
  `assistant.test.ts` (the Administrator books for a User, reading), `mail.test.ts`; their
  pages.
- **Documents:** `docs/ARCHITECTURE.md` sections 4 and 5.3; `docs/SHARED_CALENDAR_SPEC.md`
  sections 10 and 11; `docs/CONVERSATIONAL_ARCHITECTURE.md` section 8.
- **From here to cal13 the page's journeys, `seed:local` and the smoke test are not run** (D4).

**As done (step cal4).** Done on 2026-11-29. Nothing stored and nothing answered names a person
by username: an appointment holds `userId` alone, an actor is `{ id, role }`, an event's
recipients are `{ userId, administrator }`, and the deleted-user marker holds no username. The
Administrator's answers carry `user` (first and last name read in Cognito with the new
`peopleBySub()`, one listing per answer, `null` for an account that is gone); a User's own
carry none. A booking for a User and the list's filter take `userId` (`plainUserBySub()`);
conflicts carry `userId`; `GET /users` answers each `userId`. The Excel file of the
Administrator has `E-mail`, `First name`, `Last name`; a User's own file has none of the
three. The assistant: the block about the person holds the role and the zone only;
`list_users` gives `{ userId, name }`; `book_appointment` and `list_appointments` take
`userId`; sentences and results name a person by first and last name, "a former user" when the
account is gone. The log lines of every handler carry `userId`, the caller's `sub`, where
`username` was. **The template changed**: the six functions that answer an appointment (the
view, the list, a booking, a cancel, a note, a change) got the pool's id and one read-only
permission on it, `ListUsersInGroup`; the booking function lost `AdminGetUser` and
`AdminListGroupsForUser`, and the confirming function `AdminListGroupsForUser`; `sam validate
--lint` green, and `scripts/local-seed.sh` gives the five new ones the pool.
**Differed from the plan**, or decided in the work:
- The names are read **before** the write in a booking, a cancel, a note and a change by the
  Administrator, so a failure of the directory stores nothing; the price is one listing also
  when the request is then refused.
- A booking's target in no group is `404 user_not_found`, where it was `409 target_not_user`:
  it is looked for among the members of the two groups.
- The list's filter by `userId` no longer reaches an earlier account of the same username; its
  appointments are answered with `user: null`.
- The Excel column is the address **beside** the two names, in the Administrator's file only;
  the design says "in the place of the username", and a User's file would only repeat their own.
- Still by username, until step cal6 removes them: the routes under `/users` and their
  `target` in the log, the Hello message and its log line, the mailer's event, the assistant's
  identity inside the core (not sent to Claude).
- The assistant's sentence for an account with neither a first nor a last name reads "a former
  user": the two names are required by the API, so only a hole in the directory gives it.
- A conflict told to Claude carries the `userId` and no name; Claude reads `list_users` to say
  whose it is.
- The page (D4): it compiles and its 3309 unit tests pass. It shows first and last names,
  "Former user", "Booked by the Administrator" without a name, "Last saved on" without a name,
  and conflicts without a name; the picker of a booking still lists usernames. Its two journey
  files were brought to compile and not run. `docs/FRONTEND_ARCHITECTURE.md`,
  `docs/FRONTEND_SERVICES.md` and `docs/FRONTEND_WALK.md` still describe the screens of
  `v3.1.0`: steps cal13 to cal15 rewrite them.
- The evaluation (`backend/tests/eval`) was brought in line by reading and not run. Its
  requests still call a User by username ("Book eval-bruno …") while `list_users` gives "Throw
  Away eval-bruno": to reword before the release's paid run.
- `backend/tests/unit/assistant/tools/recorded/routes.json` was changed by hand to the new
  answers, not recorded again from the local API.
Tests: shared 715, back end 2177, page 3309, 100 % lines each. Journeys, each file run whole:
`calendar.test.ts`, `assistant.test.ts`, `mail.test.ts`, `journeys.test.ts`. In the fake Claude
the mark `{{id:users:NAME}}` finds a User's identifier in the result of `list_users`, which the
six exchanges that book for a User ask first. Pages of the journeys changed: six of the
calendar's and the mail's, nine of the assistant's, and `docs/journeys/concepts.md`. Merged:
`docs/ARCHITECTURE.md` (v20's line; sections 4, 5.3, 5.5, 6, 11), `docs/SHARED_CALENDAR_SPEC.md`
v23, `docs/CONVERSATIONAL_ARCHITECTURE.md` v26, `docs/EMAIL_ARCHITECTURE.md` section 6.3,
`docs/COMMANDS.md` section 3.2, `backend/CLAUDE.md`. Section 7 gained six lines.

### Step cal5 — Calendars, links and the gate, in the library

- **Builds, with no route yet:** in `calendarDb.ts` the items of the design's section 10.2 (the
  calendar and its name, the link stored twice in one transaction, the person's lock and
  booked times) and their functions: create a calendar with its Administrator's pending link,
  read one, list all, write, accept, decline and delete a link, the links of a person, the
  links of a calendar. `backend/src/lib/access.ts`: `resolveAccess` as the design's section 8.1
  orders it. The lint rule of the gate and its test (F11), applied to no handler yet.
- **Files:** `calendarDb.ts`, `access.ts`, the rule under `scripts/`, `eslint.config.js`.
- **Tests:** every row of the design's section 8.1, the state `deleting`, a link of each state;
  the two items of a link never disagree, also when a transaction is refused; the uniqueness
  of a name without case.
- **Documents:** `docs/ARCHITECTURE.md` section 5.3 (the new items);
  `docs/FOLDER_STRUCTURE.md`; `backend/CLAUDE.md`.

**As done (step cal5).** Done on 2026-11-29. In `calendarDb.ts`: the calendar and its name,
the link stored twice, the person's lock, and `createCalendar`, `readCalendar`,
`listCalendars`, `readLink`, `linksOfCalendar`, `linksOfPerson`, `inviteUser`, `acceptLink`,
`declineLink`, `deleteLink`. The lock's code is one, taken by a calendar or by a person. Every
write of a link runs under its person's lock, reads the link inside the attempt, and (but the
creation) carries the condition that the calendar exists and is `active`; a refusal writes
nothing. `backend/src/lib/access.ts`: `resolveAccess` in the order of the design's section
8.1, answering the role with the calendar as stored, and `isSuperuser`. The lint rule
`local/calendar-gate` (`scripts/eslint-calendar-gate.mjs`): in a handler it is switched on for,
a function of `calendarDb.ts` or `mailDb.ts` is called only after `resolveAccess`, and the
interim calendar is not imported; `eslint.config.js` holds the list of such handlers,
`GATED_HANDLERS`, empty until step cal8. No route, no template line and no journey changed.
**Differed from the plan**, or decided in the work:
- The person's booked times (`PERSON#<personId>#BUSY`) are not written yet: they belong to the
  booking's transaction, which step cal9 changes. This step has the person's lock only.
- `deleteLink` refuses the Administrator's link in the library itself (decision K9), and an
  answer or a deletion on a calendar being deleted is refused as `calendar_not_found`.
- A calendar is not renamed and not deleted here: those are step cal11's.
- The rule reads one file: a handler calls the gate itself, never through a helper. It asks
  for a call of the gate before the first call that touches a calendar; that the handler stops
  on a `null` answer is for the journey of two Administrators to prove.
- `calendarIsolation.test.ts` now lets a function touch what belongs to no calendar (a
  person's partitions, the list of the calendars), and still refuses any partition of another
  calendar.
New tests: `calendarLinks.test.ts` and `access.test.ts`, against a table in memory whose
transactions are all or nothing (`tests/unit/lib/tableFake.ts`): every row of the design's
section 8.1, the state `deleting`, a link of each state, the two items of a link the same
after every write and every refusal, a name refused without case;
`tests/unit/lint/calendarGate.test.ts`, the rule on eleven small handlers. Back end 2236 unit
tests, 100 % lines. Merged: `docs/ARCHITECTURE.md` section 5.3, `docs/FOLDER_STRUCTURE.md`,
`backend/CLAUDE.md`.

### Step cal6 — The accounts: the new pool, the super-user, the roles from the links

The step that cannot be cut: once a person signs in at the new pool, no token carries the
groups `admin` and `user`, so the roles must come from the links in the same step.

- **Builds:**
  - **The template:** the new pool beside the old one (D6), as the design's section 4.1: its
    app client with the write list, the group `superuser`, the invitation function's permission
    for it. Every function's `USER_POOL_ID`, the authorizer's client and every role's ARN turn
    to it. The outputs name the new app client. The old pool's resources are left as they are.
  - **Locally (D7):** the emulator's configuration and `local-seed.sh` make one pool of the new
    kind, one super-user, two calendars with their Administrators and three people, one of
    them a User of both (the design's section 14.2), the accounts and the links written
    straight by the seed.
  - **The scripts:** `bootstrap-superuser` in the place of `bootstrap-admin`; `test-user`
    extended (the design's section 5.6).
  - **The code:** the authorizer and `Claims` pass the identifier and the groups; every
    handler asks `resolveAccess` for the interim calendar where it asks `resolveRole` and
    `requireGroup` today, a super-user counted as the Administrator and stored as
    `{ id, role: "superuser" }`; `cognito.ts` by identifier and by address. `POST /hello` as
    the design's section 11.4. The five routes under `/users`, their handlers and functions go; the resend of an
    invitation comes back in cal7 under its new path. `GET /me` answers the design's section 9.2.
  - **The page**, to the least (D4): the session without a role, the sign-in's field.
- **Files:** `backend/template.yaml`, `backend/docker/cognito-local-config.json`,
  `backend/scripts/local-seed.sh`, `bootstrap-admin.sh` renamed, `test-user.sh`, `cognito.mjs`,
  `target.sh`; `authorizer.ts`, `auth.ts`, `cognito.ts`, `hello.ts`, `getMe.ts`, 30 handlers
  for the one call; `backend/src/assistant/conversation.ts`, `prompt.ts`, `tools/event.ts`;
  `shared/src/roles.ts`, `user.ts`; `backend/tests/integration/setup.ts`.
- **Tests:** the authorizer against a token of the new kind; each handler's refusals by link
  (none, pending, `user`, `admin`, super-user); the handlers and tests of the removed routes
  deleted.
- **Journeys:** all four files of the back end change their sign-in (`setup.ts`: by address,
  the seeded people); `journeys.test.ts` loses the routes under `/users` and keeps the rest;
  every page of `docs/journeys/backend/` changes its sign-in. The four files are run, one at a
  time.
- **Check:** the short check; `sam validate --lint`; `npm run build -w backend`, the local API
  restarted, its first request timed (F10).
- **Documents:** `docs/ARCHITECTURE.md` sections 3 (replaced by the design's section 8), 5.1,
  5.2, 6.1 and 8; the root `CLAUDE.md` (the two hard rules of the design's section 8.2, the
  local accounts); `docs/COMMANDS.md`; `backend/CLAUDE.md`.

**As done (step cal6).** Done on 2026-11-29. **The template:** `PeoplePool`, `PeoplePoolClient`
and `SuperuserGroup` beside the old pool's five resources, which nothing uses any more; every
function's pool, the authorizer's client, every role's ARN, the invitation function's permission
and the two outputs turned to the new pool; the five functions of the routes under `/users`
gone with their roles and log groups; `ListCalendarUsersFunction` added. A function that asks
the gate reads the calendar table (`CalendarReadPolicy`), and one that names people reads one
account at a time (`AdminGetUser`): no role holds `ListUsersInGroup` any more. **Locally:**
the pool `local_people`, six people at `example.com` (a super-user, the Administrators `admin`
and `bruno`, the Users `alice` of both calendars, `carla` and `dario` of one each) and the
calendars "Studio Ada" and "Studio Bruno", the first with the interim identifier.
**The scripts:** `bootstrap-superuser`, `test-user <local|cloud> <email> <calendarId>`,
`mail:send` by address. **The code:** the authorizer passes `sub` and the groups;
`enterCalendar` of `backend/src/lib/access.ts` is the gate as a handler calls it, and the 18
calendar handlers, the three of the mail and five of the assistant's six call it for the interim
calendar; `cognito.ts` is `getPerson` and `peopleByIds`; `calendarPeople.ts` names a
calendar's Users; `POST /hello` and `GET /me` as the design's sections 11.4 and 9.2.
**Differed from the plan**, or decided in the work:
- **`GET /calendars/{calendarId}/users` is built here, not in cal7**: with `GET /users` gone,
  the assistant's `list_users` and the booking for a User need a list. It goes through the gate
  by its path, and the lint rule is on for it (`GATED_HANDLERS` holds its handler).
- **`Role` did not gain `superuser`** (the design's section 3 says it does). The calendar's
  rules keep the two roles they are written for; what a caller is, is `AccessRole`, and
  `calendarRole()` of `shared/` counts a super-user as the Administrator. A stored actor is
  `{ id, role }` with the three-valued role. The design's sentence wants this wording.
- **A booking's target** is a person with an accepted link of the role `user`, read in the
  table: otherwise `404 user_not_found`. `409 target_not_user` is answered by no route.
- **`DELETE /assistant/conversation` asks no gate**: it reads nothing of a calendar, and a
  person whose link is gone can still end their conversation. The design's section 8.1 names
  only `/me` and `POST /hello` as open; step cal8 puts the route under its calendar and
  behind the gate with the others.
- **`GET /me` and `POST /hello` answer `404 user_not_found`** for an account deleted while
  its token lives, which the design's sections 9.2 and 11.4 do not list.
- **An account always has an address**, so `409 no_email_address` and the mailer's outcome of
  that name are gone, and the assistant's refusal with them.
- **The daily mail** goes to the interim calendar's Administrator while their link is accepted;
  new outcomes `no_calendar` and `no_recipient`.
- **The removal of a User is not in this step**: `markUserDeleted` and the marker's check stay
  in the library, called by no handler, and the journey block of the deletion is gone until
  step cal9 brings it back as the removal from a calendar.
- **The page** reads its role from `GET /me` at the sign-in (`roleOf` of
  `frontend/src/services/person.role.ts`: the Administrator's for a super-user, else the role
  in the person's first calendar), about 200 lines of source. Its Users screen still calls the
  routes that are gone, and "My details" cannot be edited, until steps cal13 to cal15.
- **Left as they are, and not working until their step:** `smoke.sh` (the routes under
  `/users`, the account `admin`), the front end's journeys and `seed:local`, the paid
  evaluation's requests, which name Users in words written for usernames (its seed compiles and
  makes its people straight in the local stack). `README.md`, `docs/RUNBOOK.md` and the two
  front-end documents still describe usernames where the release's steps rewrite them.
- **Kept in `shared/`** though nothing uses them now: `resolveRole`, `MeResponse`, the six
  error codes of the routes that went (D5).
- **Cognito's invitation** in the new pool has the old pool's words but for "Sign in with";
  the design's section 5.5 text is step cal7's.
**The first request of the local API** (F10), 35 functions, three fresh starts, authorizer and
function both cold: 1.14 s, 0.80 s, 0.86 s (base 0.98, 0.65, 0.61). No stall.
**Checks:** typecheck, lint, unit tests (shared 716, back end 2197, front end 3327, 100 % lines);
`sam validate --lint`; the four journey files, one at a time: `calendar` 97 (a new block on
the gate, page `docs/journeys/backend/calendar-gate.md`), `assistant` 115, `mail` 19,
`journeys` 18 (a new block on a calendar's Users, page
`docs/journeys/backend/users-of-a-calendar.md`). In every journey a person of the second
calendar alone is answered `404 calendar_not_found` by the first. Merged:
`docs/ARCHITECTURE.md` (sections 2.1, 3, 4, 5.1 to 5.3, 6.1 to 6.5, 7, 8, 9, 11),
`docs/SHARED_CALENDAR_SPEC.md`, `docs/EMAIL_ARCHITECTURE.md`,
`docs/CONVERSATIONAL_ARCHITECTURE.md`, `docs/COMMANDS.md`, `docs/FOLDER_STRUCTURE.md`, the
root `CLAUDE.md`, `backend/CLAUDE.md`, `shared/CLAUDE.md`,
`docs/journeys/`.

### Step cal7 — The people of a calendar: invitations, details

- **Builds:** `PUT /me`; the invitation of a User, its resend, the list of a calendar's Users
  (the design's sections 5 and 9.3), on the interim calendar's path for now
  (`/calendars/{calendarId}/users…` is these routes' path from the start: they are new);
  accepting and declining (`POST /me/invitations/{calendarId}/accept`, `…/decline`), with
  `409 details_required`; the 20 invitations a calendar and day in the table `mail`; the
  mailer's kind `invitation`, in the recipient's language; Cognito's invitation reworded in
  `MailTexts.invitation` as cal1 found the placeholder to print. Six functions, each with
  its role (the design's section 12.2). The gate's lint rule applies to them.
- **Files:** six handlers, five of them new, `backend/template.yaml`, `mailDb.ts`, `mailerEvent.ts`,
  `mailer.ts`, `inviteMessage.ts`, `shared/src/mail/texts*.ts`.
- **Tests:** each handler; the same answer for an address with an account and one without,
  status and body; nothing of the address in a log line.
- **Journeys:** new, in `journeys.test.ts`: an invitation accepted and declined; a person
  invited by two calendars has one account; an invitation sent again; the day's limit. Their
  pages, by the project skill `explain-journey`.
- **Check:** the short check; `sam validate --lint`; the local API's first request (F10).
- **Documents:** `docs/ARCHITECTURE.md` sections 4, 6.3 and 7.1; `docs/EMAIL_ARCHITECTURE.md`
  (the note at its top).

**As done (step cal7).** Done on 2026-11-29. **Five new routes**, each a function with its
own role: `POST /calendars/{calendarId}/users` (`inviteUser`),
`POST /calendars/{calendarId}/users/{userId}/invitation` (`resendInvitation`), `PUT /me`
(`updateMe`), `POST /me/invitations/{calendarId}/accept` and `…/decline`. The list of a
calendar's Users was built in step cal6, so the functions added are five, not six. The first two
go through the gate by the calendar of their path and are in the lint rule's list; accepting and
declining ask no gate, since the caller is nothing on the calendar yet, and act only on the link
of the token's own identifier. **The library:** `cognito.ts` finds a person by address, makes an
invited account, has Cognito resend, writes the three details, and tells whether a person has
ever signed in; `lib/me.ts` builds the one answer of the routes under `/me`; `mailDb.ts`
counts a calendar's invitations of the day (`INVITES#<calendarId>` / local date, 20); the
mailer has the kind `invitation`, in the person's language, with the page's address
(`PAGE_ADDRESS`). **The words:** Cognito's invitation by the design's section 5.5, in both
languages and in the template's fallback, without the footer, which was untrue on it.
**Check:** typecheck and lint green; unit tests 716 (shared), 2343 (back end), 3327 (front end),
100 % lines; `sam validate --lint` green; `journeys.test.ts` green, 39 tests, 21 of them new in
four blocks, with the pages `docs/journeys/backend/invitation-answered.md`,
`invitation-two-calendars.md`, `invitation-sent-again.md`, `invitation-daily-limit.md`. No
answer told an Administrator whether an address had an account, and none held anything of
another calendar. **F10:** the first request with 40 functions took 0.85, 0.83 and 0.91 s
(1.14, 0.80 and 0.86 s before): no stall.

What differs from the plan and the design, or was decided in the step:

- **The order of an invitation.** The address is looked up and the link read before the
  invitation is counted (the design's section 5.1 counts first): the link is stored by the
  person's identifier, so the check of step 1 needs the look-up, and an address already invited
  costs nothing of the 20.
- **A person who declined may be invited again**, as the design's section 3.2 says; its section
  5.1, step 1, reads "no link to it yet" and should say "no pending or accepted link". Proposed
  for the design at Stop 2; the design is not changed here.
- **Declining deletes no account**: that is step cal9's, with leaving and removal. Until then
  the roles of accepting and declining hold no delete.
- **Roles beside the design's section 12.2:** accepting and declining also read the caller's
  account (`AdminGetUser`: the details' check and the answer); the three that write a link hold
  `CalendarBookPolicy`, the check in the transaction that the calendar is there;
  `resendInvitation` only reads the calendar table.
- **Answers the design does not list:** `400` for a path, `409 concurrent_update` on the
  person's lock, `404 user_not_found` for an account gone while its token lives. An invitation
  answers `{ userId, email, status }`, as the design's section 9.3.
- **An account made and no link**, when the write of the link fails after Cognito made the
  account: nothing is rolled back (the role cannot delete); a second invitation finds the
  account and sends the mailer's mail. Step cal9's deletion of accounts with no link may sweep
  this case: to decide there.
- **The mailer not started** after the link is written: `202` all the same and a warning in the
  log; the Administrator sends it again. A resend whose mail fails answers `500`, counted.
- **Locally** cognito-local sends no invitation and refuses a resend: the resend for an account
  that never signed in answers `500` on the local stack, so its `202` is proved by unit tests
  alone, and by the look in the cloud of step cal16.
- **The footer** "replies reach the Administrator" is still on the mailer's waiting invitation,
  where the Reply-To is the operator's: left for step cal10, which gives each mail its calendar.
- **Left stale:** `docs/EMAIL_ARCHITECTURE.md` section 10.1 shows the keys of the settings and of
  the daily mark without their calendar; `docs/ARCHITECTURE.md` section 9.3 and
  `docs/EMAIL_ARCHITECTURE.md` section 13.3 describe the smoke test on removed routes. Both go
  with step cal10 and with the smoke test's own step.

### Step cal8 — Every route under its calendar

- **Builds:** the 23 routes of the calendar and of e-mail move to the paths of the design's
  section 9.4; their handlers take the calendar from the path and go through the gate, and a
  calendar that is not the caller's answers `404 calendar_not_found` (decision K17). The lint
  rule applies to every handler of a route that names a calendar. The assistant's tools build
  their paths with the interim calendar until cal12, through one function of `tools/`.
  `backend/src/lib/interimCalendar.ts` is left to the tools and the mailer's daily run alone.
- **Files:** `backend/template.yaml` (the paths), 23 handlers, `tools/event.ts` or
  `tools/facts.ts`, `backend/tests/integration/setup.ts` (one function that builds a
  calendar's path).
- **Tests:** each handler: the path's calendar, `404` before anything else is read.
- **Journeys:** `calendar.test.ts`, `mail.test.ts` and `assistant.test.ts` on the new paths;
  their pages.
- **Documents:** `docs/ARCHITECTURE.md` section 4; `docs/SHARED_CALENDAR_SPEC.md` sections 4
  and 11 and its R-PERM-01.

**As done (step cal8).** Done on 2026-11-29. **The 23 routes** of the calendar and of e-mail
are under `/calendars/{calendarId}/…` in the template, by the design's section 9.4. Each of
their handlers reads the calendar of its path (`400 invalid_request` when it is no identifier),
asks the gate for it and answers `404 calendar_not_found` before anything else of the request
is read. **The lint rule** is on for the 26 handlers of a route under
`/calendars/{calendarId}`, and a unit test reads `backend/template.yaml` and fails when a
route that names a calendar has its handler outside the list. **The assistant:** every call of
a tool is built by `calendarCall` of `backend/src/assistant/tools/calendarPath.ts`, and the
five assistant handlers ask the gate for the calendar `assistantCalendar()` of the same file
gives. `backend/src/lib/interimCalendar.ts` is imported by that file and by the mailer, for its
daily run, alone. **Check:** typecheck and lint green; unit tests 716 (shared), 2507 (back
end), 3327 (front end), 100 % lines; `sam validate --lint` green; the four journey files green
on the new paths, each run alone: `journeys` 39, `calendar` 105, `mail` 24, `assistant` 115.
New pages: `docs/journeys/backend/calendar-two-calendars.md` and `mail-two-calendars.md`; the
other back-end pages quote the new paths.

What differs from the plan and the design, or was decided in the step:

- **A fault of the step, found and closed in it.** With the calendar in the path, a mail on
  demand asked on the second calendar passed the gate there and was then filled by the mailer
  with the appointments of the interim calendar. The mailer's event of the kinds `calendar`
  and `mine` now carries `calendarId`, and the mailer reads that calendar alone: this part of
  step cal10 ("the mail on demand for the calendar of the route") is done here. Unit tests and
  the journey of two calendars prove that the mail holds nothing of the other calendar. Left
  to cal10: the daily mail per calendar, the calendar's name in the subjects. Until then the
  daily settings of a calendar other than the first are stored and send nothing.
- **Decision D2 says this step deletes `interimCalendar.ts`; the step's own text leaves it to
  the tools and the daily run**, and so it is: it goes in cal10 (the mailer) and cal12 (the
  assistant). A person who is in the second calendar alone gets `404 calendar_not_found` from
  the assistant's routes until cal12.
- **`endConversation` asks no gate**, and stays so: the conversation is the person's and the
  route names no calendar (the design's section 11.1).
- **The mailer trusts its event** (`calendarId`, `sub`, `role`) as before: only the mail
  route's role and the operator can start it. Not changed.
- **An old path** answers, on the local stack, `403 "Missing Authentication Token"`, which is
  `sam local`'s answer for no route; in the cloud an HTTP API answers `404`. The smoke test of
  step cal16 must not copy the local answer.
- **Not on the new paths, as decision D4 says:** the page's services, `seed:local`, the smoke
  test, and the documents about them (`docs/FRONTEND_*.md`, `docs/RUNBOOK.md`,
  `docs/ARCHITECTURE.md` section 9.3). The evaluation's files are on the new paths and were
  not run.
- **Unit-test fixtures:** `accessFixtures.ts` gained a second calendar after the handlers'
  tests were written, so some fifteen test files carry their own copy of it. Left.
- **The diagrams of `docs/ARCHITECTURE.md` sections 6.6 to 6.8** did not parse (a `;` in
  their text, since they were written) and do not follow `.claude/rules/diagrams.md`. They
  parse now; they are redrawn in step cal9, which rewrites sections 6.7 and 6.8.

### Step cal9 — Busy elsewhere, leaving, and the privacy gate proved

- **Builds:** the person's lock and booked times in a booking, a change and a cancellation
  (the design's sections 10.3 and 10.4); `user_busy` over every calendar of the person, and
  `busyElsewhere` in a User's view; the removal of a User and `DELETE /me/calendars/{calendarId}`
  with the cancellation in chunks of 30 and the reason `user_removed`; the account with no
  link deleted (the design's section 4.4); the deleted-user marker and its check gone.
- **Files:** `calendarDb.ts`, `calendarRules.ts`, `bookAppointment.ts`, `changeAppointment.ts`,
  `cancelAppointment.ts`, `getCalendar.ts`, two new handlers, `backend/template.yaml`,
  `shared/src/calendar/types.ts`, `shared/src/mail/texts*.ts` (the reason's word).
- **Tests:** two bookings of one person in two calendars at once: exactly one; a link that goes
  between a booking's read and its write; a removal continued after a refused chunk.
- **Journeys:** **new, `two-administrators.test.ts`, the seven checks of the design's section
  12.3**, its list of routes read from `backend/template.yaml` so that a route added later is
  tested without anybody remembering; a User removed, a User leaving, the account gone. Their
  pages.
- **Check:** the short check; **every journey of the back end, one file at a time**: this is
  the gate everything else stands on.
- **Documents:** `docs/ARCHITECTURE.md` sections 5.3, 6.4, 6.7, 6.8 and 7;
  `docs/SHARED_CALENDAR_SPEC.md` sections 8, 10 and 13.
- **Stop 2.**

**As done (step cal9).** Done on 2026-11-29. **The person's lock and booked times:** every
appointment `booked` has one item `PERSON#<id>#BUSY`; a booking and a change take the
calendar's lock and the person's, check `user_busy` over the person's booked times in every
calendar, and end with the check of the person's link, in the place of the deleted-user
marker, which is gone. A booking is 7 items, a change 9, a cancellation 4. **The view** of a
User holds `busyElsewhere`, intervals and nothing else; the Administrator's holds an empty
list. **Two routes:** `DELETE /calendars/{calendarId}/users/{userId}` (`removeUser`, through
the gate) and `DELETE /me/calendars/{calendarId}` (`leaveCalendar`, on the caller's own link),
both by `removeUser` of the library: the link deleted in the first chunk, the appointments
not yet ended cancelled with the reason `user_removed` in chunks of 30 (at most 94 items the
first, 91 the later ones). **An account with no link** is ended by
`backend/src/lib/accountEnd.ts`: never a super-user's. **Check:** typecheck and lint green;
unit tests 717 (shared), 2639 (back end), 3327 (front end), 100 % lines; `sam validate --lint`
green; **every journey file of the back end green, each run alone:** `journeys` 47,
`calendar` 105, `mail` 24, `assistant` 115, `two-administrators` 10. New pages:
`docs/journeys/backend/two-administrators.md`, `user-removed.md`, `user-leaving.md`.
**F10:** the first request with 42 functions took 0.88, 0.77 and 0.64 s. One stall after a
restart in this step (every request hanging at the authorizer, with seven Lambda containers of
the earlier start still up); a clean restart with those containers removed cleared it, and it
did not come back.

**The seven checks of the design's section 12.3**, in `two-administrators.test.ts`:

1. The 33 routes under `/calendars/{calendarId}`, read from `backend/template.yaml`, called on
   B by A's Administrator, A's User and a person with a pending invitation to B: each answer
   is the 404 of a calendar that does not exist, in status, body and headers, with a good
   request and with a bad one, and B is unchanged. A route the test cannot build fails it.
2. An invitation of an address with an account and of one without: the same status, headers
   and body. The time the answer takes is not compared.
3. A's list of Users: the same fields for the person of two calendars and of one, nothing of B.
4. An identifier of B in a route of A: that route's own 404, equal to an unknown identifier's.
5. Busy in B seen from A: `busyElsewhere` in the User's view, nothing in the
   Administrator's, and `user_busy` byte for byte the body of a User busy in A.
6. Two bookings of one person in A and B sent together, six times, and a booking against a
   change, four times: always exactly one appointment. The loser answered `user_busy` every
   time. `sam local` runs two calls of one function one after the other, so the pair of
   bookings does not contest the locks there; the booking against the change does, and the
   unit tests play the race on the in-memory table.
7. **`GET /calendars` answers 403, and proves nothing yet:** the route is step cal11's, and
   the 403 is the local API's answer for a path with no route. The test and its page say so.
   The check becomes real in cal11.

What differs from the plan and the design, or was decided in the step:

- **Declining ends no account; the design's section 4.4 says it does.** A declined link stays,
  for the inviter to see (the design's section 3.2), so the person still has a link. Ending
  the account at the decline would also make the declined row vanish from the Administrator's
  list for a person of one calendar and stay for a person of two: a difference between them,
  which check 3 forbids. Built: an account is ended when the person has no link of any state,
  so at the removal of the declined link. **To decide at Stop 2**, with the design's wording.
- **Leaving answers `204`** when the account was ended, since nobody is left to describe; the
  design lists only `200`. Both routes remove a link of any state, so a person can also drop
  their own pending or declined invitation by leaving.
- **A removal continued:** with no link left but appointments of the person still to cancel,
  both routes go on and answer as a removal; with nothing left they answer their 404.
- **The end of the account is not atomic with the last link's removal** (the design's section
  4.4 accepts the order): a link written between the re-read under the person's lock and
  Cognito's deletion is left pointing at no account, and the Users' list leaves it out. An
  account whose ending failed after the removal stays, with a warning in the log, and nothing
  picks it up again. Both are for the operator's command of step cal11 or cal16 to sweep.
- **A User's slots leave out the times they are busy elsewhere**, in the API and not only on
  the page: a booking there would be refused anyway.
- **The first chunk of a removal is 94 items**, not the 92 of the design's section 10.3: two
  locks and both items of the link. It carries no check that the calendar is active.
- **Roles beside the design's section 12.2:** cancelling and changing gain the delete set (the
  booked time); the two new roles read the account's groups (`AdminListGroupsForUser`), so
  that a super-user's account is never ended; leaving also reads the caller's account.
- **`SKIP_GLOBAL_SIGN_OUT`** is back, for the local stack alone: cognito-local has no
  `AdminUserGlobalSignOut`. The sign-out is run by no journey; the look in the cloud of step
  cal16 must try it.
- **The booked time of an ended appointment stays** after a removal and after the account's
  end: a few small items per person, in the past, read by nothing.
- **Left behind on purpose (decision D4):** eleven pages under `docs/journeys/frontend/` still
  describe the deleted-user marker and link a section of `docs/journeys/concepts.md` that is
  gone; the page has no word for `user_removed` yet (it tells only `changed` from the rest).
- **The diagrams of `docs/ARCHITECTURE.md` sections 6.4 and 6.6 to 6.8** are redrawn by
  `.claude/rules/diagrams.md`.

**Stop 2, decided by the Product Owner on 2026-11-29.** (1) Declining ends no account: the
account goes when the declined link is removed. (2) Leaving answers `204` when the account was
ended. (3) The design's wordings corrected, sections 5.1 and 10.3, and with (1) and (2) its
sections 4.4 and 9.2: `docs/MULTI_CALENDAR_ARCHITECTURE.md` v6. (4) The Italian of the new
invitation, the four lines of section 7, approved as written. (5) The branch pushed, and part C
started, with the three permissions of section 2.2.

### Part C. The back end completed

### Step cal10 — E-mail per calendar

- **Builds:** the daily mail per calendar, to its Administrator, in their language: the hourly
  run reads the calendars, each one's settings and mark; the mail on demand for the calendar of
  the route, its kind by the caller's role on it; the calendar's name in the two subjects;
  `interimCalendar.ts` leaves the mailer.
- **Files:** `mailer.ts`, `mailerEvent.ts`, `mailDb.ts`, `sendCalendarMail.ts`, the two
  handlers of the mail's settings, `shared/src/mail/texts*.ts`.
- **Tests:** two calendars with different hours; a calendar whose Administrator has not
  accepted gets none; a failed calendar does not stop the others.
- **Journeys:** `mail.test.ts`, its three pages.
- **Documents:** `docs/ARCHITECTURE.md` section 5.5; `docs/EMAIL_ARCHITECTURE.md` (the note).

**As done (step cal10).** Done on 2026-11-29. **The daily run** reads the calendars and goes
through the active ones, one after the other, each with its own settings, mark and
Administrator, in the Administrator's language. A calendar that fails has its mark set
`failed` and does not stop the others; the run throws once all were tried, and the retry
sends only what failed. One log line per calendar and one for the run, never a calendar's
name. **The two subjects** name the calendar: `Calendar "Studio Ada": next 7 days and backup,
…` and `Calendar "Studio Ada", … to …`; a subject is made one line, since a name may hold a
line separator. **A mail on demand** for a calendar that is gone or being deleted is not sent
(`no_calendar`). `interimCalendar.ts` is used by the assistant alone. `mail:send` takes an
optional calendar and `mail:daily` runs them all. **Check:** typecheck and lint green; unit
tests 721 (shared), 2655 (back end), 3327 (front end), 100 % lines; journeys `mail` 28,
`journeys` 47, `assistant` 115, each run alone. `backend/template.yaml` not changed. Pages:
`mail-daily.md`, `mail-two-calendars.md`, `mail-mailer.md`, `mail-route.md` under
`docs/journeys/backend/`, four and not the plan's three: the last quoted the old subject.

What differs from the plan and the design, or is left open:

- **The mail on demand already read its calendar** since step cal8; this step added the name
  and the refusal for a calendar being deleted.
- **A known limit, open: the run's 30 seconds.** The calendars are gone through one after the
  other inside one run of the mailer, and every calendar starts at the same default hour, 7.
  By the code, some 30 small calendars or 4 to 5 large ones fit. On a time-out the calendar
  in flight stays `sending` until the next hour, and the ones not reached have no mark and
  lose the day's mail unless Lambda's retries fall in the same hour. Written in
  `docs/EMAIL_ARCHITECTURE.md` section 6.2. The ways out: a longer time limit, or one start
  of the mailer per calendar. **To decide before many calendars exist; at the latest at
  Stop 4.**
- **A calendar whose Administrator has not accepted** has its day's mark finished as sent: an
  acceptance later that day sends nothing late.
- **The closing mail's subject does not quote the name** as these two do; step cal11 aligns it.
- `docs/FRONTEND_WALK.md` still quotes the old subjects; it is rewritten with the page
  (decision D4).


### Step cal11 — A calendar's life

- **Builds:** `GET` and `POST /calendars`, `PUT` and `DELETE /calendars/{calendarId}`, the
  Administrator's invitation sent again; the state `deleting`; the mailer's kind `closing` with
  its Excel file, once per language among its recipients; the eraser, started by the mailer,
  able to start again, with its alarm (the design's sections 7 and 16). Six functions, the
  eraser without a route.
- **Files:** six handlers, `backend/template.yaml`, `calendarDb.ts`, `mailDb.ts`, `mailer.ts`,
  `excel.ts`.
- **Tests:** the eraser stopped half way and started again; nothing of the calendar left, in
  either table; a person whose last link went with it.
- **Journeys:** new: a calendar created, renamed, deleted, the closing mail read in the fake
  mail, the table empty of it. Its page.
- **Check:** the short check; `sam validate --lint`; the local API's first request (F10).
- **Documents:** `docs/ARCHITECTURE.md` sections 4, 6 (a new diagram, by
  `.claude/rules/diagrams.md`), 7.1 and 11; `docs/FOLDER_STRUCTURE.md`.

**As done (step cal11).** Done on 2026-11-29. **Five routes:** `GET` and `POST /calendars`
(a super-user), `PUT /calendars/{calendarId}` (its Administrator or a super-user), `DELETE
/calendars/{calendarId}` and `POST /calendars/{calendarId}/administrator/invitation` (a
super-user). **The deletion:** the route marks the calendar `deleting` and starts the mailer
with the kind `closing`; the mailer sends one file of every appointment to the Administrator,
if accepted, and to every super-user, once per language, marks the mail as sent on the
calendar's item and starts the **eraser**, a function with no route; a second `DELETE` sends
no second mail and starts the eraser again. The eraser deletes the calendar's items page by
page under the calendar's lock, in both tables, ends the account of each person whose last
link went, and can be stopped anywhere and started again. `EraserErrorsAlarm` watches it.
**Check:** typecheck and lint green; unit tests 723 (shared), 2908 (back end), 3327 (front
end), 100 % lines; `sam validate --lint` green; every journey file green, each run alone:
`calendar-life` 13 (new), `two-administrators` 10, `journeys` 47, `calendar` 105, `mail`
28, `assistant` 115. New page `docs/journeys/backend/calendar-life.md`. **F10:** the first
request with 48 functions took 0.78, 0.73 and 0.65 s; no stall. Locally a calendar was gone
about 2 s after its `202`.

**Check 7 of the two Administrators is real:** `GET` and `POST /calendars` answer an
Administrator `403 forbidden` by their handler, and the strangers' pass covers the three new
routes that name a calendar.

What differs from the plan and the design, or is left open:

- **A calendar being deleted answers 404 to a super-user too**, on every route but the
  `DELETE`; the design's section 7.2 says a super-user "sees the state" through the routes.
  Found: a super-user could otherwise still write into a calendar while it is erased. The
  state is seen in `GET /calendars`. Leaving such a calendar answers 404 as well. **The
  design's wording to correct at Stop 3.**
- **The eraser deletes more than the design's section 7.2 lists:** each booked appointment's
  time under its person (without it the person would stay busy for ever), the invitations'
  counts and the name's item.
- **Roles beyond the design's section 12.2:** the eraser also reads and updates items of the
  table `calendar` (the locks) and reads an account's groups; the mailer gains
  `ListUsersInGroup` (the design said it held it), `UpdateItem` on the table `calendar` for
  its mark, and its time limit is 60 s; renaming holds the delete set, for the old name.
- **Answers beside the design's section 9.1:** `409 concurrent_update` on create and rename;
  `400` for the body of the `DELETE`; `404 user_not_found` on the Administrator's invitation
  when the account is gone; a mailer that could not be started is still `201` or `202`, with
  a warning.
- **`GET /calendars`:** a calendar whose Administrator's link is already erased shows
  `{ email: '', status: 'declined' }`, for the moments of its erasing.
- **Open, small, for the operator's sweep or a later step:**
  - a name lost to another request between the check and the write of `POST /calendars`
    leaves the account just made with no link;
  - a closing run that fails after its mails and before its mark sends them again at the
    retry;
  - a calendar with no accepted Administrator and no super-user account cannot be closed:
    it stays `deleting`;
  - an account the eraser could not end stays, with the warning `account_not_ended`;
  - a super-user's own address can be given as a new calendar's Administrator; the
    invitation can never be accepted;
  - a new calendar has the daily mail on at 7: with its Administrator still pending, each
    day's run logs a warning.
- **Not tried locally:** Cognito's own invitation and its resend (cognito-local sends no
  mail), Lambda's retries of the eraser, its stop when out of time: unit tests only.
- **For step cal16:** `docs/RUNBOOK.md` needs the calendar left `deleting`, the warning
  `account_not_ended`, the closing mail's recipients in SES's sandbox, the six new functions.


### Step cal12 — The assistant over every calendar

- **Builds:** `list_my_calendars`; a required `calendarId` in the other 22 tools; the two lists
  of tools by what the person administers; the optional `calendarId` of a message; the
  instructions; a proposal that names the calendar of each change, in both languages, and may
  hold changes in several calendars (the design's section 11.1). `interimCalendar.ts` is
  deleted, and the check finds no use of it. The evaluation's new requests are written, some
  in Italian, and run against the fake Claude only (D9).
- **Files:** the 22 tools and one new, `tools/list.ts`, `tool.ts`, `event.ts`, `facts.ts`,
  `prompt.ts`, `exchange.ts`, `proposal.ts`, `confirm.ts`, `shared/src/assistant/*`, the
  evaluation's requests.
- **Tests:** a tool on a calendar that is not the person's answers as one that does not exist;
  an Administrator's tool on a calendar where the person is a User answers as a tool that
  does not exist; a proposal over two calendars, each change with its outcome.
- **Journeys:** `assistant.test.ts`, its 23 blocks on a calendar each, and new ones for the
  three points above; their pages.
- **Documents:** `docs/CONVERSATIONAL_ARCHITECTURE.md` sections 3, 4.2, 6, 7, 8, 9, 10 and 12.
- **Stop 3.**

**As done (step cal12).** Done on 2026-11-29. **23 tools:** `list_my_calendars`, first in
both lists, and a required `calendarId` in the other 22. **The lists offered:** the User's 10
to a person who administers no calendar, all 23 to the Administrator of at least one calendar
and to a super-user; what a call may do is decided by the calendar it names. A calendar that
is not the person's is answered to Claude as one that does not exist; an Administrator's tool
on a calendar where the person is a User is answered with the bytes of a tool that does not
exist. **The message's `calendarId`**, the calendar on screen: named to Claude when it is the
person's, dropped without a trace when it is not. **A proposal** names the calendar of each
change in the server's words (`In the calendar "Studio Ada": …`, `Nel calendario «Studio
Ada»: …`) and may hold changes in several calendars, each with its own outcome at Confirm.
**The instructions** gain a paragraph on the calendars. `backend/src/lib/interimCalendar.ts`
is deleted, and nothing in the code names it. **Check:** typecheck and lint green; unit tests
724 (shared), 3009 (back end), 3327 (front end), 100 % lines; `sam validate --lint` green
(a comment alone changed in the template); every journey file green, each run alone:
`assistant` 144 in 29 blocks, `journeys` 47, `calendar` 105, `mail` 28,
`two-administrators` 10, `calendar-life` 13. Six new pages under `docs/journeys/backend/`:
`assistant-my-calendars.md`, `assistant-other-calendar.md`, `assistant-two-roles.md`,
`assistant-two-calendars.md`, `assistant-busy-elsewhere.md`,
`assistant-calendar-on-screen.md`.

What differs from the plan and the design, or is left open:

- **The evaluation's requests are written and were not played (decision D9 cannot be kept
  as written):** the evaluation's command refuses to start unless the real Claude is wired,
  as it always did, so "against the fake Claude only" does not exist. 90 requests (46
  English, 42 Italian, 2 German), 21 of them new, with a new check, the wrong calendar
  chosen; held by typecheck, lint and their unit tests. Their seeding of three calendars has
  never run. **They are first played at the release's paid run.**
- **A person with no calendar may talk to the assistant** (it answered 404): they get the
  User's tools, an empty list of calendars, and "no such calendar" from every other tool.
  The design is silent.
- **The calendar on screen is in the application's line of each message**, not in the block
  about the person: the block is part of the conversation's mark and cannot change from one
  message to the next.
- **Becoming or ceasing to be an Administrator ends the conversation in progress**, since the
  tools offered are part of the mark. The design does not say so.
- **`book_appointment`'s `userId` is optional in the Administrator's schema**: a person of
  both roles has one schema for both calendars. An Administrator's booking that names nobody
  is refused before a proposal.
- **Busy elsewhere:** for a person's own booking the assistant is given the times and not the
  place, and reads the other calendars to say where; the design says it "may say where". An
  Administrator booking a User busy in a calendar the Administrator does not hold is shown a
  proposal and refused at Confirm with `user_busy`, no place named (decision K4).
- **The proposal's sentence starts with the calendar** where the design's example ends with
  it; the change's own sentence keeps its capital after the colon (section 7).
- **A super-user's `list_my_calendars` leaves out a calendar being deleted**: every tool on
  it would answer "no such calendar".
- Each step that names a calendar costs one more handler call, the person's links.
- **The page's assistant journey will fail until step cal13** (it expects a proposal without
  the calendar's name), as the page's other journeys do (decision D4).


**Stop 3, decided by the Product Owner on 2026-11-29**, and built before part D. (1) The
design's section 7.2 corrected: a calendar being deleted answers `404` to a super-user too
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` v7, with the roles and the lists as built). (2) The
evaluation's new requests are first played at the release's paid run: decision D9 corrected.
(3) **The daily mail is started once per calendar:** the hourly timer starts a new function
with no route, the daily mail's starter, which reads the calendars and starts the mailer for
each active one, ten at a time; the mailer's daily run is one calendar's. A calendar no
longer waits for, or fails with, another. (4) **Three gaps closed:** `POST /calendars` and
the invitation of a User end the account they made when the calendar or the link was then
not written; the closing mail remembers each person mailed and is not sent twice; a
super-user's address is refused as a new calendar's Administrator, `409
administrator_not_allowed`. (5) Pushed. **Check:** typecheck and lint green; unit tests 724
(shared), 3048 (back end), 3327 (front end), 100 % lines; `sam validate --lint` green; every
journey file green, each run alone: `mail` 30, `calendar-life` 15, `journeys` 47,
`two-administrators` 10, `assistant` 144, `calendar` 105. The starter's first local run:
its starts go in the background, both calendars' mails were there within a second.

What is left open by the fixes, known and small:

- Every active calendar's mailer is started every hour, 24 short runs a day each. With very
  many calendars at one hour the bounds become the account's concurrent Lambda runs, SES's
  sending rate and the tables' capacity: not measured
  (`docs/EMAIL_ARCHITECTURE.md` section 6.2).
- A start that fails in its hour, after Lambda's retries, loses that calendar's mail of the
  day; `DailyStarterErrorsAlarm` says so.
- An account ended because its calendar was not written has already had Cognito's
  invitation: the mail's temporary password opens nothing. In the same lost race a count of
  invitations of a calendar that never existed stays in the table `mail` until it expires.
- A super-user's address can still be invited as a User (one answer for every address, the
  design's section 5.4); the invitation cannot be accepted and stays until removed.
- Ten starts at once were not tried locally: the local table holds two calendars.

### Part D. The page, and the release prepared

### Step cal13 — The page inside a calendar

- **Builds:** the services on the new routes (`MeService`, every calendar and mail service
  with the calendar's identifier, `AssistantService` with the calendar on screen); the sign-in
  by e-mail address, lower-cased; the session without a role; the shell: the calendar in the
  address, the role from `GET /me` for the calendar chosen, the calendar's name in the header.
  With one calendar the person lands in it, and every screen of today works as today.
  `seed-local.mjs` on the new accounts and paths.
- **Files:** `frontend/src/services/*`, `views/shell.ts`, `login.view.ts`, the logic that reads
  the role, `frontend/scripts/seed-local.mjs`, `dev.mjs`, the texts.
- **Tests:** the services and the shell; the frame entered again on a change of language with
  the calendar kept.
- **Journeys:** every file of `frontend/tests/integration/` but the Users' and the profiles',
  on the new sign-in and paths; their pages. **From here the page's journeys run again.**
- **Check:** the short check; a look at each existing screen, as a User and as an
  Administrator, in both languages.
- **Documents:** `docs/FRONTEND_SERVICES.md`; `docs/FRONTEND_ARCHITECTURE.md` (the shell);
  `frontend/CLAUDE.md`; `.claude/rules/frontend-views.md`.

**As done (step cal13).** Done on 2026-11-29. **The services** of the calendar and of the
mail take the calendar's identifier and call `/calendars/{calendarId}/…`; the assistant's
sends the calendar on screen. **The sign-in** is by e-mail address, trimmed and in lower
case; **the session holds no role**. **The shell** keeps the calendar in the address,
`#/calendars/<calendarId>/<screen>`, asks `GET /me` once at each arrival and takes from it
the role in the calendar chosen and the calendar's name, shown in the header. A person of
one calendar lands in it; a person of several in the first by name, and reaches another by
its address until step cal14; a person with none, and a super-user, see the place
`#/calendars` with one sentence, which cal14 and cal15 make a screen. `seed:local` fills
both local calendars and can be run again. **Check:** typecheck and lint green; unit tests
724 (shared), 3048 (back end), 3295 (front end), 100 % lines. **The page's journeys run
again**, each file alone: `login.service` 9, `logout.service` 7, `journeys` 6,
`change-password` 5, `language` 8, `mail-settings` 3, `mail` 3, `calendar` 29,
`assistant` 20; skipped until step cal14, each with its comment: the invitation's block of
`login.service` (4), the Users created and deleted of `journeys` (8), `profiles` whole.
Eleven pages under `docs/journeys/frontend/` refreshed. **The look**, in a browser, as a
User of both calendars and as an Administrator, in English and Italian: every screen fine,
no error in the console; the calendar kept in the address through a change of language and
a reload; the time busy in the other calendar shaded and not offered.

What differs from the plan, or is left open:

- **The Users' list was moved in this step**, to the least: the look found that an
  Administrator who booked for a User, or opened the Users screen, was signed out without a
  word, the list asking a route that is gone. The list reads the calendar's Users; the
  screen's other buttons (create, send again, edit, delete, and the edit of "My details")
  send nothing and say "This cannot be done from this page yet." until step cal14.
- **A missing route signs a person out:** the page reads the API's 403 for a path with no
  route as a rejected session (`frontend/src/services/api.ts`). It was built so on
  purpose; with a page that may be behind its API it is a trap. **To decide at Stop 4**:
  clear the session only on a 401, or after a refresh has failed too.
- **The page's journeys need `DYNAMODB_PORT`**: they write their throw-away people straight
  in the local emulators, since a calendar sends 20 invitations a day. The root
  `CLAUDE.md`'s command says so.
- **The address's shape** is this step's choice; the design's section 13 does not fix it.
- **A super-user's header has no calendar's name** until step cal15 (`GET /me` gives a
  super-user no calendar).
- `GET /me` is asked once per arrival: a calendar the person is added to meanwhile shows at
  the next arrival.
- The project skill `explain-journey` was brought to the journeys as they are (its three
  files named a helper and the marker that are gone).
- **Seen, for step cal16:** the sentence "is set when the calendar is installed" of the
  time zone, in both languages, with several calendars; `docs/SHARED_CALENDAR_SPEC.md`
  sections 16.2 and 18.4 still show usernames; the first test of the page's calendar-view
  journey checks less than its name says.


### Step cal14 — The person's screens

- **Builds:** "Calendars" (the calendars with the role in each, the invitations with Accept and
  Decline, "Leave this calendar", the way back from a calendar); "Your details" at the first
  sign-in and whenever the details are missing; "My details" editable through `PUT /me`, the
  language as today; "Users": invite by address, the states, "Send again", "Remove"; the week's
  "you have another appointment"; "former user". Every text in both languages, the tight ones
  with a budget.
- **Files:** `frontend/index.html`, `style.css`, new and changed files of `logic/` and
  `views/`, `UsersService`, the texts.
- **Tests:** each screen by `docs/FRONTEND_ARCHITECTURE.md` section 8 and
  `.claude/rules/frontend-views.md`; the page's keys, the budgets, the marked test language.
- **Journeys:** the Users' and the profiles' files rewritten; new: a person with two calendars,
  an invitation accepted in the page. Their pages.
- **Check:** the short check; the look at the new and changed screens at both widths, in
  English, in Italian and in the padded test language.
- **Documents:** `docs/FRONTEND_SERVICES.md`; `docs/FRONTEND_ARCHITECTURE.md` (the screens,
  section 12.4); `docs/FRONTEND_WALK.md` (the checks of these screens).

**As done (step cal14).** Done on 2026-11-29. **"Calendars"** (`#/calendars`): the person's
calendars with the role in each and a way in, "Leave this calendar" for a User, the
invitations with Accept and Decline; the header inside a calendar leads back to it. A
leaving that ends the account signs the person out, and the sign-in says why. **"Your
details"** (`#/details`) stands before everything while a detail is missing. **"My details"**
is editable by everyone through `PUT /me`, and with "Password" is reached outside a calendar
too (`#/me`, `#/password`). **"Users":** invite by address with a last look, the three
states, "Send again", "Remove" with its two questions. **The week** says "you have another
appointment" on a time busy elsewhere; the cancel reason "User removed". **Who lands
where:** a missing detail first, then the address, then the landing: one calendar and no
invitation goes into it, everybody else to "Calendars". **Check:** typecheck and lint green;
unit tests 724 (shared), 3048 (back end), 3456 (front end), 100 % lines; the page's twelve
journey files green, each run alone, nothing skipped: `login.service` 13, `logout.service`
7, `journeys` 14, `change-password` 5, `language` 8, `mail-settings` 3, `mail` 3,
`calendar` 29, `assistant` 20, `profiles` 8, `two-calendars` 6 (new), `invitations` 8
(new). Pages: `invitation.md` and `profiles.md` rewritten, `users.md`, `two-calendars.md`
and `invitations-answered.md` new, under `docs/journeys/frontend/`. **The look**, in a
browser, in English, Italian and the padded language: every new and changed screen, no
English left in Italian, no error in the console.

What differs from the plan, or is left open:

- **The phone's width was looked at for real only for the header** (a headless browser at
  390 px); the other screens at an emulated width, since the Chrome window would not
  resize. **The header inside a calendar was too crowded there, and is fixed:** two rows at
  a phone's width. The whole walk at a real phone's width is step cal16's and the
  release's.
- **A full run of the page's journeys spends 5 of the first local calendar's 20
  invitations of the day and 2 of the second's.** Three or four full runs in a day meet the
  limit; a restart of the local stack clears the count.
- **A person whose only link is a declined one** reads "You have no calendar yet." and has
  no way to drop that link; the inviter can. **To look at with the Product Owner at
  Stop 4.**
- **Signing out keeps the address**, so a person who signed out on "Calendars" and signs in
  again lands there even with one calendar. Harmless; to look at at Stop 4.
- The invitation's date is not shown on "Calendars" or "Users": outside a calendar there is
  no time zone to read it in.
- The gate "Your details" replaces the address, so a link deep into a calendar is lost once
  the details are saved.
- **The design's section 5.1, two lines to correct at Stop 4:** its step 6 gives the `202`
  body without `userId`, which the code and its section 9.3 have; and it counts the
  invitation before the look-up of the address, the handler after.
- Locally "Send again" for a person who never signed in answers the general failure:
  cognito-local cannot resend (`docs/COMMANDS.md`).
- **For step cal16 (decision D5):** `shared/src/user.ts` still exports names the page no
  longer uses.


### Step cal15 — The super-user's screens

- **Builds:** "All calendars": the list, "New calendar", "Delete" with the name typed and the
  sentence that the Users are not told, a calendar being deleted; a super-user inside a
  calendar sees its Administrator's screens; `CalendarsService`. The assistant's panel on the
  "Calendars" screen.
- **Files, tests, check:** as cal14, for these screens.
- **Journeys:** new: a calendar created and deleted from the page. Its page.
- **Documents:** as cal14; `docs/FRONTEND_WALK.md` gains the walk as a super-user.

**As done (step cal15).** Done on 2026-11-29. **"All calendars"**, a super-user's screen at
`#/calendars`: the list (the name, the Administrator's address and the state of their
invitation, the number of Users), a way into each, "New calendar" with a last look, "Send
again" while the Administrator is pending, "Rename", "Delete" with the name typed and the
sentence that the Users are not told and a last backup is e-mailed; a calendar being
deleted is shown as such and offers "Delete again" alone. **`CalendarsService`**, on the five
routes. **A super-user inside a calendar** sees its Administrator's screens, with the
calendar's name in the header and the role "Super-user". **The assistant's panel** is on
"Calendars", "My details" and "Password" outside a calendar, for everyone, and sends no
calendar. **Check:** typecheck and lint green; unit tests 724 (shared), 3048 (back end),
3649 (front end), 100 % lines; the new journey `calendars` 10, and the page's other twelve
files green, each run alone. New page `docs/journeys/frontend/calendars.md`;
`docs/FRONTEND_WALK.md` gains the walk as a super-user (its section 20). **The look**, in a
headless browser at 1280 and 390 px, in English, Italian and the padded language: every
screen and dialog of the step fine, no English left in Italian.

What differs from the plan, or was decided in the step:

- **The rename is in two places**, the design being silent: on "All calendars", and a part
  "Calendar name" at the end of "Settings", for the Administrator and the super-user.
- **A `DELETE` of the page may carry a body** (the calendar's name typed): the page's rule
  that only a `POST`, a `PUT` or a `PATCH` did is corrected in
  `docs/FRONTEND_SERVICES.md`. **To check at the release** that the page's address in the
  cloud passes such a body on.
- **Found by the look and fixed:** the last-look dialog kept its title over the answer, here
  and in the Users' invitation; the header outside a calendar broke a long address in the
  middle at a phone's width, so the two rows of step cal14 hold on every screen.
- **The assistant's refusals outside a calendar** are worded for an Administrator when the
  person administers a calendar or is a super-user, else for a User: no calendar is known
  there.
- **Locally the Administrator's invitation sent again fails** for a person who never signed
  in (cognito-local cannot resend); the journey asserts that, then gives the person a
  password and sends it again with success.
- Two reads of `GET /calendars` at a super-user's sign-in, one by the shell and one by the
  screen: harmless.
- The page's names for the Administrator of a row say `keeper`: the shell's test refuses the
  word `admin` in the page.
- **For Stop 4:** in Italian a row reads "Amministratore: … (ha accettato)", and the state of
  a calendar being deleted has two wordings, "in eliminazione" and "è in corso di
  eliminazione" (section 7).


### Step cal16 — The release prepared

- **Builds:**
  - **No migration script** (the Product Owner, 2026-11-29, while this step was built): the
    release starts clean, and the first calendar's set-up is made again by hand (the
    design's section 10.7, as corrected).
  - **The smoke test** on the new routes, with two throw-away calendars and the checks 1, 2
    and 5 of the design's section 12.3, removing everything it made, the calendars through
    the eraser.
  - **`shared/` cleaned (D5):** no name of the design's section 9.5 left.
  - **`docs/FRONTEND_WALK.md`** whole, for a super-user, an Administrator and a User of two
    calendars; **`docs/RUNBOOK.md`**: the release's order (section 5 of this plan), a
    super-user's removal, a deletion stuck, sections 3.3 and 3.4 on the new pool;
    `README.md`; the root `CLAUDE.md` checked against its own last section.
  - **The Italian to read**, as one list: section 7 and every new text beside its English.
- **Check:** the short check; `bash -n` and a local run of the
  smoke test (`npm run smoke -w backend -- local`).
- **Documents:** those above; `docs/MULTI_CALENDAR_SEQUENCE.md`.
- **Stop 4.**

**As done (step cal16).** Built as planned but for the migration, with what follows.

- **No migration.** The Product Owner's word during the step: nothing is migrated, the release
  starts clean. The script begun for it, its tests and its command are removed;
  `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 10.7 says so (v8), and step R8 below makes the
  super-user and the first calendar by hand. The items of the old layout stay in the cloud's
  tables, unread; they hold personal data and nothing deletes them: a decision for Stop 4.
- **The smoke test** (`backend/scripts/smoke.sh`) is rewritten: two throw-away calendars made
  by the super-user, checks 1, 2 and 5 of `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12.3,
  the calendar's routes under their new addresses, and the deletion of both calendars through
  the eraser at the end. Locally: 87 lines, 85 PASS, 2 SKIP (what the emulators cannot do),
  nothing left behind. It has never run against the cloud. Its check of the assistant is weak
  locally: the fake Claude's scripted answer names the seeded calendar.
- **`shared/` cleaned**: the username, the old bodies and answers of the users' routes, six
  error codes no route answers and `resolveRole` are gone, with their tests.
- **Two faults of the scripts, found while writing the runbook and fixed**:
  `frontend/scripts/deploy.sh` asked `GET /api/calendar` for its 401, a route that is gone
  (it asks `/api/me`); `backend/scripts/target.sh` required the stack's parameter
  `AdminUsername`, which no script used (it no longer reads it).
- **Documents**: `docs/FRONTEND_WALK.md` rewritten whole (283 checks, written from the code,
  the texts and the journeys' pages, not walked); `README.md`; `docs/RUNBOOK.md` (the smoke
  test, the release of section 5 as the operator's steps in its section 2.5, the day-to-day of
  several calendars in its section 7); `docs/MULTI_CALENDAR_SEQUENCE.md`;
  `docs/ARCHITECTURE.md` (the overview's diagram and section 9.3), `docs/SHARED_CALENDAR_SPEC.md`
  (v27), `docs/COMMANDS.md`, `docs/CUSTOM_DOMAIN.md`, `docs/FRONTEND_ARCHITECTURE.md`; and the
  new `docs/MULTI_CALENDAR_ITALIAN.md`, the 100 texts this work added or changed, English
  beside Italian, with the doubts of section 7 under each group, for the Product Owner's reading.
  The root `CLAUDE.md` does not name that list: it serves one reading, not every session.
- **The local API stalled once** during the step's last smoke run (a request without an answer
  after a restart); a clean restart, the run's two calendars deleted through the API, and the
  run again was green.
- **What the release needs that is not built or not tried**, in full in `docs/RUNBOOK.md`
  sections 2.5 and 5.3: the smoke test in the cloud; the sign-out everywhere on the new pool;
  the paid evaluation (90 requests, 21 of them and their seeding never played); a `DELETE` with
  a body through the page's address in the cloud; the way back to `v3.1.0`, never tried, which
  the new pool's deletion protection blocks as a plain deploy; who deletes the old items and
  when; the daily mail in Italian; an invitation to an address SES has not verified, in the
  sandbox; every super-user's address verified at SES, or a closing run fails and the calendar
  stays in deletion; the eraser's retries, covered by unit tests only; the whole walk at a
  phone's width; an Administrator who lost the password has no way back in; a missing route
  signs a person out of the page, a trap between steps R6 and R7. R6's change set will show one
  replacement to expect, `InviteMessagePermission`, and fourteen new functions, not thirteen.

**Stop 4, decided by the Product Owner on 2026-11-30.** The pages looked at on the local
stack, the Italian of `docs/MULTI_CALENDAR_ITALIAN.md` read and the release's list in
`docs/RUNBOOK.md` read: all three accepted. (1) The items of the old layout are deleted at the
release, once the new code is checked (R10a). (2) No way back to `v3.1.0` is prepared: a fault
is fixed forward. (3) The paid evaluation is played once, before the API is deployed (R4).
(4) A person who forgot their password gets back in by themselves: "Forgot your password?" on
the sign-in screen, at Cognito, built before the release with the fewest tests. (5) A missing
route does not sign a person out in the cloud, where API Gateway answers it 404; only the local
emulator answers it as it answers a refused token. Nothing is changed. (6) A declined
invitation stays on "Calendars" and the Administrator removes the person: a known limit of this
release.

---

## 5. The release

Each item on the Product Owner's word, in this order. A brief of its own is written at Stop 4.

| # | Item | Notes |
|---|---|---|
| R1 | `main` merged into the branch once more, if it moved | Part B of step m10 of `docs/EMAIL_PLAN.md`, a fix of a release |
| R2 | The full regression | The root `verify`, every journey of both packages, `docs/FRONTEND_WALK.md` in both languages, the smoke test locally |
| R3 | The Italian read by the Product Owner | Section 7 and the list of cal16 |
| R4 | The paid evaluation, once, before the API is deployed | The last run, 69 requests, cost 52.96 US cents; this one has 90, about 70 US cents by that measure. Its wrong calendars read by hand; what fails is fixed, and a second run is asked for first |
| R5 | The people told, the last Excel backup in hand, the appointments still to come noted | The operator, outside the system |
| R6 | The API deployed from this branch | The change set read with `aws cloudformation describe-change-set` (`docs/RUNBOOK.md` section 3.4): the new pool, its client and group **added**; the old pool **not removed, not replaced** (D6); the table `calendar` not replaced; four functions removed, thirteen added. From this moment the old page no longer works |
| R7 | The page deployed | Right after R6, in a quiet hour: the time between the two is the release's only gap |
| R8 | The super-user and the first calendar | `bootstrap-superuser`; the first calendar created in the page, its Administrator at a verified address. **Nothing is migrated** (the design's section 10.7): the Administrator makes the set-up again by hand, the types, the weekly patterns, the settings, the daily mail |
| R9 | The facts of the new pool checked again, the smoke test, the logs read | The design's section 14.1; every log group searched for `level` `error` |
| R10 | The operator's look | Two Administrators and one person linked to both, at verified addresses: the invitations, the two calendars, busy elsewhere, the closing mail of a throw-away calendar |
| R10a | The items of the old layout deleted from the tables | Once R9 and R10 are good, and not before: the items the new code never reads, which hold personal data (the design's section 10.7). By a command of the operator's, written and tried on the local stack in the release's brief; it deletes by the old keys only and says how many items it found before it deletes |
| R11 | The record in `docs/RUNBOOK.md` section 5, the tag `v4.0.0`, the branch merged into `main` | `docs/MULTI_CALENDAR_SEQUENCE.md` closed |
| R12 | The old pool retired, from `main` | Two deploys: its deletion protection off, then its resources and the parameter `AdminUsername` removed. No way back is kept (below), so it follows R11 when the operator chooses. What step cal1 showed: a deploy that removes a pool whose protection is on deletes what hangs on the pool first (its app client, its groups, its permissions), then fails at the pool and leaves it, so one deploy would leave the stack half changed. The protection is turned off in the template, never with `aws cognito-idp update-user-pool`, which sets every setting it does not name back to its default; and the first deploy's change set must show the pool "Modify", not "Replace" |

**No way back.** The Product Owner's decision at Stop 4: what goes wrong after R6 is fixed in
this code and deployed again. `v3.1.0` is not deployed again: its template does not know the
new pool, whose deletion protection stops the deploy, and after R10a its data is gone.

**What the release does about the rest:**

- **Part B of step m10 of `docs/EMAIL_PLAN.md`**, if still open: it stays owed, from the merged
  `main`. Its "create again the Users" becomes the Administrators' invitations in the new pool;
  its other items stand.
- **The mailer's right on every identity** stays until part B, and the root `CLAUDE.md` keeps
  saying so.
- **The real Users** are invited when AWS grants production access (the design's section 18).
- **The branches `gdpr` and `whatsapp`** merge the new `main` in their own sessions; the GDPR
  work is given the design (its section 12.4).
- **The daily mail in Italian**, owed on `main` (`docs/RUNBOOK.md` section 5.12), is seen at
  R10 at the latest.

**As done (the release, 2026-11-30)**, by the brief `prompts/15-multi-calendar/cal-c05-release-v4.md`, every
item on the Product Owner's word; the record is `docs/RUNBOOK.md` section 5.13.

- **R1 to R3** (`6015d2f`): `main` had not moved; the full regression green; the walk of
  `docs/FRONTEND_WALK.md` whole, at both widths and in both languages, the page needing no fix;
  the four Italian doubts settled; the command of R10a, `old-items`, written and tried locally.
- **R4** (`8540b88`): 85 of 90, then 89 of 90 with no wrong calendar after two sentences of the
  instructions and three requests were corrected; no answer held anything of another
  calendar. **1.99 US dollars**, two whole runs, against the 70 cents foreseen.
- **R5 to R7**: 1 booked appointment still to come, in the operator's Excel backup. The change
  set as `docs/RUNBOOK.md` section 2.5 foresaw but for **25 replacements of permissions**, not
  one: the routes' permissions name their path, and every moved path is a new permission (no
  data held; section 2.5 corrected). The page's checks failed on the operator's network for a
  moment and passed from another shell.
- **R8 to R10**: the super-user and the first calendar by hand; the pool's facts read; the smoke
  test in the cloud, 86 PASS; no error or warning in the logs; the operator's look all yes,
  the daily mail in Italian received at the next hour.
- **R10a**: 316 old items deleted to `total 0`.
- **Nothing was fixed forward.** R11 (the tag and the merge) closes the release.
- **R12**, the same day from `main`: deploy 1 (`62fcf6d`) the old pool's protection off, one
  change; deploy 2 (`37238a4`) its six resources and the parameter `AdminUsername` removed,
  nothing else; the smoke test 86 PASS after it. Two `verify` runs failed before the second
  deploy, on the local stack, not on the code: a journey that fails on a second run in the same
  tables, and the local API's stall (both in `docs/RUNBOOK.md` section 5.3). **The plan is
  finished.**

---

## 6. The rules of the run

### 6.1 The order, and what is done after each step

The steps in their order. After each step, in this order:

1. The step's check (section 6.2), green.
2. The "As done" note written in this plan: what was built, what differed from the plan and
   why, the numbers (tests, the journeys run), what the next step finds ready. A paragraph.
   The plan's version line gains the step.
3. New lines in the lists of sections 7 and 8, if any.
4. The documents the step names, merged.
5. `git status` read: only the step's files. Then **one commit**, with the note inside it, its
   message starting "Step cal5 of docs/MULTI_CALENDAR_PLAN.md:" and saying in plain words what
   the step built.
6. The next step, or the stop.

### 6.2 A step's check

- `npm run typecheck`, `npm run lint`, `npm run test:unit`, at the root, all green, 100 % line
  coverage kept where it is enforced. A step that changes `backend/template.yaml` adds
  `sam validate --lint` in `backend/`, which reads the file only.
- **Only the journeys the step adds or changes**, run alone, one package at a time; where a
  step says "run whole", the whole file. After `npm run build -w backend`, `local:api` and
  `local:lambda` are restarted. A journey's page under `docs/journeys/` changes in the same
  commit.
- **The look at the screens the step changes** (cal13 to cal15), in a real browser driven by
  Claude Code, at 1280 × 800 and at 390 × 844, in English, in Italian and, for a new or
  changed screen, in the padded test language. A tight place is settled by rule 3 of decision
  L16 (`docs/MULTILANGUAGE_ARCHITECTURE.md` section 6.3); what cannot be settled that way goes
  into the list of section 8.
- No root `verify`, no whole walk, no smoke test in the cloud: those are the release's.

### 6.3 Where the work stops and asks

At the four stops of section 2.3, and here. A stop says plainly what was found, what was tried
and what the Product Owner must decide; nothing half done is committed.

1. A fact turns out false, or anything else proves the design wrong: what was found, and the
   document's change proposed.
2. A step's check cannot be made green without bending a rule of the project: a hard rule of
   the root `CLAUDE.md`, the 100 % coverage, the comment rule, the layout rule L16.
3. Anything in the cloud or that costs money, outside step cal1's list.
4. The local API stalls twice on the same request (F10), or the stack cannot be brought back
   by one `local:down`, `local:up`, `local:api`, `local:lambda`.
5. Another folder's local stack is found up (F12): it is not this plan's to stop.
6. A check of the privacy gate fails in a way that is not a mistake of the step itself: a
   route that answers something of another calendar is never worked around.
7. A decision Claude Code is not comfortable taking alone. A doubt on an Italian wording is
   not one of these (section 7), nor is a doubt on a screen that L16's rule 3 settles.

### 6.4 A session that starts in the middle

1. Read sections 2.2, 2.3, 6 and the note of the last step done.
2. Find where the work stands: the first step of section 4 whose "As done" note is empty, and
   `git log --oneline` for the last commit that names a step. The two must agree.
3. `git status`. A clean tree: start that step, unless the last step done ends a part: then
   the stop is owed first. A tree with changes: the step was interrupted. Read the diff
   against the step's description; go on from it when it is understood; otherwise stop and
   ask. Never throw the changes away unasked.
4. Check the local stack before using it (`docker ps`, the ports 3000 and 3001): whose it is
   (F12) and whether it answers.
5. Run the short check before changing anything: the branch must be green at a step's start.

### 6.5 To undo a step

`git revert <the step's commit>`: each commit holds one step, its tests, its documents and its
note. A step can be reverted alone while no later commit stands on it, which in this plan
means the last step done: the steps of parts B and C build on each other in their order.
Nothing is ever reset or amended.

---

## 7. The Italian wordings to review

Each line: the text's key, the English, the Italian written, the doubt.

| Key | English | Italian | The doubt |
|---|---|---|---|
| `MailTexts.waitingInvitation`, subject | An invitation is waiting for you | Un invito la sta aspettando | Or "C'è un invito per lei": the first is closer, the second plainer |
| `MailTexts.closing`, second paragraph, one appointment | Attached: {file}, the last backup: its 1 appointment, booked and cancelled. | In allegato: {file}, l'ultima copia di sicurezza: il suo appuntamento, prenotato o annullato. | "il suo" reads as the calendar's and could be read as the reader's; the plural, "i suoi 12 appuntamenti, prenotati e annullati", has the same doubt |
| `AssistantTexts.inCalendar` | In the calendar "{name}": {change} | Nel calendario «{name}»: {change} | The change's sentence starts with a capital after the colon ("Nel calendario «Studio»: Prenotare…"), in both languages |
| `AssistantTexts`, the appointment of an account that is gone | the appointment of a former user | l'appuntamento di un ex utente | In the assistant's sentence of a cancel, a move or a note; "ex utente" is common but informal, "un utente non più presente" is longer and plainer |
| `appointment.formerUser` (the page) | Former user | Ex utente | The same doubt, as a label in the week and in an appointment's detail |
| `appointment.unnamedUser` (the page) | User without a name | Utente senza nome | Shown when the account has no first and last name; or "Utente senza nominativo" |
| `appointment.bookedByAdmin` (the page) | Booked by the Administrator on {when} | Prenotato dall’Amministratore il {when} | It no longer names which Administrator; with several Administrators (step cal13) the sentence may want the name |
| `settings.lastSaved` (the page) | Last saved on {when} | Salvate l’ultima volta il {when} | "Salvate" agrees with "le impostazioni"; or "Ultimo salvataggio il {when}" |
| `MailTexts`, the Excel column of the address | E-mail | E-mail | The same heading in both languages; or "Indirizzo e-mail" in Italian |
| `html.login.email` (the page) | E-mail address | Indirizzo e-mail | The sign-in's first field; or only "E-mail" |
| `failures.invalid_credentials` (the page) | The e-mail address or the password is not correct. | L’indirizzo e-mail o la password non sono corretti. | The verb in the plural after "o"; the singular "non è corretto" is also heard |
| `failures.no_role` (the page) | Your account is in no calendar yet, so there is nothing to show. Please ask the Administrator of a calendar. | Il suo account non è ancora in nessun calendario, quindi non c’è nulla da mostrare. Si rivolga all’Amministratore di un calendario. | "account" is kept in English, as elsewhere in the page; the sentence is rewritten in step cal13, when a person with no calendar sees their invitations |
| `MailTexts.invitation`, subject | Your invitation to the shared calendar | Il suo invito al calendario condiviso | Approved as written by the Product Owner, 2026-11-29 |
| `MailTexts.invitation`, first sentence | Hello, you have been invited to a shared calendar. | Buongiorno, ha ricevuto un invito a un calendario condiviso. | Approved as written by the Product Owner, 2026-11-29 |
| `MailTexts.invitation`, the sign-in | Sign in at {page} with your e-mail address, {address}, and this temporary password: {password}. | Acceda da {page} con il suo indirizzo e-mail, {address}, e con questa password temporanea: {password}. | Approved as written by the Product Owner, 2026-11-29 |
| `MailTexts.invitation`, what follows | You will be asked to choose your own password, then you can accept or decline the invitation. The temporary password works once and expires in 7 days. | Le verrà chiesto di scegliere una password sua, poi potrà accettare o rifiutare l'invito. La password temporanea vale una sola volta e scade dopo 7 giorni. | Approved as written by the Product Owner, 2026-11-29 |
| `MailTexts.daily`, subject | Calendar "{name}": next 7 days and backup, {date} | Calendario «{name}»: prossimi 7 giorni e copia di sicurezza, {date} | The name between « »; a long name pushes the date out of sight in a mail program |
| `MailTexts.calendar`, subject | Calendar "{name}", {from} to {to} | Calendario «{name}», dal {from} al {to} | The same |
| `AssistantTexts.reading.calendars` | Looking at your calendars… | Sto guardando i suoi calendari… | None |
| `failures.reasons.calendar_not_found` (the page) | This calendar does not exist, or your account is not in it. | Questo calendario non esiste, oppure il suo account non ne fa parte. | "non ne fa parte" said of an account |
| `failures.reasons.not_available` (the page) | This cannot be done from this page yet. | Da questa pagina non è ancora possibile farlo. | Shown only until step cal14 replaces the buttons |
| `calendars.accountEnded` (the page) | You left your last calendar, so your account was closed. To come back, ask an Administrator for a new invitation. | Ha lasciato il suo ultimo calendario, quindi il suo account è stato chiuso. Per tornare, chieda un nuovo invito a un Amministratore. | "chiuso" for an account that was deleted |
| `users.status.*` (the page) | invited · accepted · declined | invito in attesa · ha accettato · ha rifiutato | Verb phrases, to avoid the agreement of gender; they do not mirror the English single words |
| `users.withdrawQuestion` (the page) | Withdraw the invitation of {who}? | Ritirare l’invito a {who}? | "a" and not "di", which would say the invitation comes from the person |
| `week.elsewhere` (the page) | you have another appointment | ha un altro appuntamento | None |
| The cancel reason `user_removed` (the page) | User removed · This appointment was cancelled when its user was removed from the calendar. | Utente rimosso · Questo appuntamento è stato annullato quando il suo utente è stato rimosso dal calendario. | Reads oddly to the User who looks at their own history; "its user" / "il suo utente" |
| `details.about` (the page) | Before you go on, write your first name, your last name and your postal address. The Administrators of your calendars see them. | Prima di continuare, scriva il suo nome, il suo cognome e il suo indirizzo postale. Li vedono gli Amministratori dei suoi calendari. | None |
| `frame.superuser` (the page) | Super-user | Superutente | The word is nowhere else in the page |
| `all.deleting` and `all.deleteAgainQuestion` (the page) | being deleted · {name} is being deleted. Start its deletion again? No second e-mail is sent. | in eliminazione · {name} è in corso di eliminazione. Avviare di nuovo l’eliminazione? Non viene inviata una seconda e-mail. | Two wordings for one state |
| `all.administrator` (the page) | Administrator: {email} ({status}) | Amministratore: {email} ({status}) | With the Users' states: "(ha accettato)", "(invito in attesa)" read a little oddly after an address |
| `all.deleteQuestion` (the page) | Delete {name}? Everything it holds will be deleted: its appointments, its availability, its Users. Its Users are not told. A last backup of its appointments is e-mailed to its Administrator and to the super-users. This cannot be undone. | Eliminare {name}? Verrà eliminato tutto ciò che contiene: gli appuntamenti, la disponibilità, gli Utenti. I suoi Utenti non vengono avvisati. Un ultimo backup degli appuntamenti viene inviato per e-mail al suo Amministratore e ai superutenti. L’operazione non si può annullare. | "backup" left in English here, "copia di sicurezza" in the mails |
| `failures`, `administrator_not_allowed` (the page) | This address is a super-user's, who cannot be a calendar's Administrator. Choose another address. | Questo indirizzo è di un superutente, che non può essere l’Amministratore di un calendario. Scelga un altro indirizzo. | None |

---

## 8. What was seen on the screens and not settled

Empty until step cal13. Each line: the screen, the width, the language, what was seen, what was
tried.

---

## 9. Beside the other work

- **`main`**: nothing of this plan touches it before item R11. When it moves, the branch merges
  it at the next step's start, and the step's check says the merge is green.
- **The local stack**: one on this machine (F12). The Product Owner stops any other folder's
  stack before giving the word for a part, and starts it again at the stop.
- **The cloud**: the stack `shared-calendar-api` is not read and not changed before the
  release. Step cal1's small stack is its own, made and deleted the same day.
- **The branches `gdpr`, `whatsapp` and `presentation`**: not this plan's.

---

## 10. Out of this plan

Changing one's e-mail address; a second factor for super-users (point Q4); a calendar handed to
another Administrator; a time zone or a default language per calendar; a Reply-To per calendar;
notifications to Users; carrying over people and appointments (decided at Stop 1);
part B of step m10 of `docs/EMAIL_PLAN.md`; the GDPR work.
