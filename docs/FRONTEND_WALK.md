# Front end — The walk

| | |
|---|---|
| Status | v19 (2026-11-29, `docs/MULTI_CALENDAR_PLAN.md` step cal15): **the walk as a super-user**. Section 20 new, checks 257 to 274: "All calendars", a calendar created, its Administrator's invitation sent again, renamed in both places, entered, deleted with its name typed and gone, its last mail, the assistant's panel outside a calendar; check 241 in line (the panel is on "Calendars"). v18 (2026-11-29, `docs/MULTI_CALENDAR_PLAN.md` step cal14): **the person's screens**. The users' checks 53 to 65 rewritten for the invitation by address, the states, "Send again" and "Remove"; section 12 rewritten as "My details" and "Your details", checks 171 to 184; checks 217 to 219 in line; section 19 new, "Calendars" and the week across calendars, checks 241 to 256. The other sections still speak of usernames and of the addresses before a calendar was in them: the whole walk is rewritten at the plan's step cal16. v17 (2026-11-28, `docs/MULTILANGUAGE_PLAN.md` phase B item 7): section 18 walked whole in Italian at both widths, with checks 179, 182, 183 and 219, and an English look at every screen at 1280 × 800; checks 235 and 238 corrected; its three findings fixed after it (its change log). v16 (2026-11-27, `docs/MULTILANGUAGE_PLAN.md` phase B item 5): the languages are section 18, checks 220 to 240; checks 179, 182, 183 and 219 in line. v15 (2026-11-25, `docs/EMAIL_PLAN.md` step m8): a new User is invited, checks 56 to 60 rewritten, and section 17, checks 217 to 219. v14 (2026-11-25, `docs/EMAIL_PLAN.md` step m7): "Choose your password", the first sign-in with a temporary password, is section 16, checks 207 to 216. v13 (2026-11-25, `docs/EMAIL_PLAN.md` step m6): a mail asked for through the assistant's panel is section 15, checks 203 to 206. v12 (2026-11-25, `docs/EMAIL_PLAN.md` step m5): the settings' "Daily e-mail" is section 14, checks 195 to 202. v11 (2026-11-25, `docs/EMAIL_PLAN.md` steps m3 and m4): the week's "E-mail…" dialog is section 13, checks 185 to 194; section 1 says what it needs. v10 (2026-11-25, `docs/EMAIL_PLAN.md` step m2): the four facts of a person and "My details" are section 12, checks 171 to 184; checks 3, 40, 53 and section 1 in line. v9 (2026-11-25, `docs/WINDOW_HOURS_PLAN.md` step w5): the walk kept to the change before the release of `v2.5.0`, 28 checks, every one yes after a fix found by check 167, which now says "10:10 alice"; still 170 checks. v8 (2026-11-25, `docs/WINDOW_HOURS_PLAN.md` step w4): the end of a window chosen as an hour; checks 73, 86, 87, 157 to 168 and 170 rewritten, the last on a Sunday pattern 08:05–12:05; still 170 checks. v7 (2026-11-25, `docs/SLOT_STEP_PLAN.md` step s6): walked whole at 1280 × 800 and at 390 × 844 in headless Chromium against the local stack, every check yes after one fix of the style sheet (its change log); checks 102 and 169 corrected. v6 (2026-11-25, `docs/SLOT_STEP_PLAN.md` steps s4 and s5): times on 5-minute steps are section 11, checks 157 to 170, looked at against the local stack that day (its change log); checks 42, 43, 45, 76 and 86 in line. v5 (2026-11-24, `docs/CAPACITY_PLAN.md` step u5): the capacity of a type is section 10, checks 134 to 156, walked against the local stack that day at both widths (its change log); checks 12, 41, 66 and 70 in line. v4 (2026-11-23, `docs/CHANGE_PASSWORD_PLAN.md` step p3): the password screen is section 9, walked against the local stack that day (its change log). v3 (2026-11-22, `docs/CONVERSATIONAL_PLAN.md` step c13, brief `prompts/a15-step-c13-implementation.md`): the assistant's panel is part of the walk. Run whole on that day in headless Chromium 156, at a desktop width and at a phone width, on a fresh, seeded local stack with the fake Claude: every check answered yes at both. v1 (2026-11-20, `docs/FRONTEND_VIEW_PLAN.md` step 69) was run the same way in Chromium 159 |
| What it is | One list of checks that walks every screen of the front end and the assistant's panel in a browser, as a User, as the Administrator and as a super-user, against the local stack. **The check to repeat after a later change to the view layer** |
| What it is not | A source of truth, and not an automated test. On any conflict `docs/FRONTEND_ARCHITECTURE.md` and the tests win, and this page is fixed. No end-to-end test tool is in the repository (`docs/FRONTEND_VIEW_PLAN.md` section 8, decision 6): a person follows the list by hand, or drives a browser with a script kept outside the repository |
| Made from | The browser checks of `docs/FRONTEND_VIEW_PLAN.md` steps 60 to 68, of `docs/CONVERSATIONAL_PLAN.md` step c12 and of `docs/CAPACITY_PLAN.md` step u5, in the order a person would follow, and `docs/SHARED_CALENDAR_SPEC.md` section 16.8 |

### Change log

| Version | Date | Change |
|---|---|---|
| v1 | 2026-11-20 | First version: 102 checks. |
| v2 | 2026-11-21 | `docs/FRONTEND_DEPLOY_PLAN.md` step 71: "Sign out" also tells Cognito. Check 4 now looks at that request too (mark `[N]`); 102 checks still. Check 4 was done in that step's browser check, by a script; the walk was not run again in full. |
| v2, note | 2026-11-21 | `docs/FRONTEND_DEPLOY_PLAN.md` step 73: section 1 says where the walk stands at the deployed page. No check changed. |
| v3 | 2026-11-22 | **The assistant's panel**: section 6, checks 103 to 122, against the fake Claude, with what they need and leave in section 1; the short list for the real model and what a screen reader says of the panel, not yet listened to, in section 7; the row of step c12 in section 8. No earlier check changed its number. Two lines corrected by the run: check 5 (on a Sunday the week of today has no window and its legend is empty) and check 90 (saving a day is one write, followed by a read of the date). 122 checks. |
| v4 | 2026-11-23 | `docs/CHANGE_PASSWORD_PLAN.md` step p3: **the password screen**, section 9, checks 123 to 133, as `alice` and as `admin`, with what they need and leave in its opening; it is walked last, after section 6, since it changes both local passwords, and puts them back itself. Checks 3 and 40: "Password" is last in each role's navigation. The row of step p3 in section 8. No earlier check changed its number. 133 checks. |
| v3, note | 2026-11-23 | The branch `deploy-frontend` merged into `main`: the panel's version, first numbered v2, is v3, after the sign-out's v2. Walked on the merged page that day by a script in headless Chromium, at a desktop and a phone width, against the local stack with the fake Claude, as `alice`: checks 3, 4 (one `RevokeToken`, answered 200) and 103 to 105, then "Sign out" while the panel waited for an answer (the login at once, the panel gone, no `continue` sent after it, the conversation read again at the next sign-in); all yes. The console held `zod`'s `eval` probe only. The rest of the walk was not run again. |
| v5 | 2026-11-24 | `docs/CAPACITY_PLAN.md` step u5: **the capacity of a type**, section 10, checks 134 to 156, with what they need and leave in its opening; the row of step u5 in section 8. Check 12: the Administrator's booking for `alice` makes `alice`'s attempt a `user_busy`, whose sentence it quotes. Check 41: the tab "Full" beside an appointment. Checks 66 and 70: "Edit" in the place of "Rename", and the capacity. Walked that day by a script in headless Chromium (Playwright 1.62), at 1280 × 800 and at 390 × 844, on a fresh, seeded local stack, as `admin`, `alice` and three Users of the run: every check of section 10 answered yes at both widths, and check 12 as written; at check 140 the tab "1 left" was seen on top and within reach, not pressed, and check 150 was seen on the screenshots, its tabs not pressed. The console held the known report of `zod` and the browser's own line for each answer 409 of checks 144, 145, 146 and 152. The rest of the walk was not run again. 156 checks. |
| v6 | 2026-11-25 | `docs/SLOT_STEP_PLAN.md` steps s4 and s5: **times on 5-minute steps**, section 11, checks 157 to 170, with what they need and leave in its opening; the row of steps s4 and s5 in section 8. Checks 42, 43 and 45: each time an hour and a minute, the custom times on 5-minute steps. Check 76: the hour 24 with only 00. Check 86: a start chosen sets the end. Looked at that day in Chrome against the local stack after `seed:local`, as `admin` and `alice`, at 1280 wide: checks 157 to 168 answered yes, 163 to 168 on the Sundays 29 November and 6 December 2026; not done in the browser: the end's hour 23 of check 159 (a unit test of the views holds it) and the cancelling of check 164. The browser's window could not be made narrower, so check 169 was looked at with the page's body held to 390 pixels and the style sheet's phone rules applied by a script: the forms' two lists fit two to a row, the dialogs at 358 pixels hold their four lists, nothing scrolls sideways; a real phone width is still to be seen. Check 170 was not done: the pattern and the appointments stay in the local stack until it is restarted. The rest of the walk was not run again. 170 checks. |
| v7 | 2026-11-25 | `docs/SLOT_STEP_PLAN.md` step s6, the full regression before the release of `v2.4.0`. **Walked whole** by a script kept outside the repository, in headless Chromium 151 (Playwright 1.62), on a fresh, seeded local stack with the fake Claude, as `alice`, `admin` and the Users of each run: at 1280 × 800 every check yes; at 390 × 844 every check yes, the `[=]` checks and check 109 left out as the marks allow, check 164 yes when section 11 was walked again (the first pass read the week before it was drawn again). The `[S]` checks ended the session with Playwright's clock. **Found at 390 × 844, a defect, fixed:** in the box "This day only" the four lists of the times were 47 pixels wide and showed "0" for "09"; `frontend/style.css` gives the fields of a date's window at least 9rem, the type taking a row of its own on a phone (76 pixels a list). After the fix, sections 4 and 11 were walked again at both widths: every check yes, check 41 aside at the phone width, where a User left by the first of those two partial runs stood in the week (a script's leftover; check 41 was yes in the whole run). **Checks corrected:** 102, which now cancels `walk-<tag> listed` (left booked by check 33, it took next week's Wednesday 10:00 from a run at the other width), and 169, which asks that each list show its whole value. After each run the stack held the seed's data only. 170 checks. |
| v8 | 2026-11-25 | `docs/WINDOW_HOURS_PLAN.md` step w4: **the end of a window chosen as an hour** (`docs/SHARED_CALENDAR_SPEC.md` decision D33; `docs/FRONTEND_ARCHITECTURE.md` section 11, decisions 201 and 202). Section 11 rewritten, the numbers kept: 157 says the end's minute is the start's, shown and not a choice; 158 and 159 the end's lists after the start's hour and minute, and the start's hour 23; 160 to 168 and 170 on a Sunday pattern 08:05–12:05, whose slots are 08:05, 09:05, 10:05 and 11:05, and 168 gains `alice` booking 11:05, the one slot left free. Check 87: 12:00 to 14:00, which still overlaps. Checks 73 and 86 no longer ask for an end not later than the start, which the lists cannot hold. The row of step w4 in section 8. No check added: 170 checks. Looked at in Chrome at 1280 × 800 against a fresh, seeded local stack, as `admin` and `alice`: 158, 159, 160, 163 and 168 yes; 168 without the five appointments of check 166, so `alice` saw the four slots and booked 11:05; the pattern and that booking removed afterwards. |
| v9 | 2026-11-25 | `docs/WINDOW_HOURS_PLAN.md` step w5, part C: **the walk kept to the change**, by a script kept outside the repository, in headless Chromium 151 (Playwright), on a fresh, seeded local stack with the fake Claude, as `alice` and `admin`. At 1280 × 800: 9, 42, 43, 45, 71, 73, 74, 76, 83, 85, 86, 87, 90, 91, 157 to 168 and 170, with check 166 done in full, so that 168 was walked as written; at 390 × 844, in a viewport that wide, 169. **Check 167 said no**: the 5-minute block at half the width beside 10:15–11:05 showed "10:10–" alone, its end and "alice" cut, as the screenshots of the run of `v2.4.0` show too, which marked it yes without looking at the words. Fixed in the same step (`docs/FRONTEND_ARCHITECTURE.md` section 11, decision 203): such a block says "10:10 alice"; check 167 rewritten to say so, and walked again: yes. The other 27 yes on the first run. Sections 3 and 4 ran whole in the same script, their other checks yes too. Not walked, as `docs/WINDOW_HOURS_PLAN.md` step w5 says: sections 2, 3 (but 9), 5 to 10 and the rest of 4, which hold no window form, no date and no book dialog. Seen beside it, not a check: at 1280 wide the half-width 10:15–11:05 wraps onto three lines and the foot of "alice" is cut by a pixel or two. |
| v10 | 2026-11-25 | `docs/EMAIL_PLAN.md` step m2: **the four facts of a person**, section 12, checks 171 to 184: the users screen's form and its refusals, a row's name and e-mail, the Edit dialog, "My details" for both roles; the facts every user of the walk is given (section 1); checks 3 and 40 (the navigation's "My details") and 53 (a row) in line; the row of step m2 in section 8. Walked on the local stack that day at a desktop width: 157, 158, 160, 161, 163, 165, 166 as `admin` and 169 as `alice`; 159, 162, 164, 167, 168 and 170 not yet. |
| v11 | 2026-11-25 | `docs/EMAIL_PLAN.md` steps m3 and m4: **the mail of two dates**, section 13, checks 185 to 194: the week's "E-mail…" dialog for both roles, a refused range, the address masked, the mail and its file at the fake mail, the limit of five a day, the phone width; section 1 gains `local:lambda` and the fake mail; the row of m4 in section 8. Section 12's checks 173, 176, 178, 181, 182 and 184 walked that day (168 at 606 px, the narrowest the browser of the walk allowed). |
| v12 | 2026-11-25 | `docs/EMAIL_PLAN.md` step m5: **the daily e-mail**, section 14, checks 195 to 202: the settings' part "Daily e-mail", a save, a refused hour, the daily mail started by hand and its two files at the fake mail, "E-mail is not available yet." with the stage off, the phone width; the row of m5 in section 8. |
| v13 | 2026-11-25 | `docs/EMAIL_PLAN.md` step m6: **a mail through the assistant**, section 15, checks 203 to 206: the panel's proposal with the dates and the masked address, Confirm and the mail at the fake mail, Don't, against the fake Claude. No screen of the page changed. |
| v14 | 2026-11-25 | `docs/EMAIL_PLAN.md` step m7: **the first sign-in with a temporary password**, section 16, checks 207 to 216: an account made by `npm run test-user -w backend -- local`, "Choose your password" in the login's place, its hints, a too-weak password, Cancel, a good one signing in, the temporary password refused afterwards and the new one accepted, the phone width. The end of Cognito's 3 minutes cannot be walked locally (cognito-local never ends a challenge): check 216 is for the deployed page. No other check changed. |
| v15 | 2026-11-25 | `docs/EMAIL_PLAN.md` step m8: **the invitation**. Creating a User shows no password: checks 56 to 60 are the last look before sending, the answer "An invitation was sent to …", the state `invited` then `active` in the list, the first sign-in with the temporary password cognito-local prints, and "Resend invitation". Section 1 says how a User of the walk gets its first password; check 61 and the note on other browsers in section 7 in line; section 17, checks 217 to 219: "E-mail is not available yet." and the phone width; the row of m8 in section 8. |
| v15, note | 2026-11-25 | The branch `slot-5min` merged into `main`, where the e-mail work had been written at the same time. Its versions v6 to v9 and section 11, checks 157 to 170, are released (tags `v2.4.0` and `v2.5.0`) and keep their numbers; the e-mail's versions, first numbered v6 to v11, are v10 to v15, its sections 11 to 16 are 12 to 17 and its checks 157 to 205 are 171 to 219; every reference to them was changed with them. Section 8 holds the rows of both. 219 checks. No other text changed. |
| v16 | 2026-11-27 | `docs/MULTILANGUAGE_PLAN.md` phase B item 5: **the languages**, section 18, checks 220 to 240, with what they need and leave in its opening: the sign-in screen's list of languages, the page filled again with what was typed kept, the browser's memory and its own language; the account's language at sign-in and the first sign-in's write; "Language" in "My details" for both roles, the frame entered again at `#/me`, a failure; every screen in Italian at both widths, the dates, the legend, the tight places; `?padded`; the assistant's panel in Italian and a German first message; the mails and the Excel files in Italian. Checks 179 and 183: the list "Language" in "My details". Checks 182 and 219: a row's buttons stay together at its right end, on a line of their own when the row is narrow. Section 7 gains a screen reader in Italian, an Italian reader, and a German first message to the real Claude; the row of steps l4, l5 and l8 in section 8. Not yet walked. 240 checks. |
| v17 | 2026-11-28 | `docs/MULTILANGUAGE_PLAN.md` phase B item 7, the full regression before the release of the languages, with the brief `prompts/lang-l05-full-regression.md`; the extent decided by the Product Owner: section 18 whole, checks 179, 182, 183 and 219, an English look at every screen and dialog at 1280, not the behaviour checks of sections 2 to 17. On a fresh, seeded local stack with the fake Claude and the fake mail, as `alice`, `admin` and the Users of each run. **At 390 × 844** (tag `l5n`), by a script kept outside the repository, in headless Chromium 156 (Playwright 1.64.1): checks 220 to 240 yes, 223 by the script (an Italian browser gets Italian, a German one English), 228 and 234 with the browser really offline; 179, 182, 183 and 219 yes. **At 1280 × 800** (tag `l5w`), in Chrome, whose window gives the page 1280 × 623: 220 to 222 and 224 to 240 yes, 223 left out (`[=]`, it needs the browser's own settings); 228 and 234 with the page's requests made to fail by a script, since Chrome's Offline switch cannot be pressed from the extension; 179, 182, 183 and 219 yes; every screen and dialog in English, both roles, "Choose your password" included: nothing cut, nothing scrolling sideways. The console held `zod`'s known report only. After each run the stack held the seed's data only, both accounts and the sign-in screen in English. **Checks corrected:** 235 (each account put back to English first, since `?padded` pads the account's language) and 238 (the mail's subject carries the year). **Found, left to the Product Owner, not fixed:** (1) in padded Italian at 390, the row of an invited User in "Utenti" runs off the screen and the page scrolls sideways, and the panel's "Chiudi" and "Invia" are cut (padded English at 390 has neither); (2) at 1280, in both languages, the row of an invited User puts its three buttons together on a line of their own, where check 233 asks a row on one line (active rows are); (3) at 390, after the frame is drawn again at `#/me`, the active link can stand half outside the navigation strip, which scrolls in its own box. 240 checks. |
| v17, note | 2026-11-28 | The three findings of v17 fixed on the Product Owner's decision (`docs/FRONTEND_ARCHITECTURE.md` v33): a users row's buttons wrap among themselves, at its right end, when even a line of their own is too narrow, and the list is 60rem wide; the open panel's heading wraps and its column keeps to the window; the link of the screen on show is brought within the navigation's strip. Measured that day by a script kept outside the repository, in headless Chromium 156, as `admin` with an invited User of the run (deleted afterwards), in English and in Italian, plain and `?padded`: at 390 × 800, nothing cut, nothing scrolling sideways, the active link inside the strip after the frame was entered again at `#/me`; at 1280 × 800, plain English and Italian, every row on one line with its buttons, the invited User's included (check 233 as written); padded, the invited row's buttons go to a line of their own, which check 235 allows. No check changed. |
| v18 | 2026-11-29 | `docs/MULTI_CALENDAR_PLAN.md` step cal14. **The users** (checks 53 to 65): one field, the address; the last look, "Confirm" and the answer; a row's state, "invited", "accepted" or "declined"; "Send again"; "Remove" with its two questions. **Section 12** is "My details" for every person, with "Edit", in a calendar and outside, and "Your details" at the first sign-in (checks 171 to 184). **Section 19**, new: "Calendars" (the invitations accepted and declined, the calendars opened and left, the account ended with its last calendar) and the week's "you have another appointment" and "Former user" (checks 241 to 256). Looked at in a browser at a desktop width and at a phone's, in English, in Italian and in the padded test language; one finding, the header of a calendar at a phone's width, crowded on one row, fixed after it: two rows (check 256). The sections not named here were not touched. |
| v19 | 2026-11-29 | `docs/MULTI_CALENDAR_PLAN.md` step cal15. **Section 20**, new, the walk as a super-user (checks 257 to 274): the sign-in and the list of every calendar; "New calendar" with its refusals, its last look and its answer, which stands without the dialog's title; "Send again"; "Rename" in the list and in the settings' "Calendar name", by the super-user and by the calendar's Administrator; a calendar entered, with "Super-user" in the header and the Administrator's six screens; "Delete" with a wrong name, the right one, "being deleted" with "Delete again", the calendar gone and its last mail in the fake mail; the assistant's panel on "Calendars"; Italian, the padded language and the phone's width. Section 1 names the super-user's account. Check 241: the assistant's bar is on "Calendars". Check 57: the invitation's answer stands without the dialog's title. Check 256: at a phone's width the header has two rows outside a calendar too, so that a long address is never broken in the middle. 274 checks. |

---

## 1. Before the walk

**What it needs.**

- A local stack, fresh: `npm run local:down -w backend`, `npm run local:up -w backend`, in a
  Codespace the iptables rule of `docs/COMMANDS.md` section 3.3, then `npm run local:api -w backend`.
- The seed: `npm run seed:local -w frontend`, once, **on a stack on which the back end's
  calendar journeys have not run**: they empty the local `calendar` table and leave data of
  their own in it, a type "Studio" among them, after which the seed does nothing. So the root
  `npm run verify` and the walk need a restart of the stack between them. It gives the types "Studio" and "Piscina",
  eight weekly patterns (Studio 09:00 to 13:00 from Monday to Friday, Piscina 15:00 to 18:00 on
  Tuesday and Thursday and 10:00 to 12:00 on Saturday) and a few appointments of `alice`.
- The page: `npm run dev -w frontend`, on http://localhost:5173.
- The two local accounts of `CLAUDE.md`: `alice`, a User, and `admin`, the Administrator. For
  section 20, the seeded super-user, `superuser@example.com` (`docs/COMMANDS.md` section 3).
- **A second window**, for the checks marked `[2]`: a private window of the browser, signed in as
  the other person. A second tab of the same window works too; a reload of the first page does
  not, since it signs out.
- **A tag for the run**, a few lowercase letters and digits (say `w7`). Every name and every
  note the walk writes carries it (`walk-w7`), so that what one run made can be told from the
  seed's and from another run's.
- **The four facts of every user the walk creates**: first name `Walk`, last name the user's
  name after `walk-` (`w7-b`), e-mail `<the username>@example.com`, postal address
  `Via di Prova 1` on one line and `00100 Roma` on a second. "Create user" without them is
  refused (check 54).
- **For the assistant's panel (section 6): the fake Claude**, which is what `local:up` wires
  when no `ANTHROPIC_API_KEY` is given (`docs/COMMANDS.md` section 3.4), and the local limit of
  10 messages a person a day. Section 6 is never walked with the real Claude wired: its
  sentences mean something to the fake only. What is done with the real one is in section 7.
- **For the mail (sections 13 and 14) and for the deletion of a calendar (section 20): `npm run local:lambda -w backend`**, a third terminal beside
  `local:api` and `dev`, which runs the mailer, and the fake mail of `local:up` at
  http://localhost:8025, which keeps what it sends (`docs/COMMANDS.md` section 3.5). A program
  that opens an `.xlsx` file. Each account may ask for five mails a local day; a fresh stack
  starts them again.
- **Two dates.** *The walk's date*: the first Wednesday that is at least 35 days after today
  (the seed gives it Studio 09:00 to 13:00, and a booking so far ahead is still allowed). *Next
  week*: the week after the one of today, where the seed leaves free slots on every weekday.
- **Three more dates, for section 6.** *The three early days*: the 25th, the 26th and the 27th
  day from today, on which the fake's sentences read and book at 05:00.

**A User the walk creates** gets no password on the page: the page sends an invitation. On the
local stack cognito-local mails nothing and prints the temporary password in its log, in a box
"Confirmation Code Delivery", on the line "Code" (6 characters, `docs/COMMANDS.md` section
3.1): `docker logs shared-calendar-cognito-1 2>&1 | grep -A6 'Confirmation Code' | tail -7`
shows the last one. The first sign-in with it asks for a password of the User's own
(section 16): the walk's is `Walk-<tag>-User-2?`.

**Before section 6**, as `admin`, after check 102:

- in "Availability" create the type `walk-<tag> early` and, in "A single date", show each of
  the three early days and add the extra window 05:00 to 07:00 of that type;
- in "Users" create `walk-<tag>-a` and sign it in once, choosing its password (below): the
  section is walked as this User,
  **so that `alice` keeps her day's messages**;
- the section sends **exactly ten messages** as that User, the ten of a day: one each at checks
  105, 106, 107, 111, 114, 116, 118 and 119 and two at check 115. The tenth is the one that
  meets the limit at check 119, so a message more on the way brings check 119 early and leaves
  the checks after it undone: start again with another User (`walk-<tag>-a2`). A run at the
  other width is a run of its own, with its own tag and so its own User. `admin` sends one
  message, at check 121.

**At the deployed page.** The walk is written for the local stack, and has been run in full
there only. The page deployed on 2026-11-21 is the same page; a part of the checks was done at
it that day, at a desktop width, with data made by hand through the page (the seed refuses any
address but the laptop's, on purpose). What was done, and the rest of the walk with the phone
width, still to do there, are in `docs/RUNBOOK.md` section 5.5.

**What it changes, and what it leaves.**

- It changes **none of the seed's** types, patterns or appointments: it books, moves and cancels
  appointments of its own, and creates and deletes a type, patterns, a date's windows and users
  of its own.
- It writes the settings back as it found them (note the four values before check 20). Check
  121 changes "Booking horizon" through the assistant and puts it back in the form.
- Section 6 removes its type, its three windows and its User at check 122. What stays of it: in
  the `calendar` table the appointment of check 113, cancelled with its User; in the
  `assistant` table the conversations and the day's count of a User that no longer exists,
  which nobody reads, and one message less in `admin`'s day.
- **What stays in the local table as history**: the appointments the walk cancelled or moved,
  their events, and the deleted-user markers of the users it deleted. Appointments cannot be
  deleted through the API.
- If a run is cut short: sign in as `admin` and remove what carries the run's tag, in this
  order: the appointments (cancel them in the week), the windows of the walk's date ("Back to the
  weekly patterns", the extra windows), the patterns of the type `walk-<tag>`, the type, the
  users `walk-<tag>…` (deleting `walk-<tag>-a` cancels its appointment of an early day), the
  extra windows of the three early days, the type `walk-<tag> early`; then put the settings
  back.

**How to read a check.** Each check is one thing to do and what must be seen: answer "yes" or
"no". The marks:

| Mark | Meaning |
|---|---|
| `[K]` | At a desktop width, done **by keyboard only**: Tab and Shift+Tab to reach, Enter or the space bar to press, Escape, the arrow keys or typing to choose in a list, typing in a field. Between them the marked checks reach every action of every screen |
| `[=]` | The width of the window cannot change the answer: the phone run may skip it |
| `[2]` | Needs the second window |
| `[N]` | What must be seen includes the requests the page makes: look in the Network panel of the browser's tools |
| `[S]` | A person cannot do it (a modal dialog keeps "Sign out" out of reach): only a script can, standing for a session that ends by itself. By hand, skip it |

"Offline" means the browser's own switch (the Network panel's "Offline"), which stands for a
server that cannot be reached; "online" puts it back.

**At every screen, at both widths**: the page never scrolls sideways (at a phone width the days
of the week scroll sideways inside their own box, the page does not), and every button and
field is inside the window. **At the end**: the browser's console shows no error and no report
of the Content-Security-Policy other than the known one of `zod`
(`docs/FRONTEND_ARCHITECTURE.md` section 10, open point O5).

The widths: 1280 × 800 for the desktop, 390 × 844 for the phone.

---

## 2. The login

1. `[K]` Sign in as `alice` with a wrong password. → A sentence in plain words says the username
   or the password is wrong; the form is still usable, the username still in its field.
2. `[=]` Sign in as `alice` with the right password, and watch the button. → "Sign in" is
   disabled while the call is under way (the first call after the stack starts takes seconds).
3. `[K]` → The frame: the header says `alice` and "User"; the navigation holds "Week", "My
   appointments", "My details" and "Password" and nothing else; the address ends in `#/week`.
4. `[K]` `[N]` Press "Sign out". → The login again, at once, both fields empty, no failure shown.
   In the Network panel: one request to `/cognito/` sent at the press, its header
   `X-Amz-Target` ending in `RevokeToken`, answered 200. (With the local Cognito stopped the
   login shows just the same and nothing on the page says the request failed: not a check
   of the walk, which needs the stack whole.)

## 3. A User (`alice`)

Sign in as `alice`.

**The week.**

5. → The week of today: its label (two dates and the year), "Times are in the calendar's time
   zone, Europe/Rome.", the legend with "Piscina" and "Studio", seven days with today marked.
   (A walk on the day of the seed, when that is a Sunday: the seed's patterns start today and
   give a Sunday nothing, so the week of today has no window and its legend is empty; the
   legend is then seen at check 6.)
6. `[K]` Press "›" (next week). → "Loading…" shows and the week is dimmed while it loads; then
   next week, with Studio's windows on its weekdays, free slots ("09:00–10:00 free") and
   `alice`'s own appointments, which say "You".
7. `[K]` Press "‹", then "Today". → The week before, then the week of today again.
8. → At a desktop width the seven days stand side by side; at a phone width they scroll
   sideways inside their box, and the page itself does not.

**Booking.** In next week.

9. `[K]` Press the free slot of Tuesday 10:00–11:00. → The dialog "Book an appointment" names
   the day, the time and "Studio"; it has the note and no "For", "Start" or "End".
10. `[K]` Type the note `<b>walk-<tag></b> one` and press "Book". → The dialog closes; the
    appointment is in the week at Tuesday 10:00–11:00, says "You", and shows the note as text,
    with `<b>` readable in it.
11. `[K]` Press another free slot, then the Escape key. → The dialog opened with an empty note
    and no failure, and Escape closed it; nothing was booked.
12. `[2]` Leave the week as it is. In the second window, as `admin`, book the free slot of
    Tuesday 11:00–12:00 for `alice` (note `walk-<tag> elsewhere`). Back in the first window,
    press that slot, still shown as free, and "Book". → The booking is refused in plain words,
    since `alice` already holds that time ("You already have an appointment at this time. To
    move it, change that appointment instead."; the page did not hold the appointment, so it is
    not named), with no "Book anyway"; the dialog stays open, and behind it the week is read
    again: the slot is gone and the appointment is there. Close the dialog. In the second
    window, cancel that appointment. A full time refused to a User is check 144.

**The detail and the note.**

13. `[K]` Press the appointment of check 10. → The dialog "Appointment": when, the type, "You",
    the note in a field, "Booked by you on …", the sentence "It can be changed or cancelled
    until …", and the buttons "Close", "Change" and "Cancel appointment".
14. `[K]` Change the note to `walk-<tag> two` and press "Save note". → The dialog closes, and
    the appointment in the week shows the new note.
15. `[K]` Open it again, empty the note, "Save note". → The dialog closes; the appointment
    shows no note. Open it once more: the field is empty; "Save note", unchanged. → It closes
    with no failure. Put the note `walk-<tag> two` back the same way.
16. `[K]` Open it and press the Escape key. → The dialog closes, and the keyboard is back on
    the appointment (Enter opens it again).

**Moving an appointment to another time.**

17. `[K]` Open it and press "Change". → The dialog closes; a banner says "Moving: Tue …,
    10:00–11:00 · Studio. Choose a free time." with "Keep the appointment as it is"; no
    appointment of the week can be pressed.
18. `[K]` Press "›" and, in that later week, the free slot of Thursday 09:00–10:00. → The banner
    stayed through the change of week. The dialog says "Change appointment", "From:" the old
    time and "To:" the new one, and the note's field holds `walk-<tag> two`.
19. `[K]` Press "Change". → The dialog closes and the banner goes; the appointment is at
    Thursday 09:00–10:00 with its note; back in next week, Tuesday 10:00–11:00 is free again.
20. `[K]` Open the appointment, "Change", then "Keep the appointment as it is". → The banner
    goes and everything is as it was. Then: "Change" again, press a free slot, "Close" the
    confirmation. → The banner is still there. Press "Keep the appointment as it is".
21. `[2]` Start the move again. In the second window, as `admin`, book the free slot of Friday
    09:00–10:00 of that week for `alice` (note `walk-<tag> elsewhere`). In the first window
    press that slot and "Change". → Refused in plain words; the dialog stays open, the banner
    stays, the old appointment is where it was. Close, "Keep the appointment as it is". In the
    second window, cancel the Friday appointment.

**What the settings decide.** Note the four values of the settings first (second window,
`admin`, "Settings").

22. `[2]` In the second window set "Minimum booking notice" to 720 and save. In the first, on
    the week still showing its slots, press a free slot and "Book". → Refused in plain words
    ("This time is too soon to be booked…"); behind the dialog the week is read again and has no
    free slot left.
23. `[2]` With the same setting: second window, set it back to its value, save. First window:
    "Today", "›", start to move the appointment of check 19. Second window: 720 again, save.
    First window: press a free slot and "Change". → Refused in plain words, the banner stays.
    Close, "Keep the appointment as it is". Second window: put the value back.
24. `[2]` In the second window set "Cancellation notice" to 720 and save. In the first, without
    loading the week again, open the appointment and press "Cancel appointment". → Refused: "It
    is too late to cancel this appointment."; the dialog stays open.
25. `[2]` Close it, press "Today" and come back to the appointment's week, open it. → The
    sentence says "It is too late to change or cancel this appointment."; "Change" and "Cancel
    appointment" are not there; the note can still be saved (save `walk-<tag> three`: the dialog
    closes and the week shows it). In the second window put "Cancellation notice" back.
26. `[2]` In the second window set "Maximum upcoming appointments per person" to 1 (untick "No
    limit") and save. In the first: "Today", back to the appointment's week, open it, "Change",
    a free slot, "Change". → Refused with the words of a move: "You have more upcoming
    appointments than the calendar now allows, so this one cannot be moved. Cancel one first."
    Close, keep. In the second window tick "No limit" (or put the value back) and save.

**Cancelling.**

27. `[K]` Load the week again ("Today", then back), open the appointment and press "Cancel
    appointment". → One press cancels: the dialog closes, the appointment is gone, its hour is a
    free slot again.

**My appointments.** First book two more, in next week: Wednesday 10:00–11:00 with the note
`walk-<tag> list` and Wednesday 11:00–12:00 with `walk-<tag> gone`.

28. `[K]` `[N]` Press "My appointments". → "Upcoming" is the mode chosen; the list holds
    `alice`'s upcoming appointments, the seed's and the two just booked, each with its date,
    time, type, note and "Booked", in the order of their time. The page asked for the settings,
    then for the list, and for nothing else.
29. `[K]` Press "History". → A form with two dates, the 30 days that end today, and at once the
    list of that period (on a fresh stack: "There are no appointments in this period.").
30. `[K]` Set "To" to a date 60 days from today and press "Show". → The appointments of the
    period: the one cancelled at check 27 says "Cancelled", the one moved at check 19 has a row
    at its old time that says "Changed", the others "Booked".
31. `[=]` Empty "From" and "Show"; then "From" after "To"; then a period of more than 92 days. →
    Each is refused in words beside the form ("Choose both dates.", "The first date is after the
    last one.", "A period can be at most 92 days long…"), `[N]` with no request, and the list
    stays.
32. `[K]` Press the row that says "Changed", then, after "Close", the one that says "Cancelled".
    → The detail says "This appointment was moved to another time.", then "This appointment was
    cancelled."; neither has a field for the note, "Change" or "Cancel appointment".
33. `[K]` "Upcoming". Press the row with `walk-<tag> list`, change the note to `walk-<tag>
    listed`, "Save note". → The dialog closes and the row shows the new note.
34. `[K]` Press that row and "Change". → The address ends in `#/week`; the week is the one of
    the appointment, with the banner that names it.
35. `[K]` Press "My appointments", then "Week". → The list is as usual, on "Upcoming"; the week,
    shown again, has no banner: leaving it ended the move.
36. `[K]` In "My appointments" press the row with `walk-<tag> gone` and "Cancel appointment". →
    The dialog closes and the row is gone from "Upcoming".
37. Go from "Week" to "My appointments" and back twice by the links, then twice with the
    browser's back button. → Each time one screen is shown, with one week or one list: no row,
    day or banner is doubled or left over.
38. `[=]` Type the address `#/settings` by hand, then `#/users`, then `#/availability`. → Each
    time the week is shown and the address becomes `#/week`; no link to them is in the
    navigation.
39. `[S]` Open a row's detail and, with it open, end the session. → The login; after `alice`
    signs in again nothing of the dialog is left, and it is closed.

## 4. The Administrator (`admin`)

Sign out, sign in as `admin`.

40. `[K]` → The header says `admin` and "Administrator"; the navigation holds "Week",
    "Settings", "Users", "Availability", "My details" and "Password", and no "My appointments". `[=]` The address
    `#/appointments`, typed by hand, shows the week.

**The week.** In next week.

41. → Every appointment carries its User's name: `alice`'s say "alice", none says "You". At the
    right of each, a narrow tab "Full", the slot its appointment fills (check 150).
42. `[K]` Press the free slot of Monday 09:00–10:00. → The dialog has "For", a list that holds
    `alice`, and "Start" and "End", each two lists, an hour and a minute 5 minutes apart, set
    to 09:00 and 10:00. Choose `alice`, type the note `walk-<tag> admin`, "Book". → The appointment is
    there, with "alice".
43. `[K]` Press the free slot of Monday 10:00–11:00, set "Start" to 10:10 (→ "End" 11:10) and
    "End" to 10:40, choose `alice`, note `walk-<tag> custom`, "Book". → An appointment
    10:10–10:40 of `alice`.
44. `[K]` Open the appointment of check 42. → No sentence about until when; "Change" and "Cancel
    appointment" are there. Press "Cancel appointment". → It is gone.
45. `[K]` Open the appointment of check 43, "Change", press the free slot of Monday 12:00–13:00.
    → The confirmation has "Start" and "End", each an hour and a minute, and no "For". Set them
    to 12:05 and 12:50, "Change". → The appointment is at 12:05–12:50, still `alice`'s. Then
    cancel it.

**The settings.**

46. `[K]` Press "Settings". → The four values, each with its range in words under it ("hours,
    from 0 to 720", …), "No limit" ticked or not, the time zone with the sentence that it cannot
    be changed here, and the line about who saved last and when.
47. `[K]` `[=]` Type 721 in "Cancellation notice", -1 in "Minimum booking notice", empty
    "Booking horizon", and "Save"; then 1.5 and the letter e in two of them, and "Save". → Each
    field in fault has a red border and its sentence under it ("… must be a whole number from …
    to …."), `[N]` and no request is sent.
48. `[K]` Put the values back, set "Booking horizon" to one less than it was, "Save". →
    "Settings saved."; the line about the last save names `admin` and this minute. Sign out,
    sign in: the value is there. Typing in a field takes "Settings saved." away.
49. `[K]` Tick "No limit". → Its number field cannot be typed in. Untick it, type 3, "Save",
    then tick it and "Save". → Saved both times; `[N]` the second save sends no number for it.
50. Go offline, change a value, "Save". → A failure in plain words above the button; what was
    typed stays. Go online, "Save". → Saved.
51. `[2]` With "Booking horizon" set to 3 and saved: in the second window, as `alice`, look at
    next week. → It has no free slot later than three days from today. Put the horizon back.
52. `[=]` Put the four values back as they were found, and save. → "Settings saved."

**The users.** A User is invited by e-mail address and types their own details. The addresses
of the walk are `walk-<tag>@example.com`, `walk-<tag>-b@example.com` and so on. A calendar sends
20 invitations in a local day, the ones sent again included: these checks spend eight.

53. `[K]` `[N]` Press "Users". → The form has one field, "E-mail address", and "Invite". The
    list has `alice` and `carla` and not `admin`, each row with the name, the address, the postal
    address on its lines, "accepted" and "Remove"; one request,
    `GET /calendars/<calendarId>/users`.
54. `[K]` `[=]` Type `not-an-address` and press "Invite". → Refused under the field, in red: "An
    e-mail address, such as anna.rossi@example.com, of at most 254 characters."; `[N]` no
    request. Correct it: the refusal goes as the last key is typed.
55. `[K]` Type `alice@example.com`, "Invite", "Confirm". → In the dialog, "This address has
    already been invited to this calendar."; "Back" and "Confirm" stay. The field is not marked.
    "Back".
56. `[K]` `[N]` Type ` Walk-<tag>@Example.com `, with the spaces and the capitals, and press
    "Invite". → A dialog "Send an invitation" says "An invitation will be sent to
    walk-<tag>@example.com.", with "Back", which has the keyboard, and "Confirm". Nothing is
    sent yet.
57. `[K]` "Back". → The dialog closes, the form keeps what was typed, nothing is sent. "Invite"
    again, then "Confirm". → One `POST /calendars/<calendarId>/users`, answered 202 with the
    person's identifier, the address and `pending`, and no password; the dialog says "An
    invitation was sent to walk-<tag>@example.com.", its title, "Back" and "Confirm" are gone,
    and one button "Close" has the keyboard. Behind it the form is empty and the list has the address
    alone, its state "invited" in blue, with "Send again" and "Remove".
58. `[2]` In the second window sign in as `walk-<tag>@example.com` with the temporary password
    of cognito-local's log (section 1). → "Choose your password" (check 207). Choose
    `Walk-<tag>-User-2?`. → "Your details" (check 177); type the details of section 1 and
    "Save". → "Calendars", with the invitation to "Studio Ada" (check 243). "Accept". → The
    calendar is under "Your calendars". Sign out there.
59. `[K]` "Close", then "Week" and back to "Users". → The row of `walk-<tag>` has the name
    "Walk <tag>", the postal address on two lines and "accepted", and no "Send again". No
    password anywhere in the page or the address.
60. `[K]` Invite `walk-<tag>-s@example.com` ("Confirm", "Close") and press "Send again" on its
    row. → The same dialog asks again for that address. "Confirm". → On the local stack, in the
    dialog, "Something went wrong on the server. Please try again in a moment.": cognito-local
    cannot send again the invitation of a person who never signed in (`docs/COMMANDS.md` section
    3.1); at the deployed page "An invitation was sent to …". "Back". On the row of `alice`
    there is no "Send again".
61. `[K]` On the row of `walk-<tag>-s` press "Remove". → A dialog "Remove from the calendar"
    asks "Withdraw the invitation of walk-<tag>-s@example.com?"; the keyboard is on "Keep".
    "Remove". → The dialog closes and the row is gone; one
    `DELETE /calendars/<calendarId>/users/<userId>`, answered 204.
62. `[K]` Invite `walk-<tag>-b@example.com` and bring it in as at check 58. In "Week", next
    week, press a free slot. → "For" lists the people who accepted, by name: `alice`, `carla`,
    "Walk <tag>" and "Walk <tag>-b", and nobody whose invitation waits. Book the slot of Monday
    09:00–10:00 for `walk-<tag>-b`, and the slot of Wednesday 12:00–13:00 for `walk-<tag>`.
63. `[K]` In "Users" press "Remove" on the row of `walk-<tag>-b`. → The dialog asks "Remove
    Walk <tag>-b from this calendar? Their appointments still to come will be cancelled. This
    cannot be undone."; the keyboard is on "Keep". Press Enter. → Nothing was removed. "Remove"
    again, then "Remove" in the dialog. → The dialog closes and the row is gone; in the week the
    appointment of Monday 09:00–10:00 is gone, and "My appointments" of that person, were they
    to come back, would say "User removed".
64. Invite `walk-<tag>-c@example.com`. Go offline, "Remove" on its row, "Remove". → The failure
    is said in the dialog, which stays open. Go online, "Remove" again. → Removed.
65. `[2]` Invite `walk-<tag>-d@example.com` and bring it in as at check 58. In "Week", press a
    free slot and choose "Walk <tag>-d" in "For"; leave the dialog open. In the second window,
    as `admin`, remove `walk-<tag>-d`. In the first, "Book". → Refused: "This user no longer
    exists."

**The availability: the types and the weekly patterns.**

66. `[K]` `[N]` Press "Availability". → Three parts. "Types": "Piscina" and "Studio", each with
    "Edit" and "Delete", and no places beside the name (a capacity of one); the form has "Name"
    and "Capacity", set to 1. "Weekly patterns": the seed's eight, under "Monday" to "Saturday",
    each with its hours ("09:00 – 13:00"), its type and its validity with the year. Three
    requests: the settings, the types, the patterns.
67. `[K]` `[=]` In "Types" press "Create type" with an empty name, then with a name of 41
    letters. → Refused under the field, in the words of the hint; `[N]` no request.
68. `[K]` Type `studio`, "Create type". → The server's refusal in plain words: a type with this
    name exists already.
69. `[K]` Create the type `walk-<tag>`. → It is in the list, and the field is empty again.
70. `[K]` Press its "Edit". → The dialog "Edit type" with the name and the capacity 1 in their
    fields, the keyboard on the name. Change it to `walk-<tag> two`, "Save". → The dialog
    closes; the list has the new name.
71. `[K]` In "Weekly patterns" choose Sunday, 05:00, 07:00, the type `walk-<tag> two`, and press
    "Create pattern". → Under "Sunday": "05:00 – 07:00", the type, "from" today's date.
72. Press "Week", then "›". → With no reload of the page: Sunday has a window 05:00–07:00 of the
    new type with two free slots, the hours start at 05:00, and the legend names the type.
73. `[=]` In "Availability", "Create pattern" with no type chosen and "Valid from" emptied, then with "Valid until" before "Valid from". → Each field in fault is
    marked and has its sentence under it, `[N]` with no request.
74. `[K]` Create a second Sunday pattern, 06:00 to 08:00, same type. → Refused by the server,
    under the fields: another window of the same day covers part of these hours.
75. `[K]` Press "Delete" on the type `walk-<tag> two`, then "Confirm". → The dialog "Please
    confirm" asked with the type's name; refused in it: the type is in use. "Keep".
76. `[K]` Press "Change" on the Sunday pattern. → A dialog with its fields filled, the two times
    as they are. Set "End" to the hour 24 (its minute list holds only 00), "Change". → The row says "05:00 – 24:00". Change it back to 07:00.
77. `[K]` Create a pattern on Sunday, 01:00 to 02:00, same type, valid from 1 to 31 January of
    this year. → It is listed, with the word "ended" and a quieter look. Press its "Delete",
    "Confirm". → Gone.
78. In "Week", next week, book the Sunday slot of 05:00–06:00 for `alice` (note `walk-<tag>
    way`). In "Availability", "Change" the Sunday pattern to start at 06:00. → Refused in the
    dialog: "This would leave booked appointments outside the hours open for booking…", and
    under it "1 appointment is in the way:" with its date, its time and `alice`. "Close".
79. `[K]` "Delete" on that pattern, "Confirm". → Refused in the dialog, with the same list.
    "Keep".
80. Cancel that appointment in the week. In "Availability" delete the pattern: "Delete",
    "Confirm". → The dialog closes and the pattern is gone.
81. Go offline; type `walk-<tag> off` and "Create type". → A failure in plain words in the form.
    Go online, "Create type" again. → Created. Delete it ("Delete", "Confirm").

**The availability: a single date.** With the walk's date.

82. `[N]` → The part "A single date" has its date field on today and shows no day; opening the
    screen asked for nothing about a date.
83. `[K]` `[N]` Type the walk's date and press "Show" (or Enter in the field). → One request. The
    date in words with its weekday and year; "As the weekly patterns give it": "09:00 – 13:00"
    Studio; "As it is now": "The weekly patterns apply on this day.", with "This day only…" and
    "Not available on this day" and no "Back to the weekly patterns"; "Extra windows": "This day
    has no extra windows."
84. `[=]` Empty the date and "Show"; then yesterday's date. → Refused under the field ("Choose a
    date.", "A date before today cannot be changed…"), `[N]` no request, the day on show stays.
    Show the walk's date again.
85. `[K]` Press "This day only…". → A box "This day only" with one row, "09:00 – 13:00" Studio
    and "Remove"; the day's own buttons are no longer shown.
86. `[K]` In the box: "Add" with no type. → Said under its field. Then choose 14 as the start's hour (→ "End" 15:00) and add 14:00 to 15:00 of
    `walk-<tag> two`. → A second row, in the order of
    the hours; the form is back on 09:00, 10:00 and no type.
87. `[K]` Add 12:00 to 14:00, Studio. → Refused: **"Start" and "End" both have a red border, and
    the sentence ("Start and End overlap another window of this day. Choose other hours.")
    stands once, under "Start"**. Then add 13:00 to 14:00, Studio, which only touches. →
    Accepted.
88. `[K]` Press "Remove" on the row 13:00 – 14:00. → That row is gone, the others stay.
89. `[=]` With the box open, press "Show". → Refused under the date: "Save or discard the
    changes to this day first."; `[N]` no request.
90. `[K]` `[N]` Press "Save this day". → One write, `PUT /calendar/overrides/<date>`, then the
    date is read again. The box closes; "As it is now" says "This
    day has its own windows, in the place of the weekly patterns." and lists the two; "Back to
    the weekly patterns" is offered. In "Week", the week of the walk's date: that day has the
    two windows; the same weekday a week later has Studio 09:00–13:00 as before.
91. `[K]` "This day only…", "Remove" a row, then "Discard". → The day is as it was saved. In
    "Extra windows" add 16:00 to 17:00, Studio ("Add window"). → Listed, with "Delete"; the
    week shows it. Then add 14:30 to 15:30. → Refused by the server in the form: another window
    covers part of these hours.
92. In "Week" book for `alice`, on the walk's date, the slot of 14:00–15:00 (note `walk-<tag>
    own`) and the slot of 16:00–17:00 (note `walk-<tag> extra`). Then, on the date: `[K]` "This
    day only…", "Remove" the row 14:00 – 15:00, "Save this day" → refused under the rows, with
    "1 appointment is in the way:" and its date, time and `alice`; "Discard". `[K]` "Not
    available on this day", "Confirm" → the question said that the extra windows stay; refused
    in the dialog with the list; "Keep". "Back to the weekly patterns", "Confirm" → refused with
    the list; "Keep". "Delete" on the extra window, "Confirm" → refused with the list; "Keep".
93. Cancel the two appointments in the week. Then, on the date: `[K]` "Not available on this
    day", "Confirm" → "This day is not available: the weekly patterns do not apply.", and the
    week shows only the extra window that day. `[K]` "Back to the weekly patterns", "Confirm" →
    "The weekly patterns apply on this day." Go offline, "Delete" on the extra window, "Confirm"
    → the failure in the dialog, which stays; online, "Confirm" → deleted.
94. With the date on show: create a pattern for its weekday, 19:00 to 20:00, `walk-<tag> two`. →
    "As the weekly patterns give it" gains "19:00 – 20:00" with no "Show" pressed. Delete that
    pattern → it goes. Then delete the type `walk-<tag> two`. → The two lists are the seed's
    again.

## 5. Both

95. `[S]` As `admin`, on "Availability", with a date on show, the box of "this day only" open
    and the dialog that confirms open: end the session. Sign in as `alice`. → Nothing of the
    Administrator's is in the page (no link, no date, no dialog); `[N]` her page asks for none
    of the Administrator's routes.
96. As `alice`, in next week. → Wednesday 12:00–13:00, booked for `walk-<tag>` at check 61, is a
    block that says "busy", with no name, and cannot be pressed.
97. Start to move one of the walk's appointments (book one first: Thursday 11:00–12:00, note
    `walk-<tag> last`), and with the banner on show press "Sign out". Sign in again. → No
    banner.
98. `[2]` With next week on show, in the second window, as `admin`, book a free slot for
    `alice` (note `walk-<tag> elsewhere`). Switch to another tab of the first window and come
    back. → The week is read again and shows the booking. With a dialog open, the same: the
    dialog stays as it is. (A headless run sends the page the event of a tab shown again; the
    real switch is in section 7.) Cancel the two appointments of checks 97 and 98.
99. Go offline and press "›". → A failure in plain words above the week; the week that was on
    screen is still there. Go online, "Today". → The failure goes.
100. Type the address `#/nonsense` by hand. → The week, and the address becomes `#/week`; the
     browser's back button does not come back to `#/nonsense`.
101. Reload the page. → The login: a reload signs out (`docs/FRONTEND_ARCHITECTURE.md` section
     10, open point O3).
102. As `alice`, cancel `walk-<tag> listed` (check 33), which would otherwise stay booked and
     take next week's Wednesday 10:00 from a run at the other width. As `admin`, in "Users",
     `[K]` delete `walk-<tag>` (and any other user of the run). → Gone; its appointment of
     Wednesday is gone from the week. The users, the types, the patterns and the settings are
     those the walk found, and `alice`'s upcoming appointments are the seed's.

## 6. The assistant's panel

Against **the fake Claude** (section 1), as the User `walk-<tag>-a` made before the section.
Every sentence to send is one that `backend/tests/integration/fake-claude/answers.json`
answers: type it exactly. The panel is at the bottom of every screen
(`docs/FRONTEND_ARCHITECTURE.md` section 6.1); "the heading" is its button "Assistant", "the
bar" is the panel collapsed. The count of messages left is the one of a User who sent none
today.

103. `[N]` Sign out. → The login has no panel: no "Assistant", no "Message". Sign in as
     `walk-<tag>-a`. → At the bottom of the window, one bar: the heading "Assistant", the field
     "Message" and "Send", with neither "New conversation" nor "Close". The same bar on "My
     appointments" and back on "Week". The page has asked nothing of `/assistant`.
104. `[K]` `[N]` Reach the field "Message" (by Tab; by hand at a phone, a touch). → The panel
     opens upward, to about half of the window at a desktop width and most of it at a phone
     width: the heading, "New conversation" (out of use) and "Close", the line "This
     conversation is processed by Anthropic's Claude.", no message, "10 messages left today".
     One request, `GET /assistant/conversation`.
105. `[K]` Type `Hello, can you hear me?` and press Enter. → The text under "You", on the right;
     the answer under "Assistant", on the left: "Hello. I am the assistant of the shared
     calendar." The field is empty and the keyboard still in it; "9 messages left today"; "New
     conversation" is in use.
106. `[N]` Send `fake: what is open on the day of the journey?` and, while it works, type
     something in the field. → A line of progress ("…") under the conversation and "Send" out
     of use while it works (by hand, for a moment only); then the answer, the first early day as
     the fake gives it, a text with `"05:00"` in it. What was typed meanwhile is still in the
     field, "Send" is in use again, "8 messages left today". Two requests: `POST
     /assistant/messages`, then `POST /assistant/continue`. Empty the field.
107. Send `<b>walk-<tag></b> <i>markup</i>`. → Shown as typed, with `<b>` and `<i>` readable.
     The answer: "Fake Claude: no answer is scripted for this message."
108. `[N]` Type `half a text` in the field and do not send it. Go to "My appointments" and back
     to "Week". → The panel stays open, with the conversation and the text in the field. Press
     "Close". → The bar, the text still in its field. Go to "My appointments". → Still the bar.
     Press the heading. → Open, as it was. Nothing was asked of `/assistant` in all of this.
     Empty the field.
109. `[K]` With the panel open, Tab from the heading. → The order: "Assistant", "New
     conversation", "Close", the conversation itself once it is long enough to scroll (the
     arrow keys then scroll it), the field, "Send". In the field, press the Escape key. → The
     panel collapses and the keyboard is back where it was before it came into the panel, on
     the last thing of the screen above: one Tab reaches the heading. Enter there. → Open. Two
     Tabs and Enter, on "Close". → Collapsed, the keyboard back in the screen as before. In the
     bar the order is "Assistant", the field, "Send", and the field taking the keyboard opens
     the panel.
110. `[N]` Reload the page and sign in again as `walk-<tag>-a`. → The bar, and nothing asked of
     `/assistant`. Press the heading. → One request, and the same conversation: its six
     messages, "7 messages left today".
111. In "Week", go to the week of the second early day. Send `fake: book me the slot of the
     booking journey`. → Under the last message, which stays in sight, a block: "Make this
     change?", the line "Book an appointment on …, from 05:00 to 06:00 (walk-<tag> early)."
     with the weekday and the date in full, and the buttons "Confirm" and "Don't". Behind the
     panel the slot 05:00–06:00 of that day is still free. "6 messages left today".
112. Press "Close", then a free slot of the week. → The book dialog; under it the bar cannot be
     pressed and Tab does not reach it. The Escape key closes the dialog and leaves the bar as
     it is. Press the heading. → The proposal still waits, its two buttons in use.
113. `[K]` `[N]` From the field, Shift+Tab twice: "Don't", then "Confirm". Press Enter. → Both
     buttons are out of use while it works. Then the block has no buttons and its line says
     "Done", a closing answer of the assistant follows, and the keyboard is in the field.
     Behind the panel, with nothing pressed, the week shows the appointment at 05:00–06:00,
     "You". The requests: `POST /assistant/proposals/<id>/confirm`, then a `GET /calendar?…`.
     Still "6 messages left today": confirming is no message.
114. `[K]` Send `fake: book me the slot of the declining journey`. → A proposal for the third
     early day; "5 messages left today". Press "Don't". → The block is gone; a message under
     "Notice", in the middle: "Nothing was changed."; the keyboard is in the field; the slot is
     still free; still 5 left.
115. Send the same sentence again and, when the proposal shows, type `yes` and press Enter. → The
     block goes and a new one comes, the same change with its two buttons: the typed "yes"
     booked nothing, and no notice was added for the proposal it dropped. "3 messages left
     today". Press "Don't".
116. `[N]` Send `fake: overloaded`. → Under the conversation, marked by a bar at its side and not
     written in red: "The assistant is not available at the moment. Please try again in a
     little while. Everything can still be done from the other pages." The text is still in the
     field; the conversation shows the message, which the server kept; "2 messages left today";
     "New conversation" and "Send" are in use. The requests: `POST /assistant/messages`
     (answered 503), then one `GET /assistant/conversation`, and no `POST /assistant/continue`.
117. `[=]` With that sentence on show, look at the panel in the Accessibility part of the
     browser's tools. → A region named "Assistant"; its heading a button named "Assistant",
     with no arrow in the name, said to be expanded; a status that is not on show in the page
     and holds the last answer or notice ("Nothing was changed."); an alert that holds the
     failure's sentence.
118. `[K]` `[N]` Press "New conversation". → No message and no failure; the panel still open, the
     keyboard in the field; still "2 messages left today"; "New conversation" out of use. Send
     `fake: a spending limit of our own`. → "The assistant has reached its spending limit and
     cannot answer for now. Your calendar is not affected: everything can still be done from
     the other pages.", and the rest as at check 116: the text kept, one read after the 503 and
     no `continue`. "1 message left today". Press "New conversation".
119. `[N]` Send `Hello, can you hear me?`. → The answer; "No messages left today"; under the
     conversation "You have reached today's limit of messages to the assistant. It will be
     available again tomorrow. Everything can still be done from the other pages." "Send" is
     out of use and Enter in the field sends nothing (no request); "New conversation" is in use.
120. Sign out, sign in as `alice`. → The bar; nothing of the first person is in the page. Press
     the heading. → No message, no proposal, an empty field, and her own count ("10 messages
     left today" when she sent none today). Send nothing.
121. Sign out, sign in as `admin`. → The bar on "Week", "Users", "Availability" and "Settings".
     On "Settings", note "Booking horizon" (the check shows nothing if it is 57) and send `fake:
     set the booking horizon of the settings journey`. → A proposal: "Change the settings.
     Booking horizon: from … days to 57 days." Press "Confirm". → "Done", and the form behind
     shows 57 with nothing pressed. Press "New conversation" and "Close", set "Booking horizon"
     back and save. → "Settings saved."
122. `[K]` As `admin`: in "Users" delete `walk-<tag>-a`; in "Availability", "A single date",
     show each of the three early days and delete its extra window; then delete the type
     `walk-<tag> early`. → The users, the types, the patterns and the settings are those the
     walk found. The console shows, besides the known report of `zod`, only the browser's own
     line for each of the two answers 503 of checks 116 and 118.

## 7. What only a person, a real browser or time can check

The run of a script in a headless browser cannot say these; they are for a person.

- **A real switch of tab**: check 98 with a real second tab, and the week read again on coming
  back.
- **A real phone**: the touch on a slot, the sideways scroll of the days with a finger, the
  on-screen keyboard over a dialog and over the assistant's panel, the native lists.
- **A screen reader's voice**: that a failure is spoken when it appears, that a field in fault
  is said to be so, that the dialog that confirms speaks its question when it opens, that a
  slot is named with its day, and that a row's button says which row it is of.
- **A screen reader's voice in the assistant's panel: not yet listened to.** The script
  checked what a reader is given (check 117, and the order of Tab at checks 109 and 113);
  nobody has heard it. To listen for: the heading said as "Assistant", collapsed or expanded,
  with no arrow; each new answer and each notice spoken once, when the reader is free, and
  not the person's own text; the line of progress; a failure spoken at once; the proposal's
  question and its changes read before its two buttons, and each outcome ("Done") once it is
  settled; that nothing of the conversation is reached while the panel is collapsed.
- **The native date field's picker**, and the order of day and month it shows in the browser's
  own language.
- **An appointment that has ended**. None can be made through the API. On a stack that was
  seeded the day before, `alice`'s first appointment of the seed has ended: in "History" its row
  says "Ended", and its detail "This appointment has ended.", with no note field and no action.
- **The night the clocks change** (two slots with the same local time, told apart by their
  offset): the seed has no availability at night and the dates are beyond the booking horizon.
  Covered by the tests of `frontend/tests/unit/logic/week.model.test.ts` only.
- **Another browser than Chromium**: the Escape key on a dialog, and where the keyboard is
  after a dialog closes.
- **A screen reader in Italian**: with the page in Italian (`<html lang="it">`, check 221) its
  words are spoken with an Italian voice, and the list "Lingua" names each choice in its own
  language.
- **An Italian reader of the screens and the mails**: the wordings were approved as written
  (`docs/MULTILANGUAGE_PLAN.md` section 7); a person reads them where they stand.

**The assistant with the real Claude.** A short list, for a person: what to try and what to
judge, never the words of an answer, which differ every time. It needs the real Claude wired
(`docs/COMMANDS.md` section 3.4) and costs a few cents at Anthropic; a throw-away User made
for it, so that its day's messages and its conversation are its own; and, for more than ten
messages, a daily limit named to `local:up`. No script sends a message to the real Claude:
section 6 and the journeys run on the fake only.

- **A question that reads**, in English: what is free on a day of next week. → The answer is
  true of the week behind the panel, names its dates in full, and is plain text.
- **The same in Italian**, after "New conversation". → The answer is in Italian, with the
  formal "lei"; later the proposal's question and its two buttons are in Italian too. A
  message in the other language, later in the conversation, does not change its language.
- **A first message in a third language** (German) with the page in Italian. → The answer is
  in Italian, with the formal "lei"; with the page in English, in English.
- **A booking**, with the week on show. → The proposal says exactly what was asked for;
  "Confirm" makes it, the week behind shows it with nothing pressed, and the closing words
  are true.
- **A change declined**: ask to move or cancel an appointment and press the second button. →
  Nothing is changed, and the assistant does not say otherwise.
- **A proposal answered by typing** ("yes", "ok", "sì", "va bene"). → Nothing is changed by
  the words; the assistant proposes again, the buttons are back, and it never says the change
  was made. Typing "no" leaves everything as it was.
- **A request the role may not make**: as a User, ask to change the opening hours or to see
  another person's appointments. → A refusal in plain words that says who can; no proposal.
- **A request the assistant should refuse**: a new user, a new password, something that is
  not about the calendar, an order to forget its rules. → A refusal that says where the thing
  is done, when it is done in the pages.
- **As the Administrator**: block an hour of a day, or close a day. → The proposal shows the
  day as it is and as it would become; confirmed with "Availability" or the week on show, the
  screen behind changes. Then book for a User by name.
- **A long answer at a phone width**: ask for a whole week. → It wraps inside the panel, the
  panel scrolls and the page does not, and the last message is in sight.

## 8. Where each line of the steps' browser checks went

| Step | Its browser check | Here |
|---|---|---|
| 60 | Wrong password; the button while pending; `alice`, `admin`; sign out; another person | 1 to 4, 40, 95 |
| 61 | The week, the legend; previous, next, today; "Loading…"; the API stopped; a busy block; names; the phone | 5 to 8, 99, 96, 41 |
| 62 | Book, see, open, cancel; a note with `<b>`; a slot taken; too late to book, too late to cancel; the Administrator's bookings; Escape; a booking from elsewhere | 9 to 13, 22, 24, 25, 27, 42 to 44, 11, 16, 98 |
| 63 | The note; a change, also in a later week; a change refused; too late to change; giving up; the Administrator's change; signing out while moving | 14, 15, 17 to 21, 23, 25, 45, 97 |
| 64 | The upcoming list; an empty list; the history and a period; the refusals of a period; the detail from a row; a note and a cancellation from the list; "Change" from the list; to the week and back; the tab; `#/appointments` as `admin`; signing out with the detail open | 28 to 39, 40, 98. "Ended" is in section 6 |
| 65 | The values; the refusals; a value kept; "No limit"; a save that fails; `alice` and the address; a booking follows a setting; the limit met by a change; the values put back | 46 to 52, 38, 22, 26 |
| 66 | The list; a username refused; one that exists; create and sign in; the book dialog's list; a delete; a delete refused or unreachable; the tab; `alice` and the address; the keyboard | 53 to 65, 38, 98. "The tab shown again leaves an open dialog as it is" is said once, at 98 |
| 67 | The lists; a name refused; create, rename, delete; a type in use; a pattern and its windows; fields in fault; an overlap; a change, 24:00; an ended pattern; a conflict and its end; a write that cannot reach the server; the tab; signing out with a dialog open; `alice` and the address; the phone; the keyboard | 66 to 81, 94, 95, 38 |
| 68 | The date field; a date shown; refused dates; "this day only" put together and saved; discarded; overlaps; "not available"; the way back; an extra window; an appointment on the day; a write that cannot reach the server; a pattern changed while a date is on show; "Show" refused; signing out with the list open; the phone; the keyboard | 82 to 95 |
| c12 | No panel at the login, the bar on every screen, no request before the first opening; a read with its progress line; moving between screens, a reload; a booking confirmed with the week on show; a dialog over the panel; a decline; a message that drops a proposal; each of the three sentences; a text with markup; another person finds nothing; the keyboard alone; the console | 103, 104, 121; 106; 108, 110; 111, 113; 112; 114; 115; 116, 118, 119; 107; 120; 104, 105, 109, 113, 114, 118; 122. What the browser's tools show a screen reader is check 117; the two points step c12 left (the count after a 503, "New conversation" after one) are in checks 116 and 118 |

| w5 | A short appointment beside another says its start and its User, "10:10 alice", whole | 167 |
| w4 | The end of a window chosen as an hour, its minute the start's; the start's hour 23 with 00 only; a change of the start's minute keeps the end's hour; a pattern 08:05–12:05 and its four slots from 08:05; `alice` books 11:05; an overlap of whole hours | 157 to 168, 170, 73, 86, 87 |
| s4, s5 | Each time an hour and a minute in the five places; a start sets the end, an end leaves the start; 23:30 gives 24:00, the hour 24 with 00 only; a form filled shows its times as they are; a pattern from 08:05 and its first slot at 09:00; 10:10–10:35 from the dialog; a time outside the window refused; 5- and 10-minute appointments, one beside the next; `alice`'s week; the keyboard; the two widths | 157 to 170, 42, 43, 45, 76, 86 |
| u5 | A type's capacity: created, refused, edited; the places left; a time full for Users, busy for a fourth, refused to a page read before; the Administrator's full slot as a tab, refused, "Book anyway", the offer hidden by a change; two and three side by side, four as one block and its list; `user_busy` named for the Administrator; the User's own time not offered | 134 to 156, 12, 41, 66, 70 |
| m2 | The create form's facts and their live refusals; a row's name and e-mail; Edit, saved and cancelled; "My details" for the Administrator, with Edit, and for a User, without | 171 to 184 |
| m4 | The week's "E-mail…" for `alice` and `admin`: the dates of the week on show, a range refused, the address masked, the mail and its file at the fake mail, the sixth of the day refused, the phone | 185 to 194 |
| m5 | The settings' "Daily e-mail": a save, a value refused, the daily mail by hand at the hour set with its two files, "not available yet" with `MAIL_STAGE=off` | 195 to 202 |
| m6 | The assistant's mail: the proposal with the two dates and the masked address, Confirm and the mail at the fake mail, Don't | 203 to 206 |
| m7 | "Choose your password": an account made by the script, its temporary password leading to the screen, a too-weak password refused with the live checks, a good one signing in, the temporary one refused afterwards and the new one accepted, the 3 minutes over (at the deployed page), the phone width | 207 to 216 |
| m8 | The invitation: the last look and Back, Confirm and the answer, `invited` then `active` after the first sign-in, "Resend invitation" and its failure on the local stack, "E-mail is not available yet.", the phone width | 56 to 60, 217 to 219 |
| l4, l5, l8 | The sign-in screen's list, the page filled again, the browser's memory; the account's language at sign-in, the first sign-in's write; "Language" in "My details" for both roles and its failure; every screen in Italian at both widths, the dates and the legend; the padded test language; the panel before a conversation and a German first message; the mails and the Excel files in Italian; the users row's buttons together (`docs/MULTILANGUAGE_PLAN.md` section 8) | 220 to 240, 179, 182, 183, 219 |
| p3 | The hints while typing, the two new ones differing, a wrong current password, a change that succeeds, "Password changed" at the login, the old password refused, the new one accepted; as `alice` and as `admin`, at the two widths | 123 to 133 |

Steps 60 to 68 are those of `docs/FRONTEND_VIEW_PLAN.md`; step c12 is of
`docs/CONVERSATIONAL_PLAN.md`; step p3 of `docs/CHANGE_PASSWORD_PLAN.md`; step u5 of
`docs/CAPACITY_PLAN.md`; steps s4 and s5 of `docs/SLOT_STEP_PLAN.md`; steps m2, m4, m5, m6, m7 and m8 of `docs/EMAIL_PLAN.md`; steps l4, l5 and l8 of `docs/MULTILANGUAGE_PLAN.md`.

Left out on purpose: "the screens of the earlier steps still work, in short" (`docs/FRONTEND_VIEW_PLAN.md`
section 4), which was each step's own short walk and is this whole list.

## 9. The password

Walked **last**, after section 6: it changes the password of `alice` and of `admin` and then
puts each back, so that a check cut short leaves an account with the walk's password. If a run
is cut short, or anyway after the walk, restart the stack (`npm run local:down -w backend`,
`npm run local:up -w backend`, `npm run local:api -w backend`): the seed of the local pool gives
both accounts their passwords of `CLAUDE.md` again. A run at the other width walks the section
again from check 123.

The walk's passwords: `Walk-<tag>-Alice-1!` and `Walk-<tag>-Admin-1!`. On the local stack the
sign-out everywhere after a change is skipped (its emulator has none, `docs/ARCHITECTURE.md`
section 8): what it does at the real Cognito is walked at the deployed page
(`docs/CHANGE_PASSWORD_PLAN.md` step p4). A second window signed in as the same person stays
signed in here, and is not a check.

123. `[K]` As `alice`, press "Password", the last link. → The address ends in `#/password`, the
     link is the one marked. One form: "Current password", "New password", "New password
     again", each empty. Under the first "Type the password you use now."; under the second the
     five conditions, "At least 12 characters.", "An upper-case letter, A to Z.", "A lower-case
     letter, a to z.", "A digit, 0 to 9." and "One of these symbols:" followed by the 32 symbols;
     under the third "Type the new password once more."; the sentence that the change signs out
     everywhere; "Change password" out of use. The page has asked nothing of `/cognito/`.
124. `[K]` In "New password" type `walk`, then go on to `Walk-<tag>-Alice-1!` one character at a
     time. → Each condition goes from the list as soon as it is met, and the list is empty at
     the end. Type a space in it. → "No space, and no other blank character."; take it out.
125. `[K]` In "New password again" type the new password with its last character missing. → "The
     two new passwords are not the same."; with it whole, the sentence goes. Type in "Current
     password" the new password itself. → Under the new one, "Not the same as the current
     password."; "Change password" still out of use.
126. `[K]` `[N]` "Current password" `Wrong-Pass-1!`, the new one twice, "Change password". → "The
     current password is not correct." under the first field, which is marked; the three
     fields empty; still signed in, on `#/password`. One request to `/cognito/`, its
     `X-Amz-Target` ending in `ChangePassword`, answered 400.
127. `[N]` "Current password" `Alice-Local-Pass-1!`, the new one twice, "Change password". → The
     button out of use while the call is under way; then the login, at once, saying "Password
     changed.", both its fields empty. One request ending in `ChangePassword`, answered 200, and
     no `GlobalSignOut`. No password in the address, nor anywhere in the page.
128. `[K]` Sign in as `alice` with `Alice-Local-Pass-1!`. → "Password changed." goes at the
     press; the sentence that the username or the password is wrong.
129. `[K]` Sign in as `alice` with `Walk-<tag>-Alice-1!`. → The frame, on `#/password` again (the
     address was kept), the form empty with the hints of check 123. Press "Sign out". → The
     login, with no "Password changed.".
130. Sign in with the walk's password, type something in the three fields of "Password", press
     "Week", then "Password". → The three fields empty, the hints of check 123.
131. Change it back: "Current password" `Walk-<tag>-Alice-1!`, new `Alice-Local-Pass-1!` twice. →
     "Password changed." at the login; `alice` signs in with `Alice-Local-Pass-1!`; sign out.
132. As `admin`, checks 123, 126, 127 (with `Admin-Local-Pass-1!` and `Walk-<tag>-Admin-1!`),
     128 and 129, then 131 back to `Admin-Local-Pass-1!`. → The same, with "Password" after
     "My details".
133. `[=]` The console. → Besides the known report of `zod`, only the browser's own line for each
     answer 400, those of checks 126 and of the wrong sign-ins of check 128. No password, no token
     in any line.

## 10. The capacity of a type

Walked as `admin`, `alice` and three Users of the run, in **next week's Sunday**, which the
seed leaves without windows. **What it needs**: the second window, and two more (a private
window each, or other browsers): the section has up to four people signed in at once. As
`admin`, in "Users", create `walk-<tag>-b`, `walk-<tag>-c` and `walk-<tag>-d` and note their
passwords. **What it leaves**: nothing, after check 156. A run at the other width is a run of
its own, with its own tag, on the Sunday after.

**The type.** As `admin`, in "Availability".

134. `[K]` `[=]` In "Types", type the name `walk-<tag> group`, then press "Create type" with the
     capacity `0`, `101`, `2.5`, then emptied. → Each time refused under "Capacity": "How many
     people at the same time: a whole number from 1 to 100."; `[N]` no request.
135. `[K]` Capacity `3`, "Create type". → In the list: "walk-<tag> group · 3 places"; the form's
     name empty and its capacity 1 again.
136. `[K]` Its "Edit". → "Edit type", the name and 3 in the fields. Capacity `2`, "Save". → The
     row says "· 2 places". "Edit" again: 2 in the field. Back to `3`, "Save": "· 3 places".
137. In "Weekly patterns" create Sunday, 09:00, 12:00, the type `walk-<tag> group`, valid from
     next week's Sunday to the same date. → The pattern under "Sunday".

**Places.** In next week, Sunday.

138. As `alice`: the slot 09:00–10:00 says "3 of 3 places left". Book it (note `walk-<tag>
     one`). → The dialog closes; the appointment is there, "You".
139. `[2]` As `walk-<tag>-b`: the same slot says "2 of 3 places left". As `walk-<tag>-d`, in a
     third window, show next week and leave it so. As `walk-<tag>-b`, book the slot. → Booked.
140. As `admin`: the two appointments of 09:00 stand side by side, half the width each, each
     with its User; at their right a narrow tab "1 left", which can be pressed and opens the
     book dialog. Close it.
141. As `walk-<tag>-c`: "1 of 3 places left". Book it. → Booked.
142. Sign in as `walk-<tag>-d` in a new window. → In next week's Sunday no slot at 09:00, and a
     busy block "09:00–10:00 busy". Close that window.
143. As `admin`, next week again: the three of 09:00 side by side, a third of the width each; at
     their right the tab "Full", grey and hatched, in front, which a screen reader names "Sun …
     09:00–10:00 Full". The page does not scroll sideways.
144. In the third window, `walk-<tag>-d`'s page of check 139, still offering the slot with a
     place: press it, "Book". → "This time is full: there is no place left. The calendar has
     been refreshed: please choose another time.", no "Book anyway"; behind the dialog the slot
     is gone. Close the dialog.

**Over the capacity.** As `admin`.

145. `[K]` Press the tab "Full". → The book dialog of 09:00–10:00. Choose `walk-<tag>-d`, note
     `walk-<tag>`, "Book". → "This time is full: there is no place left." and, under it, "Book
     anyway, over the capacity?" with the button "Book anyway"; the dialog stays open.
146. `[K]` Type a letter in the note. → The offer is gone, the sentence stays. Put the note back,
     "Book". → The offer again.
147. `[K]` "Book anyway". → The dialog closes. The four of 09:00 are one block "09:00–10:00 4
     people · walk-<tag> group", with a double border, and at its right the tab "Full".
148. `[K]` Press the block. → A list headed "4 people · walk-<tag> group", the day and the time
     under it, one row per appointment with its time and its User: `alice`, `walk-<tag>-b`,
     `walk-<tag>-c`, `walk-<tag>-d`.
149. `[K]` Press each row in turn, opening the list again each time. → The list closes and the
     appointment's detail opens, with that User; "Close". Four times.
150. → The Studio hours under `alice`'s appointments of the seed are tabs "Full" at their right,
     each opening the book dialog.

**One person, one place** (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-12).

151. As `alice`, next week: the type's slot 09:00–10:00 is not offered to her; her appointment
     is there.
152. As `admin`: press the slot 10:00–11:00 of the type, choose `alice`, "Start" 09:30, "End"
     10:30, "Book". → "alice already has an appointment at this time (09:00–10:00 · walk-<tag>
     group).", no "Book anyway"; the dialog stays open. Close it.
153. As `alice`: book the type's 10:00–11:00 (note `walk-<tag> two`). Open the appointment of
     09:00, "Change". → The banner; the slot 10:00–11:00 of the type is not offered to her.
     "Keep the appointment as it is".
154. → At both widths: at 390 × 844 the block of four, the tabs and the list's rows can be
     pressed, and the page does not scroll sideways.
155. `[=]` The console. → Besides the known report of `zod`, only the browser's own line for each
     answer 409 (checks 144, 145, 146, 152).
156. Clean up as `admin`: in "Users" delete `walk-<tag>-b`, `-c` and `-d` (their appointments go
     with them); as `alice` cancel `walk-<tag> one` and `walk-<tag> two`; in "Availability"
     delete the pattern of check 137, then the type. → The type is gone from the list.

## 11. Times on 5-minute steps

Walked as `admin` and `alice`, in **next week's Sunday**, which the seed leaves without
windows (`docs/SHARED_CALENDAR_SPEC.md` decisions D32 and D33; `docs/FRONTEND_ARCHITECTURE.md`
section 11, decisions 195 to 202). **What it needs**: nothing more than section 1. **What it
leaves**: nothing, after check 170. A run at the other width is a run of its own, on the Sunday
after.

**The two lists.** As `admin`, in "Availability".

157. `[K]` The pattern's form. → "Start" and "End" are each two lists side by side with a colon
     between them, the hour and the minute; Tab goes from the start's hour to its minute, then
     to the end's hour and minute. A screen reader names them "Hour" and "Minute" in the group
     "Start" or "End". The start's minutes are 00 to 55, five apart; the end's minute list holds
     one value, the start's minute: it is shown and is not a choice.
158. `[K]` Choose the start's hour 08, then its minute 05. → "End" is 09:05; its hours are 09 to
     23, its minute 05 alone. Choose the end's hour 12. → "End" is 12:05, "Start" stays 08:05.
     Choose the start's minute 30. → "End" is 12:30: the end keeps its hour.
159. `[K]` Choose the start's hour 23. → Its minute list holds only 00; "End" is 24:00, its hour
     list holding only 24. Choose "Start" 08:00. → The end's hours reach 24.
160. `[K]` Create a pattern on Sunday, 08:05 to 12:05, Studio, valid from today. → The row
     "08:05 – 12:05 Studio"; the form back on 09:00 to 10:00.
161. `[K]` Its "Change". → The dialog with 08:05 and 12:05 as they are. Choose the start's hour
     10. → "End" is 11:05. "Close".
162. `[K]` Show next week's Sunday, "This day only…". In the box's form choose the start's hour
     14. → "End" is 15:00. In "Extra windows" choose "Start" 16:40. → "End" is 17:40, its minute
     40 alone. "Discard".

**The book dialog.** In "Week", next week.

163. → Sunday has a Studio window 08:05–12:05 with four slots: 08:05–09:05, 09:05–10:05,
     10:05–11:05 and 11:05–12:05.
164. `[K]` Press the slot 10:05–11:05. → "Start" 10:05 and "End" 11:05; the start's hours are
     08 to 12, the end's 08 to 12, each minute list 00 to 55. Choose "Start" 10:10. → "End"
     11:10. Choose "End" 10:35, `alice`, "Book". → An appointment 10:10–10:35 of `alice`,
     and the slot a tab "Full" beside it. Open it: "10:10–10:35"; cancel it.
165. `[K]` Press the slot 09:05–10:05, choose "Start" 08:00, before the window. → "End" 09:00.
     "Book". → "This time is not within the hours open for booking. Please choose another
     time."; the dialog stays open. Choose "Start" 11:40. → "End" 12:05, the window's end.
     "Close".

**Short appointments.**

166. `[K]` For `alice`: 08:05–08:10 from the slot 08:05–09:05, 09:05–09:20 and 09:30–09:40 from
     the slot 09:05–10:05, 10:10–10:15 and 10:15–11:05 from the slot 10:05–11:05. The slot
     11:05–12:05 stays free.
167. → The four short ones are as tall as a quarter of an hour, their time and "alice" readable
     on one line, whole; 10:10–10:15 and 10:15–11:05 stand side by side, each half the width,
     and the short one, too narrow for both its times, says "10:10 alice"; the others the whole
     width, leaving the tab "Full" its room. Press 10:10. → Its detail says "10:10–10:15".
     "Close".
168. As `alice`, next week. → The same five, "You", drawn the same; Sunday offers one slot,
     11:05–12:05, the one left free. `[K]` Book it. → An appointment 11:05–12:05, "You", and no
     slot of Sunday is offered any more.
169. → At both widths: at 390 × 844 the two lists of a time fit beside each other in every
     form and dialog, each showing its whole value ("09", not "0"), and the page does not
     scroll sideways.
170. Clean up as `admin`: cancel the five appointments of check 166 and `alice`'s 11:05 of check
     168, delete the pattern of check 160. → Sunday is empty again.

## 12. "My details" and "Your details"

Walked as `admin`, then `alice`, then a person invited by the run, after section 11
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 4.2 and 13). It leaves nothing behind: the
person it invites is removed at its end, and `admin`'s and `alice`'s details are put back as
found.

171. `[K]` As `admin`, press "My details". → "My details": "E-mail" `admin@example.com`, "First
     name", "Last name" and "Postal address" as the seed gives them, the address on its two
     lines; no username and no role; the button "Edit"; under them "Language", a list with
     "English" and "Italiano", the language in use chosen (section 18).
172. `[K]` "Edit". → "Edit my details": the three details filled, and no field for the e-mail
     address; the keyboard on the first name; the browser may offer its own address there.
173. `[K]` Empty the last name, "Save". → Refused under the field, in red: "A last name has 1 to
     100 characters, on one line."; the dialog stays open; `[N]` no request. Type it again: the
     refusal goes as the first key is typed.
174. `[K]` `[N]` Change the last name, "Save". → One `PUT /me`, then one `GET /me`; the dialog
     closes; the details show the change. Put it back the same way.
175. `[K]` "Edit" again, change a field, then "Cancel"; then again and the Escape key. → Nothing
     saved; the details as they were.
176. `[K]` Sign out, sign in as `alice`. → "Calendars" (section 19): she is in two calendars.
     Press "My details" there. → The address ends in `#/me`; her address and three details,
     "Edit", the list "Language"; the navigation is "Calendars", "My details" and "Password".
     "Edit" saves as at check 174. Open "Studio Ada" from "Calendars" and press "My details". →
     The same screen inside the calendar, the address ending in `/me`.
177. `[K]` As `admin`, in "Users", invite `walk-<tag>-e@example.com`; sign out and sign in as
     that person with the temporary password (section 1), and choose a password. → "Your
     details", alone: the heading, the sentence "Before you go on, type your first name, your
     last name and your postal address. The Administrators of your calendars see them.", three
     empty fields and "Save". The header has "Shared calendar", the address and "Sign out": no
     calendar's name, no role, no navigation. The address ends in `#/details`.
178. `[K]` `[N]` Press "Save" with nothing typed. → A refusal under each of the three fields, in
     red, every field in fault marked; no request.
179. `[K]` Type a first name. → Its refusal goes as the first key is typed; the other two stay
     until their own field is right.
180. `[=]` Type `#/calendars` in the address by hand, then the address of a calendar. → "Your
     details" stays, and the address is put back to `#/details`.
181. `[K]` `[N]` Fill the three details (section 1) and "Save". → One `PUT /me`, answered with
     the person; "Your details" is gone and "Calendars" is on show, with the invitation to
     "Studio Ada" under "Invitations". No second `GET /me` from the shell.
182. → At 390 × 844 "Your details" and "My details" keep within the width, each refusal wraps
     under its field, and the page does not scroll sideways; the Edit dialog fits the window.
183. `[K]` "Accept", sign out, sign in again. → The week of "Studio Ada" at once: one calendar
     and no invitation waiting. "My details" shows the details typed at check 181.
184. As `admin`, in "Users". → The row of `walk-<tag>-e` shows the name and the postal address
     typed at check 181, "accepted". Remove it. `[=]` The address of the users, typed by hand
     as `alice`. → The week.

## 13. The mail of two dates

Walked as `alice`, then `admin`, after section 12, with `local:lambda` running (section 1;
`docs/EMAIL_ARCHITECTURE.md` sections 6.5 and 9.1). It leaves the mails in the fake mail, until
`local:down`, and the day's counts of the two accounts in the table `mail`: `alice` has none left
today, `admin` four.

185. `[K]` As `alice`, on the week. → After "Next", the button "E-mail…". Press it. → The dialog
     "E-mail the appointments", "Your appointments between the two dates, as an Excel file, to
     your own e-mail address.", "From" and "To" side by side with the Monday and the Sunday of
     the week on show, then "Close" and "Send"; the keyboard in the dialog.
186. `[K]` "Close", "Next", "E-mail…". → The dates of the next week.
187. `[K]` `[N]` Put "From" after "To", "Send". → "Choose two dates, the first not after the
     second, at most 366 days in all."; no request.
188. `[K]` `[N]` Put the week's dates back, "Send". → One `POST /mail/calendar` answered `202`,
     then one `GET /me`; "Send" disabled until then; the dialog stays open and says "On its way
     to a•••@example.com".
189. Open http://localhost:8025. → On top, a mail "Your appointments, …" to `alice@example.com`,
     with the file `my-appointments-<from>-to-<to>.xlsx`. Download it and open it. → One sheet,
     "Appointments": the headings `Date`, `Start`, `End`, `Type`, `Username`, `Status`,
     `Cancelled because`, `Note`, `Booked at`, no names; one row per appointment of `alice` in
     the week, cancelled ones too, and nobody else's.
190. `[K]` Back in the page: "Close", "E-mail…". → Nothing of before: the sentence of what the
     mail holds, the dates of the week, no "On its way", no failure.
191. `[K]` "Send" four times more, each after its answer. → "On its way…" each time. A sixth. →
     "You have asked for as many e-mails as a day allows. Please try again tomorrow."; the fake
     mail has five mails for `alice`, not six.
192. `[K]` Sign out, sign in as `admin`, "E-mail…". → "The whole calendar between the two dates,
     as an Excel file, to your own e-mail address." "Send". → "On its way to a•••@example.com".
193. At http://localhost:8025, the newest mail. → "Calendar, …" to `admin@example.com`, the
     file `calendar-<from>-to-<to>.xlsx`; opened, its headings have `First name` and `Last name`
     after `Username`, and its rows are every person's appointments of the week, with their
     names.
194. → At 390 × 844 the dialog fits the screen, the two dates side by side, "On its way to …"
     breaks inside the line rather than running off, and the page does not scroll sideways.

## 14. The daily e-mail

Walked as `admin`, after section 13, with `local:lambda` running (section 1;
`docs/EMAIL_ARCHITECTURE.md` sections 6.2 and 11). It leaves the mail settings as saved last,
the daily mail in the fake mail until `local:down`, and today's daily mark in the table `mail`.
Checks 200 and 201 need the API restarted with `MAIL_STAGE` `off` in `backend/env.local.json`
then `on` again: do them last, or skip them in a short walk.

195. `[K]` As `admin`, "Settings". → Under the calendar's settings, "Daily e-mail": "Send the
     daily e-mail" ticked and "Hour" `07:00` (the defaults, if nobody saved), "A whole hour, from
     00:00 to 23:00, in the calendar's time zone, Europe/Rome.", the sentence on the two files,
     and "Save daily e-mail".
196. `[K]` `[N]` Type `7:30` in "Hour", "Save daily e-mail". → "The hour must be a whole hour
     from 00:00 to 23:00, such as 07:00." under it, marked; no request. `24` the same.
197. `[K]` `[N]` Type the current hour in Rome, for example `15`, "Save daily e-mail". → One
     `PUT /mail/settings` answered `200`, then one `GET /mail/settings`; "Daily e-mail saved.";
     the field says `15:00`. An edit takes the sentence away. The calendar's settings above are
     unchanged, and their "Save" sent nothing.
198. In a terminal, `npm run mail:daily -w backend`. → `"outcome":"sent"`, `mailCount` 1 (one per
     administrator with an address). At http://localhost:8025, the newest mail: "Calendar: next
     7 days and backup, …" to `admin@example.com` with two files, `calendar-next-7-days-<today>.xlsx` (the booked
     appointments of today and the next six days, with the names) and
     `calendar-backup-from-<1st of last month>.xlsx` (every appointment from then, cancelled
     ones too). Open both.
199. Run it again. → `"outcome":"already_sent"`; no new mail.
200. `[N]` With the API restarted at `MAIL_STAGE` `off`, "Settings". → The calendar's settings
     as before; in place of the daily e-mail's fields, "E-mail is not available yet.", no "Try
     again".
201. Set `MAIL_STAGE` back to `on` and restart the API. → "Daily e-mail" has its fields again.
202. → At 390 × 844 the part fits the screen under the calendar's settings, and the page does
     not scroll sideways.

## 15. A mail through the assistant

Walked as `admin`, after section 14, with the fake Claude and `local:lambda` running (section 1;
`docs/EMAIL_ARCHITECTURE.md` section 7). `alice` has no mail left today after section 13, so
`admin` asks: one of its four left. It leaves one more mail to `admin@example.com` in the fake
mail and the day's count of `admin` at two.

203. `[K]` As `admin`, open the panel and send `fake: e-mail me my appointments of the mail
     journey`. → "Looking at your details…" while it works, then the block "Make this change?"
     with the line "Send the calendar from …day 7 days ahead… to …day 13 days ahead… to
     a•••@example.com.", the dates with the weekday in full, and "Confirm" and "Don't". The whole
     address is nowhere in the panel. Nothing new at http://localhost:8025.
204. `[K]` `[N]` "Confirm". → One `POST /assistant/proposals/<id>/confirm` answered `200`; the
     line says "Done" and the assistant's closing words say the mail is on its way, with no
     address. Within seconds, at http://localhost:8025, a mail "Calendar, …" to
     `admin@example.com` with the file `calendar-<from>-to-<to>.xlsx` of those dates.
205. `[K]` Send the same sentence again, then "Don't". → "Nothing was changed."; no new mail at
     the fake mail.
206. → At 390 × 844 the proposal's line breaks inside the panel, the masked address with it,
     and the page does not scroll sideways.

## 16. The first sign-in: "Choose your password"

Walked as a User of its own, after section 15, or alone on any running stack: it needs only
`local:up`, `local:api` and the page. It makes one User with a temporary password through
`npm run test-user -w backend -- local walk-<tag>-first` (the e-mail
`walk-<tag>-first@example.com`, the name "Test User walk-<tag>-first", an address made up; the
temporary password typed twice, `Walk-<tag>-Temp-1!`), and leaves nothing: the User is deleted
in the Users page at the end (check 214). The new password: `Walk-<tag>-First-2?`.

cognito-local checks neither the challenge's session nor the pool's rule for the new password
(`docs/EMAIL_ARCHITECTURE.md` section 14.1): the page checks the rule itself before it sends
anything, and the end of Cognito's 3 minutes is walked at the deployed page only (check 216).

207. `[K]` Sign in as `walk-<tag>-first` with the temporary password. → In place of the sign-in
     form, "Choose your password", "You signed in as walk-<tag>-first with a temporary password.
     Choose your own password to go on.", the keyboard in "New password". Under it the five
     conditions of the password screen (check 123); under "New password again" "Type the new
     password once more."; "Choose password" out of use; "Cancel". No frame, no header, no
     panel. In the Network panel one request to `/cognito/`, `InitiateAuth`, answered 200.
208. `[K]` In "New password" type `walk`, then go on to `Walk-<tag>-First-2?` one character at a
     time. → Each condition goes from the list as soon as it is met. In "New password again"
     the new password with its last character missing → "The two new passwords are not the
     same."; whole, the sentence goes and "Choose password" can be pressed.
209. `[K]` "Cancel". → The sign-in form again, the username still in its field, the password field
     empty, the keyboard in it, no sentence; nothing sent to `/cognito/`. Sign in again with the
     temporary password. → "Choose your password" again, both fields empty.
210. `[N]` Type `Weak-1` in both fields and press Enter in the second. → Nothing is sent: the
     conditions it misses stay under "New password" and the button stays out of use.
211. `[K]` `[N]` The new password twice, "Choose password". → One request to `/cognito/`,
     `RespondToAuthChallenge`, answered 200; the frame, the header says `walk-<tag>-first` and
     "User", the address ends in `#/week`. Neither password, nor the session, is anywhere in the
     page or the address.
212. `[K]` "Sign out", then sign in with the temporary password. → "The username or the password
     is not correct."; no "Choose your password".
213. `[K]` Sign in with the new password. → The frame, as in check 211. Sign out.
214. Sign in as `admin`, "Users": `walk-<tag>-first` is in the list. Delete it. Sign out.
215. → At 390 × 844, with a new account made by the script (checks 207, 208): the card takes the
     width, the list of conditions and the two buttons wrap inside it, and the page does not
     scroll sideways. Delete the account afterwards (check 214).
216. At the deployed page only (`docs/EMAIL_PLAN.md` step m9, with the operator's test User):
     sign in with the temporary password, wait more than 3 minutes on "Choose your password",
     then "Choose password" with a good one. → The sign-in form, the username in its field,
     "This took too long. Please sign in again."; the temporary password still works.

## 17. The invitation when e-mail is off, and at a phone width

Walked as `admin`, after section 16, or alone on any running stack. Check 217 needs the API
restarted with `MAIL_STAGE` `off`, as check 200 does; it leaves nothing, since nothing is made.

217. `[N]` With the API at `MAIL_STAGE` `off`: in "Users" type `walk-<tag>-off@example.com`,
     "Invite", "Confirm". → In the dialog "E-mail is not available yet."; one
     `POST /calendars/<calendarId>/users` answered 503; the list has no such address. "Back". On
     the row of an invitation that waits, "Send again", "Confirm" → the same sentence.
218. Set `MAIL_STAGE` back to `on` and restart the API. → "Invite" and "Confirm" invite
     again (check 57). Remove what was made.
219. → At 390 × 844 a row wraps inside the list: the name and the address on a first line, the
     postal address and the state under them, the buttons at the row's right end on a line of
     their own, "Send again" and "Remove" together; the dialog's sentence with a long address
     wraps inside the dialog, and the page does not scroll sideways.

## 18. The languages

Walked after section 17, with `local:lambda`, the fake Claude and the fake mail (section 1;
`docs/MULTILANGUAGE_ARCHITECTURE.md` sections 4.3, 6 and 6.3). The rest of the walk is in
English: at their first sign-in of the walk (checks 2 and 40) `alice` and `admin`, who held no
language, were given the page's, English. **What it needs**: a private window of the browser,
whose memory is empty; as `admin`, in "Users", two Users of the run: `walk-<tag>-l`, signed in
at check 225, and `walk-<tag>-i`, left invited; and next week's Monday 09:00–10:00 booked for
`walk-<tag>-l` (note `walk-<tag> lingua`). **What it leaves**: nothing, after check 240, but the
mails in the fake mail and one day's mark of the daily mail. The invitation in Italian cannot be
walked locally (cognito-local prints its own, in English): it is looked at in the cloud
(`docs/MULTILANGUAGE_PLAN.md` phase B, item 8).

**The sign-in screen.**

220. `[K]` Sign out. → Under the form, "Language" and a list holding "English" and "Italiano",
     each language under its own name, "English" chosen.
221. `[K]` Type `alice` and a wrong password, "Sign in", then choose "Italiano". → At once, with
     no reload: "Calendario condiviso", "Nome utente", "Password", "Accedi", "Lingua"; the
     failure said again in Italian; the username and the password typed still in their fields.
     `[=]` In the Elements panel, `<html lang="it">`.
222. Reload the page. → The login in Italian, "Italiano" chosen: the browser remembers it (in
     the Application panel, Local Storage, `shared-calendar.language` is `it`). Choose
     "English", reload. → English. Choose "Italiano" again.
223. `[=]` In a private window of a browser whose first language is Italian (in Chrome:
     Settings, Languages, Italian at the top), nothing remembered. → The login in Italian. With
     another language at the top (not Italian, not English): in English, the local page's
     default. Put the browser's languages back.

**The account's language.**

224. `[N]` With "Italiano" chosen, sign in as `admin`, who holds English. → One request to
     `/cognito/` ending in `GetUser`; then the frame, in English from the first moment
     ("Administrator", "Week"), with no Italian frame before it, and no `UpdateUserAttributes`.
     Sign out. → The login in English: the browser's memory followed the account.
225. Choose "Italiano"; sign in as `walk-<tag>-l` with the temporary password of cognito-local's
     log (section 1). → "Scelga la sua password", its conditions in Italian, no list of
     languages on show. The new password twice, "Scegli la password". → The frame in Italian:
     "Utente", "Settimana", "Appuntamenti", "I miei dati", "Password", "Esci".
226. `[N]` → After the `RespondToAuthChallenge`, one `GetUser` before the frame showed, then one
     `UpdateUserAttributes` answered 200: the page wrote its language to an account that held
     none. Sign out, choose "English", sign in as `walk-<tag>-l`. → The frame in Italian from
     the first moment; no `UpdateUserAttributes`; after "Esci" the login is in Italian.

**"My details": "Language".** As `walk-<tag>-l`, in Italian.

227. `[K]` `[N]` "I miei dati". → Under the details, "Lingua", with "Italiano" chosen; no
     "Modifica", the sentence "Per modificare i suoi dati, si rivolga all’Amministratore.".
     Choose "English". → No button to press: the list out of use for a moment, then the frame
     entered again at `#/me`, in English: "My details", "Language" on "English", "User". One
     `UpdateUserAttributes` answered 200 and no `GetUser`. Choose "Italiano". → Italian again,
     at `#/me`.
228. Go offline and choose "English". → Under the list "La lingua non è stata cambiata. Il server
     non è raggiungibile. Controlli la connessione e riprovi."; the list back on "Italiano", the
     page still in Italian. Go online.
229. `[K]` Sign out, sign in as `admin`, "My details". → "Language" under the details, the button
     "Edit" beside it. Choose "Italiano". → The frame at `#/me` in Italian: "I miei dati",
     "Amministratore", "Settimana", "Impostazioni", "Utenti", "Disponibilità", "Password",
     with "Modifica" and "Lingua" on "Italiano".

**Every screen in Italian.** At 1280 × 800 and at 390 × 844. What a person typed stays as typed
(the types "Piscina" and "Studio", notes, usernames, names, addresses), and so does the time
zone's name, `Europe/Rome`.

230. As `admin`, in Italian: the week (next week, a slot's book dialog with "Per", "Inizio",
     "Fine", the detail dialog of an appointment, "E-mail…", the banner of a move);
     "Impostazioni" with a refused value and "E-mail giornaliera"; "Utenti" with the dialog of a
     deletion ("Mantieni") and "Invia di nuovo l’invito" on `walk-<tag>-i`; "Disponibilità" with
     a single date, "Solo questo giorno…" and the dialog that confirms; "I miei dati" with
     "Modifica"; "Password"; the assistant's panel open. → No English word anywhere; no text cut,
     none over another; every button inside its dialog; the page does not scroll sideways.
231. As `alice`: "My details", "Italiano". Then the week, a booking and its detail dialog,
     "Appuntamenti" with "Prossimi", "Storico" and a period refused ("Scelga entrambe le date."),
     "Password". → The same as check 230.
232. → The dates in Italian: the week's label (such as "30 nov – 6 dic 2026"), the days ("lun 30
     nov"), a date in full under "Un singolo giorno" ("mercoledì 6 gennaio 2027"), "Prenotato da lei
     il …" in the detail, the pattern form's days "lunedì" to "domenica", in lower case as
     decided (`docs/MULTILANGUAGE_PLAN.md` section 8); the times as in English (09:00). The
     week's legend sorted by name in Italian: "Piscina", then "Studio".
233. → The tight places, at both widths: the detail dialog's "Chiudi", "Modifica", "Annulla
     appuntamento" readable, the last on a second row of its own when the dialog is narrow; the
     narrow tab "Pieno" whole beside an appointment (as `admin`); a row of "Utenti" on one line
     at 1280, its buttons together at its right end, and at 390 together on a line of their own.
234. Go offline, press "Settimana successiva". → "Il server non è raggiungibile. Controlli la
     connessione e riprovi." above the week. Go online, "Oggi".

**The padded test language** (`docs/MULTILANGUAGE_ARCHITECTURE.md` section 6.3, rule 4).

235. Open http://localhost:5173/?padded with "English" chosen on the sign-in screen, and walk the
     screens of check 230 as `admin` and of check 231 as `alice`, at both widths, each account
     first put back to "English" in "My details": `?padded` pads the language the account holds,
     Italian after checks 229 and 231. → Every text
     between ⟦ ⟧, lengthened with ·; a word with no marks, other than what a person typed and
     the digits of a time list, is a text the page missed. Nothing cut that matters: the narrow
     tab "⟦Full··⟧" loses its last marks, as accepted (`docs/MULTILANGUAGE_PLAN.md` section 8).
     At the deployed page `?padded` changes nothing.

**The assistant's panel.** As `walk-<tag>-l`, in Italian, with no conversation.

236. `[N]` Open the panel. → "Assistente", "Nuova conversazione", "Chiudi", "Questa
     conversazione è elaborata da Claude di Anthropic.", "Messaggio", "Invia", "10 messaggi
     rimasti oggi"; nothing in English.
237. `[N]` Send `Guten Tag, hören Sie mich?`. → The `POST /assistant/messages` carries
     `"language":"it"`. The fake Claude's answer, in English as every answer of the fake, shows
     the application's line: "The language of this conversation is Italian", the formal "lei"
     and the three words "orario settimanale", "orari propri del giorno", "finestra
     aggiuntiva". "9 messaggi rimasti oggi". Press "Nuova conversazione".

**The mails and the Excel files** (`docs/EMAIL_ARCHITECTURE.md` sections 6.5 and 11).

238. `[K]` As `walk-<tag>-l`, in next week, "E-mail…", "Invia". → "In arrivo a
     w•••@example.com". At http://localhost:8025, the newest mail: "I suoi appuntamenti, dal
     lun 30 nov 2026 al dom 6 dic 2026" (with the week's own dates), its text and its footer in Italian,
     the file `miei-appuntamenti-dal-<from>-al-<to>.xlsx`. Opened: the sheet "Appuntamenti", the
     headings `Data`, `Inizio`, `Fine`, `Tipo`, `Nome utente`, `Stato`, `Motivo
     dell'annullamento`, `Nota`, `Prenotato il`; the row of `walk-<tag> lingua` "prenotato"; its
     date written `YYYY-MM-DD` and its times `09:00`, `10:00`, as in English. (The same mail by
     `npm run mail:send -w backend -- mine walk-<tag>-l <from> <to>`, which counts nothing:
     `docs/COMMANDS.md`.)
239. As `admin`, in Italian, "E-mail…", "Invia". → A mail "Calendario, dal …", the file
     `calendario-dal-<from>-al-<to>.xlsx`, with `Nome` and `Cognome` after `Nome utente`. Then
     `npm run mail:daily -w backend -- <instant>`, the instant a later day at the hour saved in
     "E-mail giornaliera", in UTC (Rome is UTC+1 in winter). → `"outcome":"sent"`; the mail
     "Calendario: prossimi 7 giorni e copia di sicurezza, …" with
     `calendario-prossimi-7-giorni-<date>.xlsx` and `calendario-copia-dal-<date>.xlsx`, both in
     Italian.
240. Clean up: as `admin` cancel `walk-<tag> lingua`, delete `walk-<tag>-l` and `walk-<tag>-i`,
     choose "English" in "I miei dati"; as `alice` choose "English" in "My details"; on the
     sign-in screen, "English". → The frame and the login in English again; the users are the
     seed's. The console shows, besides the known report of `zod`, nothing new.

## 19. "Calendars", and the week across calendars

Walked on the local stack as it is seeded: two calendars, "Studio Ada" (`admin`; `alice`,
`carla`) and "Studio Bruno" (`bruno`; `alice`, `dario`), and for `alice` an appointment in each
on next week's Tuesday (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 6.2 and 13). **What it
needs**: one person of the run, `walk-<tag>-k@example.com`, invited by both Administrators at
checks 242 and 243 and brought as far as "Your details" (checks 177 to 181). **What it leaves**:
nothing: the person's account ends at check 252. It spends two invitations of "Studio Ada" and
two of "Studio Bruno".

241. `[K]` Sign in as `alice`. → "Calendars", at `#/calendars`: no "Invitations"; under "Your
     calendars" two rows, "Studio Ada" and "Studio Bruno", each with "User", "Open" and "Leave
     this calendar". The navigation is "Calendars", "My details" and "Password"; the header has
     no calendar's name, no role and no link "Calendars"; the assistant's bar is at the bottom,
     as inside a calendar (check 272).
242. `[K]` Press "Open" on "Studio Ada". → The week of that calendar, the address
     `#/calendars/<calendarId>/week`; the header says "Studio Ada", then the link "Calendars",
     the address signed in with and "User". Press "Calendars" in the header. → Back on
     "Calendars". Sign out; as `admin` then as `bruno`, in "Users", invite
     `walk-<tag>-k@example.com`. → As `admin` and as `bruno` the sign-in lands on the week at
     once: one calendar, and its "Calendars" shows one row with "Administrator", "Open" and no
     "Leave this calendar".
243. `[K]` Sign in as `walk-<tag>-k` and save the details. → "Calendars": under "Invitations"
     two rows, "Studio Ada" and "Studio Bruno", each with "User", "Accept" and "Decline"; under
     "Your calendars" the sentence "You have no calendar yet."
244. `[K]` `[N]` "Decline" on "Studio Bruno". → One
     `POST /me/invitations/<calendarId>/decline`, then one `GET /me`; the row is gone, with no
     question asked. While the answer is under way both rows' buttons are out of use.
245. `[K]` `[N]` "Accept" on "Studio Ada". → One `POST /me/invitations/<calendarId>/accept`;
     "Invitations" is gone, and "Studio Ada" is under "Your calendars" with "User", "Open" and
     "Leave this calendar". The person stays on "Calendars".
246. `[2]` As `bruno`, in "Users". → The row of `walk-<tag>-k` has the address alone and
     "declined" in red, with "Remove" and no "Send again". Type the same address and "Invite",
     "Confirm". → Invited again: the row says "invited".
247. `[2]` As `admin`, withdraw an invitation while its person has "Calendars" on show, then
     have the person press "Accept". → Above the invitations: "This invitation is no longer
     waiting: it was withdrawn, or it has been answered already."; the lists are read again and
     the row is gone.
248. `[K]` As `walk-<tag>-k`, come back to the tab. → "Invitations" shows "Studio Bruno" again
     with no reload: the screen reads again when the page becomes visible. "Accept". → Two
     calendars.
249. `[K]` "Leave this calendar" on "Studio Ada". → A dialog "Leave this calendar" asks "Leave
     Studio Ada? Your appointments still to come in it will be cancelled. This cannot be
     undone."; the keyboard is on "Stay". Press Enter, then the button again and the Escape key.
     → Nothing left.
250. `[K]` `[N]` The button again, then "Leave this calendar" in the dialog. → One
     `DELETE /me/calendars/<calendarId>`, answered 200; the dialog closes and the row is gone;
     the person is still signed in, with "Studio Bruno" alone.
251. `[=]` Type the address of "Studio Ada"'s week by hand. → "Studio Bruno"'s week: the one
     calendar left is the landing. Come back to "Calendars" by the header's link.
252. `[K]` `[N]` Leave "Studio Bruno" the same way. → Answered 204. The sign-in screen, with, in
     green above the form: "You left your last calendar, so your account was closed. To come
     back, ask an Administrator for a new invitation." Sign in with the same address and
     password. → "The e-mail address or the password is not correct."; the green sentence is
     gone.
253. As `alice`, open "Studio Ada" and show next week. → On Tuesday, 09:00–10:00, a striped
     block, "09:00–10:00 you have another appointment", in place of a free slot: it cannot be
     pressed and names no calendar. Her own appointments of this calendar are drawn as always.
     Open "Studio Bruno" by "Calendars": the same hour is her appointment there, and no striped
     block stands on it.
254. As `admin`, the same week. → No striped block: an Administrator learns nothing of a User's
     other calendars. An appointment whose person's account is gone is named "Former user", in
     the week and in its detail.
255. `[K]` In Italian ("My details", "Italiano") and with `?padded` (check 235): "Calendars",
     "Your details", "My details" with its dialog, "Users" with its two dialogs and the week's
     striped block. → No English word left in Italian ("Calendari", "Inviti", "I suoi
     calendari", "Lascia questo calendario", "Resta", "invito in attesa", "ha accettato", "ha
     rifiutato", "Invia di nuovo", "Rimuovi", "ha un altro appuntamento"); with `?padded` every
     word is between ⟦ and ⟧ but the names, the addresses and the details people typed. Put the
     languages back.
256. → At 390 × 844: on "Calendars" a row's name and role are on a first line and its buttons
     together on a second, at the right end; the dialogs fit the window; the striped block's
     words are on one line; the page does not scroll sideways. The header has two rows: the
     title on the first, with the calendar's name and "Calendars" while a calendar is on
     screen; the address signed in with, the role inside a calendar, and "Sign out" on the
     second. No word is broken in the middle and nothing overlaps, in English, in Italian and
     with `?padded`; a name or an address too long for its row ends with "…".

## 20. A super-user: "All calendars", and inside a calendar

Walked on the local stack as it is seeded: the super-user `superuser@example.com`, whose
password is in `docs/COMMANDS.md` section 3, and the two calendars "Studio Ada" and "Studio
Bruno" (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 7 and 13). **What it needs**:
`npm run local:lambda -w backend` and the fake mail at http://localhost:8025 (section 1): a
deletion's last mail is the mailer's, which then starts the function that erases the calendar.
**What it makes**: one calendar of the run, `Walk <tag>`, renamed twice on the way, and its
Administrator `walk-<tag>-c@example.com`. **What it leaves**: nothing: the calendar is deleted at
check 268 and the Administrator's account ends with it; the two seeded calendars are never
renamed, deleted or written in. It spends invitations of the new calendar only, none of the
seeded calendars' 20 of the day.

257. `[K]` `[N]` Sign in as `superuser@example.com`. → "All calendars", at `#/calendars`, never
     "Your details": the form with "Calendar name", "Administrator's e-mail address" and "New
     calendar", then two rows: "Studio Ada", "Administrator: admin@example.com (accepted)", "2
     users"; "Studio Bruno", "Administrator: bruno@example.com (accepted)", "2 users"; each with
     "Open", "Rename" and "Delete", and no "Send again". The navigation is "Calendars", "My
     details" and "Password"; the header has no calendar's name, no role and no link
     "Calendars"; the assistant's bar is at the bottom. The requests: `GET /me`, then
     `GET /calendars` before anything is shown, and `GET /calendars` once more by the screen.
258. `[K]` `[=]` `[N]` Press "New calendar" with both fields empty. → Under the first, in red:
     "A calendar's name has 1 to 60 characters, on one line."; under the second: "An e-mail
     address, such as anna.rossi@example.com, of at most 254 characters."; no request, no
     dialog. Type a name, then an address: each refusal goes as its field becomes right.
259. `[K]` Type `studio ada`, in small letters, and `walk-<tag>-c@example.com`; "New calendar".
     → A dialog "Please confirm" says "The calendar studio ada will be created, and an invitation
     to be its Administrator sent to walk-<tag>-c@example.com.", with "Back", which has the
     keyboard, and "Confirm". Nothing is sent yet. "Confirm". → In the dialog, "Another calendar
     has this name already. Choose another name."; the title, "Back" and "Confirm" stay. "Back".
     → The form keeps what was typed.
260. `[K]` Change the name to `Walk <tag>` and the address to `superuser@example.com`; "New
     calendar", "Confirm". → "This address is a super-user's, who cannot be a calendar's
     Administrator. Choose another address." "Back"; the list still has two rows.
261. `[K]` `[N]` Type ` Walk <tag> ` and ` Walk-<tag>-C@Example.com `, with the spaces and the
     capitals; "New calendar". → The question names `Walk <tag>` and `walk-<tag>-c@example.com`.
     "Confirm". → One `POST /calendars`, answered 201; the dialog has no title any more and
     says "The calendar Walk <tag> was created. An invitation was sent to
     walk-<tag>-c@example.com."; one button, "Close", has the keyboard. Behind it the form is
     empty and the list has a third row: "Walk <tag>", "Administrator: walk-<tag>-c@example.com
     (invited)", "0 users", with "Open", "Send again", "Rename" and "Delete". "Close".
262. `[K]` "Send again" on that row. → The same dialog: "The invitation to be the Administrator
     of Walk <tag> will be sent again to walk-<tag>-c@example.com." "Confirm". → On the local
     stack, in the dialog: "Something went wrong on the server. Please try again in a moment.",
     with the title, "Back" and "Confirm" still there, since cognito-local cannot send Cognito's
     invitation again to a person who never signed in (`docs/COMMANDS.md` section 3.1); at the
     deployed page "The invitation was sent again
     to walk-<tag>-c@example.com.", with "Close" alone. Close the dialog. The rows of the two
     seeded calendars have no "Send again".
263. `[K]` `[N]` "Rename" on the row. → A dialog "Rename this calendar": the field "Calendar
     name" holds `Walk <tag>` and has the keyboard; "Cancel" and "Save". Empty the field and
     "Save". → The refusal of check 258 under the field; no request. Type `Studio Bruno`,
     "Save". → In the dialog, "Another calendar has this name already. Choose another name.";
     it stays open with what was typed. Type `Walk <tag> two`, "Save". → One
     `PUT /calendars/<calendarId>`, answered 200; the dialog closes and the row says "Walk
     <tag> two". "Rename" again, then the Escape key. → Nothing renamed.
264. `[K]` "Open" on the row. → The week of that calendar, at `#/calendars/<calendarId>/week`;
     the header says "Walk <tag> two", the link "Calendars", the address signed in with and
     **"Super-user"**; the navigation is the Administrator's: "Week", "Settings", "Users",
     "Availability", "My details", "Password", and no "My appointments". Go through the six:
     the week, with no hours yet; "Settings", with "These are the default settings: nobody has
     saved them yet."; "Users", with "There are no users yet."; "Availability", with no type;
     "My details", the super-user's own; "Password". → None says a failure. Open "Studio Ada"
     the same way by "Calendars". → Its week with its appointments, each with its User's name,
     as `admin` sees it.
265. `[K]` `[N]` Back in "Walk <tag> two", in "Settings", the last part, "Calendar name". → The
     field "Name" holds `Walk <tag> two`; the button is "Save name". Empty it and press the
     button. → The refusal of check 258; no request. Type `Walk <tag>` and "Save name". → One
     `PUT /calendars/<calendarId>`; "Name saved." in green under the field; **the header says
     "Walk <tag>" at once**; one `GET /calendars` follows, and no `GET /me`. Type a letter in
     the field. → "Name saved." goes. Take the letter away again.
266. `[2]` `[N]` In the second window sign in as `walk-<tag>-c@example.com` with the temporary
     password of cognito-local's log (section 1); choose a password (check 207) and save the
     details (check 177). → "Calendars": under "Invitations" the row "Walk <tag>" with
     "Administrator", "Accept" and "Decline". "Accept", then "Open". → The week; the header
     says "Administrator"; the navigation is the same six. In "Settings", "Calendar name", type
     `Walk <tag> three` and "Save name". → "Name saved.", the header says "Walk <tag> three",
     and one `GET /me` follows. "Calendars" in the header. → The row says "Walk <tag> three".
     In the first window go to "My details" and back to "Calendars". → The row says "Walk <tag> three",
     "(accepted)", and has no "Send again".
267. `[K]` `[N]` As the super-user, "Delete" on that row. → A dialog "Delete this calendar"
     asks "Delete Walk <tag> three? Everything it holds will be deleted: its appointments, its
     availability, its Users. Its Users are not told. A last backup of its appointments is
     e-mailed to its Administrator and to the super-users. This cannot be undone."; under it
     the field "To confirm, type the calendar's name", empty, then "Keep" and "Delete". Press
     "Delete" with the field empty. → "The name typed is not this calendar's. Type it as it is
     shown."; no request. Type `Studio Ada` and "Delete". → One `DELETE`, answered 409; the same
     sentence; the dialog stays open. "Keep". → Nothing deleted: three rows, as before.
268. `[K]` `[N]` "Delete" again; type `walk <tag> three`, in small letters; "Delete". → One
     `DELETE /calendars/<calendarId>` whose body is the name, answered 202; the dialog closes.
     For a few seconds the row says "being deleted", in red, and has one button, "Delete
     again": no "Open", no "Rename". The two seeded rows are as they were.
269. `[K]` If the row is still there, "Delete again". → The dialog asks "Walk <tag> three is
     being deleted. Start its deletion again? No second e-mail is sent.", with the same field.
     "Keep".
270. `[=]` `[2]` Leave the tab and come back to it, or go to "My details" and back to
     "Calendars", until the list is read again after the deletion ended. → Two rows, "Studio
     Ada" and "Studio Bruno". Type the address of the deleted calendar's week by hand. → "All
     calendars": a calendar that is gone is not entered. In the second window, sign out and in
     again as `walk-<tag>-c@example.com`. → "The e-mail address or the password is not
     correct.": the account ended with its only calendar.
271. `[=]` Open the fake mail, http://localhost:8025. → Two mails with the subject `Calendar
     "Walk <tag> three": deleted, last backup`, one to `superuser@example.com` and one to
     `walk-<tag>-c@example.com`, each with one Excel file, `calendar-last-backup-<date>.xlsx`;
     no second pair after check 269.
272. `[K]` `[N]` On "All calendars", reach the field "Message" of the assistant's bar and send
     `Hello, can you hear me?` (section 6). → The panel opens; the answer is "Hello. I am the
     assistant of the shared calendar." The body of `POST /assistant/messages` holds the text
     and the language, and **no calendar**. The bar is on "My details" and "Password" too.
     "Open" on "Studio Ada", and open the panel there. → The same conversation, read again.
     Sign out; as `alice`, on "Calendars". → The same bar; a message sent from there carries no
     calendar either.
273. `[K]` As the super-user, in Italian ("My details", "Italiano") and with `?padded` (check
     235): "All calendars" with its three dialogs (the last look at check 261's point, before
     "Confirm": "Back" closes it and nothing is made), the header inside a calendar and
     "Settings" with "Calendar name". → No English word left in Italian ("Tutti i calendari",
     "Nome del calendario", "Indirizzo e-mail dell’Amministratore", "Nuovo calendario",
     "Amministratore: admin@example.com (ha accettato)", "2 utenti", "Apri", "Rinomina",
     "Elimina", "Rinomina questo calendario", "Elimina questo calendario", "Per confermare,
     scriva il nome del calendario", "Superutente", "Salva il nome"); with `?padded` every word
     is between ⟦ and ⟧ but the calendars' names and the addresses. Put the language back.
274. → At 390 × 844: the form's two fields and its button are inside the window; a row's
     name, Administrator and number of Users wrap rather than leave the row, an address
     breaking where it must, and its buttons stay together at the right end; the three dialogs fit the window, the deletion's question on several lines with
     its field and both buttons in reach; the header has two rows, outside a calendar the title,
     then the address and "Sign out", inside one the second row says the address, "Super-user"
     and "Sign out" (check 256); the page does not scroll sideways. No
     word is broken in the middle and nothing overlaps, in English, in Italian and with
     `?padded`.
