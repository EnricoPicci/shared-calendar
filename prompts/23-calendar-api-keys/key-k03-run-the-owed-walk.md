# The walk owed for ck6 to ck10

Run the walk that the steps ck6, ck8, ck9 and ck10 of `docs/CALENDAR_KEYS_PLAN.md` left owed,
and mend what it finds.

## What we want

- The walk of everything changed since ck5 (commit `bd8ad4e`), green, on the branch
  `calendar-api-keys`.
- Section 4.11 of `docs/FRONTEND_WALK.md` (checks 284 to 293, the file `4-11-assistant-key`)
  has never been walked. It was written blind: expect to mend it.
- When a check fails, find out who is wrong, the walk's file or the page. Mend the walk's file
  yourself. A fault of the page or of the server is told to me first.
- The plan's notes of ck6, ck8, ck9 and ck10 then say the walk ran, with its day and result.

## What to produce, and what not to touch

The walk's result, the mended walk files, the plan's notes. Nothing is pushed or deployed.
ck11 does not start.

## What to read first

- `CLAUDE.md`, `frontend/CLAUDE.md`, `.claude/rules/walk.md`.
- `docs/CALENDAR_KEYS_PLAN.md`: the notes of ck6, ck8, ck9 and ck10, and its version line.
- `docs/FRONTEND_WALK.md` sections 1 and 4.11; `frontend/tests/walk/README.md`.
- `frontend/tests/walk/4-11-assistant-key.walk.ts` and the page objects it uses.

## The questions to settle

1. The local API was last built from `main`'s code, without the key's routes. Ask me before
   you stop it; then build the back end on this branch and start the API and the invoke again.
2. Two files named "… 2.md" lie untracked in `prompts/16-walk-efficiency/`. Ask me whether to
   delete them.
3. Does the new seed (all of `alice`'s appointments in the next week) change anything for the
   files this branch added? Say what you found.
4. Section 6.6 restarts the API twice and is left out of this walk. Say so in the report; it is
   walked with the release.

Ask first what is not clear. What comes back for review: the walk's lines, what you mended and
why, anything of the page you found wrong; then I say whether to commit.
