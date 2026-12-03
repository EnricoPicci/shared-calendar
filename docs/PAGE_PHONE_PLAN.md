# Shared Calendar: four changes to the page, found on an iPhone (plan)

**Version:** v10 (2026-12-03): p5 and the release done, `v4.3.1`; the plan is finished (section 5). v9 (2026-12-03): the mail left by `3-5-mail`, found and fixed (p4's note). v8 (2026-12-02): step p4 done, its note under its row; p1 to p4 done. v7 (2026-12-02): step p3 done, its note under its row; the release's lane, a decision (section 5). v6 (2026-12-02): step p2 done, its note under its row. v5 (2026-12-02): step p1 done, its note under its row. v4 (2026-12-02): the Product Owner chose D1 yes, D2 move, D3 yes, and that p1 to
p4 run without stops, each its own commit. v3 (2026-12-02): step p0 done, its note under the step; two findings for p4.
v2 (2026-12-02): step p0 added, pictures of the page after the changes before
anything is built. v1 (2026-12-02): the plan, for the Product Owner's review. Nothing built.
**Brief:** `prompts/22-page-on-a-phone/page-p01-plan-four-changes-to-the-page.md`.
**Governed by:** `docs/FRONTEND_ARCHITECTURE.md` (sections 3, 4 and 6.1) and `docs/FRONTEND_WALK.md`.
On any conflict they win and this plan is fixed; each step writes what it changes into them.

---

## 1. In short

- First, pictures of the page as it will be (**p0**), to agree on before anything is built.
- Then four steps, one change each, smallest risk first: **p1** one way to close the assistant,
  **p2** see the password, **p3** the week opens on today, **p4** the top of the week stays.
- Every change stays in the page's screens: views, texts, `index.html`, `style.css`, tests,
  documents. No service, no `shell.ts`, no back end. The release goes by the fast lane.
- After each step: lint, typecheck, unit tests, and the walk of that step's files (section 4).
  The whole set once, after p4 (**p5**), then one release with step a3 of
  `docs/ASSISTANT_PHONE_PLAN.md`.
- The three decisions are taken (section 6). p1 to p4 run one after another without stops.

---

## 2. Where the brief is wrong

- **"Another week opens on Monday as now": it does not.** Today a new week is drawn into the
  same sideways scroller, and the browser keeps its scroll: after a swipe to Thursday, › opens
  the next week on Thursday (measured in Chromium at 390 px). The plan sets the column itself
  at every new week, so Monday holds, as the brief wants.
- **The days' names cannot stay in place by the style sheet alone.** The days scroll sideways
  in a box of their own (`.days`, `overflow-x: auto`); a name inside that box can stick only to
  the box, never to the window. The names must move into a row of their own above the hours,
  which a few lines of script keep in step with the sideways scroll (p4).
- **`--file` takes one file.** A step that needs three files runs the walk three times. Not a
  fault of the brief; written so that nobody expects one command.

---

## 3. The four changes

### p1. One way to close the assistant

**Today.** Open, the panel's head holds "Assistant ▾" (`.toggle`) at the left, then "New
conversation" (`.end`) and "Close" (`.collapse`) at the right. The toggle and "Close" both call
`screen.close()`/`toggle()`; Escape collapses too. Collapsing gives the keyboard back to where
it came from.

**What a person loses, and how the plan makes up for it.**

- *Where they look:* "Close" stood at the top right, where people look for it. Left is the
  arrow ▾ on "Assistant", small. Made up by D3: on a phone the toggle spans the head's free
  width, so a tap anywhere left of "New conversation" collapses the panel.
- *A finger:* the only target is at the top left, the hardest corner for a right thumb, about
  34 px tall. Made up by D3: as wide as the head allows, at least 44 px tall.
- *The keyboard:* nothing. Escape still collapses; the toggle is the panel's first stop;
  the keyboard goes back where it came from, as with "Close". One Tab stop fewer.
- *A screen reader:* the word "Close" goes. The toggle says "Assistant, expanded, button",
  the usual way a reader announces a part that collapses. Nothing more needed.
- *A risk:* "New conversation" becomes the one button at the top right. It ends the
  conversation; a person looking for "Close" may press it. Its words say what it does, and
  D3 makes the toggle the larger target. Watch it on the iPhone.

**Files.**

- `frontend/index.html`: the `.collapse` button goes.
- `frontend/src/views/assistant.view.ts`: `collapse` and its handler go; the parts shown and
  hidden are `talk` and `end`.
- `frontend/style.css`: comments "two buttons", "three side by side" fixed; D3's rule in the
  phone's block (`.assistant-head h2 { flex: 1 }`, the toggle `width: 100%`, `min-height: 2.75rem`,
  text at the left).
- `frontend/tests/unit/views/assistant.view.test.ts`: the tests of "Close" become tests of the
  toggle (collapses, gives the keyboard back).
- The walk: `page/assistant.ts` loses `close`; `3-7-assistant`, `4-9-assistant-tools`,
  `5-super-user`, `6-7-every-screen`, `6-7-languages` collapse by the toggle; the keyboard
  order of `3-7-assistant` loses "close".
- `docs/FRONTEND_ARCHITECTURE.md` section 6.1, `docs/FRONTEND_WALK.md` sections 3.7 and 6.7.

### p2. See the password

**Today.** Eight password fields, plain `type="password"`: the sign-in (1), "Choose your
password" (2), the forgotten password's second form (2), "Password" (3). Each view empties its
fields with `form.reset()` on submit's answer, on opening and closing, and when it ends.
`form.reset()` empties a value but does not change a field's `type`.

**What changes.**

- Each field gets a button beside it, `type="button"`, inside the field's label with the
  field. It holds the eye, drawn once in `index.html` as an SVG symbol and used by each
  button (`<use href="#eye">`, allowed by the page's Content-Security-Policy), and two words
  for a screen reader, "Show password" and "Hide password", one hidden at a time. Its name
  says what a press does. The words come from the texts, in every language, through
  `data-text`, so a change of language renames it.
- A press switches the field between `password` and `text`, and keeps the keyboard in the
  field on a phone.
- **Hidden again** when the form is sent, whenever the view empties the fields, when
  "Choose your password" or the forgotten password stands in place of the sign-in, and when
  the view ends.
- The eight fields gain `autocapitalize="none" autocorrect="off" spellcheck="false"`: shown as
  text, a password must not be capitalised, corrected, or learnt by the iPhone's keyboard.

**Files.**

- `frontend/src/views/reveal.parts.ts` (new, beside `time.parts.ts`): one function that wires
  a field and its button and returns `hide()`.
- `login.view.ts`, `choose-password.view.ts`, `forgot-password.view.ts`, `password.view.ts`:
  call it for each field; `hide()` on submit, where `form.reset()` is, and at the end.
- `frontend/index.html`: the symbol, the eight buttons, the three attributes.
- `frontend/src/texts/texts.ts`, `texts.en.ts`, `texts.it.ts`: `password.show`, `password.hide`.
- `frontend/style.css`: the field and its button on one line; the button square, 44 px on a
  phone.
- Tests: `reveal.parts.test.ts` (new); in each of the four views' tests, hidden after submit,
  after the fields are emptied, at the end; the login's, hidden when the forgotten password
  opens.
- The walk: a show-and-hide check in `2-sign-in`, `6-1-choose-password`, `3-8-password`; the
  keyboard order where a file checks it (one stop more per field).
- `docs/FRONTEND_ARCHITECTURE.md` section 4, `docs/FRONTEND_WALK.md` sections 2, 3.8 and 6.1.

### p3. The week opens on today

**Today.** At a phone's width `.days` shows one column at 82 % and snaps (`style.css`); the
script never sets the sideways scroll. The first week opens on Monday; a later week keeps the
column the person was on (section 2).

**What changes.** In `frontend/src/views/week.view.ts`, after a week is drawn, the view sets
`.days`'s sideways scroll:

- to today's column (`day.today`, already in the model, in the calendar's time zone) at the
  first week drawn, and after "Today" was pressed;
- to Monday at any other new week (its first date differs from the one drawn);
- not at all when the same week is drawn again, after a booking for example: the person stays
  on the day they were looking at.

On a desktop wide enough for seven days there is no sideways scroll, so nothing moves (D1).

**Files.** `week.view.ts`; `week.view.test.ts` (the four cases, with the columns' places
stubbed: the tests' browser lays nothing out); `3-2-week` at 390: opens on today, a swipe then
› opens on Monday, "Today" comes back, a booking keeps the column. `docs/FRONTEND_ARCHITECTURE.md`
section 4 (the week), `docs/FRONTEND_WALK.md` section 3.2.

### p4. The top of the week stays

**Today.** Nothing of the week sticks but the banner of a move (`.moving`, sticky at the top).
Each day's name is the `h3` at the top of its column, inside `.days`.

**What changes.**

- `frontend/index.html`: the week's toolbar, the banner of a move and a new row of the days'
  names go into one block, `.week-head`, sticky at the window's top, with the page's background,
  under the assistant (z-index 2). The time zone and the legend move above it (D2), so that
  they scroll away with the header and the navigation.
- The new row, `.day-names`, `aria-hidden`: one name per day, today's coloured, columns as wide
  as the days' (82 % on a phone, `minmax(7.5rem, 1fr)` on a desktop), after an empty corner as
  wide as the hours.
- `frontend/src/views/week.view.ts`: draws the names with the days; follows `.days`'s sideways
  scroll and gives it to the row (p3's own scroll included). Each column keeps its `h3`, for a
  screen reader only (`.unseen`): what a reader says does not change.
- `frontend/style.css`: the sticky block; `.moving` no longer sticky on its own; `.hours`
  without its 2 rem top margin, the week with 0.6 rem above the first hour; each `.day`
  `position: relative`; the row's columns (findings of p0).
- Tests: `week.view.test.ts` (the names drawn, today marked, the row follows a scroll, emptied
  at the end); `style.test.ts` (the block is sticky). The walk: `page/week.ts`'s names read
  from the row; in `3-2-week`, at both widths, after the page is scrolled down the toolbar and
  the names are at the window's top and the header is gone.
- `docs/FRONTEND_ARCHITECTURE.md` section 4 (the week), `docs/FRONTEND_WALK.md` sections 3.2
  and 7.

---

## 4. The steps, their checks, the iPhone

**The exception, for this plan only.** The root `CLAUDE.md` ("Working rhythm") has
`npm run check` choose a step's checks; any change to `frontend/style.css`, `index.html` or
`frontend/src/` makes it ask for the whole English walk. For p1 to p4 the Product Owner decided
instead: `npm run typecheck`, `npm run lint`, `npm run test:unit`, and
`npm run walk -w frontend -- --file <name>` for each file below. The whole set runs once, in p5.
A step's report says which files ran and their result.

**p0. Pictures of the page after the changes.** No file of the repository changes. As step a0
of `docs/ASSISTANT_PHONE_PLAN.md`: a script in the session's scratch folder opens the local
stack's page in the walk's browser (Playwright's Chromium) at an iPhone 15's size (393 × 852
points, three pixels a point), signed in as `alice@example.com`, and adds to the page, for the
picture only, the markup and the style that p1 to p4 will write. Six pictures, into
`prompts/22-page-on-a-phone/`, committed with the brief on the Product Owner's word:

1. `after-1-assistant-open.png`: the open panel, no "Close", the head as the target (D3);
2. `after-2-sign-in.png`: the sign-in, the eye beside the password, the password hidden;
3. `after-3-password-shown.png`: "Password", one field shown as text, its eye crossed;
4. `after-4-week-today.png`: the week on arrival, on today's column;
5. `after-5-week-scrolled.png`: the week scrolled down, the toolbar and the names at the top,
   the time zone and the legend gone with the header (D2);
6. `after-6-week-desktop.png`: the same at 1280 × 800.

What a picture cannot show: the swipe, the scroll, Safari's own behaviour; only the iPhone
proves those. It needs the local stack up (`local:up`, `local:api`), started by the Product
Owner. The Product Owner looks at the pictures, decides D1 to D3, and says whether p1 goes
ahead as planned.

*As done (2026-12-02):* the six pictures in `prompts/22-page-on-a-phone/`, by a script in the
session's scratch folder against the local stack, signed in as `alice` (the sign-in in
Italian, the rest in her language, English). The phone is 393 × 660 points, what Safari leaves
of an iPhone 15 under its bars; the desktop 1280 × 640, a laptop's window: at the full heights
the seed's week fits and nothing would stick. The page was 393 points wide at its widest. The
browser ignored the page's Content-Security-Policy to take the added style; the page itself is
unchanged. Two findings, for p4:

- each day's column needs `position: relative`: an `h3` kept for a screen reader only is
  placed absolutely and, without it, escapes the sideways scroller and makes the page four
  times as wide;
- the hours need a little room at the top (`.week { padding-top: 0.6rem }`): without the
  names above each column, the first hour's label is cut under the names' row.

**p1 to p4 run without stops** (the Product Owner's word, for this plan only): each step runs
its checks and is committed on its own, and the next starts. The run stops on a check that
stays red after a reasonable fix, on the code proving the plan wrong, or on anything that asks
for a decision; it ends after p4 with one report, and one look on the iPhone at all four. p5 and
the release stay on the Product Owner's word. The iPhone:
`npm run dev -w frontend -- --lan` with the local stack up, Safari, the tab closed first.

| Step | Walk files | Why enough | Where the risk reaches further | On the iPhone |
|---|---|---|---|---|
| p1 | `3-7-assistant`, `6-7-languages`, `4-9-assistant-tools` | The panel's own checks, its keyboard order, its words in Italian, and a proposal's panel | `5-super-user` and `6-7-every-screen` change only `close.click()` to the toggle, the action `3-7` proves: left to p5 | Open, collapse by tapping the head's width; with the keyboard up too; nothing at the top right but "New conversation" |
| p2 | `2-sign-in`, `6-1-choose-password`, `3-8-password`, `4-10-details-password` | Every screen with a password field, at both widths where the file has them, in Italian for the sign-in | Every file that signs in types a password: the field's name and place do not change, so they still find it. `6-7-every-screen` looks at "Password" at 390: in p5 | Each of the four screens: the eye, shown and hidden, the field stays; no capital letter, no suggestion; sent, the password is hidden again |
| p3 | `3-2-week` | The only file with the week at 390 and its swipes | None outside the week: one scroll set by script | Arrival on today; swipe, ›: Monday; "Today": today; book on a later day: stays there |
| p4 | `3-2-week`, `4-2-week`, `3-5-mail`, `4-6-capacity` | Both roles' weeks, the move's banner, "E-mail…" in the toolbar, the crowded blocks, at both widths where the file has them | Every walk file that presses a block of the week: a block can be scrolled under the sticky head. `3-3-busy-elsewhere`, `4-7-five-minutes`, `6-5-one-after-another`, `6-7-every-screen`: in p5 | Scroll the hours: toolbar and names stay, header gone; swipe a day, the names follow; turn the phone sideways: enough hours left; the assistant open over it |

*p1 as done (2026-12-02):* "Close" gone from `frontend/index.html` and
`frontend/src/views/assistant.view.ts`; at a phone's width the open panel's heading button takes
the head's free width, 44 px tall (`frontend/style.css`). Unit tests in `assistant.view.test.ts`
and `page.test.ts`. `docs/FRONTEND_ARCHITECTURE.md` v45 (section 6.1), `docs/FRONTEND_WALK.md`
v36 (checks 60, 61, 65, 66, 69, 81, 199, 278). Found in the code: the walk's shared helper
`collapsePanel` (`frontend/tests/walk/support/flows.ts`) pressed "Close" too; it presses the
heading, and `4-4-users`, which uses it at both widths, was walked as well. Lint, typecheck,
unit tests green; `3-7-assistant` 23 yes, `6-7-languages` 19 yes, `4-9-assistant-tools` 3 yes,
`4-4-users` 30 yes.

*p2 as done (2026-12-02):* the eye beside the eight password fields (`frontend/index.html`, its
drawing once in `<svg id="symbols">`), `frontend/src/views/reveal.parts.ts`, the four views,
`texts.ts` with `html.reveal` in English and Italian, `frontend/style.css`. Found in the code:
the button stands beside the label, not in it, or the field's name for a screen reader would
hold "Show password"; the login took its form's first button as "Sign in", now `button.primary`
(and three tests that did the same). The field with its button is a little taller than the
e-mail field above it (44 px on a phone): to judge on the iPhone. New `reveal.parts.test.ts`; a
test per view. `docs/FRONTEND_ARCHITECTURE.md` v46 (section 4), `docs/FRONTEND_WALK.md` v37
(checks 1, 4b, 82, 221; the eye walked by the keyboard, Tab and Enter). Lint, typecheck, unit tests green; `2-sign-in` 52 yes,
`6-1-choose-password` 20 yes, `3-8-password` 11 yes, `4-10-details-password` 3 yes.

*p3 as done (2026-12-02):* `frontend/src/views/week.view.ts` sets the days' sideways scroll after
a week is drawn: today on the first week and after "Today", Monday on another week, unchanged on
the same week drawn again. Six tests in `week.view.test.ts`. `docs/FRONTEND_ARCHITECTURE.md`
v47 (section 4), `docs/FRONTEND_WALK.md` v38 (checks 9 and 11). Found in the walk: a Tab to
Tuesday's slot does not bring Tuesday on show at a phone's width (it peeks in at the right, so
the browser counts it as seen); the walk cannot put the phone on another day by the keyboard,
so "a booking keeps the day" is proven by the unit tests and seen by a script against the page
(booked on Wednesday, still on Wednesday). Lint, typecheck, unit tests green; `3-2-week` 48 yes.

*p4 as done (2026-12-02):* the time zone and the legend first, then `.week-head`, sticky (the
toolbar, the failure, the banner of a move, the row `.day-names` drawn from `tpl-day-name` and
moved with the days' scroll); each column's `h3` `.unseen`. Tests: five in `week.view.test.ts`,
one in `style.test.ts`, two counts of `page.test.ts`. Walk: `page/week.ts` reads `dayNames` from
the row, `head` and `nameOf`; check 12 of `3-2-week` scrolls a window 560 pixels tall (at the
walk's 844 the week of ten hours fits and the page scrolls 32 pixels only, so nothing would need
to stay). `docs/FRONTEND_ARCHITECTURE.md` v48 (section 4), `docs/FRONTEND_WALK.md` v39 (check 12,
section 7). Green: `3-2-week` 48 yes, `4-2-week` 8, `4-6-capacity` 48, `6-7-languages` 19 (it
reads `dayNames`); `3-5-mail` 52 yes at both widths, but its reset after the walk finds one mail
left in the fake mail, also on the committed p3, without this step. *Found and fixed
(2026-12-03):* check 52 sent `carla`'s mail and did not wait for it, so the mailer delivered it
after the reset that follows the walk; check 52 now waits for it at the fake mail
(`docs/FRONTEND_WALK.md` v40). Green three runs out of four; the fourth's reset before the walk
found a sixth appointment of `alice`'s, written by a page in use on the local stack meanwhile.

**p5. The whole set.** On the committed p4, the local stack up with `local:lambda`:
`npm run walk -w frontend -- release` (every file in every mode; it restarts `local:api` itself
in `6-6-mail-off`, so the Product Owner says go first). Its green run writes the stamp the fast
lane accepts. A failure is fixed in the step it belongs to, and walked again by that file,
then the release's walk once more.

---

## 5. The release, with a3

One release for both plans, on the Product Owner's word, after p5:

1. `node scripts/lane.mjs page` says the lane. **Found in p2: the full lane**, for
   `frontend/tests/walk/levels.mjs`: the walk's lint asks every file of `frontend/src/views/` for
   a row there, and the file is the walk's runner's, outside the fast lane. So any new view file
   leaves the fast lane. The full lane asks, besides the release's walk of p5, for a green
   `DYNAMODB_PORT=8002 npm run verify` (the back end's journeys, which empty the local `calendar`
   table, and the front end's integration tests). A decision for the Product Owner before p5.
2. Within 30 minutes of the green release's walk, on a clean tree:
   `npm run deploy -w frontend`. It prints `Lane: fast.` and tags the commit `v4.3.1`.
3. On the iPhone, at the deployed page: a sign-in with the eye, the week on today and its top
   staying, the assistant with the keyboard up (a2), collapsed by its head.
4. The record: `docs/RUNBOOK.md` and the README's row name both plans;
   `docs/ASSISTANT_PHONE_PLAN.md` a3 and this plan's p5 marked done.

*Done (2026-12-03):* p5, the release's walk at `28a7a41`, 543 yes. The full lane, as item 1
found: `verify` green, then `npm run deploy -w frontend`, which in that lane tags nothing; the
tag `v4.3.1` was put by hand on the record's commit. The deploy needed `AWS_PROFILE` in its
terminal (`docs/RUNBOOK.md` section 1). The Product Owner's look on the iPhone at the deployed
page: fine. The record: `docs/RUNBOOK.md` section 5.16, `README.md` "Versions".

---

## 6. The decisions

Chosen by the Product Owner on 2026-12-02, on the pictures of p0: D1 yes, D2 move, D3 yes.

- **D1. Today's column whatever the width.** Chosen: the view sets the scroll at any width.
  On a wide desktop it changes nothing; in a desktop window too narrow for seven days, today
  comes into view instead of Monday. The other way: only at a phone's width, a test in the
  script that repeats the style sheet's 40 rem.
- **D2. The time zone and the legend above the toolbar.** Chosen: they move up, the sticky
  block is pure HTML and CSS. The other way: they stay between the toolbar and the hours, and a
  script measures the toolbar's height to place the names under it (more code, a jump when the
  toolbar wraps).
- **D3. On a phone, the head of the open panel as the target to collapse it** (section 3, p1).
  Chosen: yes. The other way: the toggle stays its size; a phone loses its easy target.
