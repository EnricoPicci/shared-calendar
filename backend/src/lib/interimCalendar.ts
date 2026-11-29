// The one calendar every route works on while no route names its calendar in its path
// (docs/MULTI_CALENDAR_PLAN.md decision D2). A handler passes this identifier where it will pass
// the calendar of its path; nothing else may hold a calendar's identifier of its own.

/** The identifier of the one calendar: a ULID that no calendar made by the API can get. */
export const INTERIM_CALENDAR_ID = '00000000000000000000000000';
