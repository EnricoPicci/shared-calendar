import { localDateOf, toInstant } from './calendar/time';

// How long the application keeps what it stores about people, in one place, so that the code
// that deletes and the privacy notice that says so cannot disagree (docs/GDPR_ANALYSIS.md
// section 6, G2 and G3).
//
// - `appointmentMonths`: an appointment, booked or cancelled, is deleted this many months after
//   its day.
// - `eventDays`: a calendar event, the copy of an appointment written at each change of it, is
//   deleted this many days after the change.
// - `helloDays`: a Hello World message is deleted this many days after it was written.
export const RETENTION = { appointmentMonths: 24, eventDays: 60, helloDays: 7 } as const;

/** The two moments a day's run of the retention deletes before, as instants. */
export type RetentionCuts = { appointmentsBefore: string; eventsBefore: string };

// The day `months` months before `date` (`YYYY-MM-DD`): the same day of the month, or the last
// day of that month when it is shorter (24 months before 29 February is 28 February).
function monthsBefore(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const index = year * 12 + (month - 1) - months;
  const [toYear, toMonth] = [Math.floor(index / 12), (index % 12) + 1];
  const lastDay = new Date(Date.UTC(toYear, toMonth, 0)).getUTCDate();
  const pad = (n: number, size = 2) => String(n).padStart(size, '0');
  return `${pad(toYear, 4)}-${pad(toMonth)}-${pad(Math.min(day, lastDay))}`;
}

/**
 * What is old enough to delete at the instant `now`, for a calendar in the time zone `zone`
 * (docs/GDPR_ANALYSIS.md section 6, G2). An appointment goes once its day is `appointmentMonths`
 * months old: `appointmentsBefore` is the midnight, on the calendar's clock, that starts the day
 * that many months before today, and an appointment that starts before it is deleted; one that
 * starts on that day is kept until tomorrow, so nothing goes early. An event goes `eventDays`
 * days, of 24 hours each, after it was written.
 */
export function retentionCuts(now: string, zone: string): RetentionCuts {
  const firstDayKept = monthsBefore(localDateOf(now, zone), RETENTION.appointmentMonths);
  return {
    appointmentsBefore: toInstant(firstDayKept, '00:00', zone),
    eventsBefore: new Date(Date.parse(now) - RETENTION.eventDays * 86_400_000).toISOString(),
  };
}
