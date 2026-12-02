# Shared Calendar: the right level of testing for each change (plan)

**Version:** v9 (2026-12-02): step t7 done, the page released through the full lane and `v4.3.0` tagged; its note under the step. v8 (2026-12-02): step t6 done, its note under the step. v7 (2026-12-02): step t5 done but the look on the phone, its note under the step. v6 (2026-12-02): step t4 done, its note under the step. v5 (2026-12-02): step t3 done, its note under the step; the two checks t1 left, run. v4 (2026-12-02): step t2 done, its note under the step; stop for review before t3. v3 (2026-12-02): step t1 done, its note under the step. v2 (2026-12-02): the Product Owner accepted the seven decisions of section 10; next, step t1. v1 (2026-12-02): the plan, for the Product Owner's review. Nothing built.
**Brief:** `prompts/20-fast-feedback/fast-f01-review-test-levels.md`.
**Governed by:** `docs/ARCHITECTURE.md` section 8.1 (the deploy gate). On any conflict it wins and
this plan is fixed; step t6 writes the plan's decisions into it.
**Replaces:** `docs/FAST_FEEDBACK_PLAN.md` (commit `5414837`, deleted). What of it holds is kept
here; what changed is said in section 7.

---

## 1. The answer in short

- **Two moments, two tools, one table.** Before a commit, `npm run check` reads the files the
  change touches and runs the checks they need. Before a deploy, the deploy reads the files
  changed since the latest release `vX.Y.0` and asks for the proof they need. Both read one
  table, `scripts/change-kinds.mjs`. Nobody has to remember a level.
- **The checks with no Docker always run whole** (typecheck, the repository's lint, the three
  packages' unit tests: about 80 s). What a change chooses is the slow part: the journeys, the
  front end's integration tests, the walk.
- **A screen is released by a fast lane**: the walk of the change, not the back end's whole
  `verify` nor the release's walk. About 5 minutes instead of 14.
- **Six gaps closed**: no gate asks for a walk before a page's release; no gate runs the front
  end's integration tests; the page's deploy skips the repository's lint and the audit; the IAM
  rules, the page's security headers and the handlers' coverage are held by no test.
- **A phone tries a screen** against the local stack before any deploy: `npm run dev -w frontend -- --lan`.

---

## 2. Today

### 2.1 What runs, and how long

Measured on this machine (2026-12-02), or taken from `docs/WALK_PLAN.md` section 7.3.

| Check | Time | When, today | Who decides |
|---|---|---|---|
| `npm run typecheck` (every package) | 10 s | before a commit | a rule (root `CLAUDE.md`) |
| `npm run lint` (root: ESLint, the `#` comments, `check-walk.mjs`) | 6 s | before a commit | a rule |
| `test:unit`: back end 11 s, front end 45 s, `shared/` 4 s | 60 s | before a commit | a rule |
| `npm audit`, `sam validate --lint` | 1 s, 4 s | inside `verify` | the gate |
| The journeys the step adds or changes | varies | before a commit | a rule |
| The walk `-- --changed` | 40 s to 2 min a screen; 6.5 min the whole English walk | before a commit | the walk chooses; running it is a rule |
| Back end's `verify` (static, unit, every back-end journey) | about 4 min | before **any** deploy | the gate (`.verify-ok`, 30 min) |
| Front end's `verify` (static, unit, template lint) | about 1 min | inside the page's deploy | the deploy |
| Front end's integration tests | not measured (step t1) | the "full regression" | a rule; no gate |
| The release's walk | about 7 min | before a page's release | `docs/RUNBOOK.md` step 3; no gate |
| The page's deploy (build, upload, invalidation, four checks) | about 3 min | | |
| `smoke` | about 2 min | after the API's deploy | `docs/RUNBOOK.md` step 5 |
| `assistant:eval` (paid) | about 4 min, about 53 cents | before a deploy that changes the assistant's instructions, a tool or the model | `docs/COMMANDS.md` section 3.4; no gate |

### 2.2 Waste: checks that the change cannot make fail

- **W1. A screen's release re-proves what did not change**: the back end's `verify` (4 min) and
  the release's walk (7 min), where the walk of the change (under 2 min) holds every file it
  touched. 14 minutes where 5 do.
- **W2. A commit of documents after `verify` voids the stamp**: the stamp names one commit, so
  a typo fixed in `docs/RUNBOOK.md` between `verify` and the deploy costs 4 minutes more.
- **W3. A change of documents runs typecheck and the unit tests** (70 s) by the rule; only the
  lint can fail (a renamed section breaks a comment's reference).
- **Kept on purpose:** a change of one package runs the other packages' unit tests too (15 s at
  most). Choosing per package would add a table to keep true and save almost nothing.

### 2.3 Gaps: real risks that no check covers

- **G1. The page's deploy asks for no walk.** The release's walk is a step of the runbook; a
  page can ship with no walk at all.
- **G2. No gate runs the front end's integration tests**, the services against the API. A back
  end change that breaks the page's services passes the API's gate; a change of a service passes
  the page's.
- **G3. The page's deploy skips the repository's lint**: `check-walk.mjs` and the `#` comments
  of `frontend/template.yaml` and `frontend/scripts/*.sh` are checked only by the root
  `npm run lint`. It skips `npm audit` too, once the back end's stamp no longer comes with it.
- **G4. The IAM rules are held by review alone**: no wildcard, one role per function, the
  mailer's `identity/*` as the one exception. `sam validate --lint` does not look.
- **G5. The page's security headers are checked only after the upload** (the deploy's first
  check). A weaker `frontend/template.yaml` is live before anything says so.
- **G6. The back end's handlers are not held at 100 % coverage**: `backend/vitest.config.ts`
  covers `src/lib`, `src/assistant`, `src/functions`. They are at 100 % today (measured); nothing
  keeps them there. They hold each route's rules.
- **G7. The paid evaluation of the assistant** is a rule; the API's deploy does not know when it
  is owed.
- **G8. `--changed` reads `git diff` with renames**: a file moved out of `services/` reads as a
  new file of its new folder only, and its old path disappears.
- **G9. Remembered only:** `CLAUDE.md` under 200 lines; a changed journey's page in
  `docs/journeys/`.

---

## 3. The levels

A change is all its files: its level is the highest one any of them asks for. A file in no row
is "everything else": the full level. **Safety-critical files are never in a light row**: the
services and the session store (the tokens), `shell.ts` and `main.ts`, both templates (IAM,
the security headers), `backend/src` and `shared/` (the API's rules and contract).

| Kind of change (paths) | Before a commit (`npm run check`) | Before a deploy (the deploy asks) |
|---|---|---|
| **Documents**: `docs/`, `prompts/`, `*.md`, `.claude/` | the root lint | nothing to deploy; an earlier stamp stays valid |
| **Tests**: `*/tests/**`, but the walk's runner (`frontend/tests/walk/*.mjs`) | static, unit; the journey files and walk files changed | nothing to deploy; an earlier stamp stays valid |
| **A screen**: `frontend/src/views/` but `shell.ts`, `frontend/src/logic/`, `frontend/src/texts/`, `frontend/style.css`, `frontend/index.html` | static, unit; the walk `--changed` | **the page, fast lane**: the walk of the change since `vX.Y.0` (`frontend/.walk-ok`); in the deploy, the root lint, `audit`, the front end's `verify` |
| **The page's plumbing**: `frontend/src/services/`, `shell.ts`, `main.ts`, `frontend/scripts/` | static, unit; the front end's integration tests; the walk `--changed` | **the page, full lane**: `.verify-ok` (now with the front end's integration tests) and the release's walk |
| **`shared/`** | static, unit; the back end's `verify`; the walk `--changed` | the API, then the page, full lane |
| **The back end's code**: `backend/src/` | static, unit; the journeys changed or added | the API: `.verify-ok`, then `smoke`. The assistant's instructions, tools or model: the evaluation's stamp too (decision 5) |
| **A template or a permission**: `backend/template.yaml`, `frontend/template.yaml`, `samconfig.toml` | static (both templates' lint), unit (the IAM and headers tests of step t2) | as the back end's code; the page's template: full lane |
| **Scripts and tooling**: `scripts/`, `backend/scripts/`, `eslint.config.js`, the vitest and tsconfig files, the walk's runner | static, unit; the walk `--changed` for the walk's runner | full lane for both stacks |
| **Dependencies**: `package.json`, `package-lock.json`, `.nvmrc` | static, unit, `audit`, the back end's `verify` | full lane for both stacks |
| **A release `vX.Y.0`** | | the full regression: root `verify` (with the front end's integration tests), the release's walk, both deploys, `smoke`, section 7 of the walk by a person, a sign-in on the phone |

Why `logic/` is in the screen row: it is pure, holds no token, calls services only through the
interfaces the shell hands it (a lint rule of step t2 makes it so for good), and the API checks
every call on the server whatever the page asks. A wrong logic shows a wrong screen, which the
walk and the 100 % coverage catch.

---

## 4. Chosen by the tools

### 4.1 One table: `scripts/change-kinds.mjs`

A pure function `kindsOf(changes)`: the list of `{path, mode}` of a diff → the kinds of
section 3, each with the first path that put it there. Its tests in
`frontend/tests/unit/scripts/`, where `check-walk.mjs` is tested. The walk keeps its own table
(`levels.mjs`): which walk for which file. The diff is always read with `--no-renames`, so a move
is a deletion and an addition (G8), and a symbolic link is never a light kind.

### 4.2 Before a commit: `npm run check`

- Reads the changes since `HEAD`, untracked files included (`-- <commit>` for another base),
  prints each file's kind and the checks they need, then runs them in order and stops at the
  first failure. `-- --plan` prints and runs nothing.
- Runs the walk through `npm run walk -w frontend -- --changed`, the journeys through vitest with
  the file names, the front end's integration tests whole.
- **Starts nothing.** When a check needs the local stack or the page and they do not answer,
  it stops: `check: the journeys need the local stack: npm run local:up -w backend, local:api,
  local:lambda (ask first).` It never runs two things that share the stack at once.
- Warns (does not refuse) when a journey file changed and its page in `docs/journeys/` did not.
- Writes no stamp: the commit is not the deploy.

### 4.3 Before a deploy: lanes and stamps

- **The baseline** is the highest tag `vX.Y.0` (`v4.2.0` today). `HEAD` must descend from it. On
  its commit everything outside the screen and documents rows is what the full gate passed and
  what both stacks run. It is tagged by hand at the end of a full release, on the record's
  commit.
- **The page's deploy** reads `git diff --no-renames <baseline>..HEAD`:
  - only documents, tests and screen files → **fast lane**: asks for `frontend/.walk-ok`;
  - anything else → **full lane**: asks for `backend/.verify-ok` and a `.walk-ok` of `-- release`.
  - both lanes then run the root `npm run lint`, `npm audit`, the front end's `verify` (G3).
  - a fast release that passes its four checks tags its commit with the next `vX.Y.Z` and prints
    the push. A patch tag is never a baseline.
- **The API's deploy** asks for `.verify-ok`, as today, and the evaluation's stamp when decision
  5 says so.
- **The walk's stamp** `frontend/.walk-ok` (`<commit> <epoch> clean <base commit|release>`),
  written by a green run of `-- --changed <tag>` or `-- release` on a tree clean at its start and
  its end. The runner writes what it walked; the deploy computes on its own what the diff needs,
  so the runner never chooses its lane. The runner is outside the fast lane.
- **A stamp outlives commits that deploy nothing** (W2): it stays valid when the diff from its
  commit to `HEAD` holds only documents and tests, and its commit is an ancestor of `HEAD`. The
  30 minutes stay.
- **`backend/scripts/verify.sh`** runs the front end's integration tests after the back end's,
  so `.verify-ok` proves the API and the page's services against it (G2).
- Every refusal says why, the first path that set the lane, and the command that gives the
  proof:

  ```
  Lane: full. frontend/src/services/api.ts is outside the fast lane (docs/ARCHITECTURE.md section 8.1).
  Deploy refused: frontend/.walk-ok is missing: the release's walk has not passed since its last start.
  Run npm run walk -w frontend -- release (local stack and page running) on a clean, committed tree, then deploy within 30 minutes.
  ```

### 4.4 What stays a person's

The look on the phone; the release's section 7 of the walk; `smoke` (it asks for a password);
the sign-in at the deployed page; the word to deploy.

### 4.5 What it saves

| | Today | After |
|---|---|---|
| A screen, before its commit | the rule's checks, by memory | `npm run check`: 80 s and the walk of the screen (under 2 min) |
| A screen's release | verify 4 + release walk 7 + deploy 3 = about 14 min, and a race against 30 minutes | walk of the change 1 to 2 (6.5 for `style.css`) + deploy 3.5 = about 5 min |
| A document after `verify` | `verify` again, 4 min | nothing |
| A back end change | verify 4 + deploy | verify 4 plus the front end's integration tests (to measure) + deploy |

The last row costs more, on purpose: it closes G2.

---

## 5. Trying a screen on a real phone

`npm run dev -w frontend -- --lan` (kept from the earlier draft, its section 3):

- **How**: the dev server also listens on each private IPv4 address of the Mac (10/8,
  172.16/12, 192.168/16), never on `0.0.0.0`; it prints `http://<address>:5173` for the phone on
  the same Wi-Fi. An edit shows after a reload. Without `--lan` nothing changes. macOS asks once to
  let `node` accept connections.
- **It refuses** when the Mac has no private address, and when `backend/env.local.json` wires
  the real Claude: anybody on the network could spend the key.
- **What it exposes**, to the home network, until Ctrl-C: the page, and through it the local
  API and cognito-local with their six made-up accounts. DynamoDB Local, the fake mail and the
  fake Claude stay on `127.0.0.1`. Nothing of the cloud: the local stack holds no credentials.
- **What it cannot show**: plain HTTP is not a secure context (nothing of the page needs one
  today; a later `crypto.subtle` or clipboard is judged at the deployed page); the development
  bundle (not minified, English as default); a password manager may not offer to fill. Temporary
  passwords and codes are in cognito-local's log, the mails on http://localhost:8025, on the Mac.

---

## 6. Where the rules are written

- **`docs/ARCHITECTURE.md` section 8.1**: the table of section 3 and the lanes of section 4.3:
  the truth.
- **Root `CLAUDE.md`**, "Working rhythm", first bullet, becomes: "One plan step at a time. Its
  acceptance check is its level (`docs/ARCHITECTURE.md` section 8.1): `npm run check` runs it
  from the files changed, `-- --plan` says what and why. Report honestly (failures too), stop
  for review. Commit only when asked." "Cloud safety", second bullet: "A deploy asks for the
  proof its change needs and refuses without it, naming the command (`scripts/deploy-gate.sh`);
  never bypass it." "Everyday commands" gains `npm run check` and `-- --lan`. **What moves out**:
  the list of the full regression (it is the release's row of the table) and the section
  "Folder map" (said already at the top and in "Where the truth lives"). The file shrinks.
- **`.claude/rules/screen-changes.md`** (loads with the views, logic, texts, `style.css`,
  `index.html`): a screen change is tried on the phone with `--lan`, checked with
  `npm run check`, released by the fast lane on the person's word; do not bend a change to stay
  in the lane; when it needs a file outside, say so first.
- **A brief or a plan names no checks**: `docs/FOLDER_STRUCTURE.md` section 8 gains one line
  saying so. A step's acceptance check is "its level", plus what only a person can see.
- `docs/RUNBOOK.md` section 2, `docs/COMMANDS.md` sections 4 to 6, `docs/FRONTEND_WALK.md`
  section 1, `frontend/CLAUDE.md`: each says the commands and points at section 8.1, no copy of
  the table.

---

## 7. Where the brief's guidance is wrong, or changes

- **Held, kept:** `shell.ts` is not a screen; `index.html` can join the lane with
  `page.test.ts` guarding it (no `<base>`, no other site's address, no inline script, no
  `on…`); `backend/tests/`, `docs/`, `prompts/` are never deployed (nor `frontend/tests/`,
  `shared/tests/`); the walk's runner is out of the lane; `--no-renames`; only the root lint
  runs `check-walk.mjs`; the front end's integration tests exercise only the services; the
  times.
- **Changed: `logic/` joins the screen lane** (the earlier draft kept it out without a reason;
  section 3 gives the reason it is safe). Most screen fixes touch a model.
- **Changed: the front end's integration tests are not "out of the lane": they were in no gate
  at all.** They join `verify`, because they guard the page's services against the API, which is
  where a back end change breaks the page.
- **Changed: the full lane asks for the release's walk by a stamp**, not by the runbook (G1).
- **Changed: the root lint is not enough for "documents only"**: it is what the change can break,
  and it is all that runs.
- **New: the unit tests stay whole.** "No wasted runs" taken to the package would save 15 s per
  commit for a table that can be wrong.

---

## 8. The changes, file by file

| File | Step | Change |
|---|---|---|
| `scripts/change-kinds.mjs` (new), `scripts/check.mjs` (new), root `package.json` (`check`) | t1 | the table, `npm run check` |
| `frontend/tests/unit/scripts/change-kinds.test.ts`, `check.test.ts` (new) | t1 | every row in and out |
| `frontend/tests/walk/run.mjs` | t1 | `--no-renames` |
| `backend/vitest.config.ts` | t2 | `src/handlers` at 100 % (G6) |
| `backend/tests/unit/lint/iam.test.ts` (new) | t2 | no wildcard action or resource but the mailer's `identity/*`, by name (G4) |
| `frontend/tests/unit/scripts/headers.test.ts` (new) | t2 | `PageHeaders` of `frontend/template.yaml` equals the policy `deploy.sh` checks (G5) |
| `eslint.config.js` | t2 | views (but `shell.ts`) and logic import services' values only from `*.types` |
| `frontend/tests/unit/views/page.test.ts` | t2 | what `index.html` may not hold |
| `scripts/check-claude-files.mjs` (new), root `lint` | t2 | `CLAUDE.md` under 200 lines (G9) |
| `backend/scripts/verify.sh` | t3 | the front end's integration tests (G2) |
| `scripts/deploy-gate.sh` | t3, t4 | the stamp past documents and tests (W2); `walk_gate`; the refusals name the command |
| `frontend/tests/walk/run.mjs`, `stamp.mjs` (new), `.gitignore` | t4 | `.walk-ok` |
| `frontend/scripts/deploy.sh` | t4 | the lanes, the root lint, `audit`, the patch tag |
| `frontend/scripts/dev.mjs`, `lan.mjs` (new), its test | t5 | `--lan` |
| `docs/ARCHITECTURE.md` 8.1, `docs/RUNBOOK.md` 2, `docs/COMMANDS.md` 4 to 6, `docs/FRONTEND_WALK.md` 1, `docs/FOLDER_STRUCTURE.md` 8, `README.md`, `CLAUDE.md`, `frontend/CLAUDE.md`, `.claude/rules/screen-changes.md` (new) | t6 | section 6 |

---

## 9. The steps

Each stops for review; commit only when asked. Each step's level is the table's, chosen by
`npm run check` from step t1 on (before it, by hand as section 3 says).

- **t1. The table and `npm run check`.** Files: section 8, t1. **Check:** its level
  (scripts: static, unit); `npm run check -- --plan` on six diffs made for the trial (a document,
  a test, a view, a service, `backend/src`, `package-lock.json`) prints the rows of section 3;
  with the stack down it refuses naming the command. On the Product Owner's go-ahead for the
  stack, the front end's integration tests are timed once.

  *As done (2026-12-02):* `scripts/change-kinds.mjs` (the table, `kindsOf`, `checksOf`,
  `parseRaw`) and `scripts/check.mjs`, tested in `frontend/tests/unit/scripts/change-kinds.test.ts`
  (69 tests; the reading of git's diff is tested there too, so there is no `check.test.ts`). One
  row more than section 3: a `package.json` whose dependency fields did not change is `tooling`,
  not `dependencies`, so a new script does not ask for the journeys. The six trial diffs and a
  move (`services/api.ts` to `views/`, read as both paths) printed the rows of section 3; with the
  stack down it refused before running anything, naming each thing that did not answer. The walk
  runner reads its diff with `--no-renames`. Lint, typecheck and the unit tests green (7,826
  tests). **Not run:** the whole English walk that `run.mjs` asks for, and the timing of the
  front end's integration tests: both need the stack, not given for this run. Both run after
  step t2, on the Product Owner's go-ahead for the stack: the whole English walk green (512 yes,
  6 min 21 s); the front end's integration tests 34 s (15 files, 144 tests), measured inside
  the `verify` of step t3.
- **t2. The guards.** **Check:** its level (tests and tooling: static, unit); each new guard
  seen failing on a deliberate break (a `*` in a role, a changed header, an uncovered handler
  line, a service's value imported in a view, a 200th line), then reverted.

  *As done (2026-12-02):* `backend/tests/unit/lint/iam.test.ts` reads both templates' `Action`
  and `Resource` keys and their functions' roles: no wildcard but a function's own log streams
  and the mailer's `identity/*`, no `NotAction` or `NotResource`, each function a role of its
  own named by `Role:`, none made by SAM's `Policies:`. `frontend/tests/unit/scripts/headers.test.ts`
  holds the template's Content-Security-Policy to the one `deploy.sh` checks, and the other three
  headers. `page.test.ts` refuses in `index.html` a `<base>`, a frame or plug-in, a `<meta>` but
  the two, `action`, `formaction`, `http-equiv`, `srcdoc`, `ping`, `target`, and an address with a
  scheme or another host. `eslint.config.js`: the views but `shell.ts` and the logic import from
  `../services/` only types, values only from a `.types` file (`@typescript-eslint/no-restricted-imports`,
  since the core rule of that name already holds the folder's other list). `src/handlers` at
  100 % coverage (they were already). `scripts/check-claude-files.mjs` in the root lint. Each
  guard seen failing on a planted break (a `"*"` resource, `frame-ancestors *`, a `<base>` and a
  link to another site, a `SessionStore` imported as a value in a view, an untested function in
  a handler, a 200th line), then reverted. The coverage lists of the root and the back end's
  `CLAUDE.md` name the handlers (the root file is 198 lines). Its level, by `npm run check`:
  lint, typecheck, the unit tests (7,850), green; no walk asked.
- **t3. `verify` with the front end's integration tests; the stamp past documents.** **Check:**
  the root `verify` green on the stack (go-ahead asked); the gate's refusals and the tolerance
  seen on stamps written by hand (a document after the stamp passes, a service after it does not).

  *As done (2026-12-02):* `backend/scripts/verify.sh` runs the front end's integration tests
  last; the root `verify` green in 4 min 35 s (the back end's own in 3 min 43 s, of which its
  journeys 2 min 42 s and the front end's 34 s). `scripts/lane.mjs stamp <commit>` says whether a
  stamp holds for `HEAD` (`firstDeployed` of `scripts/change-kinds.mjs`, tested); the gate asks
  it when the stamp names another commit, and its refusals name
  `DYNAMODB_PORT=<port> npm run verify -w backend`. On stamps written by hand in a throw-away
  worktree: the stamp on `HEAD` passes; one a commit of a document before passes; one before a
  change of `scripts/` is refused, naming the file; one 31 minutes old and one dirty are refused.
- **t4. The page's lanes and the walk's stamp.** **Check:** its level (the walk's runner: the
  whole English walk, 6.5 min); `--changed` on a dirty tree writes no stamp; the lanes' lines
  and refusals read from `npm run deploy -w frontend -- --dry-run` (reads the API's stack: an
  AWS login, on the Product Owner's word).

  *As done (2026-12-02):* `scripts/change-kinds.mjs` gains `pageLaneOf`, `baselineOf` and
  `nextPatchTag`, and `scripts/lane.mjs` the commands `page` and `patch-tag`;
  `frontend/tests/walk/stamp.mjs` (tested in `walk.test.ts`) and `run.mjs` write
  `frontend/.walk-ok` after a green `release` or `--changed <one commit>` on a tree clean at both
  ends, and remove an older one at the start; `.gitignore` holds it. `scripts/deploy-gate.sh`: one
  `stamp_gate` under `deploy_gate` and `walk_gate`. `frontend/scripts/deploy.sh` prints the lane,
  asks the fast lane's or the full lane's proofs, then runs the repository's lint, the audit and
  the front end's `verify`, and tags a fast release `vX.Y.Z`. Today `lane.mjs page` answers `full`,
  naming `backend/scripts/verify.sh`: as section 9 says, the first fast release follows `v4.3.0`.
  Seen: in a throw-away worktree with a made-up release tag, the lane `fast` for a change of
  `style.css` and `full` for one of `backend/src`, naming it; `walk_gate` passing a walk against the
  release, a release's walk and a stamp followed by a document, and refusing a walk against
  another commit, a change's walk where the release's is asked, a stamp with no base, a missing
  one and a dirty tree, each with its command; a green `--changed HEAD` on a clean tree writing
  the stamp. Its level, by `npm run check`: lint, typecheck, unit (7,865 tests), the front end's
  integration tests (asked by `deploy.sh`) and the walk of `--changed v4.2.0` (the whole English
  walk, 512 yes, 6 min 4 s) green; that walk, on a dirty tree, wrote no stamp, as it must.
  **Not run:** `npm run deploy -w frontend -- --dry-run`, which needs an AWS login and the
  Product Owner's word. **A slip, mended:** the first trial's made-up tag `v4.3.0` was made in
  the repository itself (a worktree shares its tags), never pushed, and deleted at once.
- **t5. The phone.** **Check:** its level; `curl` answers on the Mac's address with `--lan`
  only; the refusal with the real Claude wired. **By the Product Owner, on the phone:** sign in
  as `alice`, book a slot; as `admin`, invite an address and sign in with the temporary password
  from cognito-local's log.

  *As done (2026-12-02):* `frontend/scripts/lan.mjs` (`devArguments`, `lanAddresses`,
  `fakeClaudeWired`, tested in `frontend/tests/unit/scripts/lan.test.ts`, which also holds its two
  constants equal to the journeys' in `frontend/tests/integration/claude.ts`); `dev.mjs` listens
  on `127.0.0.1` and, with `--lan`, on each private address too, one server per address, and
  prints the address for the phone. Seen on this Mac (on a phone's hotspot, `172.20.10.10`):
  without `--lan` the page answers on `localhost` and not on that address; with it on both, the
  API through it (`/api/me` 401), and ports 3000, 3001, 8001, 8002, 8025, 9229 and 9230 still
  answer nothing there. The two refusals are proven by the unit tests, not by wiring the real
  Claude. `--lan` was stopped after the check. Its level, run by `npm run check` itself (106 s):
  lint, typecheck, unit (7,871 tests), the front end's integration tests, green; no walk asked.
  **Left for the Product Owner:** the look on the phone of this step.
- **t6. The documents and the files every session reads.** **Check:** the root lint (with the
  line count); nothing said twice; the `grep` of "Changing these files".

  *As done (2026-12-02):* `docs/ARCHITECTURE.md` v23, section 8.1: the kinds of change and their
  checks (the table of section 3), what no light row may hold, and the page's two lanes;
  `docs/FRONTEND_ARCHITECTURE.md` v42, section 13.6 point 1; `docs/RUNBOOK.md` section 2: the
  fast lane's row and step 3F, the stamp of the release's walk, step 6's lane and tag, the
  baseline's rule; `docs/COMMANDS.md` sections 4 to 6: `npm run check`, `verify` with the front
  end's journeys, `--lan`, the walk's stamp, both deploys; `docs/FRONTEND_WALK.md` v34, section
  1: the walk a deploy asks for, the phone; `docs/FOLDER_STRUCTURE.md`: the three scripts, the
  gate's two stamps (section 4.5), a brief names no checks (section 8), `.walk-ok` (section 9);
  `README.md`: `check`, `--lan`, both deploys. Root `CLAUDE.md` (195 lines): "Working rhythm"
  points at the level and `npm run check`; "Cloud safety": a deploy asks for its proof; the
  commands `check` and `--lan`; the full regression's list gone; "Folder map" gone, its pointer
  moved into the line of `docs/FOLDER_STRUCTURE.md` under "Where the truth lives".
  `frontend/CLAUDE.md`: the fast lane, `lan.mjs`, `stamp.mjs`, the new script tests, `.walk-ok`.
  New `.claude/rules/screen-changes.md`, loaded with the screens' files: is it the fast lane, the
  phone, its checks, its release. Its level, by `npm run check`: the repository's lint, green;
  the `grep` finds the two removed sections named only in finished plans' records.
- **t7. The baseline `v4.3.0`, through the full gate** (on the Product Owner's word). This
  plan changes the scripts that choose the lane, so every diff against `v4.2.0` is in the full
  lane until a new baseline. The full regression, the API only if `backend/src`,
  `backend/template.yaml` or `shared/` changed since `v4.2.0`, the page, the record, the tag.

  *As done (2026-12-02), on commit `2a716b3`:* nothing in `backend/src`, `shared/` or either
  template changed since `v4.2.0`, so the API was not deployed. The release's walk, green on a
  clean tree (543 yes; checks 230 and 230a, the deployed page's, not recorded; 6 min 39 s),
  wrote `frontend/.walk-ok`; then the root `verify`, green (4 min 30 s), `backend/.verify-ok`.
  `npm run deploy -w frontend` printed `Lane: full.`, naming `.gitignore` (changed since
  `v4.2.0`), passed both stamps, the lint, the audit and the front end's `verify`; the stack
  `shared-calendar-web` had no change; the four files were uploaded and the four checks passed
  at https://calendar.enricopiccinin.com (103 s in all). No patch tag, as the full lane asks.
  This record's commit is tagged `v4.3.0`, the baseline of the fast lane. **Left for the
  Product Owner:** a sign-in at the deployed page, and the walk's checks 230 and 230a there.
- **t8. The proof.** A real change of a screen found on the phone (`prompts/IMG_6361.PNG` and
  `IMG_6362.PNG`, if that is what they show), given to a fresh session by a brief that names no
  check, no lane, no phone. It passes if the session by itself: tries it on the phone with
  `--lan`, runs `npm run check` and only what it asks, and on the word to release gets
  `Lane: fast.` and the tag `v4.3.1`. Time from the commit to the phone measured. A miss is
  fixed in the files of section 6, not in the brief.

---

## 10. The decisions

All seven **accepted by the Product Owner on 2026-12-02**; each keeps what the plan would have done had the answer been no.

1. **`logic/` in the screen lane**, with the lint rule. *No:* most screen fixes that touch a
   model take the full gate (about 14 min).
2. **The front end's integration tests inside `verify`**, so in every deploy's proof. *No:* G2
   stays; they are run by memory. *Yes:* every `verify` is longer by their time (measured in t1).
3. **The full lane asks for the release's walk by a stamp.** *No:* G1 stays for the full lane,
   held by the runbook.
4. **A stamp stays valid past commits of documents and tests.** *No:* each such commit costs a
   `verify` again.
5. **The API's deploy asks for a stamp of the paid evaluation** when the diff since the baseline
   touches `backend/src/assistant/prompt.ts`, a tool or `AssistantModel`. *Yes:* about 53 cents
   and a fresh stack per such release, never forgotten. *No:* the deploy prints a reminder line
   instead, and G7 stays.
6. **No git hook**: `npm run check` by the rule in `CLAUDE.md`, the deploy as the hard gate.
   *A hook instead:* every commit, documents too, waits for its checks, and a walk inside a hook
   needs the stack up.
7. **Carried from the earlier draft:** the deploy tags a fast release `vX.Y.Z` by itself; a full
   release `v4.3.0` before the first fast one (step t7). *No to the tag:* it prints the
   `git tag` command, and an untagged release's commit is unknown.
