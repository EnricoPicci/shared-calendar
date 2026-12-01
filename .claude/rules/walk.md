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
- The file runs in every mode `levels.mjs` lists for it (`FILES`), unchanged: a
  difference between modes belongs in a helper, not in an `if` of the file. A file whose section
  holds a check written for a phone's width is listed at 390 too.
- A screen or a dialog that is new gets its look in `6-7-every-screen.walk.ts`
  (`support/look.ts`: no word outside the texts, no text cut, nothing past an edge).
- A file leaves nothing a later file needs: each starts from the reset.
- A new file is listed in `levels.mjs`: in `FILES` with its modes, and in `SCREENS` under the
  screens whose sections it walks. A new file of `frontend/src/views`, `logic` or `services`
  gets its row in `SOURCES` there: the screens whose walk a change to it asks for, or
  `english` when it is every screen's (lint).

## The mark `[T]`: a check that named tests prove whole

- A check is marked `[T]` only when tests prove every thing it asks to see, the page's side
  and the server's: the unit tests, the views' tests and the journeys of both packages. A part
  that needs a browser (the keyboard, the focus, a real dialog, the requests on the wire, the
  look) means no mark. In doubt, no mark.
- A mark names its tests: one row a test in the table "The checks the tests prove" of
  `docs/FRONTEND_WALK.md` section 9, with the test's file and the name of its `it`. A mark with
  no row, a row with no mark, a file or a name that is not there fail the lint (lint).
- A check added to the document, or one whose text changes, is compared with the tests in the
  same commit, and gains or loses its mark and its rows there. A marked check whose text
  changes is read against its tests again.
- A test renamed changes its row in the same commit; a test deleted takes the mark away,
  unless another test proves the same.
- A test added that completes the proof of a check marks the check in the same commit.
- A check that makes or undoes what a later check needs is never marked.
- The mark shortens a person's walk by hand. A file walks its marked checks like the others.

## When something changes

- A check added, removed or renumbered in the document changes its file in the same commit; a
  screen that changes what a check says changes the check and its file in the same commit. Then
  that file is run: `npm run walk -w frontend -- --file <name>` (`-- --changed` does it for
  every file of the walk the change touches).
- When a check says no, say which of three is wrong: the page (reported, not fixed here), the
  file, or the document (its change log names the check).
- A change to what `backend/scripts/local-seed.sh` gives is made in
  `frontend/scripts/walk-seed.mjs` too: `0-reset.walk.ts` fails until the two agree.
