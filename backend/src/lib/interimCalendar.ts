// The one calendar that stands in where nothing names a calendar yet
// (docs/MULTI_CALENDAR_PLAN.md decision D2): the assistant, whose tools and messages name none,
// and the mailer's daily run. Every route of a calendar takes its calendar from its path, and the
// lint rule of the gate refuses this module in its handler.

/** The identifier of the one calendar: a ULID that no calendar made by the API can get. */
export const INTERIM_CALENDAR_ID = '00000000000000000000000000';
