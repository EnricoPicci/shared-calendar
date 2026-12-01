---
paths:
  - "frontend/tests/walk/**"
  - "docs/FRONTEND_WALK.md"
---

# The walk: its document and the files that walk it

Adds to `frontend/CLAUDE.md`. The design is `docs/WALK_PLAN.md` section 5. Paths are relative to
`frontend/tests/walk/`. `npm run lint` checks the rules marked (lint), through
`scripts/check-walk.mjs`.

## A section's file (`<section>-<name>.walk.ts`)

- One file per section of `docs/FRONTEND_WALK.md`, named by it: `2-sign-in.walk.ts`. It starts
  with `useReset()` and `useBrowser()` and ends with `consoleIsClean(…)`.
- One `check(<number>, …)` per check of the document, in the document's order, and nothing of
  the walk outside a `check`. Every check of the document is in one file and one only, and no
  file holds a number the document lacks (lint). A check whose own text says "**Not locally**"
  needs none.
- A check does what its marks say. `[K]`: `press`, `tabTo` and `typeIn` of `support/keyboard.ts`
  and no `.click(` (lint). `[N]`: `mark` before the action, `since` in what is expected. `[2]`:
  a second `openWindow()`.
- No selector in the file (lint): a thing of the page is named once, in `page/<screen>.ts`, by
  the ids and classes of `frontend/index.html`, and the file asks for it by that name.
- No word of the page in the file: a sentence a check quotes is `words.<key>`
  (`support/words.ts`), so that the same file walks in English, in Italian and padded. What a
  person types (an address, a note) is written in the file.
- A wait is on a state of the page, through `support/see.ts` (`says`, `holds`, `shown`, `gone`,
  `becomes`): no `waitForTimeout`, no `.catch(` on a wait (lint).
- The file runs in every mode the runner lists for it in `run.mjs` (`FILES`), unchanged: a
  difference between modes belongs in a helper, not in an `if` of the file.
- A file leaves nothing a later file needs: each starts from the reset.

## When something changes

- A check added, removed or renumbered in the document changes its file in the same commit; a
  screen that changes what a check says changes the check and its file in the same commit. Then
  that file is run: `npm run walk -w frontend -- --file <name>`.
- When a check says no, say which of three is wrong: the page (reported, not fixed here), the
  file, or the document (its change log names the check).
- A section rewritten on this frame leaves the list `NOT_REWRITTEN` of
  `scripts/check-walk.mjs`, and its `s*.mjs` scripts are deleted, in the same commit.
- A change to what `backend/scripts/local-seed.sh` gives is made in
  `frontend/scripts/walk-seed.mjs` too: `0-reset.walk.ts` fails until the two agree.

## The scripts of the release (`s*.mjs`, `lib.mjs`)

They walk the sections not rewritten yet and are outside the lint. They are corrected only when
a run shows a fault of theirs, and never extended: a new check is written on the frame.
