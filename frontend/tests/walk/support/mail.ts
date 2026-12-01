import { resolve } from 'node:path';
import { calendarMailText, dailyMailText, mailTexts, mineMailText, type Language } from '@shared-calendar/shared';
import { MODE } from './mode';

// The mails the local stack's fake mail keeps (docs/COMMANDS.md section 3.5), and their Excel
// files read back: what a check of the mail looks at beside the page.

const FAKE_MAIL = 'http://localhost:8025';
const REPO = resolve(import.meta.dirname, '..', '..', '..', '..');

export type Mail = { to: string[]; subject: string; text?: string; html?: string; attachments: { fileName: string; content: string }[] };

// The mails sent to an address, in the order the fake mail keeps them.
export async function mailsTo(address: string): Promise<Mail[]> {
  const answer = await fetch(`${FAKE_MAIL}/mails?to=${encodeURIComponent(address)}`);
  if (!answer.ok) throw new Error(`The fake mail answered ${answer.status}.`);
  return ((await answer.json()) as { mails: Mail[] }).mails;
}

// A file of a mail, read as a sheet: its name and its rows, the first of them the headings.
export async function sheetOf(mail: Mail, fileName: string): Promise<{ name: string; rows: string[][] }> {
  const file = mail.attachments.find((attachment) => attachment.fileName === fileName);
  if (!file) throw new Error(`The mail holds no file ${fileName}: ${mail.attachments.map((attachment) => attachment.fileName).join(', ')}.`);
  // The reader is the back end's, found from the repository's root; a path held in a variable,
  // since the front end has no types for it.
  const reader = resolve(REPO, 'node_modules', 'read-excel-file', 'node', 'index.js');
  const { default: read } = (await import(reader)) as { default: (data: Buffer) => Promise<{ sheet: string; data: unknown[][] }[]> };
  const [sheet] = await read(Buffer.from(file.content, 'base64'));
  if (!sheet) throw new Error(`The file ${fileName} holds no sheet.`);
  return { name: sheet.sheet, rows: sheet.data.map((row) => row.map((cell) => (cell === null || cell === undefined ? '' : String(cell)))) };
}

// The words of a mail and of its file in the language of the run: an account takes the language
// of the page it first signs in on.
export const mailWords = mailTexts(MODE.language);
// The subject of the mail of a person's own appointments between two dates.
export const mineSubject = (from: string, to: string): string => mineMailText(MODE.language, { from, to, appointments: [], file: '' }).subject;

// The subject of the mail of a whole calendar between two dates.
export const calendarSubject = (name: string, from: string, to: string): string => calendarMailText(MODE.language, { name, from, to, count: 0, file: '' }).subject;

// The subject of a calendar's daily mail of a date, in the language its Administrator holds.
export const dailySubject = (language: Language, name: string, date: string): string =>
  dailyMailText(language, { name, date, nextCount: 0, backupFrom: date, nextFile: '', backupFile: '' }).subject;
