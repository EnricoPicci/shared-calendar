import { addDays, calendarMailText, dailyMailText, localDateOf, localTimeOf, mailTexts, mineMailText, readLanguage, waitingInvitationMailText, type Language } from '@shared-calendar/shared';
import type { Context } from 'aws-lambda';
import type { ZodError } from 'zod';
import { calendarConfig, listAppointments, readCalendar, readLink } from '../lib/calendarDb';
import { usersOfCalendar } from '../lib/calendarPeople';
import { getPerson, PersonNotFoundError, type Person } from '../lib/cognito';
import { appointmentsFile } from '../lib/excel';
import { log } from '../lib/logger';
import { finishDailyMark, getMailSettings, takeDailyMark, type DailyTake } from '../lib/mailDb';
import { DailyEvent, InvitationEvent, isDailyEvent, isInvitationEvent, MailerEvent } from '../lib/mailerEvent';
import { sendMail, XLSX_CONTENT_TYPE } from '../lib/ses';
import { INTERIM_CALENDAR_ID } from '../lib/interimCalendar';

/** What one run on demand ends with: the outcome of the log line, and the count of appointments sent. */
export type MailerResult = { outcome: 'sent' | 'invalid_event' | 'user_not_found'; appointmentCount?: number };

/**
 * What one daily run ends with (docs/EMAIL_ARCHITECTURE.md section 6.2): the outcome of the log line
 * and, when the run went as far as the mail, whether it went and the rows of the two files.
 */
export type DailyResult = {
  outcome:
    | 'sent' // the mail went to the calendar's Administrator
    | 'no_calendar' // the calendar does not exist, or is being deleted
    | 'no_recipient' // the mark was taken, but the Administrator has not accepted, or their account is gone
    | 'invalid_event'
    | 'mail_unavailable' // the stage is not `on`
    | 'switched_off' // the daily mail is off in the settings
    | 'not_the_hour' // an earlier hour, or a later one with no mark to take again
    | 'already_sent' // the day's mark is `sent`
    | 'in_progress'; // the day's mark is `sending`, younger than ten minutes
  date?: string;
  hour?: number;
  mailCount?: number;
  appointmentCount?: number;
  backupCount?: number;
};

/** What one run of the invitation ends with: the outcome of the log line. */
export type InvitationResult = { outcome: 'sent' | 'invalid_event' | 'user_not_found' };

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
// invitation of a person who has an account, below too. Any other is one mail on demand, of the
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
// Users of the calendar of its event, and of no other.
//
// A run that cannot succeed by being tried again (an event that is not one, an account deleted
// since) is a logged failure and sends nothing; any other failure is thrown, so that
// Lambda tries the run twice more and the mailer's errors count it. One log line per run
// (docs/EMAIL_ARCHITECTURE.md section 16): the kind, the calendar, the recipient's identifier, the
// range, the language's code, the count, the SES message id, the outcome; never an address, a
// name, a text or a file.
export const handler = async (event: unknown, context?: Pick<Context, 'awsRequestId'>): Promise<MailerResult | DailyResult | InvitationResult> => {
  if (isDailyEvent(event)) return daily(event, context);
  if (isInvitationEvent(event)) return invitation(event, context);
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
        ? calendarMailText(language, { from, to, count: appointments.length, file: fileName })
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

// The first day of the month before a local date's: the backup's first date
// (docs/EMAIL_ARCHITECTURE.md section 6.3). On 26 November 2026 it is 1 October 2026.
function firstOfLastMonth(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month === 1 ? `${year - 1}-12-01` : `${year}-${String(month - 1).padStart(2, '0')}-01`;
}

// The daily mail (docs/EMAIL_ARCHITECTURE.md sections 6.2 and 6.3), started every hour by the timer,
// sent at most once a day to the calendar's Administrator
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.2). The run goes in this order, the first stop
// deciding:
// 1. the event, then the stage: anything but `on` stops before anything is read, so a stack whose
//    mail is not ready never calls SES;
// 2. the calendar: one that does not exist, or is being deleted, stops, with nothing else read or
//    written;
// 3. the settings: switched off stops;
// 4. the hour in the calendar's time zone, with the day's mark. At the chosen hour the mark is
//    written when absent; at a later hour of the same day only a mark to take again lets the run go
//    on, so that a failed mail is tried again later that day; either way a mark is taken again from
//    `failed`, or from `sending` older than ten minutes. An earlier hour stops;
// 5. the recipient: the calendar's Administrator, at their own address, read in Cognito, in their
//    own language, else the installation's (docs/MULTILANGUAGE_ARCHITECTURE.md section 8). A
//    calendar whose Administrator has not accepted, or whose account is gone, gets no mail: the
//    day's mark is finished as sent, with no mail, and the log line names the identifier;
// 6. the two files: the next 7 days, booked only, and the backup from the 1st of last month, every
//    status, read up to today plus 366 days, beyond any booking horizon, with the names of the
//    calendar's Users in them;
// 7. the mail, with the text of shared/src/mail/texts.ts, then the mark `sent`.
// Any failure after the mark sets it `failed` and is thrown, so that Lambda tries the run again and
// the mailer's error alarm counts it; the retry finds the mark `failed` and takes it. One log line
// per run (docs/EMAIL_ARCHITECTURE.md section 16): the outcome, the calendar, the date, the hour,
// the Administrator's identifier, the mails sent, the language's code, the rows of the two files;
// never an address or a name.
async function daily(event: unknown, context?: Pick<Context, 'awsRequestId'>): Promise<DailyResult> {
  const started = Date.now();
  const invocationId = context?.awsRequestId ?? 'unknown';
  const done = (result: DailyResult, fields: Record<string, unknown> = {}): DailyResult => {
    const level = result.outcome === 'invalid_event' ? 'error' : result.outcome === 'no_recipient' || result.outcome === 'no_calendar' ? 'warn' : 'info';
    log(level, { requestId: invocationId, invocationId, kind: 'daily', calendarId: INTERIM_CALENDAR_ID, ...fields, ...result, durationMs: Date.now() - started });
    return result;
  };

  const parsed = DailyEvent.safeParse(event);
  if (!parsed.success) return done({ outcome: 'invalid_event' }, { problems: problemsOf(parsed.error) });
  if (parsed.data.now !== undefined && process.env.MAIL_ALLOW_NOW !== 'true') return done({ outcome: 'invalid_event' }, { problems: ['now'] });
  if (process.env.MAIL_STAGE !== 'on') return done({ outcome: 'mail_unavailable' });
  // "Now" is read once per run, or given by the event where that is allowed; the moment the mark
  // is finished is the clock's, or that same given "now".
  const given = parsed.data.now;
  const now = given ?? new Date(started).toISOString();
  const finished = () => given ?? new Date().toISOString();

  let date: string | undefined;
  let mark: { startedAt: string } | undefined;
  let mailCount = 0;
  try {
    const { timeZone } = calendarConfig();
    const calendar = await readCalendar(INTERIM_CALENDAR_ID);
    if (!calendar || calendar.state !== 'active') return done({ outcome: 'no_calendar' });
    date = localDateOf(now, timeZone);
    const hour = Number(localTimeOf(now, timeZone).slice(0, 2));
    const settings = await getMailSettings(INTERIM_CALENDAR_ID);
    if (!settings.dailyEnabled) return done({ outcome: 'switched_off', date, hour });
    if (hour < settings.dailyHour) return done({ outcome: 'not_the_hour', date, hour });

    const take: DailyTake = hour === settings.dailyHour ? 'hour' : 'retry';
    const taken = await takeDailyMark(INTERIM_CALENDAR_ID, date, take, now);
    if (!taken.taken) {
      const outcome = taken.state === 'sent' ? 'already_sent' : taken.state === 'sending' ? 'in_progress' : 'not_the_hour';
      return done({ outcome, date, hour });
    }
    mark = { startedAt: taken.startedAt };

    const userId = calendar.administratorId;
    const link = await readLink(INTERIM_CALENDAR_ID, userId);
    const recipient = link?.state === 'accepted' ? await personOrNull(userId) : null;
    if (!recipient) {
      await finishDailyMark(INTERIM_CALENDAR_ID, date, mark.startedAt, { state: 'sent', sesMessageIds: [], appointmentCount: 0, backupCount: 0 }, finished());
      return done({ outcome: 'no_recipient', date, hour, mailCount: 0 }, { userId });
    }
    const language = recipient.language ?? defaultLanguage();

    const today = date;
    const lastOfNext = addDays(today, 6);
    const backupFrom = firstOfLastMonth(today);
    const [{ appointments }, names] = await Promise.all([
      listAppointments(INTERIM_CALENDAR_ID, { from: backupFrom, to: addDays(today, 366) }, { owner: null, status: 'all' }, now),
      usersOfCalendar(INTERIM_CALENDAR_ID),
    ]);
    const next = appointments.filter(({ appointment: a }) => a.status === 'booked' && a.date >= today && a.date <= lastOfNext);
    const nextFile = mailTexts(language).files.next7Days(today);
    const backupFile = mailTexts(language).files.backup(backupFrom);
    const [nextContent, backupContent] = await Promise.all([appointmentsFile(language, next, timeZone, names), appointmentsFile(language, appointments, timeZone, names)]);
    const text = dailyMailText(language, { date: today, nextCount: next.length, backupFrom, nextFile, backupFile });
    const files = [
      { fileName: nextFile, contentType: XLSX_CONTENT_TYPE, content: nextContent },
      { fileName: backupFile, contentType: XLSX_CONTENT_TYPE, content: backupContent },
    ];

    const sesMessageIds = [await sendMail(recipient.email, text, files)];
    mailCount = 1;
    const counts = { appointmentCount: next.length, backupCount: appointments.length };
    const kept = await finishDailyMark(INTERIM_CALENDAR_ID, date, mark.startedAt, { state: 'sent', sesMessageIds, ...counts }, finished());
    return done({ outcome: 'sent', date, hour, mailCount, ...counts }, { userId, language, sesMessageIds, ...(!kept && { markTakenOver: true }) });
  } catch (err) {
    const name = nameOf(err);
    if (date !== undefined && mark !== undefined) {
      // The mark goes to `failed`, so that the retry takes it at once; should that write fail too,
      // the mark stays `sending` and is taken again after ten minutes.
      await finishDailyMark(INTERIM_CALENDAR_ID, date, mark.startedAt, { state: 'failed' }, finished()).catch(() => false);
    }
    log('error', { requestId: invocationId, invocationId, kind: 'daily', calendarId: INTERIM_CALENDAR_ID, date, mailCount, outcome: 'error', reason: name, durationMs: Date.now() - started });
    throw new Error(`The daily mail was not sent: ${name}`);
  }
}
