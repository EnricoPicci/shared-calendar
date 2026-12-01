# GDPR analysis

What the shared calendars must do, and what must be done around them, to comply with the GDPR
(Regulation (EU) 2016/679). Written from the brief `prompts/19-gdpr/gdpr-g01-the-problem.md`
and from the application as it stands in `docs/ARCHITECTURE.md`,
`docs/MULTI_CALENDAR_ARCHITECTURE.md`, `docs/EMAIL_ARCHITECTURE.md`,
`docs/CONVERSATIONAL_ARCHITECTURE.md`, `docs/MULTILANGUAGE_ARCHITECTURE.md` and the templates.

| | |
|---|---|
| Version | v9, 2026-12-01 |
| Status | An analysis with the Product Owner's decisions (section 9). The four changes to the application (section 6) are built, in the steps y1 to y4 of `docs/GDPR_PLAN.md`, and not yet released; of the four things outside it (section 8), the notice's text, the register and the breach page are written and wait for the lawyer's reading, the contract is owed before the first Administrator who is not the operator |
| Not legal advice | A consultant's reading of the law applied to the code. The points marked **(lawyer)** are confirmed by a privacy lawyer before real customers' data is entered |

| Version | Date | What changed |
|---|---|---|
| v1 to v3 | 2026-11-26, 2026-11-27 | The first analyses, on one calendar, with and without health practices |
| v4 | 2026-12-01 | The Product Owner's decision: simple shared calendars, nothing specific to health, the simplest approach that complies. Four changes to the application, four documents outside it |
| v5 | 2026-12-01 | The retention period confirmed at 24 months. No sentence about health practices in the contract |
| v6 | 2026-12-01 | **Read again on the application of `v4.1.0`**: several calendars, the super-user, one account per person, two languages. Much of what was missing is built: a person types and corrects their own details, leaves a calendar, loses the account with the last calendar; a calendar is deleted whole; no name is stored in a table. The four changes stay, each smaller; the notice becomes one text of the platform, in two languages (G1) |
| v7 | 2026-12-01 | The three points v6 left open, decided: one notice of the platform, and a calendar may add its own (G1); 24 months as one value for the platform; the appointments of a person who left wait for the 24 months like the others, so removing and leaving change nothing (G2) |
| v8 | 2026-12-01 | A calendar's own notice is a text typed in the application, not a web address (G1; `docs/GDPR_PLAN.md` decision P1) |
| v9 | 2026-12-01 | `docs/GDPR_PLAN.md` step y5. Section 4 says how long each thing is kept as built: appointments 24 months, calendar events 60 days, Hello World messages a week. Section 8: O2, O3 and O4 point at what was written (the notice's texts, `docs/GDPR_REGISTER.md`, `docs/RUNBOOK.md` section 8), and section 8.1 is new: what the lawyer is asked, as a list to send |

---

## 1. In short

Shared calendars: a business publishes its hours, the people it invited book. The application
holds **ordinary personal data**: an e-mail address, a first and last name, perhaps a postal
address, a language, who booked what and when, a free note.

For data of this kind the GDPR asks for little, and the application already gives most of it
(section 5). What is missing:

| | In the application | Why |
|---|---|---|
| G1 | **A privacy notice**, in English and Italian, linked from every screen and from the two invitation mails; a calendar may add a notice of its own | People must be told who holds their data and why |
| G2 | **Appointments are deleted** 24 months after their day | Data may not be kept for ever |
| G3 | **The Hello World messages expire** after one week | The same |
| G4 | **The postal address is optional** | Only what is needed may be asked |

| | Outside the application | |
|---|---|---|
| O1 | **A contract** between you and each Administrator | You handle their people's data for them |
| O2 | **The notice's text** | Yours to write, once, in two languages |
| O3 | **A register of processing**: one page for you, one per Administrator | The law asks for it |
| O4 | **A page on what to do in a data breach** | 72 hours is short when nothing is written |

That is the whole of it. Section 7 lists what is good to have and not required.

**What the simple approach rests on.** It fits calendars of ordinary data. Nothing in the
application or in the contract has to say what a business may not be: the contract lists the
kinds of data the calendars hold, which article 28 asks of every such contract, and each
Administrator answers for what they do with their calendar. You choose them: only the
super-user creates a calendar. If you knowingly gave a calendar to a business whose
appointments are sensitive in themselves (a medical practice is the usual example), this
analysis would no longer be enough for that calendar, and that would be the moment to look
again.

---

## 2. The case

| Question | Answer | What follows |
|---|---|---|
| What it is | Simple shared calendars, nothing specific to health; people write what they want in the note | Ordinary personal data |
| Who runs it | You, as operator and super-user, create the calendars; each has one Administrator, who invites people | Section 3 |
| People under 18 | Possible | Section 7 |
| Where | Italy assumed (the brief names the fiscal code): the Garante per la protezione dei dati personali, and the Codice Privacy (d.lgs. 196/2003 as amended by d.lgs. 101/2018) beside the GDPR | |
| Marketing mails | None | If that changes: a consent of its own, and an unsubscribe |

---

## 3. Who is who

The application has one kind of account, a person, who may be in several calendars
(`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 1). That shapes the roles:

| What | Who answers for it (the *controller*) | The other's part |
|---|---|---|
| **The account**: the e-mail address, the three details, the language, the sign-in. It belongs to no calendar, and no Administrator may learn where else a person is | **You**, the operator of the platform | |
| **A calendar**: its people, their appointments and notes, the mails about them | **Its Administrator**, the business | You are its *processor*: you handle the data for it, under the contract of article 28 (O1) |

Your suppliers, the *sub-processors*: Amazon Web Services for everything; Anthropic for the
assistant.

**The legal ground** is the contract: with you, the use of the platform; with the
Administrator, the appointments (article 6(1)(b)). **No consent is needed, and none is
asked**: no tick box, no "I accept". Accepting an invitation is joining a calendar, not a
consent in the GDPR's sense, and stays as it is.

This split is the simple one, and it lets **one notice, yours, cover everything** (G1). A
lawyer confirms it with the contract **(lawyer)**.

---

## 4. What the application holds

| Data | Where | Kept | Who can read it | Leaves the EU? |
|---|---|---|---|---|
| E-mail address, first name, last name, postal address, language | Cognito, the pool of people, `eu-north-1` | Until the person's last link to a calendar goes; then the account is deleted | The person; the Administrators of the calendars the person accepted (not the language); the super-user | No |
| Password | Cognito (hashed) | With the account | Nobody | No |
| Links: which person is invited to, or in, which calendar, since when, by whom | Table `calendar` | Until removed, withdrawn or left; a declined one until the inviter removes it | The person; that calendar's Administrator; the super-user | No |
| Appointments: whose (an identifier, no name), when, type, note, who booked, who cancelled and why | Table `calendar` | 24 months after the appointment's day (G2), or until the calendar is deleted | The owner (own only), the calendar's Administrator, the super-user | No |
| Calendar events: a copy of the appointment at every change, note included | Table `calendar` | 60 days (G2), or until the calendar is deleted | You | No |
| A person's booked times, over all their calendars | Table `calendar` | Until the appointment is cancelled or deleted, or its calendar deleted | The person, as "busy" | No |
| Hello World messages: the person's identifier, a first name inside the text, the time | Table `hello-messages` | One week (G3) | You | No |
| Conversation with the assistant: what the person wrote, what the tools returned (for an Administrator: the first and last names of the calendar's people, appointment times, notes) | Table `assistant` | 48 hours, then deleted by DynamoDB within days | You | **Yes: every request goes to Anthropic, in the United States** |
| Mails: the invitations; Excel files of appointments with names, addresses and notes (daily to the Administrator, on demand, and a last one when a calendar is deleted, also to the super-users) | Not stored by us; sent through SES `eu-north-1` | In the recipient's mailbox | Whoever reads that mailbox | Depends on the mailbox |
| Access logs: IP address, path, time. Function logs: identifiers and outcomes, never a name or an address | CloudWatch | 14 days | You | No |
| Tokens | The browser's memory only | Until the tab closes or the sign-out | The person | No |

Not held: no cookie, no analytics, nothing loaded from another company; the browser's storage
holds no personal data. **So no cookie banner is needed.**

---

## 5. What is already right, and needs no change

- **Where the data is**: one EU region.
- **Who sees what**: a User only their own appointments; another person's is an anonymous
  "busy". An Administrator sees only the people of their own calendar and cannot learn whether
  an address has an account or other calendars
  (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 5.4), proved by a journey with two
  Administrators.
- **Nobody is added without accepting**, and nobody types another person's details.
- **The rights of the person, with what exists**:
  - *access*: "My details", their appointments, and the Excel file on demand;
  - *rectification*: a person corrects their own details (`PUT /me`);
  - *erasure*: a person leaves a calendar themself, and the account is deleted with the last
    link (`docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 4.4 and 6.3); completed by G2.
- **A calendar is deleted whole**, with every item it holds, after a last file to its
  Administrator (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 7.2): what article 28 asks when
  a business leaves.
- **No name and no e-mail address in a table or in a log**: only identifiers, which mean
  nothing once the account is gone.
- **Security**: encryption at rest and in transit, least-privilege roles, tokens in memory, no
  password through the API, logs kept 14 days.
- **The e-mailed files** go to the calendar's Administrator, who is its controller; a User
  receives only their own.
- **The assistant** changes nothing without the person's button and says it is Claude. That
  the conversation goes to Anthropic is allowed for ordinary data, on two conditions outside
  the code: Anthropic is named in the notice (O2) and in the contract (O1), and its terms for
  the transfer to the United States are checked once **(lawyer)**.

---

## 6. The four changes to the application

### G1. A privacy notice

**The rule** (articles 12 and 13): when the data is collected, the person is told who holds it,
why, on what ground, who receives it, how long it is kept and what their rights are.

**The change.**

- **One notice, the platform's**, as a page of the application, readable without signing in,
  in English and Italian like every other text (`docs/MULTILANGUAGE_ARCHITECTURE.md`).
- **A link "Privacy" on every screen**, the sign-in included.
- **The same link in the two invitation mails**: Cognito's, to a new person, and the
  mailer's, to a person who already has an account. They are the first contact.

Nothing to tick and nothing to record: the law asks that the notice be given, not that it be
accepted. The consent step sketched in `docs/EMAIL_ARCHITECTURE.md` section 5.2 and in
`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 4.2 is not needed; both sentences are corrected
when this is built. The platform's notice says that each calendar's Administrator answers for
the appointments in it and is the first to ask.

- **A calendar may add a notice of its own**: an optional text typed by its Administrator,
  in the language or languages they choose. When there is one, a second link, "Privacy of
  this calendar", shows it inside the calendar and **on the invitation before Accept**, which
  is the moment the person decides to join. A text and not a web address, so that a business
  with no site of its own can have one. A calendar without one shows the platform's notice
  alone.

### G2. Appointments are deleted

**The rule** (article 5(1)(e), article 17): data is kept no longer than its purpose needs, and
is erased when the person asks and nothing obliges to keep it.

**Today.** An appointment, cancelled ones included, and its events stay until the whole
calendar is deleted. A person who left keeps their appointments there, under an identifier
(the page says "former user"), with the notes.

**The change.**

- **Retention: 24 months after the appointment's day**, one value for the platform, said in
  the notice.
- **A daily job deletes what is older**, calendar by calendar: the appointment, its pointer
  and its events. A function with no route, like the eraser and the starter of the daily mail,
  with a role of its own; much of the eraser's deleting can serve it.
- **Removing a User, or leaving, changes nothing**: the future appointments are cancelled, as
  today, and all of that person's appointments in the calendar wait for the 24 months like
  the others, under an identifier that means nothing once the account is gone. The notice
  says so.
- **Calendar events expire by themselves** after some weeks: they exist to feed notifications,
  not as history.

### G3. The Hello World messages expire

Each new message carries an expiry one week ahead, and the table's time to live is switched
on, as on the tables `assistant` and `mail`. The messages already there are deleted once.

### G4. The postal address is optional

Accepting an invitation asks for the first and the last name only (`409 details_required`
today asks for all three details). "Your details" and "My details" say what the address is
for and accept it empty; the Users' list and the Excel files show it empty. The fiscal code
and the phone number are asked only when the features that need them are built, and of the
people who use them.

---

## 7. Good to have, not required

Each is small, and worth taking when that part of the code is open anyway. The first is the
one I would take with G2.

| What | Why it helps |
|---|---|
| An invitation never answered, or declined, is removed after some months | The address of a person who never joined is not kept for ever; the account goes with its last link, as built |
| A line under the note: "Do not write sensitive information here" | Keeps the free text ordinary |
| The second factor for the super-user, already decided as a later step (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12.4) | The one account that sees every calendar |
| A switch that turns the assistant off for a calendar | For a business that does not want its people's data to go to the United States |
| DynamoDB's point-in-time recovery on `calendar` | A backup that does not rest on a mailbox |
| "Delete my account" in "My details" | Today a person leaves each calendar in turn; the result is the same |
| Words a teenager can read in the notice, where people may be minors | Article 12 asks for plain words; the account itself needs nothing special |

---

## 8. Outside the application

| | What | Who | Notes |
|---|---|---|---|
| O1 | **The contract of article 28** between you and each Administrator | You draft; accepted with the calendar | What data, for what, how it is protected, the suppliers (AWS, Anthropic), help with requests and breaches, the deletion of the calendar at the end. It **lists the kinds of data the calendars hold** (section 4), as the article asks. One template, reviewed once by a lawyer, who also confirms section 3's split and Anthropic's guarantee for the transfer **(lawyer)** |
| O2 | **The notice's text**, English and Italian | You | Written: `html.privacy` in `frontend/src/texts/texts.en.ts` and `texts.it.ts`, read at `#/privacy`; the operator's name and address in `frontend/src/texts/operator.ts`. Who runs the platform and how to reach you; the data of section 4 and what each is for (the language: "to write to you in your language"); the ground (the contract); that a calendar's Administrator sees your name, address and appointments once you accept, and answers for them; the suppliers and the transfer to Anthropic when the assistant is used; 24 months; the rights and whom to ask; the right to complain to the Garante |
| O3 | **The register of processing** (article 30) | One page of yours, one per Administrator | Written: `docs/GDPR_REGISTER.md`, your two pages filled in, an Administrator's to fill in, with the log of breaches |
| O4 | **The breach page** in `docs/RUNBOOK.md` | You | Written: `docs/RUNBOOK.md` section 8. How to tell that data was exposed, what to collect, whom to tell: you tell the Administrators concerned at once; the Garante is told within 72 hours when people are at risk (article 33), by you for the accounts, by the Administrator for a calendar |

Not required: an impact assessment (article 35) and a data protection officer (article 37).

While you are the only Administrator, O1 waits for the first one who is not you.

### 8.1 What the lawyer is asked

A list to send as it is, with the documents named. Each point is one marked **(lawyer)** here
or in `docs/GDPR_REGISTER.md`.

1. **The roles** (section 3). Is this split right: the operator is the controller of the
   accounts (address, names, language, sign-in) and the processor of each calendar, whose
   Administrator is the controller of its appointments? Does one notice of the platform, with
   an optional text per calendar, then cover what articles 13 and 14 ask?
2. **The legal ground** (section 3). Is the contract, article 6(1)(b), enough for both, with
   no consent asked anywhere? Does anything change for people under 18, who may be invited?
3. **The notice's two texts**, English and Italian: to read and correct. To send: the page at
   `#/privacy` in both languages, printed.
4. **The contract of article 28** between the operator and an Administrator: to draft or to
   review, one template for every calendar. What it must hold is in row O1 of the table above.
   How should an Administrator accept it: a signature, or acceptance with the calendar?
5. **Anthropic** (section 5, the last point). The conversations with the assistant go to the
   United States. Which ground of articles 44 to 49 applies today (an adequacy decision for a
   certified company, or standard contractual clauses in Anthropic's terms), and is naming
   Anthropic in the notice and in the contract enough? To send: Anthropic's commercial terms
   and data processing addendum, as accepted with the API account.
6. **Amazon Web Services**: is its data processing addendum, accepted with the account,
   enough for everything else, held in one EU region?
7. **The lengths of keeping** (section 4): 24 months for an appointment after its day, 60 days
   for the technical copies, the account until the person's last calendar goes. Is 24 months
   defensible with no law that asks for it, or should a calendar's contract say why?
8. **The register** (`docs/GDPR_REGISTER.md`): is it needed given article 30(5), and are its
   three pages what article 30 asks?
9. **A breach** (`docs/RUNBOOK.md` section 8): who notifies the Garante for a calendar's data,
   the Administrator or the operator for them, and is the rule of thumb on the risk sound?
10. **What is not done**: no impact assessment, no data protection officer, no cookie banner
    (section 4, the last lines). Agreed?

---

## 9. The decisions

| | Decision | Date |
|---|---|---|
| 1 | Simple shared calendars; the simplest approach that complies; no sentence about health practices in the contract | 2026-12-01 |
| 2 | Erase means delete: appointments are deleted at the end of the retention period, 24 months | 2026-11-27, 2026-12-01 |
| 3 | The postal address is optional | 2026-11-27 |
| 4 | The Hello World messages expire after one week | 2026-11-27 |
| 5 | A privacy lawyer reviews the points marked (lawyer) | 2026-11-27 |
| 6 | One notice of the platform; a calendar may add a notice of its own | 2026-12-01 |
| 7 | 24 months is one value for the platform, not a setting of each calendar | 2026-12-01 |
| 8 | The appointments of a person who left or was removed are deleted after the 24 months, like the others | 2026-12-01 |

Nothing is open.

---

## 10. A possible order

1. G3 and G4: the week of Hello World, the optional address.
2. G1: the notice's page in two languages, the link on the screens and in the two invitations;
   then the calendar's own notice.
3. G2: the events' expiry, the deletion job.
4. Outside the code, in parallel: O2 with step 2, O3 at once, O4 with step 3, O1 before the
   first Administrator who is not you.

---

## 11. Sources

- Regulation (EU) 2016/679: articles 5 (principles), 6 (legal grounds), 12 to 22 (information
  and rights), 28 (processor), 30 (registers), 32 (security), 33 (breach), 35 (impact
  assessment), 37 (DPO), 44 to 49 (transfers).
- The application's own documents, as named in each section.

Cited from knowledge, not read again for this document: the lawyer of decision 5 confirms them.
