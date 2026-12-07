# frontend/

Package `frontend`: the browser's services layer and its view layer, both complete for the
calendar; the assistant is a panel at the bottom of every screen, not a screen
(`docs/FRONTEND_ARCHITECTURE.md` section 6.1); "Password", last for both roles, changes one's
own password. It runs locally and is deployed as the stack `shared-calendar-web`
(`docs/FRONTEND_ARCHITECTURE.md` section 13). This file adds to the root `CLAUDE.md`, whose
rules all apply here. Paths in this file are relative to `frontend/`.

What each file holds is in the documents, not here: the services in
`docs/FRONTEND_SERVICES.md`; the page, the views and the shell in
`docs/FRONTEND_ARCHITECTURE.md` sections 4 and 6; the logic layer in its section 5.1 (one row
per file); the sizes in its section 7.1. The layout: `docs/FOLDER_STRUCTURE.md` section 7. The
commands in full (`dev`, `seed:local`, `build`, the integration tests, `deploy`):
`docs/COMMANDS.md` sections 4, 5 and 6.

After a change to the view layer, walk the screens it changes: `npm run walk -w frontend --
--changed` chooses from the files changed (`docs/FRONTEND_WALK.md` section 1), and
`npm run check` runs it with the rest of the change's level. A change of the screens alone is
tried on a phone and released by the fast lane: `.claude/rules/screen-changes.md`, which loads
with those files. When a screen changes what one of its checks says, the check and its file of
`tests/walk/` change in the same commit. The rules for the views' tests, the page and the style
sheet load on their own when those files are touched (`.claude/rules/frontend-views.md`).

## Folder map

- `package.json` (deps `rxjs`, `@shared-calendar/shared`; dev deps `happy-dom` and `playwright`,
  pinned to one version; scripts `dev`, `build`, `seed:local`, `walk`, `walk:reset`, `typecheck`, `lint`, `test:unit`, `test:integration`, `verify`,
  `deploy`), `tsconfig.json` (ES2022 + DOM + DOM.Iterable, no node types), `vitest.config.ts`.
  `template.yaml` (the hosting: a private bucket behind a CloudFront distribution) and
  `samconfig.toml` (its stack's name and region).
- `src/services/`: `session.store.ts`; `cognito.ts`, `api.ts` and `jwt.ts`, the building
  blocks; then one `<name>.service.ts` + `<name>.types.ts` per service: `login`, `refresh`,
  `logout`, `hello`, `users`, `calendar-settings`, `availability-types`, `availability-rules`,
  `calendar`, `appointments`, `assistant`, `change-password` (straight at Cognito, no route), `me`,
  `calendars` (a calendar's life, built with no calendar), `calendar-privacy` (a calendar's own privacy notice, the calendar an argument of each method), `assistant-settings` (a calendar's assistant: its own key and the platform's, the calendar an argument of each method; **the key typed is in one request's body and in no state, result or field**), `mail`, `mail-settings`, `language` (the person's `locale`, straight at Cognito), `forgot-password` (a code asked for and a new password set, straight at Cognito, with no token); and
  `language-memory.ts`, the one entry of the browser's storage.
  One result/state pair per method, except `assistant`: one stream, `outcome$`, for its six
  calls. Input checked with the shared schemas before sending. Tokens live only in the
  `SessionStore`: no result, state or service field holds one.
- `index.html`: all the markup, everything `hidden`: the privacy notice `#privacy`, shown at
  `#/privacy` to anybody; the login `#login`, which also holds
  "Choose your password" and the forgotten password; the frame `#app` with
  the header, the navigation and `main.screen`, which holds `#calendars`, `#all-calendars` (a
  super-user's, shown in the place of `#calendars`) and `#details`, the
  screens that belong to no calendar, and one element per screen (`#week`,
  `#appointments`, `#settings`, `#users`, `#availability`, `#password`, `#me`), each with its dialogs and its
  `<template>`s; and, in no screen, `dialog#detail` and the assistant's panel `#assistant`. One module script `app.js`, one style
  sheet, nothing inline. No range, pattern, length or choice of a list is written in the page:
  the script sets them.
- `style.css`: the one style sheet.
- `src/main.ts`: the bundle's entry, one statement, the only file that knows `API_URL`,
  `COGNITO_URL`, `CLIENT_ID`, `DEFAULT_LANGUAGE`, and `SKIP_GLOBAL_SIGN_OUT` and
  `TEST_LANGUAGE` (both true only in the dev server's bundle).
- `src/views/`: `shell.ts` (`runShell`, `mountShell`, the table `SCREENS`, the table
  `PERSON_SCREENS` of the screens outside a calendar, `sessionObjects`:
  new services and logic objects per person and per calendar, a second `CalendarService` for a
  single date, never the week's; the assistant's panel, mounted once per calendar on screen and
  once for the screens outside a calendar, and in no row of `SCREENS`; the address `#/calendars/<calendarId>/<screen>`, the person's
  calendars and the role in each from `GET /me`, a super-user's from `GET /calendars`; who lands where:
  `docs/FRONTEND_ARCHITECTURE.md` section 6); one `<name>.view.ts` per view, `mount<Name>(root, deps): Subscription`: `login`,
  `week`, `appointments`, `settings` (with the parts "Daily e-mail", "Calendar name" and "Privacy notice of this calendar"), `calendar-privacy` (the dialog of a calendar's own notice, no screen: mounted by the shell as the assistant's panel is, opened from under a calendar's screens and from an invitation), `users`, `availability` and `date` (two views of one
  screen), `assistant`, `me`, `calendars`, `all-calendars` (a super-user's), `details` ("Your details", asked while a detail is
  missing), `password`, `choose-password` and `forgot-password` (both beside the login, on `#login`); `detail.view.ts`, the dialog two views mount; `availability.parts.ts`, the
  helpers the availability's two views share, with `mountConfirm`; `profile.parts.ts`, the three
  details' fields and the Edit dialog, shared by `details` and `me`; `time.parts.ts`, the two
  lists (hour, minute) of one time in a form; `page-texts.ts`, which fills the page's keys.
- `src/texts/`: every word of the page: `texts.ts` (the type `PageTexts`, the budgets,
  `pageTexts`), one object per language (`texts.en.ts`, `texts.it.ts`), `operator.ts` (who runs the platform,
  as the privacy notice names them), and `padded.ts`, the
  test language of `?padded` (dev server and tests only). Same lint rules as `src/logic/`.
- `src/logic/`: pure models (`texts.ts`, `language.ts`, `week.model.ts`, `booking.ts`,
  `appointment.detail.ts`, `appointments.model.ts`, `settings.model.ts`, `users.model.ts`,
  `availability.model.ts`, `conflicts.ts`, `date.model.ts`, `assistant.model.ts`,
  `password.model.ts`, `profile.model.ts`, `me.model.ts`, `calendars.model.ts`, `all-calendars.model.ts`, `daily-mail.model.ts`, `times.ts`) and one class
  per screen, and one for the panel, with one stream and `start()` (`week.screen.ts`,
  `appointments.screen.ts`, `settings.screen.ts`, `users.screen.ts`, `availability.screen.ts`,
  `date.screen.ts`, `assistant.screen.ts`, `password.screen.ts`, `me.screen.ts`,
  `calendars.screen.ts`, `all-calendars.screen.ts`, `details.screen.ts`;
  `choose-password.screen.ts`, the first sign-in's new password, and `forgot-password.screen.ts`,
  the forgotten password's two steps, both page-wide; `mail.screen.ts`,
  the week's "E-mail…" dialog; `daily-mail.screen.ts`, the settings' "Daily e-mail";
  `calendar-name.screen.ts`, the settings' "Calendar name"; `privacy-notice.screen.ts`, the
  settings' "Privacy notice of this calendar"; `assistant-settings.screen.ts` with
  `assistant-settings.model.ts`, the settings' "Assistant" (the calendar's own key, never kept in
  a state, and whether it may use the platform's); `calendar-privacy.screen.ts`, the dialog that
  shows a calendar's own notice).
- `scripts/` (Node, outside the browser's lint rules): `bundle.mjs`, `build.mjs`, `dev.mjs` with
  `lan.mjs`, its deciding part for `--lan` (tested in `tests/unit/scripts/`),
  `seed-local.mjs`, `walk-reset.mjs` (the walk's state with no restart, `npm run walk:reset`) with
  `walk-state.mjs`, its deciding part, and `walk-seed.mjs`, the back end's seed as data, both
  tested in `tests/unit/scripts/`; and `deploy.sh`, the release of the page (`npm run deploy -w frontend`).
- `tests/unit/services/`, `tests/unit/logic/` (project `unit`, in node; `zone.ts`,
  `fixtures.ts`) and `tests/unit/views/` (project `views`, `happy-dom`; `page.ts`,
  `page.test.ts`, `shell.test.ts`) mirror `src/`; `tests/unit/scripts/bundle.test.ts` (project
  `unit`) holds the bundle's constants, with the tests of the walk's reset, of `lan.mjs`, of
  the page's security headers (`headers.test.ts`) and of the root's `scripts/check-walk.mjs`
  and `scripts/change-kinds.mjs`; `tests/walk/` walks `docs/FRONTEND_WALK.md` in a browser
  (`npm run walk -w frontend`; `.claude/rules/walk.md` loads with its files, and its `README.md`
  says what a green run proves; `levels.mjs` holds which walk a change asks for, `stamp.mjs` the
  stamp `frontend/.walk-ok` a green walk of a change or of a release leaves), with
  `tests/unit/walk/walk.test.ts` for its dates, its report and its levels; `tests/integration/` (`local.ts`,
  `login.service.test.ts`, `journeys.test.ts`, `logout.service.test.ts`, `calendar.test.ts`,
  `change-password.test.ts`, `forgot-password.test.ts`, `language.test.ts`, `profiles.test.ts`, `two-calendars.test.ts`,
  `invitations.test.ts`, `mail.test.ts` and `calendars.test.ts` (both with `local:lambda`), `mail-settings.test.ts`, `calendar-privacy.test.ts`, `calendar-assistant.test.ts` (it turns the second seeded calendar's assistant off and on again); `assistant.test.ts`, against the fake Claude only: `claude.ts`,
  tested in `tests/unit/integration/`) runs the services against the local stack.
- Generated, git-ignored: `coverage/`, `dist/`, `.walk-ok`.

## Rules that are easy to break

- `src/` imports only `rxjs`, `rxjs/fetch`, `rxjs/operators`, `@shared-calendar/shared` and
  relative files, and uses no Node global. vitest's types pull in `@types/node`, so the
  compiler does not stop a Node import in `src/`; ESLint does (root `eslint.config.js`). A new
  allowed import there is a design change: propose it first.
- No `innerHTML`, `outerHTML` or `insertAdjacentHTML` anywhere in `src/`; text goes in through
  `textContent`.
- No global `document` or `window` in `src/services` and `src/logic` (a parameter with that
  name is allowed). In `eslint.config.js` the block for those folders repeats the Node globals,
  because a later `no-restricted-globals` for the same files replaces the earlier list.
- A view never sees a token.
- No dialog has a `close` handler. A result is shown only in the dialog that asked for it.
- A teardown wipes what the view put in the page.
- `src/logic/` has no DOM, gets "now" passed in, and reads dates and times through `shared/`'s
  helpers in the calendar's zone, never the machine's.
- A word a person reads is never written in `index.html` or in a view or logic file: the page
  holds a key (`data-text`, `data-label`) and the word is in `src/texts/`, in every language.
  `?padded` on the dev server shows a missed word: it is the one without ⟦ ⟧.
- A new route's failure codes get their sentences in `src/texts/` (`failures`, read by
  `failureText` in `src/logic/texts.ts`); the assistant's four that the server words are
  `shared/`'s (`assistantTexts`).
- Nothing of a conversation is stored in the browser or logged.

## Tests

- `vitest.config.ts`: projects `unit` and `integration` like the back end (integration selects
  files only with `RUN_INTEGRATION=1`), `walk` (`tests/walk/*.walk.ts`, only with `RUN_WALK=1`,
  which `npm run walk -w frontend` sets; one file at a time, each after a reset), and `views` (`tests/unit/views/**`, environment
  `happy-dom`; `unit` stays in node and does not select that folder). `test:unit` runs `unit`
  and `views` with 100 % line coverage on `src/` (`src/main.ts` left out by name);
  `test:integration` runs `integration`.
- The services' unit tests stub `fetch` with `vi.stubGlobal` and real `Response` objects, no
  network, and use a service as a consumer would: subscribe first, then call.
- Tests that fake timers must fake `setInterval` too (RxJS's `timer` uses it), and keep test
  sessions within 24.8 days of the clock (the store's expiry `setTimeout` overflows beyond).
- An id that reaches a real service must be a ULID: the fixtures' `appt-…` ids are refused
  before any request.
- A comment of a test that names a fixture by a letter and a number, as the labelled items of
  the documents are named, is refused by lint: say it in words.
- The integration tests never reset the local `calendar` table and clean up after themselves;
  they need the `DYNAMODB_PORT` of `local:up`, since `local.ts` writes their throw-away people
  straight in the local stack. What they create, change and leave behind, and how many of a
  calendar's 20 invitations of the day a run spends: `docs/COMMANDS.md` section 4.
- When a journey changes, its page under `docs/journeys/` changes in the same commit; the
  `describe` carries the pointer comment
  `// Explained in simple words in docs/journeys/<package>/<page>.md.` (format and list of
  pages: `docs/journeys/README.md`; the project skill `explain-journey` writes, checks and
  refreshes a page).
- Stopping a background `dev`: `pkill -f 'node scripts/dev[.]mjs'`, in a command that holds no
  other text matching it (a shell whose command line matches is killed too).

### The logic layer's tests

`tests/unit/logic/`, project `unit`, in node, no DOM.

- Fake services: plain objects, a subject for the stream, `vi.fn` for the methods; a
  `ReplaySubject(1)` for a result stream, which replays as the real one does. A fixed "now" is
  handed to the object under test, never a faked clock.
- Every file calls `useFarBrowserZone()` (`tests/unit/logic/zone.ts`) first: it sets
  `process.env.TZ` to `Pacific/Kiritimati` (UTC+14) and adds a test that the setting took, so a
  date or a time read in the machine's own zone is a wrong result. It relies on each test file
  running in a process of its own (vitest's default pool, `forks`).
- Calendar views for these tests and for the shell's come from `tests/unit/logic/fixtures.ts`
  (`view(monday, …)`, `appointment(…)`, `winterWeek()`).
- Cases to keep when the model changes: Rome in winter and in summer, a half-hour zone, the
  weeks of 2027-10-31 (clocks back) and 2027-03-28 (forward), a window ending at 24:00, an
  empty week, the hours widened, both roles.
