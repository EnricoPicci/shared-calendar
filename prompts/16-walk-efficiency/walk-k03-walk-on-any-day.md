# The walk on any day

Make the walk run on every day of the week and at every hour.

## What we want

- Today the walk's reset fails from Friday afternoon to Sunday ("alice has 4 appointments to
  come, not the seed's 5"), and no screen is walked.
- The cause, as seen on 2026-12-05: the seed books two of `alice`'s five appointments in the
  week of today, which late in the week has too few free slots left.
- After the change the reset leaves the same state whatever the day and the hour, and the walk
  is green on it.

## Decided (Product Owner, 2026-12-05)

- All five appointments go in the next week, which always has room.
- One seed for both: `seed:local` itself changes. The week looked at by hand is the walk's.
- A check that looked at an appointment in this week looks at the next week. Its meaning stays.
- Other things found that depend on the day or the hour: mend what is small, list the rest.
- The proof: the seed and the reset can be told another "today", and the reset is tried on
  seven days, late evening too. The whole walk runs once, on the real day.
- The fix is merged into `main`, then `main` into `calendar-api-keys`. Nothing is pushed
  without my word.

## What to produce, and what not to touch

The seed, the reset's expected state, the walk's files and documents that follow them. No
screen, no route and nothing of `backend/src`, `shared/src` or `frontend/src` changes.

## What to read first

- `CLAUDE.md`, `frontend/CLAUDE.md`, `.claude/rules/walk.md`.
- `frontend/scripts/seed-local.mjs`, `walk-seed.mjs`, `walk-state.mjs`, `walk-reset.mjs`.
- `frontend/tests/walk/README.md`, `support/days.ts`, and the walk files that use `alice`'s
  seeded appointments.
- `docs/FRONTEND_WALK.md` section 1; `docs/COMMANDS.md` on `seed:local` and `walk:reset`.

## The questions to settle

1. Which checks move to the next week? List them before changing them.
2. How is the seed told another "today", when the server's clock stays the real one?
3. What else depends on the day or the hour, and which of it is small?
4. What must the walk files of `calendar-api-keys` take over after the merge?

Ask first what is not clear. What comes back for review: your answers to the four questions,
before any file changes; then the change, with the walk's result on the day it ran.
