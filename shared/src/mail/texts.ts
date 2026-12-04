import type { AppointmentStatus, CancelReason } from '../calendar/types';
import type { Language } from '../language/languages';
import { privacyAddress } from '../privacy';
import { MAIL_TEXTS_EN } from './texts.en';
import { MAIL_TEXTS_IT } from './texts.it';

// The texts of the mails the mailer sends and of the Excel files it attaches, in each language of
// the calendar (docs/MULTILANGUAGE_ARCHITECTURE.md section 8, docs/EMAIL_ARCHITECTURE.md section
// 6.6 and decision M17; the invitation to a person who has an account and the closing mail,
// docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.5). A mail is a subject, a plain-text body and an HTML body with the same
// words, marked with its language. The invitation to a person with no account and the code of a
// forgotten password are Cognito's mails, worded here and answered to Cognito by the invitation
// function (docs/MULTILANGUAGE_ARCHITECTURE.md section 7).

/** One mail's words. */
export type MailText = { subject: string; text: string; html: string };

/** One appointment as a line of a User's mail: its local date and times, its type, its status. */
export type MailLine = { date: string; start: string; end: string; type: string; status: AppointmentStatus };

/** The daily mail: the calendar's name, today's date, the count of the next 7 days, the backup's first date, the two files. */
export type DailyMailFacts = { name: string; date: string; nextCount: number; backupFrom: string; nextFile: string; backupFile: string };

/** The Administrator's calendar on demand: the calendar's name, the dates asked, the count, the file. */
export type CalendarMailFacts = { name: string; from: string; to: string; count: number; file: string };

/** A User's own appointments on demand: the dates asked, the appointments in order, the file. */
export type MineMailFacts = { from: string; to: string; appointments: MailLine[]; file: string };

/** The columns of an Excel file, in their order. */
export const EXCEL_COLUMNS = ['date', 'start', 'end', 'type', 'email', 'givenName', 'familyName', 'status', 'cancelReason', 'note', 'bookedAt'] as const;
export type ExcelColumn = (typeof EXCEL_COLUMNS)[number];

/** Cognito's invitation: what Cognito gives in the place of the username and of the temporary password, and the page's address. */
export type InvitationFacts = { username: string; password: string; page: string };

/** Cognito's mail of a forgotten password: what Cognito gives in the place of the code. */
export type PasswordCodeFacts = { code: string };

/** The mailer's invitation, to a person who already has an account: the page's address. */
export type WaitingInvitationFacts = { page: string };

/** The closing mail of a deleted calendar: its name, the count of its appointments, the file. */
export type ClosingMailFacts = { name: string; count: number; file: string };

/** Why the mail of a failing key is sent: the key's Anthropic account has no money left to spend, or Anthropic refuses the key. */
export const KEY_ALERT_REASONS = ['spend_limit', 'refused'] as const;
export type KeyAlertReason = (typeof KEY_ALERT_REASONS)[number];

/**
 * The mail of a failing Anthropic API key: why it fails, and whose key it is. A calendar's own
 * key comes with the calendar's name and with `goesOn`, whether the assistant goes on answering
 * in that calendar with the platform's key meanwhile; the platform's key with neither.
 */
export type KeyAlertMailFacts = { reason: KeyAlertReason } & ({ key: 'own'; name: string; goesOn: boolean } | { key: 'platform' });

/** A mail before it is put together: its subject, its paragraphs, and the items of a list after the first paragraph. */
export type MailParts = { subject: string; paragraphs: string[]; items?: string[] };

// The words of one language: one object of this type per language, so that a language with a text
// missing does not compile. A text that carries a value is a function of that value.
export type MailTexts = {
  // The last line of every mail the mailer sends: `noreply@` receives nothing, the Reply-To does.
  footer: string;
  // The words of Cognito's invitation, to a person who has no account yet, put together around
  // the page's link and the two values Cognito fills in.
  invitation: {
    subject: string;
    hello: string;
    // The sentence that holds the page's link, the address the person signs in with and the
    // temporary password: the words before the link, between the three, and after the password.
    signIn: { before: string; address: string; password: string; after: string };
    // What happens after the sign-in, and how long the temporary password lasts.
    next: string;
    // The words before the link to the privacy notice, which ends the mail.
    privacy: string;
    unexpected: string;
  };
  // The words of Cognito's mail to a person who forgot their password and asked the sign-in
  // screen for a code, put together around the code Cognito fills in.
  passwordCode: {
    subject: string;
    hello: string;
    // The sentence that holds the code: the words before it and after it.
    code: { before: string; after: string };
    // Where the code is typed, and how long it lasts.
    next: string;
    unexpected: string;
  };
  // The mailer's mails, from their facts. The subjects of the daily mail and of the
  // Administrator's calendar name the calendar, since a person may administer several
  // (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.2), and so does the closing mail's: the name
  // is a text a person typed, written between quotation marks wherever a mail holds it.
  daily: (facts: DailyMailFacts) => MailParts;
  calendar: (facts: CalendarMailFacts) => MailParts;
  mine: (facts: MineMailFacts) => MailParts;
  // The mailer's invitation, to a person who already has an account. It names no calendar and no
  // inviter: a mail is read on lock screens and forwarded, and the page shows both after the
  // sign-in (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.5).
  // `privacy` is the address of the privacy notice, which the mail gives in a line of its own.
  waitingInvitation: (facts: WaitingInvitationFacts & { privacy: string }) => MailParts;
  // The last backup of a deleted calendar, to its Administrator and to every super-user
  // (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2).
  closing: (facts: ClosingMailFacts) => MailParts;
  // The mail of a failing Anthropic API key, to the calendar's Administrator and to every
  // super-user, or to the super-users alone for the platform's key
  // (docs/CALENDAR_KEYS_ARCHITECTURE.md section 6.4). It never holds a key, or any character of one.
  keyAlert: (facts: KeyAlertMailFacts) => MailParts;
  // The words of an appointment's status and of the reason of a cancellation, in a mail's list and
  // in a file.
  statuses: Record<AppointmentStatus, string>;
  reasons: Record<CancelReason, string>;
  // The files: the headings of the columns, the sheet's name (31 characters at most, Excel's
  // limit), and the four file names, in plain letters, digits and `-` (docs/MULTILANGUAGE_ARCHITECTURE.md
  // decision L3).
  headings: Record<ExcelColumn, string>;
  sheet: string;
  files: {
    calendar: (from: string, to: string) => string;
    mine: (from: string, to: string) => string;
    next7Days: (date: string) => string;
    backup: (from: string) => string;
    // The closing mail's file, by the local date of the deletion. A calendar's name may hold any
    // character, so the file's name does not carry it.
    closing: (date: string) => string;
  };
};

const MAIL_TEXTS: Record<Language, MailTexts> = { en: MAIL_TEXTS_EN, it: MAIL_TEXTS_IT };

/** The words of the mails and the files of a language. */
export function mailTexts(language: Language): MailTexts {
  return MAIL_TEXTS[language];
}

// Text that goes into the HTML body: the five characters HTML gives a meaning, written as entities,
// so that a type's name or a file name is shown as typed and never read as markup.
const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// A subject is one line of a mail's header, and it may carry a calendar's name, a text a person
// typed: every control character and every line or paragraph separator in it becomes a space, so
// that no subject can break into a second line.
const oneLine = (subject: string) => subject.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ');

// A mail made of paragraphs, and of one list where `items` is given, after the first paragraph,
// with the footer last. The plain text puts a blank line between paragraphs and "- " before an
// item. The HTML is one block marked with the mail's language, so that a reader pronounces it
// rightly.
function mail(language: Language, { subject, paragraphs, items }: MailParts): MailText {
  const [first, ...rest] = [...paragraphs, mailTexts(language).footer];
  const textList = items === undefined ? [] : [items.map((item) => `- ${item}`).join('\n')];
  const htmlList = items === undefined ? [] : [`<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`];
  const text = [first!, ...textList, ...rest].join('\n\n') + '\n';
  const html = `<div lang="${language}">${[`<p>${escapeHtml(first!)}</p>`, ...htmlList, ...rest.map((p) => `<p>${escapeHtml(p)}</p>`)].join('\n')}</div>`;
  return { subject: oneLine(subject), text, html };
}

/**
 * Cognito's invitation, a subject and an HTML body: Cognito sends no plain text with it. The
 * username and the password are what Cognito gives in their place, `{username}` and `{####}`, which
 * it fills in after: the username with the person's e-mail address, the name they sign in with
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.5); the password never passes through this code.
 * It names no calendar, and it has no footer: a reply to it does not reach the Administrator who
 * invited. Its last line is the link to the privacy notice (docs/GDPR_ANALYSIS.md section 6, G1).
 */
export function invitationMailText(language: Language, { username, password, page }: InvitationFacts): { subject: string; html: string } {
  const { invitation: say } = mailTexts(language);
  const link = `<a href="${escapeHtml(page)}">${escapeHtml(page)}</a>`;
  const privacy = privacyAddress(page);
  const paragraphs = [
    escapeHtml(say.hello),
    `${escapeHtml(say.signIn.before)}${link}${escapeHtml(say.signIn.address)}${escapeHtml(username)}${escapeHtml(say.signIn.password)}${escapeHtml(password)}${escapeHtml(say.signIn.after)}`,
    escapeHtml(say.next),
    escapeHtml(say.unexpected),
    `${escapeHtml(say.privacy)}<a href="${escapeHtml(privacy)}">${escapeHtml(privacy)}</a>`,
  ];
  return { subject: say.subject, html: `<div lang="${language}">${paragraphs.map((p) => `<p>${p}</p>`).join('\n')}</div>` };
}

/**
 * Cognito's mail of a forgotten password, a subject and an HTML body
 * (docs/ARCHITECTURE.md section 6.11). The code is what Cognito gives in its place, `{####}`,
 * which it fills in after: the code never passes through this code. It names no calendar and has
 * no footer, as the invitation.
 */
export function passwordCodeMailText(language: Language, { code }: PasswordCodeFacts): { subject: string; html: string } {
  const { passwordCode: say } = mailTexts(language);
  const paragraphs = [
    escapeHtml(say.hello),
    `${escapeHtml(say.code.before)}${escapeHtml(code)}${escapeHtml(say.code.after)}`,
    escapeHtml(say.next),
    escapeHtml(say.unexpected),
  ];
  return { subject: say.subject, html: `<div lang="${language}">${paragraphs.map((p) => `<p>${p}</p>`).join('\n')}</div>` };
}

/** The daily mail to the Administrator, with its two files (docs/EMAIL_ARCHITECTURE.md section 6.3). */
export function dailyMailText(language: Language, facts: DailyMailFacts): MailText {
  return mail(language, mailTexts(language).daily(facts));
}

/** The whole calendar between two dates, to the Administrator who asked. */
export function calendarMailText(language: Language, facts: CalendarMailFacts): MailText {
  return mail(language, mailTexts(language).calendar(facts));
}

/** A User's own appointments between two dates, listed in the mail and in the file. */
export function mineMailText(language: Language, facts: MineMailFacts): MailText {
  return mail(language, mailTexts(language).mine(facts));
}

/** The mailer's invitation: an invitation to a calendar is waiting, where to sign in, and where the privacy notice is. */
export function waitingInvitationMailText(language: Language, facts: WaitingInvitationFacts): MailText {
  return mail(language, mailTexts(language).waitingInvitation({ ...facts, privacy: privacyAddress(facts.page) }));
}

/** The closing mail of a deleted calendar, with its last backup. */
export function closingMailText(language: Language, facts: ClosingMailFacts): MailText {
  return mail(language, mailTexts(language).closing(facts));
}

/** The mail of a failing Anthropic API key: a calendar's own, or the platform's. */
export function keyAlertMailText(language: Language, facts: KeyAlertMailFacts): MailText {
  return mail(language, mailTexts(language).keyAlert(facts));
}
