# Shared Calendar: an Anthropic API key per calendar (plan)

**Version:** v21 (2026-12-07): ck11 done, released as `v4.4.0`; the plan is finished (its note). v20 (2026-12-06): ck11 under way: the evaluation, the whole set and the API's deploy; the smoke test given the checks of the keys (its note). v19 (2026-12-05): the walk owed for ck6, ck8, ck9 and ck10 ran, green (the notes of the four steps). v18 (2026-12-05): `main` merged in with the walk on any day (`docs/FRONTEND_WALK.md` v41, brief `prompts/16-walk-efficiency/walk-k03-walk-on-any-day.md`): the walk's reset no longer fails late in the week, so the walk owed for ck6, ck8 and ck9 can run on any day; section 4.11 is the walk's v42. v17 (2026-12-05): ck10, privacy, written before the lawyer's answer (its note). v16 (2026-12-04): ck9, the page's screens (its note). v15 (2026-12-04): ck8, the page's services (its note). v14 (2026-12-04): ck7, which calendars the assistant works on (its note). v13 (2026-12-04): ck6, the mail of a failing key (its note). v12 (2026-12-03): ck5, who pays (its note). v11 (2026-12-03): ck4, the key (its note). v10 (2026-12-03): ck2 and ck3, the contract and the switch, built and checked together (their notes). v9 (2026-12-03): ck1, the pictures drawn and agreed by the Product Owner (its note). v8 (2026-12-03): ck0, T1 tried in AWS on the Product Owner's word, and it holds (its note). v7 (2026-12-03): ck0, the trials two keys of one account allow (its note). v6 (2026-12-03): the Product Owner's word: the trials ck0 put off do not block the release; they are made when the keys exist (sections 3 and 4). v5 (2026-12-03): ck0 done in part, its trials put off to before the release (the Product Owner has one Anthropic key); the run of ck2 to ck8 no longer waits for it (sections 2, 3 and 4). v4 (2026-12-03): the Product Owner's word on the rhythm, for this plan only: ck2 to ck8 run in a row, each its own commit, with one stop after ck5; ck1 may go before ck0 (sections 1 and 4). v3 (2026-12-03): the Product Owner's answers on the mail (the design, v4): a refused key sends it too, and it leaves at once, through a new function `keyAlert`; ck6 rewritten, one more risk (section 5). v2 (2026-12-03): the mail of a spending limit, asked by the Product Owner (decision D12 of the design, v3): a new step ck6, the steps after it renumbered, twelve in all. v1 (2026-12-03): the plan, for the Product Owner's review. Nothing built.
**Brief:** `prompts/23-calendar-api-keys/key-k01-design-calendar-api-keys.md`.
**Governed by:** `docs/CALENDAR_KEYS_ARCHITECTURE.md` (v8), the design this plan builds, and
through it `docs/ARCHITECTURE.md` and `docs/CONVERSATIONAL_ARCHITECTURE.md`. On any conflict they
win and this plan is fixed. Each step writes what it built into the documents the design's
section 15 names.

---

## 1. In short

- Twelve steps, **ck0** to **ck11**, on the branch `calendar-api-keys`. Nothing is deployed
  before ck11.
- First the facts nobody has seen (**ck0**), then pictures of the page (**ck1**). Both can
  change the design, so they come before any code.
- Then the back end, from the inside out: the contract (**ck2**), the switch (**ck3**), the key
  (**ck4**), who pays (**ck5**), the mail of a failing key (**ck6**), which calendars the
  assistant works on (**ck7**).
- Then the page: its services (**ck8**), its screens (**ck9**).
- Then privacy (**ck10**) and one release, `v4.4.0` (**ck11**).
- **Four sittings, not twelve** (section 4): ck0 and ck1 each end with a decision; ck2 to ck8
  run in a row, with one stop after ck5; ck9, ck10 and ck11 each wait for the Product Owner's
  word.

---

## 2. What the steps rest on

- **The design's decisions**, D1 to D12 and P1 to P11, all decided
  (`docs/CALENDAR_KEYS_ARCHITECTURE.md` section 2).
- **Two facts that could change the design** (its section 13.1): whether a conversation begun
  under one Anthropic account is accepted under another (T2), and what Anthropic answers when
  the credit is used up (T3). The first is settled by Anthropic's documentation (ck0's note). The
  second is not: ck5 builds it on what was read, and a shape that differs fails safe.
- **The lawyer's answer** on data of one calendar under another Administrator's Anthropic
  account (its section 12). It may come late. If it is "no", the stricter rule of the design's
  section 16 replaces D9: a change of ck5 and ck7 alone, with their tests and texts. The release
  waits for the answer; the steps before it do not.
- **The lanes.** The change reaches `shared/`, the back end, a template and `shell.ts`: the
  release is by the full lane, for the API and then for the page.

---

## 3. The steps

Each step names what it builds, the files it reaches, and what the Product Owner looks at or
decides at its end. The files are the plan's best reading of the code today; a step that finds
more says so in its report.

### ck0. The facts

Try T1 to T6 of `docs/CALENDAR_KEYS_ARCHITECTURE.md` section 13.1, and write what was seen into
that section, as `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 14.1 did.

- **T2, T3, T4, T5** need a real Anthropic key and cost a few cents: a script in the session's
  scratch folder, run on the Product Owner's word. T3 needs a throw-away Anthropic account whose
  credit is used up, or nearly; T5 a key that was revoked.
- **T1** needs AWS: a small stack of its own (one function whose role holds the three `ssm`
  actions on a test path and no `kms` statement), deployed and deleted in the step. **It creates
  and deletes resources in the AWS account: it runs only when the Product Owner says so in that
  request.**
- **T6** is read in AWS's documentation.

No file of the code changes. The design is corrected on what is found, and this plan after it.

*As done, in part (2026-12-03):* the reading and one trial, written into the design's section
13.1 and its new section 4.5 (v5). Read: T1 (the default key serves every role of the account),
T2 (another account drops the first one's thinking, with no error: the design holds), T3 (the
message alone), T6 (the limits, far above the need). Tried: a key that never existed, 401 for
the list of models and for a message. **Put off, on the Product Owner's word, who has one
Anthropic key:** the trials with two accounts, an account without credit and a revoked key, and
the stack in AWS for T1. **They do not block the release** (the Product Owner, 2026-12-03): they
are made when the keys exist, before ck11 or after it, and the design's section 13.1 says what
a release without them rests on. Q5 stays the free check until they are made.

*More of it done (2026-12-03):* with two keys of the Product Owner's one account, one of them
deleted in the Console first. A revoked key answers 401 like a key that never existed, on the
list of models and on a message; an accepted key answers 200 on the list; four steps of the
application's shape were accepted with the key changed at each (the design, v6, section 13.1).
About two cents. Then T1, on the Product Owner's word: the stack `ck0-trial` in `eu-north-1`,
one function and its role, run once and deleted, nothing left (no stack, parameter or log
group). The three `ssm` actions on the path need no `kms` statement, and the role was refused
the global key's name and a path that only starts alike. **Still put off:** T3 (no credit), T2
seen with two organisations, the 403 of T5. The two trial scripts were written in the session's scratch folder and are not kept:
the design's section 13.1 says what each must show.

**The Product Owner does first:** makes the throw-away Anthropic account, with a little credit
and a second key to revoke. **Decides at the end:** Q5 of the design (the free check, or the
check that asks Claude for one word), on what T3 and T4 showed; and, if T2 does not hold, which
of the two ways out the design names.

### ck1. The pictures

Pictures of the page as it will be, before any view is built (`.claude/rules/screen-changes.md`):
a script in the session's scratch folder, against the local stack, adds the planned markup and
style for the picture only. Into `prompts/23-calendar-api-keys/`, at a phone's width and a
desktop's, in English, and in Italian where the words are new:

1. Settings, the part "Assistant", for the Administrator: no key, the field, the box, the
   switch read-only;
2. the same with a key set: "ending in …abcd", the check's result, Replace, Remove;
3. the same for a super-user: the switch as something to change;
4. the part in the state "not available": no key, the switch off;
5. All calendars, with the column "Assistant" and its four values;
6. a calendar's screen without the panel, and the open panel with its line "…under the Anthropic
   account of this calendar's Administrator".

No file of the repository changes but the pictures. It needs the local stack up, started by the
Product Owner.

*As done (2026-12-03):* eighteen pictures `after-1-…` to `after-6-…` in
`prompts/23-calendar-api-keys/`: the four states of Settings and All calendars at a phone's
width in English and in Italian and at a desktop's in English, the calendar without the panel,
the open panel with its line in both languages. The part "Assistant" stands after the daily
e-mail and before the calendar's name. **The Product Owner said yes to the layout and to the
words, in both languages, the same day**: ck9 builds the screens as drawn.

**Decides at the end:** the layout, and Q6 of the design: the words, in both languages.

### ck2. The contract

In `shared/`, with its tests: the two error codes (`assistant_off`, `assistant_key_refused`) in
`src/api.ts`; the rule of a key as typed; the bodies of the key's route and of the switch's;
`CalendarAssistant` and the check's answer; `assistant` on `MyCalendar` and on `CalendarSummary`.
A new file under `src/assistant/` or `src/calendar/`, re-exported from `src/index.ts`.

The back end and the page are made to compile with the new fields, answering fixed values
until ck3: no behaviour changes.

*As done (2026-12-03):* `shared/src/assistant/key.ts` holds the rule of a key as typed, the two
bodies, `CalendarAssistant`, the check's answer and the one rule "has the assistant" (an own key
or the switch on); the two codes are in `shared/src/api.ts`. `CalendarSummary.assistant` is
`{ ownKey, globalKeyAllowed }`, `MyCalendar.assistant` a yes or no. The page's services answer
fixed values (no own key, the switch on; every calendar of a person has the assistant) until
ck8. Checked and committed together with ck3: the back end's fixed values were replaced by ck3's
real ones in the same files before the step was checked alone, so the two could not be told
apart cleanly any more.

### ck3. The switch

The back end knows, per calendar, whether it has the assistant. Nothing uses it yet.

- `backend/src/lib/calendarDb.ts`: the two attributes on the calendar's item, absent read as the
  design's section 9 says; `setGlobalKeyAllowed`; `createCalendar` writes the switch off.
- New handlers, through the gate: `getCalendarAssistant.ts` (`GET …/assistant`, in the function
  `read`) and `setGlobalKeyAllowed.ts` (`PUT …/assistant/global-key`, in `calendarWrite`, a
  super-user alone).
- `backend/src/lib/me.ts` and `listCalendars.ts`, `createCalendar.ts`: the new field of their
  answers.
- `backend/template.yaml` (two events), `eslint.config.js` (`FUNCTION_ROUTES`,
  `GATED_HANDLERS`), the two entry files, `backend/scripts/local-seed.sh` (the seeded calendars
  with the switch on).
- Unit tests by link; journeys: the switch by a super-user and refused to the Administrator, a
  new calendar off, the two answers. The journeys' pages under `docs/journeys/`.
- `docs/ARCHITECTURE.md` sections 4, 5.3 and 7.1; `backend/CLAUDE.md`.

*As done (2026-12-03):* as written, with one file more, `backend/src/lib/calendarAssistant.ts`,
the three small readings of a calendar's item the handlers and `me.ts` share. A calendar made
before the attribute existed reads the switch as on; a new one is written with it off. The
seeds of the local stack, of the journeys and of the walk write the switch on, so that the
assistant's journeys go on as before. A new journey file, `calendar-assistant.test.ts`, with its
page. `docs/ARCHITECTURE.md` v24 (sections 2, 4, 5.3 and 7.1). `npm run check` passed whole:
lint, the types, the unit tests of the three packages, every back-end journey, the front end's
integration tests and the walk of "calendars", "all-calendars", "settings" and "me" (512 yes;
checks 257 to 260, which need the API restarted with the mail off, were not walked: nothing of
the mail changed).

### ck4. The key

A key can be saved, replaced, removed and checked. The assistant does not use it yet.

- `backend/docker/fake-parameters.mjs` and its service in `docker-compose.yml`;
  `backend/src/lib/parameters.ts`: `SSM_ENDPOINT`, a put and a delete beside the read.
- `backend/src/lib/anthropic.ts`: the check of a key (the list of models, or what ck0 chose);
  the fake Claude answers it by the key it is called with.
- `calendarDb.ts`: `setAssistantKey`, `removeAssistantKey`.
- The new function `assistantKey`: its entry, its three handlers (`setAssistantKey.ts`,
  `removeAssistantKey.ts`, `checkAssistantKey.ts`), its role in `backend/template.yaml` with
  the three `ssm` actions on the path; the eraser's `ssm:DeleteParameter` and its delete of the
  parameter.
- **The exception to "no wildcard"**: `backend/tests/unit/lint/iam.test.ts` allows the one ARN
  for the named `ssm` actions and shows a wider one refused; the root `CLAUDE.md`'s IAM rule
  gains its sentence.
- Unit tests; journeys: saved, refused by Anthropic, replaced, removed, checked in its four
  answers, a User and a stranger refused, a deleted calendar's parameter gone. Their pages.
- `docs/ARCHITECTURE.md` sections 4, 7.1, 7.2 and 8; `docs/COMMANDS.md` (the stand-in, the
  restart it asks for); `docs/FOLDER_STRUCTURE.md`; `backend/CLAUDE.md`.

The local stack gains a container and `local:api` a variable: the Product Owner restarts both
when the step asks.

*As done (2026-12-03):* as written, with one file more, `backend/src/lib/assistantKeyStore.ts`,
which alone knows the name of a calendar's parameter and takes a calendar's identifier, never
a name. The check of a key is the list of models (ck0 chose nothing else), 8 seconds at most;
when Anthropic cannot be asked, a save answers `503 assistant_unavailable` and saves nothing.
**The installed Anthropic SDK sends a key as a bearer token** (`Authorization`), not in
`x-api-key`: the fake Claude reads both, and ck5's fake answers by key must do the same. The
exception to "no wildcard" is tied to its actions: `iam.test.ts` allows the one ARN, refuses
any other `ssm` action in a role that holds it, and names the two roles that hold it
(`AssistantKeyRole`, `EraserRole`). The local stack was restarted on the Product Owner's
go-ahead for the whole run. `docs/ARCHITECTURE.md` v24 gains the step (sections 2, 4, 7.1, 7.2
and 8); `docs/COMMANDS.md` section 3.6; the journeys' page of the calendar's assistant now
covers the file's two blocks, and the page of a calendar's life the key that goes with a
deleted calendar.

### ck5. Who pays

The assistant uses the payer's keys. This is the step that changes what a person meets.

- `backend/src/lib/anthropic.ts`: a request is given the keys to try; a client and a memory per
  key; the two new readings of a failure (403, the credit balance, as ck0 saw them); the second
  try with the global key, when the time left allows it.
- `backend/src/assistant/`: the payer chosen for a message (the design's section 4.1), kept on
  `META` (`backend/src/lib/assistantDb.ts`, `payerCalendarId`), read by `continue` and by the
  confirmation; `assistant_off`; a `continue` whose payer is gone ends the conversation. The
  three handlers that ask Claude pass on what they read.
- `backend/template.yaml`: `ssm:GetParameter` on the path for `assistant` and `confirmProposal`.
- The log line's three fields (the design's section 14).
- The fake Claude: a key that is refused, over its spending limit, out of credit, over its rate
  limit.
- Unit tests of every row of the design's sections 4.1 and 6.1; journeys: an own key that
  answers; each failure with the switch on and off; Anthropic down with the switch on; a
  calendar without the assistant refused; a person with none; a super-user on the global key;
  `continue` and `confirm` on their message's key. Their pages.
- `docs/ARCHITECTURE.md` sections 4, 5.4, 7.1 and 7.3; `docs/CONVERSATIONAL_ARCHITECTURE.md`
  sections 6, 6.1, 7.2, 9, 10.1 and 11; `backend/CLAUDE.md`.

**As done (2026-12-03).** Built as planned. The choice of who pays is a file of its own,
`backend/src/assistant/payer.ts`, which reads nothing: the three handlers that ask Claude read
the person's calendars once (`assistantPerson` of `backend/src/lib/me.ts`, the read
`widestRole` made already) and pass them to the core. `backend/src/lib/anthropic.ts` is given a
calendar's identifier and the instant its key was saved, never a key: it reads the key itself,
keeps a client and a memory per key, and its answers carry how the own key failed
(`ownKeyFailure`), which the log line and ck6's mail need. Points the design left open, decided
here:

- **A conversation with no payer on it** (one started before this step is deployed) is given
  the payer a message with no calendar on the screen would get.
- **The memory of own keys is bounded**: two hundred calendars a container, then emptied, which
  costs one read of Parameter Store each.
- **A deployment with no `CALENDAR_KEYS_PATH`** throws (`500`) at the first request of a
  calendar that has a key: a broken deployment, not a key that fails.
- **The language question** always tries the platform's key after an own key that failed: it
  is the first thing a request does, so the time is there.
- **`key` in the log line** is there only when a key answered; a request nobody answered
  carries `payer` and `ownKeyFailure` alone.
- **A person with no calendar can no longer talk to the assistant**: `403 assistant_off`, as
  the design's section 4.1 says. Before this step such a person, and one whose invitation still
  waits, was answered, with an empty list of calendars. The block "who may talk to the
  assistant" of `backend/tests/integration/assistant.test.ts` proved the old behaviour in four
  tests; they are now two, which prove the refusal, and its page
  (`docs/journeys/backend/assistant-who-may.md`) follows. What the removed tests also showed (a
  calendar that is not the person's answered as one that does not exist, the User's tools
  alone) is still proved by other blocks of that file.
- **The log line now holds a calendar's identifier**, as `payer`: the older unit test that
  said the line never held the calendar on the screen was changed to say it holds it once, as
  the payer, and never its name.

The fake Claude fails by key on a message (`refused`, `unreachable`, `spendlimit`, `nocredit`,
`ratelimit`, and `down` for Anthropic's own trouble) and says, for one scripted sentence, the
last four characters of the key it was asked with: that is how the journeys see which key paid.
The journeys are a third block of `backend/tests/integration/calendar-assistant.test.ts`,
twelve tests, every case the step lists: `continue` and the closing words of a confirmation on
their message's key among them, the second on a real booking in the second calendar. The
permission: `ssm:GetParameter` on the calendars' path in `AssistantRole` and
`ConfirmProposalRole`, which `iam.test.ts` now names with the two roles of ck4, each with
`ssm:GetParameter` alone. `docs/ARCHITECTURE.md` v24 gains the step (sections 4, 5.4, 7.1, 7.3
and 8); `docs/CONVERSATIONAL_ARCHITECTURE.md` v31 (sections 6, 6.1, 7.2, 9, 10.1 and 11.3);
`backend/CLAUDE.md`; `docs/COMMANDS.md` section 3.6; `docs/FOLDER_STRUCTURE.md`; the journeys'
page of the calendar's assistant, now three blocks. **Not done here, by the plan**: the page
still answers fixed values and does not read `assistant_off` (ck8), nobody is told that a key
fails (ck6), and the instructions and the evaluation are untouched (ck7).

### ck6. The mail of a failing key

As the design's section 6.4: a spending limit, used-up credit or a refused key mails the
calendar's Administrator and the super-users, at once.

- The new function `keyAlert`, no route: `backend/src/handlers/keyAlert.ts`, its event in
  `backend/src/lib/mailerEvent.ts`, its start in `backend/src/lib/lambdaInvoke.ts`; in
  `backend/template.yaml`, at the mail stage `on` only, the function with its role (the mailer
  alone) and the right of `assistant` and `confirmProposal` to start it, and it alone.
- The core starts it when a key fails for one of the two reasons, once per key and reason in
  ten minutes for each container; a failed start never fails the request.
- `backend/src/handlers/mailer.ts`: the kind `key_alert`; `backend/src/lib/mailDb.ts`: its mark,
  and the eraser's delete of a deleted calendar's.
- `shared/src/mail/texts.*.ts`: the mails of the design's table, in both languages.
- Unit tests; journeys in `mail.test.ts` (the design's section 13). Their pages.
- `docs/ARCHITECTURE.md` sections 4, 5.5 and 7.1; `docs/EMAIL_ARCHITECTURE.md`;
  `docs/COMMANDS.md`; `backend/CLAUDE.md`.

**Looks at the end:** the mails at the fake mail, in English and in Italian.

**As done (2026-12-04).** Built as listed. Which keys failed in a request is worked out in one
place, `backend/src/assistant/keyAlert.ts`, from Claude's answer or failure and the payer, after
the language question and after the step: the calendar's own key, the platform's, or both in
one request. Points the design left open, decided here:

- **Once per key and reason in ten minutes a container** is the memory of a failed key that
  `backend/src/lib/anthropic.ts` already keeps (`ASSISTANT_BUDGET_MEMORY_SECONDS`, none
  locally), two hundred entries at most. **It does not send too many mails**: whatever the
  number of containers and of starts, the mark in the table `mail` lets one mail leave per key,
  reason and local day. What the memory saves is starts of two small functions, not mails.
- **The platform's key mails too**, the super-users alone, as the design's table says: also
  when it fails for a calendar that has no key of its own, and for a super-user's own message.
- **The mark is taken before the mails and given back only when none went.** A failure at the
  second recipient leaves the mark: the first is not written to twice, the second gets no mail
  that day, and the run fails, so the mailer's alarm tells the operator. The mailer cannot
  delete an item, so "given back" is the mark set `failed`, which the next run may take.
- **With no recipient** (no accepted Administrator and no super-user) the run ends
  `no_recipient` and keeps the mark.
- **No alarm of its own for `keyAlert`**: its failed start is an error line in its log, and
  the assistant's line says `alert: failed` when it could not start it.
- **The mail ends as every mail of ours does**, with the line on where replies go.
- **The rule "the assistant sends a mail only through `confirmProposal`" stands**:
  `docs/ARCHITECTURE.md` section 7.1 says why this mail is not the assistant's (no request of
  Claude and no text asks for it; its event is a calendar and a reason).

The journeys are a new block of `backend/tests/integration/mail.test.ts`, six tests, with its
page `docs/journeys/backend/mail-failing-key.md`: both sentences of the mail, both reasons, both
languages, the same day twice, a rate limit, the platform's key, and `keyAlert` given the
events of the other kinds. The two older journey files that make a key fail on purpose
(`calendar-assistant.test.ts`, `assistant.test.ts`) write the day's marks first, so that they
mail nobody. `docs/ARCHITECTURE.md` v24 gains the step (sections 2, 4, 5.5, 7.1, 8 and 11);
`docs/EMAIL_ARCHITECTURE.md` (sections 6.1, 6.6, 10.1, 12.2, 12.4); `docs/COMMANDS.md` sections
3 and 3.6; `backend/CLAUDE.md`; `docs/FOLDER_STRUCTURE.md`. The local stack was restarted for
the new function; `sam local` did not stall.

**The checks.** `npm run check`: the lint, the typecheck, the unit tests of the three packages
with their coverage and the back end's journeys, every file, passed. **The walk it asks for
(the mails' texts changed) did not run**: on a Friday afternoon the walk's own reset fails
before any screen, since the seed finds one day too few with a free slot in the week of today
and books alice four appointments where `frontend/scripts/walk-state.mjs` wants five. Nothing of
this step is in it, and no text of an existing mail changed; the walk is owed, on a day from
Monday to Thursday, before the release.

**The walk (2026-12-05).** Walked with ck8, ck9 and ck10, on a Saturday: green, as said under
ck9.

### ck7. Which calendars the assistant works on

- `backend/src/assistant/tools/run.ts` (`checkRequest`): a calendar without the assistant is
  answered with its own result, before any handler; a super-user is not checked.
  `listMyCalendars.ts`: the mark. `confirm.ts`: a change in such a calendar is `refused` with
  `assistant_off`.
- `backend/src/assistant/prompt.ts`: the two sentences. **The mark of the instructions changes,
  which ends the conversations in progress at the deployment.**
- `shared/src/assistant/texts.*.ts`: the outcome's words, in both languages.
- The fake Claude's answers and the journeys: a read and a change asked on a calendar without
  the assistant; a proposal confirmed after its calendar lost the assistant; a super-user on
  such a calendar. Their pages.
- The evaluation's new requests are written, not run: the paid run is ck11's.
- `docs/CONVERSATIONAL_ARCHITECTURE.md` sections 3, 5.5, 7.3, 8 and 12.3;
  `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1.

**As done (2026-12-04).** Built as listed, with these points decided here:

- **The check comes after the role's**: a tool of the Administrator asked on a calendar where
  the person is a User is still answered as a tool that does not exist, with or without the
  assistant there. It comes before the input's: an input that is not valid for a calendar
  without the assistant is not looked at.
- **The mark is given only where the assistant is missing**: `list_my_calendars` adds
  `"assistant": false` to such a calendar and nothing to the others, so the answer for everyone
  else is what it was. A super-user's calendars never carry it.
- **At the confirmation** the calendars without the assistant are those of the reading the
  request already makes for the payer (`joined`); the route of a refused change is not called,
  and the log line names the tool with `notRun: assistant_off`.
- **`shared/src/assistant/texts.*.ts` did not change in this step.** The result of a refused
  request is read by Claude, in English like every result of a tool, and Claude words it for the
  person: the back end says no sentence of a language here. The one sentence a person reads for
  `assistant_off`, in both languages, is written with ck8, where the panel first says it.
- **The instructions' sentences are in the paragraph "Calendars"**, after the sentence on
  `list_my_calendars`. Their mark changed: **the deployment ends the conversations in progress.**
- **The fake Claude's answers did not change**: the sentences the journeys need were there (the
  list of the calendars, the settings and a booking of the second calendar).
- **The evaluation**: four requests, of the kind `calendars`, ids `without-…`, with a new field
  `without` that names the calendar the run leaves without the assistant for that request
  (`backend/tests/eval/run.ts` takes the platform's key away from it and gives it back). The
  list is 94 requests. **Not played**: the paid run is ck11's.

Unit tests of `checkRequest`, the tool, the confirmation, the instructions and the list of the
evaluation; a fourth block of six journeys in
`backend/tests/integration/calendar-assistant.test.ts`, with its page. `docs/ARCHITECTURE.md`
v24 (section 4, "Which calendars the assistant works on");
`docs/CONVERSATIONAL_ARCHITECTURE.md` v32 (sections 3, 5.4, 5.5, 6, 7.3, 7.4, 8.2, 8.3, 11.3 and
12.3; two sentences of section 3 and 6 that still said a person with no calendar is answered
were put right); `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 11.1; `docs/COMMANDS.md`;
`backend/CLAUDE.md`.

### ck8. The page's services

`frontend/src/services/`: a new `assistant-settings.service.ts` with its types, for the five
routes; `me.types.ts` and `calendars.types.ts` with the new fields; `assistant.service.ts`
answers `assistant_off` as an outcome of its own. Unit tests, and the front end's integration
tests against the local API. `docs/FRONTEND_SERVICES.md`.

**As done (2026-12-04).** Built as listed, with these points decided here:

- **The new service** is `AssistantSettingsService`: five methods, `getAssistant`, `saveKey`,
  `removeKey`, `checkKey` and `setGlobalKey`, a pair of streams each, the calendar an argument of
  each method as in `CalendarsService`, since a super-user sets the platform's key from the
  list of all calendars. The key a person types is checked with the shared rule, goes in the
  one request's body, and is in no state, no result and no field of the service; the unit test
  and the journey both look for it in what the service says.
- **The two fields are read, not typed anew.** `MyCalendar` and `CalendarSummary` are
  `shared/`'s and had the fields since ck2: what changed is `me.service.ts` and
  `calendars.service.ts`, which answered fixed values and now hand on the server's; an answer
  without the field is `unexpected`. `me.types.ts` and `calendars.types.ts` did not change.
  The journey of a calendar's life (`frontend/tests/integration/calendars.test.ts`) expected
  the fixed value of a calendar just created, and now the real one: the platform's key not
  allowed, as ck3 writes a new calendar.
- **`assistant_off`** is a reason of `send` and of `continue`, the two routes that answer it.
  A confirmation never fails with it: a change in a calendar that lost the assistant is a
  refused action in a reply that is a success, which the panel words with ck9.
- **The one sentence**, as agreed in the brief: "The assistant is not available for this
  calendar." and "L'assistente non è disponibile per questo calendario.". It is `assistantOff`
  of `shared/src/assistant/texts`, beside the other sentences the panel says when the assistant
  cannot answer, so it is said in the conversation's language as they are. The panel's model
  (`frontend/src/logic/assistant.model.ts`) says it for both calls; after a `continue` it also
  reads the conversation again, because the server ended it. No view, no `index.html` and no
  style changed.

Unit tests of the new service, the two fields, the outcome and the sentence; a journey file,
`frontend/tests/integration/calendar-assistant.test.ts`, six tests on the second seeded
calendar, with its page `docs/journeys/frontend/calendar-assistant.md`.
`docs/FRONTEND_SERVICES.md` v26 (sections 21.1, 23.5, 27.5 and the new section 30);
`frontend/CLAUDE.md`; `docs/FOLDER_STRUCTURE.md`.

**The checks.** The lint, the typecheck, the unit tests and the journeys of both packages
passed. The walk the change asks for did not run, as with ck6 and for the same reason: its
reset fails before any screen on a Friday afternoon, when the seed can book alice four
appointments and not five. It is owed before the release, on a day when the seed holds.

**The walk (2026-12-05).** Walked with ck6, ck9 and ck10, on a Saturday: green, as said under
ck9.

### ck9. The page's screens

As the pictures of ck1 were agreed.

- Settings: the part "Assistant" (`settings.view.ts` or a view of its own, its logic object and
  model, `index.html`, `style.css`), with the check asked each time the part is opened.
- All calendars: the column.
- The panel: hidden where the design's section 11 says, and its line by the payer of the
  screen; `shell.ts` mounts it or not from `GET /me`.
- `frontend/src/texts/`: every new word, in both languages.
- Unit tests; the walk: new checks for both roles, the super-user, both widths, Italian.
- `docs/FRONTEND_ARCHITECTURE.md`, `docs/FRONTEND_WALK.md`.

**Looks at the end:** the three places on the local page, on a desktop and on the iPhone
(`npm run dev -w frontend -- --lan`).

**As done (2026-12-04).** Built as the pictures of ck1 show, with these points to know:

- **`GET /me` says two things more**, a change of the design (its v8, sections 8.2 and 11),
  chosen by the Product Owner on the day. The design gave the page `assistant` per calendar and
  "nothing about a key", from which the panel's line of the pictures cannot be worded. Each
  calendar now also says `assistantOwnKey`, a yes or a no; and the person says `assistantPayer`,
  the calendar that pays outside a calendar (the design's section 4.1, row 3), so that the line
  on "Calendars" follows the same payer the server uses. `shared/src/person.ts`,
  `backend/src/lib/me.ts`, `frontend/src/services/me.service.ts`; `docs/ARCHITECTURE.md` section
  4, `docs/FRONTEND_SERVICES.md` v27.
- **The line names the Administrator's account whenever the calendar that pays has a key of its
  own**, also while that key fails and the platform's answers: the page cannot know.
- **Settings, the part "Assistant"**: a view of its own
  (`frontend/src/views/assistant-settings.view.ts`), its logic object and model
  (`frontend/src/logic/assistant-settings.screen.ts`, `.model.ts`), between "Daily e-mail" and
  "Calendar name". The key is in no state; the check is asked each time the part is opened and
  not after a save, which asked already. "Remove" asks in the part itself, with "Keep the key".
- **Words that were in no picture**, to read: the sentence of a calendar with its own key
  alone ("The assistant answers with this calendar's own key."), the two other results of the
  check ("Anthropic refuses this key: replace it.", "The key could not be checked now."), the
  two refusals before a request, the question of "Remove", "Key saved.", "Key removed.",
  "Saved.", and the eye's "Show key" and "Hide key"; each with its Italian.
- **The panel** is mounted by a place when it is offered and unmounted when it is not
  (`offer` and `know` in `frontend/src/views/shell.ts`). A person in no calendar no longer has
  it: no calendar would pay. After a change in the part the page reads `GET /me` again.
- **A change refused with `assistant_off`** in a settled proposal reads "Not done. The
  assistant is not available for this calendar.", the sentence ck8 left to this step.
- **The walk**: section 4.11 of `docs/FRONTEND_WALK.md` (v42), checks 284 to 293, in
  `frontend/tests/walk/4-11-assistant-key.walk.ts`, at both widths and in Italian. **Written,
  not walked**: see the checks below.

Unit tests of the model, the logic object, the view, the shell's rules of the panel, the list's
row and the two fields. `docs/FRONTEND_ARCHITECTURE.md` v49 (sections 6 and 6.1),
`docs/FRONTEND_WALK.md` v42, `frontend/CLAUDE.md`, `backend/CLAUDE.md`, `shared/CLAUDE.md`,
`docs/FOLDER_STRUCTURE.md`; the journey pages `docs/journeys/backend/profiles.md`,
`docs/journeys/backend/calendar-assistant.md`, `docs/journeys/frontend/profiles.md` and
`docs/journeys/frontend/invitation.md`, for the new fields of `GET /me`.

**The checks.** The lint, the typecheck, the unit tests and the journeys of both packages
passed. In one of three runs a set-up of the back end's journeys was answered 409 for a window
("a User leaving a calendar"); the file passed alone and in the two other runs, and nothing of
this step touches a window: not explained. The walk did not run, the new section included: its
reset fails before any screen on a Friday afternoon, as with ck6 and ck8. It is owed before the
release, and the new file `4-11-assistant-key` has never been walked: expect to mend it at its
first run.

**The walk (2026-12-05).** The walk of everything changed since ck5 (`npm run walk -w frontend
-- --changed bd8ad4e..HEAD`: the whole English walk, the texts' walk, and `4-11-assistant-key`
at 1280 in English and in Italian and at 390 in English), on Saturday 5 December, against a back
end built from this branch: **green, 571 yes**, brief
`prompts/23-calendar-api-keys/key-k03-run-the-owed-walk.md`. The file `4-11-assistant-key`
walked as written, at its first run, with nothing mended. Not walked: section 6.6 (checks 257 to
260), which restarts the API twice and is walked with the release; checks 230 and 230a, the
deployed page's. Two faults of the local stack were found on the way, neither of the page nor of
the walk: emulators started by `main`'s `local:up` lacked the fake Parameter Store (the reset
failed, mended by this branch's `local:up` and a restart of `local:api` and `local:lambda`); and
the fake Claude's container still ran its script as it was before the merge, which answers no
list of models, so a key's check came back 503 and check 286 said no (mended by `docker compose
restart fake-claude`, then the walk of the change once more, whole).

**The looks (2026-12-05).** The Product Owner looked at the three places on the local page:
all as agreed. One detail seen and kept: a page already open goes on showing the panel after
another person took the assistant away from the calendar, until it next reads who the person
is ("Calendars", "My details", a sign-in); a message sent meanwhile is refused with its
sentence, which is kinder than a panel that vanishes at the moment of sending.

### ck10. Privacy

- The privacy notice's paragraph on the assistant and the box's sentence, as the lawyer leaves
  them, in both languages (`frontend/src/texts/`).
- `docs/GDPR_REGISTER.md` sections 4 and 5, `docs/GDPR_ANALYSIS.md`: the case of an own
  account, and of one calendar's data under another's account.
- `docs/RUNBOOK.md`: what the operator tells an Administrator who asks for a key or for the
  switch.

**The Product Owner does:** gives the lawyer the design's section 12, as early as ck0, and
brings the answer here. A "no" to D9 reopens ck5 and ck7 (section 2).

**As done (2026-12-05), before the lawyer's answer.** The Product Owner had no answer yet and
chose to have the step written now, as the design's section 12 says, with the open points marked
**(lawyer)** as the GDPR documents mark theirs. The answer, when it comes, corrects these texts;
a "no" to D9 still reopens ck5 and ck7.

- **The notice** (`html.privacy.assistant` in `frontend/src/texts/texts.en.ts` and
  `texts.it.ts`): the paragraph on the assistant gains that a calendar's Administrator may use an
  Anthropic account of their own, that the conversation is then sent under it, on data terms
  the Administrator chose, that it can include what the assistant reads in the person's other
  calendars, and that the line under the assistant's heading says when. Its date is 5 December
  2026. **The box's sentence** stays as ck1 agreed it and ck9 built it.
- **`docs/GDPR_REGISTER.md` v2.** Section 4, the calendar's page: two lines, the calendar's own
  Anthropic account (whether, since when, the terms read, who ticked the box) and other
  calendars' data under it. Section 5: Anthropic as the Administrator's supplier in that case,
  and the case of one calendar's data under another's account, for the lawyer.
- **`docs/GDPR_ANALYSIS.md` v10.** Section 3 (the exception among the suppliers), section 5
  (what the code does about it, what is not settled, the way back), section 8 (what the contract
  of article 28 must say), section 9 (the questions for the lawyer, in its point on Anthropic,
  with what to send).
- **`docs/RUNBOOK.md` section 7.7**: what the operator tells an Administrator who asks for a key
  of their own (where to make it, the data terms to read first, never to send it to anybody,
  the mail of a failing key), and how a super-user turns the platform's key on or off for a
  calendar, with the four states.

**The checks.** The lint, the typecheck and the unit tests passed. The walk of the texts, which
the notice's words ask for, did not run: its reset fails late in the week, as said under ck9.

**The walk (2026-12-05).** Walked with ck6, ck8 and ck9, on a Saturday, the texts' walk
included: green, as said under ck9.

**Still owed:** the lawyer's answer, before real customers' data goes under an own key.

### ck11. The release, `v4.4.0`

On the Product Owner's word, each deploy named in the request that starts it.

1. The evaluation with the real model, its cost said and agreed first. The trials ck0 put off
   are not asked for here: if they were made meanwhile, their findings are already in.
2. The whole set on the committed tree: the back end's and the front end's `verify`, the
   release's walk.
3. The API's deploy, then the smoke test, with its new checks (a throw-away calendar, a refused
   key, the switch). The global key stays as it is: `npm run assistant-key` is not run.
4. The page's deploy, by the full lane.
5. **The switch, calendar by calendar**: it is on for every calendar that exists. The Product
   Owner turns off those that should pay for themselves.
6. A look at the deployed page: a key saved with a real Anthropic key in a test calendar, a
   message paid by it, the key removed. With the used-up key of ck0 in its place: the mail of a
   failing key, at once.
7. The record: `docs/RUNBOOK.md`, the README's row, the tag `v4.4.0` on the record's commit,
   the branch merged into `main`.

**As done.** Steps 1 and 2 on 5 December, on the commit `5660313`:

- **The evaluation**: 94 of 94 passed on `claude-sonnet-5-5` at effort low, the wrong calendar
  chosen in none, 222 steps, **97.32 US cents** (the estimate said about 72). Its 58 answers to
  read by hand were handed to the Product Owner.
- **The whole set**: `npm run verify` of both packages passed, the journeys included; the
  release's walk green, 576 yes, section 6.6 included (its two restarts of the API did not
  stall). Checks 230 and 230a are the deployed page's.
- **Step 3** (6 December): the API deployed, its change set read first (no Remove, no
  Replace of the pool, its client or a table). The smoke test then failed one check:
  `POST /assistant/messages -> 403 assistant_off` in its own throw-away calendar. Not a fault
  of the API: a calendar is created without the platform's key (the design's section 8), and
  the smoke test had not been given the checks of its section 13, which no step from ck2 to
  ck10 wrote. Added, on the Product Owner's word, to `backend/scripts/smoke.sh`: a made-up
  key of A's own refused (`400 assistant_key_refused`, A still with no key), the platform's
  key turned on for A by the super-user before the exchange, off after it, and a message then
  refused with `403 assistant_off`; `docs/RUNBOOK.md` section 2.4 says the new lines. The
  smoke test passed locally. On the way, the local API answered 500 to the key and the
  deletions: the deploy's build had replaced `backend/.aws-sam/build` under its warm
  containers (`ENOENT … uv_cwd`); a restart of `local:api` and `local:lambda` mended it.
- **The smoke test again** (6 December), against the stack: passed, 90 lines, the four of the
  keys included; the real Anthropic refused the made-up key.
- **Step 4** (6 December): the page deployed by the full lane from `8c7f584`, after
  `verify -w backend` and the release's walk once more on that commit (576 yes; a first try
  stalled in section 6.6 at `sam local`'s start of the API and was walked again whole). The
  hosting: `No changes to deploy`.
- **Steps 5 and 6** (7 December): the Product Owner set the switch of each calendar and looked
  at the deployed page, the own key and the mail of a failing key included: as expected.
- **Step 7**: `docs/RUNBOOK.md` section 5.17, the README's row, `docs/ARCHITECTURE.md`'s
  status; the tag `v4.4.0` on this record's commit, the branch merged into `main`. **The plan
  is finished.** Still owed outside it: the lawyer's answer (ck10).

---

## 4. The rhythm

The root `CLAUDE.md` ("Working rhythm") asks for one step at a time, a stop for review after
each, and a commit only when asked. **For this plan only, the Product Owner decided otherwise on
2026-12-03**, as for p1 to p4 of `docs/PAGE_PHONE_PLAN.md`:

| Sitting | Steps | It ends with |
|---|---|---|
| 1 | ck0, the facts | done in part; its trials are made when the keys exist and block nothing (ck0's note) |
| 2 | ck1, the pictures | the Product Owner's yes on the layout and the words |
| 3 | **ck2 to ck8, in a row** | one stop after ck5, then one report after ck8 |
| 4 | ck9, ck10, ck11 | each on the Product Owner's word: the look on the iPhone, the lawyer's answer, every deploy |

**The run of ck2 to ck8.**

- It does not wait for the trials ck0 put off: what was read is in the design, and ck5 builds
  on it.
- Each step runs the checks its files ask for (`npm run check`), writes its "as done" note
  under its heading here, and **is committed on its own**; the next step starts. Nothing is
  pushed.
- **One stop, after ck5**: the step where what a person meets changes, and the one the lawyer's
  answer could reopen. The Product Owner reads its report and says go on.
- The run also stops, at any step, on a check that stays red after a reasonable fix, on the code
  proving the design or this plan wrong, and on anything that asks for a decision.
- **The local stack.** ck4 and ck6 each add a function and need the local stack restarted. The
  run asks before each restart, unless the Product Owner gives the go-ahead for the whole run
  when it starts.
- It ends after ck8 with one report: what each step built, its checks and their results, what
  was found in the code, and what to look at.

**What this costs**: a mistake in an early step is seen after later steps were built on it. Each
step's own journeys catch what is wrong in the code; a wrong idea is caught at the stop after
ck5 or at the end.

---

## 5. What can go wrong

| Risk | What the plan does |
|---|---|
| T2 does not hold: Anthropic refuses a conversation begun under another account | Found in ck0, before any code. The design names two ways out; ck5 builds the one chosen |
| The lawyer says no to D9 | The stricter rule, in ck5 and ck7 alone; the release waits for the answer |
| `sam local` stalls with one more function (it did at 37 functions, and at a new function's first container) | ck4 adds a function with routes, `assistantKey`; ck6 one without, `keyAlert`, which `local:lambda` serves. Each step's report says how `local:api` and `local:lambda` started; a stall is looked at there, not worked around in a later step |
| A step's journeys empty or disturb the local tables | Each new journey makes its own calendars and removes them, as `calendar-life.test.ts` does |
| The instructions change (ck7) and the evaluation is not run until ck11 | As in the multi-calendar plan: the requests are written with the step, the paid run is the release's, and a failure there reopens ck7 |

---

## 6. The decisions

Taken by the Product Owner on 2026-12-03: D1 to D8 in the brief, D9 to D11 in the clarification
round, P1 to P6 at the review of the design, D12 and P7 to P11 after it (`docs/CALENDAR_KEYS_ARCHITECTURE.md` sections 2
and 18); the rhythm of section 4.

Still to take, each at its step:

- **ck0:** Q5, the free check or the paid one; the way out if T2 does not hold.
- **ck1:** Q6, the words; the layout of the three places. Decided on 2026-12-03: as drawn.
- **ck10:** what the lawyer asks for.
- **ck11:** which calendars keep the switch on.
