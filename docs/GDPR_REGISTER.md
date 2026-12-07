# GDPR register of processing

The record the GDPR asks of whoever handles personal data (Regulation (EU) 2016/679, article
30): what is held, why, for how long, who receives it and how it is protected. It follows
`docs/GDPR_ANALYSIS.md`, which says why each thing is as it is; `docs/ARCHITECTURE.md` says how
the application does it.

| | |
|---|---|
| Version | v2, 2026-12-05 (`docs/CALENDAR_KEYS_PLAN.md` step ck10): a calendar's own Anthropic account, in sections 4 and 5. v1, 2026-12-01 (`docs/GDPR_PLAN.md` step y5) |
| Status | Written from the application as built. To be read by the Product Owner and, with the points marked **(lawyer)**, by the privacy lawyer |
| Not legal advice | As `docs/GDPR_ANALYSIS.md`: a consultant's reading of the law applied to the code |
| Kept up to date by | The operator: a new kind of data, a new supplier, a new length of keeping or a new calendar changes a line here, in the same change that makes it |

The register is not published and not sent to anybody: it is shown to the Garante per la
protezione dei dati personali if it asks. Article 30(5) spares small organisations the register
in some cases; it is kept all the same, since the handling here is continuous, not occasional
**(lawyer)**.

---

## 1. How it is laid out

The application has two kinds of data, with two different people answering for them
(`docs/GDPR_ANALYSIS.md` section 3), so the register has three pages:

| Page | Whose | In what quality | Section |
|---|---|---|---|
| The accounts | the operator's | controller: the operator decides why and how | 2 |
| The calendars, handled for their Administrators | the operator's | processor: the operator handles the data for each Administrator | 3 |
| One calendar | each Administrator's | controller of that calendar | 4, a page to fill in |

The suppliers are in section 5, the log of breaches in section 6.

---

## 2. The operator as controller: the accounts (article 30(1))

| | |
|---|---|
| Controller | The operator of the platform: the name and the address in `frontend/src/texts/operator.ts`, which the privacy notice shows at `#/privacy` |
| Data protection officer | None: not required (`docs/GDPR_ANALYSIS.md` section 8) |
| Purpose | To let a person sign in to the platform, be invited to calendars and be written to in their language |
| Legal ground | The contract with the person, the use of the platform (article 6(1)(b)). No consent is asked |
| People concerned | The people invited to a calendar: Users and Administrators; the super-users. Some may be under 18 |

| Data | What for | Kept | Where |
|---|---|---|---|
| E-mail address | The sign-in; the invitations and the mails the person asks for | Until the person's last link to a calendar goes; the account is then deleted | Cognito, `eu-north-1` |
| First name, last name | Shown to the Administrators of the calendars the person accepted | With the account | Cognito |
| Postal address, optional | Shown to those Administrators, when the person gives one | With the account, or until the person empties it | Cognito |
| Language | To show the page and write the mails in it | With the account | Cognito |
| Password | The sign-in; stored hashed, readable by nobody | With the account | Cognito |
| Links: which person is invited to, or in, which calendar, since when, by whom | To know who may enter which calendar | Until removed, withdrawn or left | Table `calendar` |
| A person's booked times over all their calendars, with no name | So that nobody is booked twice at one time | Until the appointment is cancelled or deleted | Table `calendar` |
| Hello World messages: the person's identifier, a first name inside the text | A test of the sign-in | One week | Table `hello-messages` |
| The conversation with the assistant | To answer the person in the same conversation | 48 hours | Table `assistant`; sent to Anthropic (section 5) |
| Counts of the mails a person asked for in a day, by identifier | The limit of five a day | Two days | Table `mail` |
| Access logs: IP address, path, time; function logs: identifiers and outcomes, never a name or an address | Security, and finding faults | 14 days | CloudWatch |

| | |
|---|---|
| Who receives the data | The Administrators of the calendars a person accepted (the names, the address, the e-mail address); the suppliers of section 5. Nobody else |
| Transfers outside the EU | Only the conversation with the assistant, to Anthropic in the United States, and only when the person writes to it (section 5) **(lawyer)** |
| Security (article 32) | One EU region; encryption at rest and in transit; one least-privilege role per function; tokens in the browser's memory only; no password through the API; no name and no address in a table or a log; alarms on errors (`docs/ARCHITECTURE.md` sections 7 and 11) |

---

## 3. The operator as processor: the calendars (article 30(2))

| | |
|---|---|
| Processor | The operator, as in section 2 |
| Controllers | The Administrator of each calendar: the list is the super-user's screen "All calendars" (`GET /calendars`), with each Administrator's address. While the operator is the only Administrator, the operator is the controller of those calendars too |
| What is done for them | Storing a calendar's availability and appointments; showing them to its people; sending its Administrator the daily mail and the files asked for; the assistant; deleting what is old, and everything when the calendar is deleted |
| Under what | The contract of article 28 with each Administrator (`docs/GDPR_ANALYSIS.md` section 8, O1), owed before the first Administrator who is not the operator **(lawyer)** |
| Transfers outside the EU | The assistant's conversations, as in section 2 |
| Security | As in section 2; in addition, no Administrator can read or learn anything of a calendar that is not theirs (`docs/MULTI_CALENDAR_ARCHITECTURE.md` section 12) |

| Data of a calendar | Kept |
|---|---|
| Appointments: whose (an identifier), when, the type, a free note, who booked, who cancelled and why | 24 months after the appointment's day, then deleted by the daily retention; all of them when the calendar is deleted |
| Calendar events: a copy of an appointment at each change of it | 60 days |
| The calendar's own privacy notice, a text of its Administrator | Until changed, or the calendar deleted |
| The daily mail's settings and its mark of each day | The mark 400 days; the settings with the calendar |
| The mails: invitations; Excel files with names, addresses and notes | Not stored: sent through SES, then in the recipient's mailbox |

---

## 4. A calendar: the page its Administrator fills in (article 30(1))

One copy per calendar, kept by its Administrator. The lines already filled say what the
platform does and are the same for every calendar; the Administrator writes the lines in
*italics*.

| | |
|---|---|
| Controller | *The business's name, its address, a contact for privacy matters* |
| Calendar | *The calendar's name on the platform* |
| Purpose | *What the appointments are for, in a line: for example "booking lessons with our teachers"* |
| Legal ground | *Usually the contract with the customer, article 6(1)(b); otherwise which* |
| People concerned | *Who is invited: customers, members, staff; whether some are under 18* |
| Processor | The operator of the platform (section 2), under the contract of article 28 |

| Data | Kept | Filled in by |
|---|---|---|
| Of each person who accepted the invitation: first name, last name, e-mail address, postal address if given | While the person is in the calendar | the platform |
| Appointments: who, when, the type, a free note | 24 months after the appointment's day | the platform |
| The Excel files received by e-mail: the daily one, those asked for, the last one when the calendar is deleted | *How long the business keeps them in its mailbox or elsewhere, and who can open them* | *the Administrator* |
| *Anything the business writes down elsewhere about these people* | *How long* | *the Administrator* |

| | |
|---|---|
| Who receives the data | The operator and its suppliers (section 5). *Anybody else the business passes it to* |
| Transfers outside the EU | The assistant's conversations, to Anthropic in the United States, when the Administrator or a person uses the assistant. *Any other* |
| The assistant's Anthropic account | *Whether the calendar uses an Anthropic account of the business (a key saved in "Settings", part "Assistant"), and since when. If it does: the business holds that contract with Anthropic, not the operator; the date the business read that account's data terms (how long requests are kept, whether they are used to improve models); who in the business ticked the box when the key was saved.* The platform keeps who saved the key and when the box was ticked |
| With an own account: other calendars' data | A person of this calendar who is also in other calendars of the platform may ask the assistant about those: what it reads there is then sent under this calendar's account. The business sees nothing of it: Anthropic shows an account's owner no request. *Whether the business accepts this* **(lawyer)** |
| Security | The platform's, as in section 2. *The business's own: who knows the Administrator's password, who reads the mailbox the files arrive in* |
| The calendar's own privacy notice | *Whether the business typed one in "Settings", and where its text is kept* |

**What an Administrator must know beyond this page**: the free note is not the place for
sensitive information; a request of a person about their data (to see it, to correct it, to
have it deleted) is answered by the Administrator, with the operator's help; a suspected
breach is told to the operator at once (`docs/RUNBOOK.md` section 8).

---

## 5. The suppliers (sub-processors)

| Supplier | What it does | Where | Data |
|---|---|---|---|
| Amazon Web Services | Everything: the accounts (Cognito), the tables (DynamoDB), the functions (Lambda), the mails (SES), the logs (CloudWatch), the page (S3, CloudFront) | `eu-north-1`, Stockholm. CloudFront serves the page's files, which hold no personal data, from its points of presence | All of sections 2 and 3 |
| Anthropic | The assistant, Claude | United States | What a person writes to the assistant and what its tools read to answer: the person's appointments and, for an Administrator, the names and appointments of the calendar's people. Nothing is sent when the assistant is not used |

For each: the supplier's data processing terms, and for Anthropic the ground of the transfer
to the United States, are checked once and their date written here **(lawyer)**.

**When a calendar uses an Anthropic account of its own** (`docs/CALENDAR_KEYS_ARCHITECTURE.md`
section 12), Anthropic is, for the conversations that calendar pays, **a supplier of that
calendar's Administrator and not of the operator**: the Administrator holds the contract, chose
its data terms and wrote them on the calendar's page (section 4). The operator has not seen
those terms and cannot see them. The operator still carries the conversation to Anthropic and
keeps it 48 hours, as for every calendar, and keeps the key encrypted, readable by the
assistant's functions alone.

**One calendar's data under another calendar's account (lawyer).** With calendar A paying, a
person who is also in calendar B may ask about B, and what the assistant reads there (for B's
Administrator: its people's names, appointments and notes) goes to Anthropic under A's account,
on terms neither B's Administrator nor the operator chose. A's Administrator reads nothing of
it. Open for the lawyer: who is the controller and who the processor of that sending; whether
the box A's Administrator ticks is enough; whether B's Administrator must be told or asked.
Until the answer, the privacy notice says it to every person, and the panel's line says when
a conversation is under an Administrator's account.

| Supplier | Terms checked on | By |
|---|---|---|
| Amazon Web Services | | |
| Anthropic | | |

---

## 6. The log of breaches (article 33(5))

Every breach of personal data is written here, also one that needed no notification: what
happened, what it touched, what was done. How to tell a breach and what to do:
`docs/RUNBOOK.md` section 8.

| Date found | What happened | Data and people touched | Told to (Administrators, the Garante, the people), and when | What was done | Why notified, or why not |
|---|---|---|---|---|---|
| | | | | | |

No breach is recorded.
