## Before opening the new session (operator, in your own terminal)

```bash
nvm use
git status                                                             # clean, on the branch multi-calendar
DYNAMODB_PORT=8002 npm run local:down -w backend                       # a fresh local stack: the journeys need clean tables
DYNAMODB_PORT=8002 npm run local:up -w backend
npm run local:api -w backend 2>&1 | tee /tmp/shared-calendar-local-api.log   # a terminal of its own
npm run local:lambda -w backend                                        # a third terminal
```

Only when part A is done and the cloud comes next:

```bash
aws sso login --profile shared-calendar-admin --use-device-code
export AWS_PROFILE=shared-calendar-admin
aws sts get-caller-identity --profile shared-calendar-admin            # the AdministratorAccess role
```

- **This release changes the cloud, sends real mail, costs money once (the paid evaluation) and
  deletes data (the old calendar's items). There is no way back to `v3.1.0`**: a fault after the
  API's deploy is fixed in this code and deployed again.
- Each command that changes the cloud, the paid evaluation included, is run **by me, in my own
  terminal**, after a go I give in the session for that command alone. The session runs the
  local checks, read-only `aws` commands and curl without credentials, and writes the documents.
- **Decided by me for this release** (2026-11-30):
  1. **Any hour.** No real user has an account yet: no hour is fixed and nobody is told.
  2. **Four addresses of mine, each verified in SES before part C**: the super-user's, the
     first calendar's Administrator's, a second Administrator's and an ordinary person's. An
     address is one person in the new pool, so the four differ. None is written in a
     command's argument, a document or a message: the session checks that four are verified,
     never which.
  3. **The first calendar's name** is typed by me in the page on the day.
  4. **The old pool is retired in this session** (step R12), after the tag and the merge.

## Brief

Carry out the release of several calendars, `v4.0.0`: section 5 of
`docs/MULTI_CALENDAR_PLAN.md`, items R1 to R12, in that order, as `docs/RUNBOOK.md` section 2.5
writes them for the operator. Follow CLAUDE.md's working rhythm: its checks, an honest report,
a stop at each pause.

After this release the stack `shared-calendar-api` runs the code of the branch `multi-calendar`:
a pool of people who sign in with their e-mail address, several calendars, each with its
Administrator, and a super-user who creates and deletes them. The page `shared-calendar-web`
shows it. Nothing is migrated: the super-user is made, creates the first calendar, and its
Administrator sets it up again by hand. The items of the old calendar are deleted from the
tables once the new code is checked. The release is recorded, tagged `v4.0.0` and merged into
`main`.

Read these in full first:
- `CLAUDE.md`: "Working rhythm" (**the closing message is short**), "Hard rules from the
  design", **"Cloud safety"**, "Comments"; then `backend/CLAUDE.md` and `frontend/CLAUDE.md`.
- `docs/MULTI_CALENDAR_PLAN.md`: **section 5** (the release, "No way back", what the release
  does about the rest); the notes "As done (step cal16)" and "Stop 4, decided by the Product
  Owner on 2026-11-30"; section 6.3 (when to stop and ask); section 7.
- `docs/RUNBOOK.md`: **section 2.5, whole** (the steps this brief runs and corrects), section 2
  (the deploy, steps 1 to 6), 2.1 to 2.4 (the smoke test), 3.3 (the stages of e-mail), **5.3**
  (the open items), 5.12 (the last record, for the form of the new one), 6 and 7.
- `docs/MULTI_CALENDAR_ARCHITECTURE.md`: sections 4.3 (the super-user), 7.2 (a calendar's
  deletion), **10.7** (what stays in the tables, by key), 12.3 (the privacy checks), **14.1**
  (the facts of the new pool, to check again).
- `docs/ARCHITECTURE.md` section 6.11 (the forgotten password) and 9.3 (the smoke test).
- `docs/COMMANDS.md` section 6 (`smoke`, `deploy`, `bootstrap-superuser`, `assistant:eval`).
- `backend/samconfig.toml` (its `parameter_overrides` line and the trap its comment
  describes), `backend/template.yaml` (the two pools), the headers of `backend/scripts/smoke.sh`,
  `backend/scripts/target.sh` and `frontend/scripts/deploy.sh`.

## Where we are (2026-11-30; measure again at the start)

- The branch `multi-calendar`, in the worktree `../shared-calendar-multi-calendar`, at
  `338a726`, pushed: the build finished, Stop 4 passed, the forgotten password built. The plan
  at version 20, the design at version 8.
- `main` at `491ca3c` (`v3.1.0`), which runs in the cloud, API and page, at `MailStage=on`. The
  branch is 25 commits ahead of it and none behind: R1 has nothing to merge unless `main` moved.
- SES: the domain verified; the account in the sandbox, production access asked, AWS's answer
  pending. Mail reaches verified addresses only, 200 a day, one a second.
- At Stop 4 the Product Owner looked at the pages locally, read the Italian of
  `docs/MULTI_CALENDAR_ITALIAN.md` and the release's list. R3 is done but for the four doubts
  of that document's section 14, which the session asks about once, at the start.
- Never run in the cloud or with the real model: the new smoke test; the sign-out everywhere on
  the new pool; the 90 requests of the evaluation, 21 of them and their seeding of three
  calendars never played; a `DELETE` with a body through the page's address; a calendar's
  deletion and its closing mail; an invitation sent again to a person who never signed in; the
  forgotten password's mail. `docs/FRONTEND_WALK.md` was written from the code, not walked.
- The command of step R10a, which deletes the old calendar's items, is not written.

## Decided already (the Product Owner, Stop 4)

1. Nothing is migrated; the release starts clean.
2. No way back to `v3.1.0`: fix forward.
3. The paid evaluation is played once, before the API's deploy. A second run is asked for first.
4. The old calendar's items are deleted at the release, once R9 and R10 are good (R10a).
5. A declined invitation that stays on "Calendars" is a known limit of this release.
6. Tests are lean: only what a change needs. The full regression is run once, at R2.

## The parts

Four parts, a stop at the end of each. **Each point that changes the cloud waits for my go**;
the session proposes the exact command and I run it.

### Part A: everything local. Nothing reaches the cloud, not even a read.

1. **The start.** `git status` clean; `git fetch`; `main` merged if it moved, and the short
   check run again (R1). The four Italian doubts asked, one question.
2. **The command of R10a, written and tried locally.** A script of the operator's in
   `backend/scripts/`, with its npm script and its entry in `docs/COMMANDS.md`, in the house
   style of `bootstrap-superuser` (a target `local` or a stack's name, through `target.sh`).
   - It deletes from the table `calendar` the items of the old layout, **named by their old
     keys, one list written in the script** from `docs/MULTI_CALENDAR_ARCHITECTURE.md` section
     10.7: `LOCK`, `SETTINGS`, `TYPE`, `PATTERN`, `OVERRIDE`, `WINDOW`, `APPT`, `EVENT`,
     `APPTID#…`, `DELETEDUSER#…`. The exact keys are read from the code of `v3.1.0`
     (`git show v3.1.0:backend/src/lib/calendarDb.ts`), not guessed. It also deletes the old
     settings of the daily mail in the table `mail`, by its old key. It leaves what expires by
     itself.
   - It never touches an item under `CALENDARS`, `CALNAME#…`, `CAL#…` or `PERSON#…`: it refuses
     to run if a key of its list could match one of these, and a test says so.
   - Without a flag it only counts: so many items per kind, no item's content printed. With
     `--delete` it asks me to type the count back, then deletes, then counts again and says
     zero or what is left. Run twice, the second run finds nothing.
   - Its IAM needs are my own credentials; no function and no role changes.
   - Tried locally: items of the old layout written by hand in the local tables beside the two
     seeded calendars; the count; the deletion; the seeded calendars, their appointments and
     the people's links still whole, proved by one journey file run after it.
   - `docs/RUNBOOK.md` section 2.5, step R10a, completed with the command.
3. **The full regression (R2)**, on the commit to be deployed, clean tree: the root
   `DYNAMODB_PORT=8002 npm run verify`; every journey of the back end, then of the front end,
   never together; the smoke test locally. The local API stalled once in the build: a stall is
   told from a slow start with `docker ps`, and a second stall on the same request is a stop.
4. **The walk**, `docs/FRONTEND_WALK.md` in a browser, by the session: every check, in English
   at a desktop's width; the checks of sections 2 and 6.7 and one screen of each kind in
   Italian; every screen once at 390 px. A check that does not match the page is a finding:
   the page is fixed when it is wrong, the check when the check is wrong, and each is said in
   the report. What only a person can check (section 7 of the walk) is listed for me.
5. **What part A changed** is committed on my word (one commit, the brief included), pushed on
   my word, and the regression's lines are run again only for what changed after it.

**Stop A:** what was found and fixed, the walk's findings, the commit to be deployed.

### Part B: the paid evaluation (R4). My go; about 70 US cents.

6. The session says the cost again, what the run needs (`docs/COMMANDS.md`, `assistant:eval`:
   the real Claude wired, by me; a local stack started afresh, never after a gate on the same
   tables; `local:api` started through `tee`; `local:lambda` running) and the exact command,
   with `--ceiling 2`, `--out` and `--hand`. I run it and record it. The session
   reads the result: the requests that failed, **every answer about the wrong calendar read
   by hand**, the cost. What fails is fixed (the instructions, a tool's description, a
   request that asks the wrong thing), with the unit tests of what changed; a second run is
   proposed with its cost and waits for my go.

**Stop B:** the result in three lines; if code changed, the new commit to deploy and what of
the regression was run again for it.

### Part C: the cloud. Each point on my go, for that point alone.

7. **The start, read-only.** The stack's state and its outputs; SES's domain `SUCCESS` and the
   sandbox's quota (`aws sesv2 get-account` with a `--query` of `ProductionAccessEnabled` and
   `SendQuota` only); my four addresses verified, checked by their count and status, **no
   address printed**; the appointments still to come of the old calendar counted and the last
   Excel backup in my hands (R5, mine; nobody is to be told).
8. **The API's deploy (R6).** The gate's `verify`, then `npm run deploy -w backend`. The change
   set is read before `y`, against `docs/RUNBOOK.md` section 2.5's table: `PeoplePool`, its
   client and its group **added**; fourteen functions added, four removed, with their roles
   and log groups; `InviteMessagePermission` **replaced**, the one replacement expected; the
   old pool, its client and its Administrator **not there at all**; **no Remove and no
   Replacement of a table, of a pool or of the SES identity**. Anything else is a stop. From
   this moment the old page no longer works.
9. **The page's deploy (R7)**, at once: `npm run deploy -w frontend`; its four checks PASS.
10. **The super-user and the first calendar (R8).** `npm run bootstrap-superuser -w backend --
    shared-calendar-api`, by me. In the page, by me: the first calendar created with its
    Administrator's address; the Administrator's invitation received, the first sign-in, "Your
    details", the invitation accepted.
11. **The facts and the smoke test (R9).** The facts of the new pool of
    `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 14.1 read again, read-only. The smoke test
    by me: `npm run smoke -w backend -- shared-calendar-api`; every line PASS, its two
    throw-away calendars gone at the end, its closing mails received. Every log group since
    the deploy searched by fields (`level`, `status`, `route`, `outcome`), never `@message`:
    no `error` but what the smoke test expects, no warning `account_not_ended`.
12. **My look (R10)**, listed once by the session, then it waits for my report, every
    recipient verified: a second calendar and its Administrator; one person invited to both,
    their time busy elsewhere; "Send again" to a person who never signed in; "Forgot your
    password?" with its mail, in the person's language; the change of password and the
    sign-out everywhere; a mail on demand and the daily mail of each calendar, in Italian too;
    the assistant asked about each calendar; a throw-away calendar deleted from the page, its
    closing mail; the page on a real phone.
13. **The alarms, read-only**: the API's 5xx alarm, the mailer's, the eraser's and the daily
    starter's, by name, state and last change.

**Stop C:** what the cloud showed against the runbook, what I saw, anything fixed forward
(each fix its own commit, its own go, its own deploy), and the count of old items waiting.

### Part D: the old data, the record, the tag.

14. **The old items deleted (R10a)**, only after my word that R9 and R10 are good. The count
    first, by me; the numbers read against step 7's; then `--delete`, by me; then the count
    again: zero. The page and the first calendar looked at once more.
15. **The documents**: `docs/RUNBOOK.md` section 2.5 corrected by what really happened and no
    longer "never run", its record in a new section 5.13 (the commits, the change set, the
    smoke test's lines, the evaluation's result and cost, the mails seen, the alarms, the old
    items' counts), section 5.3's open items closed or kept; `README.md` "Versions": `v4.0.0`;
    `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 14.1 "tried in the cloud" and section 10.7's
    last word on the old items; `docs/MULTI_CALENDAR_SEQUENCE.md` closed; the plan's note of
    the release and its version line; the root `CLAUDE.md` names
    `docs/MULTI_CALENDAR_ARCHITECTURE.md` among the documents where the truth lives, **under
    200 lines**, with room made in the same change. `npm run typecheck` and `npm run lint`
    green. Committed on my word.
16. **The tag `v4.0.0`** on the record's commit, and **the branch merged into `main`**
    (fast-forward), each created and pushed only on my word (R11).
17. **The old pool retired (R12)**, in this session, after step 16: two deploys
    from `main`, the first with the pool's deletion protection off, the second without the
    old pool's resources and the parameter `AdminUsername`, in the template and in
    `backend/samconfig.toml`; each change set read; what step cal1 of the plan showed about a
    protected pool kept in mind. The smoke test is run once more after the second deploy, and
    the record of step 15 gains these two deploys in a commit of its own, on my word.

Not in this release: part B of step m10 of `docs/EMAIL_PLAN.md` (it waits for AWS's production
access, from the merged `main`; the mailer's right on every identity stays until then); the
real Users invited; the branches `gdpr` and `whatsapp`; a way for a person to drop a declined
invitation; a third super-user or calendar beyond what the look needs.

## How we work in this release

- **Messages to me are short.** At the end of a point and at each pause: one or two simple
  sentences on what was done, then plainly what I must decide or do. Questions one at a time,
  in simple words.
- **The pauses:** the end of each part; before each go; a change set that shows a Remove or a
  Replacement of anything that holds data or of a pool, or anything the runbook's table does
  not name; a smoke line FAIL or a throw-away calendar left behind; a mail that does not
  arrive or lands in spam; an alarm in ALARM that the expected answers do not explain; a count
  of old items that differs from step 7's; anything in the cloud that differs from
  `docs/RUNBOOK.md` section 2.5; two documents that disagree; and above all **an answer, a
  mail or a text of the assistant that holds something of another calendar: it is never worked
  around, and the release stops there.**
- **Each go is for one command.** A go for the deploy is not a go for the smoke test. When a
  command fails, I am told what happened and nothing is retried without a new go.
- **AWS in the session: read-only only** (`describe-*`, `get-*`, `list-*`,
  `filter-log-events` with fields only), and none at all in part A. Never `sam deploy`,
  `npm run deploy`, `npm run smoke` against the stack, `npm run bootstrap-superuser`,
  `npm run assistant:eval`, `npm run assistant-key`, `npm run budget`, the command of R10a
  against the stack, or any `aws` command that creates, changes or deletes, from the session.
- **Recorded output**: I record with `script -q /tmp/<name>.txt <command>`; the session reads
  those files with commands that print the lines needed, never a whole file or the
  neighbourhood of a prompt, and never a line that holds an address.
- **The local stack**: in part A the session may stop and restart it without asking; from
  part B on it asks first, since I run it in my own terminals.
- **Fixing forward**: a fault found after the API's deploy is said in one sentence with the
  fix proposed; the fix has the tests it needs and no more, its own commit and its own deploy
  on my go, and the smoke test is run again after it.
- **Hard rules that bear on this release:** no token, password, account id or e-mail address
  in a command's argument, a log, a document or a message to me (the repository is public);
  logs never hold a name, an address or a text of a mail or of the assistant; no IAM wildcard
  but the mailer's `identity/*`; no bypass of the deploy's gate; no amend of a commit; no
  formatter; nothing outside this worktree but the merge into `main` of step 16.

## Acceptance

- The stack `shared-calendar-api` and the page run the tagged code; the smoke test passed in
  the cloud with every line PASS and nothing left behind.
- A super-user, the first calendar and its Administrator exist; I saw the invitations, two
  calendars, busy elsewhere, the forgotten password, a calendar's deletion and its closing
  mail, with real mails.
- The paid evaluation was played once before the deploy, its wrong calendars read by hand,
  its cost recorded.
- The old layout's items count zero in the tables; the new calendars are whole.
- The old pool, its client, its Administrator and the parameter `AdminUsername` are gone from
  the stack and from the template; the smoke test passed again after it.
- `docs/RUNBOOK.md` section 2.5 says what was really done, section 5.13 holds the record,
  `README.md` names `v4.0.0`; `git status` clean; the tag and `main` pushed on my word.
- The closing message: what runs in the cloud, in two sentences; what was fixed forward; what
  stays owed (part B of step m10, the real Users, the open items
  kept), each with where it is written.
