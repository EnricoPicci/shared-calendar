# Shared calendars: the GDPR changes (implementation plan)

**Version:** v6 (2026-12-01): step y6 run, the plan finished: released as `v4.2.0`, the
steps in `docs/RUNBOOK.md` section 2.6 and the record in its section 5.15; the retention's
first run is looked at the morning after. v5 (2026-12-01): step y5 written (the register, the breach page, the list for
the lawyer); the Product Owner wrote who runs the platform in `frontend/src/texts/operator.ts`,
which step y6 asked for first. v4 (2026-12-01): step y4 built, as planned (finding F6 settled: the job takes the
calendar's lock; step y4 says what was added to the plan's list); the Product Owner accepted
step y3 as built. v3 (2026-12-01): steps y1 to y3 built. Step y3 was built simpler than v2 planned
it (finding F5 and step y3 say how): two routes of
the notice's own, and a button that is always there, in place of a field in three answers of
the API and a change to the rename. v2 (2026-12-01): the five proposals decided by the Product Owner (section 2); a
calendar's own notice is a text typed in the application, not a web address, which changes
finding F5 and step y3. v1 (2026-12-01): the plan, from the decisions of
`docs/GDPR_ANALYSIS.md` section 9.
**Brief:** `prompts/19-gdpr/gdpr-g01-the-problem.md`; the analysis it asked for is
`docs/GDPR_ANALYSIS.md`, and this plan builds its section 6.
**Governed by:** `docs/ARCHITECTURE.md`, `docs/MULTI_CALENDAR_ARCHITECTURE.md`,
`docs/EMAIL_ARCHITECTURE.md`, `docs/MULTILANGUAGE_ARCHITECTURE.md`,
`docs/FRONTEND_SERVICES.md`, `docs/FRONTEND_ARCHITECTURE.md`. On any conflict those documents
win, and this plan is fixed. Each step writes what it builds into them.
**Branch:** `gdpr`, in its own worktree, from `main` at `v4.1.0`; merged into `main` in the
last step.

---

## 1. What is asked, and the shape of the answer

The application holds ordinary personal data and must comply with the GDPR in the simplest
way that does (`docs/GDPR_ANALYSIS.md` section 1). Four changes to the application, and four
documents beside it:

- **A week for Hello World** (G3): each message carries an expiry and the table deletes it.
- **The postal address optional** (G4): an invitation is accepted with the two names alone.
- **A privacy notice** (G1): one page of the platform, in English and Italian, readable
  without signing in, linked from every screen and from the two invitation mails. A calendar
  may add a notice of its own, a text its Administrator types, shown inside it and on its
  invitation.
- **Retention** (G2): a daily job deletes, calendar by calendar, the appointments whose day
  is more than 24 months ago and the calendar events older than 60 days.
- **The documents** (O1 to O4): the notice's text, a register of processing, the page of the
  runbook for a data breach, and what the lawyer is asked.

No consent, no tick box, no cookie banner, nothing recorded about who read what. Removing a
User and leaving a calendar stay as they are.

## 2. Decided before the first step

The Product Owner's decisions, numbered as in `docs/GDPR_ANALYSIS.md` section 9:

| # | Decision |
|---|---|
| 1 | Simple shared calendars; the simplest approach that complies; no sentence about health practices in the contract. |
| 2 | Erase means delete: appointments are deleted at the end of the retention period, 24 months. |
| 3 | The postal address is optional. |
| 4 | The Hello World messages expire after one week. |
| 5 | A privacy lawyer reviews the points marked (lawyer). |
| 6 | One notice of the platform; a calendar may add a notice of its own. |
| 7 | 24 months is one value for the platform, not a setting of each calendar. |
| 8 | The appointments of a person who left or was removed are deleted after the 24 months, like the others. |

**The plan's five proposals, decided by the Product Owner on 2026-12-01:**

| # | Decision | Step |
|---|---|---|
| P1 | A calendar's own notice is **a text typed in the application** by its Administrator (the proposal was a web address; a business may have no site). | y3 |
| P2 | **Calendar events live 60 days.** Nothing reads them yet (`docs/SHARED_CALENDAR_SPEC.md` section 15: an outbox for notifications that do not exist); 60 days leaves room to build them. | y4 |
| P3 | **The notice's text is drafted in step y2**, in both languages, from `docs/GDPR_ANALYSIS.md` section 8 row O2, read by the Product Owner and then by the lawyer. The release does not wait for the lawyer while the Product Owner is the only Administrator. | y2 |
| P4 | **The operator's name and contact in the notice are texts**, in `frontend/src/texts/`, not parameters of the deployment: there is one installation. | y2 |
| P5 | **The release is `v4.2.0`**, the API then the page. | y6 |

**What P1 leaves to this plan**, proposed here and built so unless said otherwise: the notice
is **one text**, in the language or languages its Administrator chooses to write, at most
5 000 characters, shown as plain text exactly as typed. Not one text per language of the
page: the Administrator knows which languages their people read, and the application has
nothing to translate or to keep in step.

## 3. What planning found

Read in the code of `main` at `v4.1.0`. Each finding names the step it belongs to.

**F1. Hello World (y1).** `backend/src/handlers/hello.ts` writes through `putMessage` of
`backend/src/lib/db.ts`: an item with no expiry. The table has no time to live in
`backend/template.yaml`; `docs/ARCHITECTURE.md` section 5.2 says "no TTL (messages are
kept)". The change is one attribute, `expiresAt` (epoch seconds, now + 7 days), and
`TimeToLiveSpecification` on the table, as on `assistant` and `mail`. The messages already in
the cloud have no `expiresAt` and are never deleted by it: the release deletes them once.

**F2. The address (y1).** `PostalAddress` in `shared/src/user.ts` asks for 1 to 300
characters. `backend/src/handlers/acceptInvitation.ts` answers `409 details_required` while
one of the three details is missing; the sentence is in `frontend/src/texts/texts.en.ts` and
`texts.it.ts`. The first sign-in's "Your details" (`frontend/src/views/details.view.ts`) and
"My details" ask for it. `GET /me` and the Users' list answer `address` as a string, the
Excel files have its column. To settle in the step: how an empty address is stored in Cognito
(the attribute absent, or written empty), tried on cognito-local and checked in AWS's
reference, and whether `updateMe`'s role needs one more Cognito action for it. The API answers
`address: null` for none, as it does today for a super-user.

**F3. The notice's page (y2).** The page is one `frontend/index.html` with addresses after
`#` (`#/calendars`), its texts under `data-text` keys from `frontend/src/texts/`, held by a
type and by budgets. A notice is a new address, `#/privacy`, that needs no sign-in, with its
text among the page's texts in both languages: the hard rule of the root `CLAUDE.md` on texts
is kept, and the page loads nothing from elsewhere. Opened from a mail by a person not signed
in, it is shown in the language the sign-in screen would choose. The link "Privacy" goes on
the sign-in screen and in the frame every other screen shares.

**F4. The two invitations (y2).** A new person's invitation is Cognito's, worded by the
invitation function (`backend/src/handlers/inviteMessage.ts`) from
`shared/src/mail/texts.*.ts` (`invitationMailText`); a person with an account gets the
mailer's, from the same texts. Both already carry the page's address (`PAGE_ADDRESS`): the
notice's link is that address with `#/privacy`. The template's own `InviteMessageTemplate`, the
words used before the function answers, gains the same sentence. The mailer's invitation names
no calendar (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.4) and keeps naming none: it
carries the platform's notice only.

**F5. A calendar's own notice (y3).** The person must be able to read it before Accept, and
the invitations a person sees come from `GET /me` (`MyInvitation` and `MyCalendar` in
`shared/src/person.ts`: the calendar's identifier, name and role). A text of up to 5 000
characters per calendar does not belong in that answer, which is read after every sign-in:
the text is read when asked, by a new route, `GET /calendars/{calendarId}/privacy`. (v2 also
gave the two lists, and the super-user's, a field `hasPrivacyNotice`, so that the page would
show the link only for a calendar that has a notice. **As built, no answer gains a field**: the
button "Privacy of this calendar" is always there, and the dialog it opens says when the
calendar has no notice of its own and the platform's applies. The three answers are built and
checked in some forty files of the three packages; the field would have changed them all to
hide one button.) Like accepting and declining, that route
cannot ask the gate, since an invited person is nothing on the calendar yet: it answers a
super-user and a person whose link to the calendar is `accepted` or `pending`, and `404` to
anybody else, as for a calendar that does not exist. It joins the function `read` in
`FUNCTION_ROUTES`, whose role already reads the table `calendar`. The text is an attribute of
the calendar's item, written by a route of its own, `PUT /calendars/{calendarId}/privacy`
(the Administrator or a super-user, in the function `calendarWrite`, whose role already
writes that item); `null` takes it away. (v2 had the rename, `PUT /calendars/{calendarId}`,
take it as an optional field. **As built the rename is untouched**: a write of its own needs
no lock on the calendar's name and cannot fail for a name that is taken.) It
is a calendar's data, like its name, not one of the page's texts: the rule of the root
`CLAUDE.md` on texts does not apply to it, and the page shows it as text, never as HTML. The
eraser deletes it with the calendar's item. The assistant has no tool for it and never reads
it: it stays in the pages (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 3.1 gains the row).

**F6. What the job deletes (y4).** A calendar's appointments are one partition,
`CAL#<calendarId>#APPT`, sorted by start: "older than the cut" is one `Query` with
`SK <` the instant, no scan. The events are `CAL#<calendarId>#EVENT`, sorted by the moment
they happened: the same. An appointment that has ended can no longer change, so an event is
never younger than its appointment's end, and every event of a deleted appointment is already
gone. An appointment goes with its pointer (`APPTID#…`) and, if still `booked`, its person's
booked time (`PERSON#<id>#BUSY`): `appointmentDeletes` in `backend/src/lib/calendarDb.ts`
already builds exactly these for the eraser. The eraser's page (`eraseCalendarPage`) only
works on a calendar being deleted and takes everything; the job needs its sibling with a
bound. **Settled in the step:** the job takes the calendar's lock, as the eraser does: items
this old cannot be written by anyone else, but one way for every write is simpler to reason
about, and the cost is one more item a transaction.

**F7. The cut (y4).** "24 months after the appointment's day": the cut is the local midnight,
in the calendar's time zone, that starts the day 24 months before today
(`shared/src/calendar/time.ts` has the helpers). The numbers live once, in `shared/`
(`RETENTION`: 24 months, 60 days, 7 days), so that the code and the notice's text cannot
disagree.

**F8. The links between two halves of a change (y4).** A changed appointment keeps
`replaces` and `replacedBy`, the identifiers of the other half. The two halves have different
starts, so one may be deleted before the other. No handler and no view follows these
identifiers to read the other appointment (searched: only the answer's own fields carry
them); the step confirms it and says in `docs/SHARED_CALENDAR_SPEC.md` section 8.1 that an
identifier may name an appointment that is gone.

**F9. The job as a function (y4).** A function with no route, started once a day by its own
timer and the timer's own role, like the starter of the daily mail
(`DailyStarterFunction`, `DailyMailSchedule`): it lists the active calendars and deletes in
pages, each calendar by itself so that one failure does not stop the others, and throws at
the end if any failed. Its role: the shared read and delete policies of the table `calendar`,
nothing of Cognito, of `mail` or of `assistant`. An alarm on its errors, like
`EraserErrorsAlarm`. The table's 10 write units bound the pace: pages of 30 appointments, as
the eraser's.

**F10. What else reads old appointments (y4).** The Excel "backup" starts at the 1st of last
month and a file on demand covers at most 366 days: neither reaches the cut. The list and the
view answer what is there. Nothing needs a change.

**F11. Sentences the documents must lose.** `docs/EMAIL_ARCHITECTURE.md` section 5.2 and
`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 4.2 promise a consent step at the first
sign-in: there is none (y2). `docs/ARCHITECTURE.md` section 5.2 ("messages are kept") and
section 5.3 ("history is kept"), and `docs/SHARED_CALENDAR_SPEC.md` where it says an
appointment is never deleted (y1, y4).

**F12. The walk and the journeys.** Each step changes screens or routes: its checks of
`docs/FRONTEND_WALK.md` and its journeys with their pages under `docs/journeys/` are named in
the step, and only those are run (the root `CLAUDE.md`, "Working rhythm").

## 4. Steps

One step at a time; each ends with its acceptance check and a stop for review. Nothing is
deployed before step y6.

| Step | What | Touches |
|---|---|---|
| y1 | Hello World's week; the address optional | shared, back end, page, template |
| y2 | The platform's notice: the page, the link on the screens and in the invitations | page, shared texts, back end, template |
| y3 | A calendar's own notice | shared, back end, page, the function groups |
| y4 | Retention: the daily job | shared, back end, template |
| y5 | The documents: register, breach page, what the lawyer is asked | documents only |
| y6 | The release `v4.2.0` | merge, regression, deploy when asked |

### Step y1 — Hello World's week, the address optional

- `shared/`: `RETENTION` with its three numbers (F7); `PostalAddress` accepts none; `address`
  is `string | null` in the person's answers and in the Users' list.
- Back end: `hello.ts` and `putMessage` write `expiresAt`; `acceptInvitation.ts` asks for the
  two names; `updateMe` stores no address when none is typed (F2).
- `backend/template.yaml`: the time to live of the Hello World table. In plain terms: the
  table is told which attribute holds an item's last day, and AWS deletes the item some time
  after it, at no cost.
- Page: "Your details" and "My details" say what the address is for and accept it empty; the
  sentence of `details_required` in both languages; the Users' list and the detail of a
  person show none.
- Documents: `docs/ARCHITECTURE.md` sections 4, 5.1 and 5.2; `docs/MULTI_CALENDAR_ARCHITECTURE.md`
  section 4.2 (two details needed, the third optional); `docs/EMAIL_ARCHITECTURE.md` section
  6.3 (the column may be empty).
- **Acceptance:** `typecheck`, `lint`, `test:unit`; the journeys of the first sign-in and of
  accepting an invitation, with their pages; the walk's checks of "Your details", "My
  details" and the Users' list.

### Step y2 — The platform's notice

- Page: the address `#/privacy`, open without a sign-in, with a way back; the link "Privacy"
  on the sign-in screen and in the frame; the notice's text in `texts.en.ts` and
  `texts.it.ts`, drafted from `docs/GDPR_ANALYSIS.md` section 8 row O2, the numbers taken from
  `RETENTION` (P3, P4).
- `shared/src/mail/texts.*.ts`: one sentence with the notice's link in Cognito's invitation and
  in the mailer's; the template's `InviteMessageTemplate` the same (F4).
- Documents: `docs/FRONTEND_ARCHITECTURE.md` (the new screen and the link), `docs/EMAIL_ARCHITECTURE.md`
  sections 5.2 and 6.6, `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 4.2 and 5.5 (F11),
  `docs/ARCHITECTURE.md` section 7 (a row "Privacy notice").
- **Acceptance:** `typecheck`, `lint`, `test:unit` (the texts' tests hold both languages and
  the budgets); the back end's journey of an invitation (the mail's text carries the link);
  the walk of the sign-in screen, of the new screen at both widths and in both languages, and
  of the frame's link on one screen of each role.
- **For the Product Owner after the step:** read the notice's two texts; they go to the
  lawyer with step y5.

### Step y3 — A calendar's own notice

Built as finding F5 says, simpler than v2 planned.

- `shared/`: `PrivacyNotice` (plain text, 1 to 5 000 characters after trimming, line feeds
  kept, no other control character, as the postal address); `CalendarPrivacyBody`, the
  notice or `null` to take it away; `CalendarPrivacyResponse`, the answer of both routes.
- Back end: the calendar's item keeps `privacyNotice` (`setPrivacyNotice`); the handlers of
  `GET /calendars/{calendarId}/privacy`, in the function `read`, and of `PUT` on the same
  path, in `calendarWrite`, each with its lint entry (F5). No new function, role or policy.
- Page: the Administrator's field, with its count of characters, in the settings after the
  calendar's name; the button "Privacy of this calendar", under every screen of a calendar
  and on the invitation before Accept and Decline, which opens a dialog with the text, or
  with the sentence that the calendar has none.
- Documents: `docs/ARCHITECTURE.md` sections 4, 5.3 and 7.1, `docs/MULTI_CALENDAR_ARCHITECTURE.md`
  sections 7.1, 9.1 and 12.1, `docs/FRONTEND_SERVICES.md` and `docs/FRONTEND_ARCHITECTURE.md`,
  `docs/CONVERSATIONAL_ARCHITECTURE.md` section 3.1.
- **Acceptance:** `typecheck`, `lint`, `test:unit`; the journey of the two Administrators
  (a calendar's notice is `404` to the other calendar's people, read by an invited person,
  gone for a person whose invitation was withdrawn) and the page's own journey of the
  notice, with their pages (the journey of a calendar's life is unchanged: the notice goes
  with the calendar's item, which it already sees deleted);
  the walk of "Calendars" with an invitation, of the frame's link and of the Administrator's
  field.

### Step y4 — Retention

- `backend/src/lib/calendarDb.ts`: one page of a calendar's appointments before a cut, with
  their pointers and booked times, and one page of its events before a cut (F6).
- `backend/src/handlers/retention.ts` and its function: every active calendar, pages until
  none is left, one log line per calendar with the counts and no identifier of a person (F9).
- `backend/template.yaml`: the function, its role, its daily timer and the timer's role, its
  log group, its alarm. In plain terms: once a day AWS starts a small program that may read
  and delete in the table `calendar` and nothing else, and an e-mail arrives if it fails.
- `backend/package.json`: `npm run retention:run -w backend`, the job started by hand on the
  local stack, as `mail:daily` is.
- Documents: `docs/ARCHITECTURE.md` sections 2, 5.3, 6, 7.1 and 11; `docs/SHARED_CALENDAR_SPEC.md`
  sections 8.1 and 15 and decision D17 (history is kept for 24 months) (F8, F11);
  `docs/COMMANDS.md`; `backend/CLAUDE.md` if it lists the functions.
- **Acceptance:** `typecheck`, `lint`, `test:unit` (the cut on the nights the clocks change;
  an appointment the day before the cut and one the day after; a booked old one frees its
  person's time; a calendar being deleted is left to the eraser); a new journey with its page:
  appointments written at old dates, the job run, the old ones gone from the list and the
  young ones there. No screen changes.
- **As built.** `deleteOldPage` in `backend/src/lib/calendarDb.ts`, `retentionCuts` in
  `shared/src/retention.ts`, the function `RetentionFunction` with `RetentionRole`,
  `RetentionSchedule` (03:15 UTC, daily), `RetentionScheduleRole`, `RetentionLogGroup` and
  `RetentionErrorsAlarm` (a failure in a day). The journey is
  `backend/tests/integration/retention.test.ts`, its page `docs/journeys/backend/retention.md`.
  Beside the plan's list: `docs/RUNBOOK.md` section 7.6, what to do when the alarm's mail
  arrives. The cut is on an appointment's start, and an appointment that starts on the first
  day kept stays until the next day's run. The job takes no "now" from outside, locally
  either: the journey writes its old items straight in the local table.

### Step y5 — The documents

Documents only, written here and finished by the Product Owner with the lawyer.

- `docs/GDPR_REGISTER.md`: the register of processing (O3), the operator's page filled in
  from `docs/GDPR_ANALYSIS.md` section 4, and the page an Administrator fills in.
- `docs/RUNBOOK.md`: a section "A data breach" (O4): the signs, what to collect and from
  where, whom to tell and within what time, the log of breaches.
- `docs/GDPR_ANALYSIS.md` section 8: what the lawyer is asked, as a list to send (O1, O2):
  the contract with an Administrator, the split of section 3, Anthropic's guarantee for the
  transfer, the notice's two texts.
- `README.md` and the root `CLAUDE.md`: one line each pointing at the analysis.
- **Acceptance:** `npm run lint` (the references); the Product Owner's reading.
- **As written.** `docs/GDPR_REGISTER.md` v1 (the operator's two pages, as controller of the
  accounts and as processor of the calendars; the page an Administrator fills in; the
  suppliers; the log of breaches, which O4 needs and the plan had not placed);
  `docs/RUNBOOK.md` section 8; `docs/GDPR_ANALYSIS.md` v9, with its section 8.1, the ten
  questions for the lawyer, and section 4 brought to what is built. The register does not
  repeat the operator's name: it points at the page's texts, the one place that holds it.

### Step y6 — The release

Only when asked. Who runs the platform is written in `frontend/src/texts/operator.ts`: the
release reads it once more, since the notice shows it to everybody. `main` merged into `gdpr` if it has moved; the full regression (`verify`,
every journey, the whole walk, `smoke` locally); `gdpr` merged into `main`; the API deployed,
then the page (`npm run deploy`, each only on an explicit instruction); the Hello World
messages already in the cloud deleted once (F1), by a command the step writes and the
operator runs; the first run of the job looked at in its log; `smoke` against the cloud; the
record in `docs/RUNBOOK.md` section 5 and the tag `v4.2.0`.

## 5. Not in this plan

What `docs/GDPR_ANALYSIS.md` section 7 lists as good to have: the removal of invitations
never answered, the line under the note, the second factor for the super-user, a switch for
the assistant, point-in-time recovery, "Delete my account". Each can be a step of its own
later; the first is the one worth taking next.
