import { dateFormats } from '../language/formats';
import type { MailTexts } from './texts';

// The mails and the Excel files in English (docs/MULTILANGUAGE_ARCHITECTURE.md section 8).

// A local date written short, with its year: "Tue 1 Dec 2026".
const shortDate = dateFormats('en').shortDateWithYear;

// "1 appointment", "3 appointments".
const appointments = (count: number) => `${count} appointment${count === 1 ? '' : 's'}`;

const STATUSES = { booked: 'booked', cancelled: 'cancelled' } as const;

export const MAIL_TEXTS_EN: MailTexts = {
  footer: "This is an automatic e-mail. Replies reach the calendar's Administrator.",
  invitation: {
    subject: 'Your invitation to the shared calendar',
    hello: 'Hello, you have been invited to a shared calendar.',
    signIn: { before: 'Sign in at ', address: ' with your e-mail address, ', password: ', and this temporary password: ', after: '.' },
    next: 'You will be asked to choose your own password, then you can accept or decline the invitation. The temporary password works once and expires in 7 days.',
    privacy: 'How your personal data is handled: ',
    unexpected: 'If you did not expect this e-mail, ignore it.',
  },
  passwordCode: {
    subject: 'Your code to choose a new password',
    hello: 'Hello, a new password was asked for your account of the shared calendar.',
    code: { before: 'Your code is ', after: '.' },
    next: 'Type it in the page where you asked for it, with your new password. The code works once and expires in 1 hour.',
    unexpected: 'If you did not ask for it, ignore this e-mail: your password stays as it is.',
  },
  daily: ({ name, date, nextCount, backupFrom, nextFile, backupFile }) => ({
    subject: `Calendar "${name}": next 7 days and backup, ${shortDate(date)}`,
    paragraphs: [
      `The next 7 days hold ${appointments(nextCount)}.`,
      `Attached: ${nextFile}, the appointments booked from today for 7 days; ${backupFile}, the backup.`,
      `The backup covers every appointment from ${shortDate(backupFrom)} onwards.`,
    ],
  }),
  calendar: ({ name, from, to, count, file }) => ({
    subject: `Calendar "${name}", ${shortDate(from)} to ${shortDate(to)}`,
    paragraphs: [`The calendar from ${shortDate(from)} to ${shortDate(to)} holds ${appointments(count)}, booked and cancelled.`, `Attached: ${file}.`],
  }),
  mine: ({ from, to, appointments: lines, file }) => {
    const subject = `Your appointments, ${shortDate(from)} to ${shortDate(to)}`;
    if (lines.length === 0) return { subject, paragraphs: ['You have no appointments in this period.', `Attached: ${file}.`] };
    return {
      subject,
      paragraphs: [`Your appointments from ${shortDate(from)} to ${shortDate(to)}:`, `Attached: ${file}, the same list.`],
      items: lines.map((a) => `${shortDate(a.date)}, ${a.start}–${a.end}, ${a.type}, ${STATUSES[a.status]}`),
    };
  },
  waitingInvitation: ({ page, privacy }) => ({
    subject: 'An invitation is waiting for you',
    paragraphs: [`Hello, you have been invited to a calendar. Sign in at ${page} to accept or decline.`, `How your personal data is handled: ${privacy}`],
  }),
  closing: ({ name, count, file }) => ({
    subject: `Calendar "${name}": deleted, last backup`,
    paragraphs: [`The calendar "${name}" has been deleted, with everything it held.`, `Attached: ${file}, the last backup: its ${appointments(count)}, booked and cancelled.`],
  }),
  statuses: STATUSES,
  reasons: { cancelled: 'cancelled', changed: 'changed', user_removed: 'user removed' },
  headings: {
    date: 'Date',
    start: 'Start',
    end: 'End',
    type: 'Type',
    email: 'E-mail',
    givenName: 'First name',
    familyName: 'Last name',
    status: 'Status',
    cancelReason: 'Cancelled because',
    note: 'Note',
    bookedAt: 'Booked at',
  },
  sheet: 'Appointments',
  files: {
    calendar: (from, to) => `calendar-${from}-to-${to}.xlsx`,
    mine: (from, to) => `my-appointments-${from}-to-${to}.xlsx`,
    next7Days: (date) => `calendar-next-7-days-${date}.xlsx`,
    backup: (from) => `calendar-backup-from-${from}.xlsx`,
    closing: (date) => `calendar-last-backup-${date}.xlsx`,
  },
};
