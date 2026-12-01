# The walk in a browser

What walks `docs/FRONTEND_WALK.md` in a browser (Playwright, headless Chromium), run by one
command. Two kinds of file live here while `docs/WALK_PLAN.md` is carried out: the sections
rewritten check by check (`*.walk.ts`, whose rules are `.claude/rules/walk.md`), and the scripts
of the release (`s*.mjs`), kept as the release walked them, for the sections not rewritten yet.

## The sections rewritten

Section 2, the sign-in screen (`2-sign-in.walk.ts`), in `1280 en`, `1280 it`, `390 en` and
`390 it`; section 3, a User of two calendars, one file a subsection (`3-1-calendars.walk.ts` to
`3-8-password.walk.ts`), in `1280 en`. For these a green run does say that every check was done as the document writes it:
one test a check, the keyboard where the check is marked `[K]`, the page's own sentences read
from `frontend/src/texts/` in the language of the run, the requests in the condition where the
check names them, the console read at the file's end. After a check that fails, the rest of its
file is reported "not run". What a file needs before its first check it makes itself, after
its own reset: through the page where that is quick, straight in the stack where it is not what
the section walks (`support/api.ts`: a person of the run, a type, a window, an appointment that
has ended). One file alone, in its modes, after its own reset:
`npm run walk -w frontend -- --file 2-sign-in`.

`0-reset.walk.ts` is no section: it holds the walk's reset and the back end's seed together
(the stack after one is, item by item, the stack after the other).

Everything below is about the scripts of the release.

## What a green run proves, and what it does not

**A green run says: every condition these scripts hold was true, on this day, on the state
the reset makes.** It does not say that every check of `docs/FRONTEND_WALK.md` was done as written. The
conditions are the release's, left as they were, and they are weaker than the document in these
ways (`docs/WALK_PLAN.md` section 3, finding F3):

- **The keyboard.** 161 checks are marked `[K]`, done by keyboard only. The scripts click:
  almost no `[K]` check is done by keyboard.
- **Never recorded:** checks 109 and 110 (the daily mail started by hand, and twice), and 230.
  The runner lists them at the end of every run.
- **Recorded as yes whatever happened:** check 215 when the row was gone, and the English frame
  of check 265, compared with a constant.
- **Half of the condition not looked at**, through the order of `||` and `&&`: checks 190 and
  241.
- **What the check asks to see is written in the note only, not in the condition:** checks 128,
  138, 162, 243.
- **Weaker than the text:** 104, 108, 198 (measured on a hidden element), 220 (one dialog of
  three), 236, 271 to 273 and 219 (the Italian words the check names are not looked for: the
  script looks for a short list of English words that must be absent).
- **The console**, asked at the end of every screen, is in a condition at four checks only.
- **Waits whose failure is swallowed** (`.catch(() => {})`), among them the wait for the week to
  load, used by every check of the week.
- **The phone.** Checks 176, 191 and 198 are written for a phone's width too and are walked at
  1280 only; so are checks 12 and 52 of the rewritten section 3, until its files run at 390. At 390 the scripts look at every screen once (no sideways scroll, every
  dialog and button in the window, no cut text) and walk checks 111, 126, 220, 229, 236, 275
  and 283.

Steps k3 to k7 of `docs/WALK_PLAN.md` rewrite the scripts section by section and remove these
limits; until then a fault of the page in one of these places is found by a person's walk only.

## Running it

`npm run walk -w frontend`, with what `docs/COMMANDS.md` section 5 says it needs. The runner
(`run.mjs`) makes the walk's state first (`npm run walk:reset -w frontend`, which empties the
local tables and needs no restart) and again after the last script, so that a run can follow
another run or the journeys and leaves the stack as seeded. It runs the scripts in the order
below and prints, at the end, one line per check and
mode (the last result of a check wins), the document's checks no script recorded, and the
times. It ends in failure when a check is no or a script stopped.

| Mode | Scripts, in order |
|---|---|
| `1280 en` | `s37` (a set-up only), `s4a`, `s45`, `s46`, `s47`, `s48`, `s38` (admin), `s5`, `s6a`, `s65`, `s66`, `s67a`, `s67sweep` (and with `?padded`), `s67c` |
| `390 en`, `390 it`, `390 padded` | `s390`, then `s390b` in English and in Italian |

The scripts of section 6.7 (`s67a`, `s67sweep`, `s67c`) change the language themselves and are
counted in `1280 en`. Section 6.6 with e-mail switched off (`s66` with `STAGE=off`, checks 257
and 258) runs only with `-- --mail-off`: the runner then stops the API, starts it with e-mail
off, and starts it again with e-mail on.

**The order matters.** A script needs what an earlier one left: `s37` makes the early types and
windows and the User `walk-<tag>-a` that `s45` and `s48` look at and `s48` removes (it walks no
check: it stays until section 4 is rewritten); `s65` needs the booking of `s4a`; `s67a` and `s67sweep` leave accounts in Italian that `s67c` puts back. A
script run alone after a reset may fail for that reason only: the reset is once a run, not
once a script. One script alone:
`TAG=<tag> WIDTH=1280 node frontend/tests/walk/<script>.mjs`, with `DYNAMODB_PORT` set as for
every command.

**A check not walked today.** Check 104 cannot pass from Friday on by its own text (a horizon
of three days then reaches next week), and check 138 in January: the report says "not walked
today, by its text", which is neither yes nor no.

## The files

- `lib.mjs`: the browser and its windows, the record of a check (`ck`), the page's places, the
  mails, and the dates by the rules of `docs/FRONTEND_WALK.md` section 1.
- `dates.ts`, `report.mjs`: the dates that follow from the day of the walk, and the report of a
  run; both without a browser, tested in `frontend/tests/unit/walk/`.
- `run.mjs`: the runner, of the rewritten files first and then of the scripts.
- `*.walk.ts`, `support/`, `page/`: the sections rewritten, what they stand on, and each
  screen's selectors.
- `s*.mjs`: the scripts, named after the sections they walk.
- Written by a run, out of git: `results-<tag>.jsonl` (one line a check as it was recorded) and
  `shots/` (the pictures of the screens).

The scripts are plain `.mjs` files outside the lint and outside vitest; the `.ts` files are in
both (vitest's project `walk`, only with `RUN_WALK=1`, which the runner sets).
