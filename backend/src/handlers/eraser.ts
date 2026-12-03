import type { Context } from 'aws-lambda';
import type { ZodError } from 'zod';
import { endAccountIfUnlinked } from '../lib/accountEnd';
import { assistantKeyStoreConfig, removeStoredAssistantKey } from '../lib/assistantKeyStore';
import { calendarConfig, ERASE_KINDS, eraseCalendarItself, eraseCalendarPage, eraseLink, eraseLinkUnderPerson, linksOfCalendar, readCalendar, type EraseKind } from '../lib/calendarDb';
import { log } from '../lib/logger';
import { eraseCalendarMailPage, mailConfig } from '../lib/mailDb';
import { EraserEvent } from '../lib/mailerEvent';

/** How many items of each kind a run deleted: the calendar's kinds, its links, and its items in the table `mail`. */
export type ErasedCounts = Record<EraseKind | 'links' | 'mail', number>;

/**
 * What one run ends with: the outcome of the log line and what it deleted. `erased`: nothing of
 * the calendar is left. `no_calendar`: no calendar has the identifier, which is also how a run
 * ends when another one finished the erasing first. `not_deleting`: the calendar is `active`, and
 * nothing of it was touched.
 */
export type EraserResult = {
  outcome: 'erased' | 'invalid_event' | 'no_calendar' | 'not_deleting';
  deleted?: ErasedCounts;
  accountsEnded?: number;
  accountsNotEnded?: number;
};

// A run goes through the calendar's kinds and links again until one whole pass finds nothing. Two
// passes are the rule; more only while something still writes into the calendar.
export const MAX_PASSES = 5;

// A run stops itself this long before Lambda would cut it off, so that it can write its log line
// and throw, for Lambda's retry to go on.
export const TIME_KEPT_MS = 20_000;

// Only the paths of what is wrong in an event, and the names of unknown fields, never a value.
const problemsOf = (error: ZodError) =>
  error.issues.flatMap((issue) => (issue.code === 'unrecognized_keys' ? issue.keys.map((key) => [...issue.path, key].join('.')) : [issue.path.join('.') || '(root)']));

// The error's name only: a message of Cognito's can quote a person's address, and Lambda writes a
// thrown error into the log.
const nameOf = (err: unknown) => {
  const reason = (err as { name?: unknown } | null)?.name;
  return typeof reason === 'string' ? reason : 'Error';
};

// The run has too little time left to go on.
class OutOfTimeError extends Error {
  constructor() {
    super('The run is out of time');
    this.name = 'OutOfTimeError';
  }
}

// Something kept writing into the calendar: every pass found items to delete.
class StillWrittenError extends Error {
  constructor() {
    super(`The calendar still held items after ${MAX_PASSES} passes`);
    this.name = 'StillWrittenError';
  }
}

// The calendar stopped being `deleting` under the run: gone, when another run finished first.
class NotDeletingError extends Error {}

// The eraser (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2, steps 3 and 4), started in the
// background by the mailer once the closing mail of a calendar is sent: it deletes everything the
// calendar holds. It has no route and no caller to check, and it refuses a calendar that is not
// `deleting`: a logged failure, with nothing deleted and nothing thrown. This file only loops; where
// the items are is known to lib/calendarDb.ts and lib/mailDb.ts alone.
//
// A pass, in this order:
// 1. the calendar's items in the table `calendar`, kind by kind, a page at a time: the
//    appointments, each with its pointer and its person's booked time, the events, the types, the
//    patterns, the overrides, the one-off windows, the settings;
// 2. the links, one by one: the item under the person, then, when that was the person's last
//    link, the end of their account (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.4; never a
//    super-user's), then the item under the calendar. A run that stops between the three finds the
//    link again under the calendar and does them again. An account that cannot be ended is a
//    warning with the person's identifier, `account_not_ended`, and the erasing goes on.
// The passes are repeated until one deletes nothing, since a request that was under way when the
// deletion was asked may have written after its kind was gone through. Then:
// 3. the calendar's items in the table `mail`: the daily mail's settings, the daily marks, the
//    counts of invitations;
// 4. the calendar's own Anthropic API key in Parameter Store, if it has one
//    (docs/CALENDAR_KEYS_ARCHITECTURE.md section 7);
// 5. last, the calendar's own item with its name and its lock: until then the calendar is
//    `deleting`, so a run stopped anywhere can be started again and goes on where it stopped.
//
// Everything here can be done twice. A failure is thrown, also when the run has less than
// TIME_KEPT_MS left, so that Lambda tries the run twice more and the eraser's errors count it; a
// second DELETE of the calendar starts it again too. One log line per run: the calendar's
// identifier, the items deleted by kind, the accounts ended, as a count, the passes, the outcome;
// never a name or an address.
export const handler = async (event: unknown, context?: Partial<Pick<Context, 'awsRequestId' | 'getRemainingTimeInMillis'>>): Promise<EraserResult> => {
  const started = Date.now();
  const invocationId = context?.awsRequestId ?? 'unknown';
  const line = (level: 'info' | 'warn' | 'error', fields: Record<string, unknown>) => log(level, { requestId: 'unknown', invocationId, ...fields, durationMs: Date.now() - started });

  const parsed = EraserEvent.safeParse(event);
  if (!parsed.success) {
    line('error', { outcome: 'invalid_event', problems: problemsOf(parsed.error) });
    return { outcome: 'invalid_event' };
  }
  const { calendarId, requestId } = parsed.data;
  const fields = { requestId, calendarId };
  const deleted: ErasedCounts = { appointments: 0, events: 0, types: 0, patterns: 0, overrides: 0, windows: 0, settings: 0, links: 0, mail: 0 };
  const accounts = { accountsEnded: 0, accountsNotEnded: 0 };
  let passes = 0;
  const inTime = () => {
    const left = context?.getRemainingTimeInMillis?.();
    if (left !== undefined && left < TIME_KEPT_MS) throw new OutOfTimeError();
  };
  // A step of the library that answers "the calendar is not being deleted" ends the run.
  const went = <T>(answer: T | null | false): T => {
    if (answer === null || answer === false) throw new NotDeletingError();
    return answer;
  };

  try {
    // The three configurations are read before anything is deleted: a broken deployment deletes nothing.
    calendarConfig();
    mailConfig();
    assistantKeyStoreConfig();
    const calendar = await readCalendar(calendarId);
    if (calendar?.state !== 'deleting') {
      const outcome = calendar ? 'not_deleting' : 'no_calendar';
      line(calendar ? 'error' : 'warn', { ...fields, outcome });
      return { outcome };
    }

    for (let found = 1; found > 0; ) {
      if (passes === MAX_PASSES) throw new StillWrittenError();
      passes += 1;
      found = 0;
      for (const kind of ERASE_KINDS) {
        for (let more = true; more; ) {
          inTime();
          const page = went(await eraseCalendarPage(calendarId, kind));
          deleted[kind] += page.deleted;
          found += page.deleted;
          more = page.more;
        }
      }
      for (const { personId } of await linksOfCalendar(calendarId)) {
        inTime();
        went(await eraseLinkUnderPerson(calendarId, personId));
        try {
          if ((await endAccountIfUnlinked(personId)) === 'deleted') accounts.accountsEnded += 1;
        } catch (err) {
          accounts.accountsNotEnded += 1;
          line('warn', { ...fields, userId: personId, outcome: 'account_not_ended', reason: nameOf(err) });
        }
        went(await eraseLink(calendarId, personId));
        deleted.links += 1;
        found += 1;
      }
    }

    for (let more = true; more; ) {
      inTime();
      const page = await eraseCalendarMailPage(calendarId);
      deleted.mail += page.deleted;
      more = page.more;
    }
    // The calendar's own Anthropic API key, if it has one: no failure when it has none.
    inTime();
    await removeStoredAssistantKey(calendarId);
    went(await eraseCalendarItself(calendarId));
    line('info', { ...fields, outcome: 'erased', deleted, ...accounts, passes });
    return { outcome: 'erased', deleted, ...accounts };
  } catch (err) {
    if (err instanceof NotDeletingError) {
      line('warn', { ...fields, outcome: 'no_calendar', deleted, ...accounts, passes });
      return { outcome: 'no_calendar', deleted, ...accounts };
    }
    const name = nameOf(err);
    line('error', { ...fields, outcome: 'error', reason: name, deleted, ...accounts, passes });
    throw new Error(`The calendar was not erased: ${name}`);
  }
};
