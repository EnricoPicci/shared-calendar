# Shared Calendar: fast feedback on small changes of the screens (plan)

**Version:** v2 (2026-12-02): the Product Owner accepted the seven decisions of section 9; next, step f1. v1 (2026-12-02): the plan, for the Product Owner's review. Nothing built.
**Brief:** `prompts/20-fast-feedback/fast-f01-plan-fast-page-releases.md`.
**Governed by:** `docs/ARCHITECTURE.md` (section 8.1, the deploy gate),
`docs/FRONTEND_ARCHITECTURE.md` (section 13.6, the page's release), `docs/FRONTEND_WALK.md`
(section 1, which walk for which change). On any conflict those documents win, and this plan is
fixed. The steps below write their decisions into them.

---

## 1. What is asked, and the shape of the answer

After `v4.2.0` the Product Owner will ask for small changes of the screens, one after the
other, found by using the app on real phones. Each must reach a phone quickly, and the app
must not become less safe.

Two levels, nothing more:

- **Level 1, the phone against the local stack, no deploy.** `npm run dev -w frontend -- --lan`
  serves the page on the home network too; the phone opens `http://<the Mac's address>:5173`,
  and an edit is on the phone after a reload.
- **Level 2, a fast lane for releases of the page alone.** `npm run deploy -w frontend` reads
  the diff between the latest release tag `vX.Y.0` and `HEAD`. When it touches only the
  screens' files, the deploy asks for a green walk of the change instead of the back end's
  whole `verify`; otherwise it goes through the full gate, as today. No switch chooses the
  lane: the diff does.

What this saves, honestly (the times are the ones measured in `docs/WALK_PLAN.md` section 7.3):

| | Today, a release of the page alone | The fast lane |
|---|---|---|
| The back end's `verify` | about 4 min | not run |
| The walk | the release's, about 7 min | the change's: 39 s to 2 min for one screen, 1 min 27 s for the texts, 6 min 29 s for `style.css` |
| The deploy (front end's `verify`, build, upload, invalidation, four checks) | about 3 min | about 3 min, plus the repository's lint (under a minute) |
| **In all** | **about 14 min** | **about 4 to 10 min** |

So level 2 saves between a third and two thirds of a release, and above all the 30-minute race
between `verify` and the deploy. **Level 1 is where the time goes away**: a few seconds per try,
for as many tries as a screen needs, with no deploy at all. The fast lane still needs Docker
and the local stack running, because the walk does.

---

## 2. Where the guidance of the brief is wrong, and what this plan does instead

Each point below changes what the brief asked for. Each is a decision for the review (section 9);
the rest of the plan is written as if it were accepted, and says what changes if it is not.

**F1. `frontend/src/views/shell.ts` cannot be in the lane.** The brief's reason why the lane
is safe is that "the handling of tokens cannot change". It can, through `shell.ts`: that file is
the page's composition root. It creates the `SessionStore` (where the tokens live), the
`LoginService`, `RefreshService` and `LogoutService`, and every other service, and hands them to
the views (`frontend/CLAUDE.md`, folder map). Every other view imports from `../services/` only
types (read in the code: the 20 value imports of `src/services` in `src/views` are all in
`shell.ts`). So: **the lane takes `frontend/src/views/` except `shell.ts`**, and a lint rule
makes the rest true for good: in `frontend/src/views/` a file other than `shell.ts` may import
from `../services/` only with `import type`. A view that starts to build a service or touch the
store then fails `verify`, in either lane.

**F2. `frontend/index.html` belongs in the lane, with a test that guards what made it look
dangerous.** Most small changes of a screen touch the markup: a new label, a button, a field
moved. Left out, they would all take the full gate, and the lane would serve little more than
`style.css` and the texts. What `index.html` could change that matters is already held, or can
be, by `frontend/tests/unit/views/page.test.ts`, which the lane runs:

- held today: one module script, `app.js`, empty, and one style sheet, `style.css`, nothing
  else (its first test);
- added in step f2: no `<base>`, no `<meta>` but `charset` and `viewport`, no `<iframe>`,
  `<object>` or `<embed>`, no attribute `action`, `formaction`, `http-equiv` or `on…`, and no
  `href` or `src` that names another site (an address with a scheme).

The security headers come from CloudFront (`frontend/template.yaml`, `PageHeaders`), never from
the page, and the deploy's first check compares them. If the review says no, `index.html`
leaves the list and the rest stands.

**F3. `backend/tests/` and `prompts/` belong in the lane.** Neither is deployed: they cannot
change the API, the page or the headers. Without them the lane is closed today: the diff
`v4.2.0..HEAD` holds `backend/tests/integration/assistant.test.ts` and its fake's answers (the
journey fix of commit `55d5d5c`) and the brief `prompts/15-multi-calendar/cal-c06-…`, so every
change of a screen would go through the full gate until the next release. A brief usually
travels in the same commit as its change, so `prompts/` would push most screen changes out too.
The back end's tests changed this way are run by the next full `verify`, as now.

**F4. The walk's runner cannot be in the lane.** `frontend/tests/` is in the list, but
`frontend/tests/walk/run.mjs`, `levels.mjs` and `report.mjs` decide what is walked, whether the
run is green, and (step f3) write the walk's stamp that the deploy trusts. A commit that changed
them could pass the lane by its own say-so. So **the top-level `.mjs` files of
`frontend/tests/walk/` leave the lane**; the walk's own files (`*.walk.ts`, `page/`, `support/`)
stay in. A new file of `frontend/src/views/` needs its row in `levels.mjs` (`npm run lint`
says so), so it takes the full gate: a new view is not a small change.

**F5. The lane must run the repository's whole lint, not only the front end's.** `docs/` is
in the lane, and `npm run verify -w frontend` lints only `frontend/` (`eslint .` there). A
document whose section is renamed breaks a comment's reference in `backend/` or `shared/`, and
`scripts/check-walk.mjs`, which holds `docs/FRONTEND_WALK.md` and the walk's files together, runs
only in the root `npm run lint`. The lane runs the root `npm run lint` (under a minute, no
Docker). Today's full gate does not run `check-walk.mjs` before the page's deploy either; the
deploy script runs the root lint in both lanes, which costs nothing.

**F6. The walk's proof is a stamp, as `verify`'s is, not a walk inside the deploy.** The walk
needs the local stack and the page running; the deploy today needs neither and should stay so.
A green walk of `-- --changed <baseline tag>` on a clean tree writes `frontend/.walk-ok`, and the
deploy checks it with the same rules as `backend/.verify-ok` (section 4.4). The brief's order is
kept: the walk first, then the deploy.

**F7. A baseline tag is put on the record's commit, not on the commit that was verified.**
`v4.2.0` is `d55b2f6`, the record written after the deploy of `8457025`; the diff between the
two is `docs/` alone. The rule "a commit where the full `verify` passed" therefore reads, as
written into `docs/ARCHITECTURE.md` section 8.1: everything outside the lane's paths is as the
full `verify` passed it and as the two stacks run it. A record commit of documents keeps that
true by construction.

**F8. The first fast release needs a new baseline, `v4.3.0`.** This plan's own steps change
`scripts/`, `frontend/scripts/deploy.sh`, `eslint.config.js` and the walk's runner: from the
first of them, every commit's diff against `v4.2.0` leaves the lane. The lane can only be used
after one release through the full gate tagged `v4.3.0` (step f5). It deploys the page through
the full gate; the back end needs no deploy, since `backend/src`, `backend/template.yaml` and
`shared/` will not have changed since `v4.2.0` (step f5 checks it before tagging).

**F9. `git diff --name-only` alone would let a file out of the lane by renaming it.** Git
reports a rename under its new name only: `frontend/src/services/api.ts` moved to
`frontend/src/views/api.ts` would read as a change of `views/`. The lane reads the diff with
`--no-renames`, so a move is a deletion and an addition, and the deletion is outside the lane.
A file whose new mode is a symbolic link is refused too (esbuild follows links).

---

## 3. Level 1: the phone against the local stack

### 3.1 The switch

`npm run dev -w frontend -- --lan` (with a port: `-- --lan 5174`; the port stays the optional
positional argument it is today, `--lan` may come before or after it).

- **Off by default.** Without `--lan`, nothing changes: `127.0.0.1` only.
- **With `--lan`** the server also listens on each private IPv4 address of the Mac (10/8,
  172.16/12, 192.168/16, read from `os.networkInterfaces()`), not on `0.0.0.0`: a public
  address, or one of the other kinds, is never listened on. `localhost:5173` keeps working, so
  the walk and the Mac's browser are unaffected. Two servers, one handler: the code that serves
  a request does not change.
- It prints, after the usual line:

  ```
  On a phone on this network: http://192.168.1.23:5173
  This network can now reach the local stack and its made-up accounts, until Ctrl-C.
  ```

  one address a line when there are several (a VPN adds one).
- **It refuses**, with exit 1, when the Mac has no private IPv4 address ("no private network
  address: is the Wi-Fi on?"), and **when the local stack is wired to the real Claude**
  (`backend/env.local.json` has no `ANTHROPIC_BASE_URL` under `Parameters`, which is how
  `backend/scripts/local-seed.sh` wires the real one): anybody on the network could then spend
  the Anthropic key through the panel. The fake Claude and the fake mail are the only ones on
  the network.
- macOS asks once whether `node` may accept incoming connections: answer "Allow". Nothing else
  changes in the Mac's settings.

The choice of addresses is a small function of its own (`lanAddresses(interfaces)` in
`frontend/scripts/lan.mjs`), tested in `frontend/tests/unit/scripts/`, as `walk-state.mjs`
is.

### 3.2 What it exposes

To the home network, while the switch is on: the page, and through it the local API and
cognito-local, exactly what `localhost:5173` gives the Mac today. That is the local stack and
its six made-up accounts at `example.com`. cognito-local checks no AWS signature, so a device
on the network could change the local pool's accounts: made-up ones, on the laptop, wiped by
`walk:reset`. DynamoDB Local, dynamodb-admin, the fake mail and the fake Claude stay on
`127.0.0.1` (`backend/docker-compose.yml` binds every port there), and so do `local:api` and
`local:lambda`. Nothing of the cloud is reachable: the local stack holds no AWS credentials
and, with the refusal above, no Anthropic key.

### 3.3 Signing in on the phone

- **The six seeded accounts**, with the passwords of `docs/COMMANDS.md` section 3 ("The local
  accounts"): `alice@example.com` / `Alice-Local-Pass-1!` for a User,
  `admin@example.com` / `Admin-Local-Pass-1!` for an Administrator,
  `superuser@example.com` / `Super-Local-Pass-1!` for the super-user. Type the address in
  small letters: cognito-local compares it letter by letter, and a phone's keyboard capitalises
  the first one.
- **A temporary password** (a person invited on the phone, or made by
  `npm run test-user -w backend -- local …`) and **a code of the forgotten password** are never
  mailed by cognito-local: it prints them in its log, in the box "Confirmation Code Delivery".
  Read on the Mac:
  `docker logs shared-calendar-cognito-1 2>&1 | grep -A6 'Confirmation Code' | tail -7`
  (`docs/FRONTEND_WALK.md` section 1). Step f1 confirms on the phone that the forgotten
  password's code is in the same box.
- **The mails the mailer sends** (an invitation to a person who has an account, "E-mail…",
  the daily mail) are on the fake mail's page, http://localhost:8025, on the Mac only.

### 3.4 What the page on the phone cannot show

- **Nothing the page uses needs a secure context.** A page at `http://192.168.…` is not one
  (a page at `localhost` is). Read in the code: `frontend/src` and `shared/src` use no
  `crypto`, clipboard, service worker or share sheet; `fetch`, `localStorage` (the language's
  memory), `<dialog>` and `Intl` all work on plain HTTP. **A later change that uses such an
  interface works on the Mac and in the cloud and fails on the phone**: then level 1 is not the
  judge, the deployed page is. The rule file (section 6.2) says so.
- **It is the development bundle**, not the release's: not minified, its source map inline (a
  slower first load on the phone, so not a measure of speed); the padded language at `?padded`;
  English as the default language where the cloud's is Italian (a phone set to Italian shows
  Italian in both); no sign-out everywhere after a change of password; Cognito reached through
  the dev server, not straight. None of it changes how a screen looks or reads.
- **A password manager may behave differently** on a page that is not HTTPS (some do not offer
  to save or fill). How the phone's own keyboard, its zoom on a field, the layout and the text
  sizes behave is the same.
- **The fake Claude**, not the real one: the panel's look is tried, its answers are not.

### 3.5 The lines for `docs/COMMANDS.md`

Section 5, the bullet of `npm run dev -w frontend`: its first line becomes
"`npm run dev -w frontend` (`frontend/scripts/dev.mjs`; `-- <port>` for another port than
5173, `-- --lan` for a phone too): …", the sub-bullet "listens on `127.0.0.1` only" becomes
"listens on `127.0.0.1` only, unless `--lan`", and a new sub-bullet follows it:

> - `-- --lan`: also listens on the Mac's private network addresses and prints the one to type on a
>   phone on the same Wi-Fi (`http://<address>:5173`), to try a change of a screen on a real
>   phone with an edit and a reload (`.claude/rules/screen-changes.md`). The network can then
>   reach the local stack and its made-up accounts, until Ctrl-C. It refuses when the Mac has no
>   private address and when `local:up` wired the real Claude (`ANTHROPIC_API_KEY` in its
>   shell), whose key the network could spend. macOS asks once to let `node` accept incoming
>   connections. A temporary password and a code of the forgotten password are in cognito-local's
>   log (section 3.1); the mails on the fake mail's page, on the Mac. A page on plain HTTP is not
>   a secure context: what needs one (`crypto.subtle`, the clipboard) is tried at the deployed
>   page.

---

## 4. Level 2: the fast lane

### 4.1 Where the check lives

- **`scripts/fast-lane.mjs`**, beside `scripts/deploy-gate.sh`: the decision. A pure function
  `laneOf(changes)` (the list of `{path, mode}` of the diff → `{lane: 'fast'}` or
  `{lane: 'full', reason}`), and a command line that finds the baseline, reads the diff and
  prints one line: `fast <tag> <commit> <count>` or `full <reason>`. Its tests:
  `frontend/tests/unit/scripts/fast-lane.test.ts`, where `scripts/check-walk.mjs` is already
  tested. The list of paths is written once, there.
- **`scripts/deploy-gate.sh`** gains `walk_gate <stamp> <baseline commit>`, which checks
  `frontend/.walk-ok` with the same rules and the same words as `deploy_gate` checks
  `backend/.verify-ok`, and one more: the walk was walked against this baseline.
- **`frontend/scripts/deploy.sh`**, its point 1, chooses: it runs `fast-lane.mjs`, prints the
  lane and why, then runs `walk_gate` (fast) or `deploy_gate` (full), then the root
  `npm run lint` and `npm run verify -w frontend`, then points 2 to 9 as today. A fast release
  that passes its four checks tags its commit (section 4.5). `--dry-run` passes the same gate.
- **`npm run deploy -w backend`** does not change: the API always takes the full gate.

### 4.2 The baseline

- **The baseline is the highest tag `vX.Y.0`**, by version (`git tag --list 'v*' --sort=-v:refname`,
  kept only when it matches `^v[0-9]+\.[0-9]+\.0$`). A patch tag `vX.Y.Z` with Z above 0 is
  never a baseline, and neither is a tag of another shape (the repository has
  `whatsapp-study`).
- **`HEAD` must descend from it** (`git merge-base --is-ancestor <tag> HEAD`). Found this way,
  a branch made before the latest release is refused even if it descends from an older tag:
  its page would be released against an API it was never walked with.
- **The meaning of the tag**, written in `docs/ARCHITECTURE.md` section 8.1: on that commit
  everything outside the lane's paths is what the full `verify` passed and what the two stacks
  run. A tag `vX.Y.0` is made by hand, as today, at the end of a release through the full gate
  (`docs/RUNBOOK.md` section 2); a deploy of the API after it, without a new `vX.Y.0`, leaves
  `backend/` changed in every later diff, so every later release of the page takes the full
  gate until the next tag. That errs on the safe side.
- **No tag in the clone** (a fresh clone without `git fetch --tags`): the full gate, with the
  reason said.

### 4.3 The exact list of paths

A path of `git diff --no-renames --name-only <baseline>..HEAD` is in the lane when it is one of:

| Path | Why it may change in the lane |
|---|---|
| `frontend/src/views/**`, except `frontend/src/views/shell.ts` | how a screen shows its state and takes the person's actions; services only as types (F1) |
| `frontend/src/texts/**` | the words of the page in every language |
| `frontend/style.css` | the look |
| `frontend/index.html` | the markup, guarded by `page.test.ts` (F2) |
| `frontend/tests/**`, except `frontend/tests/walk/*.mjs` | the front end's tests and the walk's files, not its runner (F4) |
| `backend/tests/**` | never deployed (F3) |
| `docs/**` | never deployed |
| `prompts/**` | never deployed (F3) |

and its mode in `HEAD` is not a symbolic link (F9). Everything else sends the release through
the full gate: `backend/src`, `backend/template.yaml`, `backend/scripts`, `shared/`,
`frontend/src/services/`, `frontend/src/logic/`, `frontend/src/main.ts`,
`frontend/src/views/shell.ts`, `frontend/template.yaml`, `frontend/scripts/`,
`frontend/vitest.config.ts`, `frontend/tsconfig.json`, `scripts/`, `eslint.config.js`, any
`package.json`, `package-lock.json`, `.nvmrc`, `.gitignore`, the `CLAUDE.md` files and
`.claude/`, `README.md`. The last three ship nothing either; they stay out to keep the list
short, and a commit that changes the rules of work is worth the full gate.

An empty diff (`HEAD` is the baseline) is in the lane: the release of the baseline's own page.

### 4.4 The lane, in order

1. **A clean, committed tree** (`git status --porcelain` empty), as today. Untracked files
   count: `prompts/IMG_6361.PNG` and `IMG_6362.PNG` must be committed or moved first.
2. **The walk of the change**, before the deploy, by hand:
   `npm run walk -w frontend -- --changed v4.3.0` (the baseline's tag), with the local stack
   and the page running. The runner reads `git diff v4.3.0` and walks what those files ask for
   (`docs/FRONTEND_WALK.md` section 1). When the whole run is green **and the tree was clean
   at its start and at its end**, it writes `frontend/.walk-ok`:

   ```
   <commit> <epoch seconds> clean <the base's commit>
   ```

   A green `-- release` writes it too, with `release` as its base: the whole walk holds every
   change. A run that walks nothing (a change of documents) writes it as well, since it is
   green. Any other walk writes nothing. The file is git-ignored.
3. **`npm run deploy -w frontend`**: the lane is chosen and printed; `walk_gate` checks the
   stamp: it exists, is younger than 30 minutes, names `HEAD`, says `clean`, names the
   baseline's commit or `release`, and the tree is still clean. Then the repository's lint
   (`npm run lint`, F5) and `npm run verify -w frontend` (typecheck, lint, unit and view tests
   with 100 % coverage of `frontend/src`, `sam validate --lint`).
4. **The deploy as today**: the read of the API's stack, `sam deploy` of the page's stack (a
   release of the page alone changes no resource and asks nothing), the build, the four
   uploads, the invalidation, the four checks with curl (the Content-Security-Policy among
   them).
5. **The tag** (section 4.5), and the line to push it.

Then, as after every release, sign in once at the deployed page on the phone.

### 4.5 The record: a patch tag, made by the deploy

**A fast release is recorded by a patch tag on its commit, made by the deploy itself** after
its four checks pass: the next free `vX.Y.Z` above the baseline `vX.Y.0` (`v4.3.1`, `v4.3.2`, …),
annotated "Page only, fast lane from v4.3.0", local. The last line says
`Tagged v4.3.1: git push origin v4.3.1`. A commit that already holds a `v*` tag (a release
deployed again) gets none. Why the deploy and not a person: a step to remember is a step that is
forgotten, and "what is on the phone" is then the latest patch tag, read with `git describe`.
A patch tag can never become a baseline (section 4.2). A failed check makes no tag.

No row in `README.md` and no record in `docs/RUNBOOK.md` section 5 for a fast release: the
annotated tag and its commit are the record. A release through the full gate keeps its record
and its `vX.Y.0` as today.

### 4.6 The refusals, word for word

The lane's line, printed first by every run:

```
Lane: fast. HEAD 1a2b3c4d5e6f descends from v4.3.0 (3f2e1d0c9b8a) and changes only the screens' files (4 files).
Lane: full. frontend/src/services/api.ts is outside the fast lane's paths (docs/ARCHITECTURE.md section 8.1).
Lane: full. frontend/src/views/x.ts is a symbolic link, outside the fast lane (docs/ARCHITECTURE.md section 8.1).
Lane: full. HEAD does not descend from v4.3.0, the latest release (docs/ARCHITECTURE.md section 8.1).
Lane: full. No release tag vX.Y.0 in this clone (git fetch --tags) (docs/ARCHITECTURE.md section 8.1).
```

In the full lane, `deploy_gate`'s refusals stay word for word, with their second line naming
the full gate's command:

```
Deploy refused: backend/.verify-ok is missing: npm run verify has not passed since its last start.
Run npm run verify -w backend (local stack up) on a clean, committed tree, then deploy within 30 minutes.
```

(today's second line says `npm run verify`, which reads as the root's; it names the back end's,
the one that writes the stamp). The first path outside the lane is on the `Lane: full.` line
just above, so a refusal always says both why the lane is full and what the full gate needs.

In the fast lane, `walk_gate`'s refusals:

```
Deploy refused: frontend/.walk-ok is missing: the walk of this change has not passed since its last start.
Deploy refused: frontend/.walk-ok is not in the format '<commit> <epoch seconds> <clean|dirty> <base>'.
Deploy refused: the walk passed 41 minutes ago; the limit is 30.
Deploy refused: the walk passed on commit 1a2b3c4d5e6f, but HEAD is 9f8e7d6c5b4a.
Deploy refused: the walk ran on uncommitted changes, which commit 9f8e7d6c5b4a does not contain.
Deploy refused: the walk was walked against 0aa1bb2cc3dd, not against v4.3.0 (3f2e1d0c9b8a).
Deploy refused: the working tree has uncommitted changes (git status), which would be deployed untested.
```

each followed by:

```
Run npm run walk -w frontend -- --changed v4.3.0 (local stack and page running) on a clean, committed tree, then deploy within 30 minutes.
```

Then, in both lanes, `the repository's lint failed (npm run lint): nothing was read from AWS,
nothing deployed.` and today's line for `npm run verify -w frontend`.

### 4.7 The front end's integration tests: not in the lane

`npm run test:integration -w frontend` runs the services against the local stack: the sign-in,
the calendar, the mail, the languages, through `frontend/src/services/` and `shared/`. None of
its files imports a view or a text (read in the code). In the lane, the services, the logic,
`shared/`, the back end and `main.ts` are byte for byte those of the baseline, where they
passed. What it could catch that the walk of the changed screens does not: nothing that the lane
lets change. What the walk catches that it never could: the screens. **Recommendation: leave it
out**; it stays in the full regression.

### 4.8 Why the lane stays safe

- **What cannot change in the lane:** the API and its authorization, Cognito's pool, the
  hosting's stack and its headers (`frontend/template.yaml`), the bundle's entry and its
  constants (`main.ts`), the services and the `SessionStore` (so the tokens), the composition
  of the page (`shell.ts`), the build and the deploy themselves, the lint rules, the coverage
  threshold. Only how the screens look and what they say.
- **What still runs:** the typecheck and the whole lint (the views' rules: no `innerHTML`, no
  import beyond the allowed ones, services as types only), every unit and view test with 100 %
  coverage of `frontend/src`, the template's lint, the walk the change asks for, and after the
  upload the four checks that compare the Content-Security-Policy.
- **What neither lane proves:** that a change is not malicious. The Content-Security-Policy
  (`connect-src 'self'` and Cognito) keeps a view from sending data to another site by a
  request; review keeps the rest, as in the full gate.
- **The way back** is a revert commit through the same lane, which takes a fast release of its
  own (and its patch tag). Every release is a commit with a tag, so what is on the phone is
  always known.

### 4.9 Deliberately left out

- **Skipping `sam deploy` of the page's stack when its template has not changed**: it would save
  about 30 seconds, while the invalidation (a minute or two) cannot be skipped, and deciding
  from git that the live stack needs no deploy is wrong whenever `PAGE_DOMAIN`,
  `PAGE_CERTIFICATE_ARN` or the live stack differ from the commit.
- **Releasing two or three small fixes together** when they are ready close together: a habit,
  nothing to build.
- **A second page stack for previews** (`shared-calendar-web-preview`, the same API behind its
  own distribution). It starts to earn its place when **someone other than the Product Owner**
  must try a change before it is released (a tester on their own phone, away from the home
  network), when **two changes are in flight** and each must be tried alone, or when a change
  can only be judged **against the real Cognito, SES or Claude, or the real data** (the
  installation's Italian default, a real calendar's volume). Note that it would show the real
  calendars: a preview of the page, not of the data.
- **`form-action 'none'` in the page's Content-Security-Policy**, which would close the one door
  `default-src` leaves open (a form sent to another site): a change of `frontend/template.yaml`,
  outside this plan; worth a step of its own.

---

## 5. The documents

### 5.1 `docs/ARCHITECTURE.md` section 8.1, its paragraph under the table

Today's paragraph ("`npm run verify` runs all three levels, … That is the mechanical
enforcement of N5.") becomes:

> `npm run verify` runs all three levels, for the back end and for the shared package it
> bundles (`shared/`, section 12), and, only if all pass, writes the stamp `.verify-ok` (commit
> hash, time, and whether the working tree was clean). **A deploy refuses to run unless its
> proof has just passed**: the stamp must exist, be younger than 30 minutes, name the current
> commit, and have been written on a clean tree, and the tree must still be clean (the build
> packages the files on disk, so uncommitted changes would ship untested). Deploy does not run
> `verify` itself because the integration tests need the local Docker stack. That is the
> mechanical enforcement of N5.
>
> **The API's deploy** always asks for `.verify-ok`. **The page's deploy** chooses between two
> lanes by the commit's diff against the **baseline**, the highest tag `vX.Y.0`, on whose commit
> everything outside the paths below is what the full `verify` passed and what the two stacks
> run (the tag is made by hand at the end of such a release; a patch tag `vX.Y.Z` is never a
> baseline):
>
> - **The fast lane**, when `HEAD` descends from the baseline and `git diff --no-renames
>   <baseline>..HEAD` touches only `frontend/src/views/` but `shell.ts`, `frontend/src/texts/`,
>   `frontend/style.css`, `frontend/index.html`, `frontend/tests/` but the walk's runner
>   (`frontend/tests/walk/*.mjs`), `backend/tests/`, `docs/` and `prompts/`, and no symbolic link.
>   The proof is the stamp `frontend/.walk-ok`, written by a green walk of the change against
>   the baseline (`npm run walk -w frontend -- --changed <baseline>`) or by a green release's
>   walk, on the same terms as `.verify-ok` and naming the baseline. In this lane the API, the
>   services and the session's tokens, the page's composition (`shell.ts`), the bundle's entry,
>   the hosting and its security headers, and the build and deploy scripts are those the
>   baseline verified: only how the screens look and what they say can change. A view imports
>   from the services only types (a lint rule), and `frontend/tests/unit/views/page.test.ts`
>   holds what `index.html` may load and link to. A fast release that passes its four checks is
>   tagged `vX.Y.Z` by the deploy.
> - **The full gate**, for any other commit: `.verify-ok`, as for the API. The refusal names the
>   first path outside the fast lane and the command that writes the stamp.
>
> Both lanes then run the repository's lint and the front end's own `verify` (typecheck, lint,
> unit and view tests with full coverage, the template's lint) before anything is read from AWS.
> The scripts: `scripts/fast-lane.mjs` (the choice) and `scripts/deploy-gate.sh` (the stamps).

### 5.2 `docs/RUNBOOK.md` section 2

The table "What changed decides the steps" gains a first row:

> | Only the screens' files since the latest `vX.Y.0` (the fast lane, `docs/ARCHITECTURE.md` section 8.1; `npm run deploy -w frontend` says which lane it took) | 1, 2, 3F, then 6 |

and the row "`frontend/` only" reads "`frontend/` only, outside the fast lane". After step 3,
a new step:

> 3F. **The fast lane's walk**, instead of step 3: on the same stack, with the page running,
> `DYNAMODB_PORT=8002 npm run walk -w frontend -- --changed <the latest vX.Y.0>`. It must end
> with `Green`; it then writes `frontend/.walk-ok`, and from now on there are **30 minutes** to
> deploy, and no tracked file may change. No `verify` of the back end, no release's walk.

Step 6 gains, after its first sentence: "In the fast lane its gate is the walk's stamp of step
3F, and after the four checks it tags the commit `vX.Y.Z` and prints the command to push the
tag." Its first bullet becomes "the lane (fast or full, and why), its gate, the repository's
`npm run lint`, then `npm run verify -w frontend` (about two minutes);". And a rule under
"Rules":

> - A release through the full gate ends with its tag `vX.Y.0` on the record's commit, which
>   changes only `docs/` after the deployed one: it is the baseline of the fast lane. A deploy of
>   the API without a new tag sends every later release of the page through the full gate.

### 5.3 `docs/COMMANDS.md` section 6

The bullet of `npm run deploy -w frontend` (its first sentences, up to "In order: the deploy
gate (the same stamp `backend/.verify-ok` as the back end's deploy), `npm run verify -w
frontend`,") becomes:

> - `npm run deploy -w frontend` (`frontend/scripts/deploy.sh`, `docs/FRONTEND_ARCHITECTURE.md`
>   section 13.6): releases the page; the procedure is `docs/RUNBOOK.md` section 2, step 6. In
>   order: the lane (`scripts/fast-lane.mjs`, `docs/ARCHITECTURE.md` section 8.1): **fast** when
>   the commit descends from the highest tag `vX.Y.0` and changes since it only the screens'
>   files, then the gate is the walk's stamp `frontend/.walk-ok`
>   (`npm run walk -w frontend -- --changed <tag>`, section 5); **full** otherwise, then the gate
>   is `backend/.verify-ok`, as for the back end's deploy, and the line `Lane: full.` names the
>   first path outside the lane; then the repository's `npm run lint`, `npm run verify -w
>   frontend`, …

and its last sub-bullets gain one:

> - A fast release whose four checks pass tags its commit with the next `vX.Y.Z` (local,
>   annotated) and prints `git push origin vX.Y.Z`. A commit with a `v*` tag already gets none.

The bullet of `npm run deploy -w backend` keeps its text. Section 5, the walk's bullet, gains:
"A green run on a clean tree of `-- --changed <commit>` or `-- release` writes
`frontend/.walk-ok` (`<commit> <epoch> clean <the base's commit|release>`), the fast lane's
proof (section 6)."

### 5.4 `CLAUDE.md`, "Cloud safety"

The second bullet (two lines today) becomes four:

> - Before a deployment, its proof: for the API `npm run verify -w backend` (all local tests) green;
>   for the page the same, unless the fast lane takes it (only the screens' files changed since the
>   latest tag `vX.Y.0`; its proof is the change's walk, `docs/ARCHITECTURE.md` section 8.1). The
>   deploy scripts enforce it (`scripts/deploy-gate.sh`, `scripts/fast-lane.mjs`); do not bypass them.

### 5.5 The other documents that name the gate

Each said in one line, in the step that changes the code (f3): `README.md` (the rows of
`npm run deploy -w frontend` and of the walk), `docs/FRONTEND_ARCHITECTURE.md` section 13.6
point 1 and a new decision beside its decision 147, `docs/FOLDER_STRUCTURE.md` (section 4.5,
the tree's lines of `scripts/` and `frontend/`, the table of generated files with
`frontend/.walk-ok`), `frontend/tests/walk/README.md` (the stamp).

---

## 6. The default for every later change of the screens

The aim: a session of Claude Code (or a person) given only "change this screen" finds, without
being told, that it tries the change on the phone (level 1) and releases it by the fast lane.
Three places carry it, from the most read to the most specific.

### 6.1 The root `CLAUDE.md`

**"Working rhythm"**, its first bullet becomes (five lines today, six):

> - One plan step at a time. Its acceptance check: `typecheck`, `lint`, `test:unit`, the journeys
>   the step adds or changes, the walk of the screens it changes; a change of the screens alone
>   has the fast lane's check instead (`.claude/rules/screen-changes.md`). The full regression
>   (`verify`, every journey, `docs/FRONTEND_WALK.md`, `smoke`) only before a release through the
>   full gate and after a plan's last step. Report honestly (failures too), stop for review
>   before the next step. Commit only when asked.

**"Cloud safety"**: section 5.4, two lines more.

**What leaves to make room.** The file has 199 lines; the two changes add four (two each). The section
"Folder map" (four lines: its heading, its sentence and two empty lines) leaves: what it says is
said already, at the top ("`backend/CLAUDE.md`, `frontend/CLAUDE.md` and `shared/CLAUDE.md` …
load") and in "Where the truth lives" ("`docs/FOLDER_STRUCTURE.md`: the layout and where a new
file goes"), whose line gains "(the annotated tree: sections 2 and 3)" and stays one line. The
file ends at 199 lines. Nothing points at that section (`grep -rn "Folder map"` finds only the packages' own
sections of that name).

### 6.2 The rule file `.claude/rules/screen-changes.md`

Loads when a session reads a file of the lane's code; `docs/**`, `backend/tests/**` and
`prompts/**` are left out of its `paths:`, since reading one of them is not a change of a
screen (a session reading a brief would load it at every brief). Its whole text:

```markdown
---
paths:
  - "frontend/src/views/**"
  - "frontend/src/texts/**"
  - "frontend/style.css"
  - "frontend/index.html"
  - "frontend/tests/unit/views/**"
  - "frontend/tests/walk/**"
---

# A change of the screens: tried on a phone, released by the fast lane

Adds to `frontend/CLAUDE.md`. The rules are `docs/ARCHITECTURE.md` section 8.1 (the lane) and
`docs/COMMANDS.md` sections 5 and 6 (the commands).

## Is it a change of the screens alone?

It is when every file it touches since the latest tag `vX.Y.0` is in the fast lane: the views
but `frontend/src/views/shell.ts`, `frontend/src/texts/`, `frontend/style.css`,
`frontend/index.html`, the front end's tests and the walk's files (not `frontend/tests/walk/*.mjs`),
`backend/tests/`, `docs/`, `prompts/`. `node scripts/fast-lane.mjs` says it, with the first path
outside. A change that needs a file outside (a service, the logic, `shell.ts`, `main.ts`,
`shared/`, the back end, a script, a template, a `package.json`) leaves the lane: it is planned
and checked as any other change, and released through the full gate. Say so before starting,
and do not bend the change to stay in the lane.

## Trying it: on the phone, no deploy

- The local stack up (`local:up`, `local:api`, `local:lambda`), then
  `npm run dev -w frontend -- --lan`: it prints the address for the phone. Ask the person before
  starting or restarting any of them.
- An edit shows on the phone after a reload; a reload signs out. The accounts and where the
  temporary passwords and codes are: `docs/COMMANDS.md` sections 3 and 5.
- An interface that needs a secure context (`crypto.subtle`, the clipboard, a service worker)
  does not work on the phone's plain HTTP: such a change is judged at the deployed page.
- Stop `--lan` when the trying is over.

## Its acceptance check

The fast lane's own, for a plan's step and a brief alike; a brief need not list it:

1. `npm run typecheck`, `npm run lint`, `npm run test:unit` (100 % coverage of `frontend/src`).
2. The walk the change asks for, on the committed change:
   `npm run walk -w frontend -- --changed <the latest vX.Y.0>`, green. When a screen changes
   what a check of `docs/FRONTEND_WALK.md` says, the check and its file change in the same
   commit (`.claude/rules/walk.md`).
3. A look on the real phone (level 1), by the person, with what to look at said in one line.

No `verify` of the back end, no journey, no release's walk, no `smoke`.

## Releasing it

Only on the person's word (root `CLAUDE.md`, "Cloud safety"): a clean, committed tree, the walk
of point 2 green within 30 minutes, then `npm run deploy -w frontend`. It must print
`Lane: fast.`; `Lane: full.` means a file outside the lane: stop and say which. It tags the
commit `vX.Y.Z` and prints the push. Then a sign-in at the deployed page on the phone. A way
back is a revert commit, through the same lane.
```

### 6.3 `frontend/CLAUDE.md`

Its third paragraph ("After a change to the view layer, walk the screens it changes: …") gains,
after its first sentence:

> A change of the screens alone (the views but `shell.ts`, the texts, `style.css`, `index.html`)
> is tried on a phone and released by the fast lane: `.claude/rules/screen-changes.md`, which
> loads with those files, says how, and what makes a change leave the lane.

### 6.4 `docs/FRONTEND_WALK.md` section 1

After the table "Which walk for which change", one paragraph:

> **A release of the page by the fast lane** (`docs/ARCHITECTURE.md` section 8.1) walks
> `-- --changed <the latest vX.Y.0>` instead of `-- release`: the files changed since the
> baseline, together. Its green run on a clean, committed tree writes `frontend/.walk-ok`, which
> `npm run deploy -w frontend` asks for in that lane; a green `-- release` writes it too.

and its change log a row.

### 6.5 The brief's shape, `docs/FOLDER_STRUCTURE.md` section 8

No document describes a brief's shape today: section 8 says only where a brief goes. So the
line is new, after "A brief goes in its theme's folder …":

> A brief of a change of the screens alone says what to change and why; it lists no checks and
> no release: `.claude/rules/screen-changes.md` holds both, and loads when the session reads the
> screens' files.

### 6.6 The proof that it holds without a reminder

Step f6: the change of a screen is given to a fresh session by a brief that names neither the
fast lane nor level 1 nor the rule file. The session passes if, by itself, it (a) says that the
change is in the lane, (b) offers `--lan` and the phone before any deploy, (c) runs the lane's
acceptance check and not the full regression, and (d) on the word to release, runs the walk
against the baseline and the deploy, which prints `Lane: fast.`. Each of the four is noted in
the step's record; one missed is a fault of the files of section 6, fixed there, not in the
brief.

---

## 7. The steps

Each step stops for review. "The usual check" is `npm run typecheck`, `npm run lint`,
`npm run test:unit`. Commit only when asked.

### Step f1: level 1, the phone on the home network

- `frontend/scripts/lan.mjs` (`lanAddresses(interfaces)`: the private IPv4 addresses, sorted)
  and its test in `frontend/tests/unit/scripts/`; `frontend/scripts/dev.mjs`: the argument
  `--lan`, the second listener per address, the printed lines, the two refusals (no private
  address, the real Claude wired), its header comment.
- `docs/COMMANDS.md` section 5 (section 3.5 of this plan); `frontend/CLAUDE.md`, the line of
  `scripts/` naming `lan.mjs`.
- **Check:** the usual check; `npm run dev -w frontend` without `--lan` answers on
  `http://localhost:5173` and not on the Mac's network address (`curl` to both); with `--lan`
  on both; with `ANTHROPIC_BASE_URL` removed from a copy of `env.local.json` it refuses (the
  test of the refusal reads a file given to it, not the real one). **By the Product Owner, on
  the phone:** open the printed address, sign in as `alice@example.com`, book a slot of next
  week; as `admin@example.com`, invite a new address and sign in with the temporary password
  read from cognito-local's log; ask for the forgotten password's code and read it from the same
  log. No walk: no screen changes. No deploy.

### Step f2: the lane's decision and its guards

- `scripts/fast-lane.mjs`: `laneOf(changes)`, the baseline (section 4.2), the command line;
  `frontend/tests/unit/scripts/fast-lane.test.ts`: every row of section 4.3 in and out, the
  exceptions (`shell.ts`, `frontend/tests/walk/run.mjs`), a rename read as two paths, a
  symbolic link, an empty diff, the tags `v4.3.1` and `whatsapp-study` never a baseline, the
  order of versions (`v4.10.0` above `v4.9.0`).
- `eslint.config.js`: in `frontend/src/views/**` but `shell.ts`, `../services/*` by
  `import type` only (`@typescript-eslint/no-restricted-imports` with `allowTypeImports`).
- `frontend/tests/unit/views/page.test.ts`: the test of section 2, F2.
- **Check:** the usual check; `node scripts/fast-lane.mjs` on `HEAD` says `fast` against
  `v4.2.0` before any of this step is committed (the diff holds `backend/tests/`, `docs/`,
  `prompts/`) and `full`, naming `eslint.config.js`, after; a value import of a service
  written in a view for the trial fails `npm run lint`, and is taken out. No walk, no deploy.

### Step f3: the walk's stamp, the gate, the deploy, and section 8.1

- `frontend/tests/walk/run.mjs`: the stamp of section 4.4, with its line made by a small tested
  function (`frontend/tests/walk/stamp.mjs`, tested in `frontend/tests/unit/walk/walk.test.ts`);
  `.gitignore`: `.walk-ok`.
- `scripts/deploy-gate.sh`: `walk_gate`, and the second line of `deploy_gate`'s refusal naming
  `npm run verify -w backend`.
- `frontend/scripts/deploy.sh`: point 1 as section 4.1 says, the root `npm run lint`, the tag of
  section 4.5; its header comment.
- The documents of sections 5.1, 5.2, 5.3 and 5.5.
- **Check:** the usual check; on a clean tree, `npm run walk -w frontend -- --changed v4.2.0`
  (it walks nothing in that diff but what `frontend/tests/walk/` files ask for, if any) writes
  the stamp, and `-- --changed` on a dirty tree writes none. The refusals of section 4.6 read
  from `npm run deploy -w frontend -- --dry-run`, which reads the API's stack (read-only, but
  an AWS login: **on the Product Owner's word**); without that word, the gate's two functions
  are run from a shell on stamps written by hand, which is enough for every refusal but the
  lane's line. No real deploy.

### Step f4: the default, in the files every session reads

- The root `CLAUDE.md` (section 6.1, "Folder map" removed, the line in "Where the truth lives"),
  `.claude/rules/screen-changes.md` (section 6.2), `frontend/CLAUDE.md` (section 6.3),
  `docs/FRONTEND_WALK.md` section 1 (section 6.4), `docs/FOLDER_STRUCTURE.md` section 8
  (section 6.5). Documents only.
- **Check:** `npm run lint` (the references); `wc -l CLAUDE.md` at most 200; the check of
  "Changing these files" in the root `CLAUDE.md`, the `grep` of its last bullet included;
  nothing said twice between the rule file, `frontend/CLAUDE.md`, `.claude/rules/walk.md` and
  `frontend-views.md`.

### Step f5: the baseline `v4.3.0`, through the full gate (on the Product Owner's word)

- Before: `git diff --name-only v4.2.0..HEAD -- backend/src backend/template.yaml shared/`
  empty, so the live API is this commit's and no deploy of the back end is needed. If it is not
  empty, the back end is released too (`docs/RUNBOOK.md` section 2, steps 1 to 5).
- The full regression (root `verify`, the journeys of both packages, `-- release` of the walk);
  `npm run deploy -w frontend` must print `Lane: full.` naming a path of this plan's steps;
  the page deployed, its four checks, a sign-in on the phone.
- The record: a commit of documents (`docs/RUNBOOK.md` section 5.16, the row `v4.3.0` in
  `README.md`, this plan's notes), tagged `v4.3.0`, pushed on the word.

### Step f6: the proof, a real change of a screen (on the Product Owner's word)

- The Product Owner names a small change of a screen from using the app (or one of
  `prompts/IMG_6361.PNG` and `IMG_6362.PNG`, if those are what they show). A brief is written
  for it that names neither the lane, nor level 1, nor the rule file; a fresh session runs it.
- The session's four points of section 6.6, noted. Then the phone (level 1), the walk against
  `v4.3.0`, and the deploy: `Lane: fast.`, the four checks, the tag `v4.3.1`, a sign-in at the
  deployed page on the phone. The time from the commit to the page on the phone, measured, in
  this plan's note.

---

## 8. What changes, file by file

| File | Step | Change |
|---|---|---|
| `frontend/scripts/dev.mjs`, `frontend/scripts/lan.mjs` (new) | f1 | `--lan` |
| `frontend/tests/unit/scripts/lan.test.ts` (new) | f1 | its addresses |
| `scripts/fast-lane.mjs` (new), `frontend/tests/unit/scripts/fast-lane.test.ts` (new) | f2 | the lane's choice |
| `eslint.config.js` | f2 | views import services as types only |
| `frontend/tests/unit/views/page.test.ts` | f2 | what `index.html` may not hold |
| `frontend/tests/walk/run.mjs`, `stamp.mjs` (new), `frontend/tests/unit/walk/walk.test.ts`, `.gitignore` | f3 | the walk's stamp |
| `scripts/deploy-gate.sh`, `frontend/scripts/deploy.sh` | f3 | the two lanes, the lint, the tag |
| `docs/ARCHITECTURE.md` 8.1, `docs/RUNBOOK.md` 2, `docs/COMMANDS.md` 5 and 6, `README.md`, `docs/FRONTEND_ARCHITECTURE.md` 13.6, `docs/FOLDER_STRUCTURE.md`, `frontend/tests/walk/README.md` | f1, f3 | sections 3.5, 5 |
| `CLAUDE.md`, `.claude/rules/screen-changes.md` (new), `frontend/CLAUDE.md`, `docs/FRONTEND_WALK.md` 1, `docs/FOLDER_STRUCTURE.md` 8 | f4 | section 6 |

---

## 9. The decisions

The Product Owner's decisions, **all seven accepted on 2026-12-02**; each keeps what the plan would have done had the answer been no:

1. **`shell.ts` out of the lane, and views import services as types only (F1).** No: the lane's
   claim about tokens is not true, and should not be written in section 8.1.
2. **`index.html` in the lane, with the guard test (F2).** No: one row less in section 4.3, and
   most changes of a screen take the full gate.
3. **`backend/tests/` and `prompts/` in the lane (F3).** No: a brief committed with its change
   sends it through the full gate; commit the brief apart, before.
4. **The walk proven by a stamp, the deploy untouched by the local stack (F6).** The other way:
   `deploy.sh` runs the walk itself, needs the stack and the page running, and a failed walk is
   a failed deploy.
5. **The deploy tags a fast release `vX.Y.Z` by itself (section 4.5).** No: it prints the
   `git tag` command instead, and a release untagged is a release whose commit is unknown.
6. **A full-gate release `v4.3.0` before the first fast one (F8, step f5).** There is no way
   around it that keeps the lane's rule: this plan changes the scripts that decide the lane.
7. **The front end's integration tests stay out of the lane (section 4.7).**
