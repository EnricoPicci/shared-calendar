## Before opening the new session (operator, in your own terminal)

```bash
cd ../shared-calendar-walk-efficiency
nvm use
git status                          # clean, on the branch walk-efficiency
# Nothing listed: the stack is free. The API, the mailer, the page; then the five emulators.
lsof -nP -iTCP:3000 -iTCP:3001 -iTCP:5173 \
  -iTCP:8001 -iTCP:8002 -iTCP:8025 -iTCP:9229 -iTCP:9230 -sTCP:LISTEN
docker compose ls                   # no project "shared-calendar" running from another folder
```

- The stack is one machine's: its ports are fixed. **Open the session only when the release in
  `../shared-calendar-multi-calendar` no longer uses the local stack**, and stop any stack
  started from another folder first (`npm run local:down -w backend` there, after its
  `local:api` and `local:lambda`).
- The session starts the stack itself, from this folder, with `DYNAMODB_PORT=8002`
  (`docs/WALK_PLAN.md` section 9.2).

## Brief

Carry out **block 1 of `docs/WALK_PLAN.md`: step k1, then step k2**, one after the other, and
stop for my review when step k2 is committed. Follow the plan as written: it holds my decisions
(its section 2) and reopens none of them.

After this block the scripts that walked `v4.0.0` are kept where they can run, one command
walks what the release walked, on any weekday, and a run starts from a state it makes itself in
seconds, with no restart of the stack. No screen, no route and no check of
`docs/FRONTEND_WALK.md` changes its meaning.

Read these in full first:

- `CLAUDE.md`, then `frontend/CLAUDE.md` and `backend/CLAUDE.md`; `.claude/rules/comments.md`.
- `docs/WALK_PLAN.md`: **section 9 whole** (the blocks, the two standing permissions and their
  limits, where the work stops anyway, steps k1 and k2), section 2 (the decisions), section 3
  (findings F1 to F8: what is wrong with the kept scripts), sections 5.1 and 7 (where the
  scripts live, the state, the day and the hour), section 10 (the changes to `CLAUDE.md`).
- `docs/FRONTEND_WALK.md` section 1 (what the walk needs, its dates, what it changes and
  leaves) and the row v22 of its change log (what the release walked, in which modes).
- `frontend/walk/lib.mjs` and every script of `frontend/walk/`, before changing any.
- `docs/COMMANDS.md` sections 3, 3.5, 4 and 5; `backend/scripts/local-seed.sh`;
  `frontend/scripts/seed-local.mjs`; `frontend/tests/integration/local.ts` and
  `backend/tests/integration/setup.ts` (`resetCalendarTable`), which already write the local
  stack and may be reused.

### Step k1 — The scripts kept, and run by one command

As `docs/WALK_PLAN.md` step k1 says. What I want to be sure of:

1. **Playwright** is a development dependency of `frontend`, pinned to one exact version, added
   through npm at the root (`npm install -D -w frontend playwright@<version> --save-exact`), the
   lock file in the commit. Say which version and why that one. Its browser is fetched by one
   command, written in `docs/COMMANDS.md` section 5. Run `npm run audit -w backend` afterwards
   and report what it says.
2. **The scripts move to `frontend/tests/walk/`** as they are, still `.mjs`, still out of lint
   (`eslint.config.js`) and their outputs out of git (`.gitignore`): both lines follow the
   folder. They are not a vitest project yet: that is step k3.
3. **The eleven copies are deleted** (`s3b`, `s37b`, `s45b`, `s5b`, `s5c`, `s5d`, `s2itb`,
   `s67b`, `s67d`, `s210`, `s275`), after checking, script by script, that every check a copy
   records is recorded by a script that stays. A check that only a copy records moves into the
   script it belongs to. The scripts that throw are corrected.
4. **The dates follow the rules of `docs/FRONTEND_WALK.md` section 1**, in `lib.mjs`, with the
   calendar's own arithmetic (`shared/src/calendar/time.ts`, as `seed-local.mjs` uses it): the
   walk's date, next week and its days, next week's Sunday, the early days, the thirteenth day,
   the dates of the mail dialog, the instant of the daily mail. No offset that is right on a
   Monday only stays in a script (finding F4). Where a check cannot pass on some weekday
   because of its own text (check 104 from Friday on), do not reword the check in this block:
   say so in the note and let the runner report it as "not walked today, by its text", never as
   yes.
5. **The helpers each script copies** (`settle`, `go`, `say`, `weekOf`, the console's filter)
   are in `lib.mjs` once. Nothing else in the scripts is improved: no condition is strengthened,
   no sleep removed, no click turned into a key. That is steps k3 to k7, and mixing it in here
   would hide what this step measures.
6. **One runner, `npm run walk -w frontend`**: the scripts in their order, in the modes the
   release walked (English at 1280; section 2 and section 6.7 in Italian; every screen at 390 in
   English, in Italian and padded, with the phone's checks). One line a check and mode, the
   last result winning; the list of the document's checks the run did not record; a failing
   exit when a check is no. Section 6.6 (`MAIL_STAGE` `off`) is a part the runner does only
   when asked, since it restarts the API.
7. **The limits are written where a reader meets them**: a short `README.md` in the folder
   says what a green run does and does not prove today, by the list of finding F3, and that
   steps k3 to k7 remove them. `docs/FRONTEND_WALK.md` is not touched in this step.

**Check of k1:** the short check of the plan's section 9.5. Then, on a fresh, seeded stack
(`local:down`, `local:up`, `local:api`, `local:lambda`, `seed:local`, `dev`), **the one command
walks everything the release walked**, today, whatever weekday it is: every check yes, or the
report says, check by check, which of page, script and document is wrong. A script's fault is
corrected; a page's fault is reported and not fixed; a document's fault is listed for step k4
to k7 and not corrected here. Measure and write in the note: the time of the whole run and of
each mode, the time of the stack's start.

Then the "As done" note under step k1 in `docs/WALK_PLAN.md`, its version line, and **one
commit** ("Step k1 of docs/WALK_PLAN.md: …"), with this brief in it. Then step k2, without
asking.

### Step k2 — A known state without a restart

As `docs/WALK_PLAN.md` step k2 and section 7.1 say. What I want to be sure of:

1. **`npm run walk:reset -w frontend`** refuses any address that is not this machine's, as the
   seed does, and never stops or starts a container. It empties the tables `calendar`,
   `assistant` and `mail`; makes the back end's seed again; ends every account of cognito-local
   that is not one of the six seeded people; forgets the fake mail's mails; runs `seed:local`;
   then reads the state back and says it is the one `docs/FRONTEND_WALK.md` section 1
   describes, or stops and says what differs.
2. **Before writing it, find out and say** what of the back end's seed can be run again alone
   (the tables made again, the two calendars and their links, the six people's passwords,
   details and no language) without `docker compose up` and without a restart of `local:api`,
   and whether `env.local.json` comes out the same. If the seed must change for this, the
   smallest change, explained in plain words; if it needs more than that, stop and ask
   (section 9.3).
3. **What it does not reset, said plainly** in `docs/COMMANDS.md`: anything that lives outside
   the three tables, the accounts and the fake mail (for instance the browser's own memory,
   which a script's new browser does not share).
4. **The runner of k1 calls it first and last.** Measure it. If it takes more than about ten
   seconds, say how often it should then run; do not decide the per-file use here, which is
   step k3's.
5. **The scripts that today count on what an earlier script left** (finding F5) are not
   rewritten: the runner keeps their order. Only what a reset now makes impossible is adapted.

**Check of k2:** the short check. Then, on one stack with **no restart in between**:

- the walk of k1 twice in a row: both green;
- the root `DYNAMODB_PORT=8002 npm run verify`, then the reset, then the walk: green. This is
  the order a release will use;
- once: the three tables after a reset compared, item by item, with the tables of a fresh
  stack after `local:up` and `seed:local` (what may differ, such as identifiers made anew and
  times, named in the note); the accounts of cognito-local the same way;
- the daily counts start again: after a reset `alice` has her five mails and her ten messages,
  and each calendar its twenty invitations.

**Documents of k2:** `docs/COMMANDS.md` sections 3 and 5 (the reset, and the restart before a
walk no longer needed); `docs/FRONTEND_WALK.md` section 1, "What it needs" only (the reset in
the place of a fresh stack, which still works), with its change log; the root `CLAUDE.md` as
`docs/WALK_PLAN.md` section 10 says for step k2: the line about the restart before a walk
replaced, **the file still under 200 lines** (it has 199), nothing said twice, and the grep of
"Changing these files" run. Say in the report what moved where.

Then the "As done" note under step k2, the plan's version line, **one commit** ("Step k2 of
docs/WALK_PLAN.md: …"), and **stop**.

### Rules

- **The two standing permissions of `docs/WALK_PLAN.md` section 9.2 hold, within their
  limits**: one commit a step; the local stack started, restarted and reset from this folder
  without asking. No push, no merge, no tag. Nothing in the cloud.
- **Stop inside the block** for what section 9.3 lists: a fault of the page, a check whose
  meaning is wrong, a run that is not green and whose reason is not found, something the plan
  did not foresee, the stack in use from another folder.
- Never run the walk while the journeys of either package run, and the other way round: one
  stack, one `calendar` table.
- Unit tests come with any new code that has logic of its own and lives where coverage is
  enforced. `frontend/scripts/` is outside it: if the reset's logic is more than a few calls,
  put the part that decides in a file that can be tested, and test it.
- The comment rule holds in every file written or changed, the moved scripts' new lines
  included: plain words, references by path, no history.
- An "As done" note is a paragraph: what was built, what differed from the plan and why, the
  measures, what the next step finds ready. Where a measure replaces an estimate of the plan's
  section 7.3, the table there is corrected too.

### At the stop

Report in one or two simple sentences. Then what I must decide, which the plan already names:
whether the branch takes in the release's commits by a merge or by a rebase before block 2
(section 9.4), and anything the two steps found that the plan did not foresee.
