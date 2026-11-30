# The texts of several calendars, English beside Italian

| | |
|---|---|
| What it is | Every text a person reads that the work on several calendars (`docs/MULTI_CALENDAR_PLAN.md`) added or changed since the release `v3.1.0`, the English beside the Italian, grouped by where a person meets it: 100 texts; and, in section 14, the 16 texts of the forgotten password, added on 2026-11-30 |
| Who it is for | The Product Owner, who reads it once before the release and says which Italian wordings to change |
| What it is not | A source of truth. The texts live in `frontend/src/texts/texts.en.ts` and `texts.it.ts` (the page), `shared/src/mail/texts.en.ts` and `texts.it.ts` (the mails and the Excel files) and `shared/src/assistant/texts.en.ts` and `texts.it.ts` (the assistant's fixed sentences): where this list and those files disagree, the files are right and the list is the one that is fixed |

**How to read it.** A row is one text: its key in the texts' file, the English, the Italian. A
key that ends in `()` is a sentence built with values: each value is shown by its name in
braces, `{name}`, and a date in a mail's subject is written as the language writes it ("30 Nov
2026", "30 nov 2026"). Under each table, the doubts on the Italian that
`docs/MULTI_CALENDAR_PLAN.md` section 7 records, copied with their key as the plan writes it.
A text that only lost or renamed a value, with its words unchanged, is not listed
(`week.busyFor()`, the assistant's `changes.bookAppointment()`).

---

## 1. The sign-in screen

2 texts. The second is said above the form to a person whose account ended when they left
their last calendar.

| Key | English | Italian |
|---|---|---|
| `html.login.email` | E-mail address | Indirizzo e-mail |
| `calendars.accountEnded` | You left your last calendar, so your account was closed. To come back, ask an Administrator for a new invitation. | Ha lasciato il suo ultimo calendario, quindi il suo account è stato chiuso. Per tornare, chieda un nuovo invito a un Amministratore. |

The failure of a wrong address or password is in section 10.

The doubts recorded in `docs/MULTI_CALENDAR_PLAN.md` section 7:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `html.login.email` (the page) | E-mail address | Indirizzo e-mail | The sign-in's first field; or only "E-mail" |
| `calendars.accountEnded` (the page) | You left your last calendar, so your account was closed. To come back, ask an Administrator for a new invitation. | Ha lasciato il suo ultimo calendario, quindi il suo account è stato chiuso. Per tornare, chieda un nuovo invito a un Amministratore. | "chiuso" for an account that was deleted |

## 2. The header and the navigation

3 texts: the link to "Calendars" in the header and in the navigation, and the role shown to
a super-user inside a calendar.

| Key | English | Italian |
|---|---|---|
| `html.frame.calendars` | Calendars | Calendari |
| `frame.superuser` | Super-user | Superutente |
| `frame.nav.calendars` | Calendars | Calendari |

The doubts recorded in `docs/MULTI_CALENDAR_PLAN.md` section 7:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `frame.superuser` (the page) | Super-user | Superutente | The word is nowhere else in the page |

## 3. "Calendars"

16 texts: a person's calendars and the invitations that wait. The keys that end in `Label()`
are the names a screen reader says for a row's buttons.

| Key | English | Italian |
|---|---|---|
| `html.calendars.heading` | Calendars | Calendari |
| `html.calendars.retryLabel` | Try again to read your calendars | Riprova a leggere i suoi calendari |
| `html.calendars.yours` | Your calendars | I suoi calendari |
| `html.calendars.invitations` | Invitations | Inviti |
| `html.calendars.open` | Open | Apri |
| `html.calendars.accept` | Accept | Accetta |
| `html.calendars.decline` | Decline | Rifiuta |
| `html.calendars.leave` | Leave this calendar | Lascia questo calendario |
| `html.calendars.leaveTitle` | Leave this calendar | Lascia questo calendario |
| `html.calendars.stay` | Stay | Resta |
| `calendars.none` | You have no calendar yet. | Non ha ancora nessun calendario. |
| `calendars.openLabel()` | Open {name} | Apri {name} |
| `calendars.acceptLabel()` | Accept the invitation to {name} | Accetta l’invito a {name} |
| `calendars.declineLabel()` | Decline the invitation to {name} | Rifiuta l’invito a {name} |
| `calendars.leaveLabel()` | Leave {name} | Lascia {name} |
| `calendars.leaveQuestion()` | Leave {name}? Your appointments still to come in it will be cancelled. This cannot be undone. | Lasciare {name}? I suoi appuntamenti futuri in questo calendario saranno annullati. L’operazione non si può annullare. |

No doubt is recorded for this group.

## 4. "Your details"

2 texts: the screen of a first sign-in, before anything else. Its three fields, "First name",
"Last name" and "Postal address", and "Save" are the ones of "My details", unchanged.

| Key | English | Italian |
|---|---|---|
| `html.details.heading` | Your details | I suoi dati |
| `html.details.about` | Before you go on, type your first name, your last name and your postal address. The Administrators of your calendars see them. | Prima di continuare, scriva il suo nome, il suo cognome e il suo indirizzo postale. Li vedono gli Amministratori dei suoi calendari. |

The doubts recorded in `docs/MULTI_CALENDAR_PLAN.md` section 7:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `details.about` (the page) | Before you go on, write your first name, your last name and your postal address. The Administrators of your calendars see them. | Prima di continuare, scriva il suo nome, il suo cognome e il suo indirizzo postale. Li vedono gli Amministratori dei suoi calendari. | None |

The plan's row quotes the English with "write"; the text in use says "type", as above.

## 5. "My details"

No new text and none changed: the screen is the one of `v3.1.0`, with "Edit" now for every
person. Two texts are gone: the row of the role, and the sentence that told a User to ask the
Administrator for a change of their details.

## 6. "Users"

12 texts: the invitation by e-mail address, its states, sending it again, removing a person or
withdrawing an invitation.

| Key | English | Italian |
|---|---|---|
| `html.users.invite` | Invite | Invita |
| `html.users.resend` | Send again | Invia di nuovo |
| `html.users.remove` | Remove | Rimuovi |
| `html.users.removeTitle` | Remove from the calendar | Rimuovi dal calendario |
| `users.status.pending` | invited | invito in attesa |
| `users.status.accepted` | accepted | ha accettato |
| `users.status.declined` | declined | ha rifiutato |
| `users.resend()` | Send the invitation to {who} again | Invia di nuovo l’invito a {who} |
| `users.remove()` | Remove {who} | Rimuovi {who} |
| `users.inviteFailed` | The invitation could not be sent, and nothing was kept. Please try again in a moment. | Non è stato possibile inviare l’invito, e non è stato conservato nulla. Riprovi tra poco. |
| `users.removeQuestion()` | Remove {who} from this calendar? Their appointments still to come will be cancelled. This cannot be undone. | Rimuovere {who} da questo calendario? I suoi appuntamenti futuri saranno annullati. L’operazione non si può annullare. |
| `users.withdrawQuestion()` | Withdraw the invitation of {email}? | Ritirare l’invito a {email}? |

The doubts recorded in `docs/MULTI_CALENDAR_PLAN.md` section 7:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `users.status.*` (the page) | invited · accepted · declined | invito in attesa · ha accettato · ha rifiutato | Verb phrases, to avoid the agreement of gender; they do not mirror the English single words |
| `users.withdrawQuestion` (the page) | Withdraw the invitation of {who}? | Ritirare l’invito a {who}? | "a" and not "di", which would say the invitation comes from the person |

## 7. "All calendars"

28 texts: the super-user's list of every calendar, with its three dialogs.

| Key | English | Italian |
|---|---|---|
| `html.all.heading` | All calendars | Tutti i calendari |
| `html.all.retryLabel` | Try again to read the calendars | Riprova a leggere i calendari |
| `html.all.name` | Calendar name | Nome del calendario |
| `html.all.keeperEmail` | Administrator's e-mail address | Indirizzo e-mail dell’Amministratore |
| `html.all.create` | New calendar | Nuovo calendario |
| `html.all.rename` | Rename | Rinomina |
| `html.all.renameTitle` | Rename this calendar | Rinomina questo calendario |
| `html.all.deleteAgain` | Delete again | Elimina di nuovo |
| `html.all.deleteTitle` | Delete this calendar | Elimina questo calendario |
| `html.all.typedName` | To confirm, type the calendar's name | Per confermare, scriva il nome del calendario |
| `all.none` | There are no calendars yet. | Non ci sono ancora calendari. |
| `all.administrator()` | Administrator: {email} ({status}) | Amministratore: {email} ({status}) |
| `all.noAdministrator` | No Administrator | Nessun Amministratore |
| `all.users()` | {count} users | {count} utenti |
| `all.deleting` | being deleted | in eliminazione |
| `all.resendLabel()` | Send the invitation to the Administrator of {name} again | Invia di nuovo l’invito all’Amministratore di {name} |
| `all.renameLabel()` | Rename {name} | Rinomina {name} |
| `all.deleteLabel()` | Delete {name} | Elimina {name} |
| `all.deleteAgainLabel()` | Start the deletion of {name} again | Avvia di nuovo l’eliminazione di {name} |
| `all.createQuestion()` | The calendar {name} will be created, and an invitation to be its Administrator sent to {email}. | Verrà creato il calendario {name}, e a {email} verrà inviato l’invito a esserne l’Amministratore. |
| `all.createdAnswer()` | The calendar {name} was created. An invitation was sent to {email}. | Il calendario {name} è stato creato. È stato inviato un invito a {email}. |
| `all.createFailed` | The calendar could not be created, and nothing was kept. Please try again in a moment. | Non è stato possibile creare il calendario, e non è stato conservato nulla. Riprovi tra poco. |
| `all.resendQuestion()` | The invitation to be the Administrator of {name} will be sent again to {email}. | L’invito a essere l’Amministratore di {name} verrà inviato di nuovo a {email}. |
| `all.resentAnswer()` | The invitation was sent again to {email}. | L’invito è stato inviato di nuovo a {email}. |
| `all.deleteQuestion()` | Delete {name}? Everything it holds will be deleted: its appointments, its availability, its Users. Its Users are not told. A last backup of its appointments is e-mailed to its Administrator and to the super-users. This cannot be undone. | Eliminare {name}? Verrà eliminato tutto ciò che contiene: gli appuntamenti, la disponibilità, gli Utenti. I suoi Utenti non vengono avvisati. Un ultimo backup degli appuntamenti viene inviato per e-mail al suo Amministratore e ai superutenti. L’operazione non si può annullare. |
| `all.deleteAgainQuestion()` | {name} is being deleted. Start its deletion again? No second e-mail is sent. | {name} è in corso di eliminazione. Avviare di nuovo l’eliminazione? Non viene inviata una seconda e-mail. |
| `all.nameRefusal()` | A calendar's name has 1 to {longest} characters, on one line. | Il nome di un calendario ha da 1 a {longest} caratteri, su una riga. |
| `all.users(), one` | 1 user | 1 utente |

The doubts recorded in `docs/MULTI_CALENDAR_PLAN.md` section 7:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `all.deleting` and `all.deleteAgainQuestion` (the page) | being deleted · {name} is being deleted. Start its deletion again? No second e-mail is sent. | in eliminazione · {name} è in corso di eliminazione. Avviare di nuovo l’eliminazione? Non viene inviata una seconda e-mail. | Two wordings for one state |
| `all.administrator` (the page) | Administrator: {email} ({status}) | Amministratore: {email} ({status}) | With the Users' states: "(ha accettato)", "(invito in attesa)" read a little oddly after an address |
| `all.deleteQuestion` (the page) | Delete {name}? Everything it holds will be deleted: its appointments, its availability, its Users. Its Users are not told. A last backup of its appointments is e-mailed to its Administrator and to the super-users. This cannot be undone. | Eliminare {name}? Verrà eliminato tutto ciò che contiene: gli appuntamenti, la disponibilità, gli Utenti. I suoi Utenti non vengono avvisati. Un ultimo backup degli appuntamenti viene inviato per e-mail al suo Amministratore e ai superutenti. L’operazione non si può annullare. | "backup" left in English here, "copia di sicurezza" in the mails |

## 8. The week and the appointments

6 texts: the time busy in another calendar, the names shown when a person's account is gone
or has no name, and an appointment cancelled because its person was removed.

| Key | English | Italian |
|---|---|---|
| `html.week.busyElsewhere` | you have another appointment | ha un altro appuntamento |
| `appointment.formerUser` | Former user | Ex utente |
| `appointment.unnamedUser` | User without a name | Utente senza nome |
| `appointment.removed` | This appointment was cancelled when its user was removed from the calendar. | Questo appuntamento è stato annullato quando il suo utente è stato rimosso dal calendario. |
| `appointment.bookedByAdmin()` | Booked by the Administrator on {when} | Prenotato dall’Amministratore il {when} |
| `list.status.removed` | User removed | Utente rimosso |

The doubts recorded in `docs/MULTI_CALENDAR_PLAN.md` section 7:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `appointment.formerUser` (the page) | Former user | Ex utente | The same doubt, as a label in the week and in an appointment's detail |
| `appointment.unnamedUser` (the page) | User without a name | Utente senza nome | Shown when the account has no first and last name; or "Utente senza nominativo" |
| `appointment.bookedByAdmin` (the page) | Booked by the Administrator on {when} | Prenotato dall’Amministratore il {when} | It no longer names which Administrator; with several Administrators (step cal13) the sentence may want the name |
| `week.elsewhere` (the page) | you have another appointment | ha un altro appuntamento | None |
| The cancel reason `user_removed` (the page) | User removed · This appointment was cancelled when its user was removed from the calendar. | Utente rimosso · Questo appuntamento è stato annullato quando il suo utente è stato rimosso dal calendario. | Reads oddly to the User who looks at their own history; "its user" / "il suo utente" |

## 9. "Settings"

3 texts: the part "Calendar name", and the line of the last save, which names nobody any more.

| Key | English | Italian |
|---|---|---|
| `html.settings.saveName` | Save name | Salva il nome |
| `html.settings.nameSaved` | Name saved. | Nome salvato. |
| `settings.lastSaved()` | Last saved on {when} | Salvate l’ultima volta il {when} |

The doubts recorded in `docs/MULTI_CALENDAR_PLAN.md` section 7:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `settings.lastSaved` (the page) | Last saved on {when} | Salvate l’ultima volta il {when} | "Salvate" agrees with "le impostazioni"; or "Ultimo salvataggio il {when}" |

## 10. The failure sentences

10 texts, each said where the failure happens: in a dialog, under a field or above a list.

| Key | English | Italian |
|---|---|---|
| `failures.reasons.calendar_not_found` | This calendar does not exist, or your account is not in it. | Questo calendario non esiste, oppure il suo account non ne fa parte. |
| `failures.reasons.invitation_not_found` | This invitation is no longer waiting: it was withdrawn, or it has been answered already. | Questo invito non è più in attesa: è stato ritirato, oppure ha già avuto risposta. |
| `failures.reasons.already_invited` | This address has already been invited to this calendar. | Questo indirizzo è già stato invitato a questo calendario. |
| `failures.reasons.not_pending` | This invitation has been answered already, so it cannot be sent again. | Questo invito ha già avuto risposta, quindi non si può inviare di nuovo. |
| `failures.reasons.details_required` | Your details are needed first: your first name, your last name and your postal address. Save them in "My details", then accept. | Prima servono i suoi dati: nome, cognome e indirizzo postale. Li salvi in «I miei dati», poi accetti. |
| `failures.reasons.invitation_limit_reached` | This calendar has sent as many invitations as a day allows. Please try again tomorrow. | Questo calendario ha inviato tutti gli inviti che un giorno consente. Riprovi domani. |
| `failures.reasons.calendar_name_taken` | Another calendar has this name already. Choose another name. | Un altro calendario ha già questo nome. Scelga un altro nome. |
| `failures.reasons.administrator_not_allowed` | This address is a super-user's, who cannot be a calendar's Administrator. Choose another address. | Questo indirizzo è di un superutente, che non può essere l’Amministratore di un calendario. Scelga un altro indirizzo. |
| `failures.reasons.name_mismatch` | The name typed is not this calendar's. Type it as it is shown. | Il nome scritto non è quello di questo calendario. Lo scriva come è mostrato. |
| `failures.reasons.invalid_credentials` | The e-mail address or the password is not correct. | L’indirizzo e-mail o la password non sono corretti. |

The doubts recorded in `docs/MULTI_CALENDAR_PLAN.md` section 7:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `failures.invalid_credentials` (the page) | The e-mail address or the password is not correct. | L’indirizzo e-mail o la password non sono corretti. | The verb in the plural after "o"; the singular "non è corretto" is also heard |
| `failures.reasons.calendar_not_found` (the page) | This calendar does not exist, or your account is not in it. | Questo calendario non esiste, oppure il suo account non ne fa parte. | "non ne fa parte" said of an account |
| `failures`, `administrator_not_allowed` (the page) | This address is a super-user's, who cannot be a calendar's Administrator. Choose another address. | Questo indirizzo è di un superutente, che non può essere l’Amministratore di un calendario. Scelga un altro indirizzo. | None |

## 11. The mails

### 11.1 Cognito's invitation, to an address with no account

4 texts. Cognito sends it; a function gives it the person's language. The mail ends with "If you
did not expect this e-mail, ignore it." / "Se non si aspettava questa e-mail, la ignori.",
unchanged.

| Key | English | Italian |
|---|---|---|
| `MailTexts.invitation.subject` | Your invitation to the shared calendar | Il suo invito al calendario condiviso |
| `MailTexts.invitation.hello` | Hello, you have been invited to a shared calendar. | Buongiorno, ha ricevuto un invito a un calendario condiviso. |
| `MailTexts.invitation.next` | You will be asked to choose your own password, then you can accept or decline the invitation. The temporary password works once and expires in 7 days. | Le verrà chiesto di scegliere una password sua, poi potrà accettare o rifiutare l'invito. La password temporanea vale una sola volta e scade dopo 7 giorni. |
| `MailTexts.invitation.signIn` | Sign in at {page} with your e-mail address, {address}, and this temporary password: {password}. | Acceda da {page} con il suo indirizzo e-mail, {address}, e con questa password temporanea: {password}. |

The doubts recorded in `docs/MULTI_CALENDAR_PLAN.md` section 7:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `MailTexts.invitation`, subject | Your invitation to the shared calendar | Il suo invito al calendario condiviso | Approved as written by the Product Owner, 2026-11-29 |
| `MailTexts.invitation`, first sentence | Hello, you have been invited to a shared calendar. | Buongiorno, ha ricevuto un invito a un calendario condiviso. | Approved as written by the Product Owner, 2026-11-29 |
| `MailTexts.invitation`, the sign-in | Sign in at {page} with your e-mail address, {address}, and this temporary password: {password}. | Acceda da {page} con il suo indirizzo e-mail, {address}, e con questa password temporanea: {password}. | Approved as written by the Product Owner, 2026-11-29 |
| `MailTexts.invitation`, what follows | You will be asked to choose your own password, then you can accept or decline the invitation. The temporary password works once and expires in 7 days. | Le verrà chiesto di scegliere una password sua, poi potrà accettare o rifiutare l'invito. La password temporanea vale una sola volta e scade dopo 7 giorni. | Approved as written by the Product Owner, 2026-11-29 |

### 11.2 The mailer's invitation, to an address that has an account

2 texts.

| Key | English | Italian |
|---|---|---|
| `MailTexts.waitingInvitation().subject` | An invitation is waiting for you | Un invito la sta aspettando |
| `MailTexts.waitingInvitation().paragraphs.0` | Hello, you have been invited to a calendar. Sign in at {page} to accept or decline. | Buongiorno, ha ricevuto un invito a un calendario. Acceda da {page} per accettarlo o rifiutarlo. |

The doubts recorded in `docs/MULTI_CALENDAR_PLAN.md` section 7:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `MailTexts.waitingInvitation`, subject | An invitation is waiting for you | Un invito la sta aspettando | Or "C'è un invito per lei": the first is closer, the second plainer |

### 11.3 The last mail of a deleted calendar

5 texts: to the calendar's Administrator and to the super-users, with the last backup.

| Key | English | Italian |
|---|---|---|
| `MailTexts.closing().subject` | Calendar "{name}": deleted, last backup | Calendario «{name}»: eliminato, ultima copia di sicurezza |
| `MailTexts.closing().paragraphs.0` | The calendar "{name}" has been deleted, with everything it held. | Il calendario «{name}» è stato eliminato, con tutto ciò che conteneva. |
| `MailTexts.files.closing()` | calendar-last-backup-{date}.xlsx | calendario-ultima-copia-{date}.xlsx |
| `MailTexts.closing().paragraphs.1, one appointment` | Attached: {file}, the last backup: its 1 appointment, booked and cancelled. | In allegato: {file}, l'ultima copia di sicurezza: il suo appuntamento, prenotato o annullato. |
| `MailTexts.closing().paragraphs.1, several` | Attached: {file}, the last backup: its {count} appointments, booked and cancelled. | In allegato: {file}, l'ultima copia di sicurezza: i suoi {count} appuntamenti, prenotati e annullati. |

The doubts recorded in `docs/MULTI_CALENDAR_PLAN.md` section 7:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `MailTexts.closing`, second paragraph, one appointment | Attached: {file}, the last backup: its 1 appointment, booked and cancelled. | In allegato: {file}, l'ultima copia di sicurezza: il suo appuntamento, prenotato o annullato. | "il suo" reads as the calendar's and could be read as the reader's; the plural, "i suoi 12 appuntamenti, prenotati e annullati", has the same doubt |

### 11.4 The two subjects that name the calendar

2 texts: the daily mail and the Administrator's mail on demand. A User's subject names no
calendar and is unchanged.

| Key | English | Italian |
|---|---|---|
| `MailTexts.daily().subject` | Calendar "{name}": next 7 days and backup, {date} | Calendario «{name}»: prossimi 7 giorni e copia di sicurezza, {date} |
| `MailTexts.calendar().subject` | Calendar "{name}", {from} to {to} | Calendario «{name}», dal {from} al {to} |

The doubts recorded in `docs/MULTI_CALENDAR_PLAN.md` section 7:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `MailTexts.daily`, subject | Calendar "{name}": next 7 days and backup, {date} | Calendario «{name}»: prossimi 7 giorni e copia di sicurezza, {date} | The name between « »; a long name pushes the date out of sight in a mail program |
| `MailTexts.calendar`, subject | Calendar "{name}", {from} to {to} | Calendario «{name}», dal {from} al {to} | The same |

### 11.5 The Excel files

2 texts: the heading of the column that took the place of the username's, and the reason of a
cancellation written in the file. The headings "First name" / "Nome" and "Last name" / "Cognome"
are unchanged.

| Key | English | Italian |
|---|---|---|
| `MailTexts.reasons.user_removed` | user removed | utente rimosso |
| `MailTexts.headings.email` | E-mail | E-mail |

The doubts recorded in `docs/MULTI_CALENDAR_PLAN.md` section 7:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `MailTexts`, the Excel column of the address | E-mail | E-mail | The same heading in both languages; or "Indirizzo e-mail" in Italian |

## 12. The assistant's fixed sentences

3 texts: the start of every proposal, the line of progress while it reads the person's
calendars, and how an appointment of a person whose account is gone is named.

| Key | English | Italian |
|---|---|---|
| `AssistantTexts.inCalendar()` | In the calendar "{calendar}": {change} | Nel calendario «{calendar}»: {change} |
| `AssistantTexts.reading.calendars` | Looking at your calendars… | Sto guardando i suoi calendari… |
| `AssistantTexts.theAppointment, a person whose account is gone` | the appointment of a former user on {date}, from {start} to {end} ({type}) | l'appuntamento di un ex utente di {date}, dalle {start} alle {end} ({type}) |

The doubts recorded in `docs/MULTI_CALENDAR_PLAN.md` section 7:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `AssistantTexts.inCalendar` | In the calendar "{name}": {change} | Nel calendario «{name}»: {change} | The change's sentence starts with a capital after the colon ("Nel calendario «Studio»: Prenotare…"), in both languages |
| `AssistantTexts`, the appointment of an account that is gone | the appointment of a former user | l'appuntamento di un ex utente | In the assistant's sentence of a cancel, a move or a note; "ex utente" is common but informal, "un utente non più presente" is longer and plainer |
| `AssistantTexts.reading.calendars` | Looking at your calendars… | Sto guardando i suoi calendari… | None |

---

## 13. Doubts of the plan on texts that are gone

`docs/MULTI_CALENDAR_PLAN.md` section 7 also records a doubt on `failures.no_role` and one on
`failures.reasons.not_available`: both texts were removed by the later steps, and no person
reads them.

---

## 14. The forgotten password

16 texts, added on 2026-11-30 (`docs/ARCHITECTURE.md` section 6.11), read by the Product Owner
at the release, who settled the four doubts at the end of this section. The screen stands in
the login’s place; its field of the address is named by `html.login.email`, its two fields of
the new password by the texts of "Password" (`html.password.newPassword`,
`html.password.newPasswordAgain`), its last button by `html.common.save`, and what a new password
misses by the hints of "Password", all unchanged.

On the sign-in screen and in the screen, 10 texts:

| Key | English | Italian |
|---|---|---|
| `html.forgot.open` | Forgot your password? | Password dimenticata? |
| `html.forgot.heading` | Choose a new password | Scelga una nuova password |
| `html.forgot.about` | Type the e-mail address you sign in with: a code to choose a new password will be sent to it. | Scriva l’indirizzo e-mail con cui accede: le verrà inviato un codice per scegliere una nuova password. |
| `html.forgot.send` | Send the code | Invia il codice |
| `html.forgot.code` | Code | Codice |
| `html.forgot.another` | Send another code | Invia un altro codice |
| `html.forgot.back` | Back to sign in | Torna ad accedere |
| `forgot.sent` | If this address has an account, a code was sent to it by e-mail. Type the code here, with your new password. If you have never signed in, no code is sent: ask your Administrator to send the invitation again. | Se questo indirizzo ha un account, vi è stato inviato un codice per e-mail. Scriva qui il codice, insieme alla nuova password. Se non ha mai effettuato l’accesso, il codice non viene inviato: chieda all’Amministratore di inviarle di nuovo l’invito. |
| `forgot.codeEmpty` | Type the code you received by e-mail. | Scriva il codice ricevuto per e-mail. |
| `forgot.changed` | Password changed. Sign in with your new password. | Password modificata. Acceda con la nuova password. |

The failure sentence, 1 text; too many attempts, a password Cognito refuses, the network and
the server have the sentences the page already had:

| Key | English | Italian |
|---|---|---|
| `failures.reasons.code_refused` | This code is not correct, or it has expired. Check it, or send another code. | Questo codice non è corretto, oppure è scaduto. Lo controlli, oppure invii un altro codice. |

Cognito's mail with the code, 5 texts. A function gives it the person's language, as for the
invitation:

| Key | English | Italian |
|---|---|---|
| `MailTexts.passwordCode.subject` | Your code to choose a new password | Il suo codice per scegliere una nuova password |
| `MailTexts.passwordCode.hello` | Hello, a new password was asked for your account of the shared calendar. | Buongiorno, è stata chiesta una nuova password per il suo account del calendario condiviso. |
| `MailTexts.passwordCode.code` | Your code is {code}. | Il suo codice è {code}. |
| `MailTexts.passwordCode.next` | Type it in the page where you asked for it, with your new password. The code works once and expires in 1 hour. | Lo scriva nella pagina in cui lo ha chiesto, insieme alla nuova password. Il codice vale una sola volta e scade dopo 1 ora. |
| `MailTexts.passwordCode.unexpected` | If you did not ask for it, ignore this e-mail: your password stays as it is. | Se non lo ha chiesto lei, ignori questa e-mail: la sua password resta invariata. |

The doubts on the Italian, as the Product Owner settled them:

| Key | English | Italian | The doubt |
|---|---|---|---|
| `html.forgot.open` | Forgot your password? | Password dimenticata? | Kept: a question without a verb, as most Italian sites write it, so neither "lei" nor "tu" |
| `forgot.sent` | …a code was sent to it by e-mail. | …vi è stato inviato un codice per e-mail. | Changed from "gli è stato inviato": "vi" stands for the address, more formal. The sentence is long, on purpose: it must be the same for every address and still tell a person who never signed in what to do |
| `html.forgot.back` | Back to sign in | Torna ad accedere | Changed from "Torna all’accesso", which named the sign-in screen by a word not used elsewhere: a verb, as the other buttons, within the button’s 24 characters |
| `MailTexts.passwordCode.unexpected` | …your password stays as it is. | …la sua password resta invariata. | Changed from "resta quella di prima": shorter and more formal |
