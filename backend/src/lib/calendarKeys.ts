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
