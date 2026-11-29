import type { Context } from 'aws-lambda';
import { listCalendars, type CalendarRecord } from '../lib/calendarDb';
import { startMailer } from '../lib/lambdaInvoke';
import { log } from '../lib/logger';
import { DailyStartEvent } from '../lib/mailerEvent';

/**
 * What one run of the starter ends with: `started` once the mailer was started for every active
 * calendar, with how many calendars there are and for how many the mailer was started (a calendar
 * being deleted is not started). `invalid_event`: the event is not the timer's. A run in which a
 * start failed answers nothing: it throws.
 */
export type DailyStarterResult = { outcome: 'started' | 'invalid_event'; calendarCount?: number; startedCount?: number; failedCount?: number };

// How many starts of the mailer are waited for at the same time. Each is one short call to Lambda,
// which only keeps the event; ten at a time start thousands of calendars inside the function's
// time limit without asking Lambda for hundreds of calls in the same moment.
const STARTS_AT_ONCE = 10;

// The error's name only: a message could quote what the request carried.
const nameOf = (err: unknown) => {
  const reason = (err as { name?: unknown } | null)?.name;
  return typeof reason === 'string' ? reason : 'Error';
};

// The starter of the daily mail (docs/EMAIL_ARCHITECTURE.md section 6.2): no route of its own. The
// hourly timer starts it, or `npm run mail:daily` on the local stack. It sends no mail and reads
// no person: it reads the calendars, all of them, and for each one that is `active` starts the
// mailer in the background with `{ kind: 'daily', calendarId }`, several starts at a time. Each
// calendar's mail is then a run of the mailer of its own, with its own time limit, retries and log
// line, and that run decides by the calendar's settings and its mark of the day whether this is
// the hour and whether the mail already went: the starter knows nothing of either.
//
// The event is the timer's, `{ kind: 'daily' }`. It may carry `now`, a whole minute as an instant,
// only where MAIL_ALLOW_NOW is `true` (the local stack, docs/EMAIL_ARCHITECTURE.md section 14.2),
// and passes it on to every calendar's run; anywhere else an event with `now` is refused. An event
// that is not one is a logged failure and starts nothing, since a retry would not mend it.
//
// A start that fails is counted and the others go on. When any failed, or the calendars could not
// be read, the run throws once every calendar was tried, so that Lambda tries the run twice more
// and the starter's error alarm counts it. The retry starts every calendar again: those whose mail
// went, or is going, answer `already_sent` or `in_progress` by their marks and send nothing twice.
//
// One log line per run: the count of calendars, of those started and of those that failed, with
// the names of the failures; never a calendar's name, and no calendar's identifier.
export const handler = async (event: unknown, context?: Pick<Context, 'awsRequestId'>): Promise<DailyStarterResult> => {
  const started = Date.now();
  const invocationId = context?.awsRequestId ?? 'unknown';
  const line = (level: 'info' | 'error', fields: Record<string, unknown>) => log(level, { requestId: invocationId, invocationId, kind: 'daily_start', ...fields, durationMs: Date.now() - started });

  const parsed = DailyStartEvent.safeParse(event);
  // Only the paths of what is wrong, each once, never a value: the event could hold anything.
  if (!parsed.success) {
    const problems = parsed.error.issues.flatMap((issue) => (issue.code === 'unrecognized_keys' ? issue.keys : [issue.path.join('.') || '(root)']));
    line('error', { outcome: 'invalid_event', problems: [...new Set(problems)] });
    return { outcome: 'invalid_event' };
  }
  const { now } = parsed.data;
  if (now !== undefined && process.env.MAIL_ALLOW_NOW !== 'true') {
    line('error', { outcome: 'invalid_event', problems: ['now'] });
    return { outcome: 'invalid_event' };
  }

  let calendars: CalendarRecord[];
  try {
    calendars = await listCalendars();
  } catch (err) {
    const name = nameOf(err);
    line('error', { outcome: 'error', reason: name });
    throw new Error(`The daily mail was not started: ${name}`);
  }

  // The calendars to start, taken one by one by STARTS_AT_ONCE workers until none is left.
  const waiting = calendars.filter((calendar) => calendar.state === 'active').map((calendar) => calendar.calendarId);
  const activeCount = waiting.length;
  const failures = new Set<string>();
  let failedCount = 0;
  const worker = async () => {
    for (let calendarId = waiting.pop(); calendarId !== undefined; calendarId = waiting.pop()) {
      try {
        await startMailer({ kind: 'daily', calendarId, ...(now !== undefined && { now }) });
      } catch (err) {
        failedCount += 1;
        failures.add(nameOf(err));
      }
    }
  };
  await Promise.all(Array.from({ length: STARTS_AT_ONCE }, worker));

  const counts = { calendarCount: calendars.length, startedCount: activeCount - failedCount, failedCount };
  if (failedCount > 0) {
    line('error', { outcome: 'error', ...counts, reasons: [...failures].sort() });
    throw new Error(`The daily mail was not started for ${failedCount} of ${activeCount} calendars`);
  }
  line('info', { outcome: 'started', ...counts });
  return { outcome: 'started', ...counts };
};
