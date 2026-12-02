## Before opening the new session (operator, in your own terminal)

```bash
nvm use
git switch main
git status                                    # clean, on main (v4.2.0 or later)
```

No local stack is needed: this session reads and writes documents only. No cloud.

## Brief

Review the rules that govern how this app is developed and tested, and write a plan of
improvements so that **each change gets the right level of testing**:

- **no compromise on safety**: every check that can catch a real risk of the change still runs;
- **no wasted runs**: no check runs that the change cannot make fail.

Write the plan as `docs/TEST_LEVELS_PLAN.md`. Build nothing. Stop for my review when the plan
is written.

### Why

After `v4.2.0` I will ask for many small changes, most of them to the screens, found by using
the app on real phones. Each must be tried and released quickly. Today one rule fits all: a
release of the page needs the back end's whole `verify` with every journey, on the same commit,
within 30 minutes, even when only a screen changed. That re-proves code that did not change. The
same may be true of other kinds of change, and the opposite may be true too (a change that
deserves a check nobody runs).

### What to review

The rules, wherever they live: the root `CLAUDE.md` ("Working rhythm", "Cloud safety"), the
packages' `CLAUDE.md`, `.claude/rules/`, `docs/ARCHITECTURE.md` section 8.1, `docs/RUNBOOK.md`
section 2, `docs/FRONTEND_WALK.md` section 1, `docs/COMMANDS.md` sections 4 to 6; and the tools
that enforce them: `scripts/deploy-gate.sh`, both deploy scripts, `backend/scripts/verify.sh`,
`frontend/tests/walk/levels.mjs`, the lint and coverage settings.

For each kind of change, at least: documents only, tests only, a screen (look and words), the
front end's logic or services, `shared/`, the back end's code, a template or a permission,
scripts and tooling, dependencies, a release. Answer:

1. What runs today before a commit and before a deploy, and how long it takes.
2. What of that cannot fail because of this change (waste).
3. What risk of this change no check covers (a gap).
4. The right level, and who chooses it.

### What the plan must hold

- **The levels**: one short table, kind of change → the checks before a commit → the checks
  before a deploy. Safety-critical areas (tokens, permissions, the security headers, the API's
  rules) never take a lighter level.
- **Chosen by the tools, not by memory.** Where possible a script decides the level from the
  diff (the deploy, the walk's `--changed`), and refuses with a clear reason and the command to
  run. A rule a person must remember is the last resort.
- **Written where every session reads it**: the root `CLAUDE.md` (under its 200 lines: say what
  moves out), a file of `.claude/rules/` where a rule concerns some files. A later brief or plan
  points at the level; it does not list checks.
- **Trying a screen on a real phone**, before any deploy, against the local stack
  (`npm run dev -w frontend` listens on `127.0.0.1` only today): how, and what it exposes.
- **The changes**, file by file, and **small steps**, each with its acceptance check. Level of
  the plan's own steps: as the plan itself decides. The last step proves the result: a real
  change of a screen, run from a brief that names no level, released on my word.
- **The decisions for me**, each with its consequence.

### Starting points

An earlier draft limited to the screens (commit `5414837`, `docs/FAST_FEEDBACK_PLAN.md`, deleted
since) found these; check them, keep what holds:

- a fast lane for the page alone, chosen by the deploy from the diff against the latest release
  tag `vX.Y.0`, proven by a stamp of a green walk of the change, its release tagged `vX.Y.Z`;
- `frontend/src/views/shell.ts` creates the session store and every service: it is not "just a
  screen"; `frontend/index.html` can be guarded by `page.test.ts`;
- `backend/tests/`, `docs/` and `prompts/` are never deployed; the walk's runner must not decide
  its own lane; a rename must not hide a path (`git diff --no-renames`);
- the root `npm run lint` is the only one that runs `scripts/check-walk.mjs`;
- the front end's integration tests exercise only the services;
- measured times: back end's `verify` about 4 min, the release's walk about 7, one screen's walk
  under 2, the page's deploy about 3.

### How to write it

Short and clear: only the key points, in plain words, short sentences, no repetition. A reader
should finish it in ten minutes. Where the guidance above is wrong once you have read the code,
say so and propose the change.
