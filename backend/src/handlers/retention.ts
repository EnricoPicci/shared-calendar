import type { Context } from 'aws-lambda';
import { retentionCuts } from '@shared-calendar/shared';
import { calendarConfig, deleteOldPage, listCalendars, RETENTION_KINDS, type CalendarRecord, type RetentionKind } from '../lib/calendarDb';
import { log } from '../lib/logger';

/** How many items of each kind a run deleted. */
export type RetentionCounts = Record<RetentionKind, number>;

/**
 * What one run ends with: `done` once every active calendar was gone through, with how many
 * calendars there are, how many were gone through and what was deleted in all. A run in which a
 * calendar failed answers nothing: it throws.
 */
export type RetentionResult = { outcome: 'done'; calendarCount: number; doneCount: number; deleted: RetentionCounts };

// A run stops itself this long before Lambda would cut it off, so that it can write its log line
// and throw, for Lambda's retry to go on.
export const TIME_KEPT_MS = 20_000;

// The error's name only: a message could quote what a request carried.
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

// The retention (docs/GDPR_ANALYSIS.md section 6, G2): no route of its own. A daily timer starts
// it, or `npm run retention:run` on the local stack, and what the timer sends is not read. It
// deletes what the application has kept long enough: in every calendar that is `active`, the
// appointments whose day is 24 months old, booked or cancelled, each with its pointer and its
// person's booked time, and the calendar events written 60 days ago. Both periods are `RETENTION`
// of the shared package, which the privacy notice quotes too. It reads no person and sends
// nothing. This file only loops; where the items are is known to lib/calendarDb.ts alone.
//
// The calendars are gone through one after the other, each kind a page at a time until none is
// left. A calendar that is being deleted is left to the eraser. A calendar that fails is counted
// and the others go on; when any failed, when the calendars could not be read, or when the run has
// less than TIME_KEPT_MS left, the run throws at its end, so that Lambda tries it twice more and
// the function's error alarm counts it. Everything here can be done twice: a second run finds
// what the first left, and tomorrow's finds what today's did not reach.
//
// The log: one line per calendar, with its identifier and the counts of what was deleted, and one
// for the run, with the counts in all; never a name, and no identifier of a person or of an
// appointment.
export const handler = async (_event?: unknown, context?: Partial<Pick<Context, 'awsRequestId' | 'getRemainingTimeInMillis'>>): Promise<RetentionResult> => {
  const started = Date.now();
  const invocationId = context?.awsRequestId ?? 'unknown';
  const line = (level: 'info' | 'error', fields: Record<string, unknown>) => log(level, { requestId: invocationId, invocationId, kind: 'retention', ...fields, durationMs: Date.now() - started });
  const inTime = () => {
    const left = context?.getRemainingTimeInMillis?.();
    if (left !== undefined && left < TIME_KEPT_MS) throw new OutOfTimeError();
  };

  let calendars: CalendarRecord[];
  let cuts: ReturnType<typeof retentionCuts>;
  try {
    cuts = retentionCuts(new Date(started).toISOString(), calendarConfig().timeZone);
    calendars = await listCalendars();
  } catch (err) {
    const name = nameOf(err);
    line('error', { outcome: 'error', reason: name });
    throw new Error(`The retention did not run: ${name}`);
  }
  const before: Record<RetentionKind, string> = { appointments: cuts.appointmentsBefore, events: cuts.eventsBefore };

  const active = calendars.filter((calendar) => calendar.state === 'active');
  const total: RetentionCounts = { appointments: 0, events: 0 };
  const failures = new Set<string>();
  let failedCount = 0;
  let outOfTime = false;
  for (const { calendarId } of active) {
    const deleted: RetentionCounts = { appointments: 0, events: 0 };
    try {
      for (const kind of RETENTION_KINDS) {
        for (let more = true; more; ) {
          inTime();
          // Null: the calendar stopped being `active` under the run, and is the eraser's.
          const page = await deleteOldPage(calendarId, kind, before[kind]);
          deleted[kind] += page?.deleted ?? 0;
          more = page?.more ?? false;
        }
      }
      line('info', { calendarId, outcome: 'calendar_done', deleted });
    } catch (err) {
      failedCount += 1;
      failures.add(nameOf(err));
      line('error', { calendarId, outcome: 'calendar_failed', reason: nameOf(err), deleted });
      outOfTime = err instanceof OutOfTimeError;
    }
    for (const kind of RETENTION_KINDS) total[kind] += deleted[kind];
    // With no time left, the calendars that follow would fail the same way: they wait for the retry.
    if (outOfTime) break;
  }

  const counts = { calendarCount: calendars.length, activeCount: active.length, failedCount, deleted: total };
  if (failedCount > 0) {
    line('error', { outcome: 'error', ...counts, reasons: [...failures].sort() });
    throw new Error(outOfTime ? 'The retention ran out of time' : `The retention failed for ${failedCount} of ${active.length} calendars`);
  }
  line('info', { outcome: 'done', ...counts });
  return { outcome: 'done', calendarCount: calendars.length, doneCount: active.length, deleted: total };
};
