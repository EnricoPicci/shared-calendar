Plan the implementation of option D of `docs/FUNCTION_COUNT_OPTIONS.md`: the 44 routes of the
back end served by eight Lambda functions in the place of 44 (the seven of the document, and
`deleteCalendar` kept alone), each with one role, drawn by what an error could damage.

Write the plan as `docs/FUNCTION_GROUPS_PLAN.md`, in the manner of `docs/CAPACITY_PLAN.md` and
`docs/SLOT_STEP_PLAN.md`: a version line, the brief, the documents that govern it, what is
asked and the shape of the answer, what planning found, then one section per step with what it
builds, what it does not, and its acceptance check. No code, no template change, no test and
no cloud command in this session.

## What is decided, and is not reopened

- **The option.** D, as section 4.4 of `docs/FUNCTION_COUNT_OPTIONS.md` describes it, with the
  first of its "two knobs" taken: `read` (9 routes), `calendarWrite` (18), `mailStart` (4:
  `resendInvitation`, `inviteAdministrator`, `sendCalendarMail`, `updateMailSettings`),
  `accounts` (4), `me` (2), `assistant` (5), and **`deleteCalendar` and `confirmProposal` each
  alone**. The authorizer, `inviteMessage`, the mailer, the starter of the daily mail and the
  eraser stay as they are, with their roles, their alarms and the schedule's role: 13
  functions and 14 roles in all.
- **`deleteCalendar` alone**, with the role it has today, so that its sentence in
  `docs/ARCHITECTURE.md` section 7.1 stays whole (no `DeleteItem`, no Cognito action, nothing
  of the table `mail`). `mailStart` then holds no write of the `calendar` table, and
  `sendCalendarMail` still "cannot write the calendar". Section 4.4 of
  `docs/FUNCTION_COUNT_OPTIONS.md` is written with `deleteCalendar` inside `mailStart`: the
  plan states the role and the gains of `mailStart` anew, without it.
- **The names**: `read`, `calendarWrite`, `mailStart`, `accounts`, `me`, `assistant`,
  `deleteCalendar`, `confirmProposal`; a log group keeps today's pattern,
  `/aws/lambda/<stack>-<name>`.
- **One deploy, at the end**: every step is built and checked locally, and the cloud changes
  once, in the last step, after the full regression.
- **No local server of our own** beside `sam local` (`docs/FUNCTION_COUNT_OPTIONS.md` section
  4.5): it is not part of this plan.
- **The mechanism.** A function of several routes has one entry file that maps
  `event.routeKey` to a handler. The handlers stay one a file, with their gate, their log line
  and their unit test. No router library.
- **The three conditions** of its section 6:
  1. `confirmProposal` stays alone, and the entry of `assistant` holds no handler that changes
     the calendar or sends a mail, checked by lint.
  2. A test ties every route of `backend/template.yaml` to the table of its function's entry,
     and the reverse, **before the first function is grouped**.
  3. `docs/ARCHITECTURE.md` section 7.1 is rewritten in the same step as each function, with
     the list of what the code alone now guarantees written down.
- **What stays fixed**: the API contract (same paths, same answers, nothing in `frontend/` or
  `shared/`), no wildcard action or resource in a policy, the tables, the pool of people.
- **Why**: a cold request costs about a second more than a warm one and about one in three is
  cold (its section 2.6); the template is 80 % functions, roles and log groups (section 2.3).

## What to read first

- `docs/FUNCTION_COUNT_OPTIONS.md`, whole: sections 2.1 and 2.2 are the functions and their
  sets, section 4.4 the seven functions with what each route gains and which claims move from
  IAM to the code.
- `docs/ARCHITECTURE.md` sections 2, 4, 7, 9 and 11; `docs/CONVERSATIONAL_ARCHITECTURE.md`
  section 5.5 and wherever it counts the functions that hold the key.
- `backend/template.yaml`, `backend/samconfig.toml`, `eslint.config.js`,
  `backend/scripts/local-seed.sh` (the sections of `env.local.json`, one a function),
  `backend/scripts/local-api.sh`, `smoke.sh` and `deploy.sh`, `scripts/deploy-gate.sh`.
- `backend/src/handlers/` (each handler reads `event.routeKey` for its log line),
  `backend/src/assistant/tools/changeHandlers.ts` and `list.ts` (how the assistant imports
  handlers), `backend/tests/unit/handlers/` and `backend/tests/unit/lint/`.
- The root `CLAUDE.md` and `backend/CLAUDE.md`, `docs/FOLDER_STRUCTURE.md`, `docs/COMMANDS.md`
  section 3, `docs/RUNBOOK.md` where it names a function, a role or a log group.

## What the plan must say

- **The eight functions of routes, exactly.** For each: its name in the template, its entry file and
  where entry files live (`docs/FOLDER_STRUCTURE.md` decides where a new file goes; propose
  the place), its routes, its role written out (the shared sets and the statements), its
  memory and timeout, its variables (the union of its routes', and whether any two routes of a
  function give the same variable different values today), its log group's name. Check the
  lists of `docs/FUNCTION_COUNT_OPTIONS.md` section 4.4 against the template once more: if a
  route's set or a gain is wrong there, say so and correct the document.
- **The two new checks**, as the first step, before any function is grouped: the test that
  ties the template's routes to the entries' tables, and the lint rule that an entry imports
  only the handlers of its own list. Say how each is itself tested, as
  `backend/tests/unit/lint/calendarGate.test.ts` tests the gate's rule.
- **The order.** One function a step or two a step, `read` first as the one that cannot
  write, `assistant` last. Each step leaves the back end whole and green: routes not yet
  grouped keep their own functions.
- **What happens to each rule checked per handler**: `GATED_HANDLERS`, the rules on
  `confirm.ts` and `changeHandlers.ts`, the Anthropic and Excel import rules (which bundle
  holds the Anthropic SDK after the change, and that the Excel library is still in the mailer
  alone), the 100 % line coverage (the entry mechanism in `backend/src/lib` comes with its
  test), the logs' rules.
- **The local stack.** `local-seed.sh` and `env.local.json`, `local:api` and `local:lambda`,
  `docs/COMMANDS.md` sections 3.2 and 3.3. Say whether `warm_containers` can go back to
  `EAGER` with nine containers, and try it in the step where it becomes possible. Say what
  becomes of the notes on the stall, on the weight and on leftover containers.
- **When each governing document changes.** `docs/ARCHITECTURE.md` section 7.1 with each
  function (condition 3); sections 2, 9 and 11 where they name functions or log groups; the
  root `CLAUDE.md` rule "One role per function, with only what its route needs", which changes
  **in the same step as the first function that breaks it**, to the wording proposed in
  `docs/FUNCTION_COUNT_OPTIONS.md` section 4.4, point 7, or a better one;
  `backend/CLAUDE.md`, `docs/FOLDER_STRUCTURE.md`, `docs/COMMANDS.md`, `docs/RUNBOOK.md`,
  `README.md`. The rules of the root `CLAUDE.md`, "Changing these files", hold for every
  change of a `CLAUDE.md`.
- **The cloud.** One deploy, in the last step. For it: what CloudFormation creates, changes
  and removes, in plain words; what the
  operator looks at in the change set before saying yes; the smoke test after it; and the way
  back (the previous tag, no data touched). The log groups of the removed functions go with
  them, and their 14 days of lines: say whether anything is worth keeping first, and how.
  Mark what needs the operator. Since nothing reaches the cloud before the last step, say
  what the earlier steps cannot prove locally and the deploy proves for the first time.
- **What planning must confirm**, which `docs/FUNCTION_COUNT_OPTIONS.md` section 7 lists as
  not known: the size limit of a function's resource policy against 18 routes (read it in
  AWS's documentation and say where); what `sam local start-api` does with a function of
  several `HttpApi` events (a trial in the first step, not in this session); whether a request
  in flight can be lost while a route moves from one function to another.
- **The last step**: the full regression (`npm run verify` with every journey, the whole
  `docs/FRONTEND_WALK.md`, the smoke test), the deploy, and the cold start read again from the
  cloud's logs some days later with the two queries of `docs/FUNCTION_COUNT_OPTIONS.md`
  section 2.6, set beside today's numbers there. And the measures of its section 2.3 taken
  again: the template's lines, the build, the bundles.
- **The release.** The contract does not change: say which version this is by `README.md`,
  section "Versions", and tag it as the other milestones.
- **A short acceptance check per step.** `npm run typecheck`, `npm run lint` and
  `npm run test:unit`; the journeys of the routes the step moves, run alone, against a local
  stack built from the step's template; no walk of the pages, since no screen changes. The
  full regression only before the deploy and after the last step. The journeys do not change,
  so no page of `docs/journeys/` should: if one must, say why.

## Points to put to me as questions, where the documents do not decide them

- Where the entry files live and what they are called, when `docs/FOLDER_STRUCTURE.md` leaves
  a choice.
- Anything of section 4.4 that reading the code proves wrong or incomplete: say so and
  propose the change to `docs/FUNCTION_COUNT_OPTIONS.md`; do not quietly plan around it.

## Where the work is done

On the branch `lambda-permission-groups`, in its own worktree. `backend/template.yaml` and
`docs/ARCHITECTURE.md` are the files most likely to meet a change made on `main` or on another
branch meanwhile: say in the plan how the merge is kept small (a function a step helps), and
what to check after it (the test of the routes, first). A route added on `main` meanwhile must find its function: say
how the merge notices one that has none.

Ask any questions you may have to clarify this task, one at a time. Start working only when
everything is clear. The result is the plan for my review, and no code; each step is then a
brief of its own.
