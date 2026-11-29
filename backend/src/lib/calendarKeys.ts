// The one place that builds a key from a calendar's identifier
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.1). Every item of a calendar, in the table
// `calendar` and in the table `mail`, lives in a partition that starts with the calendar's
// identifier, so that two calendars in one table never share a partition. The modules that know
// the tables' layouts (calendarDb, calendarEvents, mailDb) take their partition keys from here and
// write none themselves.

/** The partition of one kind of item of one calendar: `CAL#<calendarId>#<kind>`. */
export function calendarPartition(calendarId: string, kind: string): string {
  return `CAL#${calendarId}#${kind}`;
}

/**
 * The partition of one kind of item of one person, whatever the calendar: `PERSON#<personId>#<kind>`
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.2). It never starts as a calendar's does.
 */
export function personPartition(personId: string, kind: string): string {
  return `PERSON#${personId}#${kind}`;
}

/** The one partition that lists every calendar, each under its identifier. */
export const CALENDARS_PARTITION = 'CALENDARS';

/** The partition of one calendar's name, in the form two calendars may not share: `CALNAME#<nameKey>`. */
export function calendarNamePartition(nameKey: string): string {
  return `CALNAME#${nameKey}`;
}
