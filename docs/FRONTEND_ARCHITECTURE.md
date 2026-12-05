# Front end — Architecture: the view layer

| | |
|---|---|
| Status | v49 (2026-12-04): the settings' part "Assistant", the keys of a calendar in "All calendars", and the assistant's panel offered and worded by the calendar that pays (`docs/CALENDAR_KEYS_PLAN.md` step ck9; sections 6 and 6.1). v48 (2026-12-02): the top of the week stays at the window's top while the hours scroll (`docs/PAGE_PHONE_PLAN.md` step p4; section 4). v47 (2026-12-02): the week on a phone opens on today (`docs/PAGE_PHONE_PLAN.md` step p3; section 4). v46 (2026-12-02): the button beside every password field that shows it (`docs/PAGE_PHONE_PLAN.md` step p2; section 4). v45 (2026-12-02): one way to collapse the assistant's panel, its heading's button (`docs/PAGE_PHONE_PLAN.md` step p1; section 6.1). v44 (2026-12-02): the assistant's panel above a phone's keyboard (`docs/ASSISTANT_PHONE_PLAN.md` step a2; section 6.1). v43 (2026-12-02): every field's text at 16 px on a phone (`docs/ASSISTANT_PHONE_PLAN.md` step a1; section 3, rule 13). v42 (2026-12-02): the deploy's two lanes (`docs/TEST_LEVELS_PLAN.md` step t6; section 13.6). v41 (2026-12-01): a calendar's own privacy notice, the settings' part that writes it and the dialog that shows it (`docs/GDPR_PLAN.md` step y3; section 6). v40 (2026-12-01): the privacy notice of the platform at `#/privacy` and its two links (`docs/GDPR_PLAN.md` step y2; section 6). v39 (2026-12-01): the postal address is optional (`docs/GDPR_PLAN.md` step y1); no screen added. v38 (2026-12-01): the walk has its files in the repository (section 8; decision 130 rewritten); nothing of the page changed. v37 (2026-11-30), deployed with `v4.0.0`: **the forgotten password**, two steps in the login's place, from "Forgot your password?" on the sign-in screen (sections 4, 5.1 and 6; decisions 240 to 242). v36 (2026-11-29, `docs/MULTI_CALENDAR_PLAN.md` step cal15), deployed with `v4.0.0`: **the super-user's screens**. "All calendars", in the place of "Calendars" for a super-user: every calendar, "New calendar" with a last look, "Send again", "Rename", "Delete" with the name typed, a calendar being deleted; "Calendar name" at the end of the settings; a super-user inside a calendar, with the Administrator's screens, the name from `GET /calendars` and "Super-user" in the header; the assistant's panel outside a calendar (sections 4, 5.1, 6 and 6.1; decisions 233 to 239). v35 (2026-11-29, `docs/MULTI_CALENDAR_PLAN.md` step cal14), deployed with `v4.0.0`: **the person's screens**. "Calendars", the screen outside every calendar, with the invitations to answer and the calendars to open or leave; "Your details", asked before anything else while a detail is missing; "My details" for every person, inside a calendar and outside, with "Edit"; the users screen by invitation: an address invited, each link's state, "Send again", "Remove"; who lands where at the sign-in (sections 4, 5.1 and 6; decisions 227 to 232). v34 (2026-11-29, `docs/MULTI_CALENDAR_PLAN.md` step cal13), deployed with `v4.0.0`: **the shell inside a calendar**. The address of a screen holds its calendar, `#/calendars/<calendarId>/<screen>`; the shell asks `GET /me` once when a person arrives and reads the calendars and the role in each from it; the services and logic objects are made per person and per calendar (section 6; decisions 223 to 226). v33 (2026-11-28, `docs/MULTILANGUAGE_PLAN.md` phase B item 7): the users row, the navigation's strip and the panel's heading kept within a phone's width and an Italian row on one line at a desktop width (its change log). v32 — **the page in every language of the calendar**, English and Italian, deployed as `v3.1.0` (2026-11-27, `docs/MULTILANGUAGE_PLAN.md` steps l3 to l5 and l8 and its phase B item 3): every word in `frontend/src/texts/`, keys in `index.html`, the page's first language from this browser, the choice on the sign-in screen and in "My details", the account's language read at sign-in, the frame entered again on a change (sections 3 to 6, 12.4, decisions 217 to 222). v31 — the invitation on the users screen: a last look at the address before "Confirm", the answer that says where the invitation went, each User's state, "Resend invitation"; no password shown (2026-11-25, `docs/EMAIL_PLAN.md` step m8; sections 4, 5.1, 8 and 11). v30 — "Choose your password", the first sign-in with a temporary password, in the login's place (2026-11-25, `docs/EMAIL_PLAN.md` step m7; sections 4, 5.1 and 6). v29 — the settings' section "Daily e-mail", the Administrator's (2026-11-25, `docs/EMAIL_PLAN.md` step m5; sections 4, 5.1 and 6). v28 — the week's "E-mail…" dialog, for both roles (2026-11-25, `docs/EMAIL_PLAN.md` steps m3 and m4; sections 4, 5.1 and 6). v27 — the four facts of a person on the users screen, its Edit dialog, and the screen "My details" (2026-11-25, `docs/EMAIL_PLAN.md` steps m1 and m2; sections 4, 5.1 and 6). v26 — a short appointment that shares its width shows its start and its User (2026-11-25, `docs/WINDOW_HOURS_PLAN.md` step w5, section 5.1, decision 203). v25 — **the end of a window chosen as an hour** (2026-11-25, `docs/WINDOW_HOURS_PLAN.md` step w4, brief `prompts/13-slots-and-windows/slot-s09-step-w4-implementation.md`, from `docs/SHARED_CALENDAR_SPEC.md` decision D33): in the four forms of a window the end's minute is the start's and its hours follow the start, the start's hour 23 offers 00 only, and a window not whole hours is refused under "End" (sections 4, 5.1 and 11, decisions 201 and 202); the book dialog unchanged. v24 — **times on 5-minute steps on the screens** (2026-11-25, `docs/SLOT_STEP_PLAN.md` steps s4 and s5, brief `prompts/13-slots-and-windows/slot-s04-pair-s4-s5-implementation.md`): each time an hour and a minute, a start chosen setting the end one hour later, and a short appointment drawn 15 minutes tall (sections 4, 5.1 and 11, decisions 195 to 200); released with the time lists of a date's window widened on a phone (`docs/SLOT_STEP_PLAN.md` step s6, `docs/RUNBOOK.md` section 5.9). v23 — the assistant's panel says a refused change for the person's role (2026-11-24, `docs/CAPACITY_PLAN.md` step u6, section 6.1). v22 — **the capacity of a type on the screens** (2026-11-24, `docs/CAPACITY_PLAN.md` step u5, brief `prompts/11-capacity/e15-step-u5-implementation.md`): a slot's places, the Administrator's full slot and a slot under appointments as a tab beside them, the Administrator's overlapping appointments side by side or as one block with its list, "Book anyway" after `slot_taken`, the `user_busy` sentences that name the appointment in the way, a type's capacity in the form and in the dialog "Edit type" (sections 4, 5.1 and 11); walked against the local stack (`docs/FRONTEND_WALK.md` section 10). v21 — **the password screen built** (2026-11-23, `docs/CHANGE_PASSWORD_PLAN.md` step p3, brief `prompts/10-change-password/e05-step-p3-implementation.md`): a sixth screen, "Password", last for both roles (section 6), its logic in section 5.1, the login's "Password changed" and the reaction of the shell to a change (section 6), the bundle's fourth constant (section 12.1); walked against the local stack (`docs/FRONTEND_WALK.md` section 9). v20 — the view layer **implemented** (2026-11-20; the assistant's panel of section 6.1 on 2026-11-22, `docs/CONVERSATIONAL_PLAN.md` step c12, walked at step c13 on 2026-11-23); **the hosting and the deployment decided** (2026-11-21, section 13, brief `prompts/08-frontend-deploy/93-deploy-frontend.md`), **written** (`docs/FRONTEND_DEPLOY_PLAN.md` step 70, 2026-11-21, brief `prompts/08-frontend-deploy/94-step-70-implementation.md`: the template, the deploy command and its gate) **and deployed** (step 72, 2026-11-21, brief `prompts/08-frontend-deploy/96-step-72-implementation.md`): the stack `shared-calendar-web` exists and the page is in use at the address of its output `PageUrl`; section 13 says what is built and deployed, with how each thing was seen. `docs/FRONTEND_DEPLOY_PLAN.md` is done (its step 73, 2026-11-21, brief `prompts/08-frontend-deploy/97-step-73-implementation.md`), **with checks at the deployed page still owed**: a refresh with the revoked token refused by the real Cognito, a session renewed after its fifteen minutes, "Sign out" with the network off, a reload and the console, and the rest of the walk with the phone width (the open items of `docs/RUNBOOK.md` section 5.5); **logout is built** (step 71, 2026-11-21, brief `prompts/08-frontend-deploy/95-step-71-implementation.md`: `docs/FRONTEND_SERVICES.md` v8, section 20; here sections 6 and 13.7), proven against the local stack, and at the deployed page as far as the revocation answered 200. Every screen of `docs/FRONTEND_VIEW_PLAN.md` section 3 exists in `frontend/`, tested and walked in a browser against the local stack (`docs/FRONTEND_WALK.md`); the plan's steps 60 to 69 are done (briefs `prompts/07-frontend-views/83-step-60-implementation.md` to `prompts/07-frontend-views/92-step-69-implementation.md`). What is built: the build and dev-server commands and the tests' environment (section 12); the shell with its navigation (section 6); the logic layer (section 5.1); the login; the week calendar with booking, cancelling, the note and the change; a User's "My appointments"; and the Administrator's settings, users and availability (the types, the weekly patterns and a single date). The fallback of section 7 was not needed; what the code became, and the verdict on the fallback, are in sections 7.1 and 7.2; section 3, rule 12 was reworded after it. Windows of whole hours (`docs/SHARED_CALENDAR_SPEC.md` decision D33) are on the page, v25, with v26, and deployed (`docs/WINDOW_HOURS_PLAN.md` step w5, `docs/RUNBOOK.md` section 5.10). |
| Scope | How the views of the front end are written: the technology, the layers and which may use which, the rules of a view, the logic between the services and the views, the shell, the tests, the folders; and, since v13, how the page is hosted and deployed (section 13) |
| Not in scope | Keeping the session across a reload, the size of the bundle, a domain of our own: open points of section 10, none of which blocked the deployment. The design of the logout service: it is `docs/FRONTEND_SERVICES.md` section 20; section 13.7 here keeps the direction and what follows from it for the page |
| Depends on | `docs/FRONTEND_SERVICES.md` v9 (the services the views use, the sign-out and the assistant among them) and, for the shell of section 6 and the person's screens, v20 (the services of a calendar, `MeService`, `UsersService`) and, for the super-user's screens, v21 (`CalendarsService`), with `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 7, 9.1, 9.2 and 13, `docs/MULTILANGUAGE_ARCHITECTURE.md` (the languages: sections 5 and 6), `docs/SHARED_CALENDAR_SPEC.md` section 16.8 (what the views need), `docs/FOLDER_STRUCTURE.md` section 7, `docs/FRONTEND_VIEW_PLAN.md` (the order of work of the views), `docs/FRONTEND_DEPLOY_PLAN.md` (the order of work of the hosting) |
| Why this choice | `docs/FRONTEND_VIEW_OPTIONS.md` v3: the options compared (plain HTML/CSS, `lit-html`, Lit, React, Angular, Svelte) and the reasons. Not repeated here |

### Change log

| Version | Date | Change |
|---|---|---|
| v1 | 2026-11-16 | First version: the view layer. Plain HTML and CSS with one TypeScript module script; `lit-html` as the fallback for a single view. Everything else is an open point (section 10). |
| v2 | 2026-11-19 | Plan step 60. The open points O4 (esbuild: the build and the dev server), O6 (`happy-dom`, the views inside the 100 % line coverage) and O8 (English only) are decided, with their details in the new section 12. Section 4: the login view takes the part of the `LoginService` it uses. Section 6: the shell's two functions, the header, "Sign out". Section 8: how the tests get their document, and what `happy-dom` does not emulate of the native `<dialog>`. Section 9: the tree as built, the two lint rules in place. Section 11: decisions 15 to 21. |
| v3 | 2026-11-19 | Plan step 61: the logic layer and the week calendar, read-only. Section 4: the login shows a failure in plain words; the week's templates as built (a slot is a plain element until it does something). Section 5: the logic layer as built: its three files, "now" passed in, "today" in the default time zone and the limit of that, the offset rule and the lanes for the night the clocks go back, the `WeekScreen` as it is. Section 6: the table of screens, the address read and put right, what a session owns. Section 8: the logic's tests run with a browser zone far from the calendar's. Section 9: the tree. Section 10: new open point O9, the size of the bundle. Section 12.1: the size at step 61. Section 12.4: the interim ended. Section 11: decisions 22 to 31. |

| v5 | 2026-11-19 | Plan step 63: editing the note and changing an appointment. Section 4: the detail's fixed form for the note, two actions with their own "asked" in one dialog, the book dialog's second mode (the confirmation of a change) and how its two modes are kept apart, the banner. Section 5.1: the detail's three actions and its one sentence, the moving state of the week screen (what starts it, what ends it, what does not), the reloads after a note and a change, the argument of `change`, the known limit of a move inside a full window, the sentences of `failureText` that depend on what was attempted. Section 8: what the tests rely on for a disabled button, and what of the focus is the browser's only. Section 12.1: the size at step 63. Section 11: decisions 43 to 52. |
| v4 | 2026-11-19 | Plan step 62: booking and cancelling. Section 4: a slot and an appointment are buttons; the shape of a dialog (what is local to the view, how a result is tied to the dialog that asked for it, what an opening and a close do). Section 5.1: five files (`booking.ts` and `appointment.detail.ts` are new), the week loaded again after every booking or cancellation and every time the page becomes visible, why nothing is pushed, "now" for the detail, the Administrator's custom times and their limit on the night the clocks go back, the new sentences of `failureText`. Section 6: what a session owns now, and the stream the shell builds from `visibilitychange`. Section 8: what the dialogs' tests rely on. Section 9: the tree. Section 12.1: the size at step 62. Section 11: decisions 32 to 42. |

| v6 | 2026-11-19 | Plan step 64: "My appointments". Section 4: a dialog used from two views (the detail, moved out of the week's element and out of `week.view.ts`), the shape of the list. Section 5.1: seven files (`appointments.model.ts` and `appointments.screen.ts` are new), the list screen, the time zone read from the settings and what that leaves of decision 23, the period's own checks, the hand-over of an appointment to the week screen and what still ends a move, the detail's sentence by what the appointment is. Section 6: the second entry of the table, what a session owns, what the shell hands a view. Section 8: the detail's test run from three hosts, the native date field under `happy-dom`. Section 9: the tree. Section 12.1: the size at step 64. Section 11: decisions 53 to 65. |
| v7 | 2026-11-19 | Plan step 65: the settings. Section 4: the shape of a form whose fields are checked (a field in fault). Section 5.1: nine files (`settings.model.ts` and `settings.screen.ts` are new), the settings screen, the checks of the fields and where the ranges come from, the read after a save and what it fills, the second sentence of `failureText` that depends on what was attempted. Section 6: the third entry, what a session owns. Section 8: the number field and the checkbox under `happy-dom`. Section 9: the tree. Section 12.1: the size at step 65. Section 11: decision 59 confirmed, decisions 66 to 76. Two wordings decided at the reviews of steps 63 and 64: the book dialog's two lists of times are labelled "Start" and "End", and the limit met by a change has its own sentence. |
| v8 | 2026-11-20 | Plan step 66: the users. Section 4: the username, a second field that is checked, whose hint and refusal are the same words; the password dialog, which the Escape key does not close; the shape of a dialog that confirms a deletion. Section 5.1: eleven files (`users.model.ts` and `users.screen.ts` are new), the users screen, the check of the username, the reads of the list, where the generated password is and is not, the two new sentences of `failureText`. Section 6: the fourth entry, what a session owns. Section 8: what Chromium does with Escape on a modal dialog (the `cancel` event, `closedby`), a `close` event that arrives late, a class the style sheet already knew. Section 9: the tree. Section 12.1: the size at step 66. Section 11: decision 75's reason ended, decisions 77 to 88. At the review of the step: the `close` handlers of the detail and of the book dialog removed (section 4, "A close does nothing"; decision 84). |
| v9 | 2026-11-20 | Plan step 67: the availability types and the weekly patterns. Section 4: a screen with two lists, a form that creates and a dialog that changes for each, four forms of one shape, the lists of choices, the conflicts list and its three places, one dialog that confirms the deletion of a type or of a pattern. Section 5.1: fourteen files (`availability.model.ts`, `conflicts.ts` and `availability.screen.ts` are new), the availability screen: its three reads, the join of the types' names, what a write says to the form or the dialog that asked, what goes through the screen object; the seven new sentences of `failureText` and the two new things that can be attempted. Section 6: the fifth entry, what a session owns. Section 8: a list with no choice, what a label's text holds, where the keyboard is after a dialog closes. Section 9: the tree. Section 12.1: the size at step 67. Section 11: decisions 89 to 108. |
| v10 | 2026-11-20 | Plan step 68: a single date (date overrides and one-off windows). Section 4: the screen's third part (the date, the day, the windows of "this day only" as rows that hold a button only, the extra windows), a screen with two views, what the two share and how, the dialog that confirms with neutral words and five kinds, the conflicts list's new places. Section 5.1: sixteen files (`date.model.ts` and `date.screen.ts` are new), the second logic object of the screen and what the first hands it, what is read and when, the checks of the date, the draft, the five writes; the three new sentences of `failureText` and the two new things that can be attempted. Section 6: the fifth entry mounts two views and starts two objects; the second `CalendarService` of a session. Section 8: a native date field typed by keyboard, where the keyboard is after a row is gone, a button the page does not offer. Section 9: the tree. Section 12.1: the size at step 68. Section 11: decisions 109 to 128. |

| v11 | 2026-11-20 | Plan step 69, the closing. Status: implemented. The text is brought to the present tense: it says what is, not what a step added. Section 3, rule 2: why nothing shows before the script decides. Section 4: the handlers of a view that was left; a slot and an appointment named with their day for a screen reader; the dialogs that ask described by their question; the sentence of an overlap among the windows of "this day only" said once, under "Start", with "End" marked (a field in fault with no words of its own). Section 6: the sequence from "Sign in" to the first week. Section 7: the new sections 7.1, what the code became, and 7.2, the verdict on the fallback, as a proposal. Section 8: the walk, a document of its own (`docs/FRONTEND_WALK.md`); the table of the dialogs and the focus; the two tests of `page.test.ts` on reading the page without a mouse. Section 10: every open point as it stands today. Section 12.1: the size at step 69 and the share of `zod`, measured again. Section 11: decision 106 closed, decision 123 as settled, decisions 129 to 136. The trial's code (`prototypes/`) is deleted; what was still true of its page on the loading sequence is in sections 3, 4 and 6. |
| v12 | 2026-11-20 | The verdict of section 7.2 taken at the review of plan step 69: section 3, rule 12 and the third condition of section 7 are reworded to allow what `availability.parts.ts` is, a file of helpers shared by the views of one screen, with its bound. Section 7.2 says what was decided, no longer what was proposed. Section 11: decision 135 as taken, decision 137. No code changed. |
| v13 | 2026-11-21 | The hosting and the deployment, decided (brief `prompts/08-frontend-deploy/93-deploy-frontend.md`); nothing built, no code changed. New section 13: what the browser talks to, the stack `shared-calendar-web` (a private bucket behind a CloudFront distribution), the API through the page's address (one origin, no CORS, the back end unchanged), the headers sent with the page, the files and their caching, the deploy command with its gate and its checks, the direction for logout, what is left out on purpose. Section 10: O1, O2 and O5 decided, O7 with its direction, new open point O10 (a domain of our own); what blocks a deployment now is work, not a decision. Section 12.1: where a deployment's values come from. Section 11: decisions 138 to 153. The order of work is a new document, `docs/FRONTEND_DEPLOY_PLAN.md` (steps 70 to 73). |
| v14 | 2026-11-21 | `docs/FRONTEND_DEPLOY_PLAN.md` step 70: the hosting's template, the deploy command and the gate's shared check are written; nothing is deployed. **Corrected after AWS's documentation:** section 13.3, rule 3 and decision 141: the cache policy `CachingDisabled` keeps no failure, so the distribution sets nothing for failures (no `CustomErrorResponses`); which failures CloudFront keeps elsewhere, and when. Section 13.2: what the template holds as written (no `Transform`, the names of its resources, the bucket's ownership setting). Section 13.4: the header for HTTPS names no sub-domain. Section 13.5: CloudFront's own copy lives a second. Section 13.6: the command as written (its one argument `--dry-run`, the build checked before an upload, the wait for the invalidation, the statuses of the four checks, what `sam deploy` needs and does not). Section 12.2: the dev server's policy. Section 10: O1, O2 and O5 as they stand. Section 11: decisions 141 and 147 corrected, decisions 154 to 158. |
| v15 | 2026-11-21 | **The sign-out as designed** (`docs/FRONTEND_DEPLOY_PLAN.md` step 71, part A, brief `prompts/08-frontend-deploy/95-step-71-implementation.md`; `docs/FRONTEND_SERVICES.md` v8, section 20). No code changed: "Sign out" still only clears the `SessionStore`, and every changed place says so. **Corrected: the order of section 13.7 and of decision 152.** Version 13 wrote "revokes, then clears"; the decision taken with the design is the reverse: the page forgets the person at once and Cognito is told after, with a time limit, so that a slow or dead network never keeps a person signed in. Section 13.7 rewritten with it, and with what the step found: `RevokeToken` confirmed on AWS's pages (no credentials, no secret), cognito-local implements it, whether a browser may call it from another origin is not in the documentation and is proven at step 72. Section 6: the start-up will create a fourth page-wide object, the `LogoutService`, and hand the shell its one method (point 1); "Sign out" will call it and nothing else (point 2); the sequence of a sign-out with the reset before and the request after. Section 10, row O7: designed, not closed. |
| v16 | 2026-11-21 | **The sign-out built** (`docs/FRONTEND_DEPLOY_PLAN.md` step 71, part B, brief `prompts/08-frontend-deploy/95-step-71-implementation.md`), as version 15 described it; no difference found while building. `shell.ts`: `runShell` creates the `LogoutService` with the store, the `LoginService` and the `RefreshService`; `mountShell` is handed its one method; the handler of "Sign out" calls it and nothing else. Sections 6 and 13.7 in the present tense; section 10, row O7 closed; section 8, what the shell's test gained. Checked in a browser against the local stack, also with the local Cognito stopped and with it silent (section 13.7). Section 13.1's table does not change: the local page and the deployed one sign out the same way. Section 7.1 is not measured again: it is the record of `docs/FRONTEND_VIEW_PLAN.md` step 69. |
| v17 | 2026-11-21 | **The first deployment** (`docs/FRONTEND_DEPLOY_PLAN.md` step 72, brief `prompts/08-frontend-deploy/96-step-72-implementation.md`; the record is `docs/RUNBOOK.md` section 5.5). Only what the deployment proved or disproved is changed; the rest of section 13 still speaks as before it, until step 73. Section 13: the stack exists. Section 13.2: the account may create a distribution. Section 13.3: rule 1 (the `Authorization` header arrives) and rule 3 (no failure of the API is kept) are proven, each with how it was seen; **corrected: the API's access log shows the caller's own address for a call made by the page, not CloudFront's** (also decision 153), and a path that is no route leaves no line in it. Section 13.5: the sizes as downloaded, compressed with Brotli (open point O9). Section 13.7: the browser may call `RevokeToken` from the page's address (answered 200); that a refresh with the revoked token is then refused by the real Cognito was not tried. Section 10: one sentence on where the rows stand. No code changed. |
| v18 | 2026-11-21 | **The text brought into line with the page being deployed** (`docs/FRONTEND_DEPLOY_PLAN.md` step 73, brief `prompts/08-frontend-deploy/97-step-73-implementation.md`). No design and no code changed, and nothing new was proven: the text says what is, where it still spoke of a deployment to come. Status. Section 1. Section 9: the tree names the hosting's three files. Section 10: every row as it stands with the page deployed (O1, O2 and O5 built and deployed, O7 with what the deployed page showed, O3, O9 and O10 open), and the paragraph under the table. Section 11: one clause on the decisions the first deployment confirmed (138 to 140, 142, 144, 145, 149, 150, 152, 154, 155). Section 13: the opening, section 13.2 (the account and the distribution), section 13.3, rule 1, section 13.6 (the procedure is in `docs/RUNBOOK.md`; the command as run). **Corrected:** section 13.4 said that `zod`'s report is seen under the distribution's policy; it was seen under the dev server's, and the console at the deployed page is not yet looked at. Checked again that day, read-only: the stack, the bucket's policy and settings, the distribution's rules, the headers, and a "not changed" (304) to a second question for each file (section 13.5). The checks at the deployed page that `docs/RUNBOOK.md` section 5.5 lists as open are still open, and no sentence here says otherwise. |
| v19 | 2026-11-22 | Step c12 of `docs/CONVERSATIONAL_PLAN.md`: the assistant's panel, a view that is no screen and lives across the screens, as the Product Owner decided. New section 6.1: what the panel is, what the shell does for it, its logic object and its view, how the screens are told to load again, what its tests hold. Section 5.1: two files more, `assistant.model.ts` and `assistant.screen.ts`. Section 6, point 4: the session's objects include the `AssistantService` and the `AssistantScreen`, and the screens are handed one stream to load again on. Section 9: the new files. Section 11: decisions 159 to 172. The numbers of section 7.1 are those of plan step 69 and are not measured again; the panel's are in section 6.1 |
| v20 | 2026-11-23 | Step c13 of `docs/CONVERSATIONAL_PLAN.md`: the walk with the assistant's panel (`docs/FRONTEND_WALK.md` v3). Section 6.1: after a message that got one of the two `503` answers the conversation is read once and not continued (decision 172, rewritten as what was done); the conversation stays scrolled to its end when a proposal or a line appears under it; the heading's arrow has no words for a screen reader. Section 8: the panel's rows after the table of the dialogs, and the order a date is typed in. Decisions 173 and 174. |
| v21 | 2026-11-23 | `docs/CHANGE_PASSWORD_PLAN.md` step p3 (brief `prompts/10-change-password/e05-step-p3-implementation.md`): the password screen. Section 5.1: twenty files (`password.model.ts` and `password.screen.ts` are new), the sentences of `texts.ts` for the new password's conditions and the screen. Section 6: the sixth entry of `SCREENS`, `#/password`, "Password", both roles, last; the `ChangePasswordService` and the `PasswordScreen` among a session's objects; the shell's reaction to a change (the page-wide services put back, the login's notice) and the sequence of a change; `mountShell` takes `pageWide`. Section 9: the tree. Section 12.1: the fourth constant, `SKIP_GLOBAL_SIGN_OUT`. Section 11: decision 16 amended, decisions 175 to 183. The service changed with it: `docs/FRONTEND_SERVICES.md` v11, decision 69 (the success before the store is cleared). |
| v23 | 2026-11-24 | `docs/CAPACITY_PLAN.md` step u6 (brief `prompts/11-capacity/e16-step-u6-implementation.md`): the assistant's panel says a refused change for the person's role ("Failures in plain words", section 6.1, decision 194). |
| v22 | 2026-11-24 | `docs/CAPACITY_PLAN.md` step u5 (brief `prompts/11-capacity/e15-step-u5-implementation.md`), with the Product Owner's four decisions and one found in the walk: the capacity of a type on the screens. Section 4: the slot's template says its places; a slot that appointments overlap is a tab beside them; the group block and its list dialog, `dialog.group`; "Book anyway" in the book dialog; the types' form and the dialog "Edit type" gain the capacity. Section 5.1: `week.model.ts` (places, `full`, `tab`, `beside`, the columns and the groups), `booking.ts` (`overbook`, `inTheWay`, `refusalOf`), `availability.model.ts` (`TypeFields`, `typeFor`), `texts.ts` (`failureText` told who attempted), `Moving.who`, `WeekScreen.refusal`; the lanes paragraph widened to the Administrator's overlapping appointments; the Administrator's sentence of `user_busy`. Section 8: the table of where the keyboard is. Section 11: decisions 184 to 193. |
| v24 | 2026-11-25 | `docs/SLOT_STEP_PLAN.md` steps s4 and s5 (brief `prompts/13-slots-and-windows/slot-s04-pair-s4-s5-implementation.md`), from `docs/SHARED_CALENDAR_SPEC.md` decision D32 and the plan's decisions S1 to S7. Section 4: a time is a group of two lists, an hour and a minute on the 5-minute step, in the five places that ask for one; a start chosen sets the end one hour later, never past 24:00 in a form of a window nor past the end of the slot's window in the book dialog; a value set by the script sends no event. The week: an appointment is drawn at least 15 minutes tall, and one that starts inside another's drawn height stands beside it. Section 5.1: twenty-one files (`times.ts`); `booking.ts` and `week.model.ts` restated; `START_CHOICES`, `END_CHOICES` and the two `GRID` constants gone. Section 7.1: the files of this change. Section 11: decisions 37 and 92 restated, 195 to 200. |
| v25 | 2026-11-25 | `docs/WINDOW_HOURS_PLAN.md` step w4 (brief `prompts/13-slots-and-windows/slot-s09-step-w4-implementation.md`), from `docs/SHARED_CALENDAR_SPEC.md` decision D33 and the plan's findings F3 and F4. Section 4: in the four forms of a window the start's hour 23 offers 00 only, the end's minute list holds the start's minute alone and its hours are those after the start's, 24 only with a start on the hour; a change of the start's minute alone keeps the end's hour; a time set by the script that the lists do not offer is shown as it is. Section 5.1: `times.ts` (`WINDOW_STARTS`, `startMinutesOf`, `windowEnds`, `endAfter`; `WINDOW_HOURS` gone), `availability.model.ts` (`END_NOT_WHOLE_HOURS`, `endRefusal`, used by `patternFor` and by `date.model.ts`); the refusals of a pattern and of a date's window. Section 11: decision 92 restated, 201 and 202. The book dialog unchanged. |
| v26 | 2026-11-25 | `docs/WINDOW_HOURS_PLAN.md` step w5, found by its walk (`docs/FRONTEND_WALK.md` check 167) and decided by the Product Owner: a short appointment drawn at half or a third of the width showed only "10:10–", its end and its User cut. Section 5.1: `week.model.ts` gives each appointment `shown`, the time drawn, its start alone for a short one in more than one column; the view names the block with its whole time. Section 11: decision 203. `style.css`: such a block keeps its one line, with less padding at the sides and a long name ending in "…". |
| v27 | 2026-11-25 | `docs/EMAIL_PLAN.md` steps m1 and m2 (brief `prompts/12-email/mail-m03-pair-m1-m2-implementation.md`), from `docs/EMAIL_ARCHITECTURE.md` sections 4 and 9. Section 4: the users screen's form gains the four facts, each a field checked live; a row shows the name and the e-mail and has "Edit"; the Edit dialog of the four facts, shared with "My details" (`profile.parts.ts`). Section 5.1: `profile.model.ts`, `me.model.ts`, `me.screen.ts`; `UsersScreen` gains the facts and the edit. Section 6: a seventh entry, `#/me`, "My details", both roles, before "Password". |
| v28 | 2026-11-25 | `docs/EMAIL_PLAN.md` steps m3 and m4 (brief `prompts/12-email/mail-m04-pair-m3-m4-implementation.md`), from `docs/EMAIL_ARCHITECTURE.md` sections 6.5 and 9.1. Section 4: the week's "E-mail…" button and its dialog `dialog.mail`, two dates, the week on show by default, the address the mail goes to, masked. Section 5.1: `mail.screen.ts`; `texts.ts` gains `MAIL_TEXTS` and the sentence of a refused range; `WeekScreen.range()`. Section 6: the shell makes one `MailScreen` per person, with a `MeService` of its own. |
| v29 | 2026-11-25 | `docs/EMAIL_PLAN.md` step m5 (brief `prompts/12-email/mail-m05-daily-mail-implementation.md`), from `docs/EMAIL_ARCHITECTURE.md` sections 6.2 and 11. Section 4: the settings screen gains a part "Daily e-mail" after its form, `section.daily-mail`, with a switch, the hour as `07:00` and the calendar's time zone beside it, its own Save, and "E-mail is not available yet." in place of its fields when the route answers `503 mail_unavailable`. Section 5.1: `daily-mail.model.ts`, `daily-mail.screen.ts`; `texts.ts` gains `DAILY_MAIL_TEXTS`. Section 6: the shell makes one `DailyMailScreen` per person, with a `MailSettingsService` of its own, mounted and started beside the settings. |
| v30 | 2026-11-25 | `docs/EMAIL_PLAN.md` step m7 (brief `prompts/12-email/mail-m07-first-sign-in-implementation.md`), from `docs/EMAIL_ARCHITECTURE.md` section 5.2. Section 4: "Choose your password", `section.first-password` inside `#login`, shown in place of the sign-in form (`form.sign-in`) while the `LoginService` asks for a new password: the account's name, two fields with the password screen's hints, "Choose password" and "Cancel"; the login view hides its form meanwhile, wipes the temporary password and keeps the username for the way back. Section 5.1: `choose-password.screen.ts`; `password.model.ts` gains the hints of the two new fields (`newPasswordHints`, `againHint`, `newHintStands`, `EMPTY_NEW_HINTS`), which `passwordHints` now uses for its own two; `texts.ts` gains the sentences of `session_expired` and `password_refused`. Section 6: `runShell` makes one `ChoosePasswordScreen`, which lives as long as the page; `mountShell` takes it as `choose` and mounts and starts it with the login view. Section 11: decisions 204 to 208. Section 7.1 is not measured again; the new files' sizes are in section 4. |
| v31 | 2026-11-25 | `docs/EMAIL_PLAN.md` step m8 (brief `prompts/12-email/mail-m08-invitation-implementation.md`), from `docs/EMAIL_ARCHITECTURE.md` sections 5.1 to 5.3.1, 9.1 and 11. Section 4: the users screen's password dialog `dialog.created` is removed; "Create user" opens the invitation's dialog `dialog.invite`, "Send an invitation": the last look ("An invitation will be sent to …", "Back" and "Confirm"), then the answer ("An invitation was sent to …") with "Close", which gets the keyboard, or a failure said in the dialog, "E-mail is not available yet." among them; the form loses its failure line; a row shows the state, `invited` or `active`, and "Resend invitation" for an invited User, which opens the same dialog. Section 5.1: `users.model.ts` gains the state of a row, `resendLabel`, `inviteQuestion` and `invitedAnswer`; `UsersScreen` gains `invite` in its state (`InviteState`), `resend`, `confirm` and `closeInvite`, and loses `creating`, `failure` and `created`; the view no longer reads the service's create state. Section 8: the dialogs and the focus, the Escape key (no dialog has `closedby`), a password in the tests. Section 11: decisions 77, 78, 81 and 83 no longer hold; decisions 209 to 216. Section 7.1 is not measured again; the users view's size is in decision 216. The walk's checks: `docs/FRONTEND_WALK.md` checks 56 to 60 and 217 to 219. |
| v31, note | 2026-11-25 | The branch `slot-5min` merged into `main`, where the e-mail work had been written at the same time. Its versions v24 to v26 and decisions 195 to 203 are released (tags `v2.4.0` and `v2.5.0`) and keep their numbers; the e-mail's versions, first numbered v24 to v28, are v27 to v31, and its decisions, first numbered 195 to 207, are 204 to 216; every reference to them was changed with them. Section 5.1 holds both sides' files, twenty-eight. The status row says both. No other text changed. |
| v32 | 2026-11-27 | `docs/MULTILANGUAGE_PLAN.md` steps l3 to l5 and l8, and its phase B item 3 (the Product Owner's look), from `docs/MULTILANGUAGE_ARCHITECTURE.md` sections 5 and 6; built and tested against the local stack, not deployed. Section 12.4 rewritten: where the texts live (`frontend/src/texts/`, `PageTexts`, the budgets, the padded test language), the dates by `shared/`'s `dateFormats`, the keys in the page and `page-texts.ts`, the page's language and its three changes, the tests. Section 3, rule 2: no word in the page. Section 4: the login example with keys and the language; the choice of language on the sign-in screen; the users row's buttons in one group (`.row-buttons`), the list 52rem. Section 5: rule 8, the texts given to the logic; section 5.1: twenty-nine files (`language.ts`), the rows whose names changed, `failureText` with the language's `failures`, "My details'" list "Language". Section 6: `PageLanguage` made by `runShell` and the page filled first, the account's language read before the frame (`arrive`), the texts and the `LanguageService` in `sessionObjects`, a screen's label from the frame's texts, the sequence of a change of language. Section 6.1: the panel's words and languages. Sections 7.1, 8, 9, 10 (O8), 12.1 (`TEST_LANGUAGE`, `DEFAULT_LANGUAGE`), 12.2, 13.1 and 13.6. Section 11: decision 21 no longer holds; decisions 16, 148, 160, 164 and 215 amended; decisions 175 to 183, which stood inside the table of section 7.1, moved to their place; decisions 217 to 222, with `docs/MULTILANGUAGE_PLAN.md` decisions D1 and D2 as 217 and 218. |
| v33 | 2026-11-28 | `docs/MULTILANGUAGE_PLAN.md` phase B item 7: three findings of the full regression's walk fixed (`docs/FRONTEND_WALK.md` v17). Section 4: the users row's group of buttons wraps among itself when even a line of its own is too narrow, the list 60rem, so that an invited User's row fits on one line at a desktop width. Section 6: the link of the screen on show is brought within the navigation's strip, which alone is scrolled. Section 6.1: on a narrow window the panel's heading wraps and its column keeps to the window. |
| v34 | 2026-11-29 | `docs/MULTI_CALENDAR_PLAN.md` step cal13, from `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 9.2 and 13. Section 6, the shell: **the address scheme** `#/calendars/<calendarId>/<screen>`, and `#/calendars` while no calendar is on screen; **the arrival**: `GET /me` asked once beside the account's language, the frame hidden until both answered; the calendar chosen from the address and the person's calendars, the role being the person's in that calendar; the header with the address signed in with, the calendar's name and the role; services and logic objects per person and per calendar (`SessionObjects.calendar`), the `AssistantService` given the calendar on screen; a change of language entering the frame again at the same address with no second `GET /me`; what each kind of person sees at the sign-in; the place `#/calendars` as it stands, one sentence. The table of screens: `Screen.path`, the ending of the address, in place of `Screen.hash`. Section 3, rule 11 and decision 8: the shell hands on the address, not a username. Decisions 223 to 226. The users screen and "My details" (sections 4 and 5.1) are not touched: their rewrite is the plan's next step. |
| v35 | 2026-11-29 | `docs/MULTI_CALENDAR_PLAN.md` step cal14, from `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 4.2, 5.1, 9.2, 9.3 and 13. Section 4: the users' form is one field, the address to invite; a row shows a link's state, with "Send again" and "Remove" and no "Edit"; the dialog that confirms a removal has two questions; the three details of a person in place of the four facts; "Your details" and "Calendars" described. Section 5.1: thirty-two files (`calendars.model.ts`, `calendars.screen.ts`, `details.screen.ts` new); the users screen, "My details", "Your details" and "Calendars" as built. Section 6: the three places a person stands in, the table `PERSON_SCREENS`, the addresses `#/me`, `#/password` and `#/details`, who lands where (a missing detail first, then the address, then the landing), what the person's answers change while they stay, the sign-out after an account ended with its notice. Sections 7.1, 8, 9 and 12.4 follow. Decisions 227 to 232; decisions 79 to 88, 209 and 210 are read with them. |
| v36 | 2026-11-29 | `docs/MULTI_CALENDAR_PLAN.md` step cal15, from `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 7, 9.1, 11.1 and 13. Section 4: "All calendars" (`#all-calendars`) with its form, its rows and its three dialogs; the settings' "Calendar name"; the title of a last look hidden once its answer is shown, in the invitation's dialog too. Section 5.1: thirty-five files (`all-calendars.model.ts`, `all-calendars.screen.ts`, `calendar-name.screen.ts` new); "All calendars" and "Calendar name" as built. Section 6: the shell reads `GET /calendars` for a super-user before the frame is shown and keeps the last list; a super-user enters any calendar of it that is not being deleted, under its name, with "Super-user" in the header; `PERSON_SCREENS` has four entries, two at `#/calendars`; a rename in the settings reaches the header at once. Section 6.1: the panel outside a calendar, and how a refused change is worded there. Sections 7.1, 8, 9 and 12.4 follow. Decisions 233 to 239; decision 226 is replaced by 233 and 234. The style sheet: at a phone's width the header takes two rows on every screen, the title (with the calendar's name and "Calendars" inside a calendar) above the address and "Sign out"; before, outside a calendar, a long address was broken in the middle of a word. Section 13.6, with step cal16: the release's third check asks `/api/me` without a token for the 401, since the API of several calendars has no route `/calendar`. |
| v37 | 2026-11-30 | Decided by the Product Owner: a person who forgot their password gets back in alone (`docs/ARCHITECTURE.md` section 6.11, `docs/FRONTEND_SERVICES.md` section 28). Section 4: **the forgotten password**, `section.forgot-password` inside `#login`, with its view `forgot-password.view.ts`; the login view's button "Forgot your password?", its form hidden while the screen is on show, and its notice after a new password is set. Section 5.1: `forgot-password.screen.ts`, thirty-six files. Section 6: the shell makes the screen and its service once and mounts the view beside the login. Decisions 240 to 242. Page: 75 fields, 82 failure lines, one more status and one more template (`tests/unit/views/page.test.ts`). Unit tests and one look in a browser against the local stack (`docs/FRONTEND_WALK.md` checks 4a to 4d); no journey. |
| v38 | 2026-12-01 | `docs/WALK_PLAN.md` step k8: the walk is walked by files kept in the repository. Section 8: the files of `frontend/tests/walk/`, the walk chosen from the files a change touches, the mark `[T]`. Section 11: decision 130 rewritten. Nothing of the page, its views or its tests changed. |
| v39 | 2026-12-01 | `docs/GDPR_PLAN.md` step y1. **The postal address is optional**: in "Your details" and in the Edit dialog of "My details" its field may stay empty, which is sent as no address (`profile.model.ts`: `profileRefusals` and `profileFor`); the label says "(optional)" and the sentence of "Your details" what it would serve for; `lacksDetails` asks for the two names only, so a person without an address is not sent to "Your details"; a row of the Users' list shows none. The sentence of `details_required` names the two names. No screen, element or decision added. |
| v40 | 2026-12-01 | `docs/GDPR_PLAN.md` step y2. **The privacy notice of the platform** (section 6): `main#privacy` in `index.html`, its text keys of `html.privacy` in both languages, shown by the shell while the address is `#/privacy`, with or without a sign-in, the login and the frame left as they are under it; "Back" to the address before; the link "Privacy" under the login and under every screen (`.legal`). `frontend/src/texts/operator.ts` holds who runs the platform. No view, logic object or service added. |
| v42 | 2026-12-02 | `docs/TEST_LEVELS_PLAN.md` step t6. Section 13.6, point 1: the gate is the lane's, as `docs/ARCHITECTURE.md` section 8.1 sets them: the fast lane (a change of the screens alone since the latest `vX.Y.0`) asks for the walk of the change, the full lane for `verify` and the release's walk; both then run the repository's lint, the audit and the front end's `verify`; a fast release is tagged `vX.Y.Z` after its four checks pass. |
| v44 | 2026-12-02 | `docs/ASSISTANT_PHONE_PLAN.md` step a2. Section 6.1, "Above a phone's keyboard": while the panel is open the view follows `visualViewport`, and when the keyboard shortens what is seen the panel fills the part above it (the class `above-keyboard` and the lengths `--seen-top`, `--seen-height`, read by the style sheet at a phone's width). |
| v45 | 2026-12-02 | `docs/PAGE_PHONE_PLAN.md` step p1. Section 6.1: the open panel loses "Close"; its heading's button, which also opens it, is the one button that collapses it, beside the Escape key. At a phone's width that button takes the head's free width and is at least 44 px tall. |
| v46 | 2026-12-02 | `docs/PAGE_PHONE_PLAN.md` step p2. Section 4, "A password shown": the eye beside each of the eight password fields, `reveal.parts.ts`, hidden again when the form is sent or emptied and when the view ends; the fields neither corrected nor learnt by a phone's keyboard. |
| v47 | 2026-12-02 | `docs/PAGE_PHONE_PLAN.md` step p3. Section 4, "The day the week opens on": where the days scroll sideways, the week opens on today's column at the first week drawn and after "Today", on Monday for another week, and keeps the day on show when the same week is drawn again. |
| v48 | 2026-12-02 | `docs/PAGE_PHONE_PLAN.md` step p4. Section 4, "The top of the week stays": the time zone and the legend first; the toolbar, the failure, the banner of a move and a row of the days' names in one block sticky at the window's top; each column's heading for a screen reader only. |
| v49 | 2026-12-04 | `docs/CALENDAR_KEYS_PLAN.md` step ck9, as the pictures of its step ck1 were agreed. Section 6: **the settings' part "Assistant"** (`AssistantSettingsScreen`, `assistant-settings.model.ts`, `mountAssistantSettings`), with the key in no state, and the keys of a calendar in a row of "All calendars". Section 6.1: **the panel is offered by the calendar that pays**, and no longer to everybody: hidden on the screens of a calendar without the assistant and, outside a calendar, for a person none of whose calendars has it; a super-user always has it; its line names the Administrator's Anthropic account when the calendar that pays has a key of its own (`showPayer`). New words in `frontend/src/texts/`, in both languages; the failure reasons `assistant_off`, `assistant_key_refused` and `assistant_unavailable` have their sentences. |
| v43 | 2026-12-02 | `docs/ASSISTANT_PHONE_PLAN.md` step a1. Section 3, rule 13: at a phone's width every field's text is 16 px, so that Safari on an iPhone does not zoom into a field that is tapped; `tests/unit/views/style.test.ts` holds the rule. |
| v20, note | 2026-11-23 | The branch `deploy-frontend` merged into `main`, where the assistant's panel had been written at the same time. The panel's two versions, first numbered v13 and v14, are v19 and v20, after the hosting's v13 to v18; its decisions, first numbered 138 to 153, are 159 to 174, after the hosting's 138 to 158; every reference to them was changed with them. The status row says both. No other text changed. |

**The decision in one paragraph.** The views are written in **plain HTML and CSS, with one
TypeScript module script**. The markup of every screen is in one `index.html`; the script
subscribes to the services' streams, fills the markup and turns the user's actions into service
calls. There is no rendering library, no framework and no compiler beyond the one bundle command
a browser needs anyway. `lit-html` is the fallback, added for a single view on the day the plain
code of that view proves painful (section 7); no view needed it (section 7.2).

---

## 1. Where this document stands

- This document is the source of truth for **the view layer**: a view, the logic it uses, the
  shell.
- `docs/FRONTEND_SERVICES.md` stays the source of truth for the services. Nothing here changes a
  service.
- `docs/ARCHITECTURE.md` stays the source of truth for the API. On any conflict it wins.
- `docs/FRONTEND_VIEW_OPTIONS.md` is the record of why this option was chosen. It is not a source
  of truth: where it differs from this document, this document is right.
- The order of work was that of `docs/FRONTEND_VIEW_PLAN.md` (steps 60 to 69, done).
- It is also the source of truth for **the hosting and the deployment** of the page (section 13),
  decided, written and deployed; their order of work was `docs/FRONTEND_DEPLOY_PLAN.md`
  (steps 70 to 73, done, with checks at the deployed page still owed: `docs/RUNBOOK.md`
  section 5.5).
- `docs/MULTILANGUAGE_ARCHITECTURE.md` is the design of the languages, and
  `docs/MULTILANGUAGE_PLAN.md` its order of work and the record of what was built; for the page
  they are merged here (section 12.4).
- `docs/FRONTEND_WALK.md` is the walk through every screen in a browser: the check to repeat
  after a later change, by hand or by the files of `frontend/tests/walk/`. It is not a source
  of truth either: this document and the tests win.

The choice was tried before it was made: the login view and the week calendar were written twice,
in plain HTML/CSS and with `lit-html`, against the real services and the local stack. Several
rules below come from that trial. Its code, the folder `prototypes/`, was throw-away and was
deleted at `docs/FRONTEND_VIEW_PLAN.md` step 69; it is in git history (commit `f2ade74` is the
last that holds it).

## 2. The layers

| Layer | What it is | May use | Never |
|---|---|---|---|
| **Services** | The classes of `docs/FRONTEND_SERVICES.md`: one remote call, its result stream and its state stream each; the `SessionStore` | `rxjs`, `@shared-calendar/shared` | Anything of the layers below |
| **Logic** | What sits between the services and the views and is neither a remote call nor a screen: which week is shown, when to reload, a week ready to draw, a failure in plain words (section 5) | The services, `rxjs`, `@shared-calendar/shared` | The DOM: no `document`, no `window`, no element |
| **Views** | One mount function per screen: finds the elements of its section, fills them at every notification, turns the user's actions into calls (sections 3 and 4) | The logic, the services, the DOM | A remote call of its own, a rule, date arithmetic, a token |
| **Shell** | The start-up: creates the services, shows the login or the application according to the session, mounts and unmounts the views (section 6) | All the above | |

A layer uses the layers above it in this table, never those below. A view may call a service
directly (`login.login(…)`, `appointments.cancel(…)`) and subscribe to its streams directly: the
logic layer is not a wrapper that every call must go through. It holds only what would otherwise
end up in a view.

## 3. The rules of a view

1. **A view does three things only.** It **subscribes** to the streams it needs; it **reacts** to
   their notifications by adjusting the screen; it **turns the user's actions** into either a
   call to a method of a service or of the logic layer, or an action on pure view elements (show,
   hide, open a dialog). No remote call, no business rule, no date arithmetic, no state that the
   rest of the application needs.

2. **One HTML page holds all the markup.** Every screen is an element of `index.html` with an
   `id`, hidden with the attribute `hidden` until the shell shows it. The script does not build a
   screen's structure: it finds elements that are already there. One page also keeps the
   in-memory session alive from screen to screen. The style sheet's first rule about it is
   `[hidden] { display: none !important; }`, so that no other rule can show an element the
   script has not shown: between the moment the page is parsed and the moment the script
   decides, the page is blank, and nothing of a screen flashes. The page holds no word outside
   a comment: an element's words are a key (`data-text`, `data-label`) that the shell fills in
   the language in use before it shows anything, and a view writes no sentence of its own
   (section 12.4).

3. **Repeated elements are copies of a `<template>`.** HTML has no loop. A row, a day, a block
   is drawn by copying the content of a `<template>` element of `index.html` and filling the
   copy. A list is rebuilt at every notification (`replaceChildren`).

4. **A region that is redrawn holds no input field.** Rebuilding a list loses the focus, the
   scroll position and the typed text of whatever is inside. Editing happens in a dialog or in a
   fixed form, never inline in a list. This is a constraint on the design of the screens.

5. **Text goes in through `textContent`.** Usernames and notes are typed by one person and shown
   to another, and the tokens are in memory (`docs/FRONTEND_SERVICES.md` section 2, rule 9): a
   script injected through a note could act as the signed-in person. `innerHTML`, `outerHTML` and
   `insertAdjacentHTML` are not used in a view or in the shell. A lint rule enforces it.

6. **One bundled module script, and nothing inline.** `index.html` loads one script with
   `<script type="module" src="…">` and one style sheet with `<link>`. No inline `<script>`, no
   handler in an HTML attribute (`onclick="…"`), no `style="…"` attribute, no `<style>` element,
   nothing put on `window`. Handlers are attached in the script (`form.onsubmit = …`). A position
   computed at run time is set as a property (`element.style.top = …`, or a CSS custom property
   with `element.style.setProperty`), which a strict Content-Security-Policy allows while it
   refuses the attribute. This keeps the policy `default-src 'self'` possible (section 10, open
   point O5).

7. **A view is one mount function.** `mount<Name>(root, deps): Subscription`. `root` is the
   view's element in `index.html`; `deps` are the services and logic objects it uses, passed in,
   never imported as instances or created by the view. It finds its elements once, attaches the
   handlers, subscribes, and returns the subscription.

8. **Subscribe first, then call.** The view subscribes when it is mounted, before the user can do
   anything, and whoever mounted it triggers the first load after the mount
   (`docs/FRONTEND_SERVICES.md` section 2, rule 5).

9. **Leaving a view is unsubscribing it, and the view cleans up after itself.** The section stays
   in the page, only hidden, so what the view put there would be seen by the next person to sign
   in. The view adds a teardown to its subscription that resets its forms, closes its dialogs and
   empties its lists.

10. **Pure view state stays in the view.** A section is `hidden` or not, a native `<dialog>` is
    open or closed, a form's fields hold their values until submit (read with `FormData`). What
    the open dialog is about (the slot being booked) is a local variable of the mount function.
    State that anything else needs, such as which week is shown, is in the logic layer.

11. **A view never sees a token.** The shell keeps the address the person signed in with, for the
    header, and a view receives the person's role in the calendar on screen, for which actions to
    offer; never the `Session` itself.

12. **The platform before anything of our own.** Native `<dialog>` opened with `showModal()`,
    native form controls, HTML validation attributes (`required`) as a convenience; the check
    that counts is the one the services make before sending a request. A view may have the
    two small helpers of section 4 (`find`, `copy`). The views of one screen may share a file
    of helpers that do what a view does by hand: find elements once; set their values, texts
    and attributes; fill copies of a `<template>` with `textContent`. Such a helper never
    decides what is shown (the logic layer does), never makes an element other than by
    copying a template, and keeps no state beyond that of rule 10. The day someone wants a
    helper that compares what is on the page with what should be there, or that makes markup
    from data without a template, is the day to use the fallback of section 7 for that view,
    not to write a rendering library. No lint rule can hold this bound: the review of a view
    does.

13. **One hand-written style sheet.** Plain CSS, no design system, no preprocessor. A phone and a
    desktop are served by the same markup, through CSS (grid, media queries). At a phone's width
    every field's text is 16 px: Safari on an iPhone zooms the page into a field whose text is
    smaller when it is tapped, and stays zoomed, cutting the page at its sides.

## 4. The shape of a view

The login view, cut down to its sign-in form (the real one adds the notice, the choice of
language and "Choose your password", below). The markup, in `index.html`, holds keys, not
words; the shell fills them in the language in use before it shows anything (section 12.4):

```html
<main id="login" class="login" hidden>
  <h1 data-text="frame.title"></h1>
  <form class="sign-in">
    <label><span data-text="login.username"></span> <input name="username" autocomplete="username" required /></label>
    <label><span data-text="login.password"></span> <input name="password" type="password" autocomplete="current-password" required /></label>
    <button class="primary" data-text="login.signIn"></button>
    <p class="error" role="alert"></p>
  </form>
</main>
```

The mount function:

```ts
// What the view uses of the service: one method and one stream.
export type LoginDeps = Pick<LoginService, 'login' | 'loginState$'>;
// And of the page's language: the language in use, with its texts.
export type LoginLanguage = Pick<PageLanguage, 'state$' | 'choose'>;

export function mountLogin(root: HTMLElement, login: LoginDeps, language: LoginLanguage): Subscription {
  // 1. Find the elements, once.
  const form = root.querySelector<HTMLFormElement>('form.sign-in')!;
  const button = form.querySelector('button')!;
  const error = form.querySelector('.error')!;

  // 2. The user's actions become calls.
  form.onsubmit = (event) => {
    event.preventDefault();
    const data = new FormData(form);
    login.login(String(data.get('username')), String(data.get('password')));
  };

  // 3. The streams' notifications fill the elements.
  const subscription = combineLatest([login.loginState$, language.state$]).subscribe(([state, { texts }]) => {
    button.disabled = state.status === 'pending';
    // In plain words, by its reason, in the language in use (section 5): never the service's own message.
    error.textContent = state.status === 'failure' ? failureText(texts.failures, state.reason) : '';
  });

  // 4. Leaving the view: what was typed is wiped.
  subscription.add(() => {
    form.reset();
    error.textContent = '';
  });
  return subscription;
}
```

**What a view asks of a service** is the part it uses, named as a type (`Pick<…>`). A real
service fits it, and so does the plain object a test passes (section 8); a class with private
fields could not be replaced by one.

**How the two meet.** The contract between the HTML and the TypeScript is the selectors: an `id`
for a view's root and for each `<template>`, class names for the elements inside, `name`
attributes for the form fields; and the keys of the page's words (`data-text`, `data-label`),
whose test is `page-texts.test.ts` (section 12.4). Nothing checks the selectors when the code is compiled: a class
renamed in the HTML and not in the script is a `null` when the view is mounted. The view's test
(section 8) is the check.

A handler never changes the screen to show an outcome. Clicking "Sign in" only calls the service;
the button is disabled because `loginState$` notifies `pending`, and the screen changes because
the session stream notifies the shell. Every change on screen comes from a stream, except pure
view actions such as opening a dialog.

**"Choose your password"** (`docs/EMAIL_ARCHITECTURE.md` section 5.2, `docs/FRONTEND_SERVICES.md`
section 4.9). An account whose password is temporary signs in, and the `LoginService` asks for a
new password instead of signing the person in. The login's card then holds, in place of its
sign-in form, `section.first-password`: the heading "Choose your password", one line naming the
account ("You signed in as anna with a temporary password …"), and a form `form.new-password`
with the two fields of the password screen, "New password" and "New password again", each a
`.field` with the same hints (what the new password still misses, as a list redrawn only when it
changes; the second empty or different), a failure line under the form, "Choose password" and
"Cancel". Two views share `#login`, each with its own part:

- `login.view.ts` hides `form.sign-in` while the state is `new_password_required` or
  `answering`; on the way in it wipes the temporary password from its field, and the username
  stays in its own for the way back, where the keyboard is put on the password. A failure there
  is said as any sign-in's: `session_expired`, Cognito's 3 minutes over, is "This took too long.
  Please sign in again."
- `choose-password.view.ts`, `mountChoosePassword(root, screen)`, shows the section while the
  screen's state names an account, puts the keyboard on the new password when it opens, and wipes
  the two fields when it opens and when it closes, and everything on leaving.

"Choose password" is out of use while a hint stands and while the new password is on its way, as
"Change password" is. A refusal that leaves the challenge open (Cognito refused the password, the
network, the server) is said under the form, and the fields are kept. "Cancel" asks nothing of
Cognito: the sign-in form is back with the username, and the temporary password still works.
The screen is one gate: a later one (the privacy terms, `docs/EMAIL_ARCHITECTURE.md` section 5.2)
would follow it. Sizes: `choose-password.view.ts` 79 lines, `choose-password.screen.ts` 108,
`login.view.ts` 84 with the choice of language.

**The forgotten password** (`docs/ARCHITECTURE.md` section 6.11, `docs/FRONTEND_SERVICES.md`
section 28). Under the sign-in form's button and failure line stands "Forgot your password?", a
button that looks like a link. It shows, in place of the sign-in form as "Choose your password"
does, `section.forgot-password`, headed "Choose a new password", in two steps, one form each:

1. `form.ask-code`: one line of what will happen, the field "E-mail address", a failure line,
   "Send the code" and "Back to sign in". The browser's own check asks for an address.
2. `form.set-password`: the sentence `forgot.sent` as a status, **the same for every address**
   ("If this address has an account, a code was sent to it by e-mail. …"); the field "Code" and
   the password screen's two fields, each a `.field` with its hint; a failure line; "Save",
   "Send another code" and "Back to sign in".

Three views share `#login`. `login.view.ts` hides `form.sign-in` and the choice of language
while the screen's step is not `closed`, wipes whatever password was typed on the way in, and
puts the keyboard on the address on the way back; once the screen has set a new password
(`changed`), its notice says "Password changed. Sign in with your new password." until the next
"Sign in". `forgot-password.view.ts`, `mountForgotPassword(root, screen)`, shows the step the
state names with the keyboard on its first field; reads the address, the code and the two
passwords from the fields at each call and keeps them nowhere else; empties every field when
the screen opens and closes, and the code and the two passwords whenever the second step is
left, so that "Send another code" keeps the address alone; and on leaving wipes everything.
"Save" is out of use while a hint stands (an empty code among them) or a request is on its way.
A code refused, a password Cognito refuses, too many attempts, the network and the server are
said under the step's form, the fields kept. Sizes: `forgot-password.view.ts` 107 lines,
`forgot-password.screen.ts` 170, `login.view.ts` 120.

**The choice of language** (section 12.4) is a list under the sign-in form,
`label.language`, the calendar's languages each under its own name (`fillLanguages`). The login
view hides it while "Choose your password" or the forgotten password is on show, and empties it when it is left. A choice
calls `PageLanguage.choose`; the shell fills the page's fixed texts again, and the view, which
listens to the language's stream beside `loginState$`, words its notice and its failure line
again. The username and the password typed stay in their fields.

**The handlers of a view that was left stay where they are.** A handler is attached by
assigning a property (`form.onsubmit = …`, `button.onclick = …`), never with
`addEventListener`. Leaving a view does not remove them: they stay on elements that are hidden,
which nobody can press, and the next mount replaces each of them, because assigning the
property again overwrites the one before. This is why the same view can be mounted again and
again on the same elements, for one person after another, without a handler being called
twice, and why a teardown lists texts, lists and dialogs and no handler.

**Lists and templates.** For a larger view, two helpers keep the look-ups short:

```ts
const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
// A copy of the element inside a <template>.
const copy = <T extends HTMLElement = HTMLElement>(id: string) =>
  find<HTMLTemplateElement>(`#${id}`).content.firstElementChild!.cloneNode(true) as T;
```

```html
<template id="tpl-slot">
  <button type="button" class="block slot"><span class="time"></span> <span class="places"></span></button>
</template>
```

```ts
// A block's copy, put in its place and in its lane, with its type's colour when it has one.
const place = (id: string, block: Placed, colour?: number) => {
  const element = copy(id);
  element.style.top = block.top;        // computed by the logic layer, as a percentage
  element.style.height = block.height;
  element.classList.add(`lane-${block.lane}-of-${block.lanes}`);
  if (colour !== undefined) element.classList.add(`type-${colour}`);
  return element;
};
const slotFor = (block: SlotBlock, timeZone: string) => {
  const element = place('tpl-slot', block, block.colour);
  element.querySelector('.time')!.textContent = block.time;
  element.querySelector('.places')!.textContent = block.tab ?? block.places;
  element.classList.toggle('full', block.full);
  element.classList.toggle('tab', block.tab !== null);
  element.setAttribute('aria-label', `${block.day} ${block.time} ${block.places}`);
  element.onclick = () => openBook(block, timeZone); // a click only opens a dialog
  return element;
};
```

The view does no arithmetic here: `top`, `height`, `time`, the lane, the places and the colour's
number arrive ready from the logic layer, and the style sheet says what a lane and a colour look
like (`.lane-1-of-2`, `.type-3`).

**The week's templates, as built** (`docs/FRONTEND_VIEW_PLAN.md` step 61), all inside the week's
element `#week`: `tpl-day` (a heading and the day's body), `tpl-window`, `tpl-busy`, `tpl-slot`,
`tpl-appointment`, `tpl-group` (the block of four or more of the Administrator's appointments
that overlap) and `tpl-person` (a row of its list), two for the lists beside the days, `tpl-legend-item` and `tpl-hour`, and one
for a choice of a list in the book dialog, `tpl-option`. The navigation's link has one too,
`tpl-nav-link`, in the frame. A slot and an appointment are `<button type="button">` elements
(`docs/FRONTEND_VIEW_PLAN.md` step 62): a keyboard reaches them. On the screen each shows its
time, and its day is the column it stands in; a screen reader reaches a button without its
column, so the view gives each a name (`aria-label`) made of the day's label and the button's
own words: "Mon 23 Nov 09:00–10:00 free", "Mon 23 Nov 11:00–12:15 You First lesson"; a slot's
name is its day, its time and its places in full, whatever it shows. A window and a busy block
stay plain elements.

**The top of the week stays.** The week's screen starts with the time zone and the legend, which
scroll away with the header and the navigation. Then `.week-head`, sticky at the window's top,
with the page's background and under the assistant's panel: the toolbar ("‹", "Today", "›",
"E-mail…", the week's label), the failure, the banner of a move, and the days' names, one per
column, today's in blue. The hours scroll under it. The names are a row of their own
(`.day-names`, from `tpl-day-name`), because an element inside the days' box, which scrolls
sideways, cannot stick to the window; the view draws them with the days and gives the row the
days' sideways scroll at every scroll of the days. The row is hidden from a screen reader; each
column keeps its heading `h3`, hidden from the eye (`.unseen`), so what a reader says is
unchanged. Each column is `position: relative`, so that its hidden heading stays inside the
days' box.

**The day the week opens on.** At a phone's width the days scroll sideways, one at a time, and
on a desktop window too narrow for seven. After a week is drawn the view sets that scroll: to
today's column on the first week it draws and after "Today", when the week holds today; to Monday
on any other week, reached by "‹" or "›"; and not at all when the same week is drawn again, after
a booking or a reload, so that the person stays on the day they were looking at. Without the
view the browser would keep the column of the week before. On a desktop wide enough for seven
days there is no sideways scroll and nothing moves.

**A type's capacity in the week** (`docs/SHARED_CALENDAR_SPEC.md` section 16.8). A slot says its
places beside its time: "free" for a capacity of one, "2 of 3 places left" above. The
Administrator's full slot says "Full", is grey and hatched, and opens the book dialog like any
slot. A slot that the Administrator's appointments overlap would lie under them, out of reach of
a click: it is drawn instead as a narrow tab at the right of its time, in front, with a short
text read downwards ("Full", "2 left"), and the appointments and the group beside it leave the
tab room (the classes `tab` and `beside`, from the model). In the Administrator's week,
appointments that overlap stand side by side, up to three, by `lane` and `lanes`; four or more
at their peak are one block, "4 people · Swimming Pool", which opens `dialog.group`: its heading,
its day and time, and one row per appointment, its time and its User, by start. A row closes the
list and opens the appointment's detail, as an appointment's block does. **An appointment shorter
than 15 minutes** is drawn 15 minutes tall (class `short`: its text on one tight line), its
words still its true times; one that starts inside another's drawn height stands beside it,
for both roles, by the same columns (section 11, decision 199). A User's week is drawn
as before: a User's own appointments never overlap (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-12),
and other people's time is a busy block. The
number of hours shown is set on each day's body as
the custom property `--hours`, so nothing the script sets stays on an element that outlives the
week. The view redraws the days only when the stream brings another week object, not at every
notification: a change of label or of "Loading…" leaves the days as they are.

**The shape of a dialog** (`docs/FRONTEND_VIEW_PLAN.md` step 62: the book dialog and the
appointment detail, both native `<dialog>` elements outside the region a view redraws; the
book dialog is inside `#week`, the detail belongs to no screen, see "A dialog used from two
views" below):

```ts
// What the dialog is about, replaced at every opening; null until the first one. And what its
// action sent since it opened, null until then.
let booking: { slot: SlotBlock; zone: string } | null = null;
let asked: Asked | null = null;

const openBook = (slot: SlotBlock, timeZone: string) => {
  bookForm.reset();              // opened a second time, it shows nothing of the first
  bookError.textContent = '';
  booking = { slot, zone: timeZone };
  asked = null;
  bookWhat.textContent = bookingText(slot);
  book.showModal();
};                               // no handler of the close event: see "A close does nothing" below
bookForm.onsubmit = (event) => {
  event.preventDefault();
  asked = { ...booking!, fields };
  appointments.book(bookingFor(booking!.slot, booking!.zone, role, fields));
};
appointments.bookState$.subscribe((state) => {
  bookSubmit.disabled = state.status === 'pending';
  if (asked === null) return;    // not this opening's booking
  bookError.textContent = state.status === 'failure' ? screen.refusal(state.reason, asked).text : '';
  if (state.status === 'success') book.close();
});
```

- **What is local to the view** (section 3, rule 10): what the open dialog is about (the slot,
  the appointment's id) and whether "Book" or "Cancel appointment" was pressed since it opened.
  Nothing else: the texts come from the logic layer, the outcome from the stream.
- **A result is tied to the dialog that asked for it.** A state stream keeps its last value, and
  that value may belong to an earlier opening, or to a call still under way when the dialog was
  closed. The view shows a failure, and closes on a success, only while "asked" is true: it is
  set by the handler just before the call, and cleared at every opening. A result that
  arrives while the dialog is closed changes nothing a person sees: the failure it would
  write is emptied at the next opening, and closing a closed dialog does nothing.
  The service cancels its pending call when a new one is made, so the next result is that
  call's. A button is disabled from the state alone, asked or not: "Book" while any booking is
  under way, "Cancel appointment" while the cancellation under way is of the appointment shown
  (`pending` carries its id).
- **An opening starts clean**: the form is reset, the failure emptied, what the dialog is
  about replaced and "asked" cleared. **A close does nothing**: no dialog has a handler of the
  `close` event. A browser sends that event a moment after the close, which can be after the
  dialog was opened again (the Escape key, then Enter on the button that has the keyboard
  back): a handler that forgot what the dialog was about would then forget the new opening,
  and its action would reach nobody or its result be shown to nobody. Found in the browser
  check of `docs/FRONTEND_VIEW_PLAN.md` step 66; the book dialog and the detail had such a
  handler until then. **Leaving the view** closes both dialogs, resets the form, and empties
  the lists and every text (section 3, rule 9).
- **A week that arrives while a dialog is open** redraws the days behind it and leaves the
  dialog as it is: what was typed, a failure, and the slot the dialog books stay. The block that
  opened the dialog is then a new element, so the focus does not return to it at the close.
- **The Administrator's part** of the book dialog (the User, and two lists of times) is one
  element, hidden for a User, whose view never asks for the list of users. The list is asked
  for at every opening (`UsersService.listUsers()`); its states arrive through the stream and
  are applied only while the dialog is open (`book.open`), which is why it is opened before
  the list is asked for. The picker's choices are rebuilt when a list
  arrives: the one place where a redrawn region holds a form control, accepted because it
  happens at opening, before anything can be chosen, and nothing else in a session asks for
  the list while the dialog is open.
- **No second question** before a cancellation: one click on "Cancel appointment" cancels.

**What the note and the change added to the two dialogs** (`docs/FRONTEND_VIEW_PLAN.md` step 63):

- **The note is edited in a fixed form of the detail** (section 3, rule 4): a `<textarea>` with
  the book dialog's `maxlength`, and "Save note". While the logic layer says the note can be
  edited the form is shown and the note as a text to read is hidden; otherwise the other way
  round. The note reaches the field through its `value`. "Save note" calls
  `appointments.updateNote(appointmentId, …)` with the field as it is, emptied and unchanged
  included: the shared schema, through the service, trims it and makes a blank note `null`.
- **Two actions of one dialog have an "asked" each.** The detail has "Save note" and "Cancel
  appointment", one failure element, and two local flags: a note's result is shown only after
  "Save note", a cancellation's only after "Cancel appointment", both cleared at every
  opening. Each button is disabled while the call under way is of the appointment shown.
- **"Change" closes the detail and tells the week screen** (`screen.move(appointmentId)`), which
  holds the move from then on (section 5.1). The handler does nothing else: the banner appears
  because `week$` then says that an appointment is being moved.
- **The banner** is a fixed element of `#week`, outside the redrawn region, hidden unless
  `week$` carries a move. It names the appointment with the words the stream brings and holds
  "Keep the appointment as it is", which calls `screen.keep()`. While it shows, every
  appointment's button is disabled, set at each notification of `week$` after any redraw, so a
  week drawn while moving and one drawn after the move ended have their buttons right, and the
  keyboard skips them.
- **The confirmation of a change is the book dialog in a second mode**, not a third dialog. A
  slot clicked while an appointment is being moved opens it with the title "Change
  appointment", the old time and the new one each on its line, the note's field filled with
  the old appointment's note, and "Change" in the place of "Book". The fixed texts of both
  modes are in `index.html`: the elements marked `in-booking` are shown in the first mode only,
  those marked `in-change` in the second only, and the script only shows and hides them. The
  choice of User is `in-booking`: a change asks for no User and never calls `listUsers`; the
  Administrator keeps the two lists of times.
- **What the open book dialog is about** includes the move it confirms, or `null` for a
  booking: a copy taken at the opening of what `week$` last said. "Book" or "Change" calls
  `appointments.book(…)` or `appointments.change(appointmentId, …)` according to it, and
  nothing else. The two modes share the "asked" flag and the failure element and are kept
  apart by that copy: a state of `bookState$` is shown only in a dialog that books, one of
  `changeState$` only in a dialog that confirms a change, so a call left under way by one mode
  never shows in the other. The button is disabled by the state of its own mode's call.
- **"Book anyway"** (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-13). When the Administrator's booking
  or change is refused with `slot_taken`, the dialog stays open with "This time is full: there
  is no place left." and, under it, the fixed part `.anyway` of `index.html`: "Book anyway, over
  the capacity?" and its button "Book anyway" (in a change "Change anyway, over the capacity?"
  and "Change anyway", by the same `in-booking` and `in-change` marks). The button sends again
  what was asked, the same fields, with `overbook: true`. Any `input` or `change` event in the
  dialog's form hides the offer, which is for the request refused only; an opening hides it.
  Whether to offer it is the logic layer's (`screen.refusal`): never to a User, never for
  `user_busy`.
- **A change's success only closes the dialog.** The banner goes because the week screen heard
  `changeResult$` and `week$` says so, not because the view did anything. After a refusal the
  dialog stays open with what was typed; closed, by "Close" or the Escape key, it leaves the
  banner, and another slot can be chosen.

**The mail of two dates** (`dialog.mail`, inside `#week`; `docs/EMAIL_ARCHITECTURE.md` sections
6.5 and 9.1; both roles). The week's navigation ends with "E-mail…", which opens a form dialog:
the title "E-mail the appointments", a sentence of what the mail will hold, which is the role's
(the whole calendar for the Administrator, their own appointments for a User), two date fields
"From" and "To" side by side, filled with the Monday and the Sunday of the week on show
(`WeekScreen.range()`) each time the dialog opens, and "Close" before "Send". The view sends the
two dates as the fields hold them; the logic and the service check them (`MailService`,
`docs/FRONTEND_SERVICES.md` section 24), and a refused range says "Choose two dates, the first
not after the second, at most 366 days in all." in the dialog's failure. "Send" is disabled while
the request and the read of the address are under way. After the success the dialog stays open
and says "On its way to a•••@example.com" (`p.mail-sent`, `role="status"`), the address read
with `GET /me` and masked by `maskAddress` of `shared/`; when that read fails it says "On its way
to your e-mail address". A refusal (the limit of five a day, no address, e-mail not available
yet) is its sentence in the failure line. Opening the dialog again forgets what it said before,
and an answer that comes after the dialog was closed is not shown.

**A dialog used from two views** (`docs/FRONTEND_VIEW_PLAN.md` step 64). The appointment detail
is opened from the week and from "My appointments". It is one element, `dialog#detail`, in the
frame after the screens, and one file, `frontend/src/views/detail.view.ts`:

```ts
export type DetailDeps = {
  detail: (appointmentId: string) => AppointmentDetail | null; // how this screen answers a detail
  appointments: Pick<AppointmentsService, 'cancel' | 'cancelState$' | 'updateNote' | 'updateNoteState$'>;
  change: (appointmentId: string) => void;                    // what "Change" does on this screen
};
export type DetailView = { subscription: Subscription; open: (appointmentId: string) => void };

export function mountDetail(root: HTMLDialogElement, deps: DetailDeps): DetailView { … }
```

- **The view of the screen on show mounts it**, for as long as that screen is on show, and ends
  it with its own subscription. Only one screen is on show at a time, so the dialog is mounted
  once at a time and its handlers and streams are those of one screen and one session.
- **It returns `open` beside the subscription**, because something must open it: the week view
  calls it at a click on an appointment, the list's view at a click on a row. This is the one
  mount function that does not return a `Subscription` alone (section 3, rule 7): it is a part
  of a view, not a view with an element of the shell's.
- **The view finds the dialog through its own element's document**
  (`root.ownerDocument.querySelector('#detail')`): the dialog is outside every screen's element,
  and the shell's code that shows a screen was not changed to hand it over.
- **What it is handed** says what differs between the two screens, and nothing else does: the
  detail of an appointment by its id (`screen.detail` of the `WeekScreen` or of the
  `AppointmentsScreen`), and what "Change" does: in the week, `screen.move(appointmentId)`; in
  the list, the hand-over to the week screen and the change of address (section 5.1). The note
  and "Cancel appointment" call the service in both.
- **Everything of the shape of a dialog above is unchanged**: what is local (the appointment
  shown, an "asked" for each of the two actions), a result shown only in the opening that asked
  for it, an opening that starts clean, a close that does nothing, and a teardown that closes
  it and empties it.
- The book dialog, with its second mode, stays the week's: only the week books and confirms.

**The list's shape** (`#appointments`, `frontend/src/views/appointments.view.ts`): two buttons
for the two modes, whose `aria-pressed` is set from the stream; the period's form, a fixed form
outside the list (section 3, rule 4), with two native date fields and "Show", shown in the
history only; the failure; the sentence of an empty list; and the list, whose rows are copies
of `tpl-appointment-row`. A row is one `<button type="button">` holding the date, the time,
the type, the note and the status, with a class for what the appointment is (`is-booked`,
`is-ended`, `is-cancelled`, `is-changed`), as the logic layer says it. The rows are rebuilt
only when the stream brings another list object, and the two dates are set only when it brings
another period object, so a list that arrives while a date is being typed leaves the field
alone. The form has `novalidate`: an empty or half-typed date is refused by the logic layer in
words, beside the form, not by the browser's own bubble.

**A form whose fields are checked** (`docs/FRONTEND_VIEW_PLAN.md` step 65: the settings,
`#settings`, `frontend/src/views/settings.view.ts`; the pattern of every form of the users and
of the availability). The markup of one field:

```html
<div class="field">
  <label>Booking horizon <input type="number" name="bookingHorizonDays" inputmode="numeric" /></label>
  <p class="range"></p>                         <!-- "days, from 1 to 365", set by the script -->
  <p class="error refusal" role="alert"></p>    <!-- why the value was refused -->
</div>
```

- **A field is a `.field`**: its label with its input, the words of its range, and its
  refusal. The view finds the input by its `name` and the two texts through
  `input.closest('.field')`.
- **A field in fault** is three things, all set from the stream and from nothing else: its
  sentence in `.refusal` (announced: `role="alert"`), `aria-invalid="true"` on the input, and
  through that attribute a red border from the style sheet. When the stream no longer names the
  field, the sentence is emptied and the attribute removed. The view decides nothing: the
  logic layer says which fields are in fault and in which words (section 5.1). **A field can
  be in fault with no words of its own**: the logic layer names it with an empty sentence,
  the view marks it and writes nothing under it, and the sentence of another field names it.
  The one case is an overlap among the windows of "this day only", which is of "Start" and
  "End" together (below, "A single date").
- **"Save" sends the fields as text**, as they are, to the logic object, which checks them:
  the view parses nothing. The form has `novalidate`; the native field's `min`, `max` and
  `step` are set by the script from the logic layer's ranges, as a convenience (the arrows stop
  there), and no range is written in `index.html`.
- **The form is filled only when the stream brings another object** for its fields, as the two
  dates of the list are: a notification that arrives while a value is being typed leaves it.
  What the form says beside its fields (the time zone, who saved last) follows every
  notification.
- **One pure view action**: "No limit" takes its number field out of use (`disabled`) and gives
  it back. An edit, typed or ticked, is told to the logic object (`edited()`), which is what
  takes "Settings saved." away: the sentence goes because the stream says so.
- **The fixed texts are in the page** (the labels, "Settings saved.", "Try again"); the range
  under a field and a refusal are made by the logic layer, since they hold numbers of
  `shared/`. A refusal names its field with the words of the label: the view's test checks
  that the two agree.
- The loop that shows and clears the refusals is six lines of the stream's subscription; no
  helper that builds or updates nodes was written (section 7).

**The settings' "Daily e-mail"** (`docs/EMAIL_PLAN.md` step m5: `section.daily-mail` after
`form.settings` inside `#settings`, `mountDailyMail` in `frontend/src/views/settings.view.ts`).
The pattern above, for a switch and one text field, the hour, with its own `.loading`, `.unread`
with "Try again", `form.settings.daily` and "Daily e-mail saved.". One element more, `p.unavailable`
(role `status`, empty in the page), which the script fills with "E-mail is not available yet."
in place of the form. The view is scoped to the part, so the settings' view, which takes the
first match of each selector, never reaches it.

**The settings' "Calendar name"** (`section.calendar-name-part`, the last part of `#settings`,
after "Daily e-mail"; `mountCalendarName` in `frontend/src/views/settings.view.ts`;
`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7.1). The pattern above for one text field: a
heading, "Calendar name", `form.settings.naming` with the field "Name" filled with the
calendar's name, its `.refusal`, a `.failure`, "Name saved." (`role="status"`) and the button
"Save name". It has no `.loading` and no "Try again": it reads nothing, the shell knows the
name. The view is scoped to the part, as the daily mail's is. The Administrator and a
super-user both find it, since the settings are the role `admin`'s screen.

**A second field that is checked: the address to invite** (the users, `#users`,
`frontend/src/views/users.view.ts`; `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 5.1 and 13).
The pattern above is used as it is, for one field:

```html
<form class="create" novalidate>
  <div class="field email-field">
    <label><span data-text="login.email"></span> <input name="email" type="email" autocomplete="off" autocapitalize="none" spellcheck="false" /></label>
    <p class="error refusal" role="alert"></p>    <!-- why the text is no address -->
  </div>
  <div class="actions"><button class="primary submit" data-text="users.invite"></button></div>
</form>
```

- **An Administrator invites by e-mail address and types nothing else**: no name, no postal
  address, no password. The person types their own details at their first sign-in ("Your
  details", below).
- **A browser neither offers nor corrects another person's address**: `autocomplete="off"`,
  `autocapitalize="none"`, `spellcheck="false"`, and `novalidate` on the form, so that a text
  that is no address is refused by the script, in words, under the field. No length is in the
  page.
- **"Invite" sends the field as text**, as it is, to the logic object, which opens the
  invitation's dialog (below); nothing goes to the server before its "Confirm". The field is
  emptied only when the stream brings another object for it, which is after an invitation that
  went; after a refusal or a failure what was typed stays. A refused address is checked again
  at every key (`typed`), so its refusal goes once it is right.
- **An address invited already is the server's answer, not a field in fault**: it is said in
  plain words in the invitation's dialog, after "Confirm", and the field is not marked. The
  form has no line of its own for a failure.
- The form is outside the list the script redraws (section 3, rule 4); the rows hold buttons
  and nothing to type in.

**A row of the users** (`#tpl-user-row`): the name and the postal address, which only a person
who accepted shows (both empty until then), the e-mail address, and the state of the link in
words, "invited", "accepted" or "declined" (`.status`; the row carries the class of its state, `is-pending`, `is-accepted` or
`is-declined`, by which the style sheet colours the state); then one group of
buttons (`.row-buttons`): "Send again" for an invitation that waits only, and "Remove"
(`.ask-resend`, `.ask-remove`, each named for its person: "Send the invitation to
anna@example.com again", "Remove Alice Liddell"). The row wraps on a narrow screen, and an
address breaks where it must rather than leave the row; the group stays whole at the row's right
end, and goes to a line of its own when the row is too narrow for it. No row is edited: a
person's details are their own to change.

**A password shown.** Each of the eight password fields (the sign-in, "Choose your password",
the forgotten password's second step, "Password") stands in a `.secret` with a `button.reveal`
beside its label, outside it, so that the field's name stays its label's words. The button holds
the eye, drawn once in the page's hidden `<svg id="symbols">`, and the words "Show password" or
"Hide password" for a screen reader, one part hidden at a time: it is named by what a press
does, in the language in use. A press switches the field between `password` and `text` and
leaves the keyboard in the field. `frontend/src/views/reveal.parts.ts` (`revealPasswords`) wires
the buttons of a form; each of the four views hides every password again when its form is sent
or emptied, when another screen stands in its place, and when it ends. The fields carry
`autocapitalize="none"`, `autocorrect="off"` and `spellcheck="false"`, so that a password shown
as text is neither changed nor learnt by a phone's keyboard. On a phone the field and its button
are 44 px tall.

**The three details of a person** (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 4.2: the first
name, the last name and the postal address; "Your details" and the Edit dialog of "My details").
Each detail is a `.field` with its own class (`.given-name-field`, `.family-name-field`,
`.address-field`), an input (a `<textarea>` for the postal address, on several lines) and a
refusal; `frontend/src/views/profile.parts.ts` reads, fills, marks and empties the three the same
way in both forms (`profileForm`), and holds the Edit dialog (`editDialog`). The e-mail address is
the sign-in name: it is shown and never among the fields.

- **Checked live.** A detail is checked at "Save" with the shared rule (`profile.model.ts`), and
  from then on at every key: a refused detail is checked again as the person types, so its
  refusal goes once it is right; a detail not yet refused is not judged while typed. A field in
  fault carries `aria-invalid="true"`.
- **The browser may fill them** (`autocomplete` `given-name`, `family-name`, `street-address`):
  they are the person's own.
- **The Edit dialog** (`dialog.edit` of `#me`, a dialog with a form, the pattern of the
  availability's dialogs): its form holds the three details as the last read gave them, then
  `.failure`, "Cancel" and "Save". Opening it starts its state clean; "Cancel" and the Escape
  key close it with nothing done; "Save" checks, then sends; a success closes it, and only a
  success asked for since it opened (the logic's `saved` is a new object each time). A failure
  is said under the form, and the dialog stays open with what was typed.

**"Your details"** (`#details`, `frontend/src/views/details.view.ts`). A heading, one sentence
("Before you go on, type your first name, your last name and your postal address. The
Administrators of your calendars see them.") and `form.profile` with the three details, `.failure`
and "Save". The view sends the fields as text at "Save" and at every key, shows each refusal
under its field and the failure of a save under the form, and puts "Save" out of use while a save
is under way. It has no "Cancel": the shell shows it alone, with no navigation, until the details
are saved (section 6), and then leaves it by itself. Its teardown empties the three fields.

**"Calendars"** (`#calendars`, `frontend/src/views/calendars.view.ts`). Under the heading, `.loading`,
`.unread` with "Try again", and two parts, each a list drawn from a template:

- **"Invitations"** (`section.invitations`, hidden while none waits): a row per invitation
  (`#tpl-invitation-row`) with the calendar's name, the role invited with, in words, "Accept" and
  "Decline", each named for its calendar ("Accept the invitation to Studio Ada"). Both answer at
  once, with no question: a declined invitation can be sent again by the Administrator. While an
  answer is under way every button of the part is out of use; a failure is said once, above the
  list (`.failure`).
- **"Your calendars"** (`section.yours`): a row per calendar (`#tpl-calendar-row`) with its name,
  the person's role in it, the link "Open" (`a.open`, whose address the shell gives the view,
  `addressOf`: the view knows no address scheme) and, for a User only, "Leave this calendar"
  (`.ask-leave`). A person with no calendar reads "You have no calendar yet." (`.empty`); a
  super-user, who is linked to none, reads nothing there.
- **The dialog that asks before a leaving** (`dialog.leave`, the shape of the dialog that confirms
  a removal, below): the question names the calendar and says what follows, "Leave Studio Ada?
  Your appointments still to come in it will be cancelled. This cannot be undone."; "Stay" comes
  first and has the keyboard; "Leave this calendar" sends the leaving once. **The logic layer says
  whether it is open** (`CalendarsState.leave`), as for the invitation's dialog: the view tells it
  of each button and of the Escape key, and opens or closes the dialog at each state. A failure
  is said in the dialog, which stays open.
- **A list that is the same is not drawn again**: the logic hands on the same rows object, so the
  keyboard stays on a row's button through a read made again.

**"All calendars"** (`#all-calendars`, `frontend/src/views/all-calendars.view.ts`;
`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 7 and 13). The super-user's screen, at the address
of "Calendars" and under the same link of the navigation (section 6). Under the heading and
`.loading`:

- **The form that creates** (`form.create`, `novalidate`, outside the list the script redraws):
  "Calendar name" (`.name-field`) and "Administrator's e-mail address" (`.email-field`, a field
  the browser neither fills nor corrects: it is another person's address), each with its
  `.refusal`, and the button "New calendar". Both are checked at the press, and a refused one
  again at every key, as the three details are. Nothing is sent from the form: a good pair opens
  the last look.
- **The list** (`ul.list`, a row per calendar from `#tpl-all-calendar-row`, in the server's
  order, by name), with `.unread` and "Try again" in its place when it could not be read, and
  "There are no calendars yet." (`.empty`). A row: the calendar's name; "Administrator:
  anna@example.com (invited)", the state in the users screen's words, or "No Administrator"
  once the address is empty; "2 users"; "being deleted" while it is; and its buttons
  (`.row-buttons`), each named for its calendar: the link "Open" (`a.open`, the address from the
  shell's `addressOf`), "Send again" (`.ask-resend`, only while the Administrator's invitation
  waits), "Rename" (`.ask-rename`) and "Delete" (`.ask-delete`). **A calendar being deleted has
  one button, "Delete again"** (`.ask-delete-again`): it answers `404` on every other route
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7.2). In the page the Administrator's words of
  a row and the field of their address are named `keeper`: no name of the page may hold the
  short word for an Administrator (section 8).
- **The last look** (`dialog.look`, the invitation's dialog below with other words; titled
  "Please confirm"): before a creation, "The calendar Studio Nuovo will be created, and an
  invitation to be its Administrator sent to anna@example.com.", and before a resend, "The
  invitation to be the Administrator of Studio Nuovo will be sent again to anna@example.com."
  "Back" comes first and has the keyboard; "Confirm" sends once. Once it went, **the answer
  stands alone**: the title, the question, "Back" and "Confirm" are hidden, the dialog says
  "The calendar Studio Nuovo was created. An invitation was sent to anna@example.com." (or "The
  invitation was sent again to anna@example.com.") and "Close" is its one button, to which the
  view moves the keyboard. A failure is said in the dialog, which stays open with its title, the
  question, "Back" and "Confirm"; a creation the server failed says that nothing was kept.
  After a creation that went the form behind the dialog is empty.
- **The dialog that renames** (`dialog.rename`, "Rename this calendar", a dialog with a form):
  the field "Calendar name" filled with the name as the dialog opens, its `.refusal`, a
  `.failure`, "Cancel" and "Save". A success closes it; a failure (`calendar_name_taken` above
  all) is said in it and it stays open with what was typed.
- **The dialog that deletes** (`dialog.delete`, "Delete this calendar", described by its
  question): the question says what the deletion does, "Delete Studio Nuovo? Everything it holds
  will be deleted: its appointments, its availability, its Users. Its Users are not told. A last
  backup of its appointments is e-mailed to its Administrator and to the super-users. This
  cannot be undone." (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7.2 asks for the sentence
  about the Users); then the field "To confirm, type the calendar's name", empty at each
  opening, a failure line, "Keep", first, and "Delete". A wrong name is said in the dialog
  ("The name typed is not this calendar's. Type it as it is shown."), which stays open; a
  success closes it, and the row then says "being deleted". For a calendar being deleted the
  question is "Studio Nuovo is being deleted. Start its deletion again? No second e-mail is
  sent.", with the same field.
- **The logic layer says which dialog is open** (`AllCalendarsState.look`, `rename`, `remove`),
  as for the invitation's dialog: the view tells it of each button and of the Escape key and
  opens or closes each dialog at each state. No dialog has a `close` handler (rule 6).
- **A list that is the same is not drawn again**, and the form is filled only when the logic
  hands on another object for it, so what is being typed is left alone by a read.

**The invitation's dialog** (`dialog.invite`, inside `#users`; `docs/MULTI_CALENDAR_ARCHITECTURE.md`
section 5.1). An invitation sends the person an e-mail; a person with no account also gets a
temporary password, which Cognito makes and mails: the page never sees a password. What can go
wrong is the address, which the Administrator typed, so the dialog shows it once more before
anything is sent, and again once the invitation went. "Send again" on the row of an invitation
that waits opens the same dialog with that person's address.

```html
<dialog class="invite" aria-labelledby="invite-title" aria-describedby="invite-question">
  <h3 id="invite-title">Send an invitation</h3>
  <p class="question" id="invite-question"></p> <!-- "An invitation will be sent to anna@example.com." -->
  <p class="answer" role="status"></p>          <!-- "An invitation was sent to anna@example.com." -->
  <p class="error" role="alert"></p>
  <div class="actions">
    <button type="button" class="back">Back</button>
    <button type="button" class="primary submit">Confirm</button>
    <button type="button" class="primary done" hidden>Close</button>
  </div>
</dialog>
```

```ts
inviteBack.onclick = () => screen.closeInvite();
inviteDone.onclick = () => screen.closeInvite();
inviteSubmit.onclick = () => screen.confirm();
invite.oncancel = () => screen.closeInvite();      // the Escape key closes it, and the logic agrees
// in the subscription to users$:
const look = state.invite;                         // null while the dialog is closed
inviteQuestion.textContent = look?.question ?? '';
inviteAnswer.textContent = look?.answer ?? '';
inviteError.textContent = look?.failure ?? '';
const went = look?.answer != null;                 // the title, the question, "Back" and "Confirm" give way to "Close"
if (went && inviteDone.hidden) { inviteDone.hidden = false; inviteDone.focus(); }
inviteSubmit.disabled = look?.sending ?? false;
if (look !== null && !invite.open) invite.showModal();
if (look === null && invite.open) invite.close();
```

- **The logic layer says whether it is open and what it shows** (`UsersState.invite`, section
  5.1); the view only copies its texts and tells the logic of each button. "Invite" checks
  the field first: an address refused opens nothing.
- **The last look.** The question names the address as the shared rule makes it (spaces
  removed, lower-cased): "An invitation will be sent to anna@example.com." Nothing is sent yet.
  "Back" and the Escape key close it with nothing done, and the form keeps what was typed; a
  click outside it closes no modal dialog.
- **"Confirm"** sends the invitation (or the resend) once; it and "Invite" are out of use
  while the call is under way.
- **The answer.** Once the invitation went, the dialog says where, "An invitation was sent to
  anna@example.com.", in place of the question; the title, which names an invitation still to
  send, "Back" and "Confirm" are hidden and "Close" is the one button. The keyboard was on "Confirm", which is hidden from then on, so the view moves it
  to "Close", once: the one line of the users' view that moves the focus. Behind the dialog the
  form is empty and the list, read again, has the person, "invited". **The answer is the same
  whether the address had an account or not** (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.4).
- **A failure** is said in the dialog in plain words (`failureText`): "This address has already
  been invited to this calendar.", "E-mail is not available yet." while e-mail is not switched on
  in the stack, the day's limit, the resend's "This invitation has been answered already, so it
  cannot be sent again."; an invitation the server failed, "The invitation could not be sent, and
  nothing was kept. Please try again in a moment." (`docs/ARCHITECTURE.md` section 4, "Inviting a
  User"). The dialog stays open with "Back" and "Confirm", which tries again.
- **Closed while the call is under way**, the call goes on: the list is read again at its result,
  and the dialog does not open again for it.
- **No password is in the page**, at any moment; the address is in the dialog's two sentences only,
  and leaving the view (another screen, signing out) closes the dialog and empties them (section
  3, rule 9).
- **A list that arrives behind it** (the read after the invitation, the tab shown again) redraws
  the rows and leaves the dialog as it is.

**A dialog that confirms a removal** (`dialog.delete`, inside `#users`; the pattern of the
dialog that confirms on the availability screen, below).

```html
<dialog class="delete" aria-labelledby="delete-title" aria-describedby="delete-question">
  <h3 id="delete-title">Remove from the calendar</h3>
  <p class="question" id="delete-question"></p> <!-- whom, what follows, and that it cannot be undone -->
  <p class="error" role="alert"></p>
  <div class="actions">
    <button type="button" class="keep">Keep</button>
    <button type="button" class="danger submit">Remove</button>
  </div>
</dialog>
```

```ts
let removing = '';                             // whom the open dialog is about, by identifier
let removeAsked = false;                       // "Remove" was pressed since it opened
const openRemove = (row: UserRow) => {         // a row's "Remove": a click only opens the dialog
  removing = row.userId;
  removeAsked = false;
  question.textContent = row.removeQuestion;
  removeError.textContent = '';
  remove.showModal();
};
find('dialog.delete .keep').onclick = () => remove.close();
removeSubmit.onclick = () => { removeAsked = true; users.removeUser(removing); };
users.removeUserState$.subscribe((state) => {
  removeSubmit.disabled = state.status === 'pending';
  if (!removeAsked) return;                    // not this opening's removal
  removeError.textContent = state.status === 'failure' ? failureText(texts.failures, state.reason) : '';
  if (state.status === 'success') remove.close();
});
```

- **Its shape is the shape of a dialog above**, with nothing to type: what it is about and one
  "asked" are local; the outcome comes from the service's state. A failure is said in the dialog,
  which stays open, and the button can be pressed again; a success closes it. The row goes
  because the logic layer reads the list again (section 5.1), not because the view removes it.
- **Two questions, the row's own** (`UserRow.removeQuestion`, from the page texts). A person who
  accepted may hold appointments: "Remove Alice Liddell from this calendar? Their appointments
  still to come will be cancelled. This cannot be undone." An invitation that waits or was
  declined is only withdrawn: "Withdraw the invitation of anna@example.com?"
- **Two buttons, "Keep" first.** The keyboard is on "Keep" when the dialog opens, so Enter
  pressed by habit keeps; the Escape key closes it too. Nothing is typed to confirm.
- **The question describes the dialog** (`aria-describedby`): when it opens, a screen reader
  says its name, then the question, then "Keep". Without it the question, which is the whole
  point of the dialog, would be said only to someone who went looking for it.
- **No handler of the `close` event**, like every dialog of the page (the shape of a dialog
  above, "A close does nothing"): whom it is about is replaced at the next opening.
- **The button of a row says whom** to a screen reader (`aria-label`, "Remove Alice Liddell"),
  set by the script with the words of the logic layer.
- No helper that builds or updates nodes was written (section 7); the view's size is in
  section 7.1.

**The availability: a form that creates, a dialog that changes** (`docs/FRONTEND_VIEW_PLAN.md`
step 67: `#availability`, `frontend/src/views/availability.view.ts`). One screen with two
parts, each under its heading, "Types" and "Weekly patterns". A part is the shape of the users
screen: a fixed form that creates, the failure of its read with "Try again", the sentence of
an empty list, and the list. What is new:

- **Creating is a fixed form, changing is a dialog.** A row holds buttons only (section 3,
  rule 4): "Edit" and "Delete" for a type, "Change" and "Delete" for a pattern. "Edit" and
  "Change" open a dialog filled with the row's values: `dialog.rename`, titled "Edit type",
  the name and the capacity, and
  `dialog.change`, the six fields of the form that creates a pattern, written a second time in
  `index.html`. Both are forms with "Close" before their action, as the book dialog is. A
  button of a row says which row it is of to a screen reader (`aria-label`, "Change Monday
  09:00 – 13:00 Studio"), with the words of the logic layer.
- **Four forms, one shape.** The two forms that create and the two dialogs are each a `<form
  novalidate>` of `.field` elements (the pattern of a field in fault above), a failure and a
  button. The view finds the parts of the four with one look-up function and keeps them by
  the names their outcomes have in the stream (`typeCreate`, `rename`, `patternCreate`,
  `change`). Three functions serve the four: what a form holds, as text (`held`); a form
  filled with given values (`fill`); and what a write says in its form (`say`): each field in
  fault marked with its sentence under it, the failure, the appointments in the way. They set
  values and texts of elements found once; none builds a node. They are in the file the
  screen's two views share ("A screen with two views" below).
- **A type's capacity** (`docs/SHARED_CALENDAR_SPEC.md` section 6.1) is a number field beside
  the name, in the form that creates (filled with 1) and in "Edit type" (filled with the
  type's own); both always send it. Its hint, under it, says the bounds in words ("How many
  people at the same time: a whole number from 1 to 100."), and its refusal is that sentence.
  A type's row says "· 3 places" beside its name for a capacity above one, nothing for one.
- **A pattern's six fields**: "Weekday", "Start", "End" and "Type" are native lists, "Valid
  from" and "Valid until" native date fields; "Valid until" says under it "Leave empty for no
  end." "Start" and "End" are each a time, two lists (below). The choices of the weekday and
  of the start's hours are fixed, and the script sets them once, at the mount, from the logic
  layer; the end's follow the start (below): nothing off the 5-minute step can be chosen, and
  no window that is not whole hours. The choices of the type follow the stream. All are copies of one template,
  `tpl-choice`, and all are removed when the view is left.
- **A time is two lists, an hour and a minute** (section 11, decisions 195 to 198), in the five
  places that ask for one: the pattern's form and its dialog, the two forms of a single date
  that add a window, and the book dialog. The markup is a group, `<fieldset class="clock">`
  with the legend "Start" or "End", holding two native lists named `start-hour` and
  `start-minute` (or `end-…`), each inside a `<label>` whose words ("Hour", "Minute") are
  for a screen reader only (`.unseen`), a colon between them; the field's `.field` and
  `.refusal` stay around the group, and a refusal marks both lists. The minutes are the twelve
  steps of `TIME_STEP_MINUTES` (`shared/src/calendar/defaults.ts`), 00 to 55; the hour 24, the
  end of a day, has only 00. **In a form of a window** (section 11, decisions 201 and 202) a
  window lasts whole hours (`docs/SHARED_CALENDAR_SPEC.md` decision D33): the start's hours
  are 00 to 23, each with the twelve minutes but the hour 23, which has only 00; **the end is
  chosen as an hour**: its minute list holds one value, the start's minute, shown and not a
  choice, and its hours are those after the start's, up to 23, and 24 only when the start is on
  the hour (08:05 offers 09 to 23, 08:00 offers 09 to 24, 23:00 offers 24 alone). The end's
  lists follow the start whether the person chose it or the script set it. A time set by the
  script that the lists do not offer, a window stored before the rule (08:30–09:45), is added to
  them and shown as it is, never corrected without a word; its save is refused under "End". In
  the book dialog both times are the hours the slot's window touches, with all twelve minutes. Towards the
  logic layer a time stays one `HH:mm` text, put together and taken apart by
  `src/views/time.parts.ts` with `src/logic/times.ts`. **A start chosen by the person**, its
  hour or its minute, sets the end one hour later; when that is not possible, the end is the
  last time allowed: 24:00 in a form of a window, the end of the slot's window in the book
  dialog. In a form of a window a change of the start's minute alone keeps the end's hour, with
  the new minute, so the length chosen stays (08:05–11:05 becomes 08:30–11:30), and sets the end
  one hour after the start only when that hour is no longer offered. A change of the end never
  moves the start. A form or a dialog filled by the script
  shows its times as they are: a value set by the script sends no `change` event.
- **A list of types that arrives leaves what is chosen**, in the form and in the open dialog:
  the script notes the list's value, rebuilds its choices and puts the value back. **A chosen
  type that is no longer among them leaves none chosen** (a list set to a value it does not
  hold shows nothing), and the logic layer then refuses the form with "Type must be chosen."
  This is the second place where a redrawn region is a form control (the first is the book
  dialog's list of users): a fixed field whose choices change, never a field that is rebuilt.
- **The form that creates a pattern starts with no type chosen**, so that a type is always
  chosen on purpose; while no type exists the place of the type's hint says that one must be
  created first. Its starting values, and its return to them after a create that succeeded,
  come from the stream (another object for the fields), as the emptying of the users' address field does.
- **A result reaches the dialog that asked for it, and only it.** The four writes that have a
  check go through the logic object, whose stream carries one outcome per kind of write
  (section 5.1): whether it is under way, the refusals of its fields, its failure, the
  appointments in the way, whether it is done, and `about`, the id of the type or of the
  pattern it was asked for. The two forms that create show their outcome as it is. A dialog
  shows its own only while two things hold: its action was asked for since it opened (the
  local "asked" of the shape of a dialog), and the outcome is about what the dialog is about.
  It closes when that outcome is done. A button is disabled from the stream alone, while a
  write of its kind is under way.
- **An ended pattern** stays in the list (section 5.1) with the word "ended", fixed in the
  row's template and shown by the script, and a quieter look (`is-ended`).

**The conflicts list** (`docs/SHARED_CALENDAR_SPEC.md` section 6.7). A change of availability
that would leave booked appointments outside it is refused with `availability_conflict` and
the list of those appointments. Its markup, the same in each of its places:

```html
<p class="error failure" role="alert"></p>     <!-- the failure's own sentence -->
<div class="conflicts" hidden>
  <p class="conflicts-count"></p>              <!-- "2 appointments are in the way:" -->
  <ul class="conflicts-list"></ul>             <!-- copies of tpl-conflict: date, time, User -->
</div>
```

- **Four places**: the form that creates a pattern, the dialog that changes one, the dialog
  that confirms (for a pattern's deletion, and for "not available", the way back to the
  weekly patterns and an extra window's deletion), and under the windows of "this day only"
  when their save is refused. One template for a row, `tpl-conflict`; one function of the
  logic layer that makes the rows (`conflictList`, section 5.1); one function of the views
  that draws a list in a place (`showConflicts`). Adding an extra window never conflicts
  (`docs/SHARED_CALENDAR_SPEC.md` R-AV-04), so its form has no list.
- **The failure is one sentence, and the list stands under it** with the sentence that counts
  it. A failure that names no appointment shows its sentence alone.
- **Personal data** (`docs/FRONTEND_SERVICES.md` section 17.7): usernames and times reach the
  page through `textContent` only and are never logged. The list is taken out of the page at
  the next try (the stream no longer carries it), at the next opening of the dialog that
  showed it, and when the view is left. The id of an appointment never reaches the page.
- **Nothing can be done to an appointment from the list**: the sentence sends the
  Administrator to the week ("Cancel or move them in the week first.").
- **The fourth place was added with no word more** (`docs/FRONTEND_VIEW_PLAN.md` step 68): the
  markup above, `tpl-conflict`, `conflictList` and `showConflicts`.

**One dialog confirms** (`dialog.delete`, inside `#availability`): the dialog of the users
above, with three differences. It serves five things: the deletion of a type, of a pattern
and of an extra window, the way back to the weekly patterns (the deletion of a date's own
windows) and "not available", which deletes nothing. So its fixed words are neutral:
"Please confirm", "Keep", "Confirm"; what will happen is in the question, which the logic
layer makes ("Delete the type Studio? This cannot be undone.", "Make Monday 23 November 2026
not available? …"). It has the conflicts list. And two views open it, so it is mounted once,
apart from both (`mountConfirm`, in `availability.parts.ts`):

```ts
export type Confirmed = { busy: boolean; failure: string | null; conflicts: ConflictList | null; done: boolean };
export type Tell = (outcome: Confirmed) => void;   // how a view tells the opening it made
export type Confirm = { subscription: Subscription; open: (question: string, busy: boolean, confirmed: () => void) => Tell };

// In a view: the dialog is opened with the question and with what its button does.
const openDelete = (kind: 'type' | 'pattern', id: string, words: string) => {
  deleting = { kind, tell: confirm.open(words, deletePending[kind], () => (kind === 'type' ? types.remove(id) : rules.deletePattern(id))) };
};
```

- **What is local to the dialog** is in `mountConfirm`: which opening it is on, what its
  button does, and whether it was pressed since (the "asked" of the shape of a dialog). An
  opening starts clean; no handler of the `close` event.
- **A view tells the opening it made, and only that one.** `open` returns a function, `Tell`,
  through which the view says what the action is doing: under way, failed (with the
  appointments in the way), done. After the next opening, by either view, that function says
  nothing: a state that arrives late for a type cannot write into a dialog that is by then
  about a date. The button is disabled while the action is under way; a failure is shown,
  and a success closes the dialog, only when this opening's button was pressed.
- **Where the outcome comes from** differs by view. For a type and a pattern it is the state
  of the service of its kind (`removeState$`, `deletePatternState$`): a state of the other
  kind is not told. For the three things of a single date it is one outcome of the
  `DateScreen`'s stream, with what it is about (section 5.1).
- **Mounted by whoever shows the screen** (the entry of the table of screens, section 6) and
  handed to both views as a dependency. The precedent is `detail.view.ts`, a dialog two
  views use; there one view at a time mounts it, here two views are on show together, so
  neither can be the one that mounts it.
- **"Keep" first**, as before: the keyboard is on it when the dialog opens.

**A single date** (`docs/FRONTEND_VIEW_PLAN.md` step 68: the screen's third part, `section
.one-date` of `#availability`, `frontend/src/views/date.view.ts`). Under the heading "A single
date": a native date field and "Show"; under it, once a date is shown, that day.

- **The date's form** is a form whose field is checked: `novalidate`, the refusal under the
  field, nothing decided by the view or by the browser. No `min` is set on the field.
- **The day** is two descriptions and what changes them. "As the weekly patterns give it": a
  list of windows to read, or one sentence. "As it is now": one sentence that says which of
  the three the day is (the weekly patterns apply; it has its own windows; it is not
  available), the day's own windows, and three buttons: "This day only…", "Not available on
  this day" and "Back to the weekly patterns", each shown when the stream offers it. "Extra
  windows": their list, each row with "Delete", and a fixed form that adds one ("Start",
  "End", "Type", "Add window"). On the page a date override is "its own windows" and a
  one-off window "an extra window".
- **"This day only" is put together, then saved in one go.** The button starts a list of
  windows, shown in a box of its own: each row is the window's hours, its type and
  "Remove"; a fixed form under the rows ("Start", "End", "Type", "Add") adds one; "Discard"
  and "Save this day" end it. A window that overlaps one of the rows is refused at "Add":
  "Start" and "End" are both marked in fault, and the sentence, which names both, stands
  once, under "Start" (a field in fault with no words of its own, above). **No row holds a field** (section 3, rule 4): a window is
  removed and added, not edited in place, which is what keeps the first condition of
  section 7 away. The list is state of the logic layer (section 5.1): the view draws the
  rows the stream brings and calls `add`, `remove(index)`, `discard` and `save`.
- **Nothing is sent before "Save this day"**: one request with the whole list. A failure is
  said under the rows, with the conflicts list, and the rows stay.
- **Three templates**, all an `<li class="window-row">` with the hours and the type:
  `tpl-date-window` (to read), `tpl-draft-row` (with "Remove") and `tpl-extra-row` (with
  "Delete"). A button's name for a screen reader says which window it is of.
- **The two forms that add a window** have the shape of the screen's other forms. Their
  times are two lists each, as the pattern's: the end chosen as an hour; their list of types
  follows the stream and keeps what is chosen. They start, and go back after an add that
  was accepted, on 09:00 to 10:00 with no type chosen.
- **What is redrawn**: the day's lists when the stream brings another day object, the rows
  being put together when it brings another object for them, the choices when theirs
  changes. A notification of another kind leaves every row's button the same element.
- **While windows are being put together the day's three buttons are not shown** (the
  stream offers none): there is one thing under way, and its own two buttons end it.
- The view listens to one stream; its size is in section 7.1.

**A screen with two views** (`docs/FRONTEND_VIEW_PLAN.md` step 68). The availability is one
element and one entry of the table of screens, with two mount functions, each listening to
its own logic object: `mountAvailability` (the types and the patterns) and `mountDate` (a
single date). Both are mounted on `#availability`: the templates of a choice and of a
conflict and the dialog that confirms belong to the whole screen. `mountDate` looks its own
elements up under `.one-date` only, and `mountAvailability` reaches its lists of types
through its own forms, so neither touches the other's part.

What the two share is one file, `frontend/src/views/availability.parts.ts`:

| Export | What it is |
|---|---|
| `availabilityParts(root)` | Finds the screen's templates once and returns `copy` (a copy of a template's element), `choices` (the `<option>`s of a list), `showConflicts` (a conflicts list drawn in a place) and `form(selector, names)`: a form whose fields are checked, found once, with `held()`, `fill(values)` and `say(outcome)` |
| `mountConfirm(root)` | The dialog that confirms, above |

- These are functions `availability.view.ts` first had as local ones
  (`docs/FRONTEND_VIEW_PLAN.md` step 67), moved as they were when the second view needed the
  same ones: writing them twice was the alternative. None decides anything; each sets values
  and texts of elements found once, or fills copies of a template with `textContent`.
- **It is more than the "two small helpers" of section 3, rule 12**, and it is not local to
  one view: rule 12 was reworded to allow exactly this, with its bound (section 7.2).
- The sizes of the two views and of this file are in section 7.1.

## 5. The logic layer

Some of what the screens need may not be in a view (section 3, rule 1) and is not a remote call
either. It lives in the logic layer:

| What | Example |
|---|---|
| State that is not the server's and not one view's | Which week is on screen, and its Monday; which appointment is being moved to another time; which list of "My appointments" is on show, and the period of its history; which date of the availability is on show, and the windows of "this day only" while they are being put together |
| When to call again | After a booking, a cancellation, a change or a note saved, whatever its outcome, load the calendar again (`docs/FRONTEND_SERVICES.md` section 18.6) |
| A response made ready to draw | The week: per day, its windows, slots, busy blocks and appointments, each with its place in the day and its time as text |
| What is offered | Whether the note can be edited and whether "Change" and "Cancel" are shown for an appointment (the status, the end, the role, `cancellableUntil`) |
| The texts | A date and a time in the calendar's time zone, whatever the browser's; a failure `reason` in plain words (`docs/SHARED_CALENDAR_SPEC.md` section 16.8); each in the language in use, from the page texts it was given (section 12.4) |
| From the user's input to a call's argument | The booking body from a slot, a note and a username; the settings' body from four fields typed as text, or why not, field by field; the username to create from what its field holds, or why not; a type's name and a pattern's body from what their forms hold, or why not, field by field |

Its rules:

1. **Plain TypeScript and RxJS, no DOM.** Pure functions (a response in, a model out) and small
   classes with public observables and `void` methods, shaped like a service
   (`docs/FRONTEND_SERVICES.md` section 3). It can be read and tested without a browser.
2. **It receives the services through its constructor** and never creates them.
3. **It makes no remote call of its own**: it calls the services' methods and combines their
   streams.
4. **It holds no token** and reads none.
5. **It does not start by itself.** An object that triggers calls has a `start()` method that
   returns a `Subscription`; the shell calls it after the view is mounted (section 3, rule 8) and
   ends it with the view.
6. **Dates and times go through `shared/`'s time helpers** with the calendar's time zone, never
   through the browser's own zone.
7. **Tested like the services**: unit tests with no network and no DOM, inside the 100 % line
   coverage of `frontend/src`.
8. **Its words are the page texts it is given** (section 12.4): a class takes the `PageTexts`
   of the language in use in its constructor and keeps them for its life; a pure model takes
   the texts, or the group of them it needs, as its first parameter. No sentence is written in
   a file of the logic layer, and no stream of the language reaches a screen's class
   (`docs/MULTILANGUAGE_PLAN.md` decision D2; section 11, decision 218).

### 5.1 As built: thirty-six files

`frontend/src/logic/` (`docs/FRONTEND_VIEW_PLAN.md` steps 61 to 68,
`docs/CONVERSATIONAL_PLAN.md` step c12 for the assistant's two and `docs/CHANGE_PASSWORD_PLAN.md`
step p3 for the password's two, `docs/EMAIL_PLAN.md` step m2 for the facts' three, step m4 for the mail's one, step m5 for the daily mail's two and step m7 for the first sign-in's one, `docs/MULTILANGUAGE_PLAN.md` step l3 for the page's language), each with its test in
`frontend/tests/unit/logic/`:

| File | What it holds |
|---|---|
| `texts.ts` | Pure functions, the same in every language: a time (`timeText`, "09:00"), a range (`rangeText`, "09:00–10:00"), a UTC offset (`offsetText`, "+02:00"), whether a day's offset changes (`offsetChangesOn`); a date with a time (`dateTimeText(dates, …)`, "Mon 23 Nov, 10:00", with the language's `dates`); and a failure in plain words (`failureText(failures, reason, attempt, role)`, the sentence of the language's `failures`). The dates themselves are `PageTexts.dates`, `shared/`'s `dateFormats(language)` (section 12.4) |
| `language.ts` | The class `PageLanguage`, page-wide, made by `runShell`: the language in use and its page texts (`state`, `state$`), and `choose`, which this browser remembers and gives to the stream when it differs; and `firstLanguage`, the page's language before anyone signs in: this browser's memory, else the browser's own languages, else the bundle's default (section 12.4) |
| `week.model.ts` | Pure: `weekModel(texts, view, role)`, a `CalendarView` in, the week ready to draw out, an appointment drawn at least `SHORTEST_DRAWN` (15) minutes tall and marked `short`, its `shown` time its start alone when it is short and shares its width, the legend's types sorted by name in the texts' language (`texts.locale`); a slot's places in words (`placesOf`); and, for a User, the times they are busy in another calendar that fall in each day (`elsewhere`, from the view's `busyElsewhere`), drawn as a striped block that says "you have another appointment" and nothing of the other calendar (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 6.2). An appointment whose person's account is gone is named "Former user" (`personName` of `texts.ts`) |
| `times.ts` | Pure: a time as two lists. The minutes of an hour (`MINUTES`, `minutesOf`: only 00 for the hour 24), a time taken apart and put together (`partsOf`, `timeOf`), minutes and the clock (`minuteOfClock`, `clockOf`), the times of a form of a window (the start's hours `WINDOW_STARTS` and minutes `startMinutesOf`, 00 alone in the hour 23; the end's hours and one minute for a start, `windowEnds`; `LAST_TIME`), the hours of the book dialog (`windowHours`), and the end a start sets (`endFor`) or, in a form of a window, the end after the start's hour or minute chosen (`endAfter`) |
| `booking.ts` | Pure, for the book dialog: what is booked in words (`bookingText`), the hours the Administrator may choose, the slot's times and the window's end (`timeChoice`), the Users to choose from (`userChoice(texts, …)`), and from what the dialog holds to the argument of `AppointmentsService.book` (`bookingFor`) or, when it confirms a change, of `AppointmentsService.change` (`changeFor`), each with `overbook: true` when asked; what a refusal says in the dialog and whether it offers "Book anyway" (`refusalOf(texts, …)`, with the Administrator's `week.fullForAdmin`), and the appointment of the shown week in the way of a `user_busy` (`inTheWay`) |
| `appointment.detail.ts` | Pure: `appointmentDetail(texts, appointment, role, now, zone)`, an `Appointment` in, what the detail dialog shows out, with which of its three actions are offered (the note, "Change", "Cancel appointment"), the note as a text and as a field's value, and the sentence about them; `movingOf(detail, role)`, an appointment being moved, in the words of the banner and of the confirmation, with whose it is (`who`: the User's name for the Administrator, "You" for a User) |
| `week.screen.ts` | The class `WeekScreen`: which week is on screen, its loads and reloads, the detail of one of its appointments, and the appointment being moved to another time, one of its own or one handed over by the list screen; the dates of the week on show, for the mail dialog (`range`) |
| `appointments.model.ts` | Pure, for "My appointments": `appointmentRows(texts, appointments, now, zone)`, the list ready to draw (date, time, type, note, and the status in words); the two sentences of an empty list (`emptyText`); the period the history opens on (`defaultPeriod`) and the period's own checks (`periodRefusal`) |
| `appointments.screen.ts` | The class `AppointmentsScreen`: which of the two lists is on show, the period of the history, the time zone read from the settings, the loads and reloads, the detail of one of its appointments, and the hand-over of one to the week screen |
| `settings.model.ts` | Pure, for the settings form: what the fields are filled with (`settingsFields`), what the form says beside them (`settingsInfo`: the time zone, who saved last and when), the range of a field with its words (`settingRange`), and from what the fields hold to the body of the save or to the refusals (`settingsFor`) |
| `settings.screen.ts` | The class `SettingsScreen`: the settings read when the screen is shown, the save with its checks, and the read that follows every save |
| `users.model.ts` | Pure, for the users screen: the list ready to draw (`userRows`: the person's identifier, which the buttons' calls name; the name and the postal address, which only a person who accepted shows; the e-mail address; the state of the link and that state in words (`statusText`); the names of its "Send again" (an invitation that waits only, `resendLabel`) and "Remove" buttons; the question before the removal, one for a person who accepted and one for an invitation withdrawn (`removeQuestion`)), what a User is shown by, the name or else the address (`userName`), `sameRow`, and from what the field holds to the address to invite or to the refusal (`emailFor`, the shared `EmailAddress`). Its sentences are the page texts' `users` |
| `users.screen.ts` | The class `UsersScreen`: the list read when the screen is shown, the address checked at "Invite" and the invitation's dialog, its last look at the address before "Confirm", the resend of an invitation that waits through the same dialog, and the list read again after every invitation, resend and removal and when the page becomes visible |
| `availability.model.ts` | Pure, for the availability screen. The types: the list ready to draw (`typeRows`, with "· 3 places" and the fields "Edit type" opens with), what a name and a capacity are in words (`typeNameHint`, `typeCapacityHint`), what the form starts with (`STARTING_TYPE`), from what the field holds to the name or to the refusal (`typeNameFor`), from the two fields to the type or to the refusals (`typeFor`), the question before a deletion (`deleteTypeQuestion`). The patterns: the choices of the form's lists (`weekdayChoices`, from `texts.dates.weekdayName`, and `typeChoices`; the hours are `times.ts`'s), what the form starts with (`startingFields`), the fields of an existing pattern (`patternFields`), from what the form holds to the body or to the refusals (`patternFor`; the refusal of a window's two times, `endRefusal`, shared with `date.model.ts`), the list grouped by weekday and ready to draw (`patternGroups`), the question before a deletion (`deletePatternQuestion`) |
| `conflicts.ts` | Pure: `conflictList(conflicts, zone)`, the appointments in the way of a refused change of availability, ready to draw, with the sentence that counts them |
| `availability.screen.ts` | The class `AvailabilityScreen`: the settings (for the time zone), the types and the patterns read when the screen is shown, the four writes that have a check, and the lists read again after every write and when the page becomes visible; and `known$`, what it knows, for the object of a single date |
| `date.model.ts` | Pure, for a single date: the date chosen checked (`dateFor`), a date in full words (`texts.dates.fullDate`), the day as the weekly patterns give it and as it is now, with the three questions of the dialog (`dayModel`), the windows "this day only" starts from (`startingWindows`), those windows ready to draw (`draftModel`), one more of them or why not (`draftAdd`), and an extra window's body from its form (`windowFor`) |
| `date.screen.ts` | The class `DateScreen`: the date on show, its day read from the calendar view and read again after every write, the windows of "this day only" being put together, and the five writes on a date |
| `assistant.model.ts` | Pure, for the assistant's panel (section 6.1): the conversation put together from the replies with no message twice (`joined`) and ready to draw (`messageRows`); what a reply added for a screen reader (`newsOf`); the proposal with what became of each change and whether its buttons are offered (`proposalShown`); whether a change was made (`changeMade`); the line that counts the messages left (`remainingText`); and, one function per call, what the panel says and does about each reason of a failure (`loadTrouble`, `sendTrouble`, `continueTrouble`, `confirmTrouble`, `declineTrouble`): a `switch` over the call's closed list of reasons with no default, so a code added to a route does not compile until it is named |
| `assistant.screen.ts` | The class `AssistantScreen`: whether the panel is open, the first read at the first opening, the conversation on show, the loop that calls `continue`, the proposal, the failure line, what is in use, one state on one stream (`assistant$`), and `changed$`, which tells the shell that a change was made; the conversation's language, which its own sentences follow, else the page's (`spoken()`), and the page's language sent with every message. Its methods: `open`, `close`, `toggle`, `send`, `confirm`, `decline`, `end` |
| `password.model.ts` | Pure, for the password screen: what a new password still misses (`newProblems`: the shared rule's conditions, then being the current one again), their sentences (`problemTexts`), the hints of the three fields from what they hold (`passwordHints`, `emptyHints`: the current password missing, the conditions, the new one again missing or different), whether one stands (`hintStands`), and where a failure is said (`failurePlace`: a wrong current password under its field, the rest under the form). The same hints for the two fields of "Choose your password", which has no current password: `newPasswordHints`, `emptyNewHints`, `newHintStands`, and `againHint`, the one hint of the second field both screens use. It keeps no text typed |
| `password.screen.ts` | The class `PasswordScreen`: the hints while the person types (`typed`), the change asked of the `ChangePasswordService` only when no hint stands and none is under way (`change`), the button disabled meanwhile, and what each outcome means for the form: the fields emptied after a success and after a wrong current password, the other failures said under the form. One stream, `password$`; no password on it or on the object |
| `choose-password.screen.ts` | The class `ChoosePasswordScreen`, for "Choose your password": it follows the `LoginService`'s state (open while it is `new_password_required` or `answering`, with the account's name), the hints of the two fields at each keystroke (`typed`, with `newPasswordHints` of `password.model.ts`), the new password sent only when no hint stands and none is on its way (`choose`), the shared rule's refusal as the new field's hints and any other refusal under the form, and Cancel (`cancel`, the service's `reset()`). One stream, `choose$`; no password on it or on the object. It lives as long as the page, like the service it follows |
| `forgot-password.screen.ts` | The class `ForgotPasswordScreen`, for the forgotten password of the sign-in screen: one stream, `forgot$`, whose state names the step on show (`closed`, `address`, `code`), the one sentence said once a code was asked for, the hints of the code and of the two new fields (`newPasswordHints` of `password.model.ts`: the rule is not written twice), `pending`, `blocked`, the failure of the step, `changed` once the new password is set, and `emptied`. `open`, `close`, `send(email)`, `another`, `typed(fields)` and `save(fields)`; it follows the two state streams of the `ForgotPasswordService` and puts the service back to its first state at its start, at each opening and closing and at its end. **Once a code was asked for, the state is the same whatever the address**: no state says whether an address has an account, and none holds the address, the code or a password, which each method receives as the forms hold them and passes straight on. |
| `profile.model.ts` | Pure, the three details of a person in a form: their fields (`ProfileFields`, `EMPTY_FIELDS`), what is refused and why (`profileRefusals`, with the sentences of `profileRules(texts)` built from the shared limits), a refused field checked again as it is typed (`recheck`), from the fields to the details to send or the refusals (`profileFor`, the shared `UpdateMeBody`), the fields a person's details fill (`fieldsOf`), whether one is missing (`lacksDetails`, which the shell asks), and the state of a form that saves them (`EditState`, `NO_EDIT`) |
| `me.model.ts` | Pure, for "My details": a `PersonResponse` ready to show (`meDetails`: the address and the three details, one not held yet "Not set"), and the fields its Edit dialog opens with (`meFields`) |
| `me.screen.ts` | The class `MeScreen`: the person's own address and details read when the screen is shown and when the page becomes visible, `retry` after a read that failed, the Edit dialog's state and its save through `MeService.saveDetails`, after which they are read again; and the choice of language (`language`: the language the list shows, a save under way, why the last failed), saved at once with the session's `LanguageService` (`chooseLanguage`) |
| `calendars.model.ts` | Pure, for "Calendars": a `PersonResponse` turned into the rows of the two lists (`calendarLists`): a calendar with its name, the role in words, the names of "Open" and of "Leave this calendar" (`leaveLabel`, null for the calendar's Administrator, who cannot leave); an invitation with its name, the role invited with and the names of "Accept" and "Decline"; and `sameRows` |
| `calendars.screen.ts` | The class `CalendarsScreen`: the person read with `GET /me` when the screen is shown, after every answer to an invitation and every leaving, a failed one included, and when the page becomes visible; an invitation accepted or declined at once (`answer`), one at a time; the dialog that asks before a leaving (`askLeave`, `confirmLeave`, `closeLeave`); the sentence of a person with no calendar (`none`). One stream, `calendars$` |
| `details.screen.ts` | The class `DetailsScreen`, for "Your details": the three details checked at each key once refused (`typed`) and at "Save" (`save`), sent through `MeService.saveDetails`, one save at a time; a failure in plain words. One stream, `details$`, an `EditState`. It reads nothing: the shell knows the person |
| `all-calendars.model.ts` | Pure, for "All calendars": the calendars of `GET /calendars` turned into rows (`allCalendarRows`): the name, the Administrator's address with the state of their invitation in the users screen's words, or that there is none, the number of Users, "being deleted", and the names of the row's buttons, null for one the row does not offer (no way in, no rename and no "Send again" for a calendar being deleted; "Send again" only while the invitation waits); and a name typed checked with the shared `CalendarName` (`calendarNameFor`: the name trimmed, or the refusal with the shared limit) |
| `all-calendars.screen.ts` | The class `AllCalendarsScreen`: the list read with `GET /calendars` when the screen is shown, after every result of a creation, a resend, a rename and a deletion, a failed one included, and when the page becomes visible or the assistant made a change; the form's two fields checked (`create`, `typed`); the last look and its answer for a creation and for a resend (`resend`, `confirm`, `closeLook`); the dialog that renames (`askRename`, `rename`, `closeRename`); the dialog that deletes, or starts a deletion again (`askDelete`, `confirmDelete`, `closeDelete`). One stream, `all$` |
| `calendar-name.screen.ts` | The class `CalendarNameScreen`, for the settings' "Calendar name": the field filled with the name of the calendar on screen, which the shell hands it; the name typed checked with `calendarNameFor` before any call (`save`); the save through `CalendarsService.renameCalendar`, after which the field holds the name as stored and "Name saved." shows until the next edit (`edited`). One stream, `name$`. It reads nothing |
| `mail.screen.ts` | The class `MailScreen`, for the week's "E-mail…" dialog: what the mail will hold, in the role's words; the request through `MailService` (`send`), nothing while one is under way; after its success the person's address read with `MeService.getMe()` and said masked (`texts.mail.sent`); a failure in plain words (`failureText(…, 'mail')`); `reset` when the dialog opens again, so that an answer no dialog waits for is not shown |
| `daily-mail.model.ts` | Pure, for the settings' "Daily e-mail": what its two fields are filled with (`dailyFields`, the hour as `07:00`, `hourText`, the same in every language), the range under the hour (`dailyRange`, with the calendar's time zone when known), and the hour typed checked (`dailyFor`: `7`, `07` or `07:00`, a whole hour 0 to 23, else the refusal of the texts' `settings`) |
| `daily-mail.screen.ts` | The class `DailyMailScreen`: the daily mail's settings read when the screen is shown, the save of the two fields checked before any call, the read after every save; `503 mail_unavailable` says "E-mail is not available yet." in place of the fields; the time zone heard from the calendar's settings, which it never asks for itself |

**"Now" is passed in.** Nothing in `logic/` reads the clock by itself. `WeekScreen` receives a
function `now: () => Date` through its constructor (the shell passes `() => new Date()`, a test a
fixed moment). Everything about one loaded week comes from the view's own `generatedAt`,
including the day marked as today. What can be done to an appointment is another matter: the
week may have been on screen for hours, so `detail(appointmentId)` reads `now()` at the moment
the dialog opens.

**"Today" is taken in the default time zone, and only there.** The week on screen at the start,
and the one "Today" returns to, is the week of `now()` in `DEFAULT_TIME_ZONE` (`Europe/Rome`,
from `shared/`). The screen makes no request for the settings: the first week is loaded at once.
This is the one place where the default zone stands for the calendar's. Every date and time of a
loaded week is shown in the zone the server names (`view.timeZone`), and the day marked as today
is the date of `generatedAt` in that zone. **Known limit:** with a calendar deployed in another
time zone, around midnight the screen can open on the neighbouring week (the one that holds
today in `Europe/Rome`, not in the calendar's zone). "Next" or "previous" reaches the right one.
Lifting the limit means reading the calendar's zone before the first load.

**Dates and times** go through `shared/`'s helpers only (`localDateOf`, `localTimeOf`, `addDays`,
`weekdayOf`, `toInstant`). A date is turned into words by the language's `dates`
(`shared/`'s `dateFormats(language)`, section 12.4), from the names written once per language
and the date's own digits, so that neither the browser's zone nor its locale data changes the
text; `Intl` words nothing on the page.

**The UTC offset** of an instant is derived from those helpers: the local date and time read as
if they were UTC, minus the instant, to the minute. `shared/` has no function for it and was not
changed.

**The night the clocks go back** (`docs/SHARED_CALENDAR_SPEC.md` R-SLOT-01 and section 16.8):

- On a day in which the calendar zone's offset changes, in either direction, every time shown in
  that day carries its offset ("02:00 +02:00 – 02:00 +01:00"); on every other day none does.
- A block is placed by its local clock time. One that crosses the repeated hour and ends, on the
  clock, no later than it starts gets its real length.
- Two blocks **of the same kind** (two slots, two appointments, two busy blocks, two windows)
  that the clock puts in the same place without their sharing a moment are drawn side by side,
  each half the width, the earlier on the left: the model says `lane` 0 or 1 of `lanes` 2, the
  view applies it as a class. Blocks of different kinds in that place are not moved apart: an
  appointment in one of the two hours covers a free slot in the other.
- One placement serves that night and the Administrator's appointments that overlap
  (`columnsOf`): the blocks of a kind, taken by their clock time and then by their real start,
  are chained while one starts before the latest end so far (`[start, end)`: touching blocks
  are not chained); each takes the leftmost column free at its start, and every block of a
  chain says the chain's number of columns, which is its peak. A chain of 10:00–10:30,
  10:15–10:45, 10:30–11:00 and 10:45–11:15 is two columns. The style sheet has the classes for
  two and three; a chain of the Administrator's appointments with four columns or more becomes
  one group block (below). On the night the clocks go back a chain and its peak are taken on
  the clock, so the repeated hour keeps its two lanes in the same model.
- The night the clocks go forward needs nothing: no block exists in the missing hour, and a slot
  across it is two hours tall on the clock, as `docs/SHARED_CALENDAR_SPEC.md` R-TIME-03 has it.

**The week model.** Per day: its date, its label, whether it is today; its windows (type name,
colour), its free slots, its busy blocks, its appointments; each block with `top` and `height`
as percentages of the hours shown, and its time as text. For the week: the time zone's name, one
label per hour shown (08:00 to 18:00, widened to whole hours to hold everything in the week) and
the legend (the types met in the week, by name). A type's colour is a number from 0 to 5 made
from its id, the same in every week, applied as a class (`type-0` … `type-5`) that the style
sheet defines: no colour is computed at run time. For the Administrator every appointment
carries its User's name; for a User the own appointments say "You" and other people's time is a
busy block with no name, which is what the server sends (`docs/SHARED_CALENDAR_SPEC.md` section
11.6): the model adds nothing to it. For the dialogs, a slot also carries its own `start` and
`end` instants, its day's label, its type's name and the instants of the window that holds it;
an appointment carries its `appointmentId`. The window is the whole stretch of the slot's type:
two windows that touch and share a type count as one, through `shared/`'s `effectiveWindows`
(`docs/SHARED_CALENDAR_SPEC.md` section 6.6).

The capacity of a type (`docs/SHARED_CALENDAR_SPEC.md` R-SLOT-02 to R-SLOT-04 and section 16.8):
a slot carries `places` ("free" for a capacity of one, "2 of 3 places left" above, "Full" at
no place left, which only the Administrator is sent) and `full`; and `tab`, null for a slot
drawn whole, or the short text of a slot that appointments overlap on the clock ("Full",
"2 left"), drawn as a tab beside them. An appointment and a group carry `beside`, true when a
slot of the day overlaps them, so that they leave the tab room. For the Administrator, a chain
of appointments whose peak is more than three (`SIDE_BY_SIDE`) is one `GroupBlock` over the
chain's span on the clock, in `groups` and no longer in `appointments`: its time from the
earliest start to the latest end, "N people · <type>" (the type of the earliest: windows of
one date never overlap, `docs/SHARED_CALENDAR_SPEC.md` R-AV-01), its heading with the day, and
its rows by start, each with the time, the User and the `appointmentId` the detail opens with.
A User is never grouped.

A short appointment (`docs/SHARED_CALENDAR_SPEC.md` decision D32): an appointment is placed by
its drawn span, at least `SHORTEST_DRAWN` (15) minutes from its start, never past the last hour
shown (one at 23:55 is drawn 23:45 to 24:00), and marked `short` when drawn at that least
height. The columns and the chains take the drawn spans, so 10:10–10:15 and 10:15–11:00 stand
side by side; a group's span is the drawn one. A slot's tab and `beside` take the true times:
a short block may cover up to ten minutes of the top of the free slot that follows it. A short
block in more than one column has too little width for both its times and its User on its one
line: its `shown` time is its start alone ("10:10 alice"), while `time`, which names the block
for a screen reader and opens the same detail, stays whole (decision 203).

**The week screen:**

```ts
// The last week loaded stays in `week` while another loads or fails. `moving` is the
// appointment being moved to another time, in words, or null.
export type WeekState = { label: string; loading: boolean; failure: string | null; week: WeekModel | null; moving: Moving | null };
export type Moving = { appointmentId: string; when: string; what: string; who: string; note: string };

export class WeekScreen {
  readonly week$: Observable<WeekState>;

  // `calendar`: `load`, `reload` and `calendarState$` of the CalendarService.
  // `appointments`: `bookResult$`, `cancelResult$`, `updateNoteResult$` and `changeResult$` of
  // the AppointmentsService.
  // `visible$` notifies each time the page becomes visible again.
  constructor(calendar: WeekCalendar, appointments: WeekAppointments, role: Role, now: () => Date, visible$: Observable<unknown>) { … }

  start(): Subscription { … } // loads the week on screen, then every week the person moves to,
                              // and the same week again after a write and when the page is back
  previous(): void { … }
  next(): void { … }
  today(): void { … }         // loads again even when the week of today is on screen
  detail(appointmentId: string): AppointmentDetail | null { … }
  move(appointmentId: string): void { … } // starts the move of an appointment of the week on screen
  handOver(moving: Moving, date: string): void { … } // another screen's appointment to move
  keep(): void { … }                      // ends it, leaving the appointment as it is
  refusal(reason: string, asked: Asked): Refusal { … } // what a refused booking or change says
}
```

The view subscribes to `week$` and forwards three buttons to `previous()`, `today()` and
`next()`, "Change" to `move(…)` and the banner's button to `keep()`. It knows nothing of
Mondays, of loads, or of what ends a move. A refused booking or change is put in words by
`refusal(reason, asked)`, with the role and the appointments of the week last loaded: the
`refusalOf` of `booking.ts`.

- A change of week loads at once. While it loads, the last week stays, with `loading` true and
  the new label, in one notification.
- A failed load keeps the last week and carries the failure in plain words. A second failure
  replaces the first; the failure stays while the next load is pending; a success removes it.
- Before `start()` nothing is loaded, and nothing after its subscription ends: a move then
  changes the label only.

**The week is loaded again after every booking, cancellation, change and note saved, whatever
its outcome.** The reload is the week screen's, not the view's: between `start()` and the end
of its subscription it listens to `bookResult$`, `cancelResult$`, `updateNoteResult$` and
`changeResult$` and calls `calendar.reload()` at each result, a failure included and whatever
the reason. After a write that failed the server
may still have applied it (`docs/SHARED_CALENDAR_SPEC.md` section 16.3), and after a refusal
such as `slot_taken` the week on screen is no longer true. A result stream hands its last result
to a new subscriber at once: that one came before this `start()` and reloads nothing.

**The week is loaded again every time the page becomes visible.** What other people booked or
cancelled in the meantime is then shown when someone looks. The logic layer has no document to
ask (section 5, rule 1), so `WeekScreen` receives a stream, `visible$`, as it receives "now",
and calls `calendar.reload()` at each notification: the week on screen, whichever it is, and
nothing while the screen is not started. **Nothing is pushed and nothing is asked on a timer**:
the API is request and answer only, so there is no call while nobody is looking, and real-time
updates would be a feature of their own (`docs/FRONTEND_VIEW_PLAN.md` section 8, decision 11). A
reload that finds a dialog open leaves it as it is (section 4).

**The detail of an appointment.** `detail(appointmentId)` finds the appointment in the last
calendar view loaded, the one on screen, and returns `appointmentDetail(…)` of it, or `null`
when that week does not hold it. Which of the three actions are offered is decided there, not
in the view (`docs/SHARED_CALENDAR_SPEC.md` sections 8.3 to 8.5,
`docs/FRONTEND_SERVICES.md` section 19.6), with the `now()` read when the dialog opens:

| Action | Offered (`can…`) |
|---|---|
| The note (`canEditNote`) | To both roles while the appointment is booked and has not ended. No notice applies (`docs/SHARED_CALENDAR_SPEC.md` R-NOTE-01) |
| "Change" (`canChange`) and "Cancel appointment" (`canCancel`) | Always together: a change must pass the rules of a cancellation (`docs/SHARED_CALENDAR_SPEC.md` R-CHG-01). To the Administrator while the appointment is booked and has not ended; to a User while "now" is not after `cancellableUntil`, the instant the server computed (exactly at it they are still offered, one millisecond later they are not) |

The detail carries the note twice: as a text to read (`note`, "—" when there is none) and as
the value of the field (`noteValue`, empty when there is none). **One sentence** says what the
appointment is, for both roles and on both screens, in this order:

| The appointment | The sentence |
|---|---|
| Cancelled with the reason `changed` | "This appointment was moved to another time." |
| Cancelled otherwise (`cancelled`, `user_deleted`) | "This appointment was cancelled." |
| Booked, and its end is not after "now" | "This appointment has ended." |
| Booked and still to end, a User, "now" not after `cancellableUntil` | "It can be changed or cancelled until Mon 23 Nov, 09:00." |
| Booked and still to end, a User, later than that | "It is too late to change or cancel this appointment." (the note's field is there all the same, and no words are added about it) |
| Booked and still to end, the Administrator | Nothing: both actions are offered |

The week holds booked appointments only, so the first two are met from the history of "My
appointments". The server decides again when the call is made.

**Moving an appointment to another time** (`docs/FRONTEND_VIEW_PLAN.md` step 63). Which
appointment is being moved is state of the week screen, carried by `week$` as `moving`, so the
view keeps listening to one stream for the week.

- **What starts it:** `move(appointmentId)`, for an appointment of the week on screen that can
  be changed at that moment, while the screen is started. The screen takes a **copy in words**
  (`movingOf`): the time it is moved from, the same with its type (and, for the Administrator,
  the User's name) for the banner, and its note. The week object stays the same, so nothing is
  redrawn.
- **Any week.** Previous, next and "Today" work as usual while moving. The old appointment may
  then be outside the week on screen, where `detail(…)` looks; the banner and the confirmation
  name it from the copy, whose words do not change with the week, its zone or a later reload.
- **What ends it:** a change that succeeds (the screen hears `changeResult$`), `keep()`, and the
  end of the subscription of `start()`: leaving the screen or signing out. Started again, the
  screen moves nothing.
- **What does not:** a refused change, whatever the reason, also when the reason is about the
  old appointment (`appointment_not_found`, `appointment_not_active`,
  `cancellation_notice_too_short`, `user_not_found`): one rule for every refusal, and the
  person gives up with the banner's button. Nor a reload of the week, the page becoming
  visible, another write's result, or the confirmation being closed.
- **What can be clicked while moving** is the view's part (section 4): free slots only.

**"My appointments": the list screen** (`docs/FRONTEND_VIEW_PLAN.md` step 64).

```ts
// `period` is the history's, null until the history is first chosen, and another object only
// when another period is accepted. `rows` is the last list loaded for the mode and the period
// on show, null until there is one. `refusal` says why the period typed was not asked for.
export type ListState = {
  mode: 'upcoming' | 'history'; period: { from: string; to: string } | null;
  loading: boolean; failure: string | null; refusal: string | null;
  rows: readonly AppointmentRow[] | null; empty: string | null;
};

export class AppointmentsScreen {
  readonly list$: Observable<ListState>;

  // `settings`: `load` and `settingsResult$` of the CalendarSettingsService.
  // `appointments`: `list`, `appointmentsResult$`, `cancelResult$` and `updateNoteResult$`.
  // `week`: `handOver` of the WeekScreen.
  constructor(settings: ListSettings, appointments: ListAppointments, week: ListWeek, role: Role, now: () => Date, visible$: Observable<unknown>) { … }

  start(): Subscription { … }            // the settings, then the list the screen is on
  upcoming(): void { … }
  history(): void { … }                  // over the period it was left on; the first time, the default one
  show(from: string, to: string): void { … } // the history over the period typed, or why not
  detail(appointmentId: string): AppointmentDetail | null { … }
  move(appointmentId: string): void { … }    // hands the appointment over to the week screen
}
```

- **The time zone comes from the settings.** The answer of `GET /calendar/appointments` does
  not name the calendar's zone, and the list can be the first screen a User lands on. At each
  `start()` the screen reads `GET /calendar/settings` once, through the
  `CalendarSettingsService`, and only then asks for the list; every date and time of the list,
  the detail it answers and "today" for the default period use that zone. While it is not known
  nothing is listed and the stream says `loading`. A failed read is the failure shown in the
  place of the list, and choosing a mode again reads again. The read is for the zone only: no
  setting is shown or changed. Nothing here uses `DEFAULT_TIME_ZONE`. **The week screen opens
  without that request**: its limit around midnight (above) stands, and lifting it has a
  precedent here.
- **Two modes, one list.** Upcoming is `list({ upcoming: 'true' })`, which the service sends
  with `status=booked`; the history is `list({ from, to, status: 'all' })`. They share the
  service's one pair of streams, so a change of mode or of period while a load is under way
  replaces it.
- **The period.** The history opens on the 30 days that end today (`defaultPeriod`), today in
  the calendar's zone, loaded at once. `show(from, to)` first checks the period
  (`periodRefusal`): a date missing ("Choose both dates."), the first date after the last ("The
  first date is after the last one."), or more days than one list may hold ("A period can be
  at most 92 days long. Choose a shorter one.", the number being
  `CALENDAR_LIMITS.appointmentListDays` of `shared/`). A refusal is carried by the stream as
  `refusal`, no request is sent, and the list on screen stays. Everything else about a date is
  the service's and the server's to say. A period may hold future dates. **Known consequence
  of the default:** the list is selected by the appointment's own date, not by the day it was
  cancelled, so an appointment cancelled or moved today that was to take place next week is
  not in the 30 days that end today; a period that reaches forward shows it.
- **What is kept, and what is not.** The mode and the period are state of the screen object,
  which lives as long as the session (section 6): left and found again, the screen is on the
  mode and the period it was left on. The zone and the list are forgotten when the
  subscription of `start()` ends: the next `start()` reads the settings again, says `loading`
  with no row, then lists. Another mode or another period also forgets the list on show, which
  is not theirs; the same ones, loaded again, keep it meanwhile, and a load that fails keeps it
  with the failure.
- **A row** (`appointmentRows`): the date ("Mon 23 Nov"), the time in the calendar's zone, with
  the offsets on a day the clocks change, the type, the note (empty when there is none) and the
  status in words: "Booked"; "Ended" for a booked appointment whose end is not after "now"
  (`docs/SHARED_CALENDAR_SPEC.md` section 8.1: derived from the clock, not stored);
  "Cancelled"; "Changed" for one cancelled with the reason `changed`. The order is the
  server's, by start. An empty list has one sentence per mode: "You have no upcoming
  appointments." and "There are no appointments in this period." Nothing is paged: one list
  holds at most 92 days. **Known limit:** a row's date has no year, like every date of the
  week; a history across the end of a year does not say which year a row is in.
- **The reloads.** Between `start()` and the end of its subscription the list on show is
  loaded again at every result of `cancelResult$` and `updateNoteResult$`, a failure included,
  and at every notification of `visible$`, the same stream the shell hands the week screen;
  not for a result that was already there at `start()`. While the zone is not known, a reload
  reads the settings again.
- **The detail** of an appointment of the last list loaded is `appointmentDetail(…)` in the
  zone of the settings, with `now()` read when the dialog opens, or `null`.

**"Change" from the list goes to the week: the hand-over.** The new time is chosen where times
are shown. `AppointmentsScreen.move(appointmentId)` makes the appointment's copy in words
(`movingOf`, in the zone it knows) and calls `WeekScreen.handOver(moving, date)` with it and
the appointment's local date; the list's view then asks the shell for the week (section 6).

- **Taken at the next `start()`** of the week screen, or at once when it is started: the week
  on screen becomes the one that holds the date, and `week$` carries the move, with the words
  handed over. From there everything is a move started in the week: any week, a free slot, the
  confirmation, "Keep the appointment as it is".
- **Taken once.** Leaving the week still ends the move (the end of the subscription of
  `start()`), and a later `start()` moves nothing: a User who goes back to the list while the
  banner shows finds the list as usual, and the week, shown again, on the week it was left on
  with no banner.
- **Never taken** (the address did not change, the person signed out), it is dropped with the
  session's objects.
- Nothing is handed over for an appointment the list does not hold or that cannot be changed
  at that moment.
- After a change made this way the person is in the week, where the new appointment is.
  Nothing brings them back to the list.

**The settings screen** (`docs/FRONTEND_VIEW_PLAN.md` step 65; the Administrator's).

```ts
// `fields` is what the form is filled with: null until the settings are read, and another
// object only when the form is to be filled again. `info` is what the form says beside the
// fields. `unread` is why the settings could not be read, while there is no form.
export type SettingsState = {
  loading: boolean; unread: string | null;
  fields: SettingsFields | null; info: { timeZone: string; lastSaved: string } | null;
  saving: boolean; refusals: Partial<Record<SettingField, string>>; failure: string | null; saved: boolean;
};

export class SettingsScreen {
  readonly settings$: Observable<SettingsState>;
  // `settings`: `load`, `settingsResult$`, `update` and `updateResult$` of the CalendarSettingsService.
  constructor(settings: SettingsCalls) { … }
  start(): Subscription { … }            // reads the settings
  retry(): void { … }                    // reads again, after a read that failed
  save(fields: SettingsFields): void { … } // checks the fields; saves, or says which are in fault
  edited(): void { … }                   // something was typed or ticked: "saved" no longer holds
}
```

- **The fields are checked here, before any call** (`settingsFor`). What a field holds is text.
  It is accepted when, spaces around it aside, it is written with digits only and its value is
  inside the field's range; the ranges are `SETTINGS_RANGES` of `shared/`, never a number
  written a second time. So twenty-four typed alone, between spaces or after a zero is
  accepted; a decimal point (also followed by a zero), an exponent, a sign, an empty field and
  a word are refused. Every field in fault is said, not the first only, each with one
  sentence that names it in the words of its label and says the range: "Booking horizon must be
  a whole number from 1 to 365." No request is sent, and nothing else in the state changes.
- **The service checks again**, with the shared schema, what the logic accepted. Its
  `invalid_request` carries a message that names the field, but that message is a developer's
  and never reaches the page (section 11, decision 27): this is why the check is made twice. A
  body accepted here and refused there would be a defect; the person would read the general
  sentence of `invalid_request`.
- **"No limit" is a checkbox** (`noLimit` of the fields): ticked, `null` is sent and the
  limit's field is not looked at; not ticked, the field's number is sent, and an empty field is
  a field in fault. An empty field never means "no limit".
- **Beside the fields**: each range in words (`settingRange`, "hours, from 0 to 720"); the
  calendar's time zone, read-only (`docs/SHARED_CALENDAR_SPEC.md` R-TIME-01); and "Last saved
  by admin on Thu 19 Nov, 16:44", the moment in the calendar's zone, or "These are the default
  settings: nobody has saved them yet." while `updatedAt` is `null`
  (`docs/SHARED_CALENDAR_SPEC.md` R-SET-01).
- **Reading.** `start()` reads the settings; until they arrive there is no form and the stream
  says `loading`. A read that fails is `unread`, in plain words, in the place of the form, and
  `retry()` reads again.
- **After a save, whatever its outcome, the settings are read again**
  (`docs/SHARED_CALENDAR_SPEC.md` section 16.3). On a success `saved` is true and the form is
  filled with what the server answered (`fields` is another object). On a failure `failure`
  says why and **`fields` stays the same object**, so what was typed stays in the form. The
  read that follows brings `info` up to date in both cases and fills nothing; if that read
  fails nothing is said of it.
- **`saved` lasts until the next save or the next edit** (`edited()`); the refusals until the
  next "Save".
- **Nothing else is told of a change of settings.** The week and the list read what they need
  when they are next shown or loaded again. The settings screen is the Administrator's and the
  only screen on show when a save is made, so nothing on screen is stale after it; a User's
  open page shows slots and "can be cancelled until" as they were until its next load (a
  change of week, a write, the tab shown again), and the server decides every write with the
  new values (`docs/SHARED_CALENDAR_SPEC.md` R-SET-03).
- **One `CalendarSettingsService` per session serves two screens**: the list screen, for the
  time zone, and this one. Each listens while it is started and takes no result that was
  there before its `start()`.
- **Values typed and not saved are lost** at a change of screen and at signing out, with no
  question: the end of the subscription forgets everything, and the next `start()` reads.

**The settings' "Daily e-mail"** (`docs/EMAIL_PLAN.md` step m5, `docs/EMAIL_ARCHITECTURE.md`
section 11; the Administrator's). A part of the settings screen with a logic object and a view
function of its own (`DailyMailScreen`, `mountDailyMail` in `settings.view.ts`), so that the
calendar's settings and the mail's stand apart: a failure of one read hides nothing of the
other, and each has its own Save.

```ts
export type DailyMailState = {
  loading: boolean; unavailable: string | null; unread: string | null;
  fields: DailyFields | null; timeZone: string | null;
  saving: boolean; refusal: string | null; failure: string | null; saved: boolean;
};

export class DailyMailScreen {
  readonly daily$: Observable<DailyMailState>;
  // `mail`: the MailSettingsService's read and save; `calendar`: the calendar settings' results.
  constructor(mail: DailyMailCalls, calendar: CalendarZone) { … }
  start(): Subscription { … }            // reads the daily mail's settings
  retry(): void { … }
  save(fields: DailyFields): void { … }  // checks the hour; saves, or says why not
  edited(): void { … }
}
```

- **Two fields**: a switch, "Send the daily e-mail", and the hour, shown as `07:00`. The hour
  typed is accepted as `7`, `07` or `07:00`, a whole hour from 0 to 23, spaces around it aside;
  anything else is refused under the field in one sentence, with no request. Beside it, the
  range and the calendar's time zone, read from what the settings screen reads (the screen's
  `CalendarSettingsService`); until it is read, or when its read fails, the range says no zone.
- **"E-mail is not available yet."** in place of the fields when a read or a save answers
  `503 mail_unavailable`: the stack's stage, not a failure, so there is no "Try again".
- Reading, saving, `saved`, the read after every save and the typed values kept after a
  failure are as the calendar's settings above.
- The assistant changes nothing of the mail settings, so the shell does not restart this part
  on `changed$`.

**The users screen** (the Administrator's; `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 5.1
and 13).

```ts
// `rows` is the last list read: null until there is one and after a read that failed, and
// another object only when the Users read differ from those on show. `field` is what the
// form is filled with: another object only when it is to be emptied. `refusal` is why the
// address was not sent. `invite` is the invitation's dialog, null while it is closed.
export type UsersState = {
  loading: boolean; unread: string | null; rows: readonly UserRow[] | null; empty: string | null;
  field: InviteField; refusal: string | null; invite: InviteState | null;
};
// The invitation's dialog: the last look at the address (`question`); `sending` while the
// invitation or the resend is under way; then `answer`, where the invitation went, or `failure`.
export type InviteState = { question: string; sending: boolean; answer: string | null; failure: string | null };

export class UsersScreen {
  readonly users$: Observable<UsersState>;
  // `users`: `listUsers`, `inviteUser`, `resendInvitation` and the results of those three and of
  // the removal, of the UsersService. `visible$` notifies each time the page becomes visible.
  constructor(users: UsersCalls, visible$: Observable<unknown>, texts: PageTexts) { … }
  start(): Subscription { … }      // reads the list
  retry(): void { … }              // reads again, after a read that failed
  typed(email: string): void { … } // checks again a refused address
  invite(email: string): void { … } // checks the address; opens the invitation's dialog, or says why not
  resend(row: UserRow): void { … }  // the row of an invitation that waits: opens the same dialog
  confirm(): void { … }             // "Confirm": the invitation or the resend is sent, once
  closeInvite(): void { … }         // "Back", "Close" or the Escape key
}
```

- **The invitation's dialog.** `invite` checks the address and, when it is one, opens the dialog
  with the texts' `users.inviteQuestion(email)`, the address as the shared rule makes it; `resend`
  does the same for the row of an invitation that waits, with the row's address. Only `confirm`
  calls the service, once per look (not while `sending`, not after the answer). The result is
  shown in the dialog that sent it, if it is still open: a success as
  `users.invitedAnswer(email)`, a failure as `failureText`, but an invitation the server failed
  (`internal_error`) as `users.inviteFailed`, "The invitation could not be sent, and nothing was
  kept. …" (the route ends an account it made for nothing). `closeInvite` closes it; a call
  already sent goes on, and the list is read again at its result. An invitation that went
  empties the form, whether the dialog is open or not.
- **The address is checked here, before any call** (`emailFor`), with the shared `EmailAddress`
  and nothing else: no pattern and no length is written in `frontend/src`. The address is what
  that rule makes of the text, trimmed and in lower case; the refusal is the sentence of the
  page texts' `profile.email`. No request is sent for a text refused.
- **The service checks again**, with the same rule (`InviteUserBody`); its message never reaches
  the page (section 11, decision 27).
- **An address invited already is the server's to say**: the server answers `already_invited`,
  and the dialog says it as a `failure`, not as a refusal of the field.
- **No password passes through this object**, nor through the service: the invitation's answer
  is the person's identifier, the address and the state `pending`
  (`docs/FRONTEND_SERVICES.md` section 13). The screen reads an invitation's and a resend's
  result through types of its own (`InviteOutcome`, `ResendOutcome`: a success, or a failure
  with its reason), so it uses nothing of a success but the fact that it came.
- **One request.** A row is what `GET /calendars/{calendarId}/users` gives of a link: the state,
  the address, and of a person who accepted the name and the postal address. The dates the
  route also gives are not shown, so the screen needs no time zone. The order is the server's:
  by address, never the Administrator.
- **The state of a row is the link's** (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 3.2):
  `pending`, `accepted` or `declined`, in the words of the language in use (`statusText`:
  "invited", "accepted", "declined"). Only a pending row has a `resendLabel`, so only it offers
  "Send again"; every row offers "Remove", with the question that fits it. Two reads that differ
  only in a state are different lists, and the rows are drawn again.
- **Reading.** `start()` reads the list; until it arrives the stream says `loading`. A read
  that fails is `unread`, in plain words, in the place of the list, and `retry()` reads again;
  the form stays usable meanwhile. **A list that could not be read again is taken off the
  screen**: it is not known to be true any more.
- **The list is read again** after every result of an invitation, a resend and a removal, a
  failure included: a failed write may have been applied (`docs/SHARED_CALENDAR_SPEC.md` section
  16.3), and a removal answered `user_not_found` means the list on show is old. And every time
  the page becomes visible. Not for a result that was already there at `start()`.
- **The same Users keep the same rows object** (`sameRow`: the identifier, the state, the name,
  the two addresses). A read that brings what is on show changes `loading` only, so the view
  redraws nothing and the keyboard stays on a row's button through it; a dialog that is open is
  left as it is in every case.
- **The removal is called by the view**, from its dialog (`UsersService.removeUser`), like a
  cancellation from the detail; its failure is said there with `failureText`. The screen only
  hears its result, to read the list again.
- **One `UsersService` per stay in a calendar serves the week's book dialog and this screen.**
  `listUsers` has one pair of streams and one pending call; only one screen is on show at a
  time, so the two never ask together. This screen takes no list that was there before its
  `start()` (the book dialog may have left one) and reads its own; the book dialog asks at every
  opening (section 4) and offers the people who accepted. `inviteUser`, `resendInvitation` and
  `removeUser` are this screen's only.
- **What is kept, and what is not.** Nothing: the end of the subscription of `start()`
  forgets the list, what the form said, what was typed and the invitation's dialog with its
  address, and the next `start()` reads.

**"My details"** (`#me`, `frontend/src/views/me.view.ts`, `MeScreen`; every person's;
`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 9.2 and 13). A small screen that reads `GET /me`
when shown and when the page becomes visible: the e-mail address and the three details as a list
of terms (`dl.details`), a detail not held yet "Not set", the postal address on its lines. No
role is shown: a role belongs to a calendar, and the header says it. A read that fails says why
in place of the details, with "Try again". **Every person has "Edit"**, once there is something
to edit (`MeState.fields`): the Edit dialog of `profile.parts.ts` (section 4) filled with the
three details; its save is `MeService.saveDetails`, after which the details are read again, a
failed save included. The e-mail address is shown and never changed. The `MeScreen` has a
`MeService` of its own, so it hears only the reads and the saves it asked for. Under the details
is the list "Language" (`.language-field`), filled as the sign-in screen's (`fillLanguages`) and
showing the language in use: another one chosen is saved at once, with no "Save"
(`chooseLanguage`, the `LanguageService`'s `write`, straight at Cognito with the person's token).
The list is closed while the save is under way. On its success the shell enters the frame again
in the new language, at the same address (section 6); on a failure the sentence
`profile.languageNotSaved` says why under the list, which goes back to the language in use.
Choosing the language in use asks nothing.

**The screen is in two places**, on the one element `#me`: inside a calendar, at
`#/calendars/<calendarId>/me`, for both roles, and outside every calendar, at `#/me`, for a
person who stands in none (section 6). Each place makes its own `MeScreen`; only one is on show.

**"Your details"** (`#details`, `DetailsScreen`; `docs/MULTI_CALENDAR_ARCHITECTURE.md` section
4.2). The form a person meets before anything else while their account lacks one of the three
details. The object reads nothing, since the shell knows the person: it checks the three at
"Save" with `profileFor`, shows every refusal at once, and sends them through
`MeService.saveDetails` on **the `MeService` of the person's stay**, the one the shell hears. A
success therefore ends the screen with no code of its own: the answer carries the person with
their details, the shell learns it from `person$` and goes on to the landing. A failure is said
under the form, and what was typed stays. A save under way is not asked for twice, and a result
not asked for since `start()` is not heard.

**"Calendars"** (`#calendars`, `CalendarsScreen`; `docs/MULTI_CALENDAR_ARCHITECTURE.md` section
13). The screen outside every calendar.

- **One read, `GET /me`**, on the `MeService` of the person's stay: when the screen is shown,
  after every answer to an invitation and every leaving asked here, a failure included, and when
  the page becomes visible. The rows are `calendarLists` of the answer; a list that is the same
  keeps its object (`sameRows`). A read that fails takes both lists off the screen and says why,
  with "Try again".
- **An answer is sent at once** (`answer(calendarId, 'accept' | 'decline')`), and no second one
  while it is under way (`answering`). Its failure is one sentence above the invitations until
  the next answer: `invitation_not_found` when the Administrator withdrew it meanwhile. An
  accepted invitation becomes a row of "Your calendars" at the read that follows; the shell,
  which hears the same answers, does not move the person, who is standing on "Calendars".
- **A leaving asks first** (`askLeave(row)` opens `leave`, with `calendars.leaveQuestion(name)`;
  `confirmLeave` sends once; `closeLeave`). The Administrator's row has no `leaveLabel` and
  `askLeave` does nothing for it. A failure stays in the dialog; a success closes it and reads
  again, **but for a leaving that ended the account** (`me: null`): nothing is read, since the
  shell is signing the person out (section 6).
- **`none`**, "You have no calendar yet.", for a person with no calendar who is no super-user.
- **What is kept.** Nothing: the end of the subscription of `start()` forgets the lists, the
  failure and the dialog.

**"All calendars"** (`#all-calendars`, `AllCalendarsScreen`; a super-user's;
`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 7 and 13). It uses the `CalendarsService` of the
person's stay, the one the shell hears (section 6), through types of its own for the four
writes' results (`CreateOutcome`, `ResendOutcome`, `RenameOutcome`, `DeleteOutcome`: a success,
or a failure with its reason), so it uses nothing of a success but the fact that it came.

- **When it reads again.** `GET /calendars` is asked when the screen is shown; **after every
  result of a creation, a resend, a rename and a deletion, a failure included**, since a failed
  write may have been applied; and each time `again$` notifies, which the shell makes of the
  page becoming visible and of a change the assistant made. Nothing asks by a timer: a calendar
  "being deleted" is seen gone at the next of these reads, the page shown again above all. The
  rows are `allCalendarRows` of the answer; the same rows keep their object (`sameRows` of
  `calendars.model.ts`). A read that fails takes the list off the screen and says why, with
  "Try again" (`retry`); the form stays usable.
- **"New calendar"** (`create(name, email)`): the name by `calendarNameFor`, the address by the
  users screen's `emailFor`; a refusal is said under its field, and from then on that field is
  checked again at every key (`typed`). With both right the last look opens (`look`) with the
  name trimmed and the address trimmed and in lower case, and **nothing is sent before
  "Confirm"**.
- **"Send again"** (`resend(row)`), only for a row with a `resendLabel`: the same dialog, with
  the calendar's name and the address.
- **The last look** is one state, `LookState` (`question`, `sending`, `answer`, `failure`), for
  both: `confirm()` sends the creation or the resend once; its result is shown only in the
  dialog that sent it and only if that dialog is still open (`closeLook` forgets it, and the
  call goes on). A success puts the answer in the question's place, which says that an
  invitation went and never whether the address had an account
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.4), and after a creation empties the form. A
  failure is the sentence of its reason (`failureText`): `calendar_name_taken`,
  `administrator_not_allowed`, `mail_unavailable`, the day's limit; a creation answered
  `internal_error` says `all.createFailed`, "The calendar could not be created, and nothing was
  kept.", since the route ends an account it made for a calendar that was then not written.
- **"Rename"** (`askRename(row)`, `rename(name)`, `closeRename`): the dialog opens with the
  name; a name the rule refuses is said under the field and nothing is sent; a success closes
  the dialog, a failure stays in it. A rename answered after "Cancel" still reads the list.
- **"Delete" and "Delete again"** (`askDelete(row)`, `confirmDelete(typed)`, `closeDelete`):
  the question is `deleteQuestion(name)`, or `deleteAgainQuestion(name)` for a row that is
  being deleted. **The name typed is the server's to compare**
  (`docs/FRONTEND_SERVICES.md` section 8, decision 78): the screen sends it trimmed, and says
  `name_mismatch` itself, with no request, only for a text that is no name at all (empty, or
  too long). A success closes the dialog, and the read that follows shows the row "being
  deleted".
- **What is kept.** Nothing: the end of the subscription of `start()` forgets the list, the
  form, the refusals and the three dialogs.

**The settings' "Calendar name"** (`CalendarNameScreen`, `mountCalendarName`; the
Administrator's and a super-user's; `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7.1). A part of
the settings screen with a logic object and a view function of its own, as "Daily e-mail" is,
so that a failure of the settings' read hides nothing of it. It is made with the calendar on
screen (`ChosenCalendar`: the identifier and the name the shell knows) and a `CalendarsService`
of its own, `SessionObjects.renames`, which the shell hears too. `start()` fills the field and
reads nothing. `save(name)` checks the name (`calendarNameFor`) and calls `renameCalendar`; on
its success the field holds the name as the server stored it, "Name saved." shows until the
next key or save (`edited`), and the object keeps that name for a later `start()`; a failure
(`calendar_name_taken`, `forbidden`, …) is said under the field in plain words. The header's name
is not this object's to change: the shell does it (section 6).

**The availability screen** (`docs/FRONTEND_VIEW_PLAN.md` step 67; the Administrator's; the
first screen that uses two services at once, and a third for the time zone).

```ts
// What one of the four writes says to the form or the dialog that asked, replaced whole at
// every new ask. `about` is the id of the type renamed or of the pattern changed, empty for
// a create.
export type Ask<F extends string> = {
  about: string; busy: boolean; refusals: Partial<Record<F, string>>;
  failure: string | null; conflicts: ConflictList | null; done: boolean;
};

// `types` and `groups` are the two lists as last read: null until there is one and after a
// read that failed, and another object only when what was read differs from what is on show.
// `choices` are the types to choose from in the two pattern forms. `typeFields` and
// `patternFields` are what the two forms that create are filled with: another object only
// when the form is to be filled again.
export type AvailabilityState = {
  loading: boolean;
  typesUnread: string | null; types: readonly TypeRow[] | null; typesEmpty: string | null;
  patternsUnread: string | null; groups: readonly PatternGroup[] | null; patternsEmpty: string | null;
  choices: readonly Choice[]; typeHint: string;
  typeFields: TypeFields; patternFields: PatternFields;
  typeCreate: Ask<keyof TypeFields>; rename: Ask<keyof TypeFields>; patternCreate: Ask<PatternField>; change: Ask<PatternField>;
};

export class AvailabilityScreen {
  readonly availability$: Observable<AvailabilityState>;
  // `settings`: `load` and `settingsResult$`. `types`: `load`, `create`, `rename` and the four
  // result streams of the AvailabilityTypesService. `rules`: `loadPatterns`, `createPattern`,
  // `updatePattern` and the four result streams of the patterns, of the AvailabilityRulesService.
  constructor(settings: AvailabilitySettings, types: AvailabilityTypes, rules: AvailabilityRules, now: () => Date, visible$: Observable<unknown>) { … }
  start(): Subscription { … }                    // reads the settings, the types and the patterns
  retryTypes(): void { … }                       // reads the types again, after a read that failed
  retryPatterns(): void { … }                    // the patterns, and the settings while the zone is not known
  createType(fields: TypeFields): void { … }     // checks the name and the capacity; creates, or says why not
  rename(typeId: string, fields: TypeFields): void { … } // "Edit type": the name and the capacity
  createPattern(fields: PatternFields): void { … } // checks the six fields; creates, or says which are in fault
  change(patternId: string, fields: PatternFields): void { … } // one call that replaces the pattern's fields
  conflicts(conflicts: readonly AppointmentConflict[] | undefined): ConflictList | null { … }
}
```

- **Three reads, at once.** `start()` asks for the settings, the types and the patterns
  together. The settings are read for the calendar's time zone only, as the list screen reads
  them: the zone decides "today" (which patterns have ended, and the date the form that
  creates a pattern starts on) and the dates and times of a conflict. The list of the types
  needs its own read only; the list of the patterns needs the patterns and the zone. While
  any read is under way the stream says `loading`.
- **A failed read is said in the place of its list**, and the two lists fail and are tried
  again independently: `retryTypes()` reads the types, `retryPatterns()` the patterns, and the
  settings too while the zone is not known. A failed read of the settings is said in the
  place of the patterns' list. Both forms stay usable meanwhile; a pattern needs a type to be
  chosen, so it cannot be created while no list of types was ever read.
- **A list that could not be read again is taken off the screen**, as the users' is. **The
  types as last read are kept** for two things all the same: the choices of the two pattern
  forms, so that an open dialog does not lose its type to a read that failed, and the names in
  the patterns' rows. The server has the last word on a type that is gone (`type_not_found`).
- **The same lists read again keep the same objects** (the rows and the choices are compared
  as data), so the view redraws nothing and the keyboard stays on a row's button; a dialog
  that is open is left as it is in every case.
- **A type's rows** (`typeRows`): the name, in the server's order (by name), and the names of
  its two buttons for a screen reader ("Edit Studio", "Delete Studio"), "· 3 places" for a
  capacity above one, and the fields "Edit type" opens with.
- **A pattern's rows** (`patternGroups`): one group per weekday, Monday to Sunday, a weekday
  with no pattern left out; in a group by start, then by end, then by the first date of
  validity. A row has its hours ("09:00 – 13:00"; an end at midnight is "24:00"), the name of
  its type, and its validity in words, with the year, since a pattern may run for years
  ("from 20 November 2026", "from 20 November 2026 to 19 January 2027").
- **Every pattern the server returns is listed.** One whose validity ended before today, the
  calendar's today, is marked `ended` and stays: a type cannot be deleted while any pattern
  uses it, ended or not (`docs/SHARED_CALENDAR_SPEC.md` R-TYPE-03), so the Administrator must
  see it to delete it. A pattern that ends today has not ended. No switch hides anything.
- **The type's name is joined here** from the two lists, which are read at different moments.
  A rename therefore changes the patterns' rows when the types are read again, with no read
  of the patterns. A pattern whose type the types do not hold shows "Unknown type"; opened in
  the dialog that changes it, it has no type chosen.
- **A type's name is checked here, before any call** (`typeNameFor`), with the shared
  `TypeName` schema and nothing else: spaces around it are removed, by the schema, and
  nothing else is changed. The refusal is one sentence, the same that stands under the field
  as its hint (`typeNameHint`): "A name has 1 to 40 characters, with no tab in it.", the
  number being `CALENDAR_LIMITS.typeNameLength` of `shared/`. A name that exists, whatever
  its capitals, and the limit of types are the server's to say: the form's failure, the field
  not marked. The page never compares a name with the list on show. A rename to the same name
  is sent as it is.
- **A type's capacity is checked with its name** (`typeFor`): digits only, spaces around them
  aside, within `TYPE_CAPACITY` of `shared/` (1 to 100), so that 0, 101, 2.5, an empty field
  and a text are refused with one sentence, the hint under the field (`typeCapacityHint`).
  A name and a capacity both in fault are both said. Both are always sent, at a create and at
  an edit: the field starts at 1 and "Edit type" opens with the type's own.
- **A pattern's fields are checked here, before any call** (`patternFor`). The refusals: "End
  must be later than Start."; only when the end is later, "End must be a whole number of hours
  after Start." (`lastsWholeHours` of `shared/`, `docs/SHARED_CALENDAR_SPEC.md` decision D33),
  which the lists make rare but a window stored before the rule can still meet; "Type must be
  chosen."; "Valid from must be a date."; "Valid
  until must be a date, or left empty."; "Valid until must not be before Valid from." Every
  field in fault is said, each sentence starting with the words of its label (decisions 68
  and 69). Two times and two dates are compared as texts written alike; whether a text is a
  date is the shared `LocalDate` schema's to say. The weekday and the two times come from
  lists that hold nothing wrong and are not checked. "Today" is not a rule: a pattern may
  start in the past (`docs/SHARED_CALENDAR_SPEC.md` R-PAT-03). What only the server knows is
  not checked: an overlap, a conflict, the limit of patterns, a type deleted meanwhile.
- **The service checks again**, with `PatternBody`, which has the last word; a body accepted
  here and refused there would be a defect. The tests of `availability.model.ts` hold the two
  together: every body the logic accepts is parsed by the schema unchanged, and every case it
  refuses the schema refuses too.
- **"Change" is one call**, `updatePattern`, which replaces the pattern's six fields. The
  shortcut of `docs/SHARED_CALENDAR_SPEC.md` section 6.2, "from a date on" in two calls, is
  not built: the Administrator sets "Valid until" on the old pattern and creates a new one.
- **The form that creates a pattern** starts on Monday, 09:00 to 10:00, no type chosen, valid
  from today with no end (`startingFields`). "Today" is the calendar's, so `patternFields`
  becomes another object when the settings first say the zone, and again after every create
  that succeeded; after a refusal or a failure what was chosen stays.
- **What a write says** is one `Ask` per kind of write, replaced whole at every ask: a
  refusal by the check (no call, the lists kept; a field named with an empty sentence is in
  fault with no words of its own), `busy` while the call is under way, then
  `done` or the failure in plain words (`failureText`, with what was attempted), with the
  appointments in the way when the server named some. **While a write of a kind is under way
  another of that kind is not taken**, sent or refused: the answer that arrives is then
  always of the write the state is about, which is what lets a dialog trust `about`
  (section 4). A change and a create under way together do not concern each other.
- **The lists are read again after every write, whatever its outcome**
  (`docs/SHARED_CALENDAR_SPEC.md` section 16.3): the types after a create, a rename and a
  delete of a type; the patterns after a create, a change and a delete of a pattern. A
  pattern's write answered `type_not_found` means the list of types on show is old: the types
  are read again too. And both lists every time the page becomes visible, through the stream
  the shell hands the other screens. Not for a result that was already there at `start()`.
- **The two deletes are called by the view** (decision 86: a write with nothing to check);
  the screen hears their results, to read again. For the appointments in the way of a
  pattern's deletion the view asks `conflicts(…)`, which makes them ready to draw in the
  calendar's zone, or nothing while the zone is not known.
- **The conflicts** (`conflictList`, in a file of its own since
  `docs/FRONTEND_VIEW_PLAN.md` step 68 uses it for an override and a window): the rows by
  start, then by username, each with its date ("Mon 23 Nov"), its time in the calendar's
  zone, with the offsets on a day the clocks change, and its User; above them "1 appointment
  is in the way:" or "3 appointments are in the way:". No list, or an empty one, is nothing
  to draw. The id of an appointment is not carried further.
- **Nothing is told to the week.** It loads at its `start()`, so going from "Availability" to
  "Week" shows the new windows and a renamed type's name; a User's open page shows them at
  its next load.
- **One `CalendarSettingsService` per session serves three screens**; each listens while
  it is started and takes no result that was there before its `start()`.
- **What is kept, and what is not.** Nothing: the end of the subscription of `start()`
  forgets the lists, the zone, what the forms said and what was typed, and the next `start()`
  reads everything again.

**A single date** (`docs/FRONTEND_VIEW_PLAN.md` step 68; the Administrator's; the screen's
second logic object).

```ts
// What the AvailabilityScreen knows that this object needs: nothing else passes between the two.
export type Known = { zone: string | null; zoneWhy: string | null; types: readonly AvailabilityType[] | null; patterns: readonly WeeklyPattern[] | null };

export type DateState = {
  loading: boolean;
  field: { date: string }; refusal: string | null;          // the date field, and why "Show" was not followed
  unread: string | null; day: DayModel | null;              // the day on show, or why it could not be read
  offers: { change: boolean; back: boolean };               // which of the day's three buttons are offered
  choices: readonly Choice[];                               // the types, for the two forms that add a window
  draft: DraftModel | null;                                 // the windows of "this day only" being put together
  addFields: WindowFields; add: Ask<WindowField>; save: Ask<never>;
  windowFields: WindowFields; window: Ask<WindowField>;     // the form that adds an extra window
  confirm: Ask<never>;                                      // the action the dialog confirmed; `about` says which
};

export class DateScreen {
  readonly date$: Observable<DateState>;
  // `known$`: of the AvailabilityScreen. `calendar`: `load` and `calendarResult$` of a
  // CalendarService of this part's own. `types`, `rules`: the four writes of a date, and the
  // results of every write to a type and to a pattern.
  constructor(known$: Observable<Known>, calendar: DateCalendar, types: DateTypes, rules: DateRules, now: () => Date, visible$: Observable<unknown>) { … }
  start(): Subscription { … }            // reads nothing: takes what is known
  show(text: string): void { … }         // the date field as it is: read, or why not
  retry(): void { … }
  edit(): void { … }                     // "This day only…": starts the windows from the day on show
  add(fields: WindowFields): void { … }  // one window more, or why not
  remove(index: number): void { … }
  discard(): void { … }
  save(): void { … }                     // one setOverride with the whole list
  addWindow(fields: WindowFields): void { … } // an extra window on the date on show
  close(): void { … }                    // "not available": setOverride with no window
  back(): void { … }                     // deleteOverride
  removeWindow(windowId: string): void { … }
}
```

- **Two objects, one screen.** The `AvailabilityScreen` reads the settings, the types and
  the patterns, as before; its stream, its state and its tests did not change. It gained
  one output, `known$`: the calendar's time zone (null until the settings are read), why
  the settings could not be read (null while they are being read), the types as last read
  and the patterns as last read (null after a read that failed). It notifies after every
  read that was answered and, with nothing known, when its subscription ends. The
  `DateScreen` is handed that stream and reads none of the three itself. The shell starts
  the first, then the second (section 6).
- **Nothing is read until a date is shown.** At `start()` the object takes what is known.
  The date field starts on today, the calendar's, once the zone says which day that is
  (`field` becomes another object, once); nothing is shown for it until "Show".
- **The date is checked here, before any call** (`dateFor`): an empty field and a text that
  is not a date ("Choose a date."), by the shared `LocalDate` schema; a date before today
  ("A date before today cannot be changed. The week shows what a past day had."), today
  being the date of `now()` in the calendar's zone, never the browser's
  (`docs/SHARED_CALENDAR_SPEC.md` R-AV-02). Today is accepted. A refusal stands under the
  field, no request is made, and the day on show stays.
- **While the calendar's time zone is not known no date can be judged**, so "Show" is
  refused with no request: with the sentence of the failed read of the settings, the one
  the patterns' list shows, or, while they are still being read, "The calendar is still
  being read. Try again in a moment." The sentence goes by itself when the zone arrives
  (after the "Try again" of the patterns' list, or when the tab is shown again).
- **The day as it is now is read from `GET /calendar` for that one date**
  (`CalendarService.load(date, date)`), as the Administrator: `hasOverride`, and each
  window with its `source` (`docs/SHARED_CALENDAR_SPEC.md` section 11.6). The API has no
  route that lists the overrides or the one-off windows. The object has a `CalendarService`
  of its own, not the week's, which has one pair of streams and one pending call
  (section 6). The times of a window are shown as local times of the date in the zone the
  view names, an end at the midnight that closes the date as "24:00", written as a
  pattern's hours are ("09:00 – 13:00").
- **The day as the weekly patterns give it is computed here**, from the patterns that are
  known, with `shared/`'s `definedWindows(date, patterns, null, [])`: no rule is written a
  second time. The types' names are joined from the types that are known ("Unknown type"
  otherwise). While the patterns could not be read the description says so, and the rest
  of the day works.
- **A view that says no source** (a User's, which cannot arrive here) has a decided
  outcome: the weekly patterns apply, and no window is listed as the day's own or as extra.
- **The same date shown again is read again; another date takes the day on show off.** A
  read that fails is said in the place of the day, with "Try again" (`retry()`), and a day
  that could not be read again is taken off the screen. The same day read again keeps the
  same object. The appointments of the day are not shown: the week shows them.
- **The date on show is read again** after every result of the four writes of a date, a
  failure included (`docs/SHARED_CALENDAR_SPEC.md` section 16.3); after every result of a
  write to a type or to a pattern, since a day follows them (the patterns' description
  follows `known$`, the day as it is now follows the read); and every time the page
  becomes visible. Not for a result that was already there at `start()`, and not while no
  date is on show.
- **The windows of "this day only" are state of this object**, a list kept by start.
  `edit()` starts it from the day on show: the windows of the calendar view that are not
  extra ones, which are the day's own when it has some and otherwise those the weekly
  patterns give it (`startingWindows`). `add(fields)` checks the three fields with the
  sentences of a pattern's form ("End must be later than Start.", "End must be a whole number
  of hours after Start.", "Type must be chosen.")
  and then what only the list can know: **a window that overlaps one of the list is
  refused**: "Start" and "End" are both in fault, and the sentence is said once, under
  "Start" ("Start and End overlap another window of this day. Choose other hours."; the
  refusal of "End" is the empty sentence, `IN_FAULT_TOO`), with `shared/`'s `overlaps`, so windows that touch are accepted
  whatever their types (`docs/SHARED_CALENDAR_SPEC.md` R-AV-01); and **one more than a day
  may have of its own is refused** as the form's failure ("A day can have 10 windows of its
  own at most. Remove one to add another.", the number being
  `CALENDAR_LIMITS.overrideWindowsPerDate`). The list is compared with itself only: an
  overlap with an extra window of the day is the server's to say, at the save.
  `remove(index)` takes one out; `discard()` drops the list; `save()` sends it whole, an
  empty one included, which makes the day not available.
- **After a save that succeeded the list is gone and the day is read again; after one that
  failed it stays**, with the failure in plain words and the appointments in the way when
  the server named some. While the save is under way the list is left as it was sent.
- **"Show" while the list is open is refused** ("Save or discard the changes to this day
  first."), for the same date as for another, with no request; the sentence goes when the
  list is saved or discarded. A list of types that arrives, the page shown again and a
  read of the day that fails each leave the list with its windows (the names follow the
  types). Leaving the screen drops it with no question, like everything typed and not sent.
- **All five writes go through this object**, the three the dialog confirms included. It
  departs from the two deletes of the screen's other parts, which the view calls on their
  services (decision 99), for three reasons: the date is this object's state, not the
  view's; "not available" and the save are the same call, so one place must know whose
  answer arrives; and the appointments in the way need the calendar's zone.
- **What a write says** is an `Ask`, as on the screen's other parts: `add` (refusals and
  the limit, never a call), `save`, `window` (an extra window: its refusals, then its
  call), and `confirm`, whose `about` is `'close'`, `'back'` or the id of the window
  deleted. **One write of a kind at a time**: while a save or "not available" is under way
  neither is taken; while an action of the dialog is under way no other is; while an extra
  window is being added no second one is. "Not available" and the way back are not taken
  while the list of "this day only" is open, and the stream then offers neither.
- **An extra window's body** is the three fields and the date on show (`windowFor`), with
  the two refusals of the fields. An overlap with the day's other windows and the limit of
  10 are the server's to say. After a create that succeeded its form goes back to its
  starting values; after a failure what was chosen stays.
- **The bodies are held to the shared schemas** by the tests: every list the logic makes is
  parsed by `OverrideBody` unchanged, an empty one included, and an extra window's body by
  `OneOffWindowBody`; what the logic refuses for a field, the schemas refuse too.
- **Known limits.** On the night the clocks go forward a day's own window written across
  the missing hour reads back from where the clock resumes ("02:00 – 04:00" as "03:00 –
  04:00", the same real time, `docs/SHARED_CALENDAR_SPEC.md` R-TIME-03), and one that holds
  no time is left out of the list "this day only" starts from. A write of a date answered
  `type_not_found` does not read the types again (this object reads nothing the first one
  reads): the choices are brought up to date by the next write to a type or to a pattern,
  or when the page is shown again.
- **Nothing is told to the week**, which loads at its `start()`.
- **What is kept, and what is not.** Nothing: the end of the subscription of `start()`
  forgets the date, the day, the list and what the forms said.

**The change.** `changeFor(slot, zone, role, fields)` makes the argument of
`AppointmentsService.change` from what the confirmation holds. The times are a booking's: a
User sends the slot's `start`, the Administrator both instants, the slot's own while the two
lists were not touched (one function, `timesFor`, serves both). Never a `username`: the User
is the old appointment's (`docs/SHARED_CALENDAR_SPEC.md` section 8.4). **The note is always
sent**, as the field holds it: the field opens with the old note, so untouched it stays the
same, edited it changes, and emptied it is cleared, since the shared schema makes a blank note
`null` (`docs/SHARED_CALENDAR_SPEC.md` R-CHG-03). The key is never left out.

**Known limit: moving an appointment inside a window that has no free slot left.** The
Administrator shifts an appointment by clicking a free slot of the same window and setting the
two times, which may overlap the old ones (`docs/SHARED_CALENDAR_SPEC.md` R-CHG-01; the lists
cover the whole window). When that window has no free slot there is nothing to click: the
Administrator cancels the appointment and books it again. A User books whole hours, so the case
does not arise.

**The booking.** `bookingFor(slot, zone, role, fields)` makes the argument of
`AppointmentsService.book`. A User sends the slot's `start` and the note, nothing else
(`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-01, R-BOOK-02). The Administrator sends the User chosen
and both instants. A blank note is left out. Nothing is checked here: the shared schema, through
the service, refuses an end that is not after the start (`invalid_request`, no request sent),
and the server says the rest (`docs/FRONTEND_SERVICES.md` section 8, decision 42).

**The Administrator's custom times** are each an hour and a minute on the 5-minute step: the
hours the window that holds the slot touches, all twelve minutes (`timeChoice`, with
`windowHours` of `times.ts`), set to the slot's own when the dialog opens. A pair outside the
window can be chosen, and the server refuses it (`outside_availability`), said in the dialog's
words; a start chosen at or after the window's end sets the end one hour later, so the refusal
is that one and not an end before the start (`endFor`). While the two are the ones the dialog opened with, the slot's own
instants are sent; otherwise the two times become instants with `toInstant` on the slot's day in
the calendar's zone. **Known limits, on the two nights of a clock change:**

- the night the clocks go back, the slot's own instants name its hour without ambiguity, so
  either of the two 02:00 slots is booked as it is, and the dialog shows the offsets as the week
  does. A custom time chosen in the repeated hour is its **earlier** occurrence
  (`docs/SHARED_CALENDAR_SPEC.md` R-TIME-03): from the later 02:00 slot, 02:15–02:45 books the
  earlier half hour, and the later one cannot be chosen;
- the night they go forward, the lists hold the times of the missing hour, which `toInstant`
  moves forward by an hour (`docs/SHARED_CALENDAR_SPEC.md` R-TIME-03).

Availability at night on those two nights is rare; neither is solved.

**Failures in plain words.** `failureText(failures, reason, attempt, role)` turns a failure's
`reason` into the sentence of the language in use: `failures` is the page texts' group, one
sentence per reason of `FAILURE_REASONS` (`frontend/src/texts/texts.ts`), with the variants
below; the sentences quoted here are the English ones. It knows the reasons a person can meet: the transport reasons every API service shares
(`docs/FRONTEND_SERVICES.md` section 10.2), the codes of `GET /calendar`, the login's reasons,
and the codes of a booking, of a cancellation, of a change, of a note and of the list of users
(`docs/FRONTEND_SERVICES.md` sections 19.1 and 13.1). The list of appointments and the read of
the settings (`docs/FRONTEND_SERVICES.md` sections 19.1 and 15.1) brought no code without a
sentence, and neither did the save of the settings. The invitations
(`docs/FRONTEND_SERVICES.md` sections 13 and 23) brought five: `already_invited`, "This address
has already been invited to this calendar.", `not_pending`, `invitation_not_found`,
`invitation_limit_reached` and `details_required`.
`user_not_found`, met after a booking, is the same sentence after a removal: "This user no
longer exists." The sentence of `slot_taken`, "This time is full: there is no place left. The
calendar has been refreshed: please choose another time.", holds for a capacity of one place or
more, and says that the calendar has been refreshed, which the reload above makes true.
`user_busy` (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-12) is "You already have an appointment at
this time. To move it, change that appointment instead." for a User and "This User already has
an appointment at this time." for the Administrator: **the last, optional argument says who
attempted**, the role, and only `user_busy` reads it. In the book
dialog `refusalOf` (`booking.ts`) goes further: it looks among the shown week's appointments
for the target User's active one that overlaps the time asked, the moved one left out in a
change, the earliest first, and names it: "You already have an appointment at this time
(09:15–10:00 · Studio); open it to change it." or "alice already has an appointment at this
time (09:15–10:00 · Studio)."; found nowhere, the sentence of `failureText`. A User's page seldom
holds it: the server offers a User no slot over the User's own appointment, so a User meets
`user_busy` on a page read before the appointment was made, which the page does not hold. For
the Administrator `slot_taken` is "This time is full: there is no place left." with the offer
"Book anyway" (section 4); nothing else offers it. The assistant's panel (section 6.1) words a refused change of a
proposal for the person's role too: the Administrator's `user_busy` is "This User already has an
appointment at this time.", the Administrator's `slot_taken` the same "This time is full: there
is no place left." (`week.fullForAdmin`), without the offer, and a User's keep their sentences. `invalid_request` has one
sentence for every case and every screen, "The request was not accepted. Check what you entered
and try again.": an end not after the start has no sentence of its own, and the logic layer
does not check the two times. **An optional argument says what was attempted**
(`failureText(failures, reason, 'change')`), for a reason whose words depend on it. There are two.
`cancellation_notice_too_short` is "It is too late to cancel this appointment." after a
cancellation and "It is too late to change this appointment." after a change, which the server
refuses with the same code (`docs/SHARED_CALENDAR_SPEC.md` section 8.4).
`appointment_limit_reached` is "You have as many upcoming appointments as the calendar allows.
Cancel one to book another." after a booking and "You have more upcoming appointments than the
calendar now allows, so this one cannot be moved. Cancel one first." after a change: a change
books nothing more, so it meets the limit only when the limit was lowered below what the User
already holds (`docs/SHARED_CALENDAR_SPEC.md` R-SET-03). Every other reason of an appointment keeps one sentence
whatever was attempted.
**The availability** (`docs/FRONTEND_SERVICES.md` sections 16.1 and 17.1) brought seven
codes. `type_name_exists`: "A type with this name exists already. Choose another name."
`type_in_use`: "This type is in use, so it cannot be deleted. A type is in use while a weekly
pattern, a date of today or later or an upcoming appointment uses it."
(`docs/SHARED_CALENDAR_SPEC.md` R-TYPE-03). `type_not_found`: "This type no longer exists."
`pattern_not_found`: "This pattern no longer exists." `availability_overlap`: "Another window
of the same day covers part of these hours, whatever its type. Choose other hours."
(`docs/SHARED_CALENDAR_SPEC.md` R-AV-01). `availability_conflict`: "This would leave booked
appointments outside the hours open for booking. Cancel or move them in the week first.",
under which the conflicts list stands. And `limit_reached`, whose words depend on what was
attempted, a third and a fourth value of the second argument: after `'type'`, "The calendar
can hold 20 types at most. Delete one to create another."; after `'pattern'`, "The calendar
can hold 50 weekly patterns at most. Delete one to create another."; the two numbers are
`CALENDAR_LIMITS.types` and `CALENDAR_LIMITS.patterns` of `shared/`, never written in the
sentence by hand. With nothing said of what was attempted it is "The calendar cannot hold
more of these. Delete one to create another."
**A single date** (`docs/FRONTEND_SERVICES.md` section 17.1) brought three codes.
`date_in_past`, which the page prevents and the server says for a page left open over
midnight: "This date is now in the past, so it can no longer be changed."
`override_not_found`: "This day no longer has windows of its own: the weekly patterns
apply." `window_not_found`: "This extra window no longer exists." And two more values of
the second argument. After `'window'`, `limit_reached` is "A day can hold 10 extra windows
at most. Delete one to add another.", the number being
`CALENDAR_LIMITS.oneOffWindowsPerDate`. After `'patterns-back'`, `availability_overlap` is
"The hours the weekly patterns give this day overlap one of its extra windows. Delete that
extra window first.": the way back chooses no hours, so "Choose other hours." would say
nothing there (`docs/SHARED_CALENDAR_SPEC.md` section 6.5, the last row of its table).
The raw technical text is never shown: a reason without a sentence gets one general sentence,
never the service's `message`, which is written for a developer. The login view uses it too. A
wrong password and an unknown user are one reason and get one sentence. A new route's codes get
their sentences in `FAILURE_REASONS` and in every language's `failures`: a language without one
does not compile.

## 6. The shell

The shell is the start-up code, one function called by the entry file of the bundle:
`runShell(config)`, in `frontend/src/views/shell.ts`. It creates what lives as long as the page
(point 1) and calls `mountShell(root, { config, language, store, login, choose, logout, pageWide })`,
which does the rest and is what the shell's DOM test drives, with a store, a login and a sign-out
service of its own, and fakes of the account's language (`accountLanguage`), of the read of who
the person is (`personReader`, the `MeService` of the person's stay: its read, its three writes
and `person$`) and of the service of every calendar (`allCalendars`, the `CalendarsService` of
the person's stay, which only a super-user's stay calls). `mountShell` gets the
API's configuration and the whole store because it creates the API services of each stay in a
calendar (point 4), which read the token from the store at each call.

1. **It creates the `SessionStore`, the `LoginService`, the `RefreshService` and the
   `LogoutService` once**, with the
   configuration (the API's URL, Cognito's URL, the client id), which it receives as one plain
   object and never looks up itself (section 12.1). It starts the automatic refresh
   (`docs/FRONTEND_SERVICES.md` section 11.6). The `LogoutService` is created with the store
   and with the two services before it, which it puts back to their first state at a sign-out
   (`docs/FRONTEND_SERVICES.md` section 20.6); `mountShell` is handed its one method,
   `logout`, beside `login`, and the `LoginService` and the `RefreshService` as `pageWide`, which
   it puts back to their first state after a change of password (below). The `LogoutService` is not one of the objects of point 4: the teardown of the
   person who leaves must not cancel the request that tells Cognito. Ending the shell does
   not end it either: a request under way ends by itself, in 10 seconds at most. Before them
   it makes the page's language, `PageLanguage` (section 12.4), from this browser's memory
   (`LanguageMemory` on the storage `main.ts` hands it), the browser's languages and the
   bundle's `defaultLanguage`; with `testLanguage`, given by the dev server's bundle only, and
   the address `?padded`, its texts are the padded test language. `mountShell` subscribes to
   its `state$` first of all and fills the page from it (`fillPage`), before the login or the
   frame is shown, and again at every change.
2. **It subscribes to `store.session$`** (`docs/FRONTEND_SERVICES.md` section 9.5). `null` shows
   and mounts the login view. A session hides it and, once the person is known (`arrive`, below),
   shows the application. **The session says who signed in and nothing of what they may do**
   (`docs/FRONTEND_SERVICES.md` section 4.3): the calendars a person is in, and the role in each,
   come from `GET /me`. The application's frame is one element of `index.html` (`#app`): a header
   with the name of the calendar on screen, the address the person signed in with, the role in
   that calendar in words ("Administrator" or "User"; "Super-user" for a super-user, who has no
   role in it), the link "Calendars" (`a.to-calendars`,
   to `#/calendars`, shown only while a calendar is on screen) and "Sign out", the navigation of
   the place, and the main area where the screens are. The shell writes the address when a person
   enters and the calendar's name, the role and the navigation when a calendar comes on screen,
   and empties each when the person, or the calendar, leaves. "Sign out" calls `logout()` of the
   `LogoutService` and nothing else (section 13.7): the shell clears nothing itself, waits for
   nothing and shows nothing about Cognito's answer. The screen changes because the service
   clears the `SessionStore` during that call, and `session$` then notifies `null`. A session
   that ends by itself (its expiry, a token rejected) reaches the shell the same way, as a
   `null`, with no call to the service. The login view is mounted with the page's language,
   whose choice it offers (section 12.4), and a notice, empty but after a change of password,
   when it is "Password changed." (`password.changed` of the page texts), and after a leaving
   that ended the account, when it is "You left your last calendar, so your account was closed.
   To come back, ask an Administrator for a new invitation." (`calendars.accountEnded`), each
   worded in the language in use whenever it is shown: the view says it until the next "Sign in" and wipes it when it
   is left; the shell gives it once. A session does not show the frame at once: the shell
   first reads the account's language and asks `GET /me` (`arrive`, below).
   Beside the login view the shell mounts "Choose your password" (`mountChoosePassword`) on the
   same `#login` and starts its logic object, the one `ChoosePasswordScreen` that `runShell`
   creates with the `LoginService` and hands to `mountShell` as `choose` (none unless given); both
   end when the login view does. Answered with a good password, the challenge signs the person in
   as any sign-in, and the session reaches the shell the same way.
   The forgotten password is mounted the same way (`mountForgotPassword`), with the one
   `ForgotPasswordScreen` that `runShell` creates with its own `ForgotPasswordService` and hands
   to `mountShell` as `forgot` (none unless given); the login view is given it too, for its
   button and for what it shows while the screen is on show. It signs nobody in: the person
   signs in afterwards, and the session reaches the shell as ever.
3. **A refreshed session is the same person.** The shell reacts only when the address signed in
   with changes (`distinctUntilChanged`), so a token refresh leaves the screen as it is. The session is
   reduced to that address (`Person = { email }`) before anything else sees it (section 3, rule 11).
4. **New API services and logic objects for every person and every calendar.** They are created
   when a calendar comes on screen and dropped when it leaves, or the person does, so that nothing
   of one person's data, or of one calendar's, can be replayed to the next (the services' result
   streams replay their last value). Each service of a calendar is built with the calendar's
   identifier (`docs/FRONTEND_SERVICES.md` section 10.2), and `SessionObjects.calendar` is the
   calendar on screen (`ChosenCalendar`: its identifier, its name, the role its screens are drawn
   for, and `superuser`, whether the person is there as a super-user), for a
   view that needs it, as the list's does for the way to the week. The `AssistantService` and the
   `AssistantScreen` of the panel are among them (section 6.1). One function of the shell,
   `sessionObjects`, creates them when a calendar comes on screen: the `CalendarService`, the
   `AppointmentsService`, the `UsersService` (for both roles; a User's view never calls it),
   the `CalendarSettingsService` (read by the list screen for the time zone, read and saved by
   the settings screen), the `WeekScreen`, the `AppointmentsScreen`, which is given the
   `WeekScreen` for the hand-over of section 5.1, the `SettingsScreen` and the `UsersScreen`,
   which is given the session's `UsersService`, the one the week's book dialog asks for its list, the `AvailabilityTypesService`, the `AvailabilityRulesService` and the `AvailabilityScreen`, which is given both and the session's `CalendarSettingsService`, a `MeService` and the `MeScreen`, which is given it, the person's `LanguageService` and the stream of the page becoming visible, and the `DateScreen`, which is given the `AvailabilityScreen`'s `known$`, the two availability services and **a second `CalendarService`**, of its own: the service has one pair of streams and one pending call, and `reload()` runs its last range again, so the week's must never be asked for a single date. They live as long as the person's session, not as long as a screen is on
   show: coming back to a screen finds its logic object as it was left. The same function builds
   the stream the week, the list, the users, the availability and "My details" screens reload on (section 5.1): the document's `visibilitychange` event,
   keeping the notifications at which `document.visibilityState` is `visible`. And the
   `CalendarNameScreen` of the settings' "Calendar name", with a `CalendarsService` of its own
   (`renames`), whose success the shell hears for the header. And the
   `ChangePasswordService`, with Cognito's address and the skip value of the configuration
   (`skipGlobalSignOut`, true only when the configuration says exactly so; section 12.1), with
   the `PasswordScreen` given it: each person changes their own password through a service of
   their own, holding their own token. `sessionObjects` also gets the page texts of the language
   in use, which it hands to every logic object it makes (decision 218), and the person's
   `LanguageService` (`docs/FRONTEND_SERVICES.md` section 26), made by `arrive`, which the `MeScreen`
   saves the language with. Each screen
   listens to it only while it is started, so the screen on show is the one that loads again,
   and nothing is loaded at the login or after signing out.
5. **Mounting.** To show a view the shell un-hides its element, calls its mount function, then
   starts its logic object and triggers its first loads. To leave it, the shell unsubscribes the
   one subscription that holds all of this and hides the element.
6. **Navigation between the calendars and the screens is the URL's hash**, read as a
   stream (`fromEvent(window, 'hashchange')`, starting from the hash the page has). On each
   change the shell leaves the current view and mounts the next, and leaves the calendar too when
   the address names another, or none. No router library. An ending the role may not see, an
   unknown one or none shows the role's first screen.
7. **A person stands in one of three places** (`Place`, in `enter`): "Your details", alone,
   while a detail is missing; a calendar, with its screens; or outside every calendar, with the
   screens of `PERSON_SCREENS`. Where is decided again at every change of the address **and at
   every answer that says anew who the person is** (`person$` of the stay's `MeService`): the
   details saved, an invitation answered, a calendar left, a read of "Calendars"; and, for a
   super-user, at every list of the stay's `CalendarsService`. Going from one
   place to another leaves the first whole, with its services and logic objects.

**The address scheme** (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 13). The calendar is in the
address, so that a page loaded again, or a link kept, stays on its calendar:

| Address | What it shows |
|---|---|
| `#/calendars/<calendarId>/<screen>` | a screen of a calendar: `#/calendars/00000000000000000000000000/week`, `#/calendars/00000000000000000000000000/settings` |
| `#/calendars/<calendarId>` | the role's first screen of that calendar; the address is put right to the one above |
| `#/calendars` | "Calendars", the first screen outside every calendar (below); for a super-user, "All calendars" |
| `#/me`, `#/password` | "My details" and "Password" outside every calendar |
| `#/details` | "Your details": never typed, the address the shell writes while it asks for the details |
| anything else, or nothing | the landing (below); the address is put right |

`screenHash(calendarId, path)` writes an address and `placeIn(hash)` reads one; nothing else in
the page knows the scheme.

**The calendar chosen** (`chosenBy`, in `enter`). The calendar of the address when it is one of
the person's calendars as `GET /me` last answered them, with the role the person has in it. **For
a super-user, any calendar of the list `GET /calendars` last answered that is `active`**
(`listed`, below): it is shown with the Administrator's screens (`role: 'admin'`), under the
name that list gives it, since `GET /me` holds no calendar for a person linked to none, and with
`superuser: true`, at which the header says "Super-user" in the role's place
(`frame.superuser`). A calendar being deleted, or gone from the list, is not chosen: it answers
`404` on every route (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7.2), so its address leads
to "All calendars". An address that names a calendar that is not the person's is the landing,
and the API would answer `calendar_not_found` in any case.

**The privacy notice** (`docs/GDPR_ANALYSIS.md` section 6, G1). It is no screen of the frame
and no view: the element `main#privacy` of `index.html`, first in the page, whose headings and
paragraphs are keys of the page's texts (`html.privacy`), filled with every other key in the
language in use. The shell shows it for as long as the address is `#/privacy` (`PRIVACY_HASH` of
`shared/`), signed in or not, and does nothing else for it: no service, no request. While it is
on show the style sheet does not draw what follows it, the login and the frame, which stay as
they were; the frame does not put the address right, and nothing is loaded again when the
person comes back. Its "Back" leads to the address the person was at before, or to the page's
start for a person who came by a mail's link. The heading takes the keyboard when the notice
is shown. Two links lead to it, both with the words `html.frame.privacy`: `p.legal` under the
login, whatever the login shows, and `footer.legal`, the last element of `main.screen`, under
every screen. The operator's name and address in the text are `OPERATOR` of
`frontend/src/texts/operator.ts`; the lengths of keeping are `RETENTION` of `shared/`.

**A calendar's assistant** (`docs/CALENDAR_KEYS_ARCHITECTURE.md` section 11; the routes:
`docs/ARCHITECTURE.md` section 4, "A calendar's assistant" and "A calendar's own key"). Two
places of the page beside the panel of section 6.1:

- **The settings' part "Assistant"**, `.assistant-part` of `#settings`, between "Daily e-mail"
  and "Calendar name", for the Administrator and a super-user: `AssistantSettingsScreen`
  (`logic/assistant-settings.screen.ts`, its words in `logic/assistant-settings.model.ts`) on an
  `AssistantSettingsService` of its own (`docs/FRONTEND_SERVICES.md` section 30), and
  `mountAssistantSettings` (`views/assistant-settings.view.ts`), mounted and started beside the
  settings, after them: the day a key was saved is said in the calendar's time zone, which the
  settings read. What it shows:
  - one sentence for the calendar's state, of the four of
    `docs/CALENDAR_KEYS_ARCHITECTURE.md` section 3.2; the one of a calendar without the
    assistant is a warning, in red;
  - with no key, the form: the field, typed hidden as a password is, with the eye of
    `reveal.parts.ts` (named "Show key"), `autocomplete="off"`, the box of who answers for the
    account, "Save the key". A text the shared rule `AssistantKey` refuses, and a box not
    ticked, are said in their place and nothing is sent; a key Anthropic refuses
    (`assistant_key_refused`) is said under the field;
  - with a key: "A key is set, ending in …abcd, since" its day; what Anthropic says of it,
    asked with `checkKey` **each time the part is opened** and never after a save, which asked
    already; "Replace", which shows the form with a "Cancel" over the key that stays; "Remove",
    which asks once, in the part itself, with "Keep the key" and "Remove";
  - under a rule, whether the calendar may use the platform's key: a box with "Save" for a
    super-user, the line "May use the platform's key: yes" or "no" with "Only the platform's
    operator can change this." for anybody else. `sessionObjects` tells the screen which, from
    `ChosenCalendar.superuser`.

  **The key is in no state.** The view hands the field's text to `save`, the logic object
  hands it to the service's call and keeps nothing; the state carries `emptied`, a number that
  grows when the form must be emptied, and the view then resets the form and hides the key
  again. Leaving the screen empties it too. A failure of this part hides nothing of the others.
- **"All calendars"**: each row says, after its Users, which keys the calendar's assistant
  answers with, one of four ("Assistant: own key", "… own key, then the platform's", "… the
  platform's key", "… off"): `keysText` of `allCalendarRows`, from `assistant` of `GET
  /calendars`, in the element `.keys` of the row.

**A calendar's own privacy notice** (`docs/ARCHITECTURE.md` section 4, "A calendar's own privacy
notice"). Two things of the page, both on `CalendarPrivacyService` (`docs/FRONTEND_SERVICES.md`
section 29), each with a service of its own:

- **The settings' part "Privacy notice of this calendar"**, the last of `#settings`, for the
  Administrator and a super-user: `PrivacyNoticeScreen` (`logic/privacy-notice.screen.ts`) and
  `mountPrivacyNotice` of `settings.view.ts`, mounted and started beside the settings as "Calendar
  name" is. It reads the notice when the screen is shown, and its form is on show once the read
  succeeded; the field is a `textarea` with, under it, how many characters the text holds of the
  5 000 it may, counted as the rule counts them, trimmed. "Save notice" sends the text; an empty
  field sends `null` and takes the notice away. A text the shared rule refuses is said under the
  field and nothing is sent. A failure of this part hides nothing of the others.
- **The dialog `#calendar-privacy`**, which belongs to no screen and stands in the frame beside
  the appointment's detail: `CalendarPrivacyScreen` (`logic/calendar-privacy.screen.ts`) and
  `mountCalendarPrivacy` (`calendar-privacy.view.ts`), mounted by the shell once for a calendar
  on screen and once for the screens outside a calendar, as the assistant's panel is. It is
  opened for one calendar, by its identifier and the name to show, reads the notice each time,
  and shows "Loading…", then the text, set with `textContent` and drawn with its lines kept
  (`white-space: pre-wrap`), or the sentence that the calendar has none and the platform's
  notice applies, or why the read failed. An answer for another calendar than the one asked
  last is not shown. Two buttons open it, both with the words `html.calendarPrivacy.open`: the
  button `.calendar-privacy` of `footer.legal`, shown while a calendar is on screen, for that
  calendar; and the button `.own-notice` of each invitation of "Calendars", for the invitation's
  calendar, named for a screen reader with the calendar's name and never switched off while an
  answer is under way. The page does not ask beforehand whether a calendar has a notice: the
  button is always there, and the dialog says when there is none.

**Who lands where** (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 4.2 and 13). Three questions,
in this order, asked at the arrival and again at every change:

1. **A missing detail first.** A person who is no super-user and whose account lacks the first
   name or the last name (`lacksDetails`; the postal address is optional and is never waited
   for) is shown "Your details", whatever
   the address, and nothing else: no navigation, no calendar's name, only the header with the
   address signed in with and "Sign out". The address becomes `#/details`. A super-user is asked
   for none (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 4.3).
2. **Then the address.** A calendar of the person's (or, for a super-user, any that is listed
   and not being deleted) shows that calendar, at the screen of the address's ending. `#/calendars`, `#/me` and `#/password` show
   that screen outside every calendar.
3. **Then the landing**, for any other address, the empty one of a sign-in above all: the
   calendar of a person who has **exactly one calendar and no invitation waiting**, at its first
   screen; "Calendars" for anybody else, which for a super-user is "All calendars".

So the three details saved lead on by themselves: the save's answer has them, the first question
is answered no, and the address `#/details`, which is no screen's, is the landing.

**The table of screens.** The screens are one table in `shell.ts`, `SCREENS`, in the order of
the navigation. An entry is:

```ts
export type Screen = {
  path: string;             // '/week', the ending of the address after the calendar
  label: (frame: FrameTexts) => string; // the link's text, 'Week', in the language in use
  roles: readonly Role[];   // who may see it
  element: string;          // '#week', the screen's element inside main.screen
  // Mounts the view on the element, then starts its logic object; the subscription holds both.
  show: (root: HTMLElement, objects: SessionObjects) => Subscription;
};
```

There are seven entries: `/week`, "Week", both roles; `/appointments`, "My
appointments", the role `user` only; `/settings`, "Settings", `/users`, "Users", and
`/availability`, "Availability", the role `admin` only; `/me`, "My details", both roles
(`docs/EMAIL_PLAN.md` step m2); and last `/password`, "Password",
both roles (`docs/CHANGE_PASSWORD_PLAN.md` section 2, decisions D1 and D3). The role is the person's in the calendar on screen; a link of the navigation is
`screenHash` of that calendar and the entry's `path`. The dialogs have no address.

**The screens outside a calendar** are a second table, `PERSON_SCREENS`, of the same shape but
for two fields: `hash`, the whole address, in place of `path`, and `offered(known)`, whether the
person as `GET /me` last answered them is offered the screen, in place of `roles`. Four entries,
**two of them at `#/calendars`, under the same link "Calendars"**: "Calendars" on `#calendars`,
offered to everybody but a super-user, and "All calendars" on `#all-calendars`, offered to a
super-user alone (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 13), so each person finds one of
the two there, the first of their navigation and the one shown for any address that names no
other; then `#/me`, "My details", and `#/password`, "Password", offered to everybody. The last two are
every person's, also of one with no calendar, and are shown on the elements `#me` and
`#password` that a calendar's screens of the same names use. Their objects are `PersonObjects`,
made by `personObjects` when the person comes out of a calendar, or arrives in none, and dropped
when they enter one: the `CalendarsScreen`, on the `MeService` of the person's stay; the
`AllCalendarsScreen`, on the `CalendarsService` of the person's stay; a `MeScreen`
with a `MeService` of its own; a `ChangePasswordService` and its `PasswordScreen`, whose success
the shell hears as it does inside a calendar; and the `AssistantScreen` of the panel, with an
`AssistantService` built with no calendar (section 6.1). The three screens' objects reload on
one stream, the page becoming visible merged with the panel's `changed$`. The navigation there
is three links; the header holds no calendar's name, no role and no link "Calendars"; **the
assistant's panel is shown there as inside a calendar**. A super-user's place outside a calendar
is not anybody else's: when a later read says the person is one, the place is made anew.
`mountShell` takes this table too as an optional dependency (`personScreens`).

"Your details" is in neither table: it has no link, and the shell mounts it by itself
(`asking`), view first, then its `DetailsScreen`, on the element `#details`.

A new screen of a calendar is a new entry of `SCREENS`,
its element in `index.html`, and its services and logic object in `sessionObjects`; the code
that reads the address, fills the navigation and switches between screens does not change: it
was written for the first entry and not touched for the four that followed. `mountShell` takes the table as an optional dependency, which a
test uses to bring an entry whose mount is a spy.

**The fifth entry shows one screen with two views** (`docs/FRONTEND_VIEW_PLAN.md` step 68).
Its `show` mounts the dialog that confirms (`mountConfirm`), then the two views, each
handed that dialog; then it starts the `AvailabilityScreen`, then the `DateScreen`. Views
first, as for every screen (section 3, rule 8). The `AvailabilityScreen` first of the two
objects: its three reads leave at once, in the order they always had, and the `DateScreen`,
which reads nothing at its start, takes what is known as it arrives. The one subscription
holds the five, and ends them in that order.

**What the shell hands a view** is in the entry's `show`: the logic object and the parts of the
services, as before (the week's also gets the `MailScreen` of its "E-mail…" dialog, which the
shell makes per stay with a `MeService` of its own, so that "My details" never hears that read
as its own), and for the list's view a function, `showWeek`, which sets the address to
the week's in the same calendar (`window.location.hash`, `screenHash` of `SessionObjects.calendar`). A view never knows an address: the list's view calls the
function after "Change", the address changes, and the shell follows it like any other change
of hash, leaving the list and mounting the week.

- **The address is put right in place.** An empty, unknown or forbidden address shows the
  landing, or the role's first screen of the calendar chosen, and the address becomes
  that one with `history.replaceState`: no step is
  added to the browser's history, so the back button does not return to the wrong address.
- **The navigation's links** are copies of a `<template>`, one per screen of the place (those
  the role may see, in a calendar), made when the place is entered and removed when it is left. The link of the screen on show
  carries `aria-current="page"`. On a phone the navigation is a strip that scrolls sideways in
  its own box: at each screen shown, the strip alone (never the page) is scrolled just enough to
  show that link whole, also when the frame is entered again after a change of language.
- **A change of hash** leaves the screen on show (unsubscribe, hide) and mounts the next. An
  address put right while its screen is on show changes nothing. A change to another calendar
  leaves the whole stay first (`leave`: the screen, the assistant's panel, the navigation, the
  name and the role in the header) and opens the next with objects of its own.
- **Signing out leaves the address as it is.** The next person starts from it if its calendar
  and its screen are theirs to see, and from their own landing, or their role's first screen,
  if not.

**What each kind of person sees at the sign-in**, with no address typed:

| The person | The screen |
|---|---|
| a person whose account lacks a detail (the first sign-in after an invitation) | "Your details", alone; once saved, the row below that fits |
| a User or an Administrator of one calendar, with no invitation waiting | that calendar's week, at `#/calendars/<calendarId>/week` |
| a person in several calendars | "Calendars", with the list "Your calendars" |
| a person with an invitation waiting, whatever their calendars | "Calendars", with "Invitations" above "Your calendars" |
| a person in no calendar and with no invitation | "Calendars", with "You have no calendar yet." |
| a person whose `GET /me` failed | "Calendars", with the sentence of that failure and "Try again": the screen reads again by itself |
| a super-user | "All calendars", with every calendar and the way into each that is not being deleted |
| a super-user whose `GET /calendars` failed | "All calendars", with the sentence of that failure and "Try again"; once read, its calendars can be entered |

**What the person's answers change, while they stay** (`arrive`). The shell keeps the person as
last answered (`known`) and looks again at where they stand at each:

- **the details saved** in "Your details": the landing, as above;
- **an invitation accepted or declined, a calendar left** on "Calendars": the address is
  `#/calendars`, a screen's own, so the person stays there and the lists are read again by the
  screen; the calendar accepted is theirs to open from then on, and the one left is not;
- **a leaving that ended the account** (`leaveCalendarResult$` with `me: null`,
  `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 4.4): the shell keeps the notice
  `calendars.accountEnded` for the login and calls `logout()`, as "Sign out" does. The person
  reads on the sign-in screen why they are there.

**What a super-user's lists change** (`arrive`). The shell keeps the calendars of the last
`GET /calendars` that succeeded (`listed`); a list that could not be read leaves the one
before. Every list the stay's `CalendarsService` answers, the reads of "All calendars" among
them, makes the shell look again at where the person stands: a calendar just created can be
entered once the list was read again, and the address of one that is being deleted leads back
to "All calendars".

**A calendar renamed in its settings** (`open`). The shell hears `renameCalendarResult$` of the
stay's `renames` service for as long as the calendar is on screen: a success writes the new
name in the header at once, then reads again what the shell knows of the person's calendars,
`GET /calendars` for a super-user and `GET /me` for anybody else, so that the name is the new
one wherever it is shown next ("Calendars", "All calendars", the header after a change of
language). A rename refused changes nothing of the header.

The sequence when the page is loaded: the browser parses `index.html`, with every view hidden;
the module script runs once the whole page is parsed (a module script is deferred), so every
element exists; the shell subscribes to `session$`, which answers at once with `null` (section
10, open point O3); the login view is shown and mounted. All of it happens inside the one run
of the script, before the browser paints: the first thing a person sees is the login form.

The sequence from "Sign in" to the first week on screen, which no single point above says in
order:

1. The login view's handler calls `login.login(…)` and nothing else. `loginState$` says
   `pending` and the view disables the button.
2. On a success the `LoginService` puts the session in the `SessionStore`; `session$` notifies
   the shell, which reduces it to a person (the address signed in with).
3. The shell **leaves the login view first**: it unsubscribes it, and the view's teardown
   resets the form, so the password typed is no longer in the page. Then it hides `#login`;
   `#app` stays hidden.
4. `arrive(person)` makes two reads at once, while `#login` and `#app` both stay hidden: the
   account's language (`LanguageService.read`, `GetUser` at Cognito with the person's token) and
   **who the person is** (`MeService.getMe`, `GET /me`: the details, whether a super-user, the
   calendars with the role in each, the invitations). It waits for both answers (`combineLatest`
   of the first of each), whatever they are. The shell itself asks `GET /me` once per arrival;
   "Calendars" asks it again on the same service each time it is shown, and every answer that
   carries the person is what the shell knows from then on. **For a super-user a third read
   follows**, `GET /calendars` on the stay's `CalendarsService`, and the frame stays hidden until
   it is answered, a failure included: it says which calendars may be entered, and under which
   name (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.1). A language of
   the calendar becomes the page's (`PageLanguage.choose`, so this browser remembers it too, and
   the page is filled again); none, or a word not in the list, makes the page write its own
   language to the account, once, without waiting for the answer (a failed write is made again
   at the next sign-in, and says nothing); a read that fails enters in the page's language and
   writes nothing. Then `#app` is shown. A `GET /me` that failed shows the frame all the same,
   at "Calendars", which says the failure and offers to try again; so does a `GET /calendars`
   that failed, at "All calendars".
5. `enter` writes the address in the header and follows the URL's hash and what is known of the
   person ("Who lands where", above). For a calendar, `open` writes its name
   and the role, or "Super-user", in the header, shows the link "Calendars", creates the stay's services and logic objects with the texts of
   the language in use (`sessionObjects`: nothing is asked of the calendar's routes yet), fills
   the navigation and mounts the assistant's panel.
6. For a person who lands in their one calendar, the address, empty at a sign-in, becomes `#/calendars/<calendarId>/week`, in place. The entry's `show` runs:
   it un-hides `#week`, **mounts the view**, which subscribes to `week$` and gets its starting
   state at once (the label of the week, no week, nothing loading), and **then** starts the
   `WeekScreen` (section 3, rule 8).
7. `start()` asks for the week: `week$` says `loading` with the label, and the view shows
   "Loading…".
8. The answer arrives; the `WeekScreen` makes the week ready to draw (`weekModel`) and
   `week$` carries it; the view draws the days from the templates, once for that week object.

Signing out is the same sequence backwards, with a step before it and one after
(section 13.7). The handler of "Sign out" calls `logout()`. The `LogoutService` first puts the
`LoginService` and the `RefreshService` back to their first state, so the login view mounted
a moment later finds no outcome of the person who left. Then the store is cleared,
`session$` says `null`, the shell unsubscribes the person's one subscription, which ends the
logic object's and the view's and runs the view's teardown, hides `#app`, shows `#login` and
mounts the login view on the same, emptied, form. Last, the request that tells Cognito
leaves. All of it is one run of the script, inside the handler: the person sees the login at
once, and Cognito's answer, whenever it comes and whatever it says, changes nothing on the
page.

**A change of password** (`docs/FRONTEND_SERVICES.md` section 22) ends the session too, in
this order, all in one run of the script once Cognito answered:

1. The person presses "Change password", with no hint standing; the `PasswordScreen` calls
   `changePassword(current, next)`, the state says `pending` and the button is out of use.
2. Cognito changes the password; the service sends `GlobalSignOut` (skipped against the local
   stack) and whatever it answers says `success` on both streams **while the person is still
   signed in** (`docs/FRONTEND_SERVICES.md` section 8, decision 69).
3. The screen hears it and the view empties the three fields. The shell, subscribed to the
   service's result for the whole session, puts the `LoginService` and the `RefreshService`
   back to their first state, as at a sign-out, and keeps "Password changed." for the login.
4. The service clears the store; `session$` says `null`; the shell leaves the person's frame,
   as at a sign-out, and mounts the login view with the notice.

The shell's subscription is one of the session's: it ends with the person. A change made from
the screen and answered after the person left it still ends the session, and still has the
login say so, since the service and the shell's subscription live as long as the session.

**A change of language while signed in** (decision 217, `docs/MULTILANGUAGE_PLAN.md` decision
D1) takes the path of a second person signing in, for the same person:

1. In "My details" the person chooses another language; the `MeScreen` writes it with the
   session's `LanguageService` (`UpdateUserAttributes`, the one attribute `locale`).
2. On its success the shell, subscribed to the write's result for the whole stay, makes it the
   page's language (`PageLanguage.choose`): this browser remembers it and the page's fixed
   texts are filled again.
3. `arrive` hears the new language and leaves the frame: every view is unsubscribed and wipes
   what it put in the page, and the panel with them (section 3, rule 9).
4. `enter` runs again with the new texts and **the person as last known**: new services and
   logic objects, the header and the navigation in the new words, and the screen of the address
   shown again, in the same calendar or outside every one, which reads its data again. Nothing
   is read or written at Cognito a second time, and the shell does not ask `GET /me` again.

A failed write changes nothing of the frame: "My details" says why under its list and puts the
list back on the language in use.

### 6.1 The assistant's panel: a view that lives across the screens

The assistant (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 13) is **not a screen**. It is a
panel at the bottom of the window, on every screen of both roles, and it stays as it is while
the person moves from one screen to another. It is the one view of the page that is neither
the login, nor a screen, nor a dialog. The thirteen rules of section 3 hold for it as for any
view; what differs is who mounts it and for how long.

**Above a phone's keyboard.** On an iPhone the keyboard covers the bottom of the window without
making the page's window shorter, so a panel fixed to the bottom would stay under it. While the
panel is open, `src/views/assistant.view.ts` follows `window.visualViewport`, the part of the
window the person sees: when it is shorter than the page's window and not zoomed by two fingers,
the panel gets the class `above-keyboard` and two lengths, `--seen-top` and `--seen-height`, and
the style sheet, at a phone's width, sets the panel at the top of that part and as tall as it.
The end of the conversation stays in view when it was. Collapsed or unmounted, the panel follows
nothing and keeps neither. A browser with no `visualViewport` gets the panel as the style sheet
sets it.

**What the shell does for a view that is not a screen.**

- The panel has **no row in `SCREENS`**, no address and no link in the navigation. Its element,
  `#assistant`, is in the frame `#app`, after `main.screen` and the detail dialog, and inside no
  screen.
- `sessionObjects` creates an `AssistantService` and an `AssistantScreen` per person, as it
  does every other object of a session.
- **Outside every calendar the panel is there too** (`docs/MULTI_CALENDAR_ARCHITECTURE.md`
  section 13: "It is also on the Calendars screen"): on "Calendars", "All calendars", "My
  details" and "Password", for whoever has a calendar to pay their messages (below, "Offered by
  the calendar that pays").
  `personObjects` makes an `AssistantService` **with no calendar**, so a message names none and
  the assistant works over every calendar of the person, asking which when it must
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1), and its `AssistantScreen`; `outside`
  mounts and starts the panel as `open` does, and ends it when the person enters a calendar or
  leaves. The conversation is the same one, the server's; the panel's own state (open or
  collapsed, a text half typed) is of the place, and starts anew when the person goes from a
  calendar to the screens outside or back. A change the assistant made there (`changed$`) reads
  again the screen on show: the person's calendars, every calendar, the details.
- A place (a calendar, or the screens outside one) **mounts the panel once, when it is
  offered**: `offer` of `mountShell` shows `#assistant`, calls `mountAssistant(panel, assistant)`
  and then `assistant.start()`, view first (section 3, rule 8). The subscription is ended when
  the place is left, or when the panel is no longer offered, and the element is hidden again.
  Moving between screens touches neither: the conversation is not read again and what was typed
  stays.
- **Offered by the calendar that pays** (`docs/CALENDAR_KEYS_ARCHITECTURE.md` sections 4.1 and
  11). Each place has a `know(me)`, called when the person arrives and each time `GET /me` is
  answered again. In a calendar the panel is offered when `GET /me` says the calendar has the
  assistant (`assistant`); outside a calendar when it names a calendar that pays
  (`assistantPayer`); always to a super-user, and to a person of whom nothing could be read,
  whom the server answers. A panel that is no longer offered is unmounted: its conversation
  leaves the page.
- **Its line says whose account.** Under the heading stand two lines of `index.html`,
  `.processed` and `.processed-own`, one on show: `showPayer(panel, own)` of
  `assistant.view.ts`, called by `know`, shows the second, which names the Anthropic account of
  the calendar's Administrator, when the calendar that pays (the one on screen, or
  `assistantPayer`'s) has a key of its own (`assistantOwnKey`). A super-user reads the first.
  A change in the settings' part "Assistant" (`changed$` of `AssistantSettingsScreen`) reads
  `GET /me` again, a super-user's `GET /calendars`, so that the panel follows at once.
- `start()` asks nothing of the server. The conversation is read at the **first opening** of
  the panel, so a person who never opens it makes no request to the assistant.
- **The screens are told to load again by the stream they already have.** Every screen's
  logic object that loads again when the tab is shown takes one stream in its constructor.
  The shell hands them `merge(visible$, assistant.changed$)` in its place: `changed$` says
  that a reply carried a proposal with a change made. No screen's view or logic knows the
  panel. Only the screen on show is started, so only it loads again; another one reads afresh
  when it is shown. The settings screen has no such stream (it reads once, when shown): its
  row of `SCREENS` ends its `start()` and starts it again on `changed$`, so the form is filled
  with what the server holds, and values typed and not saved are lost, as on leaving. Its part
  "Daily e-mail" (`DailyMailScreen`, section 5.1) is mounted and started in the same row, after
  the settings, and not restarted: the assistant changes nothing of the mail.

**The logic object** (`assistant.screen.ts`, with the pure `assistant.model.ts`) holds every
rule, on one stream of one state, `assistant$`: `open`, `messages`, `progress`, `proposal`,
`failure`, `remaining`, `canSend`, `canEnd`, `accepted` (a count that grows when the server
took a message, at which the view empties the field) and `news` (what a screen reader is
told). It listens to the one stream of the service, `outcome$`, and switches on the call, then
on the reason.

- **Open and collapsed** is state of the logic, not of the view: it is kept from screen to
  screen, and nowhere in the browser, so a page loaded again starts collapsed.
- **The conversation.** The reply of `load` replaces what is held; every other reply adds its
  messages, and a message already held (its `seq`) is not added again. A reply of another
  conversation than the one held replaces it.
- **The loop.** While a reply says `working` the logic calls `continue`, at most
  `ASSISTANT_LIMITS.modelRequestsPerMessage` times for one message; past that it stops and
  says "The assistant could not finish. Please ask again, in other words." A conversation
  found `working` at the first opening is continued in the same way. No failure is followed
  by a `continue`, except through the one read below.
- **While a call is away** "Send", "New conversation" and the proposal's buttons are out of
  use, the progress line shows the reply's `activity` or "…", and nothing is kept to send
  later. The field is never disabled.
- **The outcome of a refused change** on a settled proposal is "Not done." and the sentence of
  its code for the person's role: the shell gives `AssistantScreen` the role, as it gives
  `WeekScreen`, and `proposalShown` passes it to `failureText`; the Administrator's `slot_taken`
  is the page texts' `week.fullForAdmin`, the book dialog's, without "The calendar has been refreshed", since the panel
  reads no calendar and the conversation offers to go over the capacity. The panel offers no
  "Book anyway" (decision 194). **Inside a calendar the role is the one its screens are drawn
  for**: the person's in that calendar, the Administrator's for a super-user. **Outside every
  calendar there is no calendar to take it from**: the sentences are the Administrator's for a
  super-user and for a person who administers at least one calendar, the User's for anybody
  else (`personObjects`), whichever calendar the refused change was in (decision 238).
- **Failures**, one line: the three codes of `docs/CONVERSATIONAL_ARCHITECTURE.md` section 6.1
  with the sentence of `shared/` in the conversation's language, else the page's while there
  is none (`spoken()`), `conversation_full` with `shared/`'s too, every other reason with the
  page's sentence (`failureText`), in the language in use. The service's `message` never reaches the state. After `assistant_busy`,
  `proposal_not_found` and `nothing_to_continue` the conversation is read again, once in an
  exchange, and continued if it then waits for a step. After a message that got
  `assistant_unavailable` or `assistant_budget_reached` it is read once too and **not**
  continued, whatever it waits for: the server may have saved and counted the message, so the
  messages left, the conversation and "New conversation" are the server's, the text stays in
  the field, and Claude is asked again only when the person sends (decision 172).
- **The languages** (section 12.4, decision 222). The panel's fixed words and its own
  sentences (who wrote a message, the messages left, what became of a change, "The assistant
  could not finish…") are the page texts the `AssistantScreen` was made with. Every message
  goes with the page's language (`AssistantService.send(text, language)`), which the server
  keeps for a conversation whose first message is in no language of the calendar. The
  conversation's language is that of the last reply that names one, and is forgotten at "New
  conversation". What Claude and the server write in the conversation is in its language,
  whatever the page's.
- **"Send" out of use for longer**: after the day's limit, or a reply whose `remainingToday`
  is 0 (the limit's sentence is then shown without a refusal), until the page is loaded again;
  after `conversation_full`, until "New conversation". Reading, confirming and declining
  still work.

**The view** (`assistant.view.ts`, 171 lines; it listens to one stream) finds its elements
once, sets every text with `textContent` (the style sheet keeps the line breaks), copies
`#tpl-message` and `#tpl-proposed`, and forwards seven actions. Its own state is what a view
may keep: where the keyboard was before it came into the panel, the text last sent, and the
list it drew, which it rebuilds only when the stream brings another one. The conversation is
scrolled to its end when it is rebuilt, when the panel opens, and when it was at its end
before a proposal or a line appeared under it; a person who scrolled back is left there
(decision 174). The teardown removes the conversation, what was typed and everything the view
set.

- **The keyboard.** The field taking the keyboard opens the panel. After sending, confirming,
  declining and "New conversation" the keyboard is in the field. Collapsing by the heading's
  button or by the Escape key gives it back to where it was before the panel; this is the page's one piece
  of focus handling of its own (decision 134 is about dialogs), needed because the panel is
  not a dialog and the browser does nothing for it. The view reads where the keyboard is
  before hiding anything: a browser takes it away from a button hidden under it.
- **Dialogs come first.** Every dialog of the page is modal, so while one is open the browser
  makes the panel inert: it cannot be pressed, typed in or reached by Tab, and the Escape key
  is the dialog's. Nothing was written for this.
- **Without a mouse.** The panel is a `<section>` named by its heading's button
  (`aria-labelledby`), "Assistant" in English: a name the shell would fill on the section
  itself would stand after `hidden`. Its heading is a button with `aria-expanded`, which opens the panel and, open, is the one
  button that collapses it: a screen reader says "Assistant, expanded", the usual way of a part
  that collapses. There is no "Close". Collapsed, the conversation's part and "New conversation"
  are `hidden`, so neither Tab nor a screen reader reaches them. `.news` is a live region
  (`role="status"`), shown to a screen reader only, that says each new answer, notice and
  line of progress once; the failure line is a `role="alert"`. The proposal's buttons come
  after the list, "Confirm" first.
- **On a narrow window** "New conversation" wraps to a second line, at the right, and the open
  panel's one column is never wider than the window, so that "Send" stays in sight in every
  language. At a phone's width the open panel's heading button takes the head's free width and
  is at least 44 px tall, so that the one way to collapse the panel is a large target, at either
  side of the head.
- **The three kinds of message** differ by place, frame and a word above the text ("You",
  "Assistant", "Notice"), never by colour alone.
- **Room for the panel.** The style sheet gives `.screen` room at its bottom for the bar, and
  for the open panel on a wide window (`:has`), so the last rows of a screen can be scrolled
  into sight. This is the only thing of the screens that changed.

**The tests.** The logic's (`assistant.model.test.ts`, `assistant.screen.test.ts`) have no DOM
and a fake service with a `ReplaySubject(1)`. The view's (`assistant.view.test.ts`) drives the
real page with a fake logic object. The shell's has a block for the panel: on every screen of
both roles and not on the login, mounted once, gone with the session, the next person's
empty, and each kind of screen loading again after a change. `page.test.ts` checks the
panel's markup and counts one field and one failure line more.

## 7. The fallback: `lit-html` for a single view

`lit-html` (one function, `render`, and one template tag, `html`) is added **for one view** when
one of these is true for that view:

- it needs input fields inside a region that is redrawn (section 3, rule 4 cannot be kept);
- the code that looks nodes up to react to a second or third stream has become longer than the
  rest of the view;
- someone is about to write a helper that compares what is on the page with what should be
  there, or that makes markup from data without a template (section 3, rule 12). A helper that
  finds elements once, sets their values, texts and attributes, or fills copies of a
  `<template>` is not that.

The week calendar is the likely first case, and it may be the only one. In the trial its plain
version stayed readable, so it starts plain.

When it is added:

- it is a decision recorded in this document, naming the view, and the only new dependency;
- the view keeps the same contract, `mount<Name>(root, deps): Subscription`, the same logic layer
  and the same test. The shell, the other views and the style sheet do not change. The view's
  markup moves from `index.html` into the view's file, where only an empty element stays;
- the import is allowed for that view's file only, by the lint rule on imports;
- a computed position is bound as a property (`.style=${…}`), not written as a `style=` attribute
  or through the `styleMap` directive, both of which a strict Content-Security-Policy refuses
  (section 3, rule 6);
- a modal `<dialog>` still needs `showModal()`, called after the render: a template cannot
  express it.

**When to think again altogether.** If the interface grows well beyond the views of
`docs/SHARED_CALENDAR_SPEC.md` section 16.8, or a design system with ready-made components
becomes a requirement, the candidate is Svelte (`docs/FRONTEND_VIEW_OPTIONS.md` section 4.6). The
services and the logic layer would not change.

### 7.1 What the code became

Measured at `docs/FRONTEND_VIEW_PLAN.md` step 69 (2026-11-20), with every screen built.

**The views** (`frontend/src/views/`):

| File | Lines | Lines of code | Lines that look a node up or copy a template | Streams listened to | Dialogs wired |
|---|---|---|---|---|---|
| `week.view.ts` | 315 | 227 | 47 | 4 | 1 (the book dialog, in its two modes); it mounts the detail |
| `availability.view.ts` | 213 | 159 | 23 | 3 | 2 (rename, change); it opens the one that confirms |
| `date.view.ts` | 174 | 131 | 18 | 1 | 0; it opens the one that confirms |
| `users.view.ts` | 172 | 121 | 25 | 3 | 2 (the password, the delete) |
| `availability.parts.ts` | 160 | 107 | 19 | 0 | 1 (the one that confirms, `mountConfirm`) |
| `detail.view.ts` | 134 | 89 | 10 | 2 | 1 (the detail) |
| `appointments.view.ts` | 117 | 85 | 19 | 1 | 0; it mounts the detail |
| `settings.view.ts` | 110 | 81 | 16 | 1 | 0 |
| `login.view.ts` | 39 | 23 | 3 | 1 | 0 |
| `shell.ts` | 303 | 221 | 10 | 2 (the session, the address) | 0 |
| **All ten** | **1737** | **1244** | **190** | | **7**, each wired once |

**The page**: `frontend/index.html` is 605 lines: the login, the frame, 5 screens, 7 dialogs,
19 templates, 36 fields, 48 places for a failure or a refusal. `frontend/style.css` is 253
lines.

**The logic layer** (`frontend/src/logic/`):

| File | Lines | Lines of code |
|---|---|---|
| `date.screen.ts` | 382 | 264 |
| `availability.screen.ts` | 358 | 247 |
| `date.model.ts` | 207 | 119 |
| `availability.model.ts` | 196 | 112 |
| `appointments.screen.ts` | 191 | 129 |
| `texts.ts` | 183 | 107 |
| `week.screen.ts` | 181 | 111 |
| `week.model.ts` | 173 | 133 |
| `users.screen.ts` | 140 | 87 |
| `settings.screen.ts` | 123 | 80 |
| `booking.ts` | 97 | 54 |
| `settings.model.ts` | 91 | 54 |
| `appointment.detail.ts` | 90 | 61 |
| `appointments.model.ts` | 80 | 48 |
| `users.model.ts` | 39 | 14 |
| `conflicts.ts` | 28 | 14 |
| **All sixteen** | **2559** | **1634** |

**The logic against the views.** 1634 lines of code in the logic layer against 1244 in the
views and the shell, or 1023 in the views without the shell: the bet of
`docs/FRONTEND_VIEW_PLAN.md` section 4 ("logic first") was that the rules would live in the
logic, and they do. The two screens whose views are longest are also those whose logic is
longest by more: the availability has 547 lines in its two views and their shared file, and
1171 in its four logic files. The services, which the plan did not touch, are 2031 lines (1482
of code).

**The tests** (`npm run test:unit -w frontend`: 2067 tests in 40 files, 100 % of the lines of
`frontend/src`, `src/main.ts` left out):

| Layer | Tests |
|---|---|
| Services (`tests/unit/services/`) | 639 |
| Logic (`tests/unit/logic/`) | 768 |
| Views (`tests/unit/views/`, the shell's file aside) | 539 |
| Shell (`tests/unit/views/shell.test.ts`) | 121 |

**The bundle** (`dist/app.js`, minified; "compressed" is gzip, as the build prints it):

| Plan step | What it added | `app.js` | Compressed |
|---|---|---|---|
| 60 | The login, the shell | 490 kB | 105 kB |
| 61 | The logic layer, the week | 504 kB | 110 kB |
| 62 | Booking and cancelling | 518 kB | 113 kB |
| 63 | The note, the change | 520 kB | 114 kB |
| 64 | "My appointments" | 528 kB | 115 kB |
| 65 | The settings | 532 kB | 117 kB |
| 66 | The users | 537 kB | 118 kB |
| 67 | The types, the weekly patterns | 561 kB | 124 kB |
| 68 | A single date | 575 kB | 128 kB |
| 69 | Nothing of size | 575 kB | 128 kB |

Of the 575 kB at step 69: `zod` 454 kB (79 %; 264 kB of it its messages in other languages,
190 kB the rest), `rxjs` with its helper library 28 kB, `shared/` 6 kB, the services 27 kB,
the logic 36 kB, the views and the shell 24 kB. From step 60 to step 69 the bundle grew by
85 kB, which is all the logic and all the views, the services they brought in, and the parts
of `rxjs` they use. Open point O9 (section 10) is about the 454.

**How each number was counted**, so that it can be counted again the same way:

- *Lines*: `wc -l`. *Lines of code*: the lines that are neither blank nor a comment alone
  (`grep -vE '^\s*(//.*)?$'`).
- *Lines that look a node up or copy a template*: among the lines that are not a comment
  alone, those that match `querySelector`, a call of `find(…)`, `all(…)`, `copy(…)` or
  `form('…')`, `closest(` or `getElementById`. The definitions of those helpers are counted
  too. The figures of the decisions of each step (42, 52, 65, 76, 88, 107, 127) were counted
  by eye and differ from these by one line here and there.
- *Streams listened to*: the calls of `.subscribe(` in the file. *Dialogs wired*: the
  dialogs whose `showModal()` the file calls.
- *The page*: `<dialog`, `<template`, and `input`, `select` and `textarea` elements counted in
  `index.html`; the places for a failure are the elements with `role="alert"`
  (`page.test.ts` holds the last two counts).
- *Tests*: vitest's JSON report (`npx vitest run --project unit --project views
  --reporter=json`), the tests of each file summed by its folder.
- *The bundle*: the build's own printed sizes, in thousands of bytes. *The shares*: esbuild's
  metafile for the same options (`bundleOptions` of `frontend/scripts/bundle.mjs`, `minify`,
  `metafile`), `bytesInOutput` summed by where each input file is.

**Times on 5-minute steps** (`docs/SLOT_STEP_PLAN.md` steps s4 and s5, 2026-11-25), not
measured again in the tables above: two new files, `src/logic/times.ts` (71 lines) and
`src/views/time.parts.ts` (73 lines); `booking.ts` is 153 lines, `week.model.ts` 288 and
`availability.model.ts` 224. `frontend/index.html` is 770 lines with 52 fields, twenty of them
the lists of the ten times, two each; `frontend/style.css` is 355 lines. In step s6 the walk at
390 pixels found the four lists of "This day only" too narrow to show their values: the fields
of a date's window (`.window-fields`) are now never narrower than 9rem, so on a phone the type
takes a row of its own.

**The languages** (`docs/MULTILANGUAGE_PLAN.md` steps l3 to l5 and l8, 2026-11-27), not
measured again in the tables above: a new folder, `src/texts/` (`texts.ts` 461 lines,
`texts.en.ts` 435, `texts.it.ts` 390, `padded.ts` 32); `src/logic/language.ts` (51 lines) and
`src/views/page-texts.ts` (48); among the services, `language.service.ts` (98) and
`language-memory.ts` (35). `src/logic/texts.ts` is 90 lines, its sentences gone to the texts;
`shell.ts` is 545 and `login.view.ts` 84. `frontend/index.html` is 968 lines, with 72 fields and
74 places for a failure or a refusal (`page.test.ts` holds both counts); `frontend/style.css`
is 397 lines. With the calendar in the address (`docs/MULTI_CALENDAR_PLAN.md` step cal13),
`shell.ts` is 660 lines and `index.html` 978, with 72 fields and 75 places for a failure: the
place `#calendars` brought one. `npm run test:unit -w frontend`: 3293 tests, 100 % of the lines.

**The person's screens** (`docs/MULTI_CALENDAR_PLAN.md` step cal14), not measured again in the
tables above: five new files, `src/logic/calendars.model.ts` (45 lines), `calendars.screen.ts`
(187) and `details.screen.ts` (78), `src/views/calendars.view.ts` (121) and `details.view.ts`
(46). `users.screen.ts` is 222 lines, `users.model.ts` 68, `me.screen.ts` 184, `users.view.ts`
184, `me.view.ts` 84, `profile.parts.ts` 105 and `shell.ts` 832. `frontend/index.html` is 1010
lines, with 11 dialogs, 28 templates, 66 fields and 71 places for a failure or a refusal: the
users' form lost its five fields but the address, and the users' Edit dialog is gone.
`frontend/style.css` is 424 lines. `npm run test:unit -w frontend`: 3456 tests in 75 files,
100 % of the lines.

**The super-user's screens** (`docs/MULTI_CALENDAR_PLAN.md` step cal15), not measured again in
the tables above: four new files, `src/logic/all-calendars.model.ts` (56 lines),
`all-calendars.screen.ts` (348) and `calendar-name.screen.ts` (89), and
`src/views/all-calendars.view.ts` (207); among the services, `calendars.service.ts` (228) and
`calendars.types.ts` (46). `settings.view.ts` is 255 lines and `shell.ts` 955.
`frontend/index.html` is 1127 lines, with 14 dialogs, 29 templates, 71 fields and 80 places for
a failure or a refusal: "All calendars" brought three dialogs, a template, four fields and
seven such places, "Calendar name" a field and two. `frontend/style.css` is 441 lines.
`npm run test:unit -w frontend`: 3649 tests in 80 files, 100 % of the lines.

### 7.2 The verdict on the fallback

**`lit-html` was not added, and no view was rewritten.** What follows was written as a
proposal at `docs/FRONTEND_VIEW_PLAN.md` step 69 and **taken at its review** (2026-11-20):
rule 12 and the third condition above now have the words proposed here (section 11,
decision 137). The conditions quoted in this section are those of before the rewording,
which is what the argument is about.

**The three conditions, and the view that came closest to each.**

| Condition | Closest | How close | Recorded in |
|---|---|---|---|
| Input fields inside a region that is redrawn | `date.view.ts`, the windows of "this day only" | **Not met, by a choice about the screen.** The natural shape of that editor is rows with two times and a type each, added and removed: fields in a redrawn list. It was built as rows with one button and one fixed form that adds (decision 110). Two smaller cases were accepted and named: a fixed list whose choices are rebuilt (the Users of the book dialog, decision 39; the types of the four pattern and window forms, decision 107), never a field that is rebuilt | Decisions 39, 107, 110, 127 |
| The look-ups for a second or third stream longer than the rest of the view | `week.view.ts` | **Far.** 47 of its 315 lines look a node up or copy a template, for four streams; in no view is the share above one line in six | Decisions 42, 52, 65 |
| A helper that builds or updates nodes | `availability.parts.ts` | **Met, read by its letter; not met, read by its reason.** See below | Decisions 107, 122, 127 |

**`availability.parts.ts`, named for what it is.** It is a file of view helpers of our own,
160 lines, imported by two views: `copy`, `choices` and `showConflicts`, which make nodes by
copying a template and filling the copy; `form(…)`, whose `fill` and `say` set values, texts
and one attribute on elements found once; and `mountConfirm`, the wiring of one dialog.
Section 3, rule 12 allows "the two small helpers of section 4 (`find`, `copy`)" and names "a
helper that builds or updates nodes" as the day to use the fallback. `choices` and
`showConflicts` build nodes; `say` updates nodes. By the letter of the rule the third
condition was met at step 67 and more so at step 68, and the two decisions that say "not
met" (107, 127) argued from the reason of the rule instead: what it guards against is a
rendering library of our own, something that takes data and decides what the page should
become. Nothing in the file does that. Every function does what a view does by hand in the
other views (`rowFor` in the users' view is `copy` and three assignments; the settings' view
has `say` as a loop of six lines), for four forms and four lists instead of one.

**Should the rule change, or the code? The rule: it was reworded.**

- *Reword rule 12 to allow what was built* (taken). The words, in the place of
  its last two sentences: "A view may have the two small helpers of section 4 (`find`,
  `copy`). The views of one screen may share a file of helpers that do what a view does by
  hand: find elements once; set their values, texts and attributes; fill copies of a
  `<template>` with `textContent`. Such a helper never decides what is shown (the logic layer
  does), never makes an element other than by copying a template, and keeps no state beyond
  that of rule 10. The day someone wants a helper that compares what is on the page with what
  should be there, or that makes markup from data without a template, is the day to use the
  fallback of section 7 for that view, not to write a rendering library." And the third
  condition of this section in the same words. **Cost:** one paragraph, and a bound that
  no lint rule can hold: the review of a view must. The risk is the slow one, a file of
  helpers that grows a function at a time.
- *Change what was built to fit the rule as written.* Either the functions go back into the
  two views, each with its own copy (about 60 lines written twice, and their tests twice,
  for no line less anywhere), or the availability screen moves to `lit-html`: two views and
  the shared file rewritten (547 lines), about 300 lines of markup moved from `index.html`
  into them, their three test files, the largest of the view layer, rewritten against
  rendered markup, and the first dependency of the view layer. **And it would not fit
  well**: of what the file holds, `lit-html` would replace `copy`, `choices` and
  `showConflicts`, some 25 lines. `form(…)` works on fixed fields whose values must *not* be
  written again at every notification (a value being typed is left alone: section 4), which
  is the opposite of a template rendered from state; and `mountConfirm` is a modal dialog,
  which a template cannot open (this section, above; finding 3 of the trial).

**Was `lit-html` needed anywhere? No, and not adding it was right.** The reasons are in what
the interface turned out to be made of: 7 dialogs and 13 forms, which the plain code handles
directly and a template library does not help with; and redrawn regions that are small lists
of rows with texts and buttons. The week, expected to be the first case, is 315 lines of
which the drawing is about 65: five functions that copy a template and fill it. The trial's
finding that the week is "where `lit-html` pays" was true of its markup, and the week's
markup is 30 lines of `index.html`.

**Which view would need it first, and at what change.** `date.view.ts`, the day the windows
of "this day only" must be edited in place: a row with its two times and its type as fields,
rows that come and go while others are being edited. That is the first condition with no way
round it, and the same would hold for editing a pattern in its row. After it, `week.view.ts`,
if the week gained a second way of being drawn (a month, a day at a phone width) or
appointments that are dragged: the five drawing functions would then be written twice, or
turn into the helper the rule forbids.

**"When to think again altogether", read once more.** The interface is the views of
`docs/SHARED_CALENDAR_SPEC.md` section 16.8, the login and the users: five screens, not
"well beyond". No design system is asked for. So: not now. Two things the last paragraph of
section 7 does not name are worth watching, because they are where the plain approach
already costs something. **The same fields written more than once in the page**: a pattern's
six fields twice (the form and the dialog), a window's three fields twice, a name twice;
plain HTML has no way to say "this again", and a sixth screen with forms like these would
make it a third and a fourth time. **Everything in one page and one test of the shell**: a
change to a screen is checked against the whole page (the shell's test compares whole pages,
`page.test.ts` counts every field), which is what kept one person's data out of the next
person's page, and is also why every step touched the same few files. Neither is a reason to
move today; both would be the first arguments for Svelte on the day the list of screens
grows.

## 8. Testing the views

- **Every view has a DOM test.** It loads the real `index.html` into an emulated document, so a
  selector that does not match the markup fails there: this is the check the compiler cannot
  make (section 4).
- **The mount function gets fake services and fake logic objects**: plain objects whose streams
  are subjects the test controls and whose methods are spies. No mocking library.
- **What a test does**: emit a state and check the elements (the button is disabled when
  `pending`; a note containing `<script>` appears as text); act as the user (click, submit) and
  check the call and its arguments; unsubscribe and check that the view left nothing behind
  (section 3, rule 9).
- **The logic layer is tested without a DOM** (section 5, rule 7), and that is where most of the
  cases are: a view's test checks wiring, not rules. Its test files run with the machine's time
  zone set to `Pacific/Kiritimati`, 14 hours ahead of UTC (`tests/unit/logic/zone.ts`, with a
  test that the setting took), so a date or a time read in the browser's own zone would be a
  wrong result; "now" is a fixed moment handed to the object under test.
- **No test of a view needs the network.** The existing integration journeys of `frontend/`
  already cover the services against the local stack.

The emulated document is `happy-dom`'s, and the views are inside the 100 % line coverage of
`frontend/src` (section 12.3). The page each test gets is filled with the English texts, as the
shell fills it; the checks of the texts and of the keys themselves, and of the padded test
language, are in section 12.4.

**What the tests cannot see is walked in a browser.** `docs/FRONTEND_WALK.md` is one numbered
list of checks through every screen, as a User and as the Administrator, at a desktop and at a
phone width, against a fresh, seeded local stack: **the check to repeat after a later change
to the view layer**. It is made from the browser checks of `docs/FRONTEND_VIEW_PLAN.md` steps 60
to 68, which this section quotes step by step below, and it was run twice, whole, at step 69.
It is a written list a person can follow, and the files of `frontend/tests/walk/` walk it in
a headless browser, one test a check (`npm run walk -w frontend`, Playwright; section 11,
decision 130): whole before a release, and after a change the sections of the screens its
files touch (`docs/FRONTEND_WALK.md` section 1, "Which walk for which change"). The walk is
no part of `verify` or of the deploy gate. A check that named tests prove whole carries the
mark `[T]` there, with its tests. Its last part lists what only a person can check: a real
switch of tab, a real phone, a screen reader's voice, the native date picker.

**Reading the page without a mouse** (`docs/FRONTEND_VIEW_PLAN.md` step 69). Four things, the
first and the third held by `page.test.ts` from now on:

- **Every field has its label.** Each of the 72 `input`, `select` and `textarea` elements of
  `index.html` is inside a `<label>` that has words of its own (a key's `<span>`, filled by the
  shell) and holds no other field. A
  button whose words do not say what it acts on gets a name from the script, with the words
  of the logic layer: a row's "Delete", "Edit", "Change" and "Remove" (which row), and a
  slot and an appointment of the week (which day). The five "Try again" and the two arrows of
  the week have theirs in the page.
- **Every dialog takes the focus and gives it back**: the table below.
- **Every failure is announced.** The 75 elements that show a failure or a refusal (class
  `error`) have `role="alert"`, and nothing else has; the six "Loading…" have `role="status"`,
  as have three other pieces of news: the appointment being moved, "Settings saved." and the
  message beside the User picker of the book dialog, which can also be a failure (section 11,
  decision 133). The two dialogs that ask are described by their question.
- **The language is said.** `<html lang>` is the language in use, set by the shell with the
  texts, so that a screen reader pronounces the page rightly; in the two lists of languages
  each choice carries its own `lang`.
- **Everything is reachable by keyboard.** In the walk's desktop run every action of every
  screen is done once by keyboard only (the checks marked `[K]`): Tab to reach, Enter or the
  space bar to press, typing or the arrow keys in a list, Escape.

**The dialogs and the focus**, as Chromium 159 does it at a desktop width, each dialog opened
by keyboard from the element named (probed at `docs/FRONTEND_VIEW_PLAN.md` step 69; the lines of
the steps below say the same of single cases). One line of the views moves the focus in a
dialog, to the invitation's "Close" (section 4); the rest is the native modal `<dialog>`, with no
`autofocus` in the page (section 11, decision 134).
**In every dialog Tab stays inside it.**

| Dialog | Opened from | The keyboard is on, when it opens | After "Close", "Keep" or the Escape key | After its action succeeded |
|---|---|---|---|---|
| Book (`dialog.book`), a booking | A free slot | The note; for the Administrator the "For" list | Back on the slot | "Book": on nothing, since the week was redrawn; one Tab: the first slot or appointment of the week |
| Book, confirming a change | A free slot, while moving | The note | Back on the slot | "Change": on nothing (the week was redrawn); one Tab: the first slot or appointment of the week |
| The list of a group (`dialog.group`) | The Administrator's block of four or more | The first row | Back on the block | A row closes it and opens the detail: the keyboard is in the detail, and after it on nothing |
| Detail (`dialog#detail`), from the week | An appointment | The note's field; "Close" when the note cannot be edited | Back on the appointment | "Save note" and "Cancel appointment" close it: on nothing (the week was redrawn; after a cancellation the appointment is gone); one Tab: the first slot or appointment of the week. "Change": on nothing, since the appointment's button is disabled while moving; one Tab: the next slot after it |
| Detail, from "My appointments" | A row | The same | Back on the row | "Save note", "Cancel appointment": on nothing (the list was redrawn, or the row is gone); one Tab: the first row. "Change": the week is shown |
| The invitation (`dialog.invite`) | "Invite", or Enter in the field; a row's "Send again" | "Back", the first button | Back where the keyboard was, as the browser does it | "Confirm": the view moves the keyboard to "Close", the one button left |
| Remove a User, or withdraw an invitation (`dialog.delete` of `#users`) | A row's "Remove" | "Keep" | Back on the row's "Remove" | "Remove": on nothing (the row is gone); one Tab: the first button of the list |
| The last look of "All calendars" (`dialog.look`) | "New calendar", or Enter in a field; a row's "Send again" | "Back", the first button | Back where the keyboard was, as the browser does it | "Confirm": the view moves the keyboard to "Close", the one button left |
| Rename a calendar (`dialog.rename` of `#all-calendars`) | A row's "Rename" | The name | Back on the row's "Rename" | "Save": on nothing (the list was redrawn) |
| Delete a calendar (`dialog.delete` of `#all-calendars`) | A row's "Delete" or "Delete again" | The name's field, the first thing in the dialog that takes the keyboard; "Keep" is one Tab after it | Back on the row's button | "Delete": on nothing (the row was redrawn, with "Delete again" alone) |
| Leave a calendar (`dialog.leave` of `#calendars`) | A row's "Leave this calendar" | "Stay" | Back on the row's button | "Leave this calendar": on nothing (the row is gone), or the sign-in screen when the account ended |
| Edit my details (`dialog.edit` of `#me`) | "Edit" | The first name | Back on "Edit" | "Save": back on "Edit", which stays |
| Edit type (`dialog.rename`) | A row's "Edit" | The name | Back on the row's "Edit" | On nothing (the list was redrawn); one Tab: the first "Edit" of the list |
| Change a pattern (`dialog.change`) | A row's "Change" | "Weekday" | Back on the row's "Change" | On nothing (the list was redrawn); one Tab: the first "Change" of the list |
| The one that confirms (`dialog.delete` of `#availability`) | A row's "Delete", "Not available on this day", "Back to the weekly patterns" | "Keep" | Back on the button that opened it | A type, a pattern or an extra window deleted: on nothing (the row is gone); one Tab: the first button of that list. "Not available": back on its button, which is still there. The way back: on nothing (its button is no longer shown); one Tab: the "Start" list of the form that adds an extra window |

**The assistant's panel**, which is no dialog, as Chromium 156 does it at a desktop width
(`docs/FRONTEND_WALK.md` checks 61, 62, 66, 70, 71, 74 and 75). Here the view moves the
focus itself (section 6.1, decision 171).

| The panel | The keyboard is on |
|---|---|
| Collapsed, the order of Tab | After the last thing of the screen above: the heading "Assistant", the field, "Send". The field taking the keyboard opens the panel |
| Open, the order of Tab | The heading, "New conversation", "Close", the conversation itself once it is long enough to scroll (the browser's doing: the arrow keys scroll it), the field, "Send". With a proposal waiting, "Confirm" then "Don't" come between the conversation and the field |
| After Enter in the field or "Send", "Confirm", "Don't", "New conversation" | The field |
| After "Close" or the Escape key | Where it was before it came into the panel; one Tab: the heading |
| While a dialog of the page is open | Never in the panel: Tab stays in the dialog, and the Escape key is the dialog's |

What the browser tells a screen reader of the open panel (its accessibility tree, check 117):
a region named "Assistant"; a heading whose button is named "Assistant" and said to be
expanded or collapsed (the arrow beside it is drawn by the style sheet with no words,
decision 173); a status with the last answer or notice; an alert with the failure's sentence.
**Nobody has listened to it with a screen reader yet** (`docs/FRONTEND_WALK.md` section 7).

- **Where the keyboard ends on nothing, one more Tab reaches the next sensible thing** in every
  case: the start of the list or of the week that was redrawn, never the top of the page. A
  person who uses a screen reader hears no announcement of where they are until that Tab.
- **Nothing was added to mend it.** Putting the focus back by script (on the row that took
  the place of the one renamed, on the heading of the list after a deletion) would need the
  views to know which row was which across a redraw, which they do not keep today. If one
  case were to be mended first it would be the deletions: after "Remove" or "Confirm" the
  person is told nothing of the outcome but the dialog closing. It is left, and said here.

**What `happy-dom` does not emulate of the native `<dialog>`** (tried with `happy-dom` 21, plan
step 60). It does: `showModal()`, `close()`, the property and the attribute `open`,
`returnValue`, the `close` event, and a `<form method="dialog">` closing its dialog. It does
not, so these are checked in a browser only:

- the Escape key does not close a dialog, and there is no `cancel` event;
- a modal dialog does not make the rest of the page inert: a click on an element outside it
  still arrives;
- the focus does not move into the dialog when it opens, nor back when it closes;
- `:modal` never matches, and there is no `requestClose()`;
- the `close` event is sent at once, inside `close()`; a browser sends it a moment later.

A view's test may therefore call `close()` to stand for the Escape key, and must not rely on the
order between `close()` returning and the `close` event.

What the dialogs' tests rely on (plan step 62), all of which `happy-dom` 21 does as a browser
does: `form.reset()`, a `<select>` whose `value` is set and read, `FormData` reading a
`<textarea>` and a `<select>`, an `<option>` whose value is its text, and `close()` on a dialog
that is not open doing nothing. One difference: a list with no choice gives `FormData` an entry
with an empty value there and no entry in a browser; the view reads both as an empty text. Since a click passes
through a modal dialog there, a test can open both dialogs at once, which a person cannot: the
shell's test uses it to sign out with both open. The document's `visibilityState` is always
`visible` there: the shell's test defines the property on the document for the length of a test
and sends the `visibilitychange` event itself.

What the tests of the note and of the change rely on (plan step 63): a `<textarea>` whose
`value` is set by the script and emptied by `form.reset()`, and a `disabled` button whose
`click()` does nothing, as in a browser, so "a click on an appointment does nothing while
moving" is tested there. For the browser only: where the focus goes when "Change" closes the
detail and the appointment's button it would return to becomes disabled. In Chromium the focus
is then on nothing, and the next Tab goes to the first slot after that appointment, since the
browser continues from where the focus was.

What the tests of the list and of the shared dialog rely on (plan step 64):

- **The detail's test runs three times** (`detail.view.test.ts`, `describe.each`): the dialog
  mounted alone, by the week view and by the list's view, each host opening it its own way (a
  call of `open`, a click on an appointment, a click on a row). The same cases, with the same
  assertions, hold for the three. The week's and the list's own tests keep what is theirs:
  which appointment is opened, whose answers and calls are used, and what "Change" does.
- **The native date field** (`<input type="date">`), as `happy-dom` 21 has it: its `value` is
  set and read as the text `YYYY-MM-DD`, an empty field reads as an empty text, and
  `form.reset()` empties it, all as in a browser. There is no picker and nothing typed: what a
  person can and cannot type into the field, and the order of day and month it shows, are the
  browser's only. The tests never rely on the field refusing a value.
- **A change of address made by the script** (`window.location.hash = …`) sends `hashchange` a
  moment later there, as in a browser: the shell's test waits for the address.
- **The page's comments are in `outerHTML`.** A test that looks in the whole document for what
  one person left behind looks for data (a note, a name, a date), not for fixed words of the
  page, which a comment of `index.html` may hold.

What the tests of the settings rely on (plan step 65), as `happy-dom` 21 has it:

- **The number field** (`<input type="number">`): its `value` is set and read as text. A text
  that is not a number reads back as an empty text, as in a browser; a text with spaces around
  a number is kept as it is there, where a browser gives an empty text. `valueAsNumber`,
  `min`, `max` and the field's `validity` are there; the view uses none of them to decide.
  What a person can type into the field is the browser's only: Chromium lets digits, a point,
  a sign and the letter of an exponent through, and nothing else.
- **The checkbox**: `click()` ticks it and sends `change` but **no `input` event**, where a
  browser sends both. The view therefore tells the logic object of an edit from the checkbox's
  `change` too, and a test of an edit typed into a field sends the `input` event itself.
  `form.reset()` unticks it and empties the fields, and leaves `disabled` as it is, as in a
  browser: the view's teardown puts it back.
- **A checkbox's `value` is always "on".** A test that reads every field of the page for what a
  person left behind reads a checkbox by whether it is ticked.

What the tests of the users rely on (plan step 66), and what was learnt in the browser:

- **The Escape key on a modal dialog, in Chromium 159** (tried before any code, in the headless
  browser of the check). Plain: a `cancel` event, then the dialog closes. With the `cancel`
  event refused (`preventDefault()`): the dialog stays open at the first and at the second
  press and **closes at the third**, whatever the handler does: a page cannot keep refusing.
  With the attribute `closedby="none"`: no `cancel` event at all, and the dialog stays open
  however many times the key is pressed (eight in a row in the check). A click outside a modal
  dialog closes it in none of these cases. The page uses neither today: the dialog they were
  for, the one that showed a created user's password, is gone with the password, and every
  dialog of the page closes with Escape (`page.test.ts` checks that no dialog has `closedby`).
- **`happy-dom` 21 has neither**: no Escape key, no `cancel` event of its own, and `closedby`
  is an attribute like any other. The view's test of the invitation's dialog sends a `cancel`
  event itself and checks that it tells the logic layer and is not refused.
- **Where the keyboard lands** when a dialog opens is the browser's only (`happy-dom` moves
  no focus by itself). The one `focus()` of the users' view, to the invitation's "Close", is
  seen by the view's test (`document.activeElement`); that "Back" has the keyboard at the
  opening is for the browser check.
- **A `close` event that arrives late.** `happy-dom` sends `close` inside `close()`; a browser
  sends it a moment later, and input that arrives meanwhile is handled first. A test stands
  for it by sending a `close` event itself after the dialog was opened again: the delete
  dialog, the detail and the book dialog, none of which has a handler for it, must still act
  on what they show and close on their success (`users.view.test.ts`,
  `detail.view.test.ts`, `week.view.test.ts`).
- **A class the style sheet already knew.** `happy-dom` applies no style sheet. The button of
  the password dialog first had the class `noted`, which an older rule matches
  (`dialog .noted { display: contents; }`, the detail's note): in the browser it was invisible
  and out of the keyboard's reach, with every test green. A new class is looked for in
  `style.css` before it is used, and the browser check reaches every button by keyboard.
- **A password in the tests** is a made-up text, in the views' and the shell's tests only, and
  "nowhere in the document" is looked for in the whole document's source, in every field's value
  and in the address; the logic's tests have none. No test takes a snapshot. The users' tests
  hold no password since an invitation answers none; the shell's test of a sign-out with the
  invitation's dialog open looks for the address in the same way.
- **The person's screens** (`calendars.view.test.ts`, `details.view.test.ts`, `me.view.test.ts`,
  `users.view.test.ts`, each on the real page; `calendars.model.test.ts`,
  `calendars.screen.test.ts`, `details.screen.test.ts` and the users' and "My details'" files in
  the logic's tests). The views' tests drive a real logic object over a fake service, so a row's
  button, the dialog the logic opens and the teardown are seen together; each ends by comparing
  the page with the page as written. The shell's test (`shell.test.ts`) has a fake `personReader`
  whose `person$` and result streams the test feeds: who lands where for each kind of person,
  "Your details" alone until the save's answer and the landing after it, the three screens
  outside a calendar and their navigation, the way into a calendar from "Calendars" and back by
  the header's link, an invitation accepted leaving the person on "Calendars", and a leaving
  answered with no person signing out with the notice on the login.
- **The super-user's screens** (`all-calendars.view.test.ts` on the real page, driving a real
  `AllCalendarsScreen` over a fake service; `all-calendars.model.test.ts`,
  `all-calendars.screen.test.ts`, `calendar-name.screen.test.ts`; the part "Calendar name" in
  `settings.view.test.ts`; `calendars.service.test.ts` among the services'). The shell's test has
  a fake `allCalendars`, whose list answers at once with the calendars a test says exist, with a
  failure, or never, and whose four writes are spies with result streams the test feeds: a
  super-user at the address of a calendar finds the Administrator's screens, the list's name and
  "Super-user"; the frame stays hidden until the list answers; a list that failed is said by
  "All calendars" and, once read, lets a calendar be entered; a calendar created can be entered
  after the next list and one being deleted cannot; a person first unread and then read as a
  super-user finds "All calendars" in the place of "Calendars"; a rename in the settings, by the
  Administrator and by a super-user, reaches the header and reads the right one of the two again;
  the panel on "Calendars" sends a message with no calendar, and a change it made reads the
  calendars again. `page.test.ts` counts fourteen dialogs, 71 fields and 80 places for a
  failure.
- **The keyboard in the three dialogs of "All calendars"** is the browser's, by the page's
  order: "Back" in the last look; the name in the one that renames; in the one that deletes the
  name's field, which comes before "Keep" and "Delete", so a deletion cannot be confirmed by the
  Enter key alone on an empty field (the logic answers `name_mismatch`). The rows of the table
  above for these three are read from the page's order and the views' tests, and are for the
  walk to see (`docs/FRONTEND_WALK.md`).
- **The shell's test of a second person** no longer looks for a word. It compares the whole
  page (its source and what every field holds) as the Administrator finds it after a User was
  there with the page the Administrator finds when nobody was there before, with the clock
  standing still: anything left of the first person, of whatever kind, makes the two differ.
- **The sign-out in the shell's test** (`docs/FRONTEND_DEPLOY_PLAN.md` step 71). `mounted()`
  hands `mountShell` the real `LogoutService` on the test's store, so every test that presses
  "Sign out" also sends the request that tells Cognito, which the file's `fetch` stub leaves
  unanswered: the page is judged before any answer, as a person sees it. What is the
  shell's own is tested with a service that does nothing (the person then stays: the shell
  clears nothing itself). Under `runShell`: the login is back with Cognito silent, with no
  token in the page, a field or the address; a second person signs in while the first
  one's request is unanswered, and the page does not change when that request ends, whether
  with a 200, a refusal or no network. A session that ends by itself sends nothing. The
  10 seconds, and the request given up, are the service's tests and the browser check.

What the tests of the availability rely on (plan step 67), and what was learnt in the browser:

- **A list with no choice chosen.** A `<select>` whose `value` is set to a text none of its
  choices has shows nothing, has `selectedIndex` −1 and reads back as an empty text, in
  `happy-dom` 21 as in Chromium. The view uses it twice: the form that creates a pattern
  starts with no type chosen, and a chosen type that is gone from the list that arrives
  leaves none chosen. A list rebuilt with `replaceChildren` has its first choice chosen, and
  `form.reset()` chooses the first one too, in both: the view sets the value after a rebuild,
  and never relies on a reset to put a list back.
- **A label's text holds the texts of its list's choices** (`textContent` of a `<label>`
  around a `<select>`): a test that reads the words of a label reads its first text node.
- **A helper that puts the screen's id before a selector scopes only the first part of a
  list of selectors**: `#availability li, option` is every `<option>` of the page. A test
  that counts what a view left behind asks the screen's element instead.
- **The page's fixed words are in its comments** (plan step 64, above): "in the way" is in a
  comment of `index.html`; the tests look for a conflict's date and name.
- **Where the keyboard is after a dialog closes** is the browser's only, and in Chromium 159
  it is this. After "Close", "Keep" or the Escape key it is back on the row's button that
  opened the dialog. After a rename, a change or a delete that succeeded it is on nothing:
  the list was read again and differs, so the row's button is a new element, or is gone; the
  next Tab continues from where the button was. The same after "Create pattern" pressed on
  its button, which is disabled while the create is under way; "Create type" by the Enter
  key leaves the keyboard in the name field. When a dialog opens the keyboard is on its
  first field (the name, the weekday), and on "Keep" in the one that deletes.
- **By keyboard, a list is driven by typing** ("Sunday", "05:00") or by the arrow keys; from
  a list with none chosen the first arrow chooses the first choice.

What the tests of a single date rely on (plan step 68), and what was learnt in the browser:

- **The dialog that confirms is real in three tests.** The tests of the two views hand
  their mount function the real `mountConfirm`, mounted on the same page as the shell
  mounts it, and add its subscription to the view's; `availability.parts.test.ts` has what
  neither view can see alone: an opening made after another is the only one told.
- **The view's test builds its states with the logic layer's own functions** (`dayModel`,
  `draftModel`, `conflictList`), so the rows it draws are those a person would see; which
  windows a day has, and every check, are tested in the logic layer.
- **A test of the dialog's kinds runs once per kind** (`describe.each`): the same cases for
  "not available", the way back and an extra window.
- **A count of the fields of `#availability`** is a count over the screen's three parts: the
  availability view's test of what it leaves behind counts the 7 of the part about a single
  date too.
- **A native date field typed by keyboard** (Chromium 159, English): the digits of the
  month, the day and the year one after the other ("11302026"), and Enter in the field
  sends the form. The order is the browser's: the headless Chromium 156 of
  `docs/CONVERSATIONAL_PLAN.md` step c13 showed the day first and took "30112026". For the
  browser check only.
- **Where the keyboard is after a row is gone**, in Chromium 159: on nothing after "Remove"
  (the rows were redrawn), and the next Tab goes to the first "Remove" left, then to the
  "Start" list of the form that adds; on nothing after "This day only…" and after the way
  back was confirmed, whose buttons are then no longer shown, and after "Save this day",
  "Add window" and a deletion confirmed; on the "Add" button after "Add"; back on the
  button that opened the dialog after "Keep" and the Escape key, and after "Not available
  on this day" was confirmed, since that button is still there.
- **A button the page does not offer cannot be pressed by a check either.** The first run
  of the check tried to open the dialog with the list of "this day only" open, where the
  day's three buttons are not shown: the script was wrong, the page right.

## 9. Placement

Inside `frontend/`, next to the services:

```
frontend/
├── template.yaml              # the hosting: the stack shared-calendar-web (section 13.2)
├── samconfig.toml             # that stack's name and region; nothing of a deployment
├── index.html                 # all the markup: one element per view, its dialogs, the <template>s
├── style.css                  # the one style sheet
├── scripts/                   # Node, not the browser: the bundle command and the dev server (section 12);
│   │                          # and one bash script, the release of the page (section 13.6)
│   ├── bundle.mjs             # what the two share: how src/main.ts becomes app.js
│   ├── build.mjs              # npm run build -w frontend → dist/
│   ├── dev.mjs                # npm run dev -w frontend → http://localhost:5173
│   ├── seed-local.mjs         # npm run seed:local -w frontend → a week to look at, in the local calendar
│   └── deploy.sh              # npm run deploy -w frontend → the page released
├── src/
│   ├── main.ts                # the entry file of the bundle: the configuration, then the shell
│   ├── services/              # docs/FRONTEND_SERVICES.md
│   ├── texts/                 # every word of the page (section 12.4): texts.ts (PageTexts, the budgets),
│   │                          # texts.en.ts, texts.it.ts, padded.ts (the test language of ?padded)
│   ├── logic/                 # the logic layer, no DOM (section 5.1): texts.ts, language.ts, week.model.ts,
│   │                          # booking.ts, appointment.detail.ts, week.screen.ts,
│   │                          # appointments.model.ts, appointments.screen.ts,
│   │                          # settings.model.ts, settings.screen.ts, users.model.ts,
│   │                          # users.screen.ts, availability.model.ts, conflicts.ts,
│   │                          # availability.screen.ts, date.model.ts, date.screen.ts,
│   │                          # assistant.model.ts, assistant.screen.ts (the panel, section 6.1),
│   │                          # password.model.ts, password.screen.ts, choose-password.screen.ts,
│   │                          # forgot-password.screen.ts (the forgotten password),
│   │                          # daily-mail.model.ts,
│   │                          # daily-mail.screen.ts (the settings' "Daily e-mail"),
│   │                          # profile.model.ts, me.model.ts, me.screen.ts, mail.screen.ts,
│   │                          # calendars.model.ts, calendars.screen.ts ("Calendars"),
│   │                          # details.screen.ts ("Your details"), all-calendars.model.ts,
│   │                          # all-calendars.screen.ts ("All calendars"),
│   │                          # calendar-name.screen.ts (the settings' "Calendar name"), times.ts
│   └── views/                 # shell.ts and one <name>.view.ts per view: login.view.ts, week.view.ts,
│                              # appointments.view.ts, settings.view.ts, users.view.ts,
│                              # availability.view.ts and date.view.ts, the two views of one screen,
│                              # with availability.parts.ts, what the two share; detail.view.ts,
│                              # the dialog two views mount; assistant.view.ts, the panel at the
│                              # bottom of every screen (section 6.1); password.view.ts;
│                              # choose-password.view.ts and forgot-password.view.ts, beside the login; me.view.ts;
│                              # calendars.view.ts, all-calendars.view.ts (a super-user's) and
│                              # details.view.ts, the screens outside a
│                              # calendar; profile.parts.ts, the three details' fields and the
│                              # Edit dialog; time.parts.ts; page-texts.ts, which fills the
│                              # page's keys (section 12.4)
├── tests/
│   └── unit/
│       ├── services/          # vitest project `unit`, in node
│       ├── texts/             # texts.test.ts: every language's texts, the budgets, the padded language
│       ├── logic/             # mirrors src/logic; project `unit`; zone.ts (the browser's zone of
│       │                      # the tests), fixtures.ts (calendar views)
│       ├── views/             # mirrors src/views: the DOM tests, vitest project `views` (happy-dom);
│       │                      # page.ts loads the real index.html
│       └── scripts/           # bundle.test.ts: the bundle's constants, project `unit`
└── dist/                      # generated, git-ignored: index.html, style.css, app.js, app.js.map
```

- The lint rule on imports of `frontend/src` stays as it is (`rxjs`, `rxjs/fetch`,
  `rxjs/operators`, `@shared-calendar/shared`, relative paths): the views and the logic add no
  import.
- Two lint rules guard the layers (root `eslint.config.js`): no `innerHTML`, `outerHTML` or
  `insertAdjacentHTML` in `frontend/src` (section 3, rule 5), and no global `document` or
  `window` in `frontend/src/logic`, `frontend/src/texts` and `frontend/src/services` (section 2). The second is on the
  global: a parameter named `window` is not concerned.
- `frontend/scripts/*.mjs` run in Node and are outside the rules for the browser's code; the
  comment rule of `CLAUDE.md` applies to them.
- `index.html` names its script and its style sheet `app.js` and `style.css`, the names the
  build writes and the dev server answers to, so the same page is served by both.


## 10. Open points

Three points are still open: O3, O9 and O10, and none of them blocks anything. "Blocks" says
what cannot be done before a point is settled. The others are decided, and their rows say where
the decision is written: O4 and O6 with `docs/FRONTEND_VIEW_PLAN.md` (its section 2), O8 with it
and again with `docs/MULTILANGUAGE_ARCHITECTURE.md`; O1, O2
and O5 on 2026-11-21 (section 13), built and deployed with `docs/FRONTEND_DEPLOY_PLAN.md`; O7
designed and built the same day (`docs/FRONTEND_SERVICES.md` section 20). A row says **what is
true of it today** (2026-11-21, the page deployed as the stack `shared-calendar-web`). "Not yet
looked at" in a row is a check at the deployed page that is an open item of `docs/RUNBOOK.md`
section 5.5.

| # | Point | Direction, where there is one | Blocks |
|---|---|---|---|
| O1 | **Hosting.** Static files on an S3 bucket behind CloudFront, in its own SAM template (`docs/FOLDER_STRUCTURE.md` section 7) | **Decided: a private bucket behind a CloudFront distribution**, stack `shared-calendar-web`, on the address AWS gives the distribution; deployed by `npm run deploy -w frontend`. Sections 13.1, 13.2 and 13.6. **Today:** built and deployed: the stack `shared-calendar-web` exists (created on 2026-11-21, six resources) and the page is in use at the address of its output `PageUrl`. The account may create a distribution: it did. Nothing of it is unproven: what the stack holds was read back after the deployment (`docs/RUNBOOK.md` section 5.5) | Nothing any more |
| O2 | **The CORS gap.** The API answers no cross-origin request (`docs/FRONTEND_SERVICES.md` section 10.3) | **Decided: one origin.** The distribution passes `/api/…` on to the API with the prefix removed, as the dev server does; the API gets no CORS configuration and the back end's template does not change. Section 13.3. **Today:** built and deployed: the deployed page calls the API at `/api/…` of its own address; the bundle's two addresses are whatever the build is given, so `frontend/src` did not change. The `Authorization` header arrives, and `GET`, `POST`, `PUT` and `DELETE` were seen to pass (2026-11-21, section 13.3). Not yet looked at: a `PATCH` and the routes of a move and of a cancel sent through the distribution, which the same rule passes on | Nothing any more |
| O3 | **The session across a reload.** In memory only: a reload means signing in again (`docs/FRONTEND_SERVICES.md` section 9.6) | `sessionStorage` is the candidate named there. It was not decided with O5: it is a decision of its own (section 13.8). **Today:** open. A reload shows the login (`docs/FRONTEND_WALK.md` check 255, against the local stack; the deployed page runs the same code, and a reload there is not yet looked at). The screens add to what a reload loses: the address is kept (the hash), but the week on show, the mode and the period of "My appointments", an appointment being moved and everything typed and not saved are in memory only | Nothing: the application works without it |
| O4 | **The bundle command and the dev server**, and with them where the configuration comes from and where the built files go | **Decided: esbuild**, two Node scripts. Sections 12.1 and 12.2 | Nothing any more |
| O5 | **The Content-Security-Policy of the hosting** | **Decided:** `default-src 'self'`, Cognito's address for the login, no frame, no `<base>`; sent by the distribution with three more headers; the dev server sends the same without Cognito's address. `zod`'s probe for `eval` stays reported and harmless. Section 13.4. **Today:** built and deployed: the distribution sends the policy and the three other headers with every answer, a file's and the API's alike (read with curl on 2026-11-21), and the login, the screens used that day and `RevokeToken` worked under it at the deployed page. The dev server sends `default-src 'self'; frame-ancestors 'none'; base-uri 'none'`; the login and the week were seen under it, with `zod`'s one report and no other (the whole walk ran under `default-src 'self'` alone, before). Not yet looked at: the console at the deployed page (`zod`'s one report and no other, under the distribution's policy) | Nothing any more |
| O6 | **The DOM emulation for the views' tests and the coverage of the views** | **Decided: `happy-dom`, and the views inside the 100 % line coverage** of `frontend/src`. Section 12.3 | Nothing any more |
| O7 | ~~**Logout.** Not designed in the services layer~~ **Closed** on 2026-11-21 (`docs/FRONTEND_DEPLOY_PLAN.md` step 71): designed and built, `docs/FRONTEND_SERVICES.md` section 20 | "Sign out" makes the page forget the person at once (the page-wide services back to their first state, the `SessionStore` cleared), then tells Cognito to revoke the refresh token (`RevokeToken`), giving up after 10 seconds; the person is signed out of the page whatever Cognito answers, and sees nothing about it. Section 13.7. **At the deployed page** (2026-11-21): a browser may make the call from the page's address, and the real Cognito answered it 200. **Not yet looked at:** a refresh with the revoked token refused by the real Cognito, and "Sign out" with the network off. Which error the real Cognito gives a refusal was not asked | Nothing |
| O8 | **The language of the interface** and where its texts are kept | **Decided: every language of the calendar**, English and Italian (`docs/MULTILANGUAGE_ARCHITECTURE.md`): the words in `frontend/src/texts/`, keys in `index.html`, the language chosen live. Section 12.4. **Today:** built and tested against the local stack, not deployed | Nothing any more |
| O9 | **The size of the bundle.** Of the 490 kB of `app.js` at plan step 60, 454 are `zod`, and 264 of those are its messages in other languages, which the interface never shows (section 12.1). **Today:** open. As deployed, `app.js` is 578,155 bytes as built and 121,188 as downloaded, compressed with Brotli (130,771 with gzip only; section 13.5); a first load of the page is about 131 kB. The shares were last measured at `docs/FRONTEND_VIEW_PLAN.md` step 69, on 575 kB (section 7.1): `zod` 454 kB of it, 79 %, and everything written for this front end (the services, the logic, the views) 87 kB | Slimming it means changing how `shared/` brings `zod` in (which entry of `zod` its schemas import, or what `shared/` exports to the browser): a change to `shared/`, which the back end uses too, so a decision of its own | Nothing: it did not block the deployment (section 11, decision 150) |
| O10 | **A domain of our own** for the page, in the place of `<id>.cloudfront.net` | None yet. A certificate for a CloudFront distribution must be made in `us-east-1`, where the organization's policy lets this account do nothing (`docs/AWS_ACCOUNTS.md`); so it starts with that policy, or with another account (`docs/NEW_ACCOUNT.md`). **Today:** open. The page's address is the one AWS gave the distribution, the stack's output `PageUrl`. No code, template, script or token holds it; it is written in `README.md` and in the record of `docs/RUNBOOK.md` section 5.5, for a person to read. So a later change costs a deployment, those two lines and telling the people | Nothing: the page works on the address AWS gives |

**Nothing stands between the front end and its use any more: the page is deployed.** O1, O2 and
O5 are decided (section 13), built and deployed (`docs/FRONTEND_DEPLOY_PLAN.md` steps 70 and 72);
O7 is closed (its step 71). That plan is done, with checks at the deployed page still owed:
a refresh with the revoked token refused by the real Cognito, a session renewed after its fifteen minutes,
"Sign out" with the network off, a reload and the console, and
the rest of the walk with the phone width (the open items of `docs/RUNBOOK.md` section 5.5). O3, O9
and O10 are open and block nothing: no view waits for any of them, and none of them needs a
view to change.

## 11. Decisions and assumptions

"Beyond" marks what goes further than the recommendation of `docs/FRONTEND_VIEW_OPTIONS.md` v2 or
than what the trial showed: these deserve the first look in a review.

| # | Decision or assumption | Why | Beyond |
|---|---|---|---|
| 1 | The views are plain HTML and CSS with one TypeScript module script | Maximum simplicity: nothing added to learn, ship or upgrade; nowhere for logic to hide in a view. `docs/FRONTEND_VIEW_OPTIONS.md` sections 5 and 6 | |
| 2 | `lit-html` alone is the fallback, per view, on the triggers of section 7 | The two mix in one page, so the step costs one view, not a rewrite | |
| 3 | The logic between services and views is a layer of its own, with no DOM (section 5) | Without a home it drifts into the views. In the trial it mattered more than the choice of view technology: with a week handed over ready to draw, the view held no rule | The recommendation proposed it as a direction (point H1); here it is a rule, with a folder |
| 4 | A view may use a service directly; the logic layer is not a mandatory wrapper (section 2) | The brief of the view layer allows a view to call the services; a pass-through layer would add code and no safety | Yes |
| 5 | No `style=` attribute and no inline style; computed positions are set as properties (section 3, rule 6) | Found in the trial: a strict policy refuses the attribute and allows the property | Yes: the recommendation spoke of scripts and handlers only |
| 6 | A view cleans up after itself when it is left (section 3, rule 9) | Found in the trial: the sections stay in the page; forgetting it shows one person's week to the next | Yes |
| 7 | New API services and logic objects for every session (section 6, point 4) | The result streams replay their last value; dropping the objects is simpler and safer than resetting each one | Yes: done so in the trial, not in the recommendation |
| 8 | A view receives the role, and the shell's header the address signed in with, never the `Session` (section 3, rule 11) | `docs/FRONTEND_SERVICES.md` section 2, rule 9: tokens live only in the `SessionStore` | Yes |
| 9 | Navigation is the URL's hash, read as a stream; no router library (section 6, point 6) | A few screens, one page; the back button and a reloadable address for free | Sketched in the recommendation, not tried: the trial had one screen per role |
| 10 | Every view has a DOM test against the real `index.html`, with fake services (section 8) | It is the answer to the selectors the compiler cannot check | Assumed in the recommendation, to be completed by O6. The trial had no automated test |
| 11 | Editing never happens inline in a redrawn list (section 3, rule 4) | A constraint on the screens, accepted for simplicity; lifting it for a view is a trigger for the fallback | |
| 12 | The folders of section 9: `src/logic/`, `src/views/`, `src/main.ts`, `index.html` and `style.css` in `frontend/` | Next to `src/services/`, one folder per layer; `index.html` where `docs/FOLDER_STRUCTURE.md` section 2 reserves it | Yes |
| 13 | Two lint rules, in place since the first view: no `innerHTML` and its relatives; no DOM in `logic/` and `services/` (section 9) | A rule that lint can check is not left to review | The second one, yes |
| 14 | The logic layer is inside the 100 % line coverage of `frontend/src` (section 5, rule 7) | It is where the rules of the screens are; it needs no DOM to be tested | Yes |
| 15 | esbuild bundles; two Node scripts, `build.mjs` and `dev.mjs`, and a third file, `bundle.mjs`, with the options they share (section 12.1) | Already a development dependency; no configuration file of a tool. The shared file keeps the dev server and the build from drifting apart (the target, the format, the constants) | The third file |
| 16 | The configuration is three constants, `API_URL`, `COGNITO_URL` and `CLIENT_ID`, put in by esbuild's `define` and read in `src/main.ts` only (section 12.1); a fourth, `SKIP_GLOBAL_SIGN_OUT`, by decision 181; a fifth and a sixth, `TEST_LANGUAGE` and `DEFAULT_LANGUAGE`, by `docs/MULTILANGUAGE_PLAN.md` decision D5 and finding F12 (amended in v32) | `docs/FRONTEND_SERVICES.md` section 2, rule 3: nothing below the entry file knows where a value comes from; nothing about a stack is in a committed file | |
| 17 | Under the dev server the two addresses have no host: `/api` and `/cognito/` (section 12.2) | The browser completes them with the origin the page came from, so the same bundle works on `localhost` and through a forwarded port of a Codespace, where the server cannot know its public name | Yes: "the dev server's own origin" was first meant as a full address |
| 18 | The dev server listens on `127.0.0.1` only, and answers `/favicon.ico` with an empty 204 (section 12.2) | It passes requests on to the local stack: not for the network. A 404 for the icon would be an error in the browser's console at every load | Yes |
| 19 | The views' tests run in a vitest project of their own, `views`, with `happy-dom`; the `unit` project stays in `node` (section 12.3) | A folder gets an environment through a project; the alternative vitest offers, a `@vitest-environment` comment, is per file and can be forgotten. In `node` a DOM global in a service or in the logic fails the test | |
| 20 | `src/main.ts` is the one file left out of the coverage, by name (section 12.3) | One statement, which needs the three constants only the bundle command defines; the browser check runs it | |
| 21 | ~~English only; the fixed texts are in `index.html`, the texts that depend on data in the logic layer (section 12.4)~~ No longer holds since v32: the page speaks every language of the calendar, its words in `frontend/src/texts/` and keys in `index.html` (section 12.4, decisions 217 to 222) | Decided with the plan. The shell holds the two role names | |
| 22 | "Now" is passed in: `WeekScreen` receives `now: () => Date`; nothing in `logic/` reads the clock (section 5.1) | A test fixes the moment without faking the clock, and the rule "no hidden input" holds for time as it does for the services | Yes |
| 23 | "Today", for the week to open on, is taken in `DEFAULT_TIME_ZONE`; no request for the settings before the first week (section 5.1) | The first week is loaded at once, and the week screen needs the `CalendarService` only. The price is the known limit around midnight for a calendar in another zone. `docs/FRONTEND_VIEW_PLAN.md` step 61 first said otherwise and was corrected | Yes |
| 24 | The UTC offset is derived in `logic/texts.ts` from `shared/`'s `localDateOf` and `localTimeOf`; no new helper in `shared/` (section 5.1) | `shared/` is not changed by the view layer's plan. It held for whole-hour and half-hour zones and both nights of the clock change | Yes |
| 25 | On a day whose offset changes every time carries its offset; two blocks of the same kind in the same place on the clock go side by side, by `lane` and `lanes` of the model (section 5.1) | `docs/SHARED_CALENDAR_SPEC.md` section 16.8 asks that the two be told apart. The model decides, the view applies a class. Blocks of different kinds are not moved apart: known, and rare (availability at night, on one night a year) | Yes |
| 26 | A type's colour is a number from its id, applied as one of six classes of the style sheet (section 5.1) | The same colour in every week with nothing stored, and no colour computed at run time, so no inline style | |
| 27 | A failure is shown by its `reason`, through `failureText`; the service's `message` never reaches the page, and an unknown reason gets one general sentence (section 5.1) | The message is a developer's text, and at times the server's own words. The login shows the same sentence for a wrong password and an unknown user | Yes |
| 28 | The screens are a table in `shell.ts`; `mountShell` takes it as an optional dependency (section 6) | A new screen is an entry. The dependency is there for the shell's test: with one screen in the real table, a change of screen and a forbidden address could not be tested otherwise | The optional dependency, yes |
| 29 | A wrong address is put right with `history.replaceState` (section 6) | No step added to the history, so the back button is not caught; it sends no `hashchange`, so the shell does not hear its own correction | Yes |
| 30 | The session's services and logic objects are created when the person enters, not when a screen is shown (section 6, point 4) | A screen left and found again keeps its state (the week it was on) within one session, and nothing outlives the session | Yes |
| 31 | The local seed books as `alice` herself, not as the Administrator for her (`frontend/scripts/seed-local.mjs`) | The server then offers and accepts only the slots the current settings allow, with no rule copied into a script. The types and the patterns are created as the Administrator | Yes |
| 32 | The reload after a write is the week screen's: it listens to `bookResult$` and `cancelResult$` and reloads at every result, a failure included (section 5.1) | `docs/SHARED_CALENDAR_SPEC.md` section 16.3: a failed write may have been applied, and after a refusal the week on screen is no longer true. In the logic layer it is tested without a DOM and cannot be forgotten by a second view | Yes: `docs/FRONTEND_SERVICES.md` section 18.6 shows the view doing it, on a success |
| 33 | The week is loaded again every time the page becomes visible; `WeekScreen` receives the stream, the shell builds it from `visibilitychange`; no timer, nothing pushed (sections 5.1 and 6) | `docs/FRONTEND_VIEW_PLAN.md` section 8, decision 11. The logic layer keeps no DOM, and the stream is handed over like "now" | Yes |
| 34 | A dialog shows a result only when it asked for it since it opened: a local "asked" of the view, beside what the dialog is about (section 4) | The state streams keep their last value; without it a failure of an earlier opening, or the result of a call left under way, would show in the next dialog | Yes |
| 35 | A slot and an appointment are buttons; a click only opens a dialog; one click on "Cancel appointment" cancels, with no second question (section 4) | Reachable by keyboard with nothing of our own. A cancelled slot is free again and can be booked again, so a confirmation would cost every cancellation a click to protect the rare slip | The second, yes |
| 36 | Whether "Cancel appointment" is offered, and the sentence under it, are decided in `logic/appointment.detail.ts` with "now" read when the dialog opens (section 5.1) | A rule and a comparison of times: not a view's (section 3, rule 1). The week's `generatedAt` may be hours old | Yes |
| 37 | The Administrator's custom times are each two native lists, an hour and a minute on the 5-minute step, the hours those the slot's window touches (decision 198); left as they are, the slot's own instants are sent (section 5.1) | Native controls, nothing typed that could be off the step. The slot's own instants name the repeated hour without ambiguity; a custom time in it is the earlier occurrence, and the lists of the night the clocks go forward hold the missing hour: known limits | Yes |
| 38 | A slot of the week model carries the instants of its window, made with `shared/`'s `effectiveWindows` (section 5.1) | The dialog needs the window for the custom times, and the view may not work it out. The model was to gain only the slot's instants, its day and its type's name: this is one field more | Yes |
| 39 | The list of users is asked for at every opening of the Administrator's book dialog and applied only while it is open; the picker is rebuilt when it arrives (section 4) | A user created meanwhile is there. It is the one redrawn region with a form control, accepted because it happens before anything can be chosen. If a later screen asks for the list while the dialog is open, this must be looked at again | Yes |
| 40 | The messages beside the User picker ("Loading the users…", "There is no User to book for.") come from `logic/booking.ts`, with whether "Book" may be pressed (`userChoice`), not from `index.html` (section 5.1) | One function says the names, the message and "ready" for each state of the list, and is tested without a DOM. It departs from section 12.4, which puts fixed texts in the page | Yes |
| 41 | The week view receives its dependencies as one object: the parts it uses of the `WeekScreen`, of the `AppointmentsService` and of the `UsersService`, and the role (section 4) | Three services' parts cannot be one `Pick<…>`. The role decides which part of the book dialog is shown (section 3, rule 11) | Yes |
| 42 | Both dialogs stay in `week.view.ts` in plan step 62; what a second screen shares is moved out when that screen comes (`docs/FRONTEND_VIEW_PLAN.md` step 64) | Nothing is shared yet. The view is 288 lines; 38 of them look nodes up, 16 of those for the two dialogs and their three streams: no condition of section 7 was met | |
| 43 | **How a change is made on the screen** (decided with the Product Owner, `docs/FRONTEND_VIEW_PLAN.md` section 8, decision 10): "Change" in the detail closes it and puts the week in a "choose the new time" state, shown by a banner with "Keep the appointment as it is"; the next free slot clicked is the new time, confirmed in a dialog that names the old time and the new one (sections 4 and 5.1) | The new time is chosen where times are shown, in the week, with the same click as a booking; nothing is changed before the confirmation, and giving up is one button that is always in sight | Yes |
| 44 | Which appointment is being moved is state of the `WeekScreen`, a field of `week$`, as a copy in words taken when "Change" was pressed (section 5.1) | State that outlives a dialog and a week is not a view's (section 3, rule 10); one stream for the week. The copy lets the banner name an appointment that the week on screen does not hold | Yes |
| 45 | A move ends at a successful change, at "Keep the appointment as it is" and at the end of the screen's subscription; no refusal ends it, whatever its reason (section 5.1) | One rule the person can predict, instead of a list of reasons that close the banner by themselves. After a refusal about the old appointment the next try is refused again, and the banner's button is the way out | Yes |
| 46 | While an appointment is being moved only free slots can be clicked: every appointment's button is disabled, from the state, in the view (section 4) | The appointment being moved cannot be cancelled, nor its note edited, half-way; disabled buttons are skipped by the keyboard too | Yes |
| 47 | The confirmation of a change is the book dialog in a second mode; the fixed texts of both modes are in `index.html` and are shown and hidden (section 4) | It asks for what a booking asks for, less the User: a third dialog would repeat the form, the times and their handlers. The script writes no fixed text (section 12.4) | Yes |
| 48 | In a change the note is always sent, as the confirmation's field holds it; the field opens with the old note (section 5.1) | What the person sees in the field is what the new appointment gets: untouched, edited or emptied. Leaving the key out when the field is untouched would need the view or the logic to compare notes, for the same result | Yes |
| 49 | Moving an appointment inside its own time needs a free slot of the same window to click; with none, the Administrator cancels and books again (section 5.1, known limit) | Nothing special was built for a rare case: the appointment's own block is not a place to click while it is being moved | Yes |
| 50 | Which of the three actions the detail offers is decided in `logic/appointment.detail.ts` with "now" read when the dialog opens; "Change" is offered exactly when "Cancel appointment" is, and one sentence speaks of both (section 5.1) | `docs/SHARED_CALENDAR_SPEC.md` R-CHG-01: a change passes the rules of a cancellation. The note has no notice (R-NOTE-01) and needs no words | Yes |
| 51 | `failureText` takes what was attempted as a second, optional argument; `invalid_request` has one sentence everywhere, which says to check what was entered (section 5.1) | The server answers a change that is too late with the cancellation's code. One table of sentences stays, with the exceptions beside it. An end not after the start gets no sentence of its own and no check in the logic layer (`docs/FRONTEND_SERVICES.md` section 8, decision 42) | Yes |
| 52 | The note, the banner and the confirmation stay in `week.view.ts` in plan step 63 (`docs/FRONTEND_VIEW_PLAN.md` step 64 moves what two screens share) | The view is 390 lines and listens to six streams; 55 of its lines look nodes up or copy a template, 29 of those for the dialogs and the banner. No condition of section 7 was met: no field in a redrawn region, the look-ups far shorter than the rest, and no helper that builds or updates nodes (`bookMode` shows and hides the fixed texts of the dialog's two modes) | |
| 53 | The appointment detail is one dialog of the frame and one file, `detail.view.ts`; the view of the screen on show mounts it and ends it; `mountDetail` returns `open` beside the subscription (section 4) | Two screens open the same dialog: one markup, one wiring, and nothing of it differs but what it is handed. Something must open it, so the mount function returns that too | Yes: the one mount function that does not return a `Subscription` alone |
| 54 | A view finds the frame's dialog through its own element's document (`root.ownerDocument`), by its id (section 4) | The shell's code that shows a screen stays as it is. The price: a view reaches one element outside its own | Yes |
| 55 | The list screen reads the settings at each `start()` for the calendar's time zone, before the first list; the week screen still opens without that request (section 5.1) | Decided with the Product Owner (`docs/FRONTEND_VIEW_PLAN.md` step 64). The list's answer names no zone and the list can be the first screen. Decision 23 stands for the week, with its limit | |
| 56 | The mode and the period are state of the `AppointmentsScreen` and last as long as the session; the zone and the list are forgotten when its subscription ends (section 5.1) | A screen left and found again is where it was left (decision 30), and what it shows is read again, not replayed: between two visits a change was perhaps made from the week | The second half, yes |
| 57 | Another mode or another period forgets the list on show; the same ones, loaded again, keep it meanwhile (section 5.1) | A list of upcoming appointments under "History" would be read as the history. The week keeps its last week under the next label because both are weeks; here the two lists are not the same thing | Yes |
| 58 | The period's own checks are in `logic/appointments.model.ts`, before any call, with the limit of `shared/`; the form has `novalidate` (sections 4 and 5.1) | A rule and date arithmetic: not a view's. The browser's own check would stop the form before the sentence could be shown, and says it in its own words | The `novalidate`, yes |
| 59 | The history opens on the 30 days that end today (section 5.1) | Decided with the Product Owner. Its consequence was seen in the browser check: an appointment cancelled today for a later date is not in it, and is found by choosing a period that reaches forward. Confirmed as it is at the review of step 64 | |
| 60 | "Change" from the list hands the appointment over to the `WeekScreen` (`handOver`), which takes it once, at its next `start()` or at once when started; leaving the week still ends the move (section 5.1) | Decided with the Product Owner. The new time is chosen in the week, with step 63's banner and confirmation and no second way to move. One thing crosses from a screen to another, through the logic layer, and step 63's rule (decision 45) holds without an exception | |
| 61 | The list's view is handed `showWeek` by its entry of the table of screens; the code that follows the address did not change (section 6) | A view knows no address (the table does). The change of address is followed like one made by a link | Yes |
| 62 | The detail's sentence says first what the appointment is (moved, cancelled, ended), for both roles; only for one still to end does it speak of changing and cancelling (section 5.1) | The history shows cancelled and ended appointments, for which "too late to change or cancel" was wrong. A changed case of step 63: a User's ended appointment now reads "This appointment has ended." | |
| 63 | A row carries what the appointment is twice: in words (`status`) and as one of four names (`kind`), which the view applies as a class (section 4) | The style sheet says what a cancelled row looks like; the view decides nothing | Yes |
| 64 | A date of the list has no year, like the dates of the week (section 5.1, known limit) | `texts.ts` was to grow only for a code without a sentence. At most 92 days are listed; across the end of a year the rows do not say which year | Yes |
| 65 | No condition of section 7 was met at plan step 64 | `week.view.ts` went from 390 to 313 lines, `detail.view.ts` is 137 and `appointments.view.ts` 117; the lines that look a node up or copy a template are 46, 10 and 19. No field in a redrawn region; no helper that builds or updates nodes (`rowFor` copies a template and fills it, as the week's blocks do); sharing the dialog needed a mount function and its dependencies, nothing more | |
| 66 | The fields of the settings are checked in `logic/settings.model.ts` before any call, with the ranges of `shared/`; the service's own check stays, and its message still never reaches the page (section 5.1) | `docs/FRONTEND_VIEW_PLAN.md` step 65 asks for the field to be named. The only text that names it otherwise is a developer's message (decision 27). The check is made twice, with one source for the numbers | Yes: `docs/FRONTEND_SERVICES.md` section 8, decision 42 leaves such checks to the service |
| 67 | A value is accepted when it is written with digits only, spaces aside, and is inside its range; a decimal point, an exponent and a sign are refused also when the value would be a whole number (section 5.1) | One rule a person can predict, and one sentence for every fault. The native field lets those texts through, so the rule is the logic's | Yes |
| 68 | A refusal is one sentence per field, naming it in the words of its label; every field in fault is said (section 5.1) | The person corrects everything in one go. The label is in the page and the name in the logic layer: said twice, and the view's test checks that they agree | The words said twice, yes |
| 69 | A field in fault is a `.field` with its sentence in `.refusal` (`role="alert"`) and `aria-invalid` on its input, all from the stream; the form has `novalidate` and the native limits are a convenience (section 4) | The pattern for the forms of the steps that follow: three things, set in one loop of the subscription, with nothing decided in the view | Yes |
| 70 | "No limit" is a checkbox beside the number field; an empty field is a field in fault, never "no limit" (section 5.1) | Decided with the Product Owner (`docs/FRONTEND_VIEW_PLAN.md` step 65): a field emptied by mistake must not remove the limit | |
| 71 | The form shows each range in words, the time zone read-only, and who saved last and when (section 5.1) | Decided with the Product Owner. All of it is in the server's answer | |
| 72 | Values typed and not saved are lost with no question, on a change of screen and on signing out (section 5.1) | Decided with the Product Owner: as a typed note is in the dialogs. Four small fields | |
| 73 | The settings are read again after every save; a success fills the form with the server's answer, a failure leaves what was typed, and the read that follows fills nothing (section 5.1) | Decided with the Product Owner. `docs/SHARED_CALENDAR_SPEC.md` section 16.3: a failed write may have been applied, and the line about the last save then says so, while the person keeps what they typed | |
| 74 | Two wordings decided at the reviews of steps 63 and 64: the book dialog's two lists of times are labelled "Start" and "End"; `appointment_limit_reached` after a change has its own sentence (sections 4 and 5.1) | "From" and "To" were also the words of the two lines above them in the confirmation. A change books nothing more, so "Cancel one to book another" did not say what to do | |
| 75 | The label of the limit says "per person", not "per User" (section 4) | The page's fixed texts are in the document also while they are hidden, and the shell's test of a second person signing in looks for the word "User", the first person's role, in the whole frame. **That reason ended with plan step 66**, whose screen is called "Users": the test now compares whole pages (decision 87). The label stays as it is | Yes |
| 76 | No condition of section 7 was met at plan step 65 | `settings.view.ts` is 110 lines, 16 of which look a node up. The fields are in a fixed form, not in a redrawn region; the refusals are shown and cleared by one loop of the subscription, not by a helper that builds or updates nodes | |
| 77 | ~~The password dialog has no "Copy" button; the password is plain text, to be selected and copied by hand, and the page never touches the clipboard (section 4)~~ No longer holds since v31: the dialog that showed a created user's password is gone, since the creation answers none (decision 209) | Decided with the Product Owner (`docs/FRONTEND_VIEW_PLAN.md` step 66). One click selects the whole password, through the style sheet (`user-select: all`), which touches no clipboard | The selection by one click, yes |
| 78 | ~~The password dialog is closed by its button only, "I have noted the password": `closedby="none"` on the dialog, and its `cancel` event refused (sections 4 and 8)~~ No longer holds since v31: the dialog that showed a created user's password is gone, since the creation answers none (decision 209) | Decided with the Product Owner: the password cannot be shown again and no route sets another, so a key pressed by mistake must not lose it. In Chromium a refused `cancel` alone gives way at the third Escape; the attribute holds. The other dialogs keep closing with Escape | |
| 79 | Deleting asks first, in a dialog with two buttons, "Keep" and "Delete user", which names the user and says that their future appointments will be cancelled and that this cannot be undone; nothing is typed to confirm (section 4) | Decided with the Product Owner. A deleted user cannot be brought back, unlike a cancelled slot (decision 35) | |
| 80 | A row of the users shows the username only; the creation date is not shown (section 5.1) | Decided with the Product Owner: the screen then needs no time zone and makes one request | |
| 81 | ~~The generated password goes from the service's own create state to one element of the page, through `textContent`, and out at the dialog's close and at the view's teardown; it never passes through the logic layer, whose screen reads a create's result through a type that does not name it (sections 4 and 5.1)~~ No longer holds since v31: the dialog that showed a created user's password is gone, since the creation answers none (decision 209) | `docs/FRONTEND_SERVICES.md` section 2, rule 6 and section 13.7. No state object, no fixture of the logic's tests and no log of a stream can then hold it. The price: the view listens to one stream of the service beside the screen's, and the stream's `created` is used by no view. Known limit: a create left under way when the screen is left shows its password to nobody | Yes |
| 82 | The username is checked in `logic/users.model.ts` with the shared `Username` schema, spaces around it removed and nothing else changed; its refusal and the hint under the field are the same sentence, written once, and the style sheet hides the hint while the refusal shows (sections 4 and 5.1) | Decision 66 again, for a text. The pattern and the lengths stay in `shared/`; the numbers are in the sentence's words only, and a test holds them to the schema | The hint hidden, yes |
| 83 | ~~When the password dialog opens the keyboard is on its heading, one Tab before the button (section 4)~~ No longer holds since v31: the dialog that showed a created user's password is gone, since the creation answers none (decision 209) | The brief of the step allowed either. A button with the keyboard on it is pressed by Enter and by the space bar: the same slip the Escape key was closed against | Yes |
| 84 | No dialog has a handler of the `close` event: what a dialog is about and its "asked" are replaced at the next opening, and the list of users is applied to the book dialog while `book.open` (sections 4 and 8) | Found in the browser check of step 66: the event can arrive after the dialog was opened again, and a handler that forgets then breaks the new opening. The delete dialog was built without one; the handlers of the detail and of the book dialog were removed at the review of the step, with a test of the late event for each of the three | Yes |
| 85 | A list of users that could not be read again is taken off the screen; users read again that are those on show keep the same rows object (section 5.1) | The week keeps its last week under a failure; a list with "Delete" buttons that may be old is better not offered. The same object keeps the keyboard on a row's button through the read after a refused delete and when the tab is shown again | Yes |
| 86 | "Delete user" calls the `UsersService` from the view; "Create user" goes through the `UsersScreen` (sections 4 and 5.1) | Section 2: a view may call a service, and the logic layer holds only what would otherwise end up in a view. A create has a check and words; a delete has none | |
| 87 | The shell's test of a second person compares the whole page, its source and what every field holds, with the page the same person finds when nobody was there before (section 8) | It relied on a word, "User", that the page's own fixed texts now hold. The comparison still catches a role, a name, a link, a row, a value, an attribute or an open dialog left by the first person, and anything a later screen leaves | Yes |
| 88 | No condition of section 7 was met at plan step 66 | `users.view.ts` is 172 lines and listens to three streams; 26 of its lines look a node up or copy a template. The one field is in a fixed form; the rows hold buttons only; `rowFor` copies a template and fills it, as the list's does; the two dialogs are filled by a few assignments each | |
| 89 | On the availability screen creating is a fixed form and changing is a dialog; a row holds buttons only: "Rename" or "Change", and "Delete" (section 4) | Decided with the Product Owner (`docs/FRONTEND_VIEW_PLAN.md` step 67). As "Create user" is; and editing is never inline in a redrawn list (decision 11) | |
| 90 | The list of the patterns shows every pattern the server returns, grouped by weekday; one whose validity has ended is marked "ended" and stays; no switch hides anything (section 5.1) | Decided with the Product Owner. A type used by any pattern, ended or not, cannot be deleted (`docs/SHARED_CALENDAR_SPEC.md` R-TYPE-03), so the Administrator must be able to see it and delete it | |
| 91 | "Change" is one call that replaces the pattern's fields; "from a date on" in two calls is not built (section 5.1) | Decided with the Product Owner. The Administrator sets "Valid until" on the old pattern and creates a new one, by hand; two calls of which the second can fail would need a design of their own | |
| 92 | A pattern's start and end are each two lists, an hour and a minute on the 5-minute step, the start 00:00 to 23:00 and the end chosen as an hour after it, up to 24:00 (decisions 195, 201 and 202); its two dates are native date fields (section 4) | Decided with the Product Owner. As the book dialog's "Start" and "End" (decision 37): nothing off the step can be chosen; an end not after the start is the logic layer's refusal | |
| 93 | Three new files in the logic layer: `availability.model.ts`, pure, for the types and the patterns; `conflicts.ts`, pure, for the conflicts list; `availability.screen.ts`, the class (section 5.1) | The pattern of the users (a model and a screen). The conflicts are apart because `docs/FRONTEND_VIEW_PLAN.md` step 68 uses them for an override and a window, and they are about appointments, not about a pattern | Yes |
| 94 | A type's name is checked in `logic/availability.model.ts` with the shared `TypeName` schema; its refusal and the hint under the field are one sentence, whose number is `CALENDAR_LIMITS.typeNameLength`; a name that exists and the limit of types are the server's to say (section 5.1) | Decision 82 again. The sentence also says "with no tab in it": the schema refuses a control character inside a name, and a tab is the one a person can paste into a text field; without the words a pasted name of ten characters would be told that it must have 1 to 40 | The words about the tab, yes |
| 95 | A pattern's fields are checked in `logic/availability.model.ts`: two comparisons of texts written alike (the two times, the two dates) and the shared `LocalDate` schema; `PatternBody` has the last word through the service, and the model's tests hold the two together (section 5.1) | Decisions 66 and 68: the field is named, in the words of its label, and every field in fault is said. The schema's own cross-field checks are not relied on for that: whether they run when another field is also in fault is the schema library's to decide | Yes |
| 96 | The availability screen reads the settings, the types and the patterns at once; the list of patterns needs the zone and the patterns; each list fails and is tried again by itself (section 5.1) | Decision 55 again, for the calendar's "today" and the dates of a conflict. Nothing waits for the settings but the patterns' list: the three requests leave together | |
| 97 | A read of the types that fails takes their rows off the screen and keeps the types as last read for the choices of the pattern forms and the names in the patterns' rows; a pattern whose type the types do not hold shows "Unknown type" (section 5.1) | Decision 85 for the rows, which have "Delete" buttons. The choices are another matter: emptied behind an open dialog they would take its type away, and the server refuses a type that is gone anyway | Yes |
| 98 | The outcome of each of the four writes that have a check is one object of the stream, with `about`, the id it was asked for; a dialog shows it only when it asked since it opened and the outcome is about what the dialog is about; while a write of a kind is under way another of that kind is not taken (sections 4 and 5.1) | Decision 34 was enough while the outcome came from a service's state, which only a call changes. Here a refusal by the check changes the outcome with no call, so a call left under way by an earlier opening could answer into a later one: the id and the rule of one write at a time close that. It departs from the users screen, where a second create goes to the service, which keeps the last | Yes |
| 99 | The two deletes are called by the view on their services; the appointments in the way of a pattern's deletion are made ready to draw by `AvailabilityScreen.conflicts(…)` (sections 4 and 5.1) | Decision 86: a write with nothing to check. The view has no time zone and may do no date arithmetic, so it asks the logic object, as the week view asks for a detail | Yes |
| 100 | One dialog confirms the deletion of a type or of a pattern; its fixed words name neither ("Confirm the deletion", "Keep", "Delete"), and the question says what is deleted (section 4) | `docs/FRONTEND_VIEW_PLAN.md` step 68 adds two more deletions to the screen: with one dialog each is a question and a call. The price: the heading and the button do not say "type" or "pattern"; the question does, in its first words | Yes |
| 101 | The conflicts list is one markup in three places, one template for a row, one function of the logic layer and one local function of the view; it stands under the failure's own sentence with a sentence that counts it; nothing can be done to an appointment from it (sections 4 and 5.1) | `docs/SHARED_CALENDAR_SPEC.md` section 16.8 asks for the list. Cancelling from there would be a second way to cancel, with its own failures, inside a dialog that is about something else: the Administrator goes to the week | The count as a second sentence, yes |
| 102 | The form that creates a pattern starts with no type chosen; a list of types that arrives leaves what is chosen; a chosen type that is gone leaves none chosen, which the check refuses (section 4) | A native list always has its first choice chosen unless told otherwise: the first type would be the pattern's type by accident, and a type that is gone would silently become another | Yes |
| 103 | After a create that succeeded the form that creates a pattern goes back to its starting values; "Valid from" starts on today, the calendar's (section 5.1) | Asked by the brief of the step. Known cost: five patterns of one type for five weekdays are five times the type and the hours chosen again; copying a pattern and several weekdays in one create are not built | |
| 104 | `failureText` takes `'type'` and `'pattern'` as what was attempted, for `limit_reached`; with nothing said the sentence names no number (section 5.1) | Decision 51's second argument, extended rather than a second way. The numbers are `CALENDAR_LIMITS`' | |
| 105 | `texts.ts` gains `longDateText`, a date with its whole month and its year; a pattern's validity uses it, a conflict's date stays without a year (section 5.1) | A pattern may be valid for years; an appointment in the way has not ended and is within the booking horizon, a year at most, so its date is not ambiguous (decision 64) | Yes |
| 106 | A pattern's hours are written "09:00 – 13:00", with spaces around the dash; an appointment's time stays "09:00–10:00" (`rangeText`), also in the conflicts list of the same screen (section 5.1) | The first are two local times of a rule, written as the brief of the step has them; the second is the time of an appointment, as the week and the list write it. Two forms, on purpose (settled at `docs/FRONTEND_VIEW_PLAN.md` step 69) | Yes |
| 107 | No condition of section 7 was met at plan step 67; one came close | `availability.view.ts` is 282 lines (the week's is 312) and listens to three streams; 36 of its lines look a node up or copy a template. No field is in a redrawn region: the rows hold buttons, and the choices of a fixed list are rebuilt, as in the book dialog (decision 39). **What came close**: four forms of one shape gave the view local functions that set values and texts of elements found once (`fill`, `say`, `showConflicts`, `choices`), where the settings had one loop in its subscription. None builds a node or decides anything; they are the same few assignments for four forms instead of written four times. If step 68's per-date editor needs rows of fields that come and go, that is the first condition of section 7, and the step must stop there | |
| 108 | The availability is a fifth entry of the table of screens, with its two services and its logic object in `sessionObjects`; the code that reads the address, fills the navigation and switches between screens did not change (section 6) | Decision 28, for the fifth time | |
| 109 | A single date is chosen on the availability screen: a third part, "A single date", with a native date field and "Show"; no new address and no new link (section 4) | Decided with the Product Owner (`docs/FRONTEND_VIEW_PLAN.md` step 68) | |
| 110 | "This day only" is a list of windows put together on the page, then one save: a row has "Remove" and nothing else, a fixed form adds a window, "Save this day" sends the whole list, "Discard" drops it (sections 4 and 5.1) | Decided with the Product Owner. An override is a list sent whole (`docs/SHARED_CALENDAR_SPEC.md` R-OVR-02), and a row with a field of its own would be the first condition of section 7 (decision 107) | |
| 111 | "Not available on this day" is a button of its own, which asks first and then sends the day's own windows as none; the extra windows stay, and the question says so (sections 4 and 5.1) | Decided with the Product Owner. `docs/SHARED_CALENDAR_SPEC.md` R-OVR-01 and R-OVR-03 | |
| 112 | An extra window is created and deleted, not edited; "edit" as two calls is not built (section 5.1) | Decided with the Product Owner. `docs/SHARED_CALENDAR_SPEC.md` R-ONE-02 allows it and does not ask for it; two calls of which the second can fail need a design of their own (decision 91) | |
| 113 | A date before today, the calendar's, is refused under the date field with no read; while the calendar's time zone is not known "Show" is refused with the failure of the read of the settings (section 5.1) | Decided with the Product Owner. `docs/SHARED_CALENDAR_SPEC.md` R-AV-02: a past date cannot be changed, and the week shows what it had. Without the zone "today" is not known | |
| 114 | Two windows of "this day only" that overlap are refused by the page at "Add", under "Start" and "End"; windows that touch are accepted; nothing but the list's own windows is compared (section 5.1) | Decided with the Product Owner. `docs/SHARED_CALENDAR_SPEC.md` R-AV-01, through `shared/`'s `overlaps`. The extra windows of the day are the server's to compare, at the save | |
| 115 | While the list of "this day only" is open "Show" is refused, for any date; leaving the screen and signing out drop the list with no question (section 5.1) | Decided with the Product Owner. A list can hold several steps of work and is not lost by a slip; what is typed and not saved is lost on leaving, as everywhere (decision 72) | |
| 116 | The dialog that confirms has neutral words for everything it confirms: "Please confirm", "Keep", "Confirm"; the question says what will happen (section 4) | Decided with the Product Owner. It replaces the words of decision 100: "not available" deletes nothing, so "Confirm the deletion" and "Delete" no longer fitted. A row's own button keeps saying "Delete" | |
| 117 | The logic of a single date is a second object, `DateScreen`, with its own stream; the `AvailabilityScreen` gained one output, `known$` (the zone, why it is not known, the types, the patterns), and nothing else (section 5.1) | Decided with the Product Owner. The first object's state, stream and tests did not change; each of the screen's two views listens to one object | |
| 118 | A session has a second `CalendarService`, for the part about a single date (section 6) | One pair of streams and one pending call per service, and `reload()` runs the last range again: a single date asked of the week's service would be the week's next reload | Yes |
| 119 | The day as it is now is read from `GET /calendar` for that date alone; the day as the weekly patterns give it is computed from the patterns known, with `shared/`'s `definedWindows`; "this day only" starts from the windows of the view that are not extra ones (section 5.1) | No route lists the overrides or the one-off windows. No rule is written twice. Starting from the view gives one path for a day with and without its own windows, and what the list starts from is what the server has. Known limit: the night the clocks go forward | The third, yes |
| 120 | All five writes on a date go through the `DateScreen`, the three the dialog confirms included; the dialog shows its outcome from the object's stream, by what it is about (sections 4 and 5.1) | It departs from decision 99. The date is the object's state; "not available" and the save are one call with one result stream; the appointments in the way need the zone | Yes |
| 121 | While the list of "this day only" is open the day's three buttons are not offered, and "not available" and the way back are not taken (sections 4 and 5.1) | The brief of the step offered two of them on every date shown. With a list open, "This day only…" pressed again could only restart it or do nothing, and "not available" would leave a list that no longer starts from the day | Yes |
| 122 | What the screen's two views share is one file, `availability.parts.ts`: the look-up of a form whose fields are checked (`held`, `fill`, `say`), `choices`, `showConflicts`, `copy`, and `mountConfirm`, the dialog, mounted by the entry of the table of screens and handed to both views (sections 4 and 6) | The second view needed the functions the first had as local ones; moved as they were, instead of written twice. The dialog is one element with one button: two mounts would overwrite each other's handlers, so it is mounted once, and an opening is told only by the view that made it | Yes |
| 123 | Both forms that add a window go back to 09:00 to 10:00 with no type chosen after an add that was accepted; the sentence of an overlap is said once, under "Start", and "End" is marked in fault with no sentence of its own (sections 4 and 5.1; decision 129) | Decisions 102 and 103 again. The overlap is of the two fields together. It first stood under both, the same words twice, which a screen reader heard twice; settled at `docs/FRONTEND_VIEW_PLAN.md` step 69 | |
| 124 | On the page a date override is "its own windows" and "this day only", a one-off window "an extra window" (section 4) | The words of the Product Owner's brief for the buttons; "override" and "one-off" are the API's words | Yes |
| 125 | `failureText` gains `date_in_past`, `override_not_found` and `window_not_found`, and two things that can be attempted: `'window'`, for `limit_reached`, and `'patterns-back'`, for `availability_overlap` (section 5.1) | Decision 104 again. The second was not asked by the brief of the step: the general sentence ends with "Choose other hours.", and the way back to the weekly patterns chooses none | The second, yes |
| 126 | A write of a date answered `type_not_found` does not read the types again (section 5.1, known limit) | The `DateScreen` reads nothing the `AvailabilityScreen` reads (decision 117). The person reads "This type no longer exists."; the choices follow the next write to a type or a pattern, or the page shown again | Yes |
| 127 | No condition of section 7 was met at plan step 68; the third came closer | `date.view.ts` is 174 lines and listens to one stream, with 18 lines that look a node up or copy a template; `availability.view.ts` went from 282 to 213 (23 such lines); `index.html` is 601 lines. **First condition**: not met. No row holds a field: the windows of "this day only" are rows with one button, added through a fixed form (decision 110). **Second**: not met. **Third, what came closer**: the functions that decision 107 named as local to one view (`fill`, `say`, `showConflicts`, `choices`) are now a file of 158 lines that two views import, with the look-up of a form and the dialog that confirms beside them. None decides anything or builds a node other than a copy of a template filled with `textContent`, and nothing was added to what they do; but it is a small set of view helpers of our own, for one screen, which section 3, rule 12 allows only as "two small helpers". The verdict is in section 7.2 | |
| 128 | The availability stays one entry of the table of screens, whose `show` mounts two views and starts two logic objects; the code that reads the address, fills the navigation and switches between screens did not change (section 6) | Decision 28 again: the entry is where a screen says how it is shown | |
| 129 | A field can be in fault with no words of its own: the logic layer names it in `refusals` with an empty sentence (`IN_FAULT_TOO`, in `date.model.ts`), `say` marks it and writes nothing under it. The one use is "End" in an overlap among the windows of "this day only", whose sentence stands once, under "Start" (sections 4 and 5.1) | Settled before `docs/FRONTEND_VIEW_PLAN.md` step 69. It is the smallest change: the type of `refusals` did not change, and `say` already marked a field for any sentence, the empty one included, so no line of a view changed; the style sheet already hides an empty refusal. A second map of "fields in fault" beside `refusals` was the alternative, for one case | |
| 130 | The walk is a document of its own, `docs/FRONTEND_WALK.md`: one numbered list of checks a person can do by hand, made from the browser checks of plan steps 60 to 68. It is not a source of truth. The files of `frontend/tests/walk/` walk it in a headless browser, one test a check, by `npm run walk -w frontend` (Playwright, a development dependency of the front end alone; section 8); it is no part of `verify` or of the deploy gate | Settled before step 69 with no tool in the repository (`docs/FRONTEND_VIEW_PLAN.md` section 8, decision 6): the list was what was kept, and the script was written again at each release. `docs/WALK_PLAN.md` reversed that: the script written again cost most of a release's local work and proved less than the list said | |
| 131 | A slot and an appointment of the week are named for a screen reader with their day before their own words (`aria-label`, set by the view from the day's label and the button's text) | Found at step 69, reading the page without a mouse: the day of a button is the column it stands in, which a screen reader does not say when the button is reached by Tab. The view joins two texts the logic layer made; nothing is decided there | Yes |
| 132 | The two dialogs that ask before an action are described by their question (`aria-describedby`); each "Try again" says what it reads again (`aria-label`, fixed in the page: there are five, three of them on one screen) | Found at step 69. A screen reader said "Please confirm, Keep" and not what was to be confirmed. Markup only | Yes |
| 133 | The message beside the User picker of the book dialog keeps `role="status"`, although it can hold a failure (the list of Users could not be read) | It also holds "Loading the users…" at every opening; as an alert that would interrupt the dialog's own name each time. A failure there is said when the reader is free, and "Book" stays disabled meanwhile. Every other place of a failure or a refusal is an alert: `page.test.ts` holds the list | Yes |
| 134 | No focus management of our own: where the keyboard is after each close of each dialog is what the browser does, written down in one table (section 8). Where it ends on nothing, the next Tab continues from where the element was | The platform before anything of our own (section 3, rule 12). In every case found the next Tab reaches the next sensible thing; moving the focus by script would be state the views do not have today, in ten files | |
| 135 | The verdict on the fallback was written as a proposal (section 7.2) and taken at the review (decision 137): no condition of section 7 called for `lit-html`; `availability.parts.ts` meets the third condition by its letter and not by its reason; rule 12 should be reworded to allow what was built. Nothing was added or rewritten for it | Settled before step 69 that the verdict is proposed here and taken at the review, and that whatever it is, a view that should move is a step of its own | |
| 136 | The trial's code, `prototypes/`, is deleted. Of its page on the loading sequence, three things that were still true of `frontend/` and said nowhere are in this document: why nothing shows before the script decides (section 3, rule 2), the handlers of a view that was left (section 4), and the sequence from "Sign in" to the first week, as a numbered list (section 6). Its diagram was not kept | `docs/FRONTEND_VIEW_PLAN.md` step 69. The rest of that page described the trial's own files, or said what sections 4, 6 and 12 already say (the selectors as the contract, `hidden` as the switch, a module script being deferred, the dev server and what it answers). The one diagram, from the request of the page to the login form, says nothing that the last paragraphs of section 6 do not | |
| 137 | Section 3, rule 12 and the third condition of section 7 are reworded: the views of one screen may share a file of helpers that find elements once, set their values, texts and attributes, and fill copies of a `<template>` with `textContent`; such a helper never decides what is shown, never makes an element other than by copying a template, and keeps no state beyond rule 10's. The fallback is for the day a helper would compare the page with what it should be, or make markup from data without a template | Decided at the review of `docs/FRONTEND_VIEW_PLAN.md` step 69, as section 7.2 proposed. `availability.parts.ts` met the old words by their letter and not by their reason; changing the code to fit them meant some 60 lines written twice, or a move to `lit-html` that would replace about 25 lines. The bound is the review's to hold: no lint rule can | Yes |
| 138 | The page is hosted as static files in a private S3 bucket behind a CloudFront distribution, in a stack of its own, `shared-calendar-web` (section 13.2). Deployed on 2026-11-21 | `docs/FOLDER_STRUCTURE.md` section 7 fixed it in principle. HTTPS with nothing to run, patch or pay for at this size; a release of the page never changes the back end's stack | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 139 | One origin: the distribution passes `/api/…` on to the API, the prefix removed by a CloudFront Function; no CORS configuration on the API (section 13.3). Confirmed at the first deployment: the page's signed-in calls were answered through the distribution | The deployed page then calls the API exactly as the local one does, the back end's template does not change, and the Content-Security-Policy needs no API address. The other way (a `CorsConfiguration` naming the page's origin) would make each stack need a value of the other | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 140 | The login and the refresh go to Cognito directly, not through the distribution. Seen at the first deployment for the login and for `RevokeToken`; a renewal at the deployed page is not yet looked at (`docs/RUNBOOK.md` section 5.5) | Cognito answers a browser from any origin already. Passing it through would be a second rule to keep right, for a password to cross one service more. It costs one address in the Content-Security-Policy | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 141 | The distribution replaces no failure with `index.html` and keeps no failure of the API (section 13.3, rules 2 and 3). Corrected at `docs/FRONTEND_DEPLOY_PLAN.md` step 70: nothing is set for it, the cache policy `CachingDisabled` is enough (decision 154) | The navigation is the hash, so no path but `/` needs the page; and a failure kept for ten seconds could be one person's refusal given to another, since the cache's key names no header | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 142 | The bucket's policy names the four objects, not `…/*` (section 13.2). Read back from the bucket after the first deployment: one statement, the four objects | The hard rule of `CLAUDE.md` (no wildcard resource) holds for the bucket too, and it can: the build writes four files with fixed names. A fifth file is a change to the template, on purpose | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 143 | The address is the one AWS gives the distribution; no domain of our own (open point O10) | It works today and needs no certificate. A certificate for CloudFront must be made in `us-east-1`, which the organization's policy blocks for this account | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 144 | The Content-Security-Policy of section 13.4; `frame-ancestors 'none'` and `base-uri 'none'` beside what the dev server sent until now; the dev server sends the same words without Cognito's address. The four headers were read word for word at the deployed page; its console is not yet looked at (`docs/RUNBOOK.md` section 5.5) | The walk then runs locally under what the deployed page gets. The two additions cost nothing: the page is shown in no frame and has no `<base>` | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 145 | Every file is uploaded with `Cache-Control: no-cache`; the names stay fixed; the deploy command invalidates `/*` (section 13.5). Seen at the deployed page: `no-cache` on the four files, and "not changed" (304) to a second question | A name with a hash in it would mean rewriting `index.html` at build time, which is copied as it is and tested as it is. Three small files asked again at each load is a price nobody notices | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 146 | The source map is uploaded with the three files | The repository is public, so the map tells nothing new, and a failure in a person's console can then be read | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 147 | `npm run deploy -w frontend` stands behind the back end's gate (`backend/.verify-ok`), runs the front end's own `verify` itself, and the gate's check becomes one file both deploy scripts use (section 13.6, point 1). Since `docs/FRONTEND_DEPLOY_PLAN.md` step 70 that `verify` ends with `sam validate --lint` of the hosting's template (decision 157) | The gate's promise is "what is deployed is a committed, checked state of the repository" (`docs/FOLDER_STRUCTURE.md` section 4.5), and there is one history. The stamp is written before the front end's checks run, so it does not prove them; they need no Docker and take a minute | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 148 | The deploy command reads `ApiUrl` and `UserPoolClientId` from the back end's stack, and `DefaultLanguage` (amended in v32) and builds with them; nothing of a deployment is in a committed file (section 13.6, points 2 and 5) | `docs/FOLDER_STRUCTURE.md` section 7; the repository is public. It also fixes the order: the back end first | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 149 | The deploy command ends with four checks made with curl and no credentials; the signed-in call is proven by the walk's first login (section 13.6, point 8). At the first deployment the four checks passed, twice, and the Administrator's sign-in at the page was that proof | A script that signs in would need a password. The four checks prove the bucket, the headers, the rule for `/api/*`, the function and that a failure of the API arrives as the API sent it | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 150 | The size of the bundle (O9) does not block the first deployment. It did not: `app.js` is downloaded as 121 kB, with Brotli (section 13.5) | It is sent compressed: 128 kB, once per load of the page, answered "not changed" afterwards. Slimming it is a change to `shared/`, which the back end uses too: a decision of its own, and not one to take in a hurry before a release | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 151 | No root `deploy` script that runs both deployments; the order is a procedure of `docs/RUNBOOK.md` | The back end's deploy takes arguments of its own and asks to confirm a change set; the page is released alone more often than with the API | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 152 | "Sign out" signs the person out of the page at once and then tells Cognito to revoke the refresh token; what Cognito answers, or that it does not answer, changes nothing of the sign-out (section 13.7). ~~Version 13: "revokes the refresh token and signs the person out of the page whatever Cognito answered", in that order~~. At the deployed page the revocation was answered 200; that the real Cognito then refuses a refresh with the revoked token is not yet looked at (`docs/RUNBOOK.md` section 5.5) | A failed revocation must not keep someone signed in on a shared computer, and neither must a slow one: with the old order a dead network kept the person's frame on screen for as long as the request lasted. The access token's last minutes are the limit already accepted for a deleted user (`docs/ARCHITECTURE.md` section 7.3) | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`; the order decided with the user before the design of step 71 (`docs/FRONTEND_SERVICES.md` section 8, decision 47) |
| 153 | No logs of the distribution, no firewall, no second environment, no pipeline (section 13.8). ~~The API's access log shows CloudFront's address for the page's calls~~ **Corrected at the first deployment (2026-11-21):** the log shows the caller's own address for a call made through the page (section 13.3) | Each is a cost or a thing to keep for a question nobody has asked yet. The table of section 13.8 says when each would come | Yes: decided with brief `prompts/08-frontend-deploy/93-deploy-frontend.md`, for review |
| 154 | The distribution has no `CustomErrorResponses` at all. Version 13 of this document asked for one entry per status CloudFront keeps, with the time at zero | AWS's page on the failures CloudFront keeps says: "If you're using the CachingDisabled managed cache policy, CloudFront won't cache these status codes or custom error pages." The entries would have done nothing on `/api/*`, and they belong to the whole distribution, so their one effect would have been on the files' rule. The page also says which failures are kept where caching is on: 404, 414 and 500 to 504 always, 400, 403 and 405 only when the origin says for how long, 401 never. Proven at the first deployment (2026-11-21) by a 404 asked twice, which the API answered twice (section 13.3, rule 3) | Yes: found at `docs/FRONTEND_DEPLOY_PLAN.md` step 70, taken before the template was written |
| 155 | `frontend/template.yaml` has no `Transform` line: it is plain CloudFormation, which `sam validate` and `sam deploy` read as it is. `frontend/samconfig.toml` names no bucket for artifacts (`resolve_s3`) and no `capabilities`, and sets `fail_on_empty_changeset = false` | Nothing in it is one of SAM's short forms. SAM CLI sends a template with nothing to package and under 51,200 bytes as it is (read in the source of SAM CLI 1.171.0, `samcli/commands/deploy/deploy_context.py`; confirmed at the first deployment: `Deployment s3 bucket : None`, the template accepted), so no managed bucket is created for it; it creates no role. A release of the page that changes no resource must go on to the upload, as the second deployment did | |
| 156 | The deploy command takes one argument, `--dry-run`, and refuses any other; it passes the stack's name, the region and the template to `sam deploy` itself. After a build it refuses to upload a bundle that holds `localhost` or lacks Cognito's address. The third and fourth checks ask for the API's exact answers: 401 `{"message":"Unauthorized"}` and 404 `{"message":"Not Found"}`, as JSON | The back end's deploy hands its arguments to `sam deploy` because its first deployment needs a parameter; this one reads its only parameter itself, so an argument could only point it somewhere else. The two answers were read from the API's own address on 2026-11-21, without credentials | |
| 157 | `npm run verify -w frontend` runs `sam validate --lint` on the template, last, and so needs the SAM CLI; without it the last step fails and says that `sam` is not found. It does not go through `backend/scripts/check-sam.sh` | The root `verify` already needs the SAM CLI for the back end, and a template that lint refuses must not reach a deployment. The minimum version of `check-sam.sh` is about `sam build` in a monorepo (`docs/FOLDER_STRUCTURE.md` section 4.3), which this template never needs. The price: a machine with node alone can no longer run the front end's whole `verify`; `typecheck`, `lint` and `test:unit` still run there one by one | |
| 158 | The header `Strict-Transport-Security` names no sub-domain and asks for no preload; the bucket has `ObjectOwnership: BucketOwnerEnforced`; the resources that need a name carry the stack's (`shared-calendar-web-bucket`, `-strip-api-prefix`, `-headers`) | The address is `<id>.cloudfront.net`, which has no sub-domain of ours. The ownership setting turns the per-object permission lists off, so the bucket's policy is the only grant; it is S3's default for a new bucket, written down. The names must be free in the account | |
| 159 | The assistant is a panel at the bottom of every screen once a person is signed in, not a screen: no address, no navigation entry, none at the login. Collapsed it is one bar (the heading "Assistant", the field, "Send") fixed to the bottom of the window; open it grows upward to about half the window, most of it on a phone, and the screen behind stays in use. It opens when the field takes the keyboard, when the heading is pressed and when a message is sent; "Close" and Escape collapse it. Open or collapsed is kept across screens and nowhere in the browser. The conversation is asked of the server at the first opening (section 6.1) | The Product Owner's choice at `docs/CONVERSATIONAL_PLAN.md` step c12: the person asks while looking at the calendar and sees it change | Beyond |
| 160 | The line "This conversation is processed by Anthropic's Claude." is under the heading of the open panel, a fixed text of the page in the language in use (`assistant.processed`; amended in v32) | The Product Owner's choice at `docs/CONVERSATIONAL_PLAN.md` step c12 (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 10.2) |  |
| 161 | A proposal is shown once, in place, under the last message: the server's question, each action's sentence, two buttons with the server's labels, out of use while a call is away. Once settled the same block has no buttons and each action its outcome: "Done"; "Not done." with the page's sentence for the action's error code; or that it is not known whether it was done. A declined proposal is gone, and the block goes when a reply carries none | The Product Owner's choice at `docs/CONVERSATIONAL_PLAN.md` step c12. The contract carries an error code for a refused action, not a sentence, so the words are those `failureText` has for that code on every other screen |  |
| 162 | While the assistant works the field stays writable and keeps what was typed; "Send" is out of use and Enter sends nothing until the exchange ends; nothing is queued. The progress line shows the server's `activity`, "…" when there is none. While a proposal waits the field is in use, and a message drops the proposal | The Product Owner's choice at `docs/CONVERSATIONAL_PLAN.md` step c12 |  |
| 163 | The loop is the logic's: `continue` while a reply says `working`, at most `ASSISTANT_LIMITS.modelRequestsPerMessage` times per message, then a sentence that the assistant could not finish. No `continue` after a failure | The Product Owner's choice at `docs/CONVERSATIONAL_PLAN.md` step c12 |  |
| 164 | A failure is one line under the conversation, a `role="alert"`, and the text stays in the field when its message was not taken. The three codes of `docs/CONVERSATIONAL_ARCHITECTURE.md` section 6.1 use `shared/`'s sentence in the conversation's language, else the page's (amended in v32, decision 222); the day's limit or `remainingToday` 0 puts "Send" out of use until the page is loaded again; `conversation_full` until "New conversation"; the other reasons have the page's sentences, in the language in use (amended in v32); after `assistant_busy`, `proposal_not_found` and `nothing_to_continue` the conversation is read again, once | The Product Owner's choice at `docs/CONVERSATIONAL_PLAN.md` step c12. The line is marked by a bar at its side and not written in red: the calendar is not in fault |  |
| 165 | "N messages left today" is a small line by the field, from `remainingToday` | The Product Owner's choice at `docs/CONVERSATIONAL_PLAN.md` step c12 |  |
| 166 | "New conversation" does not ask first. It is out of use while there is no conversation and while a call is away. After it the panel is empty, still open, the keyboard in the field | The Product Owner's choice at `docs/CONVERSATIONAL_PLAN.md` step c12 |  |
| 167 | After a change (a reply whose proposal has an action `done`) the logic tells the screens to load again through `changed$`, which the shell merges into the stream the screens already load again on; the settings screen, which has none, is started afresh | The Product Owner's choice at `docs/CONVERSATIONAL_PLAN.md` step c12; the mechanism is section 6.1's. No screen was changed |  |
| 168 | The page's dialogs come first: while one is open the panel cannot be used and loses nothing | The Product Owner's choice at `docs/CONVERSATIONAL_PLAN.md` step c12. It is what a modal `<dialog>` does to the rest of the page; nothing was written |  |
| 169 | Beyond the Product Owner's choices, found while building: after a confirmation that got `503 assistant_unavailable` or `assistant_budget_reached` the conversation is read once, without a `continue`, to show each outcome; after a confirmation answered `assistant_busy` the screens load again, since the changes were made; the read after `assistant_busy`, `proposal_not_found` or `nothing_to_continue` continues a conversation found `working`, once in an exchange | `docs/CONVERSATIONAL_ARCHITECTURE.md` sections 6 and 6.1 say what the server did in each case; without these the page would show a calendar or a proposal that is no longer true | Beyond |
| 170 | A message refused as busy whose text the server already holds as the person's last counts as taken, and the field is emptied; "Send" is out of use until the conversation was first read; a first read that failed is tried again at the next opening; a text of spaces only sends nothing | A message that got one of the two `503` answers is saved by the server; sent again it is refused as busy, read back and answered. The others keep the panel from sending before it knows the conversation | Beyond |
| 171 | The view gives the keyboard back to where it was before the panel when the panel collapses, and puts it in the field after an action | The panel is not a dialog, so the browser does nothing for it (decision 134 stands for the dialogs). Found in the browser: the keyboard must be read before the buttons are hidden | Beyond |
| 172 | After a message that got one of the two `503` answers the conversation is read once and not continued; the text stays in the field, and sending it again is how the person asks for its answer (the server answers `assistant_busy` when it holds the message, and the read after that continues it) | The server counted and perhaps saved the message, and the failure carries no count: without the read "N messages left today" was one too high and, after the first message of a conversation, "New conversation" stayed out of use. One more request after a failure; Claude is not asked again by the panel itself, as `docs/CONVERSATIONAL_ARCHITECTURE.md` section 6.1 asks. Decided by the Product Owner for `docs/CONVERSATIONAL_PLAN.md` step c13; step c12 had left both as known |  |
| 173 | The arrow beside the panel's heading is drawn by the style sheet with an empty alternative text (`content: ' ▾' / ''`, after a plain declaration for a browser that does not know the slash) | Found in the walk: the browser named the button "Assistant ▾", and a screen reader would read the arrow; whether the panel is open is said by `aria-expanded`. `page.test.ts` reads the two rules of the style sheet | |
| 174 | The view keeps the conversation at its end when something appears under it: it reads whether the list is at its end before it changes anything, and scrolls after | Found in the walk: the proposal's block takes its room from the list, and the last message, the one the proposal answers, went out of sight. A person who scrolled back is not moved | |
| 175 | The password is a screen of its own, `#/password`, "Password", the last row of `SCREENS`, for both roles; its service and its logic object are the session's, like every screen's (section 6) | The Product Owner's decisions D1 and D3 of `docs/CHANGE_PASSWORD_PLAN.md` section 2. Nothing of the shell's switching changed: one more row | |
| 176 | The hints are the logic layer's, computed at each keystroke from the three fields handed over as arguments (`typed`, `change`); nothing keeps a password typed, and no state holds one | `docs/FRONTEND_SERVICES.md` section 2, rule 6 holds for the logic layer too: the passwords are in the fields and in the call's arguments only. The service checks the rule again before any request (`docs/FRONTEND_SERVICES.md` section 8, decision 63) | |
| 177 | "Change password" is out of use while a hint stands and while the change is under way; the hints of an empty form say what to type (the current password, the new one's five conditions, the new one again), so the button is out of use at the start | The service abandons a first change on a second call (`docs/FRONTEND_SERVICES.md` section 8, decision 68): the button keeps that from the page. An empty current password would reach Cognito as a refusal of its own, which the page never asks for | Beyond: the two sentences of an empty current and an empty second field |
| 178 | What a new password still misses is a list under its field, one item per condition, redrawn only when it changes; the comparisons ("not the same", "the same as the current") stand under the field they concern | The Product Owner asked to see "in words what the new one still misses while typing". A list reads each condition on its own and shrinks as the person types | |
| 179 | The view empties the three fields after a success, after a wrong current password and on leaving; another failure keeps what was typed | `docs/FRONTEND_ARCHITECTURE.md` section 3, rule 9, and `docs/CHANGE_PASSWORD_PLAN.md` step p3. After a wrong current password the person types all three again, as after a refused sign-in; after a network failure they can press again | |
| 180 | "Password changed." is shown by the login view, in an element of its own (`#login .notice`, `role="status"`), given by the shell when it mounts the login after a change, and wiped at the next "Sign in" and when the login is left; no timer | Decided by the Product Owner at the start of `docs/CHANGE_PASSWORD_PLAN.md` step p3. The password screen is gone when the person is signed out; the login is where they look next. `mountLogin` takes it as an optional third argument, so the login's tests did not change | |
| 181 | The skip value is the bundle's fourth constant, `SKIP_GLOBAL_SIGN_OUT`: `true` only in the dev server's bundle, `false` in every build, with no variable to set it; the shell takes anything but `true` as `false` (section 12.1) | Decided by the Product Owner at the start of `docs/CHANGE_PASSWORD_PLAN.md` step p3. A cloud build cannot skip the sign-out everywhere by a mistake in the environment; `frontend/tests/unit/scripts/bundle.test.ts` is the first test of a script of the front end | |
| 182 | After a change the shell puts the `LoginService` and the `RefreshService` back to their first state, in its reaction to the success, before the store is cleared (section 6); `mountShell` takes them as `pageWide`, none unless given | Decided by the Product Owner at the start of `docs/CHANGE_PASSWORD_PLAN.md` step p3, with the order of `docs/FRONTEND_SERVICES.md` section 8, decision 69, that makes it possible: a change ends the session as "Sign out" does, and leaves nothing of the person in a service (`docs/FRONTEND_SERVICES.md` section 8, decision 53) | |
| 183 | The tests of the shell and of the page that list the navigation or count the page's fields and failure lines gained the new screen's | A link for both roles changes every list of links; `tests/unit/views/page.test.ts` counts the fields (40) and the places of a failure (51) on purpose. No other test of a screen, of the login or of the sign-out changed | |
| 184 | A slot says its places beside its time from the model's `places`: "free" for a capacity of one, "2 of 3 places left" above, "Full" for the Administrator's slot with no place left, grey and hatched, which opens the book dialog (section 4) | `docs/SHARED_CALENDAR_SPEC.md` section 16.8. "free" kept for a capacity of one, so that a calendar of one-person types reads as it always did | |
| 185 | A slot that appointments overlap, the Administrator's only, is a narrow tab at the right of its time, in front, "Full" or "2 left"; the appointments and the group beside it leave it room (`tab`, `beside`, section 5.1) | Found in the walk of `docs/CAPACITY_PLAN.md` step u5: drawn whole, the slot lay under the appointments that fill it and could not be clicked, though section 16.8 of `docs/SHARED_CALENDAR_SPEC.md` asks that the Administrator's full slot can be. The Product Owner chose the tab of three ways (the slot hidden again, a column of its own); it serves a slot with places left too, which was covered the same way | Yes |
| 186 | The Administrator's appointments that overlap are chained by `[start, end)` and placed by interval colouring, the earliest first in the leftmost free column; a peak of three or less is drawn side by side, four or more is one block "N people · <type>" with its list in `dialog.group`, each row opening the detail (section 5.1) | The Product Owner's decision at `docs/CAPACITY_PLAN.md` step u5. One placement serves this and the repeated hour of the night the clocks go back, whose `lane` and `lanes` were widened from two to any number | |
| 187 | "Book anyway" comes only through the 409: the Administrator's `slot_taken` keeps the dialog open with the offer, which sends the same request with `overbook: true`; in a change "Change anyway"; any change in the form hides it; never for a User or for `user_busy` (section 4) | The Product Owner's decision at `docs/CAPACITY_PLAN.md` step u5 (`docs/SHARED_CALENDAR_SPEC.md` R-BOOK-13). The question of a change reads "Change anyway, over the capacity?", the same shape as the booking's | The words of a change, yes |
| 188 | `user_busy` names the appointment in the way, found among the shown week's appointments, the moved one left out; found nowhere, a fixed sentence per role; nothing more is offered (`refusalOf`, section 5.1) | The Product Owner's decision at `docs/CAPACITY_PLAN.md` step u5. A User's page seldom holds the appointment (the server offers a User no slot over the User's own), so a User mostly reads the fixed sentence; the Product Owner kept the named one all the same | |
| 189 | `failureText` is told who attempted by a third, optional argument, the role; the book dialog's words go through `WeekScreen.refusal`, which knows the role and the week | The simplest way: the role is known where the failure is put in words, and only `user_busy` differs by role. The Administrator's target User comes from `Moving.who`, a field added for it | |
| 190 | The type's capacity is a number field beside the name, starting at 1 in the form and at the type's own in "Edit type", always sent; checked with `TYPE_CAPACITY` of `shared/` (digits only, 1 to 100), refused in words under the field; a row says "· N places" above one (section 4) | The Product Owner's decision at `docs/CAPACITY_PLAN.md` step u5. Sending it always keeps the page's form the whole truth of what is saved | |
| 191 | "Rename" became "Edit" in the words of the page; the names in the code (`rename`, `dialog.rename`, `.ask-rename`) are kept | They match the service's method `rename`, and the tests and the walk find the dialog by them | |
| 192 | `date.model.ts` and `date.screen.ts` are unchanged by the capacity | A single date draws windows and type names only, no slot and no appointment of its own; its conflicts list is about availability, not places | |
| 193 | A slot's name for a screen reader is set by the view from the model (its day, its time and its places in full), not from what the button shows | A tab shows "2 left" only; a screen reader must still hear "2 of 3 places left" | |
| 194 | The assistant's panel says a refused change for the person's role: the Administrator's `user_busy` and `slot_taken` in the Administrator's words, `slot_taken` without the refresh; no "Book anyway" in the panel (section 6.1) | Decided by the Product Owner at `docs/CAPACITY_PLAN.md` step u6: the panel reads no calendar, and the conversation, not a button, offers to go over the capacity | |
| 195 | Every time of the page is two native lists, an hour and a minute on `TIME_STEP_MINUTES`, in a `fieldset.clock` with its legend; a start chosen by the person sets the end one hour later, and a change of the end never moves the start (section 4) | The Product Owner's decisions S1 and S2 of `docs/SLOT_STEP_PLAN.md` section 2: 288 times in one list are too many to scroll. The class is `clock` because `.time` is the text of a block and of a row | |
| 196 | When one hour later is not possible, the end a start sets is the last time allowed: 24:00 in a form of a window, the end of the slot's window in the book dialog; a start at or after that end gets one hour later, up to 24:00 (`endFor`, section 5.1) | The Product Owner's decision S3 of `docs/SLOT_STEP_PLAN.md` section 2. A start past the window's end would otherwise set an end before it, and the refusal the person reads would be about the order of the times rather than the window | The start past the window's end, yes |
| 197 | Only a person's choice sends `change`: the script sets the lists of a form it fills, or of a dialog that opens, without an event, and they show their times as they are (`src/views/time.parts.ts`) | The Product Owner's decision S4 of `docs/SLOT_STEP_PLAN.md` section 2. A browser sends no `change` for a value set by a script, so no flag is needed | |
| 198 | The book dialog offers the hours the slot's window touches and all twelve minutes; a pair outside the window is the server's to refuse, said in the dialog's words; the hour 24 has only 00, wherever it is offered | `docs/SLOT_STEP_PLAN.md` finding F8, decided by the Product Owner on 2026-11-25. The minutes that are possible depend on the hour and on the other time: the server already says it in words | |
| 199 | An appointment is drawn at least 15 minutes tall (`SHORTEST_DRAWN`, class `short` with one tight line); one that starts inside another's drawn height stands beside it, the columns taken on the drawn spans for both roles; more than three columns become one group, the Administrator's only (section 5.1) | The Product Owner's decisions S7 and F7 of `docs/SLOT_STEP_PLAN.md`. A 5-minute block would be four pixels, too small to read or to press. The slot's tab keeps the true times, so a short block may cover up to ten minutes of the top of the next free slot; the slot stays pressable below it | |
| 200 | Two new files: `src/logic/times.ts`, pure, a time as two lists; `src/views/time.parts.ts`, the two lists of one time in a form and the start that sets the end. `START_CHOICES`, `END_CHOICES` and the two `GRID` constants are gone (section 5.1) | The five places share one way of choosing a time; the logic layer keeps the rules, the view only finds the lists and fills them | |
| 201 | In the four forms of a window the end is chosen as an hour: its minute list holds the start's minute alone, its hours are those after the start's, up to 23, and 24 only with a start on the hour; the start's hour 23 has the minute 00 only. A start chosen sets the end one hour later (`endFor`); a change of the start's minute alone keeps the end's hour with the new minute, and when that hour is no longer offered the end is one hour after the start (`endAfter`, section 4). The book dialog is unchanged (decision 198) | `docs/SHARED_CALENDAR_SPEC.md` decision D33 and the findings F3 and F4 of `docs/WINDOW_HOURS_PLAN.md`; the minute's rule decided by the Product Owner on 2026-11-25 (that plan's section 2), so the length the person chose stays. A window that is not whole hours can then hardly be entered; the refusal under "End" (`END_NOT_WHOLE_HOURS`, through `lastsWholeHours` of `shared/`) keeps the rule written once | |
| 202 | A time set by the script that the lists do not offer is added to them and shown as it is: a window stored before the rule, 08:30–09:45, opens with 09:45, and its save is refused under "End" (`src/views/time.parts.ts`) | Decided by the Product Owner on 2026-11-25 (`docs/WINDOW_HOURS_PLAN.md` section 2): the Administrator sees the real end and fixes it; the end is never corrected without a word. The check before the release deletes every such window, so this should not happen | |
| 203 | A short appointment in more than one column shows its start and its User on its one line, "10:10 alice"; it is named with its whole time, and its detail says it (`shown` of `week.model.ts`, section 5.1); the style sheet gives such a block less padding at the sides and ends a long name in "…" | Decided by the Product Owner on 2026-11-25, after `docs/FRONTEND_WALK.md` check 167 found "10:10–" alone at 1280 wide: half a day's column leaves about 57 pixels, "10:10–10:15 alice" needs 88, and the block is one line tall. Smaller letters would need under 9 pixels; the start alone keeps the User readable. At a phone width the columns are wider and the rule is the same, for one way of drawing | |
| 204 | "Choose your password" is a part of the login's card, `section.first-password` inside `#login`, shown in place of `form.sign-in`; not a screen, not a dialog | `docs/EMAIL_ARCHITECTURE.md` section 5.2 and the brief of `docs/EMAIL_PLAN.md` step m7: the screen is shown in place of the login, before any session exists, so it can be no row of `SCREENS`; a part of the login keeps its narrow card, its width on a phone and its keyboard order | A dialog over the login |
| 205 | Its logic object, `ChoosePasswordScreen`, lives as long as the page and follows the page-wide `LoginService`, which holds the challenge; the shell mounts its view and starts it with the login view | The challenge belongs to the sign-in, not to a person's session: nobody is signed in yet | |
| 206 | Its hints are the password screen's, from `password.model.ts`: the shared rule's sentences and the second field's; `passwordHints` is built on the same two pieces | The brief of `docs/EMAIL_PLAN.md` step m7: the rule and the live checks reused, not copied. A first password has no current one, so there is no `same_as_current` | |
| 207 | The temporary password is wiped from the sign-in form when "Choose your password" opens; the username stays, for the way back after Cancel or after Cognito's 3 minutes | `docs/FRONTEND_SERVICES.md` section 2, rule 6: a password stays no longer than it is needed. The way back is a sign-in again, with the same name | |
| 208 | The page keeps no clock for the challenge: its end is Cognito's refusal of the answer, said as "This took too long. Please sign in again." on the sign-in form | Decided by the Product Owner for `docs/EMAIL_PLAN.md` step m7: Cognito is the one that knows; a clock in the page could disagree with it. Locally cognito-local never ends a challenge, so the sentence is shown by the tests only until the cloud | A countdown on the screen |
| 209 | Creating a user shows no password: the page sends an invitation. "Create user" opens the invitation's dialog, `dialog.invite`, with a last look at the address ("An invitation will be sent to …", "Back" and "Confirm"); only "Confirm" sends; the answer says the address again ("An invitation was sent to …") with "Close" (sections 4 and 5.1). `dialog.created` and its password are removed | `docs/EMAIL_ARCHITECTURE.md` sections 5.1, 5.3.1 and 11, and the brief of `docs/EMAIL_PLAN.md` step m8: Cognito makes the temporary password and mails it, so the page never sees one; a wrong address is the risk left, and the look before sending is its practical safeguard | |
| 210 | "Resend invitation" uses the same dialog, with the User's address; it is offered on an invited User's row only (`resendLabel` null for an active one) | `docs/EMAIL_ARCHITECTURE.md` section 5.3: an account that has chosen its password is answered `not_invited`, so the button is not offered for it. The same look, the same answer and the same failures as a creation | |
| 211 | The dialog is the logic layer's: `UsersState.invite` says whether it is open and what it shows; the view copies its texts and tells `confirm` and `closeInvite` of its buttons and of the Escape key. A result is shown only in the dialog that sent it, while it is open | Section 3, rule 1: what the dialog says is decided out of the view. The screen keeps which call was sent from the dialog (`inviteAsked`), as the "asked" of the shape of a dialog does | |
| 212 | A failure of a creation is said in the invitation's dialog, which stays open with "Back" and "Confirm"; the form has no failure line of its own (`form.create .failure` removed) | The creation is sent from the dialog, so its answer belongs there; "Confirm" tries again with no retyping | |
| 213 | When the invitation went, the view moves the keyboard to "Close", once: the one `focus()` of a dialog in the views, against decision 134's "no focus management of our own" | The keyboard was on "Confirm", which is then hidden: without it the keyboard is on nothing inside an open modal dialog | Yes |
| 214 | The invitation's dialog closes with the Escape key, like every other dialog of the page; no dialog has `closedby` | Nothing is lost by closing it: the invitation is in the User's mailbox, and "Resend invitation" sends another | |
| 215 | A row shows the account's state, `invited` or `active`, in the words of the language in use (`UserRow.statusText`, amended in v32), the invited one coloured as a thing to do (`.is-invited`) | `docs/EMAIL_ARCHITECTURE.md` sections 5.3 and 11: the state tells the Administrator whether the invitation was used | |
| 216 | No condition of section 7 was met at `docs/EMAIL_PLAN.md` step m8 | `users.view.ts` is 210 lines (158 of code) and listens to two streams; 35 of its lines look a node up or copy a template. The new dialog has no field, its buttons are in the page, and one loop of the subscription fills it | |
| 217 | A change of language while signed in **leaves the frame and enters it again**, as when a second person signs in: every screen and the assistant's panel are unmounted, their objects made again with the new texts, and the screen of the address is shown again (section 6) | `docs/MULTILANGUAGE_PLAN.md` decision D1 (its finding F4): a screen's state holds sentences already worded, so wording them again in place would need every class to keep its raw data beside them and recompute; the shell already had the path. It happens only when the person saves another language in "My details", since the account's language is read before the frame is first shown. The price, accepted: what was open or half typed is lost, and the panel reads its conversation again | Yes |
| 218 | The logic layer's objects get the page texts **as a plain object when they are made**, fixed for their life; a pure model takes the texts as its first parameter. No stream of the language reaches a screen's class (section 5.1) | `docs/MULTILANGUAGE_PLAN.md` decision D2: with decision 217 no screen outlives its language, so a stream would buy nothing. The exceptions live as long as the page: the login view follows `PageLanguage.state$`, and `ChoosePasswordScreen` reads the texts in use when it asks | |
| 219 | A text of the page is a key in an attribute of its element (`data-text`, and `data-label` for a name read by a screen reader), its path under `html`; the shell fills every key, the templates' included, before it shows anything (section 12.4) | `docs/MULTILANGUAGE_PLAN.md` decision D3. The markup stays where it is and keeps rule 2 of section 3: nothing is seen before it is filled. A path under `html` makes "every text for the page is used by a key" a test with an answer | |
| 220 | The page's first language is this browser's memory, else the browser's own languages, else the bundle's `DEFAULT_LANGUAGE`; the choice on the sign-in screen is remembered by this browser; the account's language, read at sign-in, wins over both (sections 6 and 12.4) | `docs/MULTILANGUAGE_PLAN.md` finding F11 and its approved change P1: the id token never carries `locale`, so the shell reads it with `GetUser` and keeps the frame hidden until the answer, so that no screen is seen in the wrong language. An account holding none gets the page's, written once without waiting; a failed read enters in the page's language and writes nothing | Yes |
| 221 | "My details" has the list "Language" for both roles, saved at once with no "Save"; while a save is under way the list is closed; a failure says why under it and puts the list back on the language in use (section 5.1) | `docs/MULTILANGUAGE_PLAN.md` finding F11. The language is the person's own, at Cognito, through the person's token: neither the users screen nor any route of the API writes it | |
| 222 | The assistant's panel says the four sentences of `shared/` (the three codes of `docs/CONVERSATIONAL_ARCHITECTURE.md` section 6.1 and `conversation_full`) in the conversation's language, else the page's (`spoken()`); its other words are the page's, in the language in use; it sends the page's language with a message (section 6.1) | `docs/MULTILANGUAGE_ARCHITECTURE.md` section 9 and `docs/MULTILANGUAGE_PLAN.md` step l8: the server keeps Claude's language, else the page's, so a first message in no language of the calendar gets the page's; the panel's sentences then match the conversation | |
| 223 | The address of a screen holds its calendar: `#/calendars/<calendarId>/<screen>`, and `#/calendars` while no calendar is on screen; `Screen.path` is the ending only (section 6) | `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 13: a page loaded again, a link kept and the back button stay on their calendar, with nothing remembered in the browser. The table of screens does not know the calendars | |
| 224 | The shell asks `GET /me` once at each arrival, beside the account's language, and keeps the frame hidden until both answered; the answer is kept for the stay, a change of language included (section 6) | The session holds no role (`docs/FRONTEND_SERVICES.md` section 8, decision 74): nothing can be drawn before the calendars and the roles are known, and a frame drawn for the wrong role would flash. One read: the screen "Calendars" will read again when it is shown | |
| 225 | The services and the logic objects are made per person and per calendar, and dropped when either leaves (section 6, point 4) | A service of a calendar is built with its identifier (`docs/FRONTEND_SERVICES.md` section 8, decision 75), and a stream that replays must never show one calendar's data in another | |
| 226 | A super-user is shown the calendar of the address, any well-formed one, with the Administrator's screens and no name; with no address, the place `#/calendars` with no sentence (section 6) | `GET /me` lists only the calendars a person is linked to, and the API lets a super-user into every calendar as its Administrator (`docs/ARCHITECTURE.md` section 3). The list of every calendar is the screen "Calendars", not built yet | |
| 227 | Outside every calendar a person has three screens, "Calendars", "My details" and "Password", in a second table, `PERSON_SCREENS`, with whole addresses (`#/calendars`, `#/me`, `#/password`); inside a calendar the header has the link "Calendars" (section 6) | `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 13. A person with no calendar must still read their details and change their password; the two screens are shown on the elements a calendar's screens of the same names use, so the page holds each once. |
| 228 | The landing: the calendar of a person who has exactly one and no invitation waiting; "Calendars" for anybody else (section 6) | A person with one calendar sees the page they always saw; an invitation is never missed, since it is the first thing shown; a person in several calendars chooses. Replaces "the first calendar by name" of v34. |
| 229 | A missing detail comes before everything: "Your details" alone, with no navigation, at `#/details`, until the save answers; a super-user is asked for none (section 6) | `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 4.2 and 4.3: the API refuses an acceptance without the details (`details_required`), and an Administrator must be able to read whom they see. The shell asks, so that no screen has to. |
| 230 | The shell keeps the person as last answered by the stay's `MeService` (`person$`) and decides the place again at each answer; "Calendars" and "Your details" use that one service, "My details" one of its own (sections 5.1 and 6) | One source of who the person is: a save, an answer to an invitation and a leaving each answer the person, so no second read is needed. "My details" changes nothing of where the person stands, and with its own service it hears no read it did not ask for. |
| 231 | A leaving that ended the account signs the person out through `logout()`, and the login says why, once (`calendars.accountEnded`) (section 6) | `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 4.4. The token still held names nobody; without the sentence the person would find the sign-in screen with no reason. |
| 232 | The users screen invites by address and edits nobody; a row shows the link's state; "Remove" asks one of two questions, by whether the person accepted; accepting and declining ask nothing, leaving asks (sections 4 and 5.1) | `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 5.1 and 6.3. A person's details are their own. What cancels appointments asks first; a declined invitation can be sent again, so declining asks nothing. Decisions 79 to 88, 209 and 210, written for "Create user", "Delete user" and "Resend invitation", are read with these words: "Invite", "Remove", "Send again". |
| 233 | "All calendars" is a row of `PERSON_SCREENS` at the address and under the link of "Calendars", offered to a super-user alone, while "Calendars" is offered to everybody else (section 6). Replaces the second half of decision 226 | `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 13: the first screen after the sign-in is the calendars one may open. A super-user is linked to none, so "Calendars" would be empty for them; one address and one link keep the landing, the header's way back and the navigation the same for everybody. |
| 234 | For a super-user the shell reads `GET /calendars` before it shows the frame and keeps the last list that succeeded; a super-user enters only a calendar of it that is `active`, under its name, with "Super-user" in the header where the role is (section 6). Replaces the first half of decision 226 | `GET /me` gives a super-user no calendar, so the name and whether a calendar exists come from the one route that lists them (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.1). A calendar being deleted answers `404` to a super-user too (its section 7.2): entering it would show six screens of failures. The header names the person as what they are: an Administrator would be false. |
| 235 | A creation and an Administrator's invitation sent again go through a last look, one dialog for both, as a User's invitation does; a rename asks nothing more than its own dialog (sections 4 and 5.1) | What can go wrong is the address, typed by hand, and an invitation cannot be taken back: the decision of the users screen (decisions 209 and 210) holds here for the same reason. A rename is put right by another rename. |
| 236 | The deletion asks for the calendar's name typed, says in its question what goes, that the Users are not told and that a backup is mailed, and leaves the comparison of the name to the server; a calendar being deleted offers "Delete again" alone (sections 4 and 5.1) | `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7.2 asks for the name typed and for the sentence about the Users, and lets the same `DELETE` start a stuck deletion again. One rule for the name, the server's (`docs/FRONTEND_SERVICES.md` section 8, decision 78). |
| 237 | "All calendars" reads its list again after every result of its four writes, when the page becomes visible and after a change the assistant made; it does not ask by a timer while a calendar is being deleted (section 5.1) | The page's one way to learn of a change made elsewhere (section 5.1, the reloads of every list). The deletion takes seconds and ends by itself; a super-user who waits sees it at the next read, and "Delete again" is there for one that stays. |
| 238 | The assistant's panel is on the screens outside a calendar too, with a service that sends no calendar; a refused change is worded there for an Administrator when the person is a super-user or administers a calendar, for a User otherwise (section 6.1) | `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 11.1 and 13. Outside a calendar no role is on screen, and the panel's sentences take one role for the whole conversation (decision 189): the Administrator's words, which name the User concerned, are right for whoever may act for others, and the two differ in a few sentences only. It is the rule by which the server offers the Administrator's tools (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1, "The tools offered"). A person who administers one calendar and is a User of another may read the Administrator's words about the second. |
| 239 | "Calendar name" is a part of the settings with a logic object, a view function and a `CalendarsService` of its own; the shell hears that service and writes the header (sections 5.1 and 6). Once a last look has its answer, its title is hidden with its question (section 4) | `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7.1: the Administrator renames too, and the settings are the one screen both have. Apart from the settings' form, as "Daily e-mail" is, so that neither Save sends the other's fields. The title of a last look, "Please confirm" or "Send an invitation", asks for something that is done once the answer is there. |
| 240 | The forgotten password is a part of the login's card, `section.forgot-password` inside `#login`, shown in place of `form.sign-in` as "Choose your password" is (decision 204); two steps, two forms, one logic object and one view (sections 4 and 5.1) | The person is not signed in, so it cannot be a screen of the frame; the same place and the same shape as the other thing that stands for the sign-in keeps one way of doing it. Two forms, since the first is sent to get the second, and each has its own button and failure line |
| 241 | After "Send the code" the second step and its sentence are the same for every address; only too many requests, the network and the server are told apart, and a wrong code, an expired one and an address with no account are one sentence (section 4) | `docs/ARCHITECTURE.md` section 6.11: the page must not say who has an account. A text that is no address is treated as an address with no account, without a request |
| 242 | The address stays in the first step's field, hidden, and is read from it at "Save"; no logic object, service or stream keeps it (sections 4 and 5.1) | `ConfirmForgotPassword` needs the address again; a field of the page is where a value typed already lives, and the teardown that wipes the fields wipes it (section 3, rule 9) |

## 12. The tooling (open points O4, O6 and O8, decided)

### 12.1 The bundle command

`npm run build -w frontend` runs `frontend/scripts/build.mjs`, which writes `frontend/dist/`
(git-ignored, emptied first):

| File | What it is |
|---|---|
| `dist/index.html`, `dist/style.css` | Copies of `frontend/index.html` and `frontend/style.css`, unchanged |
| `dist/app.js` | `src/main.ts` and everything it imports, as one minified module script (esbuild: `bundle`, format `esm`, target `es2022`) |
| `dist/app.js.map` | The source map, a file of its own, named in the last line of `app.js` |

**The configuration** reaches the bundle as six constants, which esbuild's `define` writes in
place of their names:

| Constant | What | In a build | Under the dev server |
|---|---|---|---|
| `API_URL` | The API's base address, no trailing slash | Environment variable `API_URL` | `/api` |
| `COGNITO_URL` | Where `InitiateAuth` is posted | Environment variable `COGNITO_URL` | `/cognito/` |
| `CLIENT_ID` | The app client of the user pool | Environment variable `CLIENT_ID` | `AuthorizerFunction.CLIENT_ID` of `backend/env.local.json` |
| `SKIP_GLOBAL_SIGN_OUT` | Whether a change of password skips the sign-out everywhere that follows it (`docs/FRONTEND_SERVICES.md` section 22.2) | `false`, always: no variable is read for it | `true`: cognito-local has no `GlobalSignOut` (`docs/ARCHITECTURE.md` section 8) |
| `TEST_LANGUAGE` | Whether the padded test language is offered, at the address `?padded` (section 12.4) | `false`, always: no variable is read for it, and the minified build drops the branch and the padded texts with it | `true` |
| `DEFAULT_LANGUAGE` | The page's language when neither this browser's memory nor its own languages name one the calendar speaks (section 12.4) | Environment variable `DEFAULT_LANGUAGE`, `en` when it is not given; the deploy command gives the back end's output `DefaultLanguage` | `en` |

They are declared and read in `frontend/src/main.ts` and nowhere else; it hands them to the shell
as one plain object (`docs/FRONTEND_SERVICES.md` section 2, rule 3). A build with one of the
three variables missing stops and names it; a `DEFAULT_LANGUAGE` that is not a language of the
calendar stops the bundle (`LANGUAGES` of `frontend/scripts/bundle.mjs`, which a Node script
keeps beside `shared/`'s list, and its test holds the two equal). `TEST_LANGUAGE` is `true` on
the same terms as the fourth, which is `false` in every build: `bundleOptions`
of `frontend/scripts/bundle.mjs` writes `true` only for a configuration holding exactly `true`,
which only the dev server gives, and the build reads no variable for it, so a page built for the
cloud always signs a person out everywhere after a change of password.
`frontend/tests/unit/scripts/bundle.test.ts` holds this, down to the bundle built with the
build's configuration, and that a build holds no mark of the padded test language while the
dev server's does. No value is written in a committed file
(`docs/FOLDER_STRUCTURE.md` section 7). Which values a deployment uses, and the script that reads
them from the stack's outputs, are in section 13.6.

The build prints the size of each file, as it is and compressed. At plan step 60, with the login
only: `app.js` 490 kB, 105 kB compressed. Of the 490 kB, 454 are `zod` (264 of them its messages
in other languages), which `shared/`'s schemas bring in with any import from
`@shared-calendar/shared`; the services, `shared/`, the views and `rxjs` together are 36 kB.
At plan step 61, with the logic layer and the week: `app.js` 504 kB, 110 kB compressed. At plan
step 62, with booking and cancelling: 518 kB, 113 kB compressed. At plan step 63, with the note
and the change: 520 kB, 114 kB compressed. At plan step 64, with "My appointments": 528 kB,
115 kB compressed. At plan step 65, with the settings: 532 kB, 117 kB compressed. At plan step 66, with the users: 537 kB, 118 kB compressed. At plan step 67, with the types and the weekly patterns: 561 kB, 124 kB compressed. At plan step 68, with a single date: 575 kB, 128 kB compressed. At plan step 69, which added nothing of size: 575 kB, 128 kB compressed (575,102 bytes, 127,546 compressed), of which `zod` is 454 kB, measured again. The sizes step by step and the shares are one table in section 7.1. What to do about `zod`'s share
is open point O9 (section 10).

### 12.2 The dev server

`npm run dev -w frontend` runs `frontend/scripts/dev.mjs`: Node's own HTTP server and esbuild,
nothing else. For local work only; it needs `npm run local:up -w backend` (it reads the client
id, and says so when the file is missing) and, to sign in, `npm run local:api -w backend`.

- Port 5173, or the one given (`npm run dev -w frontend -- 5180`); it listens on this machine
  only (`127.0.0.1`).
- It answers `/` (`index.html`, also as `/?padded`, the page in the padded test language,
  section 12.4), `/style.css` and `/app.js`, and reads nothing else from the disk. `/app.js` is bundled again at every request, with the source map inside it: an edit
  shows after a reload of the page. When esbuild refuses the code the answer is a 500 with the
  error, also printed in the terminal, and the page stays blank.
- It passes `/api/…` on to `http://127.0.0.1:3000` and `/cognito/…` to `http://localhost:9229`,
  so the browser sees **one origin** (section 10, open point O2). The two addresses in the
  bundle have no host; the browser completes them with the page's origin.
- It sends `Content-Security-Policy: default-src 'self'; frame-ancestors 'none'; base-uri 'none'`
  with the page (the deployed page's policy without Cognito's address, section 13.4) and
  `cache-control: no-store` with every answer. Since no site may show the page in a frame, a
  preview pane that is itself a frame inside an editor stays empty: the page is opened in a
  browser tab, the forwarded port of a Codespace included. Seen on 2026-11-21 through a
  Codespace's forwarded address, in a browser tab ("Open in Browser" in the editor's list of
  ports, then "Continue" on GitHub's notice about a development port): the login, then the
  week, under this policy.
- It never prints a request's body or headers: the login's body holds a password, and the API
  calls carry a token.

### 12.3 The tests' environment

- `happy-dom` is a development dependency of `frontend`, the only one the view layer adds.
- `frontend/vitest.config.ts` has a project `views` (`tests/unit/views/**/*.test.ts`,
  environment `happy-dom`) beside `unit` (the services and the logic, environment `node`, which
  no longer selects that folder). `npm run test:unit -w frontend` runs both, with one coverage
  report.
- `frontend/tests/unit/views/page.ts` loads the `<body>` of the real `index.html` into the
  emulated document before each test (`useRealPage()`); no view test writes markup of its own.
  `page.test.ts` checks the page itself: one module script and one style sheet, nothing inline,
  everything hidden at the start, and what a person without a mouse needs of it (section 8).
- All of `frontend/src` is held to 100 % lines, the views and the shell included. The one file
  left out, by name, is `src/main.ts`.

### 12.4 The languages

The page speaks every language of the calendar: English and Italian, the one list
`SUPPORTED_LANGUAGES` of `shared/src/language/languages.ts` (`docs/MULTILANGUAGE_ARCHITECTURE.md`
sections 5 and 6). Every screen, dialog and the assistant's panel is in the language in use.
`index.html` holds no word outside a comment, and no file of `frontend/src/logic` or
`frontend/src/views` holds a sentence: every word is in `frontend/src/texts/`.

**Where the texts live** (`frontend/src/texts/`, no DOM, under the logic layer's lint rule):

- `texts.ts`: the type `PageTexts`, one object per language. It is grouped: `html`, the fixed
  texts of `index.html` by part of the page; then the texts the logic layer puts together with
  data, `frame` (the roles' and the navigation's words), `failures` (a sentence per reason of
  `FAILURE_REASONS`, with the variants by what was attempted and by role, and a general one),
  `password`, `week`, `appointment`, `mail`, `list`, `profile`, `users`, `calendars`, `all` ("All
  calendars", and the calendar's name wherever it is typed), `settings`,
  `availability`, `date`, `assistant`; `dates`, the writers of a date (below); and `locale`, the
  language of the texts, which is no text (the week's legend sorts its names in it). A fixed text
  is a string; a text that carries a value is a function of the value, so that each language
  builds its own sentence, word order and plural ("1 user", "2 users"; "1 utente", "2 utenti"). `PAGE_TEXTS` is a `Record<Language,
  PageTexts>`: a language of the list without all its texts does not compile.
  `PAGE_TEXT_BUDGETS` has the same shape, partial, with the most characters a tight place takes
  (the header and the navigation, which share one row; the buttons of the week's toolbar and of
  the dialogs; the buttons of a row of "Calendars", of "All calendars" and of the users, a
  link's state and "being deleted"; "Super-user" beside the roles; a slot's
  narrow tab); it binds every real language.
- `texts.en.ts` and `texts.it.ts`, the two objects. The Italian sentences address the person
  with the formal "lei"; a button has the short verb ("Salva", "Accedi").
- `padded.ts`, the padded test language: each English text between `⟦` and `⟧`, lengthened by a
  third with `·`, so that a word written straight into a view shows unmarked and a place too
  tight shows at once. Only the views' tests and the development server use it, at
  `http://localhost:5173/?padded`; a build holds none of it (`TEST_LANGUAGE`, section 12.1).

Not the page's: what the server words in a conversation's language (`shared/`'s
`assistantTexts`, section 6.1), and the mails (`shared/src/mail/texts.ts`). Never translated:
what people type (an address, a name, a note, a type's name), a calendar's name, and the service's `message`, which
no view shows. The role in the header is a text of `frame`: `roles` for the two roles, and
`superuser`, "Super-user" or "Superutente", for a super-user inside a calendar.

**Dates** are written by `shared/`'s `dateFormats(language)` (`shared/src/language/formats.ts`),
held in `PageTexts.dates`: `shortDate` ("Mon 16 Nov"), `shortDateWithYear`, `longDate`,
`fullDate`, `weekLabel`, `weekdayName`. No `Intl` wording is used: the names are written once
per language. A time, a range and an offset ("09:00", "09:00–10:00", "+02:00") are the same in
every language and stay in `frontend/src/logic/texts.ts`.

**The keys in the page** (`docs/MULTILANGUAGE_PLAN.md` decision D3; section 11, decision 219).
An element whose whole content is a text carries `data-text="<key>"`; one whose name for a
screen reader is a text carries `data-label="<key>"`. The key is the text's path under `html`:
`data-text="frame.signOut"` is `texts.html.frame.signOut`. The words beside a field are a
`<span data-text>` inside its `<label>`, before the field, so that filling them leaves the field
in place. A sentence around a value is two keys on either side of the value's element ("You
signed in as … with a temporary password": `choose.aboutBefore`, `choose.aboutAfter`). A key on
an element that the script hides and shows is written before `hidden`, so that the page after
a view's teardown is the page as written. `frontend/src/views/page-texts.ts` fills them:

- `fillPage(document, texts.html, language)`: every key's `textContent` or `aria-label`, the
  keys inside every `<template>` included (a copy carries its words already), the tab's title
  and `<html lang>`. A key that names no text, or a group of texts, throws.
- `fillLanguages(list)`: the calendar's languages put into a list, each under its own name
  (`LANGUAGE_OWN_NAMES` of `shared/`) with its own `lang`, the same on every page: a list of
  languages is no text of the page. The sign-in screen's and "My details'" use it.

The shell fills the page before it shows anything; everything starts `hidden`, so nothing is
seen unfilled (section 3, rule 2).

**The page's language** is one page-wide object of the logic layer, `PageLanguage`
(`frontend/src/logic/language.ts`), made by `runShell`: the language in use with its texts
(`state`, and `state$` for the shell and the login view) and `choose(language)`, which this
browser remembers (`frontend/src/services/language-memory.ts`, `docs/FRONTEND_SERVICES.md` section 26.8, one
entry of `localStorage` handed in by `main.ts`; a storage that refuses, as in some private windows, counts as empty).
The page starts in `firstLanguage(…)`: the language this browser remembers; else the first of
the browser's own languages, in its order, that the calendar speaks (`it-IT` counts as `it`);
else the bundle's `DEFAULT_LANGUAGE` (section 12.1).

**The live change.** A language changes in three moments:

1. **On the sign-in screen**, the list "Language" under the form (`label.language`), hidden
   while "Choose your password" is on show. A choice fills the page's fixed texts again (the
   shell's subscription to `state$`), and the login view words its notice and its failure line
   again; the address and the password typed stay, and nothing is unmounted.
   `ChoosePasswordScreen` reads the texts of the language in use when it asks.
2. **At sign-in** the shell reads the account's language before it shows the frame (section 6):
   a language held becomes the page's; none, or a word not in the list, makes the page write its
   own to the account.
3. **In "My details"**, every person's, inside a calendar or outside every one, the list
   "Language" saves at once (section 5.1). Once saved,
   the shell **leaves the frame and enters it again** in the new language, at the same address
   (`docs/MULTILANGUAGE_PLAN.md` decision D1; section 11, decision 217). No screen words its
   state again by itself: every logic object gets the texts when it is made and keeps them for
   its life (`docs/MULTILANGUAGE_PLAN.md` decision D2; section 11, decision 218). What was open
   or half typed at that moment is lost, as at a sign-out; the assistant's panel reads its
   conversation again.

**The tests.** `frontend/tests/unit/texts/texts.test.ts`: every text of every language not
empty, every function answering sample values, the budgets in English and in Italian, the
padded language marked everywhere, each language's `locale`. `tests/unit/views/page-texts.test.ts`:
every key of the page names a text, every text of `html` is used by a key, an element with a key
holds no words of its own, the page as written holds no words and an empty `<title>`, and
`fillPage` in the padded language leaves no text unmarked. `tests/unit/scripts/bundle.test.ts`:
a build as `npm run build` makes it holds no mark, the dev server's does. `useRealPage()` fills
the page with the English texts, as the shell does (`pageAside(false)` gives the page as
written), and the tests of the views and of the logic run in English; the shell's test signs in
with each case of the first language and of the account's, and the login's sees one known
Italian sentence after the choice. "Your details" is not left by a change of language: it
offers none, and the page's language there is the one of the sign-in (`docs/MULTILANGUAGE_ARCHITECTURE.md` section 5.2).

---

## 13. The hosting and the deployment (open points O1, O2 and O5, decided)

Decided on 2026-11-21 (brief `prompts/08-frontend-deploy/93-deploy-frontend.md`), built and **deployed** the same
day; the order of work was `docs/FRONTEND_DEPLOY_PLAN.md` (steps 70 to 73, done). What is built:
`frontend/template.yaml` and `frontend/samconfig.toml` (sections 13.2 to 13.5),
`frontend/scripts/deploy.sh` and `scripts/deploy-gate.sh` (section 13.6), and logout (section
13.7). What is deployed: the stack `shared-calendar-web`, with the six resources of section
13.2; the page is in use at the address of its output `PageUrl`. The record of the first
deployment is `docs/RUNBOOK.md` section 5.5.

This section says what is. Where a sentence rested on AWS's documentation alone before the
first deployment, it says how the thing was then seen, with the date. Where a thing has not been
looked at at the deployed page, it says "not yet looked at", and the check is an open item of
`docs/RUNBOOK.md` section 5.5. Two sentences of the design were found wrong on the way and are
corrected where they stand: section 13.3, rule 3 (before the template was written) and section
13.3, the access log's `ip` (by the first deployment).

### 13.1 What a person's browser talks to

One address for the page and for the API, and Cognito for the login:

```
browser ──► https://<id>.cloudfront.net/            the distribution (CloudFront)
              │   /, /index.html, /style.css,
              │   /app.js, /app.js.map       ──►  the bucket (S3, private): the built files
              │   /api/…                     ──►  the API (API Gateway), the "/api" removed
              │
        ──► https://cognito-idp.<region>.amazonaws.com/    the login and the refresh, directly
```

- **CloudFront** is the AWS service that answers at an HTTPS address and fetches what it
  answers from somewhere else: here from a bucket of files and from the API. A *distribution*
  is one such address with its rules.
- The page's address is the one AWS gives the distribution, `https://<id>.cloudfront.net`. It
  comes with a certificate: nothing to buy, nothing to renew. A domain of our own is open
  point O10.
- The page calls the API at `/api/…` of its own address, exactly as it does under the dev
  server (section 12.2). So the browser sees **one origin** and asks no cross-origin question:
  the API needs no CORS configuration, and `backend/template.yaml` is not changed (O2).
- The login (`InitiateAuth`) and the refresh go straight to Cognito, which answers a browser
  from any origin (`docs/FRONTEND_SERVICES.md` section 10.3). They are not passed through the
  distribution: a password then crosses one service less.

Where the deployed page and the local one differ, and nowhere else:

| | Under the dev server | Deployed |
|---|---|---|
| The page's files | Read from `frontend/`, `app.js` bundled at every request | The files of `frontend/dist/`, in the bucket |
| `API_URL` | `/api`, passed on to `http://127.0.0.1:3000` | `/api`, passed on to the API of the stack `shared-calendar-api` |
| `COGNITO_URL` | `/cognito/`, passed on to cognito-local | `https://cognito-idp.<region>.amazonaws.com/` |
| `CLIENT_ID` | From `backend/env.local.json` | The output `UserPoolClientId` of the back end's stack |
| `DEFAULT_LANGUAGE` | `en` | The output `DefaultLanguage` of the back end's stack, `en` when it has none |
| The padded test language | At `?padded` | None |
| Content-Security-Policy | Section 13.4, without Cognito's address | Section 13.4 |

### 13.2 The stack `shared-calendar-web`

One SAM template, `frontend/template.yaml`, and one stack, `shared-calendar-web`, in
`eu-north-1`, beside the back end's and never part of it (`docs/FOLDER_STRUCTURE.md`
section 7). It holds no function of Lambda, no table and no role. The template is plain
CloudFormation, with no `Transform` line: nothing in it is one of SAM's short forms
(section 11, decision 155). Its six resources, in plain words:

| Resource | What it is | What is set |
|---|---|---|
| The bucket (`AWS::S3::Bucket`) | Where the four built files lie | Private: every kind of public access blocked, no web-site mode, encrypted at rest with S3's own key, the per-object permission lists off. Its name is left to CloudFormation. It is created empty; the stack cannot be deleted while it holds files |
| The bucket's policy (`AWS::S3::BucketPolicy`) | Who may read the files | The CloudFront service, for this one distribution only (a condition on the distribution's ARN), action `s3:GetObject`, on **the four objects by name**: `index.html`, `style.css`, `app.js`, `app.js.map`. No wildcard (`CLAUDE.md`, hard rules) |
| The origin access control (`AWS::CloudFront::OriginAccessControl`) | How the distribution proves to S3 that it is the one asking | Requests to the bucket are signed (SigV4), always |
| The function (`AWS::CloudFront::Function`) | A few lines of JavaScript that CloudFront runs on a request for `/api/…` before passing it on | It removes the first four characters of the path (`/api`), and does nothing else; a path that is then empty becomes `/`. Its code, five lines, is in the template (runtime `cloudfront-js-2.0`); it holds no value of a deployment and has no test of its own: the deploy command's third and fourth checks prove it |
| The headers (`AWS::CloudFront::ResponseHeadersPolicy`) | What the distribution adds to every answer | Section 13.4 |
| The distribution (`AWS::CloudFront::Distribution`) | The address, and the rules of section 13.3 and 13.5 | HTTP is redirected to HTTPS; `index.html` answers `/`; the files are sent compressed; the cheapest price class (Europe and North America); HTTP/2 and HTTP/3, IPv6; the API reached over HTTPS only, TLS 1.2; no alias, no logging |

One parameter, `ApiDomain`: the host name of the back end's API (`<id>.execute-api.<region>.amazonaws.com`),
which the deploy command reads from the back end's stack (section 13.6); the template refuses a
value that is not a host name alone (a `/` or a `:` in it). Three outputs: `PageUrl`,
`BucketName`, `DistributionId`. The three managed policies are named by their ids, as read on
AWS's pages on 2026-11-21: `CachingDisabled` `4135ea2d-6df8-44a3-9df3-4b5a84be39ad`,
`CachingOptimized` `658327ea-f89d-4fab-a63d-7e88639e58f6`, `AllViewerExceptHostHeader`
`b689b0a8-53d0-40ab-baf2-68738e2966ac`.

The stack is in `eu-north-1` like the other. CloudFront itself is a global service: it has no
region to choose. The organization's policy allows regional services in `eu-north-1` only
(`docs/AWS_ACCOUNTS.md`) and does not stand in the way of a distribution: the account created
this one (2026-11-21; the stack was complete three and a half minutes after the change set was
confirmed). What the stack holds was read back after the deployment, with read-only commands,
and is what the table says (`docs/RUNBOOK.md` section 5.5).

### 13.3 The API through the page's address

The distribution has two rules (*cache behaviours*), chosen by the path:

| Path | Goes to | Methods | Kept by CloudFront | Passed on |
|---|---|---|---|---|
| `/api/*` | The API, over HTTPS | All seven | Never (managed cache policy `CachingDisabled`) | Every header of the browser except `Host`, the query string, the body (managed origin request policy `AllViewerExceptHostHeader`); the path without `/api` |
| Everything else | The bucket | `GET`, `HEAD` | Section 13.5 | Nothing of the browser's headers |

Rules that are easy to break:

1. **The `Authorization` header must reach the API.** CloudFront removes it unless told
   otherwise; a policy that passes on all the browser's headers passes it on too, and one
   cannot name it alone in a policy of one's own. `Host` is the one header not passed on: API
   Gateway finds the API by it, and it must be the API's own. AWS's pages say of
   `AllViewerExceptHostHeader` that it is "intended for use with Amazon API Gateway" and passes
   on every header but `Host`; where they speak of `Authorization` they name its sibling
   `AllViewer`. **It arrives. Seen on
   2026-11-21:** the Administrator and a User signed in at the page and the API answered
   their calls 200 and 201 through the distribution (the week, the users, the availability,
   bookings), each of which the authorizer lets through only with the token; seen on the
   page and in the API's access log.
2. **No answer of the API is replaced.** The distribution has no "custom error response" that
   swaps a 403 or a 404 for `index.html`, the usual trick of a single-page application. The
   page needs none (its navigation is the URL's hash, section 6), and the trick would turn the
   API's refusals into a page of HTML.
3. **No answer of the API is kept, a failure neither**, so a refusal given to one person is
   never the answer to the next. Nothing is set for it beyond the rule's cache policy: where
   caching is on, CloudFront keeps some failures of an origin for ten seconds (404, 414 and 500
   to 504 always; 400, 403 and 405 only when the origin says for how long; 401 never), but
   AWS's page says: "If you're using the CachingDisabled managed cache policy, CloudFront won't
   cache these status codes or custom error pages." So the distribution has no
   `CustomErrorResponses` at all, which is also what rule 2 asks (section 11, decision 154).
   **Proven on 2026-11-21:** `/api/no-such-route` asked twice within a second answered 404
   twice with two different `apigw-requestid` headers: the API answered both, nothing was
   kept.
   On the files' rule the bucket answers 403 for any name that is not one of the four files
   (listing is not granted, so S3 does not say 404; seen at the first deployment, with S3's
   own XML and the four headers of section 13.4), which CloudFront does not keep either;
   whatever it did keep there would be the same answer for everybody, and nobody's data.
4. The function touches the path only. It reads no header and no body.

What this changes for the API, and what it does not:

- **The API keeps its own address** (`ApiUrl`), and answers there as before: the smoke test,
  the curl examples of `README.md` and the scripts use it. It was never a secret: every one of its
  routes asks for a token.
- **The access log's `ip`** (`backend/template.yaml`, `AccessLogSettings`) **is still the
  caller's own address for a call made by the page**, not CloudFront's. Versions 13 to 16 of
  this document said the opposite; the first deployment showed it (2026-11-21: the calls
  made with curl through the page's address were logged with the address of the machine that
  made them). Nothing had to change for it. Also seen there: a request for a path that is no
  route of the API (answered 404) leaves no line in the access log.
- The API's throttling (burst 10, 5 a second) is for the whole API, as before: the page's
  calls and direct calls share it.
- CloudFront waits 30 seconds for an origin; the API's functions answer or fail well inside
  that.

### 13.4 The headers sent with the page (O5)

One response headers policy, on both rules, so every answer carries the same:

| Header | Value | Why |
|---|---|---|
| `Content-Security-Policy` | `default-src 'self'; connect-src 'self' https://cognito-idp.<region>.amazonaws.com; frame-ancestors 'none'; base-uri 'none'` | The page loads its script and its style from its own address and nowhere else, and calls its own address and Cognito only (section 3, rule 6: nothing inline). No other site may show it in a frame |
| `Strict-Transport-Security` | `max-age=31536000` (no sub-domains, no preload) | A browser that has been here once never asks over plain HTTP again |
| `X-Content-Type-Options` | `nosniff` | A file is what its type says |
| `Referrer-Policy` | `no-referrer` | The page's address is told to nobody |

- The region in the policy is the stack's own (`AWS::Region`): the user pool is in the same
  region as the hosting stack, and the deploy command builds `COGNITO_URL` from the same
  value; it stops when the two `samconfig.toml` files name different regions.
- Each of the four is set to win over a header of the same name from the bucket or the API
  (neither sends one).
- **The dev server sends the same policy without Cognito's address**, which it does not need
  (`connect-src` is then left out and `default-src` decides): the walk
  (`docs/FRONTEND_WALK.md`) runs locally under the words the deployed page gets. It sends the
  policy only, not the other three headers, which are about HTTPS and other sites.
- `zod`'s probe for `eval` is reported once in the console under the dev server's policy. It
  is caught and harmless (section 12.2); `'unsafe-eval'` is not added to silence it. The same
  one report is expected under the distribution's policy: the console at the deployed page is
  not yet looked at (`docs/RUNBOOK.md` section 5.5).
- **As sent by the distribution** (read with curl on 2026-11-21): the four headers, word for
  word, on each of the four files, on a 401 and a 404 of the API and on the bucket's 403. The
  login, the screens used that day and `RevokeToken` worked under the policy.

### 13.5 The files and their caching

The bucket holds four objects and never a fifth: the three files of the page and the source
map (the repository is public, so the map tells nobody anything new, and it makes a failure
in the console readable).

The files' names are fixed (`app.js`, not `app.3f9a….js`): `index.html` is copied as it is
(section 12.1) and `page.test.ts` holds it to one script and one style sheet by those names.
So no file may be kept by a browser without asking:

- Every object is uploaded with `Cache-Control: no-cache`: a browser keeps its copy but asks,
  at every load, whether it is still the newest, and gets a short "not changed" when it is.
- CloudFront keeps the files (managed cache policy `CachingOptimized`) and, since the files
  say `no-cache`, asks the bucket again as well, once its copy is a second old (that policy's
  shortest time, which `no-cache` does not undo). After an upload the deploy command also
  empties CloudFront's copies (an *invalidation* of `/*`), so that a release is there at once
  and not a moment later.
- An upload is four files one after the other, `index.html` last. A person who loads the
  page in those seconds may get the new script with the old page; a reload ends it. Accepted
  at this size.

`app.js` is sent compressed. **As downloaded from the deployed page** (2026-11-21, with
curl, which a browser's network panel shows with a few hundred bytes of headers more):

| File | As built | Downloaded (Brotli, what a browser gets) | With gzip only |
|---|---|---|---|
| `index.html` | 30,677 bytes | 5,095 | 5,398 |
| `style.css` | 16,676 | 4,578 | 4,897 |
| `app.js` | 578,155 | 121,188 | 130,771 |

CloudFront chooses Brotli for a client that accepts it, which every current browser does. So
a first load of the page is about 131 kB, and a later one three short "not changed" answers
(status 304 to each, seen with curl on 2026-11-21). Slimming `app.js` stays open point O9, which did not block the deployment (section 11,
decision 150). The source map (2.2 MB) is fetched only by a browser whose developer tools
are open.

### 13.6 The deploy command

`npm run deploy -w frontend` (`frontend/scripts/deploy.sh`), a real cloud action: only when
explicitly asked (`CLAUDE.md`, cloud safety). The same command for the first deployment and
for every release. Its one argument is `--dry-run` (below); any other is refused. In order,
stopping at the first failure and naming it:

1. **The lane and its gate** (`docs/ARCHITECTURE.md` section 8.1). The files changed since the
   latest tag `vX.Y.0` choose the lane (`scripts/lane.mjs page`), and the command prints it with
   its reason. **Fast**, when they are only documents, tests and the screens' files: the stamp
   `frontend/.walk-ok` of the walk of that change (or of a release's walk). **Full**, for
   anything else: `backend/.verify-ok`, the same as the back end's deploy, and the release's
   walk's `frontend/.walk-ok`. Each stamp younger than 30 minutes, written on a clean tree,
   naming HEAD or a commit after which only documents and tests changed, and the tree still
   clean. The check is one file both deploy scripts use (`scripts/deploy-gate.sh`), not two
   copies. Then, in both lanes, the repository's lint, the audit and the front end's own checks
   (`npm run verify -w frontend`: typecheck, lint, unit tests, and `sam validate --lint` of the
   hosting's template; no Docker, about two minutes all told), run by the command itself, here,
   before anything is read from AWS. A release by the fast lane whose four checks at the end
   pass is tagged with the next `vX.Y.Z`; the command prints the `git push` of the tag.
2. **Read the back end's stack** (`shared-calendar-api`, the name in `backend/samconfig.toml`;
   read-only `describe-stacks`, as `backend/scripts/target.sh` does): `ApiUrl`,
   `UserPoolClientId` and `DefaultLanguage`, the installation's language. A missing stack or
   one of the first two outputs missing stops the command and is named; a stack without
   `DefaultLanguage` builds the page with `en`. So the back
   end is deployed first, always.
3. **`sam deploy`** of `frontend/template.yaml` with `ApiDomain` = the host of `ApiUrl`
   (`frontend/samconfig.toml` holds the stack's name and region, nothing of a deployment). The
   change set is shown and confirmed, as for the back end. On a release that changes no
   resource it says so and goes on (`fail_on_empty_changeset = false`). There is no `sam build`
   (the template has no code) and no bucket for artifacts (section 11, decision 155).
4. **Read its own stack**: `BucketName`, `DistributionId`, `PageUrl`.
5. **Build**: `npm run build -w frontend` with `API_URL=/api`,
   `COGNITO_URL=https://cognito-idp.<region>.amazonaws.com/`, `CLIENT_ID` and
   `DEFAULT_LANGUAGE` in the environment. No value of a stack is written in a committed file. The command then
   refuses to go on if one of the four files is missing or empty, if `app.js` holds
   `localhost`, or if it lacks Cognito's address.
6. **Upload** the four files of `frontend/dist/` by name (four `aws s3 cp`, never a `sync`,
   never a delete), each with its content type and `Cache-Control: no-cache`, `index.html`
   last.
7. **Invalidate** `/*`, and wait until CloudFront says it is done.
8. **Check**, with curl and no credentials, PASS or FAIL each: `/` answers 200 with the
   Content-Security-Policy of section 13.4; `/app.js` answers 200 as JavaScript; `/api/me`
   answers 401 with the API's own JSON, `{"message":"Unauthorized"}` (the rule for `/api/*`,
   the function and the API are in line); a path that is no route, `/api/no-such-route`,
   answers 404 with the API's JSON, `{"message":"Not Found"}`, and not with a page. All four
   run; one FAIL makes the command end with 1.
9. Print `PageUrl`.

**`--dry-run`** does points 1, 2 and 5 and says what points 3, 4 and 6 to 8 would do, with the
names it knows (the hosting stack's, if it exists already: one more read). It creates and
changes nothing in the cloud. It passes the gate like a real run: there is no switch that
skips the gate.

What the command never does: it takes no password and no token (so it cannot prove a
signed-in call: a sign-in at the page after a release does); it never touches the stack
`shared-calendar-api`; it refuses a stack name given for the back end that is the old
`hello-world-api`.

**The deployment process**, then (the procedure is `docs/RUNBOOK.md` section 2):
`npm run verify` → `npm run deploy -w backend` → the smoke test → `npm run deploy -w frontend`.
A release of the page alone is `npm run verify` and the last command. There is no root
`deploy` script that runs both: the back end's deploy takes arguments of its own and asks to
confirm a change set, and the two are released apart more often than together.

**As run** (2026-11-21, `docs/RUNBOOK.md` section 5.5): the dry run; the first deployment, which
created the stack (a change set of six *Add*); and a second with no change, to which SAM said
"No changes to deploy" and asked nothing. The four checks passed both times.

### 13.7 Logout (O7)

Built at `docs/FRONTEND_DEPLOY_PLAN.md` step 71. `docs/FRONTEND_SERVICES.md` section 20 is the
truth for the service (`LogoutService`); here is what it means for the page.

"Sign out" does two things, in this order:

1. **The page forgets the person, at once.** The `SessionStore` is cleared, so the login
   shows, and the two services that live as long as the page (login, refresh) are put back
   to their first state, so that nothing of the person is left in a service either.
2. **Then Cognito is told** to revoke the refresh token (`RevokeToken`). The request is given
   up after 10 seconds.

Version 13 of this document had the two the other way round ("first revokes, then clears").
With that order a slow or dead network would have kept the person's frame on screen while
Cognito was waited for. The order above was decided before the design (section 11, decision
152).

- **The person is signed out of the page whatever Cognito answers, and also when it does not
  answer.** A failed revocation must not keep someone signed in on a shared computer; what
  is then left is the refresh token at Cognito, for at most its seven days, held by nothing
  in the page.
- **The person sees the login and nothing else**: no "signing out…", no message when the
  revocation fails. The failure is in the service's result, for a developer and for the
  tests; no view reads it.
- **Only "Sign out" tells Cognito.** A session that ends by itself (its expiry, a token the
  API rejected, a renewal Cognito refused) clears the store and sends nothing: it is like a
  tab that is closed, which no code sees (`docs/FRONTEND_SERVICES.md` section 20.6).
- **Only this sign-in is ended.** The same person signed in on another computer stays signed
  in there.
- **A tab closed straight after the press** still tells Cognito: the request is sent so that
  the browser finishes it without the page (`keepalive`; `docs/FRONTEND_SERVICES.md` section
  8, decision 56). Not something a test here can show.
- `RevokeToken` needs no AWS credentials and, for an app client without a secret, nothing but
  the refresh token and the client id: confirmed on AWS's pages on 2026-11-21
  (`docs/FRONTEND_SERVICES.md` section 20.1, with the addresses). The app client already
  allows it (`EnableTokenRevocation`, `backend/template.yaml`). The back end did not change.
- The policy of section 13.4 already allows the call: it goes to Cognito's address, like the
  login. Under the dev server it goes to `/cognito/`, like the login.
- The limit that stays: the API's authorizer checks an access token's signature and expiry,
  not whether it was revoked. A copied access token works for at most its 15 minutes after a
  sign-out, plus the 5 minutes the authorizer remembers an answer. AWS's guide says so in its
  own words for any server that only verifies the token. The same is accepted for a deleted
  user (`docs/ARCHITECTURE.md` section 7.3). What the revocation ends is the making of new
  access tokens, for the seven days it would otherwise go on.
- **cognito-local implements `RevokeToken`**, and then refuses a refresh with the revoked
  token: the sign-out has an integration journey
  (`frontend/tests/integration/logout.service.test.ts`), and the local page and the deployed
  one do not differ in it.

**Seen in a browser** (2026-11-21, headless Chromium, the dev server against the local stack):

| Case | What the page did |
|---|---|
| The local Cognito running | The login in the same run of the script as the press, both fields empty; nothing of the person or of a token in the page, in a field or in the address; one `RevokeToken` to `/cognito/`, answered 200, its body the client id and the token, no `Authorization` header |
| The local Cognito stopped (its container stopped, then started again) | The same for the person; the request was answered 502 by the dev server; no message on the page. The browser itself writes one line about the 502 in its console: its own report of a failed request, not the page's |
| Cognito silent (the request held and never answered) | The same for the person; another person signed in meanwhile and got a frame of their own; the request was aborted after 10 seconds and nothing of the page changed |
| The console otherwise | `zod`'s one report (section 12.2); no token in any line |

**At the deployed page** (step 72, 2026-11-21): **a browser may make the call from the
page's address.** AWS's pages do not speak of it; in the browser's network panel the request
to Cognito sent at "Sign out" (`X-Amz-Target` ending in `RevokeToken`) was answered 200, not
blocked. It has to be looked at there on purpose, after any change to the policy of section
13.4 or to the call: a refused call would sign the person out all the same, and nothing on
the page would show it.

**Not yet looked at, at the deployed page:** that the real Cognito then refuses a refresh
with the revoked token (the local emulator does; `docs/FRONTEND_SERVICES.md` section 20.9),
and "Sign out" with the network off. Both are open items of `docs/RUNBOOK.md` section 5.5.

### 13.8 Left out on purpose

| Not there | Why | When it would come |
|---|---|---|
| A domain of our own | A certificate for CloudFront must be made in `us-east-1`, which the organization's policy blocks for this account; and nothing asks for it yet | Open point O10 |
| The session across a reload (O3) | Blocks nothing; `sessionStorage` would put tokens where a script injected into the page could read them, which the policy of section 13.4 is there to prevent but is a decision of its own | When asked |
| The distribution's own logs | They need a bucket and a setting per distribution; the API's access log and the functions' logs already say what the application did | When a question arises that those logs cannot answer |
| A firewall (AWS WAF) in front of the distribution | A monthly price, against the 1 USD budget; the API throttles and every route asks for a token | When the page has an audience beyond the people given a user |
| A second environment (a test copy of the page) | The local stack is the test environment (`docs/ARCHITECTURE.md` N5) | With a second back-end stack, never alone |
| A pipeline that deploys on a push | The back end has none either (`docs/IMPLEMENTATION_PLAN.md` section 6) | Together with the back end's |

**Cost.** At this size the bucket and the distribution stay inside AWS's free allowances
(CloudFront's is 1 TB and 10 million requests a month): with the page deployed, the
month-to-date cost on 2026-11-21 was 0 USD, and the forecast had no data yet (`docs/RUNBOOK.md`
section 5.3). The budget of 1 USD
(`npm run budget -w backend`) has no filter by stack: it watches the whole account's bill, the
hosting's included, and no second budget is made.
