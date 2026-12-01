# Shared Calendar: a faster walk, as safe as today's (plan)

**Version:** v13 (2026-12-01): step k9 done, its note under the step: the cases of section 4.3 in the journeys, the journey of the forgotten password, the tests of the page asked for after step k8, the mark `[T]` on eight more checks (twenty-one in all); **the plan is finished**. v12 (2026-12-01): step k8 done, its note under the step: the levels as arguments of the one command, `-- --changed` choosing from the files of a change, the mark `[T]` on thirteen checks with the lint that keeps it true, the documents; the times of the levels measured (section 7.3); block 4 stops here for review, before step k9. v11 (2026-12-01): step k7 done, its note under the step: section 6.7 walked by two files, the phone's checks at 390, the scripts of the release gone; the whole walk 7 min 12 s with section 6.6, and block 3 ends at the stop for review. v10 (2026-12-01): step k6 done, its note under the steps k4 to k6: sections 5 and 6.1 to 6.6 walked by seven files, 57 checks in about 50 seconds, section 6.6 with its restarts 40 seconds more. v9 (2026-12-01): step k5 done, its note under the steps k4 to k6: section 4 walked by ten files, 112 checks in about a minute and a half. v8 (2026-12-01): step k4 done, its note under the steps k4 to k6: section 3 walked by eight files, 88 checks in about 50 seconds. v7 (2026-12-01): step k3 done, its note under the step, its measures in section 7.3; one of its three faults is not found as the step worded it, and the note says why. v6 (2026-11-30): the Product Owner's three decisions at the stop of block 1 (section 2, D8 to D10): a merge before block 2, the three conditions changed in step k1 accepted, the fast reset built in step k3. v5 (2026-11-30): step k2 done, its note under the step, its measures in section 7.3; block 1 is finished. v4 (2026-11-30): step k1 done, its note under the step, its measures in section 7.3. v3 (2026-11-30): the work runs in four blocks, with the Product Owner's two
standing permissions (section 9). v2 (2026-11-30): the Product Owner's seven decisions
(section 2), with the rule that keeps the mark `[T]` true; the plan is ready for step k1. v1 (2026-11-30): the plan,
written from the brief `prompts/16-walk-efficiency/walk-k01-plan-an-efficient-walk.md`. Nothing is built.

**Branch:** `walk-efficiency`, in its own worktree `../shared-calendar-walk-efficiency`, from
`6015d2f` (the release of `v4.0.0`, part A).

**What it is.** How the walk of `docs/FRONTEND_WALK.md` comes to take much less time while it
still finds every fault it can find today. It changes no screen and no route. Where it changes a
document, the step says which.

**A session that starts in the middle of the work reads sections 2 (the decisions), 5 (the
scripts, and the rule of the mark `[T]`) and 9 (the steps) first.**

---

## 1. What is asked, and the shape of the answer

The walk before `v4.0.0` was the longest part of the release's local work. The brief names six
reasons: the size, the scripts written from nothing, the scripts' own faults, four checks that
were wrong, the state left behind, one slow stack.

The shape of the answer:

- **The scripts are kept, in the repository, and run by one command** (step k1). This alone
  takes away the largest cost, and is useful if nothing else is done.
- **A run starts from a state it makes itself, in seconds, with no restart of the stack** (step
  k2). The state left behind stops being a cost, and `verify` and the walk can follow each other
  on one stack.
- **The scripts are rewritten section by section so that each proves what its check says**
  (steps k3 to k7). Planning found that the scripts of `v4.0.0` prove less than the document in
  several places (section 3, finding F3). This part is done for safety more than for time.
- **Three levels of walk, chosen from the files a change touches** (step k8), so that a change
  to one screen costs minutes and the release's walk stays whole.
- **Almost nothing is dropped.** Planning compared every check with the tests: about thirty of
  287 are proved whole by named tests (section 4). Once a script runs them they cost seconds, so
  the plan marks them and keeps them in the release's walk, and shortens only the shorter levels
  and a person's walk by hand.

| Part | Steps | What it gives |
|---|---|---|
| A. Kept and clean | k1, k2 | The release's walk without writing a script and without a restart |
| B. Right | k3 to k7 | Every check proved as written, on any day, each section alone |
| C. Levels | k8 | The walk of a screen, of the texts, of a release, chosen without asking |
| D. Beside it | k9 | The journeys' cases that move proofs from the walk to the tests |

---

## 2. Decided before the first step

The Product Owner's decisions of 2026-11-30, each as recommended by planning, the third with a
rule added.

| # | The decision | Decided | Why |
|---|---|---|---|
| D1 | **Where the scripts live** | In the repository, as a test project of the front end that runs only when asked: `frontend/tests/walk/`, with Playwright a pinned development dependency of `frontend`. **This reverses `docs/FRONTEND_VIEW_PLAN.md` section 8, decision 6.** The walk stays out of `verify` and of the deploy gate | Section 5.1. Outside the repository the scripts were lost once already, and the kept copy cannot run |
| D2 | **What runs them** | vitest, which the repository has, with the `playwright` library: a fourth project, `walk`, selected only with `RUN_WALK=1`, as `integration` is with `RUN_INTEGRATION=1`. Not `@playwright/test` | One runner, one way to write a check, one new package |
| D3 | **A check that a named test proves whole** | Marked `[T]` in `docs/FRONTEND_WALK.md` and kept: the release's walk runs it, the shorter levels and a person by hand may skip it. **And a rule keeps the mark true** (section 5.4): a check added or changed later is compared with the tests and marked when they prove it whole, and a mark names its tests so that it can be checked | Deleting a check loses the look at the real page for a second of a script's time. Without the rule the marks would be true on the day of step k8 only |
| D4 | **How far to go** | All of it, k1 to k8 | k1 and k2 give most of the time; k3 to k7 make the walk as safe as its document says (finding F3) and a screen's walk cheap |
| D5 | **Two points of section 7 moved to a script** | Yes: "an appointment that has ended" and "Former user", by writing an ended appointment straight into the local table, as the back end's journeys do | Section 8 |
| D6 | **Step k9, the journeys' cases** | Yes, after k8 | Section 4.3: those cases are then proved at every `verify`, not only at a walk |
| D7 | **A second stack in a second worktree** | No | Section 7.4. To look at again only if, after k8, the release's local work is still more than half an hour |
| D8 | **How the branch takes in the release's commits before block 2** (section 9.4) | A merge, once the release is finished | Both sides change `docs/COMMANDS.md`, `docs/FRONTEND_WALK.md` and the root `CLAUDE.md`; a merge keeps the two commits of block 1 as they were reviewed |
| D9 | **The three conditions step k1 changed** (checks 59, 229 and 283) | Accepted as corrected | Each now asks what the document says; the old numbers were the script's, not the intent |
| D10 | **A fast reset** | Yes, built in step k3 | The reset of step k2 takes 25 s, most of it the back end's seed; a file of the walk can start with a reset only if it takes a second or two (section 7.1) |

---

## 3. What planning found

Read: `docs/FRONTEND_WALK.md` v22 whole; the 32 scripts and `lib.mjs` of `frontend/walk/`; the
tests of `frontend/tests/` and `backend/tests/integration/` against each check; the timestamps
of the session that walked `v4.0.0`.

**F1. The time, measured.** The session of the release walked from 10:42 to 11:42 UTC on
2026-11-30: **about one hour**. In that hour it wrote `lib.mjs` and 20 scripts (about 5,400
lines with the later copies), wrote 40 small scripts to look at the page and find a selector,
and ran scripts 92 times: **28 minutes of scripts running**, re-runs included, and about 9
minutes waiting for the stack (two restarts, the seed, the API coming up). The scripts hold at
least 480 seconds of fixed sleeps (8 minutes), a third of their running time.

**F2. The scripts as kept do not run.** `lib.mjs` imports `playwright`, which no `package.json`
of the repository names and no `node_modules` holds: `node frontend/walk/s2.mjs` ends in
`ERR_MODULE_NOT_FOUND`. Three scripts throw as written (`s3b.mjs`, `s37b.mjs`, `s5c.mjs`).
Eleven of the 32 are copies of the tail of another, made to resume a run that was cut
(`s3b`, `s37b`, `s45b`, `s5b`, `s5c`, `s5d`, `s2itb`, `s67b`, `s67d`, `s210`, `s275`). There is
no runner and no order but the names; a check that fails does not fail the process; a re-run
adds a second line for the same check and nothing picks the last.

**F3. The scripts prove less than the document says.** This is the finding that matters most:
"every fault the walk can find today" must be read as "every fault the document's walk can
find", not as what the scripts of `v4.0.0` looked at.

- **The keyboard.** 161 checks are marked `[K]`, done by keyboard only. The scripts hold 699
  clicks and 24 key presses: almost no `[K]` check was done by keyboard.
- **Never recorded:** checks 109 and 110 (the daily mail started by hand, and started twice).
- **Recorded as yes whatever happened:** check 44, check 90 ("Password changed." not read),
  check 215 when the row was gone, and the English frame of check 265, compared with a constant.
- **Half of the condition not looked at**, through the order of `||` and `&&`: checks 34, 48,
  190 and 241.
- **What the check asks to see written in the note only, not in the condition:** checks 2 (the
  button disabled), 10 ("Loading…"), 66 (the order of Tab), 128, 138, 162, 243.
- **Weaker than the text:** 60, 104, 108, 198 (measured on a hidden element), 220 (one dialog
  of three), 236, 271 to 273 and 219 (the Italian words the check names are not looked for:
  the script looks for a short list of English words that must be absent).
- **The console**, asked "at the end" of every screen, is in a condition at four checks only.
- **83 waits whose failure is swallowed**, among them the wait for the week to load, used by
  every check of the week.

The page needed no fix at the release, and nothing here says a fault was missed. It says the
walk was not as strong as its record claims, and that keeping the scripts as they are (step k1)
keeps these limits until steps k3 to k7 remove them.

**F4. The dates are right on a Monday only.** The release was walked on a Monday. "The walk's
date" is written as "today + 37 days, the third column"; "next week's Sunday" as "today + 13";
the dates of the mail dialog as "today + 7" and "today + 14". Check 104 fails from Friday on.
The Italian dates of check 274 are those of 30 November 2026, written out. The daily mail's
instant is "the hour − 1", right in winter only. On another weekday about a fifth of the
scripts would have failed for the script's fault.

**F5. Nothing resets a count.** No script touches the mails of a day (5 a person), the
assistant's messages of a day (10), the invitations of a day (20 a calendar) or the daily
mail's hour: the only reset is a restart of the stack. `s4a.mjs` leaves the daily hour changed;
`s67a.mjs` and `s67sweep.mjs` leave three accounts in Italian for a later script to put back,
and a run cut between them leaves every English script failing on its words. A script that
throws leaves its people, types and settings where that line found them.

**F6. Few checks are proved whole by the tests** (section 4). For most checks the tests prove
the behaviour and the browser proves a part no test can: the reach by keyboard, where the
keyboard is, the real dialog, the requests of the real page against the real stack, the layout.
The walk is the one place where the page and the server meet; `docs/FRONTEND_VIEW_PLAN.md`
section 8, decision 6, said so ("the two sides the browser check joins").

**F7. A reset without a restart is within reach.** The three tables are in DynamoDB Local;
`backend/scripts/local-seed.sh` is idempotent, makes a missing table again, and gives the six
seeded people their passwords, details and no language again; the fake mail forgets its mails
on `DELETE /mails`; `frontend/scripts/seed-local.mjs` adds the week to look at. Nothing of this
stops a container, so the functions of `sam local` stay warm.

**F8. The stack cannot run twice on one machine as it is.** `backend/docker-compose.yml` fixes
the project's name, the network's name and the ports 8001, 9229, 9230 and 8025; the API is on
3000, the mailer on 3001, the page on 5173; the scripts and the journeys name them. Only
DynamoDB's port is a variable.

---

## 4. What the walk is for, against what the tests prove

### 4.1 The four kinds of check

Each check was compared with the unit tests, the tests of the views (`happy-dom`) and the
journeys of both packages. What each kind of test cannot prove decides the class: `happy-dom`
has no layout, no style sheet, no real order of Tab, no real modal dialog, no back button and no
network; a journey has no page.

| Class | What it means | In the walk |
|---|---|---|
| **T** | Every thing the check asks to see is proved by named tests, the page's side and the server's | Marked `[T]` (decision D3). Section 4.2 lists each with its tests |
| **Gap** | The page's side is proved, but no journey has the server answer this very case: the walk is the only proof against a real server | Stays. Step k9 can close six of them |
| **B** | The behaviour is proved by tests; a part needs a browser: the keyboard, the focus, a real dialog, the requests on the wire, two windows, the look | Stays, and its script must do that part (finding F3) |
| **C** | Only a browser can prove it: a width, the console, the order of Tab | Stays |

Per section (the numbers are the checks of `docs/FRONTEND_WALK.md` v22):

| Section | Checks | T | Gap | C | B |
|---|---|---|---|---|---|
| 2 The sign-in screen | 1 to 4, 4a to 4d | 2 | 4b, 4c (no journey reaches the local Cognito's forgotten password) | | the rest |
| 3.1 "Calendars" | 5 to 8 | | | | all |
| 3.2 The week | 9 to 31 | 16, 28 | 25, 26, 27, 29, 30 | 12 | the rest |
| 3.3, 3.4 The other calendar, "My appointments" | 32 to 44 | 36, 43, 44 | | | the rest |
| 3.5, 3.6 The mail, "My details" | 45 to 59 | | | 52 | the rest (49: the file opened by a person, section 8) |
| 3.7 The assistant's panel | 60 to 81 | 72, 77 | 64 | 66, 69 | the rest |
| 3.8 "Password" | 82 to 91 | 89 | | 91 | the rest |
| 4.1, 4.2 The Administrator's week | 92 to 98 | 98 | | | the rest |
| 4.3 "Settings" | 99 to 112 | 109, 110 | 104 | 111 | the rest |
| 4.4 "Users" | 113 to 126 | | | 126 | the rest |
| 4.5 "Availability" | 127 to 155 | 133, 134, 143, 145, 150 | 129, 137, 139, 152, 153 | | the rest |
| 4.6 The capacity | 156 to 178 | 164, 173, 174, 175 | | 176, 177 | the rest |
| 4.7 The 5-minute steps | 179 to 192 | 185 | 187 | 191 | the rest |
| 4.8 to 4.10 Mail, assistant, details | 193 to 202 | | | 198 | the rest |
| 5 A super-user | 203 to 220 | 217 | | 220 | the rest |
| 6.1 to 6.6 What is common | 221 to 260 | 224, 234, 247, 253 | 245, 251 | 229, 236 | the rest (230: the deployed page only) |
| 6.7 The languages | 261 to 283 | | | 271, 272, 274, 275, 277, 283 | the rest |

Some checks are steps more than checks: they make or undo what others need (90, 105, 141, 155,
159, 160, 161, 163, 178, 192, 200, 228, 238, 239, 256, 282, and 4d). Their script always runs; only their look
could ever be skipped. The plan does not mark them.

### 4.2 The checks proved whole by named tests

**As it turned out (step k8):** thirteen of the twenty-seven below took the mark; the note of
step k8 says which did not and why, and `docs/FRONTEND_WALK.md` section 9 is the list that
counts from now on. The table below is planning's, kept as it was written.

The evidence: each test was found by its name in the file; the bodies of about half were read.
**A check gets its mark `[T]` only in step k8, after the body of each test named here is read
against the check's text**; a test that proves less takes the check off this list, and the
step's note says so. The names are shortened with "…".

Paths: `V/` is `frontend/tests/unit/views/`, `L/` `frontend/tests/unit/logic/`, `FI/`
`frontend/tests/integration/`, `BI/` `backend/tests/integration/`.

| Check | The tests |
|---|---|
| 2 | `V/login.view.test.ts` "pending: the button is disabled, and what was typed stays"; `V/shell.test.ts` "several calendars and an address that names none: "Calendars", …"; `FI/login.service.test.ts` "alice signs in by her address: …"; `BI/journeys.test.ts` "GET /me as a User of both calendars: …" |
| 16 | `L/booking.test.ts` "none found in the week shown: the sentences without the appointment, …"; `V/week.view.test.ts` "user_busy is said in the words the screen chooses, …", "redraws the days behind the book dialog and leaves the dialog, …"; `V/shell.test.ts` "a booking that is refused: the sentence in the dialog, still open, and the week loaded again all the same"; `BI/calendar.test.ts` "AC-15: … 409 user_busy, …" |
| 28 | `V/detail.view.test.ts` "cancelState$ failure: the sentence in plain words, the dialog still open, …"; `V/shell.test.ts` "a cancellation that is refused: …"; `BI/calendar.test.ts` "AC-21: notice 720 h: … 403 cancellation_notice_too_short; …" |
| 36 | `L/appointments.model.test.ts` "a date missing: …", "the first date after the last", "as many days as the limit of shared/ are accepted, one more is refused, …"; `V/appointments.view.test.ts` "a refusal of the period: …"; `V/shell.test.ts` ""History" loads the 30 days … a period refused asks nothing" |
| 43 | `V/shell.test.ts` "#/settings typed by a User shows the week, …", "#/users typed by a User …", "#/availability typed by a User …" |
| 44 | `V/shell.test.ts` "signing out on the list with the detail open leaves nothing; …", "a session that ends by itself (expiry, a rejected refresh) returns to the login like "Sign out"" |
| 72 | `BI/assistant.test.ts` "the same request again makes a new proposal", "a typed "yes" confirms nothing: …"; `L/assistant.screen.test.ts` "a message while it waits is sent, and the block goes …"; `V/assistant.view.test.ts` "no proposal any more: the block is hidden and empty, …". Its two messages are still sent: check 76 counts them |
| 77 | `V/shell.test.ts` "the next person finds it collapsed and empty, …", "a second person signing in sees nothing of the first: …", "signing out leaves the address; …"; `BI/assistant.test.ts` "the Administrator has a conversation of their own, like a User" |
| 89 | `V/shell.test.ts` "leaving the screen for the week empties the three fields", ""Password" at #/password: the form of the change, …" |
| 98 | `BI/two-administrators.test.ts` "5. alice is booked in B: … the Administrator's view holds nothing of it, …"; `FI/two-calendars.test.ts` "4. the second calendar's Administrator learns nothing of it: …"; `L/week.model.test.ts` "a person is read as first and last name; one whose account is gone as the former user; …" |
| 109, 110 | `BI/mail.test.ts` "the starter of the daily mail, as the hourly timer starts it: …", "at the chosen hour: one mail to the Administrator's address with two files, …", "the same hour twice sends once". No page is in these checks. What the tests do not do is run the operator's command `npm run mail:daily`: the script does (step k5) |
| 133 | `V/shell.test.ts` "availability, week, availability: …everything read again…"; `L/week.model.test.ts` "the hours are widened to whole hours before 08:00…", "the legend has the types met in the week…"; `BI/calendar.test.ts` "AC-04: …" |
| 134 | `V/shell.test.ts` "fields in fault are refused under them with no request; an overlap is the server's…"; `L/availability.model.test.ts` ""valid until" before "valid from" is refused…"; `L/availability.screen.test.ts` "fields in fault: every one said, no call…" |
| 143 | `V/shell.test.ts` "#/availability makes its three requests and no fourth: the date field is on today…" |
| 145 | `V/shell.test.ts` "a date before today is refused under the field with no request…"; `L/date.screen.test.ts` "a refusal goes at the next date that is accepted, and a past date leaves the day on show as it is" |
| 150 | `L/date.screen.test.ts` ""Show" while a draft is open is refused under the date field, with no request…" |
| 164 | `L/week.model.test.ts` "other people's time is a busy block…"; `BI/calendar.test.ts` "AC-38: …sees 14:00–15:00 busy with no slot there" |
| 173 | `L/week.model.test.ts` "the User's own appointment says "You"…"; `BI/calendar.test.ts` "AC-46: …step-alice is not offered it" |
| 174 | `L/booking.test.ts` "the Administrator booking for alice over hers: her name, its time and its type"; `V/week.view.test.ts` "user_busy is said in the words the screen chooses…"; `BI/calendar.test.ts` "AC-15 …", "AC-40 …" |
| 175 | `V/week.view.test.ts` "the banner names the appointment and offers to keep it as it is"; `BI/calendar.test.ts` "AC-46 …". Its booking is still made: check 178 undoes it |
| 185 | `BI/calendar.test.ts` "AC-45: step-alice sees the window 08:05–12:05 and the slots 08:05, 09:05, 10:05 and 11:05…" |
| 217 | `BI/calendar-life.test.ts` "8. the closing mail: one to the Administrator and one to the super-user, …", "13. … a second DELETE sends no second mail…" |
| 224 | `L/choose-password.screen.test.ts` ""Choose password" with a hint standing: the hints are shown and nothing is sent"; `V/choose-password.view.test.ts` ""Choose password": the two fields to the screen, and the browser does not send the form"; `FI/login.service.test.ts` "2. a too-weak new password is refused before any request, and the challenge stays open" |
| 234 | `V/shell.test.ts` "a person who lacks a detail, with %s: "Your details" alone, no link, no calendar, no request; they can sign out" |
| 247 | `V/shell.test.ts` ""Leave this calendar": the question names it, "Stay" sends nothing; confirmed, …", "from "Calendars" into a calendar and back: …" |
| 253 | `L/week.screen.test.ts` "a failed load keeps the last week and carries the failure", "a failure, then a load that succeeds: …"; `V/week.view.test.ts` "a failure with a week: the sentence, and the last week still on screen"; `V/shell.test.ts` "a failed load shows the failure in plain words; "Today" asks again" |

Left off the list on purpose, though a reader could put them on: check 166 (a page really out
of date meeting the real refusal, with the week drawn again behind a real dialog), and the
checks where only the reach by keyboard is left (about fifty: 1, 4, 5, 7, 11, 13, 14, 17 to 19,
21 to 24, 31, 34, 37 to 41 and their like in sections 4 and 5). The keyboard is what `[K]`
promises, and no test presses Tab.

### 4.3 Where the walk is the only proof against a real server

For these the tests of the page are there and the journey's case is missing. Step k9 adds the
case to a journey; the check then stays for its browser part, or takes the mark `[T]` when it
has none.

**As it turned out (step k9):** every case of the table is in a journey; of its checks, 25, 30
and 104 took the mark. The note of step k9 says where each case is and why the others stay.

| Checks | The case no journey has |
|---|---|
| 25, 27, 30 | A User's own change refused: `user_busy`, `booking_notice_too_short`, the limit of upcoming appointments |
| 26, 29, 104 | What the week offers after a setting changed: no slot under the notice, none past the horizon, "until when" following the cancellation notice |
| 137 | A weekly pattern that ends at 24:00, stored and read back |
| 139, 153 | A change of a pattern's hours, the return to the weekly patterns and the deletion of an extra window, each refused for an appointment in the way |
| 187 | The Administrator refused `outside_availability` |
| 4b, 4c | The forgotten password against the local Cognito: a wrong code, a right one, the new password signing in |

Smaller ones, left to the walk: 64 (markup through the real server), 129 (the same type's name
in two calendars), 152 (an extra window over a window of the day's own), 245 (an invitation
withdrawn, then accepted by the person who still sees it), 251 (the week of today after a
sign-in that follows a move left half-way).

In section 6.7 the tests prove the texts are whole, within their budgets and marked in the
padded language, and they hold the Italian words of a few places only: no test of the page
looks at an Italian date, at the Italian sentence of a failure above the week (check 276) or
at the words of a whole screen. The walk in Italian is where those are seen, which is why the
scripts must look for the Italian words by their key (section 5.2) and not for English ones
left over.

---

## 5. The scripts

### 5.1 Where they live (decision D1)

The three places that were weighed; the third is the one decided.

| Where | What it costs | What it gives |
|---|---|---|
| **A folder outside the repository that survives sessions** | Nothing in the repository. But: no review, no history, no pinned Playwright, nothing that makes a change to a screen change its script. The scripts of `v3.1.0` were lost this way | The least. Fault 4 of the brief (the document drifts) gets a third thing that drifts |
| **A folder in the repository that is not a test** (today's `frontend/walk/`, left out of lint) | Playwright must still be installed from somewhere, or the scripts do not run (finding F2): so a dependency all the same, or a private install each session. A runner, an order, an exit code and a report written by hand: a test tool of our own. Left out of lint, the comment rule and the type check do not hold there | Kept and reviewed. Step k1 alone, if the work stops there |
| **A test project of the repository, run only when asked** (decided) | One development dependency, `playwright`, pinned to one version, with its browser (about 170 MB a machine, outside `node_modules`, fetched once by `npx playwright install chromium`). The back end's gate runs `npm audit` at the root, so an advisory on Playwright can stop a deploy until it is raised. About 5,000 lines of scripts to keep: a change to a screen changes its script, which is the price of the two not drifting. Decision 6 of `docs/FRONTEND_VIEW_PLAN.md` section 8 reversed, and the row "What it is not" of `docs/FRONTEND_WALK.md` reworded | Typed, linted, under the comment rule. One command. A failed check fails the run. The same habits as the journeys, so a session knows how to work there |

**Why, plainly.** Decision 6 was right when it was taken: 102 checks, one
language, one role's screens at a time, and a walk that a session could script in minutes.
The walk is now 287 checks in two languages and three roles, and it has been scripted from
nothing at least four times, by its own change log (`v2.4.0`, `v2.5.0`, `v3.1.0`, `v4.0.0`). A list
that is always run by a script is an end-to-end test already; what is missing is that the
script is kept, reviewed and right. Keeping it outside the repository, or inside but outside
its rules, keeps the cost and gives up the benefit.

What stays as decided: **the walk is not part of `verify` or of the deploy gate.** It needs a
stack with the seed, it takes minutes, and a headless browser fails for its own reasons now and
then. Whether the release's walk becomes a gate is a later decision, after two releases walked
by it.

### 5.2 Their shape

- **One file per section of the document**, named by it: `frontend/tests/walk/3-2-week.walk.ts`
  for section 3.2. About 24 files. A helper is never a copy inside a section's file.
- **One `it` per check, named by its number**: `it('check 14', …)`. A check that is walked in
  another language or at another width is the same `it`, run in another mode (section 6.2), not
  a second name.
- **A check does what its marks say.** `[K]`: reached with Tab and pressed with Enter or the
  space bar, through one helper; no click. `[N]`: the requests since the check began are in the
  condition. `[2]`: a second window, a browser context of its own. `[S]`: the session ended by
  the script.
- **Selectors in one place**: `frontend/tests/walk/page/`, one file per screen, each selector
  given a name once (`week.slot(day, time)`, `book.note`). A section's file holds no selector.
  They are the ids and classes of `frontend/index.html`, which the views' tests use too.
- **The words come from the texts.** A sentence a check quotes is read from
  `frontend/src/texts/` by its key, in the language of the run. The same file then walks in
  English, in Italian and in the padded language, and looks for the right sentence in each: the
  Italian run stops being a search for English words left over.
- **Waits are on a state of the page, never on time**: an element shown or gone, a response
  received, a text that became what is expected (polled), a mail arrived at the fake mail
  (polled). No fixed sleep, and no wait whose failure is swallowed.
- **The console is read at the end of every file**: nothing but the known report of `zod` and
  the browser's own line for each 4xx or 5xx the file expects.
- **After the first check that fails in a file, the rest of that file is reported "not run"**,
  not "no": they follow from the first. The report names them.
- **The result**: one line a check and mode, yes, no or not run, and the list of the document's
  checks the run did not touch. The command ends with a failure when any check is no or not run.

### 5.3 How they stay right

1. **`scripts/check-walk.mjs`, part of `npm run lint`**, reads `docs/FRONTEND_WALK.md` and the
   files of `frontend/tests/walk/` and fails when:
   - a numbered check has no `it`, or two, and is not in the document's own short list of
     checks for a person or for the deployed page only (check 230);
   - an `it` names a number the document does not have;
   - the `it` of a check marked `[K]` holds a click;
   - a section's file holds a selector, a fixed sleep or a swallowed wait;
   - a mark `[T]` and its row of tests do not agree (section 5.4).
   A check added to the document without its script, or renumbered, stops the lint that day.
2. **The same commit.** `frontend/CLAUDE.md` says today that a screen's change changes its
   check in the same commit. It gains: and its script, and the walk of that screen is run
   (section 6). A script left behind fails at once, in the step that changed the screen, not at
   the next release. This is what answers fault 4: the four wrong checks of `v4.0.0` had been
   wrong since steps that never walked them.
3. **When a check says no, the report must say which of three is wrong**: the page, the script
   or the document. The last two are corrected in the same commit, and the document's change
   log names the check, as it does today.
4. **What stays a matter for review**: that the words of a check and the condition of its `it`
   say the same thing. No tool reads that. The mark-and-number check keeps the two side by
   side; a reviewer reads them together.

### 5.4 The rule of the mark `[T]` (decision D3)

A mark that nobody keeps becomes a way to skip a check that no test proves any more. So:

1. **A mark names its tests.** `docs/FRONTEND_WALK.md` gains a table, "The checks the tests
   prove", one row a marked check: its number and, for each test, the file and the name of
   the `it`. It starts as section 4.2 of this plan, confirmed in step k8.
2. **`scripts/check-walk.mjs` holds the two together**, in `npm run lint`: a check marked `[T]`
   with no row, a row whose check is not marked, a row that names a file or an `it` that is not
   there (a test renamed or deleted) each fail the lint. A test's name changed for good reason
   changes its row in the same commit; a test deleted takes the mark away.
3. **A check added to the walk, or one whose text changes, is compared with the tests in the
   same commit**: the unit tests, the views' tests and the journeys of both packages. When named
   tests prove every thing it asks to see, the page's side and the server's, it is marked and
   gets its row; when a part needs a browser (the keyboard, the focus, a real dialog, the
   requests on the wire, the look), it is not. In doubt, no mark.
4. **A test added that completes the proof of a check** (step k9 does this on purpose) marks
   the check in the same commit.
5. **A check that is a step for others** (it makes or undoes what later checks need) is never
   marked: its script always runs.

The rule's home is `.claude/rules/walk.md` (section 10), which loads when the walk's document
or a file of its scripts is read.

---

## 6. Levels of walk

### 6.1 Which walk for which change

A session applies this table to the files of its change (`git diff --name-only` against the
commit before the step) and takes the highest level any file asks for. Step k8 gives the
command that does it: `npm run walk -w frontend -- --changed`.

| The change touches | Level |
|---|---|
| Only `backend/`, with no route's answer changed; only documents; only tests | None. The journeys and the unit tests are the check |
| A view, a logic file or a service of one screen (`frontend/src/views/<name>.view.ts`, `frontend/src/logic/<name>.*`, `frontend/src/services/<name>.*`), or a route's answer that a screen shows | **The screen's walk** |
| `frontend/src/texts/`, `shared/src/mail/texts.*`, `shared/src/assistant/texts.*` | **The texts' walk** |
| `frontend/style.css`, `frontend/index.html`, `frontend/src/views/shell.ts`, `page-texts.ts`, the services' building blocks (`api.ts`, `cognito.ts`, `session.store.ts`) | **The whole English walk**, and the widths: these files are every screen's |
| A release (before a deploy of the page or of the API) | **The release's walk** |

Which sections are a screen's (the table lives as data beside the scripts, one row a file of
`frontend/src/`, and `check-walk.mjs` fails when a file of `views/` or `logic/` has no row):

| Screen (its files) | Sections |
|---|---|
| `login`, `choose-password`, `forgot-password` | 2, 6.1, checks 261 to 267 |
| `calendars` | 3.1, 6.3, 6.4 |
| `week`, `detail`, `booking`, `time.parts`, `times` | 3.2, 3.3, 4.2, 4.6, 4.7, checks 250 to 253 |
| `appointments` | 3.4 |
| `mail` (the week's "E-mail…") | 3.5, 4.8 |
| `me`, `details`, `profile` | 3.6, 6.2, check 201 |
| `assistant` | 3.7, 4.8, 4.9, checks 218, 278 and 279 |
| `password` | 3.8, 6.1, check 202 |
| `settings`, `daily-mail`, `calendar-name` | 4.3, 6.6, check 211 |
| `users` | 4.4, 6.3, 6.6 |
| `availability`, `date`, `conflicts` | 4.5, checks 156 to 159 and 179 to 184 |
| `all-calendars` | 5 |
| `language` | 6.7, check 59 |

### 6.2 What each level covers

**As built (step k8), where it differs from the table below:** a level walks whole files,
never single checks, so the `[T]` checks are walked at every level; what several files of a
change ask for is walked together, not only the highest; no whole section is walked in
Italian or padded (the Product Owner's decision after step k7). The note of step k8 says
each, and `docs/FRONTEND_WALK.md` section 1 is the table that counts.

A **mode** is a width and a language: `1280 en`, `1280 it`, `390 en`, `390 it`, `390 padded`,
`1280 padded`.

| Level | What it walks | Modes |
|---|---|---|
| **The screen's walk** | Its sections, every check but the `[T]` ones. Its checks written for a phone's width. When the change touched the markup, the style or a text of the screen: the look of that screen and its dialogs for words left unpadded and for anything cut or scrolling sideways | `1280 en`; the phone's checks and the look in `390 en`, `390 it`, `390 padded` |
| **The texts' walk** | Section 6.7 whole; section 2; every screen and its dialogs for a text cut, over another, or missed; the sections of the screens whose texts changed (all of them when it cannot be told) | Section 6.7 as written; the rest in `1280 it`, `390 en`, `390 it`, `390 padded`, `1280 padded` |
| **The whole English walk** | Every section, every check, `[T]` included | `1280 en`, and the checks written for a phone's width in `390 en` |
| **The release's walk** | The whole English walk; section 2 and section 6.7 in Italian; every screen and its dialogs once at 390 × 844 in English, in Italian and padded, with the checks written for that width; section 6.6 with the API restarted at `MAIL_STAGE` `off` and on again; then section 7, by a person | All |

**The release's walk keeps everything the walk of `v4.0.0` covered** (`docs/FRONTEND_WALK.md`
change log, v22), and adds what that run's scripts did not do (finding F3).

A person who walks by hand follows the same table, and may skip `[T]` as they may skip `[=]` at
the second width.

---

## 7. A clean, known state, and time

### 7.1 The state

- **One command makes the walk's state, with no restart**: `npm run walk:reset -w frontend`
  (step k2). It refuses any address but this machine's, as the seed does. It empties the tables
  `calendar`, `assistant` and `mail` of DynamoDB Local; runs the back end's seed again (the two
  calendars, the six people with their passwords, their details and no language); ends every
  account of cognito-local that is not one of the six; forgets the fake mail's mails; runs
  `seed:local`; then reads the state back and says it is the one `docs/FRONTEND_WALK.md` section
  1 describes, or stops.
- **Every file of the walk starts with it.** So each section runs alone, in any order, after a
  file that failed, after the journeys of either package, and a second time on the same day:
  the mails, the messages and the invitations of a day start again, no account is left in
  Italian, no daily hour is left changed. If the reset proves slower than about ten seconds, it
  runs once a run and before the files that spend a day's count; step k2 measures and decides.
- **The run ends with it too**: the stack is left as seeded.
- **A person of the run is made straight in the local stack**, as the journeys make theirs
  (`createPerson` of `frontend/tests/integration/local.ts`), wherever the check is not about the
  invitation. The invitation, the first sign-in and "Your details" stay walked through the page
  where they are the check: 116 to 119, 212, section 6.1, 6.2, 6.3, check 266. This takes out
  about a dozen walks through the first sign-in that prove the same thing twelve times.
- **A temporary password is set, not read from a log**: the script gives the invited account a
  temporary password of its own at cognito-local (`setTemporaryPassword`), in place of reading
  the last code printed in the container's log, which two invitations close together can cross.
- **What a file changes it puts back in a `finally`**, for the reader of the stack between two
  files; the reset is what the next file relies on.
- **`docs/FRONTEND_WALK.md` changes with it**: each section's opening says what it needs when
  walked alone (most do already), and the references from one section to a state another left
  (check 250 to check 122, check 256 to check 38, check 200 to section 3.7) become a set-up
  line of the section. No check is lost; a person can start at any section.

### 7.2 The day and the hour

**No fixed date.** The page reads the hour of the browser and the server that of its
containers; the back end has no switch for it, and adding one to every handler for the sake of
a test is a change of design the walk does not justify. A clock fixed in the browser alone
would disagree with the server. So the walk runs on the real day, and is made not to care:

- **Every date comes from one helper**, `frontend/tests/walk/dates.ts`, by the rules of
  `docs/FRONTEND_WALK.md` section 1 ("the first Wednesday at least 35 days after today", "next
  week", the early days), with the calendar's own arithmetic (`shared/src/calendar/time.ts`), as
  the seed does. **Its unit tests give it every weekday as today, the last week of a year, a
  January, and the two weeks of the clocks' change**: they run with the unit tests, with no
  stack.
- **Checks that depend on the day by their text are reworded**, each in the step that scripts
  it:
  - 104: the horizon is chosen so that its last day falls inside next week (the days until next
    week's Wednesday), and the check looks at both sides: slots up to that day, none after. As
    written, from Monday to Thursday it shows a week with no slot at all, which a broken week
    shows too.
  - 108 to 110: a fixed hour is saved, and the daily mail is started with the instant of that
    hour, as check 281 does. Nothing depends on the hour of the run or on the hour turning.
  - 138: the January of last year, since this year's is not ended in January.
  - 281: the instant is made with the calendar's zone, not "the hour − 1".
  - 251: it says in which week the appointment is booked (next week), since this week's
    Thursday 11:00 is past from Thursday noon on.
  - 274: the Italian dates are those of the week on show, made by the rule, not the examples
    of the day the check was written.
  - 9, 32, 132: already written for any day; the script follows the rule the check states.
- **Midnight in Rome.** A file reads the calendar's day when it starts and when it ends; when
  they differ, its result is "run again", not "no".
- **The session that ends by itself** (`[S]`) keeps using the browser's clock moved forward,
  the one place where a moved clock is right: the page ends the session alone.

### 7.3 Time, per level

Today's figures are measured (finding F1) or taken from the records of the plans; the others
are estimates, **to be replaced by measures in the "As done" of steps k1, k2 and k8**.

| Level | Today | After k1 and k2 | After k8 |
|---|---|---|---|
| The release's walk, by a session | About 60 minutes, and two restarts of the stack | **14 min 34 s, measured** (step k1): one clean run of the kept scripts in every mode, section 6.6 included, on a stack that takes 48 s to start; then reading the result. With step k2 no restart: the run with its two resets (25 s each) is **14 minutes, measured**, and follows the root `verify` (4 minutes) on the same stack. After step k3 the reset is **1.4 s, measured**, and section 2 on the frame **15 s in four modes, measured** | **7 min 53 s on a fresh stack, 7 min 10 s after `verify`, measured**, unattended, section 6.6 included |
| The whole English walk | Not run alone | **10 minutes, measured** (step k1) | **6 min 29 s, measured**, section 6.6 left out |
| The texts' walk | The record of `v3.1.0`: section 18 at two widths, a script written for it, most of a session | About 15 minutes, the scripts of 6.7 and the two looks | **1 min 27 s, measured** |
| The screen's walk | A script written for the step each time: 10 to 20 minutes | The kept script of the section: about 5 minutes with its set-up | **39 s to 1 min 59 s, measured** ("appointments", "users", "week") |
| By hand, by a person, whole | Not measured; a day's work | The same | Shorter by the `[T]` checks: thirteen after step k8, twenty-one after step k9 |

The cost of the plan, as honestly as it can be said before starting: k1 and k2 are a session
each; k3 to k7 rewrite about 5,000 lines against a live stack, section by section, and are
several sessions; k8 is one. The release's walk pays k1 and k2 back at the first release. The
rest is paid back by every step that changes a screen, and by a walk that proves what it says.

### 7.4 What can run side by side

- **With the walk, on one stack: everything that needs no stack**: `typecheck`, `lint`,
  `test:unit` of every package.
- **Not with the walk: the journeys of either package**, as today: one stack, one `calendar`
  table. After k2 they follow each other with no restart: the root `verify` (6.5 minutes at the
  release), then the reset, then the walk.
- **The files of the walk one after the other.** They share the settings of "Studio Ada" and
  the counts of a day; running them side by side would trade minutes for failures that are
  nobody's fault.
- **A second stack in a second worktree: not worth it** (decision D7). It must be built first
  (finding F8): the compose project, the network, six ports, the names the scripts and the
  journeys use, and 1.5 GB more memory. It would let `verify` and the walk run together, about
  seven minutes of a release.

---

## 8. What stays for a person

Section 7 of `docs/FRONTEND_WALK.md` stays as it is, with these changes:

- **Moved to a script (decision D5)**: "An appointment that has ended" and "Former
  user". The script writes an ended appointment straight into the local table, as the back
  end's journeys do for theirs, and for the second removes its person; then "History" says
  "Ended", the detail "This appointment has ended.", and the Administrator's week and detail
  "Former user". They become numbered checks of sections 3.4 and 4.2, lettered after the check
  they follow (as 4a to 4d are), so that no number changes.
- **Added, because a script cannot say it and the record so far implied it could**:
  - a file opened in a real spreadsheet program (checks 49, 109, 194, 217, 280, 281): the
    script reads the file with a library and proves its sheet, headings and rows; that Excel or
    Numbers opens it is a person's look, once a release;
  - the mails as a mail program shows them: already there, under "Not locally".
- **Unchanged**: a real switch of tab, a real phone, a screen reader's voice in the pages and in
  the panel, the native date picker, the night the clocks change, another browser than Chromium,
  an Italian reader, Cognito's invitation and SES, and the whole list for the real Claude.

---

## 9. The steps

### 9.1 The four blocks

The steps run in four blocks. Inside a block Claude Code goes from one step to the next on its
own; at the end of a block it stops for the Product Owner's review.

| Block | Steps | Why it stops there |
|---|---|---|
| 1 | k1, k2 | The first measured times, and the kept scripts seen to run on a day that is not a Monday |
| 2 | k3 | The model the next four steps copy: a mistake in it is paid four times |
| 3 | k4, k5, k6, k7 | The bulk, section by section, on the model of k3 |
| 4 | k8, then k9 | k8 changes `CLAUDE.md`, the marks and the levels: it is read before k9 starts |

### 9.2 The standing permissions (the Product Owner, 2026-11-30)

They hold for this plan, on the branch `walk-efficiency`, and for nothing else.

- **One commit a step, without asking**: after the step's check is green and its "As done" note
  is written here, `git status` is read (only the step's files), then one commit whose message
  starts "Step k4 of docs/WALK_PLAN.md:" and says in plain words what the step built. No push,
  no merge, no tag: those stay on the Product Owner's word.
- **The local stack without asking**: `local:up`, `local:api`, `local:lambda`, `local:down`,
  the reset and `dev` may be started, restarted and stopped as a step needs, section 6.6's
  restart with `MAIL_STAGE` `off` included. **Not while another worktree uses the stack**: the
  ports are one machine's (finding F8). Before the first start of a session, the session looks
  whether the ports answer and whose processes hold them; a stack started from another folder is
  left alone, and the work waits and says so.
- Nothing in the cloud, ever, under these permissions: no deploy, no `aws` command that
  changes anything.

### 9.3 Where the work stops anyway

Inside a block too. The stop says plainly what was found, what was tried and what must be
decided; nothing half done is committed.

- A check finds a fault in the page. It is reported, not fixed, unless it is a fault of one
  line.
- A check of `docs/FRONTEND_WALK.md` is wrong in a way that changes what it means, not only
  its words or its day.
- A file of the walk is not green three times in a row, and the reason is not found.
- A step needs something this plan did not foresee: a library, a change to a screen or a route,
  a change to the back end's seed beyond what step k2 names.
- The stack is in use from another folder.

### 9.4 Before block 1, and before block 2

- **Before block 1**: the release in the worktree `../shared-calendar-multi-calendar` is not
  using the stack.
- **Before block 2**: the branch takes in the release's commits (it starts from `6015d2f`, the
  release's part A), so that the scripts are rewritten against the page as released: by a
  merge, once the release is finished (decision D8).

### 9.5 Every step's check

The short one: `npm run typecheck`, `npm run lint`, `npm run test:unit` at the root, green; and
what the step names. A session that starts in the middle reads the last "As done" note first.

### Part A. Kept and clean

### Step k1 — The scripts kept, and run by one command

- **Builds:** the scripts of `v4.0.0` where decision D1 puts them, able to run. Playwright as a
  pinned development dependency of `frontend`, its browser fetched by a command written in
  `docs/COMMANDS.md`. The eleven copies deleted, their checks being in the scripts they copy;
  the three that throw corrected. In `lib.mjs`: the dates by the rules of
  `docs/FRONTEND_WALK.md` section 1 in the place of offsets right on a Monday (finding F4); the
  helpers the scripts each copy (`settle`, `go`, `say`, `weekOf`), once. One runner,
  `npm run walk -w frontend`, that runs the scripts in their order, in the modes of the
  release, writes one line a check, the last result winning, and ends in failure when a check is
  no. The conditions are left as they are: their limits are those of finding F3, copied into the
  opening of the folder's own file of notes so that nobody reads a green run as more than it is.
- **Files:** `frontend/walk/` (or its new place), `frontend/package.json`, the lock file,
  `eslint.config.js` and `.gitignore` (already changed on this branch), `docs/COMMANDS.md`
  section 5.
- **Check:** on a fresh, seeded stack, one command walks everything the release walked, on the
  day the step is done, whatever weekday it is; every check yes, or the report says which of
  page, script and document is wrong. The time of the run in the note.
- **Where:** the scripts move to `frontend/tests/walk/` as they are, still `.mjs` and still out
  of lint until steps k3 to k7 rewrite them section by section.

**As done (2026-11-30).** Built as planned: Playwright 1.64.1 pinned in `frontend` (the
version the release's scripts were written and run with; its Chromium is fetched by
`npx playwright install chromium`, `docs/COMMANDS.md` section 5; `npm run audit -w backend`
finds 0 vulnerabilities), the 21 scripts kept in `frontend/tests/walk/` with the eleven copies
deleted, the dates by rule (`dates.mjs`, with tests on every weekday, over a change of year and
of the clocks), the copied helpers once in `lib.mjs`, the runner `npm run walk -w frontend`
with its report (`report.mjs`, tested) and the folder's `README.md` with the limits of finding
F3. **What differed.** (1) The copies were not plain copies: three held a later correction,
taken into the script that stays (check 47's date and check 49's sheet name from `s3b`, the
wait for "Loading…" of check 210 from `s210`, check 275 at 390 from `s275`, now in `s390b` in
Italian); the three that threw were copies, and went with them. (2) **The release had recorded
sixteen checks as yes by hand** after its scripts said no or stopped (4d in Italian, 55, 59,
61, 63, 66, 76, 85, 89, 92, 101, 108, 281, the padded look at 390, and 220, 229 and 283 at
390), and walked 109 and 110 by hand: finding F2 did not know it. Each was a script's fault
(a wait missing, a hidden element read, a late request of the screen before counted, a wrong
expected value) and is corrected, so that the green is the scripts' own; no fault of the page
was found. Besides those: check 81 (the same late request as 61), check 257 after the API's
restart (a first call with no answer), the tag written into the padded look's list of typed
words, and `s67c`, which looked for an appointment in the week of today. (3) Three corrections
change what a condition asks, each to what the document says: check 59 allows the screen's own
`GET /me` and refuses a second; check 229 asks the card to take the width its parent gives
(315 px at 390), not 340 px; check 283 counts the lines of the striped block's words, not 40
px of height. (4) Check 104 from Friday on, and check 138 in January, are reported "not walked
today, by its text". (5) **The day was a Monday**, as the release's: the run does not show the
dates right on another weekday; the tests of `dates.mjs` do, and the first run on another day
will. **Measured**, on this machine: a fresh stack ready in 48 s (`local:up` 31 s, the API 10
s more, the mailer's invoke 2 s, the seed 5 s); the whole run **14 min 34 s** with section 6.6
(two restarts of the API by the runner, 10 s each): English at 1280 10 min, section 2 in
Italian 3 s, the 390 looks and checks 80 s in English, 107 s in Italian, 73 s padded. 310
lines yes, none no; not recorded: 109, 110, 230. It took four runs: one of them lost eight
scripts to the stall of `sam local` on a function's first call (`docs/COMMANDS.md` section
3.3), which no script can prevent. **For steps k4 to k7:** check 63 could say that the sent
text stays in the field while the assistant works (what is typed meanwhile is typed over it);
check 229's "takes the width" and check 220's Italian "Superutente" are now what the scripts
look for. **Step k2 finds ready** the runner, to which the reset is added first and last, and
a run that leaves 9 accounts, the day's counts spent and the early types removed by `s48`.

### Step k2 — A known state without a restart

- **Builds:** `npm run walk:reset -w frontend` (section 7.1); the runner of k1 calls it first
  and last. The scripts that leave something behind for a later one get what they need from the
  reset or make it themselves.
- **Files:** `frontend/scripts/walk-reset.mjs` and its tests where it has logic of its own;
  `backend/scripts/local-seed.sh` only if a table it finds must be made again differently;
  `docs/COMMANDS.md` sections 3 and 5; `docs/FRONTEND_WALK.md` section 1 ("What it needs");
  root `CLAUDE.md` (section 10).
- **Check:** the walk of k1 twice in a row on one stack, with no restart: both green. Then the
  root `verify`, the reset, the walk: green. After the reset the tables hold what a fresh stack
  and the seed give, compared item by item once and written in the note. The reset's time in
  the note; if it is more than about ten seconds, the note says how often it then runs.

**As done (2026-11-30).** Built as planned: `npm run walk:reset -w frontend`
(`frontend/scripts/walk-reset.mjs`, with its deciding part in `walk-state.mjs`, tested), which
the runner calls before the first script and after the last. **Found before writing:**
`backend/scripts/local-seed.sh` runs alone on a stack that is up, with no `docker compose up`
(it only reads the containers' state), keeps the tables it finds and writes `env.local.json`
again byte for byte the same (checked by its hash, three times), so `local:api` needs no
restart and **the seed needed no change**. **What differed.** (1) The reset takes **24 to 27
s**, not under ten: 28 s of it is the back end's seed, which starts the AWS CLI about sixty
times. So it runs once before a run and once after, as built here; whether each file of step
k3 starts with it is that step's to decide, and it would need a faster way to write the six
people and the two calendars (the same items written by the reset's own process, a second or
two) before it could. (2) No script had to be adapted: the order of step k1 stays. (3) One
more script fault showed, in the walk after `verify`: check 116 counted a late read of the
list as a request sent; corrected, as 61 and 81 were. Conditions that count "no request" this
way are fragile until steps k3 to k7 rewrite them. **Checked, with no restart between:** the
walk twice in a row with the same tag, both green (14 min 21 s and 14 min 5 s, the two resets
included); then the root `verify` (green, 3 min 57 s), the reset (it emptied the journeys'
432, 477 and 4 items and read the state back as the walk's) and the walk: green at the second
run, after the correction of check 116. **Compared once, item by item:** the three tables and
the accounts after the reset against a stack started fresh and seeded, with the identifiers
made at random and the moments of writing set aside: the same 59 items of `calendar`, none in
`assistant` and `mail`, the same six accounts with the same details and no language, no mail
kept; no difference. The day's counts start again: in each of the walks in a row alice got
her five mails and the sixth refused (check 51) and "10 messages left today" (check 77), and
each calendar took the walk's invitations again. **Measured:** the release's local walk is now
one command of 14 minutes on a running stack, after a `verify` of 4. **Step k3 finds ready**
the reset as a command and as two functions without a network (`stateOf`, `differences`), and
the stall of `sam local` (`docs/COMMANDS.md` section 3.3) as the one thing that still costs a
run now and then.

### Part B. Right

### Step k3 — The frame, and section 2 as the model

- **Builds:** the project `walk` of `frontend/vitest.config.ts`, selected only with
  `RUN_WALK=1`, one file at a time; the helpers of section 5.2 (the page's selectors, the waits,
  the keyboard, the requests, the texts by key, the people made in the stack, the mails, the
  console, the modes); `dates.ts` with its unit tests (section 7.2); `scripts/check-walk.mjs` in
  `npm run lint`, with a list of the sections not rewritten yet, which the next steps empty; the
  lint rules for the folder. Section 2 rewritten on it, in English and in Italian, at both
  widths; its old scripts deleted. **The fast reset** (decision D10): the reset's own process
  writes the six people and the two calendars that `backend/scripts/local-seed.sh` writes, in a
  second or two, so that every file starts with it; a test compares what it leaves with what
  the seed leaves, item by item, so that the two cannot drift apart.
- **Files:** `frontend/scripts/walk-reset.mjs` and its tests, `frontend/tests/walk/`, `frontend/vitest.config.ts`, `eslint.config.js`,
  `scripts/check-walk.mjs`, `.claude/rules/walk.md` (new), `frontend/CLAUDE.md` and
  `docs/FOLDER_STRUCTURE.md` (the folder).
- **Check:** section 2 green three times in a row in its four modes, with no fixed sleep. **A
  fault put in on purpose is found by the check that should find it**, three of them: a sentence
  of the sign-in changed in the texts, the focus taken from the address in the forgotten
  password, the sign-out's request removed; each undone. The time of the section in the note.

**As done (2026-12-01).** Built as planned. The frame: vitest's project `walk` (`RUN_WALK=1`,
one file at a time), `frontend/tests/walk/support/` (the modes, the words by key, the windows
with their requests and console, the keyboard, the waits, a check, the stack) and `page/` (the
selectors of the sign-in, the frame and "Password"); `dates.ts` in the place of `dates.mjs`;
`scripts/check-walk.mjs` in `npm run lint`, its rules in `scripts/walk-rules.mjs` with their
tests, sections 3 to 6 listed as not rewritten; the lint now reads the folder's `.ts` files;
`.claude/rules/walk.md`. Section 2 is `2-sign-in.walk.ts`, checks 1 to 4d, and `s2.mjs` and
`s2it.mjs` are deleted. The runner runs the rewritten files first, in their modes, then resets
and runs the scripts; `-- --file <name>` runs one file alone; the report says "not run".

- **The fast reset:** `walk:reset` writes the six people and the two calendars itself
  (`frontend/scripts/walk-seed.mjs`): **1.4 s, where it took 27 s**; `-- --seed` keeps the
  seed's way. `0-reset.walk.ts` runs both and compares every item and account (28 s, in every
  whole walk): the same.
- **Section 2:** green three times in a row in its four modes, with no fixed sleep: **4 s a
  mode, 15 s the four**, reset included (the old `s2` and `s2it` took 45 s for two modes).
  Check 2 now holds the sign-in's call and looks at the button while it waits; every `[K]`
  check is done with Tab and Enter; the Italian runs look for the Italian sentences.
- **The faults put in on purpose.** The focus taken from the address in the forgotten
  password: check 4a says no, in four modes. The sign-out's request removed: check 3 says no,
  in four modes. **A sentence of the sign-in changed in the texts is not found**, and cannot be
  by a walk that reads its words from the texts (section 5.2): the page and the file change
  together. What the walk does find is the page showing another sentence than the key's (the
  refusal of the sign-in given another reason's words: check 1 says no, in four modes). A
  reworded text is a matter for whoever changes the text and the document together; a lint
  that compares the sentences the document quotes with the English texts would close it, and
  is not built: a decision for the stop.
- **Not foreseen.** The rewritten file in Italian leaves `alice` and `carla` with Italian as
  their account's language, which the old scripts then met: the runner resets once more
  before the first script. The first whole walk on a day that is not a Monday (a Tuesday) is
  green but for check 267, a race of the old `s67a.mjs` (it read the requests before the
  page's `UpdateUserAttributes` was answered), corrected and green three times alone.
- **The whole walk:** 15 min 16 s with the new part (the comparison of the two resets is 28 s
  of it).

### Steps k4, k5, k6 — Sections 3, 4, and 5 with 6.1 to 6.6

One step a part of the document: **k4** section 3 (checks 5 to 91), **k5** section 4 (92 to
202), **k6** sections 5 and 6.1 to 6.6 (203 to 260).

- **Builds:** each section's file, each check as the document words it and its marks ask
  (section 5.2); the checks never scripted (109 and 110, in k5); the checks reworded for the day
  (section 7.2); the two new checks of decision D5 (k4 and k5). The old scripts of those
  sections deleted. Section 6.6 stays a file run on its own, with the API restarted by the
  operator or by the session with leave, as today.
- **Documents:** `docs/FRONTEND_WALK.md`: the checks found wrong, the set-up lines of the
  sections (section 7.1), its change log. The list of sections not rewritten in
  `check-walk.mjs`, shorter.
- **Check:** each file green alone, then all the part's files in an order other than the
  document's, three runs; no fixed sleep, no click in a `[K]` check (the lint says so). For
  each check of finding F3 in the part, the note says what its `it` now looks at. Whatever the
  walk finds in the page is reported and not fixed in the step, unless it is a fault of one
  line. The times in the note.

**As done, step k4 (2026-12-01).** Section 3 is eight files, one a subsection
(`3-1-calendars.walk.ts` to `3-8-password.walk.ts`), 88 checks: the 87 of the document and the
new check 37a. `s3a.mjs` and `s44.mjs` are deleted, and `s38.mjs` is no longer run as `alice`
(it stays for section 4.10); section 3 has left the list of `scripts/check-walk.mjs`.

- **The time:** the eight files one after the other, each after its own reset, **about 52
  seconds** (3 to 13 s a file), where `s3a`, `s44`, `s37` and `s38` took about 3 minutes. Green
  three times in a row in an order other than the document's (3.8, 3.5, 3.7, 3.2, 3.6, 3.4,
  3.1, 3.3). No fixed sleep; no click in a `[K]` check, in the file or behind a helper (54 of
  the 88 checks are `[K]`). The whole walk with the remaining scripts is green, 337 yes, in **13 min 47 s** (15 min 16 s after step k3).
- **What each file needs it makes itself**, after its reset: through the page where it is
  quick (the bookings of 3.4 and 3.5), straight in the stack where it is not what the section
  walks (`support/api.ts`): the early types and windows of section 3.7 through the API, its
  User `walk-<tag>-a` as the journeys make theirs. Section 3.7 took 3 minutes of set-up and
  walk in `s37.mjs`; it takes 10 seconds.
- **Decision D5, the first of its two checks:** check 37a, an appointment that has ended. The
  set-up of 3.4 writes one of `alice`, of yesterday, straight in the local table (the
  appointment, its pointer, her booked time, as `backend/tests/integration/journeys.test.ts`
  writes its own); "History" says "Ended", the detail "This appointment has ended.", the note
  to read and no action. Its point of section 7 of `docs/FRONTEND_WALK.md` is removed.
- **The checks of finding F3 in this part, and what each now looks at.** Check 10: the week's
  answer is held; "Loading…" and the dimmed week are in the condition. Check 34: the two dates
  of the form and every row of the list (its date within the period), not one or the other.
  Check 44: the detail open, the session ended, the sign-in screen, then no dialog left after
  the sign-in. Check 48: the mail's call is held and "Send" is out of use meanwhile; then the
  two requests in their order and the sentence. Check 60: the sign-in screen without the
  panel's three things, the bar on three screens, no request to the assistant. Check 66: the
  order of Tab is compared, stop by stop, and where Escape and "Close" leave the keyboard.
  Check 90: "Password changed." is read and the seeded password signs in. Checks 2, 63, 70,
  86 and 59 hold a call to look at the page while it waits. The console is read at the end
  of every file, with the lines each file expects counted (the 4xx of the refusals, the two
  503 of the assistant); no wait can fail in silence (the lint refuses `.catch(`).
- **`docs/FRONTEND_WALK.md` v24.** Reworded, the meaning kept: checks 11 and 27 (one press
  more of "‹" and of "›": the document had the week wrong by one), 34 and 35 (the history is
  no longer empty; the cancelled and changed rows are the set-up's), 52 ("On its way to …" as
  `carla`, `alice` having spent her five mails at check 51). The set-up lines of 3.4, 3.5 and
  3.7, so that each is walked alone. No check was found wrong in what it means.
- **The page:** no fault found by these 88 checks.
- **Not as planned.** `s37.mjs` is not deleted: it is cut down to its set-up and walks no
  check, because `s45.mjs` and `s48.mjs` (section 4) look at the early types and at
  `walk-<tag>-a` and remove them. It goes with them in step k5. Checks 12 and 52, written for
  a phone's width too, are walked at 1280 only until step k7 runs these files at 390; the
  files are written for every mode but have been run in `1280 en` (3.1 and 3.6 in Italian
  too).

**As done, step k5 (2026-12-01).** Section 4 is ten files, one a subsection
(`4-1-calendar.walk.ts` to `4-10-details-password.walk.ts`), 112 checks: the 111 of the
document and the new check 98a. `s37.mjs`, `s4a.mjs`, `s45.mjs` to `s48.mjs` and `s38.mjs` are
deleted; section 4 has left the list of `scripts/check-walk.mjs`.

- **The time:** the ten files one after the other, each after its own reset, **about 90
  seconds** (3 to 20 s a file). Green three times in a row in three orders other than the
  document's, after two faults of the files themselves were found by those runs and corrected
  (below). No click in a `[K]` check, in the file or behind a helper (65 of the 112 checks are
  `[K]`). The whole walk with the remaining scripts took **13 min 28 s** and had one no, check
  250 (below); corrected, its script walked alone is green. The whole walk was not run a second
  time.
- **What each file needs it makes itself**, after its reset: the people of the run of sections
  4.4 (but the one whose invitation and first sign-in are walked), 4.6 and 4.9 are made
  straight in the stack, as are the early types and windows that check 200 takes away.
- **The checks never scripted:** 109 and 110. The file starts `npm run mail:daily -w backend`
  itself and reads its answer, then the mail of "Studio Ada" with its two files at the fake
  mail; the second start sends no new mail.
- **Decision D5, the second of its two checks:** check 98a, "Former user". The set-up of 4.2
  makes a person of the run, writes an ended appointment of yesterday for them straight in the
  local table and removes the person through the API; the week and the detail name "Former
  user", and the detail offers no action. Its point of section 7 of `docs/FRONTEND_WALK.md` is
  removed.
- **The checks of finding F3 in this part, and what each now looks at.** Check 104: every day
  later than three days from today, in this week and in the next, has no free slot, and
  "Studio Bruno" has its own (it is walked on any weekday). Check 108: the `PUT` and the `GET`
  in their order, the sentence, the field, the sentence gone at an edit, and no request from
  the settings above. Check 128: the refusal is the hint's own words, twice, and no request.
  Check 138: the word "ended" and the quieter look are in the condition, and the pattern in
  force has neither (in January the ended pattern is the January before). Check 162: the two
  blocks have the same width, do not overlap, and stand at the left of a tab less than half as
  wide; check 165 the same for three, the tab grey, hatched and in front. Check 190: the five
  drawn as the Administrator sees them and "You", the one slot left, then none. Checks 176,
  191 and 198 are written for whatever width the file runs at (every block, tab, row and list
  inside the page, not covered, in use; the lists of a time side by side with their whole
  value in the book dialog, the three forms and the dialog of a pattern; the proposal's line
  inside the panel, on a proposal on show): at 390 they are walked in step k7. Check 177: the
  four lines of 409 are counted, and whose window each is in.
- **`docs/FRONTEND_WALK.md` v25.** Reworded, the meaning kept: checks 98 (its second half is
  98a), 104, 117 (a field for an address drops the spaces around what is typed) and 198 (the
  sentence is sent once more, to have a proposal on show). The set-up lines of 4.4, 4.6, 4.8
  (two mails, three messages) and 4.9. No check was found wrong in what it means.
- **The page:** no fault found by these 112 checks. Two things seen that are as designed:
  the screen "Availability" puts today in its date field a moment after it opens, over a date
  typed before that; a message sent while the panel still reads the conversation is not sent.
  A person is not fast enough for either.
- **Two faults of the files, found by the shuffled runs and corrected.** A date typed in
  "Availability" before the screen had put today in its field (one helper, `showDate`, now
  waits for it); a list read row by row while the page drew it again (read in one look).
- **Not as planned.** A list is chosen by keyboard by typing the choice's words: the arrow
  keys open the list in this browser on this machine. When the browser still remembers what
  was typed in the list before, the words do not land, and `choose` waits 1.1 seconds for the
  browser to forget, since no state of the page tells it: the one fixed wait of the frame, in
  `support/keyboard.ts`, on a second try only. The old script of section 6.5 (`s65.mjs`) lost
  what a deleted script left it, the booking check 250 looks at: it now books that
  appointment itself and cancels it, until step k6 rewrites the section.

**As done, step k6 (2026-12-01).** Sections 5 and 6.1 to 6.6 are seven files
(`5-super-user.walk.ts`, `6-1-choose-password.walk.ts` to `6-6-mail-off.walk.ts`), 57 checks:
the 58 of the document less check 230, walked at the deployed page only. `s5.mjs`, `s6a.mjs`,
`s65.mjs` and `s66.mjs` are deleted; the list of `scripts/check-walk.mjs` holds section 6.7
alone, and the lint now takes a part of a section in that list.

- **The time:** the six files of every run one after the other, each after its own reset,
  **about 50 seconds** (3 to 14 s a file); section 6.6 with its two restarts of the API **about
  40 seconds** more. Green three times in a row in three orders other than the document's,
  after one fault of a file was found by those runs and corrected (below); section 6.6 was in
  one of the three and was walked five times in all. No click in a `[K]` check, in the file or
  behind a helper (32 of the 57 checks are `[K]`). The whole walk with the remaining scripts took **11 min 40 s** and was green: 353
  lines yes, none no, check 230 alone not recorded.
- **What each file needs it makes itself**, after its reset. Section 6.1: its two Users, by the
  operator's command `npm run test-user`. Section 6.4: a person with two calendars, straight in
  the stack. Section 6.5: "Walk <tag>" straight in the stack, and their appointment of
  Wednesday through the page. Section 6.6: one invitation that waits, through the API, before
  e-mail is switched off. The temporary password of an invited person is the walk's own, set
  at cognito-local as an invitation sets one (as in step k5), in sections 5, 6.2 and 6.3.
- **Section 6.6 restarts the API itself.** The restart moved from the runner into
  `support/stack.ts`: the file stops what serves port 3000, starts `local:api` with
  `MAIL_STAGE` `off`, walks checks 257 and 258, starts it with `on`, walks 259 and 260, and
  leaves e-mail on whatever happened. After each restart the routes it uses are called once,
  since a function's first call can take longer than a check waits. It runs only with
  `-- --mail-off`; checks 259 and 260, which the old runner walked in every run, now run with
  it too.
- **The checks of finding F3 in this part, and what each now looks at.** Check 215: the row is
  still there when it is looked at (the deletion takes some seconds), so the question of
  "Delete again" is always read, and check 217 counts one mail a person afterwards. Check 219:
  the sentences of "All calendars", of its three dialogs, of the header and of "Calendar name"
  are those of the other language of the two, by their keys, and nothing is sent that is not
  a reading; padded, it is walked in step k7. Check 220: the three dialogs, each with its
  fields and buttons inside the window, the form, each part of a row, the buttons at the row's
  right end; the header's two rows at 390 are left to check 283 in step k7. Check 236: "Your
  details" with its three refusals, each under its own field, in a window of a second person,
  then "My details" and its dialog. Check 241: the two requests in their order with their
  answers, and both rows' buttons out of use while the answer is held. Check 243: "declined"
  in red, "Remove" and no "Send again" are in the condition.
- **`docs/FRONTEND_WALK.md` v26.** Reworded, the meaning kept: checks 215, 222, 249, 250, 258
  and 260. Changed: check 253 (what the page shows with no network) and check 256 (it no
  longer cleans what earlier sections left, which a file that starts from the reset never
  finds). The set-up lines of 6.3 to 6.6.
- **The page:** no fault found by these 57 checks. Two things seen, for the review. With no
  network, "›" leaves the days that were on screen and the failure above them, **under a label
  that already names the week asked for**: the old script looked at the days only, and check
  253 now says what is shown. And the box of "this day only" hides "Not available on this
  day", so the dialog of check 249 is a type's.
- **cognito-local** keeps no record of the session it gives when a password is chosen (its
  `RespondToAuthChallenge` stores no refresh token, read in its code): the "Sign out" that
  follows is answered 400 when the page revokes the session, and the page signs out all the
  same. The files expect that line of the console where it comes (sections 5, 6.1, 6.2).
  Whether the deployed page revokes that session is a look for the deployed walk.
- **One fault of a file, found by the shuffled runs and corrected.** Check 237 loaded the
  page's address right after "Sign out", so that the browser's line for that 400 came three
  times in ten and not the others: the check now waits for the answer.
- **Not as planned.** Twice in the session macOS refused the folder to the program that runs
  the walk (its privacy settings, nothing of the repository); the step went on when the
  operator gave it back.

### Step k7 — The languages and the widths

- **Builds:** section 6.7 (261 to 283); the modes: the same files in Italian, at 390 × 844 and
  padded; the checks written for a phone's width (12, 52, 111, 126, 176, 191, 198, 220, 229,
  236, 275, 283) with every dialog they name; the look of every screen for a word not padded,
  a text cut or over another, a sideways scroll, in the place of `s390.mjs` and
  `s67sweep.mjs`. The last old scripts deleted; `frontend/walk/` is gone.
- **Check:** as k4. And two faults put in on purpose and found: a word written straight in a
  view (the padded look), a button pushed out of a dialog at 390 (the width's look).

**As done, step k7 (2026-12-01).** Section 6.7 is two files, 23 checks. `6-7-languages.walk.ts`
holds the eighteen checks of the two languages themselves (261 to 270, 273, 274, 276, 278 to
282) and is walked in Italian, from a browser in English. `6-7-every-screen.walk.ts` holds the
five looks (271, 272, 275, 277, 283) and is walked in the six modes: English, Italian and
padded, at 1280 × 800 and at 390 × 844. The ten files whose section holds a check written for
a phone's width are walked at 390 × 844 too, whole. `s67a.mjs`, `s67c.mjs`, `s67sweep.mjs`,
`s390.mjs`, `s390b.mjs` and `lib.mjs` are deleted: the walk is files alone. The list of
sections not rewritten is gone from `scripts/check-walk.mjs`, and with it the rule that read
it; the report no longer names checks "walked at 1280 only".

- **The time:** `6-7-languages` **14 to 21 s**; `6-7-every-screen` **9 to 10 s a mode**, about a
  minute in its six; the ten files at 390 **1 min 47 s**. **The whole walk, section 6.6
  included: 7 min 12 s, green**: 520 lines yes, none no, check 230 alone not recorded (it was
  11 min 40 s after step k6, and about 15 minutes before the plan). Without section 6.6 about
  six and a half minutes.
- **The check.** Each file green alone; the seventeen runs of the part (the two files in their
  modes and the ten files at 390) three times in an order other than the document's: 50 of 51
  green, and the one that was not showed a fault of the file, corrected (below), after which
  that file ran green sixteen times more. No fixed sleep; no click in a `[K]` check (lint).
  `typecheck`, `lint` and `test:unit` green.
- **The two faults put in on purpose, each found and undone.** The word "free" of a slot written
  straight in `frontend/src/logic/week.model.ts`: the padded look said no at once, "not from
  the texts: free", on every screen that shows the week. The button "Send" of the mail dialog
  pushed to the right at a phone's width in `frontend/style.css`: the look at 390 said "a
  dialog scrolls sideways", "outside its dialog: button Send" and "past the window's edge:
  button Send", and the look at 1280 said nothing. The second was **not found at the first
  try**: the look took a dialog for a box that scrolls on its own, as the days of the week are,
  and let pass what lay beyond it. A dialog is no such box now.
- **What a look asks** (`support/look.ts`), at each of the 38 screens and dialogs of a mode:
  the page does not scroll sideways; no dialog is wider than the window or scrolls sideways,
  and its buttons and fields are in it; no button, link, field, label or heading is past the
  window's edge, unless its own box scrolls; no text is cut without "…"; no button lies over
  another in a row, the header, a toolbar or a dialog's buttons; `<html lang>` is the run's.
  For the words: padded, no letters are left once the parts between ⟦ ⟧ and what a person
  typed are taken away, and at least one text is padded; in English and in Italian, no text on
  show is a sentence of the other language that this one says differently.
- **The checks of finding F3 in this part, and what each now looks at.** Checks 271 and 272:
  each Italian word the check names is asked for by its key at its place (the old script only
  looked for a short list of English words that must be absent), and every text of every
  screen is compared with the other language's sentences. Check 273: each word at its place,
  by keyboard, with a person who has an invitation and no calendar, and the three states of
  "Users" on three rows. Check 219, padded: it is check 277's own test, the sign-in screen and
  the super-user's screens with their three dialogs. Check 265: the frame is watched from the
  click on, so every role and first link it ever showed is known, and they are the English
  ones alone; the reading of the account's language is held, and no frame shows while it is
  held (the old script compared a constant with itself). Checks 220 and 236 at 390: their own
  files are walked at 390 whole, the three dialogs of 220 included; the header's two rows are
  in checks 277 and 283.
- **What was corrected in the files at 390**, none a fault of the page. Check 124: the keyboard
  of check 123 leaves the assistant's panel open, which at a phone's width lies over the
  screen behind; the check closes it, as a person would. Check 176: the days scroll sideways
  in their box at 390, and a block is brought in before it is asked to be inside the page.
  Check 229: "the card takes the width" compared the card with the window, and is now the
  width its parent gives it.
- **One fault of a file, found by the shuffled runs and corrected.** Check 272 emptied a date
  of the history's period before the page had filled in its own period, once in eighteen
  runs: the page then put the date back and refused nothing. The check waits for the period.
- **`docs/FRONTEND_WALK.md` v27.** Reworded, the meaning kept: checks 261, 270, 273 and 282.
  Changed: checks 271 and 272 are walked in each language by an account that holds the
  page's, so check 272 no longer chooses "Italiano"; check 277 names the super-user's screens;
  check 281 says `bruno` holds no language. The set-up of section 6.7, with a third invitation.
- **The page:** no fault found by these checks in any of the six modes. Seen, for the review:
  what the layout asks holds only where the document says it does. The striped block's words
  are on one line at 390 and on two at 1280, where a day is narrower; padded they wrap at 390
  too. A row of "Users" is on one line at 1280 in English and in Italian, not padded. The
  address signed in with ends with "…" at 390 only. The narrow tab "Full" is cut when padded,
  as accepted (`docs/MULTILANGUAGE_PLAN.md` section 8). The helpers of `support/layout.ts` say
  each of these, so no file holds an `if` on its mode.
- **Not as planned.** `6-7-languages` runs in one mode, Italian, and not in six: it is the
  check of the change from one language to the other. The other sections' files are walked in
  English at both widths and not in Italian or padded: in those languages every screen is
  looked at by `6-7-every-screen`, and each check's own steps by section 2 alone. Whether a
  whole section should also be walked in Italian is a question for step k8's levels.

### Part C. Levels

### Step k8 — The levels, the marks, the documents

- **Builds:** the levels of section 6 as the runner's arguments (`-- screen <name>`,
  `-- texts`, `-- english`, `-- release`, `-- --changed`), the table of screens as data that
  `check-walk.mjs` checks. The mark `[T]` in `docs/FRONTEND_WALK.md` for each check of section
  4.2 whose tests, read whole, prove it, with the document's table "The checks the tests prove"
  and its check in `check-walk.mjs` (section 5.4); the note lists those that did not pass.
- **Documents:** `docs/FRONTEND_WALK.md` (the row "What it is not", section 1 with the levels
  and the marks, section 7 as section 8 of this plan says); `docs/COMMANDS.md`;
  `docs/RUNBOOK.md` (the release's list); `CLAUDE.md`, `frontend/CLAUDE.md`,
  `.claude/rules/walk.md` (section 10); `docs/FRONTEND_ARCHITECTURE.md` section 8, where it
  points at the walk. `docs/FRONTEND_VIEW_PLAN.md` is a record and is not edited: the reversal
  of its decision 6 is said in `docs/FRONTEND_WALK.md` and here.
- **Check:** `--changed` asked for three commits of the history (one screen: step cal14's;
  the texts: a commit of the languages; the style sheet: the fix of `v2.4.0`) picks what
  section 6.1 says. **The release's walk whole, on a fresh stack and again after `verify` and a
  reset: every check yes**, check 230 aside. The times of the four levels in the note, in the
  place of the estimates of section 7.3.

**As done, step k8 (2026-12-01).** The one command takes the level as its argument, and
`frontend/tests/walk/levels.mjs` holds, as data, what each walks: the files with their modes
(`FILES`, moved out of `run.mjs`), the files of the sections that are each screen's
(`SCREENS`, thirteen screens) and the screens each file of `frontend/src/views`, `logic` and
`services` belongs to (`SOURCES`, 98 rows). `run.mjs` reads the arguments, says what it will
walk and walks it.

- **The arguments.** `-- screen <name> [<name>…]`, `-- texts`, `-- english`, `-- release`;
  `-- --changed` (the files changed since the last commit, the ones git does not know yet
  included), `-- --changed <commit>` and `-- --changed <a>..<b>`; `--plan` beside any of them
  prints the files and modes and walks nothing; `--file` and `--mail-off` as before. With no
  argument the command walks every file in every mode, as before. A change that asks for
  nothing ends at once and needs no stack. A walk shorter than the document prints its own
  checks alone.
- **The times, measured on this machine** (section 7.3): the release's walk
  **7 min 53 s** on a fresh stack and **7 min 10 s** after `verify` (61 runs, 520 lines yes);
  the whole English walk **6 min 29 s** (44 runs, 497 yes, section 6.6 left out); the texts'
  walk **1 min 27 s** (11 runs, 91 yes); a screen's walk **39 s** for "appointments" (4 runs,
  32 yes), **55 s** for "users" (6 runs, 56 yes, section 6.6 left out) and **1 min 59 s** for
  "week", the largest (12 runs, 163 yes). The look of every screen at 390 in three languages
  is 27 s of each screen's walk. A fresh stack took 44 s, the root `verify` 4 min 26 s.
- **The check, `--changed` on three commits of the history** (`--changed <commit>^..<commit>
  --plan`). One screen, `ab19f6e` (the way back from "Choose your password": the login's view
  and logic): the walk of "login", eight runs. The texts, `6015d2f` (the four Italian wordings
  of the release, the page's and the mails'): the texts' walk and the five sections that read
  a mail. The style sheet, `259e0d6` (the fix of `v2.4.0`): the whole English walk. **Step
  cal14's commit, which the plan named for "one screen", asks for the whole English walk and
  rightly so**: it changed `index.html`, `style.css` and the shell beside its screens. Of the
  last 150 commits that touched the page or `shared/`, fifteen ask for less than the whole
  English walk: a change that stays inside one screen is the rarer kind here.
- **The check, the release's walk whole:** on a fresh stack (`local:down`, `local:up`,
  `local:api`, `local:lambda`) **every check yes, 520 lines**, checks 230 and 230a alone not
  recorded (the deployed page's); then the root `verify` green; then the release's walk
  again, after its own reset, **every check yes, 520 lines**. `typecheck`, `lint` and
  `test:unit` green (the front end's 3 758 tests, 100 % of the lines).
- **One stall on the way, not the walk's.** The first `verify` after the first walk hung in
  the back end's journey `calendar-life`: the local API stopped answering a route, the stall
  of `sam local` that `docs/COMMANDS.md` section 3.3 describes. The API was the one section
  6.6 of the walk had started in the background, as it does at every release's walk. After a
  restart of `local:api` the same `verify` was green, that journey included. Once is not a
  pattern; if it comes back after a release's walk, the order "walk, restart `local:api`,
  `verify`" is the cure to write into `docs/RUNBOOK.md`.
- **The mark `[T]`: thirteen checks, of the twenty-seven of section 4.2.** Three readers, each
  with nine checks, read the body of every test named there against the check's text of
  `docs/FRONTEND_WALK.md` v28, split the check into the things it asks to see, and looked for
  another test where a named one proved less. **Marked: 36, 43, 44, 133, 134, 143, 150, 164,
  173, 217, 224, 234 and 247**, with 50 rows in the document's new section 9; for 36, 133,
  173, 224 and 247 the proof needed tests that section 4.2 did not name, which the rows hold.
- **Not marked, a step for others** (section 5.4, rule 5): **2** (check 3 signs out of the
  session it opens), **28** (check 29 closes its dialog and reads the sentence its setting
  causes), **175** (check 178 cancels its booking).
- **Not marked, a part no test proves.** **16**: that the appointment is there behind the
  open dialog after the refusal. **72**: the page's side of a waiting proposal replaced by a
  new one; the two page tests named are another case. **77**: the bar at the bottom, a look,
  and the panel collapsed and then opened empty on "Calendars". **89**: the hints on coming
  back to the screen, and the empty form at `#/password` reached from "Calendars". **98**: no
  journey has the Administrator still offered the slot at the hour the User is busy
  elsewhere, only a unit test of the back end; the third test named proves check 98a.
  **109 and 110**: no test runs the operator's command `npm run mail:daily` or reads the
  mailer's line in the terminal, and the daily files' column order and the backup's exact
  date are held by unit tests only. **145**: an empty date with a day on show, that the day
  stays, is proved for a past date alone. **174**: no journey has the Administrator refused
  for times that overlap in part across two slots. **185**: no test of the page draws a
  window or a slot at five past. **253**: a browser really offline is the browser's; the
  tests reject a mocked request.
- **What that means, said plainly.** Section 1 of this plan said "about thirty"; it is
  thirteen, and a person's walk by hand is shorter by thirteen checks, not thirty. Planning
  found the tests by their names; read whole, half of them prove a neighbouring case. For
  eight of the fourteen (16, 72, 77 but for its look, 89, 98, 145, 174, 185) a test of the
  page or one assertion of a journey would complete the proof: **a proposal for step k9**,
  beside the cases of section 4.3, by rule 4 of section 5.4. Nothing of it is built here.
- **The lint** (`scripts/check-walk.mjs`, rules in `scripts/walk-rules.mjs`, tested in
  `frontend/tests/unit/scripts/walk-rules.test.ts`): a check marked `[T]` with no row, a row
  whose check is not marked, a row whose file is gone, a row whose `it` is not in its file;
  a file of the walk not listed in `FILES` and a listed one that is gone; a screen that names
  no file of the walk; a file of `frontend/src/views`, `logic` or `services` with no row in
  `SOURCES`, a row with no file, a row with a screen there is not.
- **Not as planned.**
  - **A level walks whole files, never single checks, and a file walks its `[T]` checks.**
    Section 6.2 said "every check but the `[T]` ones". A check stands on the ones before it in
    its file, a marked check costs a second or two, and a file that skipped one would have to
    be proved green without it, mark by mark. The mark shortens a person's walk by hand, as
    decision D3 says; it buys the scripts nothing, and the documents say so.
  - **What a change's files ask for is walked together**, not only "the highest level":
    a change to a screen and to the texts walks that screen's sections and the texts' walk.
  - **The texts' walk holds no section but 2 and 6.7**: section 6.2 added "the sections of the
    screens whose texts changed" in Italian and padded; the files of the other sections walk
    in English only (step k7, and the Product Owner's decision after it), and they read the
    page's words by their key, so an English run of them proves nothing about a reworded
    text. The mails' texts add the five sections that read a mail, the assistant's texts the
    walk of "assistant", through `--changed`.
  - **The whole English walk is the release's walk less section 2 in Italian and section
    6.6**: it keeps section 6.7 as it is written, the look of every screen in the six modes
    included, since "the widths" of a change to the style sheet are seen there.
  - **`--changed` compares with the last commit by default**, since a step is committed at
    its end; "the commit before the step" is `-- --changed <commit>` when more than one
    commit is the change.
  - **The back end's files choose no walk**: whether a route's answer that a screen shows
    changed cannot be read from a file's name. The command says so when it meets one, and the
    screen is named by hand. The rest of `shared/src/` asks for the whole English walk.
  - **Added to the table of section 6.1**: section 4.1 is the screen "calendars"' too; a file
    of the walk that changes is walked itself, and what the files stand on (`support/`,
    `page/`, the runner, the reset) asks for the whole English walk; `detail`, `time.parts`
    and `times` belong to two screens each; section 6.6, which is "settings"' and "users"',
    is walked only with `--mail-off`, and the command says when it left it out.
- **Documents.** `docs/FRONTEND_WALK.md` v29 (the row "What it is not"; section 1, "Which
  walk for which change" and the mark `[T]`; section 7, a file opened in a real spreadsheet
  program; section 9, the checks the tests prove). `docs/COMMANDS.md` section 5.
  `docs/RUNBOOK.md` section 2, step 3 (the release's walk before `verify`), and a note in the
  record of `v4.0.0`. `docs/FRONTEND_ARCHITECTURE.md` v38 (section 8; decision 130
  rewritten). `README.md`, `docs/FOLDER_STRUCTURE.md`, `frontend/tests/walk/README.md`.
  `docs/FRONTEND_VIEW_PLAN.md` is a record and stays as it is.
- **The memory files.** Root `CLAUDE.md`, 199 lines as before: the line of the walk in "Where
  the truth lives", "the walk of the screens it changes" in "Working rhythm", one line for
  `-- --changed` among the everyday commands; to make room, the bullet of the calendar
  journeys lost "afterwards `seed:local` does nothing" and its pointer, both of which
  `docs/COMMANDS.md` section 5 says. `frontend/CLAUDE.md`: the paragraph "After a change to
  the view layer" and `levels.mjs` in the folder map. `.claude/rules/walk.md`: `levels.mjs`
  in the place of `run.mjs`, the rule of a new file's rows, and the rule of the mark `[T]`
  (section 5.4) as its own part. `.claude/rules/frontend-views.md`: the command. No section
  of these files was renamed or removed, so nobody that points at them had to change.

### Part D. Beside it

### Step k9 — The journeys' cases (decision D6)

- **Builds:** the cases of section 4.3 in the journeys of `backend/tests/integration/` (and
  the forgotten password in `frontend/tests/integration/`), with their pages under
  `docs/journeys/`. The checks that then have no browser part left take the mark `[T]` and
  their row, by the rule of section 5.4.
- **Check:** the journeys the step changes, run alone; their pages checked with the skill
  `explain-journey`.

**As done, step k9 (2026-12-01).** Every case of section 4.3 is in a journey, the forgotten
password has a journey of its own, and the tests of the page that the note of step k8 proposed
for checks 16, 72, 89, 98, 145, 174 and 185 are written, as the Product Owner asked with the
step. Eight more checks took the mark `[T]`: 16, 25, 30, 98, 104, 145, 174 and 185. Twenty-one
checks are marked. No file of `frontend/src`, `backend/src` or `shared/src` changed, and no
check of the walk was reworded.

- **The cases in `backend/tests/integration/calendar.test.ts`** (117 tests, 105 before; the
  file alone runs in about 20 seconds):

  | Checks | The case | The block, and the test |
  |---|---|---|
  | 25, 27, 30 | A User's own change refused: `user_busy` onto an hour the Administrator booked for them, `booking_notice_too_short`, the limit | `change (route 20)`: "dave’s own change is refused as a booking would be: …" |
  | 26, 104 | No slot under the notice, none past the horizon, the Administrator offered them all | `booking (route 17)`: "what the view offers follows the settings: …" |
  | 104 | The horizon is each calendar's own: 7 days in the first take alice's slots there and leave the second's | the block of the two calendars, its second test, whose name gained that sentence |
  | 29 | "Until when" follows the cancellation notice, and the note's route still answers | `listing, note and cancel`: "until when dave may cancel follows the setting: …" |
  | 137 | A pattern that ends at 24:00, created, changed to it, stored, listed and in the view | `weekly patterns (routes 7–10)`: "a pattern may end at 24:00: …" |
  | 139 | A pattern's hours changed, and the pattern deleted, each refused for an appointment in the way | `booking (route 17)`: "the pattern’s hours changed to start at 10:00, and the pattern deleted, …" |
  | 153 | The day's own hours saved shorter, the return to the weekly patterns and the deletion of an extra window, each refused, then accepted once the appointments are cancelled | a block of its own, `an appointment in the way of a change to one date (AC-25 on the other routes of a date)`, six tests, with the throw-away User `way-alice` |
  | 174, 187 | The Administrator refused as a User is: `user_busy` over a part of the User's own hour, `outside_availability` before, across the end of and outside the window | `booking (route 17)`: "the Administrator is refused too: …" |
  | 185 | The Administrator's view of the window at five past the hour | `AC-45`, which now asks both the User and the Administrator, and whose name says so |

  The three new tests of the block of the booking stand after its sixteenth and before its
  last, which counts one event a booking: they book nothing.
- **Check 98** in `backend/tests/integration/two-administrators.test.ts`, its test 5: the
  Administrator's view of the hour a User is busy in the other calendar still offers that
  hour. The test's name says so.
- **Checks 4b and 4c**: `frontend/tests/integration/forgot-password.test.ts`, new, six tests
  against the local Cognito with the throw-away account `fe-forgot`: an address with no
  account answered as one that has it, a wrong code, a password the rule refuses not sent,
  the right code, the new password signing in and the old one not, the code spent.
  **It reads the code where the walk reads it**, with `confirmationCodeOf` of
  `frontend/tests/walk/support/stack.ts`: the emulator sends no mail and keeps the code in
  its data file, so a journey imports a helper of the walk, which the plan did not foresee.
  The other way round, a second copy of the reader, was worse.
- **The tests of the page**, 3764 unit tests in the front end (3757 before), coverage as before:
  - `shell.test.ts`: a booking refused `user_busy` by an appointment the page did not have,
    with the week read again behind the open dialog (16); an empty date and a date before
    today with a day on show (145); the form of the password empty again after the week, and
    at `#/password` outside a calendar (89); the Administrator's week with a window at five
    past the hour (185, and the page's side of 98);
  - `assistant.screen.test.ts` and `assistant.view.test.ts`: a message while a proposal waits
    answered with a new proposal (72).
- **The marks.** Three readers again, each given the checks' text, the rule and the tests,
  and asked to refuse in doubt.

  | Check | Mark | Why |
  |---|---|---|
  | 16, 25, 30, 98, 145, 185 | Yes | Every thing asked is proved, the page's side and the server's |
  | 104 | Yes | The reader refused it for one thing, that the other calendar's week stays as it was; the case of the two calendars above was added for it |
  | 174 | Yes | The journey is the walk's very case. The sentence and the open dialog are proved by tests of the neighbouring cases on the same path, with no single test of the page for the Administrator's refusal: the weakest of the eight |
  | 26 | No | It leaves the notice at 720 hours, and check 27 puts it back: marked, a person who skipped 27 too would walk on with it. As 175 and 178 in step k8 |
  | 27 | No | Its first step undoes what check 26 left |
  | 72 | No | Its proof is whole, but its two messages are counted by checks 73 to 76 ("2 messages left today" to the limit) |
  | 89 | No | Its proof is whole, but it signs in and leaves the form that check 90 types into, as check 2 does for check 3 |
  | 29, 139, 153 | No | Each makes or undoes what a later check needs; the journeys now hold their server's side |
  | 137, 187, 4b, 4c | No | Each keeps a part for the browser: the keyboard, the dialog, the screen of the sign-in |

  Checks 26 and 27, 72 and 89 could take the mark if the walk's text moved a step from one
  check to the next (the value put back inside 26, the sign-in inside 90, the count of 73 to
  76 not resting on 72). That rewords checks and their files, and was not done here.
- **Not asked for and not done:** check 77, which the note of step k8 named with the others
  and the Product Owner's list left out.
- **The pages**, written and checked with the skill `explain-journey`: new
  `docs/journeys/backend/calendar-in-the-way.md` and `docs/journeys/frontend/forgot-password.md`;
  refreshed `backend/calendar-booking.md` (tests 17 to 19 new, the last now test 20),
  `backend/calendar-time-step.md`, `backend/calendar-two-calendars.md`,
  `backend/two-administrators.md`; `docs/journeys/README.md` and the people of
  `docs/journeys/concepts.md`. The blocks of the weekly patterns, of the listing and of the
  change have no page yet (`docs/journeys/PLAN.md`), so their new tests have none either.
- **Documents.** `docs/FRONTEND_WALK.md` v30 (the eight marks, their rows in section 9).
  `docs/FRONTEND_SERVICES.md` v23 (section 14.15, the journey of the forgotten password).
  `docs/COMMANDS.md` section 4, `docs/FOLDER_STRUCTURE.md` and `frontend/CLAUDE.md`: the new
  file among the page's journeys.
- **The check.** `npm run typecheck`, `npm run lint` and `npm run test:unit` green at the
  root. Run alone and green: `backend/tests/integration/calendar.test.ts` (117),
  `backend/tests/integration/two-administrators.test.ts` (10),
  `frontend/tests/integration/forgot-password.test.ts` (6). The walk was not run: no file of
  the page and none of the walk changed. The local tables were put back with
  `npm run walk:reset -w frontend` after the calendar's journeys emptied them.

---

## 10. The changes to `CLAUDE.md`, the packages' and `.claude/rules/`

Within "Changing these files" of the root `CLAUDE.md`: a fact has one home, the root file stays
under 200 lines, nothing is said twice.

- **Root `CLAUDE.md`** (steps k2 and k8), no line added in all:
  - "Where the truth lives", the line of `docs/FRONTEND_WALK.md`: "every screen walked in a
    browser, by hand or by `npm run walk -w frontend`; which walk for which change is its
    section 1".
  - "Working rhythm": "a look at the screens it changes" becomes "the walk of the screens it
    changes (`npm run walk -w frontend -- --changed`)".
  - "Everyday commands": one line for the walk. To make room, the bullet "The back end's
    calendar journeys empty the local `calendar` table first…" loses its last sentence (the
    restart before a walk), which is no longer true: the reset replaces it, and
    `docs/COMMANDS.md` says how.
- **`frontend/CLAUDE.md`**: the paragraph "After a change to the view layer…" says: walk the
  screens it changes with the command; when a screen changes what a check says, the check and
  its script change in the same commit. The folder map gains `tests/walk/` in one line; "Tests"
  gains the project `walk` in one bullet.
- **`.claude/rules/walk.md`**, new, with `paths:` `frontend/tests/walk/**` and
  `docs/FRONTEND_WALK.md`: the rules of section 5.2 and 5.3 as instructions that can be checked
  (one `it` a check, named by its number; no selector, sleep or swallowed wait in a section's
  file; a `[K]` check holds no click; the words from the texts; the reset first), and the rule
  of the mark `[T]` (section 5.4). They are the
  home of these rules; `frontend/CLAUDE.md` points at the file and does not repeat them.
- **`.claude/rules/frontend-views.md`**: its line that sends what a view's test cannot prove
  to the walk stays, and names the command.
- The step that changes them runs
  `grep -rn "CLAUDE.md" README.md docs .claude scripts frontend/scripts eslint.config.js` for
  whoever points at a changed section, and says in its report what moved where.

---

## 11. Out of this plan

- The walk as part of `verify` or of the deploy gate (section 5.1).
- A second stack on one machine (decision D7).
- A fixed clock in the back end (section 7.2).
- Pictures of the screens compared with kept ones: the scripts measure (a box inside its
  dialog, a width, a scroll) and do not compare images; kept images would fail at every change
  of a word.
- The walk at the deployed page, which stays a person's, by `docs/RUNBOOK.md`.
- Any change to a screen. What a rewritten check finds is reported and decided apart.
