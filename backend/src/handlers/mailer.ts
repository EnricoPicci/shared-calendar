import { addDays, calendarMailText, closingMailText, dailyMailText, localDateOf, localTimeOf, mailTexts, mineMailText, readLanguage, waitingInvitationMailText, type Language, type MailText } from '@shared-calendar/shared';
import type { Context } from 'aws-lambda';
import type { ZodError } from 'zod';
import { calendarConfig, listAppointments, listCalendars, markClosingMailSent, readCalendar, readLink, type CalendarRecord } from '../lib/calendarDb';
import { usersOfCalendar } from '../lib/calendarPeople';
import { getPerson, listSuperusers, PersonNotFoundError, type Person } from '../lib/cognito';
import { appointmentsFile } from '../lib/excel';
import { startEraser } from '../lib/lambdaInvoke';
import { log } from '../lib/logger';
import { finishDailyMark, getMailSettings, takeDailyMark, type DailyTake } from '../lib/mailDb';
import { ClosingEvent, DailyEvent, InvitationEvent, isClosingEvent, isDailyEvent, isInvitationEvent, MailerEvent } from '../lib/mailerEvent';
import { sendMail, XLSX_CONTENT_TYPE, type MailAttachment } from '../lib/ses';

/**
 * What one run on demand ends with: the outcome of the log line, and the count of appointments
 * sent. `no_calendar`: the calendar of the event does not exist, or is being deleted.
 */
export type MailerResult = { outcome: 'sent' | 'invalid_event' | 'no_calendar' | 'user_not_found'; appointmentCount?: number };

/**
 * What the daily run did for one calendar (docs/EMAIL_ARCHITECTURE.md section 6.2): the outcome of
 * that calendar's log line and, when the run went as far as the mail, whether it went and the rows
 * of the two files. Identifiers and counts only.
 */
export type DailyCalendarResult = {
  calendarId: string;
  outcome:
    | 'sent' // the mail went to the calendar's Administrator
    | 'no_calendar' // the calendar is being deleted
    | 'no_recipient' // the mark was taken, but the Administrator has not accepted, or their account is gone
    | 'switched_off' // the daily mail is off in the calendar's settings
    | 'not_the_hour' // an earlier hour, or a later one with no mark to take again
    | 'already_sent' // the day's mark is `sent`
    | 'in_progress' // the day's mark is `sending`, younger than ten minutes
    | 'error'; // a read, the mail or a write failed: the mark is `failed`, and the run throws at its end
  mailCount?: number;
  appointmentCount?: number;
  backupCount?: number;
};

/**
 * What one daily run ends with: `done` once every calendar was gone through and none failed, with
 * the local date and hour of the run, how many calendars there are, how many got their mail, how
 * many were passed over, and each calendar's own result. A run in which a calendar failed answers
 * nothing: it throws.
 */
export type DailyResult = {
  outcome:
    | 'done'
    | 'invalid_event'
    | 'mail_unavailable'; // the stage is not `on`
  date?: string;
  hour?: number;
  calendarCount?: number;
  sentCount?: number;
  skippedCount?: number;
  calendars?: DailyCalendarResult[];
};

/** What one run of the invitation ends with: the outcome of the log line. */
export type InvitationResult = { outcome: 'sent' | 'invalid_event' | 'user_not_found' };

/**
 * What one run of the closing mail ends with: the outcome of the log line and, when the mails
 * went, how many and the rows of their file. `already_sent`: the mails went in an earlier run, and
 * this one started the eraser alone. `no_calendar`: the calendar is gone, or is not being deleted.
 */
export type ClosingResult = { outcome: 'sent' | 'already_sent' | 'invalid_event' | 'no_calendar'; mailCount?: number; appointmentCount?: number };

// The installation's language, for a recipient whose account holds none
// (docs/MULTILANGUAGE_ARCHITECTURE.md section 4.3): the stack's parameter `DefaultLanguage`, given
// as DEFAULT_LANGUAGE. The template allows only the calendar's languages; English when it is unset,
// as on the local stack.
const defaultLanguage = (): Language => readLanguage(process.env.DEFAULT_LANGUAGE) ?? 'en';

// Only the paths of what is wrong in an event, and the names of unknown fields, never a value: the
// event could hold anything.
const problemsOf = (error: ZodError) =>
  error.issues.flatMap((issue) => (issue.code === 'unrecognized_keys' ? issue.keys.map((key) => [...issue.path, key].join('.')) : [issue.path.join('.') || '(root)']));

// The error's name only: a refusal of SES can quote the addresses it refused in its message, and
// Lambda writes a thrown error into the log, so the error thrown again carries the name alone.
const nameOf = (err: unknown) => {
  const reason = (err as { name?: unknown } | null)?.name;
  return typeof reason === 'string' ? reason : 'Error';
};

// The mailer (docs/EMAIL_ARCHITECTURE.md section 6.1). An event of the kind `daily`, from the hourly
// timer or `npm run mail:daily`, is the daily mail, below; one of the kind `invitation` is the
// invitation of a person who has an account, and one of the kind `closing` the last backup of a
// calendar being deleted, below too. Any other is one mail on demand, of the
// kind `calendar` (every appointment of the range, to the Administrator who asked) or `mine` (a
// User's own appointments of the range, listed in the mail and in the file), for the calendar its
// event names. It is started in the background by POST /calendars/{calendarId}/mail, with the
// calendar of that path, or by hand with `npm run mail:send`, never by a person's request.
//
// The event is checked first: one that names no calendar, or whose calendar is not an identifier,
// is not an event, and nothing is read for it. The address is read in Cognito, by the identifier
// of the event, never taken from the event, so a mail goes only to the account's own address
// (docs/EMAIL_ARCHITECTURE.md decision M10), and so is the recipient's language, else the
// installation's: the mail, its file and the file's name are in it
// (docs/MULTILANGUAGE_ARCHITECTURE.md section 8). The appointments are read through the calendar's
// own code, every status (docs/EMAIL_ARCHITECTURE.md section 6.4); the names in the Administrator's
// file are those of the calendar's Users (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.2), and
// the texts are those of shared/src/mail/texts.ts. The mailer has no caller to check: the route
// asked the gate before it started the run. It reads the appointments, the type names and the
// Users of the calendar of its event, and of no other. That calendar is read first: one that is
// gone, or is being deleted, gets no mail (`no_calendar`); its name goes into the subject of the
// Administrator's mail, since a person may administer several
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.2).
//
// A run that cannot succeed by being tried again (an event that is not one, a calendar or an
// account deleted since) is a logged failure and sends nothing; any other failure is thrown, so that
// Lambda tries the run twice more and the mailer's errors count it. One log line per run
// (docs/EMAIL_ARCHITECTURE.md section 16): the kind, the calendar, the recipient's identifier, the
// range, the language's code, the count, the SES message id, the outcome; never an address, a
// name, a text or a file.
export const handler = async (event: unknown, context?: Pick<Context, 'awsRequestId'>): Promise<MailerResult | DailyResult | InvitationResult | ClosingResult> => {
  if (isDailyEvent(event)) return daily(event, context);
  if (isInvitationEvent(event)) return invitation(event, context);
  if (isClosingEvent(event)) return closing(event, context);
  const started = Date.now();
  const now = new Date(started).toISOString();
  const invocationId = context?.awsRequestId ?? 'unknown';
  const done = (result: MailerResult, fields: Record<string, unknown>): MailerResult => {
    const level = result.outcome === 'sent' ? 'info' : 'error';
    log(level, { requestId: 'unknown', invocationId, ...fields, outcome: result.outcome, durationMs: Date.now() - started });
    return result;
  };

  const parsed = MailerEvent.safeParse(event);
  if (!parsed.success) return done({ outcome: 'invalid_event' }, { problems: problemsOf(parsed.error) });
  const { kind, calendarId, sub, role, from, to, requestId } = parsed.data;
  const fields = { requestId, kind, calendarId, userId: sub, role, from, to };

  try {
    const { timeZone } = calendarConfig();
    const calendar = await readCalendar(calendarId);
    if (!calendar || calendar.state !== 'active') return done({ outcome: 'no_calendar' }, fields);
    const person = await personOrNull(sub);
    if (!person) return done({ outcome: 'user_not_found' }, fields);
    const address = person.email;
    const language = person.language ?? defaultLanguage();

    const owner = kind === 'mine' ? { userId: sub } : null;
    const [{ appointments }, names] = await Promise.all([
      listAppointments(calendarId, { from, to }, { owner, status: 'all' }, now),
      kind === 'calendar' ? usersOfCalendar(calendarId) : Promise.resolve(null),
    ]);
    const files = mailTexts(language).files;
    const fileName = kind === 'calendar' ? files.calendar(from, to) : files.mine(from, to);
    const text =
      kind === 'calendar'
        ? calendarMailText(language, { name: calendar.name, from, to, count: appointments.length, file: fileName })
        : mineMailText(language, {
            from,
            to,
            file: fileName,
            appointments: appointments.map(({ appointment: a }) => ({ date: a.date, start: localTimeOf(a.start, timeZone), end: localTimeOf(a.end, timeZone), type: a.typeName, status: a.status })),
          });
    const content = await appointmentsFile(language, appointments, timeZone, names);
    const sesMessageId = await sendMail(address, text, [{ fileName, contentType: XLSX_CONTENT_TYPE, content }]);
    return done({ outcome: 'sent', appointmentCount: appointments.length }, { ...fields, language, appointmentCount: appointments.length, sesMessageId });
  } catch (err) {
    const name = nameOf(err);
    log('error', { ...fields, invocationId, outcome: 'error', reason: name, durationMs: Date.now() - started });
    throw new Error(`The mail was not sent: ${name}`);
  }
};

// A person's account, or null when no account has the identifier; any other failure is thrown.
async function personOrNull(id: string): Promise<Person | null> {
  try {
    return await getPerson(id);
  } catch (err) {
    if (err instanceof PersonNotFoundError) return null;
    throw err;
  }
}

// The mailer's invitation (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 5.1 and 5.5), started in
// the background by the routes that invite a person who already has an account, or send their
// invitation again: one mail saying that an invitation to a calendar is waiting and where to sign
// in, with no file. It names no calendar and no inviter, and reads no calendar. The address is
// read in Cognito, by the identifier of the event, and so is the person's language, else the
// installation's; the page's address is the stack's, given as PAGE_ADDRESS.
//
// As for a mail on demand, an event that is not one and an account deleted since are logged
// failures that send nothing; any other failure, a missing PAGE_ADDRESS among them, is thrown, so
// that Lambda tries the run twice more and the mailer's errors count it. One log line per run: the
// kind, the person's identifier, the language's code, the SES message id, the outcome; never an
// address or a text.
async function invitation(event: unknown, context?: Pick<Context, 'awsRequestId'>): Promise<InvitationResult> {
  const started = Date.now();
  const invocationId = context?.awsRequestId ?? 'unknown';
  const done = (result: InvitationResult, fields: Record<string, unknown>): InvitationResult => {
    const level = result.outcome === 'sent' ? 'info' : 'error';
    log(level, { requestId: 'unknown', invocationId, kind: 'invitation', ...fields, outcome: result.outcome, durationMs: Date.now() - started });
    return result;
  };

  const parsed = InvitationEvent.safeParse(event);
  if (!parsed.success) return done({ outcome: 'invalid_event' }, { problems: problemsOf(parsed.error) });
  const { sub, requestId } = parsed.data;
  const fields = { requestId, userId: sub };

  try {
    const page = process.env.PAGE_ADDRESS;
    if (!page) throw new MailerSetupError('PAGE_ADDRESS is not set');
    const person = await personOrNull(sub);
    if (!person) return done({ outcome: 'user_not_found' }, fields);
    const language = person.language ?? defaultLanguage();
    const sesMessageId = await sendMail(person.email, waitingInvitationMailText(language, { page }), []);
    return done({ outcome: 'sent' }, { ...fields, language, sesMessageId });
  } catch (err) {
    const name = nameOf(err);
    log('error', { ...fields, invocationId, kind: 'invitation', outcome: 'error', reason: name, durationMs: Date.now() - started });
    throw new Error(`The invitation was not sent: ${name}`);
  }
}

// A variable of the mailer's environment is missing: a broken deployment, named in the log line.
class MailerSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MailerSetupError';
  }
}

// The closing mail of a calendar being deleted (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2,
// steps 2 and 3), started in the background by DELETE /calendars/{calendarId} once the calendar is
// marked `deleting`: the last backup, one Excel file of every appointment the calendar holds, every
// status and every date, with the names of its Users as the daily backup has them. The run goes in
// this order:
// 1. the event, then the calendar: one that is gone, or is not `deleting`, gets nothing;
// 2. a calendar whose closing mail already went (its item says when) gets no second mail: the run
//    starts the eraser and ends;
// 3. the recipients: the calendar's Administrator, if their link is accepted and their account
//    exists, and every super-user, each at their own address, read in Cognito, a person once.
//    With nobody to write to the run throws: no backup, no deletion;
// 4. the file, built once per language among the recipients, and one mail a recipient, in their
//    own language, else the installation's;
// 5. once every mail is handed to SES, the calendar's item is marked, and the eraser is started,
//    which deletes everything the calendar holds.
// Any failure is thrown, so that Lambda tries the run twice more and the mailer's errors count it;
// the calendar stays `deleting`, and a second DELETE starts the run again. A failure before the
// mark, at the second recipient or in the write of the mark itself, leaves no mark: the next run
// sends every mail again, and whoever got theirs gets it twice. That is accepted: a backup twice
// is better than a calendar erased with a backup that did not go. One log line per run: the
// calendar's identifier, the count of mails, the rows of the file, the languages' codes, the SES
// message ids, the outcome; never an address, a name, the calendar's included, or a text.
async function closing(event: unknown, context?: Pick<Context, 'awsRequestId'>): Promise<ClosingResult> {
  const started = Date.now();
  const now = new Date(started).toISOString();
  const invocationId = context?.awsRequestId ?? 'unknown';
  const done = (result: ClosingResult, fields: Record<string, unknown>): ClosingResult => {
    const level = result.outcome === 'invalid_event' ? 'error' : result.outcome === 'no_calendar' ? 'warn' : 'info';
    log(level, { requestId: 'unknown', invocationId, kind: 'closing', ...fields, ...result, durationMs: Date.now() - started });
    return result;
  };

  const parsed = ClosingEvent.safeParse(event);
  if (!parsed.success) return done({ outcome: 'invalid_event' }, { problems: problemsOf(parsed.error) });
  const { calendarId, requestId } = parsed.data;
  const fields = { requestId, calendarId };

  let mailCount = 0;
  try {
    const { timeZone } = calendarConfig();
    // Checked before any mail: a stack that cannot start the eraser sends no closing mail.
    if (!process.env.ERASER_FUNCTION) throw new MailerSetupError('ERASER_FUNCTION is not set');
    const calendar = await readCalendar(calendarId);
    if (!calendar || calendar.state !== 'deleting') return done({ outcome: 'no_calendar' }, fields);
    if (calendar.closingMailAt !== undefined) {
      await startEraser({ calendarId, requestId });
      return done({ outcome: 'already_sent' }, fields);
    }

    const link = await readLink(calendarId, calendar.administratorId);
    const [administrator, superusers, { appointments }, names] = await Promise.all([
      link?.state === 'accepted' ? personOrNull(calendar.administratorId) : Promise.resolve(null),
      listSuperusers(),
      listAppointments(calendarId, { all: true }, { owner: null, status: 'all' }, now),
      usersOfCalendar(calendarId),
    ]);
    // By identifier, so that an Administrator who is also a super-user gets one mail.
    const recipients = [...new Map([...(administrator ? [administrator] : []), ...superusers].map((person) => [person.id, person])).values()];
    if (recipients.length === 0) throw new NoRecipientError();

    const languageOf = (person: Person) => person.language ?? defaultLanguage();
    const languages = [...new Set(recipients.map(languageOf))].sort();
    const date = localDateOf(now, timeZone);
    const mails = new Map<Language, { text: MailText; files: MailAttachment[] }>();
    for (const language of languages) {
      const fileName = mailTexts(language).files.closing(date);
      const content = await appointmentsFile(language, appointments, timeZone, names);
      mails.set(language, { text: closingMailText(language, { name: calendar.name, count: appointments.length, file: fileName }), files: [{ fileName, contentType: XLSX_CONTENT_TYPE, content }] });
    }

    const sesMessageIds: string[] = [];
    for (const recipient of recipients) {
      const mail = mails.get(languageOf(recipient))!;
      sesMessageIds.push(await sendMail(recipient.email, mail.text, mail.files));
      mailCount += 1;
    }
    const counts = { mailCount, appointmentCount: appointments.length };
    // False when the calendar went meanwhile: another run erased it, and there is nothing to start.
    if (!(await markClosingMailSent(calendarId, now))) return done({ outcome: 'no_calendar', ...counts }, { ...fields, languages, sesMessageIds });
    await startEraser({ calendarId, requestId });
    return done({ outcome: 'sent', ...counts }, { ...fields, languages, sesMessageIds });
  } catch (err) {
    const name = nameOf(err);
    log('error', { ...fields, invocationId, kind: 'closing', outcome: 'error', mailCount, reason: name, durationMs: Date.now() - started });
    throw new Error(`The closing of the calendar did not finish: ${name}`);
  }
}

// The closing mail has nobody to go to: no Administrator who accepted and no super-user.
class NoRecipientError extends Error {
  constructor() {
    super('The closing mail has no recipient');
    this.name = 'NoRecipientError';
  }
}

// The first day of the month before a local date's: the backup's first date
// (docs/EMAIL_ARCHITECTURE.md section 6.3). On 26 November 2026 it is 1 October 2026.
function firstOfLastMonth(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month === 1 ? `${year - 1}-12-01` : `${year}-${String(month - 1).padStart(2, '0')}-01`;
}

// What every calendar of one daily run shares: the run's "now", the moment a mark is finished, the
// local date and hour of that "now" in the calendars' time zone, and the id of the invocation.
type DailyRun = { now: string; finished: () => string; date: string; hour: number; timeZone: string; invocationId: string };

// The daily mail (docs/EMAIL_ARCHITECTURE.md sections 6.2 and 6.3), started every hour by the
// timer: one mail a day per calendar, to that calendar's Administrator, at the hour of that
// calendar's settings (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.2 and decision K20). A
// super-user gets none. The run goes in this order:
// 1. the event, then the stage: anything but `on` stops before anything is read, so a stack whose
//    mail is not ready never calls SES;
// 2. the calendars, all of them, in one read;
// 3. each calendar, one after the other, as `dailyOfCalendar` below does it. A calendar that fails
//    does not stop the others: its own mark is set `failed`, its own log line says why, and the
//    run goes on with the next.
// When at least one calendar failed, the run throws once every calendar was tried, so that Lambda
// tries the run again and the mailer's error alarm counts it; the retry finds the marks of the
// others `sent` and sends nothing twice. A failure in reading the calendars is thrown at once.
// One log line per calendar and one for the run: the outcome, the date, the hour, how many
// calendars there are, how many got their mail, were passed over, failed.
async function daily(event: unknown, context?: Pick<Context, 'awsRequestId'>): Promise<DailyResult> {
  const started = Date.now();
  const invocationId = context?.awsRequestId ?? 'unknown';
  const line = (level: 'info' | 'error', fields: Record<string, unknown>) => log(level, { requestId: invocationId, invocationId, kind: 'daily', ...fields, durationMs: Date.now() - started });
  const stopped = (outcome: 'invalid_event' | 'mail_unavailable', fields: Record<string, unknown> = {}): DailyResult => {
    line(outcome === 'invalid_event' ? 'error' : 'info', { ...fields, outcome });
    return { outcome };
  };

  const parsed = DailyEvent.safeParse(event);
  if (!parsed.success) return stopped('invalid_event', { problems: problemsOf(parsed.error) });
  if (parsed.data.now !== undefined && process.env.MAIL_ALLOW_NOW !== 'true') return stopped('invalid_event', { problems: ['now'] });
  if (process.env.MAIL_STAGE !== 'on') return stopped('mail_unavailable');
  // "Now" is read once per run, or given by the event where that is allowed; the moment a mark is
  // finished is the clock's, or that same given "now".
  const given = parsed.data.now;
  const now = given ?? new Date(started).toISOString();
  const finished = () => given ?? new Date().toISOString();

  let run: DailyRun;
  let calendars: CalendarRecord[];
  try {
    const { timeZone } = calendarConfig();
    run = { now, finished, date: localDateOf(now, timeZone), hour: Number(localTimeOf(now, timeZone).slice(0, 2)), timeZone, invocationId };
    calendars = await listCalendars();
  } catch (err) {
    const name = nameOf(err);
    line('error', { outcome: 'error', reason: name });
    throw new Error(`The daily mail was not sent: ${name}`);
  }

  const results: DailyCalendarResult[] = [];
  for (const calendar of calendars) results.push(await dailyOfCalendar(calendar, run));

  const sentCount = results.filter((r) => r.outcome === 'sent').length;
  const failedCount = results.filter((r) => r.outcome === 'error').length;
  const counts = { date: run.date, hour: run.hour, calendarCount: results.length, sentCount, skippedCount: results.length - sentCount - failedCount };
  if (failedCount > 0) {
    line('error', { outcome: 'error', ...counts, failedCount });
    throw new Error(`The daily mail was not sent for ${failedCount} of ${results.length} calendars`);
  }
  line('info', { outcome: 'done', ...counts, failedCount });
  return { outcome: 'done', ...counts, calendars: results };
}

// One calendar of the daily run. It reads and writes that calendar's own settings, mark,
// Administrator, appointments and Users, and nothing of another calendar. The first stop decides:
// 1. the calendar's state: one that is being deleted stops, with nothing read or written;
// 2. its settings: switched off stops;
// 3. the hour against the hour of its settings, with its mark of the day. At the chosen hour the
//    mark is written when absent; at a later hour of the same day only a mark to take again lets
//    the run go on, so that a failed mail is tried again later that day; either way a mark is
//    taken again from `failed`, or from `sending` older than ten minutes. An earlier hour stops;
// 4. the recipient: the calendar's Administrator, at their own address, read in Cognito, in their
//    own language, else the installation's (docs/MULTILANGUAGE_ARCHITECTURE.md section 8). A
//    calendar whose Administrator has not accepted, or whose account is gone, gets no mail: the
//    day's mark is finished as sent, with no mail, and the log line names the identifier;
// 5. the two files: the next 7 days, booked only, and the backup from the 1st of last month, every
//    status, read up to today plus 366 days, beyond any booking horizon, with the names of the
//    calendar's Users in them;
// 6. the mail, with the text of shared/src/mail/texts.ts and the calendar's name in its subject,
//    then the mark `sent`.
// It never throws: any failure sets the mark, once taken, to `failed`, is logged with the error's
// name, and is answered as the outcome `error`, which the run counts. One log line
// (docs/EMAIL_ARCHITECTURE.md section 16): the outcome, the calendar's identifier, the date, the
// hour, the Administrator's identifier, the mails sent, the language's code, the rows of the two
// files, the time this calendar took; never an address or a name, the calendar's own included.
async function dailyOfCalendar(calendar: CalendarRecord, run: DailyRun): Promise<DailyCalendarResult> {
  const started = Date.now();
  const { calendarId } = calendar;
  const { now, finished, date, hour, timeZone, invocationId } = run;
  const done = (result: Omit<DailyCalendarResult, 'calendarId'>, fields: Record<string, unknown> = {}): DailyCalendarResult => {
    const level = result.outcome === 'error' ? 'error' : result.outcome === 'no_recipient' ? 'warn' : 'info';
    log(level, { requestId: invocationId, invocationId, kind: 'daily', calendarId, date, hour, ...fields, ...result, durationMs: Date.now() - started });
    return { calendarId, ...result };
  };

  let mark: { startedAt: string } | undefined;
  let mailCount = 0;
  try {
    if (calendar.state !== 'active') return done({ outcome: 'no_calendar' });
    const settings = await getMailSettings(calendarId);
    if (!settings.dailyEnabled) return done({ outcome: 'switched_off' });
    if (hour < settings.dailyHour) return done({ outcome: 'not_the_hour' });

    const take: DailyTake = hour === settings.dailyHour ? 'hour' : 'retry';
    const taken = await takeDailyMark(calendarId, date, take, now);
    if (!taken.taken) return done({ outcome: taken.state === 'sent' ? 'already_sent' : taken.state === 'sending' ? 'in_progress' : 'not_the_hour' });
    mark = { startedAt: taken.startedAt };

    const userId = calendar.administratorId;
    const link = await readLink(calendarId, userId);
    const recipient = link?.state === 'accepted' ? await personOrNull(userId) : null;
    if (!recipient) {
      await finishDailyMark(calendarId, date, mark.startedAt, { state: 'sent', sesMessageIds: [], appointmentCount: 0, backupCount: 0 }, finished());
      return done({ outcome: 'no_recipient', mailCount: 0 }, { userId });
    }
    const language = recipient.language ?? defaultLanguage();

    const today = date;
    const lastOfNext = addDays(today, 6);
    const backupFrom = firstOfLastMonth(today);
    const [{ appointments }, names] = await Promise.all([
      listAppointments(calendarId, { from: backupFrom, to: addDays(today, 366) }, { owner: null, status: 'all' }, now),
      usersOfCalendar(calendarId),
    ]);
    const next = appointments.filter(({ appointment: a }) => a.status === 'booked' && a.date >= today && a.date <= lastOfNext);
    const nextFile = mailTexts(language).files.next7Days(today);
    const backupFile = mailTexts(language).files.backup(backupFrom);
    const [nextContent, backupContent] = await Promise.all([appointmentsFile(language, next, timeZone, names), appointmentsFile(language, appointments, timeZone, names)]);
    const text = dailyMailText(language, { name: calendar.name, date: today, nextCount: next.length, backupFrom, nextFile, backupFile });
    const files = [
      { fileName: nextFile, contentType: XLSX_CONTENT_TYPE, content: nextContent },
      { fileName: backupFile, contentType: XLSX_CONTENT_TYPE, content: backupContent },
    ];

    const sesMessageIds = [await sendMail(recipient.email, text, files)];
    mailCount = 1;
    const counts = { appointmentCount: next.length, backupCount: appointments.length };
    const kept = await finishDailyMark(calendarId, date, mark.startedAt, { state: 'sent', sesMessageIds, ...counts }, finished());
    return done({ outcome: 'sent', mailCount, ...counts }, { userId, language, sesMessageIds, ...(!kept && { markTakenOver: true }) });
  } catch (err) {
    if (mark !== undefined) {
      // The mark goes to `failed`, so that the retry takes it at once; should that write fail too,
      // the mark stays `sending` and is taken again after ten minutes.
      await finishDailyMark(calendarId, date, mark.startedAt, { state: 'failed' }, finished()).catch(() => false);
    }
    return done({ outcome: 'error', mailCount }, { reason: nameOf(err) });
  }
}
