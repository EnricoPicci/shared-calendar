# Shared Calendar — Functional and Technical Specification

| | |
|---|---|
| Status | v16 — specification, agreed with the Product Owner (2026-11-10); assumptions confirmed; implemented (plan steps 41–59). v17 — the capacity of a type (decisions D24 to D31): several people in one slot; implemented and deployed (`docs/CAPACITY_PLAN.md` steps u1–u7, 2026-11-24; `docs/RUNBOOK.md` section 5.8). v18 — status only. v19 — times on 5-minute steps (decision D32): the server's rules are built (`docs/SLOT_STEP_PLAN.md` steps s1 and s2) and the assistant is told the 5-minute step (step s3); the page offers each time as an hour and a minute on the 5-minute step and draws a short appointment at least 15 minutes tall (steps s4 and s5); implemented and deployed (step s6, 2026-11-25; `docs/RUNBOOK.md` section 5.9). v20 — windows of whole hours, a User's slots counted from the window's start (decision D33): specified; built: the server's part (`docs/WINDOW_HOURS_PLAN.md` steps w1 and w2), the assistant's (step w3) and the page's (step w4); deployed (`docs/WINDOW_HOURS_PLAN.md` step w5, `docs/RUNBOOK.md` section 5.10). v22 — several calendars (`docs/MULTI_CALENDAR_ARCHITECTURE.md`), being built by `docs/MULTI_CALENDAR_PLAN.md` and not deployed: every key of section 13 carries its calendar. v23 — the same work: a person is named by identifier, never by username (sections 8, 10, 11, 13, 14.5 and 15). v24 — the same work: what a caller is on the calendar comes from their link to it, and the routes under `/users` are gone (sections 2, 4, 8.2, 10, 11, 14, 17 and 18). v25 — the same work, step cal8: every route names its calendar in its path, `/calendars/{calendarId}/…`, and the view is `GET /calendars/{calendarId}/view` (sections 3, 4, 8, 11, 14, 17 and 18.3); sections 16 and 18.4 still name the paths of the page and of the smoke test, which follow in a later step. v26 — the same work, step cal9: `user_busy` over every calendar of the person, with the person's lock and booked times; R-BOOK-10 is the check of the link and the deleted-user marker is gone; the view's `busyElsewhere`; the removal of a User and a User's leaving, with the reason `user_removed`, and the end of an account with no link (sections 7, 8, 10.2, 11.5, 11.6, 13, 15.1, 17 and 18.3). v27 — the same work, step cal16: sections 16 and 18.4 as the page's services and the smoke test are built, on the paths under `/calendars/{calendarId}` and with people named by identifier. v28 — `docs/GDPR_PLAN.md` step y4: history is kept for 24 months and an event for 60 days (decision D17, sections 8.1 and 15) |
| Date | 2026-11-10; v3 to v6 2026-11-12; v7 and v8 2026-11-13; v9, v10, v11, v12 and v13 2026-11-14; v14 and v15 2026-11-15; v16 2026-11-16; v17 2026-11-24; v19, v20 and v21 2026-11-25; v22 to v27 2026-11-29; v28 2026-12-01 |
| Brief | `prompts/04-shared-calendar/40-create-shared-calendar-spec.md` |
| Depends on | `docs/ARCHITECTURE.md` v11, `docs/FRONTEND_SERVICES.md` v5, `docs/FOLDER_STRUCTURE.md` v1 |
| Audience | The architect who updates `docs/ARCHITECTURE.md` and `docs/IMPLEMENTATION_PLAN.md`, and the developers who implement the steps |

### Change log

| Version | Date | Change |
|---|---|---|
| v1 | 2026-11-10 | First version, written after the Product Owner interview (section 3). |
| v2 | 2026-11-10 | Brief 41 (planning). Assumptions A1–A8 confirmed by the PO. Approved changes: how the acceptance scenarios with a fixed "now" are proven (18.3); throw-away Users `dave` and `erin` and a reset of the local `calendar` table in the back-end journeys (18.2); AC-34 wording; `docs/RUNBOOK.md` added to section 19. |
| v3 | 2026-11-12 | Brief 42 (plan step 41). Text lengths are counted in UTF-16 code units (11.4; referenced from 6.1 and R-BOOK-11). |
| v4 | 2026-11-12 | Brief 44 (plan step 43). `env.local.json` sets the calendar variables once, in its `Parameters` section, and never `CALENDAR_TIME_ZONE`, which comes from the `CalendarTimeZone` parameter only: `sam local` lets the file override the template, so a value there would make `--parameter-overrides` ineffective (14.4). |
| v5 | 2026-11-12 | Brief 45 (plan step 44). Open point O2 closed: the template stays reviewable and the local stack light; the PO confirmed T2 (section 22). |
| v6 | 2026-11-12 | Brief 46 (plan step 45). R-AV-01: windows are compared as local times, not instants (the spring-forward night), and two patterns overlap only if they share at least one date (6.5, text and table). |
| v7 | 2026-11-13 | Brief 47 (plan step 46). The 11.6 example corrected: the four Swimming Pool slots added, alice's appointment written out in full, real ULIDs. The night clocks go back gives two slots at the same local time (R-SLOT-01, 16.8). A window whose type has been deleted is not shown (R-VIEW-03). The view's appointment range is `SK BETWEEN <rangeStart> AND <rangeEnd>`, `rangeEnd` exclusive (13.2). |
| v8 | 2026-11-13 | Brief 48 (plan step 47). A one-off window dated before today cannot be deleted: `409 date_in_past`, as for an override (R-ONE-02, route 14). An override's windows are stored and returned sorted by start; two of its own windows that overlap are `409 availability_overlap` (6.3). |
| v9 | 2026-11-14 | Brief 49 (plan step 48). The order of the booking checks is stated as the handler runs them (8.2): the body's shape with the note first, R-BOOK-01's Cognito part after R-BOOK-02 and before the lock, R-BOOK-10 in the transaction. A booking target in no group is `409 target_not_user` (R-BOOK-01). The `APPT` item stores the fields of 8.1 except `appointmentId`, `typeName` and `cancellableUntil` (13.2). |
| v10 | 2026-11-14 | Brief 50 (plan step 49). The appointment list (route 16): exactly one selection, `from`+`to` or `upcoming=true`; `upcoming` selects by time and `status` filters it; a range takes the appointments dated in it; "ended" is not a status (11.1, 11.2, R-VIEW-01). A User's list is matched on the `sub`, the Administrator's `username` on the stored name, earlier accounts with it included (11.1, 11.2, 13.2). `cancellableUntil` is `null` on a cancelled appointment (8.1, 11.5). Cancel and note: the order of the checks, R-CAN-03 as `now ≤ cancellableUntil` to the millisecond, the lookup inside the locked attempt, an `Update` of the changed attributes without a condition of its own, and an unchanged note writes nothing (8.3, 8.5, 13.2, 13.4). Routes 18 and 19 read with `GetItem` only (14.3). |
| v11 | 2026-11-14 | Brief 51 (plan step 50). Change: the order of the checks, the old appointment before the new one; R-BOOK-01 is the old appointment's User, with no Cognito call, and a deleted one answers `404 user_not_found`; `end` absent is `start + 60 min`; a change to the same times is written; an appointment in progress can only be moved to a future start; the old appointment is left out of the state for R-BOOK-07 and R-BOOK-09; `replaces`/`replacedBy` are never followed (8.4). Route 20's errors listed explicitly instead of "union of #17 and #19" (11.1). The change's six items, in order (13.4). `previous` is the old appointment as stored after the change (15.2). |
| v12 | 2026-11-14 | Brief 52 (plan step 51). User deletion: the order of the checks and their answers, the time-zone check after the Cognito checks, a busy lock `409 concurrent_update`, a target in no group marked and cancelled too (10.2); an appointment in progress is cancelled too (10.2, AC-29); the marker is written in the first chunk as a plain `Put`, so a repeated deletion writes it again (10.2, 13.4); one event id per appointment, kept across retries and chunks (10.2). `GET /users` sorted by UTF-16 code units, an account in no group not listed (10.1). `DeleteUserFunction` declares the three calendar variables (14.1, 14.3). A notifier cannot look up a deleted User's address through Cognito (15.1). |
| v13 | 2026-11-14 | Brief 53 (plan step 52). The smoke test's calendar journey made independent of the settings and of the real calendar: it reads both first and searches a free 03:00–04:00 instead of assuming one; the Administrator's booking makes only `cancellationNoticeHours` matter; DST days skipped; a recognisable note for the AC-36 log search; the check lines, the clean-up on every exit and what stays as history (18.4, now "local and cloud"). |
| v14 | 2026-11-15 | Brief 54 review (plan step 53). Route 9's errors written out instead of "as #8": `limit_reached` removed, since an update replaces a pattern and never adds one (R-PAT-04); architecture section 4 and the handler never had it (11.1). |
| v15 | 2026-11-15 | Error codes of the timing rules renamed after the rule they break and its setting (user's decision, before plan step 54): `booking_too_soon` split into `booking_in_past` (R-BOOK-03) and `booking_notice_too_short` (R-BOOK-04, `minBookingNoticeHours`); `booking_too_far` → `booking_beyond_horizon` (R-BOOK-05, `bookingHorizonDays`); `cancellation_too_late` → `cancellation_notice_too_short` (R-CAN-03, `cancellationNoticeHours`). Statuses, order of the checks and messages unchanged (8.2, 8.3, 8.4, 11.1, 11.3, 18.3). |
| v16 | 2026-11-16 | Brief 71 (`docs/RENAME_PLAN.md`, plan step 56): the table's physical name in the cloud follows the stack, `<stack>-calendar`; locally it stays `calendar` (13.1). The plan's calendar steps run 41–59. |
| v17 | 2026-11-24 | Brief `prompts/11-capacity/e11-step-u1-implementation.md` (`docs/CAPACITY_PLAN.md` step u1), decided by the Product Owner on 2026-11-24. **The capacity of a type**: a type holds 1 to 100 people at the same time, default 1 (D24 to D31, 6.1, R-TYPE-05). The people in an interval are counted at their peak; a slot is free while they are fewer than the capacity, and says its places left (glossary, R-SLOT-02 to R-SLOT-05, 11.6). A User never holds two appointments at the same time, `409 user_busy` (R-BOOK-12). The Administrator goes over the capacity only with `overbook: true` (R-BOOK-07, R-BOOK-13, R-CHG-01, the order of the checks in 8.2 and 8.4). `busy` is the time that is full (R-SLOT-06); the Administrator's slots include the full ones (11.6, R-VIEW-01). `capacity` optional in the type's bodies (11.1, 11.4); `capacity` on the `TYPE` item, absent = 1 (13.2). Group appointments no longer out of scope as several Users each with their own appointment (1.3). The views' needs (16.8), privacy (17), unit tests (18.1), AC-37 to AC-44 (18.3). The 11.6 example gains `capacity` and `placesLeft` on each slot and keeps every other value. AC-15 answers `user_busy`, since the 09:15 it overlaps is alice's own (found at `docs/CAPACITY_PLAN.md` step u3). Not built yet. |
| v18 | 2026-11-24 | Brief `prompts/11-capacity/e17-step-u7-implementation.md` (`docs/CAPACITY_PLAN.md` step u7). Status only: the capacity of a type (decisions D24 to D31) is built and deployed to `shared-calendar-api` and `shared-calendar-web`, and proven there by the smoke test's capacity journey (`docs/RUNBOOK.md` sections 2.3 and 5.8); the marks "not built yet" of section 3, the `TYPE` item, the slots and the booking checks removed. No rule changes. |
| v19 | 2026-11-25 | Brief `prompts/13-slots-and-windows/slot-s02-pair-s1-s2-implementation.md` (`docs/SLOT_STEP_PLAN.md` steps s1 and s2), decided by the Product Owner on 2026-11-25. **Times on 5-minute steps**: the Administrator's windows and custom appointment times start and end on 5-minute steps instead of 15, and a custom appointment lasts at least 5 minutes (D32; D2, D12, the glossary, section 5, 6.2, R-BOOK-02, 11.4). The slot does not change: a whole local hour, 60 real minutes; R-SLOT-01 gains the example of a window that opens at 08:05. No route, field or error code changes, and nothing stored is migrated. The book dialog's row of 16.8 says how the page will offer a time. Section 12 (`isOnTimeStep`, `TIME_STEP_MINUTES`), 18.1, AC-45 to AC-48 in 18.3. In step s6 (brief `prompts/13-slots-and-windows/slot-s05-step-s6-release.md`) the smoke test of 18.4 gains three lines: 03:10–03:35 booked and cancelled by the Administrator, 03:07 refused. |
| v20 | 2026-11-25 | Brief `prompts/13-slots-and-windows/slot-s07-pair-w1-w2-implementation.md` (`docs/WINDOW_HOURS_PLAN.md` steps w1 and w2), decided by the Product Owner on 2026-11-25. **Windows of whole hours**: a window of a pattern, of an override and a one-off window lasts a whole number of hours on the local clock, from any 5-minute start, so no window starts after 23:00 (D33, the glossary, R-TIME-02, 6.2, 11.4); a User's slots are the hours counted from the start of the effective window, 60 real minutes each (R-SLOT-01, R-TIME-03, 6.6); a User's start on the 5-minute step that is not a slot is `409 outside_availability`, under the lock (R-BOOK-02, R-BOOK-06, the order of the checks in 8.2 and 8.4). R-TIME-02's local time corrected to the 5-minute step, left from D32; R-AV-01's example of the night clocks go forward made whole hours. No route, field or error code changes; nothing stored is migrated by code (D33). Section 12 (`lastsWholeHours`, `isWholeLocalHour` gone), 16.8, 18.1, AC-09 (its window made whole hours), AC-13 and AC-48 (a User's start not a slot), AC-45 rewritten, AC-49 to AC-52. |
| v21 | 2026-11-25 | Brief `prompts/12-email/mail-m03-pair-m1-m2-implementation.md` (`docs/EMAIL_PLAN.md` steps m1 and m2). `GET /users` (section 10.1, route 21 of section 11.1) answers each User's state and four facts, first name, last name, e-mail and postal address (`docs/EMAIL_ARCHITECTURE.md` section 4); nothing of the calendar changes. |
| v22 | 2026-11-29, open | **Several calendars.** The design is `docs/MULTI_CALENDAR_ARCHITECTURE.md`, built in the steps of `docs/MULTI_CALENDAR_PLAN.md` and merged here step by step; not deployed. Section 13: every item belongs to one calendar, its `PK` starting with `CAL#<calendarId>#`, and each calendar has its own lock (13.2, 13.4). Nothing a client sees changes with it. |
| v23 | 2026-11-29, open | **A person is named by identifier** (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 9.5 and 10.1, decision K25), on today's user pool. An appointment, an actor (`{ id, role }`) and an event's `recipients` store the person's `sub` and no username (8.1, 13.2, 15); the Administrator's answers carry `user: { userId, givenName, familyName }`, read in Cognito once per answer, or `null` for an account that is gone, and a User's own carry none (8.1, 11.5); a booking for a User and the list's filter take `userId` (R-BOOK-01, 11.1, 11.2), so the filter no longer reaches an earlier account of the same username; an account in no group is `404` as a booking's target; `AppointmentConflict` carries `userId` (11.3); `GET /users` answers each `userId` (10.1); the deleted-user marker holds no username (10.2); the log lines carry `userId` where `username` was (14.5). |
| v24 | 2026-11-29, open | `docs/MULTI_CALENDAR_PLAN.md` step cal6: **the roles come from the links** (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 8 and 9; `docs/ARCHITECTURE.md` sections 3 and 4). The Administrator and a User are the people whose accepted link to the calendar has the role `admin` or `user`, and a super-user acts as the Administrator (2, 4); every calendar handler asks the gate `enterCalendar`, and a person who is nothing on the calendar gets `404 calendar_not_found` (4, 11, 14.2). A booking's target must hold an accepted link with the role `user`, otherwise `404 user_not_found`; `409 target_not_user` is answered nowhere (R-BOOK-01, 8.2, 11.1, 11.3). `GET /users` gives way to `GET /calendars/{calendarId}/users` (D14, 10.1, route 21) and `DELETE /users/{username}` is removed, the deleted-user marker staying in the library with no handler that writes it (10.2). The Cognito permission of a calendar function is `AdminGetUser` alone (14.1, 14.4). The journeys make their people straight in the local stack; AC-29 and AC-32 have no journey (18.2, 18.3); the smoke test of 18.4 is not yet brought to the new accounts. |
| v25 | 2026-11-29, open | `docs/MULTI_CALENDAR_PLAN.md` step cal8: **every route under its calendar** (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.4; `docs/ARCHITECTURE.md` sections 3 and 4). The 20 routes of 11.1 move to `/calendars/{calendarId}/…`, and the view, route 15, is `GET /calendars/{calendarId}/view` where it was `GET /calendar`; bodies, answers and the rules of sections 5 to 9 are unchanged. A handler reads the calendar of its path (`400 invalid_request` when it is not a ULID, 11.2), asks the gate for that calendar and answers `404 calendar_not_found` before any other part of the request is read (4, R-PERM-01, 11, 14.2, 17). Every path of this document is the new one, but those of section 16 (the front-end services), 18.4 (the smoke test), 19 and 21, which describe work not yet brought to the new paths or work that is finished. |
| v26 | 2026-11-29, open | `docs/MULTI_CALENDAR_PLAN.md` step cal9: **busy in another calendar, removing a User and leaving** (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 4.4, 6.2, 6.3, 10.3 and 10.4; `docs/ARCHITECTURE.md` sections 4, 5.3 and 6.4). R-BOOK-12, `user_busy`, is checked over every calendar of the person, on the person's booked times, with one answer wherever the appointment in the way is; a booking and a change take two locks, the calendar's and the person's (8.2, 8.4, 13.4). R-BOOK-10 is the link's check, in the place of the deleted-user marker, which is gone (8.2, 13.2, 13.4). The view gains `busyElsewhere`, and a User is offered no slot at a time they are busy in another calendar (R-SLOT-03, R-VIEW-01, R-VIEW-02, 11.6 and its example). Section 10.2 is the removal of a User and a User's leaving, inside one calendar, in chunks of 30, with `cancelReason` `user_removed`, which takes the place of `user_deleted`, and the new rules R-DEL-03 to R-DEL-05 (8.1, 10.2, 11.5, 15.1, 17, AC-29). The items of a person's lock and booked times, and the sizes of the transactions: booking 7, change 9, cancel 4, a removal's chunk at most 94 (13.2, 13.4). The life of an appointment in 8.1 is redrawn as a flowchart. Decision D19 and trade-off T10 keep their words, of a deleted User and of the marker: they record what was decided then. |
| v27 | 2026-11-29, open | `docs/MULTI_CALENDAR_PLAN.md` step cal16: **sections 16 and 18.4 brought to the code.** 16.2: each service of a calendar is made for one calendar, whose identifier it is given once, and calls the routes under `/calendars/{calendarId}`; `UsersService` lists, invites, sends an invitation again and removes, by `userId`. 16.3, 16.5 and 16.8: no username; the paths as they are. 18.4: the smoke test plays the calendar's journey in a throw-away calendar of its own, which it deletes, so it no longer searches a real calendar for a free hour and leaves no history; `docs/ARCHITECTURE.md` section 9.3 describes the whole script. No rule, route or answer changes. |
| v28 | 2026-12-01 | `docs/GDPR_PLAN.md` step y4: **history is kept for 24 months, an event for 60 days.** Decision D17, sections 8.1, 10.2, 13.1 and 15: the retention, a daily function with no route, deletes an appointment 24 months after its day, with its pointer and booked time, and a calendar event 60 days after it was written (`docs/ARCHITECTURE.md` section 4, "Retention"). `replaces` and `replacedBy` may name an appointment that is gone. No route, no field and no rule of the calendar changes. |

---

## 1. Purpose and scope

### 1.1 What this document is

The application has one Administrator and up to about ten Users (architecture N6). This
document specifies a **shared calendar**: the Administrator publishes when and where they are
available, and Users book appointments with the Administrator inside that availability. A place
may take several Users at the same time, each with an appointment of their own, up to the
capacity of its type (D24).
The Administrator can also book, move and cancel appointments on a User's behalf.

The document defines **what** the feature does (sections 4 to 10: rules with stable ids such as
`R-BOOK-03`) and **how** it fits the existing system (sections 11 to 17: API contract, shared
types, data model, Lambda functions, front-end services). Like Hello World, the new functionality
follows the existing pattern: one route = one Lambda function with its own IAM role, the contract
in `shared/`, AWS access only through `backend/src/lib`, and one front-end service class per remote
area following `docs/FRONTEND_SERVICES.md` section 3. Every departure from that pattern is listed,
with its reason, in section 20.

On any conflict `docs/ARCHITECTURE.md` wins until it has been updated. Section 19 lists the changes
this feature makes to the existing documents and code, so that the architect can merge this
specification into them.

### 1.2 In scope

- Availability types, weekly patterns, date overrides and one-off windows, all managed by the Administrator.
- Computing the effective availability and the free slots.
- Booking, cancelling and changing appointments, by the Administrator and by Users, under configurable rules.
- Calendar settings that the Administrator can change.
- Listing Users (needed so the Administrator can book for a User).
- What happens to a User's appointments when the User is deleted.
- An appointment event log, written now so that **e-mail notifications can be added later
  without redesign** (section 15).
- The back end, the shared contract, and the front-end services layer.

### 1.3 Out of scope (v1 of the calendar)

| Item | Note |
|---|---|
| The user interface (screens, components) | Waits for `docs/FRONTEND_ARCHITECTURE.md`. Section 16.8 lists the functional needs of the views. |
| Any notification: e-mail, SMS, push, in-app | **A future feature.** The design must not make it harder (section 15). |
| Date-range closures (e.g. "holidays 1–20 August") as a single operation | v1: one empty override per date (the front end can loop). Follow-up in section 21. |
| Recurrences other than weekly (fortnightly, monthly, …) | Follow-up in section 21. |
| Several Administrators / several calendars | One Administrator, one calendar (decision D20). |
| Group appointments (one appointment for several Users) | An appointment is between one User and the Administrator. Several Users may each hold their own appointment at the same time, up to the type's capacity (D24). |
| Waiting lists, payment, external calendar sync (iCal, Google) | — |
| Changing the calendar's time zone after data exists | It is a deployment parameter. Changing it would move every stored pattern, so it is an operation that needs its own design. |

---

## 2. Glossary

| Term | Meaning |
|---|---|
| **Administrator** | The one person whose accepted link to the calendar has the role `admin` (architecture section 3). Owner of the calendar. A super-user, a person in the Cognito group `superuser`, acts as the Administrator on every calendar. |
| **User** | A person whose accepted link to the calendar has the role `user`. |
| **Calendar time zone** | The one IANA time zone (e.g. `Europe/Rome`) in which every local date and time of the calendar is meant. |
| **Local date** | A calendar date in the calendar time zone, `YYYY-MM-DD`. |
| **Local time** | A wall-clock time in the calendar time zone, `HH:mm`, in 5-minute steps (D32). |
| **Instant** | An absolute point in time, ISO-8601 UTC with milliseconds and `Z`, e.g. `2026-11-16T07:00:00.000Z`. |
| **Availability type** | A named kind of availability, usually a place: "Studio", "Swimming Pool". |
| **Capacity** | How many people a type holds at the same time: 1 to 100, default 1 (D24). |
| **People in an interval** | The most active appointments that overlap at one instant of the interval: their peak, not their sum (D25, R-SLOT-02). |
| **Places left** | A slot's capacity minus the people in it, never below 0. |
| **Window** | An interval of one local date, `[start, end)` in local time, with a type, lasting a whole number of hours from any 5-minute start (D33): "Monday 16 Nov 2026, 08:00–12:00, Studio", or 09:05–11:05. |
| **Weekly pattern** | A rule that yields one window on a given weekday, every week, within a validity period. |
| **Date override** | For one local date, an explicit list of windows that **replaces** that date's pattern windows (an empty list means "not available that day"). |
| **One-off window** | A window defined for one specific date, **in addition to** the pattern or override windows. |
| **Effective windows** | A date's windows once patterns, override and one-offs have been combined, with adjacent windows of the same type merged (section 6.6). |
| **Slot** | An hour `[s, s + 60 min)` lying inside one effective window, `s` the window's start or a whole number of real hours after it (R-SLOT-01, D33): the window 09:05–11:05 has the slots 09:05 and 10:05. |
| **Free slot** | A slot with a place left: the people in it are fewer than its type's capacity (R-SLOT-02). |
| **Appointment** | A booking between one User and the Administrator: a start, an end, a type, an optional note, and a status (`booked` or `cancelled`). |
| **Active appointment** | An appointment with status `booked`. |
| **Ended appointment** | An appointment whose end is not after now (`end ≤ now`). |
| **Change** | Cancelling an appointment and booking a new one, as a single operation. |
| **Notice (cancellation notice)** | The minimum time between now and an appointment's start for a User to be allowed to cancel or change it. |
| **Calendar event** | An immutable record of something that happened to an appointment (booked, cancelled, changed, note updated), kept for audit and for future notifications. Not to be confused with an appointment. |

---

## 3. Product Owner decisions (interview of 2026-11-10)

The Product Owner accepted every proposed default and added one directive: **e-mail
notifications will be added as a future feature, so no decision may make them harder to add.**

| # | Topic | Decision |
|---|---|---|
| D1 | Time zone | One IANA time zone for the whole calendar, set as a deployment parameter. Instants are stored in UTC. Patterns are in local wall-clock time, so they stay right across daylight-saving changes. |
| D2 | Granularity | Windows and the Administrator's custom appointment times use 5-minute steps (D32); a window lasts whole hours (D33). Users only book the hours counted from a window's start (D33). |
| D3 | Availability types | A catalogue the Administrator manages (create, rename, delete). Each type has a name and a capacity (D24). A type that is still in use cannot be deleted. |
| D4 | Patterns | Weekly only: weekday, start, end, type, "valid from" and optional "valid until". |
| D5 | Overrides | Per date: an explicit list of windows that replaces the pattern windows of that date; an empty list = not available. The pattern itself is unchanged. Date-range closure: not in v1. |
| D6 | Overlaps | No two windows of the same date may overlap, whatever their source or type. |
| D7 | Editing availability with existing appointments | Rejected with the list of affected appointments. The Administrator cancels or moves them first. |
| D8 | Slots | An hour fully inside one window, counted from the window's start (D33), with a place left: with the default capacity of 1, overlapping no active appointment (D24, D25). No break between appointments. |
| D9 | Visibility | A User sees free slots (with type) and their own appointments; others' appointments are "not free" where they fill a time (D29), without names. The Administrator sees everything. |
| D10 | Booking window | Settings: minimum booking notice (default 0 h) and booking horizon (default 8 weeks). The Administrator is exempt. |
| D11 | Limit per User | Setting "max future appointments per User", default unlimited. The Administrator is exempt. |
| D12 | Administrator's custom times | Inside one window, no overlap, 5-minute steps, at least 5 minutes (D32). |
| D13 | Note | Optional free text, at most 500 characters, visible to and editable by both parties. |
| D14 | Users list | `GET /calendars/{calendarId}/users`, Administrator only: the calendar's links with the role `user`, sorted by e-mail address (10.1). |
| D15 | Cancellation notice | One global setting in hours, before the start, default 24. Within it, a User can neither cancel nor change. |
| D16 | Change | Atomic: cancel old + book new, or nothing. User: notice on the old, booking rules on the new. |
| D17 | History | Cancelled appointments are kept (who, when). Past appointments are read-only. The Administrator can cancel any appointment that has not ended. History is kept for 24 months: an appointment, booked or cancelled, is deleted 24 months after its day (v28, `docs/ARCHITECTURE.md` section 4, "Retention"). |
| D18 | Notifications | None in v1. **Future: e-mail; the design must make it easy** (section 15). |
| D19 | User deleted | Their future appointments are cancelled automatically; past ones stay as history. |
| D20 | Administrator | Exactly one; the calendar is theirs. |
| D21 | Database | A new DynamoDB table `calendar`, in the same DynamoDB (same local emulator, same web UI, same free tier). |
| D22 | Scope | Rules, API contract, data model, back end and front-end services. UI out of scope except its functional needs. A week view fetches a date range of up to 31 days. |
| D23 | Settings | Changed by the Administrator through the API (`GET`/`PUT /calendars/{calendarId}/settings`). |

Decisions D24 to D31, the capacity of a type, were taken by the Product Owner on 2026-11-24
(`docs/CAPACITY_PLAN.md` sections 2 and 3), built by `docs/CAPACITY_PLAN.md` and deployed on the
same day.

| # | Topic | Decision |
|---|---|---|
| D24 | Capacity | Each type holds 1 to 100 people at the same time, default 1, which is the calendar of D8. Set when the type is created, changed when it is edited. |
| D25 | Counting | The people in an interval are their peak: the most appointments present at one instant. With a capacity of 2, 10:00–10:30 and 10:30–11:00 leave one place in the slot 10:00–11:00; 10:00–10:30 and 10:15–11:00 fill it. |
| D26 | Going over the capacity | Only the Administrator, and only by saying so: a booking into a full slot is refused with `409 slot_taken` for the Administrator too, who sends it again with `overbook: true`. Nobody overbooks by mistake. |
| D27 | One place per person | A User never holds two active appointments at the same time, whatever the type; `overbook` does not lift it. |
| D28 | Capacity lowered | Allowed at any time; nothing is cancelled (as R-SET-03). A slot with more people than its new capacity takes no booking until people leave. |
| D29 | What a User sees | The places left of a slot, never who holds the others (D9 stands). A time is `busy` only when it is full. |
| D30 | The Administrator's full slots | Shown to the Administrator with no place left, so that a full slot can be booked over its capacity. A User never gets a full slot. |
| D31 | A forced booking is not marked | Nothing is stored about a booking over the capacity: `createdBy` already says the Administrator made it, and "over the capacity" is a fact of one moment, since the capacity can change afterwards (D28). The event of section 15.2 is unchanged. |

Decision D32, the time step, was taken by the Product Owner on 2026-11-25
(`docs/SLOT_STEP_PLAN.md` sections 2 and 3). It restates D2 and D12, which first said 15 minutes.

| # | Topic | Decision |
|---|---|---|
| D32 | The time step | The Administrator's times (the start and the end of a weekly pattern, of a window of a date override, of a one-off window and of a custom appointment) lie on 5-minute steps of the local clock, so that a window may open at 09:05 and an appointment run 10:10–10:35; a custom appointment lasts at least one step, 5 minutes. The slot does not change (R-SLOT-01): a User books slots of 60 real minutes, which D33 counts from the start of the window. Every time stored before lies on a quarter hour, which is on the 5-minute step too: nothing is migrated. The step is written once, `TIME_STEP_MINUTES` in `shared/src/calendar/defaults.ts`, for the server and the page. |

Decision D33, windows of whole hours, was taken by the Product Owner on 2026-11-25
(`docs/WINDOW_HOURS_PLAN.md` sections 2 and 3), after the release of D32 showed that a window
09:05–10:05 offered a User no slot. It restates R-SLOT-01 and D32's sentence on the slot.

| # | Topic | Decision |
|---|---|---|
| D33 | Windows of whole hours | A window (of a weekly pattern, of a date override, a one-off window) lasts a whole number of hours on the local clock, from any 5-minute start: 09:05–11:05 yes, 09:05–10:30 no; anything else is `400 invalid_request` naming the field `end`, as every refusal of a schema names its field (the shared schema's own message, "end must be a whole number of hours after start", is what the page and the assistant's tools read). A User's slots are the hours counted from the start of the effective window, 60 real minutes each: 09:05–11:05 gives 09:05 and 10:05. Windows of one type that touch are joined, as before (6.6), and the slots are counted from the start of the joined window. On the nights the clocks change, the window is whole hours on the local clock and its slots are 60 real minutes each from its start, as many as fit (R-SLOT-01). A block taken out of a window is widened until every piece left is whole hours (the assistant says which times it will use and asks first). A User's start on the 5-minute step that is not a slot is `409 outside_availability`, decided under the lock; before the lock a User's start is held to the 5-minute step only, like the Administrator's. The slot keeps its 60 real minutes. Windows already stored that are not whole hours are not changed by code: a read-only check lists those in the cloud, and the operator deletes them before the release. |

---

## 4. Actors and permissions

Role resolution is the architecture's (architecture section 3): the role is read from the caller's
link to the calendar at every request, and a super-user acts as the Administrator. The calendar is
the one the route's path names, `/calendars/{calendarId}/…`: a handler works on that calendar and
on no other. A person who is nothing on it (a pending or declined link, or none) gets
`404 calendar_not_found` on every calendar route, before anything else of the request is read;
a User on an Administrator's route gets `403 forbidden`.

| Capability | Administrator | User |
|---|---|---|
| Read settings | yes | yes (needed to explain the rules to the User) |
| Change settings | yes | no |
| List availability types | yes | yes |
| Create / edit (name, capacity) / delete availability types | yes | no |
| Manage weekly patterns, date overrides, one-off windows | yes | no |
| See the calendar (windows, free slots) for a date range | yes, with the source of every window | yes, without sources |
| See appointments | all, with the User's name | own only; others' count in a slot's places left, and a full time appears as an anonymous "busy" interval |
| Book | for any User; any free slot or custom times inside one window; no notice, horizon or limit; over the capacity with `overbook` (R-BOOK-13) | for themself only; free slots, counted from a window's start (R-SLOT-01); notice, horizon and limit apply; never over the capacity |
| Cancel | any active appointment not yet ended | own active appointment, only with enough notice |
| Change | any active appointment not yet ended | own, with notice on the old one and booking rules on the new one |
| Edit the note | any active appointment not yet ended | own active appointment not yet ended |
| List Users | yes | no |

Rule **R-PERM-01**: a User asking for another User's appointment by id gets `404
appointment_not_found`, not 403, so ids cannot be probed. An appointment is looked for in the
calendar of the path alone: the id of an appointment of another calendar is `404
appointment_not_found` too, and a person who is nothing on the path's calendar gets `404
calendar_not_found` before the appointment's id is read.

---

## 5. Time model

**R-TIME-01 — One time zone.** The calendar time zone is the deployment parameter
`CalendarTimeZone` (default `Europe/Rome`, see assumption A1). Every Lambda receives it as
`CALENDAR_TIME_ZONE` and checks it at cold start (`Intl.DateTimeFormat` must accept it); an invalid
value makes every calendar request answer `500 internal_error`, which fires the existing 5xx alarm.
The API exposes it in the settings (section 9) and in every calendar view response.

**R-TIME-02 — Representations.**

| Kind | Format | Used for |
|---|---|---|
| Local date | `YYYY-MM-DD`, a real calendar date | pattern validity, overrides, one-off windows, query ranges |
| Local time | `HH:mm`, minutes on 5-minute steps (`00, 05, … 55`, D32); `24:00` allowed as an **end** only | window start/end |
| Weekday | integer `1` (Monday) … `7` (Sunday), ISO 8601 | patterns |
| Instant | ISO-8601 UTC, `YYYY-MM-DDTHH:mm:ss.sssZ` | appointments, computed windows and slots, audit timestamps |

An appointment is stored and exchanged as instants. The 5-minute rule applies to the **local**
time of those instants, so they hold for any zone, including the rare zones whose
UTC offset is not a whole hour.

**R-TIME-03 — Converting local to UTC.** A local date + local time becomes an instant in the
calendar time zone with the "compatible" rule (the one JavaScript's Temporal uses):
- a local time that does not exist (the hour skipped when clocks go forward) is moved forward by
  the length of the gap (e.g. 02:30 on the spring-forward night → 03:30);
- a local time that occurs twice (when clocks go back) takes the **earlier** occurrence.

Durations are always measured in real elapsed minutes. A slot is therefore exactly 60 real
minutes. On the night clocks go forward, a window 01:05–04:05 holds two real hours and the slots
01:05–03:05 (60 real minutes, ending at local 03:05) and 03:05–04:05 (R-SLOT-01, D33). Availability at night is
not a realistic case, but the rule makes the code total.

**R-TIME-04 — "Today" and "now".** "Now" is the Lambda's clock. "Today" is the local date of now
in the calendar time zone. Every rule that says "future" or "past" compares with these two values,
computed once at the start of a request.

**R-TIME-05 — Week.** Weeks start on Monday (ISO 8601). Only the view layer uses this; the API
works with date ranges.

**R-TIME-06 — Helpers live in `shared/`.** The conversions (`toInstant(date, time, zone)`,
`localDateOf(instant, zone)`, `localTimeOf(instant, zone)`, `weekdayOf(date)`, `addDays(date, n)`)
are implemented once in `shared/src/calendar/time.ts` with the built-in `Intl` API only. No date
library: `Intl` exists in Node 22 and in every browser, and `shared/` may import only TypeScript
and `zod` (`docs/FOLDER_STRUCTURE.md` section 3). Unit tests cover a DST spring-forward day, a
fall-back day, and a zone with a non-whole-hour offset.

---

## 6. Availability

### 6.1 Availability types

| Field | Rule |
|---|---|
| `typeId` | ULID, generated by the server |
| `name` | 1–40 characters (counted as in 11.4) after trimming leading and trailing spaces; no control characters; unique among types, compared case-insensitively |
| `capacity` | an integer 1–100, default 1: how many people the type holds at the same time (D24) |
| `createdAt`, `updatedAt` | instants |


- **R-TYPE-01** Create: the name must be valid and unique (otherwise `409 type_name_exists`).
  At most 20 types exist at the same time (`409 limit_reached`).
- **R-TYPE-02** Edit: the name with the same rules, the capacity with R-TYPE-05; a capacity left
  out of the body keeps the stored one (11.4). Renaming takes effect everywhere at once, also in the
  display of existing appointments (an appointment shows the type's current name, section 8.1).
- **R-TYPE-03** Delete: refused with `409 type_in_use` while the type is referenced by any weekly
  pattern (whatever its validity), by an override or one-off window dated today or later, or by an
  active appointment that has not ended. Past references do not block: an appointment keeps a
  snapshot of the type name taken at booking, which is shown once the type no longer exists.
- **R-TYPE-04** Every window and appointment refers to an existing type. A body that names an
  unknown `typeId` gets `409 type_not_found`.
- **R-TYPE-05** Capacity: an integer from 1 to 100 (`400 invalid_request` otherwise); absent at
  creation, it is 1. It can be changed at any time, also below the people already booked in a
  future slot: no appointment is touched (D28), and that slot simply has no place left. Since the
  windows of a date never overlap (R-AV-01), two appointments that overlap lie in one effective
  window and share its type: the capacity that applies to a time is the capacity of the type of
  the window there.

### 6.2 Weekly patterns

| Field | Rule |
|---|---|
| `patternId` | ULID, generated by the server |
| `weekday` | 1–7 |
| `start`, `end` | local times, on 5-minute steps (D32), same day (`end` may be `24:00`); `end` is `start` plus a whole number of hours on the local clock, the same minutes (`24:00` counting as minute `00`): 09:05–11:05 yes, 09:05–10:30 no (D33). So no window starts after 23:00: 23:05 has no end of whole hours on its date |
| `typeId` | an existing type |
| `validFrom` | local date; the first date the pattern can apply |
| `validUntil` | local date or `null` (no end); when set, `validUntil ≥ validFrom`; inclusive |
| `createdAt`, `updatedAt` | instants |

- **R-PAT-01** A pattern yields a window on every date D with `weekday(D) = weekday` and
  `validFrom ≤ D ≤ validUntil` (or no upper bound), **unless D has a date override**.
- **R-PAT-02** The example "every Monday 08:00–12:00 at Studio and 14:00–18:00 at the Swimming Pool"
  is **two** patterns. One pattern = one window per week.
- **R-PAT-03** Create, update (full replacement of the fields above) and delete are allowed at any
  time. Their effect on past dates does not matter: past slots are never bookable, and past
  appointments keep their own times and type (assumption A3).
- **R-PAT-04** At most 50 patterns exist at the same time (`409 limit_reached`).
- To change a pattern "from next month on", the Administrator sets `validUntil` on the old
  pattern and creates a new one with the new `validFrom`. The API offers no shortcut for this; the
  view may do both calls.

### 6.3 Date overrides

| Field | Rule |
|---|---|
| `date` | local date, today or later (`409 date_in_past` otherwise); the key of the override |
| `windows` | 0–10 windows `{ start, end, typeId }`, local times as for patterns; stored and returned sorted by start. Two windows of one override that overlap are `409 availability_overlap` (6.5), not `400` |
| `updatedAt` | instant |

- **R-OVR-01** When a date has an override, **none** of the pattern windows apply on that date; the
  override's windows apply instead. An empty list means "no pattern availability that day".
- **R-OVR-02** Setting an override on a date that already has one replaces it (`PUT` semantics).
  Deleting it makes the patterns apply again.
- **R-OVR-03** Overrides do not remove one-off windows: those are added on top (section 6.5).
- Example from the brief: "for a certain week change the Monday availability to 9:00". On that
  Monday the Administrator sets an override with the windows `09:00–12:00 Studio` and
  `14:00–18:00 Swimming Pool`.

### 6.4 One-off windows

| Field | Rule |
|---|---|
| `windowId` | ULID |
| `date` | local date, today or later |
| `start`, `end`, `typeId` | as for patterns |
| `createdAt` | instant |

- **R-ONE-01** A one-off window adds availability on its date, whether or not the date has an override.
- **R-ONE-02** One-off windows are created and deleted, not edited. To change one, delete it and
  create a new one (this keeps the route count down; the view can offer "edit" as these two calls).
  A one-off window dated before today cannot be deleted (`409 date_in_past`, as for an override):
  past availability is not edited (R-AV-02).
- **R-ONE-03** At most 10 one-off windows per date.
- Example from the brief: "15:00–17:00 on Monday 9 November 2026" is a one-off window.

### 6.5 Combining the sources

For a local date D, the **defined windows** are:

```
base(D)    = override(D).windows               if D has an override
           = windows of the patterns valid on D otherwise
defined(D) = base(D) ∪ oneOffWindows(D)
```

**R-AV-01 — No overlap (D6).** The defined windows of a date never overlap: for any two windows
`[s1, e1)` and `[s2, e2)`, either `e1 ≤ s2` or `e2 ≤ s1`. Touching windows (`12:00` end, `12:00`
start) are allowed, also with different types. Windows are compared as the local times that define
them (`HH:mm` of one date), not as instants: on the night clocks go forward, `02:00–03:00` and
`03:00–04:00` do not overlap, although both start at the same instant. Two patterns overlap only if
their windows overlap and they share at least one date: the same weekday, inside both validity
periods. Every write that could create an overlap is
rejected with `409 availability_overlap`, and the response's `message` names the date and both
windows. The writes and their checks:

| Write | Checked against |
|---|---|
| Create / update a pattern | Every other pattern with the same weekday and an intersecting validity period that contains at least one date of that weekday (an overlap on any date, past dates included, is an overlap). And, for every date from today on within the pattern's validity that has **no override**, the one-off windows of that date. |
| Set an override on D | Its own windows among themselves, and the one-off windows of D. |
| Create a one-off window on D | The current `base(D)` and the other one-off windows of D. |
| Delete an override on D | The pattern windows that apply again on D, against the one-off windows of D. |

**R-AV-02 — The rule cannot be broken from the past.** A pattern's overlap check against one-off
windows considers dates from today on only. One-off windows and overrides cannot be dated in the
past, nor set or deleted once their date is past (`409 date_in_past`).

### 6.6 Effective windows

The **effective windows** of D are the defined windows of D, converted to instants (R-TIME-03),
sorted by start, with **adjacent windows of the same type merged** (end of one = start of the
next). Example: `08:00–10:00 Studio` and `10:00–12:00 Studio` (from a pattern and a one-off window)
form one effective window `08:00–12:00 Studio`. Likewise `09:05–10:05 Studio` and
`10:05–12:05 Studio` form `09:05–12:05 Studio`, whose slots are counted from its start: 09:05, 10:05
and 11:05 (R-SLOT-01, D33).

Effective windows are computed on every request, never stored. This is cheap: there are at most
50 patterns, and a date has at most 10 + 10 windows.

### 6.7 Editing availability when appointments exist (D7)

**R-AV-03 — Conflict rule.** A write to availability (any row of the table in 6.5, deleting a
pattern or a one-off window, setting or deleting an override) is computed against the calendar
*as it would be after the write*. Every active appointment that has not ended (`end > now`,
including one in progress) must still lie entirely inside one effective window **of the same type**
as the appointment. If one or more do not, the write is rejected with `409 availability_conflict`,
and the body lists them:

```json
{
  "error": "availability_conflict",
  "message": "2 appointments would fall outside the availability",
  "conflicts": [
    { "appointmentId": "01JC…", "userId": "5f0c1d2e-3a4b-4c5d-8e6f-7a8b9c0d1e2f", "start": "2026-11-16T09:00:00.000Z", "end": "2026-11-16T10:00:00.000Z" }
  ]
}
```

The list is sent only to the Administrator, who is the only one allowed to write availability.

**R-AV-04** Extending availability (a longer window, a new window) never conflicts. Changing a
window's type is a conflict for the appointments inside it: the place would change under the User's
feet.

**R-AV-05** Rule R-AV-03 is checked in the same serialized transaction as the write (section
13.4), so a booking made at the same moment cannot slip through.

---

## 7. Slots

**R-SLOT-01 — Definition.** A slot is an interval `[s, s + 60 min)` where:
1. `s` is the start of an effective window, or a whole number of real hours (60 real minutes
   each) after it (D33);
2. the interval lies entirely inside that effective window;
3. its type is that window's type.

A window 08:05–11:05 yields the slots 08:05, 09:05 and 10:05; a window 08:00–12:00 yields 08:00,
09:00, 10:00 and 11:00. Windows that touch are joined first (6.6), so the slots run on from the
start of the joined window. The Administrator may still book any custom times inside a window
(R-BOOK-08). A window stored before D33 that is not whole hours (one dated in the past, which can
no longer be changed) yields as many slots as fit from its start: 08:30–12:00 yields 08:30, 09:30
and 10:30.

Real minutes count, not the hours of the clock. On the night clocks go forward in `Europe/Rome`
(2027-03-28), a window 01:05–04:05 holds two real hours and gives two slots: 01:05 (ending at local
03:05) and 03:05. On the night clocks go back (2026-10-25), the repeated local hour gives two slots
with the same local start, one real hour apart, one per UTC offset: a window 01:05–04:05 holds four
real hours and gives four slots, 01:05 (+02:00), 02:05 (+02:00), 02:05 (+01:00) and 03:05 (+01:00);
a window 01:00–04:00 likewise gives 01:00, 02:00 twice and 03:00. Each lasts 60 real minutes, and
all of them are free and bookable like any other slot. An instant names each slot without
ambiguity.


**R-SLOT-02 — Free.** The *people in* an interval are the most active appointments that overlap
at one instant of it: their peak, not their sum (D25). Overlap is computed on real instants (`[a, b)`
and `[c, d)` overlap when `a < d` and `c < b`), so two appointments that touch are never present at
the same instant. A slot is free when the people in it are fewer than the capacity of its type
(R-TYPE-05); its **places left** are `capacity − people`, never below 0. There is no break between
appointments (D8). With a capacity of 1 a slot is free exactly when it overlaps no active
appointment.

**R-SLOT-03 — Bookable by a User.** A free slot can be booked by a User when, in addition:
- it overlaps none of the User's own active appointments, in this calendar or in another
  (R-BOOK-12; the view's `busyElsewhere`, 11.6);
- `start > now` and `start − now ≥ minBookingNoticeHours` (R-BOOK-04);
- `localDateOf(start) ≤ today + bookingHorizonDays` (R-BOOK-05).

**R-SLOT-04 — Offered to the Administrator.** The slots shown to the Administrator need only
`start > now`, and include the full ones, with no place left (D30): the Administrator may book one
over its capacity (R-BOOK-13). The Administrator can also book custom times that are not slots
(R-BOOK-08).

**R-SLOT-05 — Partial occupation.** If the Administrator books 10:00–10:30, that half hour counts
one person in the slot 10:00–11:00. With a capacity of 1 the slot is no longer free for Users, and
the remaining half hour can only be booked by the Administrator with custom times. With a capacity
of 2 the slot still has one place left.

**R-SLOT-06 — Busy.** What a User sees of the others' appointments, without names (D29): the
maximal intervals of the date in which the people present at every instant (all active
appointments, the User's own included) are at least the capacity that applies there, with the
times of the User's own appointments taken out, since the view shows those apart. The capacity
that applies at an instant is that of the type of the effective window holding it, or 1 where no
window of an existing type holds it (a past appointment under availability changed since, A3).
With a capacity of 1 this is the others' appointments, except that two of them that touch make
one interval. The Administrator gets no `busy`: they see the appointments themselves.

Example: the Swimming Pool has a capacity of 3 and a window 14:00–16:00. alice and bob book 14:00.
carol sees the slot 14:00 with 1 place left and the slot 15:00 with 3, and nothing `busy`. carol books
14:00: the slot is full. dan no longer gets the slot 14:00, and sees 14:00–15:00 as `busy`. The
Administrator still sees it, with no place left, and may book dan into it with `overbook: true`: four
people, one over the capacity. alice cannot book 14:00 a second time, nor may the Administrator book
her there again, forced or not (R-BOOK-12).

---

## 8. Appointments

### 8.1 Data

| Field | Meaning |
|---|---|
| `appointmentId` | ULID, generated by the server |
| `userId` | the identifier of the User, the Cognito `sub` of the account. It is how a person is named everywhere (v23): no username and no name is stored with an appointment |
| `user` | in the Administrator's responses only: `{ userId, givenName, familyName }`, the first and last name read in Cognito when the answer is made, or `null` when the person is not among the calendar's accepted Users any more ("former user"). A User's own responses have no `user` |
| `start`, `end` | instants |
| `date` | local date of `start` (an appointment never crosses midnight, since it lies inside one window) |
| `typeId` | the type of the window it lies in |
| `typeName` | in responses: the type's current name, or the snapshot if the type was deleted |
| `typeNameAtBooking` | snapshot (internal) |
| `note` | string of 1–500 characters, or `null` |
| `status` | `booked` or `cancelled` |
| `createdAt`, `createdBy` | instant; `{ id, role }` of whoever booked, `id` the caller's `sub` |
| `updatedAt`, `updatedBy` | last change of any kind (note or status) |
| `cancelledAt`, `cancelledBy`, `cancelReason` | set when cancelled; `cancelReason` ∈ `cancelled` (an explicit cancel), `changed` (replaced by a change), `user_removed` (its User removed from the calendar, by the Administrator or by leaving it: section 10.2, D19) |
| `replaces`, `replacedBy` | appointment ids linking the two halves of a change, or `null`. An id may name an appointment that is gone: the two halves start at different times, and each is deleted 24 months after its own day (D17) |
| `cancellableUntil` | in responses only, for a User caller on a `booked` appointment: `start − cancellationNoticeHours`, i.e. the last instant at which the User may cancel or change (already in the past once that moment has passed, ended appointments included); `null` on a `cancelled` appointment and in every answer to the Administrator (v10) |
| `version` | internal optimistic-locking counter |

Lifecycle:

```mermaid
%%{init: {'theme': 'default'}}%%
flowchart LR
  subgraph life [The life of an appointment]
    N([no appointment])
    B[booked<br/>its note may be edited until its end]
    C[cancelled]
    E[ended<br/>not stored]
    N -- 1 book --> B
    B -- 2 cancel --> C
    B -- 3 change --> C
    B -- 4 User removed --> C
    B -- 5 time passes --> E
  end
```

| Arrow | Who | What happens |
|---|---|---|
| 1 | a User, or the Administrator for a User | The appointment is written `booked` (8.2) |
| 2 | its User, or the Administrator | `cancelled`, with `cancelReason` `cancelled` (8.3) |
| 3 | its User, or the Administrator | `cancelled`, with `cancelReason` `changed` and `replacedBy` the new appointment's id (8.4) |
| 4 | the Administrator removes the User, or the User leaves the calendar | `cancelled`, with `cancelReason` `user_removed`, when it has not ended (10.2) |
| 5 | nobody | `end ≤ now`: the appointment has ended. It stays `booked` |

"Ended" is derived from the clock, not stored: it is a read-only look at a booked appointment. An
ended appointment cannot be changed in any way.

**An appointment `booked` has exactly one booked time of its person** (section 13.2): an item
that says "this person is taken from `start` to `end`", written with the booking and deleted with
the cancellation, whatever the arrow. A person's booked times, over every calendar, are what
R-BOOK-12 is checked on.

### 8.2 Booking

Request: `{ start, end?, userId?, note?, overbook? }` (section 11.7).

| Rule | User | Administrator | Error if broken |
|---|---|---|---|
| **R-BOOK-01** `userId`: the User the appointment is for, by identifier (v23) | must be absent or the caller's own `sub` | required; must be the `sub` of a person who holds an accepted link with the role `user` to the calendar | `400 invalid_request` (admin, absent) · `404 user_not_found` (admin, anyone else: the Administrator, a super-user, a person whose link is pending or declined, a person of another calendar, an identifier nobody has) · `403 forbidden` (User naming someone else) |
| **R-BOOK-02** Times | `start` on a 5-minute local step (D32); `end` absent or `start + 60 min`; whether `start` is a slot is R-BOOK-06's | `start` and `end` on 5-minute local steps (D32); `end` defaults to `start + 60 min` (then `start` may be any 5-minute step); `end − start ≥ 5 min` | `400 invalid_request` |
| **R-BOOK-03** In the future | `start > now` | `start > now` | `409 booking_in_past` |
| **R-BOOK-04** Minimum notice | `start − now ≥ minBookingNoticeHours` | exempt | `409 booking_notice_too_short` |
| **R-BOOK-05** Horizon | `localDateOf(start) ≤ today + bookingHorizonDays` | exempt | `409 booking_beyond_horizon` |
| **R-BOOK-06** Inside availability | inside one effective window, and `start` the start of one of that window's slots (R-SLOT-01, D33); the appointment takes that window's type | inside one effective window; the appointment takes that window's type | `409 outside_availability` |
| **R-BOOK-07** Places | the people in `[start, end)` (R-SLOT-02) are fewer than the capacity of the window's type (R-BOOK-06) | same, unless `overbook` is `true` (R-BOOK-13) | `409 slot_taken` |
| **R-BOOK-08** Custom times | — (forbidden by R-BOOK-02) | allowed, subject to R-BOOK-06/07/12 (D12) | — |
| **R-BOOK-09** Limit | the User's active appointments with `start > now`, **before** this booking, are fewer than `maxFutureAppointmentsPerUser` (when not `null`) | exempt | `409 appointment_limit_reached` |
| **R-BOOK-10** Still a User of the calendar | at the moment of the write, the target User holds an accepted link with the role `user` to the calendar: the link's check, a condition of the transaction (13.4). It refuses a User removed, or who left, between the reads and the write (section 10.2) | same | `404 user_not_found` |
| **R-BOOK-11** Note | optional; trimmed; empty → `null`; at most 500 characters (counted as in 11.4); no control characters except line feed | same | `400 invalid_request` |
| **R-BOOK-12** One place per person | no active appointment of the target User overlaps `[start, end)`, **in this calendar or in any other calendar of the person** (D27; `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 6.2). It is checked on the person's booked times (13.2) | same; `overbook` does not lift it | `409 user_busy`, the same code and sentence wherever the appointment in the way is, with no appointment named |
| **R-BOOK-13** Going over the capacity | `overbook` absent or `false` | `overbook: true` lifts R-BOOK-07, and nothing else (D26) | `403 forbidden` (a User sending `true`) |


The checks run in this order, after the gate of section 4 (`404 calendar_not_found`), and the
first that fails decides the answer, so the same request always gets the same error:

1. the body's shape, including the note of R-BOOK-11 and the instant form of 11.4 (`400
   invalid_json` / `invalid_request`);
2. the parts of R-BOOK-01 that need only the body and the caller: a User naming someone else (`403
   forbidden`), the Administrator's `userId` absent (`400`); then R-BOOK-13, a User sending
   `overbook: true` (`403 forbidden`);
3. R-BOOK-02 (`400`);
4. the Administrator's target, looked for by its `sub` as a link to the calendar (R-BOOK-01:
   `404 user_not_found` unless the link is accepted with the role `user`), before the locks, so
   a lock retry does not repeat it;
5. inside the locked attempt, under the calendar's lock and the person's (13.4), on the data read
   in it: R-BOOK-03, 04, 05, 06, 12, 07, 09; for a User, R-BOOK-06 includes that `start` is a slot
   of the window found, so a start on the step that is not a slot and a start outside every window
   get the same `409 outside_availability`; R-BOOK-12 is checked on the person's booked times in
   every calendar, read in the same attempt;
6. R-BOOK-10, as a condition of the booking transaction itself (13.4): a cancellation on that item
   answers `404 user_not_found` without a retry.

R-BOOK-12 comes before R-BOOK-07, so that the Administrator is never offered to go over the
capacity for a refusal that `overbook` cannot lift. `overbook: true` on a slot that has a place
left is not an error: the booking is made as without it.

**Busy in another calendar.** A person is one person in every calendar: nobody is booked twice
at one time. So R-BOOK-12 looks at every calendar the person has appointments in, and the two
locks make two bookings of one person at the same moment, in two calendars, take turns: exactly
one is written. The refusal tells nothing of the other calendar. It is the same `409 user_busy`
and the same sentence, "The User already has an appointment at this time", as for an appointment
of this calendar, and no appointment is named. It is the one thing an Administrator can learn of
a User's other calendars: that the User is taken at a time the Administrator tried to book
(section 17).

R-BOOK-08 is a permission, not a check: R-BOOK-02 applies it. A User books on the `sub` of their
token, which is also the `sub` whose link R-BOOK-10 checks.

Success: `201` with the appointment. A calendar event `appointment.booked` and the person's booked
time are written in the same transaction (sections 13.4 and 15).

### 8.3 Cancelling

| Rule | User | Administrator | Error |
|---|---|---|---|
| **R-CAN-01** Exists and visible | own appointment | any | `404 appointment_not_found` |
| **R-CAN-02** Active and not ended | `status = booked` and `end > now` | same | `409 appointment_not_active` |
| **R-CAN-03** Notice (D15) | `start − now ≥ cancellationNoticeHours` | exempt; may cancel an appointment already in progress | `403 cancellation_notice_too_short` |

Success: `200` with the cancelled appointment (`cancelReason: "cancelled"`). The row stays in
the table (D17). Event `appointment.cancelled`. Cancelling frees the time at once.

With the default notice of 24 h, an appointment on Tuesday at 10:00 can be cancelled by its User
until Monday at 10:00 (the comparison is `≥`, so exactly 24 h before is still allowed).

R-CAN-03 is the same instant as the response's `cancellableUntil`: the cancel is allowed while
`now ≤ start − cancellationNoticeHours`, compared to the millisecond with `now` read once per request.
A `now` one millisecond later is refused. A User's appointment in progress passes R-CAN-02 and is
refused by R-CAN-03 (v10).

The checks run in this order, and the first that fails decides (v10):

1. the path id is a ULID (`400 invalid_request`);
2. inside the locked attempt, on the appointment read in it: R-CAN-01 / R-PERM-01, absent or (for a
   User caller) a `userId` other than the `sub` of the token (`404 appointment_not_found`); R-CAN-02
   (`409 appointment_not_active`); for a User, R-CAN-03 (`403 cancellation_notice_too_short`).

The 404 comes first, so a User learns nothing about the status of someone else's appointment. The
lookup by id (13.2) runs inside the locked attempt: the pointer never changes, but the `APPT` item
does, and a retry must re-check it. The cancel writes, with the lock update and the event, an
`Update` of the `APPT` item that sets `status` `cancelled`, `cancelledAt` and `updatedAt` now,
`cancelledBy` and `updatedBy` the caller, `cancelReason` `cancelled` and `version` + 1, and the
`Delete` of the person's booked time (13.4). A cancellation frees time, so it takes the
calendar's lock alone, not the person's.

### 8.4 Changing (D16)

Request: `POST /calendars/{calendarId}/appointments/{id}/change` with `{ start, end?, note?, overbook? }`. The User of the
new appointment is always the User of the old one. To move an appointment to another User, the
Administrator cancels it and books a new one.

**R-CHG-01** A change must pass **all** of R-CAN-01 to R-CAN-03 for the old appointment and
**all** of R-BOOK-02 to R-BOOK-11 for the new one, with two adjustments:
- the checks of places and of one place per person (R-BOOK-07, R-BOOK-12) ignore the old
  appointment, so an appointment can be moved by half an hour or extended into its own time, also
  in a full slot;
- the limit (R-BOOK-09) does not count the old appointment.

Both adjustments are one: the new appointment is checked against the state, and against the
person's booked times, with the old one left out of both, by id (v11). The old one is always in that state (it passed R-CAN-02, so it has not ended). A
User at a limit of 1 can therefore move their only future appointment.

What the booking rules mean in a change (v11):
- R-BOOK-01: the User is the old appointment's (its `userId`). There is no `userId` in the body,
  and the account is not re-checked for being a plain User (Cognito is asked only for the names
  of the Administrator's answer, v23). R-BOOK-08 is applied by R-BOOK-02, as in a booking.
- R-BOOK-02: as in a booking for the caller's role; the Administrator's `end` absent is
  `start + 60 min`, not the old appointment's duration.
- R-BOOK-06: for a User, the new start is a slot of the window it lies in, as in a booking. The
  new appointment takes the type of the window it lies in, which may differ from the
  old one's; `typeNameAtBooking` is that type's name at the time of the change.
- R-BOOK-10: the link's check, on the old appointment's `userId`. A change by the Administrator
  of an appointment whose User has been removed (still `booked` only if the removal stopped
  before its cancellations, R-DEL-01) answers `404 user_not_found`.
- R-BOOK-12: over every calendar of the person, as in a booking, the old appointment left out.
- R-BOOK-13: `overbook` as in a booking; the Administrator may move an appointment into a full
  slot with `overbook: true`.
- A change to exactly the old times (and note) is allowed and written like any other: a new
  appointment and an event.
- The Administrator may change an appointment in progress (R-CAN-03 exempts them), but the new one
  must start in the future (R-BOOK-03): an appointment in progress can only be moved to a future
  start, never extended or shortened in place.

The checks run in this order, and the first that fails decides (v11):

1. the path id is a ULID (`400 invalid_request`);
2. the body: JSON, then `ChangeBody` with the note of R-BOOK-11 and the instant form of 11.4 (`400
   invalid_json` / `invalid_request`);
3. R-BOOK-13, a User sending `overbook: true` (`403 forbidden`);
4. R-BOOK-02 for the caller's role (`400`);
5. inside the locked attempt, under the calendar's lock and the lock of the old appointment's
   User (13.4), on the data read in it, the old appointment as in 8.3: R-CAN-01 /
   R-PERM-01 (`404 appointment_not_found`), R-CAN-02 (`409 appointment_not_active`), for a User
   R-CAN-03 (`403 cancellation_notice_too_short`, "Too late to change this appointment");
6. then the new one: R-BOOK-03, 04, 05, 06 (for a User, a slot's start), 12, 07, 09, with the
   adjustments of R-CHG-01;
7. R-BOOK-10, as a condition of the change transaction on the old appointment's `userId` (`404
   user_not_found`, without a retry).

The old appointment comes first: the 404 of R-PERM-01 must come before anything that depends on the
calendar, and the new appointment's checks depend on the old one (which appointment to leave out,
whose limit, whose booked times, whose link). An appointment already changed is `cancelled`, so a second change of it
is `409 appointment_not_active`. `replaces` and `replacedBy` are stored and answered, never followed:
no rule or read walks a chain in v1.

**R-CHG-02** Atomic: one transaction cancels the old appointment (`cancelReason: "changed"`,
`replacedBy` = new id) and creates the new one (`replaces` = old id); it deletes the old booked
time of the person and writes the new one. If any rule fails, nothing changes. Errors are those of 8.2 and 8.3.

**R-CHG-03** The note is carried over from the old appointment unless the request sets `note`
(`null` clears it).

Success: `201` `{ "cancelled": <old>, "booked": <new> }`. One event `appointment.changed`
carrying both.

### 8.5 Editing the note

`PATCH /calendars/{calendarId}/appointments/{id}` with `{ "note": "…" | null }`.

**R-NOTE-01** Allowed to the owner and to the Administrator while the appointment is active and
not ended (no notice applies: a note changes nothing in the schedule). Errors: `404
appointment_not_found`, `409 appointment_not_active`, `400 invalid_request`. Event
`appointment.note_updated`.

The checks run in the order of 8.3 (v10): the path id (`400`); the body, JSON then `NoteBody` with
the note of R-BOOK-11 (`400 invalid_json` / `invalid_request`); inside the locked attempt, R-PERM-01
(`404 appointment_not_found`, also for someone else's appointment: route 18 has no `403`), then
active and not ended (`409 appointment_not_active`). The write is an `Update` of `note`, `updatedAt`,
`updatedBy` and `version` + 1. A note equal to the stored one, after trimming (empty → `null`),
changes nothing: `200` with the appointment, no write, no event. Every `appointment.note_updated`
event is therefore a real change.

**R-NOTE-02** The note is personal data. It is never written to logs (section 14.5).

### 8.6 Listing and viewing

- **R-VIEW-01** A User sees their own appointments in every status and every time range: their
  history. Of others' active appointments they see only the places left of a slot and, where a
  time is full, anonymous `busy` intervals in the calendar view (D29). Of their own appointments
  in **other** calendars they see, in the view, `busyElsewhere`: the times and nothing else, and
  no slot is offered at such a time (11.6). "Ended" is not a status: a booked appointment that has ended is listed as `booked` (v10).
  A history longer than 92 days is read through several ranges.
- **R-VIEW-02** The Administrator sees every appointment of the calendar, in every status, and
  nothing of any other calendar: their view's `busyElsewhere` is always empty.
- **R-VIEW-03** Past dates can be viewed. Their windows are shown as the *current* rules define
  them, which may differ from what applied at the time (assumption A3); their slots are empty. A
  window of a type that has since been deleted is not shown (it can only lie in the past, R-TYPE-03).

---

## 9. Calendar settings

| Setting | Type | Range | Default | Used by |
|---|---|---|---|---|
| `timeZone` | IANA name | read-only (deployment parameter) | `Europe/Rome` | everything |
| `cancellationNoticeHours` | integer | 0–720 | 24 | R-CAN-03 |
| `minBookingNoticeHours` | integer | 0–720 | 0 | R-BOOK-04 |
| `bookingHorizonDays` | integer | 1–365 | 56 (8 weeks) | R-BOOK-05 |
| `maxFutureAppointmentsPerUser` | integer or `null` | 1–100, or `null` = unlimited | `null` | R-BOOK-09 |
| `updatedAt`, `updatedBy` | | | `null` until the first change | audit |

- **R-SET-01** Until the Administrator first saves the settings, the defaults apply, and `GET`
  returns them (with `updatedAt: null`). No seeding step is needed.
- **R-SET-02** `PUT` replaces the four editable values together. All four are required, so a
  client cannot reset one by forgetting it.
- **R-SET-03** A change applies to operations made after it. It never touches existing
  appointments. For example, lowering the limit does not cancel anything; it only blocks new
  bookings until the User is below the new limit.
- Settings are calendar-wide. There are no per-User exceptions in v1.

---

## 10. Users

### 10.1 Listing Users (D14)

`GET /calendars/{calendarId}/users`, Administrator only (`docs/ARCHITECTURE.md` section 4, "The
Users of a calendar"; `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 9.3). It returns the
calendar's links with the role `user`, whatever their state, sorted by e-mail address:
`{ "users": [ { "userId": "5f0c1d2e-3a4b-4c5d-8e6f-7a8b9c0d1e2f", "email": "alice@example.com",
"status": "accepted", "invitedAt": "…", "givenName": "Alice", "familyName": "Liddell", "address":
"…", "acceptedAt": "…" } ] }`. A link that is `pending` or `declined` carries `userId`, `email`,
`status` and `invitedAt` only; a link whose account is gone is left out. It is needed for the
"book for a User" choice, which offers the accepted ones only (R-BOOK-01), and for the users
screen. It reads the links in the table `calendar` and each person's account in Cognito, one at a
time by identifier (`AdminGetUser`); there is still no users table (architecture section 13).
Addresses are compared by UTF-16 code units, as the type list is. A `calendarId` that is not a
ULID is `400 invalid_request`; a person who is nothing on the calendar gets
`404 calendar_not_found` and a User of it `403 forbidden`. A broken time zone answers `500` here
too (R-TIME-01), before the path is looked at.

### 10.2 Removing a User, leaving a calendar (D19)

A User stops being a User of a calendar in two ways, which do the same work
(`docs/ARCHITECTURE.md` sections 4 and 6.4; `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 6.3):

- **the Administrator removes them**: `DELETE /calendars/{calendarId}/users/{userId}`, the
  calendar's Administrator or a super-user, `204`. The same route withdraws an invitation: it
  removes a link with the role `user` whatever its state, `pending` and `declined` included;
- **the User leaves**: `DELETE /me/calendars/{calendarId}`, the person themself, `200` with the
  person as `GET /me` answers them, or `204` when their account was ended (R-DEL-05).

Both work inside **one calendar**. Nothing of the person's other calendars is read or written.

1. The person's **link** to the calendar is deleted. From that moment the calendar answers them
   `404 calendar_not_found`, and every booking for them fails (R-BOOK-10), even with an access
   token that is still valid.
2. Every active appointment of the person in that calendar with `end > now` is cancelled:
   `cancelReason: "user_removed"`, `cancelledBy` = whoever removed (the Administrator, the
   super-user, or the User who leaves), one `appointment.cancelled` event each, and the person's
   booked time deleted. This happens in transactions of at most 30 appointments each (DynamoDB's
   limit is 100 items per transaction; each appointment needs three items).

Past appointments (and cancelled ones) are kept, for 24 months: history (D17). "Active with `end > now`" includes
an appointment in progress; an ended one keeps everything. The Administrator's answers show the
person's appointments with `user: null` (8.1).

**How the two steps are written.** Each chunk is its own transaction (13.4), reading inside its
locked attempt the appointments from now − 24 h and keeping in code those of the person's `sub`
(R-DEL-02), `booked`, with `end > now`. The **first** chunk runs under two locks, the calendar's
and the person's, and also reads the link: it writes the two lock updates, the `Delete` of the
link's two items and up to 30 cancellations (at most 94 items). Each later chunk runs under the
calendar's lock alone, re-reads and cancels the next 30 (at most 91 items). A User without
appointments writes one transaction: the two lock updates and the link's two items. A booking at
the same moment is serialized by the locks: before the first chunk, its appointment is read and
cancelled; after it, the link's check refuses it (R-BOOK-10). Each cancellation sets what a cancel
sets (13.2), with `cancelReason` `user_removed`; its `appointment.cancelled` event has whoever
removed as `actor` and the removed User and the Administrator as `recipients`. One event id is
made per appointment on first sight and kept across lock retries and chunks, so a retry writes the
same one.

**R-DEL-01 — Failure handling.** A failure in any chunk is answered to the caller, a lock busy
three times in a row as `409 concurrent_update`. The chunks already written stay written, and the
request can be repeated safely: appointments already cancelled are skipped. A repeated removal
that finds no link, because the first chunk deleted it, and still finds appointments to cancel,
cancels them and answers as a removal. With no link and nothing to cancel the answer is `404`:
`user_not_found` for a removal, `calendar_not_found` for a leaving.

**R-DEL-02** A person is found by their `sub`, never by a name or an address: an account made
later for the same address gets a new `sub`, so nothing stored for the earlier one is theirs.

**R-DEL-03 — The Administrator stays.** The link of a calendar's Administrator is never removed
and never left: `403 forbidden` on both routes, nothing written. It ends only with the calendar.

**R-DEL-04 — One calendar.** A removal and a leaving read and write the link and the appointments
of the calendar in the path, and no other. A person removed from one calendar keeps their other
calendars, with their appointments there. The removal's `404 user_not_found` is the same for a
person of another calendar and for an identifier nobody has.

**R-DEL-05 — An account with no link.** After a removal or a leaving, when the person has **no
link left, of any state, to any calendar**, their account is ended: signed out everywhere, then
deleted. A super-user's account is never ended. A link that is `pending` or `declined` counts as
a link, so declining an invitation ends no account: that account goes when its last link is
removed. The Administrator's `204` does not say what became of the account, so they cannot learn
whether the person had another calendar. A person invited again later gets a new account.

---

## 11. API contract

Base URL, authentication, body format and the conventions of architecture section 4 apply
unchanged: `Authorization: Bearer <access token>`, JSON, error body `{ error, message }`, 401/403
from API Gateway for token problems, 403 `forbidden` from the handler for a wrong role. Every
route names its calendar in its path, and the handler reads it first: a `calendarId` that is not
a ULID is `400 invalid_request`, then the gate of section 4 answers, and only then is any other
path parameter, the query or the body checked. Request
bodies are validated with `zod` `.strict()` schemas from `shared/` (unknown fields rejected →
`400 invalid_request`; a body that is not JSON → `400 invalid_json`). Query and path parameters
are validated the same way.

**Status code rule** (applied to every new route):
- `400` — the request is malformed by itself (shape, format, grid).
- `403` — the caller's role or a time-based permission does not allow it (`forbidden`,
  `cancellation_notice_too_short`).
- `404` — the resource **in the path** does not exist (or is not visible to the caller), or
  the target User does not exist.
- `409` — the request is well formed but conflicts with the calendar's current state or
  settings. This includes a reference **in the body** to something that does not exist
  (`type_not_found`).
- `500 internal_error` — unchanged.

### 11.1 Routes

| # | Method & path | Role | Body / query | Success | Errors (besides 401/403 token, 400 for a `calendarId` that is not a ULID, 404 `calendar_not_found`, 403 `forbidden`, 500) |
|---|---|---|---|---|---|
| 1 | `GET /calendars/{calendarId}/settings` | admin, user | — | `200` `CalendarSettings` | — |
| 2 | `PUT /calendars/{calendarId}/settings` | admin | `UpdateSettingsBody` | `200` `CalendarSettings` | 400 `invalid_json`/`invalid_request` · 409 `concurrent_update` |
| 3 | `GET /calendars/{calendarId}/types` | admin, user | — | `200` `{ types: AvailabilityType[] }` (by name) | — |
| 4 | `POST /calendars/{calendarId}/types` | admin | `{ name, capacity? }` | `201` `AvailabilityType` | 400 · 409 `type_name_exists`, `limit_reached`, `concurrent_update` |
| 5 | `PUT /calendars/{calendarId}/types/{typeId}` | admin | `{ name, capacity? }` | `200` `AvailabilityType` | 400 · 404 `type_not_found` · 409 `type_name_exists`, `concurrent_update` |
| 6 | `DELETE /calendars/{calendarId}/types/{typeId}` | admin | — | `204` | 400 · 404 `type_not_found` · 409 `type_in_use`, `concurrent_update` |
| 7 | `GET /calendars/{calendarId}/patterns` | admin | — | `200` `{ patterns: WeeklyPattern[] }` (by weekday, start) | — |
| 8 | `POST /calendars/{calendarId}/patterns` | admin | `PatternBody` | `201` `WeeklyPattern` | 400 · 409 `type_not_found`, `availability_overlap`, `availability_conflict`, `limit_reached`, `concurrent_update` |
| 9 | `PUT /calendars/{calendarId}/patterns/{patternId}` | admin | `PatternBody` | `200` `WeeklyPattern` | 400 · 404 `pattern_not_found` · 409 `type_not_found`, `availability_overlap`, `availability_conflict`, `concurrent_update` (v14: no `limit_reached`, an update never adds a pattern) |
| 10 | `DELETE /calendars/{calendarId}/patterns/{patternId}` | admin | — | `204` | 400 · 404 `pattern_not_found` · 409 `availability_overlap`¹, `availability_conflict`, `concurrent_update` |
| 11 | `PUT /calendars/{calendarId}/overrides/{date}` | admin | `{ windows: WindowBody[] }` | `200` `DateOverride` | 400 · 409 `date_in_past`, `type_not_found`, `availability_overlap`, `availability_conflict`, `concurrent_update` |
| 12 | `DELETE /calendars/{calendarId}/overrides/{date}` | admin | — | `204` | 400 · 404 `override_not_found` · 409 `date_in_past`, `availability_overlap`, `availability_conflict`, `concurrent_update` |
| 13 | `POST /calendars/{calendarId}/windows` | admin | `{ date, start, end, typeId }` | `201` `OneOffWindow` | 400 · 409 `date_in_past`, `type_not_found`, `availability_overlap`, `limit_reached`, `concurrent_update` |
| 14 | `DELETE /calendars/{calendarId}/windows/{windowId}` | admin | — | `204` | 400 · 404 `window_not_found` · 409 `date_in_past`, `availability_conflict`, `concurrent_update` |
| 15 | `GET /calendars/{calendarId}/view` | admin, user | `?from=YYYY-MM-DD&to=YYYY-MM-DD` (inclusive, `from ≤ to`, at most 31 days) | `200` `CalendarView` | 400 `invalid_request` |
| 16 | `GET /calendars/{calendarId}/appointments` | admin, user | `?from&to` (at most 92 days) **or** `?upcoming=true`; optional `userId` (admin only), `status` = `booked` (default) \| `cancelled` \| `all` | `200` `{ appointments: Appointment[] }` (by start) | 400 · 403 `forbidden` (a User passing another `userId`) |
| 17 | `POST /calendars/{calendarId}/appointments` | admin, user | `BookBody` | `201` `Appointment` | 400 · 403 `forbidden` · 404 `user_not_found` · 409 `booking_in_past`, `booking_notice_too_short`, `booking_beyond_horizon`, `outside_availability`, `user_busy`, `slot_taken`, `appointment_limit_reached`, `concurrent_update` |
| 18 | `PATCH /calendars/{calendarId}/appointments/{appointmentId}` | admin, owner | `{ note }` | `200` `Appointment` | 400 · 404 `appointment_not_found` · 409 `appointment_not_active`, `concurrent_update` |
| 19 | `POST /calendars/{calendarId}/appointments/{appointmentId}/cancel` | admin, owner | — | `200` `Appointment` | 400 · 403 `cancellation_notice_too_short` · 404 `appointment_not_found` · 409 `appointment_not_active`, `concurrent_update` |
| 20 | `POST /calendars/{calendarId}/appointments/{appointmentId}/change` | admin, owner | `ChangeBody` | `201` `{ cancelled, booked }` | 400 · 403 `cancellation_notice_too_short` · 404 `appointment_not_found`, `user_not_found` · 409 `appointment_not_active`, `booking_in_past`, `booking_notice_too_short`, `booking_beyond_horizon`, `outside_availability`, `user_busy`, `slot_taken`, `appointment_limit_reached`, `concurrent_update` (v11; in the order of 8.4) |
| 21 | `GET /calendars/{calendarId}/users` | admin | — | `200` `{ users: CalendarUser[] }`, each `{ userId, email, status, invitedAt }` and, once accepted, `givenName`, `familyName`, `address`, `acceptedAt` (10.1) | — |

¹ Deleting a pattern cannot create an overlap. The code is listed only because the shared
availability-write helper can answer it; in practice it never does.

Notes on the route design:
- Cancel is a `POST …/cancel`, not a `DELETE`, because the appointment is not deleted: it changes
  status and is kept (D17). Change is a `POST` because it creates a new appointment.
- `upcoming=true` selects the appointments with `end > now`, with no date bound; `status` filters
  them as it filters a range (v10). With the default `status=booked` this means the active
  appointments not yet ended: for a User "my next appointments". `status=all` adds the cancelled
  ones whose time has not passed.
- On route 16 a User's list is always their own appointments, matched on the `sub` of their token
  (`userId`). A User who passes `userId` must pass their own (otherwise `403 forbidden`), and gets
  the same answer as without it. The Administrator's `userId` filters on the `userId` stored on
  the appointment: the appointments of that one account, and never those of another account
  (R-DEL-02: a new account gets a new `sub`). An identifier
  nobody has booked under answers `200` with an empty list. Without `userId`, the Administrator
  gets every appointment (v10, v23). The Administrator's answer names each appointment's User
  (`user`, section 8.1): the names are read in Cognito once per answer, the people whose link
  to the calendar is accepted with the role `user`, never once per appointment.
- There is no `GET` for a single appointment, pattern, override or window: the lists and the
  calendar view carry everything, and every write returns the stored object.
- Overrides and one-off windows have no list route of their own. The Administrator's calendar
  view returns, for each date, whether it has an override, and every window with its source and id
  (section 11.6), which is what the management screens need.

### 11.2 Path and query parameters

| Parameter | Rule |
|---|---|
| `calendarId` | the calendar of every route: a ULID, as below (`CalendarIdParam`). Checked before the gate and before any other parameter |
| `typeId`, `patternId`, `windowId`, `appointmentId` | ULID: 26 characters of Crockford base32 (`^[0-9A-HJKMNP-TV-Z]{26}$`) |
| `date` | local date `YYYY-MM-DD`, a real calendar date |
| `from`, `to` | local dates; `from ≤ to`; span ≤ 31 days (#15) or ≤ 92 days (#16). For #16, the appointments whose `date` (the local date of `start`) lies in `from`..`to`; an appointment never crosses midnight, so this is also every appointment that overlaps the range (v10) |
| `upcoming` | `true` only. A query has exactly one selection: `from` and `to` together, or `upcoming=true`. Neither, both, or `from` or `to` alone is `400 invalid_request` (v10) |
| `userId` | a person's identifier, a UUID in lower case (`PersonId`). Administrator: a filter on the stored `userId` (see the notes under 11.1). User: absent or the caller's own (`403 forbidden` otherwise) (v10, v23) |
| `status` | `booked` (default), `cancelled`, `all`; filters whichever selection the query makes |

### 11.3 Error codes added to `ApiErrorCode`

| Code | Status | Meaning |
|---|---|---|
| `type_not_found` | 404 (path) / 409 (body) | unknown availability type |
| `pattern_not_found` | 404 | unknown pattern |
| `override_not_found` | 404 | no override on that date |
| `window_not_found` | 404 | unknown one-off window |
| `appointment_not_found` | 404 | unknown, or not the caller's (R-PERM-01) |
| `type_name_exists` | 409 | R-TYPE-01 |
| `type_in_use` | 409 | R-TYPE-03 |
| `limit_reached` | 409 | a count limit of 6.1, 6.2, 6.4 |
| `date_in_past` | 409 | an override or one-off window before today |
| `availability_overlap` | 409 | R-AV-01 |
| `availability_conflict` | 409 | R-AV-03; the body carries `conflicts` |
| `target_not_user` | 409 | answered by no route: a booking's target that is not a User of the calendar is `404 user_not_found` (R-BOOK-01) |
| `calendar_not_found` | 404 | section 4: the caller is nothing on the calendar, or the calendar does not exist |
| `booking_in_past` | 409 | R-BOOK-03: the start is not in the future |
| `booking_notice_too_short` | 409 | R-BOOK-04: less than `minBookingNoticeHours` ahead |
| `booking_beyond_horizon` | 409 | R-BOOK-05: after today + `bookingHorizonDays` |
| `outside_availability` | 409 | R-BOOK-06 |
| `slot_taken` | 409 | R-BOOK-07: no place left in the time asked |
| `user_busy` | 409 | R-BOOK-12: the User already holds an appointment at that time |
| `appointment_limit_reached` | 409 | R-BOOK-09 |
| `appointment_not_active` | 409 | R-CAN-02, R-NOTE-01 |
| `cancellation_notice_too_short` | 403 | R-CAN-03: less than `cancellationNoticeHours` before the start |
| `concurrent_update` | 409 | the calendar changed at the same moment three times in a row (section 13.4); the client may retry |

`user_not_found`, `forbidden`, `invalid_json`, `invalid_request` and `internal_error` are reused.

**Error body extension.** `ApiErrorBody` gains an optional field, set only with
`availability_conflict`:

```ts
export type AppointmentConflict = { appointmentId: string; userId: string; start: string; end: string };
export type ApiErrorBody = { error: ApiErrorCode; message: string; conflicts?: AppointmentConflict[] };
```

### 11.4 Request bodies

```ts
// Local time on the 5-minute grid (D32); "24:00" is accepted as an end only.
// In the three window bodies, end is start plus a whole number of hours: the same minutes,
// "24:00" counting as minute 00 (D33).
type LocalTime = string;   // "08:00"
type LocalDate = string;   // "2026-11-16"

type UpdateSettingsBody = {
  cancellationNoticeHours: number;            // int 0..720
  minBookingNoticeHours: number;              // int 0..720
  bookingHorizonDays: number;                 // int 1..365
  maxFutureAppointmentsPerUser: number | null; // int 1..100 or null
};
type TypeBody = { name: string; capacity?: number }; // int 1..100; absent: 1 at creation, the stored value at an edit
type WindowBody = { start: LocalTime; end: LocalTime; typeId: string };
type PatternBody = WindowBody & { weekday: 1 | 2 | 3 | 4 | 5 | 6 | 7; validFrom: LocalDate; validUntil: LocalDate | null };
type OverrideBody = { windows: WindowBody[] }; // 0..10
type OneOffWindowBody = WindowBody & { date: LocalDate };
type BookBody = { start: string; end?: string; userId?: string; note?: string | null; overbook?: boolean }; // instants
type ChangeBody = { start: string; end?: string; note?: string | null; overbook?: boolean };
type NoteBody = { note: string | null };
```

`capacity` is optional at an edit too, so that a client that sends only the name keeps the
capacity. `overbook` absent is `false`; only the Administrator may send `true` (R-BOOK-13).

Instants in requests must be in the exact form `YYYY-MM-DDTHH:mm:ss.sssZ` (what
`Date.prototype.toISOString` produces) with seconds and milliseconds zero. Any other form is `400`.

Text lengths (`name`, `note`) are counted after trimming, in UTF-16 code units: the JavaScript
`string.length`, which a browser's `maxlength` also counts. A letter counts 1, most emoji count 2,
and some (a flag, a skin-tone or family emoji) count 4 or more.

### 11.5 Response types

```ts
type Actor = { id: string; role: Role }; // id: the caller's sub
type AppointmentUser = { userId: string; givenName: string; familyName: string };

type CalendarSettings = {
  timeZone: string;
  cancellationNoticeHours: number;
  minBookingNoticeHours: number;
  bookingHorizonDays: number;
  maxFutureAppointmentsPerUser: number | null;
  updatedAt: string | null;
  updatedBy: Actor | null;
};

type AvailabilityType = { typeId: string; name: string; capacity: number; createdAt: string; updatedAt: string };

type WeeklyPattern = PatternBody & { patternId: string; createdAt: string; updatedAt: string };
type DateOverride = { date: LocalDate; windows: WindowBody[]; updatedAt: string };
type OneOffWindow = OneOffWindowBody & { windowId: string; createdAt: string };

type Appointment = {
  appointmentId: string;
  user?: AppointmentUser | null; // the Administrator's answers only; null: no account has the identifier any more
  start: string; end: string; date: LocalDate;
  typeId: string; typeName: string;
  note: string | null;
  status: 'booked' | 'cancelled';
  createdAt: string; createdBy: Actor;
  updatedAt: string; updatedBy: Actor;
  cancelledAt: string | null; cancelledBy: Actor | null;
  cancelReason: 'cancelled' | 'changed' | 'user_removed' | null;
  replaces: string | null; replacedBy: string | null;
  cancellableUntil: string | null; // User callers on a booked appointment; null on a cancelled one and for the Administrator
};

// A User of the calendar, as GET /calendars/{calendarId}/users answers it (10.1).
type CalendarUser =
  | { userId: string; email: string; status: 'pending' | 'declined'; invitedAt: string }
  | { userId: string; email: string; status: 'accepted'; invitedAt: string; givenName: string; familyName: string; address: string; acceptedAt: string };
```

### 11.6 The calendar view (`GET /calendars/{calendarId}/view`)

```ts
type CalendarView = {
  timeZone: string;
  from: LocalDate; to: LocalDate;
  generatedAt: string;           // "now" of the request: slots are valid as of this instant
  days: CalendarDay[];           // one per date from..to, in order
  appointments: Appointment[];   // active appointments starting in the range: all (admin) or own (user)
  busyElsewhere: Interval[];     // users only: the caller's own booked times in other calendars; [] for admin
};

type CalendarDay = {
  date: LocalDate;
  weekday: number;
  windows: CalendarWindow[];     // the defined windows (6.5), as instants, sorted; NOT merged
  slots: Slot[];                 // slots bookable by the caller (R-SLOT-03), or offered to admin with the full ones (R-SLOT-04)
  busy: Interval[];              // users only: the times that are full (R-SLOT-06), no names; [] for admin
  hasOverride?: boolean;         // admin only
};

type CalendarWindow = {
  start: string; end: string;    // instants
  typeId: string; typeName: string;
  source?: 'pattern' | 'override' | 'one_off'; // admin only
  sourceId?: string;             // admin only: patternId, the override's date, or windowId
};
type Slot = { start: string; end: string; typeId: string; capacity: number; placesLeft: number }; // placesLeft 0: full (admin only)
type Interval = { start: string; end: string };
```

Example (User `alice`, one day, `Europe/Rome`, now = 2026-11-10T09:00Z, default settings). The
unit test of the view reproduces it byte for byte (`JSON.stringify` of the response body equals
this JSON once compacted):

```json
{
  "timeZone": "Europe/Rome", "from": "2026-11-16", "to": "2026-11-16",
  "generatedAt": "2026-11-10T09:00:00.000Z",
  "days": [{
    "date": "2026-11-16", "weekday": 1,
    "windows": [
      { "start": "2026-11-16T07:00:00.000Z", "end": "2026-11-16T11:00:00.000Z", "typeId": "01M6DMBE008N3QKX5R2D7W9VT4", "typeName": "Studio" },
      { "start": "2026-11-16T13:00:00.000Z", "end": "2026-11-16T17:00:00.000Z", "typeId": "01M6DMMJZ04FZ6M1H8QJ0C3BNA", "typeName": "Swimming Pool" }
    ],
    "slots": [
      { "start": "2026-11-16T07:00:00.000Z", "end": "2026-11-16T08:00:00.000Z", "typeId": "01M6DMBE008N3QKX5R2D7W9VT4", "capacity": 1, "placesLeft": 1 },
      { "start": "2026-11-16T09:00:00.000Z", "end": "2026-11-16T10:00:00.000Z", "typeId": "01M6DMBE008N3QKX5R2D7W9VT4", "capacity": 1, "placesLeft": 1 },
      { "start": "2026-11-16T13:00:00.000Z", "end": "2026-11-16T14:00:00.000Z", "typeId": "01M6DMMJZ04FZ6M1H8QJ0C3BNA", "capacity": 1, "placesLeft": 1 },
      { "start": "2026-11-16T14:00:00.000Z", "end": "2026-11-16T15:00:00.000Z", "typeId": "01M6DMMJZ04FZ6M1H8QJ0C3BNA", "capacity": 1, "placesLeft": 1 },
      { "start": "2026-11-16T15:00:00.000Z", "end": "2026-11-16T16:00:00.000Z", "typeId": "01M6DMMJZ04FZ6M1H8QJ0C3BNA", "capacity": 1, "placesLeft": 1 },
      { "start": "2026-11-16T16:00:00.000Z", "end": "2026-11-16T17:00:00.000Z", "typeId": "01M6DMMJZ04FZ6M1H8QJ0C3BNA", "capacity": 1, "placesLeft": 1 }
    ],
    "busy": [ { "start": "2026-11-16T08:00:00.000Z", "end": "2026-11-16T09:00:00.000Z" } ]
  }],
  "appointments": [{
    "appointmentId": "01M70NR5E0Q7R2C9T5XH3KD8MV",
    "start": "2026-11-16T10:00:00.000Z", "end": "2026-11-16T11:00:00.000Z", "date": "2026-11-16",
    "typeId": "01M6DMBE008N3QKX5R2D7W9VT4", "typeName": "Studio",
    "note": "First lesson", "status": "booked",
    "createdAt": "2026-11-09T17:30:00.000Z", "createdBy": { "id": "5f0c1d2e-3a4b-4c5d-8e6f-7a8b9c0d1e2f", "role": "user" },
    "updatedAt": "2026-11-09T17:30:00.000Z", "updatedBy": { "id": "5f0c1d2e-3a4b-4c5d-8e6f-7a8b9c0d1e2f", "role": "user" },
    "cancelledAt": null, "cancelledBy": null, "cancelReason": null,
    "replaces": null, "replacedBy": null,
    "cancellableUntil": "2026-11-15T10:00:00.000Z"
  }],
  "busyElsewhere": []
}
```

Local times are UTC + 1 in November: the Studio window is 08:00–12:00 local, 09:00–10:00 local is
someone else's appointment (busy), 11:00–12:00 local is alice's own, so the free slots are 08:00 and
10:00 local at the Studio and 14:00, 15:00, 16:00 and 17:00 local at the Swimming Pool. alice may
cancel or change her appointment until 2026-11-15 11:00 local (`cancellableUntil`, 24 h of notice).
Both types have a capacity of 1, so each free slot has one place left; the hour 09:00–10:00 is full
and is therefore `busy`, and alice's own hour is left out of `busy` (D29). alice has no
appointment in another calendar that day, so `busyElsewhere` is empty.

**`busyElsewhere`** (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 6.2). For a User: the caller's
own booked times in **other** calendars that overlap the range of the view, each as its `start`
and its `end` and nothing else (no calendar, no id, no type, no note), sorted by start. The times
of this calendar are not in it: they are in `appointments`. They are found by the `sub` of the
token, never by anything in the request. A slot that overlaps one of them is not offered
(R-SLOT-03): a booking there would answer `409 user_busy` (R-BOOK-12). The page shows such a
time as "you have another appointment". For the Administrator and a super-user the list is
always `[]`, and the person's times are not read: the Administrator's view holds nothing of any
other calendar. If alice had an appointment in another calendar from 08:00 to 09:00 local on
that day, the answer above would end with
`"busyElsewhere": [{ "start": "2026-11-16T07:00:00.000Z", "end": "2026-11-16T08:00:00.000Z" }]`
and would not offer the slot that starts at `07:00:00.000Z`.

### 11.7 Examples

Book as a User (a slot's start, `end` omitted):

```http
POST /calendars/{calendarId}/appointments
{ "start": "2026-11-16T09:00:00.000Z", "note": "First lesson" }
→ 201 { "appointmentId": "01JC…", "start": "2026-11-16T09:00:00.000Z", "end": "2026-11-16T10:00:00.000Z", "status": "booked", "cancellableUntil": "2026-11-15T09:00:00.000Z", … }
```

Book as the Administrator with custom times:

```http
POST /calendars/{calendarId}/appointments
{ "userId": "5f0c1d2e-3a4b-4c5d-8e6f-7a8b9c0d1e2f", "start": "2026-11-16T09:15:00.000Z", "end": "2026-11-16T10:00:00.000Z" }
→ 201 { …, "user": { "userId": "5f0c1d2e-3a4b-4c5d-8e6f-7a8b9c0d1e2f", "givenName": "Alice", "familyName": "Liddell" }, "createdBy": { "id": "9b1d…", "role": "admin" }, "cancellableUntil": null }
```

Change as a User:

```http
POST /calendars/{calendarId}/appointments/01JC…/change
{ "start": "2026-11-17T09:00:00.000Z" }
→ 201 { "cancelled": { …, "status": "cancelled", "cancelReason": "changed", "replacedBy": "01JD…" },
        "booked":    { "appointmentId": "01JD…", …, "replaces": "01JC…" } }
```

---

## 12. Shared contract (`shared/`)

Following "a new error code or response field starts in `shared/src/api.ts`" (CLAUDE.md):

| File | Content |
|---|---|
| `shared/src/api.ts` | The new `ApiErrorCode` values (11.3), `AppointmentConflict`, the `conflicts` field of `ApiErrorBody` |
| `shared/src/calendar/calendars.ts` | `CalendarUser`, `ListCalendarUsersResponse` (10.1) |
| `shared/src/calendar/types.ts` | The response types of 11.5 and 11.6, `Actor`, `CalendarEventType` (section 15) |
| `shared/src/calendar/schemas.ts` | `zod` schemas: `LocalDate`, `LocalTime`, `LocalEndTime`, `Weekday`, `Instant`, `Ulid`, `Note`, `TypeName`, and the bodies and queries of 11.2 and 11.4 (`.strict()`), with cross-field rules (`start < end`, a window of whole hours, `validFrom ≤ validUntil`, range spans) |
| `shared/src/calendar/time.ts` | The time helpers of R-TIME-06 |
| `shared/src/calendar/rules.ts` | Pure functions both sides use: `definedWindows(date, patterns, override, oneOffs)`, `effectiveWindows`, `slotsOf(window)`, `overlaps(a, b)`, `peopleIn(interval, appointments)` (the people in an interval, R-SLOT-02), `isOnTimeStep` (the 5-minute step of an instant, R-BOOK-02), `lastsWholeHours(start, end)` (a window of whole hours, D33, used by the three window bodies of `schemas.ts`), `cancellableUntil(appointment, settings)` |
| `shared/src/calendar/defaults.ts` | The default settings and the limits (20 types, 50 patterns, 10 windows per date, 500-character note, 31/92-day ranges), the range and default of a type's capacity (1–100, default 1), the time step `TIME_STEP_MINUTES` (5, D32) |
| `shared/src/index.ts` | re-exports them |

`shared/` keeps its 100 % line coverage. The rules functions are where most of the edge cases
(DST, merging, grid) are tested once, for both consumers.

The back end makes every decision. The front end uses `rules.ts` only to validate before sending,
as `UsersService` does with `Username`, and to present data (e.g. disable "cancel" after
`cancellableUntil`). It never uses it to decide availability on its own.

---

## 13. Data model

### 13.1 Table `calendar`

A new table in the same DynamoDB (D21). It has a generic composite key, because it stores several
kinds of item (single-table design). This is the reason `hello-messages`, with its single
`messageId` key, cannot be reused.

| Setting | Value | Why |
|---|---|---|
| Name | `calendar` (logical id `CalendarTable`); in the cloud named after the stack, `<stack>-calendar` (`docs/RENAME_PLAN.md` decision R2) | two stacks can then share one account |
| Keys | partition key `PK` (S), sort key `SK` (S) | |
| Secondary indexes | **none** | Every query the feature needs is served by the keys below with strongly consistent reads, which the concurrency design relies on (13.4). Indexes are only eventually consistent. |
| Capacity | provisioned 10 RCU / 10 WCU | A transaction costs 2 WCU per item; a booking writes 7 items. With `hello-messages` (1/1) the total stays inside the always-free 25/25. Provisioned capacity cannot scale into cost (architecture section 10). |
| Deletion protection | on | as `hello-messages` |
| Encryption | AWS-owned key | as `hello-messages` |
| TTL | none | nothing expires by itself; the retention deletes an appointment 24 months after its day and an event 60 days after it was written (`docs/ARCHITECTURE.md` section 4, "Retention") |
| Streams | **off in v1**; planned for notifications (section 15) | |

### 13.2 Items

Every item belongs to one calendar (v22; `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 10.1): its
`PK` starts with `CAL#<calendarId>#`, then the kind of item. In the access patterns, in 13.3 and
in 13.4 a partition is named by its kind alone for short: `PK = APPT` reads "the partition
`CAL#<calendarId>#APPT` of the calendar at hand", and `LOCK` is that calendar's lock. Two items
belong to a person and to no calendar: their `PK` starts with `PERSON#<sub>#`
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 10.2). The items of the calendars themselves and
of the links between people and calendars are in `docs/ARCHITECTURE.md` section 5.3.

| Item | `PK` | `SK` | Other attributes |
|---|---|---|---|
| Calendar lock | `CAL#<calendarId>#LOCK` | `LOCK` | `version` (N) |
| Settings | `CAL#<calendarId>#SETTINGS` | `SETTINGS` | the four editable settings, `updatedAt`, `updatedBy` |
| Availability type | `CAL#<calendarId>#TYPE` | `<typeId>` | `name`, `nameKey` (lower-case, for uniqueness), `capacity` (N, 1–100; an item without it, written before the capacity existed, reads as 1, so nothing is migrated), `createdAt`, `updatedAt` |
| Weekly pattern | `CAL#<calendarId>#PATTERN` | `<patternId>` | `weekday`, `start`, `end`, `typeId`, `validFrom`, `validUntil`, `createdAt`, `updatedAt` |
| Date override | `CAL#<calendarId>#OVERRIDE` | `<date>` | `windows` (list of maps), `updatedAt`, `updatedBy` |
| One-off window | `CAL#<calendarId>#WINDOW` | `<date>#<windowId>` | `date`, `start`, `end`, `typeId`, `createdAt`, `createdBy` |
| Appointment | `CAL#<calendarId>#APPT` | `<start instant>#<appointmentId>` | the fields of 8.1 except `appointmentId` (the `SK` after `#`), `typeName` and `cancellableUntil` (responses only); `version` starts at 1; at creation `updatedAt`/`updatedBy` equal `createdAt`/`createdBy`. Names in architecture 5.3 |
| Appointment pointer | `CAL#<calendarId>#APPTID#<appointmentId>` | `APPTID` | `sk` (the appointment's `SK`) |
| Calendar event | `CAL#<calendarId>#EVENT` | `<occurredAt>#<eventId>` | section 15.2 |
| Person's lock | `PERSON#<sub>#LOCK` | `LOCK` | `version` (N). Taken, with the calendar's, by a booking and a change for that person (13.4), and by every write of a link of theirs |
| Person's booked time | `PERSON#<sub>#BUSY` | `<start instant>#<appointmentId>` | `end`, `calendarId`. One for every appointment in the status `booked`, in whatever calendar, and none for any other: written in the transaction that books the appointment, deleted in the one that cancels it. Nothing else of the appointment is in it |

Access patterns, every one a `GetItem` or a `Query` on the base table with `ConsistentRead`:

| Need | Operation |
|---|---|
| All types / all patterns | `Query PK = TYPE` / `PK = PATTERN` |
| Overrides in a date range | `Query PK = OVERRIDE, SK BETWEEN from AND to` |
| One-off windows in a date range | `Query PK = WINDOW, SK BETWEEN from AND to#~` |
| Appointments in a time range (view, overlap check) | `Query PK = APPT, SK BETWEEN <rangeStart> AND <rangeEnd>`; filter `status` in code. `rangeEnd` is exclusive (for the view, the local midnight after `to`): an `SK` is `<start>#<appointmentId>` and instants have one length, so an appointment starting exactly at `rangeEnd` has an `SK` that sorts after `<rangeEnd>` and is not taken. |
| Active appointments not yet ended (conflict check R-AV-03, `upcoming`, limit R-BOOK-09) | `Query PK = APPT, SK ≥ <now − longest window>`, filter `status = booked` and `end > now`. An appointment lasts at most one day, so `SK ≥ (now − 24 h)` is enough. |
| Appointment by id | `GetItem APPTID#<id>` → `GetItem APPT / sk`; for a write, both inside the locked attempt (v10). A pointer without its item is treated as absent (it cannot happen: both are written in one transaction, and an appointment is never deleted) |
| A person's booked times not yet ended, in every calendar (R-BOOK-12) | `Query PK = PERSON#<sub>#BUSY, SK ≥ <now − 24 h>`, inside the locked attempt of a booking or a change |
| A person's booked times in a range, in every calendar (the view's `busyElsewhere`) | `Query PK = PERSON#<sub>#BUSY, SK BETWEEN <rangeStart − 24 h> AND <rangeEnd>`, keeping in code those with `end > rangeStart` and a `calendarId` other than the view's. `rangeEnd` is exclusive, as for the appointments. No lock: a read |
| A User's appointments | the range queries above, filtered on `userId`: the token's `sub` for a User caller, the identifier named for the Administrator's filter (11.1). Ranges are bounded to 92 days, or "upcoming" (v10) |

**Scale note.** All appointments share one partition (`APPT`). That is fine for N6: a partition
serves 3 000 reads and 1 000 writes per second, and the expected volume is in the thousands of
items per year. If the calendar ever had to grow a lot, the partition would be split by year
(`APPT#2026`); the access code lives in one module, `backend/src/lib/calendarDb.ts`, so only that
module would change.

### 13.3 Why a pointer item instead of an index

The API addresses an appointment by its id, but the overlap and range checks need the
appointments sorted by start. A global secondary index on the id would be eventually consistent,
and an appointment that has just been booked could then answer 404 for a moment. The pointer is
written in the same transaction as the appointment and read with a consistent `GetItem`. It never
changes: a change creates a new appointment with a new id.

### 13.4 Concurrency: the calendar lock

Several rules compare a write with the rest of the calendar (no double booking, no overlap, no
orphaned appointment, the limit per User). Two writes made at the same moment must not both pass
their checks against a state that the other one is changing.

Design: **one optimistic lock for the whole calendar**, each calendar its own (v22), the item `CAL#<calendarId>#LOCK/LOCK` with a number
`version`. Every calendar write follows the same steps:

```
1. v = GetItem(LOCK).version (consistent; 0 if absent)
   a booking, a change: also p = GetItem(the person's LOCK).version
2. read what the rules need (consistent reads only)
   a booking, a change: also the person's booked times in every calendar
3. check the rules → on failure answer 4xx, nothing written
4. TransactWriteItems [
     Update LOCK  SET version = v + 1  IF version = v (or attribute_not_exists on first use),
     Update the person's LOCK  SET version = p + 1  IF version = p  (a booking, a change),
     …the writes of the operation…,
     Put EVENT …  (appointment operations),
     Put or Delete of the person's booked time  (a booking, a cancellation, a change: both),
     ConditionCheck the person's link: state = accepted AND role = user  (a booking, a change)
   ]
5. if the transaction is cancelled because of a LOCK condition, the calendar's or the person's:
   wait 50–150 ms (random) and repeat from 1, at most 3 attempts in total; then answer
   409 concurrent_update
```

**The two locks.** The calendar's lock makes the writes of one calendar take turns. It cannot
stop one person being booked at the same moment in two calendars: each of the two bookings would
pass the checks of its own calendar. Hence a second optimistic lock, one per person, the item
`PERSON#<sub>#LOCK/LOCK`, read and written with the calendar's by every write that **takes** a
person's time: a booking and a change. Two bookings of one person in two calendars at once
therefore take turns too: the first is written, the second loses the person's lock, reads again,
finds the first one's booked time and answers `409 user_busy`. A write that **frees** time, a
cancellation, takes the calendar's lock alone. The person is the one the appointment is for, not
the caller: for a change, the old appointment's User, read once before the locks.

**The link's check** (R-BOOK-10). The last item of a booking and of a change is a
`ConditionCheck` on the person's link to the calendar: it must exist, `accepted`, with the role
`user`. A transaction cancelled by it answers `404 user_not_found` and is not retried. It closes
the moment between the reads and the write, in which a User could be removed (section 10.2).

Why this design: it is the simplest one that is **serializable** (every write sees the result of
the previous one). It needs no per-slot lock items and works the same way for bookings,
availability edits, settings and type deletion. Its cost, all writes of the calendar taking turns,
does not matter at ≤ 10 users who almost never act at the same time (N6). The scale note of 13.2
applies here too: per-day locks would be the next step.

Transaction sizes: booking 7 items, change 9, cancel 4, note 3, availability writes 2–3, a chunk
of a User's removal ≤ 94 (the first: the two locks, the link's two items, 30 × (`Update APPT` +
`Put EVENT` + `Delete` of the booked time); a later one ≤ 91, with the calendar's lock alone and
without the link). All are under DynamoDB's limit of 100.

The seven items of a booking, in this order: the calendar's lock update; the person's lock
update; `Put` of the `APPT`; `Put` of its `APPTID`; `Put EVENT` `appointment.booked`; `Put` of the
person's booked time; the `ConditionCheck` of the link, last. The four of a cancel: the calendar's
lock update; the `Update` of the `APPT`; `Put EVENT` `appointment.cancelled`; the `Delete` of the
person's booked time.

A cancel, a note and a change (its old appointment) write the `APPT` item as an `Update` of the
changed attributes only, so an attribute the code does not know is kept, and without a condition
of its own: every appointment write takes the lock, so a condition on `version` could never fail.
`version` still goes to `v + 1` (v10).

The nine items of a change, in this order: the calendar's lock update; the person's lock update; `Update` of the old `APPT` (`status`
`cancelled`, `cancelledAt` and `updatedAt` now, `cancelledBy` and `updatedBy` the caller,
`cancelReason` `changed`, `replacedBy` the new id, `version` + 1); `Put` of the new `APPT` (`replaces`
the old id, `userId` the old one's, `createdAt`/`updatedAt` now and
`createdBy`/`updatedBy` the caller, `version` 1); `Put` of its `APPTID`; `Put EVENT`
`appointment.changed`; the `Delete` of the old booked time; the `Put` of the new one; the
`ConditionCheck` of the link of the old appointment's User, last, as in a booking.

DynamoDB Local supports `TransactWriteItems` and `ConditionCheck`, so the integration tests
exercise the real path.

---

## 14. Back end

### 14.1 Functions

One handler per route. The table below says what each route needs; which Lambda function serves
it, with which role, is `docs/ARCHITECTURE.md` section 7.1, "The functions and their roles": the
routes that only read (1, 3, 7, 15, 16, 21) share the function `read`, and those that write
(2, 4 to 6, 8 to 14, 17 to 20) the function `calendarWrite`; each role is the union of its
routes'. The handler names follow the existing style (`hello.ts`, `getMe.ts`).

| Route # | Handler (`backend/src/handlers/`) | DynamoDB actions on `calendar` | Cognito actions |
|---|---|---|---|
| 1 | `getCalendarSettings.ts` | GetItem, Query | — |
| 2 | `updateCalendarSettings.ts` | GetItem, Query, PutItem, UpdateItem | — |
| 3 | `listAvailabilityTypes.ts` | GetItem, Query | — |
| 4 | `createAvailabilityType.ts` | GetItem, Query, PutItem, UpdateItem | — |
| 5 | `renameAvailabilityType.ts` | GetItem, Query, PutItem, UpdateItem | — |
| 6 | `deleteAvailabilityType.ts` | GetItem, Query, DeleteItem, UpdateItem | — |
| 7 | `listPatterns.ts` | GetItem, Query | — |
| 8 | `createPattern.ts` | GetItem, Query, PutItem, UpdateItem | — |
| 9 | `updatePattern.ts` | GetItem, Query, PutItem, UpdateItem | — |
| 10 | `deletePattern.ts` | GetItem, Query, DeleteItem, UpdateItem | — |
| 11 | `setOverride.ts` | GetItem, Query, PutItem, UpdateItem | — |
| 12 | `deleteOverride.ts` | GetItem, Query, DeleteItem, UpdateItem | — |
| 13 | `createOneOffWindow.ts` | GetItem, Query, PutItem, UpdateItem | — |
| 14 | `deleteOneOffWindow.ts` | GetItem, Query, DeleteItem, UpdateItem | — |
| 15 | `getCalendar.ts` | GetItem, Query | AdminGetUser |
| 16 | `listAppointments.ts` | GetItem, Query | AdminGetUser |
| 17 | `bookAppointment.ts` | GetItem, Query, PutItem, UpdateItem, ConditionCheckItem | AdminGetUser |
| 18 | `updateAppointmentNote.ts` | GetItem, Query, PutItem, UpdateItem | AdminGetUser |
| 19 | `cancelAppointment.ts` | GetItem, Query, PutItem, UpdateItem | AdminGetUser |
| 20 | `changeAppointment.ts` | GetItem, Query, PutItem, UpdateItem, ConditionCheckItem | AdminGetUser |
| 21 | `listCalendarUsers.ts` | GetItem, Query | AdminGetUser |

Every handler reads the calendar and the caller's link at each request (the gate, 14.2), which is
why every route reads the table. `AdminGetUser`, which only reads one account by its identifier, is
the one Cognito action of a calendar function: routes 15 to 20 read with it the names of the
calendar's Users for the Administrator's answer (`user`, section 8.1), route 21 each listed
person. A booking's target is checked in the table, as a link (R-BOOK-01), not in Cognito.

IAM resources are the table's ARN and the user pool's ARN only, with no wildcard (CLAUDE.md hard
rule). DynamoDB authorizes `TransactWriteItems` through the actions of its parts (Put, Update,
Delete, ConditionCheck), so no extra action is needed. `PutItem` appears where an event is written.
The DynamoDB actions come from the four shared policies of 14.3, so every route that reads gets both
`GetItem` and `Query` (routes 1, 2, 3, 7, 18 and 19 use only one of them; 14.3 explains why that is accepted).

`changeAppointment` books the User of the old appointment, whose `sub` is stored on it, so it
checks no target.

Environment of every calendar function: `CALENDAR_TABLE`, `CALENDAR_TIME_ZONE`,
`DYNAMODB_ENDPOINT` (`''` in the cloud), plus `USER_POOL_ID` and `COGNITO_ENDPOINT` for routes 15
to 21.

### 14.2 Modules (`backend/src/lib/`)

| Module | Responsibility |
|---|---|
| `calendarDb.ts` | The only module that knows the item layout of 13.2: typed reads, and building the transactions of 13.4, including the retry loop on the lock. Uses the existing `documentClient` of `db.ts`. |
| `calendarRules.ts` | The server-side checks of sections 6–9, built on `shared/src/calendar/rules.ts`: `checkBooking`, `checkCancel`, `checkChange`, `checkAvailabilityWrite` (overlap + conflict), `checkTypeDelete`. Pure functions (inputs: now, settings, the data read); no AWS. |
| `calendarEvents.ts` | Builds the event items of section 15 (pure). |
| `cognito.ts` | `getPerson(id)` (one account by its identifier: the address, the first and last name, the postal address, the language) and `peopleByIds(ids)` (several, an account that is gone left out) |
| `calendarPeople.ts` | `usersOfCalendar(calendarId)`: the people whose link to the calendar is accepted with the role `user`, with their names and addresses by identifier, read once per answer |
| `access.ts` | The gate (`docs/ARCHITECTURE.md` section 3): `enterCalendar(calendarId, claims)` answers what the caller is on the calendar, from the calendar and the caller's link, or `404 calendar_not_found`; a super-user counts as the Administrator. Every calendar handler asks it |
| `http.ts` (extended) | `error()` accepts the optional `conflicts`; a `parseQuery()` helper |
| `auth.ts` | the handlers get `{ sub, groups }` from the authorizer's context |

Handlers stay thin, as `hello.ts` is: claims → the calendar of the path → the gate (the role) → validate → `calendarRules` → `calendarDb` →
response + one log line. Coverage stays at 100 % lines on `src/lib`.

### 14.3 `template.yaml`

- New resource `CalendarTable` (13.1) and output `CalendarTableName`.
- New parameter `CalendarTimeZone` (default `Europe/Rome`), passed to the calendar functions.
- The routes' functions, each with its log group and its own role, written like `HelloFunction`
  (which function serves which route: `docs/ARCHITECTURE.md` section 7.1). The
  template should make the most of `Globals` (runtime, architecture, memory, timeout; the build
  `Metadata`, which SAM cannot put in `Globals`, stays one repeated block). Section 20, decision T2,
  explains why the one-function-per-route pattern is kept.
- **Shared permission sets.** The DynamoDB permissions on `calendar` are written once, as four
  customer-managed policies (`AWS::IAM::ManagedPolicy`). Each calendar role lists the ones its route
  needs under `ManagedPolicyArns` instead of repeating the statements inline. A managed policy is a
  named, reusable list of permissions; it is not an identity. Every function still has its own role.

  | Policy | Actions (resource: the `calendar` table's ARN only) | Attached to the roles of |
  |---|---|---|
  | `CalendarReadPolicy` | `GetItem`, `Query` | routes 1–21 |
  | `CalendarWritePolicy` | `PutItem`, `UpdateItem` | routes 2, 4, 5, 8, 9, 11, 13, 17–20 |
  | `CalendarDeletePolicy` | `DeleteItem`, `UpdateItem` | routes 6, 10, 12, 14 |
  | `CalendarBookPolicy` | `ConditionCheckItem` | routes 17, 20 |

  Route 21 (`listCalendarUsers`) only reads. The table has no secondary
  index (T1), so no `…/index/…` resource and no wildcard is needed.

  Two kinds of statement stay inline in each role:
  - `write-own-logs`, because it names the function's own log group. A shared policy would have to
    list every log group and so would let each function write into the others' logs.
  - The Cognito statement of routes 15 to 21, `AdminGetUser` alone, written in each role. It names
    the user pool's ARN only.

  **What this gives up.** Routes 1, 2, 3, 7, 18 and 19 get one read action they do not call (the 14.1 table
  lists them; 18 and 19 read with `GetItem` only, v10). That exposes nothing new. A role that may `GetItem` on the table can already read any
  item in it, and `Query` only reads the same items in fewer calls. Every write and delete permission
  still matches the route exactly.

  **What it gains.** The template reads as "this route may read and write the calendar" instead of 21
  near-identical lists of actions. A future change to an action set is made in one place. Because the
  per-function boilerplate stays (function, `Metadata`, log group, trust policy, logs statement), the
  template is shorter by only about 150 lines: about +1 450 instead of +1 600. The reason for the
  shared policies is review, not length.
- Existing throttling (5 req/s, burst 10) and alarms cover the new routes without change. The 5xx
  alarm covers handled 500s, including a broken `CalendarTimeZone`.

### 14.4 Local stack

- `scripts/local-seed.sh` creates the `calendar` table from the same definition (idempotent, like
  `hello-messages`). It writes the two local calendars and their people's links, all accepted, and
  nothing of a calendar's own: the defaults apply (R-SET-01).
- `env.local.json` sets `CALENDAR_TABLE` and `DYNAMODB_ENDPOINT` once, in its `Parameters`
  section, which `sam local` applies to every function declaring the variable (every calendar
  function). `CALENDAR_TIME_ZONE` comes
  from the `CalendarTimeZone` parameter only, since a value in the file would override it.
- dynamodb-admin shows the new table automatically (N4).
- cognito-local (`jagregory/cognito-local:5.3.0`) implements both new Cognito calls, checked in its
  bundled server on 2026-11-10. `AdminGetUser` returns the `sub` attribute, which the emulator sets
  at `AdminCreateUser`. Of the two, the calendar functions call `AdminGetUser` alone, by the
  person's identifier; no function calls `ListUsersInGroup`.

### 14.5 Logging

One line per request, as today (`requestId`, `route`, `userId` (the caller's `sub`, v23), `calendarId`, `role` (as the gate found it: `superuser`, `admin` or `user`), `outcome`, `status`,
`durationMs`), plus `appointmentId`, `typeId`, `patternId` or `date` where relevant, and the
number of lock attempts. **Never**: the note, the body of any request or response, or the
`conflicts` list (it says whose appointments are in the way), or a person's name. This extends the existing rule "logs
never contain tokens, passwords or the body of the create-user response".

---

## 15. Preparing e-mail notifications (future feature)

The Product Owner asked that nothing in v1 makes notifications harder to add. v1 sends nothing
(D18), but it records **everything a notifier will need, at the moment it happens, in the same
transaction as the change**. This is the "transactional outbox" pattern.

**An event lives 60 days** (v28): the retention deletes it 60 days after it was written
(`docs/ARCHITECTURE.md` section 4, "Retention"). Nothing reads the events yet; a notifier has 60
days to read one, far more than a notification needs.

### 15.1 What the future feature will need, and where v1 already provides it

| A notifier needs to know… | v1 provides |
|---|---|
| that something happened, exactly once, even if a Lambda crashes after the write | an `EVENT` item written in the same `TransactWriteItems` as the change: either both exist or neither does |
| what happened | `type`: `appointment.booked`, `appointment.cancelled`, `appointment.changed`, `appointment.note_updated` |
| who did it | `actor` `{ id, role }` |
| who must be told | `recipients`: the User's `userId`, and `administrator: true` |
| what the appointment was / became | `appointment` (the snapshot after the change), and `previous` for `changed` |
| why (for the wording) | `cancelReason` on the snapshot (`cancelled`, `changed`, `user_removed`) |
| the recipient's address | not stored by the calendar: it will be the Cognito `email` attribute, found through `userId` (`sub`). The pool already allows `email` (architecture 7.4 option C). The account of a User removed from their last calendar is gone seconds after the `user_removed` events are written, so a notifier cannot look the address up then: the future feature must copy it before the account is ended (onto the events). v1 stores no address, so nothing changes now (v12) |
| reminders ("your appointment is tomorrow") | the `APPT` partition is sorted by start, so a scheduled job can query "appointments starting in the next 24–25 h" without a new index |

### 15.2 Event item

```json
{
  "PK": "EVENT", "SK": "2026-11-10T09:00:00.000Z#01JC…",
  "eventId": "01JC…",
  "type": "appointment.changed",
  "occurredAt": "2026-11-10T09:00:00.000Z",
  "actor": { "id": "c0a8…", "role": "user" },
  "recipients": { "userId": "c0a8…", "administrator": true },
  "appointment": { "…": "the new appointment, as stored" },
  "previous":    { "…": "the old appointment, as stored (changed only)" },
  "schemaVersion": 1
}
```

`previous` (on `appointment.changed` only, v11): the old appointment as stored after the change
(`status` `cancelled`, `cancelReason` `changed`, `replacedBy` the new id); its `start`, `end` and type
are what the appointment was moved from. The recipients are the same for both, since a change keeps
the User. The other event types have no `previous` key.

Events are never updated or deleted by v1. `schemaVersion` lets the notifier read old events after
the format evolves. The type `CalendarEventType` lives in `shared/` so that a later "my activity"
view can reuse it.

### 15.3 How the future feature will plug in (sketch, not a v1 commitment)

1. Enable DynamoDB Streams (`NEW_IMAGE`) on `calendar` and add a `notifier` Lambda whose event
   source filters `PK = EVENT`. Streams are free to read from Lambda.
2. The notifier looks up the recipients' e-mail in Cognito (`AdminGetUser`), renders the message
   and sends it with Amazon SES (available in `eu-north-1`). Delivery state goes into its own items
   (e.g. `PK = DELIVERY#<eventId>`), never into the event.
3. Optional per-User preferences (opt-out) as a new item `PREFS#<sub>`; optional reminders as a
   scheduled Lambda (EventBridge Scheduler) querying `APPT`.

None of these steps changes the v1 items, the API or the existing handlers. The architecture's
"no e-mail in v1" rule, and the related cost guard-rails, are revisited by that feature.

### 15.4 v1 decisions taken because of this

- Appointments store the User's `sub` (`userId`), not only the username: an e-mail address hangs
  off the `sub`.
- Every appointment change, including the automatic cancellations of D19, goes through the same
  write path and writes an event. No path writes appointments "silently".
- Availability and settings changes write **no** event, because R-AV-03 guarantees they never
  affect an appointment. If a later version allows forcing such a change, it must cancel the
  affected appointments through the normal path, which produces their events.

---

## 16. Front-end services

The services follow `docs/FRONTEND_SERVICES.md` without exception: rules 1–9, the pattern of
section 3 (one `ReplaySubject(1)` result stream and one `BehaviorSubject` state stream per remote
call, `next` only), `apiCall` from `api.ts`, `ApiConfig` + `SessionStore` in the constructor,
validation with the shared schemas before any request, and failure reasons typed per route from
`ApiErrorCode`.

### 16.1 Changes to `api.ts`

- `ApiRequest.method` gains `'GET' | 'PUT' | 'PATCH'`.
- `ApiRequest` gains `query?: Record<string, string>`, encoded with `URLSearchParams`.
- `ApiFailure` gains an optional `conflicts?: AppointmentConflict[]`, copied from the body when
  the code is `availability_conflict`.
- The mapping table of `FRONTEND_SERVICES.md` 10.2 is otherwise unchanged.

### 16.2 Services

| Service (`frontend/src/services/`) | Methods (all `void`) | Streams (result `ReplaySubject(1)` / state `BehaviorSubject`) | Route |
|---|---|---|---|
| `CalendarService` (`calendar.service.ts`) | `load(from, to)`, `reload()` | `calendarResult$`, `calendarState$` (pending carries `{ from, to }`) | 15 |
| `AppointmentsService` (`appointments.service.ts`) | `list(query)`, `book(input)`, `cancel(id)`, `change(id, input)`, `updateNote(id, note)` | one pair per method: `listResult$`/`listState$`, `bookResult$`/`bookState$`, `cancelResult$`/`cancelState$`, `changeResult$`/`changeState$`, `noteResult$`/`noteState$` | 16–20 |
| `CalendarSettingsService` (`calendar-settings.service.ts`) | `load()`, `update(settings)` | `settingsResult$`/`settingsState$`, `updateResult$`/`updateState$` | 1, 2 |
| `AvailabilityTypesService` (`availability-types.service.ts`) | `load()`, `create(name, capacity?)`, `rename(id, name, capacity?)`, `remove(id)`; a `capacity` left out is not sent (R-TYPE-02, R-TYPE-05) | one pair per method | 3–6 |
| `AvailabilityRulesService` (`availability-rules.service.ts`, Administrator) | `loadPatterns()`, `createPattern(p)`, `updatePattern(id, p)`, `deletePattern(id)`, `setOverride(date, windows)`, `deleteOverride(date)`, `createWindow(w)`, `deleteWindow(id)` | one pair per method | 7–14 |
| `UsersService` (`users.service.ts`) | `listUsers()`, `inviteUser(email)`, `resendInvitation(userId)`, `removeUser(userId)` | one pair per method | 21 for the list; the other three are the routes of the Users of a calendar, `docs/ARCHITECTURE.md` section 4 |

Each of these services is made for one calendar: its constructor takes the calendar's
identifier after `ApiConfig` and `SessionStore`, and every method calls the route under
`/calendars/{calendarId}` (`docs/FRONTEND_SERVICES.md` section 8, decision 75). The route numbers are those of section
11.1.

Each service has its own `<name>.types.ts`, with `…Result` / `…State` unions as in
`hello.types.ts`. Success values carry the API objects of 11.5/11.6 (`{ status: 'success',
calendar }`, `{ status: 'success', appointment }`, `{ status: 'success', cancelled, booked }`, …).
A success of a delete carries the id of the call (as `UsersService.removeUser` carries the `userId`).

### 16.3 Behaviour that follows the existing decisions

- A new call of a method cancels that method's pending call only (`FRONTEND_SERVICES.md`
  decision 6). For writes, this only stops the client from **waiting** for the answer; the server
  may still apply the write. So after a write fails with `network` or `server`, the view reloads
  the calendar before showing the outcome as certain.
- No service refreshes another. After a write succeeds, the view calls `CalendarService.reload()`
  (or `load` with the range it shows). This keeps services independent, as they are today.
- `cancelState$` and `changeState$` carry the appointment id in `pending`, like
  `removeUserState$` carries the `userId`.
- `availability_conflict` failures expose `conflicts`, so the view can list the appointments to
  move first.
- `concurrent_update` is a normal failure reason. The view may offer "try again".

### 16.4 Validation before sending

Using `shared/src/calendar/schemas.ts`, a service answers `invalid_request` without sending
anything when the input fails the schema (wrong grid, `from > to`, a span over 31 days, a note
over 500 characters, …), exactly as `UsersService` does with `Username`.

### 16.5 Security notes

No new secret. Notes, names and e-mail addresses are personal data: like everything else, they are never
logged by the services (rule 6 already forbids logging in the services layer).

### 16.6 Unit tests

The same structure as `hello.service.test.ts`: success, request shape (method, path, query,
body), every route error code, `session_rejected`, `not_signed_in`, `invalid_request` without a
request, network then success, cancel of a pending call, late subscriber. 100 % line coverage on
`frontend/src`.

### 16.7 Integration journeys

A new journeys file, `frontend/tests/integration/calendar.test.ts`, against the local stack
(section 18.2), with its own throw-away User `fe-calendar` created and removed by `UsersService`.

### 16.8 Functional needs of the future views (input for `FRONTEND_ARCHITECTURE.md`)

| View | Who | Needs |
|---|---|---|
| Week calendar | both | Seven days from `GET /calendars/{calendarId}/view`: windows coloured by type, free slots clickable, own appointments (User) or all appointments with names (Administrator), busy blocks (User). A slot whose type has a capacity above 1 says its places left ("2 of 3 places left"); the Administrator's full slots are drawn apart and can be clicked to book over the capacity (D30). In the Administrator's week, appointments that overlap are drawn side by side, one block each, up to three; four or more are one block ("4 people · Swimming Pool") that opens the list of them, each one opening its detail. Navigation by week. Times shown in the calendar time zone, labelled with it, whatever the browser's zone. On the night clocks go back, two slots or appointments can show the same local time an hour apart: the view must tell them apart, for example by showing the UTC offset ("02:00 +02:00", "02:00 +01:00"). |
| Book dialog | both | Slot or (Administrator) custom start/end on the 5-minute grid (D32), each time chosen as an hour and a minute, a chosen start setting the end one hour later and a changed end leaving the start alone (`docs/SLOT_STEP_PLAN.md` section 2, decisions S1 to S5, and its finding F8), User picker (`GET /calendars/{calendarId}/users`, Administrator), note. For the Administrator, a `slot_taken` answer asks "Book anyway?" and sends the same request with `overbook: true`; the same in a change (R-BOOK-13). `user_busy` is said in plain words, with no such offer. |
| Appointment detail | both | Fields of 11.5; actions cancel, change, edit note, enabled according to the rules (`cancellableUntil`, status, end); the reason of a failure in plain words. |
| My appointments | User | `GET /calendars/{calendarId}/appointments?upcoming=true`; history with `status=all` and a range. |
| Availability management | Administrator | Types list with each type's capacity, set at creation and edit; patterns list grouped by weekday; per-date override editor ("this day only…", "not available"); one-off windows; the conflicts list when a change is refused. In every window form the end is chosen as an hour only, its minute that of the start, and a start chosen sets the end one hour later; a window not whole hours is refused before it is sent (D33; `docs/WINDOW_HOURS_PLAN.md` findings F3 and F4); the start's hour 23 offers the minute 00 only, and a change of the start's minute alone keeps the end's hour. |
| Settings | Administrator | The four settings, with their defaults and ranges. |

The **CORS gap** (`FRONTEND_SERVICES.md` 10.3) applied to the new routes too. The front-end
architecture solved it on 2026-11-21 with no change to the API: the deployed page calls every
route through its own address (`docs/FRONTEND_ARCHITECTURE.md` section 13.3).

---

## 17. Security

| Concern | Control |
|---|---|
| Authentication | unchanged: every route behind the Lambda authorizer |
| Authorization | the gate in every handler, asked about the calendar of the path (the role, read from the caller's link at every request; `404 calendar_not_found` for a person who is nothing on the calendar), then the role check; ownership check on appointment routes (R-PERM-01: 404 for others' appointments) |
| Privacy between Users | a User never receives another User's identifier, name, note or appointment id; only the places left of a slot and anonymous `busy` intervals where a time is full (D29) |
| A person whose link is gone, still holding a valid token | the link is read at every request, so the next one answers `404 calendar_not_found`. A booking or a change already past that read fails the link's check in its transaction (R-BOOK-10) |
| An Administrator learning of a User's other calendars | nothing of another calendar is answered to an Administrator: their view's `busyElsewhere` is always empty, and a removal's `204` does not say what became of the account (R-DEL-05). The one thing they can learn is `409 user_busy` for a time at which the User is taken elsewhere (R-BOOK-12), with the body of a User busy in their own calendar, one time at a time and only by trying to book it |
| Privilege boundary | unchanged: no calendar route touches Cognito groups or passwords; `GET /calendars/{calendarId}/users` is read-only |
| Input validation | `zod` `.strict()` schemas from `shared/` on body, path and query; size limits on every list and string |
| Abuse / cost | existing stage throttling; count limits (types, patterns, windows per date, appointments per User when set); provisioned capacity |
| Least privilege | one role per function, actions of 14.1 only, table and pool ARN only |
| Logs | no notes, bodies or conflict lists (14.5) |
| Data at rest | encrypted; deletion protection on the new table |

---

## 18. Testing and acceptance

### 18.1 Unit tests

- `shared/`: time helpers (DST forward/back, non-whole-hour offset, `24:00`), schemas (every
  bound), `definedWindows` (pattern validity edges, override replaces, one-off adds), merging,
  `slotsOf` (counted from the window's start: 09:05–11:05, joined windows, a leftover 08:30–12:00,
  01:05–04:05 on both DST nights), `lastsWholeHours` and the three window bodies (09:05–11:05,
  09:05–10:30, 23:00–24:00, 23:05–24:00), the 5-minute step of an instant
  (on it, off it, the nights the clocks change, a zone whose offset is not a whole hour), overlap edges (touching is not overlapping), the
  people in an interval (D25: touching appointments are not present together, the peak of
  overlapping custom times, the night clocks go back).
- `backend/src/lib`: `calendarRules` for every rule id of sections 6–10, with a fixed "now"
  (a User's start on the step and a slot, on the step and not a slot, off the step);
  `calendarDb` with `aws-sdk-client-mock`, including the lock retry (cancelled twice, then success;
  three times → `concurrent_update`) and transaction shapes; `cognito.ts` additions.
- Handlers: role, validation, mapping of each rule failure to its status and code, log line
  without the note.

### 18.2 Integration journeys (back end, `tests/integration/calendar.test.ts`, `RUN_INTEGRATION=1`)

The calendar is global (one set of settings, one availability), so the journeys own the local
`calendar` table: the file starts by **emptying it** (every item, through DynamoDB Local on
`localhost`; the helper refuses any other endpoint), which also removes whatever an earlier failed
run left behind. The local table lives in memory and is lost at `local:down` anyway; data made by
hand for exploration is lost when the journeys run.

The seeded people are fixtures that no test deletes (Hello World plan, step 6). The
scenarios' `alice` and `bob` are therefore played by two throw-away Users, **`dave`** (alice) and
**`erin`** (bob), made straight in the local stack at the start, each an account with an accepted
link with the role `user` to the first local calendar (`createPerson` of
`backend/tests/integration/setup.ts`, with no invitation), and removed at the end (and
removed first, so a failed run can be repeated). The journeys write the two local calendars and
their links again after emptying the table. Every path of a request is built by `calendarPath`
of the same file, for the first local calendar unless another is named.

### 18.3 Acceptance scenarios

Time zone `Europe/Rome`. "Now" is set by the scenario. Defaults apply unless stated.

**How a fixed "now" is proven.** `sam local` runs on the real clock, so every scenario is proven
twice: (1) in the handler's unit tests, with a fake clock and the exact dates of the table; (2) in
the integration journeys (18.2), with the same shape on dates counted from the real today (e.g.
"the next Monday at least 8 days ahead") and settings chosen to make the timing rule decidable
(e.g. a notice of 720 h to prove `cancellation_notice_too_short`). An appointment that has already ended
cannot be booked through the API (R-BOOK-03), so the journey of AC-31 writes it directly
into DynamoDB Local, as the existing journeys already read the table directly. The unit tests of
`removeUser` prove the cancellations of AC-29, and a journey that deletes a User's link directly
proves R-BOOK-10.

| Id | Given | When | Then |
|---|---|---|---|
| AC-01 | No settings saved | anyone `GET /calendars/{calendarId}/settings` | 200 with the defaults, `updatedAt: null` |
| AC-02 | — | User `PUT /calendars/{calendarId}/settings` | 403 `forbidden` |
| AC-03 | Type "Studio" exists | admin creates "studio" | 409 `type_name_exists` |
| AC-04 | Pattern Mon 08:00–12:00 Studio from 2026-11-01, no end | User views 2026-11-16 (Mon) at now 2026-11-10 | window 07:00Z–11:00Z, slots 07, 08, 09, 10Z |
| AC-05 | AC-04 + pattern Mon 11:00–13:00 Pool, same validity | admin creates it | 409 `availability_overlap` |
| AC-06 | AC-04 | admin sets override 2026-11-16 `[09:00–12:00 Studio]` | 200. That day has one window 08:00Z–11:00Z; the other Mondays are unchanged |
| AC-07 | AC-04 | admin sets override 2026-11-23 `[]` | that Monday has no windows |
| AC-08 | AC-04 | admin creates a one-off window 2026-11-16 12:00–13:00 Studio | merged effective window 08:00–13:00 local; slot 12:00 offered |
| AC-09 | AC-04 | admin creates a one-off window 2026-11-16 11:00–13:00 | 409 `availability_overlap` |
| AC-10 | AC-04 | alice books 2026-11-16 09:00 local | 201, `end` = +60 min, type Studio, event `appointment.booked` written |
| AC-11 | AC-10 | bob books the same slot | 409 `slot_taken` |
| AC-12 | AC-10 | bob's view of that day | 09:00 not in `slots`, one `busy` interval, no alice data anywhere |
| AC-13 | AC-04 | alice books 09:30 local | 409 `outside_availability`: on the 5-minute step, but not a slot of the window (R-BOOK-06, D33) |
| AC-14 | AC-04 | admin books alice 09:15–10:00 local | 201 |
| AC-15 | AC-14 | alice books 09:00 local | 409 `user_busy`: the hour overlaps her own 09:15–10:00 in part (R-BOOK-12 comes before R-BOOK-07); to move it she changes that appointment (8.4) |
| AC-16 | AC-04 | alice books 12:00 local (outside the window) | 409 `outside_availability` |
| AC-17 | `bookingHorizonDays` 7, now 2026-11-10 | alice books 2026-11-23 09:00 | 409 `booking_beyond_horizon`; the admin can book the same for alice: 201 |
| AC-18 | `minBookingNoticeHours` 48, now 2026-11-15T10:00 local | alice books 2026-11-16 09:00 | 409 `booking_notice_too_short` |
| AC-19 | `maxFutureAppointmentsPerUser` 1, alice holds one future appointment | alice books another | 409 `appointment_limit_reached`; admin booking for alice: 201 |
| AC-20 | alice holds 2026-11-16 09:00 local; now 2026-11-15T09:00 local | alice cancels | 200, `cancelReason: cancelled`, slot free again |
| AC-21 | same; now 2026-11-15T09:01 local | alice cancels | 403 `cancellation_notice_too_short`; admin cancels: 200 |
| AC-22 | alice holds 09:00; enough notice | alice changes to 10:00 the same day | 201, old `changed` + `replacedBy`, new `replaces`; one `appointment.changed` event |
| AC-23 | alice holds 09:00 and 10:00 is taken | alice changes to 10:00 | 409 `slot_taken`; the 09:00 appointment is still `booked` |
| AC-24 | admin holds alice 09:00–10:00 | admin changes it to 09:00–10:30 | 201 (overlap with its own old time ignored) |
| AC-25 | alice holds 2026-11-16 09:00 local | admin sets override 2026-11-16 `[]` | 409 `availability_conflict`, `conflicts` names alice's appointment; nothing changed |
| AC-26 | AC-25 | admin changes the pattern's type to Pool | 409 `availability_conflict` |
| AC-27 | AC-25 | admin extends the pattern to 07:00–12:00 | 200 |
| AC-28 | Studio used by a pattern | admin deletes Studio | 409 `type_in_use` |
| AC-29 | alice holds two future and one past appointment | alice is removed from the calendar, or leaves it (10.2) | both future ones `cancelled` / `user_removed`, two events, their two booked times gone (one in progress would be cancelled too: `end > now`); the past one unchanged; alice's still-valid token gets 404 `calendar_not_found` when booking |
| AC-30 | alice's appointment id | bob cancels it | 404 `appointment_not_found` |
| AC-31 | an ended appointment | admin cancels | 409 `appointment_not_active` |
| AC-32 | alice and bob are Users of the calendar | admin `GET /calendars/{calendarId}/users` | alice, bob, by address; not admin (proven by the journey of the calendar's Users, in `tests/integration/journeys.test.ts`) |
| AC-33 | — | `GET /calendars/{calendarId}/view?from=2026-11-01&to=2026-12-15` | 400 `invalid_request` (span > 31 days) |
| AC-34 | Two bookings of the same slot sent at the same moment (unit test with a mocked transaction conflict; integration with `Promise.all`) | — | exactly one 201; the other 409 `slot_taken`. The retry on the lock is proven by the unit test: `sam local` may serve the two requests one after the other, and then no retry happens |
| AC-35 | Pattern Sun 01:00–04:00 local valid on 2027-03-28 (clocks go forward) | admin views 2027-03-28 | slots 01:00 and 03:00 local, each 60 real minutes |
| AC-36 | Any write above | inspect CloudWatch/local logs | no note text, no request body |
| AC-37 | Type Pool, capacity 3, pattern Mon 14:00–18:00 Pool | alice and bob book 2026-11-16 14:00 local | 201 both; carol's view: slot 13:00Z with `capacity` 3, `placesLeft` 1, nothing `busy` at that hour |
| AC-38 | AC-37, carol books 14:00 too | dan books 14:00 | 409 `slot_taken`; dan's view: 13:00Z not in `slots`, one `busy` interval 13:00Z–14:00Z |
| AC-39 | AC-38 | admin books dan 14:00 without `overbook`, then with `overbook: true` | 409 `slot_taken`, then 201; the admin's view: slot 13:00Z with `placesLeft` 0 |
| AC-40 | AC-37 | admin books alice 14:00 again with `overbook: true` | 409 `user_busy` (R-BOOK-12 comes before R-BOOK-07 and is not lifted) |
| AC-41 | AC-04 | alice books 2026-11-16 09:00 with `overbook: true` | 403 `forbidden` |
| AC-42 | Pool with capacity 2; admin books alice 14:00–14:30 and bob 14:30–15:00 local | carol books 14:00 | 201 (never two people at one instant); then dan books 14:00: 409 `slot_taken` |
| AC-43 | AC-38 | admin edits Pool to capacity 1 | 200; the three appointments stay `booked`; the admin's slot 13:00Z has `placesLeft` 0, 14:00Z has 1 |
| AC-44 | — | admin creates a type without `capacity`, then renames it sending only `name` | 201 with `capacity` 1, then 200 with `capacity` 1; after an edit to capacity 3, a rename with `name` only keeps 3 |
| AC-45 | Pattern Mon 08:05–12:05 Studio from 2026-11-01, no end | User views 2026-11-16 (Mon) at now 2026-11-10 | window 07:05Z–11:05Z, slots 07:05Z, 08:05Z, 09:05Z, 10:05Z: counted from the window's start (R-SLOT-01, D33) |
| AC-46 | AC-04 | admin books alice 10:10–10:35 local | 201 |
| AC-47 | AC-04 | admin books alice 11:00–11:05 local | 201: five minutes, the shortest appointment (R-BOOK-02) |
| AC-48 | AC-04 | admin books alice 10:07 local; alice books 10:10 local | 400 `invalid_request` for the first, off the 5-minute step; 409 `outside_availability` for the second, on the step but not a slot (R-BOOK-06, D33) |
| AC-49 | Type Studio | admin creates a pattern, sets an override and creates a one-off window, each 09:05–10:30 | 400 `invalid_request` for each, naming `end` (`windows.0.end` for the override); nothing stored (D33) |
| AC-50 | Override 2026-11-16 `[09:05–10:05 Studio]` and a one-off window 10:05–12:05 Studio | User views 2026-11-16 | one effective window 09:05–12:05 local; slots 09:05, 10:05 and 11:05 local (6.6, R-SLOT-01) |
| AC-51 | Pattern Mon 09:05–11:05 Studio | alice books 2026-11-16 09:05 local; alice books 09:00 and 09:10 | 201, `end` 10:05 local; 409 `outside_availability` for both of the others (R-BOOK-06) |
| AC-52 | Pattern Sun 01:05–04:05 Studio | views of 2027-03-28 (clocks go forward) and 2026-10-25 (clocks go back) | slots 01:05 and 03:05 local; then 01:05, 02:05 (+02:00), 02:05 (+01:00) and 03:05 local, each 60 real minutes (R-SLOT-01). Proven by the unit tests only: the local stack cannot move its clock |

### 18.4 Smoke test (local and cloud)

`scripts/smoke.sh` plays one journey of the calendar, against the local stack and, after every
deploy, the cloud. It uses the API only and never prints a calendar answer body (the status and
the error code only, since an answer may hold a note). The whole script, with the checks that
are not this specification's (the people and their invitations, the two calendars kept apart,
the assistant, the password, the mail, the deletion), is `docs/ARCHITECTURE.md` section 9.3.

1. **A calendar of its own.** The script creates two throw-away calendars and their people
   (section 4): an Administrator and three Users in the first, "A", where this journey runs.
   So the journey works whatever the real calendars hold: it never reads or writes one, it
   searches no free hour, and the settings it meets are a new calendar's defaults (section 9),
   which it reads and never writes.
2. **The date.** The first date from today + 50 (local, the zone of the settings' answer) on
   which 03:00 to 05:00 are two whole hours of 60 real minutes each: a date on which the
   clocks change is passed over. With the default settings a User may book and cancel there
   (R-BOOK-04, R-BOOK-05, R-CAN-03).
3. **The journey, one check line each.** The settings read. As the Administrator: a type
   `smoke` of capacity 2 (R-TYPE-05); a one-off window 03:05–03:50, not whole hours (D33),
   refused `400 invalid_request`; the one-off window 03:00–05:00 created. As a User: their own
   booking of the slot 03:00 (`start`, no `end`, the note `smoke-test note <epoch>, must never
   reach a log`; the answer is `booked`, 60 minutes, that type, that note); `upcoming` holds
   that appointment with its note; the change to 04:00 (section 8.4: the old one `cancelled`
   with `cancelReason` `changed`, the new one `booked` with the note carried over, R-CHG-03);
   the cancel (`cancelled`, `cancelReason` `cancelled`). As the Administrator: the custom
   times 03:10–03:35 for the User (`userId`, `start`, `end`; the answer `booked` with exactly
   those two instants, D32 and R-BOOK-02, and the User named), cancelled; 03:07–03:35, whose
   start is off the step, refused `400 invalid_request`.
4. **The capacity** (D24 to D31), in the slot 04:00: a User's own `overbook: true` is `403
   forbidden` (AC-41); the Administrator books two Users (201 both); the Administrator's view
   holds the slot with `capacity` 2 and `placesLeft` 0 (R-SLOT-04), a third User's view does
   not offer it and shows its hour `busy` (R-SLOT-03, R-SLOT-06); booking the third is `409
   slot_taken` (R-BOOK-07), then 201 with `overbook: true` (R-BOOK-13); booking the first
   again, forced, is `409 user_busy` (R-BOOK-12).
5. **Busy in another calendar** (R-BOOK-12 over every calendar of the person, section 8.2):
   the person of both calendars books 03:00 in the second; in the first their view holds that
   hour in `busyElsewhere` and offers no slot there, the Administrator's view holds nothing of
   it, and the Administrator's booking of that person at that hour is `409 user_busy`, with
   the very body of a User busy in the first calendar itself.
6. **Clean-up and history.** The script cancels and deletes nothing one by one: at its end,
   and on every exit (Ctrl-C included), it deletes the two calendars through the API, and the
   deletion takes their appointments, events, windows and types with it
   (`docs/ARCHITECTURE.md` section 6.10). No history of a run stays in the table. A removal
   that fails prints what is left, never a body, and the exit is 1.

AC-36 is checked on top of it: locally by searching `local:api`'s output for every journey's note
texts, body-only keys, tokens and passwords (plan step 52); in the cloud by searching the calendar
functions' logs for `must never reach a log` (`docs/RUNBOOK.md`).

---

## 19. Changes to existing documents and code

| Where | Change |
|---|---|
| `docs/ARCHITECTURE.md` | F5 (calendar) in 1.1; diagram and table of section 2 (new functions, table `calendar`); section 3 table of who can call what; section 4 routes + new codes + `conflicts`; section 5.3 table `calendar`; section 6 new sequence diagrams (book, change, availability edit with conflict, delete user with appointments); 7.1 IAM rows (including the four shared calendar policies of 14.3); 7.3 residual-risk note (marker); section 8 (cognito-local calls to check); section 10 cost (capacity 10/10); section 14 assumptions A1–A5 below |
| `docs/IMPLEMENTATION_PLAN.md` | New steps (section 21 outline) with acceptance checks |
| `docs/FRONTEND_SERVICES.md` | `api.ts` changes (16.1); new sections for the five services and `listUsers` |
| `docs/FOLDER_STRUCTURE.md` | `shared/src/calendar/` folder |
| `docs/RUNBOOK.md` | The deploy's change-set check names `CalendarTable` next to `MessagesTable` ("replace/delete means data loss: answer N"); the stack-removal procedure retains `CalendarTable` too; `CalendarTimeZone` must not change once data exists (1.3); the smoke test's calendar journey |
| `README.md`, `CLAUDE.md` | New routes in the curl examples; `CALENDAR_TABLE` in the local notes; this document in "Where the truth lives" |
| `shared/src/api.ts` | 11.3 |
| `backend/src/handlers/deleteUser.ts` | 10.2 |
| `backend/template.yaml`, `scripts/local-seed.sh`, `scripts/smoke.sh` | 14.3, 14.4, 18.4 |

---

## 20. Design decisions and their reasons

| # | Decision | Why | Alternative considered |
|---|---|---|---|
| T1 | New table `calendar`, single-table design, no secondary index | D21; consistent reads for every rule check (13.3, 13.4) | Reusing `hello-messages`: its key cannot change in place. A GSI per access pattern: eventually consistent, so double bookings would be possible under races |
| T2 | One Lambda per route (21 new) | The Hello World pattern (architecture 2.1): one route = one function = one least-privilege role. The PO asked to keep the pattern unless there is a very compelling reason, and template length is not one | One function per resource (types, patterns, …) routing on method and path: ~6 functions and a much shorter template, but shared roles and a router inside the code. Recorded here in case template size becomes a real problem |
| T3 | One global optimistic lock | Serializable with the least code; contention is irrelevant at N6 (13.4) | Per-day or per-slot lock items: more items per transaction, more cases (changes across days); the next step if load ever grows |
| T4 | Effective windows computed on each request, never stored | At most 50 patterns; nothing to keep in sync; editing a pattern needs no rewrite of future dates | Materialising windows per date: fast reads, but every pattern edit would rewrite months of items |
| T5 | Times in UTC instants for appointments, local wall-clock for rules | D1. Appointments are absolute events; patterns are human rules that must survive DST | Everything in local time: ambiguous at the DST change; everything in UTC: "Monday 08:00" would drift by an hour twice a year |
| T6 | Time helpers with `Intl`, no date library | `shared/` allows only TypeScript and `zod`; `Intl` is built in on both sides | `date-fns-tz`, `luxon`: would be a new dependency in `shared/` (a design change by FOLDER_STRUCTURE rules) |
| T7 | Cancel = `POST …/cancel`, appointment kept | D17 history; a `DELETE` that does not delete would mislead | `DELETE /calendars/{calendarId}/appointments/{id}` |
| T8 | Change creates a new appointment id | D16 says change = cancel + book; ids stay immutable; the pointer item never moves; history shows both | Updating the appointment in place |
| T9 | Event item in the same transaction | Section 15: notifications later without redesign, no lost events | Enabling Streams on appointment items directly: no actor or previous state, and every note edit would look like a change |
| T10 | Deleted-user marker checked in booking transactions | Closes the 15–20 min window for the calendar for one ConditionCheck | Calling Cognito in every booking: a network round-trip per request |
| T11 | Users' views return windows unmerged, admin views add sources | One shape for both, admin-only fields optional | Two response types |
| T12 | `GET /calendars/{calendarId}/view` returns slots computed server-side | One place decides (the back end); the view only renders | Front end computes slots from rules: duplicates the decision and needs every appointment |

---

## 21. Implementation outline (input for the plan)

A suggested order. The plan fixes the steps and their acceptance checks. Step numbers start at
41, after the brief number of this feature.

| Step | Content | Acceptance |
|---|---|---|
| 41 | `shared/src/calendar/` (time, schemas, rules, types, defaults) + new error codes | `npm run test:unit -w @shared-calendar/shared` 100 %, DST cases green |
| 42 | `template.yaml` table + parameter, local seed, `calendarDb.ts` with the lock and retry | unit tests; the table visible in dynamodb-admin |
| 43 | Settings and types routes (1–6) | unit + local curl |
| 44 | Patterns, overrides, one-off windows (7–14) with overlap and conflict checks | unit tests for R-AV-*; AC-04 to AC-09 locally |
| 45 | `GET /calendar` (15) | AC-04, AC-08, AC-12, AC-33, AC-35 |
| 46 | Appointments: list, book, note, cancel, change (16–20), events | AC-10 to AC-31, AC-34 |
| 47 | `GET /users`, `deleteUser` changes | AC-29, AC-32 |
| 48 | Back-end integration journeys + smoke addition; `verify` green | `npm run verify` |
| 49 | Front-end `api.ts` changes and the five services + `listUsers` | `npm run verify -w frontend`, 100 % |
| 50 | Front-end integration journeys | `RUN_INTEGRATION=1 npm run test:integration -w frontend` |
| 51 | Documents of section 19; deployment when instructed | the docs merged; smoke PASS in the cloud |

Follow-ups, not in this feature: e-mail notifications (section 15.3); date-range closures;
fortnightly/monthly patterns; per-User settings; a "force" option for availability changes that
cancels the affected appointments through the normal path.

---

## 22. Assumptions and open points

Assumptions (the PO accepted defaults that left these details to the analyst). **All eight were
confirmed by the PO on 2026-11-10 (brief 41).**

| # | Assumption |
|---|---|
| A1 | The calendar time zone is `Europe/Rome`. It is a deployment parameter, so another zone needs no code change, but it must be chosen before the first data exists. |
| A2 | "1 day" of notice means 24 hours, not "before midnight of the previous day". |
| A3 | Viewing past dates shows the windows as the current rules define them. Past availability is not kept as history; past appointments are. |
| A4 | Weekly patterns may have a `validFrom` in the past. Overrides and one-off windows may not be dated before today. |
| A5 | Count limits not stated by the PO and chosen to keep transactions and responses bounded: 20 types, 50 patterns, 10 override windows and 10 one-off windows per date, 31-day calendar view, 92-day appointment list. |
| A6 | A User can see their own cancelled and past appointments (their history). |
| A7 | Changing the User of an appointment is not a "change": the Administrator cancels and books again. |
| A8 | No-shows and attendance are not tracked. |

Open points to check during implementation (not decisions for the PO):

| # | Point |
|---|---|
| O1 | ~~cognito-local's support for `ListUsersInGroup` and `AdminGetUser`~~ Checked: both are implemented (14.4). |
| O2 | ~~The template's growth (≈ +1 450 lines with the shared policies of 14.3 and `Globals`): confirm during implementation that it stays reviewable; otherwise revisit T2 with the PO.~~ Checked at plan step 44 (2026-11-12), with 6 of the 21 calendar functions: one function block (function, `Metadata`, log group, role, comment) is 64 lines, of which only the name, handler, method, path and permission sets differ; the template is estimated at about 2 060 lines when complete, about +1 500 against this estimate of +1 450. The local stack with 10 functions used about 0.75 GB and was ready in about 14 s; extrapolated to 25 functions, about 1.4 GB and about 30 s, so neither fallback (`LAZY` warm containers, a bigger machine) is needed. **The PO confirmed T2 (one Lambda per route) on 2026-11-12.** |
