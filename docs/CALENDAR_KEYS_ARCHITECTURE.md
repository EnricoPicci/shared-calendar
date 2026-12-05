# Shared Calendar: an Anthropic API key per calendar (architecture proposal)

| | |
|---|---|
| Status | v8 (2026-12-04): step ck9, the screens. `GET /me` says two things more, because the panel's line could not be worded without them: whether each calendar has a key of its own, and which calendar pays outside a calendar (sections 8.2 and 11, both the Product Owner's choices of that day). v7 (2026-12-03): step ck0, T1 tried in AWS and it holds: no `kms` statement is needed, and the path's wildcard reaches nothing beside the calendars' keys (sections 10.2 and 13.1). v6 (2026-12-03): step ck0, the trials two keys of one account allow: a revoked key and an accepted one on the list of models and on a message (section 13.1, T4 and T5). v5 (2026-12-03): step ck0 of the plan, in part: what was read for T1, T2 and T6 and the one trial made (section 13.1); T2 is settled by Anthropic's documentation, with one consequence (section 4.5). The trials that need two Anthropic accounts and a stack in AWS are put off, and by the Product Owner's word they do not block the release. v4 (2026-12-03): the Product Owner agreed with P7, P9 and P11 and changed two: **a refused key sends the mail too** (P8) and **the mail leaves at once** (P10), through a small function of its own, `keyAlert`, in place of the note and the hourly timer (sections 2.4, 6.4, 9, 10.2, 13, 14, 16 and 18). v3 (2026-12-03): **a mail when a spending limit is reached**, to the calendar's Administrator and the super-users, asked by the Product Owner after the review (decision D12, section 6.4, proposals P7 to P11; sections 9, 10.2, 13, 14, 15, 16, 17 and 18 follow). v2 (2026-12-03): the Product Owner agreed with the six proposals of section 18 (Q1 to Q6), which are decisions from now on; the plan is `docs/CALENDAR_KEYS_PLAN.md`. v1 (2026-12-03): the proposal, for the Product Owner's review. Nothing is built; no existing document is changed (section 15 lists what the plan's steps will change in each) |
| Date | 2026-12-03 |
| Brief | `prompts/23-calendar-api-keys/key-k01-design-calendar-api-keys.md`, with its eight decisions and the three answers of the clarification round (section 2) |
| Designed against | the branch `calendar-api-keys` at commit `d75e380` (`main` after `v4.3.1`) |
| Builds on | `docs/ARCHITECTURE.md` (sections 3, 4, 5.3, 5.4 and 7), `docs/CONVERSATIONAL_ARCHITECTURE.md` (sections 6, 6.1, 7.2, 9, 10 and 11), `docs/MULTI_CALENDAR_ARCHITECTURE.md` (sections 11.1, 12 and 13) |
| Would add | A switch and an optional key on every calendar; a mail when a key reaches its spending limit or is refused; one parameter per calendar's key in Parameter Store; five routes; two functions, `assistantKey` and `keyAlert`; a part "Assistant" in the calendar's Settings; one error code for the assistant's routes and one for the key; a stand-in for Parameter Store in the local stack |
| Would change | Which key a request to Claude uses; which calendars the assistant works on; the answers of `GET /me` and `GET /calendars`; the roles of `assistant`, `confirmProposal` and the eraser; the rule "no wildcard" of the root `CLAUDE.md`, which gains one written exception |
| Would remove | Nothing. The global key, and the operator's command that sets it, stay as they are |

Today the assistant has one Anthropic API key, the operator's, and every calendar uses it. This
document says how each calendar gets a switch ("may it use the operator's key?") and, if its
Administrator wants, a key of its own; which key pays for a message; what happens when a key
fails; and what the page shows. It is written like `docs/MULTI_CALENDAR_ARCHITECTURE.md`: for a
reader who knows TypeScript and basic AWS, every choice explained in plain terms.

The facts about Anthropic's API were read on 2026-12-03 in Anthropic's documentation ("Claude API
errors", "Prefix checks on thinking blocks", "API credits"). Nothing was tried: section 13.1
lists what must be tried before the first step, and two of its points could change the design.

---

## 1. In short

- **Two kinds of key.** The **global key** is today's: the operator's, set with
  `npm run assistant-key`. A calendar's **own key** is a key of its Administrator's Anthropic
  account, typed in the calendar's Settings.
- **A switch per calendar**, "may use the global key". Only a super-user changes it. It is on
  for the calendars that exist at the release and off for every calendar made after it.
- **A calendar has the assistant** when it has an own key, or its switch is on, or both. With
  neither, the panel is hidden on its screens, the assistant's routes refuse it, and the
  assistant reads and changes nothing of it.
- **The calendar on the screen pays.** A message uses that calendar's own key when it has one,
  else the global key. `continue` and `confirm` use the key of the message they follow.
- **When the own key fails and the switch is on, the global key answers instead**, in the same
  request, and the person notices nothing. Only a failure of the key itself counts: the key
  refused, its spending limit, its rate limit. When Anthropic is down, nothing is tried again.
- **A saved key is never shown again.** The page shows "set, ends in …abcd", Replace and Remove.
  The key lives in Parameter Store, encrypted, one parameter per calendar.
- **A super-user always uses the global key**, and their assistant works on every calendar.

---

## 2. What is asked, and what was decided

### 2.1 The decisions of the brief (2026-12-03)

| # | Topic | Decision |
|---|---|---|
| D1 | Who pays | The calendar on the screen. `continue` and `confirm` use the key of the message they follow |
| D2 | Where a key is kept | Parameter Store, one parameter per calendar under one path, with a written exception to the no-wildcard rule |
| D3 | Showing a key | Never again once saved: only "set, ends in …abcd", Replace, Remove |
| D4 | The switch | Only a super-user changes it. On for today's calendars, off for new ones |
| D5 | Moving to the global key | Only when the calendar's key fails (refused, its spending limit, its rate limit), not when Anthropic is down |
| D6 | Where the assistant is | The list of calendars the page loads says, per calendar, whether the assistant is there; the routes refuse with a new error. With no calendar on the screen, a person uses the first calendar they joined that has the assistant, or none. A super-user always uses the global key. A person with no accepted calendar has no assistant. The assistant never touches a calendar without the assistant |
| D7 | The screen | A part "Assistant" in the calendar's Settings (the key; the switch, which the Administrator sees and cannot change); the super-user's list shows own key, global or off. Pictures before code |
| D8 | Privacy | Saving a key, the Administrator ticks a box taking responsibility for their Anthropic account. People are told in the panel and in the privacy notice. `docs/GDPR_REGISTER.md` gets the case; the lawyer checks it |

### 2.2 The answers of the clarification round (2026-12-03)

| # | Question | Answer |
|---|---|---|
| D9 | With calendar A on the screen, paying with A's own key, may the assistant work on the person's other calendars, and may a conversation go on from one screen to the next? | **Yes to both** ("loose"). The key decides who pays and nothing else. The assistant works on every calendar of the person that has the assistant, whatever key pays, and the conversation is one, as today. So what the assistant reads in calendar B can be sent to Anthropic under the account of A's Administrator: section 12 says what follows for privacy. This document's author advised the stricter rule (section 16) |
| D10 | On which calendars does a super-user's assistant work? | **Every calendar**, as today, a calendar without the assistant included. The switch is about who pays for the calendar's own people. It is the one exception to the last sentence of D6 |
| D11 | How does an Administrator learn that their key is broken? | **Settings checks it.** The part "Assistant" asks Anthropic, with a request that costs nothing, whether the key is accepted: each time it is opened, and when a key is saved (a refused key is not saved). Nothing is stored about a failure, so the function that talks with Claude stays read-only on the calendar |

### 2.3 Asked after the review (2026-12-03)

| # | Decision |
|---|---|
| D12 | When the assistant gets an error because a spending limit is reached, the calendar's Administrator and the super-users receive an e-mail (section 6.4) |

### 2.4 What this document proposes, for the review

These follow from the decisions but were not asked. **The Product Owner agreed with all of them
on 2026-12-03** (section 18).

| # | Proposal |
|---|---|
| P1 | The page's switch reads "May use the platform's key". An absent value in the table reads as on, and a new calendar is written with off: no item is migrated at the release (section 9) |
| P2 | A calendar without the assistant is still **named** to Claude by `list_my_calendars`, with a mark that the assistant is not available for it, so that Claude can say "use the page for that calendar" and not "you have no such calendar". Nothing of it is read (section 5) |
| P3 | A super-user who saves a calendar's key ticks the same box as the Administrator (section 12) |
| P4 | The daily allowance stays 30 messages a person, whoever pays (section 4.4) |
| P5 | Used-up prepaid credit is treated as a spending limit reached, so that it too moves to the global key (section 6.1). It is the likeliest failure of a small account |
| P6 | When the message's payer can no longer be used at `continue` (the calendar lost the assistant, or the person left it), the conversation is ended (section 4.3) |

For D12, **decided by the Product Owner on 2026-12-03**: P7, P9 and P11 as proposed, P8 and P10
changed (section 18, Q7 to Q11):

| # | Proposal |
|---|---|
| P7 | Whose limit, and who is mailed: a calendar's own key, to that calendar's Administrator and to the super-users; the global key, to the super-users alone, since it is nobody else's |
| P8 | The mail is sent for a spending limit, used-up credit included, **and for a refused key** (the three rows of section 6.1 that count as "the key refused"). A rate limit sends none: it passes in a minute |
| P9 | At most one mail per key, reason and day, for as long as it lasts |
| P10 | **The mail leaves at once.** The function that talks with Claude starts a small function of its own, `keyAlert`, which can start this one mail and nothing else. So the function that reads free text still cannot start the mailer itself |
| P11 | The mail is sent also when the global key stepped in and the person noticed nothing: it is then the only way the Administrator learns of it. It says whether the assistant still answers |

---

## 3. The model

### 3.1 The words

| Word | Meaning |
|---|---|
| Global key | The operator's Anthropic API key, the parameter `/<stack>/anthropic-api-key`. Unchanged |
| Own key | A calendar's key: an API key of an Anthropic account its Administrator answers for |
| The switch | A calendar's "may use the global key": on or off |
| Has the assistant | A calendar with an own key, or the switch on, or both |
| The payer | The calendar whose keys a message uses; for a super-user, nobody's: the global key |

### 3.2 The four states of a calendar

| Own key | Switch | The assistant | Which key answers |
|---|---|---|---|
| none | off | **not there**: panel hidden, routes refuse, tools refuse | none |
| none | on | there | the global key |
| set | off | there | the own key. When it fails, the assistant cannot answer |
| set | on | there | the own key. When the key itself fails, the global key |

A new calendar starts in the first row: its Administrator saves a key, or asks a super-user for
the switch. A calendar that exists at the release starts in the second row, and nothing changes
for its people.

---

## 4. Who pays

### 4.1 The payer of a message

`POST /assistant/messages` chooses the payer, in this order. The body's `calendarId` is the
calendar on the person's screen, as today.

| # | The caller and the screen | The payer | With no such calendar |
|---|---|---|---|
| 1 | A super-user, whatever the screen | nobody: the global key, always | |
| 2 | The screen's calendar is the person's (an accepted link) | that calendar | `403 assistant_off` when it does not have the assistant |
| 3 | No calendar on the screen, or one that is not the person's | the first calendar the person joined, among those that have the assistant: the earliest `acceptedAt` of their accepted links | `403 assistant_off` when they have none, a person with no calendar included |

Row 3 treats a calendar that is not the person's exactly as no calendar, as the route does
today: the answer neither confirms nor denies that such a calendar exists.

The payer's keys are then: its own key when it has one; the global key when its switch is on.
Section 6 says how the two are tried.

### 4.2 Where the payer is remembered

The conversation's item `META` (table `assistant`) gains `payerCalendarId`: the payer of the last
message, or `null` for the global key of a super-user. It is written with the message, in the
step's one write. It is the only new attribute of that table, and no key of the table changes: a
conversation stays its person's, one over all their calendars.

### 4.3 `continue`, `confirm` and the others

- **`POST /assistant/continue` and `POST …/confirm`** read `payerCalendarId` and use that
  calendar's keys **as they are now**: a key replaced since the message is the new one, a switch
  turned off is off.
- **When the payer can no longer be used** (the calendar no longer has the assistant, is being
  deleted, or the person's link to it is gone): `continue` ends the conversation and answers
  `403 assistant_off` (proposal P6). `confirm` makes the changes first, as it does today when
  Claude cannot be asked: the person pressed the button, the outcomes are saved and shown, and
  only the closing words are missing. The next `continue` then ends the conversation.
- **`GET` and `DELETE /assistant/conversation` and `…/decline`** ask Claude nothing and need no
  key. They answer as today, so a person can always read and end their conversation.
- **The language question** of a first message uses the same keys as the step that follows it.

### 4.4 The limits

The limits of a message, of a conversation and of the day stay per person
(`docs/CONVERSATIONAL_ARCHITECTURE.md` section 4.4), whoever pays. The 30 messages a day protect
whoever pays from one person's use, and an Administrator with an own key gets the same
protection. A calendar that wants more is a later change (proposal P4).

### 4.5 What a change of payer costs a conversation

Found in step ck0 (section 13.1, T2). Claude's answers are stored with their thinking, and sent
back at every step. When the next request goes under another Anthropic account, Anthropic
leaves out the thinking the first account produced: no error, nothing billed for it, and Claude
answers from the messages, the tools' results and its own earlier words alone. So:

- a conversation carried from one calendar's screen to another's, with different payers, and a
  step answered by the global key after the own key failed, both go on;
- the answer just after the change may be a little less sharp, for want of the reasoning. The
  conversation's text and every result are still there;
- nothing is removed from the stored conversation: back under the first account, its thinking is
  read again.

Each change of payer also misses the cache once (section 14).

---

## 5. Which calendars the assistant works on

"The assistant never touches a calendar without the assistant" (D6), and it may work on all the
others whatever key pays (D9). In code this is one more check in the place where every request
of Claude is already checked before any handler runs, `checkRequest` of
`backend/src/assistant/tools/run.ts`, and again at the confirmation.

| The person | The calendars their assistant reads and changes |
|---|---|
| A super-user | every calendar (D10) |
| Anyone else | their calendars that have the assistant |

- **How the core knows.** The person's calendars are read once per step through the person's
  own route (`calendarsOf`, the code of `GET /me`), whose answer gains `assistant` per calendar
  (section 8.2). No new read.
- **A request for a calendar without the assistant** is answered to Claude with a result of its
  own, in words: the assistant is not available for this calendar, nothing was read or changed,
  the person can use the calendar's pages. No handler of the calendar is called.
- **`list_my_calendars` names such a calendar**, with its role and a mark (proposal P2). Its
  name and identifier go to Anthropic; nothing it holds does. The alternative is to leave it out,
  and then Claude answers "you have no calendar of that name" about a calendar the person sees
  on their screen.
- **A proposal** made while a calendar had the assistant, and confirmed after it lost it: that
  change is `refused` with the error `assistant_off`, the others run on their own, as a calendar
  that is no longer the person's is refused today.
- **The instructions** gain two sentences on the mark. Their mark changes, which ends the
  conversations in progress at the deployment, and the evaluation gains requests for it.

---

## 6. When a key fails

### 6.1 Which failures move to the global key

| What Anthropic answered with the own key | Counts as | Moves to the global key (switch on) |
|---|---|---|
| 401 `authentication_error`: the key is malformed, revoked or expired | the key refused | yes |
| 403 `permission_error`: the key may not use the model | the key refused | yes |
| The parameter is missing or cannot be read, though the calendar says a key is set | the key refused | yes |
| A spending limit, in today's three shapes (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 6.1) | its spending limit | yes |
| 400 whose message says the credit balance is too low (proposal P5) | its spending limit | yes |
| 429 that is a rate limit | its rate limit | yes |
| A time-out, no connection, 529 `overloaded_error`, any 5xx | Anthropic is down | **no** |
| Any other 400: the request itself is wrong | our mistake | **no**: the global key would refuse it too |

The 403 and the credit balance are new readings; today both end as "unavailable". The credit
balance is the second place where the words of a message are read, after the limit an owner
sets: Anthropic gives neither a code. If Anthropic rewords it, the answer falls back to
"unavailable" and nothing moves to the global key, which is the safe failure.

### 6.2 How the two keys are tried

```mermaid
%%{init: {'theme': 'default'}}%%
flowchart TD
    subgraph KEYS["One request to Claude: which key"]
        START([a step, or the language question]) --> SUPER{super-user?}
        SUPER -- no --> OWN{payer has an own key?}
        OWN -- yes --> TRY[ask with the own key]
        TRY -- answered --> DONE([the answer])
        TRY -- "2 Anthropic down" --> DOWN([503, as today])
        TRY -- "1 key failed" --> SWITCH2{switch on?}
        SWITCH2 -- no --> DOWN
        SWITCH2 -- yes --> GLOBAL[ask with the global key]
        OWN -- no --> SWITCH1{switch on?}
        SWITCH1 -- yes --> GLOBAL
        SWITCH1 -- no --> OFF([403 assistant_off])
        SUPER -- yes --> GLOBAL
        GLOBAL --> END([the answer, or 503 as today])
    end
```

| # | What |
|---|---|
| 1 | A row of section 6.1 marked "yes" |
| 2 | A row marked "no" |

- **In the same request.** A failing key is refused in well under a second, so the second try
  fits. When what the function has left is less than Claude's 22 seconds plus the 2 for the
  write, the step is left to `continue`, exactly as after a slow language question today.
- **The person reads nothing about it.** The answer comes from the global key and looks the
  same. With the switch off, the person reads today's sentences: "not available at the moment"
  for a refused key or a rate limit, "has reached its spending limit" for a spending limit.
- **No hammering.** Today a function that saw "budget reached" answers the same for ten minutes
  without asking. That memory becomes one per key: a calendar's own key that reached its limit
  is skipped for ten minutes, and its messages go straight to the global key (switch on) or to
  the sentence (switch off). A refused own key is skipped the same way until the calendar's
  `setAt` changes, which a saved key does at once. A rate limit is not remembered: it passes in
  a minute.
- **The global key's own failures** are today's, unchanged, for every calendar that uses it.

### 6.3 How the Administrator learns of it (D11)

Nothing is written when a key fails: the function that talks with Claude can write nothing of
the calendar, and that stays so. Instead:

- **Settings checks the key** when the part "Assistant" is opened: one request to Anthropic's
  list of models with the own key. It shows "Anthropic accepts this key", "Anthropic refuses
  this key: replace it", or "could not be checked now".
- **Saving a key checks it first**; a refused key is not saved (`400 assistant_key_refused`).
- **What the check cannot see**: a spending limit, used-up credit or a rate limit. Listing the
  models is not a paid request, so Anthropic does not refuse it for money. The part says so in
  one line: "This checks that the key is accepted, not that the account has credit." Section 18,
  point Q5, offers a check that sees it, for a fraction of a cent.
- **The operator** sees every move to the global key in the log (section 14).
- **A spending limit reached, and a refused key, send a mail** (section 6.4), which covers what
  the check cannot see and reaches an Administrator who never opens Settings.

### 6.4 The mail of a failing key (D12)

**Who gets it, and when** (proposals P7, P8, P9 and P11).

| The key | The reason | The mail goes to | It says |
|---|---|---|---|
| A calendar's own key | its spending limit, or its credit used up | the calendar's Administrator, and each super-user | The calendar's name; that its own Anthropic key reached its spending limit or ran out of credit; whether the assistant goes on (below); that the limit is raised, or credit bought, at Anthropic |
| A calendar's own key | refused | the same | The calendar's name; that Anthropic refuses its own key (revoked, expired, or not allowed to use the model); whether the assistant goes on; that a new key is saved in the calendar's Settings |
| The global key | either | each super-user | That the platform's key reached its limit, or is refused, and that the assistant is stopped for every calendar that uses it |

- **Whether the assistant goes on** is one sentence, by the calendar's switch when the mail is
  written: on, "the assistant goes on answering with the platform's key meanwhile"; off, "the
  assistant does not answer in this calendar until then".
- **One mail per key, reason and local day**, while it lasts: a limit that lasts a week is seven
  mails, and none once the key answers again. A rate limit sends none.
- Each recipient reads it in their own language, as every mail. It holds no person's name and
  nothing of a conversation, and never the key or its last characters. The addresses are read
  in Cognito by the mailer: no event carries one, as the rule "mail only to oneself" asks of
  every kind.
- An Administrator who has not accepted their invitation gets none: the super-users do.
- At a mail stage other than `on` there is no mailer and no `keyAlert`: no mail, and the log
  line of section 14 is what is left.

**How it is sent, at once** (proposal P10). The function that sees the failure is `assistant`,
the one that reads free text, or `confirmProposal`. `docs/ARCHITECTURE.md` section 7.1 says of
`assistant` that it can never start the mailer, and IAM cannot hold a function to one kind of
mail: a right to start the mailer is a right to start any of its kinds. So a small function
stands between the two.

```mermaid
%%{init: {'theme': 'default'}}%%
flowchart LR
    subgraph ALERT["The mail of a failing key"]
        A["assistant, confirmProposal<br/>a key failed"] -- "1 start" --> K["keyAlert<br/>no route"]
        K -- "2 start" --> M[mailer<br/>kind key_alert]
        M -- "3 mark" --> T[(table mail)]
        M -- "4 send" --> S[SES]
    end
```

| # | What |
|---|---|
| 1 | The function that asked Claude starts `keyAlert`, without waiting for it, with the calendar's identifier (none for the global key) and the reason: `spend_limit` or `refused`. Nothing else: no person, no text. Once per key and reason in ten minutes for each container, by the memory of section 6.2. A start that fails is a warning in the log and never fails the person's request |
| 2 | `keyAlert` checks that the event is exactly that (a calendar's identifier or none, one of the two reasons) and starts the mailer with the kind `key_alert`. It reads no table and no account, and it can start nothing but the mailer |
| 3 | The mailer takes the mark of that key, reason and day in the table `mail`, one conditional `PutItem`, as for the daily mail: a second start the same day finds the mark and sends nothing |
| 4 | The mailer reads the calendar (its name, its switch, its Administrator) and the addresses, and sends. A calendar that is gone or being deleted gets none |

So the mail leaves in the seconds after the first refusal. **What `assistant` can now cause, at
the worst, is this one mail**, about a calendar that exists, to that calendar's Administrator
and the super-users, once a day: not a calendar's file, not an invitation, not a deletion's
mail. That is the price of "at once", and the reason for the function in between.

---

## 7. A calendar's own key

| Point | Design |
|---|---|
| What is typed | An Anthropic API key: it starts with `sk-ant-`, 20 to 300 characters, letters, digits, `-` and `_`. Anything else is `400 invalid_request` before Anthropic is asked. The rule lives in `shared/`, so the page refuses it too |
| Who types it | The calendar's Administrator or a super-user (the brief), through the gate, as every Administrator's route |
| Where it is kept | Parameter Store, a `SecureString` named `/<stack>/calendar-anthropic-keys/<calendarId>`, encrypted with the account's default key for Parameter Store, as the global key is. Free: a standard parameter costs nothing |
| What the table keeps | On the calendar's item: `assistantKey`, a map `{ endsWith, setAt, setBy, responsibleAt }`. `endsWith` is the key's last four characters, all the page ever shows of it. `responsibleAt` is the instant the box of D8 was ticked, by `setBy` |
| Shown again | Never (D3). No route answers a key, whole or in part, beyond `endsWith` |
| Replace | The same route as the first save: the parameter is overwritten, `assistantKey` rewritten. The box is ticked again |
| Remove | `assistantKey` is removed from the item first, then the parameter is deleted |
| In memory | A function that asks Claude keeps a calendar's key ten minutes, as the global one, and reads it again at once when the item's `setAt` is not the one it holds |
| In a log | Never: not the key, not `endsWith`, not the body of the route that saves it |
| When the calendar is deleted | The eraser deletes the parameter, before the calendar's own item |

**The order of the two writes** keeps the item honest. Saving: Anthropic is asked, then the
parameter is put, then the item is updated. Removing: the item first, then the parameter. So the
item never names a key that is not there. What a failure half-way can leave is a parameter
nobody reads (after a failed removal) or the old `endsWith` beside a new key (after a failed
save): the person sees the failure and repeats, and the eraser deletes the parameter in any
case.

**Why Parameter Store and not the table** (D2). The table `calendar` is read by every function
of the API; a key in it would be readable by all of them, the `read` function included, whose
row of `docs/ARCHITECTURE.md` section 7.1 says it can never read the key. In Parameter Store
only the functions named in section 10 reach it.

---

## 8. The API

### 8.1 New routes

All under `/calendars/{calendarId}`, through the gate, as the calendar's other routes. A User
gets `403 forbidden`; a person who is nothing on the calendar `404 calendar_not_found`.

| Method & path | Who | Body | Success | Errors (besides 400, 401, 403, 404, 500) |
|---|---|---|---|---|
| `GET …/assistant` | Administrator, super-user | none | `200` `CalendarAssistant` | none |
| `PUT …/assistant/key` | Administrator, super-user | `{ "key", "responsible": true }`; `responsible` any other value is `400 invalid_request` | `200` `CalendarAssistant` | 400 `assistant_key_refused` (Anthropic refuses the key: nothing saved) · 503 `assistant_unavailable` (Anthropic could not be asked: nothing saved) |
| `DELETE …/assistant/key` | Administrator, super-user | none | `200` `CalendarAssistant`, also when there was none | none |
| `POST …/assistant/key/check` | Administrator, super-user | none | `200` `{ "state" }`: `accepted`, `refused`, `unknown` (Anthropic could not be asked) or `none` (no key is set) | none |
| `PUT …/assistant/global-key` | **super-user alone**; the Administrator gets `403 forbidden` | `{ "allowed": true \| false }` | `200` `CalendarAssistant` | none |

```
CalendarAssistant: {
  calendarId,
  globalKeyAllowed,                  // the switch
  ownKey: null | { endsWith, setAt },
  available                          // has the assistant: ownKey !== null || globalKeyAllowed
}
```

### 8.2 Changed answers

| Answer | Change |
|---|---|
| `MyCalendar`, each calendar of `GET /me` | gains `assistant: boolean`, whether the calendar has the assistant, and `assistantOwnKey: boolean`, whether it has a key of its own: a yes or a no, never the key or its last characters. A User learns it because the panel's line tells them whose Anthropic account processes their conversation (section 12), which they have a right to know |
| `PersonResponse`, the answer of `GET /me` | gains `assistantPayer`, the calendar that pays a message sent with no calendar on the screen (section 4.1, row 3), or `null` when none of the person's calendars has the assistant and for a super-user. The page hides the panel outside a calendar when it is `null`, and words the panel's line there by that calendar's `assistantOwnKey` |
| `CalendarSummary`, each calendar of `GET /calendars` and the `201` of `POST /calendars` | gains `assistant: { ownKey: boolean, globalKeyAllowed: boolean }`, from which the super-user's list says "own key", "global" or "off" (D7) |
| `POST /assistant/messages`, `POST /assistant/continue` | may answer `403 assistant_off` (section 4) |
| A proposal's `actions[].error` | may be `assistant_off` (section 5) |

### 8.3 New error codes

Both start in `shared/src/api.ts`, as the project's rule asks.

| Code | Status | When | What the person reads |
|---|---|---|---|
| `assistant_off` | 403 | The calendar that would pay does not have the assistant, or the person has no calendar that has it | The panel is hidden where this would be answered, so it is read only after a change made meanwhile: "The assistant is not available for this calendar." |
| `assistant_key_refused` | 400 | `PUT …/assistant/key`: Anthropic refuses the key typed | "Anthropic does not accept this key. Check that you copied all of it." |

---

## 9. Data

**Table `calendar`, the calendar's item** (`CALENDARS` / `<calendarId>`) gains two attributes.
No key and no other item changes.

| Attribute | Value | Absent means |
|---|---|---|
| `globalKeyAllowed` | boolean, the switch | **on**. So the calendars that exist at the release need no migration (D4), as a type without `capacity` reads as 1. `createCalendar` writes `false` on every new calendar |
| `assistantKey` | `{ endsWith, setAt, setBy: { id, role }, responsibleAt }` | no own key |

Both are written with one `Update` under the condition that the calendar is `active`, as its
privacy notice is. `calendarDb.ts` gains `setGlobalKeyAllowed`, `setAssistantKey` and
`removeAssistantKey`; `readCalendar` and `listCalendars` answer the two attributes.

**Table `assistant`, `META`** gains `payerCalendarId` (section 4.2).

**Table `mail`, a new item**, the mark of the mail of a failing key (section 6.4): `PK`
`KEYALERT#<calendarId>` or `KEYALERT#GLOBAL`, `SK` `<local date>#<reason>`, `sentAt`,
`expiresAt` (400 days, as the daily mark). The eraser deletes a deleted calendar's.

**Parameter Store** gains one `SecureString` per calendar that has an own key,
`/<stack>/calendar-anthropic-keys/<calendarId>`. The path is not under the global key's name, so
that a statement on the one can never reach the other.

**The local seed** writes its two calendars with the switch on, so every journey of today finds
the assistant where it was.

---

## 10. Permissions

### 10.1 The written exception to "no wildcard"

A calendar is data, not a resource of the template: its parameter's name is not known when the
template is written. So the statements that reach the calendars' keys name the path, with a
wildcard for its last part alone:

```
arn:…:ssm:<region>:<account>:parameter/<stack>/calendar-anthropic-keys/*
```

This is the one exception the root `CLAUDE.md` will name (D2): **the resource of an `ssm`
statement on a calendar's key may end in `/calendar-anthropic-keys/*`; every action is still
named, and no other resource of the template holds a wildcard.** The test that keeps the rule,
`backend/tests/unit/lint/iam.test.ts`, allows exactly this ARN for the four `ssm` actions below
and shows any other wildcard refused, as it did for the mailer while it had its exception.

It is the same limit `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12.1 states for the table
("What is not a control"): IAM cannot tell one calendar from another, so that a function reads
the key of the right calendar is the code's, and the tests'.

### 10.2 Who holds what

| Function | Gains | Why | Still can never |
|---|---|---|---|
| `assistant` | `ssm:GetParameter` on the path | to ask Claude with the payer's key | write or delete a key; write the calendar |
| `confirmProposal` | `ssm:GetParameter` on the path | the closing words after a confirmation | write or delete a key |
| `assistantKey` (new) | `CalendarReadPolicy` (the gate), `CalendarWritePolicy` (the item's `assistantKey`), `ssm:PutParameter`, `ssm:DeleteParameter` and `ssm:GetParameter` on the path | the three routes of the key: save, remove, check | **read the global key**; touch the tables `assistant` and `mail`; read, create or end an account; start a function |
| `calendarWrite` | nothing: it holds `CalendarWritePolicy` already | `PUT …/assistant/global-key`, the switch, a write inside one calendar | read any key |
| `read` | nothing | `GET …/assistant`, which reads the calendar's item | read any key: `endsWith` is all it answers |
| the eraser | `ssm:DeleteParameter` on the path | a deleted calendar's key goes with it | read a key |
| `assistant`, `confirmProposal` | at the mail stage `on`, `lambda:InvokeFunction` on `keyAlert` alone | to start the mail of a failing key | **`assistant` still cannot start the mailer**; what it can cause is the one mail of section 6.4 |
| `keyAlert` (new, no route) | at the mail stage `on`, `lambda:InvokeFunction` on the mailer alone | it turns a failing key into the one kind `key_alert` | read or write any table, read an account or a key, send a mail itself; nothing but `assistant` and `confirmProposal` can start it |
| the mailer | nothing: it already puts items in the table `mail`, reads the calendar, the accounts and the group `superuser`, and sends | the kind `key_alert` | |

**Why a function of its own for the key.** `docs/ARCHITECTURE.md` section 7.1 draws the
functions by what an error could damage. The three routes of the key are the only ones that
hold a key a person typed and may write one: in `calendarWrite` they would give eighteen routes
the right to overwrite any calendar's key, and in `assistant` they would give the function that
reads free text the right to write the calendar. Alone, an error in them reaches the calendars'
keys and the calendar's item, and nothing else. `assistantKey` also calls Anthropic (the check),
through `backend/src/lib/anthropic.ts`, which stays the only file that imports the SDK.

**`ssm:PutParameter` and `ssm:DeleteParameter` need no `kms` right** with the account's default
key, as `ssm:GetParameter` needed none: tried (section 13.1, T1).

**What the code alone guarantees**: that `PUT …/assistant/global-key` is a super-user's (the
handler, after the gate); that `assistant` reads the payer's key and no other calendar's
(`backend/src/lib/anthropic.ts` is given a calendar by the core, never by a request's body).

---

## 11. The pages

**Pictures first** (D7): the plan's first step draws the three places below, in both languages
and at both widths, for the Product Owner's yes before any view is built.

| Place | What it shows |
|---|---|
| Settings, a new part "Assistant", for the Administrator and a super-user | **The key.** With none: one field (typed hidden, like a password), the box "I am responsible for this Anthropic account…" (section 12), Save. With one: "A key is set, ending in …abcd, since 3 December 2026", the result of the check (section 6.3), Replace, Remove (which asks once). **The switch.** "May use the platform's key: yes / no". A super-user changes it; the Administrator reads it, with the line "Only the platform's operator can change this". **What it means**, one sentence under both, for the state of section 3.2 the calendar is in: for instance "The assistant is not available in this calendar: save a key, or ask the operator." |
| All calendars, the super-user's list | a column "Assistant": "own key", "own key, then global", "global", "off" |
| The assistant's panel | hidden on the screens of a calendar without the assistant; on the Calendars screen, hidden when none of the person's calendars has it. A super-user always sees it. The line under its heading says whose account processes the conversation (section 12) |

The page knows from `GET /me`, which it already loads: `assistant` and `assistantOwnKey` per calendar, and `assistantPayer`. The panel's line names the Administrator's account when the calendar that pays has a key of its own, also while that key fails and the platform's answers in its place: the page cannot know of a failure, and the mail of section 6.4 tells the Administrator. After a key is saved or removed, or the switch changed, the page reads `GET /me` again (a super-user's page, `GET /calendars`), so that the panel follows at once. New in the
services layer: an `AssistantSettingsService` for the five routes. The words are in the page's
texts, in both languages. `docs/FRONTEND_SERVICES.md` and `docs/FRONTEND_ARCHITECTURE.md` get
them when they are built.

---

## 12. Privacy

Not legal advice: the lawyer reads this section (D8).

**What changes.** Today every conversation goes to Anthropic under one account, the operator's,
whose terms the operator checked (`docs/CONVERSATIONAL_ARCHITECTURE.md` section 10.2: no
training, no retention by default). With own keys, a conversation goes under the account of the
payer's Administrator, **whose terms the operator has not seen and cannot see**: how long that
account keeps requests, and whether it shares them with Anthropic to improve models, are
settings of that account.

**And, by D9, not only that calendar's data.** With calendar A on the screen and A's key
paying, a person who also uses calendar B may ask about B, and what the assistant reads there
(for B's Administrator: its people's names, appointments and notes) is sent under A's account.
A conversation carried from one screen to the next sends what was read before to the next
payer's account. Anthropic does not show an account's owner the requests made with their key,
so A's Administrator reads nothing of B. But B's data is then processed under terms that
neither B's Administrator nor the operator chose.

**What the design does about it:**

| Measure | What |
|---|---|
| The box (D8) | Saving or replacing a key needs the box ticked: "This key belongs to an Anthropic account I answer for. I have read its data terms. Conversations of the people of this calendar, which can include what they read in their other calendars, are sent to Anthropic under this account." The instant and the person are stored (`responsibleAt`, `setBy`) |
| The panel | The line under its heading follows the payer of the screen: "This conversation is processed by Anthropic's Claude" as today, and for a calendar with an own key "…, under the Anthropic account of this calendar's Administrator" |
| The privacy notice | Its paragraph on the assistant gains: that a calendar's Administrator may use their own Anthropic account, that the conversation is then sent under it, and that this may include what the person reads in their other calendars |
| `docs/GDPR_REGISTER.md` | Section 4, the calendar's page: whether the calendar uses an own Anthropic account, since when, and that its Administrator holds that contract with Anthropic. Section 5: Anthropic as a supplier of the Administrator in that case, not of the operator. The case of data of one calendar under another's account, marked **(lawyer)** |
| A way out | Unchanged: a person who does not write to the assistant sends nothing, and everything stays in the pages |

**What stays open for the lawyer**: who is the controller and who the processor when A's account
processes B's data; whether the box is enough for it; whether B's Administrator must be told or
asked. If the answer is no, the stricter rule of section 16 is the way back, and it is a change
of sections 4 and 5 alone.

---

## 13. Local development and testing

Everything is testable locally, with no AWS account, as the project asks.

| Piece | Design |
|---|---|
| Parameter Store | The local stack has none today: it takes the global key from `ANTHROPIC_API_KEY`. A stand-in joins the Docker stack, `backend/docker/fake-parameters.mjs`, as the fake mail stands in for SES: a few lines of Node that answer `GetParameter`, `PutParameter` and `DeleteParameter` from memory. `backend/src/lib/parameters.ts` takes its address from `SSM_ENDPOINT`, empty in the cloud |
| The fake Claude | Answers by the key it is called with: a key ending in a known word is refused (401), over its spending limit, out of credit, or over its rate limit; any other is accepted. It also answers the list of models. The global key of the local stack stays the placeholder of today |
| The back end's journeys | A calendar with no key and the switch off (the three refusals: the route, the tool, the confirmation); an own key that answers; each failure of section 6.1 with the switch on (the global key answers) and off (the sentence); Anthropic down with the switch on (no second try); the key saved, replaced, removed, checked; the switch by a super-user and refused to the Administrator; a deleted calendar's parameter gone; `two-administrators.test.ts` gains the five routes by itself, since it reads the routes from the template |
| Unit tests | `anthropic.ts`: the choice of the key, each row of section 6.1, the memory per key. The handlers by link: none, pending, `user`, `admin`, a super-user. `iam.test.ts`: the exception and nothing wider |
| The mail of a failing key | Journeys in `mail.test.ts`, with the fake mail and `local:lambda`, which serves `keyAlert` as it serves the mailer: an own key over its limit, one mail to the Administrator and one to the super-user, at once, in each one's language, with the right sentence for the switch on and off; the same for a refused key, with its own words; a second message the same day sends nothing; the global key failing mails the super-user alone; a rate limit mails nobody. Unit tests of the start, of `keyAlert` (an event of any other shape starts nothing) and of the new kind |
| The walk | The part "Assistant" in both roles, the panel hidden and shown, the super-user's column |
| The smoke test | A throw-away calendar: its key saved (a fake one, refused: the `400`), the switch on and off |
| The evaluation with the real model | Gains the requests of the mark of section 5; its paid run at the release, its cost said first |

### 13.1 The facts: what was read, what was tried, what is still owed

Step ck0 of `docs/CALENDAR_KEYS_PLAN.md`, on 2026-12-03, in part: the Product Owner has one
Anthropic key, so the trials that need a second account, an account with no credit and a revoked
key are put off, and so is the stack in AWS. **By the Product Owner's word they do not block the
release**: they are made when the keys exist, before it or after. What each could still change
is said in the last column, and what the release itself shows of them under the table.

| # | What | Found on 2026-12-03 | Still owed, and what it could change |
|---|---|---|---|
| T1 | `ssm:PutParameter` and `ssm:DeleteParameter` on a `SecureString` with the default key need no `kms` statement in the role | **Tried and it holds**, in a stack of its own in `eu-north-1`, made and deleted in the trial: a function whose role held `ssm:PutParameter`, `ssm:GetParameter` and `ssm:DeleteParameter` on `parameter/<stack>/calendar-anthropic-keys/*` and nothing else put a `SecureString`, overwrote it, read it decrypted and deleted it. **The same role was refused** (`AccessDeniedException`) a put and a read of `/<stack>/anthropic-api-key`, the global key's name, and a put under `/<stack>/calendar-anthropic-keys-other/`, a path that only starts alike: the wildcard of section 10.1 reaches the calendars' keys and nothing beside them | Nothing |
| T2 | A conversation begun under one Anthropic account is accepted under another | **Read, and it settles the point**: Anthropic's "Preserved thinking", "Accounts and cloud platforms": the thinking blocks of `claude-sonnet-5-5` "work only in the account that produced them or a linked one. In any other account, the API drops them, with no error"; an account is an organisation. So the request succeeds, and Claude answers without the reasoning it made under the other account (section 4.5) | To be seen once with two accounts. Nothing of the design depends on it any more |
| T3 | Used-up credit: the status, type and message Anthropic answers | **Read only**: the message "Your credit balance is too low to access the Anthropic API…" ("API credits"); its status and type are not stated | The trial with an account without credit. Until then P5 is built on the message's first words, and a shape that differs ends as "unavailable": no move to the global key and no mail, the safe failure |
| T4 | Listing the models: a refused key answers 401, an accepted one 200, and the request is not billed | **Tried**, with the SDK `@anthropic-ai/sdk` 1.12.0. A key that never existed and **a key that was made and then deleted in the Console**: both 401 `authentication_error`, "invalid x-api-key", for the list of models and for a message alike, so the two cannot be told apart, and need not be. **An accepted key: 200.** The answer of the list carries no token count; that it is not billed is Anthropic's word, not seen in an invoice | An account without credit: whether the list of models still answers 200 there, which is what Q5 turns on |
| T5 | A revoked key; a key that may not use the model | **Tried**: a revoked key answers 401, as T4, so the first row of section 6.1 holds. A key that may not use the model (403) was not tried | The 403 row of section 6.1 follows what is seen |
| T6 | Parameter Store's limits | **Read**, "AWS Systems Manager endpoints and quotas": 10 000 standard parameters an account and Region; 40 reads a second, 3 puts and 3 deletes a second, at the default throughput, which is free. Far above what ten or a hundred calendars ask | Nothing |

**What a release without the trials rests on.**

- **T3 stays unseen until an account runs out of credit.** If Anthropic's answer is not the one
  read, that calendar's assistant says "not available", the global key does not step in and no
  mail leaves, until the code is corrected on what the log shows. Nothing else is affected.
- **T4 and T5**: the check in Settings is the free one (Q5 as agreed). It tells an accepted
  key from a revoked one, which the trials showed.

**Also seen**, with one account's two keys, in a conversation of the application's shape (the
instructions with their cache mark, a tool, four steps, the key changed at every step): each
step was accepted, and the second key read from the cache what the first had written. The
cache is the organisation's, not the key's. No answer carried a thinking block at the effort
`low`, so this says nothing of T2.

---

## 14. Cost and observability

**Cost.** AWS: nothing new that costs. Standard parameters are free, the new function runs a few
times a month, no table is added. Anthropic: the operator pays for the calendars with the switch
on and no working own key, and for super-users; each Administrator with an own key pays their
own. A change of payer inside a conversation misses Anthropic's cache once (the cache is an
account's), which costs the new payer one uncached step, about a cent.

**The log.** A step's line gains, with no text and no key: `payer` (the payer's `calendarId`, or
`global` for a super-user), `key` (`own` or `global`, the key that answered) and, when the own
key failed, `ownKeyFailure` (`refused`, `spend_limit`, `rate_limit`), and `alert` (`started`, `failed`) when the mail of section 6.4 was asked for. `keyAlert` writes one line a run, the calendar's identifier and the reason; the mailer's line of a `key_alert` says how many mails went, or that the day's mark was there, never to whom. A calendar's identifier is
no personal text. The operator finds every calendar that lives on the global key with a broken
own key by one query on `ownKeyFailure`. The key routes log `userId`, `calendarId`, the role and
the outcome, never the body.

---

## 15. What changes in the existing documents and rules

Nothing is changed by this document. The plan's steps change, as each part is built:

| Document | Change |
|---|---|
| Root `CLAUDE.md`, "Hard rules from the design" | The IAM rule gains its one exception (section 10.1). Nothing else: the rule on logs already covers a key |
| `backend/CLAUDE.md` | `anthropic.ts` (the key chosen per request, the check), `parameters.ts` (put, delete, `SSM_ENDPOINT`), `calendarDb.ts` (the three functions), the new handlers, the fake Parameter Store |
| `docs/ARCHITECTURE.md` | Section 4: the five routes, "The assistant's routes" (the payer, `assistant_off`), the answers of `GET /me` and `GET /calendars`. Section 5.3: the two attributes. Section 5.4: `payerCalendarId`. Section 5.5: the mark. Section 7.1: the row "One secret" becomes "The keys" (the global one and each calendar's), the rows of `assistant`, `confirmProposal`, `calendarWrite`, `read`, the mailer and the eraser, the new functions `assistantKey` and `keyAlert`, the exception. Section 7.2: a calendar's key leaking; an Administrator's key paying for others. Section 7.3: section 12 of this document as a residual risk. Section 8: the fake Parameter Store. Section 10: who pays Anthropic |
| `docs/EMAIL_ARCHITECTURE.md` | The kind `key_alert`: who gets it, its texts, its mark, the function `keyAlert` |
| `docs/CONVERSATIONAL_ARCHITECTURE.md` | Sections 6 and 6.1 (the new code, the two new readings of a failure), 7.2 (the key of a request), 9, 10.1, 10.2, 11.2 and 11.3, 12.1, 14, and the instructions' two sentences (7.3) with the evaluation's requests (12.3) |
| `docs/MULTI_CALENDAR_ARCHITECTURE.md` | Sections 7.1 (a new calendar starts without the assistant), 7.2 (the eraser deletes the key), 11.1, 12.2 and 13 |
| `docs/FRONTEND_SERVICES.md`, `docs/FRONTEND_ARCHITECTURE.md` | The new service; the part of Settings, the list's column, the panel's visibility and its line |
| `docs/FRONTEND_WALK.md`, `docs/journeys/` | The new checks; a page per new `describe` block |
| `docs/GDPR_ANALYSIS.md`, `docs/GDPR_REGISTER.md` | Section 12 of this document |
| `docs/COMMANDS.md`, `docs/RUNBOOK.md`, `README.md` | The local stand-in; the release's steps and record; what the operator tells an Administrator who asks for the switch |
| `docs/FOLDER_STRUCTURE.md` | The new files |
| `eslint.config.js` | `FUNCTION_ROUTES` (the five routes), `GATED_HANDLERS` (the five handlers) |

---

## 16. Alternatives considered

| Alternative | Why not |
|---|---|
| **The stricter rule for D9**: a calendar's data goes to Anthropic only under a key that calendar accepted. Under A's own key the assistant works on A alone; a change of payer starts a new conversation | Advised by this document's author and not chosen: it costs "one conversation over all calendars". It removes the open question of section 12, and stays the way back if the lawyer asks for it |
| The key in the table `calendar`, encrypted by the application | Every function that reads the table could read it; a key of our own to keep and rotate. Parameter Store does both for nothing |
| Secrets Manager | 0.40 USD a key and month, against a target of about 0 € for AWS |
| A failure written on the calendar, shown without asking Anthropic (D11's second answer) | Needs a write right on the calendar for the function that reads free text, the one right that function must not hold |
| For D12: `assistant` starts the mailer itself | It would end the guarantee that the function which reads free text cannot start the mailer: IAM cannot hold a function to one kind of mail |
| For D12: a note in the table `assistant`, picked up by the hourly timer of the daily mail | Proposed first, since it needs no new function and no new right for `assistant`; not chosen: the mail would leave within the hour, and the Product Owner wants it at once |
| For D12: an alarm of CloudWatch on the log | It reaches the operator, not a calendar's Administrator |
| The payer fixed for a whole conversation | Simpler to reason about, but a person who moves to another calendar's screen would go on spending the first calendar's key for up to a day |
| The key chosen by the calendar a tool names, not by the screen | One answer of Claude can name several calendars; a request to Claude has one key |
| One role per calendar, so that IAM tells the keys apart | Roles made at run time, for calendars that are data: the reason the table is not split either (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12.1) |

---

## 17. Outline for the implementation plan

The plan is `docs/CALENDAR_KEYS_PLAN.md`, which governs the order of work. The outline it was
written from:

1. **The facts**: T1 to T6, in a small stack of its own and with a throw-away Anthropic key. The design is corrected on what is found.
2. **The pictures** of section 11, for the Product Owner's yes.
3. **The contract** in `shared/`: the two codes, the key's rule, the bodies and answers.
4. **The data and the switch**: the two attributes, `GET …/assistant`, the switch's route, the answers of `GET /me` and `GET /calendars`, a new calendar written with off.
5. **The key**: the fake Parameter Store, `assistantKey` with its three routes and its role, the exception in the lint test and the root `CLAUDE.md`, the eraser.
6. **The payer**: `anthropic.ts` and the core, `payerCalendarId`, the fallback, `assistant_off`, the log.
7. **The mail of a failing key**: the function `keyAlert`, its start, the mailer's new kind, its texts.
8. **The reach**: the check of every request, `list_my_calendars`, the instructions, the confirmation.
9. **The pages**: the service, the part of Settings, the list's column, the panel.
10. **Privacy**: the texts, the notice, the register; the lawyer's reading.
11. **The release**: the smoke test, the evaluation's paid run, the walk, the deploy, the record.

---

## 18. What you have to decide and do

**Decided at the review (2026-12-03): the Product Owner agreed with every proposal below.** Q5
is looked at again once T3 and T4 are tried; Q6 on the pictures.

| # | Question | Agreed |
|---|---|---|
| Q1 | A calendar without the assistant: named to Claude with a mark, or left out? (P2) | Named with a mark |
| Q2 | A super-user who saves a key for a calendar: the same box? (P3) | Yes |
| Q3 | Used-up credit moves to the global key as a spending limit does? (P5) | Yes: it is what will happen most often to a small account |
| Q4 | `continue` whose payer is gone ends the conversation? (P6) | Yes |
| Q5 | The check of D11 sees a refused key and no spending limit. Should it instead ask Claude for one word with the cheapest model, which sees both and costs the Administrator a fraction of a cent each time Settings is opened? | Keep the free check for now; decide after T3 and T4 show what each sees |
| Q6 | The words: "May use the platform's key", "own key", the box's sentence, in both languages | As written here; the pictures of step 2 show them in place |

**Decided, for the mail of a failing key (D12), on 2026-12-03:**

| # | Question | Decided |
|---|---|---|
| Q7 | The global key too, to the super-users alone? (P7) | Yes, as proposed |
| Q8 | What sends a mail? (P8) | **Changed by the Product Owner:** a spending limit, used-up credit and a refused key. A rate limit sends none |
| Q9 | One mail per key and day while it lasts? (P9) | Yes; per key, reason and day, since there are two reasons |
| Q10 | When does it leave? (P10) | **Changed by the Product Owner: at once**, through the function `keyAlert` |
| Q11 | A mail also when the global key stepped in and nobody noticed? (P11) | Yes, as proposed |

**To do, as operator:**

- Give the lawyer section 12, with the question of data of one calendar under another
  Administrator's Anthropic account.
- For T1 to T6: a throw-away Anthropic account with a little credit, to see what a used-up
  balance answers.
- At the release: decide, calendar by calendar, whether the switch stays on (it is on for all
  that exist). Each new calendar starts without the assistant until you turn it on or its
  Administrator saves a key.
- Tell the Administrators what a key is and where to get one: a paragraph for
  `docs/RUNBOOK.md`.
