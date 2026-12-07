# Repository layout — the monorepo

| | |
|---|---|
| Status | v6 (2026-12-01) — `prompts/` grouped in one numbered folder per theme (section 8). v5 (2026-12-01) — the folder of the entry files, `backend/src/functions/`, and the list and the two checks that go with it (`docs/FUNCTION_GROUPS_PLAN.md` step g1) added to the tree and to section 3. v4 (2026-11-29) — the files of the super-user's screens of the page (`docs/MULTI_CALENDAR_PLAN.md` step cal15) added to the tree and to section 7. v3 (2026-11-29) — the files of the person's screens of the page (`docs/MULTI_CALENDAR_PLAN.md` step cal14) added to the tree and to section 7. v2 (2026-11-27) — the files of the languages (`docs/MULTILANGUAGE_PLAN.md` finding F14) added to the tree and to section 3. v1 — applied on 2026-11-04 (plan step 20) |
| Date | 2026-11-04 |
| Supersedes | `docs/ARCHITECTURE.md` section 12 ("Proposed repository layout") |
| Brief | `prompts/02-monorepo/20-org-folders-for-client-and-server.md` (decision), `prompts/02-monorepo/21-step-20-implementation.md` (move) |

This repository holds every part of the application: the back end that exists today (the
shared calendar's API, with its Hello World route, `docs/ARCHITECTURE.md`), the browser front end (`docs/FRONTEND_ARCHITECTURE.md`), and the
code both of them share. This document fixes **which folder holds what**, so that a reader
can tell the three apart at a glance, and the rules for putting a new file in the right place.
It is written for a reader who knows TypeScript but is not an expert in monorepo tooling:
every mechanism is explained in plain terms.

---

## 1. The three components

| Component | Folder | What it is | Runs where |
|---|---|---|---|
| **Back end** | `backend/` | The API: Lambda functions, the SAM template that declares them, the local Docker stack, the operator scripts | AWS Lambda (cloud), Docker containers (laptop) |
| **Front end** | `frontend/` | A single-page application in TypeScript, built to static files | The user's browser; the files are served from static hosting |
| **Shared** | `shared/` | What both need to agree on: the API contract (request and response shapes, error codes, roles) and the rules of a person's four facts | Bundled into whichever of the two imports it; never deployed on its own |

Everything else at the root is repository-wide: documentation, the prompts that produced it,
and the tooling configuration that every component uses (Node version, lint rules, editor
settings, git ignores).

Rule of thumb: **a file belongs to the component that would break if it were deleted.** A file
that only the API needs goes in `backend/`; one that only the browser needs goes in
`frontend/`; one that both need goes in `shared/`; one that the repository as a whole needs
stays at the root.

---

## 2. The tree

```
.
├── package.json                 # workspaces root: lists backend, frontend, shared; delegating scripts
├── package-lock.json            # the ONE lock file of the repository
├── tsconfig.base.json           # TypeScript strictness shared by every package (each extends it)
├── eslint.config.js             # lint rules for every package, with the list of the handlers held to the gate
│                                # and FUNCTION_ROUTES, which function serves which route with which handler
├── scripts/                     # repository-wide: the comment rule of CLAUDE.md ("Comments"),
│                                # eslint-calendar-gate.mjs, the lint rule of the gate,
│                                # eslint-function-entry.mjs, the lint rule of the entry files, and
│                                # deploy-gate.sh, the deploy gate's check both deploy scripts source,
│                                # change-kinds.mjs, the kinds of change and their checks, check.mjs
│                                # (npm run check) and lane.mjs, the page's lane and the stamps;
│                                # check-commit-message.mjs, the shape of a commit message
├── .githooks/commit-msg         # runs check-commit-message.mjs; npm ci points git at .githooks/
├── .nvmrc  .editorconfig  .gitignore
├── CLAUDE.md                    # guidance for Claude Code (repository-wide, kept short; each
│                                # package has its own: backend/, frontend/, shared/CLAUDE.md)
├── .claude/                     # the project skill explain-journey, and rules/: guidance that
│                                # loads when a file matching the rule's paths is read
├── README.md                    # written by plan step 12
├── docs/                        # repository-wide documentation (section 8)
│   └── journeys/                # the integration journeys explained in simple words (section 8)
├── prompts/                     # the briefs that produced the documents and the code, one numbered folder per theme (section 8)
│
├── backend/                     # ── the API ──────────────────────────────────────────────
│   ├── package.json             # name "backend"; runtime deps; scripts build/verify/deploy/local:*
│   ├── template.yaml            # all back-end infrastructure (SAM)
│   ├── samconfig.toml           # SAM settings per environment (default = cloud, local = laptop)
│   ├── docker-compose.yml       # DynamoDB Local, dynamodb-admin, cognito-local, the fake Claude,
│   │                            # the fake mail, the fake Parameter Store
│   ├── docker/                  # files the local stack needs (cognito-local-config.json;
│   │                            # fake-claude.mjs: the script of the fake Claude, plain Node;
│   │                            # fake-mail.mjs: the fake mail, a stand-in for SES, plain Node;
│   │                            # fake-parameters.mjs: the fake Parameter Store, plain Node)
│   ├── tsconfig.json            # extends ../tsconfig.base.json; lib ES2022, node types
│   ├── vitest.config.ts         # projects unit + integration; 100 % line coverage on src/lib,
│   │                            # src/assistant and src/functions
│   ├── src/
│   │   ├── handlers/            # one Lambda entry point per file; inviteMessage.ts is the
│   │   │                        # invitation function, Cognito's "custom message" trigger, on
│   │   │                        # no route (docs/MULTILANGUAGE_ARCHITECTURE.md section 7);
│   │   │                        # mailer.ts sends every mail of ours, dailyStarter.ts starts
│   │   │                        # the mailer once for each calendar every hour, eraser.ts
│   │   │                        # deletes what a calendar being deleted holds, and
│   │   │                        # retention.ts deletes once a day what is kept long enough
│   │   │                        # (docs/ARCHITECTURE.md section 4, "Retention"), and
│   │   │                        # keyAlert.ts starts the mailer for the mail of a failing
│   │   │                        # Anthropic key, all five on no route either
│   │   ├── functions/           # the entry file of each function that serves several routes:
│   │   │                        # a table from the route to its handler (docs/ARCHITECTURE.md
│   │   │                        # section 12): read.ts, calendarWrite.ts,
│   │   │                        # mailStart.ts, accounts.ts, me.ts, assistant.ts,
│   │   │                        # assistantKey.ts
│   │   ├── assistant/           # the assistant's core (docs/ARCHITECTURE.md section 12): takes an
│   │   │   │                    # identity and a text, never an HTTP request; reaches the table and
│   │   │   │                    # Claude through lib/ only, and the calendar through a handler only;
│   │   │   │                    # proposal.ts (a proposal as stored), confirm.ts and decline.ts
│   │   │   │                    # (the two answers to one), payer.ts (which calendar's keys a
│   │   │   │                    # request to Claude is asked with), keyAlert.ts (which keys
│   │   │   │                    # failed, and the start of their mail)
│   │   │   └── tools/           # tool.ts (what a tool is), one file per tool, list.ts (the tools
│   │   │                        # in the order Claude gets them), event.ts (the event a handler is
│   │   │                        # called with), calendarPath.ts (the calendar a tool's input
│   │   │                        # names, put into the route's path), listMyCalendars.ts (the
│   │   │                        # tool that lists the person's calendars, and the reading of
│   │   │                        # them every other request is checked against),
│   │   │                        # result.ts (a result made small), run.ts (one read,
│   │   │                        # one proposed change), facts.ts (the reads the confirmations
│   │   │                        # share), changeHandlers.ts (the handler of each change tool,
│   │   │                        # imported by confirm.ts alone)
│   │   └── lib/                 # the only place that touches the AWS SDK (calendarDb.ts:
│   │                            # the calendar table's item layout and locks, the calendars,
│   │                            # the links between people and calendars and a person's
│   │                            # booked times in every calendar; calendarKeys.ts:
│   │                            # a calendar's and a person's partition keys; access.ts: the
│   │                            # gate, what a caller is on a calendar; cognito.ts: a person
│   │                            # read by identifier, an invited person's account made, the
│   │                            # three details written, an account ended, whether an
│   │                            # account is a super-user's; accountEnd.ts: the
│   │                            # account of a person with no link left to any calendar
│   │                            # ended; me.ts: the person as the routes
│   │                            # under /me answer them, and the widest role a person holds
│   │                            # over all their calendars; calendarPeople.ts: the Users of a
│   │                            # calendar with their names; calendarRules.ts:
│   │                            # the calendar's checks, pure, no AWS; assistantDb.ts: the
│   │                            # assistant table's item layout, its reads and conditional writes;
│   │                            # anthropic.ts: the one door to Claude, the only file that imports
│   │                            # the Anthropic SDK; parameters.ts: a read, a write and a delete
│   │                            # of Parameter Store; assistantKeyStore.ts: where a calendar's
│   │                            # own Anthropic key is kept;
│   │                            # mailDb.ts: the mail table's item layout; excel.ts: the only
│   │                            # file that imports write-excel-file; ses.ts: one mail through
│   │                            # SES; lambdaInvoke.ts: a function started in the background;
│   │                            # mailerEvent.ts: the events of the mailer, of the starter of
│   │                            # the daily mail and of the eraser, checked; routes.ts: the
│   │                            # handler of a function of several routes, which picks the
│   │                            # route's handler)
│   ├── tests/
│   │   ├── unit/                # mirrors src/; unit/eval/ tests the pure parts of tests/eval/;
│   │   │                        # unit/lint/ tests the lint rules of scripts/ and holds the
│   │   │                        # template's routes to FUNCTION_ROUTES
│   │   ├── eval/                # the evaluation with the real model (npm run assistant:eval):
│   │   │                        # the list, its checks, the known week, the prices; no part of the gate
│   │   └── integration/         # journeys against the local Docker stack; fake-claude/answers.json:
│   │                            # the scripted answers of the fake Claude, owned by the journeys;
│   │                            # one file per subject (the list: backend/CLAUDE.md)
│   ├── scripts/                 # operator scripts (local stack, verify, deploy, smoke, budget…)
│   └── (generated, git-ignored) env.local.json  .cognito/  .aws-sam/  .verify-ok  coverage/
│
├── frontend/                    # ── the browser app (section 7) ─────────────────────────
│   ├── package.json             # name "frontend"; deps rxjs, shared; dev dep happy-dom;
│   │                            # dev/build/seed:local/typecheck/lint/test:unit/verify/deploy
│   ├── template.yaml            # the hosting's infrastructure (plain CloudFormation, deployed by SAM):
│   │                            # a private bucket behind a CloudFront distribution, stack
│   │                            # shared-calendar-web (docs/FRONTEND_ARCHITECTURE.md section 13)
│   ├── samconfig.toml           # that stack's name and region; nothing of a deployment
│   ├── tsconfig.json            # extends ../tsconfig.base.json; lib ES2022 + DOM, no node types
│   ├── vitest.config.ts         # projects unit (node) + views (happy-dom) + integration;
│   │                            # 100 % line coverage on src/ (src/main.ts left out)
│   ├── index.html               # all the markup of every view and of its dialogs
│   │                            # (docs/FRONTEND_ARCHITECTURE.md)
│   ├── style.css                # the one style sheet
│   ├── scripts/                 # Node scripts: bundle.mjs (shared esbuild options), build.mjs, dev.mjs,
│   │                            # seed-local.mjs (a week to look at, in the local calendar),
│   │                            # walk-reset.mjs (the walk's state with no restart) with
│   │                            # walk-state.mjs, the part of it that decides, and
│   │                            # walk-seed.mjs, the back end's seed as data; and
│   │                            # deploy.sh, the release of the page (npm run deploy -w frontend)
│   ├── src/
│   │   ├── main.ts              # the entry file of the bundle: the configuration, then the shell
│   │   ├── services/            # the services layer (docs/FRONTEND_SERVICES.md): session store,
│   │   │                        # login, refresh, logout, hello, users, the calendar's, the
│   │   │                        # assistant's (assistant.service.ts, assistant.types.ts), the
│   │   │                        # change of one's own password (change-password.service.ts,
│   │   │                        # .types.ts), me and mail (each .service.ts, .types.ts);
│   │   │                        # calendars.service.ts and .types.ts, a calendar's life, for a
│   │   │                        # super-user; calendar-privacy.service.ts and .types.ts, a
│   │   │                        # calendar's own privacy notice; assistant-settings.service.ts
│   │   │                        # and .types.ts, a calendar's assistant and its keys; the
│   │   │                        # person's language in their account (language.service.ts,
│   │   │                        # .types.ts, straight at Cognito) and in this browser
│   │   │                        # (language-memory.ts); the forgotten password
│   │   │                        # (forgot-password.service.ts, .types.ts, straight at Cognito,
│   │   │                        # no token); cognito.ts (one request for any target
│   │   │                        # of Cognito) and api.ts
│   │   ├── texts/               # every word of the page, one object per language: texts.ts (the
│   │   │                        # type PageTexts, the budgets, pageTexts(language)), texts.en.ts,
│   │   │                        # texts.it.ts, operator.ts (who runs the platform, named in the
│   │   │                        # privacy notice), padded.ts (the test language ?padded, never
│   │   │                        # shipped); no DOM, imports shared/ only
│   │   │                        # (docs/MULTILANGUAGE_ARCHITECTURE.md section 5.1)
│   │   ├── logic/               # between the services and the views, no DOM: texts.ts (times,
│   │   │                        # ranges, offsets, failures in plain words, from the page texts),
│   │   │                        # language.ts (the page's language and its texts, page-wide),
│   │   │                        # week.model.ts, week.screen.ts,
│   │   │                        # booking.ts, appointment.detail.ts, appointments.model.ts,
│   │   │                        # appointments.screen.ts, settings.model.ts, settings.screen.ts,
│   │   │                        # users.model.ts, users.screen.ts, availability.model.ts,
│   │   │                        # conflicts.ts, availability.screen.ts, date.model.ts,
│   │   │                        # date.screen.ts, assistant.model.ts, assistant.screen.ts,
│   │   │                        # password.model.ts, password.screen.ts, profile.model.ts,
│   │   │                        # me.model.ts, me.screen.ts, mail.screen.ts,
│   │   │                        # calendars.model.ts, calendars.screen.ts ("Calendars"),
│   │   │                        # details.screen.ts ("Your details"),
│   │   │                        # all-calendars.model.ts, all-calendars.screen.ts ("All
│   │   │                        # calendars", a super-user's), calendar-name.screen.ts (the
│   │   │                        # settings' "Calendar name"), privacy-notice.screen.ts (the
│   │   │                        # settings' "Privacy notice of this calendar"),
│   │   │                        # assistant-settings.model.ts, assistant-settings.screen.ts (the
│   │   │                        # settings' "Assistant": the calendar's key and the platform's),
│   │   │                        # calendar-privacy.screen.ts (the dialog of a calendar's notice),
│   │   │                        # choose-password.screen.ts, forgot-password.screen.ts,
│   │   │                        # times.ts (a time as
│   │   │                        # two lists, an hour and a minute)
│   │   └── views/               # shell.ts (with the table of screens) and one <name>.view.ts per
│   │                            # view: login.view.ts, week.view.ts, appointments.view.ts,
│   │                            # settings.view.ts, users.view.ts, availability.view.ts and
│   │                            # date.view.ts (two views of one screen, with what they share
│   │                            # in availability.parts.ts); detail.view.ts, the appointment's
│   │                            # dialog that two views mount; calendar-privacy.view.ts, the
│   │                            # dialog of a calendar's own privacy notice;
│   │                            # assistant-settings.view.ts, the settings' "Assistant";
│   │                            # assistant.view.ts, the
│   │                            # assistant's panel, at the bottom of every screen;
│   │                            # password.view.ts, the change of one's own password;
│   │                            # choose-password.view.ts, the first sign-in's new password;
│   │                            # forgot-password.view.ts, the forgotten password, both
│   │                            # beside the login;
│   │                            # time.parts.ts, the two lists of a time in a form;
│   │                            # me.view.ts, "My details"; calendars.view.ts and
│   │                            # details.view.ts, "Calendars" and "Your details", the screens
│   │                            # that belong to no calendar, with all-calendars.view.ts, "All
│   │                            # calendars", a super-user's; profile.parts.ts, the three
│   │                            # details' fields and the Edit dialog; page-texts.ts, which fills the
│   │                            # page's keys (data-text, data-label) with the words of a language
│   ├── tests/
│   │   ├── unit/                # mirrors src/ (plus services/fixtures.ts, logic/zone.ts and
│   │   │                        # logic/fixtures.ts, views/page.ts); integration/claude.test.ts,
│   │   │                        # the test of the journeys' check of which Claude is wired;
│   │   │                        # scripts/bundle.test.ts, the bundle's constants, and
│   │   │                        # scripts/walk-state.test.ts and walk-seed.test.ts, the reset's decisions and data,
│   │   │                        # scripts/walk-rules.test.ts, the lint's rules of the walk; walk/walk.test.ts,
│   │   │                        # the dates, the report and the levels of the walk
│   │   ├── walk/                # the walk of docs/FRONTEND_WALK.md in a browser (Playwright),
│   │   │                        # run by npm run walk -w frontend (run.mjs, report.mjs, and
│   │   │                        # levels.mjs: which walk a change asks for). One
│   │   │                        # <section>-<name>.walk.ts per section (vitest's
│   │   │                        # project walk), on support/ (the modes, the words by key, the
│   │   │                        # windows, the keyboard, the waits, a check, the stack, what a
│   │   │                        # file sets up through the page or straight in the stack) and
│   │   │                        # page/ (each screen's selectors, named once); 0-reset.walk.ts
│   │   │                        # holds the reset and the back end's seed together; dates.ts.
│   │   │                        # README.md says what a green run proves
│   │   └── integration/         # login, logout and the services' journeys against the local stack;
│   │                            # local.ts, their helpers: the sign-in by address, the two
│   │                            # seeded calendars, the throw-away people made straight in the
│   │                            # stack; two-calendars.test.ts and invitations.test.ts, a person
│   │                            # in two calendars and the invitations answered;
│   │                            # calendars.test.ts, a calendar created and deleted by a
│   │                            # super-user (with local:lambda);
│   │                            # assistant.test.ts against the fake Claude, with claude.ts,
│   │                            # the check that refuses the real one; change-password.test.ts,
│   │                            # the change of one's own password at cognito-local;
│   │                            # forgot-password.test.ts, a code asked for and a new
│   │                            # password set with it
│   └── (generated, git-ignored) coverage/  dist/
│
└── shared/                      # ── what both import ─────────────────────────────────────
    ├── package.json             # name "@shared-calendar/shared"; exports ./src/index.ts
    ├── tsconfig.json            # extends ../tsconfig.base.json; no node, no DOM
    ├── vitest.config.ts         # unit project; 100 % line coverage
    ├── src/
    │   ├── index.ts             # the public surface: re-exports the files below
    │   ├── api.ts               # response bodies, error body, error codes (architecture section 4)
    │   ├── roles.ts             # Role, the two roles inside a calendar
    │   ├── user.ts              # the rules of a person's four facts: PersonName, EmailAddress,
    │   │                        # PostalAddress, PROFILE_LIMITS (architecture section 4)
    │   ├── privacy.ts           # the privacy notice's address: PRIVACY_HASH, privacyAddress;
    │   │                        # a calendar's own notice: PrivacyNotice, CalendarPrivacyBody
    │   ├── retention.ts         # RETENTION: how long an appointment, a calendar event and a
    │   │                        # Hello World message are kept (docs/GDPR_ANALYSIS.md section 6)
    │   ├── password.ts          # the pool's password rule: PASSWORD_POLICY, the 32 symbols,
    │   │                        # passwordProblems and the Password schema (architecture 6.9)
    │   ├── calendar/            # the shared calendar's contract (docs/SHARED_CALENDAR_SPEC.md 12):
    │   │                        # time.ts (time-zone helpers, Intl only), schemas.ts (primitives,
    │   │                        # bodies, parameters), types.ts (responses, events), rules.ts (pure
    │   │                        # availability and slot rules), defaults.ts (defaults, limits, ranges)
    │   ├── language/            # the one list of languages (docs/MULTILANGUAGE_ARCHITECTURE.md
    │   │                        # decision L9): languages.ts (SUPPORTED_LANGUAGES, the schema
    │   │                        # Language, each language's own name, readLanguage,
    │   │                        # chooseLanguage), formats.ts (the date writers of a language)
    │   │                        # with formats.en.ts and formats.it.ts (the names of days and months)
    │   ├── mail/                # the mail's contract (docs/EMAIL_ARCHITECTURE.md): schemas.ts (the
    │   │                        # mail settings, MailCalendarBody), limits.ts, texts.ts (the type
    │   │                        # MailTexts and the mails, the Excel file's words and the
    │   │                        # invitation, each taking a language) with texts.en.ts and
    │   │                        # texts.it.ts (the words), mask.ts (maskAddress)
    │   └── assistant/           # the assistant's contract (docs/CONVERSATIONAL_ARCHITECTURE.md 6):
    │                            # types.ts (AssistantReply and its parts), schemas.ts (the body of
    │                            # a message, with the page's language), limits.ts, texts.ts with
    │                            # texts.en.ts and texts.it.ts (the fixed texts and the notes Claude
    │                            # is given of each language, one object each)
    └── tests/                   # mirrors src/ (tests/calendar/, tests/assistant/, tests/language/
                                 # and tests/mail/ too)
```

Names are plain words, as in the brief, rather than the `apps/` + `packages/` convention: with
three folders the extra level would add nesting without adding information.

---

## 3. Where does a file go?

| You are adding… | Put it in | Because |
|---|---|---|
| A Lambda handler, a module it uses, its unit test | `backend/src/handlers`, `backend/src/lib`, `backend/tests/unit` | Runs in Lambda only |
| A route of the API | its line in `FUNCTION_ROUTES` of `eslint.config.js`, its event in `backend/template.yaml`, its handler in `backend/src/handlers`, and a line in its function's entry `backend/src/functions/<name>.ts` once that function is grouped | `backend/tests/unit/lint/functionRoutes.test.ts` fails until they agree (`docs/ARCHITECTURE.md` section 12) |
| An AWS resource, an IAM statement, an alarm | `backend/template.yaml` | The back end's infrastructure is one file |
| A script that deploys, seeds, verifies or inspects the API | `backend/scripts` | It reads `samconfig.toml`, `env.local.json` or the stack outputs, all of which live in `backend/` |
| A screen, a component, a browser-side store | `frontend/src` | Runs in the browser only |
| A text a person reads | the texts of its part, in every language: `frontend/src/texts/` for the page, `shared/src/mail/` for the mails, the files and the invitation, `shared/src/assistant/` for the assistant's own sentences | Each language has one object of a type, so the compiler finds a text missing (`docs/MULTILANGUAGE_ARCHITECTURE.md` section 5.1) |
| A new language | its entry in `shared/src/language/languages.ts`, then one object of texts in each of the three places above, and its names of days and months in `shared/src/language/` | The compiler asks for every object still missing (`docs/MULTILANGUAGE_ARCHITECTURE.md` section 5.3) |
| The bucket and CDN that serve the front end | `frontend/template.yaml` | A separate stack: deploying the UI must never touch the API's resources |
| A request or response shape, an error code, a role name, a validation rule that both the API and the UI must apply identically | `shared/src` | One definition, two consumers; a change there is a contract change and must be visible as such in review |
| A type that only one side uses (a DynamoDB item, an authorizer context, a React prop type) | That side's `src` | Putting it in `shared/` would suggest a contract that does not exist |
| A document about one component | `docs/` with the component in the file name (`FRONTEND_ARCHITECTURE.md`) | Section 8 |
| A page that explains an integration journey | `docs/journeys/backend` or `docs/journeys/frontend`, format in `docs/journeys/README.md` | Section 8 |
| A tool configuration every package needs (lint rule, TypeScript strictness, Node version) | The root | One setting, one place |
| A check that runs over every package (the comment check of CLAUDE.md, "Comments") | `scripts/` at the root | It reads every package's files; `npm run lint` (root and `-w backend`) runs it |
| A tool configuration one package needs (SAM, vitest projects and coverage thresholds) | That package | Each package owns its build |

Two rules carried over from the architecture, unchanged by the move:

- Handlers never import the AWS SDK; only `backend/src/lib` does.
- The Anthropic SDK is imported only by `backend/src/lib/anthropic.ts` and its unit test
  (`docs/ARCHITECTURE.md` section 12; `npm run lint` refuses it anywhere else).
- `write-excel-file` is imported only by `backend/src/lib/excel.ts` and its unit test, in the
  same way (`npm run lint` refuses it anywhere else).
- `shared/` imports **no** AWS SDK, no Node-only module (`node:crypto`, `node:fs`…), no DOM
  API and no UI framework. Allowed: TypeScript, `zod`. Anything else is a design discussion,
  because it would be bundled into both the Lambda functions and the browser.

---

## 4. How the pieces fit together

### 4.1 npm workspaces, in plain words

The root `package.json` has a `workspaces` field naming the three folders. One `npm install`
at the root installs every package's dependencies into **one** root `node_modules/` and one
`package-lock.json`, and creates a symbolic link `node_modules/@shared-calendar/shared ->
../shared`. That link is why `backend/` and `frontend/` can write
`import { HelloResponse } from '@shared-calendar/shared'` as if it were a published library,
while editing `shared/src` takes effect immediately with no publish and no copy.

Each package keeps its own `package.json` with its own runtime dependencies and scripts.
`npm run <script> -w backend` (or `cd backend && npm run <script>`) runs a package's script
with the package folder as the working directory, which is what the back-end scripts expect.

Tooling that every package uses the same way (`typescript`, `eslint`, `vitest`, `esbuild`) is
a devDependency of the **root**, so there is exactly one version of each in the repository.
Tooling that only one package uses (`aws-sdk-client-mock`, `@types/aws-lambda`, `happy-dom`) is
a devDependency of that package.

### 4.2 The shared package has no build step

`shared/package.json` points its `exports` straight at `./src/index.ts`. Every consumer
already compiles TypeScript itself (esbuild through SAM for the Lambdas, esbuild for the
browser, vitest for the tests), so the shared code is bundled from source and there is no
`dist/` to keep in sync and no "forgot to rebuild shared" class of bug. The price is that
every consumer must be a bundler; a plain `node shared/src/x.ts` would not run, and that is
fine, because `shared/` is never executed on its own.

### 4.3 SAM builds in place, with its workspace support

By default `sam build` copies the function sources to a scratch folder, installs the
dependencies there and runs esbuild. From that folder the root `node_modules/` and the
`shared/` link are out of reach, and npm would even look for `@shared-calendar/shared` on the
public registry. Three settings in `backend/` make the build work in the monorepo:

- `build_in_source = true` in `samconfig.toml`: SAM runs esbuild inside `backend/` itself,
  where the link resolves; esbuild follows it to `shared/src` and bundles the code into each
  function, as it always did with `src/lib`.
- `SAM_CLI_BETA_NODEJS_MONOREPO=1`, set by the `build` script of `backend/package.json` and by
  `scripts/local-api.sh`: SAM's beta support for npm workspaces. It runs one `npm install` at the
  repository root from the lock file (keeping the development tools) and then bundles each
  function without an install of its own. Without it, building in source runs `npm update
  --omit dev` once per function, in parallel: in a workspace that strips the root's development
  tools (esbuild, TypeScript, vitest) and re-resolves versions. Found while applying this
  layout. The beta exists only from SAM CLI 1.171.0: an older SAM ignores the variable without a
  word and takes that per-function path (found 2026-11-14 with 1.170.0: the npm warning
  `backend in filter set, but no workspace folder present`, then a failed build). So both callers
  first run `scripts/check-sam.sh`, which refuses a SAM older than 1.171.0 before any npm step.
- `cached = false` in `samconfig.toml`: the beta does not apply to cached builds. The build
  only bundles, so caching saved little.

`template.yaml` does not change: `CodeUri: ./` and the `EntryPoints` stay relative to
`backend/`, where the template lives. The beta is a SAM feature under AWS's beta terms and may
change with a SAM upgrade. If it breaks, `npm run build -w backend` fails, and `verify` with it,
before anything is deployed. The alternatives considered were pointing `CodeUri` at the
repository root (SAM copies the whole repository per function) and a `makefile` build that runs
esbuild directly; the second is the fallback if the beta goes away.

### 4.4 One lock file, one audit, one Node version

`package-lock.json` at the root covers all three packages; `npm audit` run from any package
folder audits the whole repository. `.nvmrc` at the root pins Node 22 for everything.

### 4.5 The deploy gate still holds

`backend/scripts/verify.sh` and `deploy.sh` keep working unchanged in spirit: `verify` writes
`backend/.verify-ok` with the commit and whether the tree was clean, and `deploy` refuses
without it. `git status` reports the whole repository, so uncommitted front-end work also
blocks a back-end deploy. That is intended: the gate's promise is "what is deployed is a
committed state of the repository", and a monorepo has one commit history.

The check of the stamp is one file, `scripts/deploy-gate.sh` at the root, which both deploy
scripts source (`backend/scripts/deploy.sh` and `frontend/scripts/deploy.sh`): the front end's
deploy stands behind the same stamp, `backend/.verify-ok`, and refuses for the same reasons in
the same words. The stamp proves the back end, `shared/` and the page's services against the
API; the front end's deploy runs the front end's own `verify` itself, after the gate
(`docs/FRONTEND_ARCHITECTURE.md` section 13.6). A change of the screens alone since the latest
`vX.Y.0` takes the page's fast lane instead, whose stamp is `frontend/.walk-ok`, written by the
walk of the change (`docs/ARCHITECTURE.md` section 8.1).

---

## 5. Everyday commands

From the repository root, once, after cloning or after a dependency change:

```
nvm use
npm install                      # all three packages, one lock file
```

Repository-wide (root scripts that run the same-named script in every package that has it):

| Command | Does |
|---|---|
| `npm run typecheck` | `tsc --noEmit` in every package (`shared`, `backend`, `frontend`) |
| `npm run lint` | `eslint .` from the root, one rule set, every package |
| `npm run test:unit` | unit tests of every package, each with its own coverage threshold |
| `npm run verify` | `backend`'s verify, then `frontend`'s (typecheck, lint, unit tests, `sam validate --lint` of the hosting's template) |

Back-end operator commands keep their names and arguments; they are run in the back-end
workspace:

```
npm run local:up -w backend
npm run local:api -w backend
DYNAMODB_PORT=8002 npm run verify -w backend
npm run deploy -w backend -- --parameter-overrides AlertEmail=<address>   # first deploy only
npm run bootstrap-superuser -w backend -- shared-calendar-api
npm run smoke -w backend -- shared-calendar-api
npm run budget -w backend -- shared-calendar-api
```

The front end's release, a real cloud action like the back end's deploy (its `--dry-run` says
what it would do and changes nothing; both pass the deploy gate first):

```
npm run deploy -w frontend -- --dry-run
npm run deploy -w frontend
```

`cd backend && npm run <script> …` is the same thing (drop `-w backend` and the `--` before the
arguments). `CLAUDE.md`, `README.md`, `docs/COMMANDS.md` and `docs/RUNBOOK.md` use these forms.

---

## 6. What `shared/` holds on day one

The back end is the only consumer today, so the first content of `shared/` is extracted from
`backend/src/lib`, with its tests. The front end will import the same files unchanged.

| File | Contents | Extracted from |
|---|---|---|
| `shared/src/username.ts` (since `docs/EMAIL_PLAN.md` step m1 `shared/src/user.ts`, with the four facts of a person) | `USERNAME_PATTERN` (the regex of architecture section 4), the `Username` zod schema, `CreateUserBody` and `UsernameParam` schemas and their inferred types | `backend/src/lib/validation.ts` (the `validate()` helper stays in the back end: it builds an HTTP response) |
| `shared/src/roles.ts` | `type Role = 'admin' \| 'user'`, `resolveRole(groups)` with the admin-wins rule | `backend/src/lib/auth.ts` (`getClaims` and `requireGroup` stay: they read an API Gateway event) |
| `shared/src/api.ts` | `HelloResponse`, `CreateUserResponse`, `ApiErrorBody` and the `ApiErrorCode` union: `unauthorized`, `forbidden`, `invalid_json`, `invalid_request`, `user_exists`, `user_not_found`, `cannot_delete_admin`, `internal_error` | New: these shapes were only implicit in the handlers and in architecture section 4 |
| `shared/src/index.ts` | Re-exports the three files above; the only module consumers import | New |

The back end then uses the contract rather than restating it: `error()` in `http.ts` accepts an
`ApiErrorCode` instead of any string, and the two `201` bodies are typed with `HelloResponse`
and `CreateUserResponse`. A new error code or response field therefore starts life in
`shared/`, where the front end sees it.

Since then, plan step 41 (2026-11-12) added `shared/src/calendar/` for the shared calendar
(`docs/SHARED_CALENDAR_SPEC.md` section 12): `time.ts` (local date and time ↔ instant in the
calendar time zone, with the built-in `Intl` API only, decision T6), `schemas.ts` (the primitive
zod schemas: dates, times, weekday, instant, ULID, note, type name) and `defaults.ts` (default
settings and count limits). It imports only `zod` and its own files, like the rest of `shared/`.
Plan step 42 (2026-11-12) completed the contract: `api.ts` gained the calendar's error codes, the
`conflicts` field of the error body and `UserSummary`; `calendar/schemas.ts` the request bodies and
the path and query parameters; `calendar/types.ts` (new, types only) the response and event types;
`calendar/rules.ts` (new) the pure functions both sides use (defined and effective windows, slots,
overlap, the local-time grids, `cancellableUntil`); `calendar/defaults.ts` the settings ranges.

Step c00 of `docs/CONVERSATIONAL_PLAN.md` (2026-11-21) added `shared/src/assistant/` for the
assistant (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 6): `types.ts` (`AssistantReply`, its
messages, its proposal and the outcome of each action, types only), `schemas.ts` (the body of
`POST /assistant/messages`), `limits.ts` (the limits of a conversation), `languages.ts` (the list
`en`, `it`, its default and its schema) and the fixed texts: `texts.ts` (the type `AssistantTexts`
and `assistantTexts(language)`), `texts.en.ts` and `texts.it.ts` (one object of that type each).
`api.ts` gained the assistant's seven error codes. A text the server or the screen says in the
conversation's language goes into both language files. The words of the front end's own pages do
not: they are in `frontend/` (`frontend/src/texts/`).

Step c04 of `docs/CONVERSATIONAL_PLAN.md` (2026-11-21) added to `texts.ts` the kinds of read
(`ASSISTANT_READ_KINDS`: settings, types, calendar, appointments) and to both language files the
line of progress of each (`reading`). In the back end it added `src/assistant/tools/`, where a new
tool is one new file and one line in `list.ts`, and `src/handlers/continueAssistant.ts`.

Step c05 of `docs/CONVERSATIONAL_PLAN.md` (2026-11-21) added to `texts.ts` the sentences of a
proposal (`changes`, one function per change tool, which words the facts the server read) with
the booking's in both language files. In the back end it added `src/assistant/proposal.ts`,
`confirm.ts` and `decline.ts`, `src/assistant/tools/bookAppointment.ts` and
`tools/changeHandlers.ts`, and the handlers `confirmProposal.ts` and `declineProposal.ts`. A new
change tool is one new file, one line in `list.ts`, one line in `changeHandlers.ts` and one
function of `changes` in each language.

Step c06 of `docs/CONVERSATIONAL_PLAN.md` (2026-11-22) added `tools/cancelAppointment.ts`,
`tools/changeAppointment.ts` and `tools/setAppointmentNote.ts` with their three sentences in
`changes`, and `tools/facts.ts`: what the confirmations read in common (the instant of a local
date and time, the free slot at an instant, the appointment an id stands for).

Step c07 of `docs/CONVERSATIONAL_PLAN.md` (2026-11-22) added the Administrator's tools,
`tools/listUsers.ts`, `tools/listPatterns.ts`, `tools/updateSettings.ts`, `tools/createType.ts`,
`tools/editType.ts` (named `renameType.ts` until the capacity of a type, `docs/CAPACITY_PLAN.md` step u6) and `tools/deleteType.ts`, with their four sentences in `changes` and two
kinds of read (users, patterns). `tools/facts.ts` gained the reads of the present settings, the
present types and the users' list.

Step c08 of `docs/CONVERSATIONAL_PLAN.md` (2026-11-22) added the tools of the opening hours,
`tools/createPattern.ts`, `tools/updatePattern.ts`, `tools/deletePattern.ts`,
`tools/setDateOverride.ts`, `tools/deleteDateOverride.ts`, `tools/createOneOffWindow.ts` and
`tools/deleteOneOffWindow.ts`, with their seven sentences in `changes`. `tools/facts.ts` gained
the reads of the present patterns and of one day's hours, and `tools/result.ts` a refusal with
its list of appointments made small.

Step m6 of `docs/EMAIL_PLAN.md` (2026-11-25) added `tools/sendCalendarMail.ts`, the assistant's
tool for a mail, with its sentence `sendCalendarMail` in `changes` (the type `MailSummary`) and
the kind of read `details`.

The languages (`docs/MULTILANGUAGE_PLAN.md` steps l2, l6, l7 and l8, 2026-11-27) added
`shared/src/language/`: `languages.ts` (the one list `SUPPORTED_LANGUAGES`, the schema
`Language`, each language's own name, `readLanguage` for a stored value, `chooseLanguage` among a
browser's languages) and `formats.ts` with `formats.en.ts` and `formats.it.ts` (the names of days
and months, and the ways a date is written). `shared/src/mail/texts.ts` became the type
`MailTexts` and the functions that take a language, with the words in `texts.en.ts` and
`texts.it.ts`: the three mails, the Excel file's headings, statuses, reasons, sheet and file
names, and the invitation. `shared/src/assistant/languages.ts` is gone: the assistant uses the one
list, and each language's texts hold the notes Claude is given (`notes`). The words of the front
end's pages are not in `shared/`: they are in `frontend/src/texts/`.

What stays out of `shared/`: the DynamoDB item shape (`MessageItem`), the authorizer context,
the logger, and everything that imports
`aws-lambda` types or the AWS SDK.

---

## 7. The front-end folder

The front end is a browser single-page application in TypeScript built to static files
(decided 2026-11-04). Its own architecture document, `docs/FRONTEND_ARCHITECTURE.md`, fixes the
view layer (2026-11-16: plain HTML and CSS with one TypeScript module script, no framework; the
folders for the views in its section 9; 2026-11-19: the build and the dev server, its section 12)
and, since 2026-11-21, the hosting and the deployment (its section 13: decided, written and
deployed; the order of work was `docs/FRONTEND_DEPLOY_PLAN.md`, steps 70 to 73, done). This
section only fixes what the folder
must look like so that it fits the repository:

- `frontend/package.json`, name `frontend`, depends on `@shared-calendar/shared`; scripts
  `dev`, `build`, `typecheck`, `lint`, `test:unit`, `verify`, `deploy`, so that the root
  scripts of section 5 pick it up with no change.
- Builds to `frontend/dist/` (git-ignored). Nothing in `backend/` is touched by a front-end
  build or deploy, and the other way round. The build is `frontend/scripts/build.mjs` (esbuild,
  already a development dependency of the root): no Vite, no configuration file of a tool. It
  takes the API's URL, Cognito's URL and the client id from three environment variables
  (`docs/FRONTEND_ARCHITECTURE.md` section 12.1).
- Its hosting (a private S3 bucket behind CloudFront, `docs/FRONTEND_ARCHITECTURE.md`
  section 13) is a **separate** SAM template and stack, `frontend/template.yaml`, stack
  `shared-calendar-web`, so that the back-end stack `shared-calendar-api` is never
  changed by a UI release. The front end's deploy command reads the back end's `ApiUrl` and
  `UserPoolClientId` from the back-end stack outputs at build time (the way
  `backend/scripts/target.sh` does), never from a file committed in the repository.
  `frontend/samconfig.toml` holds that stack's name and region and nothing of a deployment.
- Local development: the front end's dev server (`npm run dev -w frontend`,
  `frontend/scripts/dev.mjs`) passes `/api` on to `http://127.0.0.1:3000` (the local API of
  `npm run local:api -w backend`) and `/cognito` to `http://localhost:9229` (cognito-local), and
  reads the client id from `backend/env.local.json`, so the whole application runs on the laptop,
  which keeps requirement N5 true for the UI too.
- It validates input with the same `shared/` schemas the API uses, so a username the UI
  accepts is one the API accepts.

What exists:

- **The services layer, since 2026-11-05** (brief `prompts/03-frontend-services/31-implement-login-service.md`, design
  `docs/FRONTEND_SERVICES.md`): plain TypeScript with `rxjs` and `shared/`, in `src/services/`,
  with `typecheck`, `lint`, `test:unit` and `verify`.
- **The foundation of the view layer, since 2026-11-19** (`docs/FRONTEND_VIEW_PLAN.md` step 60,
  design `docs/FRONTEND_ARCHITECTURE.md`): `index.html`, `style.css`, `src/main.ts`, `src/views/`
  (the shell and the login view), `scripts/` (the build and the dev server), the scripts `dev`
  and `build`, and `happy-dom` for the views' tests, the package's one development dependency of
  its own (section 4.1).
- **The logic layer and the week calendar, since 2026-11-19** (`docs/FRONTEND_VIEW_PLAN.md` step
  61): `src/logic/` (`texts.ts`, `week.model.ts`, `week.screen.ts`: plain TypeScript and RxJS,
  no DOM), `src/views/week.view.ts`, the navigation by the URL's hash in `src/views/shell.ts`,
  and `scripts/seed-local.mjs` with the script `seed:local`, which gives the local calendar two
  types, a few weekly patterns and a few appointments through the local API.
- **Booking and cancelling, since 2026-11-19** (`docs/FRONTEND_VIEW_PLAN.md` step 62):
  `src/logic/booking.ts` and `src/logic/appointment.detail.ts`, the two dialogs of the week (the
  book dialog and an appointment's detail) in `index.html` and `src/views/week.view.ts`, and in
  `src/views/shell.ts` the `AppointmentsService` and the `UsersService` of each session. No new
  file outside those two, no new script and no new dependency.
- **"My appointments", since 2026-11-19** (`docs/FRONTEND_VIEW_PLAN.md` step 64):
  `src/logic/appointments.model.ts` and `src/logic/appointments.screen.ts`,
  `src/views/appointments.view.ts`, and `src/views/detail.view.ts`: the appointment's detail,
  moved out of `week.view.ts` because two views now mount it (its dialog is in `index.html`
  after the screens, in none of them). In `src/views/shell.ts` the second entry of the table
  of screens and the `CalendarSettingsService` of each session. No new script and no new
  dependency.
- **The settings, since 2026-11-19** (`docs/FRONTEND_VIEW_PLAN.md` step 65):
  `src/logic/settings.model.ts` and `src/logic/settings.screen.ts`,
  `src/views/settings.view.ts`, and in `src/views/shell.ts` the third entry of the table of
  screens. No new script and no new dependency.
- **The users, since 2026-11-20** (`docs/FRONTEND_VIEW_PLAN.md` step 66):
  `src/logic/users.model.ts` and `src/logic/users.screen.ts`, `src/views/users.view.ts` (the
  form, the list and the screen's dialogs, the invitation's last
  look and the removal's, which are in `index.html` inside the screen's element), and in `src/views/shell.ts` the fourth entry of
  the table of screens. No new script and no new dependency.
- **The availability types and the weekly patterns, since 2026-11-20**
  (`docs/FRONTEND_VIEW_PLAN.md` step 67): `src/logic/availability.model.ts`,
  `src/logic/conflicts.ts` (the appointments in the way of a refused change, which the next
  step uses too) and `src/logic/availability.screen.ts`, `src/views/availability.view.ts` (the
  two forms, the two lists and the screen's three dialogs, which are in `index.html` inside
  the screen's element), and in `src/views/shell.ts` the fifth entry of the table of screens
  with the `AvailabilityTypesService` and the `AvailabilityRulesService` of each session. No
  new script and no new dependency.
- **A single date of the availability, since 2026-11-20** (`docs/FRONTEND_VIEW_PLAN.md`
  step 68; date overrides and one-off windows): `src/logic/date.model.ts` and
  `src/logic/date.screen.ts`, the screen's second logic object; `src/views/date.view.ts`,
  the screen's second view, for its third part; `src/views/availability.parts.ts`, what the
  screen's two views share (the look-up of a form, the choices of a list, the conflicts
  list, and the one dialog that confirms). The same entry of the table of screens mounts
  both views and starts both objects, and each session has a second `CalendarService` for
  this part. No new script and no new dependency.

**The view layer is complete** (2026-11-20, `docs/FRONTEND_VIEW_PLAN.md` step 69): every screen
of that plan's section 3 exists, and the plan is done. The folder holds nothing of the trial
that came before the choice: its two prototypes were in a folder `prototypes/` at the root,
outside the workspaces, and were deleted at that step (they are in git history; commit
`f2ade74` is the last that holds them). The walk through every screen in a browser, the check
to repeat after a later change, is `docs/FRONTEND_WALK.md`, walked by hand or by the files of
`frontend/tests/walk/` (`npm run walk -w frontend`).

- **The hosting's template and the deploy command, since 2026-11-21**
  (`docs/FRONTEND_DEPLOY_PLAN.md` step 70, design `docs/FRONTEND_ARCHITECTURE.md` section 13):
  `template.yaml` (six resources: the bucket, its policy, the origin access control, the
  function that removes `/api`, the response headers policy, the distribution), `samconfig.toml`,
  `scripts/deploy.sh` with the script `deploy` (and its `--dry-run`), and `verify` ending with
  `sam validate --lint` of the template, so it needs the SAM CLI. At the root,
  `scripts/deploy-gate.sh` (section 4.5). No new dependency, and no new generated file: the
  deploy uploads `frontend/dist/`.
- **Logout, since 2026-11-21** (`docs/FRONTEND_DEPLOY_PLAN.md` step 71, design
  `docs/FRONTEND_SERVICES.md` section 20): `src/services/logout.service.ts` and
  `logout.types.ts`; `cognito.ts` gains the `RevokeToken` request; the `LoginService` and the
  `RefreshService` gain `reset()`; the shell's "Sign out" calls the service
  (`src/views/shell.ts`). Tests: `tests/unit/services/logout.service.test.ts` and
  `tests/integration/logout.service.test.ts`, the latter with its page
  `docs/journeys/frontend/logout.md`. No new dependency, no new allowed import.
- **The password screen, since 2026-11-23** (`docs/CHANGE_PASSWORD_PLAN.md` step p3):
  `src/logic/password.model.ts` and `src/logic/password.screen.ts`, `src/views/password.view.ts`
  (its element `#password` in `index.html`), the sixth entry of the table of screens in
  `src/views/shell.ts`, the bundle's fourth constant (`scripts/bundle.mjs`, `scripts/dev.mjs`,
  `src/main.ts`) and its test, `tests/unit/scripts/bundle.test.ts`. No new script and no new
  dependency.
- **Times on 5-minute steps, since 2026-11-25** (`docs/SLOT_STEP_PLAN.md` steps s4 and s5):
  `src/logic/times.ts`, a time as two lists, an hour and a minute, with the end a start sets;
  `src/views/time.parts.ts`, the two lists of one time in a form, used by the availability's
  two views and the week's book dialog; their tests `tests/unit/logic/times.test.ts` and
  `tests/unit/views/time.parts.test.ts`. No new script and no new dependency.
- **"Choose your password", since 2026-11-25** (`docs/EMAIL_PLAN.md` step m7): the first sign-in
  with a temporary password. `src/logic/choose-password.screen.ts` and
  `src/views/choose-password.view.ts` (its element `section.first-password` inside `#login`);
  `cognito.ts` gains `RespondToAuthChallenge`, `login.service.ts` the challenge. In the back end,
  `backend/scripts/test-user.sh` (`npm run test-user -w backend -- local <username>`). No new
  dependency.
- **The forgotten password, since 2026-11-30** (`docs/ARCHITECTURE.md` section 6.11):
  `src/services/forgot-password.service.ts` and `.types.ts`, `src/logic/forgot-password.screen.ts`
  and `src/views/forgot-password.view.ts` (its element `section.forgot-password` inside
  `#login`), each with its unit test; `cognito.ts` gains the two targets. In the back end the
  invitation function words the code's mail too (`shared/src/mail/texts.*.ts`). No new
  dependency, no new function, no journey.
- **The languages, since 2026-11-27** (`docs/MULTILANGUAGE_PLAN.md` steps l3 to l5 and l8,
  design `docs/MULTILANGUAGE_ARCHITECTURE.md` section 5): `src/texts/` (`texts.ts`, the type
  `PageTexts` and the budgets; `texts.en.ts`, `texts.it.ts`; `operator.ts`, who runs the platform; `padded.ts`, the test language of
  `?padded`, used by the views' tests and the dev server only), under the same lint rules as
  the logic layer (no DOM, no global). `src/views/page-texts.ts` fills the keys `index.html`
  holds instead of words (`data-text`, `data-label`); `src/logic/language.ts`, the page's
  language and its texts, page-wide; `src/services/language.service.ts` and
  `language.types.ts`, the person's language read and written at Cognito (`GetUser`,
  `UpdateUserAttributes`); `src/services/language-memory.ts`, the language this browser
  remembers. The bundle's constant `DEFAULT_LANGUAGE` (`scripts/bundle.mjs`), which the
  deployment fills from the API stack's output. No new dependency.
- **The person's screens, since 2026-11-29** (`docs/MULTI_CALENDAR_PLAN.md` step cal14, design
  `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 13): `src/logic/calendars.model.ts`,
  `src/logic/calendars.screen.ts` and `src/views/calendars.view.ts`, "Calendars", the screen
  outside every calendar; `src/logic/details.screen.ts` and `src/views/details.view.ts`, "Your
  details", asked while a detail is missing; in `src/views/shell.ts` the second table,
  `PERSON_SCREENS`. Among the journeys, `tests/integration/two-calendars.test.ts` and
  `invitations.test.ts`, with their pages `docs/journeys/frontend/two-calendars.md` and
  `invitations-answered.md`, and `docs/journeys/frontend/users.md` for the block of the Users.
  No new dependency.
- **The super-user's screens, since 2026-11-29** (`docs/MULTI_CALENDAR_PLAN.md` step cal15,
  design `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 7 and 13):
  `src/services/calendars.service.ts` and `calendars.types.ts`, the five routes of a calendar's
  life; `src/logic/all-calendars.model.ts`, `src/logic/all-calendars.screen.ts` and
  `src/views/all-calendars.view.ts`, "All calendars", which a super-user finds in the place of
  "Calendars"; `src/logic/calendar-name.screen.ts`, the settings' "Calendar name", whose view
  function is in `src/views/settings.view.ts`. Among the journeys,
  `tests/integration/calendars.test.ts`, with its page `docs/journeys/frontend/calendars.md`.
  No new dependency.

**The hosting is deployed** (2026-11-21, `docs/FRONTEND_DEPLOY_PLAN.md` step 72; the record is
`docs/RUNBOOK.md` section 5.5), as the stack `shared-calendar-web`. What the folder holds and
what the stack holds:

| | In `frontend/`, committed | In the stack `shared-calendar-web`, in AWS |
|---|---|---|
| The hosting | Its description: `template.yaml`, `samconfig.toml` | Six resources: the bucket, its policy, the origin access control, the function that removes `/api`, the response headers policy, the distribution |
| The page | Its sources: `index.html`, `style.css`, `src/`; built into `dist/` (git-ignored) at every release | The bucket's four objects, uploaded by the deploy command: `index.html`, `style.css`, `app.js`, `app.js.map` |
| The values of a deployment | None: no address and no id | The parameter `ApiDomain`; the outputs `PageUrl` (the page's address), `BucketName`, `DistributionId` |

A release reads the two stacks and writes nothing back into the folder. Logout
(`docs/FRONTEND_DEPLOY_PLAN.md` step 71) is built and deployed with the page. That plan is done,
with checks at the deployed page still owed: they are the open items of `docs/RUNBOOK.md`
section 5.5.

---

## 8. Documentation and prompts

`docs/` and `prompts/` stay at the root: they are the history and the truth of the whole
repository, they cross-reference each other, and `CLAUDE.md` points at them.

- A document about one component carries the component in its name:
  `docs/FRONTEND_ARCHITECTURE.md`, `docs/FRONTEND_IMPLEMENTATION_PLAN.md`. The existing
  back-end documents keep their names (`ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`,
  `RUNBOOK.md`) to break no link; the day the front-end documents arrive they may be renamed
  with a `BACKEND_` prefix in one commit that also fixes every reference.
- Repository-wide documents have no prefix: this one, `AWS_ACCOUNTS.md`, `NEW_ACCOUNT.md`,
  `COMMANDS.md` (every command with its notes, and the local stack's quirks).
- Guidance for Claude Code is not in `docs/`: the root `CLAUDE.md` holds what every session
  needs, `backend/CLAUDE.md`, `frontend/CLAUDE.md` and `shared/CLAUDE.md` what concerns one
  package, `.claude/rules/` what concerns some kinds of file. The root file's last section
  ("Changing these files") says what goes where.
- `docs/journeys/` explains the integration journeys in simple words, one page per `describe`
  block, for a developer new to the project. These pages are not a source of truth: they explain
  the tests, and the documents above win. `docs/journeys/README.md` holds the format and the list
  of pages, `PLAN.md` the plan of the pages still to write, `concepts.md` the ideas several pages
  share.
- `docs/RENAME_PLAN.md` says why Hello World (`/hello`, `…hello-messages`) kept its name when
  the project became "shared-calendar".
- `docs/DEVELOPMENT_METHOD.md` describes, for a reader who is not a developer, the method the
  project was developed with: the path of a piece of work, who does what, what keeps it safe.
  It is not a source of truth: the rules win. `docs/DEVELOPMENT_METHOD_SHORT.md` is its short
  version, the key ideas with no figures.
- `docs/DEVELOPMENT_METHOD_GUIDE.md` is a guide to developing with an agent, for a developer or
  a Product Owner of any project: what to set up once, the path of one piece of work step by
  step, how a mistake becomes a rule, and the method's limits. This project is its source of
  examples only. It is not a source of truth: the rules win.
- `docs/DEVELOPMENT_METHOD_REVIEW.md` reviews that guide against what the AI labs and well-known
  practitioners publish on developing with agents: the sources read, the findings with their
  verdicts, the changes proposed. It is not a source of truth, and its changes are not made.
- `docs/METHOD_AGENTS_QUESTIONS.md` answers three questions of the Product Owner on the second
  reader and the test writer: why agents and not skills, who mends what the reader finds, and
  who mends a wrong test. It is not a source of truth: the rule of a plan's step and the two
  agents' files win.
- `prompts/` holds one numbered folder per theme of the work, in the order the themes were
  taken up (`01-first-api/`, `12-email/`, `15-multi-calendar/`), whichever component a brief
  concerns. A brief goes in its theme's folder and is numbered in sequence inside it; a new
  theme gets the next number. A brief moves only with every reference to it. A brief, and a
  plan's step, names no checks: a step's acceptance check is its level, which `npm run check`
  chooses from the files it changes (`docs/ARCHITECTURE.md` section 8.1); a brief says only
  what a person must look at that no check sees.

---

## 9. Generated and ignored files

The root `.gitignore` patterns (`node_modules/`, `.aws-sam/`, `dist/`, `coverage/`,
`.cognito/`, `*.local.json`, `.verify-ok`, `.walk-ok`, `.env*`) have no leading slash, so they match at any
depth and need no change. After the move the generated files appear here:

| File or folder | Where | Written by |
|---|---|---|
| `node_modules/` | root only (hoisted) | `npm install` |
| `backend/env.local.json` | backend | `local-seed.sh` |
| `backend/.cognito/` | backend | cognito-local (volume `./.cognito` of `backend/docker-compose.yml`) |
| `backend/.aws-sam/` | backend | `sam build` |
| `backend/.verify-ok` | backend | `verify.sh` |
| `frontend/.walk-ok` | frontend | a green walk of a change or of a release (`frontend/tests/walk/run.mjs`) |
| `backend/coverage/`, `shared/coverage/`, `frontend/coverage/` | each package | vitest |
| `frontend/dist/` | frontend | esbuild (`npm run build -w frontend`, `frontend/scripts/build.mjs`) |

---

## 10. How it was applied

Applied on 2026-11-04 as plan step 20 (brief `prompts/02-monorepo/21-step-20-implementation.md`): every
file moved with `git mv`, so `git log --follow` shows its history from before the move. The
lock file was carried over rather than regenerated, so no dependency version changed.
`docs/ARCHITECTURE.md` v10 records the move and points here for the layout.
