# The walk in a browser

What walks `docs/FRONTEND_WALK.md` in a browser (Playwright, headless Chromium), run by one
command: one file a section of the document (`*.walk.ts`, whose rules are
`.claude/rules/walk.md`), one test a check.

## What a green run proves, and what it does not

**A green run says: every check of `docs/FRONTEND_WALK.md` that can be walked on this machine
was done as the document writes it, on this day, on the state the reset makes.** One test a
check, the keyboard where the check is marked `[K]`, the page's own sentences read from
`frontend/src/texts/` in the language of the run, the requests in the condition where the check
names them, the console read at each file's end. After a check that fails, the rest of its file
is reported "not run".

What it does not say:

- **Checks 230 and 230a** are walked at the deployed page only, and never here. So is whatever only the
  deployed page has: Cognito itself, SES, the real Claude.
- **A sentence reworded in the texts** is not found: a file reads the page's words by their key,
  so it follows the texts. That the document still quotes the sentence is a person's reading.
- **How a screen looks** is asked by rules, not by an eye: `6-7-every-screen.walk.ts` asks of
  every screen and dialog that no word is outside the texts, no text is cut, nothing lies past
  an edge or over another thing (`support/look.ts`). A screen that is ugly within those rules
  passes; the pictures in `shots/` are there for a person to look at.
- **A check that depends on the day** (a slot "today", the last day of a month) is recorded as
  not walked today when its text says so.

## Which walk for which change

The whole walk is the release's. `levels.mjs` holds what a shorter one walks, as data: the
files with their modes (`FILES`), the files of the sections that are each screen's
(`SCREENS`), and the screens each file of `frontend/src/views`, `logic` and `services` belongs
to (`SOURCES`). `docs/FRONTEND_WALK.md` section 1 says it in words.

- `-- --changed` reads the files changed since the last commit and walks what they ask for
  together: a file of one screen asks for that screen's walk, the texts for the texts' walk,
  a file that is every screen's (the style sheet, the page, the shell, `shared/`) for the whole
  English walk, a file of the walk for itself. The back end, the documents and the tests ask
  for none.
- `-- screen <name>`, `-- texts`, `-- english`, `-- release` ask for a level by name;
  `--plan` beside any of them prints the files and modes and walks nothing.
- A screen's walk runs the files of its sections whole, never single checks: a check stands
  on the ones before it in its file. So a check marked `[T]` in the document, which a person
  may skip, is walked by its file all the same.

## The files and their modes

A mode is a width and a language: `1280 en`, `1280 it`, `1280 padded`, `390 en`, `390 it`,
`390 padded` (`padded` is the test language of `?padded`, in which a word the page did not take
from its texts shows without ⟦ ⟧). `levels.mjs` lists each file with its modes (`FILES`):

- Every section in `1280 en`; section 2, the sign-in screen, in Italian and at 390 too.
- The files whose section holds a check written for a phone's width (checks 12, 52, 111, 126,
  176, 191, 198, 220, 229, 236) in `390 en` too, whole.
- `6-7-languages.walk.ts`, the two languages themselves, in `1280 it`: it starts in a browser
  in English and walks in Italian.
- `6-7-every-screen.walk.ts`, the look of every screen and dialog, in all six.
- `6-6-mail-off.walk.ts` (checks 257 to 260) only with `-- --mail-off`: the file itself stops
  the API, starts it with e-mail off, and starts it again with e-mail on.
- `0-reset.walk.ts` is no section: it holds the walk's reset and the back end's seed together
  (the stack after one is, item by item, the stack after the other).

What a file needs before its first check it makes itself, after its own reset: through the page
where that is quick, straight in the stack where it is not what the section walks
(`support/api.ts`: a person of the run, a type, a window, an appointment that has ended). No
file needs what another left, so the order does not matter.

## Running it

`npm run walk -w frontend`, with what `docs/COMMANDS.md` section 5 says it needs. The runner
runs each file in each of its modes and prints, at the end, one line per check and mode, the
document's checks no file recorded, and the times; it makes the walk's state once more after
the last file (`npm run walk:reset -w frontend`), so that the stack is left as seeded. It ends
in failure when a check is no or not run, or a file failed.

One file alone, in its modes, after its own reset: `npm run walk -w frontend -- --file 2-sign-in`.
Less than the whole walk: the section above.

## What is in the folder

- `*.walk.ts`: the sections. `support/`: what they stand on (the modes, the words by key, the
  windows, the keyboard, the waits, a check, the layout, the look of a screen, the stack).
  `page/`: each screen's selectors, named once.
- `dates.ts`, `report.mjs`, `levels.mjs`: the dates that follow from the day of the walk, the
  report of a run, and which walk a change asks for; all without a browser, tested in
  `frontend/tests/unit/walk/`.
- `run.mjs`: the runner.
- Written by a run, out of git: `results-<tag>.jsonl` (one line a check as it was recorded) and
  `shots/` (the pictures of the screens).

`run.mjs`, `report.mjs` and `levels.mjs` are plain scripts outside the lint; the `.ts` files are in the lint
and in vitest (its project `walk`, only with `RUN_WALK=1`, which the runner sets).
