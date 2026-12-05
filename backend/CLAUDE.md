# backend/

The API: Lambda handlers behind an HTTP API, with Cognito and DynamoDB. This file adds to the
root `CLAUDE.md`, whose rules all apply here. Behaviour, contract and data model:
`docs/ARCHITECTURE.md` and `docs/SHARED_CALENDAR_SPEC.md`. The commands in full, and the local
stack's quirks: `docs/COMMANDS.md`.

Paths in this file are relative to `backend/`.

## Folder map

- `package.json` (name `backend`, scripts), `template.yaml`, `samconfig.toml`,
  `docker-compose.yml`, `tsconfig.json`, `vitest.config.ts`.
- `src/handlers/`: one Lambda entry point per file.
- `src/functions/`: the entry file of each function that serves several routes (`routes.ts` below);
  their test, `tests/unit/functions/entries.test.ts`, hands each of their routes to a stand-in.
- `src/assistant/`: the assistant's core, which the assistant's handlers call.
- `src/lib/`: back-end modules; the only place that touches the AWS SDK.
- `tests/unit/`: vitest unit tests, mirroring `src/` (e.g. `tests/unit/lib/http.test.ts`).
- `tests/integration/`: end-to-end tests against the local Docker stack; they refuse to start
  when `env.local.json` does not wire the fake Claude (`claudeWiringProblem()`): `setup.ts` (helpers,
  including the seeded people and calendars, `signIn()` by address, `createPerson()` and
  `removePersonIfPresent()` for a throw-away person, `putLink()`, `resetCalendarTable()`,
  `putCalendarItem()`, `getCalendarItem()`, `deleteCalendarItem()`,
  `queryCalendarPartition()`, `itemsNaming()` for every item of both tables that names a
  calendar), `journeys.test.ts` (the sign-in, hello, `GET /me`, the Users of a calendar, the invitations),
  `calendar.test.ts` (the calendar's journeys), `two-administrators.test.ts` (two calendars
  whose Administrators must learn nothing of each other; it empties no table),
  `calendar-assistant.test.ts` (a calendar's assistant: who reads it, who sets the
  platform's key, a key of its own saved, replaced, checked and removed, with the fake
  Parameter Store; it empties no table and leaves the second seeded calendar as it was),
  `calendar-life.test.ts` (calendars created, renamed and deleted, with the closing mail and
  the eraser; it empties no table, and its calendars are gone at its end),
  `retention.test.ts` (old appointments and events written by hand and the retention run; it
  empties no table),
  `assistant.test.ts` (the assistant's), `mail.test.ts` (the mail's, which also need
  `local:lambda` and the fake mail).
- `scripts/`: shell scripts behind the npm scripts (`local-seed.sh`, `local-api.sh`,
  `local-lambda.sh`, `mail-send.sh`, `mail-daily.sh`, `retention-run.sh`, `verify.sh`, `deploy.sh`, `bootstrap-superuser.sh`, `test-user.sh`, `smoke.sh`,
  `assistant-key.sh`, `assistant-eval.sh`, `budget.sh`, `check-sam.sh`, `old-items.sh`; `target.sh`,
  `cognito.mjs`, `parameters.mjs` and `old-items.mjs` are helpers of those, the last tested in
  `tests/unit/scripts/`).
- `docker/`: files for the local stack (`cognito-local-config.json`; `fake-claude.mjs`, the
  fake Claude, whose answers are `tests/integration/fake-claude/answers.json`:
  `docs/ARCHITECTURE.md` section 8; `fake-mail.mjs`, the fake mail, a stand-in for SES;
  `fake-parameters.mjs`, the fake Parameter Store, which keeps the calendars' own keys).
- Generated, git-ignored: `env.local.json`, `.cognito/`, `.aws-sam/`, `.verify-ok`, `coverage/`.

## `src/lib/`

- `calendarDb.ts` is the only module that knows the `calendar` table's item layout and its two
  locks, the calendar's (`withCalendarLock`) and a person's; its configuration
  (`calendarConfig()`) is read once per container. Every exported function that works inside
  one calendar takes the calendar's identifier first.
  - **An appointment `booked` has exactly one booked time of its person**, the item
    `PERSON#<userId>#BUSY` / `<start>#<appointmentId>` (`end`, `calendarId`): every write that
    books an appointment puts it and every write that cancels one deletes it, in the same
    transaction (`putBusy`, `deleteBusy`). A new write of an appointment's status keeps this.
  - A write that takes a person's time (a booking, a change) runs under two locks, the
    calendar's and the person's, and checks `user_busy` over the person's booked times in
    every calendar; one that frees time (a cancellation) under the calendar's alone
    (`docs/ARCHITECTURE.md` section 5.3, "The two locks of a booking").
  - Its locked writes take the rule check as a callback (`check`), run on the data read inside
    the locked attempt; the writes that compare themselves with the rest of the calendar get
    the availability state (`CalendarState`: types, patterns, overrides and one-off windows
    from today, appointments from now − 24 h).
  - Availability writes: patterns, `setOverride`, `deleteOverride`, `createOneOffWindow`,
    `deleteOneOffWindow` (a window by id: the state first, the whole `WINDOW` partition only on
    a miss, to tell a past window, `date_in_past`, from an unknown one).
  - Booking: `bookAppointment` (settings, state and the person's booked times read inside the
    attempt, the check callback on the three; one transaction of seven items: the two locks,
    `APPT`, `APPTID`, `EVENT`, the booked time, and a `ConditionCheck` that the person's link
    to the calendar is accepted with the role `user`, whose failure the lock answers through
    the plan's `onConditionFailed`, `user_not_found`, without a retry).
  - Appointments by id (`readAppointment`, internal: `GetItem APPTID#<id>` → `GetItem APPT`,
    inside the locked attempt): `cancelAppointment` and `updateAppointmentNote` (check callback
    on the appointment or `null`; the calendar's lock, an `Update` of the changed `APPT`
    attributes, `EVENT`, and for a cancel the `Delete` of the booked time: four items, three
    for a note; an unchanged note writes nothing).
  - `changeAppointment` (the old appointment read once before the locks, to learn whose lock
    to take; settings, state, the old appointment and its User's booked times read inside the
    attempt, check callback on the four; nine items: the two locks, an `Update` of the old
    `APPT`, `Put` of the new `APPT` and its `APPTID`, `EVENT`, the old booked time deleted,
    the new one put, the `ConditionCheck` of the link of the old one's `userId`).
  - Removing a User: `removeUser` (`docs/ARCHITECTURE.md` sections 5.3 and 6.4; chunks of
    `REMOVAL_CHUNK` = 30: the `sub`'s `booked` `APPT` with `end > now`, per appointment an
    `Update` with `cancelReason` `user_removed`, `Put EVENT` and the `Delete` of the booked
    time, the event id kept across retries; the first chunk under both locks, with the link's
    two items deleted, the later ones under the calendar's alone). It answers `removed`,
    `not_found` or `administrator`; a failed chunk throws and what was written stays, and a
    repeated call, which finds no link, cancels the rest.
  - `readPersonBusy(personId, from, to)`: a person's booked times over a range, in every
    calendar, a read without a lock, for a User's view. **Its answer names other calendars:
    a handler passes on the times alone, never `calendarId` or `appointmentId`.**
  - Calendars and links (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 10.2), the part that
    lies outside any one calendar: `createCalendar` (the calendar, its name under the
    condition that nobody holds it, the Administrator's pending link), `readCalendar`,
    `listCalendars`, `readLink`, `linksOfCalendar`, `linksOfPerson`, `inviteUser`,
    `acceptLink`, `declineLink`, `deleteLink` (never the Administrator's), `renameCalendar`
    (the name's item moved with the calendar's, under the calendar's lock). A link is two
    items written in one transaction; every write of a link runs under its person's lock and
    the condition that the calendar is `active`, and answers a `LinkWrite`.
    `personHasNoLink(personId)`: under the person's lock, whether no link of any state is
    left, the question asked before an account is ended.
  - The deletion of a calendar (`docs/ARCHITECTURE.md` sections 4, "A calendar being deleted",
    and 5.3): `markCalendarDeleting`, `markClosingMailRecipient` (one identifier added to
    `closingMailedTo`, the people the closing mail went to) and `markClosingMailSent`
    (`closingMailAt`, once it went to all), one conditional `Update` each on the calendar's
    item; then the eraser's own functions, which refuse a calendar that is
    not `deleting`: `eraseCalendarPage(calendarId, kind)` for each of `ERASE_KINDS`, one page
    in one transaction under the calendar's lock (an appointment goes with its pointer and
    its person's booked time), `eraseLinkUnderPerson`, `eraseLink` and, last,
    `eraseCalendarItself` (the calendar's item, its name's and its lock). **Nothing else
    deletes an appointment or an event.**
  - `listAppointments` (a read: a range as the view, or upcoming `SK ≥ now − 24 h` with
    `end > now`; owner by the stored `userId`; status; by start).
  - A person is stored by identifier only (`userId`, actors `{ id, role }`): no username and
    no name is in the table.
- `calendarKeys.ts`: `calendarPartition`, the one function that builds a partition key from a
  calendar's identifier (`CAL#<calendarId>#<kind>`), for `calendarDb.ts`, `calendarEvents.ts`
  and `mailDb.ts`: none of them writes a partition key of a calendar itself. Also
  `personPartition` (`PERSON#<personId>#<kind>`) and the keys of the calendars' list and names.
- `access.ts`: the gate (`docs/ARCHITECTURE.md` section 3). A handler calls
  `enterCalendar(calendarId, claims)`: `{ ok: true, access, role, actor }` or the answer to give
  at once (`404 calendar_not_found`, or `500`), with its outcome and log fields. `role` is the
  role the calendar's rules check (`admin` or `user`; a super-user is `admin`), `actor` what a
  write stores (`{ id, role }`, a super-user as `superuser`), `access.role` the three-valued
  role of the log line. `resolveAccess` is the question under it; `isSuperuser` the one of a
  route that names no calendar. A calendar that is not `active` answers nothing to everybody,
  a super-user too; the option `{ deleting: true }` lets a super-user into one, and
  `deleteCalendar.ts` alone passes it. **A handler of a calendar's route calls the gate before any
  function of `calendarDb.ts`, `mailDb.ts` or `calendarPeople.ts`**: the lint rule
  `local/calendar-gate` (`scripts/eslint-calendar-gate.mjs`, its test
  `tests/unit/lint/calendarGate.test.ts`) refuses the others, once the handler is in
  `GATED_HANDLERS` of `eslint.config.js`.
- `auth.ts`: `getClaims(event)` gives `Claims`, `{ sub, groups }`, as the authorizer attached
  them. The token carries no role, no name and no address.
- `assistantDb.ts` is the only module that knows the `assistant` table's item layout
  (`docs/ARCHITECTURE.md` section 5.4); `assistantConfig()` is read once per container. It
  never deletes, never retries and never logs: a writer that lost the race gets
  `AssistantBusyError`. `readConversation` (two reads; gives the `version` every write must
  name), `startConversation`, `saveStep`, `takeProposal` (`null` when not taken),
  `endConversation`, `readDailyUse`; "now" and the time zone are passed in. A step that names
  `payerCalendarId` writes it on `META`; one that names none leaves what is there.
- `anthropic.ts` is the one door to Claude and **the only file that imports
  `@anthropic-ai/sdk`** (`npm run lint` refuses it elsewhere, its unit test excepted).
  `askStep` and `askLanguage` answer one of a closed list (`text`, `tool_requests`,
  `cut_short`, `refusal`, `unavailable` with a reason, `budget_reached`) and never throw for
  what Anthropic did: only `AnthropicConfigError` (`ASSISTANT_MODEL` missing, a bad `ASSISTANT_EFFORT`). It logs nothing
  and gives back nothing of Anthropic's own words. The platform's key: `ANTHROPIC_API_KEY`,
  else the parameter named in `ANTHROPIC_KEY_PARAMETER`, kept ten minutes. "now" is passed in.
  **Both take the keys to try** (`KeyChoice`: the paying calendar's own key by its identifier
  and `setAt`, and whether the platform's may be used; `PLATFORM_KEY` when not given): the
  own key first, and the platform's in the same call only when the own key itself failed
  (`ownKeyFailure` on the answer: `refused`, `spend_limit`, `rate_limit`), never for an
  outage or a wrong request (`docs/CALENDAR_KEYS_ARCHITECTURE.md` sections 6.1 and 6.2).
  `askStep` answers `second_key_left` when `secondTry()` says no time is left for it. A
  client and a memory per key, in the container. No key is ever returned or logged.
  `checkKey(key)` asks Anthropic whether it accepts a key (the list of models, no paid
  request): `accepted`, `refused` (a 401) or `unknown`; it keeps nothing and never throws.
- `parameters.ts`: `readParameter(name)`, one decrypted read of Parameter Store, `null` when
  the parameter does not exist; `writeSecretParameter` and `deleteParameter` (a missing one is
  no failure). The value is a secret: never log it. `SSM_ENDPOINT` is the local stand-in.
- `assistantKeyStore.ts`: a calendar's own Anthropic key, one parameter a calendar under
  `CALENDAR_KEYS_PATH` (`storeAssistantKey`, `readStoredAssistantKey`,
  `removeStoredAssistantKey`). **It takes a calendar's identifier, never a parameter's name,
  and the identifier comes from the gate, never from a body.** The function `assistantKey`
  and the eraser import it, and `anthropic.ts`, which reads the key of the calendar that pays.
- `calendarEvents.ts`: builds the `EVENT` item (`appointmentEvent`, the `AppointmentSnapshot`
  of the stored appointment; types `booked`, `cancelled`, `note_updated`, and `changed` with
  `previous`, the old appointment as stored after the change, a key the other types never
  have), pure; ids and "now" passed in.
- `calendarRules.ts`: the calendar's checks, pure, no AWS, "today", "now" and the zone passed
  in; a failed check is `Refusal` (`{ error, message?, conflicts? }`, code from `ApiErrorCode`).
  Rule names are those of `docs/SHARED_CALENDAR_SPEC.md`.
  - `checkTypeName`, `checkTypeDelete`, `typeNameKey`, and `checkAvailabilityWrite` for every
    availability write: patterns, overrides, one-off windows.
  - `checkBookingTimes`, R-BOOK-02 before the lock, and `checkBooking`, R-BOOK-03..06, 12, 07
    (the places, `peopleIn`) and 09 under it. R-BOOK-12 is checked on `personBusy`, the
    person's booked times in every calendar, and refuses with one sentence wherever the
    appointment in the way is.
  - `checkCancel` (R-CAN-01..03, R-PERM-01 by `sub`) and `checkNote` (R-NOTE-01, answers
    `unchanged`).
  - `checkChange` (its section 8.4: `checkCancel` on the old appointment, then `checkBooking`
    for its User on the state and the booked times without it).
  - `cancellableUntilFor` (a User on a booked appointment, else `null`); `calendarView`, the
    calendar view built for one caller's role from what `calendarDb.readCalendarRange` reads,
    with `busyElsewhere`, a User's booked times in other calendars as start and end alone
    (`[]` for the Administrator), at which a User is offered no slot;
    `toResponse`, an appointment as a response: with `user` (the name from the `names` passed
    in, `null` for an account that is gone) for the Administrator, without it when `names` is
    `null`, a User's own answer.
- `cognito.ts` is the only door to the people. By identifier (the `sub`): `getPerson(id)`
  gives a `Person` (`id`, `email`, the three details and the language, each `null` when the
  account holds none, and `signedIn`, false until the first sign-in) or throws
  `PersonNotFoundError`; `peopleByIds(ids)` reads several at the same time and leaves out an
  identifier no account has; `updatePersonDetails(id, details)` writes the three details, which
  the caller has checked. By address, for an invitation only: `findPersonByEmail(email)` (`null`
  when no account has it), `createInvitedPerson(email)` (an account with no detail and no
  group; Cognito e-mails its invitation; answers the identifier) and
  `resendCognitoInvitation(email)`. `listSuperusers()`: the members of the group `superuser`,
  for the closing mail alone. `isSuperuserAccount(id)`: whether an account is in that group,
  false for one that is not there; asked by `createCalendar.ts` about the address it is given,
  since the caller's token says nothing of somebody else's account. `deletePerson(id)` ends an account: it reads the groups
  and never deletes a member of `superuser`, else signs the person out everywhere and deletes
  the account (`deleted`, `superuser`, or `gone` for one already gone). It never sets a
  password and never puts anybody in a group.
- `accountEnd.ts`: `endAccountIfUnlinked(personId)`, the one way to `deletePerson`:
  `personHasNoLink`, then the deletion (`kept` while a link of any state is left). Called
  after a removal and a leaving, by the eraser for each person of a deleted calendar, and by
  `inviteUser.ts` and `createCalendar.ts` for the account they made when the link or the
  calendar was then not written; declining an invitation leaves a declined link and ends
  nothing.
- `me.ts`: `readMe(claims)`, the `PersonResponse` every route under `/me` answers: the caller's
  own account and links, each with its calendar's name, whether it has the assistant and whether
  it has a key of its own, and `assistantPayer`, the calendar that pays outside a calendar. `widestRole(claims)`: `admin` for a
  super-user and for the Administrator of at least one calendar that is not being deleted,
  `user` for anyone else, a person with no calendar included; the assistant's handlers ask it
  for the tools to offer, and it says nothing of any one calendar. `assistantPerson(claims)`
  gives that role and, from the same read, the calendars the person joined as the choice of
  who pays reads them (`PayerCalendar`, the one joined first coming first): the three handlers
  that ask Claude call it. None asks a gate.
- `calendarPeople.ts`: `usersOfCalendar(calendarId)`, the accepted Users of a calendar by
  identifier, each with first name, last name and address: the calendar's links, then one read
  of each User's account, once per answer, never one per appointment.
- E-mail (`docs/ARCHITECTURE.md` sections 4 and 5.5): `mailDb.ts`, the only module that knows
  the `mail` table (a person's count of the day, a calendar's invitations of the day with
  `countInvitation`, the mail settings, the daily mark, each write one conditional write but
  the settings'; `eraseCalendarMailPage`, a deleted calendar's items, a page at a time; "now"
  passed in); `excel.ts`, the only file that imports
  `write-excel-file` (`npm run lint`); `ses.ts`, one mail through SESv2; `lambdaInvoke.ts`, the
  mailer and the eraser started with an `Event` invoke (`startMailer`, also for one calendar's
  daily mail, and `startEraser`; `startKeyAlert`, the function between the assistant and the
  mailer for the mail of a failing key); `mailerEvent.ts`, the mailer's events (`MailerEvent`: the
  `calendarId` of the route that asked, the `sub` and the role, never an address or a name;
  `DailyEvent`, one calendar and no person; `InvitationEvent`, the `sub` alone, no calendar;
  `ClosingEvent`, the calendar alone; `KeyAlertMailEvent`, a calendar or `null` for the
  platform's key, and a reason), the event of `keyAlert` (`KeyAlertEvent`, the same two), the event of the starter of the daily mail
  (`DailyStartEvent`, no calendar and no person), the eraser's `EraserEvent`, and the role's
  kind. Their handlers: `sendCalendarMail.ts` (`POST /calendars/{calendarId}/mail`),
  `getMailSettings.ts` and `updateMailSettings.ts` (`/calendars/{calendarId}/mail/settings`,
  admin), all three through the gate as the calendar's handlers, and `mailer.ts` (no route;
  kinds `calendar` and `mine`, the appointments of the event's calendar, `no_calendar` for one
  that is gone or being deleted; `daily`, the daily mail of the one calendar its event names, with that
  calendar's settings, mark and Administrator: a failure sets the mark `failed` and throws, so
  that Lambda tries that calendar's run again; one log line a run, never a calendar's name; and
  `invitation`, one mail with no file to a person who has an account,
  with the page's address from `PAGE_ADDRESS`; and `closing`, the last backup of a calendar
  being deleted, one mail each to its Administrator and to the super-users, never twice
  (`closingMailedTo` on the calendar's item names who has theirs, and a later run skips them;
  `closingMailAt` says all went), after which it starts the eraser named in
  `ERASER_FUNCTION`; and `key_alert`, the mail of a failing Anthropic key, one mail each to the
  calendar's Administrator and the super-users, the super-users alone for the platform's key,
  once per key, reason and local day (`takeKeyAlertMark` of `mailDb.ts`; **the mark is given
  back only when no mail went**); the error's name only in its log, an SES message can quote an address).
  `keyAlert.ts` (no route; started by `assistant` and `confirmProposal`): it checks its event
  and starts the mailer with the kind `key_alert`, the only kind it can start.
  `dailyStarter.ts` (no route; the hourly timer's, or `npm run mail:daily`): it lists the
  calendars and starts the mailer with `{ kind: 'daily', calendarId }` for each `active` one,
  `STARTS_AT_ONCE` (10) at a time, passing on a `now` where `MAIL_ALLOW_NOW` is `true`; it
  reads no person, settings or mark and sends no mail; it throws once every calendar was tried
  when a start failed; one log line a run, `kind: daily_start`, counts only.
- `routes.ts`: `byRoute(table)`, the Lambda handler of a function that serves several routes:
  it calls the handler its table names for `event.routeKey`, with the event untouched, and
  answers `500` with the error line `unknown_route` for a key the table lacks. An entry file,
  `src/functions/<name>.ts`, is its imports and one `byRoute({ 'GET /me': getMe, … })`, each
  handler imported as `import { handler as getMe } from '../handlers/getMe'`.
  **A new route** is one line in `FUNCTION_ROUTES` of `eslint.config.js` (its function, its
  route key, its handler's file), one event in `template.yaml` and, when its function serves
  several routes, one line in that function's entry; a function of one route (`deleteCalendar`,
  `confirmProposal`) starts at its handler's file. A function of the template that serves a
  route outside the list fails the test. `tests/unit/lint/functionRoutes.test.ts` (its
  readers and its comparison: `functionRoutes.ts` beside it) fails until the three agree; the
  lint rule `local/function-entry` (`scripts/eslint-function-entry.mjs`, its test
  `tests/unit/lint/functionEntry.test.ts`) refuses an entry any import but `../lib/routes` and
  the handlers of its own routes.
- `http.ts`: `parseJsonBody` for bodies, `parseQuery` for query strings (the object a
  `.strict()` query schema checks).

## `src/assistant/`

The assistant's core (`docs/ARCHITECTURE.md` section 4, "The assistant's routes"). It takes an
identity (`Identity`: `sub`, `role`, the widest role the person holds over all their calendars
as the route's handler read it with `widestRole` or `assistantPerson`, and `superuser`), never an event or a token,
and returns a reply or a refusal with the fields of the log line; the six assistant handlers
turn that into a response and write the line (`userId`, `superuser`, `offered`; no `calendarId`
and no `role`). The handlers ask no gate and answer no `404 calendar_not_found`.

- **`Identity.role` chooses the tools offered and the block about the person, nothing else.**
  What a request may do is decided by the calendar it names: `checkRequest` of `tools/run.ts`
  runs before any handler of a calendar, for a read and for a change, and answers a calendar
  that is not the person's as one that does not exist (`CALENDAR_NOT_FOUND`) and a tool of the
  Administrator on a calendar where the person is a User with `unknownTool`, the very result of
  a made-up name. A new check on a request goes there, and keeps both answers free of anything
  of the calendar. The last check before the input's: a calendar of the person's that does not
  have the assistant is answered with `ASSISTANT_OFF`, words and no handler called, for a read
  and for a change; **a super-user is not checked**. `confirm.ts` refuses a stored change in
  such a calendar the same way, from the `joined` of its request (`assistant_off` as the
  change's error, its route not called).
- `handlers/sendAssistantMessage.ts` asks `resolveAccess` about the body's `calendarId`, the
  calendar on the person's screen, and gives the core `screen` only when it is the person's:
  the core never sees the body's identifier, and `timeLine` names a calendar only from `screen`.

- `config.ts`: `coreConfig()`. `prompt.ts`: `INSTRUCTIONS`, `contextBlock`, `timeLine` and
  `promptVersion`, the mark of the instructions, the block about the person and the tools
  offered. **Changing `INSTRUCTIONS`, or a tool's name, description or schema, ends every
  conversation in progress.** So does a change of `OFFERED`, the two sentences of `contextBlock`.
- `conversation.ts`: no Claude and no handler here.
  `payer.ts`: who pays a request to Claude (`docs/ARCHITECTURE.md` section 4, "Who pays"):
  `payerOfMessage` (a super-user the platform's key; the calendar on the screen when it is the
  person's; else the first joined that has the assistant) and `payerOfConversation` (the
  calendar `META` names, with its keys as they are now); `null` is `403 assistant_off`. It
  reads nothing: the three handlers that ask Claude give the core `joined` in the request.
  **`continue` with no payer ends the conversation; a confirmation makes its changes all the
  same and leaves the closing words.** The log fields `payer`, `key`, `ownKeyFailure` are set
  in `runStep`.
  `keyAlert.ts`: after every answer or failure of Claude, which keys failed for a spending limit
  or a refusal (`failedKeys`: the calendar's own, the platform's, or both; a rate limit is
  none) and the start of the function `keyAlert` for each (`alertFailedKeys`: once per key and
  reason in ten minutes a container, nothing without `KEY_ALERT_FUNCTION`, **never throws**);
  the log field `alert` (`started`, `failed`).
  `exchange.ts`: a message, `continue`, and the one step: Claude once, its reads or a proposal,
  one write. `proposal.ts`, `confirm.ts`, `decline.ts`: a proposal stored and settled.
- `tools/`: `tool.ts` (what a tool is), one file per tool, `list.ts` (`DEFINITIONS` without
  the handlers, `TOOLS` with them), `event.ts`, `result.ts`, `run.ts`, `changeHandlers.ts`.
  `event.ts` builds the event a handler is called with: the `sub`, and the group `superuser`
  for a super-user; the role is not passed on, the handler asks its own gate.
  `calendarPath.ts` is the one file of the assistant that puts a calendar into a path:
  `CALENDAR_ID` is the field every tool but `list_my_calendars` takes first in its input, and
  `calendarCall(calendarId, method, rest, parts)` builds a tool's request of a route under
  `/calendars/{calendarId}` (the route's name, the address, the path parameters with
  `calendarId`). `listMyCalendars.ts` holds the one tool that names no calendar
  (`noCalendar: true`; `GET /me`, or `GET /calendars` for a super-user, through
  `toHandler.forSuperuser`) and `calendarsOf`, the reading of the person's calendars that the
  requests of one step are checked against, made once per step. A `KnownCalendar` says whether
  the calendar has the assistant (always, for a super-user); Claude is given the mark
  `assistant: false` on the calendars without it and nothing on the others.
- **A new tool of a calendar** puts `calendarId: CALENDAR_ID` first in its schema and builds
  every request with `calendarCall(calendarId, …)`. Its `roles` say whom it is for: a person
  is offered the tools of the widest role they hold (`offeredTo`), with that role's schema, and
  the input is checked with the schema of the role they have in the calendar named, which is
  also `ToolContext.role`. So a field of the Administrator's schema that a User's request must
  leave out is optional there, and the confirmation refuses its absence where it is needed
  (`userId` of `bookAppointment.ts`).
- A proposal's sentence is `texts.inCalendar(name, summary)`, the name as the person's own
  route answered it (`proposeChange`); a stored change holds its `calendarId`, and `confirm.ts`
  runs each through its own calendar's handler, one outcome each.
- **A change tool** is a file with its definition (`kind: 'change'`), its `confirmation` (`read`
  gets the facts through a read handler and answers them with the request to run; `summary`
  words them with a function of `shared/src/assistant/`, both languages) and `toModel`; then one
  line in `list.ts` and one in `changeHandlers.ts`. Its file imports no handler that changes
  the calendar or sends a mail (`sendCalendarMail.ts`, a mail, reads `GET /me` and `MAIL_STAGE`).
- The root rule on `confirmProposal`, in code: only `confirm.ts` runs a change, reached from
  `handlers/confirmProposal.ts` alone (`npm run lint` refuses any other import of it, of
  `changeHandlers.ts`, or of a change handler under `src/assistant`).
- The root rule on the calendar, in code: `npm run lint` refuses an import of
  `lib/calendarDb.ts`, `lib/calendarRules.ts` or `lib/calendarEvents.ts` under `src/assistant`.
- The log fields come back from the core as `log`, holding no text (the root rule on logs);
  token counts are `usage: { input, output, cacheRead, cacheWrite }`, because the logger blanks
  every field whose name holds "token".

## `src/handlers/`, the calendar

`getCalendarSettings.ts` and `updateCalendarSettings.ts` are the pattern the other calendar
handlers copy: claims → configuration check → the path's `calendarId` (`CalendarIdParam`; `400
invalid_request` when it is not a calendar's identifier) → `enterCalendar` for that calendar
(its refusal answered at once, before anything else of the request is read) →
role (`entered.role`; `403 forbidden` for a User on an Administrator's route) → the other path
parameters → body →
`calendarDb` with the `calendarRules` check, storing `entered.actor` → one log line with
`userId`, `calendarId` and, once the gate has answered, `role` (`entered.access.role`). Section numbers below are those of
`docs/SHARED_CALENDAR_SPEC.md`.

- Admin only, `date_in_past` from the path or body before the lock (not the window delete):
  the handlers of the types, weekly patterns, date overrides and one-off windows.
- Every route is under `/calendars/{calendarId}`; the paths below are what follows it.
- The view: `getCalendar.ts` (`GET …/view`, both roles).
- Booking: `bookAppointment.ts` (`POST …/appointments`, both roles; the checks in the
  order of its section 8.2; the Administrator's target, a `userId`, must hold an accepted link
  with the role `user`, read with `readLink` before the lock: `404 user_not_found` otherwise).
- Every handler that answers an appointment reads the names for the Administrator's answer
  with `usersOfCalendar()`, once, and passes `null` for a User.
- Appointments: `listAppointments.ts` (`GET …/appointments`, both roles, read-only), `updateAppointmentNote.ts` (`PATCH …/{appointmentId}`) and `cancelAppointment.ts`
  (`POST …/{appointmentId}/cancel`), admin or owner (someone else's is 404).
- Change: `changeAppointment.ts` (`POST …/{appointmentId}/change`, admin or owner:
  the User is the old appointment's; `checkBookingTimes` before the lock; the order of its
  section 8.4; logs `appointmentId` and `newAppointmentId`).
- Users, admin, the calendar from the path, through the gate: `listCalendarUsers.ts`
  (`GET /calendars/{calendarId}/users`; the links with the role `user` and each person's
  account; logs `userCount`), `inviteUser.ts` (`POST` on the same path; one answer, `202`, for
  an address with an account and for one without; `409 already_invited` for a pending or an
  accepted link, while a declined one is made pending anew; an account it made is ended again,
  `endAccountIfUnlinked`, when the link was then not written, a failure of that being the
  warning `account_not_ended`; logs `invitedId`, never the address) and
  `resendInvitation.ts` (`POST …/users/{userId}/invitation`; Cognito's invitation again for a
  person who has never signed in, the mailer's for any other). Both count in the calendar's 20
  a day and answer `503 mail_unavailable` unless `MAIL_STAGE` is `on`. `removeUser.ts`
  (`DELETE …/users/{userId}`, `204`): `calendarDb.removeUser` on a link of any state, then
  `endAccountIfUnlinked`. **Its answer and its log line say nothing of the account**
  (kept, ended, a super-user's): that would tell the Administrator whether the person has
  another calendar. An account that could not be ended is a warning, `account_not_ended`,
  and still `204`.
- A calendar's life (`docs/ARCHITECTURE.md` section 4, "A calendar's life"). A super-user's,
  no calendar in the path and no gate, `isSuperuser` and `403 forbidden` otherwise:
  `listCalendars.ts` (`GET /calendars`) and `createCalendar.ts` (`POST /calendars`; the
  Administrator invited as a User is, one answer, `201`, whether the address had an account
  or not; a super-user's address is `409 administrator_not_allowed`, before anything is
  counted, made or written; an account it made is ended again when the calendar was then not
  written, as `inviteUser.ts` does). Through the gate: `renameCalendar.ts` (`PUT /calendars/{calendarId}`, admin),
  `deleteCalendar.ts` (`DELETE` on the same path, a super-user alone, the calendar's name in
  the body; it marks the calendar `deleting`, starts the mailer with the kind `closing` and
  deletes nothing itself) and `inviteAdministrator.ts`
  (`POST …/administrator/invitation`, a super-user alone, while the link is pending). The
  creation, the deletion and the resend answer `503 mail_unavailable` unless `MAIL_STAGE` is
  `on`. No log line of the five holds a calendar's name.
- `eraser.ts`, no route: started by the mailer after the closing mail, it deletes what a
  calendar that is `deleting` holds in both tables, ends the accounts left with no link, and
  deletes the calendar's own item last. It throws when it fails or runs out of time, and the
  next run goes on where it stopped; one log line a run, the counts by kind.
- `retention.ts`, no route: started once a day by its timer, or by `npm run retention:run`. In
  every active calendar it deletes the appointments whose day is 24 months old and the events
  written 60 days ago (`deleteOldPage` of `lib/calendarDb.ts`, the cuts from `retentionCuts` of
  `shared/`); a calendar that fails is counted, the others go on, and the run throws at its end.
  One log line a calendar and one a run, the counts alone.
- A calendar's own privacy notice (`docs/ARCHITECTURE.md` section 4, "A calendar's own privacy
  notice"): `setCalendarPrivacy.ts` (`PUT …/privacy`, admin, through the gate;
  `calendarDb.setPrivacyNotice`, a text or `null`) and `getCalendarPrivacy.ts` (`GET …/privacy`).
  **The read asks `resolveNoticeReader` of `access.ts`, not `enterCalendar`**: a person whose
  invitation waits may read it, and nobody else outside the calendar. It answers the
  identifier and the notice alone, and calls nothing of `calendarDb.ts` but `calendarConfig`.
  Neither logs the text.
- A calendar's assistant (`docs/ARCHITECTURE.md` section 4, "A calendar's assistant"), through
  the gate: `getCalendarAssistant.ts` (`GET …/assistant`, admin; it answers from the calendar
  the gate read) and `setGlobalKeyAllowed.ts` (`PUT …/assistant/global-key`, **a super-user
  alone**, `entered.access.role`; `calendarDb.setGlobalKeyAllowed`). What they answer is built
  by `lib/calendarAssistant.ts` (`calendarAssistant`, `assistantOf`, `calendarHasAssistant`),
  which `me.ts`, `listCalendars.ts` and `createCalendar.ts` use too. **A calendar's item with no
  `globalKeyAllowed` reads as allowed**; `createCalendar` writes `false`. No log line holds
  anything of a key, `endsWith` included.
- A calendar's own key (`docs/ARCHITECTURE.md` section 4, "A calendar's own key"), the function
  `assistantKey`, admin through the gate: `setAssistantKey.ts` (`PUT …/assistant/key`),
  `removeAssistantKey.ts` (`DELETE`), `checkAssistantKey.ts` (`POST …/assistant/key/check`).
  **The order of the two writes keeps the item honest**: saving asks `checkKey`, then writes
  the parameter, then the item (`calendarDb.setAssistantKey`); removing writes the item
  (`calendarDb.removeAssistantKey`), then deletes the parameter. A body that is refused is
  answered and logged without the key. The eraser deletes the parameter before the calendar's
  own item.
- `GATED_HANDLERS` of `eslint.config.js` lists every handler whose path names its calendar and
  that asks the gate: the calendar's, the three of e-mail, the four of the Users, the two of
  the calendar's assistant, and `renameCalendar`, `deleteCalendar` and `inviteAdministrator`. A new one is added there.
- No calendar and no gate, any person's valid token: `hello.ts`, `getMe.ts` (the caller's own account
  and links), `updateMe.ts` (`PUT /me`, the caller's own three details) and
  `endConversation.ts`.
- A calendar in the path and no gate: `acceptInvitation.ts` and `declineInvitation.ts`
  (`POST /me/invitations/{calendarId}/accept`, `…/decline`). The caller is nothing on that
  calendar yet, so they act only on the caller's own link, found by the token's `sub`
  (`acceptLink`, `declineLink`), answer `404 invitation_not_found` for anything that is not a
  pending invitation of the caller's, and are **not** in `GATED_HANDLERS`. Nor is
  `leaveCalendar.ts` (`DELETE /me/calendars/{calendarId}`): `calendarDb.removeUser` on the
  caller's own link, by the token's `sub`, then `endAccountIfUnlinked`; `200` as `GET /me`,
  or `204` once the account is ended; `404 calendar_not_found` with no link.
- A new calendar function: its variables, and when it needs a line in `scripts/local-seed.sh`
  (never `CALENDAR_TIME_ZONE`): `docs/COMMANDS.md` section 3.2.

## Writing the scripts

- Passwords and tokens in these scripts never go into a command-line argument (visible in
  `ps`) or a file: the Cognito calls carrying a password go through `scripts/cognito.mjs`
  (AWS SDK, password on stdin), the Anthropic key goes the same way through
  `scripts/parameters.mjs`, API calls pass the token to curl with `-H @-`, and JSON answers
  are parsed by `json_field` (node, stdin). The AWS CLI cannot read a request from a pipe, and
  its errors echo the input. Avoid bash here-strings (`<<<`) for secrets: bash 3.2 writes them
  to a temp file.
- The scripts run on macOS (bash 3.2, BSD tools) and Linux (bash 5, GNU tools) and need only
  node, the AWS CLI, curl and git: no jq. JSON is read with node or `--query`. Keep it that
  way: no `sed -i`, `stat`, `date -d`/`-v`, or other flags that differ between the two.
- Never put an e-mail address in `samconfig.toml`: the repository is public.

## Tests

- `vitest.config.ts` has two projects: `unit` (`tests/unit/**/*.test.ts`) and `integration`
  (`tests/integration/**/*.test.ts`). The integration project only selects files when
  `RUN_INTEGRATION=1`; otherwise it runs nothing and exits 0.
- Unit tests mock AWS with `aws-sdk-client-mock`, never real endpoints. `test:unit` fails below
  100 % line coverage on `src/lib`, `src/assistant`, `src/functions` and `src/handlers`.
- A handler's test puts what the gate reads in the mocked table with
  `tests/unit/handlers/accessFixtures.ts` (`stubAccess`, the calendar and the links of `LINKS`;
  call it again after a stub for every `GetCommand` or `QueryCommand`), and the accounts in the
  mocked Cognito with `peopleFixtures.ts` (the names in an appointment's answer) or
  `personFixtures.ts` (a person's own routes, the Users' list, the mail). The tests that play
  whole writes against each other use the table in memory, `tests/unit/lib/tableFake.ts` (the table `mail` too, for a command
  that names `MAIL_TABLE_FAKE`),
  with the two calendars of `tests/unit/lib/calendarFake.ts`; those of `removeUser.ts` and
  `leaveCalendar.ts` add `removalFixtures.ts` (the three Cognito calls that end an account).
  The assistant's
  handlers use `tests/unit/assistant/gate.ts`: `gateFake`, the mocked table with two calendars
  (`CALENDAR_ID`, `OTHER_CALENDAR_ID`, both active) and the links a test gives (`link(sub, role,
  state, calendarId)`), which answers the reads of a person's links, of a calendar and of one
  link; and `tokenOf`. A new handler's test
  plays the refusals by link: none, pending, `user`, `admin`, a super-user.
- The assistant's journeys (`assistant.test.ts`) run against the fake Claude: a sentence gets
  the answers `fake-claude/answers.json` scripts for its exact text, one per step. A key whose
  last word is `refused`, `unreachable`, `spendlimit`, `nocredit`, `ratelimit` or `down`
  fails that way whatever the sentence, and "fake: which key were you asked with?" answers
  the key's last four characters: the journeys of who pays (`calendar-assistant.test.ts`). Every
  scripted request for a tool but `list_my_calendars` names its calendar by the identifier of
  one of the two seeded calendars, written in the answer. Each block
  plays its own throw-away person, or a seeded one. **They never empty the `calendar` table**, nor do
  the mail's or `calendar-life.test.ts`: each creates what it needs through the API on a day of its own, and removes it.
- Tests of the contract itself (what a schema accepts, what a rule answers) live in `shared/`; the
  back end tests what it does with it (the 400 answer, the handlers).
- Integration files run one at a time and in no fixed order: every file prepares its own state.
- A journey builds the path of a calendar's route with `calendarPath(rest, calendar?)` of
  `tests/integration/setup.ts`: the first local calendar unless another is given.
- When a journey changes, its page under `docs/journeys/` changes in the same commit, written
  and checked with the project skill `explain-journey` (format, pointer comment and list of
  pages: `docs/journeys/README.md`).
